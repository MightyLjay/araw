// Your own day: today's date, live weather, and Google when it is connected.
import { keyOf, monthOf, shift } from './dates.js';
import * as google from './google.js';
import { cityOf, fetchWeather, findCity, samePlace } from './weather.js';
import * as store from './store.js';

const MANILA = { name: 'Manila', lat: 14.6, lon: 121 };

/** `account` is Araw's own server, when there is one. */
export function createMine(onChange, account) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const guess = store.setting('near'); // the city your time zone is named after, until you pick one
  let city = store.setting('city') ?? (guess?.zone === zone ? guess.place : MANILA);
  let sure = zone === 'Asia/Manila' || Boolean(store.setting('city')) || guess?.zone === zone;
  let weather = null;
  let weatherState = 'loading'; // loading, ready, failed
  let months = new Map(); // "2026-12" -> its events, for the months that have been read
  let emails = [];
  let tabs = {}; // the other inbox tabs, read when they are opened
  let read = new Set(); // which of them, as an event you add can start one that hasn't been read
  let view = [keyOf()]; // the days the calendar is showing
  let status = google.available ? 'off' : 'missing'; // missing, off, asking, loading, on, expired, failed
  let problem = '';
  let asked = 0; // when the weather and Google were last read

  const forget = () => { months = new Map(); read = new Set(); emails = []; tabs = {}; };
  const putAway = () => { emails = []; tabs = {}; }; // events already on screen stay when the sign-in runs out
  const needed = () => [...new Set([shift(keyOf(), -6), shift(keyOf(), 7), ...view].map(monthOf))]; // this week always starts within six days

  async function readWeather() {
    if (!sure) {
      const place = await cityOf(zone).catch(() => undefined);
      if (!sure && place) { city = place; store.setSetting('near', { zone, place }); }
      if (place !== undefined) sure = true; // nothing answered, so ask again next time
    }
    const wanted = city;
    try {
      const next = await fetchWeather(wanted);
      if (wanted !== city) return;
      weather = next;
      weatherState = 'ready';
    } catch {
      if (wanted !== city) return;
      weatherState = weather ? 'ready' : 'failed';
    }
    onChange();
  }

  function moveTo(place) {
    city = place;
    sure = true;
    weather = null;
    weatherState = 'loading';
    return readWeather();
  }

  let renewed = false; // tried a new pass since Google last answered
  function expire() {
    google.forget();
    if (google.served() && !renewed) { renewed = true; return readGoogle(); }
    putAway();
    status = 'expired';
    onChange();
  }

  async function readGoogle() {
    let kept = google.token();
    if (!kept && google.served()) {
      if (status !== 'on') { status = 'loading'; onChange(); }
      try { kept = await google.renew(); } catch (error) {
        status = 'failed';
        problem = error.message;
        return onChange();
      }
    }
    if (!kept) {
      if (status === 'asking') return;
      if (google.available) status = store.setting('google') ? 'expired' : 'off';
      if (status === 'expired') putAway(); else forget();
      return onChange();
    }
    if (status !== 'on') { status = 'loading'; onChange(); }
    const wanted = needed();
    const before = edits;
    const [calendar, inbox] = await Promise.allSettled([
      kept.calendar ? Promise.all(wanted.map(async (m) => [m, await google.readMonth(kept, m)])) : [],
      kept.mail ? google.readInbox(kept) : [],
    ]);
    if (google.token()?.value !== kept.value) return; // signed out while it was reading
    if (edits !== before) return readGoogle(); // this answer may be older than your last change
    const failed = [calendar, inbox].filter((r) => r.status === 'rejected').map((r) => r.reason);
    if (failed.some((e) => e instanceof google.Expired)) return expire();
    renewed = false;
    if (calendar.status === 'fulfilled') { months = new Map(calendar.value); read = new Set(months.keys()); }
    if (inbox.status === 'fulfilled') emails = inbox.value;
    for (const tab of Object.values(tabs)) if (tab.state === 'ready') tab.state = 'stale';
    const what = calendar.status === 'rejected' ? (inbox.status === 'rejected' ? 'Your calendar and inbox' : 'Your calendar') : 'Your inbox';
    problem = failed.length ? `${what} didn't load. ${reason(failed[0])}` : '';
    status = failed.length ? 'failed' : 'on';
    onChange();
    readView(); // the calendar may have moved on while this was loading
  }
  const reason = (e) => (e.name === 'TypeError' || e.name === 'TimeoutError' ? "Google can't be reached right now." : e.message);

  /** Reads the months on screen that haven't been read yet. */
  async function readView() {
    if (!['on', 'failed'].includes(status)) return;
    const kept = google.token() ?? await google.renew().catch(() => null);
    if (!kept?.calendar) return;
    const missing = needed().filter((m) => !read.has(m));
    if (!missing.length) return;
    const before = edits;
    try {
      const found = await Promise.all(missing.map(async (m) => [m, await google.readMonth(kept, m)]));
      if (google.token()?.value !== kept.value) return;
      if (edits !== before) return readView(); // this answer may be older than your last change
      for (const [m, events] of found) { months.set(m, events); read.add(m); }
      onChange();
    } catch (error) {
      if (error instanceof google.Expired) expire();
    }
  }

  let edits = 0;
  const everything = () => [...new Map([...months.values()].flat().map((e) => [e.id, e])).values()];
  const drop = (match) => { edits++; for (const [m, events] of months) months.set(m, events.filter((e) => !match(e))); };
  const put = (event) => { drop((e) => e.id === event.id); const m = monthOf(event.date); months.set(m, [...months.get(m) ?? [], event]); };

  let asks = 0;
  /** Opens Google's window. It can sit behind this one, so the page says it is waiting for it. */
  async function ask(again) {
    const turn = ++asks;
    const before = status === 'asking' ? 'expired' : status;
    status = 'asking';
    onChange();
    try {
      const kept = await google.signIn(again);
      store.setSetting('google', true);
      return kept;
    } catch (error) {
      if (turn === asks) { status = before; onChange(); }
      throw error;
    }
  }

  /** Permission to change the calendar, asking Google for it if need be. */
  async function writer() {
    let kept = google.token() ?? await google.renew();
    if (kept?.write) return kept;
    // Signing in would leave this page, and the change you were making with it.
    if (google.served()) throw new Error(kept ? "Araw isn't allowed to change your Google Calendar yet. Press “Allow changes” above the calendar first." : 'Sign in to Google first, then try that again.');
    kept = await ask();
    await readGoogle(); // first, or it could overwrite the change that follows
    if (!kept.write) throw new Error("Google didn't give Araw permission to change your calendar. Try again and tick the calendar box.");
    return kept;
  }
  /** Sends a change that is on screen already, and takes it back if Google refuses it. */
  async function attempt(send, takeBack) {
    try {
      const result = await send(await writer());
      onChange();
      return result;
    } catch (error) {
      takeBack?.();
      if (error instanceof google.Expired) expire(); else onChange();
      throw Object.assign(new Error(reason(error)), { status: error.status });
    }
  }
  const changing = new Map(); // events with changes on their way: { count, last, known }, by id
  /** Changes to one event go out one after the other. When the last is done, what Google has is what shows. */
  async function change(event, fields) {
    const now = changing.get(event.id) ?? { count: 0, last: Promise.resolve(), known: everything().find((e) => e.id === event.id) ?? event };
    changing.set(event.id, now);
    now.count++;
    put({ ...event, ...fields });
    onChange();
    const settle = () => { if (--now.count) return; changing.delete(event.id); put(now.known); };
    const turn = now.last.then(() => attempt(async (kept) => { now.known = await google.changeEvent(kept, event.id, fields); settle(); return now.known; }, settle));
    now.last = turn.catch(() => {});
    return turn;
  }

  return {
    get city() { return city.name; },
    get weatherState() { return weatherState; },
    get status() { return status; },
    get problem() { return problem; },
    /** True once you've connected Google, even if the sign-in has since run out. */
    get usesGoogle() { return google.available && Boolean(store.setting('google')); },
    get canWrite() { return google.canWrite(); },
    get canReadMail() { return google.canReadMail(); },
    /** Whether Araw's server keeps you signed in. */
    get served() { return google.served(); },
    /** Whether everything Google has on a day has been read. */
    covers: (date) => status === 'on' && read.has(monthOf(date)),
    get hasEvents() { return [...months.values()].some((events) => events.length); },

    source() {
      return {
        person: null,
        sunrise: weather?.sunrise ?? 6 * 60, sunset: weather?.sunset ?? 18 * 60,
        rains: weather?.rains ?? [], dry: Boolean(weather && !weather.rains.length),
        days: weather?.days ?? {}, calendar: everything(), tasks: [], emails,
      };
    },
    /** Reads everything again if it is getting old. */
    refresh(force = false) {
      if (!force && Date.now() - asked < 10 * 60000) return;
      asked = Date.now();
      const calendar = async () => {
        await account.check(); // your saved day comes first, so an event isn't sent to Google twice
        if (!google.served()) google.prepare().catch(() => {}); // tried again on the click, where the error is shown
        return readGoogle();
      };
      return Promise.all([readWeather(), calendar()]);
    },
    look(days) { view = days; readView(); },

    async add(fields, id) {
      const event = await attempt((kept) => google.addEvent(kept, fields, id));
      // Google works out when a repeating event falls, so read those months again.
      if (fields.repeat) readGoogle(); else { put(event); onChange(); }
      return event;
    },
    change,
    remove(event, whole = false) {
      const id = whole ? event.series ?? event.id : event.id;
      const match = (e) => e.id === id || (whole && e.series === id);
      const gone = everything().filter(match);
      drop(match);
      onChange();
      return attempt(async (kept) => { await google.removeEvent(kept, id); drop(match); }, () => gone.forEach(put));
    },

    async restore(event, whole = false) {
      await attempt(async (kept) => {
        const id = whole ? event.series ?? event.id : event.id;
        const back = await google.restoreEvent(kept, id).catch(() => null);
        if (whole && !back) throw new Error("Google couldn't bring those events back.");
        if (!whole) put(back ?? await google.addEvent(kept, event));
      });
      if (whole) readGoogle();
    },

    tab: (name) => tabs[name] ?? { items: [], next: null, state: 'new' },
    /** Reads an inbox tab, or the next page of it. */
    async openTab(name, more = false) {
      const kept = google.token();
      if (!kept && google.served()) return status === 'on' ? readGoogle() : undefined; // gets a new pass, and then this is asked again
      const now = tabs[name];
      if (!kept?.mail || now?.state === 'loading' || (now?.state === 'ready' && !more)) return;
      tabs[name] = { items: now?.items ?? [], next: now?.next ?? null, state: 'loading' };
      onChange();
      const mine = tabs;
      try {
        const found = await google.readTab(kept, name, more ? now.next : undefined);
        tabs === mine && (tabs[name] = { items: [...(more ? now.items : []), ...found.items], next: found.next, state: 'ready' });
      } catch (error) {
        const expired = error instanceof google.Expired;
        if (tabs === mine) tabs[name] = expired ? { items: now?.items ?? [], next: now?.next ?? null, state: 'new' } : { items: now?.items ?? [], next: now?.next ?? null, state: 'failed', problem: reason(error) };
        if (expired) return expire();
      }
      onChange();
    },

    async setCity(name) {
      const place = await findCity(name);
      if (place) await this.useCity(place);
      return Boolean(place);
    },
    /** You picked a city. With an account your other devices use it too. */
    async useCity({ name, lat, lon }) {
      // Later than any pick before it, even if this clock is behind.
      store.setSetting('city', { name, lat, lon, at: Math.max(Date.now(), (store.setting('city')?.at ?? 0) + 1) });
      account?.changed();
      await moveTo({ name, lat, lon });
    },
    /** The city was picked on another device. */
    followCity() {
      const picked = store.setting('city');
      return picked && !samePlace(picked, city) ? moveTo(picked) : undefined;
    },
    async connect() {
      if (google.served() && status === 'failed') return this.refresh(true);
      const turn = asks + 1;
      try {
        await ask(status === 'on'); // already on: it is for a permission that is missing
        await readGoogle();
      } catch (error) {
        if (turn !== asks) return; // the window was opened again
        status = 'failed';
        problem = error.message;
        onChange();
      }
    },
    /** The sign-in ended somewhere else, so this browser's pass isn't used any more either. */
    lapse() { google.forget(); return readGoogle(); },
    disconnect() {
      if (google.served()) google.forget(); else google.signOut();
      store.setSetting('google', undefined);
      forget();
      status = 'off';
      problem = '';
      onChange();
    },
  };
}
