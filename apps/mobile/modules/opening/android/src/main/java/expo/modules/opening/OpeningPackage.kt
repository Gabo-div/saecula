package expo.modules.opening

import android.content.Context
import com.facebook.react.ReactActivity
import com.facebook.react.ReactNativeHost
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityHandler

class OpeningPackage : Package {
  override fun createReactActivityHandlers(activityContext: Context) = listOf(object : ReactActivityHandler {
    // The fire is on the screen before React Native takes the main thread to start.
    override fun getDelayLoadAppHandler(activity: ReactActivity, reactNativeHost: ReactNativeHost) =
      Opening.start(activity)?.let { ReactActivityHandler.DelayLoadAppHandler(it::whenShown) }
  })
}
