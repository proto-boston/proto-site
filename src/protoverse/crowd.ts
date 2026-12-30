// The crowd: where everybody is, and what they're doing. It moves in fixed steps of a thirtieth of a
// second, whatever the screen does, so it's the same crowd everywhere and can be tested without one.
// Everyone walks to their place and steers round whoever is in the way. Once there, they live a
// little: they stroll a step, wave, cheer, sit down with a laptop or hold up what they made.

import { seeded } from '../student/skyline.ts'

export const STEP = 1 / 30
/** How close two people come before they give way, in blocks. */
const NEAR = 0.8
const BUCKET = 1.5
const BUCKETS = 128

/** How fast someone turns, in radians a second, and the speed past which they run. */
const SPIN = 9
const RUNS = 4.4

export type Doing =
  | 'idle' | 'walk' | 'run' | 'wave' | 'cheer' | 'laugh' | 'point' | 'sit' | 'hold'
  | 'type' | 'sketch' | 'tinker' | 'play' | 'read' | 'phone' | 'sip' | 'talk' | 'listen' | 'think' | 'present' | 'dance'
  | 'stretch' | 'yawn' | 'highfive' | 'clap' | 'shrug' | 'startle' | 'facepalm' | 'beckon'
/** What anyone does between other things. */
const RESTS: readonly Doing[] = ['idle', 'idle', 'idle', 'phone', 'sip', 'stretch', 'yawn', 'laugh', 'read', 'present']
/** How long each takes, in seconds, for the ones that end by themselves. */
const LASTS: Partial<Record<Doing, number>> = { cheer: 1.8, wave: 2.2, laugh: 2.2, point: 2, clap: 2, dance: 5, stretch: 2.4, yawn: 2.2, highfive: 1.1, shrug: 1.4, startle: 0.9, facepalm: 1.8, beckon: 1.8, think: 4 }
/** How far away someone still answers when you wave, and how near two people stand to talk, in blocks. */
const HEARS = 4.5
const TALKS = 1.9
const onFoot = (doing: Doing) => doing === 'walk' || doing === 'run'

/** Which way a direction on the ground faces: 0 is toward us, and a quarter turn is the right of the screen. */
export const headingOf = (dx: number, dz: number) => Math.atan2(dx - dz, dx + dz)
/** The short way round from one heading to another. */
export const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))

export class Crowd {
  readonly count: number
  readonly x: Float32Array
  readonly z: Float32Array
  /** Where they were a step ago, to draw between the two. */
  readonly px: Float32Array
  readonly pz: Float32Array
  /** Their place. */
  readonly tx: Float32Array
  readonly tz: Float32Array
  readonly speed: Float32Array
  readonly doing: Doing[]
  /** When they began it. */
  readonly began: Float32Array
  /** Which way they face (headingOf), and which way they're turning to. */
  readonly heading: Float32Array
  readonly pheading: Float32Array
  readonly aim: Float32Array
  /** How far they've walked, which is what moves their legs. */
  readonly walked: Float32Array
  time = 0
  /** The one a visitor moves, or -1, and where they push it. */
  mine = -1
  push = { x: 0, z: 0 }
  /** Where a click sends it. */
  goal: { x: number; z: number } | null = null
  /** One who's being looked at. They stop and turn round. */
  watched = -1
  reach = 50
  still = false
  /** What each of them does with their hands, from what they're into. */
  habits: readonly (readonly Doing[])[] = []
  /** The ones holding up a sign, since they've asked for something. */
  asking = new Set<number>()

  private readonly pace: Float32Array
  /** When they next do something, once they're at their place. */
  private readonly wait: Float32Array
  /** When they set off. */
  private readonly leaves: Float32Array
  /** Who they're talking with, or -1. */
  private readonly partner: Int32Array
  /** Things people will do shortly. */
  private cues: { person: number; doing: Doing; at: number; toward: number }[] = []
  private readonly heads = new Int32Array(BUCKETS * BUCKETS)
  private readonly nexts: Int32Array
  private readonly random: () => number

  constructor(count: number, seed = 7) {
    const floats = () => new Float32Array(count)
    this.count = count
    ;[this.x, this.z, this.px, this.pz, this.tx, this.tz] = [floats(), floats(), floats(), floats(), floats(), floats()]
    ;[this.speed, this.began, this.walked, this.pace, this.wait, this.leaves] = [floats(), floats(), floats(), floats(), floats(), floats()]
    ;[this.heading, this.pheading, this.aim] = [floats(), floats(), floats()]
    this.nexts = new Int32Array(count)
    this.partner = new Int32Array(count).fill(-1)
    this.random = seeded(seed)
    this.doing = Array.from({ length: count }, () => 'idle')
    for (let i = 0; i < count; i++) {
      this.pace[i] = 0.85 + this.random() * 0.35
      this.wait[i] = this.random() * 9
      this.began[i] = -this.random() * 4
      this.aim[i] = this.heading[i] = this.pheading[i] = this.glance()
    }
  }

  /** Stand them there at once. */
  place(x: ArrayLike<number>, z: ArrayLike<number>): void {
    for (const to of [this.x, this.px, this.tx]) to.set(x)
    for (const to of [this.z, this.pz, this.tz]) to.set(z)
    this.speed.fill(0)
  }

  /** Send them there on foot. However far it is, everyone arrives within a few seconds of each other. */
  send(x: ArrayLike<number>, z: ArrayLike<number>): void {
    if (this.still) return this.place(x, z)
    this.cues = []
    this.partner.fill(-1)
    for (let i = 0; i < this.count; i++) {
      if (i === this.mine) continue
      this.tx[i] = x[i]
      this.tz[i] = z[i]
      const far = Math.hypot(x[i] - this.x[i], z[i] - this.z[i])
      this.speed[i] = (2 + far / 4.4) * this.pace[i]
      // They don't all set off on the same beat.
      this.leaves[i] = this.time + this.random() * 0.7
      if (far > 0.3) this.rest(i, 'idle')
    }
  }

  /** A way to stand when nothing else decides it: any, but more often toward us. */
  private glance = () => (this.random() + this.random() - 1) * 2.4

  private rest(i: number, doing: Doing): void {
    if (this.doing[i] === doing) return
    this.doing[i] = doing
    this.began[i] = this.time
  }

  private face(i: number, dx: number, dz: number): void {
    this.aim[i] = headingOf(dx, dz)
  }

  private bucket(): void {
    const { heads, nexts, x, z } = this
    heads.fill(-1)
    for (let i = 0; i < this.count; i++) {
      const at = this.bucketOf(x[i], z[i])
      nexts[i] = heads[at]
      heads[at] = i
    }
  }

  private bucketOf(x: number, z: number): number {
    const i = Math.min(BUCKETS - 1, Math.max(0, Math.floor(x / BUCKET) + BUCKETS / 2))
    const j = Math.min(BUCKETS - 1, Math.max(0, Math.floor(z / BUCKET) + BUCKETS / 2))
    return j * BUCKETS + i
  }

  /** One step on. */
  step(): void {
    const { x, z, px, pz, tx, tz } = this
    this.time += STEP
    px.set(x)
    pz.set(z)
    this.pheading.set(this.heading)
    this.bucket()
    this.act()
    for (let i = 0; i < this.count; i++) {
      if (i === this.mine) {
        this.walkMine(i)
        continue
      }
      let dx = tx[i] - px[i]
      let dz = tz[i] - pz[i]
      const left = Math.hypot(dx, dz)
      const going = left > 0.12 && this.time > this.leaves[i] && i !== this.watched
      const speed = going ? Math.min(this.speed[i], Math.max(1.4, left * 3.2)) : 0
      if (going) {
        dx = (dx / left) * speed
        dz = (dz / left) * speed
      } else dx = dz = 0

      // Give way: a push off anyone too close, turned a little to one side so two people who meet
      // head on go round each other and don't stop.
      let [ax, az] = [0, 0]
      const row = Math.floor(pz[i] / BUCKET) + BUCKETS / 2
      const column = Math.floor(px[i] / BUCKET) + BUCKETS / 2
      for (let j = Math.max(0, row - 1); j <= Math.min(BUCKETS - 1, row + 1); j++) {
        for (let k = Math.max(0, column - 1); k <= Math.min(BUCKETS - 1, column + 1); k++) {
          for (let other = this.heads[j * BUCKETS + k]; other !== -1; other = this.nexts[other]) {
            if (other === i) continue
            let [ox, oz] = [px[i] - px[other], pz[i] - pz[other]]
            let gap = Math.hypot(ox, oz)
            if (gap > NEAR) continue
            // Two in one spot: apart by their numbers, so it doesn't matter who's asked first.
            if (gap < 0.001) [ox, oz, gap] = [i < other ? 0.01 : -0.01, 0.005, 0.0112]
            const hard = ((NEAR - gap) / NEAR) * (other === this.mine ? 9 : 5)
            ax += (ox / gap) * hard - (going ? (oz / gap) * hard * 0.5 : 0)
            az += (oz / gap) * hard + (going ? (ox / gap) * hard * 0.5 : 0)
          }
        }
      }
      const shove = Math.hypot(ax, az)
      // Someone who's been on the way for long stops minding and squeezes through.
      const patience = Math.max(0.12, Math.min(1, 1 - (this.time - this.leaves[i] - 3.5) / 2.5))
      const most = going ? speed * 0.8 * patience : 2.4
      if (shove > most) [ax, az] = [(ax / shove) * most, (az / shove) * most]
      dx += ax
      dz += az
      x[i] = px[i] + dx * STEP
      z[i] = pz[i] + dz * STEP
      const moved = Math.hypot(dx, dz)
      this.walked[i] += moved * STEP
      if (going && moved > 0.5) {
        this.rest(i, speed > RUNS ? 'run' : 'walk')
        // Where they mean to go, not every shove on the way.
        this.face(i, tx[i] - px[i], tz[i] - pz[i])
      } else if (!going && onFoot(this.doing[i]) && moved < 0.35) {
        this.rest(i, 'idle')
        this.aim[i] = this.glance()
        this.wait[i] = this.time + 1 + this.random() * 7
      } else if (!going) this.live(i)
    }
    for (let i = 0; i < this.count; i++) {
      const left = turnTo(this.heading[i], this.aim[i])
      this.heading[i] += this.still ? left : Math.sign(left) * Math.min(Math.abs(left), SPIN * STEP)
    }
  }

  /** Someone at their place, with nothing asked of them. */
  private live(i: number): void {
    if (i === this.watched) {
      this.aim[i] = 0
      this.rest(i, 'wave')
      return
    }
    if (this.time < this.wait[i] || this.still) return
    const other = this.partner[i]
    if (other >= 0) {
      // Whoever was listening has something to say to that, or they've said it all.
      this.partner[i] = this.partner[other] = -1
      if (this.random() < 0.65) return this.talk(other, i)
    } else if (this.random() < 0.35) {
      const near = this.nearest(i, TALKS)
      if (near >= 0) return this.talk(i, near)
    }
    const habits = this.habits[i] ?? []
    const from = habits.length && this.random() < 0.6 ? habits : RESTS
    const next = this.asking.has(i) && this.random() < 0.7 ? 'hold' : from[Math.floor(this.random() * from.length)]
    this.rest(i, next)
    // What they do is for somebody to see, so it's done facing us.
    if (next !== 'idle') this.aim[i] = this.glance() * 0.35
    else if (this.random() < 0.5) this.aim[i] = this.glance()
    this.wait[i] = this.time + (LASTS[next] ?? (from === habits ? 9 : 4) + this.random() * 10)
  }

  /** Somebody free to talk with, closer than this, or -1. */
  private nearest(i: number, within: number): number {
    let best = -1
    for (let other = 0; other < this.count; other++) {
      if (other === i || other === this.mine || other === this.watched || this.partner[other] >= 0 || onFoot(this.doing[other]) || this.asking.has(other)) continue
      const far = Math.hypot(this.x[other] - this.x[i], this.z[other] - this.z[i])
      if (far < within) [best, within] = [other, far]
    }
    return best
  }

  private talk(speaker: number, listener: number): void {
    this.partner[speaker] = listener
    this.partner[listener] = speaker
    this.towards(speaker, listener)
    this.towards(listener, speaker)
    this.rest(speaker, 'talk')
    this.rest(listener, 'listen')
    this.wait[speaker] = this.time + 2.5 + this.random() * 3.5
    this.wait[listener] = this.wait[speaker] + 1
  }

  private towards(i: number, other: number): void {
    const [dx, dz] = [this.x[other] - this.x[i], this.z[other] - this.z[i]]
    // Not all the way round: a little toward us, so faces stay in view.
    if (Math.hypot(dx, dz) > 0.05) this.aim[i] = headingOf(dx, dz) * 0.85
  }

  /** Have someone do something in a moment, facing someone else if there's someone to face. */
  cue(person: number, doing: Doing, after = 0, toward = -1): void {
    if (!this.still && person >= 0) this.cues.push({ person, doing, at: this.time + after, toward })
  }

  private act(): void {
    if (!this.cues.length) return
    const due = this.cues.filter(({ at }) => at <= this.time)
    if (!due.length) return
    this.cues = this.cues.filter(({ at }) => at > this.time)
    for (const { person, doing, toward } of due) {
      if (onFoot(this.doing[person]) && person !== this.mine) continue
      if (this.partner[person] >= 0) this.partner[this.partner[person]] = this.partner[person] = -1
      if (toward >= 0) this.towards(person, toward)
      this.doing[person] = doing
      this.began[person] = this.time
      this.wait[person] = this.time + (LASTS[doing] ?? 4)
    }
  }

  private walkMine(i: number): void {
    const { x, z, push } = this
    let [dx, dz] = [push.x, push.z]
    if (dx || dz) this.goal = null
    else if (this.goal) {
      ;[dx, dz] = [this.goal.x - x[i], this.goal.z - z[i]]
      if (Math.hypot(dx, dz) < 0.15) {
        this.goal = null
        ;[dx, dz] = [0, 0]
      }
    }
    const size = Math.hypot(dx, dz)
    if (!size) {
      const lasts = LASTS[this.doing[i]]
      if (onFoot(this.doing[i]) || (lasts && this.time > this.began[i] + lasts)) this.rest(i, 'idle')
      return
    }
    const speed = 5.2
    x[i] += (dx / size) * speed * STEP
    z[i] += (dz / size) * speed * STEP
    // The edge of the world is a round one.
    const out = Math.hypot(x[i], z[i])
    if (out > this.reach) [x[i], z[i]] = [(x[i] / out) * this.reach, (z[i] / out) * this.reach]
    this.walked[i] += speed * STEP
    this.face(i, dx, dz)
    this.rest(i, 'run')
  }

  /** What your own person does when you ask, and what the people near them make of it. */
  react(doing: Doing): void {
    const { mine } = this
    if (mine < 0) return
    if (this.still) return this.rest(mine, doing)
    this.cue(mine, doing)
    for (let i = 0; i < this.count; i++) {
      if (i === mine) continue
      const far = Math.hypot(this.x[i] - this.x[mine], this.z[i] - this.z[mine])
      if (far > HEARS || onFoot(this.doing[i])) continue
      // Nearer people notice sooner, and not everyone dances.
      const [chance, answer]: [number, Doing] = doing === 'dance' ? [0.6, 'dance'] : doing === 'point' ? [0.8, 'think'] : [0.85, doing]
      if (this.random() < chance) this.cue(i, answer, 0.35 + far * 0.12 + this.random() * 0.4, mine)
    }
  }

  /** Walk your own person up to someone, stopping short of them. */
  approach(person: number): void {
    const { mine, x, z } = this
    if (mine < 0 || person < 0 || person === mine) return
    const [dx, dz] = [x[mine] - x[person], z[mine] - z[person]]
    const far = Math.hypot(dx, dz) || 1
    if (far > 1.3) this.goal = { x: x[person] + (dx / far) * 1.1, z: z[person] + (dz / far) * 1.1 }
  }

  /** How many are still on their way. */
  walking(): number {
    let sum = 0
    for (let i = 0; i < this.count; i++) if (i !== this.mine && Math.hypot(this.tx[i] - this.x[i], this.tz[i] - this.z[i]) > 0.4) sum++
    return sum
  }
}
