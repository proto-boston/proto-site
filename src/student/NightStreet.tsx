import { useEffect, useRef } from 'react'
import { reducedMotion } from '../lib/useInView'
import { INKS, lampOf, skyline } from './skyline'
import styles from './student.module.css'

/** Screen pixels to one square of the print. */
const CELL = 3
/** How often one window somewhere changes. */
const LAMP_MS = 1800

/** The picture behind a page's head (student/skyline.ts), drawn once per size and scaled up in flat squares. */
export function NightStreet() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    const lamps: { at: number[] } = { at: [] }
    const paint = (at: number, ink: number) => {
      const x = at % canvas.width
      const y = Math.floor(at / canvas.width)
      context.clearRect(x, y, 1, 1)
      if (!ink) return
      context.fillStyle = INKS[ink]
      context.fillRect(x, y, 1, 1)
    }
    const draw = () => {
      const cols = Math.ceil(canvas.clientWidth / CELL)
      const rows = Math.ceil(canvas.clientHeight / CELL)
      if (!cols || !rows || (cols === canvas.width && rows === canvas.height)) return
      canvas.width = cols
      canvas.height = rows
      const picture = skyline(cols, rows)
      lamps.at = picture.windows
      picture.cells.forEach((ink, at) => ink && paint(at, ink))
    }
    draw()
    const sizes = new ResizeObserver(draw)
    sizes.observe(canvas)
    // Someone's always just switching a light on, or off.
    const timer = reducedMotion()
      ? 0
      : window.setInterval(() => {
          const at = lamps.at[Math.floor(Math.random() * lamps.at.length)]
          if (at !== undefined && !document.hidden) paint(at, lampOf(Math.random()))
        }, LAMP_MS)
    return () => {
      sizes.disconnect()
      window.clearInterval(timer)
    }
  }, [])
  return <canvas ref={ref} className={styles.skyline} width={1} height={1} aria-hidden="true" />
}
