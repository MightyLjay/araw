// Mika's journal, for the sample. Made up, like everything else in it, and counted in days from the sample Tuesday.
import { calendar, sunrise, sunset } from './data.js';
import { addMonths, shift } from './dates.js';
import { eventsOn } from './record.js';
import { at } from './time.js';

const RAIN = { morning: [{ start: at(6), end: at(8, 30) }], noon: [{ start: at(11, 30), end: at(13, 30) }], evening: [{ start: at(16), end: at(19) }], long: [{ start: at(13), end: at(21) }] };

/** Mika's photos are pictures of Araw's own sea. */
const PHOTOS = { shower: [480, 600], moon: [520, 390], noon: [760, 570], sails: [720, 540] };
export const pictures = Object.fromEntries(Object.keys(PHOTOS).map((id) => [id, `photos/${id}.webp`]));
const photoOf = (id) => ({ id, w: PHOTOS[id][0], h: PHOTOS[id][1] });
const TAKEN = { '-2': 'shower', '-11': 'moon', '-18': 'noon' };

// day, mood, habits, high, rain, what was ticked off as [title, minutes, time], and what Mika wrote.
const days = [
  [-1, 4, 'rl', 32, null, [['Send Bea the outline', 15, at(11, 5)], ['Read chapter 6, trees', 60, at(15, 20)], ['Wash the uniform', 20, at(21, 10)]],
    'Study group ran long because nobody agreed on what a heap is. Jun drew one on the library window with a whiteboard marker and got told off.\n\nI think I finally get it, though.'],
  [-2, 4, 'rwl', 31, RAIN.evening, [["Fix Lola's radio", 15, at(14, 30)], ['Plan the week', 20, at(20, 15)]],
    "Lunch at Lola's. She made sinigang and asked twice if I'm eating. Her radio only needed new batteries. Walked home along the bay instead of taking the jeep, and got caught in the rain."],
  [-3, 4, 'r', 33, null, [['Laundry', 40, at(11)], ['Balance the Block 3B budget', 45, at(16, 40)]],
    'Slept until ten. The budget was off by ₱40, and I found it: someone paid twice. Nobody will ever know how good that felt.'],
  [-4, 5, 'rwl', 32, null, [['Write 300 words of chapter one', 90, at(17, 45)], ['Buy load', 5, at(18, 20)]],
    'Sat with chapter one all afternoon. It has a first sentence now, and I even like it.'],
  [-5, 4, 'wl', 30, RAIN.noon, [['Ask three teams about their data', 30, at(11, 40)], ['Return the library books', 15, at(14, 10)]],
    "Capstone fair. One team mapped evacuation routes, and they got their data by asking at the barangay hall, in person. Why didn't I think of that? Going there next week."],
  [-6, 3, 'rw', 31, null, [['Statistics problem set 5', 60, at(16, 30)], ['Pay Ate Rina back', 5, at(19)]]],
  [-7, 2, 'l', 28, RAIN.long, [['Submit Lab 4', 20, at(12, 30)], ['Print the consent forms', 10, at(15, 45)]],
    'Rain the whole shift. Eleven customers, and nine umbrellas left behind. Jun is starting a museum.'],
  [-8, 5, 'wl', 32, null, [['Clean the kitchen', 30, at(17, 10)]],
    'Movie with Bea. She cried and I didn\'t, and she is telling everyone it was the other way around.'],
  [-9, 4, 'rl', 31, null, [['Type in the last two recipes', 40, at(16)]],
    "Lola read the recipe book with a red pen. The adobo had too much vinegar, she says. She's right, I typed it twice."],
  [-10, 3, 'r', 30, RAIN.morning, [['Laundry', 40, at(10, 20)]]],
  [-11, 5, 'rw', 33, null, [['Draw the last barangay', 120, at(18, 30)], ['Back up the thesis folder', 10, at(22, 5)]],
    'All 12 barangays are on the map. It looks like a real thing now. I kept zooming in and out instead of going to sleep.'],
  [-12, 1, 'l', 30, RAIN.evening, [['Review for the quiz', 60, at(8, 20)]],
    'The quiz went badly. Trees again. Asked Prof. Villanueva for ten minutes and got thirty, plus a drawing I am keeping.'],
  [-13, 3, 'rwl', 31, null, [['Fix the menu on small phones', 45, at(17)], ['Water the plants', 10, at(18, 15)]]],
  [-14, 3, 'w', 32, null, [['Call the registrar', 10, at(13, 25)]],
    'Closed the shop alone for the first time. Forgot the lights in the back, went back, and then everything was fine.'],
  [-16, 4, 'rl', 28, RAIN.long, [["Scan Lola's photos", 60, at(15, 30)]],
    "It rained so hard we couldn't hear the TV, so Lola told me about the year the water reached the second step. I should write that down properly. It belongs in the thesis."],
  [-18, 5, 'wl', 33, null, [['Photos for the title page', 60, at(16, 20)], ['Answer the scholarship email', 15, at(19, 40)]],
    "Walked along the bay with Bea to take photos for the title page. None of them are good. One has a flag in the way, and that's the one we're using."],
  [-20, 2, 'r', 31, null, [['Clean the barangay boundaries', 180, at(17, 30)]],
    'Two barangays overlapped by one street. Fixed it, and then found the next one. My eyes hurt, but the file is clean.'],
  [-21, 3, 'rwl', 30, RAIN.evening, [['Submit Lab 3', 30, at(11, 50)]]],
  [-23, 4, 'rl', 32, null, [['Plan the week', 20, at(19, 30)]],
    "Lola beat me at cards, four times. She says the trick is to look sad when it's going well."],
  [-25, 5, 'w', 33, null, [['Get the rainfall data', 45, at(14, 40)], ['Thank-you note to the weather office', 10, at(15, 15)]],
    "Got the data! Ten years of rainfall, in a folder of scanned pages. So it isn't over yet, but it's in my hands."],
  [-27, 4, 'rwl', 31, null, [['Unpack the last box', 60, at(18)]],
    'New desk by the window. I can see the river from it if I stand up.'],
];

const HABITS = { r: ['read', 'Read 10 pages'], w: ['walk', 'Walk to class'], l: ['water', 'Eight glasses of water'] };

/** The whole journal as it would be kept: { "entry/2026-12-28": page, "day/2026-12-28": record }. */
export function memories(tuesday) {
  const events = calendar(tuesday);
  const found = Object.fromEntries(Object.values(HABITS).map(([id, name]) => [`habit/${id}`, { name, made: shift(tuesday, -27) }]));
  for (const [away, mood, kept, high, rains, done, text] of days) {
    const date = shift(tuesday, away);
    found[`day/${date}`] = {
      events: eventsOn(events, date), settled: true, weather: { high, sunrise, sunset, rains: rains ?? [], final: true },
      done: Object.fromEntries(done.map(([title, minutes, time], i) => [`m${away}-${i}`, { title, minutes, at: time }])),
    };
    found[`entry/${date}`] = { ...(text && { text }), ...(TAKEN[away] && { photo: photoOf(TAKEN[away]) }), mood, habits: Object.fromEntries([...kept].map((letter) => [HABITS[letter][0], true])) };
  }
  found[`entry/${addMonths(tuesday, -12)}`] = { photo: photoOf('sails'), text: 'Last day in the old room. Carried eleven boxes down four floors, and watched the boats from the roof one last time.' };
  found[`entry/${addMonths(tuesday, -1)}`] = { text: 'Told Prof. Villanueva I want to map where the water goes. “Good,” she said. “Now make it smaller.” It is still too big, but it is mine.' };
  return found;
}
