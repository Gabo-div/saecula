package expo.modules.opening

// A rectangle, with `at` going from 0 to 1 to the right and upwards.
internal const val BOX = """#version 300 es
uniform vec4 box;
out vec2 at;
void main() {
  at = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  gl_Position = vec4(mix(box.xy, box.zw, at), 0., 1.);
}"""

// How hot every point of the fire is, kept small because it has no sharp edges. The
// noise climbs through its own periods, so it never starts over.
internal const val HEAT = """#version 300 es
precision highp float;
precision highp int;
uniform sampler2D wind;
uniform float time;
in vec2 at;
out vec4 heat;
int around(int a, int n) { return (a % n + n) % n; }
float noise(vec3 p, int row, int ny, int nz) {
  ivec3 cell = ivec3(floor(p));
  vec3 f = fract(p);
  vec3 w = f * f * f * (f * (f * 6. - 15.) + 10.);
  float sum = 0.;
  for (int n = 0; n < 8; n++) {
    ivec3 corner = ivec3(n & 1, (n >> 1) & 1, n >> 2);
    ivec3 q = cell + corner;
    vec3 blows = texelFetch(wind, ivec2(q.x, row + around(q.z, nz) * ny + around(q.y, ny)), 0).xyz * 2. - 1.;
    vec3 k = mix(1. - w, w, vec3(corner));
    sum += dot(blows, f - vec3(corner)) * k.x * k.y * k.z;
  }
  return sum;
}
void main() {
  float y = at.y;
  float x = at.x + .051 * noise(vec3(at.x * 3.7, y * 1.5 - 2. * time, 3. * time), 64, 2, 3) * (.35 + y);
  float flames = .95 * noise(vec3(x * 8.7 + 3., y * 1.35 - 2. * time, 3. * time), 0, 3, 4)
    + .55 * noise(vec3(x * 16.7 + 3., y * 2.3 - 4. * time, 4. * time + .5), 12, 4, 4)
    + .22 * noise(vec3(x * 28. + 3., y * 5.5 - 6. * time, 6. * time), 28, 6, 6);
  float middle = .1 * cos((at.x - .5) * 3.14159);
  float top = max(0., y - .74);
  float value = flames * (.6 + .95 * y) + .92 + middle - 1.42 * pow(y, .92) - 7. * top * top;
  heat = vec4((value + .6) / 2.2);
}"""

// The heat cut into flat bands of colour.
internal const val FLAMES = """#version 300 es
precision highp float;
uniform sampler2D heat;
in vec2 at;
out vec4 color;
float heatAt(vec2 p) {
  vec2 size = vec2(textureSize(heat, 0));
  vec2 middle = floor(p * size - .5) + .5;
  vec2 f = p * size - middle;
  vec2 w0 = f * (-.5 + f * (1. - .5 * f));
  vec2 w1 = 1. + f * f * (1.5 * f - 2.5);
  vec2 w2 = f * (.5 + f * (2. - 1.5 * f));
  vec2 w3 = f * f * (.5 * f - .5);
  vec2 w12 = w1 + w2;
  vec2 p0 = (middle - 1.) / size, p12 = (middle + w2 / w12) / size, p3 = (middle + 2.) / size;
  return (texture(heat, p0).r * w0.x + texture(heat, vec2(p12.x, p0.y)).r * w12.x + texture(heat, vec2(p3.x, p0.y)).r * w3.x) * w0.y
    + (texture(heat, vec2(p0.x, p12.y)).r * w0.x + texture(heat, p12).r * w12.x + texture(heat, vec2(p3.x, p12.y)).r * w3.x) * w12.y
    + (texture(heat, vec2(p0.x, p3.y)).r * w0.x + texture(heat, vec2(p12.x, p3.y)).r * w12.x + texture(heat, p3).r * w3.x) * w3.y;
}
void main() {
  float value = heatAt(at) * 2.2 - .6;
  float soft = 1.2 * length(vec2(dFdx(value), dFdy(value))) + 1e-4;
  #define BAND(from) clamp((value - from) / soft + .5, 0., 1.)
  vec3 c = vec3(.165, .071, .059);
  c = mix(c, vec3(.416, .110, .078), BAND(.15));
  c = mix(c, vec3(.690, .184, .094), BAND(.33));
  c = mix(c, vec3(.886, .353, .122), BAND(.55));
  c = mix(c, vec3(.973, .561, .173), BAND(.80));
  c = mix(c, vec3(1., .753, .290), BAND(1.04));
  color = vec4(c, 1.) * BAND(0.);
}"""

internal const val RING = """#version 300 es
precision highp float;
uniform float radius;
uniform float border;
uniform vec4 paint;
in vec2 at;
out vec4 color;
void main() {
  float away = length(at - .5) * 2. * radius;
  color = paint * clamp(radius - away, 0., 1.) * clamp(away - radius + border + 1., 0., 1.);
}"""

internal const val SPRITE = """#version 300 es
uniform vec2 screen;
layout(location = 0) in vec4 place;
layout(location = 1) in vec4 paint;
out vec2 at;
out vec4 tint;
void main() {
  at = place.zw;
  tint = paint;
  gl_Position = vec4(place.x / screen.x * 2. - 1., 1. - place.y / screen.y * 2., 0., 1.);
}"""

internal const val PICTURE = """#version 300 es
precision mediump float;
uniform sampler2D sheet;
in vec2 at;
in vec4 tint;
out vec4 color;
// A little sharper than the size asks for.
void main() { color = texture(sheet, at, -.5) * tint; }"""
