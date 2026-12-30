import { useState } from 'react'
import { api } from '../lib/api'
import { useChange } from './board/boardContext'
import type { Made } from './cast'
import { useVerse } from './context'

/**
 * How many people have upvoted a project, and the way to do it too. It shows at once, and goes back if
 * it didn't take. The people who made it are glad of it. Your own, or without a profile, it's only the number.
 */
export function useUpvote(made: Made) {
  const { cast, me, world } = useVerse()
  const [wish, setWish] = useState<boolean | null>(null)
  const { run, problem } = useChange()
  const on = wish ?? made.liked
  return {
    can: Boolean(me?.can) && !made.people.includes(cast.mine),
    on,
    count: made.likes + Number(on) - Number(made.liked),
    problem: problem('like'),
    press: async () => {
      setWish(!on)
      if (!on) world()?.hail(made.people, 'cheer')
      // The same project on each teammate's card.
      await run('like', () => Promise.all(made.ids.map((id) => api(`/home/projects/${id}/like`, { body: { liked: !on } }))))
      setWish(null)
    },
  }
}
