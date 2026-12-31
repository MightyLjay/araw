import { useEffect, useRef, useState } from 'react'
import type { BodyFatTrend, DayValue } from '../../lib/bodyFat'
import { formatShortDate, parseDay } from '../../lib/dates'
import { round1 } from '../../lib/format'
import type { BodyLog, Measurement } from '../../types'
import { Choice } from '../../ui/Choice'

const SHOWN = 30
const HEIGHT = 150
/** Space around the plot for the value labels (left), the latest value (right) and dates (bottom). */
const PAD = { left: 38, right: 46, top: 10, bottom: 22 }

type Kind = 'weight' | 'waist' | 'bodyFat'

const KINDS: [Kind, string][] = [
  ['weight', 'Weight'],
  ['waist', 'Waist'],
  ['bodyFat', 'Body fat'],
]
const UNIT: Record<Kind, string> = { weight: ' kg', waist: ' cm', bodyFat: '%' }
const EMPTY: Record<Kind, string> = {
  weight: 'Weigh in on a few days to see your trend.',
  waist: 'Measure your waist every week or two to see your trend.',
  bodyFat: 'Enter your waist and height for an estimate, or your body fat if you know it.',
}

type Props = { bodyLogs: BodyLog[]; measurements: Measurement[]; bodyFat: BodyFatTrend }

export function TrendCard({ bodyLogs, measurements, bodyFat }: Props) {
  const [kind, setKind] = useState<Kind>('weight')
  const all: Record<Kind, DayValue[]> = {
    weight: bodyLogs.map(({ date, weightKg }) => ({ date, value: weightKg })),
    waist: measurements.flatMap(({ date, waistCm }) =>
      waistCm === undefined ? [] : { date, value: waistCm },
    ),
    bodyFat: bodyFat.points,
  }
  const points = all[kind].slice(-SHOWN)
  const first = points[0]
  const last = points.at(-1)
  const name = KINDS.find(([option]) => option === kind)?.[1] ?? ''

  return (
    <section className="card">
      <h2>Trends</h2>
      <Choice name="trend" legend="Show" hideLegend options={KINDS} value={kind} onChange={setKind} />
      {!first || !last ? (
        <p className="muted small trend-empty">{EMPTY[kind]}</p>
      ) : first === last ? (
        <p className="muted small trend-empty">
          {round1(last.value)}
          {UNIT[kind]} on {formatShortDate(parseDay(last.date))}. Save it on another day to see your
          trend.
        </p>
      ) : (
        <>
          <p className="muted small">{changeLabel(first, last, UNIT[kind])}</p>
          <Trend
            points={points}
            first={first}
            last={last}
            label={`${name} on the last ${points.length} days it was saved, now ${round1(last.value)}${UNIT[kind]}`}
          />
        </>
      )}
      {kind === 'bodyFat' && bodyFat.isEstimate && (
        <p className="muted small trend-note">A rough estimate from your waist and height.</p>
      )}
    </section>
  )
}

/** "−1.6 kg since Nov 20" */
function changeLabel(first: DayValue, last: DayValue, unit: string): string {
  const change = round1(last.value - first.value)
  const sign = change > 0 ? '+' : change < 0 ? '−' : '±'
  return `${sign}${Math.abs(change)}${unit} since ${formatShortDate(parseDay(first.date))}`
}

type TrendProps = { points: DayValue[]; first: DayValue; last: DayValue; label: string }

function Trend({ points, first, last, label }: TrendProps) {
  const svg = useRef<SVGSVGElement>(null)
  const [width, setWidth] = useState(320)

  // Drawn at its real width so the text keeps its size on every screen.
  useEffect(() => {
    if (!svg.current) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width > 0) setWidth(entry.contentRect.width)
    })
    observer.observe(svg.current)
    return () => observer.disconnect()
  }, [])

  const start = parseDay(first.date)
  const end = parseDay(last.date)
  const values = points.map((point) => point.value)
  const low = Math.min(...values)
  const high = Math.max(...values)
  const margin = Math.max(0.3, (high - low) * 0.15)

  const right = width - PAD.right
  const bottom = HEIGHT - PAD.bottom
  const x = (date: string) =>
    PAD.left + ((parseDay(date) - start) / (end - start)) * (right - PAD.left)
  const y = (value: number) =>
    PAD.top + ((high + margin - value) / (high - low + 2 * margin)) * (bottom - PAD.top)

  const line = points
    .map(({ date, value }) => `${x(date).toFixed(1)},${y(value).toFixed(1)}`)
    .join(' ')
  const gridLines = high === low ? [high] : [high, low]

  return (
    <svg
      ref={svg}
      className="trend-chart"
      viewBox={`0 0 ${width} ${HEIGHT}`}
      role="img"
      aria-label={label}
    >
      {gridLines.map((value) => (
        <g key={value}>
          <line className="grid-line" x1={PAD.left} x2={right} y1={y(value)} y2={y(value)} />
          <text x={0} y={y(value) + 4}>
            {round1(value)}
          </text>
        </g>
      ))}
      <text x={PAD.left} y={HEIGHT - 4}>
        {formatShortDate(start)}
      </text>
      <text x={right} y={HEIGHT - 4} textAnchor="end">
        {formatShortDate(end)}
      </text>
      <polygon
        className="area"
        points={`${PAD.left},${bottom} ${line} ${right},${bottom}`}
      />
      <polyline className="line" points={line} />
      <circle className="latest-dot" cx={right} cy={y(last.value)} r={5} />
      <text className="latest" x={right + 9} y={y(last.value) + 5}>
        {round1(last.value)}
      </text>
    </svg>
  )
}
