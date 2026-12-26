import { useCallback, useEffect, type RefObject } from 'react'

/** The space between a menu and what opens it, and the least it keeps from the window's edge. */
const GAP = 6
const EDGE = 12

/**
 * Stands a popover under what opens it, or over it when it would be cut short there and has more room
 * above, and keeps it there while the page moves under it. Call what it returns before showing it.
 * `width` 0 is as wide as the opener; `end` lines up their right edges rather than their left.
 */
export function usePlace(opener: RefObject<HTMLElement | null>, menu: RefObject<HTMLElement | null>, { width, least, most, end = false }: { width: number; least: number; most: number; end?: boolean }) {
  const place = useCallback(() => {
    if (!opener.current || !menu.current) return
    const rect = opener.current.getBoundingClientRect()
    const { clientWidth, clientHeight } = document.documentElement
    const below = clientHeight - rect.bottom - GAP - EDGE
    const above = rect.top - GAP - EDGE
    const wide = Math.min(width || rect.width, clientWidth - 2 * EDGE)
    const up = below < least && above > below
    Object.assign(menu.current.style, {
      left: `${Math.max(EDGE, Math.min(end ? rect.right - wide : rect.left, clientWidth - wide - EDGE))}px`,
      top: up ? 'auto' : `${rect.bottom + GAP}px`,
      bottom: up ? `${clientHeight - rect.top + GAP}px` : 'auto',
      width: `${wide}px`,
      maxHeight: `${Math.min(most, up ? above : below)}px`,
    })
  }, [opener, menu, width, least, most, end])

  useEffect(() => {
    const follow = () => menu.current?.matches(':popover-open') && place()
    window.addEventListener('resize', follow)
    window.addEventListener('scroll', follow, { capture: true, passive: true })
    return () => {
      window.removeEventListener('resize', follow)
      window.removeEventListener('scroll', follow, { capture: true })
    }
  }, [menu, place])

  return place
}
