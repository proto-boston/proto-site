// Draws the Protoverse with WebGL2 and nothing else (the shaders and how they fit together are
// shaders.ts). The world is drawn into a small picture, one pixel to a texel, which the page then
// enlarges by a whole number of the screen's own pixels, so every square stays square.

import { BODIES, BODY_PARTS, FRAMES, HAIR_PARTS, HAIRDOS, JOINTS, MARKS, type Part, poses } from './figure.ts'
import { FIGURE_CORNERS, FIGURES, GROUND, LAMPS, LIGHT, SHADES, TILES } from './shaders.ts'
import { across, down, type Ground, placeAt, SIDE } from './space.ts'
import { TILE, TILE_INKS } from './tiles.ts'

/** Numbers that go with each person in a frame: where, how high, the two frames they're between and how far, which way they face, and set back. */
export const PERSON_SIZE = 8
/** And with each tile: where, how high, which picture, how far it's faded in, how bright. */
export const TILE_SIZE = 6

const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)

/** The inks an island's edge is lit in: none for the sea, then sky, sun, iris, rose, and a quiet one for those set back. */
export const ISLAND_INKS = ['#133cdc', '#2cdaf5', '#fbf989', '#8fa5ff', '#ff6b5e', '#25475a', '#fbf989', '#ffffff'] as const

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
const SUN = looking([-0.62, 0.86, 0.5])
const SHADOW = 1536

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

export interface Lamp {
  /** In the world, and how high in texels. */
  x: number
  z: number
  height: number
  reach: number
  color: readonly number[]
}

type Pass = 'ground' | 'shades' | 'figures' | 'tiles' | 'light'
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
  lamps: readonly Lamp[] = []
  readonly people: Float32Array<ArrayBuffer>
  tiles = new Float32Array(0)
  tileCount = 0
  private readonly canvas: HTMLCanvasElement
  private readonly ground: Ground
  private readonly programs: Record<Pass, { program: WebGLProgram; at: Map<string, WebGLUniformLocation | null>; array: WebGLVertexArrayObject }>
  private readonly cells: WebGLTexture
  private readonly looks: WebGLTexture
  private readonly peopleData: WebGLBuffer
  private readonly kitData: WebGLBuffer
  private readonly tileData: WebGLBuffer
  /** What the second pass draws into, made again when the page changes size. */
  private readonly leaves: { frame: WebGLFramebuffer; pictures: WebGLTexture[] }
  private readonly shadow: WebGLFramebuffer

  /** `kit` is each person's hair and outfit, and `looks` their colours, four bytes a mark. */
  constructor(canvas: HTMLCanvasElement, ground: Ground, kit: Float32Array<ArrayBuffer>, looks: Uint8Array<ArrayBuffer>, art: readonly Uint8Array[]) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: true, depth: false, powerPreference: 'high-performance' })
    if (!gl) throw new Error('This browser can’t draw it.')
    ;[this.canvas, this.gl, this.ground] = [canvas, gl, ground]
    const count = kit.length / 2
    this.people = new Float32Array(count * PERSON_SIZE)

    const quad = this.buffer(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]))
    // A block's top and the two sides that face us, as three quads.
    const [a, b, c, d] = [[0, 0], [1, 0], [0, 1], [1, 1]] as const
    const face = (corners: readonly (readonly [number, number, number])[], which: number) => [0, 1, 2, 2, 1, 3].flatMap((at) => [...corners[at], which])
    const top = ([x, z]: readonly [number, number]) => [x, z, 1] as const
    const foot = ([x, z]: readonly [number, number]) => [x, z, 0] as const
    const block = this.buffer(new Float32Array([...face([top(a), top(b), top(c), top(d)], 0), ...face([top(c), top(d), foot(c), foot(d)], 1), ...face([top(d), top(b), foot(d), foot(b)], 2)]))
    this.peopleData = this.buffer(this.people, gl.DYNAMIC_DRAW)
    this.tileData = this.buffer(this.tiles, gl.DYNAMIC_DRAW)
    this.kitData = this.buffer(kit, gl.DYNAMIC_DRAW)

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
    const people = [each(this.peopleData, PERSON_SIZE, [[1, 3], [2, 4], [3, 1]]), each(this.kitData, 2, [[4, 2]])]
    this.programs = {
      ground: this.program(GROUND, corners(block, 4)),
      shades: this.program(SHADES, ...people),
      figures: this.program(FIGURES, ...people),
      tiles: this.program(TILES, corners(quad, 2), each(this.tileData, TILE_SIZE, [[1, 3], [2, 3]])),
      light: this.program(LIGHT, corners(quad, 2)),
    }

    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    this.cells = this.texture(0, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, SIDE, SIDE, 0, gl.RGBA, gl.FLOAT, ground.cells))
    this.looks = this.texture(1, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, MARKS.length, count, 0, gl.RGBA, gl.UNSIGNED_BYTE, looks))
    this.texture(2, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, JOINTS.length * 2, FRAMES, 0, gl.RGBA, gl.FLOAT, poses()))
    const parts = partsPicture()
    this.texture(3, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, parts.width, parts.height, 0, gl.RGBA, gl.FLOAT, parts.data))
    this.texture(4, () => {
      const all = new Uint8Array(TILE.w * TILE.h * Math.max(1, art.length))
      for (const [index, cells] of art.entries()) all.set(cells, index * TILE.w * TILE.h)
      gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.R8UI, TILE.w, TILE.h, Math.max(1, art.length), 0, gl.RED_INTEGER, gl.UNSIGNED_BYTE, all)
    }, gl.TEXTURE_2D_ARRAY)
    const pictures = [5, 6, 7].map((unit_) => this.texture(unit_, () => {}))
    const shade = this.texture(8, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SHADOW, SHADOW, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null))
    this.leaves = { frame: gl.createFramebuffer(), pictures }
    this.shadow = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shade, 0)
    // Nobody reads this one, but Direct3D won't draw without somewhere for colours to go.
    const nothing = this.texture(9, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, SHADOW, SHADOW, 0, gl.RED, gl.UNSIGNED_BYTE, null))
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, nothing, 0)

    const units: Record<Pass, Record<string, number>> = { ground: { cells: 0 }, shades: { looks: 1, poses: 2, parts: 3 }, figures: { looks: 1, poses: 2, parts: 3 }, tiles: { art: 4 }, light: { what: 5, shape: 6, depth: 7, shadows: 8 } }
    for (const [pass, names] of Object.entries(units)) this.set(pass as Pass, (at) => Object.entries(names).forEach(([name, unit_]) => gl.uniform1i(at(name), unit_)))
    this.set('ground', (at) => gl.uniform3fv(at('inks[0]'), ISLAND_INKS.flatMap(rgb)))
    this.set('tiles', (at) => gl.uniform3fv(at('artInks[0]'), TILE_INKS.flatMap(rgb)))
    this.set('light', (at) => {
      gl.uniformMatrix3fv(at('view'), false, columns(OURS))
      gl.uniformMatrix3fv(at('lightView'), false, columns(SUN))
    })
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
  }

  /** Where a place shows on the page, in CSS pixels from the middle of the view. */
  shown = (x: number, z: number, height: number) => ({ x: (across(x, z) - this.camera.x) * this.unit, y: (down(x, z, height) - this.camera.y) * this.unit })

  /** The place on the ground under a point on the page. */
  under(right: number, below: number, height = 0) {
    return placeAt(right / this.unit + this.camera.x, below / this.unit + this.camera.y, height)
  }

  draw(time: number): void {
    const { gl, ground, programs, canvas, width, height } = this
    // Whole texels move the world, and what's left over moves the enlarged picture. Drawing the
    // world at a fraction of a texel would make every edge in it shimmer.
    const [x, y] = [Math.floor(this.camera.x), Math.floor(this.camera.y)]
    canvas.style.transform = `translate(-50%, -50%) translate(${(x - this.camera.x) * this.unit}px, ${(y - this.camera.y) * this.unit}px)`
    if (ground.changed) {
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, this.cells)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SIDE, SIDE, gl.RGBA, gl.FLOAT, ground.cells)
      ground.changed = false
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.peopleData)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.people)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.tileData)
    gl.bufferData(gl.ARRAY_BUFFER, this.tiles, gl.DYNAMIC_DRAW)
    const count = this.people.length / PERSON_SIZE

    // What the light can see: just enough of the world to throw shadows into the picture.
    const flat = (right: number, up: number): Three => [right, 0, -up / 0.5]
    const spots = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => apply(SUN, flat(x + (i * width) / 2, -y + (j * height) / 2)))
    const [low, high] = [Math.min, Math.max].map((pick) => [pick(...spots.map((spot) => spot[0])), pick(...spots.map((spot) => spot[1]))])
    const [lightMiddle, lightHalf] = [
      [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2],
      [(high[0] - low[0]) / 2 + 50, (high[1] - low[1]) / 2 + 60],
    ]
    const figures = (pass: 'shades' | 'figures', rows: readonly Three[], middle: readonly number[], half: readonly number[], snap: boolean) => {
      this.set(pass, (at) => {
        gl.uniformMatrix3fv(at('view'), false, columns(rows))
        gl.uniform2f(at('middle_'), middle[0], middle[1])
        gl.uniform2f(at('half_'), half[0], half[1])
        gl.uniform1f(at('time'), ground.still ? 0.5 : time)
        gl.uniform1f(at('snap'), snap ? 1 : 0)
        gl.uniform3fv(at('cards'), this.cards ? [0.984, 0.976, 0.537] : [0, 0, 0])
      })
      gl.bindVertexArray(programs[pass].array)
      gl.drawArraysInstanced(gl.TRIANGLES, 0, FIGURE_CORNERS, count)
    }
    gl.enable(gl.DEPTH_TEST)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow)
    gl.viewport(0, 0, SHADOW, SHADOW)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    figures('shades', SUN, lightMiddle, lightHalf, false)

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
    this.set('ground', (at) => {
      ours(at)
      gl.uniform1f(at('time'), time)
      gl.uniform1f(at('since'), ground.since)
      gl.uniform2f(at('origin'), ground.from.x, ground.from.z)
      gl.uniform1f(at('still'), ground.still ? 1 : 0)
      gl.uniform1f(at('reach'), this.reach)
      gl.uniform4fv(at('ripples[0]'), ground.ripples)
    })
    gl.bindVertexArray(programs.ground.array)
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 18, SIDE * SIDE)
    figures('figures', OURS, middle, half, true)
    this.set('tiles', ours)
    gl.bindVertexArray(programs.tiles.array)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.tileCount)

    // And the light on it.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.disable(gl.DEPTH_TEST)
    gl.clear(gl.COLOR_BUFFER_BIT)
    const lamps = this.lamps
      .map((lamp) => ({ lamp, far: Math.hypot(across(lamp.x, lamp.z) - x, (down(lamp.x, lamp.z) - y) * 1.6) }))
      .filter(({ lamp, far }) => far < width * 0.5 + height * 0.8 + lamp.reach)
      .toSorted((a, b) => a.far - b.far)
      .slice(0, LAMPS)
      .map(({ lamp }) => lamp)
    this.set('light', (at) => {
      gl.uniform2f(at('middle_'), middle[0], middle[1])
      gl.uniform2f(at('half_'), half[0], half[1])
      gl.uniform2f(at('lightMiddle'), lightMiddle[0], lightMiddle[1])
      gl.uniform2f(at('lightHalf'), lightHalf[0], lightHalf[1])
      gl.uniform1f(at('time'), time)
      gl.uniform1f(at('still'), ground.still ? 1 : 0)
      gl.uniform2i(at('marked'), this.marked[0] + 1, this.marked[1] + 1)
      gl.uniform1i(at('lampCount'), lamps.length)
      if (!lamps.length) return
      gl.uniform4fv(at('lamps[0]'), lamps.flatMap((lamp) => [(lamp.x - lamp.z) * 8, lamp.height / 0.8660254, (lamp.x + lamp.z) * 8, lamp.reach]))
      gl.uniform3fv(at('lampInks[0]'), lamps.flatMap((lamp) => [...lamp.color]))
    })
    gl.bindVertexArray(programs.light.array)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    gl.bindVertexArray(null)
  }

  /** Give the graphics card its memory back. The canvas can't be drawn on again. */
  close(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
