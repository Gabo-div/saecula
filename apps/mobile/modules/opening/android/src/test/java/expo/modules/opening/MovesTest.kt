package expo.modules.opening

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class MovesTest {
  private val stage = Spot(53f, 268f, 305f)
  private val move = flightTo(stage, Spot(16f, 40f, 44f))

  @Test
  fun endsCentredOnASmallerPictureAtItsSize() {
    assertEquals(38f, 53 + 305 / 2f + move.x, 0.01f)
    assertEquals(62f, 268 + 305 / 2f + move.y, 0.01f)
    assertEquals(44f, 305 * move.scale, 0.01f)
  }

  // The numbers are what curve() in src/lib/flight.ts gives.
  @Test
  fun followsTheSameCurveAsTheOtherOpening() {
    val expected = mapOf(
      0f to listOf(0f, 0f, 542.035f, -86.04f),
      0.3f to listOf(109.305f, -70.209f, 171.589f, 474.08f),
      0.7f to listOf(56.375f, -288.291f, -463.039f, 474.08f),
      1f to listOf(-167.5f, -358.5f, -1044.535f, -86.04f),
    )
    for ((u, want) in expected) {
      val at = curve(move, u, 411f)
      listOf(at.x, at.y, at.turn, at.climb).zip(want).forEach { (got, w) -> assertEquals(w, got, 0.05f) }
    }
  }

  @Test
  fun easesLikeTheOtherOpening() {
    assertEquals(0.1923f, seg(300f, 200f, 720f), 0.0001f)
    assertEquals(1.0576f, overshoot(0.4f, 1.9f), 0.0001f)
    assertEquals(0.784f, slowDown(0.4f), 0.0001f)
    assertEquals(0.216f, smooth(0.3f), 0.0001f)
    assertEquals(0.7071f, bump(0.25f), 0.0001f)
  }

  @Test
  fun aLateFrameMakesTheOpeningLongerInsteadOfJumpy() {
    val clock = Clock()
    clock.tick(16f)
    clock.tick(500f)
    assertEquals(48f, clock.time, 0.001f)
  }

  @Test
  fun heTakesOffOnlyWhenHeIsToldTo() {
    val clock = Clock()
    repeat(200) { clock.tick(16f) }
    assertEquals(0f, clock.flight, 0f)

    clock.flying = true
    repeat(74) { clock.tick(16f) }
    assertTrue(clock.flight < 1f)
    clock.tick(16f)
    assertEquals(1f, clock.flight, 0f)
  }
}
