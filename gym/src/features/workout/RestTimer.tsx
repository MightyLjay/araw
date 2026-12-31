import { useEffect } from 'react'
import { now as timeNow } from '../../host'
import { formatClock } from '../../lib/format'
import { adjustRest, REST_OVER_SECONDS, type Rest } from '../../lib/rest'
import { useNow } from '../../ui/useNow'
import { playRestOver } from './restAlert'

type Props = { rest: Rest; onChange: (rest: Rest | null) => void }

export function RestTimer({ rest, onChange }: Props) {
  const now = useNow(250)
  const secondsLeft = Math.min(rest.totalSeconds, (rest.end - now) / 1000)
  const isOver = secondsLeft <= 0
  const shouldClose = secondsLeft < -REST_OVER_SECONDS

  useEffect(() => {
    if (isOver) playRestOver()
  }, [isOver])

  useEffect(() => {
    if (shouldClose) onChange(null)
  }, [shouldClose, onChange])

  const adjust = (seconds: number) => onChange(adjustRest(rest, seconds, timeNow()))

  return (
    <div className={isOver ? 'rest-timer over' : 'rest-timer'}>
      <div
        className="rest-fill"
        style={{ width: `${100 - (Math.max(0, secondsLeft) / rest.totalSeconds) * 100}%` }}
      />
      <span className="rest-label" role="status">
        {isOver ? 'Rest over' : 'Rest'}
      </span>
      <b className="number" role="timer">
        {formatClock(Math.ceil(secondsLeft))}
      </b>
      <button type="button" aria-label="15 seconds less" onClick={() => adjust(-15)}>
        −15
      </button>
      <button type="button" aria-label="15 seconds more" onClick={() => adjust(15)}>
        +15
      </button>
      <button type="button" onClick={() => onChange(null)}>
        Skip
      </button>
    </div>
  )
}
