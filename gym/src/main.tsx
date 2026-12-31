import './styles/base.css'
import './styles/ui.css'
import './styles/app.css'
import './styles/body.css'
import './styles/workout.css'
import './styles/history.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { setHost, type Host } from './host'
import { ErrorBoundary } from './ui/ErrorBoundary'

/** Puts the gym in the page. */
export function open(place: Element, host: Host) {
  setHost(host)
  createRoot(place).render(
    <StrictMode>
      <ErrorBoundary
        fallback={<p className="load-error">Something went wrong. Reload the page to try again. What you logged is still here.</p>}
      >
        <App />
      </ErrorBoundary>
    </StrictMode>,
  )
}
