// What everyone looks like. A look is eight places in the lists figure.ts keeps, so it's small to
// save, and a list can grow without anyone's person changing. Someone who hasn't chosen gets one
// from their id, the same every time.

import type { Look } from '../../shared/protoverse.ts'
import { seeded } from '../student/skyline.ts'
import type { Doing } from './crowd.ts'
import { HAIRS, LOOKS, MARKS, OUTFITS } from './figure.ts'

export const LISTS: Record<keyof Look, { length: number }> = {
  hair: HAIRS, outfit: OUTFITS, skin: LOOKS.skin, locks: LOOKS.hair, top: LOOKS.tops, trim: LOOKS.trims, legs: LOOKS.legs, shoes: LOOKS.shoes,
}
export const PARTS = Object.keys(LISTS) as (keyof Look)[]

export function lookFrom(id: number): Look {
  const random = seeded(id * 7919 + 13)
  random()
  return Object.fromEntries(PARTS.map((part) => [part, Math.floor(random() * LISTS[part].length)])) as Look
}

const rgba = (hex: string) => [...[1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)), 255]
const of = <T>(list: readonly T[], at: number) => list[at % list.length]

/** Everyone's hair and outfit, and their colours, four bytes a mark, for the graphics card. */
export function dress(people: readonly { id: number; look: Look | null }[]): { kit: Float32Array<ArrayBuffer>; looks: Uint8Array<ArrayBuffer> } {
  const kit = new Float32Array(people.length * 2)
  const looks = new Uint8Array(people.length * MARKS.length * 4)
  for (const [i, { id, look }] of people.entries()) {
    const it = look ?? lookFrom(id)
    kit.set([it.hair % HAIRS.length, it.outfit % OUTFITS.length], i * 2)
    const [skin, locks, top, legs, held] = [of(LOOKS.skin, it.skin), of(LOOKS.hair, it.locks), of(LOOKS.tops, it.top), of(LOOKS.legs, it.legs), of(LOOKS.held, id)]
    const inks: Record<string, string> = {
      none: '#000000', line: '#0b1a24', skin: skin[0], skinShade: skin[1], hair: locks[0], hairLight: locks[1], top: top[0], topShade: top[1], trim: of(LOOKS.trims, it.trim),
      legs: legs[0], legsShade: legs[1], shoes: of(LOOKS.shoes, it.shoes), white: '#f6f7e9', eye: '#0b1a24', held: held[0], heldShade: held[1],
    }
    for (const [mark, name] of MARKS.entries()) looks.set(rgba(inks[name] ?? '#ff00ff'), (i * MARKS.length + mark) * 4)
  }
  return { kit, looks }
}

/** What the hands of someone into this are usually doing. */
const HANDS: Record<string, Doing> = { Hardware: 'tinker', 'Design/UI': 'sketch', 'Game Dev': 'play', Education: 'read', 'Marketing/Business': 'present', Climate: 'sketch', Health: 'think', 'AR/VR': 'play' }
export const habitsOf = (interests: readonly string[]): Doing[] => [...new Set(interests.slice(0, 3).map((interest) => HANDS[interest] ?? 'type'))]
