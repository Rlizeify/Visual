// Line icons for nav + landing tiles. 24px grid, stroke = currentColor.

const PATHS = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  wave: 'M2 12h2l2-6 3 12 3-15 3 18 3-12 2 3h2',
  chart: 'M3 3v18h18M7 15l4-5 3 3 6-7',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  menu: 'M4 7h16M4 12h16M4 17h16',
  close: 'M6 6l12 12M18 6L6 18',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9a8 8 0 0 1 16 0',
  arrow: 'M5 12h14m-6-6l6 6-6 6',
  dot: 'M12 12h.01',
  dumbbell: 'M6 7v10M3 9.5v5M18 7v10M21 9.5v5M6 12h12',
  scale: 'M4 20h16V9a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4zm8-11l2-2',
  bowl: 'M3 11h18a9 9 0 0 1-18 0zm5-4c0-1 1-1 1-2m3 2c0-1 1-1 1-2m3 2c0-1 1-1 1-2',
  box: 'M3 7l9-4 9 4v10l-9 4-9-4zm0 0l9 4 9-4m-9 4v10',
  tree: 'M12 3v18M12 8l-5 3m5 1l5 3M7 11a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm14 4a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM14 3a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0-14v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4l1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.3-1.3M17.7 6.3l1.4-1.4',
} as const

export type IconName = keyof typeof PATHS

export function Icon({ name, size = 20, title }: { name: IconName; size?: number; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round"
      aria-hidden={title ? undefined : true} role={title ? 'img' : undefined}>
      {title && <title>{title}</title>}
      <path d={PATHS[name]} />
    </svg>
  )
}
