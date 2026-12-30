// The four weekend paces as faces, drawn for Proto so they're the same on every screen: grinning with
// a wink, smiling, set, and shouting with its hair on fire. Two inks: the pace's own, and the ground.

import type { ReactNode, SVGProps } from 'react'
import type { Pace } from '../../shared/match'

const FEATURES: Record<Pace, ReactNode> = {
  any: (
    <>
      <path d="M10.6 17.2v.1M18.4 17.2c.9-1.2 2.7-1.2 3.6 0" />
      <path d="M10.5 21.2h11c-.5 3.6-2.7 5.3-5.5 5.3s-5-1.7-5.5-5.3z" fill="currentColor" stroke="none" />
    </>
  ),
  mild: <path d="M11.5 17.2v.1M20.5 17.2v.1M11 22.2c2.6 2.9 7.4 2.9 10 0" />,
  medium: <path d="M9.7 14.8l4 1.3M22.3 14.8l-4 1.3M12 18.6v.1M20 18.6v.1M11.5 23.8h9" />,
  'all-in': (
    <>
      <path d="M9.4 14.3l4.7 2.2M22.6 14.3l-4.7 2.2M12.2 18.8v.1M19.8 18.8v.1" />
      <path d="M11 26.3c0-3.3 2.1-4.9 5-4.9s5 1.6 5 4.9c-1.4-.8-3-1.1-5-1.1s-3.6.3-5 1.1z" fill="currentColor" stroke="none" />
    </>
  ),
}

export const PaceFace = ({ pace, ...props }: { pace: Pace } & SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 32 32" width="1em" height="1em" data-pace={pace} aria-hidden="true" focusable="false" {...props}>
    {pace === 'all-in' && <path d="M5.2 17.5C3.5 12.8 5.3 9 7.7 6.6c.1 2 .8 3.2 1.9 3.9C9.9 6.5 12.4 3 16.3.8c-.3 3 .7 4.7 2.2 6.3.5-1.3.7-2.5.4-3.9 3.3 1.9 5 4.7 5.2 7.5.9-.5 1.5-1.4 1.7-2.6 1.9 2.7 2.4 6 1 9.4z" fill="var(--amber)" />}
    <circle cx="16" cy="19.5" r="11.5" fill="var(--hue)" />
    <g fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" color="var(--harbor)">
      {FEATURES[pace]}
    </g>
  </svg>
)
