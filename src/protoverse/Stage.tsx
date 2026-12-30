// For whoever is making the people, under npm run dev only: /protoverse?stage=1. In the console,
// stage([{ clip: 'walk', heading: 0.8, hair: 3, outfit: 2, face: 'happy', frame: 4 }, …], { zoom: 4, wide: 8 })
// lines up exactly those, in rows. Without a frame the clip plays.

import { useEffect, useRef } from 'react'
import type { Look } from '../../shared/protoverse'
import type { Cast } from './cast'
import { Engine } from './engine'
import { type Clip, CLIPS, HAIRS, OUTFITS } from './figure'
import { lookFrom } from './looks'
import styles from './protoverse.module.css'
import { placeAt } from './space'

interface Pose extends Partial<Look> {
  clip?: Clip
  heading?: number
  face?: string
  frame?: number
}

const quiet = { onLook() {}, onChatter() {}, onOpen() {}, onPatch() {}, onNear() {}, onZoom() {} }

export function Stage() {
  const frame = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let engine: Engine | null = null
    const stage = (poses: readonly Pose[], { zoom = 4, wide = 8 } = {}) => {
      engine?.close()
      frame.current!.replaceChildren()
      const canvas = document.createElement('canvas')
      canvas.className = styles.canvas
      frame.current!.append(canvas)
      const cast: Cast = {
        people: poses.map((pose, id) => ({ id, name: '', look: { ...lookFrom(id + 1), ...pose }, interests: [], going: [], skills: [], said: null, asking: null, making: [] })),
        made: [], posts: [], hackathons: [], departure: null, teams: [], at: new Map(), mine: -1,
      }
      engine = new Engine(frame.current!, canvas, cast, quiet)
      engine.staged = poses.map(({ clip = 'idle', heading = 0, face, frame }) => ({ clip, heading, face, frame }))
      const rows = Math.ceil(poses.length / wide)
      const spots = poses.map((_, i) => placeAt(((i % wide) - (wide - 1) / 2) * 34, (Math.floor(i / wide) - (rows - 1) / 2) * 52 + 16))
      engine.gather([{ key: 'stage', label: '', people: poses.map((_, i) => i), loose: true }])
      engine.crowd.still = true
      engine.crowd.place(spots.map(({ x }) => x), spots.map(({ z }) => z))
      engine.ground.floor = null
      engine.ground.raise([{ x: 0, z: 0, radius: 40, height: 8, ink: 1 }], -50)
      engine.world.reach = 40
      engine.zoomBy(zoom - engine.world.scale)
      Object.assign(window, { protoverse: engine })
    }
    Object.assign(window, { stage })
    stage(Array.from({ length: 32 }, (_, i) => ({ clip: (Object.keys(CLIPS) as Clip[])[i % 10], heading: (i * Math.PI) / 8, hair: i % HAIRS.length, outfit: i % OUTFITS.length })), { zoom: 4 })
    return () => engine?.close()
  }, [])
  return (
    <main className={styles.page}>
      <div ref={frame} className={styles.frame} />
    </main>
  )
}
