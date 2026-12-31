import { useState, type FormEvent } from 'react'
import { saveBodyLog, saveMeasurement, saveProfile } from '../../saving/actions'
import { dayKey } from '../../lib/dates'
import { round1 } from '../../lib/format'
import type { BodyType, SkinTone } from '../../types'
import { Choice } from '../../ui/Choice'
import { now as timeNow, toast } from '../../host'

type Limits = { min: number; max: number }

const WEIGHT_KG = { min: 20, max: 400 }
const HEIGHT_CM = { min: 100, max: 250 }
const WAIST_CM = { min: 40, max: 200 }
const BODY_FAT_PCT = { min: 3, max: 60 }

/** The number in a field, or undefined when it is empty or not possible. */
function read(text: string, { min, max }: Limits): number | undefined {
  const value = Number.parseFloat(text)
  return value >= min && value <= max ? round1(value) : undefined
}

const BODY_TYPES: [BodyType, string][] = [
  ['male', 'Male'],
  ['female', 'Female'],
]

const SKIN_TONES: [SkinTone, string][] = [
  ['light', 'Light'],
  ['medium', 'Medium'],
  ['dark', 'Dark'],
]

type Props = { savedHeightCm: number; bodyType: BodyType; skinTone: SkinTone }

/** Today's weight, waist and body fat, any of them, plus the settings of the 3D body. */
export function CheckInForm({ savedHeightCm, bodyType, skinTone }: Props) {
  const [weight, setWeight] = useState('')
  const [height, setHeight] = useState(savedHeightCm ? String(savedHeightCm) : '')
  const [waist, setWaist] = useState('')
  const [bodyFat, setBodyFat] = useState('')

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const date = dayKey(timeNow())
    const weightKg = read(weight, WEIGHT_KG)
    const waistCm = read(waist, WAIST_CM)
    const bodyFatPct = read(bodyFat, BODY_FAT_PCT)
    const heightCm = Math.round(read(height, HEIGHT_CM) ?? savedHeightCm)
    const hasMeasurement = waistCm !== undefined || bodyFatPct !== undefined
    if (weightKg === undefined && !hasMeasurement && heightCm === savedHeightCm) {
      return toast('Enter a new number to save')
    }

    if (weightKg !== undefined) {
      if (!(await saveBodyLog({ date, weightKg }))) return
      setWeight('')
    }
    if (hasMeasurement) {
      const measurement = {
        date,
        ...(waistCm !== undefined && { waistCm }),
        ...(bodyFatPct !== undefined && { bodyFatPct }),
      }
      if (!(await saveMeasurement(measurement))) return
      setWaist('')
      setBodyFat('')
    }
    // Last, because a new height starts this form over.
    if (heightCm !== savedHeightCm && !(await saveProfile({ heightCm }))) return
    toast('Saved')
  }

  return (
    <form className="card" onSubmit={save}>
      <h2>Today’s check-in</h2>
      <p className="muted small">Fill in what you have. The rest can stay empty.</p>
      <div className="check-in-fields">
        <NumberField label="Body weight (kg)" placeholder="72.5" limits={WEIGHT_KG} value={weight} onChange={setWeight} />
        <NumberField label="Height (cm)" placeholder="172" step="1" limits={HEIGHT_CM} value={height} onChange={setHeight} />
        <NumberField label="Waist (cm)" placeholder="82" limits={WAIST_CM} value={waist} onChange={setWaist} />
        <NumberField label="Body fat (%)" placeholder="If you know it" limits={BODY_FAT_PCT} value={bodyFat} onChange={setBodyFat} />
      </div>
      <p className="muted small check-in-hint">
        Measure your waist at the top of your hip bones, after breathing out. With your height, it gives
        an estimate of your body fat.
      </p>
      <button className="solid wide">Save</button>
      <div className="looks">
        <Choice
          name="body-type"
          legend="3D body"
          options={BODY_TYPES}
          value={bodyType}
          onChange={(value) => saveProfile({ bodyType: value })}
        />
        <Choice
          name="skin-tone"
          legend="Skin"
          options={SKIN_TONES}
          value={skinTone}
          onChange={(value) => saveProfile({ skinTone: value })}
        />
      </div>
    </form>
  )
}

type NumberFieldProps = {
  label: string
  placeholder: string
  step?: string
  limits: Limits
  value: string
  onChange: (value: string) => void
}

function NumberField({ label, placeholder, step = '0.1', limits, value, onChange }: NumberFieldProps) {
  return (
    <label>
      {label}
      <input
        type="number"
        inputMode="decimal"
        step={step}
        {...limits}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  )
}
