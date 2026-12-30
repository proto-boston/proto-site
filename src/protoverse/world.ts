// Draws the Protoverse with WebGL2 and nothing else (the shaders and how they fit together are
// shaders.ts). The world is drawn into a small picture, one pixel to a texel, which the page then
// enlarges by a whole number of the screen's own pixels, so every square stays square.
//
// It also keeps what the light needs that nobody else has to think about: what on the floor is lit
// (`lit`), the pools that throws, the glow round what shines, and the lights adrift in the air.

import { BODIES, BODY_PARTS, FRAMES, HAIR_PARTS, HAIRDOS, JOINTS, MARKS, type Part, poses } from './figure.ts'
import { departuresOf, LONG, planeBoxes, type Stand } from './boarding.ts'
import { BASE } from './floor.ts'
import { seeded } from '../student/skyline.ts'
import { AIR, BILLBOARD, BLOBS, COPY, FIGURE_MARKS, FIGURE_SHAPES, FIGURES, GLOW, GLOW_DOWN, GLOW_SPREAD, GROUND, LIGHT, POOL, POOLS, SHADES } from './shaders.ts'
import { across, type Board, down, type Ground, placeAt, SIDE } from './space.ts'

/** Numbers that go with each person in a frame: where, how high, the two frames they're between and how far, which way they face, and set back. */
export const PERSON_SIZE = 8
/** Numbers for one box of the billboard or the plane: where, how big, and what it's painted (boarding.ts). */
const BOX_SIZE = 7

const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)

/** The inks a place is lit in: none for the open floor, then sky, sun, iris, rose, and a quiet one for those set back. */
export const PLACE_INKS = ['#133cdc', '#2cdaf5', '#fbf989', '#8fa5ff', '#ff6b5e', '#25475a', '#fbf989', '#ffffff'] as const

type Three = readonly [number, number, number]
const cross = (a: Three, b: Three): Three => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: Three): Three => a.map((value) => value / Math.hypot(...a)) as unknown as Three
/** Looking along a direction, as the three rows that turn ground space into it. */
const looking = (toward: Three) => {
  const near = unit(toward)
  const right = unit(cross([0, 1, 0], near))
  return [right, cross(near, right), near] as const
}
/** Rows to the columns WebGL wants. */
const columns = (rows: readonly Three[]) => new Float32Array([0, 1, 2].flatMap((column) => rows.map((row) => row[column])))
const apply = (rows: readonly Three[], at: Three) => rows.map((row) => row[0] * at[0] + row[1] * at[1] + row[2] * at[2]) as unknown as Three

/** We look down at half as steep as straight across, and the light comes over our left shoulder. */
const OURS = looking([0, 0.5, 0.8660254])
const SUN = [-0.62, 0.86, 0.5] as const
/** How far round the light swings and back, and how slowly, so the shadows are never quite where they were. */
const SWING = 0.14
const SWING_SPEED = 0.09
/** The most squares across the shadows' picture, and the most of them to a texel of the world. */
const SHADOW = 1536
const SHADOW_FINE = 1
/** The most lights adrift over the field, how many places each one's trail remembers, and how far apart in blocks it leaves them. */
const LIGHTS = 40
const TRAIL = 10
const TRAIL_EVERY = 0.42
/** How fast a pass fades out or back in when `ease` changes, a second: quick enough to help, too slow to be seen as a jump. */
const EASING = 1.6
/** Numbers for one pool of light (where, how far, its colour and how much it keeps off) and for one thing in the air. */
const POOL_SIZE = 7
const AIR_SIZE = 10
/** A firework: how long it climbs, how long it lasts in all, how often the hottest places have one, in seconds, and how many sparks it throws. */
const CLIMBS = 0.55
const SHOW_LASTS = 2.1
const SHOW_EVERY = 5.5
const SPARKS = 34
/** How much higher one goes for an upvote, in the page's pixels, to clear the card it was given on. */
const OVER_CARD = 120
/** What the hottest places are lit in: the sun's yellow alone goes green over a blue floor. */
const GOLD = [1, 0.74, 0.36] as const
const SUN_INK = [0.984, 0.976, 0.537] as const
const INKS = PLACE_INKS.map(rgb)
/** The two inks a drifting light comes in. */
const CREAM_LIGHT = [0.96, 0.97, 0.91] as const
const SKY_LIGHT = [0.17, 0.85, 0.96] as const

const KINDS: Record<Part['kind'], number> = { cone: 1, ball: 2, box: 3, dot: 4 }

/** Every body and hairdo as one picture, a row each and four squares a shape. */
function partsPicture(): { width: number; height: number; data: Float32Array<ArrayBuffer> } {
  const width = Math.max(BODY_PARTS, HAIR_PARTS) * 4
  const rows = [...BODIES, ...HAIRDOS]
  const data = new Float32Array(width * rows.length * 4)
  for (const [row, parts] of rows.entries()) {
    for (const [index, part] of parts.entries()) {
      data.set(
        [...part.at, part.joint, ...(part.to ?? part.at), part.toJoint ?? part.joint, ...part.size, KINDS[part.kind], part.mark, part.pattern ?? 0, part.second ?? part.mark, part.faces ?? 0],
        (row * width + index * 4) * 4,
      )
    }
  }
  return { width, height: rows.length, data }
}

/** Something on the floor that throws light: where, how high it stands, and in which ink. */
export interface Lit {
  x: number
  z: number
  height: number
  ink: number
}

/** What the floor the ground is going to has on it that's lit: every block of a rim, and every open spot. */
export function lit(cells: Float32Array): { rims: Lit[]; spots: Lit[] } {
  const [rims, spots]: Lit[][] = [[], []]
  for (let at = 0; at < SIDE * SIDE; at++) {
    const ink = cells[at * 4 + 3]
    if (ink < 1) continue
    const one = { x: (at % SIDE) - SIDE / 2 + 0.5, z: Math.floor(at / SIDE) - SIDE / 2 + 0.5, height: cells[at * 4 + 1], ink: Math.floor(ink) }
    if (ink === 6) spots.push(one)
    else if (ink < 5 && ink === one.ink) rims.push(one)
  }
  return { rims, spots }
}

type Pass = 'ground' | 'shades' | 'figures' | 'billboard' | 'copy' | 'pools' | 'blobs' | 'down' | 'spread' | 'light' | 'air'
type Uniform = (name: string) => WebGLUniformLocation | null

export class World {
  readonly gl: WebGL2RenderingContext
  /** The small picture's size, and how many of the screen's pixels each of its own takes. */
  width = 1
  height = 1
  scale = 3
  /** What's in the middle of the view, in texels. */
  readonly camera = { x: 0, y: 0 }
  reach = 40
  /** Whether they're holding up cards to spell something. */
  cards = false
  /** Who's being looked at, and which one is you. */
  marked: readonly [number, number] = [-1, -1]
  readonly people: Float32Array<ArrayBuffer>
  private board: Board | null = null
  /** The plane for the next hackathon, when there is one. */
  private stand: Stand | null = null
  private boxes = 0
  /** How many lights drift over the field: one for each person watching, and a few always. */
  lights = 6
  /**
   * How much to leave out when the machine can't keep up: 0 nothing, 1 the shadows and the mirror in
   * the floor, 2 the glow as well. Each fades out and back over most of a second, and its pass is
   * skipped only once it's gone.
   */
  ease: 0 | 1 | 2 = 0
  /** How much of the shadows, the mirror and the glow is in the picture now. */
  private readonly kept = [1, 1, 1]
  /** Called once if the graphics card takes the picture away, so the page can say so. Nothing is drawn after. */
  onLost: (() => void) | null = null
  /** Whether it can still draw. */
  gone = false
  /** Milliseconds it took to get ready, for measuring. */
  readonly took: number
  private closed = false
  private readonly canvas: HTMLCanvasElement
  private readonly ground: Ground
  private readonly programs: Record<Pass, { program: WebGLProgram; at: Map<string, WebGLUniformLocation | null>; array: WebGLVertexArrayObject }>
  private readonly cells: WebGLTexture
  private readonly looks: WebGLTexture
  private readonly peopleData: WebGLBuffer
  private readonly kitData: WebGLBuffer
  private readonly boxData: WebGLBuffer
  private readonly poolData: WebGLBuffer
  private readonly airData: WebGLBuffer
  /** What the second pass draws into, made again when the page changes size. */
  private readonly leaves: { frame: WebGLFramebuffer; pictures: WebGLTexture[] }
  private readonly shadow: WebGLFramebuffer
  private readonly pools: WebGLFramebuffer
  private readonly fixed: WebGLFramebuffer
  /** Whether what stands still has been drawn as bright as it gets. */
  private fixedDone = false
  /** The glow goes back and forth between two small pictures as it's spread. */
  private readonly glows: { frame: WebGLFramebuffer; picture: WebGLTexture }[]
  private glowSize = [1, 1]
  private on: ReturnType<typeof lit> = { rims: [], spots: [] }
  /** Each light's own numbers, where it is and how fast it's going, and the places it's just been. */
  /** Where plenty is going on, and how much: 1 to 3. */
  hot: { x: number; z: number; radius: number; ink: number; heat: number }[] = []
  /** Sparks over somewhere, once, since when. */
  private bursts: { x: number; z: number; ink: number; at: number }[] = []
  private readonly drift: { seed: readonly number[]; x: number; z: number; vx: number; vz: number; trail: Float32Array; left: number }[]
  private last = 0
  /** Where the fog begins: `reach`, but it gets there slowly, so the skyline never jumps. */
  private fog = -1
  private airNumbers = new Float32Array(1024 * AIR_SIZE)
  private poolNumbers = new Float32Array(1024 * POOL_SIZE)
  /** How many numbers each of those buffers has room for on the graphics card. */
  private readonly room = new Map<WebGLBuffer, number>()

  /** `kit` is each person's hair and outfit, and `looks` their colours, four bytes a mark. */
  constructor(canvas: HTMLCanvasElement, ground: Ground, kit: Float32Array<ArrayBuffer>, looks: Uint8Array<ArrayBuffer>) {
    const began = performance.now()
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: true, depth: false, powerPreference: 'high-performance' })
    if (!gl) throw new Error('This browser can’t draw it.')
    ;[this.canvas, this.gl, this.ground] = [canvas, gl, ground]
    canvas.addEventListener('webglcontextlost', () => {
      // Closing gives the picture up on purpose. Anything else is the graphics card's doing.
      if (this.closed || this.gone) return
      this.gone = true
      this.onLost?.()
    })
    const count = kit.length / 2
    this.people = new Float32Array(count * PERSON_SIZE)
    const random = seeded(4242)
    this.drift = Array.from({ length: LIGHTS }, () => ({ seed: [random(), random(), random(), random()], x: 0, z: 0, vx: 0, vz: 0, trail: new Float32Array(TRAIL * 2), left: 0 }))

    const quad = this.buffer(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]))
    // A block's top and the two sides that face us, as three quads.
    const [a, b, c, d] = [[0, 0], [1, 0], [0, 1], [1, 1]] as const
    const face = (corners: readonly (readonly [number, number, number])[], which: number) => corners.flatMap((corner) => [...corner, which])
    // Four corners a face and six points to draw it by, so nothing is worked out twice.
    const points = (faces: number) => {
      const made = gl.createBuffer()
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, made)
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, Uint16Array.from({ length: faces * 6 }, (_, at) => Math.floor(at / 6) * 4 + [0, 1, 2, 2, 1, 3][at % 6]), gl.STATIC_DRAW)
      return () => gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, made)
    }
    const top = ([x, z]: readonly [number, number]) => [x, z, 1] as const
    const foot = ([x, z]: readonly [number, number]) => [x, z, 0] as const
    const block = this.buffer(new Float32Array([...face([top(a), top(b), top(c), top(d)], 0), ...face([top(c), top(d), foot(c), foot(d)], 1), ...face([top(d), top(b), foot(d), foot(b)], 2)]))
    this.peopleData = this.buffer(this.people, gl.DYNAMIC_DRAW)
    this.boxData = this.buffer(new Float32Array(BOX_SIZE), gl.DYNAMIC_DRAW)
    this.kitData = this.buffer(kit, gl.DYNAMIC_DRAW)
    this.poolData = this.buffer(new Float32Array(POOL_SIZE), gl.DYNAMIC_DRAW)
    this.airData = this.buffer(this.airNumbers, gl.DYNAMIC_DRAW)

    const each = (buffer: WebGLBuffer, size: number, parts: readonly (readonly [number, number])[]) => () => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      let from = 0
      for (const [location, length] of parts) {
        gl.enableVertexAttribArray(location)
        gl.vertexAttribPointer(location, length, gl.FLOAT, false, size * 4, from * 4)
        gl.vertexAttribDivisor(location, 1)
        from += length
      }
    }
    const corners = (buffer: WebGLBuffer, length: number) => () => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.enableVertexAttribArray(0)
      gl.vertexAttribPointer(0, length, gl.FLOAT, false, 0, 0)
    }
    const people = [each(this.peopleData, PERSON_SIZE, [[1, 3], [2, 4], [3, 1]]), each(this.kitData, 2, [[4, 2]]), points(FIGURE_SHAPES)]
    const whole = corners(quad, 2)
    this.programs = {
      ground: this.program(GROUND, corners(block, 4), points(3)),
      shades: this.program(SHADES, ...people),
      figures: this.program(FIGURES, ...people),
      billboard: this.program(BILLBOARD, corners(block, 4), each(this.boxData, BOX_SIZE, [[1, 3], [2, 3], [3, 1]]), points(3)),
      copy: this.program(COPY, whole),
      pools: this.program(POOLS, whole, each(this.poolData, POOL_SIZE, [[1, 3], [2, 4]])),
      blobs: this.program(BLOBS, whole, each(this.peopleData, PERSON_SIZE, [[1, 3]])),
      down: this.program(GLOW_DOWN, whole),
      spread: this.program(GLOW_SPREAD, whole),
      light: this.program(LIGHT, whole),
      air: this.program(AIR, whole, each(this.airData, AIR_SIZE, [[1, 3], [2, 3], [3, 4]])),
    }

    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    const smooth = (target: number = gl.TEXTURE_2D) => {
      gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    }
    this.cells = this.texture(0, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, SIDE, SIDE, 0, gl.RGBA, gl.FLOAT, ground.cells))
    this.looks = this.texture(1, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, MARKS.length, count, 0, gl.RGBA, gl.UNSIGNED_BYTE, looks))
    this.texture(2, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, JOINTS.length * 2, FRAMES, 0, gl.RGBA, gl.FLOAT, poses()))
    const parts = partsPicture()
    this.texture(3, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, parts.width, parts.height, 0, gl.RGBA, gl.FLOAT, parts.data))
    const pictures = [5, 6, 7].map((unit_) => this.texture(unit_, () => {}))
    const shade = this.texture(8, () => {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SHADOW, SHADOW, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
      // The graphics card compares four squares at once and says how many are in the light.
      smooth()
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL)
    })
    this.leaves = { frame: gl.createFramebuffer(), pictures }
    this.shadow = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shade, 0)
    // Nobody reads this one, but Direct3D won't draw without somewhere for colours to go.
    const nothing = this.texture(9, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, SHADOW, SHADOW, 0, gl.RED, gl.UNSIGNED_BYTE, null))
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, nothing, 0)
    const target = (unit_: number, size: number | null) => {
      const picture = this.texture(unit_, () => {
        if (size) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
        smooth()
      })
      const frame = gl.createFramebuffer()
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, picture, 0)
      return { frame, picture }
    }
    // What stands still (the billboard's light, rims, spots) is drawn once into `fixed`, and each frame starts from a copy of it.
    this.fixed = target(10, SIDE * POOL).frame
    this.pools = target(11, SIDE * POOL).frame
    this.glows = [target(12, null), target(13, null)]

    const units: Record<Pass, Record<string, number>> = {
      ground: { cells: 0 }, shades: { looks: 1, poses: 2, parts: 3 }, figures: { looks: 1, poses: 2, parts: 3 }, billboard: {},
      copy: { from: 10 }, pools: {}, blobs: {}, down: { what: 5 }, spread: {}, light: { what: 5, shape: 6, depth: 7, shadows: 8, pools: 11, glow: 12 }, air: { depth: 7 },
    }
    for (const [pass, names] of Object.entries(units)) this.set(pass as Pass, (at) => Object.entries(names).forEach(([name, unit_]) => gl.uniform1i(at(name), unit_)))
    this.set('ground', (at) => gl.uniform3fv(at('inks[0]'), PLACE_INKS.flatMap(rgb)))
    this.set('light', (at) => gl.uniformMatrix3fv(at('view'), false, columns(OURS)))
    this.set('air', (at) => gl.uniformMatrix3fv(at('view'), false, columns(OURS)))
    this.took = performance.now() - began
  }

  private texture(unit_: number, fill: () => void, target: number = this.gl.TEXTURE_2D): WebGLTexture {
    const { gl } = this
    const made = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + unit_)
    gl.bindTexture(target, made)
    for (const [what, how] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(target, what, how)
    fill()
    return made
  }

  private buffer(data: Float32Array<ArrayBuffer>, use: number = this.gl.STATIC_DRAW): WebGLBuffer {
    const made = this.gl.createBuffer()
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, made)
    this.gl.bufferData(this.gl.ARRAY_BUFFER, data, use)
    return made
  }

  private program(sources: readonly [string, string], ...inputs: (() => void)[]) {
    const { gl } = this
    const program = gl.createProgram()
    for (const [index, source] of sources.entries()) {
      const shader = gl.createShader(index ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader) ?? 'A shader didn’t compile.')
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(program) ?? 'A program didn’t link.')
    const array = gl.createVertexArray()
    gl.bindVertexArray(array)
    for (const input of inputs) input()
    gl.bindVertexArray(null)
    return { program, array, at: new Map<string, WebGLUniformLocation | null>() }
  }

  private set(name: Pass, fill: (at: Uniform) => void): void {
    const { program, at } = this.programs[name]
    this.gl.useProgram(program)
    fill((uniform) => {
      if (!at.has(uniform)) at.set(uniform, this.gl.getUniformLocation(program, uniform))
      return at.get(uniform)!
    })
  }

  /** Someone's changed their look, or everyone has. */
  dress(kit: Float32Array<ArrayBuffer>, looks: Uint8Array<ArrayBuffer>): void {
    const { gl } = this
    gl.bindBuffer(gl.ARRAY_BUFFER, this.kitData)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, kit)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.looks)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, MARKS.length, kit.length / 2, gl.RGBA, gl.UNSIGNED_BYTE, looks)
  }

  /** Put the billboard up and the plane beside it, with how many are going, or take them down. */
  raise(board: Board | null, stand: Stand | null = null, going = 0): void {
    const { gl } = this
    this.board = board
    this.stand = stand
    this.fixedDone = false
    const boxes: number[] = []
    const put = ({ x, z, long, tall, height }: Board, posts: readonly number[]) => {
      const from = z - long / 2
      for (const post of posts) boxes.push(x - 1, from + post, -6, 0.8, 1, height + 6, 0)
      boxes.push(x - 1, from, height, 1, long, tall, 1)
    }
    if (board) put(board, [2, board.long / 3, (board.long * 2) / 3 - 1, board.long - 3])
    if (stand) {
      const departures = departuresOf(stand)
      put(departures, [2, departures.long - 3])
      boxes.push(...planeBoxes(stand, going))
    }
    this.boxes = boxes.length / BOX_SIZE
    gl.bindBuffer(gl.ARRAY_BUFFER, this.boxData)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(boxes), gl.STATIC_DRAW)
  }

  /** CSS pixels to one texel: a whole number of the screen's own. */
  get unit(): number {
    return this.scale / (window.devicePixelRatio || 1)
  }

  /** Fit the small picture to the page, with a texel to spare all round for the leftover fraction. */
  fit(): void {
    const { gl } = this
    const { clientWidth, clientHeight } = this.canvas.parentElement!
    const width = Math.ceil(clientWidth / this.unit / 2) * 2 + 4
    const height = Math.ceil(clientHeight / this.unit / 2) * 2 + 4
    this.canvas.style.width = `${width * this.unit}px`
    this.canvas.style.height = `${height * this.unit}px`
    if (width === this.width && height === this.height) return
    ;[this.canvas.width, this.canvas.height, this.width, this.height] = [width, height, width, height]
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.leaves.frame)
    for (const [index, picture] of this.leaves.pictures.entries()) {
      gl.activeTexture(gl.TEXTURE5 + index)
      gl.bindTexture(gl.TEXTURE_2D, picture)
      if (index < 2) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, width, height, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, index < 2 ? gl.COLOR_ATTACHMENT0 + index : gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, picture, 0)
    }
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1])
    // A square more than fits, since the glow's squares are lined up with the ground and not the page.
    this.glowSize = [Math.ceil(width / GLOW) + 1, Math.ceil(height / GLOW) + 1]
    for (const [index, { picture }] of this.glows.entries()) {
      gl.activeTexture(gl.TEXTURE12 + index)
      gl.bindTexture(gl.TEXTURE_2D, picture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.glowSize[0], this.glowSize[1], 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    }
  }

  /** Where a place shows on the page, in CSS pixels from the middle of the view. */
  shown = (x: number, z: number, height: number) => ({ x: (across(x, z) - this.camera.x) * this.unit, y: (down(x, z, height) - this.camera.y) * this.unit })

  /** The place on the ground under a point on the page. */
  under(right: number, below: number, height = 0) {
    return placeAt(right / this.unit + this.camera.x, below / this.unit + this.camera.y, height)
  }

  /** Move the lights on: each wanders its own way, leans toward you, and keeps clear of the middle of things. */
  private wander(time: number, since: number): void {
    const { ground, people, drift } = this
    const mine = this.marked[1] * PERSON_SIZE
    const known = mine >= 0 && mine < people.length
    const [yourX, yourZ] = known ? [people[mine], people[mine + 1]] : [0, 0]
    const wide = Math.max(12, this.reach * 0.8)
    for (let index = 0; index < drift.length; index++) {
      const light = drift[index]
      const [turn, out, phase] = [light.seed[0] * 6.2832, light.seed[1] * 6.2832, light.seed[3] * 6.2832]
      const homeX = Math.cos(turn) * Math.sqrt(light.seed[1]) * wide
      const homeZ = Math.sin(turn) * Math.sqrt(light.seed[1]) * wide
      if (index >= this.lights || ground.still || (!light.x && !light.z)) {
        // Still, or not out yet: at home, and nothing behind it.
        light.x = homeX
        light.z = homeZ
        light.vx = light.vz = light.left = 0
        continue
      }
      // A slow turning push, a pull back toward its own part of the floor, and a lean toward you.
      const pushX = Math.cos(time * 0.31 + phase + Math.sin(time * 0.17 + out))
      const pushZ = Math.sin(time * 0.27 + phase * 1.7)
      const near = known ? Math.hypot(yourX - light.x, yourZ - light.z) : 0
      const lean = near > 5 ? 0.9 / near : 0
      light.vx += (pushX * 3.4 + (homeX - light.x) * 0.02 + (yourX - light.x) * lean - light.vx * 0.8) * since
      light.vz += (pushZ * 3.4 + (homeZ - light.z) * 0.02 + (yourZ - light.z) * lean - light.vz * 0.8) * since
      light.x += light.vx * since
      light.z += light.vz * since
      // A dot is left every so far and not every so often, so the trail is as long when it's slow.
      if (!light.left || Math.hypot(light.x - light.trail[0], light.z - light.trail[1]) > TRAIL_EVERY) {
        light.trail.copyWithin(2, 0, TRAIL * 2 - 2)
        light.trail[0] = light.x
        light.trail[1] = light.z
        light.left = Math.min(TRAIL, light.left + 1)
      }
    }
  }

  /** How high a light hangs, bobbing a little. */
  private hung(index: number, time: number): number {
    const { seed } = this.drift[index]
    return 22 + seed[2] * 22 + (this.ground.still ? 0 : Math.sin(time * 0.6 + seed[3] * 6.2832) * 3)
  }

  /** Put one row of numbers after the others in `into`, which grows if it must, and say where the next goes. */
  private row(into: 'poolNumbers' | 'airNumbers', at: number, ...numbers: number[]): number {
    if (at + numbers.length > this[into].length) {
      const more = new Float32Array(this[into].length * 2)
      more.set(this[into])
      this[into] = more
    }
    this[into].set(numbers, at)
    return at + numbers.length
  }

  /** The pools of light from what stands still: the billboard, every rim and open spot. `risen` is how far they've come on. */
  private fixedPools(risen: number): number {
    const { on } = this
    let at = 0
    // Every other block of a rim is enough to light the floor beside it.
    for (let index = 0; index < on.rims.length; index += 2) {
      const [rim, ink] = [on.rims[index], INKS[on.rims[index].ink]]
      at = this.row('poolNumbers', at, rim.x, rim.z, 3.2, ink[0] * 0.07 * risen, ink[1] * 0.07 * risen, ink[2] * 0.07 * risen, 0)
    }
    // The billboard's light falls forward along the whole of it, over the floor and the word.
    if (this.board) for (let part = -2; part <= 2; part++) at = this.row('poolNumbers', at, this.board.x + 14, this.board.z + part * 12, 26, 0.03 * risen, 0.045 * risen, 0.06 * risen, 0)
    // The plane: dark under it, and lit where people wait to board.
    if (this.stand) {
      const { x, z } = this.stand
      for (let part = 2; part < LONG; part += 3) at = this.row('poolNumbers', at, x + 1, z + part, 6, 0, 0, 0, 0.5 * risen)
      at = this.row('poolNumbers', at, x + 15, z + 15.5, 13, 0.16 * risen, 0.15 * risen, 0.1 * risen, 0)
    }
    for (const spot of on.spots) at = this.row('poolNumbers', at, spot.x, spot.z, 2.3, SUN_INK[0] * 0.27 * risen, SUN_INK[1] * 0.27 * risen, SUN_INK[2] * 0.27 * risen, 0)
    return at
  }

  /** This frame's pools from what moves: the drifting lights, and you. */
  private poolsNow(time: number): number {
    const { people } = this
    let at = 0
    for (const [index, { x, z, radius, ink: which, heat }] of this.hot.entries()) {
      const ink = heat > 2 ? GOLD : INKS[which]
      const bright = (0.14 + heat * 0.12) * (this.ground.still ? 1 : 0.85 + 0.15 * Math.sin(time * 1.6 + index * 2.1))
      at = this.row('poolNumbers', at, x, z, radius + 1 + heat * 1.3, ink[0] * bright, ink[1] * bright * (heat > 2 ? 0.8 : 1), ink[2] * bright * (heat > 2 ? 0.5 : 1), 0)
    }
    for (let index = 0; index < Math.min(this.lights, LIGHTS); index++) at = this.row('poolNumbers', at, this.drift[index].x, this.drift[index].z, 3.4, 0.1, 0.3, 0.36, 0)
    const mine = this.marked[1] * PERSON_SIZE
    if (mine >= 0 && mine < people.length) at = this.row('poolNumbers', at, people[mine], people[mine + 1], 2.8, 0.14, 0.14, 0.12, 0)
    return at
  }

  /** And what hangs in the air. */
  private airNow(time: number): number {
    const { ground, on } = this
    let at = 0
    for (let index = 0; index < Math.min(this.lights, LIGHTS); index++) {
      const light = this.drift[index]
      const high = this.hung(index, time)
      const ink = light.seed[2] > 0.7 ? CREAM_LIGHT : SKY_LIGHT
      // The trail thins as it goes: big dots close behind, small ones further back.
      for (let dot = 0; dot < light.left; dot++) {
        const size = dot < 2 ? 9 : dot < 5 ? 7 : dot < 8 ? 5 : 3
        at = this.row('airNumbers', at, light.trail[dot * 2], light.trail[dot * 2 + 1], high, size, size, 0, ink[0], ink[1], ink[2], 0.75 * (1 - dot / TRAIL))
      }
      at = this.row('airNumbers', at, light.x, light.z, high, 15, 15, 0, ink[0], ink[1], ink[2], 1)
    }
    const risen = ground.still ? 1 : Math.min(1, Math.max(0, (time - ground.since - 1.6) / 1))
    for (const spot of on.spots) at = this.row('airNumbers', at, spot.x, spot.z, spot.height, 16, 44, 1, SUN_INK[0], SUN_INK[1], SUN_INK[2], risen)
    // Lights blink on the plane's fin and the end of its wing.
    if (this.stand) {
      const { x, z } = this.stand
      const lit_ = ground.still || time % 1.6 < 0.22 ? 1 : 0.25
      at = this.row('airNumbers', at, x, z + 0.8, BASE + 104, 13, 13, 0, INKS[4][0], INKS[4][1], INKS[4][2], lit_ * risen)
      at = this.row('airNumbers', at, x + 9.8, z + 5.6, BASE + 28, 11, 11, 0, SKY_LIGHT[0], SKY_LIGHT[1], SKY_LIGHT[2], lit_ * risen)
    }
    for (const [index, { x, z, radius, ink: which, heat }] of this.hot.entries()) {
      const ink = heat > 2 ? GOLD : INKS[which]
      // A soft light stands over them all, and is taller the more is going on.
      at = this.row('airNumbers', at, x, z, BASE, 40 + radius * 14, 34 + heat * 38, 2, ink[0], ink[1], ink[2], (0.3 + heat * 0.2) * risen)
      // Then sparks that go round them, rising and falling.
      if (heat > 1) {
        const count = heat * 4
        for (let spark = 0; spark < count; spark++) {
          const turn = (spark / count) * Math.PI * 2 + (ground.still ? 0 : time * 0.55)
          const size = spark % 2 ? 7 : 13
          at = this.row('airNumbers', at, x + Math.cos(turn) * (radius + 0.4), z + Math.sin(turn) * (radius + 0.4), 20 + Math.sin(turn * 3 + time * 0.8) * 9, size, size, 0, ink[0], ink[1], ink[2], risen)
        }
      }
      // And for the hottest, fireworks every few seconds.
      if (heat > 2 && !ground.still && risen === 1) at = this.sparks(at, x, z, which, (time + index * 1.9) % SHOW_EVERY, Math.floor((time + index * 1.9) / SHOW_EVERY) + index)
    }
    this.bursts = this.bursts.filter((one) => time - one.at < SHOW_LASTS)
    for (const { x, z, ink, at: began } of this.bursts) at = this.sparks(at, x, z, ink, time - began, Math.floor(began * 7), OVER_CARD / this.unit)
    return at / AIR_SIZE
  }

  /** Sparks over somewhere, once: something good has just happened there. */
  burst(x: number, z: number, ink: number): void {
    if (!this.ground.still) this.bursts.push({ x, z, ink, at: this.last })
  }

  /** One firework, `age` seconds after it's lit: it climbs, bursts into a ball, and the sparks drop as they go out. `seed` moves it about a little, and `lift` is how much higher than most it goes. */
  private sparks(at: number, x: number, z: number, which: number, age: number, seed: number, lift = 0): number {
    if (age >= SHOW_LASTS) return at
    const [offX, offZ] = [Math.sin(seed * 2.4) * 1.6, Math.cos(seed * 3.1) * 1.6]
    const top = 104 + (seed % 3) * 14 + lift
    if (age < CLIMBS) {
      const up = 1 - (1 - age / CLIMBS) ** 2
      for (let dot = 0; dot < 4; dot++) {
        const size = 7 - dot * 2 + 1
        at = this.row('airNumbers', at, x + offX * up, z + offZ * up, 24 + (top - 24) * up - dot * 7, size, size, 0, CREAM_LIGHT[0], CREAM_LIGHT[1], CREAM_LIGHT[2], 0.9 - dot * 0.2)
      }
      return at
    }
    const since = (age - CLIMBS) / (SHOW_LASTS - CLIMBS)
    const out = 1 - (1 - since) ** 3
    const inks = [INKS[which], seed % 2 ? SUN_INK : SKY_LIGHT]
    for (let spark = 0; spark < SPARKS; spark++) {
      // Spread evenly over a ball, so it's round from wherever it's seen.
      const high = 1 - ((spark + 0.5) / SPARKS) * 2
      const [turn, wide] = [spark * 2.4 + seed, Math.sqrt(1 - high * high)]
      const far = out * (spark % 3 ? 6.4 : 3.8)
      const size = since < 0.4 ? 13 : since < 0.7 ? 9 : 5
      const ink = inks[spark % 2]
      at = this.row('airNumbers', at, x + offX + Math.cos(turn) * wide * far, z + offZ + Math.sin(turn) * wide * far, top + high * far * 9 - since * since * 34, size, size, 0, ink[0], ink[1], ink[2], 1 - since * since)
    }
    return at
  }

  /** Send the first `count` of `numbers` to the graphics card, into the room the buffer has, or more if it needs it. */
  private fresh(buffer: WebGLBuffer, numbers: Float32Array, count = numbers.length): void {
    const { gl } = this
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    if ((this.room.get(buffer) ?? 0) < count) {
      gl.bufferData(gl.ARRAY_BUFFER, numbers, gl.DYNAMIC_DRAW)
      this.room.set(buffer, numbers.length)
    } else if (count) gl.bufferSubData(gl.ARRAY_BUFFER, 0, numbers, 0, count)
  }

  draw(time: number): void {
    if (this.gone) return
    const { gl, ground, programs, canvas, width, height } = this
    // Whole texels move the world, and what's left over moves the enlarged picture. Drawing the
    // world at a fraction of a texel would make every edge in it shimmer.
    const [x, y] = [Math.floor(this.camera.x), Math.floor(this.camera.y)]
    canvas.style.transform = `translate(-50%, -50%) translate(${(x - this.camera.x) * this.unit}px, ${(y - this.camera.y) * this.unit}px)`
    if (ground.changed) {
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, this.cells)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SIDE, SIDE, gl.RGBA, gl.FLOAT, ground.cells)
      this.on = lit(ground.cells)
      this.fixedDone = false
      ground.changed = false
    }
    const since = Math.min(0.1, Math.max(0, time - this.last))
    this.last = time
    this.fog = this.fog < 0 || ground.still ? this.reach : this.fog + (this.reach - this.fog) * (1 - Math.exp(-since * 1.4))
    this.wander(time, since)
    // What stands still is drawn again only while it's coming on after a change.
    const risen = ground.still ? 1 : Math.min(1, Math.max(0, (time - ground.since - 1.2) / 1.2))
    const again = !this.fixedDone
    if (again) this.fixedDone = risen >= 1
    const air = this.airNow(time)
    // What's left out fades, a step at a time: shadows and the mirror first, then the glow.
    const { kept } = this
    for (const [index, from] of [1, 1, 2].entries()) {
      const want = this.ease >= from ? 0 : 1
      kept[index] = ground.still ? want : Math.max(0, Math.min(1, kept[index] + Math.sign(want - kept[index]) * since * EASING))
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.peopleData)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.people)
    this.fresh(this.airData, this.airNumbers, air * AIR_SIZE)
    const count = this.people.length / PERSON_SIZE
    const clock = ground.still ? 0.5 : time

    // What the light can see: just enough of the world to throw shadows into the picture. The light
    // swings a little, slowly, and its picture has only as many squares as the view can use, lined
    // up with the ground so a shadow's edge holds still while you walk.
    const swing = ground.still ? 0 : Math.sin(time * SWING_SPEED) * SWING
    const sun = looking([SUN[0] * Math.cos(swing) - SUN[2] * Math.sin(swing), SUN[1], SUN[0] * Math.sin(swing) + SUN[2] * Math.cos(swing)])
    const flat = (right: number, up: number): Three => [right, 0, -up / 0.5]
    const spots = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => apply(sun, flat((i * width) / 2, (j * height) / 2)))
    const reach = [0, 1].map((part) => Math.max(...spots.map((spot) => Math.abs(spot[part]))) + 60)
    const squares = reach.map((half) => Math.min(SHADOW, Math.ceil(half * 2 * SHADOW_FINE)))
    const square = [0, 1].map((part) => (reach[part] * 2) / squares[part])
    const centre = apply(sun, flat(x, -y))
    const lightMiddle = [0, 1].map((part) => Math.round(centre[part] / square[part]) * square[part])
    const lightHalf = reach
    const figures = (pass: 'shades' | 'figures', rows: readonly Three[], middle: readonly number[], half: readonly number[], snap: boolean) => {
      this.set(pass, (at) => {
        gl.uniformMatrix3fv(at('view'), false, columns(rows))
        gl.uniform2f(at('middle_'), middle[0], middle[1])
        gl.uniform2f(at('half_'), half[0], half[1])
        gl.uniform1f(at('time'), clock)
        gl.uniform1f(at('snap'), snap ? 1 : 0)
        gl.uniform3fv(at('cards'), this.cards ? SUN_INK : [0, 0, 0])
      })
      gl.bindVertexArray(programs[pass].array)
      const from = snap ? 0 : FIGURE_MARKS
      gl.drawElementsInstanced(gl.TRIANGLES, (FIGURE_SHAPES - from) * 6, gl.UNSIGNED_SHORT, from * 12, count)
    }
    gl.disable(gl.BLEND)
    gl.enable(gl.DEPTH_TEST)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow)
    gl.viewport(0, 0, SHADOW, SHADOW)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.viewport(0, 0, squares[0], squares[1])
    if (kept[0] > 0) figures('shades', sun, lightMiddle, lightHalf, false)

    // What everything is.
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.leaves.frame)
    gl.viewport(0, 0, width, height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    const [middle, half] = [[x, -y], [width / 2, height / 2]]
    const ours = (at: Uniform) => {
      gl.uniformMatrix3fv(at('view'), false, columns(OURS))
      gl.uniform2f(at('middle_'), middle[0], middle[1])
      gl.uniform2f(at('half_'), half[0], half[1])
    }
    // The blocks the picture can show, counted in rows across the screen and down it (two rows down
    // to a block), with room for the tallest of them to stand up into view from below.
    const far = Math.min(SIDE, Math.ceil((this.fog + 74) * 1.4143))
    const [left, right] = [Math.max(-far, Math.floor((x - width / 2) / 8) - 2), Math.min(far, Math.ceil((x + width / 2) / 8) + 2)]
    const [up, low] = [Math.max(-far, Math.floor((y - height / 2) / 4) - 4), Math.min(far, Math.ceil((y + height / 2) / 4) + 38)]
    const shown = [left, up + SIDE, Math.max(0, Math.ceil((right - left) / 2) + 1), Math.max(0, low - up + 1)]
    const rising = (at: Uniform) => {
      gl.uniform1f(at('time'), time)
      gl.uniform1f(at('since'), ground.since)
      gl.uniform2f(at('origin'), ground.from.x, ground.from.z)
      gl.uniform1f(at('still'), ground.still ? 1 : 0)
    }
    this.set('ground', (at) => {
      ours(at)
      rising(at)
      gl.uniform1f(at('reach'), this.fog)
      gl.uniform3f(at('apron'), this.stand ? this.stand.x + 6 : 0, this.stand ? this.stand.z + LONG / 2 : 0, this.stand ? 34 : 0.001)
      gl.uniform4fv(at('ripples[0]'), ground.ripples)
      gl.uniform4i(at('window'), shown[0], shown[1], shown[2], shown[3])
    })
    gl.bindVertexArray(programs.ground.array)
    gl.drawElementsInstanced(gl.TRIANGLES, 18, gl.UNSIGNED_SHORT, 0, shown[2] * shown[3])
    figures('figures', OURS, middle, half, true)
    this.set('billboard', (at) => {
      ours(at)
      gl.uniform1f(at('time'), clock)
    })
    gl.bindVertexArray(programs.billboard.array)
    gl.drawElementsInstanced(gl.TRIANGLES, 18, gl.UNSIGNED_SHORT, 0, this.boxes)

    // The world from above: what the billboard and the open spots throw on it, and where the crowd keeps the light off.
    gl.disable(gl.DEPTH_TEST)
    gl.viewport(0, 0, SIDE * POOL, SIDE * POOL)
    gl.blendFunc(gl.ONE, gl.ONE)
    if (again) {
      const still = this.fixedPools(risen)
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fixed)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.enable(gl.BLEND)
      this.fresh(this.poolData, this.poolNumbers, still)
      gl.useProgram(programs.pools.program)
      gl.bindVertexArray(programs.pools.array)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, still / POOL_SIZE)
      gl.disable(gl.BLEND)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.pools)
    gl.useProgram(programs.copy.program)
    gl.bindVertexArray(programs.copy.array)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    gl.enable(gl.BLEND)
    const moving = this.poolsNow(time)
    this.fresh(this.poolData, this.poolNumbers, moving)
    gl.useProgram(programs.pools.program)
    gl.bindVertexArray(programs.pools.array)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, moving / POOL_SIZE)
    gl.bindVertexArray(programs.blobs.array)
    // Dark under everybody's feet, and a wide faint mark that says the floor has someone to mirror.
    for (const [wide_, dark] of [[0.66, 0.42], [5, 0.03]]) {
      this.set('blobs', (at) => gl.uniform2f(at('blob'), wide_, dark))
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count)
    }
    gl.disable(gl.BLEND)

    // The glow: what shines, made small, then spread twice each way.
    const [wide, tall] = this.glowSize
    const shift = [(((x - width / 2) % GLOW) + GLOW) % GLOW, (((-y - height / 2) % GLOW) + GLOW) % GLOW]
    gl.viewport(0, 0, wide, tall)
    if (kept[2] > 0) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.glows[0].frame)
      this.set('down', (at) => gl.uniform2i(at('shift'), shift[0], shift[1]))
      gl.bindVertexArray(programs.down.array)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }
    for (const [turn, [right, up]] of (kept[2] > 0 ? [[1 / wide, 0], [0, 1 / tall], [2 / wide, 0], [0, 2 / tall]] : []).entries()) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.glows[(turn + 1) % 2].frame)
      this.set('spread', (at) => {
        gl.uniform1i(at('from'), 12 + (turn % 2))
        gl.uniform2f(at('step_'), right, up)
      })
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }

    // And the light on it.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, width, height)
    gl.clear(gl.COLOR_BUFFER_BIT)
    const ring = (who: number, wide_: number) => {
      const at = who * PERSON_SIZE
      if (who < 0 || at >= this.people.length) return [0, 0, 0, 0]
      const [px, pz] = [this.people[at], this.people[at + 1]]
      return [(px - pz) * 8, this.people[at + 2] / 0.8660254, (px + pz) * 8, wide_]
    }
    this.set('light', (at) => {
      gl.uniform2f(at('middle_'), middle[0], middle[1])
      gl.uniform2f(at('half_'), half[0], half[1])
      gl.uniformMatrix3fv(at('lightView'), false, columns(sun))
      gl.uniform2f(at('lightMiddle'), lightMiddle[0], lightMiddle[1])
      gl.uniform2f(at('lightHalf'), lightHalf[0], lightHalf[1])
      gl.uniform2f(at('shadeUse'), squares[0] / SHADOW, squares[1] / SHADOW)
      gl.uniform1f(at('shadeSoft'), Math.max(1, ...square))
      gl.uniform2f(at('glowShift'), shift[0], shift[1])
      gl.uniform1f(at('time'), time)
      gl.uniform1f(at('still'), ground.still ? 1 : 0)
      gl.uniform3f(at('kept'), kept[0], kept[1], kept[2])
      gl.uniform2i(at('marked'), this.marked[0] + 1, this.marked[1] + 1)
      gl.uniform4fv(at('rings[0]'), [...ring(this.marked[0], 0.95), ...ring(this.marked[1], 1.14 + (ground.still ? 0 : Math.sin(time * 2.4) * 0.07))])
    })
    gl.bindVertexArray(programs.light.array)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

    // Last, what's in the air, added on top.
    gl.enable(gl.BLEND)
    this.set('air', (at) => {
      gl.uniform2f(at('middle_'), middle[0], middle[1])
      gl.uniform2f(at('half_'), half[0], half[1])
      gl.uniform1f(at('time'), ground.still ? 0 : time)
    })
    gl.bindVertexArray(programs.air.array)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, air)
    gl.disable(gl.BLEND)
    gl.bindVertexArray(null)
  }

  /** Give the graphics card its memory back. The canvas can't be drawn on again. */
  close(): void {
    this.closed = true
    this.gone = true
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
