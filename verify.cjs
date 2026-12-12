'use strict';

// Run with "node verify.cjs". The reference implementation uses vectors,
// recursive branching and exhaustive winning masks, independent of engine.js.
const assert = require('node:assert/strict');
const game = require('./dist/engine.js');

const directions = { E: [1, 0], W: [-1, 0], N: [0, -1], S: [0, 1] };
const sorted = values => [...values].sort((a, b) => a - b);
const key = (x, y) => x + ',' + y;
const bits = n => n.toString(2).replaceAll('0', '').length;
const count = board => 2 ** board.mirrors.length;

function reference(board) {
  const { source, cols, rows } = board;
  const pieces = new Map();
  function add(piece, kind) {
    const { x, y } = piece;
    assert(Number.isInteger(x) && x >= 0 && x < cols);
    assert(Number.isInteger(y) && y >= 0 && y < rows);
    assert(!pieces.has(key(x, y)), 'Overlapping pieces on ' + board.title);
    pieces.set(key(x, y), { ...piece, kind });
  }

  add(source, 'source');
  for (const kind of ['mirrors', 'beacons', 'reefs', 'prisms']) {
    board[kind].forEach((piece, index) => {
      if (kind === 'mirrors' || kind === 'beacons') assert.equal(piece.id, index);
      if (kind === 'prisms') assert.equal(typeof piece.slash, 'boolean');
      add(piece, kind);
    });
  }

  return state => {
    const visited = new Set(), lit = new Set(), hit = new Set();
    function shine(x, y, vx, vy) {
      for (;;) {
        x += vx;
        y += vy;
        if (x < 0 || y < 0 || x >= cols || y >= rows) return;
        const step = key(x, y) + ':' + key(vx, vy);
        if (visited.has(step)) return;
        visited.add(step);
        const piece = pieces.get(key(x, y));
        if (!piece) continue;
        if (piece.kind === 'reefs' || piece.kind === 'source') return;
        if (piece.kind === 'beacons') lit.add(piece.id);
        if (piece.kind === 'mirrors') {
          hit.add(piece.id);
          const rising = Math.floor(state / 2 ** piece.id) % 2;
          [vx, vy] = rising ? [-vy, -vx] : [vy, vx];
        }
        if (piece.kind === 'prisms') {
          const sign = piece.slash ? -1 : 1;
          shine(x, y, sign * vy, sign * vx);
        }
      }
    }
    shine(source.x, source.y, ...directions[source.dir]);
    return { hit, lit, solved: lit.size === board.beacons.length };
  };
}

function winningMasks(board, simulate) {
  const wins = [];
  for (let state = 0; state < count(board); state++) {
    if (simulate(state).solved) wins.push(state);
  }
  assert(wins.length > 0, 'Unsolvable chart ' + board.id);
  return wins;
}

function verifyState(board, state, simulate, wins) {
  const expected = simulate(state);
  const actual = game.trace(board, state);
  assert.deepEqual(sorted(actual.lit), sorted(expected.lit));
  assert.deepEqual(sorted(actual.hit), sorted(expected.hit));
  assert.equal(actual.solved, expected.solved);
  const optimal = Math.min(...wins.map(solution => bits(solution ^ state)));
  if (state === board.start) assert.equal(board.par, optimal);
  const { moves, distance } = game.solve(board, state);
  assert.equal(distance, optimal);
  assert.equal(moves.length, optimal);
  for (const move of moves) {
    assert(simulate(state).hit.has(move), 'Hint must affect the live beam');
    assert.equal(game.hint(board, state), move);
    state = game.flip(state, move);
  }
  assert(simulate(state).solved);
  assert.equal(game.hint(board, state), null);
}

// A beam from the west passes through the splitter and travels a rectangle
// counterclockwise back into it. Its second branch still has to reach beacon 1.
const loop = {
  cols: 8, rows: 6, start: 5,
  source: { x: 0, y: 2, dir: 'E' },
  mirrors: [{ id: 0, x: 5, y: 2 }, { id: 1, x: 5, y: 0 }, { id: 2, x: 2, y: 0 }],
  prisms: [{ x: 2, y: 2, slash: false }],
  beacons: [{ id: 0, x: 3, y: 0 }, { id: 1, x: 2, y: 4 }],
  reefs: []
};
const cycle = game.trace(loop);
assert(cycle.solved && cycle.segments.length < 20);
assert.deepEqual(sorted(cycle.lit), [0, 1]);
const blocked = { ...loop, reefs: [{ x: 2, y: 3 }] };
assert.deepEqual(game.trace(blocked).lit, [0]);

const { catalog } = game;
assert.equal(new Set(catalog.map(board => board.id)).size, 12);
assert.equal(game.trace(catalog[0]).lit.length, 1);
assert.deepEqual(catalog.map(board => board.par), [2, 3, 3, 4, 3, 4, 5, 5, 5, 6, 6, 7]);
let campaignChecks = 0;
for (const board of catalog) {
  const simulate = reference(board);
  const wins = winningMasks(board, simulate);
  for (let state = 0; state < count(board); state++) {
    verifyState(board, state, simulate, wins);
    campaignChecks++;
  }
}

const date = '2026-12-12';
assert.deepEqual(game.daily(date), { ...game.generate(date), id: 'daily', title: 'Daily Crossing' });
assert.deepEqual(game.generate('  27 '), game.generate(27));
assert.deepEqual(game.generate('å'), game.generate('a\u030a'));
assert.equal(game.generate('fallback-3').par, 5);

const seeds = 1000;
const layouts = new Set(), pars = new Set(), prismCounts = new Set();
let generatedChecks = 0;
for (let i = 0; i < seeds; i++) {
  const board = game.generate('check-' + i);
  assert.deepEqual(board, game.generate(board.seed));
  const simulate = reference(board);
  const wins = winningMasks(board, simulate);
  verifyState(board, board.start, simulate, wins);
  generatedChecks += count(board);
  const mirrors = board.mirrors.map(({ x, y }) => key(x, y)).sort();
  layouts.add(JSON.stringify([board.source, mirrors]));
  pars.add(board.par);
  prismCounts.add(board.prisms.length);
}
assert.equal(layouts.size, seeds);
assert.deepEqual(sorted(pars), [3, 4, 5]);
assert.deepEqual(sorted(prismCounts), [0, 1, 2]);
console.log('Passed', catalog.length, 'charts and', campaignChecks, 'campaign positions.');
console.log('Passed', seeds, 'unique generated layouts and', generatedChecks, 'reference simulations.');
