// Runs the Protoverse on a page: the clock, the camera, the keys and the pointer. It tells the page
// who's being looked at and whose bubbles are open, and moves those bubbles itself, since that
// happens on every frame.

import { reducedMotion } from '../lib/useInView'
import { seeded } from '../student/skyline'
import { anchorOf, REACTS, type Unsaid } from '../../shared/live'
import type { Look } from '../../shared/protoverse'
import { departuresOf, LONG, passengerAt, PASSENGERS, planeSolid, type Stand, standOf } from './boarding'
import { type Cast, type Made, talkOf } from './cast'
import { Crowd, type Doing, headingOf, STEP, turnTo } from './crowd'
import { CLIPS, type Clip, FACE_OF, FACES, SIT_LOOP, STRIDE } from './figure'
import { layFloor, OUT } from './floor'
import { type Group, hereOf, type Plan, plan, spell } from './groups'
import { dress, habitsOf } from './looks'
import { Live } from './live'
import { across, type Board, down, Ground } from './space'
import { LEDGE, vaultHeight } from './vault'
import { PERSON_SIZE, World } from './world'

/** Frames a second under which the world draws less, and over which it can draw more. */
const SLOW = 40
const QUICK = 55
/** How far down the page the bar along the top reaches, in CSS pixels. */
const BAR = 72
/** Lights that are always there, and the most there ever are: one more for each person watching. */
const LIGHTS = 5
const LIGHTS_MOST = 40
/** Pop-ups: three at once, or two on a page less wide than this in CSS pixels, how far apart they keep, and for how many seconds each is up. */
const CARDS = 3
const NARROW = 1200
const BETWEEN = 150
const CARD_SECONDS = 20
/** How large the biggest is, in CSS pixels, and how long one takes to go, in seconds. */
const CARD = { w: 220, h: 150 }
const GOES = 0.18
const ZOOMS = [1, 2, 3, 4, 5, 6] as const
/** The furthest out the page goes by itself. Past this is for whoever asks for it. */
const WIDEST = 2
/** How near the billboard's posts anyone comes, how near a circle's middle counts as pointing at it, and how far past a gathering's edge you're still beside it, in blocks. */
const AROUND = 1.35
const MIDDLE = 1
const NEARBY = 6

/** Those boarding the plane, who are nobody in particular: the world has them after everyone else. */
const BOARDING = Array.from({ length: PASSENGERS }, (_, i) => ({ id: 7_000_019 + i * 37, look: null }))

const KEYS: Record<string, readonly [number, number]> = {
  KeyW: [-1, -1], ArrowUp: [-1, -1], KeyS: [1, 1], ArrowDown: [1, 1],
  KeyA: [-1, 1], ArrowLeft: [-1, 1], KeyD: [1, -1], ArrowRight: [1, -1],
}

/** What the page is told about the other people who are here. People are the cast's own indexes. */
export interface LiveEvents {
  /** Who's here themselves, you not included. */
  onHere: (people: number[]) => void
  /** Yours come back too. */
  onSay: (said: { id: number; person: number; text: string }) => void
  onUnsaid: (why: Unsaid) => void
  /** Somebody opened a project or shut it. */
  onLooks: () => void
  /** Whether you can walk and talk with them now. */
  onReady: (ready: boolean) => void
}

export interface Events {
  /** The person under the pointer, or -1. */
  onLook: (person: number) => void
  /** People whose bubbles are open by themselves. */
  onChatter: (people: number[]) => void
  onOpen: (person: number) => void
  /** A gathering was chosen: which of the plan's groups, and whether it was an open spot. */
  onPatch: (group: number, spot: boolean) => void
  /** The gathering that's pointed at, or that you've walked up to, or -1. */
  onPoint?: (group: number) => void
  /** A project on the billboard was chosen, by its key. */
  onProject?: (key: string) => void
  /** People near the middle of the view, for the keyboard. */
  onNear: (people: number[]) => void
  onZoom: (step: number, steps: number) => void
  /** The groups as they've been laid out, in the order the other events number them. */
  onPlan?: (groups: readonly Group[]) => void
  /** The graphics card has taken the world away. */
  onLost?: () => void
}

/** How hard the world pulls on someone in the air, in texels a second each second, and how hard you jump. */
const PULL = 330
/** How long their knees bend when they come down, in seconds, and how tall they are, in texels. */
const LANDING = 0.14
const TALL = 40
/** How long it takes to go from one thing they do into the next, in seconds. */
const BLEND = 0.16
const JUMP = 128
/** How hard someone in the crowd jumps when you do. */
const HOP = 100
/** A step up this high or more, in texels, is hopped, up to the highest that can be. How long before it they take off, in seconds, and how far off at the least, in blocks. */
const [STEPS, HIGHEST] = [5, 16]
const TAKEOFF = 0.2
const CLOSE_BY = 0.35

export class Engine {
  readonly crowd: Crowd
  readonly ground = new Ground()
  readonly world: World
  current: Plan | null = null
  private readonly frame: HTMLElement
  private cast: Cast
  private readonly events: Events
  private readonly still = reducedMotion()
  private readonly random = seeded(99)
  private readonly down = new Set<string>()
  private readonly stop = new AbortController()
  private readonly heights: Float32Array
  /** How fast each is going up. The ground throws people when it rises under them. */
  private readonly rising: Float32Array
  private airborne = false
  /** How high each was when they began to vault, in texels, or not a number when they aren't. */
  private readonly vaulted: Float32Array
  /** Who's about to jump because someone near them did, and when. */
  private hops: { person: number; at: number }[] = []
  private readonly landed: Float32Array
  /** For going smoothly from one movement into another: what they're doing, since when, and the frame they left it at. */
  private readonly doing: Clip[]
  private readonly changed: Float32Array
  private readonly left: Float32Array
  private readonly shown: Float32Array
  /** What they do once they've spelled the word they open with. */
  private after: (() => void) | null = null
  private spelling = new Set<number>()
  private endsAt = Infinity
  private readonly pointers = new Map<number, HTMLElement>()
  private readonly bubbles = new Map<string, { element: HTMLElement; person: number }>()
  private readonly labels = new Map<number, HTMLElement>()
  /** What's on the billboard. */
  private face: HTMLElement | null = null
  /** That, the board over the plane, and the way in that lies over them both. */
  private readonly screens = new Map<'billboard' | 'departures' | 'gate', HTMLElement>()
  /** Where the plane for the next hackathon stands, if there's one. */
  private stand: Stand | null = null
  /** When each project last had sparks over it, by its key. */
  private readonly glad = new Map<string, number>()
  /** The other people here, once the world has opened, and which places on this field they can be beside. */
  private live: Live | null = null
  private here: number[] = []
  private anchors = new Map<number, number>()
  private names: number[] = []
  /** Whether they're set out over the whole field, and not one thing's own. */
  private spread = false
  private pointed = -1
  private chatter: { person: number; until: number }[] = []
  private nextChat = 1.5
  private nextNear = 0
  private pointer: { x: number; y: number } | null = null
  private overCard = false
  private drag: { x: number; y: number; moved: boolean } | null = null
  private looked = -1
  private held = -1
  private covered = 0
  /** Where the labels are this frame. */
  private written: { x: number; y: number }[] = []
  /** For the art stage (Stage.tsx): what each person does, in place of what the crowd would have them do. */
  staged: readonly { clip: Clip; heading: number; face?: string; frame?: number }[] | null = null
  private following = true
  /** Where the camera is going, when it isn't following anyone. */
  private aim = { x: 0, y: 0 }
  private last = 0
  /** When the pace is next looked at, when it last changed, and how long before more is tried, in milliseconds. */
  private paced = Infinity
  private eased = 0
  private patience = 10_000
  private spare = 0
  private request = 0
  private readonly watcher: ResizeObserver
  /** Milliseconds a frame takes to work out, evened out, and frames in the last second. For measuring. */
  readonly stats = { work: 0, fps: 0 }

  constructor(frame: HTMLElement, canvas: HTMLCanvasElement, cast: Cast, events: Events) {
    ;[this.frame, this.cast, this.events] = [frame, cast, events]
    const { people, mine } = cast
    this.crowd = new Crowd(people.length)
    this.crowd.mine = mine
    this.crowd.still = this.still
    this.ground.still = this.still
    this.crowd.habits = people.map(({ interests }) => habitsOf(interests))
    this.crowd.asking = new Set(people.flatMap(({ asking }, i) => (asking ? [i] : [])))
    this.heights = new Float32Array(people.length)
    this.rising = new Float32Array(people.length)
    this.landed = new Float32Array(people.length).fill(-1)
    this.vaulted = new Float32Array(people.length).fill(NaN)
    this.doing = people.map(() => 'idle')
    ;[this.changed, this.left, this.shown] = [new Float32Array(people.length).fill(-1), new Float32Array(people.length), new Float32Array(people.length)]
    const { kit, looks } = dress([...people, ...BOARDING])
    this.world = new World(canvas, this.ground, kit, looks)
    this.world.onLost = () => this.events.onLost?.()
    this.watcher = new ResizeObserver(() => this.world.fit())
    this.watcher.observe(frame)
    this.listen()
    this.request = requestAnimationFrame(this.tick)
    // Not while everything's still loading.
    this.paced = performance.now() + 6000
  }

  /** What's been said, liked or asked has changed. The people are the same ones in the same order. */
  update(cast: Cast): void {
    const before = new Map(this.cast.made.map((made) => [made.key, made.likes + talkOf(this.cast, made)]))
    // Something has just been upvoted or talked about: everyone there sees it.
    for (const made of cast.made) if (made.likes + talkOf(cast, made) > (before.get(made.key) ?? Infinity)) this.burst(made)
    this.cast = cast
    this.warm()
    this.crowd.asking = new Set(cast.people.flatMap(({ asking }, i) => (asking ? [i] : [])))
  }

  /** Sparks over a project's people, wherever they stand, and they cheer. Your own upvote does it at once, and not again when it's read back. */
  burst({ key, people }: Made): void {
    const { crowd, world, current } = this
    if (crowd.time < (this.glad.get(key) ?? -Infinity) + 10) return
    this.glad.set(key, crowd.time)
    const patch = current?.groups.find((group) => group.key === key)?.patch
    const [x, z] = patch ? [patch.x, patch.z] : [crowd.x[people[0]], crowd.z[people[0]]]
    world.burst(x, z, patch?.ink ?? 2)
    for (const person of people) crowd.cue(person, 'cheer', 0.5)
  }

  /** Light the gatherings up by how much is going on round each, and draw more people over to them. */
  private warm(): void {
    const { crowd, world, cast, current } = this
    if (!current) return
    const heats = new Map(cast.made.map(({ key, heat }) => [key, heat]))
    crowd.heat.fill(0)
    world.hot = []
    crowd.sights = current.groups.flatMap(({ key, patch, people, loose }) => {
      if (loose) return []
      const heat = heats.get(key) ?? 0
      for (const person of people) crowd.heat[person] = heat
      if (heat) world.hot.push({ x: patch.x, z: patch.z, radius: patch.radius, ink: patch.ink, heat })
      return Array.from({ length: 1 + heat * 2 }, () => patch)
    })
  }

  /** You've changed how you look. */
  dress(look: Look): void {
    const { cast } = this
    const { kit, looks } = dress([...cast.people.map((person, i) => (i === cast.mine ? { ...person, look } : person)), ...BOARDING])
    this.world.dress(kit, looks)
  }

  /** Walk over to someone, and have them notice. */
  approach(person: number, doing: Doing = 'wave'): void {
    const { crowd } = this
    if (crowd.mine < 0 || person < 0) return this.hold(person)
    this.held = -1
    crowd.approach(person)
    this.following = true
    crowd.cue(person, doing, 0.8, crowd.mine)
  }

  /** Several people turn to someone and do something, one after another. */
  hail(people: readonly number[], doing: Doing, toward = this.crowd.mine): void {
    for (const [order, person] of people.entries()) this.crowd.cue(person, doing, 0.4 + order * 0.09, toward)
  }

  /** How it opens: everyone holds up a card and they spell a word. A few seconds on, or as soon as anyone does anything, `after` sends them off. */
  open(word: string, after: () => void): void {
    const { crowd, ground, world } = this
    if (this.still) return after()
    const plan = spell(word, Array.from({ length: crowd.count }, (_, i) => i).filter((i) => i !== crowd.mine), crowd)
    this.current = plan
    this.spelling = plan.spelling
    this.after = after
    this.endsAt = 5.2
    ;[plan.x[Math.max(0, crowd.mine)], plan.z[Math.max(0, crowd.mine)]] = [8.5, 8.5]
    crowd.roams = false
    crowd.facing = plan.facing
    crowd.solid = []
    crowd.ledges = []
    world.hot = []
    world.raise(null)
    this.stand = null
    crowd.place(plan.x, plan.z)
    crowd.reach = plan.reach
    // The ones with cards face us, and the rest watch them.
    for (let i = 0; i < crowd.count; i++) crowd.aim[i] = crowd.heading[i] = plan.spelling.has(i) || i === crowd.mine ? 0 : headingOf(-plan.x[i], -plan.z[i])
    world.cards = true
    // On the word, and not on you, until it's done.
    this.following = false
    this.aim = { x: 0, y: -18 }
    // The ground comes up from under them, from the middle out.
    ground.floor = layFloor(world.reach = this.reachNow(), [])
    ground.raise([], 0.3)
    this.zoomToFit()
  }

  /** How far the field reaches, which only the number of people decides. */
  private reachNow = () => plan([], this.crowd).reach

  private begin(): void {
    const { after } = this
    this.cardsDown()
    // One stamp of the ground, and they're off.
    this.ground.ripple(0, 0, this.crowd.time, 11)
    after?.()
  }

  private cardsDown(): void {
    if (this.after) this.following = true
    this.after = null
    this.spelling = new Set()
    this.world.cards = false
  }

  /** Up you go. What you land on feels it. */
  jump(): void {
    const { crowd } = this
    if (crowd.mine < 0 || this.airborne || this.still || crowd.vaulting(crowd.mine) >= 0) return
    this.rising[crowd.mine] = JUMP
    this.airborne = true
    this.live?.react('jump')
    this.jumpAlong(crowd.mine)
  }

  /** Some of the people near someone who jumps do too. */
  private jumpAlong(from: number): void {
    const { crowd } = this
    for (const { person, after } of crowd.jumpers(from)) this.hops.push({ person, at: crowd.time + after })
  }

  /** Whoever's turn it is to jump along. */
  private hop(): void {
    if (!this.hops.length) return
    const { crowd, hops } = this
    this.hops = hops.filter(({ at }) => at > crowd.time)
    for (const { person, at } of hops) if (at <= crowd.time && crowd.vaulting(person) < 0) this.rising[person] = HOP
  }

  /** How hard someone has to jump for a step up that's just ahead of them, or 0 for nothing worth a jump. */
  private stepUp(i: number, x: number, z: number, floor: number, time: number): number {
    const { crowd, ground } = this
    if (crowd.doing[i] !== 'walk' && crowd.doing[i] !== 'run') return 0
    const [dx, dz] = [crowd.x[i] - crowd.px[i], crowd.z[i] - crowd.pz[i]]
    const moved = Math.hypot(dx, dz)
    if (moved < 0.01) return 0
    const ahead = Math.max(CLOSE_BY, (moved / STEP) * TAKEOFF) / moved
    const [ax, az] = [x + dx * ahead, z + dz * ahead]
    const rise = ground.heightAt(ax, az, time) - floor
    // A low wall is vaulted, not hopped.
    return rise < STEPS || rise > HIGHEST || crowd.ledgeAt(ax, az) ? 0 : Math.sqrt(2 * PULL * (rise + 3))
  }

  /** Meet whoever else is here. Without a connection nothing changes: the residents go on by themselves. */
  join(events: LiveEvents): void {
    const who = (id: number) => this.cast.at.get(id) ?? -1
    this.live?.close()
    this.live = new Live({
      whereIs: (by) => this.current?.groups[this.anchors.get(by) ?? -1]?.patch ?? null,
      onHere: (ids) => {
        this.here = ids.map(who).filter((i) => i >= 0 && i !== this.crowd.mine)
        for (const i of [...this.crowd.guided]) if (!this.here.includes(i)) this.crowd.release(i)
        events.onHere(this.here)
      },
      onReact: (id, doing) => {
        const i = who(id)
        if (i < 0 || this.still) return
        if (doing === 'jump') {
          this.rising[i] = JUMP
          this.jumpAlong(i)
        } else this.crowd.answer(i, doing)
      },
      onSay: (said) => {
        const person = who(said.person)
        if (person >= 0) events.onSay({ ...said, person })
      },
      onLook: () => events.onLooks(),
      onWatching: (count) => (this.world.lights = Math.min(LIGHTS_MOST, LIGHTS + count)),
      onUnsaid: events.onUnsaid,
      onReady: events.onReady,
    })
  }

  say = (text: string) => this.live?.say(text) ?? false

  /** The project you have open, as the forum knows it, and who else has it open. */
  lookTogether = (ids: readonly number[]) => this.live?.look(ids[0] ?? null)
  lookers = (ids: readonly number[]) => (this.live?.lookingAt(ids) ?? []).flatMap((id) => this.cast.at.get(id) ?? [])

  /** Put everyone who's here where they are, and say where you are. */
  private together(now: number): void {
    const { crowd, live, cast, current } = this
    if (!live || !current || this.after) return
    for (const i of this.here) {
      const at = live.at(cast.people[i].id, now)
      // Beside something this field doesn't have: they're at their own place here.
      if (at) crowd.guide(i, at)
      else crowd.release(i)
    }
    const { mine } = crowd
    if (mine < 0) return
    const [x, z] = [crowd.x[mine], crowd.z[mine]]
    let [beside, near] = [-1, Infinity]
    // Out on the open floor they're beside nothing.
    for (const [index, { patch, loose }] of current.groups.entries()) {
      const far = Math.hypot(patch.x - x, patch.z - z) - patch.radius
      if (!loose && far < Math.min(near, NEARBY)) [beside, near] = [index, far]
    }
    const middle = current.groups[beside]?.patch ?? { x: 0, z: 0 }
    live.move({ x: x - middle.x, z: z - middle.z, heading: crowd.heading[mine], doing: crowd.doing[mine], by: this.names[beside] ?? 0 }, now)
  }

  signpost = (group: number, element: HTMLElement | null) => {
    if (element) this.pointers.set(group, element)
    else this.pointers.delete(group)
  }

  /** Take the camera to a place. */
  visit(group: number): void {
    const patch = this.current?.groups[group]?.patch
    if (!patch) return
    this.following = false
    this.aim = { x: across(patch.x, patch.z), y: down(patch.x, patch.z, 24) }
  }

  /** Bring the crowd together another way. The first time, they're there already. */
  gather<G extends Group>(groups: readonly G[], nameOf: (group: G) => string = ({ key }) => key, spread = false): Plan<G> {
    const { crowd, ground, world } = this
    const first = !this.current
    this.cardsDown()
    const next = plan(groups, crowd, { spread })
    const { mine } = crowd
    // You start before the billboard, and once you're about, only the others move.
    const stays = !first && spread && this.spread
    const here = stays && mine >= 0 ? { x: crowd.x[mine], z: crowd.z[mine] } : hereOf(next.reach)
    if (mine >= 0) [next.x[mine], next.z[mine]] = [here.x, here.z]
    this.current = next
    this.spread = spread
    this.names = next.groups.map((group) => anchorOf(nameOf(group)))
    this.anchors = new Map(this.names.flatMap((name, index) => (next.groups[index].loose ? [] : [[name, index] as const])))
    this.live?.relaid()
    const stand = standOf(next.reach)
    const floor = layFloor(next.reach, [...next.groups.flatMap(({ patch, loose }) => (loose ? [] : [patch])), ...(this.cast.departure ? [{ x: stand.x + 5, z: stand.z + LONG / 2, radius: 17 }] : [])])
    ground.floor = floor
    ground.raise([], first ? -50 : crowd.time, undefined, next.spots)
    this.stand = next.billboard && this.cast.departure ? standOf(next.reach) : null
    world.raise(next.billboard, this.stand, this.cast.departure?.going ?? PASSENGERS)
    world.reach = next.reach
    crowd.reach = next.reach + OUT
    crowd.roams = true
    crowd.roam = next.roam
    // The buildings, and the billboard from end to end.
    const { x: bx, z: bz, long } = next.billboard ?? { x: 0, z: 0, long: 0 }
    crowd.solid = [...floor.solid, ...(this.stand ? planeSolid(this.stand) : []), ...Array.from({ length: Math.floor(long / 2) }, (_, i) => ({ x: bx - 0.5, z: bz - long / 2 + 1 + i * 2, wall: AROUND }))]
    crowd.ledges = floor.ledges
    crowd.facing = next.facing
    this.warm()
    if (first) {
      crowd.place(next.x, next.z)
      this.show(next, spread)
      ;[world.camera.x, world.camera.y] = [this.aim.x, this.aim.y]
      this.following = false
    } else {
      crowd.send(next.x, next.z)
      // Look at where they're gathering. For one thing alone you come along, and the camera is yours again once you move.
      const [{ patch, loose }] = next.groups
      if (!stays) {
        this.following = false
        this.show(next, spread)
      }
      if (spread && !stays && mine >= 0) crowd.goal = here
      if (!spread) crowd.goal = loose ? here : { x: patch.x + patch.radius * 0.75 + 0.6, z: patch.z + patch.radius * 0.75 + 0.6 }
    }
    this.chatter = []
    this.nextChat = crowd.time + (first ? 0.8 : 2)
    this.events.onChatter([])
    this.events.onPlan?.(next.groups)
    return next
  }

  /** Bring every place that isn't set back into view, as near as they all fit, but never so far off that nobody has a face. */
  private show({ groups, billboard, reach }: Plan, spread = false): void {
    const seen = groups.filter(({ loose }) => !loose)
    if (spread || !seen.length) {
      // The plane and the billboard at the left, and as much of the crowd as there's room for.
      this.zoom(Math.ceil(window.devicePixelRatio || 1))
      const { unit } = this.world
      const [w, h] = [this.frame.clientWidth / 2 / unit, this.frame.clientHeight / 2 / unit]
      const here = hereOf(reach)
      const [x, y] = [across(here.x, here.z), down(here.x, here.z)]
      this.aim = { x, y }
      if (billboard) {
        const furthest = this.stand ? departuresOf(this.stand) : billboard
        const [left, top] = [across(furthest.x, furthest.z + furthest.long / 2), down(billboard.x, -billboard.long / 2, billboard.height + billboard.tall)]
        this.aim = { x: Math.min(left + w - 40 / unit, x + w * 0.75), y: Math.max(y - h * 0.6, Math.min(y, top + h - (BAR + 8) / unit)) }
      }
      return
    }
    const edge = (side: 1 | -1, of: (patch: Plan['groups'][number]['patch']) => number) => Math.max(...seen.map(({ patch }) => side * of(patch)))
    const [right, left] = ([1, -1] as const).map((side) => edge(side, ({ x, z, radius }) => across(x, z) + side * radius * 11.3) * side)
    const bottom = edge(1, ({ x, z, radius }) => down(x, z) + radius * 5.7)
    const top = Math.min(-edge(-1, ({ x, z, radius, height }) => down(x, z, height) - radius * 5.7 - TALL))
    const dots = window.devicePixelRatio || 1
    const [w, h] = [(this.frame.clientWidth - this.covered - 40) * dots, (this.frame.clientHeight - 150) * dots]
    // A few places all fit. A page full of them may run a little over its edges.
    const spill = seen.length > 20 ? 1.8 : seen.length > 8 ? 1.4 : 1.1
    const fits = ZOOMS.findLast((zoom) => zoom <= 4 * Math.ceil(dots) && (right - left) * zoom < w * spill && (bottom - top) * zoom < h * spill) ?? 1
    this.zoom(Math.max(WIDEST * Math.ceil(dots), fits))
    this.aim = { x: (left + right) / 2, y: (top + bottom) / 2 }
  }

  private zoomToFit(): void {
    const { world } = this
    const dots = window.devicePixelRatio || 1
    const { clientWidth, clientHeight } = this.frame
    const fits = ZOOMS.findLast((zoom) => (world.reach * 22.6 * zoom) / dots < clientWidth * 1.3 && (world.reach * 11.3 * zoom) / dots < clientHeight * 1.3)
    this.zoom(fits ?? 1)
    ;[world.camera.x, world.camera.y] = [this.aim.x, this.aim.y]
  }

  /** In or out by one, keeping what's under the pointer where it is. */
  zoomBy(by: number, at = { x: 0, y: 0 }): void {
    const { world } = this
    const before = world.unit
    this.zoom(world.scale + by)
    const shift = 1 / before - 1 / world.unit
    world.camera.x += at.x * shift
    world.camera.y += at.y * shift
    this.aim = { x: world.camera.x - this.covered / 2 / world.unit, y: world.camera.y }
  }

  private zoom(to: number): void {
    this.world.scale = Math.min(ZOOMS.length, Math.max(1, to))
    this.world.fit()
    this.events.onZoom(this.world.scale, ZOOMS.length)
  }

  /** Look at one person, from the keyboard or the panel, until told otherwise. */
  hold(person: number): void {
    this.held = person
    if (person < 0) return
    this.following = false
    this.aim = this.over(person)
  }

  react = (doing: Doing) => {
    this.crowd.react(doing)
    const shared = REACTS.find((one) => one === doing)
    if (shared) this.live?.react(shared)
  }

  /** Something covers this much of the page's right side, in CSS pixels, so the middle is the middle of the rest. */
  beside(width: number): void {
    if (width === this.covered) return
    this.covered = width
    if (this.current && !this.following && !this.after && this.held < 0) this.show(this.current, this.spread)
  }

  private over = (person: number) => ({ x: across(this.crowd.x[person], this.crowd.z[person]), y: down(this.crowd.x[person], this.crowd.z[person], this.heights[person]) - 14 })

  /** A bubble's element, to be kept over someone's head. */
  bubble = (key: string, person: number, element: HTMLElement | null) => {
    if (element) this.bubbles.set(key, { element, person })
    else this.bubbles.delete(key)
  }

  /** What's on the billboard, or on the board over the plane, or the way in to that. */
  screen = (which: 'billboard' | 'departures' | 'gate', element: HTMLElement | null) => {
    if (element) this.screens.set(which, element)
    else this.screens.delete(which)
    if (which === 'billboard') this.face = element
  }

  label = (group: number, element: HTMLElement | null) => {
    if (element) this.labels.set(group, element)
    else this.labels.delete(group)
  }

  close(): void {
    cancelAnimationFrame(this.request)
    this.stop.abort()
    this.watcher.disconnect()
    this.live?.close()
    this.world.close()
  }

  private listen(): void {
    const { signal } = this.stop
    const { frame } = this
    const typing = (event: Event) => event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable], [role="dialog"]')
    const middle = (event: MouseEvent) => {
      const box = frame.getBoundingClientRect()
      return { x: event.clientX - box.left - box.width / 2, y: event.clientY - box.top - box.height / 2 }
    }
    window.addEventListener('keydown', (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey || typing(event)) return
      if (KEYS[event.code] || event.code === 'Space') this.endsAt = 0
      if (event.code === 'Space' && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault()
        if (!event.repeat) this.jump()
      } else if (KEYS[event.code]) {
        this.down.add(event.code)
        event.preventDefault()
      } else if (event.key === '+' || event.key === '=') this.zoomBy(1)
      else if (event.key === '-') this.zoomBy(-1)
    }, { signal })
    window.addEventListener('keyup', (event) => this.down.delete(event.code), { signal })
    // A button pressed with the mouse gives the keys back, or Space would press it again and not jump.
    window.addEventListener('click', (event) => {
      if (event.detail > 0 && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur()
    }, { signal })
    // A key let go in another window is never heard of.
    window.addEventListener('blur', () => this.down.clear(), { signal })
    document.addEventListener('visibilitychange', () => {
      cancelAnimationFrame(this.request)
      this.last = 0
      if (!document.hidden) this.request = requestAnimationFrame(this.tick)
    }, { signal })
    // A card takes the pointer for itself, or whoever stands under it would be looked at.
    const onCard = (event: Event) => event.target instanceof Element && event.target.closest('[data-card]') !== null
    frame.addEventListener('pointerdown', (event) => {
      if (event.button || onCard(event)) return
      frame.setPointerCapture(event.pointerId)
      this.endsAt = 0
      this.drag = { ...middle(event), moved: false }
    }, { signal })
    frame.addEventListener('pointermove', (event) => {
      const at = middle(event)
      this.overCard = !this.drag && onCard(event)
      this.pointer = this.overCard ? null : at
      if (!this.drag) return
      const [dx, dy] = [at.x - this.drag.x, at.y - this.drag.y]
      if (!this.drag.moved && Math.hypot(dx, dy) < 5) return
      this.following = false
      this.world.camera.x -= dx / this.world.unit
      this.world.camera.y -= dy / this.world.unit
      this.aim = { x: this.world.camera.x - this.covered / 2 / this.world.unit, y: this.world.camera.y }
      this.drag = { ...at, moved: true }
    }, { signal })
    frame.addEventListener('pointerup', (event) => {
      if (!this.drag) return
      const dragged = this.drag.moved
      this.drag = null
      if (dragged || event.button) return
      const at = middle(event)
      const person = this.at(at)
      const patch = person < 0 ? this.patchAt(at) : null
      const project = person < 0 && !patch ? this.advertised(at) : null
      if (person >= 0) this.events.onOpen(person)
      else if (project) this.events.onProject?.(project)
      else if (patch) this.events.onPatch(patch.group, patch.spot)
      else if (this.crowd.mine >= 0) {
        const flat = this.world.under(at.x, at.y)
        // The ground may stand higher than the sea there, which moves the spot a little.
        this.crowd.goal = this.world.under(at.x, at.y, this.ground.heightAt(flat.x, flat.z, this.crowd.time))
        this.following = true
      }
    }, { signal })
    frame.addEventListener('pointercancel', () => (this.drag = null), { signal })
    frame.addEventListener('pointerleave', () => {
      this.pointer = null
      this.overCard = false
    }, { signal })
    let turned = 0
    frame.addEventListener('wheel', (event) => {
      event.preventDefault()
      turned += event.deltaY * (event.deltaMode ? 30 : 1)
      if (Math.abs(turned) < 60) return
      this.zoomBy(turned < 0 ? 1 : -1, middle(event))
      turned = 0
    }, { signal, passive: false })
  }

  /** Who's at a point on the page, the nearest to us when several are, or -1. */
  private at(point: { x: number; y: number }): number {
    const { crowd, world, heights } = this
    const x = point.x / world.unit + world.camera.x
    const y = point.y / world.unit + world.camera.y
    let best = -1
    let nearest = -Infinity
    // Zoomed out they're small, so a near miss counts.
    const slack = Math.max(0, 6 / world.unit - 2)
    for (let i = 0; i < crowd.count; i++) {
      if (i === crowd.mine) continue
      const right = x - across(crowd.x[i], crowd.z[i])
      const above = down(crowd.x[i], crowd.z[i], heights[i]) - y
      if (Math.abs(right) > 8 + slack || above < -2 - slack || above > TALL + slack) continue
      const near = crowd.x[i] + crowd.z[i]
      if (near > nearest) [best, nearest] = [i, near]
    }
    return best
  }

  /** The project on the billboard at a point on the page, by its key: one of those listed, or else the one it's showing. */
  private advertised(point: { x: number; y: number }): string | null {
    const { world, current, face } = this
    const board = current?.billboard
    if (!board || !face) return null
    const x = point.x / world.unit + world.camera.x - across(board.x, board.z + board.long / 2)
    const y = point.y / world.unit + world.camera.y - down(board.x, board.z + board.long / 2, board.height + board.tall) + x / 2
    if (x < 0 || y < 0 || x > board.long * 8 || y > board.tall) return null
    const listed = [...face.querySelectorAll<HTMLElement>('li[data-made]')].find((one) => x >= one.offsetLeft && y >= one.offsetTop && x < one.offsetLeft + one.offsetWidth && y < one.offsetTop + one.offsetHeight)
    return (listed ?? face.querySelector<HTMLElement>('[data-made]'))?.dataset.made ?? null
  }

  /** Which gathering is at a point on the page (the middle of its circle), and whether it's one of its open spots. Null for the open floor, which is for walking on. */
  private patchAt(point: { x: number; y: number }): { group: number; spot: boolean } | null {
    const { current, world, ground, crowd } = this
    if (!current) return null
    const flat = world.under(point.x, point.y)
    const { x, z } = world.under(point.x, point.y, ground.heightAt(flat.x, flat.z, crowd.time))
    const spot = current.spots.find((place) => Math.abs(place.x - x) < 0.9 && Math.abs(place.z - z) < 0.9)
    if (spot) return { group: spot.group, spot: true }
    const group = current.groups.findIndex(({ patch, loose }) => !loose && Math.hypot(patch.x - x, patch.z - z) < MIDDLE)
    return group < 0 ? null : { group, spot: false }
  }

  /** The gathering your own person has walked up to, or -1. */
  private stoodOn(): number {
    const { crowd, current } = this
    if (crowd.mine < 0 || !current) return -1
    return current.groups.findIndex(({ patch, loose }) => !loose && Math.hypot(patch.x - crowd.x[crowd.mine], patch.z - crowd.z[crowd.mine]) < patch.radius + 1)
  }

  private readonly tick = (now: number) => {
    this.request = requestAnimationFrame(this.tick)
    // A tab that was away doesn't catch up on everything it missed.
    const since = this.last ? Math.min(0.1, (now - this.last) / 1000) : 1 / 60
    this.last = now
    const began = performance.now()
    const { crowd, world } = this

    let [x, z] = [0, 0]
    for (const key of this.down) [x, z] = [x + KEYS[key][0], z + KEYS[key][1]]
    // Up the screen is half as many texels as across it, so walking up covers more ground to look as quick.
    crowd.push = { x, z }
    if (x || z) {
      this.following = crowd.mine >= 0
      if (!this.following) {
        this.aim.x += across(x, z) * since * 26
        this.aim.y += down(x, z) * since * 26
      }
    }
    this.looked = this.pointer && !this.drag?.moved ? this.at(this.pointer) : -1
    const watched = this.looked >= 0 ? this.looked : this.held
    if (watched !== crowd.watched) crowd.watched = watched
    this.events.onLook(watched)
    const over = this.pointer && !this.drag?.moved && this.looked < 0 ? this.patchAt(this.pointer) : null
    const pointed = this.overCard ? this.pointed : (over?.group ?? this.stoodOn())
    if (pointed !== this.pointed) this.events.onPoint?.((this.pointed = pointed))
    this.frame.style.cursor = this.drag?.moved ? 'grabbing' : this.looked >= 0 || over || (this.pointer && this.advertised(this.pointer)) ? 'pointer' : 'default'

    if (this.after && crowd.time > this.endsAt) this.begin()
    for (this.spare += since; this.spare >= STEP; this.spare -= STEP) crowd.step()
    this.together(now)
    const between = this.spare / STEP
    const time = crowd.time + this.spare
    this.fill(between, time, since)

    if (this.following && crowd.mine >= 0) this.aim = this.over(crowd.mine)
    const ease = this.still ? 1 : 1 - Math.exp(-since * 7)
    world.camera.x += (this.aim.x + (this.drag ? 0 : this.covered / 2 / world.unit) - world.camera.x) * ease
    world.camera.y += (this.aim.y - world.camera.y) * ease
    world.draw(time)
    this.hang(between)
    this.point()
    this.slant()
    this.chat()
    const { stats } = this
    stats.work += (performance.now() - began - stats.work) * 0.05
    stats.fps += (1 / since - stats.fps) * 0.05
    this.pace(now)
  }

  /** When the computer can't keep up, leave out what's missed least, and put it back once there's plenty to spare. */
  private pace(now: number): void {
    if (now < this.paced) return
    const { world, stats } = this
    this.paced = now + 3000
    if (stats.fps < SLOW && world.ease < 2) {
      world.ease++
      // It was too much a moment ago, so it's longer each time before that's tried again.
      this.patience = Math.min(this.patience * 2, 600_000)
      this.eased = now
    } else if (stats.fps > QUICK && world.ease > 0 && now - this.eased > this.patience) {
      world.ease--
      this.eased = now
    }
  }

  /** This frame's numbers for everyone and every tile. */
  private fill(between: number, time: number, since: number): void {
    const { crowd, ground, world, heights, current } = this
    const { people } = world
    this.hop()
    for (let i = 0; i < crowd.count; i++) {
      const x = crowd.px[i] + (crowd.x[i] - crowd.px[i]) * between
      const z = crowd.pz[i] + (crowd.z[i] - crowd.pz[i]) * between
      const floor = ground.heightAt(x, z, time)
      const over = this.still ? -1 : crowd.vaulting(i, between)
      if (over < 0 && !Number.isNaN(this.vaulted[i])) {
        this.vaulted[i] = NaN
        this.landed[i] = time
      }
      if (this.still) heights[i] = floor
      else if (over >= 0) {
        const foot = floor - (crowd.ledgeAt(x, z) ? LEDGE : 0)
        if (Number.isNaN(this.vaulted[i])) this.vaulted[i] = Math.max(0, heights[i] - foot)
        heights[i] = Math.max(floor, foot + vaultHeight(over, this.vaulted[i]))
        this.rising[i] = 0
        if (i === crowd.mine) this.airborne = false
      } else {
        if (heights[i] <= floor + 0.5 && this.rising[i] < STEPS) this.rising[i] = Math.max(this.rising[i], this.stepUp(i, x, z, floor, time))
        this.rising[i] -= PULL * since
        heights[i] += this.rising[i] * since
        if (heights[i] <= floor) {
          // The ground pushes back, which on a step up or a passing ripple throws them a little.
          const push = Math.min(105, (floor - heights[i]) * 9)
          // However gently they land, they've landed, and can jump again.
          if (i === crowd.mine && this.airborne && this.rising[i] < 0) {
            if (this.rising[i] < -60) ground.ripple(x, z, time, 9)
            this.airborne = false
          }
          if (this.rising[i] < -45) this.landed[i] = time
          this.rising[i] = push > 9 ? push : 0
          heights[i] = floor
        }
      }
      if (i === crowd.mine) crowd.high = heights[i] - floor
      const [from, to, between_] = this.frames(i, heights[i] - floor, time, over)
      const at = i * PERSON_SIZE
      people[at] = x
      people[at + 1] = z
      people[at + 2] = heights[i]
      people[at + 3] = from
      people[at + 4] = to
      people[at + 5] = between_
      people[at + 6] = crowd.pheading[i] + turnTo(crowd.pheading[i], crowd.heading[i]) * between
      const staged = this.staged?.[i]
      if (staged) people[at + 6] = staged.heading
      const face = staged?.face ?? (i === crowd.watched ? 'happy' : (FACE_OF[this.doing[i]] ?? 'calm'))
      people[at + 7] = (current?.groups[current.of[i]]?.dim ? 1 : 0) + 2 * Math.max(0, (FACES as readonly string[]).indexOf(face))
    }
    world.marked = [crowd.watched, crowd.mine]
    this.board(time)
  }

  /** And for those boarding the plane. With nobody going there's nobody there. */
  private board(time: number): void {
    const { crowd, stand, world: { people } } = this
    const none = !stand || this.cast.departure?.going === 0
    for (let which = 0; which < PASSENGERS; which++) {
      const one = none ? null : passengerAt(which, this.still ? 1.6 : time, stand)
      const at = (crowd.count + which) * PERSON_SIZE
      // Out of sight, under the ground.
      if (!one) {
        people[at + 2] = -900
        continue
      }
      const clip = one.walking ? 'walk' : which % 4 === 0 ? 'phone' : which % 4 === 2 ? 'talk' : 'idle'
      const { start, frames, fps } = CLIPS[clip]
      const frame = this.still ? 0 : (one.walking ? (one.walked / STRIDE.walk) * frames : time * fps + which * 5) % frames
      people.set([one.x, one.z, one.height, start + Math.floor(frame), start + ((Math.floor(frame) + 1) % frames), frame % 1, one.heading, 0], at)
    }
  }

  /** What someone is doing right now, and how many frames into it they are. */
  private pose(i: number, up: number, time: number, over: number): readonly [Clip, number] {
    const { crowd } = this
    const staged = this.staged?.[i]
    if (staged) return [staged.clip, staged.frame ?? time * CLIPS[staged.clip].fps]
    if (this.still) return [this.spelling.has(i) ? 'hold' : 'idle', 0]
    // Over a low wall it's how far across they are.
    if (over >= 0) return ['vault', over * (CLIPS.vault.frames - 1)]
    // In the air it's how fast they're rising that says which part of the jump it is.
    if (up > 5) return ['jump', Math.min(3, Math.max(1, 2 - this.rising[i] / 75))]
    const doing = this.spelling.has(i) ? 'hold' : crowd.doing[i]
    // Legs go by how far they've come and not by the clock, so feet don't slide.
    if (doing === 'walk' || doing === 'run') return [doing, (crowd.walked[i] / STRIDE[doing]) * CLIPS[doing].frames]
    if (time - this.landed[i] < LANDING) return ['jump', 4]
    return [doing, Math.max(0, time - crowd.began[i]) * CLIPS[doing].fps]
  }

  /** The two frames someone is between and how far, going smoothly from the last thing they did into this one. */
  private frames(i: number, up: number, time: number, over: number): readonly [number, number, number] {
    const [doing, at] = this.pose(i, up, time, over)
    if (doing !== this.doing[i]) {
      this.doing[i] = doing
      this.changed[i] = time
      this.left[i] = this.shown[i]
    }
    const { start, frames, loop } = CLIPS[doing]
    const first = doing === 'sit' ? SIT_LOOP : 0
    const frame = (index: number) => start + (index < frames ? index : loop ? first + ((index - first) % (frames - first)) : frames - 1)
    const [low, high] = [frame(Math.floor(at)), frame(Math.floor(at) + (at % 1 ? 1 : 0))]
    this.shown[i] = at % 1 < 0.5 ? low : high
    const since = (time - this.changed[i]) / BLEND
    if (since < 1 && !this.still) return [this.left[i], this.shown[i], since * since * (3 - 2 * since)]
    return [low, high, at % 1]
  }

  /** Put the bubbles and labels where the people and places are. */
  private hang(between: number): void {
    const { crowd, world, heights, current } = this
    // Nothing over a head slides under the bar along the top: it goes, except for whoever you're looking at, whose bubble waits below it.
    const top = BAR - this.frame.clientHeight / 2
    for (const { element, person } of this.bubbles.values()) {
      const x = crowd.px[person] + (crowd.x[person] - crowd.px[person]) * between
      const z = crowd.pz[person] + (crowd.z[person] - crowd.pz[person]) * between
      const at = world.shown(x, z, heights[person] + TALL + 3)
      const lowest = top + element.offsetHeight
      if (person === crowd.watched) at.y = Math.max(at.y, lowest)
      element.toggleAttribute('data-under', at.y < lowest)
      element.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px) translate(-50%, -100%)`
    }
    this.written = []
    for (const [index, element] of this.labels) {
      const group = current?.groups[index]
      if (!group) continue
      const { patch } = group
      const at = world.shown(patch.x - patch.radius * 0.6, patch.z - patch.radius * 0.6, patch.height + TALL + 12)
      element.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px) translate(-50%, -100%)`
      element.toggleAttribute('data-under', at.y < top + 26)
      this.written.push({ x: at.x, y: at.y + 40 })
    }
  }

  /** Keep what's on the billboard and over the plane in its place: sheared up to the right as the world is seen, behind the hole that's left for it. */
  private slant(): void {
    const { world, current, frame, stand } = this
    const { unit } = world
    const departures = stand && departuresOf(stand)
    // From the foot of the plane to the top of its board, as wide as the board.
    const gate = departures && { ...departures, height: 0, tall: departures.height + departures.tall }
    const places: Record<string, Board | null | undefined> = { billboard: current?.billboard, departures, gate }
    for (const [which, element] of this.screens) {
      const board = places[which]
      const at = board && world.shown(board.x, board.z + board.long / 2, board.height + board.tall)
      const [wide, high] = board ? [board.long * 8, board.tall] : [0, 0]
      const seen = at && at.x < frame.clientWidth / 2 && at.x + wide * unit > -frame.clientWidth / 2 && at.y - (wide / 2) * unit < frame.clientHeight / 2 && at.y + high * unit > -frame.clientHeight / 2
      element.style.visibility = seen ? 'visible' : 'hidden'
      if (!seen) continue
      element.style.width = `${wide}px`
      element.style.height = `${high}px`
      element.style.transform = `matrix(${unit}, ${-unit / 2}, 0, ${unit}, ${at.x}, ${at.y})`
    }
  }

  /** At the edge of the page, point the way to places past it. */
  private point(): void {
    const { world, current } = this
    const [w, h] = [this.frame.clientWidth / 2 - 28, this.frame.clientHeight / 2 - 28]
    for (const [index, element] of this.pointers) {
      const patch = current?.groups[index]?.patch
      if (!patch) continue
      const { x, y } = world.shown(patch.x, patch.z, patch.height + 20)
      const out = Math.max(Math.abs(x) / w, Math.abs(y) / h)
      element.toggleAttribute('data-out', out > 1.08)
      if (out <= 1.08) continue
      // Clear of the bars along the top and bottom.
      const px = x / out
      // Whoever can talk has the box for it over the keys, at the left.
      const py = Math.max(-h + 72, Math.min(h - (this.crowd.mine >= 0 && px < -w + 480 ? 124 : 64), y / out))
      element.style.setProperty('--turn', `${Math.atan2(y, x)}rad`)
      element.style.transform = `translate(${Math.round(px)}px, ${Math.round(py)}px) translate(${px > w * 0.6 ? '-100%' : px < -w * 0.6 ? '0' : '-50%'}, -50%)`
    }
  }

  /**
   * Whose pop-up comes next, or -1: somebody in view and standing still who has made something,
   * clear of the others that are up. What's gaining, and what more people have upvoted, comes round more often, and
   * nothing is up twice at once.
   */
  private nextUp(open: readonly number[], place: (person: number) => { x: number; y: number }): number {
    const { crowd, cast, world, current } = this
    const [w, h] = [this.frame.clientWidth / 2, this.frame.clientHeight / 2]
    const projectOf = (person: number) => cast.people[person].making[0] ?? -1
    const up = new Set(open.map(projectOf))
    if (this.pointed >= 0) for (const person of current?.groups[this.pointed]?.people ?? []) up.add(projectOf(person))
    const taken = [...open, ...(crowd.watched >= 0 ? [crowd.watched] : [])].map(place)
    const you = crowd.mine >= 0 ? place(crowd.mine) : null
    const board = current?.billboard && world.shown(current.billboard.x, current.billboard.z, current.billboard.height + current.billboard.tall / 2)
    const gate = this.stand && world.shown(this.stand.x + 4, this.stand.z + LONG / 2, 60)
    let [best, most] = [-1, 0]
    for (let attempt = 0; attempt < 40; attempt++) {
      const person = Math.floor(this.random() * crowd.count)
      const project = projectOf(person)
      if (person === crowd.mine || person === crowd.watched || crowd.doing[person] === 'walk' || crowd.doing[person] === 'run' || project < 0 || up.has(project)) continue
      if (current?.groups[current.of[person]]?.dim) continue
      const { x, y } = place(person)
      if (Math.abs(x) > w - CARD.w / 2 - 16 || y - CARD.h < BAR + 8 - h || y > h - 90) continue
      // Never over you.
      if (you && Math.abs(you.x - x) < CARD.w / 2 + 12 && you.y < y + 10 && you.y > y - CARD.h - TALL * world.unit) continue
      if (taken.some((other) => Math.abs(other.x - x) < CARD.w + BETWEEN && Math.abs(other.y - y) < CARD.h + BETWEEN / 2)) continue
      if (this.written.some((other) => Math.abs(other.x - x) < CARD.w * 0.8 && other.y < y + 20 && other.y > y - CARD.h - 40)) continue
      if (board && Math.abs(board.x - x) < 200 * world.unit + CARD.w / 2 && Math.abs(board.y - (y - CARD.h / 2)) < 150 * world.unit + CARD.h / 2) continue
      if (gate && Math.abs(gate.x - x) < 130 * world.unit + CARD.w / 2 && Math.abs(gate.y - (y - CARD.h / 2)) < 110 * world.unit + CARD.h / 2) continue
      const score = this.random() * (1.4 + Math.log2(1 + cast.made[project].likes) * 0.3 + cast.made[project].heat * 0.6)
      if (score > most) [best, most] = [person, score]
    }
    return best
  }

  /** Bring pop-ups up one at a time, here and there, and let each go after a while. */
  private chat(): void {
    if (this.after) return
    const { crowd, world, heights } = this
    const { clientWidth, clientHeight } = this.frame
    const place = (person: number) => world.shown(crowd.x[person], crowd.z[person], heights[person] + TALL)
    const visible = (person: number, inset: number) => {
      const { x, y } = place(person)
      return Math.abs(x) < clientWidth / 2 - inset && y > -clientHeight / 2 + inset && y < clientHeight / 2 - 60
    }
    if (crowd.time > this.nextNear) {
      this.nextNear = crowd.time + 1
      const from = ({ x, y }: { x: number; y: number }) => x * x + y * y * 3
      this.events.onNear(Array.from({ length: crowd.count }, (_, i) => i).filter((i) => i !== crowd.mine && visible(i, 40)).toSorted((a, b) => from(place(a)) - from(place(b))).slice(0, 12))
    }
    // One that's done fades first, unless it's being read.
    const open = this.chatter.filter((item) => {
      const element = this.bubbles.get(`${item.person}`)?.element
      if (this.overCard && element?.matches(':hover')) item.until = Math.max(item.until, crowd.time + 1.2)
      element?.toggleAttribute('data-going', crowd.time > item.until - GOES)
      return crowd.time < item.until && visible(item.person, 30)
    })
    let changed = open.length !== this.chatter.length
    this.chatter = open
    const most = clientWidth < NARROW ? CARDS - 1 : CARDS
    if (crowd.time > this.nextChat && open.length + Number(this.pointed >= 0) < most) {
      this.nextChat = crowd.time + 0.9 + this.random() * 1.4
      const next = this.nextUp(open.map((item) => item.person), place)
      if (next >= 0) {
        this.chatter = [...open, { person: next, until: crowd.time + CARD_SECONDS + this.random() * 10 }]
        changed = true
      }
    }
    if (changed) this.events.onChatter(this.chatter.map(({ person }) => person))
  }
}
