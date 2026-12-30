import { useEffect, useRef, useState } from 'react'
import { cover, INKS, type CoverKind } from './covers'
import look from './cover.module.css'

/** How many squares across a scene likes to be, and the fewest and most it still looks right at. */
const ACROSS = 96
const FEWEST = 80
const MOST = 126

/** How many go across `pixels` of the screen: a whole number of pixels each, so they're even, unless that's too few or too many. */
function across(pixels: number): number {
  const cols = pixels / Math.max(1, Math.round(pixels / ACROSS))
  return cols < FEWEST || cols > MOST ? ACROSS : Math.ceil(cols)
}

const BYTES = INKS.map((ink) => (ink ? [1, 3, 5].map((at) => parseInt(ink.slice(at, at + 2), 16)) : null))

/** A scene for its kind (student/covers.ts), in flat squares: a small canvas scaled up. It holds still. */
function Scene({ kind, of }: { kind: CoverKind; of: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    // A new scene always draws; after that, only a new size does.
    canvas.width = 1
    const draw = () => {
      const { width, height } = canvas.getBoundingClientRect()
      if (!width || !height) return
      const cols = across(width * window.devicePixelRatio)
      if (cols === canvas.width) return
      const rows = Math.round((cols * height) / width)
      canvas.width = cols
      canvas.height = rows
      const image = context.createImageData(cols, rows)
      cover(kind, of, cols, rows).forEach((ink, at) => {
        const bytes = BYTES[ink]
        if (bytes) image.data.set([...bytes, 255], at * 4)
      })
      context.putImageData(image, 0, 0)
    }
    draw()
    const sizes = new ResizeObserver(draw)
    sizes.observe(canvas)
    return () => sizes.disconnect()
  }, [kind, of])
  return <canvas ref={ref} width={1} height={1} />
}

/**
 * The picture for something on the calendar: its own photo, with a hackathon's logo over it, or else a
 * night scene for the kind of thing it is. `of` tells it from others of its kind. Its name is always
 * beside it, so it's only for looking at.
 */
export function Cover({ kind, of, photo, logo }: { kind: CoverKind; of: string; photo: string | null; logo?: string | null }) {
  const [gone, setGone] = useState<string[]>([])
  const shown = (src: string | null | undefined) => (src && !gone.includes(src) ? src : null)
  const own = shown(photo)
  const mark = shown(logo)
  const img = (src: string, className?: string) => <img className={className} src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setGone((before) => [...before, src])} />
  return (
    <div className={look.cover} aria-hidden="true">
      {own ? img(own) : <Scene kind={kind} of={of} />}
      {mark && img(mark, look.logo)}
    </div>
  )
}
