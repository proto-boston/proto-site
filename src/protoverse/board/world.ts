// What the forum asks the crowd to do, so that what someone does here is seen to happen there.
// Everything is safe to call when there's no world.

import type { Doing } from '../crowd'
import type { Engine } from '../engine'

/** The people standing nearest someone. */
function near(world: Engine, person: number, count: number): number[] {
  const { x, z } = world.crowd
  const far = (other: number) => Math.hypot(x[other] - x[person], z[other] - z[person])
  return Array.from({ length: world.crowd.count }, (_, other) => other)
    .filter((other) => other !== person && far(other) < 6)
    .toSorted((a, b) => far(a) - far(b))
    .slice(0, count)
}

/** The people you're asking put a hand up and turn to you, the ones nearest you first, since those are the ones in view. */
export function hands(world: Engine | null, people: readonly number[]): void {
  if (!world || world.crowd.mine < 0) return
  const { x, z, mine } = world.crowd
  const far = (person: number) => Math.hypot(x[person] - x[mine], z[person] - z[mine])
  world.hail(people.toSorted((a, b) => far(a) - far(b)).slice(0, 12), 'wave')
}

/** You do something, and the people beside you clap. */
export function shown(world: Engine | null, doing: Doing): void {
  if (!world || world.crowd.mine < 0) return
  const { crowd } = world
  crowd.cue(crowd.mine, doing, 0.2)
  world.hail(near(world, crowd.mine, 6), 'clap')
}

/** Two people are glad about something they did together: a high five when they're beside each other, and a cheer across the way when they're not. */
export function glad(world: Engine | null, helper: number): void {
  if (!world || world.crowd.mine < 0 || helper < 0) return
  const { crowd } = world
  const { mine, x, z } = crowd
  const beside = Math.hypot(x[helper] - x[mine], z[helper] - z[mine]) < 1.8
  world.approach(helper, beside ? 'highfive' : 'cheer')
  crowd.cue(mine, beside ? 'highfive' : 'cheer', beside ? 0.8 : 2.2, helper)
}
