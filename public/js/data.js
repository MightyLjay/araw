// The sample day. Mika, the people and the places are all made up.
import { shift } from './dates.js';
import { at } from './time.js';

export const person = 'Mika';
export const weekday = 'Tuesday';
export const opensAt = at(7, 40);
export const sunrise = at(6, 5);
export const sunset = at(17, 35);
export const rains = [{ start: at(16), end: at(18) }];

// noun: how the briefing names the event. during: how it says you are in it.
export const events = [
  { id: 'ds', kind: 'class', title: 'Data Structures', start: at(9), end: at(10, 30), noun: 'Data Structures', during: "You're in Data Structures", place: 'Room 402', note: 'Trees and heaps. Bring the lab handout.' },
  { id: 'thesis', kind: 'class', title: 'Thesis check-in', start: at(11), end: at(12), noun: 'your thesis check-in', during: "You're with Prof. Villanueva", place: 'Faculty room, 3rd floor', note: 'Agree on one of the three titles.' },
  { id: 'lunch', kind: 'personal', title: 'Lunch with Bea', start: at(12), end: at(13), noun: 'lunch with Bea', during: "You're at lunch with Bea", place: 'Canteen', note: 'Split up the slides for Thursday.' },
  { id: 'shift', kind: 'work', title: 'Shift at Kanto Coffee', start: at(16, 30), end: at(20), noun: 'your shift', during: "You're on shift", place: 'Kanto Coffee', note: 'Closing with Jun.' },
  { id: 'home', kind: 'personal', title: 'Call home', start: at(20, 45), end: at(21, 30), noun: 'your call home', during: "You're on the phone with home", place: 'Phone', note: "Ask how Lola's check-up went." },
];

// due is a time today; dueDay is a later day. phrase finishes the sentence "enough to ...".
export const tasks = [
  { id: 'lab', title: 'Finish the lab report', phrase: 'finish the lab report', minutes: 90, due: at(23, 59) },
  { id: 'bill', title: 'Pay the internet bill', phrase: 'pay the internet bill', minutes: 10, due: at(23, 59) },
  { id: 'forms', title: 'Pick up the printed forms', phrase: 'pick up the printed forms', minutes: 20, dueDay: 'Wednesday', rank: 1 },
  { id: 'quiz', title: "Review for Thursday's quiz", phrase: "review for Thursday's quiz", minutes: 60, dueDay: 'Thursday', rank: 2 },
  { id: 'resume', title: 'Update résumé for the internship fair', phrase: 'update your résumé', minutes: 45, dueDay: 'Friday', rank: 3 },
  { id: 'plants', title: "Water Lola's plants", phrase: "water Lola's plants", minutes: 10 },
];

// arrived is when the email lands today; negative means it came yesterday.
export const emails = [
  {
    id: 'titles', from: 'Prof. Villanueva', subject: 'Thesis titles', needs: 'your three thesis titles', arrived: at(6, 52), due: at(11), minutes: 15,
    task: 'Send three thesis titles',
    body: ['Good morning, Mika. Please send me your three title options before we meet at 11, so I can read them first.', 'One line each is enough.'],
  },
  {
    id: 'saturday', from: 'Jun at Kanto Coffee', subject: 'Can you cover Saturday morning?', needs: 'a yes or no about Saturday', arrived: -166, due: at(20), minutes: 5,
    task: 'Tell Jun about Saturday',
    body: ["Carlo is away this Saturday. Could you take 7 to 11? It's fine if you can't, I just need to know by the end of your shift."],
  },
  {
    id: 'scholar', from: 'Scholarship Office', subject: 'One form is missing', needs: 'your certificate of enrollment', arrived: at(7, 15), dueDay: 'Wednesday', minutes: 15,
    task: 'Send the certificate of enrollment',
    body: ['Your renewal is almost complete. We still need your certificate of enrollment by Wednesday, 5:00 pm.', 'You can reply to this email with a photo or a scan.'],
  },
  {
    id: 'fair', from: 'Internship Fair', subject: 'Confirm your interview slot', needs: 'a yes to your Friday interview', arrived: at(14, 10), due: at(18), minutes: 5,
    task: 'Confirm the Friday interview',
    body: ['We have you down for Friday at 10:20 am. Please confirm by 6:00 pm today or the slot goes to the next person.'],
  },
];

// Everything else on the calendar, counted in days from the sample Tuesday.
const [CLASS, WORK, PERSONAL] = ['class', 'work', 'personal'];
const weekly = [
  [-1, CLASS, 'Software Engineering', at(8, 30), at(10), 'Room 301'],
  [-1, CLASS, 'Statistics', at(13), at(14, 30), 'Room 205'],
  [0, CLASS, 'Data Structures', at(9), at(10, 30), 'Room 402'],
  [0, WORK, 'Shift at Kanto Coffee', at(16, 30), at(20), 'Kanto Coffee'],
  [0, PERSONAL, 'Call home', at(20, 45), at(21, 30), 'Phone'],
  [1, CLASS, 'Software Engineering', at(8, 30), at(10), 'Room 301'],
  [1, CLASS, 'Statistics', at(13), at(14, 30), 'Room 205'],
  [2, CLASS, 'Data Structures', at(9), at(10, 30), 'Room 402'],
  [2, WORK, 'Shift at Kanto Coffee', at(16, 30), at(20), 'Kanto Coffee'],
  [5, PERSONAL, "Lunch at Lola's", at(11, 30), at(14), "Lola's house"],
];
const once = [
  [-8, PERSONAL, 'Movie with Bea', at(19), at(21, 30), 'Cinema 2'],
  [-5, CLASS, 'Capstone fair', at(9), at(12), 'Main lobby'],
  [-1, CLASS, 'Study group', at(16), at(18), 'Library, 2nd floor', 'Trees and heaps before the quiz.'],
  [2, CLASS, 'Group presentation', at(13), at(14), 'Room 402', 'Bea opens, Mika closes.'],
  [3, WORK, 'Internship fair', at(10), at(12), 'University gym', 'Bring two copies of the résumé.'],
  [3, PERSONAL, 'Film night', at(19), at(21, 30), "Bea's place"],
  [4, PERSONAL, 'Basketball', at(16), at(18), 'Covered court'],
  [8, PERSONAL, 'Dentist', at(15, 30), at(16, 30), 'Dr. Santos'],
  [9, CLASS, 'Statistics midterm', at(15), at(16, 30), 'Room 205'],
  [10, WORK, 'Extra shift', at(8), at(12), 'Kanto Coffee'],
  [17, CLASS, 'Thesis defense practice', at(14), at(16), 'Faculty room, 3rd floor'],
];
const allDay = [
  [1, 1, CLASS, 'Enrollment form due'],
  [10, 10, CLASS, 'Thesis draft due'],
  [11, 12, PERSONAL, 'Batangas trip'],
  [20, 20, PERSONAL, "Bea's birthday"],
];

/** The sample calendar, built around the given Tuesday. */
export function calendar(tuesday) {
  const make = (id, days, [kind, title, start, end, place, note]) => ({ id, kind, title, date: shift(tuesday, days), start, end, place, note });
  const quizDay = 2;
  return [
    ...events.map((e) => ({ ...e, date: tuesday })),
    ...[-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8].flatMap((week) => weekly.flatMap(([day, ...rest], i) => {
      const days = week * 7 + day;
      if (days === 0) return []; // the sample day itself is written out above
      const event = make(`w${i}.${week}`, days, rest);
      return [days === quizDay && rest[1] === 'Data Structures' ? { ...event, title: 'Data Structures quiz' } : event];
    })),
    ...once.map(([days, ...rest], i) => make(`o${i}`, days, rest)),
    ...allDay.map(([from, to, kind, title], i) => ({ id: `a${i}`, kind, title, allDay: true, date: shift(tuesday, from), last: shift(tuesday, to) })),
  ];
}

const wet = { [-1]: [], 0: rains, 1: [], 2: [{ start: at(13), end: at(16) }], 3: [], 4: [{ start: at(6), end: at(8) }], 5: [], 6: [{ start: at(17), end: at(20) }] };
const highs = { [-1]: 32, 0: 31, 1: 32, 2: 29, 3: 31, 4: 30, 5: 33, 6: 29 };
/** The sample forecast, by date. */
export const forecast = (tuesday) => Object.fromEntries(Object.keys(wet).map((n) => [shift(tuesday, Number(n)), { sunrise, sunset, rains: wet[n], high: highs[n] }]));

// The other inbox tabs. sent is minutes from the start of the sample day.
export const mail = {
  primary: [
    { id: 'p1', from: 'Bea', subject: 'Slides for Thursday, first half', sent: at(6, 20),
      body: ['Slides 1 to 6 are done. Yours start at 7, right after the map.', 'Tell me at lunch if you want to swap the order.'] },
    { id: 'p2', from: 'Ate Rina', subject: "Photos from Lola's birthday", sent: at(-5, 10), seen: true,
      body: ['Lola keeps asking for these, so here they are. The one with the cake is her favorite.', "Call home tonight. She'll be there."] },
    { id: 'p3', from: 'Prof. Abad', subject: 'No room change for Statistics', sent: at(-9), seen: true,
      body: ['Statistics stays in Room 205 this week. The midterm next week is in Room 205 too.', 'Please ignore the notice by the elevator.'] },
  ],
  updates: [
    { id: 'u1', from: 'University Library', subject: 'Two books are due on Friday', sent: at(7),
      body: ['Introduction to Algorithms and Maps That Matter are due on Friday. You can renew each of them once, online.'] },
    { id: 'u2', from: 'Internet provider', subject: 'Your bill is ready', sent: at(5, 30),
      body: ["This month's bill is ₱1,299, due tonight at 11:59 pm."] },
    { id: 'u3', from: 'Kanto Coffee', subject: 'Schedule for next week', sent: at(-6), seen: true,
      body: ["You're on Tuesday and Thursday, 4:30 to 8:00 pm, closing with Jun.", 'Tell us by Friday if you need to swap.'] },
    { id: 'u4', from: 'Student Portal', subject: 'Grades for Lab 4 are posted', sent: at(-10), seen: true,
      body: ['Lab 4: 47 out of 50. Lab 5 is due tonight at 11:59 pm.'] },
  ],
  promotions: [
    { id: 'm1', from: 'Bookstore', subject: '20% off notebooks this week', sent: at(6),
      body: ['Dotted, lined and plain. Until Saturday, at every branch.'] },
    { id: 'm2', from: 'Print shop', subject: 'Thesis binding, ready in a day', sent: at(-8), seen: true,
      body: ['Hardbound in one day, softbound while you wait. Bring your file on a USB stick or send us a link.'] },
  ],
  social: [
    { id: 's1', from: 'Block 3B', subject: 'Jun shared an album with the group', sent: at(-3),
      body: ['“Study group at the library.” 14 photos.'] },
    { id: 's2', from: 'Film Club', subject: 'New post: what should we watch Friday?', sent: at(-7), seen: true,
      body: ["Three choices so far, and voting closes Thursday night. Film night starts at 7:00 pm at Bea's place."] },
  ],
};

// Mika's projects, for the sample. Also made up.
const steps = (done, open, more = []) => [...done.map((text) => ({ text, done: true })), ...open.map((text) => ({ text, done: false })), ...more.map((text) => ({ text, done: false, later: true }))];
export const projects = [
  { id: 'flood', name: 'Thesis: flood map', repo: 'mika/flood-map', hoursAgo: 1.5, state: 'waiting', questions: ['Which of the three titles should the outline follow?'], recap: 'The map loads all 12 barangays and colours them by water level. The outline is drafted up to chapter two.', change: { text: 'Colour barangays by water level' },
    steps: steps(['Collect ten years of rainfall data', 'Clean the barangay boundaries', 'Draw all 12 barangays', 'Colour them by water level', 'Outline chapters one and two'], ['Pick a title', 'Add the evacuation centres', 'Test it with Prof. Villanueva', 'Write chapter three'], ['Text alerts when the river rises']) },
  { id: 'menu', name: 'Kanto Coffee menu', repo: 'mika/kanto-menu', hoursAgo: 0.1, state: 'quiet', recap: 'Prices and photos are in. Only the printable version is left.', change: { text: 'Fit the menu on one A4 page', branch: 'print' },
    steps: steps(['Photos of every drink', 'Prices from the new list', 'Menu page for phones', 'QR code for the tables', 'Sold-out switch for the staff'], ['Printable version']) },
  { id: 'cards', name: 'Study cards', repo: 'mika/study-cards', hoursAgo: 20, state: 'quiet', recap: 'Cards flip, and wrong answers come back sooner.', change: { text: 'Bring wrong answers back sooner' },
    steps: steps(['Cards that flip', 'Wrong answers come back sooner'], ['Type in the Statistics deck', 'Keep score for each deck', 'Share a deck with a link']) },
  { id: 'film', name: 'Film Club site', repo: 'mika/film-club', hoursAgo: 68, state: 'quiet', recap: 'The schedule page works on phones. Nothing is online yet.', change: { text: 'Make the schedule fit a phone' },
    steps: steps(['Schedule page'], ['Past screenings', 'Sign-up form', 'Put it online']) },
  { id: 'folio', name: 'Portfolio', repo: 'mika/portfolio', hoursAgo: 118, state: 'quiet', recap: 'Three projects are written up. The internship fair is on Friday, so the résumé link comes next.', change: { text: 'Write up the flood map' },
    steps: steps(['Front page', 'Write up three projects', 'Make it load fast', 'Check it with a screen reader'], ['Add the résumé link', 'Ask two friends to read it']) },
  { id: 'recipes', name: "Lola's recipes", repo: 'mika/lolas-recipes', hoursAgo: 220, state: 'quiet', recap: 'All eleven recipes are typed in, and Lola has read every one.', change: { text: 'Fix the vinegar in the adobo' },
    steps: steps(['Type in eleven recipes', 'Photos of the finished dishes', 'Let Lola check every one', 'Print the book'], []) },
  { id: 'budget', name: 'Block 3B budget', hoursAgo: 390, state: 'quiet', recap: 'The sheet adds up. It was last used for the field trip.' },
];
