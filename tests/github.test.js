import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { understood } from '../public/js/progress.js';
import { readRepos } from '../server/github.js';
import { createProjects, joined } from '../public/js/projects.js';
import { readProjects } from '../scripts/projects.js';
import { DAY, setUp } from './stand-in.js';

const now = Date.UTC(2026, 11, 30, 4);
const when = (days) => new Date(now - days * DAY).toISOString();
let made = 0;
const branch = (name, days, text = `work on ${name}`) => ({ name, target: { oid: (++made).toString(16).padStart(40, '0'), committedDate: when(days), messageHeadline: text } });
const repo = (name, branches, more) => ({ id: `R_${name}`, databaseId: name.length * 100, name, nameWithOwner: `mika/${name}`, url: `https://github.com/mika/${name}`, homepageUrl: '', isArchived: false, pushedAt: when(0), defaultBranchRef: branches.find((b) => b.name === 'main'), refs: { nodes: branches }, ...more });

/** Answers like GitHub: first the list, then the files that are asked for. files: { "name branch file": text } */
function gitHub(t, repos, files = {}, bad) {
  const asked = [];
  const before = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (!String(url).startsWith('https://api.github.com')) return before(url, init);
    asked.push(init);
    if (bad) return Response.json({ message: 'Bad credentials' }, { status: bad });
    const { query } = JSON.parse(init.body);
    if (query.includes('viewer')) return Response.json({ data: { viewer: { repositories: { nodes: repos } } } });
    const data = {};
    for (const [, r, id, body] of query.matchAll(/(r\d+): node\(id: "(.*?)"\) \{ \.\.\. on Repository \{ (.*) \} \}/g)) {
      const one = repos.find((x) => x.id === id);
      data[r] = Object.fromEntries([...body.matchAll(/(f\d+): object\(expression: "([^:"]+):([^"]+)"\)/g)].map(([, f, at, file]) => {
        const b = [one.defaultBranchRef, ...one.refs.nodes].find((x) => at === 'HEAD' || x?.target.oid === at).name;
        const text = files[`${one.name} ${b} ${file}`];
        return [f, text === undefined ? null : { text }];
      }));
    }
    return Response.json({ data });
  });
  return asked;
}

test('each repo becomes a project, read from the branch you worked on last', async (t) => {
  const asked = gitHub(t, [
    repo('flood-map', [branch('main', 9), branch('titles', 1, 'Try three titles'), branch('dependabot/npm/x', 0), branch('gh-pages', 0)], { homepageUrl: 'https://flood.example' }),
    repo('FilmClub', [branch('main', 3), branch('old-idea', 2)], { homepageUrl: 'javascript:alert(1)' }),
    repo('empty', []),
    repo('sheet', [branch('main', 400)], { isArchived: true }),
  ], {
    'flood-map main PROGRESS.md': '- [ ] old', 'flood-map titles PROGRESS.md': '- [x] a\n- [ ] b\n## Questions for you\n- [ ] Which one?',
    'FilmClub main TODO.md': '- [x] done', 'sheet main PROGRESS.md': '## Questions\n- Still open?',
  });
  const [map, film, sheet, ...none] = (await readRepos({ GITHUB_KEY: 'look-only' }, { now })).map(understood);
  assert.equal(none.length, 0, 'an empty repo has nothing to show');
  assert.deepEqual([map.name, map.last, map.state, map.questions, map.steps.map((s) => s.text), map.file], ['Flood map', now - DAY, 'waiting', ['Which one?'], ['a', 'b'], 'PROGRESS.md']);
  assert.deepEqual(map.change, { text: 'Try three titles', branch: 'titles' });
  assert.equal(map.site, 'https://flood.example');
  assert.deepEqual([film.name, film.file, film.site, film.change.branch], ['FilmClub', 'TODO.md', undefined, 'old-idea'], 'the main branch is read when the newest one has no steps');
  assert.deepEqual([sheet.shown, sheet.state], [false, 'quiet'], 'an archived one stays out of the way');
  assert.equal(asked.length, 2);
  assert.ok(asked.every((a) => a.headers.authorization === 'Bearer look-only' && a.headers['user-agent'] === 'araw' && !JSON.parse(a.body).query.includes('mutation')));
});

test('the main branch counts even when it is not on the list', async (t) => {
  const main = branch('main', 0, 'Today');
  gitHub(t, [repo('busy', Array.from({ length: 100 }, (_, i) => branch(`old-${i}`, 60 + i)), { defaultBranchRef: main })], {});
  const [busy] = await readRepos({ GITHUB_KEY: 'look-only' }, { now });
  assert.deepEqual([busy.last, busy.change.text], [now, 'Today']);
});

test('only the owner gets the projects, and a bad key says so', async (t) => {
  const { browser, env } = setUp(t);
  const b = browser();
  assert.equal((await b.get('/api/projects'))[0], 401);
  await b.signIn();
  assert.deepEqual(await b.get('/api/projects'), [200, { connected: false, projects: [] }]);
  env.GITHUB_KEY = 'look-only';
  gitHub(t, [repo('flood-map', [branch('main', 1)])], { 'flood-map main PROGRESS.md': '- [x] a' });
  const [status, body] = await b.get('/api/projects');
  assert.deepEqual([status, body.connected, body.projects.map((p) => p.name)], [200, true, ['Flood map']]);
  assert.ok(!JSON.stringify(body).includes('look-only'), 'the key stays on the server');
  assert.deepEqual([body.projects[0].text, understood(body.projects[0]).steps.length], ['- [x] a', 1], 'the browser reads the file, not the server');
  assert.equal((await b.send('/api/projects', { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
});

for (const [bad, status, says] of [[401, 409, /new one/], [502, 502, /can't be reached/]]) {
  test(`when GitHub answers ${bad}`, async (t) => {
    const { browser, env } = setUp(t);
    const b = browser();
    await b.signIn();
    env.GITHUB_KEY = 'look-only';
    gitHub(t, [], {}, bad);
    const [got, { error }] = await b.get('/api/projects');
    assert.equal(got, status);
    assert.match(error, says);
  });
}

test('a project on this computer and on GitHub is one boat', () => {
  const here = [{ id: 'a1', name: 'My map', repo: 'Mika/Flood-Map', last: 5, state: 'waiting', claude: 'waiting', question: 'Red?', steps: [{ text: 'new', done: true }], questions: [], file: 'PROGRESS.md', shown: true }, { id: 'b2', name: 'Notes', last: 9, state: 'quiet', shown: true }];
  const repos = [{ id: 'gh-1', name: 'Flood map', repo: 'mika/flood-map', last: 7, state: 'quiet', steps: [], questions: [], url: 'https://github.com/mika/flood-map', shown: false }, { id: 'gh-2', name: 'Film', repo: 'mika/film', last: 8, state: 'waiting', shown: true }];
  const list = joined(here, repos);
  assert.deepEqual(list.map((p) => [p.id, p.name, p.state, p.last]), [['b2', 'Notes', 'quiet', 9], ['gh-2', 'Film', 'waiting', 8], ['gh-1', 'Flood map', 'waiting', 7]]);
  assert.deepEqual([list[2].steps[0].text, list[2].url, list[2].shown], ['new', 'https://github.com/mika/flood-map', true]);
  const [copy] = joined([{ id: 'c3', name: 'Copy', repo: 'mika/flood-map', last: 6, state: 'quiet', shown: true }, ...here.slice(0, 1)], repos.slice(0, 1));
  assert.deepEqual([copy.was, copy.state, copy.question, copy.steps.length], [['c3', 'a1'], 'waiting', 'Red?', 1], 'two copies are still one boat');
});

test('the flag, the questions and the steps come from the same, newer file', () => {
  const step = (text) => [{ text, done: false }];
  const local = { id: 'a1', repo: 'mika/map', last: 9, state: 'quiet', recap: '', steps: step('here'), questions: [], file: 'PROGRESS.md', written: 8, shown: true };
  const online = { id: 'gh-1', name: 'Map', repo: 'mika/map', last: 5, state: 'waiting', recap: 'Going well.', steps: step('online'), questions: ['Which?'], file: 'PROGRESS.md', shown: true };
  const both = (a, b) => { const [p] = joined([{ ...local, ...a }], [{ ...online, ...b }]); return [p.state, p.questions, p.steps[0].text]; };
  assert.deepEqual(both(), ['quiet', [], 'here'], 'answered here, not pushed yet');
  assert.deepEqual(both({ questions: ['New?'] }, { state: 'quiet', questions: [] }), ['waiting', ['New?'], 'here'], 'asked here, not pushed yet');
  assert.deepEqual(both({}, { last: 12 }), ['waiting', ['Which?'], 'online'], 'pushed from somewhere else, not pulled yet');
  assert.deepEqual(both({ file: undefined, steps: [] }), ['waiting', ['Which?'], 'online'], 'no file here');
  assert.deepEqual(both({ claude: 'working' }, { last: 12 })[0], 'working');
  assert.deepEqual(both({}, { last: 12, archived: true })[0], 'quiet');
  const again = joined([{ ...local, last: 20, steps: step('newer') }], joined([{ ...local, last: 20 }], [online]));
  assert.deepEqual([again.length, again[0].steps[0].text], [1, 'newer'], 'joining an old list again keeps the newer steps from here');
  assert.equal(joined([local], [online])[0].recap, 'Going well.', 'an empty line here does not hide the one online');
});

test('reads the steps and the GitHub address from a folder', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'araw-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const folder = join(root, 'flood-map');
  await mkdir(join(folder, '.git'), { recursive: true });
  await mkdir(join(root, 'sessions'));
  await writeFile(join(folder, '.git', 'config'), '[core]\n\tbare = false\n[remote "origin"]\n\turl = https://github.com/mika/flood-map.git\n\tfetch = +refs\n[branch "main"]\n');
  await writeFile(join(folder, 'PROGRESS.md'), '## Doing\n\nThe legend.\n\n- [x] a\n- [ ] b\n');
  await writeFile(join(root, 'sessions', 'local_1.json'), JSON.stringify({ sessionId: 'local_1', cwd: folder, title: 'Map', lastActivityAt: now }));
  const [p] = await readProjects({ sessions: [join(root, 'sessions')], logs: join(root, 'none'), now, git: () => 0 });
  assert.deepEqual([p.repo, p.recap, p.steps.length, p.file], ['mika/flood-map', 'The legend.', 2, 'PROGRESS.md']);
});

test('finds a project one folder deeper, unless there are several', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'araw-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const copy = async (folder, name) => { await mkdir(join(folder, '.git'), { recursive: true }); await writeFile(join(folder, '.git', 'config'), `[remote "origin"]\n\turl = git@github.com:mika/${name}.git\n`); };
  await copy(join(root, 'gym', 'gym'), 'gym');
  await writeFile(join(root, 'gym', 'gym', 'PROGRESS.md'), '- [x] a\n');
  await copy(join(root, 'mixed', 'one'), 'one');
  await copy(join(root, 'mixed', 'two'), 'two');
  await mkdir(join(root, 'sessions'));
  for (const [i, name] of ['gym', 'mixed'].entries()) await writeFile(join(root, 'sessions', `local_${i}.json`), JSON.stringify({ sessionId: `local_${i}`, cwd: join(root, name), title: name, lastActivityAt: now - i }));
  const [gym, mixed] = await readProjects({ sessions: [join(root, 'sessions')], logs: join(root, 'none'), now, git: () => undefined });
  assert.deepEqual([gym.repo, gym.steps.length, mixed.repo], ['mika/gym', 1, undefined]);
});

test('signing out in one tab puts the list away in the other', async (t) => {
  const kept = new Map();
  const heard = {};
  let closed = 0;
  const stand = { localStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) }, addEventListener: (name, f) => { heard[name] = f; }, matchMedia: () => ({ matches: false, addEventListener() {} }) };
  for (const [name, value] of Object.entries(stand)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  t.mock.method(globalThis, 'fetch', async () => Response.json({ connected: true, projects: [{ id: 'gh-1', name: 'Secret', last: now, shown: true, text: '## Questions for you\n- [ ] Red?' }] }));
  const tab = createProjects({ where: async () => 'in', notes: () => ({}), replace() {}, changed() {}, close() { closed++; } });
  tab.show('mine', []);
  await tab.refresh(0);
  assert.deepEqual([tab.waiting, kept.size], [1, 1]);
  heard.storage({ key: 'araw.something', newValue: null });
  assert.equal(tab.waiting, 1, 'other things that are removed do not matter');
  kept.clear();
  heard.storage({ key: 'araw.projects.v1', newValue: null });
  assert.deepEqual([tab.waiting, kept.size, closed], [0, 0, 1]);
});
