import type { SVGProps } from 'react'

export type AppIconName =
  | 'dashboard'
  | 'subjects'
  | 'marks'
  | 'exams'
  | 'assignments'
  | 'planner'
  | 'materials'
  | 'analytics'
  | 'settings'
  | 'focus'
  | 'plus'
  | 'bell'
  | 'moon'
  | 'sun'
  | 'close'
  | 'hourglass'

const paths: Record<AppIconName, string> = {
  dashboard: 'M3 10.5 12 3l9 7.5M5 9v11h14V9M9 20v-6h6v6',
  subjects: 'M4 5.5 12 3l8 2.5v13L12 21l-8-2.5zM12 3v18M4 5.5l8 2.5 8-2.5',
  marks: 'M6 3.5h12v17H6zM9 8h6M9 12h6M9 16h3',
  exams: 'M7 3v4M17 3v4M4 6h16v15H4zM8 11h3M8 15h7',
  assignments: 'm6 12 4 4 8-9M4 4h16v16H4z',
  planner: 'M3 5h18v15H3zM7 3v4M17 3v4M3 9h18M8 13h3M14 13h3M8 17h3',
  materials: 'M3.5 6.5h7l2 2h8v11h-17zM3.5 6.5v-2h7l2 2',
  analytics: 'M4 19V5M4 19h17M7 15l4-4 3 2 6-7',
  settings: 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7ZM19 13.5l2 1.5-2 3-2.3-.8a8 8 0 0 1-2 1.2L14 21h-4l-.7-2.6a8 8 0 0 1-2-1.2L5 18l-2-3 2-1.5a8 8 0 0 1 0-2L3 10l2-3 2.3.8a8 8 0 0 1 2-1.2L10 4h4l.7 2.6a8 8 0 0 1 2 1.2L19 7l2 3-2 1.5a8 8 0 0 1 0 2Z',
  focus: 'M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1M12 8v4l2.5 1.5',
  plus: 'M12 5v14M5 12h14',
  bell: 'M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4',
  moon: 'M20.5 15.5A8.5 8.5 0 0 1 8.5 3.5 8.5 8.5 0 1 0 20.5 15.5Z',
  sun: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7m10 10 1.4 1.4m0-12.8L17 7M7 17l-1.4 1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  close: 'm6 6 12 12M18 6 6 18',
  hourglass: 'M6 3h12M6 21h12M7 3c0 4.5 2 6.5 5 9 3-2.5 5-4.5 5-9M7 21c0-4.5 2-6.5 5-9 3 2.5 5 4.5 5 9',
}

export default function AppIcon({
  name,
  ...props
}: SVGProps<SVGSVGElement> & { name: AppIconName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path d={paths[name]} />
    </svg>
  )
}
