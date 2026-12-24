package expo.modules.opening

import android.app.Activity
import android.content.Context
import android.content.pm.ApplicationInfo
import android.graphics.PixelFormat
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.util.Log
import android.view.Choreographer
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.view.View
import android.view.ViewGroup
import com.facebook.react.ReactApplication
import expo.modules.splashscreen.SplashScreenManager
import java.util.concurrent.CountDownLatch
import java.util.concurrent.FutureTask

// The app starts by then even if there is nowhere to draw.
private const val PATIENCE_MS = 1000L

// Android 12 covers the first frames with its own splash screen. It leaves as soon as
// the main thread is free, and it is not there on every start.
private const val SPLASH_MS = 100L

// Takes over from the empty splash screen: a fire rises, Ignis leaps out of it and flies
// to his picture on the first screen. It has its own thread and its own surface over the
// window, so it starts before JavaScript does and never waits for the screen that is
// being built underneath.
internal class Opening private constructor(activity: Activity, private val easel: Easel) :
  SurfaceView(activity), SurfaceHolder.Callback2, Choreographer.FrameCallback {

  private val main = Handler(Looper.getMainLooper())
  private val drawing = easel.drawing

  // Used by the drawing thread only.
  private val clock = Clock()
  private var visible = false
  private var last = 0L
  private var asked = false
  private var target: Spot? = null
  private var there: Spot? = null

  // Used by the main thread only.
  private var shown = false
  private val waiting = mutableListOf<Runnable>()

  // The picture he lands on, and the square of his whole drawing in it, in points.
  @Volatile
  private var landing: Pair<View, Spot>? = null

  init {
    setZOrderOnTop(true)
    holder.setFormat(PixelFormat.TRANSLUCENT)
    holder.addCallback(this)
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
    main.postDelayed(::onShown, PATIENCE_MS)
  }

  // The app opens without the opening on a phone that cannot draw it.
  private fun draw(work: () -> Unit) = drawing.post {
    try {
      work()
    } catch (e: RuntimeException) {
      Log.e("Opening", "Cannot draw the opening", e)
      main.post { finish() }
    }
  }

  fun whenShown(then: Runnable) {
    if (shown) then.run() else waiting += then
  }

  private fun onShown() {
    if (shown) return
    shown = true
    waiting.forEach(Runnable::run)
    waiting.clear()
  }

  fun land(picture: View, bird: Spot) {
    landing = picture to bird
  }

  override fun surfaceCreated(holder: SurfaceHolder) = Unit

  override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {
    draw {
      val egl = checkNotNull(easel.egl)
      egl.leave()
      egl.drawOn(holder.surface)
      easel.painter?.resize(width, height)
      if (!visible) Choreographer.getInstance().postFrameCallback(this)
      visible = true
      last = 0
      drawFrame()
      main.postDelayed(::onShown, if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) SPLASH_MS else 0)
    }
  }

  override fun surfaceRedrawNeeded(holder: SurfaceHolder) = Unit

  override fun surfaceRedrawNeededAsync(holder: SurfaceHolder, drawingFinished: Runnable) {
    if (!drawing.post(drawingFinished)) drawingFinished.run()
  }

  // The surface must not be used once this returns.
  override fun surfaceDestroyed(holder: SurfaceHolder) {
    val left = CountDownLatch(1)
    val asked = drawing.postAtFrontOfQueue {
      visible = false
      easel.egl?.leave()
      left.countDown()
    }
    if (asked) left.await()
  }

  override fun doFrame(now: Long) {
    if (!visible) return
    Choreographer.getInstance().postFrameCallback(this)
    clock.tick(if (last == 0L) 0f else (now - last) / 1e6f)
    last = now
    if (clock.time >= BORN && !asked) landing?.let(::takeOff)
    drawFrame()

    val landing = landing
    if (landing == null || clock.flight < ARRIVAL - 0.05f) return
    if (clock.flight == 1f) {
      visible = false
      main.post { finish() }
    } else {
      main.post { settle(landing.first, clock.flight) }
    }
  }

  private fun drawFrame() {
    easel.painter?.draw(clock, target, there)
    easel.egl?.show()
  }

  private fun takeOff(landing: Pair<View, Spot>) {
    asked = true
    val (picture, bird) = landing
    main.post {
      val from = IntArray(2)
      val to = IntArray(2)
      getLocationInWindow(from)
      picture.getLocationInWindow(to)
      val dp = resources.displayMetrics.density
      val x = (to[0] - from[0]).toFloat()
      val y = (to[1] - from[1]).toFloat()
      drawing.post {
        target = Spot(x, y, picture.width.toFloat())
        there = Spot(x + bird.x * dp, y + bird.y * dp, bird.size * dp)
        clock.flying = true
      }
    }
  }

  // The picture appears as he gets there, a little too big at first.
  private fun settle(picture: View, flight: Float) {
    if (current != this) return
    val settling = seg(flight, ARRIVAL - 0.02f, 1f)
    val pop = if (picture.width < minOf(width * 0.68f, height * 0.4f) / 2) 0.3f else 0.03f
    val scale = 1 + pop * bump(settling) * (1 - settling)
    picture.alpha = seg(flight, ARRIVAL - 0.05f, ARRIVAL + 0.01f)
    picture.scaleX = scale
    picture.scaleY = scale
  }

  fun finish() {
    if (current != this) return
    current = null
    landing?.first?.apply {
      alpha = 1f
      scaleX = 1f
      scaleY = 1f
    }
    onShown()
    (parent as? ViewGroup)?.removeView(this)
    easel.release()
    onDone?.invoke()
  }

  companion object {
    // Once per process: the app is already there when its window is made again.
    private var played = false
    private var easel: Easel? = null

    var current: Opening? = null
      private set
    var onDone: (() -> Unit)? = null

    fun prepare(context: Context) {
      val developing = context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0
      val still = Settings.Global.getFloat(context.contentResolver, Settings.Global.TRANSITION_ANIMATION_SCALE, 1f) == 0f
      if (!played && !developing && !still) easel = Easel(context.resources)
    }

    fun start(activity: Activity): Opening? {
      if (easel == null) prepare(activity)
      val opening = Opening(activity, easel ?: return null)
      played = true
      easel = null
      current = opening
      (activity.window.decorView as ViewGroup).addView(opening)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        activity.splashScreen.setOnExitAnimationListener {
          it.remove()
          opening.onShown()
        }
      }
      SplashScreenManager.hide()

      // Meanwhile the JavaScript engine starts on the side.
      val engine = FutureTask { (activity.application as ReactApplication).reactHost?.start() }
      Thread(engine).start()
      opening.whenShown { engine.get() }
      return opening
    }
  }
}
