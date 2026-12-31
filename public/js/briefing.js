// Writes the briefing from the calendar, inbox, tasks and weather at a given minute.
// Each sentence is a list of parts. A part is a string, or { ref, id, text } for
// words that point at something on the page.
import { dayName } from './dates.js';
import { allDayOn, busy, onDay } from './events.js';
import { clock, duration } from './time.js';
import { byUrgency, findSlot, freeTime, planned } from './planner.js';
import { nextRain } from './weather.js';

const eventRef = (e, text) => ({ ref: 'event', id: e.id, text });
const taskRef = (t, text) => ({ ref: 'task', id: t.id, text });
const emailRef = (m, text) => ({ ref: 'email', id: m.id, text });
const noun = (e) => e.noun ?? e.title;
const capital = (s) => s[0].toUpperCase() + s.slice(1);

export function greeting(now) {
  return now < 12 * 60 ? 'Good morning' : now < 18 * 60 ? 'Good afternoon' : 'Good evening';
}

/** When something that is on now ends. It can be tomorrow, or days away. */
const until = ({ start, end, ends = end }) => (ends > 2880 || (start <= 0 && ends >= 1440) ? 'for the rest of the day.' : `until ${clock(ends)}.`);

/** The one line that says what is happening now, or what comes next. */
export function headline({ now, events, allDay = [], tasks, done, plan, blind }) {
  const current = events.find((e) => e.start <= now && now < e.end);
  if (current) {
    return current.during
      ? [eventRef(current, current.during), ` ${until(current)}`]
      : [eventRef(current, current.title), `, ${until(current)}`];
  }
  const slot = planned(tasks, plan).find((s) => !done[s.id] && s.start <= now && now < s.end);
  if (slot) return [taskRef(slot, slot.title), `, until ${clock(slot.end)}.`];

  const next = events.filter((e) => e.start > now).sort((a, b) => a.start - b.start)[0];
  if (!next && !events.length && allDay.length) return [eventRef(allDay[0], allDay[0].title), ', all day.'];
  if (!next) return events.length ? ['Nothing else on the calendar today.'] : blind ?? ['Nothing on the calendar today.'];
  const wait = next.start - now;
  if (wait <= 90) return [eventRef(next, capital(noun(next))), ` ${wait < 1 ? 'starts now' : `starts in ${duration(wait)}`}.`];
  return ["You're free until ", eventRef(next, noun(next)), ` at ${clock(next.start)}.`];
}

/** What is on all day, unless the headline says it already. */
function allDaySentence(state) {
  const said = headline(state).map((p) => p.id);
  const [first, second, ...more] = (state.allDay ?? []).filter((e) => !said.includes(e.id));
  if (!first) return null;
  const others = more.length ? [', ', eventRef(second, second.title), ` and ${more.length} more`] : second ? [' and ', eventRef(second, second.title)] : [];
  return ['All day today: ', eventRef(first, first.title), ...others, '.'];
}

export const waiting = (emails, answered, now) => emails.filter((m) => m.arrived <= now && !answered[m.id]);

function emailSentence({ now, events, emails, answered }) {
  const open = waiting(emails, answered, now);
  if (!open.length) return null;
  const today = open.filter((m) => m.due != null).sort((a, b) => a.due - b.due);
  const first = today.find((m) => m.due > now) ?? today[0];
  const others = open.length - 1;
  const more = others ? (others === 1 ? ' One more email needs a reply.' : ` ${others} more emails need a reply.`) : '';
  if (!first && !open[0].dueDay) return [emailRef(open[0], open[0].from), ` is waiting for ${open[0].needs}.${more}`];
  if (!first) {
    return [emailRef(open[0], open[0].from), ` is waiting for ${open[0].needs}, but not until ${open[0].dueDay}.`];
  }
  if (first.due <= now) {
    return [emailRef(first, first.from), ` wanted ${first.needs} by ${clock(first.due)}. A late reply still helps.`];
  }
  // A deadline inside an event really means "before that event starts".
  const blocker = events.find((e) => e.start > now && e.start < first.due && first.due <= e.end);
  const parts = [emailRef(first, first.from), ` needs ${first.needs} by ${clock(first.due)}`];
  if (blocker) parts.push(', so reply before ', eventRef(blocker, noun(blocker)), ' starts');
  parts.push(`.${more}`);
  return parts;
}

function taskSentence({ now, events, tasks, done, plan }) {
  if (tasks.length && tasks.every((t) => done[t.id])) return ['Every task is done.'];
  const open = tasks.filter((t) => !done[t.id] && !t.at).sort(byUrgency); // the rest already have a time
  if (!open.length) return null;
  const slots = planned(tasks, plan).filter((s) => !done[s.id]);
  const enough = (t) => (t.phrase ? ['enough to ', taskRef(t, t.phrase)] : ['enough for ', taskRef(t, t.title)]);

  const slipped = slots.find((s) => s.end <= now);
  if (slipped) {
    const again = findSlot(slipped, events, slots.filter((s) => s.id !== slipped.id), now);
    return [taskRef(slipped, slipped.title), ` was planned for ${clock(slipped.start)} and isn't ticked off.`,
      again != null ? ` There's room again at ${clock(again)}.` : " There's no room left for it today."];
  }
  const ahead = slots.find((s) => s.start > now);
  if (ahead) return [taskRef(ahead, ahead.title), ` is planned for ${clock(ahead.start)}.`];
  if (slots.length) return null; // the headline already names the task in progress

  const top = open[0];
  if (top.due == null) return null;
  const start = findSlot(top, events, slots, now);
  if (start == null) return [`There's no gap left today long enough for `, taskRef(top, top.title), ` (${duration(top.minutes)}).`];
  const gap = freeTime(events, slots, now).find((g) => g.start === start);
  const when = gap.start - now <= 10 ? ' free now, ' : ` free from ${clock(gap.start)}, `;
  return [`You have ${duration(gap.end - gap.start)}${when}`, ...enough(top), '.'];
}

function rainSentence({ now, events, rains, dry }) {
  if (dry) return now < 18 * 60 ? ['No rain expected today.'] : null;
  const rain = nextRain(rains, now);
  if (!rain) return rains.length && now < 18 * 60 ? ['No more rain expected today.'] : null;
  if (now >= rain.start && rain.end >= 24 * 60) return ["Rain isn't expected to stop tonight."];
  if (now >= rain.start) return [`Rain should stop around ${clock(rain.end)}.`];
  const next = events.find((e) => e.start >= rain.start && e.start < rain.end);
  return next
    ? [`Rain starts around ${clock(rain.start)}, before `, eventRef(next, noun(next)), ', so take an umbrella.']
    : [`Rain starts around ${clock(rain.start)}.`];
}

function closingSentence({ now, events, tasks, done, tomorrow }) {
  if (now < 20 * 60 || !tomorrow) return null;
  const finished = tasks.filter((t) => done[t.id]).length;
  const start = `Tomorrow starts at ${clock(tomorrow.time)} with ${tomorrow.text}.`;
  return [finished && finished < tasks.length ? `You finished ${finished} of ${tasks.length} tasks. ${start}` : start];
}

/** Once the sun is down, there is a day to look back at. */
export const isOver = ({ now, sunset }) => now >= sunset;
const lookBackSentence = (state) => (isOver(state) ? [{ ref: 'evening', id: 'today', text: 'Look back at today' }, '.'] : null);

export function briefing(state) {
  return {
    greeting: greeting(state.now),
    headline: headline(state),
    sentences: [emailSentence(state), allDaySentence(state), taskSentence(state), rainSentence(state), closingSentence(state), lookBackSentence(state)].filter(Boolean),
  };
}

const listed = (names) => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** What to know about the week on screen: the full day, the free one, and the rain. */
export function weekBriefing({ days, today, now, events, light, blind }) {
  const WAKING = [8 * 60, 22 * 60];
  const ahead = days.filter((d) => d >= today).map((date) => {
    const from = date === today ? Math.max(now, WAKING[0]) : WAKING[0];
    const list = onDay(events, date);
    return { date, name: date === today ? 'today' : dayName(date), whole: allDayOn(events, date), booked: busy(list, date === today ? now : 0, 1440), free: Math.max(0, WAKING[1] - from) - busy(list, from, WAKING[1]) };
  });
  if (!ahead.length) return '';
  const full = [...ahead].sort((a, b) => b.booked - a.booked)[0];
  // A day with something on all day isn't a free one, even with nothing booked by the hour.
  const open = ahead.filter((d) => !d.whole.length).sort((a, b) => b.free - a.free)[0] ?? full;
  const trips = [...new Set(ahead.flatMap((d) => d.whole))];
  const hours = (min) => { if (min < 60) return duration(min); const n = Math.round(min / 30) / 2; return `${n} ${n === 1 ? 'hour' : 'hours'}`; };
  const wet = ahead.filter(({ date }) => light(date).rains.some((r) => date > today || r.end > now)).map((d) => d.name);
  const parts = [];
  // Without your calendar, an empty week may not be a free one.
  if (!full.booked && trips.length) parts.push(`${trips.length === 1 ? trips[0].title : `${trips.length} all-day events`} and nothing else ${days[0] >= today ? 'this week' : 'for the rest of this week'}.`);
  else if (!full.booked) blind || parts.push(days[0] >= today ? 'Nothing is booked this week.' : 'Nothing is booked for the rest of this week.');
  else {
    parts.push(`${capital(full.name)} is ${full.name === 'today' ? 'your' : 'the'} fullest day, with ${hours(full.booked)} booked.`);
    if (open !== full) parts.push(open.booked ? `${capital(open.name)} has the most room, ${hours(open.free)} between 8 am and 10 pm.` : `${capital(open.name)} is completely free.`);
  }
  if (full.booked && trips.length) {
    const day = ahead.find((d) => d.whole.includes(trips[0])).name;
    parts.push(trips.length === 1 ? `${day === 'today' ? 'All day today' : `On ${day}`}: ${trips[0].title}.` : `${trips.length} events last all day.`);
  }
  if (wet.length) parts.push(`Expect rain ${wet[0] === 'today' ? '' : 'on '}${listed(wet)}.`);
  return parts.join(' ');
}

/** What to answer first. */
export function inboxBriefing({ emails, answered, now }) {
  const open = waiting(emails, answered, now);
  if (!open.length) return '';
  const first = open.filter((m) => m.due > now).sort((a, b) => a.due - b.due)[0];
  const count = open.length === 1 ? 'One email needs an answer' : `${open.length} emails need an answer`;
  return first && open.length > 1 ? `${count}. Start with ${first.from}, who needs it by ${clock(first.due)}.` : first ? `${count}, by ${clock(first.due)}.` : `${count}.`;
}

export const plain = (parts) => parts.map((p) => (typeof p === 'string' ? p : p.text)).join('');
