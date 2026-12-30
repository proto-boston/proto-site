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

/** A page somewhere else. */
export const LinkIcon = (props: IconProps) => (
  <Line {...props}>
    <path d="M10 14a4.5 4.5 0 0 0 6.4.4l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.4 1.4M14 10a4.5 4.5 0 0 0-6.4-.4l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.4-1.4" />
  </Line>
)

export const PlusIcon = (props: IconProps) => (
  <Line {...props}>
    <path d="M12 5v14M5 12h14" />
  </Line>
)

export const SearchIcon = (props: IconProps) => (
  <Line {...props}>
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="m15.5 15.5 5 5" />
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

export const CalendarIcon = (props: IconProps) => (
  <Line {...props}>
    <path d="M4 6h16v14H4zM4 10.5h16M8.5 3.5V7M15.5 3.5V7" />
  </Line>
)

/** A block of the Protoverse's ground. */
export const CubeIcon = (props: IconProps) => (
  <Line {...props}>
    <path d="M12 3.5 20 8v8l-8 4.5L4 16V8zM4 8l8 4.5L20 8M12 12.5v8" />
  </Line>
)

export const HelpIcon = (props: IconProps) => (
  <Line {...props}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M9.7 9.8c.2-3 4.8-2.9 4.7.1 0 1.9-2.3 1.9-2.4 3.7M12 16.7v.1" />
  </Line>
)

export const GridIcon = (props: IconProps) => (
  <Line {...props}>
    <path d="M4 5h9v6H4zM4 15h9v4H4zM17 5h3v14h-3z" />
  </Line>
)

export const MailIcon = (props: IconProps) => (
  <Line {...props}>
    <path d="M3.5 5.5h17v13h-17zM4 6.5l8 6.5 8-6.5" />
  </Line>
)

/** The Green Line's, end on: where you are on the way to a hackathon. */
export const TrolleyIcon = (props: IconProps) => (
  <Line {...props}>
    <path d="M6 5h12v13H6zM6 12h12M12 5V2.5M9 2.5h6M8 18l-2 3M16 18l2 3M9 15h.01M15 15h.01" />
  </Line>
)

export const NightIcon = (props: IconProps) => (
  <Line {...props}>
    <path d="M5 6h14v14H5zM5 10.5h14M9 3.5V8M15 3.5V8" />
  </Line>
)

/** Two people, for a team. */
export const TeamIcon = (props: IconProps) => (
  <Line {...props}>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20c0-4 2.7-6 6.5-6s6.5 2 6.5 6zM15.5 4.7a3.5 3.5 0 0 1 0 6.6M18 14.5c2.2.8 3.5 2.7 3.5 5.5h-2" />
  </Line>
)

export const MenuIcon = (props: IconProps) => (
  <Line {...props}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </Line>
)

export const DoorIcon = (props: IconProps) => (
  <Line {...props}>
    <path d="M13 4H5v16h8M10 12h10M16.5 8.5 20 12l-3.5 3.5" />
  </Line>
)

export const LinkedInIcon = (props: IconProps) => (
  <Line {...props}>
    <path d="M4 4h16v16H4zM8.2 11v5.3M12 16.3V11M12 13.4c0-3 4-3.2 4 0v2.9M8.2 7.9v.1" />
  </Line>
)

export const InstagramIcon = (props: IconProps) => (
  <Line {...props}>
    <rect x="4" y="4" width="16" height="16" rx="4.5" />
    <circle cx="12" cy="12" r="3.7" />
    <path d="M16.4 7.6v.1" />
  </Line>
)

export const XIcon = (props: IconProps) => (
  <Line {...props}>
    <path d="M4.5 4.5h4L19.5 19.5h-4zM19 4.5l-6.3 6.6M11 13l-6 6.5" />
  </Line>
)

export const GitHubIcon = (props: IconProps) => (
  <Line fill="currentColor" stroke="none" {...props}>
    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12z" transform="translate(2 2) scale(.84)" />
  </Line>
)

export const DevpostIcon = (props: IconProps) => (
  <Line {...props}>
    <path d="M7.3 4h9.4L21.4 12l-4.7 8H7.3L2.6 12zM9.5 8.3h2.3a3.7 3.7 0 0 1 0 7.4H9.5z" />
  </Line>
)

export const DiscordIcon = (props: IconProps) => (
  <Line fill="currentColor" stroke="none" {...props}>
    <path
      fillRule="evenodd"
      d="M20.3 4.4A19.8 19.8 0 0 0 15.4 2.9l-.7 1.3a18.3 18.3 0 0 0-5.5 0l-.7-1.3a19.7 19.7 0 0 0-4.9 1.5C.5 9 -.3 13.6.1 18.1a19.9 19.9 0 0 0 6 3l1.3-2-1.9-.9.4-.4a14.2 14.2 0 0 0 12.1 0l.4.4-1.9.9 1.3 2a19.8 19.8 0 0 0 6-3c.5-5.2-.8-9.7-3.5-13.7zM8 15.3c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4zm8 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4z"
    />
  </Line>
)
