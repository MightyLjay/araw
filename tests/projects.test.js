import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { arrange, chooseSails, SAILS } from '../public/js/boats.js';
import { ago, carried, fleetHeadline } from '../public/js/projects.js';
import { howItStands, readProjects } from '../scripts/projects.js';

const HOUR = 36e5;
const DAY = 24 * HOUR;
const now = Date.UTC(2026, 11, 28, 4);
const says = (...content) => JSON.stringify({ type: 'assistant', message: { content } });
const you = (content, more) => JSON.stringify({ type: 'user', message: { content }, ...more });
const wrap = (input, id = 'w') => says({ type: 'tool_use', id, name: 'mcp__turn__wrap_up', input });
const result = (id) => you([{ type: 'tool_result', tool_use_id: id, content: 'ok' }]);

test('a question waits until you answer it', () => {
  const asked = [you('Fix it'), wrap({ recap: 'It is fixed.', ask: 'Shall I publish it?', blocked: true }), result('w')];
  assert.deepEqual(howItStands(asked), { recap: 'It is fixed.', question: 'Shall I publish it?', waiting: true });
  assert.deepEqual(howItStands([...asked, you('Yes')]), { recap: 'It is fixed.', question: '', waiting: false });
  assert.equal(howItStands([...asked, you('Yes'), you('And the title')]).recap, '', 'an old recap is dropped');

  const open = [says({ type: 'tool_use', id: 'q', name: 'AskUserQuestion', input: { questions: [{ question: 'Red or blue?' }] } })];
  assert.deepEqual(howItStands(open), { recap: '', question: 'Red or blue?', waiting: true });
  assert.equal(howItStands([...open, result('q')]).waiting, false);
});

test('a question that can wait raises no flag, and broken lines are skipped', () => {
  assert.equal(howItStands([wrap({ recap: 'Done.', ask: 'Anything else?' })]).waiting, false);
  assert.deepEqual(howItStands(['{"type":"assistant", oops', '', wrap({ recap: 'Done.' })]), { recap: 'Done.', question: '', waiting: false });
  assert.equal(howItStands([wrap({ ask: 'Mine?', blocked: true }), you('a helper talking', { isSidechain: true })]).waiting, true);
});

test('sessions in one folder become one project', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'araw-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const [sessions, logs] = [join(root, 'sessions', 'a', 'b'), join(root, 'logs')];
  await mkdir(sessions, { recursive: true });
  await mkdir(join(logs, 'x'), { recursive: true });
  const add = async (id, s, lines) => {
    await writeFile(join(sessions, `local_${id}.json`), JSON.stringify({ sessionId: `local_${id}`, cliSessionId: id, title: id, titleSource: 'user', lastActivityAt: now - DAY, ...s }));
    if (lines) await writeFile(join(logs, 'x', `${id}.jsonl`), lines.join('\n'));
  };
  const waits = [wrap({ recap: 'Half done.', ask: 'Which one?', blocked: true })];
  await add('map1', { title: 'Map: Main', cwd: 'C:\\work\\map\\app', lastActivityAt: now - HOUR }, waits);
  await add('map2', { title: 'Phase 2', titleSource: 'tool', cwd: 'C:\\work\\map\\app\\.claude\\worktrees\\phase-2' });
  await add('map3', { title: 'Map', cwd: 'C:\\work\\map', isStarred: true, lastActivityAt: now - 3 * DAY });
  await add('mapper', { title: 'Mapper', cwd: 'C:\\work\\mapper', lastActivityAt: now - 2 * DAY });
  await add('gym1', { title: 'Gym', cwd: 'C:\\work\\gym', lastActivityAt: now - DAY }, [wrap({ recap: 'All good.' })]);
  await add('gym2', { title: 'Old widget', cwd: 'C:\\work\\gym', lastActivityAt: now - 5 * DAY }, waits);
  await add('busy', { title: 'Project: shop', cwd: 'C:\\work\\shop', turnOpenAt: now, lastActivityAt: now - 60000 });
  await add('chat', { title: 'A quick chat', titleSource: 'auto', lastActivityAt: now - 30 * HOUR, cwd: 'C:\\data\\scratch-workspaces\\one' });
  await add('gone', { title: 'Archived', cwd: 'C:\\work\\gone', isArchived: true });
  await writeFile(join(sessions, 'local_broken.json'), '{');

  const found = await readProjects({ sessions: [join(root, 'sessions')], logs, now, git: () => 3 });
  const by = Object.fromEntries(found.map((p) => [p.name, p]));
  assert.deepEqual(found.map((p) => p.name), ['Shop', 'Map', 'Gym', 'A quick chat', 'Mapper'], 'newest first');
  assert.equal(by.Map.state, 'waiting');
  assert.equal(by.Map.question, 'Which one?');
  assert.match(by.Map.open, /local_map1$/, 'opens the session that is waiting');
  assert.equal(by.Gym.state, 'quiet', 'a question in an older session was left behind');
  assert.equal(by.Shop.state, 'working');
  assert.equal(by['A quick chat'].shown, false);
  assert.equal(by.Map.changes, 3);
  assert.doesNotMatch(JSON.stringify(found), /C:\\\\/, 'folder paths stay on the server');
});

test('nothing breaks when the app or its files are missing', async () => {
  assert.deepEqual(await readProjects({ sessions: [join(tmpdir(), 'araw-nothing-here')], logs: join(tmpdir(), 'araw-nothing-here') }), []);
});

test('newer boats float closer, all of them on the water', () => {
  const list = Array.from({ length: 16 }, (_, i) => ({ id: `p${i}`, name: `Project number ${i}`, days: i * 1.4, state: i === 5 ? 'waiting' : 'quiet' }));
  for (const size of [{ width: 1440, sea: 400 }, { width: 768, sea: 380 }, { width: 375, sea: 300 }, { width: 320, sea: 250 }]) {
    const sea = arrange(list, size);
    assert.deepEqual(sea.map((b) => b.id), list.map((p) => p.id));
    sea.forEach((b, i) => {
      assert.ok(i === 0 || b.down <= sea[i - 1].down, 'an older boat is never closer');
      assert.ok(b.x > 0 && b.x < size.width && b.down > 0 && b.down < size.sea, `boat ${i} at ${size.width}`);
      assert.ok(b.seen[1] - b.seen[0] >= 27.9, 'each one can be clicked');
    });
    assert.ok(sea.find((b) => b.state === 'waiting').labelled, 'a waiting boat always shows its name');
    const busy = arrange(list.map((p) => ({ ...p, days: 0 })), size);
    assert.ok(busy.filter((b) => b.down > busy[0].down * 0.6).length <= 4, 'the water never fills up with close boats');
  }
  const short = arrange(Array.from({ length: 20 }, (_, i) => ({ id: `s${i}`, name: 'Map', days: i, state: 'waiting', share: 0 })), { width: 1440, sea: 480 });
  assert.ok(short.every((b) => b.x >= 60 && b.x <= 1380), 'the words "Waiting for you" fit beside a short name');
  assert.deepEqual(arrange([], { width: 1000, sea: 300 }), []);
  assert.equal(arrange([{ id: 'one', name: 'One', days: 0, state: 'quiet' }], { width: 1000, sea: 300 }).length, 1);
});

test('every boat has its own sail, the same one each time', () => {
  const ids = Array.from({ length: SAILS.length }, (_, i) => `project-${i}`);
  const sails = chooseSails(ids);
  assert.equal(new Set(sails.values()).size, SAILS.length);
  assert.deepEqual([...chooseSails([...ids].reverse())], [...sails]);
  assert.equal(chooseSails([...ids, 'one more']).size, SAILS.length + 1);
  for (const sail of SAILS) assert.ok(sail.length === 6 && sail.every((c) => /^#[0-9a-f]{6}$/.test(c)));
});

test('says who is waiting, and how long ago you were there', () => {
  const p = (name, state = 'waiting') => ({ name, state });
  assert.equal(fleetHeadline([p('Map', 'quiet')]), 'Nothing is waiting for you.');
  assert.equal(fleetHeadline([p('Map'), p('Gym', 'quiet')]), 'Map is waiting for you.');
  assert.equal(fleetHeadline([p('Map'), p('Gym')]), 'Two projects are waiting for you.');
  assert.equal(fleetHeadline([...'abcdefg'].map((n) => p(n))), '7 projects are waiting for you.');
  assert.deepEqual([0, 5, 60, 180, 1440, 4320, 30000].map((m) => ago(now - m * 60000, now)), ['just now', '5 minutes ago', 'an hour ago', '3 hours ago', 'yesterday', '3 days ago', '3 weeks ago']);
});

test('what you saved moves along when a project turns out to be on GitHub', () => {
  const step = { text: 'Ask Ana', done: true, made: 5 };
  const notes = { a1: { hidden: true, next: 'Pick a title' }, 'a1/x': step, 'a11/y': step, 'gh-2/z': step };
  const changes = carried(notes, [{ id: 'gh-1', was: ['b7', 'a1'] }, { id: 'gh-2' }]);
  assert.deepEqual(changes, { a1: null, 'a1/x': null, 'gh-1': { hidden: true }, 'gh-1/x': step, 'gh-1/next': { text: 'Pick a title', done: false, made: 0 } });
  const after = Object.fromEntries(Object.entries({ ...notes, ...changes }).filter(([, v]) => v));
  assert.deepEqual(carried(after, [{ id: 'gh-1', was: ['b7', 'a1'] }]), {}, 'it happens once');
});
