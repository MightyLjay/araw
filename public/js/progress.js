// Reads how far along a project is from its PROGRESS.md: a list of steps with boxes, like
// "- [x] Sign in works". The server uses this for files on GitHub, and scripts/projects.js for
// files on this computer.

const BOX = /^\s*(?:[-*+]|\d+[.)])\s+\[([ xX])\]\s+(\S.*)$/;
const BULLET = /^(?:[-*+]|\d+[.)])\s+(\S.*)$/;
const ASKS = /^(?:(?:open|my|your)\s+)?questions?\b/i;
const LATER = /^(?:later|some ?day|ideas?|backlog|nice to have|not built|not now|to improve|improvements?|follow[- ]?ups?|out of scope)\b/i;
const NOW = /^(?:doing|now|where we are|where it stands|status|in progress|current)\b/i;
const ANSWERED = /^(?:~~|(?:none|nothing|answered)\b)/i;
const MOST = { steps: 400, questions: 8, line: 1000 };

export const short = (text, most) => (text.length > most ? `${text.slice(0, most - 1).trimEnd()}…` : text);
/** Markdown down to its words. */
const plain = (text, most = 200) => short(text
  .replace(/<!--.*?-->/g, '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/(\*\*|__|~~|`)(.*?)\1/g, '$2').replace(/(^|[\s(])[*_](\S(?:.*?\S)?)[*_](?=[\s).,;:!?]|$)/g, '$1$2')
  .replace(/\s+/g, ' ').trim(), most);

/**
 * { steps: [{ text, done, part, now, later }], questions: [text], recap }. Steps marked `later` are
 * ideas for some other time, so they don't count against the project.
 */
export function readProgress(text) {
  const steps = [];
  const boxes = []; // questions with a box, and whether they are still open
  const bullets = []; // questions without one
  let recap = '';
  let above = []; // the headings this line is under: [level, words]
  let fence = false;
  let stop = false; // the first paragraph has ended
  for (const long of String(text ?? '').split(/\r?\n/)) {
    const line = long.slice(0, MOST.line); // reading one endless line would take seconds
    if (/^\s*(```|~~~)/.test(line)) { fence = !fence; continue; }
    if (fence) continue;
    const heading = line.match(/^(#{1,6})\s+(.*?)\s*#*$/);
    if (heading) {
      const words = plain(heading[2]).replace(/^[^\p{L}\p{N}]+/u, '');
      above = [...above.filter(([level]) => level < heading[1].length), [heading[1].length, words]];
      stop = false;
      continue;
    }
    // The first heading is the title, and "Progress and open questions" isn't a list of questions.
    const under = above.filter(([level]) => level > 1).map(([, words]) => words);
    const is = (kind) => under.some((words) => kind.test(words));
    const box = line.match(BOX);
    if (box) {
      const [done, words] = [box[1] !== ' ', plain(box[2])];
      if (!words) continue;
      if (is(ASKS)) boxes.push([words, !done]);
      else if (steps.length < MOST.steps) steps.push({ text: words, done, part: under.at(-1)?.replace(/^(?:finished|done):\s*/i, '') ?? '', ...(is(NOW) && { now: true }), ...(is(LATER) && { later: true }) });
      continue;
    }
    const bullet = line.match(BULLET);
    if (bullet && is(ASKS) && !ANSWERED.test(bullet[1])) bullets.push(plain(bullet[1]));
    // The first paragraph under "Doing" or "Where we are" says how things stand.
    if (!is(NOW) || bullet || /^\s*[|>]/.test(line)) { if (recap) stop = true; continue; }
    if (!line.trim()) { if (recap) stop = true; } else if (!stop) recap += ` ${line}`;
  }
  return { steps, questions: (boxes.length ? boxes.filter(([, open]) => open).map(([words]) => words) : bullets).slice(0, MOST.questions), recap: plain(recap, 400) };
}

/**
 * How far along a project is, with the steps from its file and the ones you added in Araw.
 * `share` is null when it has no steps, which isn't the same as having none done.
 */
export function howFar(steps, own = []) {
  const all = [...own, ...steps.filter((s) => !s.later)];
  // Yours come first, then what is being done now, then the rest in the order of the file.
  const turn = (s) => (own.includes(s) ? 0 : s.now ? 1 : 2);
  const open = all.filter((s) => !s.done).sort((a, b) => turn(a) - turn(b));
  const done = all.filter((s) => s.done);
  return { total: all.length, open, done, later: steps.filter((s) => s.later && !s.done), share: all.length ? done.length / all.length : null };
}

/** What a step is called on the calendar, so Araw knows it already has a time. A step from a file goes by its words. */
export function stepKey(project, step) {
  if (step.key) return step.key;
  let n = 0;
  for (const c of step.text) n = (Math.imul(n, 31) + c.codePointAt(0)) >>> 0;
  return `${project}/step-${n.toString(36)}`;
}
