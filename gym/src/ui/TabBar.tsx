import type { Tab } from './useTab'

const ITEMS = [
  { tab: 'body', label: 'Body' },
  { tab: 'log', label: 'Workout' },
  { tab: 'history', label: 'History' },
] as const

type Props = { current: Tab; workoutInProgress: boolean }

export function TabBar({ current, workoutInProgress }: Props) {
  return ITEMS.map(({ tab, label }) => (
    <a key={tab} href={`#${tab}`} aria-current={tab === current ? 'page' : undefined}>
      {label}
      {tab === 'log' && workoutInProgress && <span className="live-dot" role="img" aria-label="in progress" />}
    </a>
  ))
}
