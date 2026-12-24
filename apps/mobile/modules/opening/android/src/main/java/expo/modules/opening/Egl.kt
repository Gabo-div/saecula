package expo.modules.opening

import android.opengl.EGL14.*
import android.opengl.EGLConfig
import android.opengl.EGLExt.EGL_OPENGL_ES3_BIT_KHR
import android.opengl.EGLSurface
import android.view.Surface

// OpenGL ES 3 for the current thread, ready to load what it needs before there is
// anywhere to draw.
internal class Egl {
  private val display = eglGetDisplay(EGL_DEFAULT_DISPLAY)
  private val config: EGLConfig
  private val context: android.opengl.EGLContext
  private val nowhere: EGLSurface
  private var surface: EGLSurface = EGL_NO_SURFACE

  init {
    val version = IntArray(2)
    check(eglInitialize(display, version, 0, version, 1))
    val configs = arrayOfNulls<EGLConfig>(1)
    val wanted = intArrayOf(
      EGL_RENDERABLE_TYPE, EGL_OPENGL_ES3_BIT_KHR,
      EGL_SURFACE_TYPE, EGL_WINDOW_BIT or EGL_PBUFFER_BIT,
      EGL_RED_SIZE, 8, EGL_GREEN_SIZE, 8, EGL_BLUE_SIZE, 8, EGL_ALPHA_SIZE, 8,
      EGL_NONE
    )
    eglChooseConfig(display, wanted, 0, configs, 0, 1, IntArray(1), 0)
    config = checkNotNull(configs[0])
    context = eglCreateContext(display, config, EGL_NO_CONTEXT, intArrayOf(EGL_CONTEXT_CLIENT_VERSION, 3, EGL_NONE), 0)
    nowhere = eglCreatePbufferSurface(display, config, intArrayOf(EGL_WIDTH, 1, EGL_HEIGHT, 1, EGL_NONE), 0)
    check(eglMakeCurrent(display, nowhere, nowhere, context))
  }

  fun drawOn(window: Surface) {
    surface = eglCreateWindowSurface(display, config, window, intArrayOf(EGL_NONE), 0)
    check(eglMakeCurrent(display, surface, surface, context))
  }

  fun show() = eglSwapBuffers(display, surface)

  fun leave() {
    if (surface == EGL_NO_SURFACE) return
    eglMakeCurrent(display, nowhere, nowhere, context)
    eglDestroySurface(display, surface)
    surface = EGL_NO_SURFACE
  }

  fun release() {
    leave()
    eglMakeCurrent(display, EGL_NO_SURFACE, EGL_NO_SURFACE, EGL_NO_CONTEXT)
    eglDestroySurface(display, nowhere)
    eglDestroyContext(display, context)
    eglReleaseThread()
  }
}
