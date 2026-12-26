// The student home's own icons, drawn like the site's (components/icons.tsx): 24 units, currentColor.

import type { ReactNode, SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement>

const Line = ({ children, ...props }: IconProps & { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...props}>
    {children}
  </svg>
)

/** One person. Hollow is a place nobody has taken. */
export const PersonIcon = ({ hollow, ...props }: IconProps & { hollow?: boolean }) => (
  <Line fill={hollow ? 'none' : 'currentColor'} opacity={hollow ? 0.55 : undefined} {...props}>
    <circle cx="12" cy="7.5" r="4" />
    <path d="M4 21c0-4.6 3.4-7 8-7s8 2.4 8 7z" />
  </Line>
)

export const ClockIcon = (props: IconProps) => (
  <Line {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3.5 2" />
  </Line>
)

export const CheckIcon = (props: IconProps) => (
  <Line strokeWidth={2.6} {...props}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Line>
)

export const FlameIcon = ({ out, ...props }: IconProps & { out?: boolean }) => (
  <Line fill={out ? 'none' : 'currentColor'} {...props}>
    <path d="M13 2.5c.5 3.3 6 6 6 11.5a7 7 0 0 1-14 0c0-2.6 1.3-4.5 2.8-6 .2 1.8.9 2.900 2 3.400C9.5 8 10.5 5 13 2.5z" />
  </Line>
)

export const SearchIcon = (props: IconProps) => (
  <Line {...props}>
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="m15.5 15.5 5 5" />
  </Line>
)

export const FilterIcon = (props: IconProps) => (
  <Line {...props}>
    <path d="M4 5h16l-6 7.5V19l-4-2v-4.5z" />
  </Line>
)

export const SparkIcon = (props: IconProps) => (
  <Line {...props}>
    <path d="M10 4c.8 4.2 2.3 5.7 6.5 6.5-4.2.8-5.7 2.3-6.5 6.5-.8-4.2-2.3-5.7-6.5-6.5C7.7 9.7 9.2 8.2 10 4zM18.5 15v5M16 17.5h5" />
  </Line>
)

export const HouseIcon = (props: IconProps) => (
  <Line {...props}>
    <path d="m4 11 8-7 8 7v9h-5.5v-5.5h-5V20H4z" />
  </Line>
)

export const GridIcon = (props: IconProps) => (
  <Line {...props}>
    <path d="M4 5h9v6H4zM4 15h9v4H4zM17 5h3v14h-3z" />
  </Line>
)

export const CardIcon = (props: IconProps) => (
  <Line {...props}>
    <path d="M4 5h16v14H4zM7.5 9.5h4M7.5 14h9" />
  </Line>
)

export const NightIcon = (props: IconProps) => (
  <Line {...props}>
    <path d="M5 6h14v14H5zM5 10.5h14M9 3.5V8M15 3.5V8" />
  </Line>
)

export const DoorIcon = (props: IconProps) => (
  <Line {...props}>
    <path d="M13 4H5v16h8M10 12h10M16.5 8.5 20 12l-3.5 3.5" />
  </Line>
)
