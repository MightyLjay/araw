import assert from 'node:assert/strict';
import test from 'node:test';
import { howFar, readProgress, stepKey } from '../public/js/progress.js';

const file = `# Progress and open questions

- [x] **Set up** the [repo](https://example.com)

## Doing now

Finishing the map,
one barangay at a time.

A second paragraph that isn't read.

- [ ] Colour the \`rivers\`

## Finished: phase 1
- [X] Clean the data
  - [x] Remove copies
1. [x] Draw it

\`\`\`
- [ ] not a step, it is an example
\`\`\`

## Phase 2, names and questions
* [ ] Add names

## Questions for you
- [ ] Which title?
- [x] Blue or green?
- a note about the choices made

## Later
- [ ] Text alerts
`;

test('reads the steps, the open questions and how things stand', () => {
  const { steps, questions, recap } = readProgress(file);
  assert.deepEqual(steps.filter((s) => s.done).map((s) => s.text), ['Set up the repo', 'Clean the data', 'Remove copies', 'Draw it']);
  assert.deepEqual(steps.filter((s) => !s.done).map((s) => [s.text, s.part]), [['Colour the rivers', 'Doing now'], ['Add names', 'Phase 2, names and questions'], ['Text alerts', 'Later']]);
  assert.equal(steps.find((s) => s.text === 'Draw it').part, 'phase 1');
  assert.deepEqual(questions, ['Which title?'], 'answered ones and notes are left out');
  assert.equal(recap, 'Finishing the map, one barangay at a time.');
});

test('questions can also be a plain list', () => {
  assert.deepEqual(readProgress('## Open questions\n- Which *font*?\n- ~~Which colour?~~\n- None of the rest matters\n').questions, ['Which font?']);
  assert.deepEqual(readProgress('## Questions for you\n\nNothing right now.\n').questions, []);
});

test('ideas for later do not hold a project back', () => {
  const { total, open, done, later, share } = howFar(readProgress(file).steps);
  assert.deepEqual([total, done.length, open.map((s) => s.text), later.map((s) => s.text), share], [6, 4, ['Colour the rivers', 'Add names'], ['Text alerts'], 4 / 6]);
  assert.equal(howFar([]).share, null, 'no steps is not the same as none done');
  const mine = howFar([{ text: 'a', done: true }], [{ key: 'gh-1/x', text: 'b', done: false }]);
  assert.deepEqual([mine.total, mine.share, mine.open[0].text], [2, 0.5, 'b']);
  assert.deepEqual(howFar(readProgress(file).steps, [{ key: 'gh-1/x', text: 'Mine', done: false }]).open.map((s) => s.text), ['Mine', 'Colour the rivers', 'Add names'], 'a step you just added is on top');
});

test('odd files break nothing', () => {
  for (const text of [undefined, '', '# Only a title', '- [ ]', '- [ ] ', '[x] no bullet', '```\n- [x] never closed', '\u0000\r\n- [x] a\r\n']) assert.ok(Array.isArray(readProgress(text).steps));
  assert.equal(readProgress('- [x] a\r\n- [ ] b\r\n').steps.length, 2, 'files from Windows');
  assert.equal(readProgress('- [ ] x\n'.repeat(900)).steps.length, 400);
  assert.equal(readProgress(`- [ ] ${'x'.repeat(5000)}`).steps[0].text.length, 200);
  const from = performance.now();
  readProgress(`- [ ] ${'['.repeat(60000)}\n${'*a '.repeat(20000)}`);
  assert.ok(performance.now() - from < 500, 'one endless line is not read to the end');
});

test('a step keeps its name on the calendar', () => {
  const [a, b] = readProgress('- [ ] Draw the map\n- [ ] Draw the maps\n').steps;
  assert.equal(stepKey('gh-1', a), stepKey('gh-1', { ...a, part: 'Moved', done: true }), 'also when it moves in the file');
  assert.equal(new Set([stepKey('gh-1', a), stepKey('gh-1', b), stepKey('gh-2', a)]).size, 3);
  assert.equal(stepKey('gh-1', { key: 'gh-1/x', text: 'Mine' }), 'gh-1/x');
  assert.match(stepKey('gh-1', a), /^[^\s]{1,180}$/);
});

test('a step can go on for more than one line', () => {
  const { steps, recap } = readProgress('## Doing\n\n- [ ] Colour the rivers by water level and\n  check the legend on a phone\n- [x] Draw\nthe map\n\nNot part of a step.\n');
  assert.deepEqual(steps.map((s) => s.text), ['Colour the rivers by water level and check the legend on a phone', 'Draw the map']);
  assert.equal(recap, 'Not part of a step.');
  assert.deepEqual(readProgress('## Questions for you\n- [ ] Blue or\n  green?\n- [ ] Big?\n').questions, ['Blue or green?', 'Big?']);
  assert.equal(readProgress('## Doing\n- Map\n  - colours\n  - legend\n').recap, '', 'a list is not a paragraph');
});

test('a list that says there are no questions has none', () => {
  for (const none of ['_None right now_', '**None.**', '(none)', 'N/A', 'No open questions.', 'Nothing yet', '~~Blue?~~']) assert.deepEqual(readProgress(`## Questions for you\n- ${none}\n`).questions, [], none);
  assert.deepEqual(readProgress('## Questions for you\n- No dark mode in the first version, right?\n').questions, ['No dark mode in the first version, right?']);
});

test('sections can be numbered, or all have one #', () => {
  const { steps, questions } = readProgress('# Map\n- [x] a\n# 2. Questions for you\n- [ ] Which?\n# Later\n- [ ] b\n');
  assert.deepEqual([questions, steps.map((s) => Boolean(s.later))], [['Which?'], [false, true]]);
  assert.deepEqual(readProgress('# Ideas\n- [ ] a\n').steps.map((s) => s.later), [undefined], 'the title of the file is not a section');
});

test('an idea that got done is counted', () => {
  const { total, done, later } = howFar(readProgress('## Improvements\n- [x] a\n- [x] b\n- [ ] c\n').steps);
  assert.deepEqual([total, done.length, later.length], [2, 2, 1]);
});
