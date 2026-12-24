package expo.modules.opening

import kotlin.math.PI
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

// The maths of src/lib/motion.ts, src/lib/flight.ts and the clock of the other opening,
// src/components/opening. A change in one goes in both.

internal const val LEAP = 200f
internal const val SPREAD = 720f
internal const val BORN = 1500f
private const val FLIGHT_MS = 1200f

// He has arrived by this part of the flight; the rest is the picture settling.
internal const val ARRIVAL = 0.8f

internal const val TURN = (2 * PI).toFloat()

internal fun seg(t: Float, from: Float, to: Float) = min(1f, max(0f, (t - from) / (to - from)))

internal fun mix(a: Float, b: Float, k: Float) = a + (b - a) * k

internal fun smooth(k: Float) = k * k * (3 - 2 * k)

internal fun slowDown(k: Float) = 1 - (1 - k) * (1 - k) * (1 - k)

// Goes a little too far and comes back.
internal fun overshoot(k: Float, by: Float) = 1 + (by + 1) * (k - 1) * (k - 1) * (k - 1) + by * (k - 1) * (k - 1)

// Leaves from 0 and returns to it.
internal fun bump(k: Float) = sin(PI.toFloat() * k)

internal class Spot(val x: Float, val y: Float, val size: Float)

internal class Move(val x: Float, val y: Float, val scale: Float)

// How to move and scale a square around its centre so that it covers another one.
internal fun flightTo(from: Spot, to: Spot) = Move(
  to.x + to.size / 2 - (from.x + from.size / 2),
  to.y + to.size / 2 - (from.y + from.size / 2),
  to.size / from.size
)

private fun bezier(p1: Float, p2: Float, p3: Float, u: Float): Float {
  val v = 1 - u
  return 3 * v * v * u * p1 + 3 * v * u * u * p2 + u * u * u * p3
}

private fun slope(p1: Float, p2: Float, p3: Float, u: Float): Float {
  val v = 1 - u
  return 3 * v * v * p1 + 6 * v * u * (p2 - p1) + 3 * u * u * (p3 - p2)
}

internal class Place(val x: Float, val y: Float, val turn: Float, val climb: Float)

// Where he is at `u`, from 0 to 1, of a flight that dips, swings to the right and
// comes back over the top. `turn` and `climb` are his speed to the right and upwards.
internal fun curve(move: Move, u: Float, width: Float): Place {
  // A picture as big as he is stands close by, so the way there is short.
  val reach = width * (0.48f - 0.28f * min(1f, move.scale))
  val dip = -move.y * 0.08f
  return Place(
    bezier(reach, reach, move.x, u),
    bezier(dip, move.y * 1.08f, move.y, u),
    slope(reach, reach, move.x, u),
    -slope(dip, move.y * 1.08f, move.y, u)
  )
}

// One clock moves everything, and it never skips: while the first screen is being
// built underneath, a late frame makes the opening longer instead of jumpy.
internal class Clock {
  // Milliseconds since the fire started.
  var time = 0f
    private set

  // The beat of the wings, in radians.
  var beat = 0f
    private set

  // The way to the picture on the first screen, from 0 to 1.
  val flight get() = flown / FLIGHT_MS
  var flying = false
  private var flown = 0f

  fun tick(ms: Float) {
    val step = min(ms, 32f)
    time += step
    val hurry = seg(flight, 0f, 0.15f) * (1 - seg(flight, 0.6f, ARRIVAL))
    beat += step * TURN / mix(1100f, 270f, hurry)
    if (flying) flown = min(FLIGHT_MS, flown + step)
  }
}
