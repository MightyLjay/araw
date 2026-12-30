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
