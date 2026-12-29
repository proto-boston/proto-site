import { useState, type ReactNode } from 'react'
import type { ProtoEvent } from '../../shared/api'
import look from './cover.module.css'

type EventKind = ProtoEvent['kind']
export type CoverKind = EventKind | 'Hackathon'

/** The same few numbers from 0 to 1 for the same name, so a hackathon keeps its skyline. */
function numbersFor(name: string) {
  let state = [...name].reduce((sum, letter) => (sum * 31 + (letter.codePointAt(0) ?? 0)) >>> 0, 7)
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 2 ** 32
  }
}

const range = (count: number) => Array.from({ length: count }, (_, index) => index)

/** A street at night, its own for each hackathon. */
function Skyline({ name }: { name: string }) {
  const next = numbersFor(name)
  const moon = 50 + next() * 220
  return (
    <>
      <circle className={look.pale} cx={moon} cy={44} r={17} />
      {range(8).map((at) => {
        const floors = 2 + Math.floor(next() * 5)
        const top = 200 - floors * 22 - 12
        return (
          <g key={at}>
            <rect className={at % 2 ? look.mid : look.hue} x={at * 40} y={top} width={40} height={200 - top} />
            {range(floors * 2).map((window) => next() > 0.45 && <rect key={window} className={at % 2 ? look.sun : look.ground} x={at * 40 + 8 + (window % 2) * 14} y={top + 10 + Math.floor(window / 2) * 22} width={9} height={11} />)}
          </g>
        )
      })}
    </>
  )
}

/** What each kind of night looks like, in flat shapes. 320 by 200. */
const NIGHTS: Record<EventKind, ReactNode> = {
  // A wall going up, and the next block on its way.
  'Build night': (
    <>
      {[4, 3, 2].flatMap((count, row) => range(count).map((at) => <rect key={`${row}${at}`} className={(at + row) % 2 ? look.mid : look.hue} x={62 + row * 25 + at * 50} y={148 - row * 34} width={46} height={30} />))}
      <rect className={look.sun} x={186} y={26} width={46} height={30} />
      <path className={look.line} d="M209 14V0M40 182h240" />
    </>
  ),
  // One lamp, and what it's pointed at.
  Workshop: (
    <>
      <path className={look.glow} d="M112 60 60 170h150z" />
      <path className={look.line} d="M232 170v-86l-92-40M36 171h248" />
      <path className={look.hue} d="m146 26-54 28 34 26 36-30z" />
      <rect className={look.sun} x={112} y={146} width={40} height={24} />
      <circle className={look.mid} cx={232} cy={84} r={9} />
    </>
  ),
  // Two lights on a screen, over the heads in front.
  'Demo night': (
    <>
      <path className={look.glow} d="M16 0 86 142h148L304 0h-24L160 120 40 0z" />
      <rect className={look.sun} x={104} y={50} width={112} height={68} />
      <path className={look.ground} d="m148 68 28 16-28 16z" />
      {range(7).map((at) => <circle key={at} className={at % 2 ? look.mid : look.hue} cx={16 + at * 48} cy={194} r={26} />)}
    </>
  ),
  // Four people in a row, one of them talking.
  Panel: (
    <>
      {range(4).map((at) => (
        <g key={at} className={at === 1 ? look.sun : at % 2 ? look.mid : look.hue}>
          <circle cx={52 + at * 72} cy={116} r={19} />
          <path d={`M${22 + at * 72} 200v-20a30 30 0 0 1 60 0v20z`} />
        </g>
      ))}
      <path className={look.pale} d="M136 26h96v42h-70l-22 18V68h-4z" />
    </>
  ),
  Fireside: (
    <>
      <path className={look.hue} d="M160 18c10 34 54 52 54 100a54 54 0 0 1-108 0c0-24 14-34 20-54 10 8 16 14 18 26 12-20 20-42 16-72z" />
      <path className={look.sun} d="M162 86c6 18 26 24 26 48a27 27 0 0 1-54 0c0-14 8-20 12-30 6 4 8 8 9 14 5-10 8-20 7-32z" />
      <path className={look.log} d="m92 182 136-18M92 164l136 18" />
    </>
  ),
  // Circles of people, overlapping.
  Social: (
    <>
      <circle className={look.hue} cx={112} cy={106} r={58} />
      <circle className={look.mid} cx={206} cy={106} r={58} />
      <path className={look.sun} d="M159 72a58 58 0 0 1 0 68 58 58 0 0 1 0-68z" />
      <circle className={look.pale} cx={268} cy={42} r={14} />
      <circle className={look.pale} cx={48} cy={170} r={9} />
    </>
  ),
  // The way there, stop by stop.
  'Prep night': (
    <>
      <path className={look.line} d="M36 156h64V96h72v36h64V54h40" />
      {[[36, 156], [100, 96], [172, 132], [236, 90]].map(([x, y]) => <circle key={x} className={look.hue} cx={x} cy={y} r={13} />)}
      <path className={look.sun} d="M270 88V26l36 14-28 14v34z" />
    </>
  ),
  'Hack night': (
    <>
      <circle className={look.pale} cx={262} cy={46} r={20} />
      <rect className={look.hue} x={82} y={56} width={156} height={98} rx={6} />
      <rect className={look.ground} x={92} y={66} width={136} height={78} />
      <path className={look.mid} d="M56 158h208l14 18H42z" />
      <path className={look.code} d="M104 84h38M104 102h70M118 120h46" />
      <rect className={look.sun} x={172} y={114} width={9} height={13} />
    </>
  ),
  'Pitch night': (
    <>
      <path className={look.hue} d="M72 86h44l90-46v120l-90-46H72z" />
      <path className={look.mid} d="M86 114h30l12 54h-26z" />
      <path className={look.shout} d="M232 72a40 40 0 0 1 0 56M254 50a72 72 0 0 1 0 100" />
    </>
  ),
  'Why hackathons': (
    <>
      <path className={look.ask} d="M122 74a38 38 0 1 1 58 32c-14 9-20 16-20 32" />
      <rect className={look.sun} x={147} y={156} width={26} height={26} />
    </>
  ),
}

/**
 * The picture for something on the calendar: its own photo, with a hackathon's logo over it, or else a
 * drawing for the kind of thing it is. Its name is always beside it, so it's only for looking at.
 */
export function Cover({ kind, name, photo, logo }: { kind: CoverKind; name: string; photo: string | null; logo?: string | null }) {
  const [gone, setGone] = useState<string[]>([])
  const shown = (src: string | null | undefined) => (src && !gone.includes(src) ? src : null)
  const own = shown(photo)
  const mark = shown(logo)
  const img = (src: string, className?: string) => <img className={className} src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setGone((before) => [...before, src])} />
  return (
    <div className={look.cover} aria-hidden="true">
      {own ? img(own) : <svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMax slice">{kind === 'Hackathon' ? <Skyline name={name} /> : NIGHTS[kind]}</svg>}
      {mark && img(mark, look.logo)}
    </div>
  )
}
