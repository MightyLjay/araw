// Google sign-in, calendar and inbox. Events and emails go straight between Google and this browser.
// The calendar can be changed from here. Email is read-only, and only its headers: this permission
// can't open what an email says.
import { GOOGLE_CLIENT_ID } from './config.js';
import { addMonths, daysBetween, keyOf, shift } from './dates.js';

const EVENTS = 'https://www.googleapis.com/auth/calendar.events.owned';
const EVENTS_READ = 'https://www.googleapis.com/auth/calendar.events.owned.readonly';
const MAIL = 'https://www.googleapis.com/auth/gmail.metadata';
const CALENDAR_API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const MAIL_API = 'https://gmail.googleapis.com/gmail/v1/users/me';
const KEEP = 'araw.google';
const RECENT = 7; // days an email can wait before it stops being asked about

export const available = Boolean(GOOGLE_CLIENT_ID);

/* ---------- signing in ---------- */

let library = null;
/** Loads Google's sign-in script. Done ahead of the click so the browser doesn't block the window. */
export function prepare() {
  if (!available) return Promise.resolve();
  library ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.onload = resolve;
    script.onerror = () => { library = null; script.remove(); reject(new Error("Google's sign-in didn't load. Check your connection and any blockers.")); };
    document.head.append(script);
  });
  return library;
}

// Set when Araw's server keeps the sign-in: { on(), pass(), go(again) }. Without it, Google's own
// window gives this browser a pass, and has to be asked again every hour.
let server = null;
export const useServer = (s) => { server = s; };
export const served = () => Boolean(server?.on());

let last = null; // what the last pass allowed
function keep(value, seconds, granted) {
  last = { value, until: Date.now() + (Number(seconds) - 60) * 1000, calendar: granted(EVENTS) || granted(EVENTS_READ), write: granted(EVENTS), mail: granted(MAIL) };
  try { sessionStorage.setItem(KEEP, JSON.stringify(last)); } catch { /* asks again after a reload */ }
  return last;
}

let renewing = null;
/** A new pass from Araw's server, or null if you have to sign in first. */
export function renew() {
  if (!served()) return Promise.resolve(null);
  renewing ??= server.pass().then((p) => p && keep(p.value, p.seconds, (scope) => p.scope.split(' ').includes(scope))).finally(() => { renewing = null; });
  return renewing;
}
const latest = () => token() ?? (served() ? last : null);
export const canWrite = () => Boolean(latest()?.write);
/** False only when you left Gmail's box unticked. */
export const canReadMail = () => latest()?.mail !== false;

// Kept for this tab only, so a reload within the hour doesn't ask again.
export function token() {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEEP));
    return kept && kept.until > Date.now() ? kept : null;
  } catch { return null; }
}
export function forget() {
  last = null;
  try { sessionStorage.removeItem(KEEP); } catch { /* nothing was kept */ }
}

export async function signIn(again) {
  if (served()) {
    server.go(again);
    return new Promise(() => {}); // the page is leaving for Google
  }
  await prepare();
  return new Promise((resolve, reject) => {
    google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: `${EVENTS} ${MAIL}`,
      callback(answer) {
        if (answer.error) return reject(new Error(answer.error === 'access_denied' ? 'Google sign-in was cancelled.' : `Google said: ${answer.error_description || answer.error}`));
        const granted = (scope) => google.accounts.oauth2.hasGrantedAllScopes(answer, scope);
        resolve(keep(answer.access_token, answer.expires_in, granted));
      },
      error_callback(error) {
        reject(new Error(error.type === 'popup_failed_to_open' ? 'Your browser blocked the Google window. Allow pop-ups for this page and try again.' : 'The Google window was closed before it finished.'));
      },
    }).requestAccessToken({ prompt: '' });
  });
}

export function signOut() {
  const kept = token();
  forget();
  if (kept) prepare().then(() => google.accounts.oauth2.revoke(kept.value, () => {})).catch(() => {});
}

/* ---------- talking to Google ---------- */

export class Expired extends Error {}

async function call(kept, url, { method = 'GET', body } = {}) {
  const response = await fetch(url, {
    method, signal: AbortSignal.timeout(15000),
    headers: { Authorization: `Bearer ${kept.value}`, ...(body && { 'Content-Type': 'application/json' }) },
    ...(body && { body: JSON.stringify(body) }),
  });
  if (response.status === 204) return null;
  if (response.ok) return response.json().catch(() => null);
  if (response.status === 401) throw new Expired('Your Google sign-in has timed out.');
  const { error } = await response.json().catch(() => ({}));
  const why = JSON.stringify(error ?? '');
  if (/SERVICE_DISABLED|accessNotConfigured/.test(why)) throw new Error("Its API isn't turned on in the Google project yet.");
  if (/insufficient|ACCESS_TOKEN_SCOPE/i.test(why)) throw new Error("Araw doesn't have permission for that yet. Sign in again and tick every box.");
  if (response.status === 404 || response.status === 410) throw new Error("That event isn't in Google Calendar any more.");
  throw Object.assign(new Error(`Google answered ${response.status}. Try again in a minute.`), { status: response.status });
}

/** Every event that touches a month, written "2026-12". */
export async function readMonth(kept, month) {
  const midnight = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d).toISOString(); };
  const items = [];
  let page = '';
  do {
    const query = new URLSearchParams({ timeMin: midnight(`${month}-01`), timeMax: midnight(addMonths(`${month}-01`, 1)), singleEvents: 'true', orderBy: 'startTime', maxResults: '1000', ...(page && { pageToken: page }) });
    const answer = await call(kept, `${CALENDAR_API}?${query}`);
    items.push(...answer.items ?? []);
    page = answer.nextPageToken;
  } while (page);
  return toCalendar(items);
}

/** With an `id` of its own, an event can be sent twice without ending up on the calendar twice. */
export async function addEvent(kept, fields, id) {
  try {
    return toCalendar([await call(kept, CALENDAR_API, { method: 'POST', body: { ...(id && { id }), ...toGoogle(fields) } })])[0];
  } catch (error) {
    if (id && error.status === 409) return restoreEvent(kept, id); // it got there the first time
    throw error;
  }
}
export const changeEvent = async (kept, id, fields) => toCalendar([await call(kept, `${CALENDAR_API}/${encodeURIComponent(id)}`, { method: 'PATCH', body: toGoogle(fields, true) })])[0];
/** Google keeps a deleted event for a while, and this brings it back. */
export const restoreEvent = async (kept, id) => toCalendar([await call(kept, `${CALENDAR_API}/${encodeURIComponent(id)}`, { method: 'PATCH', body: { status: 'confirmed' } })])[0];
export const removeEvent = (kept, id) => call(kept, `${CALENDAR_API}/${encodeURIComponent(id)}`, { method: 'DELETE' });

const TABS = { primary: 'CATEGORY_PERSONAL', updates: 'CATEGORY_UPDATES', promotions: 'CATEGORY_PROMOTIONS', social: 'CATEGORY_SOCIAL' };
let address = null; // the signed-in address, asked for once
const me = async (kept) => {
  if (address?.token !== kept.value) address = { token: kept.value, email: (await call(kept, `${MAIL_API}/profile`)).emailAddress };
  return address.email;
};

/** One page of the inbox, newest first. Only headers are asked for. */
async function threads(kept, labels, { count, page }) {
  const query = new URLSearchParams([...labels.map((l) => ['labelIds', l]), ['maxResults', count], ...(page ? [['pageToken', page]] : [])]);
  const list = await call(kept, `${MAIL_API}/threads?${query}`);
  const headers = ['From', 'Subject', 'Date', 'List-Id', 'List-Unsubscribe', 'Auto-Submitted', 'Precedence'].map((name) => `metadataHeaders=${name}`).join('&');
  const found = list.threads ?? [];
  const full = new Array(found.length);
  let next = 0;
  // Five at a time keeps well inside Gmail's limits.
  await Promise.all(Array.from({ length: 5 }, async () => {
    while (next < found.length) { const i = next++; full[i] = await call(kept, `${MAIL_API}/threads/${encodeURIComponent(found[i].id)}?format=metadata&${headers}`); }
  }));
  return { threads: full, next: list.nextPageToken ?? null };
}

/** Emails where a person wrote last and is waiting for you. */
export async function readInbox(kept, today = new Date()) {
  // Primary first: promotions and updates can fill the newest 30 within a day or two.
  // Someone who has turned Gmail's tabs off may have nothing under Primary.
  const [email, primary] = await Promise.all([me(kept), threads(kept, ['INBOX', TABS.primary], { count: 30 })]);
  const found = primary.threads.length ? primary : await threads(kept, ['INBOX'], { count: 30 });
  return toEmails(found.threads, email, today);
}

/** One tab of the inbox as it is, with nothing filtered out. */
export async function readTab(kept, tab, page) {
  const [email, found] = await Promise.all([me(kept), threads(kept, ['INBOX', TABS[tab]], { count: 15, page })]);
  return { items: found.threads.flatMap((t) => toRow(t, email)), next: found.next };
}

/* ---------- turning Google's answers into a day ---------- */

const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dayName = (d) => d.toLocaleDateString('en', { weekday: 'long' });

// Google's event colours, grouped into Araw's four kinds, and the one Araw picks for each.
const KINDS = { 1: 'focus', 9: 'focus', 5: 'class', 6: 'class', 2: 'work', 7: 'work', 10: 'work', 3: 'personal', 4: 'personal', 11: 'personal' };
const COLOURS = { class: '5', work: '2', personal: '4', focus: '9' };

function kindOf(title) {
  if (/\b(class|lecture|lab|exam|quiz|midterms?|finals?|seminar|tutorial|thesis|study|school)\b/i.test(title)) return 'class';
  if (/\b(work|shift|meeting|stand-?up|sync|interview|client|review|call with|1:1|sprint)\b/i.test(title)) return 'work';
  return 'personal';
}

/** Turns Google's events into Araw's: a date, and minutes since that midnight. */
export function toCalendar(items) {
  return items
    .filter((e) => e.status !== 'cancelled' && e.eventType !== 'workingLocation' && !e.attendees?.some((a) => a.self && a.responseStatus === 'declined'))
    .map((e) => {
      const title = e.summary?.trim() || 'Busy';
      const event = {
        id: e.id, google: true, title, kind: KINDS[e.colorId] ?? kindOf(title), place: e.location, note: e.description, link: e.htmlLink,
        series: e.recurringEventId, task: e.extendedProperties?.private?.araw,
        // Changing these here could surprise other people, or isn't possible at all.
        locked: e.attendees?.some((a) => !a.self) ? 'Other people are invited, so change it in Google Calendar.'
          : (e.eventType ?? 'default') !== 'default' ? 'Google made this event, so it can only be changed there.' : undefined,
      };
      if (!e.start.dateTime) return { ...event, allDay: true, date: e.start.date, last: shift(e.end.date, -1) };
      const from = new Date(e.start.dateTime);
      const to = new Date(e.end.dateTime);
      const date = keyOf(from);
      const start = from.getHours() * 60 + from.getMinutes();
      const end = daysBetween(date, keyOf(to)) * 1440 + to.getHours() * 60 + to.getMinutes();
      return { ...event, date, start, end: Math.max(end, start + 15) };
    });
}

const RULES = { day: 'FREQ=DAILY', weekdays: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', week: 'FREQ=WEEKLY', month: 'FREQ=MONTHLY' };

/** The other way round. Only the fields given are sent, so a change never touches the rest. */
export function toGoogle(fields, patching = false) {
  const body = {};
  if ('title' in fields) body.summary = fields.title;
  if ('place' in fields) body.location = fields.place ?? '';
  if ('note' in fields) body.description = fields.note ?? '';
  if (fields.kind) body.colorId = COLOURS[fields.kind];
  if (fields.task) body.extendedProperties = { private: { araw: fields.task } };
  if (fields.repeat) body.recurrence = [`RRULE:${RULES[fields.repeat]}`];
  if (fields.date) {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const two = (n) => String(n).padStart(2, '0');
    const wall = (t) => `${shift(fields.date, Math.floor(t / 1440))}T${two(Math.floor((t % 1440) / 60))}:${two(t % 60)}:00`;
    // Google keeps the old kind of time unless it is cleared.
    const clear = (key) => (patching ? { [key]: null } : {});
    [body.start, body.end] = fields.allDay
      ? [fields.date, shift(fields.last ?? fields.date, 1)].map((date) => ({ date, ...clear('dateTime') }))
      : [fields.start, fields.end].map((t) => ({ dateTime: wall(t), timeZone, ...clear('date') }));
  }
  return body;
}

const AUTOMATED = /(^|[._+-])(no-?reply|do-?not-?reply|donotreply|notifications?|notify|alerts?|mailer(-daemon)?|newsletter|updates|billing|receipts?)([._+-]|@)/i;
// Codes and login checks often come from an ordinary-looking address, so the subject gives them away.
const SIGN_IN = /\b(security|verification|confirmation|access|one[- ]time|log[- ]?in|sign[- ]?in|pass)[- ]?(code|pin)\b|\b(log[- ]?in|sign[- ]?in) (request|link|attempt|alert)\b|\bsecurity alert\b|\bone[- ]time password\b|\botp\b|\bverify your\b|\breset your password\b|\bpassword reset\b/i;
const BULK = ['CATEGORY_PROMOTIONS', 'CATEGORY_SOCIAL', 'CATEGORY_UPDATES', 'CATEGORY_FORUMS', 'SPAM', 'TRASH'];

const gmailLink = (email, thread) => `https://mail.google.com/mail/?authuser=${encodeURIComponent(email ?? '')}#inbox/${encodeURIComponent(thread)}`;

/** The newest message of a thread: who sent it, when, and its headers. */
function newest(thread) {
  const last = thread.messages?.filter((m) => !m.labelIds?.includes('DRAFT')).at(-1);
  if (!last) return null;
  const header = (name) => last.payload?.headers?.find((h) => h.name.toLowerCase() === name)?.value ?? '';
  const [, name, inBrackets] = header('from').match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>/) ?? [];
  const address = (inBrackets ?? header('from')).trim().toLowerCase();
  const subject = header('subject').replace(/^((re|fwd?):\s*)+/i, '').trim() || 'No subject';
  return { id: last.id, header, address, from: name?.trim() || address, subject, labels: last.labelIds ?? [], at: new Date(Number(last.internalDate) || header('date')) };
}

function toRow(thread, email) {
  const m = newest(thread);
  if (!m) return [];
  return [{ id: m.id, from: m.labels.includes('SENT') ? 'You' : m.from, subject: m.subject, sent: m.at.getTime(), seen: !thread.messages.some((x) => x.labelIds?.includes('UNREAD')), link: gmailLink(email, thread.id) }];
}

/** Threads where a person wrote last, in the past week, and you haven't answered. */
export function toEmails(list, email, today) {
  const first = midnight(today);
  return list.flatMap((thread) => {
    const m = newest(thread);
    if (!m) return [];
    const { header, address, labels, at, from, subject } = m;
    const robot = AUTOMATED.test(address) || SIGN_IN.test(subject) || header('list-id') || header('list-unsubscribe') || /bulk|list|junk/i.test(header('precedence')) || /^auto/i.test(header('auto-submitted'));
    if (!address || robot || labels.includes('SENT') || address === email?.toLowerCase() || labels.some((l) => BULK.includes(l)) || !(at >= addDays(first, -RECENT))) return [];

    const short = subject.length > 60 ? `${subject.slice(0, 57).trimEnd()}…` : subject;
    return [{
      id: m.id, from, subject, needs: subject === 'No subject' ? 'your reply' : `a reply about “${short}”`,
      sent: at.getTime(), arrived: Math.floor((at - first) / 60000), since: at >= first ? null : dayName(at), minutes: 10,
      task: `Reply to ${from}`, body: [], link: gmailLink(email, thread.id),
    }];
  }).sort((a, b) => b.sent - a.sent);
}
