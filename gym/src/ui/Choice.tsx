type Props<T extends string> = {
  name: string
  legend: string
  /** Leaves the legend to screen readers, for when a heading already says it. */
  hideLegend?: boolean
  options: [T, string][]
  value: T
  onChange: (value: T) => void
}

/** A row of buttons where exactly one is chosen. */
export function Choice<T extends string>({ name, legend, hideLegend, options, value, onChange }: Props<T>) {
  return (
    <fieldset className={hideLegend ? 'choice no-legend' : 'choice'}>
      <legend className={hideLegend ? 'sr' : undefined}>{legend}</legend>
      {options.map(([option, label]) => (
        <label key={option}>
          <input
            type="radio"
            name={name}
            value={option}
            checked={value === option}
            onChange={() => onChange(option)}
          />
          {label}
        </label>
      ))}
    </fieldset>
  )
}
