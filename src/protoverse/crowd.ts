// The crowd: where everybody is, and what they're doing. It moves in fixed steps of a thirtieth of a
// second, whatever the screen does, so it's the same crowd everywhere and can be tested without one.
// Everyone walks to their place and steers round whoever is in the way. Most have no place for long:
// they wander, stop to look at a project, meet someone and walk on with them. And everyone lives a
// little: they work on what they're into, and it goes well or badly; they walk over to someone, talk
// and part with a high five; they show what they made to whoever is near.

import { seeded } from '../student/skyline.ts'
import { ROAM } from './groups.ts'
import { headingOf } from './space.ts'
import { LANDS, LEDGE, type Ledge, onLedge, RUNUP, turnedTo } from './vault.ts'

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
/** How far across a circle people talk. */
const CIRCLE = 5
/** How far someone walks to talk, how near they come, and how near a hand can meet another. */
const VISITS = 9
const BESIDE = 0.95
const REACHES = 1.35
/** How near your own person is when someone with a question calls them over, and when they run into someone. */
const CALLS = 5
const BUMPS = 0.95
/** How far from their place someone strolls, and how near the middle of something solid anyone comes. */
const STROLLS = 6
const WALL = 1.75
/** How fast anyone goes over a low wall at the least, in blocks a second, how near one they come otherwise, and how much they square up to it. */
const VAULTS = 4.2
const KERB = 0.2
const SQUARE = 0.5
/** How big a square of the ground the walls are looked up by, in blocks. */
const YARD = 4
/** How far a wanderer goes in one walk, in blocks, and how fast at an easy pace, in blocks a second. */
const [SHORT, LONG] = [5, 24]
const AMBLE = 1.75
/** What someone does in front of a project they've come to see. */
const SEES: readonly Doing[] = ['think', 'think', 'point', 'clap', 'idle', 'phone']
/** What people do when what they made is going well. */
const GLAD: readonly Doing[] = ['cheer', 'cheer', 'clap', 'dance', 'laugh']
/** Work that can go well or badly. */
const WORK = new Set<Doing>(['type', 'sketch', 'tinker', 'play'])
const onFoot = (doing: Doing) => doing === 'walk' || doing === 'run'

export { headingOf }
/** The short way round from one heading to another. */
export const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))

/** Someone on their way over a low wall: where from, which way and how far, and how far they've come, now and a step ago. */
interface Vault {
  x: number
  z: number
  dx: number
  dz: number
  far: number
  speed: number
  gone: number
  before: number
}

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
  /** How high your own person's feet are above the floor, in texels. High enough, and they're over a low wall without touching it. */
  high = 0
  still = false
  /** What each of them does with their hands, from what they're into. */
  habits: readonly (readonly Doing[])[] = []
  /** The ones holding up a sign, since they've asked for something. */
  asking = new Set<number>()
  /** Whether they stroll about and visit each other, which they don't while they spell a word. */
  roams = false
  /** People who are here themselves. They're put where they walk, and the crowd only makes room for them. */
  readonly guided = new Set<number>()
  /** What a wanderer might stop to look at, and the paths they mostly keep to. */
  sights: readonly { x: number; z: number; radius: number }[] = []
  /** How much is going on round what each person has gathered for, from 0 to 3. */
  heat: Uint8Array
  /** Which way each person looks at their place, into the circle they stand in. NaN for someone in none. */
  facing: Float32Array
  /** Where each wanders, four numbers a person as in `Plan.roam`: all 0 for someone with a place of their own. */
  roam: Float32Array

  /** What nobody walks through, by the square of ground it's on. */
  private readonly walls = new Map<number, { x: number; z: number; wall: number }[]>()
  /** What they vault over, by the same squares, and who's on the way over. */
  private readonly low = new Map<number, Ledge[]>()
  private readonly vaults = new Map<number, Vault>()
  /** Which way they'll look when they get there, or not a number for any. */
  private readonly sight: Float32Array
  private readonly pace: Float32Array
  /** When they next do something, once they're at their place. */
  private readonly wait: Float32Array
  /** When they set off. */
  private readonly leaves: Float32Array
  /** Who they're talking with, or -1. */
  private readonly partner: Int32Array
  /** Their own place, which is where they're headed unless they're visiting. */
  private readonly homeX: Float32Array
  private readonly homeZ: Float32Array
  /** 1 while they visit someone, 2 on the way home. */
  private readonly away: Uint8Array
  /** When each last called you over, and was last run into, so it isn't all the time. */
  private readonly called: Float32Array
  private readonly bumped: Float32Array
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
    ;[this.homeX, this.homeZ, this.called, this.bumped] = [floats(), floats(), floats().fill(-99), floats().fill(-99)]
    this.away = new Uint8Array(count)
    this.roam = new Float32Array(count * ROAM)
    this.facing = floats().fill(NaN)
    this.heat = new Uint8Array(count)
    this.sight = floats().fill(NaN)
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

  /** What nobody walks through: buildings and the billboard. `wall` is how near its middle anyone comes. */
  set solid(all: readonly { x: number; z: number; wall?: number }[]) {
    this.walls.clear()
    for (const { x, z, wall = WALL } of all) {
      for (let i = Math.floor((x - wall) / YARD); i <= Math.floor((x + wall) / YARD); i++) {
        for (let j = Math.floor((z - wall) / YARD); j <= Math.floor((z + wall) / YARD); j++) {
          const at = i * 4096 + j
          const here = this.walls.get(at)
          if (here) here.push({ x, z, wall })
          else this.walls.set(at, [{ x, z, wall }])
        }
      }
    }
  }

  /** What people vault over. */
  set ledges(all: readonly Ledge[]) {
    this.low.clear()
    this.vaults.clear()
    for (const ledge of all) {
      const [wide, deep] = turnedTo(ledge, 2, ledge.long / 2 + 1.5)
      for (let i = Math.floor((ledge.x - wide) / YARD); i <= Math.floor((ledge.x + wide) / YARD); i++) {
        for (let j = Math.floor((ledge.z - deep) / YARD); j <= Math.floor((ledge.z + deep) / YARD); j++) {
          const at = i * 4096 + j
          this.low.set(at, [...(this.low.get(at) ?? []), ledge])
        }
      }
    }
  }

  /** The low wall at a place, or within `more` of it. */
  ledgeAt = (x: number, z: number, more = 0): Ledge | undefined => this.low.get(Math.floor(x / YARD) * 4096 + Math.floor(z / YARD))?.find((ledge) => onLedge(ledge, x, z, more))

  /** How far over a low wall someone is, from 0 to 1, `between` the last step and this one. -1 for anyone who isn't on one. */
  vaulting(i: number, between = 1): number {
    const vault = this.vaults.get(i)
    if (vault) return Math.min(1, (vault.before + (vault.gone - vault.before) * between) / vault.far)
    if (!this.guided.has(i) || !onFoot(this.doing[i])) return -1
    // Someone who's here themselves is only ever where they say, so it goes by where that is.
    const ledge = this.ledgeAt(this.x[i], this.z[i], RUNUP)
    if (!ledge) return -1
    const [across, along] = turnedTo(ledge, this.x[i] - ledge.x, this.z[i] - ledge.z)
    const [sin, cos] = [Math.sin(this.heading[i]), Math.cos(this.heading[i])]
    const [over, past] = turnedTo(ledge, cos + sin, cos - sin)
    if (Math.abs(along) > ledge.long / 2 || Math.abs(over) < Math.abs(past) * SQUARE) return -1
    return (across * Math.sign(over) + 0.5 + RUNUP) / (1 + RUNUP * 2)
  }

  /** Someone has come to a low wall on the way `dx`, `dz` to where they're going: over it, or else no nearer. */
  private meet(i: number, dx: number, dz: number, speed: number): void {
    const { x, z, px, pz } = this
    const ledge = this.ledgeAt(x[i], z[i], RUNUP)
    // Whoever is up on one, or sails over it, is left alone.
    if (!ledge || onLedge(ledge, px[i], pz[i]) || (i === this.mine && this.high > LEDGE - 2)) return
    const [across, along] = turnedTo(ledge, x[i] - ledge.x, z[i] - ledge.z)
    const [over, past] = turnedTo(ledge, dx, dz)
    const [side, half] = [across < 0 ? -1 : 1, ledge.long / 2 + KERB]
    const beside = Math.abs(across) >= 0.5
    // Only for somewhere past it, and not when they'd come by its end.
    if (beside && over * side < -Math.abs(across) && Math.abs(over) > Math.abs(past) * SQUARE) {
      const lean = Math.max(-SQUARE, Math.min(SQUARE, past / Math.abs(over)))
      if (Math.abs(along + lean * Math.abs(across)) < half) {
        const far = Math.abs(across) + 0.5 + LANDS
        const [vx, vz] = turnedTo(ledge, -side * far, lean * far)
        this.vaults.set(i, { x: x[i], z: z[i], dx: vx, dz: vz, far: Math.hypot(vx, vz), speed: Math.max(speed, VAULTS), gone: 0, before: 0 })
        this.rest(i, 'run')
        this.face(i, vx, vz)
        return
      }
    }
    if (Math.abs(across) >= 0.5 + KERB || Math.abs(along) >= half) return
    // Along it, or round its end.
    const [wasAcross] = turnedTo(ledge, px[i] - ledge.x, pz[i] - ledge.z)
    const [ox, oz] = Math.abs(wasAcross) >= 0.5 ? turnedTo(ledge, side * (0.5 + KERB), along) : turnedTo(ledge, across + side * 0.05, (along < 0 ? -1 : 1) * half)
    ;[x[i], z[i]] = [ledge.x + ox, ledge.z + oz]
  }

  /** A step further over a low wall. Nothing turns them back halfway. False once they're down. */
  private vault(i: number): boolean {
    const vault = this.vaults.get(i)
    if (!vault) return false
    if (vault.gone >= vault.far) {
      this.vaults.delete(i)
      return false
    }
    vault.before = vault.gone
    vault.gone = Math.min(vault.far, vault.gone + vault.speed * STEP)
    const done = vault.gone / vault.far
    this.x[i] = vault.x + vault.dx * done
    this.z[i] = vault.z + vault.dz * done
    this.walked[i] += vault.gone - vault.before
    return true
  }

  private circled = (i: number) => !Number.isNaN(this.facing[i])
  /** How someone stands with nothing to look at. */
  private easy = (i: number) => (this.circled(i) && !this.away[i] ? this.facing[i] : this.glance())

  private wanders = (i: number) => this.roam[i * ROAM + 3] > 0

  /** The nearest open floor to somewhere, which may be in a wall. */
  private open(x: number, z: number): { x: number; z: number } {
    const shut = (px: number, pz: number) => this.walls.get(Math.floor(px / YARD) * 4096 + Math.floor(pz / YARD))?.some((one) => Math.hypot(px - one.x, pz - one.z) < one.wall + 0.1) || this.ledgeAt(px, pz, KERB + 0.15) !== undefined
    for (let step = 0; step < 60; step++) {
      const [turn, out] = [step * 2.4, 0.55 * Math.sqrt(step)]
      const to = { x: x + Math.cos(turn) * out, z: z + Math.sin(turn) * out }
      if (!shut(to.x, to.z)) return to
    }
    return { x, z }
  }

  /** Stand them there at once. */
  place(x: ArrayLike<number>, z: ArrayLike<number>): void {
    for (const to of [this.x, this.px, this.tx, this.homeX]) to.set(x)
    for (const to of [this.z, this.pz, this.tz, this.homeZ]) to.set(z)
    for (let i = 0; i < this.count; i++) {
      if (!this.wanders(i)) continue
      const at = this.open(x[i], z[i])
      this.x[i] = this.px[i] = this.tx[i] = this.homeX[i] = at.x
      this.z[i] = this.pz[i] = this.tz[i] = this.homeZ[i] = at.z
    }
    this.vaults.clear()
    this.speed.fill(0)
    this.sight.fill(NaN)
    this.away.fill(0)
    this.partner.fill(-1)
  }

  /** Send them there on foot. However far it is, everyone arrives within a few seconds of each other. */
  send(x: ArrayLike<number>, z: ArrayLike<number>): void {
    if (this.still) return this.place(x, z)
    this.cues = []
    this.sight.fill(NaN)
    this.partner.fill(-1)
    this.away.fill(0)
    for (let i = 0; i < this.count; i++) {
      if (i === this.mine) continue
      const to = this.wanders(i) ? this.open(x[i], z[i]) : { x: x[i], z: z[i] }
      this.tx[i] = this.homeX[i] = to.x
      this.tz[i] = this.homeZ[i] = to.z
      const far = Math.hypot(to.x - this.x[i], to.z - this.z[i])
      this.speed[i] = (2 + far / 6) * this.pace[i]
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

  /** Out of anything solid they've walked into, and a little to one side, so they go round it. */
  private clear(i: number): void {
    const near = this.walls.get(Math.floor(this.x[i] / YARD) * 4096 + Math.floor(this.z[i] / YARD))
    if (!near) return
    for (const { x, z, wall } of near) {
      const [dx, dz] = [this.x[i] - x, this.z[i] - z]
      const far = Math.hypot(dx, dz)
      if (far >= wall) continue
      const [ox, oz] = far > 0.001 ? [dx / far, dz / far] : [1, 0]
      this.x[i] = x + ox * wall - oz * 0.03
      this.z[i] = z + oz * wall + ox * 0.03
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
    this.notice()
    for (let i = 0; i < this.count; i++) {
      if (i === this.mine) {
        this.walkMine(i)
        continue
      }
      if (this.guided.has(i) || this.vault(i)) continue
      let dx = tx[i] - px[i]
      let dz = tz[i] - pz[i]
      const left = Math.hypot(dx, dz)
      const going = left > (left < NEAR * 2 && this.taken(tx[i], tz[i]) ? NEAR * 1.3 : 0.12) && this.time > this.leaves[i] && i !== this.watched && this.doing[i] !== 'highfive'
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
            const hard = ((NEAR - gap) / NEAR) * (other === this.mine || this.guided.has(other) ? 9 : 5)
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
      this.clear(i)
      this.meet(i, going ? tx[i] - px[i] : 0, going ? tz[i] - pz[i] : 0, speed)
      if (this.vaults.has(i)) continue
      const moved = Math.hypot(dx, dz)
      this.walked[i] += moved * STEP
      if (going && moved > 0.5) {
        this.rest(i, speed > RUNS ? 'run' : 'walk')
        // Where they mean to go, not every shove on the way.
        this.face(i, tx[i] - px[i], tz[i] - pz[i])
      } else if (!going && onFoot(this.doing[i]) && moved < 0.35) {
        this.rest(i, 'idle')
        const sight = this.sight[i]
        this.aim[i] = Number.isNaN(sight) ? this.easy(i) : sight
        this.wait[i] = this.time + (this.circled(i) ? 0.4 : 1) + this.random() * (this.wanders(i) ? 3 : 7)
        if (!Number.isNaN(sight)) {
          // They've come to see something, so they take it in.
          this.sight[i] = NaN
          const what = SEES[Math.floor(this.random() * SEES.length)]
          this.rest(i, what)
          this.wait[i] = this.time + (LASTS[what] ?? 3) + this.random() * 3
        }
        if (this.away[i] === 2) this.away[i] = 0
        else if (this.away[i] && this.partner[i] >= 0) this.talk(i, this.partner[i])
      } else if (!going) this.live(i)
    }
    for (let i = 0; i < this.count; i++) {
      if (this.guided.has(i)) continue
      const left = turnTo(this.heading[i], this.aim[i])
      this.heading[i] += this.still ? left : Math.sign(left) * Math.min(Math.abs(left), SPIN * STEP)
    }
  }

  /** You, or someone else who's here themselves, is standing just there. Whoever's place it is waits beside it. */
  private taken(x: number, z: number): boolean {
    const on = (i: number) => i >= 0 && Math.hypot(this.px[i] - x, this.pz[i] - z) < NEAR
    if (on(this.mine)) return true
    for (const i of this.guided) if (on(i)) return true
    return false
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
      // Still on their way over.
      if (onFoot(this.doing[other])) {
        this.wait[i] = this.time + 0.5
        return
      }
      // Whoever was listening has something to say to that, or they've said it all.
      this.partner[i] = this.partner[other] = -1
      if (this.random() < 0.65) return this.talk(other, i)
      return this.wanders(i) && this.wanders(other) && this.random() < 0.45 ? this.together(i, other) : this.part(i, other)
    }
    if (this.away[i]) return this.goHome(i)
    if (WORK.has(this.doing[i]) && this.random() < 0.4) return this.finish(i)
    if (this.circled(i) && !this.asking.has(i)) return this.chat(i)
    const mood = this.random()
    if (this.wanders(i) && !this.asking.has(i) && mood > 0.42) return this.wander(i)
    if (mood < 0.1 && this.visit(i)) return
    if (mood < 0.24 && this.stroll(i)) return
    if (mood < 0.45) {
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
    if (next === 'present') this.show(i)
  }

  /** Someone in a circle: they say something to one of the others, or stand and listen to whoever is talking. */
  private chat(i: number): void {
    const others = this.round(i, CIRCLE, 8).filter((other) => this.circled(other) && !this.away[other] && Math.abs(turnTo(headingOf(this.x[other] - this.x[i], this.z[other] - this.z[i]) * 0.85, this.facing[i])) < 1.7)
    const other = others[Math.floor(this.random() * others.length)]
    if (other !== undefined && this.random() < 0.8) return this.talk(i, other)
    // The more is going on, the more they show it, facing us.
    if (this.random() < this.heat[i] * 0.16) {
      const glad = GLAD[Math.floor(this.random() * GLAD.length)]
      this.rest(i, glad)
      this.aim[i] = this.glance() * 0.35
      this.wait[i] = this.time + LASTS[glad]!
      return
    }
    const next = this.random() < 0.75 ? 'listen' : this.random() < 0.5 ? 'laugh' : 'idle'
    this.rest(i, next)
    this.aim[i] = this.facing[i]
    this.wait[i] = this.time + (LASTS[next] ?? 1.5 + this.random() * 2.5)
  }

  /** Whatever they were working on works now, or really doesn't. */
  private finish(i: number): void {
    const well = this.random() < 0.55
    this.rest(i, well ? 'cheer' : 'facepalm')
    this.wait[i] = this.time + LASTS[well ? 'cheer' : 'facepalm']!
    this.aim[i] = this.glance() * 0.35
    if (well) for (const other of this.round(i, 2.2, 3)) this.cue(other, 'clap', 0.4 + this.random() * 0.4, i)
  }

  /** Show what they made to whoever is near, who watch and then clap. */
  private show(i: number): void {
    const audience = this.round(i, 2.6, 4)
    if (!audience.length) return
    const ends = 4 + this.random() * 3
    this.wait[i] = this.time + ends + 0.4
    for (const other of audience) {
      this.cue(other, 'listen', this.random() * 0.8, i)
      this.cue(other, 'clap', ends + this.random() * 0.3, i)
    }
  }

  /** Walk on to somewhere else: to see what a project is, or just over there. */
  private wander(i: number): void {
    const { roam } = this
    const [cx, cz, least, most] = [roam[i * ROAM], roam[i * ROAM + 1], roam[i * ROAM + 2], roam[i * ROAM + 3]]
    const [x, z] = [this.x[i], this.z[i]]
    const within = (to: { x: number; z: number }) => {
      const out = Math.hypot(to.x - cx, to.z - cz)
      const far = Math.hypot(to.x - x, to.z - z)
      return out >= least && out <= most && far > SHORT && far < LONG
    }
    const mood = this.random()
    this.away[i] = 0
    if (mood < 0.4) {
      const to = Array.from({ length: Math.min(6, this.sights.length) }, () => this.sights[Math.floor(this.random() * this.sights.length)]).find(within)
      if (to) {
        // Up to the people talking there, on our side of them, to hear what it's about.
        const turn = Math.PI * 0.25 + (this.random() - 0.5) * 3
        const out = to.radius + 0.5 + this.random() * 1.4
        this.go(i, to.x + Math.cos(turn) * out, to.z + Math.sin(turn) * out)
        this.sight[i] = headingOf(-Math.cos(turn), -Math.sin(turn))
        return
      }
    }
    for (let tries = 0; tries < 8; tries++) {
      const [turn, far] = [this.random() * Math.PI * 2, SHORT + this.random() * (LONG - SHORT) * 0.7]
      const to = { x: x + Math.cos(turn) * far, z: z + Math.sin(turn) * far }
      if (within(to)) return this.go(i, to.x, to.z)
    }
    // Somehow outside of where they walk: back into it.
    const turn = this.random() * Math.PI * 2
    this.go(i, cx + Math.cos(turn) * (least + most) * 0.5, cz + Math.sin(turn) * (least + most) * 0.5)
  }

  /** Set off for a new place of their own, at an easy pace. */
  private go(i: number, toX: number, toZ: number): void {
    const { x, z } = this.open(toX, toZ)
    this.sight[i] = NaN
    ;[this.homeX[i], this.homeZ[i]] = [x, z]
    this.head(i, x, z)
    this.speed[i] = AMBLE * this.pace[i]
  }

  /** Two who've been talking walk on side by side. */
  private together(i: number, other: number): void {
    this.wander(i)
    const [dx, dz] = [this.tx[i] - this.x[i], this.tz[i] - this.z[i]]
    const far = Math.hypot(dx, dz) || 1
    this.go(other, this.tx[i] - (dz / far) * 1.1, this.tz[i] + (dx / far) * 1.1)
    this.away[other] = 0
    this.speed[other] = this.speed[i]
  }

  /** Go for a short walk near their own place, and stand there a while before they come back. */
  private stroll(i: number): boolean {
    if (!this.roams || this.asking.has(i)) return false
    const [turn, far] = [this.random() * Math.PI * 2, 2 + this.random() * (STROLLS - 2)]
    this.head(i, this.homeX[i] + Math.cos(turn) * far, this.homeZ[i] + Math.sin(turn) * far)
    this.away[i] = 1
    return true
  }

  /** Walk over to someone. They wave on the way. */
  private visit(i: number): boolean {
    if (!this.roams || this.asking.has(i)) return false
    const near = this.round(i, VISITS, 8).filter((other) => !this.away[other])
    const other = near[Math.floor(this.random() * near.length)]
    if (other === undefined) return false
    const [dx, dz] = [this.x[i] - this.x[other], this.z[i] - this.z[other]]
    const far = Math.hypot(dx, dz)
    if (far <= BESIDE) return false
    this.head(i, this.x[other] + (dx / far) * BESIDE, this.z[other] + (dz / far) * BESIDE)
    this.away[i] = 1
    this.partner[i] = other
    this.partner[other] = i
    this.towards(other, i)
    this.rest(other, 'wave')
    this.wait[other] = this.time + LASTS.wave!
    return true
  }

  private goHome(i: number): void {
    if (this.wanders(i)) return this.wander(i)
    this.away[i] = 2
    this.head(i, this.homeX[i], this.homeZ[i])
  }

  private head(i: number, toX: number, toZ: number): void {
    // Nobody can stop in a low wall.
    const { x, z } = this.ledgeAt(toX, toZ, KERB + 0.15) ? this.open(toX, toZ) : { x: toX, z: toZ }
    ;[this.tx[i], this.tz[i]] = [x, z]
    this.speed[i] = 2.2 * this.pace[i]
    this.leaves[i] = this.time
    // At their place already, near enough.
    if (Math.hypot(x - this.x[i], z - this.z[i]) <= 0.12) {
      ;[this.away[i], this.wait[i]] = [0, this.time + 1]
      this.rest(i, 'idle')
    } else this.rest(i, 'walk')
  }

  /** How a talk ends. */
  private part(i: number, other: number): void {
    const near = Math.hypot(this.x[i] - this.x[other], this.z[i] - this.z[other]) < REACHES
    const how = this.random()
    const [mine, theirs]: [Doing, Doing] = near && how < 0.5 ? ['highfive', 'highfive'] : how < 0.7 ? ['laugh', 'laugh'] : how < 0.85 ? ['shrug', 'laugh'] : ['wave', 'wave']
    for (const [person, doing] of [[i, mine], [other, theirs]] as const) {
      this.doing[person] = doing
      this.began[person] = this.time
      this.wait[person] = this.time + LASTS[doing]!
    }
    if (mine === 'highfive') {
      // Square to each other, so the hands meet.
      const [dx, dz] = [this.x[other] - this.x[i], this.z[other] - this.z[i]]
      this.face(i, dx, dz)
      this.face(other, -dx, -dz)
    }
  }

  /** The nearest people free to join in, at most this many. */
  private round(i: number, within: number, most: number): number[] {
    const free: [number, number][] = []
    for (let other = 0; other < this.count; other++) {
      if (!this.free(other, i)) continue
      const far = Math.hypot(this.x[other] - this.x[i], this.z[other] - this.z[i])
      if (far < within) free.push([far, other])
    }
    return free.toSorted(([a], [b]) => a - b).slice(0, most).map(([, other]) => other)
  }

  private free = (other: number, than: number) => other !== than && other !== this.mine && !this.guided.has(other) && other !== this.watched && this.partner[other] < 0 && !onFoot(this.doing[other]) && this.doing[other] !== 'highfive' && !this.asking.has(other)

  /** What people make of your own person coming by. */
  private notice(): void {
    const { mine } = this
    if (mine < 0 || this.still) return
    const far = (i: number) => Math.hypot(this.x[i] - this.x[mine], this.z[i] - this.z[mine])
    // Someone who has asked for something would like you to come over.
    for (const i of this.asking) {
      if (i === mine || i === this.watched || this.guided.has(i) || onFoot(this.doing[i]) || this.time < this.called[i] + 14 || far(i) > CALLS) continue
      this.called[i] = this.time
      this.cue(i, 'beckon', 0, mine)
    }
    if (this.doing[mine] !== 'run') return
    for (let i = 0; i < this.count; i++) {
      if (i === mine || i === this.watched || this.guided.has(i) || onFoot(this.doing[i]) || this.time < this.bumped[i] + 6 || far(i) > BUMPS) continue
      this.bumped[i] = this.time
      this.cue(i, 'startle', 0, mine)
      this.cue(i, this.random() < 0.5 ? 'laugh' : 'shrug', LASTS.startle, mine)
    }
  }

  /** Somebody free to talk with, closer than this, or -1. */
  private nearest(i: number, within: number): number {
    let best = -1
    for (let other = 0; other < this.count; other++) {
      if (!this.free(other, i)) continue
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
      if (this.guided.has(person)) continue
      // Nobody is left with their hand in the air.
      if ((onFoot(this.doing[person]) || this.doing[person] === 'highfive') && person !== this.mine) continue
      if (this.partner[person] >= 0) this.partner[this.partner[person]] = this.partner[person] = -1
      if (toward >= 0) this.towards(person, toward)
      this.doing[person] = doing
      this.began[person] = this.time
      this.wait[person] = this.time + (LASTS[doing] ?? 4)
    }
  }

  private walkMine(i: number): void {
    if (this.vault(i)) return
    const { x, z, push } = this
    if (this.goal && this.ledgeAt(this.goal.x, this.goal.z, KERB + 0.15)) this.goal = this.open(this.goal.x, this.goal.z)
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
    this.clear(i)
    // The edge of the world is a round one.
    const out = Math.hypot(x[i], z[i])
    if (out > this.reach) [x[i], z[i]] = [(x[i] / out) * this.reach, (z[i] / out) * this.reach]
    this.walked[i] += speed * STEP
    this.face(i, dx, dz)
    this.rest(i, 'run')
    // With the keys there's no end to where they're going.
    const far = this.goal ? 1 : 99
    this.meet(i, dx * far, dz * far, speed)
  }

  /** What your own person does when you ask, and what the people near them make of it. */
  react(doing: Doing): void {
    const { mine } = this
    if (mine < 0) return
    if (this.still) return this.rest(mine, doing)
    this.cue(mine, doing)
    this.answer(mine, doing)
  }

  /** What the people near someone make of what they do. */
  answer(from: number, doing: Doing): void {
    for (let i = 0; i < this.count; i++) {
      if (i === from || i === this.mine || this.guided.has(i)) continue
      const far = Math.hypot(this.x[i] - this.x[from], this.z[i] - this.z[from])
      if (far > HEARS || onFoot(this.doing[i])) continue
      // Nearer people notice sooner, and not everyone dances.
      const [chance, answer]: [number, Doing] = doing === 'dance' ? [0.6, 'dance'] : doing === 'point' ? [0.8, 'think'] : [0.85, doing]
      if (this.random() < chance) this.cue(i, answer, 0.35 + far * 0.12 + this.random() * 0.4, from)
    }
  }

  /** Who jumps along when someone does: some of the people near them with nothing better to do, and how soon each. */
  jumpers(from: number): { person: number; after: number }[] {
    return this.round(from, HEARS, 12).flatMap((person) => (this.random() < 0.6 ? [{ person, after: 0.25 + this.random() * 0.6 }] : []))
  }

  /** Someone who's here themselves is at this place now. */
  guide(i: number, at: { x: number; z: number; heading: number; doing: Doing }): void {
    if (!this.guided.has(i)) {
      this.guided.add(i)
      this.vaults.delete(i)
      if (this.partner[i] >= 0) this.partner[this.partner[i]] = this.partner[i] = -1
      this.away[i] = 0
    }
    const moved = Math.hypot(at.x - this.x[i], at.z - this.z[i])
    // Put there from far off isn't walked.
    if (moved < 2) this.walked[i] += moved
    this.x[i] = this.px[i] = at.x
    this.z[i] = this.pz[i] = at.z
    this.heading[i] = this.pheading[i] = this.aim[i] = at.heading
    this.rest(i, at.doing)
  }

  /** They've gone, and the crowd has them back: they walk to their own place. */
  release(i: number): void {
    if (!this.guided.delete(i)) return
    this.rest(i, 'idle')
    if (!this.still) return this.goHome(i)
    // With less motion asked for they're simply there.
    this.x[i] = this.px[i] = this.tx[i] = this.homeX[i]
    this.z[i] = this.pz[i] = this.tz[i] = this.homeZ[i]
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
    for (let i = 0; i < this.count; i++) if (i !== this.mine && !this.away[i] && !this.guided.has(i) && Math.hypot(this.tx[i] - this.x[i], this.tz[i] - this.z[i]) > 0.4) sum++
    return sum
  }
}
