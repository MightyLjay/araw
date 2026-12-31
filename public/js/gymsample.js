// Mika's gym, for the sample. Made up, like everything else in it: five weeks of workouts before class, a weigh-in
// every day and a waist now and then, counted in days from the sample Tuesday.
import { shift } from './dates.js';

const ROUTINES = {
  Push: [['Bench press', 60, 4, 8], ['Overhead press', 40, 3, 8], ['Incline dumbbell press', 22, 3, 10], ['Lateral raise', 8, 3, 15], ['Triceps pushdown', 25, 3, 12]],
  Pull: [['Deadlift', 100, 3, 5], ['Pull-up', 0, 3, 8], ['Barbell row', 55, 3, 10], ['Face pull', 15, 3, 15], ['Barbell curl', 25, 3, 10], ['Hammer curl', 12, 2, 12]],
  Legs: [['Squat', 80, 4, 6], ['Romanian deadlift', 70, 3, 10], ['Leg press', 140, 3, 12], ['Leg curl', 35, 3, 12], ['Calf raise', 60, 4, 15], ['Hanging leg raise', 0, 3, 12]],
};
// Days before the Tuesday, and what it was. Legs came too short last week, so the weekly recap has something to say.
const DAYS = [[1, 'Push'], [2, 'Pull'], [5, 'Push'], [7, 'Pull'], [8, 'Legs'], [9, 'Push'], [10, 'Pull'], [12, 'Legs'], [13, 'Push'], [15, 'Pull'], [16, 'Legs'], [19, 'Push'], [20, 'Pull'], [21, 'Legs'], [23, 'Push'], [24, 'Pull'], [26, 'Legs'], [28, 'Push'], [29, 'Pull'], [30, 'Legs']];

/** A minute of a day by the clock on the wall, as a moment. */
const moment = (date, minute) => { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d, 0, minute).getTime(); };

/** The whole gym as it would be kept, see gym.js: { "workout/ID": workout, "body/2026-12-28": numbers, profile }. */
export function gymPages(tuesday) {
  const found = { profile: { heightCm: 172, restSeconds: 90, bodyType: 'male', skinTone: 'medium' } };
  for (const [i, [ago, name]] of DAYS.entries()) {
    const start = moment(shift(tuesday, -ago), 5 * 60 + 55 + (i % 4) * 5);
    const stronger = 1 + (30 - ago) * 0.004;
    found[`workout/sample-${ago}`] = {
      name, start, end: start + (50 + (i % 3) * 7) * 60000,
      exercises: ROUTINES[name].map(([exercise, kg, sets, reps]) => ({
        name: exercise, sets: Array.from({ length: sets }, (_, j) => ({ kg: Math.round((kg * stronger) / 2.5) * 2.5, reps: reps - (j === sets - 1 ? 1 : 0) })),
      })),
    };
  }
  for (let i = 0; i < 30; i++) found[`body/${shift(tuesday, i - 29)}`] = { weightKg: Math.round((74.2 - i * 0.055 + Math.sin(i * 1.7) * 0.25) * 10) / 10 };
  for (const [i, waistCm] of [82.6, 82.2, 81.9, 81.3, 81].entries()) found[`body/${shift(tuesday, (i - 4) * 7)}`].waistCm = waistCm;
  return found;
}
