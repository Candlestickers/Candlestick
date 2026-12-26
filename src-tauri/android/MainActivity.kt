package com.candlestickers.dev

import android.graphics.Color
import android.os.Bundle
import android.view.View
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat.Type

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    val barStyle = SystemBarStyle.dark(Color.TRANSPARENT)
    enableEdgeToEdge(statusBarStyle = barStyle, navigationBarStyle = barStyle)
    super.onCreate(savedInstanceState)

    // Inset the entire WebView so fixed menus and dialogs stay inside the editor too.
    val content = findViewById<View>(android.R.id.content)
    content.setBackgroundColor(Color.rgb(48, 48, 48))
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      val safe = insets.getInsets(Type.systemBars() or Type.displayCutout() or Type.ime())
      view.setPadding(safe.left, safe.top, safe.right, safe.bottom)
      // Pass only the remaining insets to WebView to avoid double padding in CSS.
      insets.inset(safe.left, safe.top, safe.right, safe.bottom)
    }
    ViewCompat.requestApplyInsets(content)
  }
}
