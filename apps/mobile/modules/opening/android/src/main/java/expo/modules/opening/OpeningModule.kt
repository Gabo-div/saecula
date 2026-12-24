package expo.modules.opening

import android.view.View
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class OpeningModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("Opening")

    Events("onDone")

    OnCreate {
      Opening.onDone = { sendEvent("onDone") }
    }

    OnDestroy {
      Opening.onDone = null
    }

    Function("isPlaying") {
      Opening.current != null
    }

    AsyncFunction("land") { picture: Int, x: Float, y: Float, size: Float ->
      appContext.findView<View>(picture)?.let { Opening.current?.land(it, Spot(x, y, size)) }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("finish") {
      Opening.current?.finish()
    }.runOnQueue(Queues.MAIN)
  }
}
