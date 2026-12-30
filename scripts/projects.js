// Reads which projects you've been working on in the Claude app on this computer: their names,
// when you last used them, whether Claude is waiting for an answer, and how far along each one is.
// It only ever reads.
// The app doesn't document these files, so anything missing or unfamiliar is skipped.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { open, readdir, readFile, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { readProgress } from '../public/js/progress.js';

const DAY = 864e5;
const RECENT = 14 * DAY;
const home = homedir();

/** Where the app keeps its session list, which differs between installs. */
async function sessionFolders() {
  const local = process.env.LOCALAPPDATA ?? join(home, 'AppData', 'Local');
  const roaming = process.env.APPDATA ?? join(home, 'AppData', 'Roaming');
  const accounts = await readdir(join(local, 'Claude-Data')).catch(() => []);
  return [
    ...accounts.map((name) => join(local, 'Claude-Data', name)),
    join(roaming, 'Claude'),
    join(home, 'Library', 'Application Support', 'Claude'),
  ].map((folder) => join(folder, 'claude-code-sessions'));
}

const kept = new Map(); // file -> what was read from it, until the file changes
async function cached(file, read) {
  const { mtimeMs, size } = await stat(file);
  const before = kept.get(file);
  if (before?.mtimeMs === mtimeMs && before.size === size) return before.value;
  const value = await read({ mtimeMs, size });
  kept.set(file, { mtimeMs, size, value });
  return value;
}

async function readSessions(folder) {
  const names = await readdir(folder, { recursive: true }).catch(() => []);
  const files = names.filter((name) => /^local_.*\.json$/.test(basename(name)));
  const sessions = await Promise.all(files.map((name) => cached(join(folder, name), async () => {
    const s = JSON.parse(await readFile(join(folder, name), 'utf8'));
    return {
      id: s.sessionId, log: s.cliSessionId, folder: s.cwd, title: s.title ?? '', byYou: s.titleSource === 'user',
      pinned: Boolean(s.isStarred), archived: Boolean(s.isArchived), last: s.lastActivityAt ?? 0, busy: Boolean(s.turnOpenAt),
    };
  }).catch(() => null)));
  return sessions.filter((s) => s?.id && s.folder && !s.archived);
}

const short = (text, most = 400) => (typeof text !== 'string' ? '' : text.length > most ? `${text.slice(0, most - 1).trimEnd()}…` : text.trim());

/** How a session was left: where it stands, and what Claude asked last, if you haven't answered. */
export function howItStands(lines) {
  let recap = '';
  let question = '';
  let blocked = false;
  let since = 0; // your messages since that recap
  const asked = new Map(); // questions that are still open on screen
  for (const line of lines) {
    if (!/"type":\s*"(user|assistant)"/.test(line)) continue;
    let entry;
    try { entry = JSON.parse(line); } catch { continue; }
    if (entry.isSidechain || entry.isMeta) continue;
    const content = entry.message?.content;
    const parts = Array.isArray(content) ? content : [{ type: 'text' }];
    if (entry.type === 'assistant') {
      for (const { type, id, name = '', input } of parts) {
        if (type !== 'tool_use') continue;
        if (name.endsWith('wrap_up')) {
          recap = short(input?.recap);
          question = short(input?.ask);
          blocked = input?.blocked === true;
          since = 0;
        } else if (name === 'AskUserQuestion') asked.set(id, short(input?.questions?.[0]?.question) || 'Claude has a question for you.');
        else if (name === 'ExitPlanMode') asked.set(id, 'Claude has a plan ready for you to read.');
      }
    } else if (entry.type === 'user') {
      const results = parts.filter((p) => p.type === 'tool_result');
      for (const r of results) asked.delete(r.tool_use_id);
      if (!results.length) { question = ''; blocked = false; asked.clear(); since++; }
    }
  }
  return { recap: since > 1 ? '' : recap, question: [...asked.values()][0] ?? question, waiting: asked.size > 0 || blocked };
}

/** Logs can be hundreds of megabytes, so only the end is read. */
async function readEnd(file) {
  return cached(file, async ({ size, mtimeMs }) => {
    const handle = await open(file);
    try {
      for (let want = 256 * 1024; ; want *= 4) {
        const from = Math.max(0, size - want);
        const bytes = Buffer.alloc(size - from);
        await handle.read(bytes, 0, bytes.length, from);
        const lines = bytes.toString('utf8').split('\n');
        if (from) lines.shift(); // the first line is cut in half
        const found = howItStands(lines);
        if (found.recap || !from || want >= 4 * 1024 * 1024) return { ...found, written: mtimeMs };
      }
    } finally {
      await handle.close();
    }
  });
}

async function logsIn(folder) {
  const logs = new Map();
  const names = await readdir(folder, { withFileTypes: true }).catch(() => []);
  await Promise.all(names.filter((d) => d.isDirectory()).map(async (d) => {
    for (const name of await readdir(join(folder, d.name)).catch(() => [])) {
      if (name.endsWith('.jsonl')) logs.set(name.slice(0, -6), join(folder, d.name, name));
    }
  }));
  return logs;
}

const changes = new Map();
/** How many files in a folder have changes that aren't committed. Undefined when it isn't a Git folder. */
function uncommitted(folder) {
  const before = changes.get(folder);
  if (before && Date.now() - before.at < 60000) return before.count;
  const count = new Promise((resolve) => {
    // Takes no locks and runs no hooks, so it can't get in the way of work going on in there.
    execFile('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', '-C', folder, 'status', '--porcelain'], { timeout: 5000, maxBuffer: 8e6, windowsHide: true },
      (error, out) => resolve(error ? undefined : out.split('\n').filter(Boolean).length));
  });
  changes.set(folder, { at: Date.now(), count });
  return count;
}

/** "mika/flood-map", when the folder is a copy of something on GitHub. */
async function repoIn(folder) {
  const config = await readFile(join(folder, '.git', 'config'), 'utf8').catch(() => '');
  return config.match(/\[remote "origin"\][^[]*?\burl\s*=\s*\S*github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?\s*$/m)?.[1];
}
/**
 * Where the project itself is, and its name on GitHub. That is the folder a chat was started in, or
 * the only copy from GitHub right inside it.
 */
async function homeOf(folders) {
  const look = async (list) => (await Promise.all(list.map(async (folder) => ({ folder, repo: await repoIn(folder) })))).filter((f) => f.repo);
  const [found] = await look(folders);
  if (found) return found;
  const inside = (await Promise.all(folders.filter((f) => !shared.has(f.toLowerCase())).map(async (folder) => {
    const names = await readdir(folder, { withFileTypes: true }).catch(() => []);
    return names.filter((d) => d.isDirectory() && !/^(\.|node_modules$)/.test(d.name)).slice(0, 80).map((d) => join(folder, d.name));
  }))).flat();
  const deeper = await look(inside);
  return new Set(deeper.map((f) => f.repo.toLowerCase())).size === 1 ? deeper[0] : { folder: folders[0] };
}
/** The steps in the project's own file, which may be newer than the ones on GitHub. */
async function stepsIn(folder) {
  for (const file of ['PROGRESS.md', join('docs', 'PROGRESS.md'), 'TODO.md']) {
    const found = await cached(join(folder, file), async () => readProgress(await readFile(join(folder, file), 'utf8'))).catch(() => null);
    if (found) return { ...found, file: file.replaceAll('\\', '/') };
  }
  return null;
}

const plainPath = (folder) => folder.replaceAll('\\', '/').replace(/\/\.claude\/worktrees\/.*$/, '').replace(/\/+$/, '');
const shared = new Set(['', '/Documents', '/Desktop', '/Downloads'].map((sub) => (plainPath(home) + sub).toLowerCase()));
const isScratch = (folder) => folder.includes('/scratch-workspaces/');
const tidy = (title) => {
  const name = title.replace(/^project:\s*/i, '').replace(/:\s*main$/i, '').trim() || title;
  return name[0].toUpperCase() + name.slice(1);
};

/** Sessions in the same folder, or in a folder inside it, are one project. */
export function grouped(sessions) {
  const projects = new Map();
  for (const s of sessions.map((x) => ({ ...x, at: plainPath(x.folder) })).sort((a, b) => a.at.length - b.at.length)) {
    const key = s.at.toLowerCase();
    const inside = [...projects.keys()].find((root) => key === root || (!shared.has(root) && key.startsWith(`${root}/`)));
    if (inside) projects.get(inside).push(s); else projects.set(key, [s]);
  }
  return [...projects].map(([key, list]) => {
    const all = list.sort((a, b) => b.last - a.last);
    const named = all.filter((s) => s.byYou && s.title).sort((a, b) => b.pinned - a.pinned || b.last - a.last)[0];
    const scratch = isScratch(all[0].at);
    return {
      id: createHash('sha256').update(key).digest('hex').slice(0, 12),
      name: tidy(named?.title || (scratch ? all[0].title : basename(all.at(-1).at)) || 'Untitled'),
      folders: [...new Set(all.map((s) => s.at))].sort((a, b) => a.length - b.length), sessions: all, scratch, named: Boolean(named), pinned: all.some((s) => s.pinned), last: all[0].last,
    };
  });
}

export async function readProjects({ sessions: folders, logs: logFolder = join(home, '.claude', 'projects'), now = Date.now(), git = uncommitted } = {}) {
  const found = (await Promise.all((folders ?? await sessionFolders()).map(readSessions))).flat();
  const logs = await logsIn(logFolder);
  const projects = await Promise.all(grouped([...new Map(found.map((s) => [s.id, s])).values()]).map(async (p) => {
    const recent = now - p.last < RECENT;
    const sessions = await Promise.all(p.sessions.map(async (s) => ({ ...s, ...(logs.has(s.log) && await readEnd(logs.get(s.log)).catch(() => null)) })));
    const newest = sessions[0];
    // An unanswered question in an older session usually means the work moved on without it.
    const waiting = newest.waiting ? newest : null;
    const working = sessions.find((s) => s.busy && now - (s.written ?? s.last) < 20 * 60000);
    const speaks = waiting ?? working ?? newest;
    const { folder, repo } = await homeOf(p.folders);
    const progress = p.scratch && !repo ? null : await stepsIn(folder);
    return {
      id: p.id, name: p.name, last: p.last,
      // One-off chats stay out of the way unless you pinned or named them.
      shown: p.pinned || (recent && (p.named || !p.scratch)),
      state: waiting ? 'waiting' : working ? 'working' : 'quiet',
      question: speaks.question ?? '', recap: speaks.recap || progress?.recap || '',
      repo, steps: progress?.steps ?? [], questions: progress?.questions ?? [], file: progress?.file,
      changes: p.scratch || !recent ? undefined : await git(newest.folder) ?? (repo && await git(folder)),
      open: `claude://claude.ai/epitaxy/${speaks.id}`,
    };
  }));
  return projects.sort((a, b) => b.last - a.last);
}

/**
 * One list from two places. A project that is on this computer and on GitHub is one boat: this
 * computer knows what Claude is doing and has the newest steps, and GitHub knows the rest.
 */
export function joined(here, repos) {
  const known = new Map(repos.map((r) => [r.repo.toLowerCase(), r]));
  const onGitHub = (p) => known.get(p.repo?.toLowerCase());
  const both = repos.map((r) => {
    const copies = here.filter((p) => onGitHub(p) === r); // newest first
    if (!copies.length) return r;
    const p = copies.find((c) => c.state === 'waiting') ?? copies.find((c) => c.state === 'working') ?? copies[0];
    const steps = copies.find((c) => c.file) ?? r;
    return {
      ...r, ...p, id: r.id, name: r.name, was: copies.map((c) => c.id), last: Math.max(r.last, ...copies.map((c) => c.last)),
      shown: r.shown || copies.some((c) => c.shown), state: p.state === 'quiet' ? r.state : p.state,
      steps: steps.steps, questions: steps.questions, file: steps.file,
    };
  });
  return [...here.filter((p) => !onGitHub(p)), ...both].sort((a, b) => b.last - a.last);
}
