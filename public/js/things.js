// Everything the search window can find: your events, to-dos, emails and projects.
import { nearName } from './dates.js';
import { lasting } from './planner.js';
import { clock, shortDuration } from './time.js';

const first = (text) => text[0].toUpperCase() + text.slice(1);
const list = (...parts) => first(parts.filter(Boolean).join(', '));

/** What repeats is listed once, at its next time, or else its last. */
function nextOnes(events, today, now) {
  const ahead = (e) => (e.last ?? e.date) > today || ((e.last ?? e.date) === today && (e.allDay || e.end > now));
  const order = [...events].sort((a, b) => a.date.localeCompare(b.date) || (a.start ?? 0) - (b.start ?? 0));
  const kept = new Map();
  for (const e of order.filter(ahead)) if (!kept.has(e.title)) kept.set(e.title, e);
  for (const e of order.filter((x) => !ahead(x)).reverse()) if (!kept.has(e.title)) kept.set(e.title, e);
  return [...kept.values()].sort((a, b) => ahead(b) - ahead(a) || a.date.localeCompare(b.date) || (a.start ?? 0) - (b.start ?? 0));
}

/**
 * `emails` wait for an answer and `mail` is the rest, as { ...email, tab }. `go` has event(e), task(id), email(id, tab) and project(id).
 * What matters most comes first, as equal matches stay in this order.
 */
export function thingsFrom({ today, now, events, tasks, done, emails, mail, projects }, go) {
  const kinds = { class: 'class', work: 'work', personal: 'personal', focus: 'focus to do' };
  const theirs = (m, tab) => ({ title: m.from, subject: m.subject, detail: list(m.subject, tab === 'answer' && 'needs an answer'), icon: 'inbox', words: 'email inbox', run: () => go.email(m.id, tab) });
  const waiting = new Set(emails.map((m) => m.id));
  const [open, ticked] = [tasks.filter((t) => !done[t.id]), tasks.filter((t) => done[t.id])];
  const asRow = (t) => ({
    title: t.title, icon: 'task', words: 'to do task', run: () => go.task(t.id),
    detail: done[t.id] ? 'Done' : list('to do', lasting(t) && shortDuration(t.minutes), t.due != null ? (t.due >= 1380 ? 'due tonight' : `due by ${clock(t.due)}`) : t.dueDay && `due ${t.dueDay}`),
  });
  return [
    ...open.map(asRow),
    ...emails.map((m) => theirs(m, 'answer')),
    ...nextOnes(events, today, now).map((e) => ({
      title: e.title, detail: list(nearName(e.date, today), e.allDay ? 'all day' : clock(e.start), e.place), icon: `event ${e.kind}`, words: `${e.place ?? ''} ${kinds[e.kind] ?? ''} event calendar`, run: () => go.event(e),
    })),
    ...projects.map((p) => ({ title: p.name, detail: p.state === 'waiting' ? 'Project, waiting for you' : 'Project', icon: 'projects', words: 'project boat', run: () => go.project(p.id) })),
    ...projects.flatMap((p) => (p.steps ?? []).filter((s) => !s.done).map((s) => ({ title: s.text, detail: `Next step of ${p.name}`, icon: 'projects', words: `${p.name} step`, run: () => go.project(p.id) }))),
    ...mail.filter((m) => !waiting.has(m.id)).map((m) => theirs(m, m.tab)),
    ...ticked.map(asRow),
  ];
}
