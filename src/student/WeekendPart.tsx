import type { HomeHackathon } from '../../shared/home'
import { DOMAINS, GOALS, LIMITS, type Goal } from '../../shared/match'
import { GOAL_COPY, WEEKEND } from '../content/studentHome'
import type { Picks } from './data'
import { Choices, LongAnswer, Tick } from './parts'

/** The part of the form about one hackathon: what you want out of it, and who you want to go with. */
export function WeekendPart({ item: { hackathon, entry, team }, picks, onPick }: { item: HomeHackathon; picks: Picks; onPick: (change: Partial<Picks>) => void }) {
  return (
    <>
      <Choices
        name="goal"
        legend={WEEKEND.goal}
        choices={GOALS.map((value) => ({ value, label: GOAL_COPY[value].label, text: GOAL_COPY[value].text }))}
        picked={picks.goal ? [picks.goal] : []}
        onPick={([goal]) => onPick({ goal: goal as Goal })}
        single
        stacked
      />
      <LongAnswer label={WEEKEND.why} name="why" max={LIMITS.why} value={entry?.why} />
      <LongAnswer label={WEEKEND.building} name="building" max={LIMITS.building} value={entry?.building} />
      {/* On a team, the room is the team's. */}
      {!team && (
        <Choices
          name="looking"
          legend={WEEKEND.looking}
          choices={Array.from({ length: hackathon.teamMax }, (_, count) => ({ value: String(count), label: count === 0 ? WEEKEND.lookingNone : String(count) }))}
          picked={[String(picks.looking)]}
          onPick={([count]) => onPick({ looking: Number(count) })}
          single
        />
      )}
      <Choices name="needs" legend={WEEKEND.needs} choices={DOMAINS.map((value) => ({ value, label: value }))} picked={picks.needs} onPick={(needs) => onPick({ needs })} />
      <LongAnswer label={WEEKEND.wants} name="wants" max={LIMITS.wants} value={entry?.wants} />
      <Tick label={WEEKEND.visible} on={picks.visible} onChange={(visible) => onPick({ visible })} />
    </>
  )
}
