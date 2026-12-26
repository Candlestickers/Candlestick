package com.candlestickers.dev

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
import androidx.annotation.RequiresApi
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsCompat.Type
import kotlin.math.abs
import kotlin.math.roundToInt

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    val barStyle = SystemBarStyle.dark(Color.TRANSPARENT)
    enableEdgeToEdge(statusBarStyle = barStyle, navigationBarStyle = barStyle)
    super.onCreate(savedInstanceState)

    // Inset the entire WebView so fixed menus and dialogs stay inside the editor too.
    val content = findViewById<View>(android.R.id.content)
    content.setBackgroundColor(Color.rgb(48, 48, 48))
    val flicker = if (Build.VERSION.SDK_INT >= 31) {
      (getDrawable(R.mipmap.ic_launcher) as? AdaptiveIconDrawable)?.foreground?.mutate()?.apply {
        setTint(Color.BLACK)
      }
    } else null
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      val safe = insets.getInsets(Type.systemBars() or Type.displayCutout() or Type.ime())
      view.setPadding(safe.left, safe.top, safe.right, safe.bottom)
      if (Build.VERSION.SDK_INT >= 31 && flicker != null) {
        val bounds = flickerBounds(insets, safe.top)
        if (bounds == null) {
          view.overlay.remove(flicker)
        } else {
          flicker.bounds = bounds
          view.overlay.add(flicker)
        }
      }
      // Pass only the remaining insets to WebView to avoid double padding in CSS.
      insets.inset(safe.left, safe.top, safe.right, safe.bottom)
    }
    ViewCompat.requestApplyInsets(content)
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
