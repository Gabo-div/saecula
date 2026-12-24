package expo.modules.opening

import android.content.res.Resources
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.opengl.GLES30.*
import android.opengl.GLUtils
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.Callable
import java.util.concurrent.FutureTask
import kotlin.math.PI
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

private const val SHEET_WIDTH = 1360
private const val SHEET_HEIGHT = 1008

// The parts of Ignis. All the measures are those of the drawings in assets/phoenix:
// what each part covers seen from its joint, and its place on the sheet that
// scripts/opening.py draws at two pixels per unit.
private enum class Art(val x: Float, val y: Float, val width: Float, val height: Float, val column: Int, val row: Int) {
  TRUNK(130f, 60f, 320f, 500f, 0, 0),
  FEATHER(-50f, -310f, 100f, 320f, 656, 0),
  FEATHER_DARK(-50f, -310f, 100f, 320f, 872, 0),
  CREST(-30f, -105f, 60f, 110f, 1088, 0),
  CREST_DARK(-30f, -105f, 60f, 110f, 1224, 0),
  EYE(-30f, -30f, 60f, 60f, 1088, 236),
  JOY(-30f, -30f, 60f, 60f, 1224, 236),
  SPARK(-16f, -52f, 32f, 56f, 1088, 372),
  HEAD(250f, 78f, 196f, 144f, 656, 656)
}

private class Feather(val art: Art, val side: Int, val x: Float, val y: Float, val angle: Float, val length: Float, val order: Int)

// [degrees away from upright, length], from the top of each wing to the bottom.
private val DARK = listOf(-2f to 250f, 20f to 292f, 42f to 304f, 64f to 290f, 86f to 250f)
private val LIGHT = listOf(9f to 270f, 31f to 296f, 53f to 296f, 75f to 270f, 98f to 214f)
private val FEATHERS = listOf(Art.FEATHER_DARK to DARK, Art.FEATHER to LIGHT).flatMap { (art, wing) ->
  listOf(Triple(-1, 176f, 424f), Triple(1, 372f, 416f)).flatMap { (side, x, y) ->
    wing.mapIndexed { order, (angle, length) -> Feather(art, side, x, y, angle, length, order) }
  }
}

private class Crest(val art: Art, val x: Float, val y: Float, val angle: Float, val length: Float)

private val CREST = listOf(
  Crest(Art.CREST_DARK, 300f, 112f, -50f, 98f),
  Crest(Art.CREST, 302f, 114f, -35f, 96f),
  Crest(Art.CREST, 342f, 104f, 22f, 84f),
  Crest(Art.CREST, 322f, 106f, -6f, 112f)
)

// The canvas of the drawings starts here and is this big.
private const val CANVAS_X = -46f
private const val CANVAS_Y = -14f
private const val CANVAS_SIZE = 580f
private const val NECK_X = 302f
private const val NECK_Y = 189f

private const val WHITE = 0xffffff
private const val GOLD = 0xffc94a
private const val ORANGE = 0xf5862a

// Thrown out by the wings as they open: [direction, distance, size] of each drop.
private val GOLD_RING = floatArrayOf(
  0f, 410f, .49f, 73.6f, 391f, .52f, 125.2f, 372f, .54f, 198.8f, 353f, .56f, 250.4f, 334f, .59f, 302f, 446f, .62f
)
private val ORANGE_RING = floatArrayOf(
  50.4f, 310f, .49f, 102f, 294f, .52f, 153.6f, 389f, .54f, 227.2f, 373f, .56f, 278.8f, 357f, .59f, 330.4f, 340f, .62f
)

// The fire was drawn on a canvas this big, and its flames repeat their climb after this long.
private const val FIRE_WIDTH = 640f
private const val FIRE_HEIGHT = 456f
private const val FIRE_LOOP_MS = 1584f

// The sparks of the fire: [place, size, sway, turn, birth], each from 0 to 1.
private val SPARKS = arrayOf(
  floatArrayOf(0.750f, 0.029f, 0.928f, 0.601f, 0.009f),
  floatArrayOf(0.687f, 0.511f, 0.275f, 0.369f, 0.128f),
  floatArrayOf(0.965f, 0.549f, 0.205f, 0.817f, 0.177f),
  floatArrayOf(0.185f, 0.802f, 0.129f, 0.235f, 0.234f),
  floatArrayOf(0.921f, 0.148f, 0.202f, 0.430f, 0.301f),
  floatArrayOf(0.014f, 0.469f, 0.697f, 0.346f, 0.358f),
  floatArrayOf(0.143f, 0.691f, 0.034f, 0.460f, 0.471f),
  floatArrayOf(0.308f, 0.173f, 0.839f, 0.089f, 0.509f),
  floatArrayOf(0.514f, 0.598f, 0.027f, 0.062f, 0.585f),
  floatArrayOf(0.430f, 0.727f, 0.853f, 0.293f, 0.665f),
  floatArrayOf(0.856f, 0.341f, 0.314f, 0.941f, 0.717f),
  floatArrayOf(0.386f, 0.845f, 0.546f, 0.245f, 0.835f),
  floatArrayOf(0.281f, 0.626f, 0.443f, 0.150f, 0.921f),
  floatArrayOf(0.574f, 0.163f, 0.144f, 0.359f, 0.954f)
)

private const val TRAIL = 10

private const val HEAT_WIDTH = 214
private const val HEAT_HEIGHT = 153
private const val MAX_SPRITES = 64
private const val FLOATS_PER_CORNER = 8

// The sheet, read on the side while the graphics start.
internal class Sheet(resources: Resources) : FutureTask<Bitmap>(Callable {
  val options = BitmapFactory.Options().apply {
    inScaled = false
    // Half the size is enough for the screens of the smallest phones.
    inSampleSize = if (resources.displayMetrics.widthPixels * 0.68f <= CANVAS_SIZE) 2 else 1
  }
  BitmapFactory.decodeResource(resources, R.drawable.ignis, options)
}) {
  init {
    Thread(this).start()
  }
}

// Draws every moment of the opening with OpenGL.
internal class Painter(resources: Resources, sheet: Sheet) {
  // How many pixels a point takes.
  private val dp = resources.displayMetrics.density
  private var width = 0f
  private var height = 0f

  // Where he stands before he flies away.
  private var spot = Spot(0f, 0f, 0f)
  private val centreX get() = width / 2
  private val centreY get() = spot.y + spot.size / 2

  private val heat = Program(BOX, HEAT)
  private val flames = Program(BOX, FLAMES)
  private val ring = Program(BOX, RING)
  private val sprite = Program(SPRITE, PICTURE)

  private val windTexture = texture(GL_NEAREST)
  private val heatTexture: Int
  private val heatTarget = IntArray(1)
  private val sheetTexture: Int

  private val corners = ByteBuffer.allocateDirect(MAX_SPRITES * 4 * FLOATS_PER_CORNER * 4).order(ByteOrder.nativeOrder()).asFloatBuffer()
  private val order = ByteBuffer.allocateDirect(MAX_SPRITES * 6 * 2).order(ByteOrder.nativeOrder()).asShortBuffer()
  private val points = FloatArray(8)

  private val bird = Matrix()
  private val joint = Matrix()
  private val neck = Matrix()

  init {
    val wind = resources.openRawResource(R.raw.wind).use { it.readBytes() }
    glPixelStorei(GL_UNPACK_ALIGNMENT, 1)
    val directions = ByteBuffer.allocateDirect(wind.size).put(wind).apply { flip() }
    glTexImage2D(GL_TEXTURE_2D, 0, GL_RGB8, 35, wind.size / 3 / 35, 0, GL_RGB, GL_UNSIGNED_BYTE, directions)

    heatTexture = texture(GL_LINEAR)
    glTexStorage2D(GL_TEXTURE_2D, 1, GL_RGB10_A2, HEAT_WIDTH, HEAT_HEIGHT)
    glGenFramebuffers(1, heatTarget, 0)
    glBindFramebuffer(GL_FRAMEBUFFER, heatTarget[0])
    glFramebufferTexture2D(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, heatTexture, 0)
    check(glCheckFramebufferStatus(GL_FRAMEBUFFER) == GL_FRAMEBUFFER_COMPLETE)
    glBindFramebuffer(GL_FRAMEBUFFER, 0)

    sheetTexture = texture(GL_LINEAR)
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_LINEAR_MIPMAP_LINEAR)
    val picture = sheet.get()
    GLUtils.texImage2D(GL_TEXTURE_2D, 0, picture, 0)
    glGenerateMipmap(GL_TEXTURE_2D)
    picture.recycle()

    for (i in 0 until MAX_SPRITES) for (corner in intArrayOf(0, 1, 2, 2, 1, 3)) order.put((i * 4 + corner).toShort())
    order.flip()

    glEnable(GL_BLEND)
    glBlendFunc(GL_ONE, GL_ONE_MINUS_SRC_ALPHA)
    glEnableVertexAttribArray(0)
    glEnableVertexAttribArray(1)
  }

  fun resize(width: Int, height: Int) {
    this.width = width.toFloat()
    this.height = height.toFloat()
    val size = min(width * 0.68f, height * 0.4f)
    spot = Spot((width - size) / 2, height * 0.43f - size / 2, size)
  }

  // `target` is the picture he flies to, and `there` the square of his whole drawing in it.
  fun draw(clock: Clock, target: Spot?, there: Spot?) {
    val t = clock.time
    val f = clock.flight
    val way = if (there == null) Move(0f, 0f, 1f) else flightTo(spot, there)

    drawHeat(t)
    val night = 1 - seg(f, 0.25f, 0.7f)
    glClearColor(0.0549f * night, 0.0588f * night, 0.0706f * night, night)
    glClear(GL_COLOR_BUFFER_BIT)

    drawFire(t, f)
    val opened = seg(t, SPREAD + 40, SPREAD + 760)
    if (opened > 0 && opened < 1) drawRing(spot, mix(0.4f, 1.75f, smooth(opened)), 0.7f * (1 - opened))
    addBurst(GOLD_RING, GOLD, 50f, t)
    addBurst(ORANGE_RING, ORANGE, 130f, t)
    if (f > 0) addTrail(way, f)
    if (t > 0) addIgnis(way, clock)
    paint()
    val landed = seg(f, ARRIVAL, 1f)
    if (target != null && landed > 0) drawRing(target, mix(1f, 1.9f, landed), 0.8f * (1 - landed))
  }

  private fun drawHeat(t: Float) {
    glBindFramebuffer(GL_FRAMEBUFFER, heatTarget[0])
    glViewport(0, 0, HEAT_WIDTH, HEAT_HEIGHT)
    glDisable(GL_BLEND)
    heat.use()
    glUniform1f(heat["time"], t / FIRE_LOOP_MS)
    glBindTexture(GL_TEXTURE_2D, windTexture)
    box(heat, -1f, -1f, 1f, 1f)
    glEnable(GL_BLEND)
    glBindFramebuffer(GL_FRAMEBUFFER, 0)
    glViewport(0, 0, width.toInt(), height.toInt())
  }

  private fun drawFire(t: Float, f: Float) {
    val tall = width * FIRE_HEIGHT / FIRE_WIDTH
    val sunk = (0.7f * (1 - slowDown(seg(t, 0f, 800f))) + smooth(seg(f, 0.04f, 0.5f))) * tall
    // He draws the flames up as he leaps, and his first beat presses them down.
    val pull = 1 + 0.28f * bump(seg(t, LEAP, SPREAD + 300)) - 0.2f * bump(seg(f, 0f, 0.3f))
    if (sunk >= tall * pull) return

    flames.use()
    glBindTexture(GL_TEXTURE_2D, heatTexture)
    box(flames, -1f, -1 - 2 * sunk / height, 1f, -1 + 2 * (tall * pull - sunk) / height)

    val loop = t / FIRE_LOOP_MS
    bird.setTranslate(0f, -FIRE_HEIGHT)
    bird.postScale(width / FIRE_WIDTH, width / FIRE_WIDTH * pull)
    bird.postTranslate(0f, height + sunk)
    SPARKS.forEachIndexed { i, (place, big, sway, turn, birth) ->
      val life = (loop + birth) % 1
      val scale = (0.30f + 0.30f * big) * (1 - 0.55f * life) * 1.56f * 0.62f
      joint.set(bird)
      joint.preTranslate(
        (0.06f + 0.88f * place + 0.028f * sin(TURN * (loop + sway))) * FIRE_WIDTH,
        (0.80f - 0.76f * life) * FIRE_HEIGHT
      )
      joint.preRotate(degrees(0.25f * sin(TURN * (loop + turn))))
      joint.preScale(scale, scale)
      joint.preTranslate(0f, 25f)
      add(Art.SPARK, joint, min(1f, 1.6f * bump(life)), if (i % 3 == 0) ORANGE else GOLD)
    }
    paint()
  }

  private fun addBurst(drops: FloatArray, tint: Int, delay: Float, t: Float) {
    val age = seg(t, SPREAD + delay, SPREAD + delay + 860)
    if (age == 0f || age == 1f) return
    val scale = spot.size / 2 * 3.7f / 1000 * (0.3f + 0.7f * slowDown(age))
    for (i in drops.indices step 3) {
      joint.setTranslate(centreX, centreY + 40 * dp * age * age)
      joint.preRotate((delay - 90) * 0.3f * slowDown(age) + drops[i])
      joint.preScale(scale, scale)
      joint.preTranslate(0f, -drops[i + 1])
      joint.preScale(drops[i + 2], drops[i + 2])
      add(Art.SPARK, joint, 1 - age, tint)
    }
  }

  // Left behind at points of the way, they fall and go out.
  private fun addTrail(way: Move, f: Float) {
    for (i in 0 until TRAIL) {
      val born = mix(0.16f, 0.7f, i / TRAIL.toFloat())
      val age = seg(f, born, born + 0.28f)
      if (age == 0f || age == 1f) continue
      val side = if (i % 2 == 1) 1 else -1
      val u = smooth(seg(born, 0.09f, ARRIVAL))
      val at = curve(way, u, width)
      val small = mix(1f, min(1f, way.scale * 1.6f), smooth(u))
      val scale = mix(0.5f, 1.2f, small) * (1 - 0.7f * age) * 0.375f * dp
      joint.setTranslate(
        centreX + at.x + side * small * (22 + 26 * age) * dp,
        centreY + 0.5f * dp + at.y + small * (40 + 80 * age * age) * dp
      )
      joint.preRotate(side * 40 * age)
      joint.preScale(scale, scale)
      joint.preTranslate(0f, 24f)
      add(Art.SPARK, joint, 1 - age * age, GOLD)
    }
  }

  private fun addIgnis(way: Move, clock: Clock) {
    val t = clock.time
    val f = clock.flight
    val alpha = 1 - seg(f, ARRIVAL - 0.03f, ARRIVAL + 0.03f)
    if (alpha == 0f) return

    val u = smooth(seg(f, 0.09f, ARRIVAL))
    val at = curve(way, u, width)
    val leap = overshoot(seg(t, LEAP, LEAP + 760), 1.25f)
    // Long as he shoots up, short as he stops and as he crouches to take off.
    val stretch = 1 + 0.24f * bump(seg(t, LEAP, LEAP + 480)) - 0.08f * bump(seg(t, LEAP + 480, LEAP + 800)) -
      0.1f * bump(seg(f, 0f, 0.15f))
    // On the short way to a big picture he keeps facing us.
    val turned = max(-1f, min(1f, at.turn / (width * 0.3f)))
    val facing = if (u == 0f || way.scale >= 0.5f) 1f else mix(turned, 1f, seg(u, 0.88f, 1f))
    val nose = max(-24f, min(14f, -at.climb / height * 26)) * bump(u)
    val bob = 5 * dp * sin(clock.beat) * (1 - u)
    val scale = mix(1f, way.scale, smooth(u)) * spot.size / CANVAS_SIZE
    bird.setTranslate(
      centreX + at.x,
      centreY + at.y + (1 - leap) * height * 0.78f + 14 * dp * bump(seg(f, 0f, 0.15f)) + bob
    )
    bird.preRotate(nose * facing)
    bird.preScale(scale * facing / stretch, scale * stretch)
    bird.preTranslate(-CANVAS_X - CANVAS_SIZE / 2, -CANVAS_Y - CANVAS_SIZE / 2)

    // The wings hang behind him as he shoots up, open one feather after another, and
    // beat with the tips always a little late.
    val beating = seg(f, 0f, 0.12f) * (1 - seg(f, 0.6f, 0.78f))
    val tuck = seg(f, 0.58f, 0.8f)
    for (feather in FEATHERS) {
      val from = SPREAD + feather.order * 38
      val open = overshoot(seg(t, from, from + 560), 1.9f)
      val flap = sin(clock.beat - feather.order * 0.32f) * mix(3f, 27f, beating)
      val long = feather.length / 300 * mix(0.6f, 1f, open) * (1 - 0.55f * tuck)
      joint.set(bird)
      joint.preTranslate(feather.x, feather.y)
      joint.preRotate(feather.side * (mix(132 + feather.angle * 0.3f, feather.angle, open) - flap))
      joint.preScale(long, long)
      add(feather.art, joint, alpha)
    }

    // He looks up as he leaps, and nods once he is there.
    val look = -15 * bump(seg(t, LEAP, SPREAD + 260)) + 7 * bump(seg(t, SPREAD + 200, SPREAD + 620))
    neck.set(bird)
    neck.preRotate((look + 2 * sin(clock.beat * 0.5f)) * (1 - seg(f, 0.6f, 0.8f)), NECK_X, NECK_Y)

    val up = overshoot(seg(t, SPREAD - 80, SPREAD + 420), 2.4f)
    val wind = 22 * bump(seg(f, 0.05f, 0.75f))
    for (flame in CREST) {
      val long = flame.length / 100
      joint.set(neck)
      joint.preTranslate(flame.x, flame.y)
      joint.preRotate(flame.angle * mix(1.5f, 1f, up) + 5 * sin(t / 120 + flame.angle) - wind)
      joint.preScale(long, long * (mix(0.55f, 1f, up) + 0.07f * sin(t / 90 + flame.angle)))
      add(flame.art, joint, alpha)
    }

    add(Art.TRUNK, bird, alpha)
    add(Art.HEAD, neck, alpha)
    val smile = seg(t, SPREAD + 120, SPREAD + 190) * (1 - seg(f, 0.02f, 0.08f))
    for ((eye, openness) in arrayOf(Art.EYE to 1 - smile, Art.JOY to smile)) {
      if (openness == 0f) continue
      joint.set(neck)
      joint.preTranslate(342f, 152f)
      joint.preScale(1f, openness)
      add(eye, joint, alpha)
    }
  }

  private fun add(art: Art, place: Matrix, alpha: Float, tint: Int = WHITE) {
    points[0] = art.x
    points[1] = art.y
    points[2] = art.x + art.width
    points[3] = art.y
    points[4] = art.x
    points[5] = art.y + art.height
    points[6] = art.x + art.width
    points[7] = art.y + art.height
    place.mapPoints(points)
    val red = (tint shr 16 and 255) / 255f * alpha
    val green = (tint shr 8 and 255) / 255f * alpha
    val blue = (tint and 255) / 255f * alpha
    for (i in 0 until 4) {
      corners.put(points[2 * i]).put(points[2 * i + 1])
        .put((art.column + (i and 1) * art.width * 2) / SHEET_WIDTH)
        .put((art.row + (i shr 1) * art.height * 2) / SHEET_HEIGHT)
        .put(red).put(green).put(blue).put(alpha)
    }
  }

  // Draws what has been added.
  private fun paint() {
    val count = corners.position() / (4 * FLOATS_PER_CORNER)
    if (count == 0) return
    sprite.use()
    glUniform2f(sprite["screen"], width, height)
    glBindTexture(GL_TEXTURE_2D, sheetTexture)
    corners.position(0)
    glVertexAttribPointer(0, 4, GL_FLOAT, false, FLOATS_PER_CORNER * 4, corners)
    corners.position(4)
    glVertexAttribPointer(1, 4, GL_FLOAT, false, FLOATS_PER_CORNER * 4, corners)
    glDrawElements(GL_TRIANGLES, count * 6, GL_UNSIGNED_SHORT, order)
    corners.clear()
  }

  private fun drawRing(around: Spot, scale: Float, alpha: Float) {
    val radius = around.size / 2 * scale
    val x = around.x + around.size / 2
    val y = around.y + around.size / 2
    ring.use()
    glUniform1f(ring["radius"], radius)
    glUniform1f(ring["border"], 2 * dp * scale)
    glUniform4f(ring["paint"], alpha, 0.788f * alpha, 0.290f * alpha, alpha)
    box(
      ring,
      (x - radius) / width * 2 - 1,
      1 - (y + radius) / height * 2,
      (x + radius) / width * 2 - 1,
      1 - (y - radius) / height * 2
    )
  }

  private fun box(program: Program, left: Float, bottom: Float, right: Float, top: Float) {
    glUniform4f(program["box"], left, bottom, right, top)
    glDrawArrays(GL_TRIANGLE_STRIP, 0, 4)
  }

  private fun degrees(radians: Float) = radians * 180 / PI.toFloat()

  private fun texture(filter: Int): Int {
    val id = IntArray(1)
    glGenTextures(1, id, 0)
    glBindTexture(GL_TEXTURE_2D, id[0])
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, filter)
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, filter)
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE)
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE)
    return id[0]
  }
}

private class Program(vertex: String, fragment: String) {
  private val id = glCreateProgram()
  private val places = HashMap<String, Int>()

  init {
    for ((kind, source) in arrayOf(GL_VERTEX_SHADER to vertex, GL_FRAGMENT_SHADER to fragment)) {
      val shader = glCreateShader(kind)
      glShaderSource(shader, source)
      glCompileShader(shader)
      glAttachShader(id, shader)
    }
    glLinkProgram(id)
    val linked = IntArray(1)
    glGetProgramiv(id, GL_LINK_STATUS, linked, 0)
    check(linked[0] == GL_TRUE) { glGetProgramInfoLog(id) }
  }

  fun use() = glUseProgram(id)

  operator fun get(name: String) = places.getOrPut(name) { glGetUniformLocation(id, name) }
}
