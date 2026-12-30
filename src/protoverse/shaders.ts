// The Protoverse's shaders. Three passes make a picture. The first asks what the light can see, for
// the shadows. The second draws what everything is (its colour, which way it faces, how near it is
// and whose it is) without lighting any of it. The last lights every pixel once, from that.
//
// Between the second and the last, two small pictures are made for the last to read. One is the
// world from straight above (POOLS): the colour the billboard and every bench and open spot throws on the
// floor, and how much the people standing there keep off it. The other is the glow round whatever
// shines (BLOOM), a quarter the size. After the last, what hangs in the air is added (AIR).
//
// Nobody in the crowd is a sprite or a mesh. A person is a list of round shapes on a skeleton, and
// for every pixel the graphics card works out where the line of sight meets each shape. So they're
// solid from any side, and take light and shadow like everything else.
//
// Two spaces: `ground` is (screen right, up, toward us along the floor), all in texels, and `view`
// is that seen from above: (right, up the screen, nearness).

import { BODIES, BODY_PARTS, EYES, HAIR_PARTS, MARKS, OUTFITS } from './figure.ts'
import { BOARD_OUT, HEIGHT_GLSL, SIDE } from './space.ts'

/** How many squares of the from-above picture go to a block, and so how fine a pool of light can be. */
export const POOL = 4
/** How many of the picture's squares one square of the glow covers. */
export const GLOW = 4

const COMMON = `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;
precision highp usampler2DArray;
precision highp sampler2DArray;
precision highp sampler2DShadow;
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

/** What the second pass leaves behind. The last number of \`what\` is how it's lit: 0 by itself, a quarter for a rim that glows, a half for the glass floor, three quarters for someone set back, and 1 for the rest. */
const LEAVES = `
layout(location = 0) out vec4 what;
layout(location = 1) out vec4 shape;
void leave(vec3 color, float how, vec3 facing, int who) {
  vec3 n = facing / (abs(facing.x) + abs(facing.y) + abs(facing.z));
  vec2 flat_ = n.z >= 0.0 ? n.xy : (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0);
  what = vec4(color, how);
  shape = vec4(flat_ * 0.5 + 0.5, float(who & 255) / 255.0, float(who >> 8) / 255.0);
}`

/** A tower of the skyline: its foot and each of its storeys, in texels, and its ink's number, which isn't in `cells` at all. */
const FOOT = 18
const STOREY = 6
const SKYLINE = 20
/** Whose a pixel is when it's the face of the billboard: nobody's. It's left empty, and the page shows through it (Billboard.tsx). */
const HOLE = 65534

export const GROUND = [
  `${COMMON}
uniform sampler2D cells;
uniform float reach;
/** The first row across the screen and the first down it, then how many of each. */
uniform ivec4 window;
${HEIGHT_GLSL}
layout(location = 0) in vec4 corner; // across the block, into it, 1 at the top, and which face
out vec2 inBlock;
out vec2 texel;
out vec2 where;
flat out vec2 place;
flat out float face;
flat out float ink;
flat out float level;
flat out float lift;
out float below;
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  // Only the blocks the picture can show: rows straight across the screen, and the bottom row first,
  // so the sides of the ones behind are never worked out only to be covered.
  int down_ = window.y + window.w - 1 - gl_InstanceID / window.z;
  int across_ = window.x + 2 * (gl_InstanceID % window.z) + ((down_ + window.x) & 1);
  ivec2 cell = ivec2((down_ + across_) / 2, (down_ - across_) / 2);
  if (cell.x < 0 || cell.y < 0 || cell.x >= ${SIDE} || cell.y >= ${SIDE}) return;
  vec2 low = vec2(cell) - ${(SIDE / 2).toFixed(1)};
  place = low + 0.5;
  // Blocks past the fog or off the picture cost nothing more. One below the picture may still stand up into it.
  vec2 off = (view * groundOf(vec3(place, 0.0))).xy - middle_;
  float far = length(place);
  if (far > reach + 74.0 || abs(off.x) > half_.x + 12.0 || off.y > half_.y + 14.0 || off.y < -half_.y - 150.0) return;
  vec4 data = texelFetch(cells, cell, 0);
  float grown = progressAt(place);
  float height = floor(heightOf(data, place) + 0.5);
  ink = grown > 0.5 ? data.w : data.z;
  if (far > reach + 5.0 && ink < 0.5) {
    // The skyline: past where anyone walks, pairs of blocks stand tall and unlit, more of them and
    // taller the further out, so the field seems to go on into a city nobody has reached.
    vec2 pair = floor(vec2(cell) / 2.0);
    float pick = fract(sin(dot(pair, vec2(12.9898, 78.233))) * 43758.5453);
    float out_ = smoothstep(reach + 5.0, reach + 56.0, far);
    // None in front of the billboard.
    bool clear_ = place.x < 0.0 && place.x > -reach - ${BOARD_OUT + 5}.0 && place.y > -38.0 && place.y < 54.0;
    if (!clear_ && pick < 0.06 + 0.12 * out_) {
      float storeys = 3.0 + floor(fract(pick * 977.0) * (6.0 + 12.0 * out_));
      height = floor((${FOOT}.0 + storeys * ${STOREY}.0) * smoothstep(reach + 5.0, reach + 12.0, far));
      ink = ${SKYLINE}.0;
    }
  }
  vec3 at = vec3(low + corner.xy, corner.z > 0.5 ? height : min(height - 10.0, -6.0));
  lift = liftAt(place);
  level = height - lift;
  face = corner.w;
  inBlock = corner.xy;
  where = low + corner.xy;
  below = height - at.z;
  vec3 seen = view * groundOf(at);
  texel = seen.xy;
  gl_Position = clipOf(seen);
}`,
  `${COMMON}
${LEAVES}
uniform vec3 inks[8];
uniform float reach;
uniform float time;
uniform float still;
in vec2 inBlock;
in vec2 texel;
in vec2 where;
flat in vec2 place;
flat in float face;
flat in float ink;
flat in float level;
flat in float lift;
in float below;
const vec3 HARBOR = vec3(12.0, 29.0, 39.0) / 255.0;
const vec3 NAVY = vec3(24.0, 48.0, 62.0) / 255.0;
const vec3 EDGE = vec3(35.0, 66.0, 84.0) / 255.0;
const vec3 BLUE = vec3(18.0, 128.0, 205.0) / 255.0;
const vec3 CREAM = vec3(246.0, 247.0, 233.0) / 255.0;
const vec3 DEEP = vec3(14.0, 40.0, 104.0) / 255.0;
const vec3 PALE = vec3(78.0, 122.0, 150.0) / 255.0;
const vec3 FOG = vec3(0.07, 0.135, 0.215);
const vec3 HAZE = vec3(0.115, 0.225, 0.36);
void main() {
  // Fixed to the ground and not to the screen, or the pattern would crawl as you walk.
  float grain = ditherAt(texel);
  float far = length(place);
  // The world ends in fog, and the fog in the dark, a square at a time.
  if (smoothstep(reach + 40.0, reach + 72.0, far) > grain * 0.98 + 0.01) discard;
  bool fogged = smoothstep(reach + 2.0, reach + 40.0, far) * 0.96 > grain;
  float kind = floor(ink);
  vec3 facing = vec3(0.0, 1.0, 0.0);
  if (face > 1.5) facing = vec3(0.7071, 0.0, 0.7071);
  else if (face > 0.5) facing = vec3(-0.7071, 0.0, 0.7071);
  float clock = still > 0.5 ? 0.0 : time;
  vec2 c = inBlock - 0.5;
  // How far in from the nearest edge of its own face a square is: a bevel is the last texel of it.
  float inset = 0.5 - max(abs(c.x), abs(c.y));
  // Which way along a side, and how high above the floor.
  float along = face < 1.5 ? inBlock.x : inBlock.y;
  float up = level + lift - below;
  float side = face > 1.5 ? 1.0 : 0.62;
  if (kind > ${SKYLINE - 0.5}) {
    // Nobody's tower: dark glass with nothing lit on it. The near ones stand black against the fog,
    // the far ones are nearly lost in it, and all of them stand in it thickest at the foot.
    float deep = smoothstep(reach + 8.0, reach + 62.0, far);
    vec3 color = mix(HARBOR * 0.7, NAVY, face < 0.5 ? 0.8 : side * 0.6);
    if (face > 0.5 && fract(up / ${STOREY}.0) < ${(1 / STOREY).toFixed(3)}) color = mix(color, EDGE, 0.3);
    float thick = deep * 0.6 + max(0.0, 1.0 - up / 44.0) * (0.3 + 0.35 * deep);
    if (thick > grain + 0.04) color = deep > grain * 0.8 + 0.45 ? HAZE : FOG;
    leave(color, 0.25, facing, 0);
  } else if (face > 0.5) {
    // The side of a cube: dark glass, with a lit lip wherever the floor steps down.
    vec3 color = mix(HARBOR, NAVY, side * 0.9);
    if (below < 1.0) color = mix(EDGE, BLUE, 0.35);
    else if (below < 2.0) color = mix(NAVY, EDGE, 0.5 * side);
    if (kind > 0.5 && kind < 4.5) {
      vec3 light = inks[int(kind)];
      color = below < 1.0 ? mix(light, vec3(1.0), 0.45) : light * side * (below < 7.0 ? 0.85 : 0.45);
    }
    if (fogged) color = FOG;
    leave(color, 0.25, facing, 0);
  } else if (kind > 5.5) {
    // An open spot on a team: a square of light that breathes.
    vec3 light = inks[6];
    float out_ = max(abs(c.x), abs(c.y)) * 2.0;
    float beat = still > 0.5 ? 0.5 : 0.5 + 0.5 * sin(time * 2.0);
    vec3 color = mix(light, vec3(1.0, 0.69, 0.4), 0.3);
    if (out_ > 0.76) color = CREAM;
    else if (out_ < 0.22 + 0.3 * beat) color = mix(light, CREAM, 0.6);
    leave(color, 0.0, facing, 0);
  } else if (kind > 4.5) {
    // Where people are set back the floor is quiet too.
    leave(inset < 0.07 ? NAVY : mix(HARBOR, NAVY, 0.6), 0.5, facing, 0);
  } else if (kind > 0.5) {
    // A place: flat glass lit from inside, printed with its own mark, and a thin bright line round it.
    vec3 light = inks[int(kind)];
    if (fract(ink) < 0.25 && inset < 0.09) {
      leave(mix(light, vec3(1.0), 0.2), 0.0, facing, 0);
      return;
    }
    bool mark = false;
    if (kind < 1.5) mark = dot(c, c) < 0.017;
    else if (kind < 2.5) mark = abs(c.x - c.y) < 0.1 && abs(c.x + c.y) < 0.3;
    else if (kind < 3.5) mark = max(abs(c.x), abs(c.y)) < 0.16 && max(abs(c.x), abs(c.y)) > 0.07;
    else mark = (abs(c.x) < 0.075 && abs(c.y) < 0.19) || (abs(c.y) < 0.075 && abs(c.x) < 0.19);
    vec3 color = mix(NAVY, light, 0.09);
    if (mark) color = mix(EDGE, light, 0.2);
    else if (inset < 0.07) color = mix(NAVY, EDGE, 0.75);
    if (grain < lift * 0.09) color = light;
    leave(color, 0.5, facing, 0);
  } else {
    // The open floor, and what this block of it is (floor.ts).
    int what_ = int(ink * 20.0 + 0.5);
    float tone = fract(sin(dot(place, vec2(12.9898, 78.233))) * 43758.5453);
    bool far_ = inBlock.x < 0.09 || inBlock.y < 0.09;
    bool near_ = inBlock.x > 0.91 || inBlock.y > 0.91;
    vec3 color;
    if (what_ == 8) {
      // The word in the middle, lit from inside, with a slow light passing along it.
      float pass_ = sin(-where.y * 0.24 - clock * 0.7);
      color = mix(mix(DEEP, BLUE, 0.75), CREAM, pass_ > 0.86 - 0.3 * grain ? 0.75 : 0.42);
      if (near_) color *= 0.8;
      if (!fogged) {
        leave(color, 0.25, facing, 0);
        return;
      }
    } else if (what_ >= 4) {
      // A path: paler glass, and a light that runs along it now and then toward whatever it leads to.
      bool square_ = what_ == 5;
      color = mix(EDGE, PALE, square_ ? 0.62 : 0.48);
      if (far_) color = mix(color, PALE, 0.4);
      else if (near_) color = mix(color, EDGE, 0.6);
      if (!square_ && still < 0.5) {
        float run = what_ == 4 ? where.x : where.y;
        float lane = what_ == 4 ? place.y : place.x;
        float side_ = what_ == 4 ? c.y : c.x;
        float head = fract((run * (mod(floor(lane), 2.0) < 0.5 ? 1.0 : -1.0) - clock * 5.0) / 38.0);
        if (abs(side_) < 0.1 && head > 0.86 && (head - 0.86) * 7.0 > grain) color = mix(BLUE, vec3(0.17, 0.85, 0.96), head > 0.97 ? 0.9 : 0.35);
      }
    } else if (what_ == 2) {
      // A sunken court: deeper and bluer, with a slow sheen.
      color = mix(HARBOR, DEEP, 0.55 + 0.15 * tone);
      float swell = sin(where.x * 0.31 + clock * 0.35) + sin(where.y * 0.27 - clock * 0.28 + where.x * 0.12);
      if (far_) color = mix(color, BLUE, 0.12);
      else if ((swell - 1.0) * 0.55 > grain) color = mix(color, BLUE, 0.3);
    } else {
      // Paving, laid in slabs of four by four, and lighter the higher it stands.
      vec2 slab = mod(floor(place), 4.0);
      float tile_ = fract(sin(dot(floor(place / 4.0), vec2(41.3, 289.1))) * 43758.5453);
      color = mix(NAVY, EDGE, 0.1 + 0.3 * tile_);
      color = mix(color, EDGE, clamp((level - 4.0) / 9.0, 0.0, 1.0) * 0.7);
      if (tone > 0.965) color = mix(color, DEEP, 0.5);
      if ((slab.x < 0.5 && inBlock.x < 0.12) || (slab.y < 0.5 && inBlock.y < 0.12)) color = mix(color, HARBOR, 0.6);
      else if (far_) color = mix(color, EDGE, 0.13);
      else if (near_) color = mix(color, HARBOR, 0.22);
    }
    // A landing runs out through the floor as a ring.
    if (lift * 0.16 > grain + 0.12) color = BLUE;
    if (fogged) color = smoothstep(reach + 10.0, reach + 50.0, far) > grain * 0.8 + 0.15 ? HAZE : FOG;
    leave(color, 0.5, facing, 0);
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
  int part = gl_VertexID / 4;
  int which = gl_VertexID % 4;
  vec2 corner = vec2(which == 1 || which == 3 ? 1.0 : -1.0, which > 1 ? 1.0 : -1.0);
  bool body = part < ${BODY_PARTS};
  ivec2 cell = body ? ivec2(part * 4, int(kit.y)) : ivec2((part - ${BODY_PARTS}) * 4, ${OUTFITS.length} + int(kit.x));
  vec4 shape = texelFetch(parts, cell + ivec2(2, 0), 0);
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  int kind = int(shape.w);
  if (kind == 0) return;
  // Whoever is well outside the picture costs nothing more.
  vec3 anchor = view * groundOf(at);
  vec2 outside = abs(anchor.xy - middle_) - half_;
  if (max(outside.x, outside.y) > 70.0) return;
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
  // A card held up to spell with is one flat colour in its own light, so the letters are crisp: its back
  // in the cards' ink, and its pale face (the one box that's white) in cream.
  bool card = cards.r > 0.0 && (mark == ${MARKS.indexOf('held')} || (mark == ${MARKS.indexOf('white')} && look.x == 3));
  if (card) color = mark == ${MARKS.indexOf('held')} ? cards : vec3(0.965, 0.969, 0.914);
  // Set back: the colour of night, so they read as standing in shadow.
  if (who.y == 1) color = mix(dot(color, vec3(0.3, 0.55, 0.15)) * vec3(0.5, 0.72, 1.0), color, 0.3) * 0.62;
  gl_FragDepth = 0.5 - (base + hit.w) / 2400.0;
  float how = who.y == 1 ? 0.75 : 1.0;
  if (card) how = 0.0;
  leave(color, how, transpose(view) * hit.xyz, who.x + 1);
}`,
] as const

/** The same people for the light's own view of them, where only how near they are matters. */
export const SHADES = [FIGURES[0], FIGURES[1].replace(LEAVES, 'layout(location = 0) out float nothing;\nvoid leave(vec3 color, float how, vec3 facing, int who) { nothing = 0.0; }')] as const

/** Four corners a shape, and the six points that make its two triangles of them. */
export const FIGURE_SHAPES = PARTS
/** The marks every body begins with (eyes and the like) throw no shadow, so the light's own view skips them. */
export const FIGURE_MARKS = Math.min(...BODIES.map((body) => body.findIndex((part) => part.kind !== 'dot')))


/**
 * The billboard and its posts, as boxes. Its face is left empty but for the lamps round it: the page
 * puts the newest projects behind the world there, slanted the same way, so they're as sharp as the
 * page is.
 */
export const BILLBOARD = [
  `${COMMON}
layout(location = 0) in vec4 corner; // as in the ground: across it, into it, 1 at the top, and which face
layout(location = 1) in vec3 at; // its near corner: x, z and how high
layout(location = 2) in vec3 size;
layout(location = 3) in float board; // 0 for a post
out vec2 on;
out float high;
flat out vec2 whole;
flat out float face;
flat out float lamps;
void main() {
  face = corner.w;
  lamps = board;
  whole = vec2(face > 1.5 ? size.y * 8.0 : size.x * 8.0, size.z);
  on = vec2(face > 1.5 ? (1.0 - corner.y) * whole.x : corner.x * whole.x, corner.z * size.z);
  high = at.z + corner.z * size.z;
  gl_Position = clipOf(view * groundOf(vec3(at.xy + corner.xy * size.xy, high)));
}`,
  `${COMMON}
${LEAVES}
uniform float time;
in vec2 on;
in float high;
flat in vec2 whole;
flat in float face;
flat in float lamps;
const vec3 HARBOR = vec3(12.0, 29.0, 39.0) / 255.0;
const vec3 EDGE = vec3(35.0, 66.0, 84.0) / 255.0;
const vec3 LAMP = vec3(0.984, 0.976, 0.537);
void main() {
  vec3 facing = face < 0.5 ? vec3(0.0, 1.0, 0.0) : face > 1.5 ? vec3(0.7071, 0.0, 0.7071) : vec3(-0.7071, 0.0, 0.7071);
  if (lamps < 0.5) leave(mix(HARBOR, EDGE, face > 1.5 ? 1.0 : 0.45), 0.25, facing, 0);
  else if (face < 0.5) leave(vec3(0.93, 0.95, 0.8), 0.0, facing, 0);
  else if (face < 1.5) leave(EDGE, 0.25, facing, 0);
  else {
    vec2 at = floor(on);
    vec2 back = floor(whole - on);
    float inset = min(min(at.x, back.x), min(at.y, back.y));
    if (inset >= 7.0) leave(vec3(0.05, 0.11, 0.22), 0.0, facing, ${HOLE});
    else {
      // Lamps round it, lit in turn.
      float round_ = min(at.y, back.y) < 7.0 && min(at.x, back.x) >= 7.0 ? on.x : on.y;
      bool lamp = inset > 1.5 && inset < 4.5 && mod(floor(round_), 8.0) < 3.0;
      float beat = mod(floor(round_ / 8.0) + floor(time * 3.0), 3.0);
      if (lamp) leave(beat < 0.5 ? vec3(1.0, 0.99, 0.86) : LAMP * 0.66, 0.0, facing, 0);
      else leave(inset > 5.5 ? EDGE : HARBOR, 0.25, facing, 0);
    }
  }
}`,
] as const

const WHOLE = `#version 300 es
layout(location = 0) in vec2 corner;
void main() { gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0); }`

const POOL_FRAGMENT = `#version 300 es
precision highp float;
in vec2 off;
flat in vec4 tint;
out vec4 color;
void main() {
  float near = 1.0 - dot(off, off);
  if (near <= 0.0) discard;
  color = tint * near * near;
}`

/** One picture as it is onto another. */
export const COPY = [
  WHOLE,
  `#version 300 es
precision highp float;
uniform sampler2D from;
out vec4 color;
void main() { color = texelFetch(from, ivec2(gl_FragCoord.xy), 0); }`,
] as const

/** A round pool on that picture for each lamp: its colour, and in the fourth number how much it keeps the light off. */
export const POOLS = [
  `#version 300 es
layout(location = 0) in vec2 corner;
layout(location = 1) in vec3 at; // where in the world, and how far it reaches, in blocks
layout(location = 2) in vec4 ink;
out vec2 off;
flat out vec4 tint;
void main() {
  off = corner * 2.0 - 1.0;
  tint = ink;
  gl_Position = vec4((at.xy + off * at.z) / ${(SIDE / 2).toFixed(1)}, 0.0, 1.0);
}`,
  POOL_FRAGMENT,
] as const

/** And a small dark one under everybody, so feet meet the ground and a crowd is darker between its people. */
export const BLOBS = [
  `#version 300 es
layout(location = 0) in vec2 corner;
layout(location = 1) in vec3 at;
/** How far it spreads in blocks, and how dark it is. Drawn once small and dark, and once wide and faint to say somebody is near. */
uniform vec2 blob;
out vec2 off;
flat out vec4 tint;
void main() {
  off = corner * 2.0 - 1.0;
  tint = vec4(0.0, 0.0, 0.0, blob.y);
  gl_Position = vec4((at.xy + off * blob.x) / ${(SIDE / 2).toFixed(1)}, 0.0, 1.0);
}`,
  POOL_FRAGMENT,
] as const

/** Whatever shines by itself, made small. The squares it's gathered into are fixed to the ground, so the glow doesn't crawl as you walk. */
export const GLOW_DOWN = [
  WHOLE,
  `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D what;
uniform ivec2 shift;
out vec4 color;
void main() {
  ivec2 from = ivec2(gl_FragCoord.xy) * ${GLOW} - shift;
  ivec2 edge = textureSize(what, 0) - 1;
  vec3 sum = vec3(0.0);
  for (int y = 0; y < ${GLOW}; y++) {
    for (int x = 0; x < ${GLOW}; x++) {
      ivec2 q = from + ivec2(x, y);
      if (q.x < 0 || q.y < 0 || q.x > edge.x || q.y > edge.y) continue;
      vec4 it = texelFetch(what, q, 0);
      sum += it.rgb * (it.a < 0.1 ? 1.0 : it.a < 0.4 ? 0.3 : 0.0);
    }
  }
  color = vec4(sum / ${(GLOW * GLOW).toFixed(1)}, 1.0);
}`,
] as const

/** Spread one way at a time. */
export const GLOW_SPREAD = [
  WHOLE,
  `#version 300 es
precision highp float;
uniform sampler2D from;
uniform vec2 step_;
out vec4 color;
void main() {
  vec2 at = gl_FragCoord.xy / vec2(textureSize(from, 0));
  vec3 sum = textureLod(from, at, 0.0).rgb * 0.227;
  sum += (textureLod(from, at + step_ * 1.385, 0.0).rgb + textureLod(from, at - step_ * 1.385, 0.0).rgb) * 0.316;
  sum += (textureLod(from, at + step_ * 3.231, 0.0).rgb + textureLod(from, at - step_ * 3.231, 0.0).rgb) * 0.0705;
  color = vec4(sum, 1.0);
}`,
] as const

export const LIGHT = [
  WHOLE,
  `${COMMON}
uniform sampler2D what;
uniform sampler2D shape;
uniform sampler2D depth;
uniform sampler2DShadow shadows;
uniform sampler2D pools;
uniform sampler2D glow;
uniform mat3 lightView;
uniform vec2 lightMiddle;
uniform vec2 lightHalf;
/** How much of the shadows' picture is in use, and how many texels of the world one of its squares covers. */
uniform vec2 shadeUse;
uniform float shadeSoft;
/** How far the glow's squares are shifted to stay fixed to the ground. */
uniform vec2 glowShift;
uniform float time;
uniform float still;
/** How much of the shadows, the mirror in the floor and the glow is left in, each from 0 to 1. */
uniform vec3 kept;
uniform ivec2 marked; // who's looked at, and who's you
uniform vec4 rings[2]; // where each of those stands, and how wide the ring round their feet is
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
vec3 placeOf(ivec2 p) { return transpose(view) * vec3(vec2(p) + 0.5 - half_ + middle_, nearAt(p)); }
/** Light for one pixel, in steps and not in slopes, the way a painter of small pictures would. */
vec3 lit(ivec2 p, vec4 it, int who, float grain, vec3 at, vec4 pool) {
  vec3 facing = facingAt(p);
  bool figure = who > 0 && who < ${HOLE};
  vec3 toward = vec3(lightView[0].z, lightView[1].z, lightView[2].z);
  vec3 fromLight = lightView * (at + facing * 1.6 * shadeSoft);
  vec2 spot = (fromLight.xy - lightMiddle) / lightHalf * 0.5 + 0.5;
  // Four squares of the shadows' picture at once, so a shadow's edge is a step or two and not a saw.
  float open = 1.0;
  // Shadows go and come back a square at a time when the machine can't keep up.
  if (kept.x > grain && spot.x > 0.0 && spot.y > 0.0 && spot.x < 1.0 && spot.y < 1.0) open = textureLod(shadows, vec3(spot * shadeUse, 0.5 - (fromLight.z + 2.4 * shadeSoft) / 2400.0), 0.0);
  if (it.a < 0.4) return it.rgb * (open > 0.5 ? 1.0 : 0.86);
  vec3 lamp = pool.rgb * 2.0;
  lamp /= max(1.0, max(lamp.r, max(lamp.g, lamp.b)) / 1.15);
  float slope = dot(facing, toward);
  if (figure) {
    // A bright edge along the top left where they stand against what's behind, a dark one along the
    // bottom right, and a crease where one part of them passes in front of another.
    float near = nearAt(p);
    float above = nearAt(p + ivec2(0, 1)), left = nearAt(p - ivec2(1, 0)), right = nearAt(p + ivec2(1, 0)), under = nearAt(p - ivec2(0, 1));
    bool top = above < near - 7.0 || left < near - 7.0;
    bool foot = right < near - 7.0 || under < near - 7.0;
    bool crease = above > near + 2.2 || left > near + 2.2 || right > near + 2.2;
    if (it.a < 0.9) {
      // Set back: no light of their own, only the night's, and a thin cool edge so they're still people.
      vec3 shaded = it.rgb * (slope > 0.15 ? 1.0 : 0.74);
      if (top) shaded = mix(shaded, RIM * 0.42, 0.4);
      else if (crease || foot) shaded *= 0.75;
      return shaded;
    }
    float key = slope * (open > 0.5 ? 1.0 : 0.0);
    float step_ = key > 0.7 ? 1.0 : key > 0.32 ? 0.74 : key > 0.02 ? 0.45 : slope > -0.2 ? 0.2 : 0.06;
    vec3 light = mix(NIGHT, KEY, step_);
    // The lamps are overhead, so heads and shoulders take the most of their colour.
    // Only a little of it, or skin and white clothes wash out and faces lose their shading.
    light += floor(min(lamp, vec3(0.75)) * (0.3 + 0.7 * max(facing.y, 0.0)) * 3.0 + 0.5) / 3.0 * 0.26;
    vec3 result = it.rgb * light;
    float bright = dot(it.rgb, vec3(0.33));
    if (top && open > 0.5) result = mix(result, max(result, RIM * (0.45 + bright)), 0.5);
    else if (crease) result *= 0.62;
    else if (foot) result *= 0.7;
    // Shine, on hair and shoes and anything else as round.
    if (dot(facing, normalize(toward + vec3(0.0, 0.5, 0.866))) > 0.965 && open > 0.5) result += 0.13;
    return result;
  }
  vec3 light = mix(NIGHT, KEY, open > grain * 0.9 + 0.05 ? 0.62 : 0.12);
  float shut = pool.a > 0.5 ? 1.0 : pool.a > 0.2 ? 0.5 : 0.0;
  // It falls on the glass in clean steps, with a sheen of its own colour over them in dots.
  vec3 fall = floor(lamp * 4.0 + 0.5) / 4.0;
  vec3 result = (it.rgb * (light + fall * 1.3) + floor(lamp * 5.0 + grain) / 5.0 * 0.07) * (1.0 - 0.5 * shut);
  if (facing.y > 0.5) {
    for (int i = 0; i < 2; i++) {
      if (rings[i].w <= 0.0) continue;
      vec2 off = at.xz - rings[i].xz;
      float away = sqrt(dot(off, off) / 128.0);
      vec3 tone = i == 0 ? vec3(0.984, 0.976, 0.537) : vec3(1.0);
      if (abs(away - rings[i].w) < 0.11) result = mix(result, tone, 0.92);
      else if (away < rings[i].w) result += tone * 0.07;
    }
  }
  return result;
}
void main() {
  edge = textureSize(what, 0) - 1;
  ivec2 p = ivec2(gl_FragCoord.xy);
  // Fixed to the ground like every other pattern here.
  vec2 grid = vec2(p) + 0.5 + middle_ - half_;
  float grain = ditherAt(grid);
  float d = texelFetch(depth, p, 0).r;
  int who = whoAt(p);
  if (who == ${HOLE} && d < 1.0) {
    // Nothing at all, for the page to show through.
    color = vec4(0.0);
    return;
  }
  float clock = still > 0.5 ? 0.0 : time;
  vec3 shine = kept.z <= 0.0 ? vec3(0.0) : kept.z * textureLod(glow, (vec2(p) + 0.5 + glowShift) / ${GLOW.toFixed(1)} / vec2(textureSize(glow, 0)), 0.0).rgb;
  if (d < 1.0) {
    vec4 it = texelFetch(what, p, 0);
    vec3 result = it.rgb;
    vec3 at = placeOf(p);
    // What the billboard, the benches and the open spots throw here, and how much the crowd keeps off.
    vec4 pool = textureLod(pools, vec2(at.z + at.x, at.z - at.x) / ${(16 * SIDE).toFixed(1)} + 0.5, 0.0);
    if (it.a >= 0.1) result = lit(p, it, who, grain, at, pool);
    // What shines by itself stays flat and crisp: a card, a frame, a lit edge. People keep their own colours too.
    if (it.a < 0.4) shine = vec3(0.0);
    else if (who > 0 && who < ${HOLE}) shine *= 0.35;
    // The glass floor gives back, faintly, whoever stands on it and whatever towers over it: look up
    // the screen for something as far above the floor as this pixel is below its foot. Only worth the
    // looking where somebody or some light is near.
    if (it.a > 0.4 && it.a < 0.6) {
      // Light lying on glass runs toward you in a streak: the same pools, read from further back.
      vec2 back = vec2(at.z + at.x, at.z - at.x) / ${(16 * SIDE).toFixed(1)} + 0.5;
      vec3 streak = textureLod(pools, back - vec2(${(2.5 / SIDE).toFixed(5)}), 0.0).rgb + textureLod(pools, back - vec2(${(5.5 / SIDE).toFixed(5)}), 0.0).rgb * 0.6;
      result += floor(min(streak, vec3(0.6)) * 0.5 * 4.0 + grain) / 4.0 * 0.5;
    }
    if (kept.y > 0.0 && it.a > 0.4 && it.a < 0.6 && pool.r + pool.g + pool.b + pool.a > 0.02) {
      int sway = still > 0.5 ? 0 : int(floor(sin(at.y + at.x * 0.05 + at.z * 0.21 + time * 1.8) * 1.4 + 0.5));
      int found = 0;
      for (int i = 0; i < 22; i++) {
        int up = 3 + i * 3;
        ivec2 q = p + ivec2(sway, up);
        if (found == 0 && q.y <= edge.y) {
          vec3 other = placeOf(q);
          if (abs((other.y - at.y) * 1.732 - float(up)) < 3.2 && abs(other.z - at.z) < 9.0) found = up;
        }
      }
      if (found > 0) {
        vec4 seen = texelFetch(what, clamp(p + ivec2(sway, found), ivec2(0), edge), 0);
        if (seen.a < 0.4 || seen.a > 0.6) result = mix(result, seen.rgb * (seen.a < 0.4 ? 1.0 : 0.8) * vec3(0.62, 0.8, 1.0), kept.y * (seen.a < 0.4 ? 0.5 : 0.62) * (1.0 - float(found) / 90.0));
      }
    }
    color = vec4(result, 1.0);
  } else {
    // Past the last block the dark isn't empty: the print's own dots, in slow drifts.
    color = vec4(0.0);
    vec2 cell = floor(grid / 8.0);
    vec2 inside = floor(grid - cell * 8.0);
    float field = sin(cell.x * 0.19 + cell.y * 0.07 + clock * 0.05) + sin(cell.y * 0.23 - cell.x * 0.11 - clock * 0.04);
    if (field > 0.75 && inside.x == 3.0 && inside.y == 3.0) color = vec4(0.07, 0.15, 0.21, 1.0);
    if (field > 1.55 && inside.x > 2.5 && inside.x < 4.5 && inside.y > 2.5 && inside.y < 4.5) color = vec4(0.06, 0.16, 0.42, 1.0);
  }
  // The glow round what shines, in steps and squares like the rest.
  vec3 lifted = floor(max(shine - 0.05, 0.0) * 0.9 * 3.0 + grain) / 3.0;
  color.rgb += lifted;
  color.a = max(color.a, max(lifted.r, max(lifted.g, lifted.b)));
  // One line round whoever's being looked at, and round you.
  if (marked.x > 0 || marked.y > 0) {
    int a = whoAt(p + ivec2(1, 0)), b = whoAt(p - ivec2(1, 0)), c = whoAt(p + ivec2(0, 1)), e = whoAt(p - ivec2(0, 1));
    for (int i = 0; i < 2; i++) {
      int mark = marked[i];
      if (mark < 1 || who == mark) continue;
      if (a == mark || b == mark || c == mark || e == mark) color = i == 0 ? vec4(0.984, 0.976, 0.537, 1.0) : vec4(1.0);
    }
  }
}`,
] as const

/** What hangs in the air, added last: the drifting lights, and the column over an open spot. */
export const AIR = [
  `${COMMON}
layout(location = 0) in vec2 corner;
layout(location = 1) in vec3 at; // where in the world, and how high
layout(location = 2) in vec3 size; // across, up, and what it is
layout(location = 3) in vec4 ink;
out vec2 on;
flat out vec3 how;
flat out vec4 tint;
flat out float near;
void main() {
  vec3 seen = view * groundOf(at);
  // On whole texels, or it would shimmer against everything else.
  seen.xy = floor(seen.xy + 0.5) + vec2((corner.x - 0.5) * size.x, corner.y * size.y);
  on = corner * size.xy;
  how = size;
  tint = ink;
  near = 0.5 - seen.z / 2400.0;
  gl_Position = vec4((seen.xy - middle_) / half_, 0.0, 1.0);
}`,
  `${COMMON}
uniform sampler2D depth;
uniform float time;
in vec2 on;
flat in vec3 how;
flat in vec4 tint;
flat in float near;
out vec4 color;
void main() {
  // Whoever stands in front of it hides it.
  if (texelFetch(depth, ivec2(gl_FragCoord.xy), 0).r < near - 0.004) discard;
  float grain = ditherAt(gl_FragCoord.xy + middle_ - half_);
  float power = 1.0;
  if (how.z < 0.5) {
    // A light: a bright middle, a ring and a faint one, however big it is. Its trail is the same, smaller.
    vec2 c = abs(floor(on) - floor(how.xy * 0.5));
    float out_ = (c.x + c.y) / floor(how.x * 0.5);
    if (out_ > 1.01) discard;
    power = out_ < 0.3 ? 1.0 : out_ < 0.55 ? 0.42 : 0.16;
    // Past the ring it thins out in dots, so a small light still has some air round it.
    if (out_ > 0.55 && (1.0 - out_) * 1.6 < grain) discard;
  } else if (how.z < 1.5) {
    float up = on.y / how.y;
    float side = abs(on.x / how.x - 0.5) * 2.0;
    float there = (1.0 - up) * (1.0 - up) * (1.0 - side * side) * (0.72 + 0.28 * sin(on.y * 0.5 - time * 2.0));
    if (there * 1.05 < grain) discard;
    power = 0.55;
  } else {
    float up = on.y / how.y;
    float side = abs(on.x / how.x - 0.5) * 2.0 / mix(1.0, 0.6, up);
    if (side > 1.0) discard;
    float rise = on.y - time * 5.0;
    vec2 mote = floor(vec2(on.x / 3.0, rise / 4.0));
    bool dust = fract(sin(dot(mote, vec2(12.9898, 78.233)) + how.x) * 43758.5453) > 0.95 && floor(mod(on.x, 3.0)) == 1.0 && floor(mod(rise, 4.0)) == 1.0;
    if (!dust && (1.0 - side) * (0.16 + 0.3 * up) < grain) discard;
    power = dust ? 1.0 : 0.4;
  }
  color = vec4(tint.rgb * tint.a * power, 0.0);
}`,
] as const
