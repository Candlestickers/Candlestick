package com.candlestickers.dev

import android.app.Activity
import android.content.ContentValues
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.webkit.WebView
import androidx.activity.result.ActivityResult
import androidx.appcompat.app.AppCompatActivity
import app.tauri.annotation.ActivityCallback
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.File
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException

@TauriPlugin
class SavePlugin(private val activity: Activity) : Plugin(activity) {
    private var editor: WebView? = null
    private var pendingProject = projectUri(activity.intent)

    override fun load(webView: WebView) {
        editor = webView
    }

    private fun projectUri(intent: Intent): Uri? {
        if (intent.action != Intent.ACTION_VIEW ||
            intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0 ||
            intent.flags and Intent.FLAG_GRANT_READ_URI_PERMISSION == 0) return null
        return intent.data?.takeIf {
            it.scheme == "content" && it.authority != activity.packageName + ".fileprovider"
        }
    }

    // A launch can arrive before the editor mounts. Consume each URI only once.
    @Command
    fun takePendingProject(invoke: Invoke) {
        activity.runOnUiThread {
            val uri = pendingProject
            pendingProject = null
            invoke.resolve(JSObject().put("uri", uri?.toString()))
        }
    }

    override fun onNewIntent(intent: Intent) {
        pendingProject = projectUri(intent) ?: return
        // Wake the WebView after Android resumes it. Never interpolate a URI into JavaScript.
        editor?.post {
            editor?.evaluateJavascript("window.dispatchEvent(new Event('wick-project-open'))", null)
        }
    }

    private data class Save(val id: String, val file: File, val name: String, val mime: String, val size: Long)

    // Keep file access and the single pending save on the same worker.
    private val worker = Executors.newSingleThreadExecutor()
    private var pending: Save? = null

    private fun runSave(invoke: Invoke, action: () -> Unit) {
        try {
            worker.execute {
                try {
                    action()
                } catch (e: Exception) {
                    invoke.reject(e.message ?: "Save failed")
                }
            }
        } catch (_: RejectedExecutionException) {
            invoke.reject("The editor was closed")
        }
    }

    private fun currentSave(args: JSObject): Save {
        val id = args.getString("id")
        return pending?.takeIf { it.id == id } ?: error("Save is no longer active")
    }

    private fun clearSave() {
        pending?.file?.delete()
        pending = null
    }

    @Command
    fun beginSave(invoke: Invoke) = runSave(invoke) {
        check(pending == null) { "Another save is still active" }
        val args = invoke.getArgs()
        val size = args.getLong("size")
        require(size > 0) { "Cannot save an empty file" }
        check(size <= activity.cacheDir.usableSpace) { "Not enough storage to save this file" }
        val name = args.getString("filename").replace(Regex("[\\\\/\\x00-\\x1f]"), "_")
        require(name.isNotBlank() && name != "." && name != "..") { "Invalid filename" }
        val id = UUID.randomUUID().toString()
        val file = File.createTempFile("candlestick-export-", ".part", activity.cacheDir)
        pending = Save(id, file, name, args.optString("mimeType", "application/octet-stream"), size)
        invoke.resolve(JSObject().put("id", id))
    }

    @Command
    fun appendSave(invoke: Invoke) = runSave(invoke) {
        val args = invoke.getArgs()
        val save = currentSave(args)
        val offset = args.getLong("offset")
        val text = args.getString("data")
        require(text.length <= 350000) { "Save chunk is too large" }
        val bytes = Base64.decode(text, Base64.DEFAULT)
        require(bytes.isNotEmpty() && offset == save.file.length() && offset + bytes.size <= save.size) {
            "Invalid save chunk"
        }
        save.file.appendBytes(bytes)
        invoke.resolve()
    }

    @Command
    fun cancelSave(invoke: Invoke) = runSave(invoke) {
        if (pending?.id == invoke.getArgs().getString("id")) clearSave()
        invoke.resolve()
    }

    @Command
    fun finishSave(invoke: Invoke) = runSave(invoke) {
        val save = currentSave(invoke.getArgs())
        check(save.file.length() == save.size) { "Export data is incomplete" }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = save.mime
                putExtra(Intent.EXTRA_TITLE, save.name)
            }
            activity.runOnUiThread {
                try {
                    startActivityForResult(invoke, intent, "savePickerResult")
                } catch (e: Exception) {
                    invoke.reject(e.message ?: "Could not open save picker")
                }
            }
            return@runSave
        }

        val resolver = activity.contentResolver
        val (collection, directory) = when {
            save.mime == "image/gif" ->
                MediaStore.Images.Media.EXTERNAL_CONTENT_URI to Environment.DIRECTORY_PICTURES + "/Candlestick"
            save.mime.startsWith("video/") ->
                MediaStore.Video.Media.EXTERNAL_CONTENT_URI to Environment.DIRECTORY_MOVIES + "/Candlestick"
            else -> MediaStore.Downloads.EXTERNAL_CONTENT_URI to Environment.DIRECTORY_DOWNLOADS + "/Candlestick"
        }
        val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, save.name)
            put(MediaStore.MediaColumns.MIME_TYPE, save.mime)
            put(MediaStore.MediaColumns.IS_PENDING, 1)
            put(MediaStore.MediaColumns.RELATIVE_PATH, directory)
        }
        val uri = resolver.insert(collection, values) ?: error("Could not create saved file")
        try {
            writeFile(save, uri)
            val ready = ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }
            check(resolver.update(uri, ready, null, null) == 1) { "Could not publish saved file" }
        } catch (e: Exception) {
            resolver.delete(uri, null, null)
            throw e
        } finally {
            clearSave()
        }
        invoke.resolve()
    }

    private fun writeFile(save: Save, uri: Uri) {
        val output = activity.contentResolver.openOutputStream(uri, "w") ?: error("Could not open saved file")
        output.use { stream ->
            val written = save.file.inputStream().use { it.copyTo(stream, 64 * 1024) }
            check(written == save.size) { "Incomplete file" }
        }
    }

    @ActivityCallback
    fun savePickerResult(invoke: Invoke, result: ActivityResult) = runSave(invoke) {
        val save = currentSave(invoke.getArgs())
        try {
            val uri = result.data?.data
            check(result.resultCode == Activity.RESULT_OK && uri != null) { "Save cancelled" }
            writeFile(save, uri)
        } finally {
            clearSave()
        }
        invoke.resolve()
    }

    @Synchronized
    override fun onDestroy(activity: AppCompatActivity) {
        editor = null
        if (!worker.isShutdown) {
            worker.execute { clearSave() }
            worker.shutdown()
        }
        super.onDestroy(activity)
    }
}
