// The Protoverse's shaders. Three passes make a picture. The first asks what the light can see, for
// the shadows. The second draws what everything is (its colour, which way it faces, how near it is
// and whose it is) without lighting any of it. The last lights every pixel once, from that.
//
// Nobody in the crowd is a sprite or a mesh. A person is a list of round shapes on a skeleton, and
// for every pixel the graphics card works out where the line of sight meets each shape. So they're
// solid from any side, and take light and shadow like everything else.
//
// Two spaces: `ground` is (screen right, up, toward us along the floor), all in texels, and `view`
// is that seen from above: (right, up the screen, nearness).

import { BODY_PARTS, EYES, HAIR_PARTS, MARKS, OUTFITS } from './figure.ts'
import { HEIGHT_GLSL, SIDE } from './space.ts'
import { TILE, TILE_INKS } from './tiles.ts'

export const LAMPS = 24

const COMMON = `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;
precision highp usampler2DArray;
/** Turns ground into view: ours, or the light's. */
uniform mat3 view;
/** The middle of the picture in view, and half its size. */
uniform vec2 middle_;
uniform vec2 half_;
vec3 groundOf(vec3 at) { return vec3((at.x - at.y) * 8.0, at.z / 0.8660254, (at.x + at.y) * 8.0); }
vec4 clipOf(vec3 seen) { return vec4((seen.xy - middle_) / half_, -seen.z / 1200.0, 1.0); }
float ditherAt(vec2 texel) {
  ivec2 p = ivec2(floor(texel)) & 7;
  int value = 0;
  for (int bit = 0; bit < 3; bit++) value = value * 4 + ((((p.x >> bit) ^ (p.y >> bit)) & 1) * 2 + ((p.y >> bit) & 1));
  return (float(value) + 0.5) / 64.0;
}`

/** What the second pass leaves behind. The last number of \`what\` is how it's lit: 0 by itself, a quarter for a rim that glows, a half for the sea, and 1 for the rest. */
const LEAVES = `
layout(location = 0) out vec4 what;
layout(location = 1) out vec4 shape;
void leave(vec3 color, float how, vec3 facing, int who) {
  vec3 n = facing / (abs(facing.x) + abs(facing.y) + abs(facing.z));
  vec2 flat_ = n.z >= 0.0 ? n.xy : (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0);
  what = vec4(color, how);
  shape = vec4(flat_ * 0.5 + 0.5, float(who & 255) / 255.0, float(who >> 8) / 255.0);
}`

export const GROUND = [
  `${COMMON}
uniform sampler2D cells;
${HEIGHT_GLSL}
layout(location = 0) in vec4 corner; // across the block, into it, 1 at the top, and which face
out vec2 inBlock;
out vec2 texel;
flat out vec2 place;
flat out float face;
flat out float ink;
flat out float level;
flat out float lift;
out float below;
void main() {
  ivec2 cell = ivec2(gl_InstanceID % ${SIDE}, gl_InstanceID / ${SIDE});
  vec2 low = vec2(cell) - ${(SIDE / 2).toFixed(1)};
  place = low + 0.5;
  vec4 data = texelFetch(cells, cell, 0);
  float height = floor(heightOf(data, place) + 0.5);
  vec3 at = vec3(low + corner.xy, corner.z > 0.5 ? height : height - 30.0);
  ink = progressAt(place) > 0.5 ? data.w : data.z;
  lift = liftAt(place);
  level = height - lift;
  face = corner.w;
  inBlock = corner.xy;
  below = height - at.z;
  vec3 seen = view * groundOf(at);
  texel = seen.xy;
  gl_Position = clipOf(seen);
}`,
  `${COMMON}
${LEAVES}
uniform vec3 inks[8];
uniform float reach;
in vec2 inBlock;
in vec2 texel;
flat in vec2 place;
flat in float face;
flat in float ink;
flat in float level;
flat in float lift;
in float below;
const vec3 HARBOR = vec3(12.0, 29.0, 39.0) / 255.0;
const vec3 NAVY = vec3(24.0, 48.0, 62.0) / 255.0;
const vec3 EDGE = vec3(35.0, 66.0, 84.0) / 255.0;
const vec3 ROYAL = vec3(19.0, 60.0, 220.0) / 255.0;
const vec3 BLUE = vec3(18.0, 128.0, 205.0) / 255.0;
void main() {
  // Fixed to the ground and not to the screen, or the pattern would crawl as you walk.
  float grain = ditherAt(texel);
  // The world ends in the dark, a square at a time.
  if (smoothstep(reach + 2.0, reach + 17.0, length(place)) > grain * 0.98 + 0.01) discard;
  float kind = floor(ink);
  bool rim = kind > 0.5 && fract(ink) < 0.25;
  vec3 light = inks[int(kind)];
  vec3 facing = face < 0.5 ? vec3(0.0, 1.0, 0.0) : vec3(face > 1.5 ? 0.7071 : -0.7071, 0.0, 0.7071);
  bool line = inBlock.x > 0.88 || inBlock.y > 0.88;
  if (kind < 0.5) {
    float swell = clamp((level + 3.2) / 6.4 + lift * 0.16, 0.0, 1.5);
    vec3 color = swell < 0.55 ? HARBOR : swell < 0.72 ? (grain < (swell - 0.55) * 2.4 ? ROYAL * 0.8 : HARBOR) : swell < 0.93 ? mix(HARBOR, ROYAL, 0.55) : swell < 1.12 ? ROYAL * 0.9 : BLUE;
    leave(face > 0.5 ? mix(HARBOR, color, 0.4) : color, 0.5, facing, 0);
  } else if (face < 0.5) {
    if (rim) leave(line ? light * 0.86 : light, 0.25, facing, 0);
    else leave(grain < lift * 0.09 ? light : line ? EDGE : NAVY, 1.0, facing, 0);
  } else {
    float shade = face > 1.5 ? 0.66 : 0.42;
    leave(below < 7.0 ? light * shade : grain < 1.0 - (below - 7.0) / 9.0 ? light * shade * 0.7 : HARBOR, 0.25, facing, 0);
  }
}`,
] as const

const PARTS = BODY_PARTS + HAIR_PARTS

export const FIGURES = [
  `${COMMON}
layout(location = 1) in vec3 at;
layout(location = 2) in vec4 pose; // the frame they're leaving, the one they're coming to, how far between, and which way they face
layout(location = 3) in float dim;
layout(location = 4) in vec2 kit; // hair, outfit
uniform sampler2D poses;
uniform sampler2D parts;
uniform float time;
uniform float snap;
out vec2 on;
flat out vec3 from;
flat out vec3 to;
flat out vec3 size;
flat out mat3 axes;
flat out ivec4 look; // kind, mark, pattern, second mark
flat out float base;
flat out ivec2 who; // their number, and whether they're set back
mat3 turned(vec3 by) {
  vec3 c = cos(by), s = sin(by);
  mat3 pitch = mat3(1, 0, 0, 0, c.x, s.x, 0, -s.x, c.x);
  mat3 yaw = mat3(c.y, 0, -s.y, 0, 1, 0, s.y, 0, c.y);
  mat3 roll = mat3(c.z, s.z, 0, -s.z, c.z, 0, 0, 0, 1);
  return yaw * pitch * roll;
}
void joint(int which, out vec4 place, out mat3 turn) {
  ivec2 a = ivec2(which * 2, int(pose.x)), b = ivec2(which * 2, int(pose.y));
  place = mix(texelFetch(poses, a, 0), texelFetch(poses, b, 0), pose.z);
  turn = turned(mix(texelFetch(poses, a + ivec2(1, 0), 0).xyz, texelFetch(poses, b + ivec2(1, 0), 0).xyz, pose.z));
}
void main() {
  int part = gl_VertexID / 6;
  int which = gl_VertexID % 6;
  vec2 corner = vec2(which == 1 || which == 2 || which == 4 ? 1.0 : -1.0, which == 2 || which == 4 || which == 5 ? 1.0 : -1.0);
  bool body = part < ${BODY_PARTS};
  ivec2 cell = body ? ivec2(part * 4, int(kit.y)) : ivec2((part - ${BODY_PARTS}) * 4, ${OUTFITS.length} + int(kit.x));
  vec4 shape = texelFetch(parts, cell + ivec2(2, 0), 0);
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  int kind = int(shape.w);
  if (kind == 0) return;
  int faces = int(texelFetch(parts, cell + ivec2(3, 0), 0).w);
  if (faces != 0 && ((faces >> int(dim * 0.5)) & 1) == 0) return;
  vec4 start = texelFetch(parts, cell, 0), end = texelFetch(parts, cell + ivec2(1, 0), 0), ink = texelFetch(parts, cell + ivec2(3, 0), 0);
  vec4 placeA; mat3 turnA;
  joint(int(start.w), placeA, turnA);
  if (placeA.w < 0.02) return;
  float c = cos(pose.w), s = sin(pose.w);
  // Figure to ground (across, up, toward us) to view.
  mat3 seen = view * mat3(c, 0, -s, 0, 1, 0, s, 0, c);
  from = seen * (placeA.xyz + turnA * (start.xyz * placeA.w));
  axes = seen * turnA;
  size = shape.xyz * placeA.w;
  to = from;
  vec3 anchor = view * groundOf(at);
  // Whole texels for where they stand, so their outline doesn't boil as they cross the ground.
  if (snap > 0.5) anchor.xy = floor(anchor.xy + 0.5);
  float around = 0.0;
  if (kind == 1) {
    vec4 placeB; mat3 turnB;
    joint(int(end.w), placeB, turnB);
    to = seen * (placeB.xyz + turnB * (end.xyz * placeB.w));
    around = max(size.x, size.y);
  } else if (kind == 2) around = max(size.x, max(size.y, size.z));
  else if (kind == 3) around = length(size);
  if (kind == 4) {
    // Eyes and the like are marks on the pixel grid. They're there when their spot faces us.
    vec3 out_ = normalize(axes * (start.xyz * vec3(1.0, 0.35, 1.0)));
    if (snap < 0.5 || out_.z < 0.2) return;
    float shut = step(fract((time + float(gl_InstanceID) * 1.37) / 3.7), 0.035);
    if (part < ${EYES} && shut > 0.5) size.y = 1.0;
    vec2 low = floor(from.xy - shape.xy * 0.5 + 0.5) + (part < ${EYES} && shut > 0.5 ? vec2(0.0, floor(shape.y * 0.5)) : vec2(0.0));
    on = low + (corner * 0.5 + 0.5) * size.xy;
    from.z += 1.5;
    axes[0] = out_;
  } else {
    vec2 low = min(from.xy, to.xy) - around - 1.0, high = max(from.xy, to.xy) + around + 1.0;
    on = mix(low, high, corner * 0.5 + 0.5);
  }
  look = ivec4(kind, int(ink.x), int(ink.y), int(ink.z));
  base = anchor.z;
  who = ivec2(gl_InstanceID, mod(dim, 2.0) > 0.5 ? 1 : 0);
  gl_Position = clipOf(vec3(anchor.xy + on, anchor.z));
}`,
  `${COMMON}
${LEAVES}
uniform sampler2D looks;
uniform vec3 cards;
in vec2 on;
flat in vec3 from;
flat in vec3 to;
flat in vec3 size;
flat in mat3 axes;
flat in ivec4 look;
flat in float base;
flat in ivec2 who;
/** Where the line of sight first meets a capsule with an end of each size: how near, and which way it faces there. */
vec4 cone(vec2 p) {
  vec3 start = vec3(p, max(from.z, to.z) + 40.0), ba = to - from, oa = start - from, ob = start - to;
  float ra = size.x, rb = size.y, rr = ra - rb;
  float m0 = dot(ba, ba), m1 = dot(ba, oa), m2 = -ba.z, m3 = -oa.z, m5 = dot(oa, oa), m6 = -ob.z, m7 = dot(ob, ob);
  float d2 = m0 - rr * rr;
  if (d2 > 0.001) {
    float k2 = d2 - m2 * m2, k1 = d2 * m3 - m1 * m2 + m2 * rr * ra, k0 = d2 * m5 - m1 * m1 + m1 * rr * ra * 2.0 - m0 * ra * ra;
    float h = k1 * k1 - k0 * k2;
    if (h >= 0.0 && abs(k2) > 0.0001) {
      float t = (-sqrt(h) - k1) / k2;
      float y = m1 - ra * rr + t * m2;
      if (y > 0.0 && y < d2) return vec4(normalize(d2 * (oa - vec3(0.0, 0.0, t)) - ba * y), start.z - t);
    }
  }
  float h1 = m3 * m3 - m5 + ra * ra, h2 = m6 * m6 - m7 + rb * rb;
  if (max(h1, h2) < 0.0) discard;
  float t1 = h1 > 0.0 ? -m3 - sqrt(h1) : 1e9, t2 = h2 > 0.0 ? -m6 - sqrt(h2) : 1e9;
  return t1 < t2 ? vec4((oa - vec3(0.0, 0.0, t1)) / ra, start.z - t1) : vec4((ob - vec3(0.0, 0.0, t2)) / rb, start.z - t2);
}
void main() {
  vec4 hit; // facing, and how near
  vec3 inside = transpose(axes) * (vec3(on, 0.0) - from), along = transpose(axes) * vec3(0.0, 0.0, 1.0);
  if (look.x == 1) hit = cone(on);
  else if (look.x == 2) {
    vec3 o = inside / size, d = along / size;
    float a = dot(d, d), b = dot(o, d), c = dot(o, o) - 1.0, h = b * b - a * c;
    if (h < 0.0) discard;
    float t = (-b + sqrt(h)) / a;
    hit = vec4(normalize(axes * ((o + t * d) / size)), t);
  } else if (look.x == 3) {
    // Where the line crosses each pair of sides, kept off dividing by nothing.
    vec3 way = vec3(along.x < 0.0 ? -1.0 : 1.0, along.y < 0.0 ? -1.0 : 1.0, along.z < 0.0 ? -1.0 : 1.0);
    vec3 slow = way * max(abs(along), vec3(0.0001));
    vec3 leaves = (way * size - inside) / slow, enters = (-way * size - inside) / slow;
    float t = min(leaves.x, min(leaves.y, leaves.z));
    if (t < max(enters.x, max(enters.y, enters.z))) discard;
    vec3 side = way * step(leaves, vec3(t));
    hit = vec4(normalize(axes * side), t);
  } else hit = vec4(axes[0], from.z);
  int mark = look.y;
  if (look.z > 0) {
    vec3 p = transpose(axes) * (vec3(on, hit.w) - from);
    if (look.z == 1 && fract(p.y / 6.0) < 0.5) mark = look.w;
    if (look.z == 2 && abs(p.x) < 0.8 && p.z > 0.0) mark = look.w;
    if (look.z == 3) {
      vec3 q = floor(p / 1.9);
      if (fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453) < 0.33) mark = look.w;
    }
  }
  vec3 color = texelFetch(looks, ivec2(mark, who.x), 0).rgb;
  if (cards.r > 0.0 && mark == ${MARKS.indexOf('held')}) color = cards;
  if (who.y == 1) color = mix(vec3(dot(color, vec3(0.3, 0.55, 0.15))), color, 0.25) * 0.42;
  gl_FragDepth = 0.5 - (base + hit.w) / 2400.0;
  leave(color, cards.r > 0.0 && mark == ${MARKS.indexOf('held')} ? 0.25 : 1.0, transpose(view) * hit.xyz, who.x + 1);
}`,
] as const

/** The same people for the light's own view of them, where only how near they are matters. */
export const SHADES = [FIGURES[0], FIGURES[1].replace(LEAVES, 'layout(location = 0) out float nothing;\nvoid leave(vec3 color, float how, vec3 facing, int who) { nothing = 0.0; }')] as const

/** Corners each person takes: two triangles a shape. */
export const FIGURE_CORNERS = PARTS * 6

export const TILES = [
  `${COMMON}
layout(location = 0) in vec2 corner;
layout(location = 1) in vec3 at;
layout(location = 2) in vec3 state; // picture, how far in, how bright
out vec2 cell;
flat out vec3 how;
void main() {
  vec2 box = vec2(${TILE.w}.0, ${TILE.h}.0);
  vec3 seen = view * groundOf(at);
  seen.xy = floor(seen.xy + 0.5) + vec2((corner.x - 0.5) * (box.x + 2.0), (1.0 - corner.y) * (box.y + 2.0));
  cell = corner * (box + 2.0) - 1.0;
  how = state;
  gl_Position = clipOf(seen);
}`,
  `${COMMON}
${LEAVES}
uniform usampler2DArray art;
uniform vec3 artInks[${TILE_INKS.length}];
in vec2 cell;
flat in vec3 how;
int inkAt(ivec2 p) {
  if (p.x < 0 || p.y < 0 || p.x >= ${TILE.w} || p.y >= ${TILE.h}) return 0;
  return int(texelFetch(art, ivec3(p, int(how.x)), 0).r);
}
void main() {
  if (ditherAt(cell + 1.0) > how.y) discard;
  ivec2 p = ivec2(floor(cell));
  int ink = inkAt(p);
  if (ink == 0) {
    if (inkAt(p + ivec2(1, 0)) + inkAt(p - ivec2(1, 0)) + inkAt(p + ivec2(0, 1)) + inkAt(p - ivec2(0, 1)) == 0) discard;
    // One people like is lit all round.
    leave(how.z > 0.5 ? vec3(0.984, 0.976, 0.537) : vec3(0.024, 0.063, 0.094), 0.0, vec3(0, 0, 1), 65535);
    return;
  }
  leave(artInks[ink], 0.0, vec3(0, 0, 1), 65535);
}`,
] as const

export const LIGHT = [
  `#version 300 es
layout(location = 0) in vec2 corner;
void main() { gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0); }`,
  `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D what;
uniform sampler2D shape;
uniform sampler2D depth;
uniform sampler2D shadows;
uniform mat3 view;
uniform mat3 lightView;
uniform vec2 middle_;
uniform vec2 half_;
uniform vec2 lightMiddle;
uniform vec2 lightHalf;
uniform float time;
uniform float still;
uniform ivec2 marked; // who's looked at, and who's you
uniform int lampCount;
uniform vec4 lamps[${LAMPS}]; // where, and how far its light goes
uniform vec3 lampInks[${LAMPS}];
out vec4 color;
const vec3 NIGHT = vec3(0.34, 0.42, 0.78);
const vec3 KEY = vec3(1.12, 1.06, 0.98);
const vec3 RIM = vec3(0.55, 0.88, 1.0);
ivec2 edge;
float nearAt(ivec2 p) { return (0.5 - texelFetch(depth, clamp(p, ivec2(0), edge), 0).r) * 2400.0; }
int whoAt(ivec2 p) {
  vec2 id = texelFetch(shape, clamp(p, ivec2(0), edge), 0).ba;
  return int(id.x * 255.0 + 0.5) + int(id.y * 255.0 + 0.5) * 256;
}
vec3 facingAt(ivec2 p) {
  vec2 f = texelFetch(shape, p, 0).rg * 2.0 - 1.0;
  vec3 n = vec3(f, 1.0 - abs(f.x) - abs(f.y));
  float t = max(-n.z, 0.0);
  n.xy += vec2(n.x >= 0.0 ? -t : t, n.y >= 0.0 ? -t : t);
  return normalize(n);
}
/** Where a pixel is, in ground space. */
vec3 placeOf(ivec2 p) { return transpose(view) * vec3((vec2(p) + 0.5) / vec2(edge + 1) * 2.0 * half_ - half_ + middle_, nearAt(p)); }
/** Light for one pixel, in steps and not in slopes, the way a painter of small pictures would. */
vec3 lit(ivec2 p) {
  vec4 it = texelFetch(what, p, 0);
  if (it.a < 0.1) return it.rgb;
  vec3 facing = facingAt(p), at = placeOf(p);
  int who = whoAt(p);
  bool figure = who > 0 && who < 65535;
  vec3 toward = vec3(lightView[0].z, lightView[1].z, lightView[2].z);
  vec3 fromLight = lightView * (at + facing * 1.6);
  vec2 spot = (fromLight.xy - lightMiddle) / lightHalf * 0.5 + 0.5;
  float seen = textureLod(shadows, spot, 0.0).r;
  float open = any(lessThan(spot, vec2(0.0))) || any(greaterThan(spot, vec2(1.0))) || (0.5 - seen) * 2400.0 < fromLight.z + 2.2 ? 1.0 : 0.0;
  float slope = dot(facing, toward);
  float key = slope * open;
  float step_ = figure ? (key > 0.7 ? 1.0 : key > 0.32 ? 0.74 : key > 0.02 ? 0.45 : slope > -0.2 ? 0.2 : 0.06) : open > 0.5 ? 0.62 : 0.12;
  vec3 light = mix(NIGHT, KEY, step_);
  // The tiles and the islands' edges light what's near them.
  for (int i = 0; i < lampCount; i++) {
    vec3 to = lamps[i].xyz - at;
    float far = length(to);
    float power = 1.0 - far / lamps[i].w;
    if (power <= 0.0) continue;
    power = ceil(power * power * max(0.0, dot(facing, to / far) * 0.75 + 0.25) * 6.0) / 6.0;
    light += lampInks[i] * power * (figure ? 0.75 : 1.5);
  }
  if (it.a < 0.4) return it.rgb * mix(vec3(0.86), vec3(1.0), open);
  vec3 result = it.rgb * light;
  if (!figure) return result;
  // A bright edge along the top left where they stand against what's behind, a dark one along the
  // bottom right, and a crease where one part of them passes in front of another.
  float near = nearAt(p);
  bool top = nearAt(p + ivec2(0, 1)) < near - 7.0 || nearAt(p - ivec2(1, 0)) < near - 7.0;
  bool foot = nearAt(p + ivec2(1, 0)) < near - 7.0 || nearAt(p - ivec2(0, 1)) < near - 7.0;
  bool crease = nearAt(p + ivec2(0, 1)) > near + 2.2 || nearAt(p - ivec2(1, 0)) > near + 2.2 || nearAt(p + ivec2(1, 0)) > near + 2.2;
  float bright = dot(it.rgb, vec3(0.33));
  if (top && open > 0.5) result = mix(result, max(result, RIM * (0.45 + bright)), 0.5);
  else if (crease) result *= 0.62;
  else if (foot) result *= 0.7;
  // Shine, on hair and shoes and anything else as round.
  if (dot(facing, normalize(toward + vec3(0.0, 0.5, 0.866))) > 0.965 && open > 0.5) result += 0.13;
  return result;
}
void main() {
  edge = textureSize(what, 0) - 1;
  ivec2 p = ivec2(gl_FragCoord.xy);
  float d = texelFetch(depth, p, 0).r;
  int who = whoAt(p);
  if (d < 1.0) {
    color = vec4(lit(p), 1.0);
    float how = texelFetch(what, p, 0).a;
    if (how > 0.4 && how < 0.6) {
      // The sea gives back whoever stands at its edge: look up the screen for something as far above
      // the water as this pixel is below its foot.
      vec3 at = placeOf(p);
      float sway = still > 0.5 ? 0.0 : floor(sin(at.y + at.x * 0.05 + at.z * 0.21 + time * 1.8) * 1.4 + 0.5);
      int found = 0;
      for (int step_ = 0; step_ < 32; step_++) {
        int up = 3 + step_ * 2;
        ivec2 q = p + ivec2(int(sway), up);
        float kind = texelFetch(what, min(q, edge), 0).a;
        vec3 other = placeOf(min(q, edge));
        if (found == 0 && q.y <= edge.y && (kind < 0.4 || kind > 0.6) && abs((other.y - at.y) * 1.732 - float(up)) < 3.0 && abs(other.z - at.z) < 9.0) found = up;
      }
      if (found > 0) color.rgb = mix(color.rgb, lit(p + ivec2(int(sway), found)) * vec3(0.55, 0.75, 1.0), 0.55 * (1.0 - float(found) / 70.0));
    }
  } else color = vec4(0.0);
  // One line round whoever's being looked at, and round you.
  for (int i = 0; i < 2; i++) {
    int mark = marked[i];
    if (mark < 1 || who == mark) continue;
    if (whoAt(p + ivec2(1, 0)) == mark || whoAt(p - ivec2(1, 0)) == mark || whoAt(p + ivec2(0, 1)) == mark || whoAt(p - ivec2(0, 1)) == mark) color = i == 0 ? vec4(0.984, 0.976, 0.537, 1.0) : vec4(1.0);
  }
}`,
] as const
