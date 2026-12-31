import { useState, type FormEvent } from 'react'
import { EXERCISES } from '../../data/exercises'
import { saveExercise } from '../../saving/actions'
import { MUSCLE_NAMES, MUSCLES } from '../../lib/muscles'
import type { Exercise, Muscle } from '../../types'
import { Sheet } from '../../ui/Sheet'

type Props = {
  customExercises: Exercise[]
  onPick: (name: string) => void
  onClose: () => void
}

export function ExercisePicker({ customExercises, onPick, onClose }: Props) {
  const [search, setSearch] = useState('')
  const [newName, setNewName] = useState('')
  const [newMuscle, setNewMuscle] = useState<Muscle>('chest')

  const all = [...EXERCISES, ...customExercises]
  const query = search.trim().toLowerCase()
  const matches = all.filter(
    (e) =>
      e.name.toLowerCase().includes(query) ||
      e.primary.some((m) => MUSCLE_NAMES[m].toLowerCase().includes(query)),
  )
  const groups = MUSCLES.map((muscle) => ({
    muscle,
    exercises: matches.filter((e) => e.primary[0] === muscle),
  })).filter((group) => group.exercises.length > 0)

  const addCustom = async (event: FormEvent) => {
    event.preventDefault()
    const name = newName.trim().replace(/\s+/g, ' ')
    if (!name) return
    const existing = all.find((e) => e.name.toLowerCase() === name.toLowerCase())
    if (existing) return onPick(existing.name)
    if (await saveExercise({ name, primary: [newMuscle], secondary: [] })) onPick(name)
  }

  return (
    <Sheet title="Add exercise" onClose={onClose}>
      <input
        type="search"
        value={search}
        placeholder="Search exercises or muscles"
        aria-label="Search exercises"
        onChange={(event) => setSearch(event.target.value)}
      />

      {groups.map(({ muscle, exercises }) => (
        <section key={muscle} className="picker-group">
          <h3>{MUSCLE_NAMES[muscle]}</h3>
          {exercises.map((e) => (
            <button key={e.name} type="button" onClick={() => onPick(e.name)}>
              {e.name}
              <small>{e.primary.map((m) => MUSCLE_NAMES[m]).join(', ')}</small>
            </button>
          ))}
        </section>
      ))}
      {groups.length === 0 && (
        <p className="muted picker-empty">No match. Add it as your own exercise below.</p>
      )}

      <details className="custom-exercise">
        <summary>Add your own exercise</summary>
        <form onSubmit={addCustom}>
          <label>
            Name
            <input
              type="text"
              maxLength={50}
              required
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
            />
          </label>
          <label>
            Main muscle
            <select
              value={newMuscle}
              onChange={(event) => setNewMuscle(event.target.value as Muscle)}
            >
              {MUSCLES.map((m) => (
                <option key={m} value={m}>
                  {MUSCLE_NAMES[m]}
                </option>
              ))}
            </select>
          </label>
          <button className="solid">Add exercise</button>
        </form>
      </details>
    </Sheet>
  )
}
