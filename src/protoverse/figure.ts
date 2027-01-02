// The people of the Protoverse as small vinyl figures: a skeleton of joints, a list of round
// shapes hung on it for each outfit and each head of hair, and every clip as key poses of that
// skeleton. Nothing here draws. The renderer casts rays at the shapes, so a figure has real
// thickness from every side; this file decides what a person is made of and how they move.
//
// Space: x is the side on screen right when the figure faces us (its own left), y is up, z is
// forward. Feet stand on y = 0 at x = 0, z = 0, and the crown is about 44 up.

export const MARKS = ['none', 'line', 'skin', 'skinShade', 'hair', 'hairLight', 'top', 'topShade', 'trim', 'legs', 'legsShade', 'shoes', 'white', 'eye', 'held', 'heldShade'] as const
const [, , SKIN, , HAIR, HAIR_LIGHT, TOP, TOP_SHADE, TRIM, LEGS, LEGS_SHADE, SHOES, WHITE, EYE, HELD, HELD_SHADE] = MARKS.keys()

/**
 * What a person can be coloured with, as [base, second]. The second of a pair is a companion
 * material (a ribbed hem, a lip, the tips of locs), not a shadow: the light is the renderer's.
 * Skin and hair run the whole natural range, and the darkest of each still stands off the
 * ground. Clothes are the brand's inks and quiet companions of them, so a crowd reads as one
 * print. The last two hairs are dyed: pick them rarely.
 */
export const LOOKS: {
  skin: readonly (readonly [string, string])[]
  hair: readonly (readonly [string, string])[]
  tops: readonly (readonly [string, string])[]
  trims: readonly string[]
  legs: readonly (readonly [string, string])[]
  shoes: readonly string[]
  held: readonly (readonly [string, string])[]
} = {
  skin: [
    ['#fbe2cc', '#e3b79c'],
    ['#f6d2ae', '#dba983'],
    ['#ecbd8f', '#cc9665'],
    ['#dca672', '#b87f4f'],
    ['#c68a58', '#9f663d'],
    ['#aa6f45', '#855031'],
    ['#8c583c', '#6b3f2a'],
    ['#734834', '#553124'],
  ],
  hair: [
    ['#2d2c3a', '#4a4a60'],
    ['#2d2c3a', '#4a4a60'],
    ['#3a2a28', '#5a433c'],
    ['#3a2a28', '#5a433c'],
    ['#553628', '#76513a'],
    ['#73492f', '#946744'],
    ['#93603a', '#b5824f'],
    ['#b05a32', '#d57f48'],
    ['#d98a45', '#f0ad66'],
    ['#dfb565', '#f4d88f'],
    ['#efd9a0', '#fbeec6'],
    ['#9da3b0', '#c9ced8'],
    ['#7f8fe8', '#b3c0ff'],
    ['#e8606a', '#ff9d94'],
  ],
  tops: [
    ['#fbf989', '#d6cc5c'],
    ['#2cdaf5', '#1fa5d0'],
    ['#8fa5ff', '#6b80e2'],
    ['#2f55e8', '#1f3cb8'],
    ['#ff6b5e', '#d44848'],
    ['#f6f7e9', '#cdd0be'],
    ['#ffb066', '#dc8a46'],
    ['#ffb4a8', '#de8d86'],
    ['#a8ecf7', '#78c6da'],
    ['#4a6a80', '#365062'],
    ['#c6d0ff', '#9aa8e6'],
    ['#1c8aa3', '#156a7f'],
  ],
  trims: ['#f6f7e9', '#fbf989', '#2cdaf5', '#8fa5ff', '#ff6b5e', '#ffb066', '#2f55e8', '#31506a'],
  legs: [
    ['#3d5cc4', '#2c4496'],
    ['#2e4a66', '#213549'],
    ['#5d7689', '#465c6e'],
    ['#d9d5b6', '#b6af8e'],
    ['#434b5a', '#303644'],
    ['#a87242', '#85552c'],
    ['#7f93e0', '#6074bd'],
    ['#8a4a52', '#6b363f'],
  ],
  shoes: ['#f6f7e9', '#fbf989', '#ff6b5e', '#2cdaf5', '#4a5160', '#ffffff', '#b07a48', '#8fa5ff'],
  held: [
    ['#fbf989', '#d6cc5c'],
    ['#f6f7e9', '#cdd0be'],
    ['#2cdaf5', '#1fa5d0'],
    ['#ff6b5e', '#d44848'],
    ['#8fa5ff', '#6b80e2'],
    ['#ffb066', '#dc8a46'],
  ],
}

// ---- Skeleton ----------------------------------------------------------------------------------

/**
 * The first seventeen are the body. `sign` and `laptop` are the two flat things a person can hold,
 * and each stands for more than its name: `sign` is the banner, and also the phone, the
 * sketchbook, the circuit board, the controller, the laptop's base and one leaf of a book;
 * `laptop` is the laptop's lid and the book's other leaf. `stick` is a pen, a tool or a banner's
 * pole, `stick2` the other pole, and `cup` a cup. All five have no size outside the clips that
 * use them. `tail` trails the head (a ponytail's tip) and `hem` trails the hips (a skirt's edge).
 */
export const JOINTS = ['pelvis', 'chest', 'head', 'shoulderL', 'elbowL', 'handL', 'shoulderR', 'elbowR', 'handR', 'hipL', 'kneeL', 'footL', 'hipR', 'kneeR', 'footR', 'laptop', 'sign', 'tail', 'hem', 'stick', 'stick2', 'cup'] as const
type Joint = (typeof JOINTS)[number]
const J = Object.fromEntries(JOINTS.map((name, at) => [name, at])) as Record<Joint, number>

type Vec = readonly [number, number, number]

/** How the figure is built, in its own units. A toy's proportions: the head is two fifths of it. */
const BUILD = {
  pelvis: 14,
  chest: 8,
  head: 13,
  shoulder: [6.8, 2.6, 0] as Vec,
  hip: [2.9, -1, 0] as Vec,
  arm: 6.3,
  leg: 5.6,
  ankle: [0, 2.6, -0.6] as Vec,
  stance: 2.9,
  tail: [0, -7, -11] as Vec,
  hem: [0, -2.6, 0] as Vec,
}

// ---- Shapes ------------------------------------------------------------------------------------

export interface Part {
  kind: 'cone' | 'ball' | 'box' | 'dot'
  joint: number
  at: readonly [number, number, number]
  toJoint?: number
  to?: readonly [number, number, number]
  size: readonly [number, number, number]
  mark: number
  pattern?: number
  second?: number
  /** The faces it shows in, a bit each (1 << its place in FACES). Left out, it always shows. */
  faces?: number
}

export const FACES = ['calm', 'happy', 'laughing', 'surprised', 'thinking', 'focused', 'sleepy'] as const
type Face = (typeof FACES)[number]

/** Solid shapes and marks together. The solid ones are 26 or fewer. */
export const BODY_PARTS = 40
export const HAIR_PARTS = 14
/** The first parts of every body are its open eyes: the ones that blink. */
export const EYES = 2

const PLAIN = 0
const BANDS = 1
const FRONT_LINE = 2
const CURLS = 3

const ball = (joint: Joint, at: Vec, size: Vec, mark: number, pattern = PLAIN, second = 0): Part => ({ kind: 'ball', joint: J[joint], at, size, mark, pattern, second })
const box = (joint: Joint, at: Vec, size: Vec, mark: number): Part => ({ kind: 'box', joint: J[joint], at, size, mark })
const cone = (joint: Joint, at: Vec, toJoint: Joint, to: Vec, from: number, end: number, mark: number, pattern = PLAIN, second = 0): Part => ({ kind: 'cone', joint: J[joint], at, toJoint: J[toJoint], to, size: [from, end, 0], mark, pattern, second })
const O: Vec = [0, 0, 0]

const HEAD: Vec = [9, 8.5, 8.5]
/** A mark on the face, at a place across and up it, in whole texels, for the faces named. */
const mark = (x: number, y: number, w: number, h: number, ink: number, ...faces: Face[]): Part => ({
  kind: 'dot',
  joint: J.head,
  at: [x, y, HEAD[2] * Math.sqrt(1 - (x / HEAD[0]) ** 2 - (y / HEAD[1]) ** 2) + 0.1],
  size: [w, h, 0],
  mark: ink,
  faces: faces.reduce((bits, face) => bits | (1 << FACES.indexOf(face)), 0),
})

/** Every face from fifteen marks: the open eyes first, then what the other faces swap in. Set high and wide, because we look down on them. */
const FACE: readonly Part[] = [
  mark(4.2, 0.8, 2, 2, EYE, 'calm', 'happy', 'thinking', 'focused'),
  mark(-4.2, 0.8, 2, 2, EYE, 'calm', 'happy', 'thinking', 'focused'),
  // Small and dark, so it shows on every skin.
  mark(0, -3, 2, 1, EYE, 'calm', 'focused', 'thinking'),
  // A smile is a line with its corners turned up.
  mark(0, -3.4, 4, 1, EYE, 'happy'),
  mark(2.7, -2.5, 1, 1, EYE, 'happy', 'laughing'),
  mark(-2.7, -2.5, 1, 1, EYE, 'happy', 'laughing'),
  // Eyes shut: creased with laughing, or just shut.
  mark(4.2, 1, 3, 1, EYE, 'laughing', 'sleepy'),
  mark(-4.2, 1, 3, 1, EYE, 'laughing', 'sleepy'),
  mark(4.2, 1.2, 2, 3, EYE, 'surprised'),
  mark(-4.2, 1.2, 2, 3, EYE, 'surprised'),
  // A mouth open: laughing, gasping, yawning.
  mark(0, -3.6, 3, 2, EYE, 'laughing', 'surprised', 'sleepy'),
  // Brows at rest, and brows down on the eyes for working at something. One of each is wondering.
  mark(4.3, 3.6, 3, 1, HAIR, 'calm', 'happy', 'surprised', 'sleepy', 'thinking'),
  mark(-4.3, 3.6, 3, 1, HAIR, 'calm', 'happy', 'surprised', 'sleepy'),
  mark(4.1, 2.6, 3, 1, HAIR, 'focused'),
  mark(-4.1, 2.6, 3, 1, HAIR, 'focused', 'thinking'),
]

type Cloth = readonly [radius: number, mark: number, pattern?: number, second?: number]

/** What an outfit changes about the plain body, and what it adds on top. */
interface Outfit {
  name: string
  torso: readonly [from: number, end: number, mark: number, pattern?: number, second?: number]
  upper: Cloth
  fore: Cloth
  /** At most four solid ones, so a body's solid shapes stay at 26. */
  extra: readonly Part[]
}

const hem = (radius: number, ink: number) => cone('pelvis', [0, 0.2, 0], 'pelvis', [0, 1.4, 0], radius - 0.3, radius - 0.3, ink)
const collar = (ink: number, radius = 4.6) => cone('chest', [0, 4.4, 0.4], 'chest', [0, 5.4, 0.2], radius, radius - 0.6, ink)
const cuffs = (ink: number, radius = 2.5): Part[] => [cone('handL', [0, 2.2, 0], 'handL', [0, 3, 0], radius, radius, ink), cone('handR', [0, 2.2, 0], 'handR', [0, 3, 0], radius, radius, ink)]

const WARDROBE: readonly Outfit[] = [
  {
    name: 'tee',
    torso: [6, 6.3, TOP],
    upper: [2.7, TOP],
    fore: [2, SKIN],
    // With a backpack: its straps come over the shoulders.
    extra: [ball('chest', [0, -1.6, -6.8], [4.9, 5.4, 3.2], LEGS_SHADE), cone('chest', [3.6, 3.6, -3], 'chest', [3.4, -1, 5.8], 1.1, 1.1, TRIM), cone('chest', [-3.6, 3.6, -3], 'chest', [-3.4, -1, 5.8], 1.1, 1.1, TRIM), collar(TOP_SHADE)],
  },
  {
    name: 'hoodie',
    torso: [6.5, 6.7, TOP],
    upper: [2.8, TOP],
    fore: [2.7, TOP],
    // The hood lies on the back, the pocket stands off the belly, and the hem and the neck are ribbed.
    extra: [ball('chest', [0, 2.6, -6], [5.8, 4.8, 3.4], TOP_SHADE), ball('pelvis', [0, 2.4, 5.4], [4.6, 2.5, 2.1], TOP_SHADE), hem(7.1, TOP_SHADE), cone('chest', [0, 4.2, 1.4], 'chest', [0, 5.6, 0.8], 5.4, 4.8, TOP_SHADE)],
  },
  {
    name: 'jacket',
    torso: [6, 6.2, TRIM],
    upper: [2.9, TOP],
    fore: [2.7, TOP],
    // Worn open over a shirt: a back and two fronts, each its own thickness, that don't meet in the middle.
    extra: [ball('chest', [0, -2.6, -1.2], [7, 6.6, 6.1], TOP), ball('chest', [4.2, -2.6, 1.6], [3.4, 6.5, 5.4], TOP), ball('chest', [-4.2, -2.6, 1.6], [3.4, 6.5, 5.4], TOP), collar(TOP_SHADE, 5.4)],
  },
  {
    name: 'stripes',
    torso: [6.2, 6.5, TOP, BANDS, TRIM],
    upper: [2.7, TOP, BANDS, TRIM],
    fore: [2.5, TOP, BANDS, TRIM],
    // With a tote on the right shoulder.
    extra: [hem(6.7, TRIM), collar(TRIM), ball('chest', [-8.8, -6.4, 0.6], [2.2, 4.2, 4.6], HELD), cone('chest', [-6.6, 3.4, 0.4], 'chest', [-8.6, -3.4, 0.6], 1, 1, HELD_SHADE)],
  },
  {
    name: 'dress',
    torso: [5.6, 6.1, TOP],
    upper: [2.7, TOP],
    fore: [2, SKIN],
    // The skirt is a bell that swings a beat behind the hips, with a band round its edge.
    extra: [ball('hem', [0, 0.6, 0], [8.8, 5.6, 8.4], TOP), ball('hem', [0, -2.6, 0], [8.5, 1.7, 8.1], TRIM), collar(TRIM, 5), cone('pelvis', [0, 2.8, 0], 'pelvis', [0, 3.6, 0], 6.1, 6.1, TRIM)],
  },
  {
    name: 'overalls',
    torso: [6, 6.3, TOP],
    upper: [2.7, TOP],
    fore: [2.5, TOP],
    extra: [ball('pelvis', [0, 0.6, 0], [6.8, 4.6, 6.7], LEGS), box('chest', [0, -1.8, 5.2], [3.6, 3.4, 1.4], LEGS), cone('chest', [3, 1.4, 6], 'chest', [3.6, 5.2, -0.4], 1.1, 1.1, LEGS_SHADE), cone('chest', [-3, 1.4, 6], 'chest', [-3.6, 5.2, -0.4], 1.1, 1.1, LEGS_SHADE)],
  },
  { name: 'varsity', torso: [6.6, 6.8, TOP, FRONT_LINE, WHITE], upper: [2.9, WHITE], fore: [2.7, WHITE], extra: [hem(7, TRIM), collar(TRIM, 5.2), ...cuffs(TRIM, 2.9)] },
  {
    name: 'puffer',
    torso: [7.2, 7.4, TOP, BANDS, TOP_SHADE],
    upper: [3.3, TOP, BANDS, TOP_SHADE],
    fore: [3, TOP, BANDS, TOP_SHADE],
    // With a scarf wound round the neck, one end hanging down the front.
    extra: [ball('chest', [0, 5, 0.4], [6.6, 2.6, 6.2], TRIM), cone('chest', [2.8, 3.4, 6.4], 'chest', [3.2, -3.6, 7.2], 1.7, 1.5, TRIM), ...cuffs(TRIM, 2.6)],
  },
]

export const OUTFITS: readonly string[] = WARDROBE.map((outfit) => outfit.name)

/** What's held, the same on every body: a card with a pale face (and a second, for a lid or a leaf), two sticks and a cup. */
const PROPS: readonly Part[] = [
  box('sign', O, [3, 4, 0.4], HELD),
  box('sign', [0, 0, 0.3], [2.4, 3.4, 0.25], WHITE),
  box('laptop', O, [3, 4, 0.4], HELD),
  box('laptop', [0, 0, 0.3], [2.4, 3.4, 0.25], WHITE),
  cone('stick', O, 'stick', [0, 6, 0], 0.7, 0.5, HELD_SHADE),
  cone('stick2', O, 'stick2', [0, 6, 0], 0.7, 0.5, HELD_SHADE),
  cone('cup', O, 'cup', [0, 2.4, 0], 1.6, 2, HELD),
]

/** A body: the face, the head, the trunk, the limbs, what can be held, then the outfit's own pieces. */
function body(outfit: Outfit): Part[] {
  const [from, end, torso, pattern, second] = outfit.torso
  const limb = (side: 'L' | 'R'): Part[] => [
    cone(`shoulder${side}`, O, `elbow${side}`, O, outfit.upper[0], outfit.upper[0] - 0.2, outfit.upper[1], outfit.upper[2], outfit.upper[3]),
    cone(`elbow${side}`, O, `hand${side}`, O, outfit.fore[0], outfit.fore[0], outfit.fore[1], outfit.fore[2], outfit.fore[3]),
    ball(`hand${side}`, O, [2.7, 2.7, 2.7], SKIN),
    cone(`hip${side}`, O, `knee${side}`, O, 3.2, 2.9, LEGS),
    cone(`knee${side}`, O, `foot${side}`, BUILD.ankle, 2.9, 2.7, LEGS),
    // The sole is the lower half, in white.
    ball(`foot${side}`, [0, 2.3, 1.7], [3.3, 2.5, 4.9], WHITE, BANDS, SHOES),
  ]
  return [...FACE, ball('head', O, HEAD, SKIN), cone('pelvis', [0, 1.8, 0], 'chest', [0, -1.2, 0], from, end, torso, pattern, second), ...limb('L'), ...limb('R'), ...PROPS, ...outfit.extra]
}

export const BODIES: readonly (readonly Part[])[] = WARDROBE.map(body)

/** Hair that every cropped style starts from: a shell a little bigger than the skull, set back and up so the face is left bare. */
const cap = (ink = HAIR, grow = 0, pattern = PLAIN, second = 0) => ball('head', [0, 2.2, -2.2], [9.5 + grow, 8.6 + grow, 8.9 + grow], ink, pattern, second)
const fringe = (x: number, ink = HAIR) => ball('head', [x, 6.6, 3.8], [6.4, 3, 4.8], ink)
/** Hair in front of each ear and low on the back of the neck: what makes a crop a head of hair and not a cap. */
const burns = (ink = HAIR, length = 3.6): Part[] => [ball('head', [8.3, 0.8 - length / 2, 1.8], [1.6, length, 2.8], ink), ball('head', [-8.3, 0.8 - length / 2, 1.8], [1.6, length, 2.8], ink)]
const nape = (ink = HAIR, drop = 0) => ball('head', [0, -4.4 - drop, -5.4], [6.8, 3.8 + drop, 3.9], ink)
const lock = (x: number, z: number, length: number, ink = HAIR, tip = 1.5) => cone('head', [x, -1, z], 'head', [x * 1.04, -1 - length, z * 1.04], 2, tip, ink)
const round = (degrees: number, far: number): [number, number] => [far * Math.sin((degrees * Math.PI) / 180), far * Math.cos((degrees * Math.PI) / 180)]

const STYLES: readonly (readonly [string, readonly Part[]])[] = [
  ['short', [cap(), fringe(-2.6), ball('head', [4.4, 7.4, 2.4], [4.4, 2.6, 4.2], HAIR_LIGHT), ...burns(), nape()]],
  ['quiff', [cap(), ball('head', [1, 7.6, 4.4], [5.4, 4, 4.6], HAIR), ball('head', [1.6, 9.4, 5.6], [3.6, 2.6, 3], HAIR_LIGHT), ...burns(HAIR, 2.6), nape()]],
  ['buzz', [ball('head', [0, 2, -1.8], [9.25, 8.4, 8.7], HAIR), ball('head', [0, 6.4, 2.6], [7.2, 2.2, 5.2], HAIR), ...burns(HAIR, 2), nape(HAIR, -0.8)]],
  ['long', [cap(), fringe(-3), cone('head', [0, -1, -4.4], 'tail', [0, -2.5, 6], 8.2, 6.6, HAIR), lock(8.2, 1.6, 8.5), lock(-8.2, 1.6, 8.5)]],
  ['bob', [cap(), ball('head', [0, 6.6, 4], [7.8, 3, 4.6], HAIR), ball('head', [0, -2.6, -2.6], [10.2, 6.6, 8.4], HAIR), ball('head', [8.5, -2.8, 2.6], [2.3, 5.8, 3.8], HAIR), ball('head', [-8.5, -2.8, 2.6], [2.3, 5.8, 3.8], HAIR), ball('head', [0, -7.6, -3.4], [9.4, 1.6, 7.4], HAIR_LIGHT)]],
  ['ponytail', [cap(), fringe(2.4), ...burns(HAIR, 2.4), ball('head', [0, 3.5, -9.6], [2.2, 2.2, 2], TRIM), cone('head', [0, 3, -10.4], 'tail', [0, 2.5, 1], 3, 1.6, HAIR)]],
  ['bun', [cap(), ...burns(HAIR, 2.4), nape(HAIR, -0.6), ball('head', [0, 9.6, -3.4], [4.2, 3.8, 4.2], HAIR), ball('head', [0, 7.2, -3], [2.6, 1, 2.6], TRIM)]],
  ['curly', [ball('head', [0, 2.6, -1.8], [11.6, 10.4, 10.6], HAIR, CURLS, HAIR_LIGHT)]],
  ['puffs', [cap(), ball('head', [8.6, 7.4, -1.6], [4.6, 4.6, 4.6], HAIR, CURLS, HAIR_LIGHT), ball('head', [-8.6, 7.4, -1.6], [4.6, 4.6, 4.6], HAIR, CURLS, HAIR_LIGHT)]],
  ['locs', [cap(), fringe(0), ...[-150, -110, -75, 75, 110, 150, 180].map((degrees, at) => lock(...round(degrees, 8.4), 7 + (at % 3), at % 2 ? HAIR_LIGHT : HAIR, 1.3))]],
  [
    'braids',
    [
      cap(),
      cone('head', [7.6, -2, -3], 'tail', [8.4, 1, 10], 2.2, 1.8, HAIR, BANDS, HAIR_LIGHT),
      cone('head', [-7.6, -2, -3], 'tail', [-8.4, 1, 10], 2.2, 1.8, HAIR, BANDS, HAIR_LIGHT),
      ball('tail', [8.4, 0.4, 10], [2.1, 1.3, 2.1], TRIM),
      ball('tail', [-8.4, 0.4, 10], [2.1, 1.3, 2.1], TRIM),
    ],
  ],
  ['hijab', [ball('head', [0, 1.4, -1.5], [9.9, 9.2, 9.3], TRIM), ball('head', [0, -6.4, 0.6], [7.8, 4.2, 8], TRIM), cone('head', [0, -5, -1], 'chest', [0, 1, -0.6], 8.2, 8.8, TRIM)]],
  ['turban', [ball('head', [0, 4.4, -0.8], [9.9, 7.4, 9.6], TRIM), ball('head', [0, 8.2, 1.4], [6.4, 4.6, 6], TRIM), ball('head', [0, 5.2, 7.4], [2.2, 2.6, 1.6], HAIR_LIGHT), ball('head', [0, -5.6, 3.2], [6.6, 3.6, 5.4], HAIR)]],
  ['beanie', [ball('head', [0, 3.6, -0.8], [9.7, 7.6, 9.4], TRIM), ball('head', [0, 1.4, -0.6], [10.1, 1.9, 9.8], WHITE), ball('head', [0, 11.6, -1], [2.4, 2.4, 2.4], WHITE), ball('head', [0, -0.6, -2.6], [9.2, 5.6, 7.6], HAIR)]],
  ['cap', [ball('head', [0, 3.4, -0.8], [9.6, 7, 9.3], TRIM), ball('head', [0, 3.2, 9.4], [6.6, 0.9, 5.4], TRIM), ball('head', [0, 10, -0.8], [1.2, 0.8, 1.2], WHITE), ball('head', [0, -0.6, -2.6], [9.2, 5.6, 7.6], HAIR)]],
  [
    'pigtails',
    [
      cap(),
      fringe(0),
      ball('head', [9, 2.4, -2], [1.8, 1.8, 1.8], TRIM),
      ball('head', [-9, 2.4, -2], [1.8, 1.8, 1.8], TRIM),
      cone('head', [9.6, 2, -2.4], 'tail', [12, 2, 9], 3, 1.6, HAIR),
      cone('head', [-9.6, 2, -2.4], 'tail', [-12, 2, 9], 3, 1.6, HAIR),
    ],
  ],
  // Headphones, worn over a crop: a band over the top and a cup on each ear.
  ['headphones', [cap(), fringe(-2.6), nape(), ball('head', [0, 2.6, -0.6], [10.3, 9.8, 1.5], EYE), ball('head', [9.6, -0.4, -0.6], [2.2, 3.6, 3.6], TRIM), ball('head', [-9.6, -0.4, -0.6], [2.2, 3.6, 3.6], TRIM)]],
]

export const HAIRS: readonly string[] = STYLES.map(([name]) => name)
/** One list a hair: hats and coverings included. All of it rides the head, or the tail that trails it. */
export const HAIRDOS: readonly (readonly Part[])[] = STYLES.map(([, parts]) => parts)

// ---- Movement ----------------------------------------------------------------------------------

type Turn = readonly [pitch: number, yaw: number, roll: number]

/** A joint's turn, as the renderer does it: Ry(yaw) * Rx(pitch) * Rz(roll). */
function turned(v: Vec, [pitch, yaw, roll]: Turn): Vec {
  const [x1, y1] = [v[0] * Math.cos(roll) - v[1] * Math.sin(roll), v[0] * Math.sin(roll) + v[1] * Math.cos(roll)]
  const [y2, z2] = [y1 * Math.cos(pitch) - v[2] * Math.sin(pitch), y1 * Math.sin(pitch) + v[2] * Math.cos(pitch)]
  return [x1 * Math.cos(yaw) + z2 * Math.sin(yaw), y2, -x1 * Math.sin(yaw) + z2 * Math.cos(yaw)]
}
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const times = (a: Vec, by: number): Vec => [a[0] * by, a[1] * by, a[2] * by]
const size = (a: Vec) => Math.hypot(a[0], a[1], a[2])
const mixed = (from: number, to: number, by: number) => from + (to - from) * by

/** The middle joint of a two-bone limb whose bones are each `bone` long: it bends toward `pole`. Past full reach the limb is simply straight. */
function bend(from: Vec, to: Vec, bone: number, pole: Vec): Vec {
  const span = sub(to, from)
  const far = Math.min(size(span), bone * 2 - 0.01)
  const along = times(span, 1 / (size(span) || 1))
  const lean = pole[0] * along[0] + pole[1] * along[1] + pole[2] * along[2]
  const off = sub(pole, times(along, lean))
  const rise = Math.sqrt(Math.max(0, bone * bone - (far * far) / 4))
  return add(add(from, times(along, far / 2)), times(off, rise / (size(off) || 1)))
}

/**
 * An arm, either swung from the shoulder (forward and out, with the elbow's own bend on top) or
 * with its hand sent to a place measured from the chest (x toward the figure's left, y up, z
 * forward), the elbow leaning the way of `pole`.
 */
type Arm = { swing: number; out: number; elbow: number } | { to: Vec; pole?: Vec }

/** Something held: riding a hand, both hands, the hips or the ground, a little way off it and turned. */
interface Held {
  on: 'handL' | 'handR' | 'hands' | 'pelvis' | 'ground'
  at: Vec
  turn: Turn
  scale: number
}
type Prop = 'sign' | 'laptop' | 'stick' | 'stick2' | 'cup'

/** One key pose, before the limbs are worked out. Sides are [left, right]; the left is +x. */
interface Key {
  /** The hips: where, and how they're turned. */
  pelvis: Vec
  hips: Turn
  /** The chest's own turn, and the head's, both measured from straight ahead and not from the part below. */
  chest: Turn
  head: Turn
  /** The shoulders lifted: a shrug, a laugh. */
  shrug: number
  feet: readonly [Vec, Vec]
  /** Each foot tipped on its toe (plus) or heel (minus). */
  toes: readonly [number, number]
  /** How far the knees point out to the sides: sitting cross-legged. */
  splay: number
  arms: readonly [Arm, Arm]
  props: Partial<Record<Prop, Held>>
}

const arm = (swing: number, out: number, elbow: number): Arm => ({ swing, out, elbow })
const to = (x: number, y: number, z: number, pole?: Vec): Arm => ({ to: [x, y, z], pole })
const DOWN = arm(0.05, 0.12, 0.2)
const STAND: Key = {
  pelvis: [0, BUILD.pelvis, 0],
  hips: [0, 0, 0],
  chest: [0, 0, 0],
  head: [0, 0, 0],
  shrug: 0,
  feet: [[BUILD.stance, 0, 0.4], [-BUILD.stance, 0, 0.4]],
  toes: [0, 0],
  splay: 0.25,
  arms: [DOWN, DOWN],
  props: {},
}
const key = (change: Partial<Key>, base: Key = STAND): Key => ({ ...base, ...change })
const keys = (count: number, make: (at: number, phase: number) => Key): Key[] => Array.from({ length: count }, (_, at) => make(at, at / count))
const TAU = Math.PI * 2
const ease = (by: number) => by * by * (3 - 2 * by)
const wave = (phase: number, lag = 0) => Math.sin(TAU * (phase - lag))
const up = (by: number): Vec => [0, BUILD.pelvis + by, 0]

/** Units a planted foot is carried back under the body. A cycle covers this over the share of it a foot is planted. */
const STEP = { walk: 9, run: 10.4 }
const PLANTED = { walk: 0.5, run: 0.36 }
const BLOCK = 8 * Math.SQRT2
/** Ground blocks a whole cycle of the clip covers: move a person this far a cycle and the planted foot stays where it was put. */
export const STRIDE = { walk: STEP.walk / PLANTED.walk / BLOCK, run: STEP.run / PLANTED.run / BLOCK } as const

/** A foot through a stride: planted and carried straight back, rolling from heel to toe, then lifted and swung through. */
function stride(phase: number, side: number, step: number, planted: number, lift: number, kick: number): [Vec, number] {
  const at = ((phase % 1) + 1) % 1
  const x = side * (BUILD.stance - 0.7)
  if (at < planted) {
    const through = at / planted
    return [[x, 0, step / 2 - step * through], through < 0.15 ? -0.35 * (1 - through / 0.15) : through > 0.7 ? (through - 0.7) * 2.2 : 0]
  }
  const swing = (at - planted) / (1 - planted)
  return [[x, lift * Math.sin(Math.PI * swing) ** 0.9, -step / 2 + step * ease(swing)], mixed(0.66 + kick * Math.sin(Math.PI * Math.min(1, swing * 1.6)), -0.35, ease(swing))]
}

const IDLE = keys(12, (_, phase) => {
  const breath = wave(phase)
  const shift = wave(phase, 0.1)
  return key({
    pelvis: [0.7 * shift, BUILD.pelvis - 0.15 + 0.15 * breath, 0],
    hips: [0, 0.03 * shift, 0.035 * shift],
    chest: [-0.02 * breath, -0.04 * shift, -0.02 * shift],
    head: [0.03 * wave(phase, 0.2), 0.1 * wave(phase, 0.32), 0.02 * shift],
    shrug: 0.25 * breath,
    arms: [arm(0.05 + 0.03 * breath, 0.12 + 0.02 * breath, 0.2), arm(0.05 - 0.03 * breath, 0.12 + 0.02 * breath, 0.22)],
  })
})

const WALK = keys(12, (_, phase) => {
  const [left, leftToe] = stride(phase, 1, STEP.walk, PLANTED.walk, 3.2, 0.2)
  const [right, rightToe] = stride(phase + 0.5, -1, STEP.walk, PLANTED.walk, 3.2, 0.2)
  // Lowest as the weight lands, highest as the other leg passes: the bounce.
  const bounce = -Math.cos(2 * TAU * (phase - 0.045))
  // The forearm is a beat behind the upper arm: drag at the elbow.
  const swung = (side: number) => arm(-side * 0.55 * Math.cos(TAU * phase) + 0.05, 0.14, 0.3 + 0.3 * (0.5 - side * 0.5 * Math.cos(TAU * (phase - 0.09))))
  return key({
    pelvis: [0.9 * wave(phase), BUILD.pelvis - 0.9 + 0.8 * bounce, 0],
    hips: [0.04, -0.2 * Math.cos(TAU * phase), 0.07 * wave(phase)],
    chest: [0.07, 0.16 * Math.cos(TAU * (phase - 0.03)), -0.05 * wave(phase)],
    head: [0.02 - 0.03 * bounce, 0.03 * Math.cos(TAU * (phase - 0.1)), 0.02 * wave(phase, 0.08)],
    feet: [left, right],
    toes: [leftToe, rightToe],
    splay: 0.12,
    arms: [swung(1), swung(-1)],
  })
})

const RUN = keys(12, (_, phase) => {
  const [left, leftToe] = stride(phase, 1, STEP.run, PLANTED.run, 6.4, 0.7)
  const [right, rightToe] = stride(phase + 0.5, -1, STEP.run, PLANTED.run, 6.4, 0.7)
  // Sinking through each planted foot and thrown up into the flight between them.
  const bounce = -Math.cos(2 * TAU * (phase - PLANTED.run / 2))
  const pumped = (side: number) => arm(-side * 0.95 * Math.cos(TAU * phase) + 0.1, 0.2, 1.45 + side * 0.25 * Math.cos(TAU * (phase - 0.08)))
  return key({
    pelvis: [0.5 * wave(phase), BUILD.pelvis - 1.5 + 1.3 * bounce, 0],
    hips: [0.18, -0.3 * Math.cos(TAU * phase), 0.05 * wave(phase)],
    chest: [0.34, 0.26 * Math.cos(TAU * (phase - 0.03)), -0.04 * wave(phase)],
    head: [0.1, 0.04 * Math.cos(TAU * (phase - 0.1)), 0],
    feet: [left, right],
    toes: [leftToe, rightToe],
    splay: 0.08,
    arms: [pumped(1), pumped(-1)],
  })
})

const both = (one: Arm): readonly [Arm, Arm] => [one, one]
/** The same reach on both sides: the right hand goes to the mirror of the left's place. */
const pair = (x: number, y: number, z: number, pole?: Vec): readonly [Arm, Arm] => [to(x, y, z, pole), to(-x, y, z, pole && [-pole[0], pole[1], pole[2]])]
const tuck = (left: number, right: number): readonly [Vec, Vec] => [[BUILD.stance, left, 1], [-BUILD.stance, right, -0.6]]

/** Crouch, launch, peak, fall, land. None is lifted off the ground: the height is the world's to give. */
const JUMP = [
  key({ pelvis: [0, BUILD.pelvis - 3.4, -0.6], hips: [0.3, 0, 0], chest: [0.5, 0, 0], head: [0.15, 0, 0], arms: both(arm(-0.9, 0.3, 0.5)) }),
  key({ pelvis: [0, BUILD.pelvis + 0.8, 0.4], hips: [-0.05, 0, 0], chest: [-0.1, 0, 0], head: [-0.15, 0, 0], toes: [0.7, 0.7], arms: both(arm(2.3, 0.3, 0.2)) }),
  key({ feet: tuck(3.4, 4.4), toes: [0.5, 0.6], chest: [0.1, 0, 0], arms: both(arm(2.7, 0.6, 0.3)) }),
  key({ feet: tuck(1, 1.6), toes: [0.5, 0.5], head: [0.1, 0, 0], arms: both(arm(0.4, 1.3, 0.3)) }),
  key({ pelvis: [0, BUILD.pelvis - 2.8, -0.4], hips: [0.25, 0, 0], chest: [0.4, 0, 0], head: [0.2, 0, 0], arms: both(arm(0.7, 0.5, 0.6)) }),
]

/**
 * Over a low wall: the left hand goes down on it and stays there while the hips pass over and the
 * legs swing by on the right, tucked. It goes by how far across they are. Not lifted either, and at
 * the top the wall is just under y = 0.
 */
const VAULT = [
  key({ pelvis: [0, BUILD.pelvis - 2, 0.6], hips: [0.3, 0, 0], chest: [0.5, 0.1, 0], head: [0.05, 0, 0], feet: [[BUILD.stance, 0, 2.6], [-BUILD.stance, 0.6, -3.4]], toes: [0, 0.6], arms: [to(6, -3, 9.6), arm(-0.7, 0.3, 0.7)] }),
  key({ pelvis: [-0.6, BUILD.pelvis - 1.6, 0.6], hips: [0.5, 0, -0.2], chest: [0.85, 0.1, -0.25], head: [0.15, 0, 0.05], feet: [[BUILD.stance - 1, 1.6, -3], [-BUILD.stance - 2, 4.4, -5]], toes: [0.8, 0.9], arms: [to(5.6, -10, 7), arm(0.3, 0.9, 0.7)] }),
  key({ pelvis: [-2.4, BUILD.pelvis - 1.4, 0], hips: [0.4, 0, -0.5], chest: [0.8, 0.1, -0.5], head: [0.1, 0, 0.1], feet: [[-4.6, 5.4, -3], [-9, 6.6, -2]], toes: [0.7, 0.6], splay: 0.1, arms: [to(7, -12, 3), arm(0.5, 1.5, 0.4)] }),
  key({ pelvis: [-2.8, BUILD.pelvis - 1.2, 0], hips: [0.1, 0, -0.5], chest: [0.6, 0.1, -0.5], head: [0, 0, 0.12], feet: [[-4.4, 5.6, 3.4], [-8.6, 6.4, 4.6]], toes: [0.1, 0], splay: 0.1, arms: [to(7.4, -12, -1), arm(0.6, 1.6, 0.3)] }),
  key({ pelvis: [-1.2, BUILD.pelvis - 0.6, -0.4], hips: [-0.1, 0, -0.2], chest: [0.3, 0, -0.2], head: [0.05, 0, 0.05], feet: [[0.6, 3, 4.8], [-5.4, 3.6, 4]], toes: [-0.1, 0], arms: [to(8, -9, -4), arm(0.7, 1.1, 0.4)] }),
  key({ pelvis: [0, BUILD.pelvis - 0.4, 0], chest: [0.15, 0, 0], head: [0.12, 0, 0], feet: [[BUILD.stance, 0.8, 2.4], [-BUILD.stance, 1.4, 0]], toes: [0.2, 0.4], arms: [arm(0.1, 1, 0.4), arm(0.6, 0.9, 0.5)] }),
  key({ pelvis: [0, BUILD.pelvis - 2.6, 0], hips: [0.25, 0, 0], chest: [0.4, 0, 0], head: [0.15, 0, 0], feet: [[BUILD.stance, 0, 2], [-BUILD.stance, 0, -1]], toes: [0, 0.3], arms: both(arm(0.4, 0.5, 0.7)) }),
]

/** Dip, raise, three swings of the forearm, and down again: with the right hand. */
const WAVE = [
  // Down and away first, so the arm has somewhere to come from, then up past where it will wave.
  key({ pelvis: [-0.6, BUILD.pelvis - 1.2, 0], arms: [arm(0.1, 0.2, 0.3), arm(-0.4, 0.3, 0.9)], chest: [0.08, 0.1, -0.1], head: [0.1, 0, -0.06] }),
  key({ pelvis: [0.8, BUILD.pelvis + 0.9, 0], toes: [0.3, 0.3], shrug: 1, arms: [arm(-0.2, 0.3, 0.3), arm(0.15, 2.7, 0.3)], chest: [-0.08, -0.08, 0.14], head: [-0.1, 0, 0.12] }),
  ...[2.3, 0.5, 2.3, 0.5, 2.3, 0.5].map((elbow, at) => {
    const side = at % 2 ? 1 : -1
    return key({ pelvis: [0.6 + 0.9 * side, BUILD.pelvis + (at % 2 ? 0.2 : -0.3), 0], hips: [0, 0, 0.05 * side], shrug: 0.6, arms: [arm(-0.1, 0.22 - 0.06 * side, 0.3), arm(0.15, 2.3 + 0.12 * side, elbow)], chest: [-0.04, -0.06, 0.08 + 0.08 * side], head: [-0.06, -0.06, 0.08 + 0.12 * side] })
  }),
  key({ arms: [DOWN, arm(0.3, 1.1, 1.2)], head: [0, 0, 0.03], pelvis: up(-0.6) }),
  key({ arms: [DOWN, arm(0, 0.1, 0.35)], pelvis: up(-0.3) }),
]

const off = (lift: number, base: Key): Key => ({ ...base, pelvis: add(base.pelvis, [0, lift, 0]), feet: [add(base.feet[0], [0, lift, 0]), add(base.feet[1], [0, lift, 0])] })
/** A jump for joy, lifted here because it's a gesture and not a move: sink, spring, hang, drop, settle. */
const CHEER = [
  key({ pelvis: [0, BUILD.pelvis - 4, -0.8], hips: [0.3, 0, 0], chest: [0.5, 0, 0], head: [0.2, 0, 0], splay: 0.6, arms: both(arm(-1, 0.4, 0.8)) }),
  off(2, key({ toes: [0.9, 0.9], chest: [-0.14, 0, 0], head: [-0.2, 0, 0], shrug: 1.2, arms: both(arm(2, 0.8, 0.5)) })),
  off(7, key({ feet: tuck(1.6, 3.2), toes: [0.6, 0.7], chest: [-0.2, 0, 0], head: [-0.3, 0, 0], shrug: 2, arms: both(arm(2.9, 0.95, 0.1)) })),
  off(8.5, key({ feet: tuck(3, 1.8), toes: [0.6, 0.6], chest: [-0.18, 0, 0], head: [-0.3, 0, 0], shrug: 2.2, arms: both(arm(3, 1.1, 0.05)) })),
  off(4, key({ toes: [0.5, 0.5], head: [-0.1, 0, 0], shrug: 1.4, arms: both(arm(2.7, 0.9, 0.3)) })),
  key({ pelvis: [0, BUILD.pelvis - 3.4, -0.5], hips: [0.22, 0, 0], chest: [0.36, 0, 0], head: [0.14, 0, 0], splay: 0.6, arms: both(arm(1.4, 1, 1.1)) }),
  key({ pelvis: up(0.6), arms: both(arm(0.8, 0.7, 0.9)) }),
  key({ arms: both(arm(0.2, 0.25, 0.5)) }),
]

/** Head back, a hand to the belly, and the shoulders going. */
const LAUGH = keys(8, (at, phase) => {
  const shake = at % 2 ? 1 : -1
  const swell = wave(phase)
  return key({
    pelvis: [0, BUILD.pelvis - 0.5 + 0.3 * shake, -0.5],
    hips: [-0.06, 0, 0],
    chest: [-0.16 - 0.05 * swell + 0.05 * shake, 0.04 * swell, 0],
    head: [-0.34 - 0.08 * swell - 0.06 * shake, 0.08 * swell, 0.05 * swell],
    shrug: 0.9 + 0.8 * shake,
    arms: [to(-1.6, -4.2 + 0.4 * shake, 6.6), arm(-0.15, 0.3, 0.5 + 0.15 * shake)],
  })
})

/** Draw back, throw the right arm out past where it will rest, then rest there. */
const POINT = [
  key({ chest: [0.02, -0.25, 0], arms: [DOWN, arm(-0.3, 0.3, 1.6)], head: [0, -0.1, 0] }),
  key({ chest: [0.12, 0.2, 0], pelvis: [0, BUILD.pelvis - 0.4, 0.8], arms: [arm(-0.4, 0.3, 0.5), arm(1.75, 0.05, 0)], head: [0.04, 0.05, 0] }),
  key({ chest: [0.08, 0.14, 0], pelvis: [0, BUILD.pelvis - 0.2, 0.5], arms: [arm(-0.25, 0.25, 0.4), arm(1.5, 0.08, 0.12)] }),
  key({ chest: [0.08, 0.12, 0], pelvis: [0, BUILD.pelvis - 0.2, 0.5], arms: [arm(-0.2, 0.22, 0.35), arm(1.56, 0.08, 0.08)] }),
  key({ chest: [0.07, 0.12, 0], pelvis: [0, BUILD.pelvis - 0.1, 0.5], arms: [arm(-0.2, 0.22, 0.35), arm(1.52, 0.08, 0.1)], head: [0.03, 0, 0] }),
  key({ chest: [0.08, 0.12, 0], pelvis: [0, BUILD.pelvis - 0.2, 0.5], arms: [arm(-0.2, 0.22, 0.35), arm(1.56, 0.08, 0.08)] }),
]

// Sat cross-legged: the knees out to the sides and the feet drawn in.
const FLAT: Turn = [-Math.PI / 2, 0, 0]
const SEAT: Key = key({ pelvis: [0, 6.2, -1], hips: [-0.06, 0, 0], chest: [0.16, 0, 0], splay: 1.5, feet: [[-1.6, 0.3, 7.4], [1.6, 0.3, 6.2]], toes: [0.6, 0.6] })
const LAPTOP: Partial<Record<Prop, Held>> = { sign: { on: 'pelvis', at: [0, 1.6, 9], turn: FLAT, scale: 1.5 }, laptop: { on: 'pelvis', at: [0, 6.6, 14.6], turn: [-0.2, Math.PI, 0], scale: 1.5 } }

/** The first frame of sitting that loops: the ones before it are the sitting down. */
export const SIT_LOOP = 3
const SIT = [
  key({ pelvis: [0, BUILD.pelvis - 3, -1.5], hips: [0.3, 0, 0], chest: [0.45, 0, 0], splay: 0.6, arms: both(arm(0.5, 0.3, 0.6)) }),
  key({ pelvis: [0, BUILD.pelvis - 6.4, -2.4], hips: [0.2, 0, 0], chest: [0.4, 0, 0], splay: 1.2, feet: [[BUILD.stance + 1, 0, 2], [-BUILD.stance - 1, 0, 2]], arms: both(arm(0.3, 0.5, 0.7)) }),
  key({ pelvis: [0, 6.8, -1.2], chest: [0.24, 0, 0], arms: both(arm(0.5, 0.3, 1)) }, SEAT),
  // Then at rest: hands on the knees, looking about.
  ...keys(6, (_, phase) => key({ pelvis: [0, 6.2 + 0.1 * wave(phase), -1], chest: [0.12 + 0.02 * wave(phase), 0.05 * wave(phase, 0.1), 0], head: [0.02, 0.22 * wave(phase, 0.2), 0.03 * wave(phase)], arms: pair(5.6, -4.6, 5.2) }, SEAT)),
]

/** Typing: fingers going, a still moment to read it back, and a look up from the screen. */
const TYPE = keys(14, (at) => {
  const tap = at < 8 ? (at % 2 ? 0.5 : -0.5) : 0
  const looks = at >= 10 && at <= 12
  return key({ chest: [looks ? 0.1 : 0.2, 0, 0], head: [looks ? -0.08 : 0.3, looks ? 0.3 : at === 8 || at === 9 ? 0.06 : 0, 0], shrug: at === 9 ? 0.5 : 0, arms: [to(2.8, -4.4 + tap, 7.6), to(-2.8, -4.4 - tap, 7.6)], props: LAPTOP }, SEAT)
})

/** Drawing on a sketchbook held on the left forearm, then leaning back with the head on one side to judge it. */
const SKETCH = keys(14, (at) => {
  const judging = at >= 9 && at <= 12
  const stroke = [0, 1, 2, 1, 0, 1.5, 2.4, 1.2, 0.4, 0, 0, 0, 0, 0.6][at]
  const pen: Arm = judging ? to(-5.4, -1.6, 7.4) : to(-0.6 + stroke * 1.3, -2.4 + (at % 2) * 0.9, 7.6)
  return key({
    pelvis: [-0.5, BUILD.pelvis - 0.2, judging ? -0.5 : 0],
    hips: [0, 0, -0.03],
    chest: [judging ? -0.06 : 0.14, 0.08, 0],
    head: [judging ? 0.12 : 0.36, judging ? 0.1 : 0.14, judging ? (at === 10 || at === 11 ? 0.22 : 0.1) : 0],
    arms: [to(4.6, -3, 5.8, [1, -0.6, -0.2]), pen],
    props: { sign: { on: 'handL', at: [-3.2, 2.4, 1.6], turn: [-1.15, 0.2, 0], scale: 1.45 }, stick: { on: 'handR', at: [0.4, -0.6, 1], turn: [-0.5, 0, 0.5], scale: 0.6 } },
  })
})

/** Sat with the knees up and apart and a circuit board on the ground between the feet: bent close over it with a short tool, a spark and a flinch, a look, and back in. */
const TINKER = keys(14, (at) => {
  const flinch = at === 8 ? 1 : at === 9 ? 0.7 : 0
  const close = at >= 3 && at <= 7 ? 1 : at >= 11 ? 0.7 : 0.4
  const poke = at % 2 ? 1 : 0
  return key({
    pelvis: [0, 6.2, -2],
    hips: [0.3 + 0.16 * close - 0.4 * flinch, 0, 0],
    chest: [0.4 + 0.16 * close - 0.7 * flinch, 0.06, 0],
    head: [0.5 + 0.1 * close - 0.7 * flinch, at === 10 ? -0.3 : 0.05, at === 10 ? 0.16 : 0],
    shrug: flinch * 2,
    splay: 0.95,
    feet: [[6.6, 0, 6.4], [-6.6, 0, 6.4]],
    toes: [0, 0],
    arms: [flinch ? to(8, 2, 3) : to(4, -8.6, 4.4), to(-1.4 - flinch * 6, -8.4 + poke + flinch * 11, 5.6 - flinch * 3)],
    props: { sign: { on: 'ground', at: [0, 0.7, 8.4], turn: [-Math.PI / 2, 0.12, 0], scale: 1.15 }, stick: { on: 'handR', at: [0.2, -1.4, 0.6], turn: [2.7, 0, 0.1], scale: 0.5 } },
  }, SEAT)
})

/** A controller in both hands, and the whole body steering with it. */
const PLAY = keys(12, (at, phase) => {
  const steer = [0, 0.5, 1, 1, 0.4, 0, -0.6, -1, -1, -0.3, 0, 0][at]
  const jolt = at === 3 || at === 8 ? 1 : 0
  return key({
    pelvis: [steer * 0.8, 6.2, -1],
    chest: [0.22 - 0.1 * jolt, 0.06 * steer, -0.14 * steer],
    head: [0.16, 0, -0.2 * steer],
    shrug: jolt * 0.9 + 0.2 * wave(phase * 3),
    arms: [to(2.6 + steer, -2.6 + jolt, 7.2), to(-2.6 + steer, -2.6 + jolt, 7.2)],
    props: { sign: { on: 'hands', at: [0, 0.6, 1.4], turn: [-1, 0, Math.PI / 2 - 0.3 * steer], scale: 0.7 } },
  }, SEAT)
})

/** Reading a book held open in both hands. The right hand turns a page. */
const READ = keys(12, (at, phase) => {
  const turning = at === 7 ? 0.5 : at === 8 ? 1 : at === 9 ? 0.4 : 0
  const book = (side: number): Held => ({ on: 'hands', at: [side * 3.1, 1.6, 0.6 + (side < 0 ? turning * 0.4 : 0)], turn: [-1.05, -side * (0.3 + (side < 0 ? turning * 0.5 : 0)), 0], scale: 1.05 })
  return key({
    pelvis: [0.6, BUILD.pelvis - 0.2 + 0.1 * wave(phase), 0],
    hips: [0, 0, 0.04],
    chest: [0.1, 0, -0.02],
    head: [0.34, 0.12 * wave(phase, 0.1) - turning * 0.1, 0.03],
    arms: [to(3.6, -2.6, 7.4), to(-3.6 + turning * 3.4, -2.6 + turning * 1.6, 7.4 + turning)],
    props: { sign: book(1), laptop: book(-1) },
  })
})

/** Looking at a phone in the left hand, the right thumb flicking up the screen. */
const PHONE = keys(12, (at, phase) => {
  const flick = at === 2 || at === 3 || at === 7 ? 1 : 0
  return key({
    pelvis: [-0.7, BUILD.pelvis - 0.3, 0],
    hips: [0, 0, -0.05],
    chest: [0.12, 0.06, 0.02],
    head: [0.4 + 0.02 * wave(phase), 0.1, at >= 9 ? 0.08 : 0],
    shrug: at === 10 ? 0.6 : 0,
    arms: [to(2.6, -0.6, 7.2, [1, -0.8, 0]), flick || at === 4 || at === 8 ? to(-0.2, -1.8 + flick * 1.2, 7.8) : arm(0.1, 0.1, 0.5)],
    props: { sign: { on: 'handL', at: [-1.4, 3.6, 1.4], turn: [-1, 0.2, 0], scale: 0.95 } },
  })
})

/** A cup carried at the chest, brought up for a sip with the head tipped back, and lowered with a breath out. */
const SIP = keys(12, (at) => {
  const raised = [0, 0, 0.3, 0.8, 1, 1, 1, 0.6, 0.2, 0, 0, 0][at]
  return key({
    pelvis: [0.6, BUILD.pelvis - 0.2, 0],
    hips: [0, 0, 0.04],
    chest: [-0.05 * raised, 0, 0],
    head: [0.1 - 0.3 * raised, 0, 0],
    shrug: at === 9 ? -0.5 : raised * 0.6,
    arms: [arm(0.05, 0.14, 0.3), to(-2.6 + raised * 1.2, -1.6 + raised * 8.4, 7 + raised * 1.6, [-1, -0.2, -0.3])],
    props: { cup: { on: 'handR', at: [0.6, 0.4, 1.6], turn: [-0.9 * raised * raised, 0, 0], scale: 1 } },
  })
})

/** Explaining something with the whole body: one hand thrown wide, then the other, then both opened out, leaning into each point. */
const TALK = keys(14, (at) => {
  // How far out each hand is: the right makes the first point, the left the second, and both the third.
  const right = [0.1, 0.7, 1, 0.9, 0.3, 0.1, 0.1, 0.1, 0.2, 0.7, 1, 1, 0.4, 0.1][at]
  const left = [0.1, 0.1, 0.2, 0.2, 0.5, 1, 0.9, 0.3, 0.2, 0.7, 1, 1, 0.4, 0.1][at]
  const lean = right - left
  const open = Math.min(right, left)
  return key({
    pelvis: [-1.6 * lean, BUILD.pelvis - 0.3 - 0.5 * open, 0.8 * Math.max(right, left)],
    hips: [0.05, -0.08 * lean, -0.07 * lean],
    chest: [0.12 * Math.max(right, left) - 0.2 * open, 0.26 * lean, -0.1 * lean],
    head: [0.06 - 0.22 * open, 0.2 * lean, -0.14 * lean],
    shrug: 1.4 * open + 0.4 * Math.max(right, left),
    // Out to the sides more than forward, or it's lost end on from in front.
    arms: [to(4.6 + left * 9.6, -5 + left * 10.4, 5 - left * 1.4, [1, -1, -0.2]), to(-4.6 - right * 10.4, -5 + right * 12.4, 5 - right * 1.8, [-1, -1, -0.2])],
  })
})

/** One hand on a hip, the head on one side, and nods that go all the way down: you can see it from across the plaza. */
const LISTEN = keys(12, (at, phase) => {
  const nod = [0, 0, -0.25, 1, -0.1, 1, 0, 0, -0.2, 0.9, 0, 0][at]
  const tilt = at >= 6 && at <= 10 ? 0.3 : 0.08
  return key({
    pelvis: [-1.3, BUILD.pelvis - 0.3 - 0.3 * Math.max(0, nod), 0.4],
    hips: [0.03, 0, -0.08],
    chest: [0.08 + 0.1 * nod, 0.08, 0.05 + 0.02 * wave(phase)],
    head: [0.04 + 0.5 * nod, 0.08, tilt],
    arms: [to(8.4, -6.6, 0.6, [1, 0.2, -1]), arm(0.05, 0.14, 0.3)],
  })
})

/** A hand to the chin, the other arm across to prop its elbow, and the eyes going up to where the answer might be. */
const THINK = keys(12, (at, phase) => {
  const away = at >= 4 && at <= 8
  const tap = at === 1 || at === 10 ? 0.5 : 0
  return key({
    pelvis: [0.7, BUILD.pelvis - 0.2, 0],
    hips: [0, 0, 0.05],
    chest: [-0.03, 0.08, -0.02],
    head: [away ? -0.24 : 0.06, away ? -0.36 : 0.1, away ? 0.1 : -0.06 + 0.02 * wave(phase)],
    arms: [to(-2.4, -3.2, 6.6), to(-2.2, 6.4 + tap, 8.2, [-0.6, -1, 0.2])],
  })
})

/** Turning half round to sweep the right arm up at the tile over the place, a look at it, and back to whoever's listening with an open hand. */
const PRESENT = keys(14, (at) => {
  const there = [0, 0.3, 0.8, 1, 1, 1, 1, 0.9, 0.5, 0.1, 0, 0, 0, 0][at]
  const offer = at >= 9 && at <= 12 ? 1 : 0
  return key({
    pelvis: [0.4 * there, BUILD.pelvis - 0.2 + (at === 1 ? -0.5 : 0), 0],
    hips: [0, -0.25 * there, 0],
    chest: [-0.1 * there, -0.7 * there, 0.06 * there],
    head: [-0.3 * (at >= 3 && at <= 6 ? 1 : there * 0.3), -0.9 * (at >= 3 && at <= 6 ? 1 : there * 0.4), 0],
    arms: [offer ? to(6.4, -2.6, 6.6, [1, -1, 0]) : arm(0.1, 0.16, 0.3), offer ? to(-6.6, -2.2 + (at === 10 ? 0.6 : 0), 6.8, [-1, -1, 0]) : arm(0.5 + 1.9 * there, 0.3 + 0.5 * there, 0.9 * (1 - there) + 0.1)],
  })
})

/** A loose groove: bouncing on the knees, the hips going one way and the shoulders the other, the arms pumping in turn. */
const DANCE = keys(16, (_, phase) => {
  const bounce = Math.abs(wave(phase * 2))
  const sway = wave(phase)
  const pump = (side: number) => arm(0.9 + 0.5 * side * wave(phase * 2, 0.05), 0.5, 1.5 - 0.5 * side * wave(phase * 2))
  return key({
    pelvis: [1.8 * sway, BUILD.pelvis - 2 + 1.5 * bounce, 0],
    hips: [0.05, 0.18 * sway, 0.14 * sway],
    chest: [0.08, -0.22 * wave(phase, 0.06), -0.12 * wave(phase, 0.06)],
    head: [0.05 * wave(phase * 2), 0.1 * wave(phase, 0.12), 0.12 * wave(phase, 0.14)],
    shrug: 0.5 * bounce,
    feet: [[BUILD.stance + 0.6, sway < -0.5 ? 1.2 : 0, 0.4], [-BUILD.stance - 0.6, sway > 0.5 ? 1.2 : 0, 0.4]],
    toes: [sway < -0.5 ? 0.5 : 0, sway > 0.5 ? 0.5 : 0],
    splay: 0.5,
    arms: [pump(1), pump(-1)],
  })
})

/** Arms up and over, a lean back on the toes, a lean to one side, and let go. */
const STRETCH = [
  key({ arms: both(arm(0.4, 0.4, 1.2)), chest: [0.06, 0, 0] }),
  key({ arms: both(arm(1.8, 0.6, 0.8)), shrug: 0.8 }),
  key({ arms: both(arm(2.9, 0.45, 0.1)), shrug: 1.8, chest: [-0.12, 0, 0], head: [-0.2, 0, 0], pelvis: up(0.8), toes: [0.35, 0.35] }),
  key({ arms: both(arm(3, 0.4, 0.05)), shrug: 2, chest: [-0.2, 0, 0], head: [-0.3, 0, 0], pelvis: up(1.1), toes: [0.45, 0.45] }),
  key({ arms: both(arm(3, 0.4, 0.05)), shrug: 2, chest: [-0.14, 0, 0.2], head: [-0.2, 0, 0.14], pelvis: [-0.8, BUILD.pelvis + 0.6, 0], toes: [0.3, 0.3] }),
  key({ arms: both(arm(3, 0.4, 0.05)), shrug: 2, chest: [-0.14, 0, 0.24], head: [-0.2, 0, 0.16], pelvis: [-0.9, BUILD.pelvis + 0.6, 0], toes: [0.3, 0.3] }),
  key({ arms: both(arm(2.4, 0.9, 0.5)), shrug: 1, chest: [-0.04, 0, 0.04] }),
  key({ arms: both(arm(0.8, 1.1, 0.6)), shrug: -0.4, pelvis: up(-0.6), chest: [0.08, 0, 0] }),
  key({ arms: both(arm(0.1, 0.3, 0.4)), pelvis: up(-0.3) }),
  key({}),
]

/** A hand comes up to the mouth, the head goes back and the shoulders up, held, and it all sinks. */
const YAWN = [
  key({ arms: [DOWN, arm(0.3, 0.2, 1.2)], head: [0.08, 0, 0] }),
  key({ arms: [DOWN, to(-1.6, 5, 8.6, [-1, -0.6, 0])], head: [-0.1, 0, 0], shrug: 0.6 }),
  key({ arms: [arm(-0.2, 0.3, 0.4), to(-1, 8.2, 9.6, [-1, -0.4, 0])], head: [-0.3, 0, 0.04], chest: [-0.1, 0, 0], shrug: 1.5 }),
  key({ arms: [arm(-0.3, 0.4, 0.4), to(-1, 8.8, 9.4, [-1, -0.4, 0])], head: [-0.38, 0, 0.06], chest: [-0.14, 0, 0], shrug: 2, pelvis: up(0.4) }),
  key({ arms: [arm(-0.3, 0.4, 0.4), to(-1, 8.8, 9.4, [-1, -0.4, 0])], head: [-0.4, 0, 0.06], chest: [-0.15, 0, 0], shrug: 2.1, pelvis: up(0.5) }),
  key({ arms: [arm(-0.2, 0.3, 0.4), to(-1, 8.2, 9.6, [-1, -0.4, 0])], head: [-0.3, 0, 0.04], chest: [-0.1, 0, 0], shrug: 1.6 }),
  key({ arms: [DOWN, to(-1.8, 4.6, 8.4, [-1, -0.6, 0])], head: [0, 0, 0], shrug: 0.4 }),
  key({ arms: [DOWN, arm(0.2, 0.2, 0.8)], head: [0.16, 0, 0], chest: [0.08, 0, 0], shrug: -0.5, pelvis: up(-0.5) }),
  key({ head: [0.1, 0, 0], pelvis: up(-0.3) }),
  key({}),
]

/** The frame of highfive at which the hand is out where the other's will meet it. */
export const HIGHFIVE_AT = 3
/** Wind up, the right hand thrown forward to head height, the slap knocking it back, and down. */
const HIGHFIVE = [
  key({ chest: [0.05, -0.2, 0], pelvis: [0, BUILD.pelvis - 0.8, -0.4], arms: [DOWN, arm(-0.5, 0.5, 1.3)] }),
  // Right back behind the shoulder, the body wound round after it.
  key({ chest: [-0.1, -0.55, -0.08], hips: [0, -0.2, 0], pelvis: [0.6, BUILD.pelvis - 1.4, -1.2], arms: [to(5, 1, 7), to(-10.5, 7, -5, [-1, -0.6, -1])], head: [0, 0.2, 0] }),
  key({ chest: [0.06, 0.1, 0.06], pelvis: [-0.4, BUILD.pelvis + 0.2, 0.8], arms: [arm(-0.5, 0.35, 0.4), to(-9, 10.4, 5, [-1, -1, 0])], shrug: 1 }),
  // The hand is out to its own side as well as forward, so it's clear of the head from in front.
  key({ chest: [0.16, 0.16, 0.12], hips: [0, 0.1, 0], pelvis: [-1, BUILD.pelvis + 0.9, 1.8], toes: [0.3, 0.5], arms: [arm(-0.9, 0.45, 0.5), to(-10.4, 12, 8, [-1, -1, 0])], head: [-0.1, 0.1, 0.06], shrug: 1.6 }),
  key({ chest: [0.02, 0.1, 0.04], pelvis: [-0.4, BUILD.pelvis + 0.2, 0.6], arms: [arm(-0.5, 0.35, 0.4), to(-9.6, 10.6, 4.4, [-1, -1, 0])], head: [-0.06, 0, 0], shrug: 1 }),
  key({ chest: [0, 0.02, 0], arms: [arm(-0.1, 0.2, 0.4), to(-8.4, 6.4, 4, [-1, -1, 0])] }),
  key({ arms: [DOWN, arm(0.3, 0.4, 1.2)], pelvis: up(-0.4) }),
  key({}),
]

/** Hands apart and together in front of the chest, with a bounce on each clap. */
const CLAP = keys(8, (at) => {
  const apart = at % 2 ? 3.4 : 0.9
  return key({ pelvis: up(at % 2 ? 0 : -0.4), chest: [0.04, 0, 0], head: [at % 2 ? -0.03 : 0.04, 0, at % 4 < 2 ? 0.05 : -0.05], shrug: at % 2 ? 0.5 : 0, arms: pair(apart, 0.6 + (at % 2 ? 0.4 : 0), 8) })
})

/** Shoulders up to the ears, palms out and up, the head on one side, and down. */
const SHRUG = [
  key({ arms: both(arm(0.2, 0.3, 0.6)) }),
  key({ shrug: 1.6, arms: pair(10, -1.6, 4, [1, -1, -0.4]), head: [0.04, 0, 0.1] }),
  key({ shrug: 2.6, arms: pair(12, 1.4, 3.6, [1, -1, -0.4]), head: [0.02, 0, 0.2], pelvis: up(0.2) }),
  key({ shrug: 2.7, arms: pair(12.2, 1.8, 3.6, [1, -1, -0.4]), head: [0.02, 0, 0.22], pelvis: up(0.2) }),
  key({ shrug: 2.6, arms: pair(12, 1.4, 3.6, [1, -1, -0.4]), head: [0.02, 0, 0.2], pelvis: up(0.2) }),
  key({ shrug: 1, arms: pair(9.6, -3, 3.6, [1, -1, -0.4]), head: [0, 0, 0.08] }),
  key({ shrug: -0.3, arms: both(arm(0.1, 0.2, 0.4)), pelvis: up(-0.3) }),
  key({}),
]

/** A small hop back with the arms thrown up, landing braced, and easing off. */
const STARTLE = [
  key({ shrug: 1.6, head: [-0.1, 0, 0], arms: both(arm(0.6, 0.8, 1.4)), pelvis: up(0.4), toes: [0.4, 0.4] }),
  off(2.2, key({ shrug: 2.2, pelvis: [0, BUILD.pelvis, -2], feet: [[BUILD.stance + 0.6, 0, -1.4], [-BUILD.stance - 0.6, 0, -1.6]], chest: [-0.2, 0, 0], head: [-0.16, 0, 0], arms: both(arm(1.5, 1.2, 1.2)) })),
  off(1, key({ shrug: 2.2, pelvis: [0, BUILD.pelvis, -3.4], feet: [[BUILD.stance + 1, 0, -3], [-BUILD.stance - 1, 0, -3.4]], chest: [-0.24, 0, 0], head: [-0.1, 0, 0], arms: both(arm(1.7, 1.3, 1)) })),
  key({ shrug: 1.6, pelvis: [0, BUILD.pelvis - 1.8, -3.8], feet: [[BUILD.stance + 1, 0, -3], [-BUILD.stance - 1, 0, -3.4]], hips: [0.12, 0, 0], chest: [-0.06, 0, 0], arms: both(arm(1.2, 1, 1.5)), splay: 0.5 }),
  key({ shrug: 1.2, pelvis: [0, BUILD.pelvis - 0.8, -3.4], feet: [[BUILD.stance + 1, 0, -3], [-BUILD.stance - 1, 0, -3.4]], chest: [-0.1, 0, 0], arms: both(arm(0.9, 0.7, 1.6)), splay: 0.5 }),
  key({ shrug: 0.6, pelvis: [0, BUILD.pelvis - 0.5, -3.2], feet: [[BUILD.stance + 1, 0, -3], [-BUILD.stance - 1, 0, -3.4]], arms: [to(1.5, -0.6, 6.6), arm(0.3, 0.3, 0.8)] }),
  key({ pelvis: [0, BUILD.pelvis - 0.3, -2.4], feet: [[BUILD.stance, 0, -2.2], [-BUILD.stance, 0, -2.4]], arms: [to(1.5, -1, 6.6), DOWN], shrug: -0.3 }),
  key({ pelvis: [0, BUILD.pelvis, -1], feet: [[BUILD.stance, 0, -0.6], [-BUILD.stance, 0, -0.6]] }),
]

/** The head drops into the right hand, stays there, shakes from side to side, and comes back up with a sigh. */
const FACEPALM = [
  key({ arms: [DOWN, arm(0.4, 0.3, 1.4)], head: [0.06, 0, 0] }),
  key({ arms: [DOWN, to(-2, 6.4, 9.4, [-1, -0.5, 0])], head: [0.3, 0, 0], chest: [0.1, 0, 0], shrug: 0.5 }),
  key({ arms: [arm(0, 0.16, 0.3), to(-1.2, 9.6, 10.2, [-1, -0.5, 0])], head: [0.62, 0, 0], chest: [0.2, 0, 0], shrug: 1, pelvis: up(-0.5) }),
  key({ arms: [arm(0, 0.16, 0.3), to(-1.2, 9.4, 10.2, [-1, -0.5, 0])], head: [0.66, 0, 0], chest: [0.22, 0, 0], shrug: 1, pelvis: up(-0.6) }),
  key({ arms: [arm(0, 0.16, 0.3), to(-0.6, 9.4, 10.2, [-1, -0.5, 0])], head: [0.64, 0.16, 0], chest: [0.22, 0, 0], shrug: 1, pelvis: up(-0.6) }),
  key({ arms: [arm(0, 0.16, 0.3), to(-1.8, 9.4, 10.2, [-1, -0.5, 0])], head: [0.64, -0.16, 0], chest: [0.22, 0, 0], shrug: 1, pelvis: up(-0.6) }),
  key({ arms: [arm(0, 0.16, 0.3), to(-0.8, 9.4, 10.2, [-1, -0.5, 0])], head: [0.64, 0.12, 0], chest: [0.22, 0, 0], shrug: 1, pelvis: up(-0.6) }),
  key({ arms: [arm(0, 0.16, 0.3), to(-1.4, 9.4, 10.2, [-1, -0.5, 0])], head: [0.6, 0, 0], chest: [0.2, 0, 0], shrug: 0.8, pelvis: up(-0.5) }),
  key({ arms: [DOWN, to(-3, 4, 8, [-1, -0.6, 0])], head: [0.2, 0, 0], chest: [0.06, 0, 0], shrug: 1.4 }),
  key({ arms: [DOWN, arm(0.2, 0.2, 0.6)], shrug: -0.5, pelvis: up(-0.3) }),
  key({}),
]

/** The right arm out with the palm up, and the hand curled in toward the chest, twice: come here. */
const BECKON = [
  key({ arms: [DOWN, arm(0.2, 0.3, 0.8)], chest: [0, -0.06, 0] }),
  key({ arms: [DOWN, to(-6.6, 2.4, 9.6, [-1, -1, 0])], chest: [0.08, 0.12, 0], head: [-0.04, 0, 0.06], pelvis: [0, BUILD.pelvis, 0.5] }),
  key({ arms: [DOWN, to(-6.8, 3, 10, [-1, -1, 0])], chest: [0.08, 0.12, 0], head: [-0.04, 0, 0.06], pelvis: [0, BUILD.pelvis, 0.5] }),
  key({ arms: [DOWN, to(-4.4, 5.4, 5.6, [-1, -1, 0])], chest: [0.02, 0.04, 0], head: [-0.12, 0, 0.1], pelvis: up(0) }),
  key({ arms: [DOWN, to(-6.6, 3, 9.6, [-1, -1, 0])], chest: [0.08, 0.12, 0], head: [0, 0, 0.06], pelvis: [0, BUILD.pelvis, 0.5] }),
  key({ arms: [DOWN, to(-4.2, 5.8, 5.2, [-1, -1, 0])], chest: [0, 0.02, 0], head: [-0.14, 0, 0.12], pelvis: [0, BUILD.pelvis, -0.3] }),
  key({ arms: [DOWN, to(-5.4, 3.4, 6.6, [-1, -1, 0])], head: [-0.04, 0, 0.06] }),
  key({ arms: [DOWN, arm(0.3, 0.3, 1)], pelvis: up(-0.3) }),
  key({}),
]

/** A banner on two poles, held as high as the arms go, and bounced. */
const HOLD = keys(8, (_, phase) => {
  const bounce = wave(phase)
  const pole = (on: 'handL' | 'handR'): Held => ({ on, at: [0, 0, 0], turn: [0, 0, 0], scale: 2 })
  return key({
    pelvis: [0.5 * wave(phase, 0.16), BUILD.pelvis - 0.4 + 0.5 * bounce, 0],
    chest: [-0.05, 0, 0.03 * wave(phase, 0.16)],
    head: [-0.12, 0, 0],
    shrug: 1.6,
    arms: both(arm(2.75 + 0.06 * bounce, 0.5, 0.12)),
    props: { sign: { on: 'hands', at: [0, 14.6, 0.2], turn: [0, 0, Math.PI / 2 + 0.04 * wave(phase, 0.2)], scale: 2.3 }, stick: pole('handL'), stick2: pole('handR') },
  })
})

export type Clip =
  | 'idle' | 'walk' | 'run' | 'jump' | 'wave' | 'cheer' | 'laugh' | 'point' | 'sit' | 'hold'
  | 'type' | 'sketch' | 'tinker' | 'play' | 'read' | 'phone' | 'sip' | 'talk' | 'listen' | 'think' | 'present' | 'dance'
  | 'stretch' | 'yawn' | 'highfive' | 'clap' | 'shrug' | 'startle' | 'facepalm' | 'beckon' | 'vault'

const REEL: readonly (readonly [Clip, readonly Key[], number, boolean])[] = [
  ['idle', IDLE, 5, true],
  ['walk', WALK, 13, true],
  ['run', RUN, 19, true],
  ['jump', JUMP, 10, false],
  ['wave', WAVE, 9, false],
  ['cheer', CHEER, 11, true],
  ['laugh', LAUGH, 12, true],
  ['point', POINT, 8, false],
  ['sit', SIT, 6, true],
  ['hold', HOLD, 8, true],
  ['type', TYPE, 7, true],
  ['sketch', SKETCH, 6, true],
  ['tinker', TINKER, 6, true],
  ['play', PLAY, 8, true],
  ['read', READ, 4, true],
  ['phone', PHONE, 5, true],
  ['sip', SIP, 5, true],
  ['talk', TALK, 7, true],
  ['listen', LISTEN, 5, true],
  ['think', THINK, 4, true],
  ['present', PRESENT, 6, true],
  ['dance', DANCE, 14, true],
  ['stretch', STRETCH, 5, false],
  ['yawn', YAWN, 5, false],
  ['highfive', HIGHFIVE, 10, false],
  ['clap', CLAP, 9, true],
  ['shrug', SHRUG, 7, false],
  ['startle', STARTLE, 11, false],
  ['facepalm', FACEPALM, 6, false],
  ['beckon', BECKON, 7, false],
  ['vault', VAULT, 12, false],
]

/** The face each clip wears unless told otherwise. */
export const FACE_OF: Partial<Record<Clip, Face>> = {
  cheer: 'happy', wave: 'happy', laugh: 'laughing', hold: 'happy', type: 'focused', sketch: 'focused', tinker: 'focused', play: 'focused', phone: 'happy', talk: 'happy', think: 'thinking',
  present: 'happy', dance: 'happy', stretch: 'sleepy', yawn: 'sleepy', highfive: 'happy', clap: 'happy', shrug: 'thinking', startle: 'surprised', facepalm: 'sleepy', beckon: 'happy', vault: 'focused',
}

/** Where each clip is in poses(). Jump and vault aren't lifted and don't loop. Sit plays into SIT_LOOP, then loops from there. The ones that don't loop end at rest. */
export const CLIPS = Object.fromEntries(REEL.map(([clip, frames, fps, loop], at) => [clip, { start: REEL.slice(0, at).reduce((sum, [, before]) => sum + before.length, 0), frames: frames.length, fps, loop }])) as Record<Clip, { start: number; frames: number; fps: number; loop: boolean }>
export const FRAMES = REEL.reduce((sum, [, frames]) => sum + frames.length, 0)

const WIDTH = 8
const TILT = 0.3
const PROP_NAMES: readonly Prop[] = ['sign', 'laptop', 'stick', 'stick2', 'cup']

/** Every joint of one frame: x, y, z, scale, pitch, yaw, roll, 0. `before` is the frame the trailing joints are still catching up with. */
function solve(pose: Key, before: Key, out: Float32Array, start: number) {
  const place: Partial<Record<Joint, Vec>> = {}
  const put = (joint: Joint, at: Vec, turn: Turn = [0, 0, 0], scale = 1) => {
    place[joint] = at
    out.set([at[0], at[1], at[2], scale, turn[0], turn[1], turn[2], 0], start + J[joint] * WIDTH)
  }
  const trunk = (from: Key) => {
    const chest = add(from.pelvis, turned([0, BUILD.chest, 0], from.hips))
    return { chest, head: add(chest, turned([0, BUILD.head, 0.5], from.chest)) }
  }
  const { chest, head } = trunk(pose)
  const facing: Turn = [0, pose.chest[1], 0]
  put('pelvis', pose.pelvis, pose.hips)
  put('chest', chest, pose.chest)
  // Heads are carried tipped back a little, because we look down on them and a level face would be lost under its hair.
  put('head', head, [pose.head[0] - TILT, pose.head[1], pose.head[2]])

  ;(['L', 'R'] as const).forEach((side, at) => {
    const sign = at ? -1 : 1
    const shoulder = add(chest, turned([sign * BUILD.shoulder[0], BUILD.shoulder[1] + pose.shrug, BUILD.shoulder[2]], pose.chest))
    const limb = pose.arms[at]
    let elbow: Vec
    let hand: Vec
    if ('to' in limb) {
      const goal = add(chest, turned(limb.to, facing))
      elbow = bend(shoulder, goal, BUILD.arm, turned(limb.pole ?? [sign * 0.8, -0.6, -0.5], facing))
      // Never further than the arm is long: the hand stops short of a place it can't reach.
      const reach = sub(goal, elbow)
      hand = add(elbow, times(reach, BUILD.arm / (size(reach) || 1)))
    } else {
      const along = (swing: number, spread: number): Vec => [sign * Math.sin(spread), -Math.cos(spread) * Math.cos(swing), Math.cos(spread) * Math.sin(swing)]
      const frame: Turn = [pose.chest[0] * 0.5, pose.chest[1], 0]
      elbow = add(shoulder, turned(times(along(limb.swing, limb.out), BUILD.arm), frame))
      // The forearm folds forward when the arm hangs, and inward over the head when it's raised to the side: a wave.
      const raised = Math.min(1, Math.max(0, limb.out - 0.8))
      hand = add(elbow, turned(times(along(limb.swing + limb.elbow * (1 - raised), limb.out - limb.elbow * raised * 0.9), BUILD.arm), frame))
    }
    put(`shoulder${side}`, shoulder, pose.chest)
    put(`elbow${side}`, elbow)
    put(`hand${side}`, hand, facing)

    const hip = add(pose.pelvis, turned([sign * BUILD.hip[0], BUILD.hip[1], BUILD.hip[2]], pose.hips))
    const toe: Turn = [pose.toes[at], pose.hips[1] * 0.5 + sign * pose.splay * 0.35, 0]
    const ankle = add(pose.feet[at], turned(BUILD.ankle, toe))
    const spread = Math.min(1.5, pose.splay)
    const knee = bend(hip, ankle, BUILD.leg, turned([sign * Math.sin(spread), 0.25 * spread, Math.cos(spread)], [0, pose.hips[1], 0]))
    put(`hip${side}`, hip, pose.hips)
    put(`knee${side}`, knee)
    put(`foot${side}`, pose.feet[at], toe)
  })

  for (const name of PROP_NAMES) {
    const held = pose.props[name]
    if (!held) {
      put(name, chest, [0, 0, 0], 0)
      continue
    }
    const anchor = held.on === 'ground' ? ([0, 0, 0] as Vec) : held.on === 'hands' ? times(add(place.handL!, place.handR!), 0.5) : place[held.on]!
    put(name, add(anchor, turned(held.at, facing)), [held.turn[0], held.turn[1] + pose.chest[1], held.turn[2]], held.scale)
  }

  // What trails is hung from where the head and hips were a frame ago, and swung back by how far they have gone since.
  const was = trunk(before)
  const drag = sub(was.head, head)
  put('tail', add(add(head, turned(BUILD.tail, [before.head[0] * 0.6, before.head[1], before.head[2]])), [drag[0] * 1.6, drag[1] * 0.8, drag[2] * 1.6]), [0, before.head[1], 0])
  const lag = sub(before.pelvis, pose.pelvis)
  put('hem', add(add(pose.pelvis, turned(BUILD.hem, [before.hips[0], before.hips[1], before.hips[2] * 2])), [lag[0] * 1.4, 0, lag[2] * 1.4]), [0, before.hips[1], 0])
}

/** FRAMES * JOINTS.length * 8 numbers: for each frame and joint its place, scale, pitch, yaw, roll and a spare. */
export function poses(): Float32Array {
  const out = new Float32Array(FRAMES * JOINTS.length * WIDTH)
  let frame = 0
  for (const [name, clip, , loop] of REEL) {
    // Sitting loops from SIT_LOOP, so that's where its last frame's tail comes round to.
    const first = name === 'sit' ? SIT_LOOP : 0
    clip.forEach((pose, at) => solve(pose, clip[loop && at === first ? clip.length - 1 : Math.max(0, at - 1)], out, frame++ * JOINTS.length * WIDTH))
  }
  return out
}
