import { useLayoutEffect, useSyncExternalStore } from 'react'

export const TABS = ['body', 'log', 'history'] as const
export type Tab = (typeof TABS)[number]

/** "#history" is a tab, and "#history/ID" is one workout in it. */
const parts = () => location.hash.slice(1).split('/')
const currentTab = (): Tab => TABS.find((tab) => tab === parts()[0]) ?? 'body'
const currentWorkout = () => (currentTab() === 'history' ? (parts()[1] ?? null) : null)

function subscribe(listener: () => void) {
  addEventListener('hashchange', listener)
  return () => removeEventListener('hashchange', listener)
}

export const goToTab = (tab: Tab) => {
  location.hash = tab
}

/** The open tab, kept in the address (#history) so reload and the back button work. */
export function useTab(): Tab {
  const tab = useSyncExternalStore(subscribe, currentTab)
  useLayoutEffect(() => {
    document.body.dataset.tab = tab
    // In braces because newer browsers return a promise here, which React does not accept.
    window.scrollTo(0, 0)
  }, [tab])
  return tab
}

/** The workout that Araw's search or a day page points at, or null. */
export const useOpenedWorkout = () => useSyncExternalStore(subscribe, currentWorkout)
