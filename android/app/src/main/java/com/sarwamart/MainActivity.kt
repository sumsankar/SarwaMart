package com.sarwamart

import android.os.Build
import android.os.Bundle
import android.view.View
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

class MainActivity : ReactActivity() {

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    // Android 15+ (API 35+) enforces edge-to-edge, which causes windowSoftInputMode="adjustResize"
    // to stop resizing the root view for the soft keyboard. Apply IME bottom insets explicitly
    // on API 35+ so every screen resizes smoothly above the keyboard without double-padding API <= 34.
    if (Build.VERSION.SDK_INT >= 35) {
      val contentView = findViewById<View>(android.R.id.content)
      ViewCompat.setOnApplyWindowInsetsListener(contentView) { view, windowInsets ->
        val imeVisible = windowInsets.isVisible(WindowInsetsCompat.Type.ime())
        val imeBottom = windowInsets.getInsets(WindowInsetsCompat.Type.ime()).bottom
        val bottomPadding = if (imeVisible) imeBottom else 0
        view.setPadding(0, 0, 0, bottomPadding)
        windowInsets
      }
    }
  }

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "SarwaMart"

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)
}
