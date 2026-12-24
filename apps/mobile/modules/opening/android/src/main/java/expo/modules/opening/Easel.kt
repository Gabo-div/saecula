package expo.modules.opening

import android.app.ActivityManager
import android.app.ActivityManager.RunningAppProcessInfo
import android.content.Context
import android.content.res.Resources
import android.os.Handler
import android.os.HandlerThread
import android.os.Process
import android.util.Log
import androidx.startup.Initializer

// The thread that draws, and what it draws with.
internal class Easel(resources: Resources) {
  private val thread = HandlerThread("opening", Process.THREAD_PRIORITY_DISPLAY).apply { start() }
  val drawing = Handler(thread.looper)

  // Used by the drawing thread only, and missing on a phone that cannot draw the opening.
  var egl: Egl? = null
    private set
  var painter: Painter? = null
    private set

  init {
    val sheet = Sheet(resources)
    drawing.post {
      try {
        egl = Egl()
        painter = Painter(resources, sheet)
      } catch (e: Exception) {
        Log.e("Opening", "Cannot draw the opening", e)
        egl = null
      }
    }
  }

  fun release() {
    drawing.post { egl?.release() }
    thread.quitSafely()
  }
}

// Gets the easel ready while Android makes the window, which takes about as long. The
// process may also be starting for something else, such as a notification.
class EaselInitializer : Initializer<Unit> {
  override fun create(context: Context) {
    val process = RunningAppProcessInfo().also(ActivityManager::getMyMemoryState)
    if (process.importance == RunningAppProcessInfo.IMPORTANCE_FOREGROUND) Opening.prepare(context)
  }

  override fun dependencies() = emptyList<Class<out Initializer<*>>>()
}
