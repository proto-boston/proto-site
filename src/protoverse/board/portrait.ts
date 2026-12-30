// Someone's face, small and flat, for beside their name: the same head, hair and collar figure.ts
// hangs on their person in the world, looked at from the front. Nothing here has its own idea of
// what a haircut looks like, so a new one there is a new one here.

import type { Look } from '../../../shared/protoverse.ts'
import { BODIES, FACES, HAIRDOS, JOINTS, LOOKS, MARKS, type Part } from '../figure.ts'
import { lookFrom } from '../looks.ts'

/** Squares each way, and how much of the figure each one covers. */
export const PORTRAIT = 20
const SPAN = 1.3
/** Where the middle of the picture is, up from the middle of the head. */
const MIDDLE = -0.6

type Vec = readonly [number, number, number]
/** The joints a portrait has room for, from the middle of the head, standing still. */
const STANDS: Partial<Record<(typeof JOINTS)[number], Vec>> = { head: [0, 0, 0], tail: [0, -7, -11], chest: [0, -13, 0] }
/** How far the face is brought forward: big hair is cut to frame it from the world's camera, up and in front, and would cover it from here. */
const FORWARD = 1.4
const HAPPY = 1 << FACES.indexOf('happy')

const shift = (at: Vec, by: Vec): Vec => [at[0] + by[0], at[1] + by[1], at[2] + by[2]]
const spotOf = (joint: number | undefined, at: Vec | undefined): Vec | null => {
  const stands = joint === undefined ? undefined : STANDS[JOINTS[joint]]
  return stands && at ? shift(at, stands) : null
}

/** How near us a shape's front is at a point on the picture, and which way it faces there. Null where it isn't. */
type Shape = (x: number, y: number) => { z: number; up: number } | null

const ball = ([cx, cy, cz]: Vec, [rx, ry, rz]: Vec): Shape => (x, y) => {
  const [dx, dy] = [(x - cx) / rx, (y - cy) / ry]
  const left = 1 - dx * dx - dy * dy
  if (left <= 0) return null
  // How far it faces the light, which is up and to the left, like the world's.
  return { z: cz + rz * Math.sqrt(left), up: dy * 0.8 - dx * 0.6 }
}

function shapeOf(part: Part): Shape | null {
  const at = spotOf(part.joint, part.at)
  if (!at) return null
  if (part.kind === 'ball') return ball(at, part.size)
  if (part.kind === 'box') {
    const [w, h, d] = part.size
    return (x, y) => (Math.abs(x - at[0]) < w && Math.abs(y - at[1]) < h ? { z: at[2] + d, up: 0 } : null)
  }
  const to = spotOf(part.toJoint, part.to)
  if (part.kind !== 'cone' || !to) return null
  // A row of balls from one end to the other, which at this size is the same thing.
  const [from, end] = part.size
  const steps = Math.max(1, Math.ceil(Math.hypot(to[0] - at[0], to[1] - at[1], to[2] - at[2])))
  const row = Array.from({ length: steps + 1 }, (_, step) => {
    const by = step / steps
    const r = from + (end - from) * by
    return ball([at[0] + (to[0] - at[0]) * by, at[1] + (to[1] - at[1]) * by, at[2] + (to[2] - at[2]) * by], [r, r, r])
  })
  return (x, y) => row.reduce<ReturnType<Shape>>((best, one) => {
    const hit = one(x, y)
    return hit && (!best || hit.z > best.z) ? hit : best
  }, null)
}

const hex = (value: number) => Math.round(value).toString(16).padStart(2, '0')
const darker = (color: string, by: number) => `#${[1, 3, 5].map((at) => hex(parseInt(color.slice(at, at + 2), 16) * by)).join('')}`
const of = <T>(list: readonly T[], at: number) => list[at % list.length]

/** Their face, row by row from the top: a colour for each square, or empty where there's nothing. */
export function portrait({ id, look }: { id: number; look: Look | null }): string[] {
  const it = look ?? lookFrom(id)
  const [skin, locks, top, legs] = [of(LOOKS.skin, it.skin), of(LOOKS.hair, it.locks), of(LOOKS.tops, it.top), of(LOOKS.legs, it.legs)]
  const inks: Partial<Record<(typeof MARKS)[number], string>> = {
    skin: skin[0], skinShade: skin[1], hair: locks[0], hairLight: locks[1], top: top[0], topShade: top[1], trim: of(LOOKS.trims, it.trim), legs: legs[0], legsShade: legs[1], white: '#f6f7e9', eye: '#0b1a24',
  }
  const parts = [...of(BODIES, it.outfit), ...of(HAIRDOS, it.hair)]
  const solid = parts.flatMap((part) => {
    // The trunk goes from the hips, which are out of the picture, up to the shoulders.
    const shape = part.kind === 'dot' ? null : shapeOf(part.kind === 'cone' && part.toJoint !== undefined && JOINTS[part.toJoint] === 'chest' && JOINTS[part.joint] === 'pelvis' ? { ...part, joint: part.toJoint, at: [0, -6, 0] } : part)
    const ink = inks[MARKS[part.mark]]
    const near = part.kind === 'ball' && JOINTS[part.joint] === 'head' && MARKS[part.mark] === 'skin' ? FORWARD : 0
    return shape && ink ? [{ shape, ink, near }] : []
  })
  const marks = parts.filter((part) => part.kind === 'dot' && (!part.faces || part.faces & HAPPY))
  const cells: string[] = []
  for (let row = 0; row < PORTRAIT; row++) {
    for (let column = 0; column < PORTRAIT; column++) {
      const x = (column + 0.5 - PORTRAIT / 2) * SPAN
      const y = (PORTRAIT / 2 - row - 0.5) * SPAN + MIDDLE
      let near = -Infinity
      let color = ''
      for (const { shape, ink, near: forward } of solid) {
        const hit = shape(x, y)
        if (!hit || hit.z + forward <= near) continue
        near = hit.z + forward
        color = hit.up > -0.15 ? ink : hit.up > -0.7 ? darker(ink, 0.86) : darker(ink, 0.72)
      }
      // A mark is at least a square, and only shows where nothing's in front of it.
      for (const { at, size, mark } of marks) {
        const [w, h] = [Math.max(size[0], SPAN) / 2, Math.max(size[1], SPAN) / 2]
        const [dx, dy] = [x - at[0], y - at[1]]
        if (dx >= -w && dx < w && dy >= -h && dy < h && at[2] + FORWARD > near - 1.2) color = inks[MARKS[mark]] ?? color
      }
      cells.push(color)
    }
  }
  return cells
}
