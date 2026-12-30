import { STEP } from '../../content/protoverseBoard'
import styles from '../board.module.css'
import type { Step } from '../cast'
import { useVerse } from '../context'
import type { View } from '../view'
import { useBoard, useLook } from './boardContext'
import { helpersOf, lastAnswer, stepsFor } from './logic'
import { Face, To } from './pieces'

/** What needs you, and the way straight to doing it. Nothing at all when nothing does. */
export function ForYou() {
  const { cast } = useVerse()
  const { asked } = useBoard()
  const steps = stepsFor(cast, asked)
  if (!steps.length) return null
  return (
    <section>
      <h3>{STEP.title}</h3>
      <ul className={styles.steps}>
        {steps.map((step) => (
          <Line key={JSON.stringify([step.kind, 'post' in step ? step.post.id : 'person' in step ? [step.person, step.hackathon] : 0])} step={step} />
        ))}
      </ul>
    </section>
  )
}

function Line({ step }: { step: Step }) {
  const { cast } = useVerse()
  const look = useLook()
  const line = ((): { person: number; words: string; view: View; hackathon?: number } | null => {
    if (step.kind === 'answers') {
      const last = lastAnswer(step.post)
      const person = cast.at.get(last ?? -1) ?? cast.mine
      return { person, words: STEP.answers(helpersOf(step.post).length || step.post.replies.length, cast.people[person].name), view: { on: 'post', id: step.post.id } }
    }
    if (step.kind === 'answer') {
      const person = cast.at.get(step.post.person)!
      const mine = cast.people[cast.mine].interests
      return { person, words: STEP.answer(cast.people[person].name, step.post.topics.find((topic) => mine.includes(topic)) ?? step.post.topics[0]), view: { on: 'post', id: step.post.id } }
    }
    if (step.kind === 'team') {
      const at = cast.hackathons.find(({ id }) => id === step.hackathon)
      return at ? { person: step.person, words: STEP.team(cast.people[step.person].name, at.name), view: { on: 'person', id: cast.people[step.person].id }, hackathon: step.hackathon } : null
    }
    return step.kind === 'first' ? { person: cast.mine, words: STEP.first, view: { on: 'write' } } : null
  })()
  if (!line) return null
  return (
    <li {...look(cast.people[line.person].id)}>
      <Face person={line.person} />
      <To className={styles.cover} view={line.view} mean={{ hackathon: line.hackathon }}>
        {line.words}
      </To>
    </li>
  )
}
