import { useEffect, useRef } from 'react'
import { reducedMotion } from '../lib/useInView'
import { frame, INKS, lampOf, skyline, type Skyline } from './skyline'
import styles from './student.module.css'

/** Screen pixels to one square of the print. */
const CELL = 3
/** Twenty pictures a second: the trolley moves one square in each. */
const FRAME_MS = 50
/** How often one window somewhere changes. */
const LAMP_MS = 450

/** Each ink as the four bytes a canvas holds, in the order this machine keeps them. */
const BYTES = Uint32Array.from(INKS, (ink) => (ink ? new Uint32Array(Uint8Array.of(...[1, 3, 5].map((at) => parseInt(ink.slice(at, at + 2), 16)), 255).buffer)[0] : 0))

/**
 * The street behind a page's head (student/skyline.ts), a small canvas scaled up in flat squares.
 * It moves only while it's on screen, and holds still for anyone who asks for less motion.
 */
export function NightStreet() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    const still = reducedMotion()
    const state: { scene: Skyline | null; cells: Uint8Array; image: ImageData | null; next: number; seconds: number; last: number; lamp: number } = {
      scene: null,
      cells: new Uint8Array(),
      image: null,
      next: 0,
      seconds: 0,
      last: 0,
      lamp: 0,
    }

    const draw = () => {
      const { scene, cells, image } = state
      if (!scene || !image) return
      frame(scene, state.seconds, cells)
      const pixels = new Uint32Array(image.data.buffer)
      for (let at = 0; at < cells.length; at++) pixels[at] = BYTES[cells[at]]
      context.putImageData(image, 0, 0)
    }
    const size = () => {
      const cols = Math.ceil(canvas.clientWidth / CELL)
      const rows = Math.ceil(canvas.clientHeight / CELL)
      if (!cols || !rows || (state.scene?.cols === cols && state.scene.rows === rows)) return
      canvas.width = cols
      canvas.height = rows
      state.scene = skyline(cols, rows)
      state.cells = new Uint8Array(cols * rows)
      state.image = context.createImageData(cols, rows)
      draw()
    }
    const tick = (now: number) => {
      state.next = requestAnimationFrame(tick)
      const since = now - state.last
      if (since < FRAME_MS - 4) return
      state.last = now
      // Time stops while nobody's looking, so it picks up where it was.
      state.seconds += Math.min(since, 100) / 1000
      state.lamp += since
      const { scene } = state
      if (scene && state.lamp > LAMP_MS) {
        state.lamp = 0
        scene.city[scene.windows[Math.floor(Math.random() * scene.windows.length)]] = lampOf(Math.random())
      }
      draw()
    }

    size()
    const sizes = new ResizeObserver(size)
    sizes.observe(canvas)
    const seen = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(state.next)
      if (entry.isIntersecting && !still) state.next = requestAnimationFrame(tick)
    })
    seen.observe(canvas)
    return () => {
      sizes.disconnect()
      seen.disconnect()
      cancelAnimationFrame(state.next)
    }
  }, [])
  return <canvas ref={ref} className={styles.skyline} width={1} height={1} aria-hidden="true" />
}
