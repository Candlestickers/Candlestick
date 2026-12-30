package com.candlestickers.dev

import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.PathMeasure
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.drawable.AdaptiveIconDrawable
import android.os.Build
import android.os.Bundle
import android.view.View
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts.PickMultipleVisualMedia
import androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia
import androidx.annotation.RequiresApi
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsCompat.Type
import androidx.core.view.WindowInsetsControllerCompat
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import kotlin.math.abs
import kotlin.math.roundToInt

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    val barStyle = SystemBarStyle.dark(Color.TRANSPARENT)
    enableEdgeToEdge(statusBarStyle = barStyle, navigationBarStyle = barStyle)
    super.onCreate(savedInstanceState)
    updateStatusBar(resources.configuration)

    // Apply system insets to the whole editor, including fixed menus and dialogs
    val content = findViewById<View>(android.R.id.content)
    content.setBackgroundColor(Color.rgb(48, 48, 48))
    val flicker = if (Build.VERSION.SDK_INT >= 31) {
      (getDrawable(R.mipmap.ic_launcher) as? AdaptiveIconDrawable)?.foreground?.mutate()?.apply {
        setTint(Color.BLACK)
      }
    } else null
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      val safe = insets.getInsets(Type.systemBars() or Type.displayCutout() or Type.ime())
      // Let the canvas and timeline extend behind the camera and gesture handle in landscape
      val controls = if (resources.configuration.orientation == Configuration.ORIENTATION_LANDSCAPE) {
        insets.getInsets(Type.tappableElement() or Type.ime())
      } else safe
      view.setPadding(controls.left, safe.top, safe.right, controls.bottom)
      if (Build.VERSION.SDK_INT >= 31 && flicker != null) {
        val bounds = flickerBounds(insets, safe.top)
        if (bounds == null) {
          view.overlay.remove(flicker)
        } else {
          flicker.bounds = bounds
          view.overlay.add(flicker)
        }
      }
      // Consume the full insets so WebView CSS doesn't add back the gesture padding
      insets.inset(safe.left, safe.top, safe.right, safe.bottom)
    }
    ViewCompat.requestApplyInsets(content)
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    updateStatusBar(newConfig)
  }

  private fun updateStatusBar(config: Configuration) {
    val controller = WindowCompat.getInsetsController(window, window.decorView)
    // Match the editor's compact landscape layout
    if (config.orientation == Configuration.ORIENTATION_LANDSCAPE && config.screenHeightDp < 600) {
      controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
      controller.hide(Type.statusBars())
    } else {
      controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_DEFAULT
      controller.show(Type.statusBars())
    }
  }

  // Asset Library is the editor's only multi-file input. Preserve Tauri's request
  // code so both pickers return files through the existing WebView callback.
  @Suppress("DEPRECATION", "OVERRIDE_DEPRECATION")
  override fun startActivityForResult(intent: Intent, requestCode: Int, options: Bundle?) {
    val uploadingAssets = intent.action == Intent.ACTION_GET_CONTENT &&
      intent.type == "*/*" && intent.hasCategory(Intent.CATEGORY_OPENABLE) &&
      intent.getBooleanExtra(Intent.EXTRA_ALLOW_MULTIPLE, false)
    if (!uploadingAssets) {
      super.startActivityForResult(intent, requestCode, options)
      return
    }

    fun cancel() = super.onActivityResult(requestCode, RESULT_CANCELED, null)
    fun launch(picker: Intent): Boolean = try {
      super.startActivityForResult(picker, requestCode, options)
      true
    } catch (_: ActivityNotFoundException) {
      false
    } catch (_: SecurityException) {
      false
    }
    fun browseFiles() {
      if (!launch(intent)) cancel()
    }

    if (!PickVisualMedia.isPhotoPickerAvailable(this)) {
      browseFiles()
      return
    }

    MaterialAlertDialogBuilder(this, com.google.android.material.R.style.Theme_Material3_Dark_Dialog_Alert)
      .setTitle("Add assets")
      .setItems(arrayOf("Photos & Videos", "Browse Files")) { _, choice ->
        if (choice == 0) {
          val request = PickVisualMediaRequest(PickVisualMedia.ImageAndVideo)
          if (!launch(PickMultipleVisualMedia().createIntent(this, request))) browseFiles()
        } else {
          browseFiles()
        }
      }
      .setNegativeButton(android.R.string.cancel) { _, _ -> cancel() }
      .setOnCancelListener { cancel() }
      .show()
  }

  // Only a single, centered punch hole in the top status bar can wear Flicker.
  @RequiresApi(31)
  private fun flickerBounds(insets: WindowInsetsCompat, topPadding: Int): Rect? {
    if (!insets.isVisible(Type.statusBars()) || isInMultiWindowMode) return null
    val cutout = insets.toWindowInsets()?.displayCutout ?: return null
    if (cutout.boundingRects.size != 1 || cutout.boundingRectTop.isEmpty) return null
    // The reserved rectangle includes padding. Use the actual camera outline.
    val path = cutout.cutoutPath ?: return null
    val hole = RectF()
    path.computeBounds(hole, true)
    val diameter = hole.width()
    val x = hole.centerX()
    val y = hole.centerY()
    val screen = windowManager.currentWindowMetrics.bounds
    if (hole.isEmpty || screen.width() >= screen.height()) return null
    if (abs(x - screen.exactCenterX()) > diameter / 2 || abs(hole.height() - diameter) > diameter * 0.05f) return null
    val contour = PathMeasure(path, false)
    if (abs(contour.length - Math.PI * diameter) > diameter * 0.1 || contour.nextContour()) return null

    // In the 400-unit launcher vector, a circle 134 units across at (204, 200)
    // fits inside Flicker. Leave a gap above and below the 204-unit silhouette.
    val scale = diameter / 134f
    val gap = 2 * resources.displayMetrics.density
    if (minOf(y, topPadding - y) < 102 * scale + gap) return null
    val left = (x - 204 * scale).roundToInt()
    val top = (y - 200 * scale).roundToInt()
    val size = (400 * scale).roundToInt()
    return Rect(left, top, left + size, top + size)
  }
}
