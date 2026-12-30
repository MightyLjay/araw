// The window for adding an event or changing one.
import { say, shift } from './dates.js';
import { $, closeBeside, plainNote, refocus } from './dom.js';

const toTime = (t) => `${String(Math.floor((t % 1440) / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
const toMinutes = (text) => { const [hours, minutes] = text.split(':').map(Number); return hours * 60 + minutes; };

/** save(event, fields) resolves to '' when it worked, or to what went wrong. */
export function createEditor({ save }) {
  const dialog = $('editor');
  const form = $('editor-form');
  const field = form.elements;
  let event = null;
  let before = null;
  let extra = {};
  let days = 0; // whole days it lasts on top of the two times
  let turn = 0; // goes up each time the window opens

  function read() {
    const allDay = field.allDay.checked;
    const when = allDay
      ? { allDay, date: field.date.value, last: field.last.value < field.date.value ? field.date.value : field.last.value }
      : { date: field.date.value, start: toMinutes(field.start.value), end: toMinutes(field.end.value) };
    if (!allDay && when.end <= when.start) when.end += 1440;
    if (!allDay) when.end += days * 1440;
    return { title: field.title.value.trim(), kind: field.kind.value, place: field.place.value.trim(), note: field.note.value.trim(), ...when };
  }

  function sync() {
    const allDay = field.allDay.checked;
    for (const el of form.querySelectorAll('[data-when]')) el.hidden = (el.dataset.when === 'all-day') !== allDay;
    const { date, end } = read();
    const later = allDay || !date || !(end >= 1440) ? 0 : Math.floor(end / 1440);
    $('ends-next').hidden = !later;
    $('ends-next').textContent = later === 1 ? 'The next day' : later ? `On ${say(shift(date, later), { weekday: 'long', month: 'short', day: 'numeric' })}` : '';
  }
  let length = 60;
  field.start.addEventListener('change', () => { if (field.start.value) field.end.value = toTime(toMinutes(field.start.value) + length); sync(); });
  field.end.addEventListener('change', () => { if (field.start.value && field.end.value) length = (toMinutes(field.end.value) - toMinutes(field.start.value) + 1440) % 1440 || 1440; sync(); });
  field.date.addEventListener('change', () => { if (field.last.value < field.date.value) field.last.value = field.date.value; sync(); });
  field.allDay.addEventListener('change', sync);
  $('editor-cancel').addEventListener('click', () => dialog.close());
  const changed = () => { const now = read(); return Object.keys(now).some((key) => (now[key] ?? null) !== (before[key] ?? null)); };
  closeBeside(dialog, () => !changed()); // what you typed isn't thrown away by a stray click

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const now = read();
    const problem = !now.title ? 'Give it a name.' : !now.date ? 'Pick a date.' : !now.allDay && !(now.start >= 0 && now.end > 0) ? 'Pick a start and an end time.' : '';
    $('editor-error').textContent = problem;
    if (problem) return (now.title ? field.date : field.title).focus();

    let fields = { ...now, ...extra };
    if (event) {
      // Only what changed is saved, and the parts of a time always go together.
      const same = (key) => (now[key] ?? null) === (before[key] ?? null);
      const moved = !['allDay', 'date', 'start', 'end', 'last'].every(same);
      fields = Object.fromEntries(['title', 'kind', 'place', 'note'].filter((key) => !same(key)).map((key) => [key, now[key]]));
      if (moved) Object.assign(fields, { allDay: Boolean(now.allDay), date: now.date, ...(now.allDay ? { last: now.last } : { start: now.start, end: now.end }) });
      if (!Object.keys(fields).length) return dialog.close();
    } else if (!field.repeat.closest('[hidden]') && field.repeat.value) fields.repeat = field.repeat.value;

    const button = $('editor-save');
    const { textContent } = button;
    const mine = turn;
    button.disabled = true;
    button.textContent = 'Saving…';
    const went = await save(event, fields);
    if (mine !== turn) return; // the window has been opened on something else since
    button.disabled = false;
    button.textContent = textContent;
    if (went) $('editor-error').textContent = went; else dialog.close();
  });

  return {
    /** Opens on an event, or on the fields a new one should start with. */
    open(target, { isNew, where, repeats }) {
      event = isNew ? null : target;
      turn++;
      const opener = document.activeElement?.dataset.key;
      // Saving can redraw what was clicked, so find it again.
      dialog.onclose = () => { turn++; if (document.activeElement === document.body || dialog.contains(document.activeElement)) refocus(opener); };
      extra = isNew && target.task ? { task: target.task } : {};
      form.reset();
      const start = target.start ?? 540;
      length = target.allDay ? 60 : (target.end ?? start + 60) - start;
      days = Math.floor((length - 1) / 1440);
      field.title.value = target.title ?? '';
      field.kind.value = target.kind ?? 'personal';
      field.allDay.checked = Boolean(target.allDay);
      field.date.value = target.date;
      field.last.value = target.last ?? target.date;
      field.start.value = toTime(start);
      field.end.value = toTime(start + length);
      field.place.value = target.place ?? '';
      field.note.value = plainNote(target.note);
      before = read();
      $('editor-title').textContent = isNew ? 'New event' : 'Edit event';
      $('editor-save').textContent = isNew ? 'Add to calendar' : 'Save';
      $('editor-where').textContent = where;
      $('editor-error').textContent = '';
      $('repeat-field').hidden = !repeats;
      $('editor-save').disabled = false;
      sync();
      dialog.showModal();
      field.title.focus();
      if (isNew && target.title) field.title.select();
    },
  };
}
