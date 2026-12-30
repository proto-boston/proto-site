import { METRIC_LABELS, type Mate, type TargetCard } from '../../../shared/scouting'
import { useScouting } from './lib'
import { Chooser, type FormField, type Values } from './parts'

// Small things several pages need that aren't components.

export function useMates(): Mate[] {
  return useScouting<{ assignable: Mate[] }>('/scouts').data?.assignable ?? []
}
export const mateOptions = (mates: Mate[], none?: string) => [...(none ? [['', none] as const] : []), ...mates.map((mate) => [mate.email, mate.name] as const)]
export const text = (value: Values[string]) => String(value ?? '')

/** Pick someone out of People. Its value is their key ("m12", "c4"). */
export const personField = (key: string, label: string, hint?: string): FormField => ({ key, label, hint, render: (control, _value, set) => <Chooser control={control} onPick={(person) => set(person?.key ?? '')} /> })

/** Target cards as stat cards. */
export const cardStats = (cards: TargetCard[]) =>
  cards.map((card) => ({
    label: METRIC_LABELS[card.metric],
    value: <>{card.actual}{card.target !== null && <small> / {card.target}</small>}</>,
    share: card.target ? (card.actual / card.target) * 100 : null,
    note: [card.target ? `${Math.round((card.actual / card.target) * 100)}% of target` : 'No target yet', card.proposed !== null && `you proposed ${card.proposed}`].filter(Boolean).join(' · '),
  }))
