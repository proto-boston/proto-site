import { PROJECT } from '../content/protoverseBoard'
import type { Made } from './cast'
import { useUpvote } from './useUpvote'

export const Arrow = () => (
  <svg viewBox="0 0 11 10" width="11" height="10" shapeRendering="crispEdges" aria-hidden="true">
    <path d="M5 0h1v1h1v1h1v1h1v1h1v1h1v1H8v4H3V6H0V5h1V4h1V3h1V2h1V1h1z" fill="currentColor" />
  </svg>
)

/** The arrow and the number, small enough for a card. */
export function Upvote({ made, className }: { made: Made; className?: string }) {
  const { can, on, count, press } = useUpvote(made)
  if (!can)
    return (
      <span className={className}>
        <Arrow />
        <span aria-label={PROJECT.upvotes(count)}>{count}</span>
      </span>
    )
  return (
    <button type="button" className={className} aria-pressed={on} aria-label={`${PROJECT.upvote(made.title)}, ${PROJECT.upvotes(count)}`} onClick={press}>
      <Arrow />
      <span>{count}</span>
    </button>
  )
}
