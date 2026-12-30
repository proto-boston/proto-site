import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react'
import { DRAWING, DRAWING_INKS } from '../../shared/protoverseInks'
import type { Made } from './cast'
import styles from './protoverse.module.css'
import { SCENE, SCENE_INKS, scene } from './scene'

function Squares({ w, h, cells, inks, className, label, style }: { w: number; h: number; cells: ArrayLike<number>; inks: readonly string[]; className?: string; label?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const context = ref.current?.getContext('2d')
    if (!context) return
    context.clearRect(0, 0, w, h)
    for (let at = 0; at < cells.length; at++) {
      context.fillStyle = inks[cells[at]]
      context.fillRect(at % w, Math.floor(at / w), 1, 1)
    }
  }, [w, h, cells, inks])
  return <canvas ref={ref} style={style} className={`${styles.picture} ${className ?? ''}`} width={w} height={h} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} />
}

/** A picture made for a name, of its subject when it has one. */
export function ScenePicture({ of, topic, className, style }: { of: string; topic?: string; className?: string; style?: CSSProperties }) {
  const cells = useMemo(() => scene(of, topic), [of, topic])
  return <Squares w={SCENE.w} h={SCENE.h} cells={cells} inks={SCENE_INKS} className={className} style={style} />
}

/** Something someone drew. */
export const DrawingPicture = ({ drawing, label, className }: { drawing: string; label: string; className?: string }) => <Squares w={DRAWING.w} h={DRAWING.h} cells={Array.from(drawing, Number)} inks={DRAWING_INKS} label={label} className={className} />

/** A project's own picture where it has one, and one made for its name where it hasn't or the picture won't load. */
export function ProjectPicture({ made, className, style }: { made: Made; className?: string; style?: CSSProperties }) {
  const [gone, setGone] = useState<string | null>(null)
  if (made.picture && gone !== made.picture) return <img className={className} style={style} src={made.picture} alt="" onError={() => setGone(made.picture)} />
  return <ScenePicture of={made.title} topic={made.topics[0]} className={className} style={style} />
}
