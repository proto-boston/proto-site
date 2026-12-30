import { useEffect, useRef } from 'react'
import { DRAWING } from '../../shared/protoverse'
import { DRAWING_INKS } from '../../shared/protoverseInks'
import type { Made } from './cast'
import styles from './protoverse.module.css'
import { TILE, TILE_INKS, tileArt } from './tiles'

function Squares({ w, h, cells, inks, className, label }: { w: number; h: number; cells: ArrayLike<number>; inks: readonly string[]; className?: string; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const context = ref.current?.getContext('2d')
    if (!context) return
    context.clearRect(0, 0, w, h)
    for (let at = 0; at < cells.length; at++) {
      if (!cells[at]) continue
      context.fillStyle = inks[cells[at]]
      context.fillRect(at % w, Math.floor(at / w), 1, 1)
    }
  }, [w, h, cells, inks])
  return <canvas ref={ref} className={`${styles.picture} ${className ?? ''}`} width={w} height={h} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} />
}

/** A project's picture as it is over its island. */
export const TilePicture = ({ made, className }: { made: Made; className?: string }) => <Squares w={TILE.w} h={TILE.h} cells={tileArt(made.title, made.topics[0] ?? '')} inks={TILE_INKS} className={className} />

/** Something someone drew. */
export const DrawingPicture = ({ drawing, label, className }: { drawing: string; label: string; className?: string }) => <Squares w={DRAWING.w} h={DRAWING.h} cells={Array.from(drawing, Number)} inks={DRAWING_INKS} label={label} className={className} />
