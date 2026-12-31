import { useSyncExternalStore } from 'react'
import { getHost, store } from '../../host'
import { saveDraft } from '../../saving/actions'
import type { Draft } from '../../types'

/**
 * The workout in progress, or null when there is none. Every change is saved right away, so closing
 * the page mid-workout loses nothing, and another tab shows the same workout.
 */
export function useDraft() {
  const draft = useSyncExternalStore(getHost().subscribe, () => store().draft)
  return [draft, (next: Draft | null) => void saveDraft(next)] as const
}
