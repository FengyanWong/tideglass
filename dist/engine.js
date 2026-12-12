(function (root) {
  'use strict';

  const cols = 8, rows = 6;
  const headings = ['E', 'S', 'W', 'N'];
  const dx = [1, 0, -1, 0], dy = [0, 1, 0, -1];
  const slash = (state, id) => Boolean(state & (1 << id));
  const flip = (state, id) => state ^ (1 << id);
  const tile = (x, y) => y * cols + x;
  const inBounds = (x, y) => x >= 0 && x < cols && y >= 0 && y < rows;
  const boardMaps = new WeakMap();
  const plans = new WeakMap();

  function optics(board) {
    if (boardMaps.has(board)) return boardMaps.get(board);
    const map = Array(cols * rows).fill(null);
    for (const type of ['mirrors', 'beacons', 'prisms', 'reefs']) {
      for (const item of board[type]) map[tile(item.x, item.y)] = { type, item };
    }
    map[tile(board.source.x, board.source.y)] = { type: 'source', item: board.source };
    boardMaps.set(board, map);
    return map;
  }

  // A ray can visit the same tile from multiple directions. Only the same
  // tile and heading together imply that all its downstream light is known.
  function illuminate(board, state, view) {
    const map = optics(board);
    const seen = new Uint8Array(cols * rows);
    const branches = [[board.source.x, board.source.y, headings.indexOf(board.source.dir)]];
    let lit = 0;
    while (branches.length) {
      let [x, y, direction] = branches.pop();
      let from = view ? { x, y } : null;
      for (;;) {
        x += dx[direction];
        y += dy[direction];
        if (!inBounds(x, y)) {
          if (view) {
            const to = { x: x - dx[direction] / 2, y: y - dy[direction] / 2 };
            view.segments.push({ from, to });
          }
          break;
        }
        const cell = tile(x, y);
        if (seen[cell] & (1 << direction)) {
          if (view) view.segments.push({ from, to: { x, y } });
          break;
        }
        seen[cell] |= 1 << direction;
        const target = map[cell];
        if (!target) {
          if (view) view.water.add(cell);
          continue;
        }
        const { type, item } = target;
        if (type === 'beacons') {
          if (view && !(lit & (1 << item.id))) view.lit.push(item.id);
          lit |= 1 << item.id;
          continue;
        }
        if (view) {
          view.segments.push({ from, to: { x, y } });
          from = { x, y };
        }
        if (type === 'reefs' || type === 'source') break;
        // E,S,W,N encode consecutive quarter turns. XOR with 1 reflects
        // around a descending diagonal, XOR with 3 around a rising one.
        if (type === 'prisms') {
          if (view) view.prisms.add(cell);
          branches.push([x, y, direction ^ (item.slash ? 3 : 1)]);
        } else {
          if (view && !view.hit.includes(item.id)) view.hit.push(item.id);
          direction ^= slash(state, item.id) ? 3 : 1;
        }
      }
    }
    return lit === (1 << board.beacons.length) - 1;
  }

  function trace(board, state = board.start) {
    const view = { segments: [], lit: [], hit: [], water: new Set(), prisms: new Set() };
    view.solved = illuminate(board, state, view);
    return view;
  }

  // Multi-source breadth-first search over mirror orientations computes the
  // exact remaining number of turns from every state, including alternate wins.
  function distances(board) {
    if (plans.has(board)) return plans.get(board);
    const count = 1 << board.mirrors.length;
    const distance = new Int16Array(count).fill(-1);
    const queue = new Uint16Array(count);
    let end = 0;
    for (let state = 0; state < count; state++) {
      if (!illuminate(board, state, null)) continue;
      distance[state] = 0;
      queue[end++] = state;
    }
    for (let i = 0; i < end; i++) {
      const state = queue[i];
      for (let id = 0; id < board.mirrors.length; id++) {
        const next = flip(state, id);
        if (distance[next] !== -1) continue;
        distance[next] = distance[state] + 1;
        queue[end++] = next;
      }
    }
    plans.set(board, distance);
    return distance;
  }

  function hint(board, state = board.start) {
    const distance = distances(board);
    if (!(distance[state] > 0)) return null;
    // A winning orientation must change some mirror the beam currently
    // reaches. Prefer such a change so the player sees the reason for it.
    for (const id of trace(board, state).hit) {
      if (distance[flip(state, id)] === distance[state] - 1) return id;
    }
    return null;
  }

  function solve(board, state = board.start) {
    const distance = distances(board)[state];
    const moves = [];
    while (moves.length < distance) {
      const id = hint(board, state);
      if (id === null) throw new Error('No improving mirror on a live ray.');
      moves.push(id);
      state = flip(state, id);
    }
    return { distance, moves };
  }

  function parse(title, lines) {
    const board = { id: title.toLowerCase().replaceAll(' ', '-'), title, cols, rows, start: 0,
      source: null, mirrors: [], beacons: [], reefs: [], prisms: [] };
    if (lines.length !== rows || lines.some(row => row.length !== cols)) throw new Error('Invalid chart dimensions');
    lines.forEach((line, y) => {
      for (let x = 0; x < cols; x++) {
        const ch = line[x];
        if (ch === '/' || ch === 'z') {
          const id = board.mirrors.length;
          board.mirrors.push({ id, x, y });
          if (ch === '/') board.start = flip(board.start, id);
        } else if (ch === 'o') board.beacons.push({ id: board.beacons.length, x, y });
        else if (ch === '#') board.reefs.push({ x, y });
        else if (ch === 'p' || ch === 'q') board.prisms.push({ x, y, slash: ch === 'p' });
        else if (headings.includes(ch)) board.source = { x, y, dir: ch };
        else if (ch !== '.') throw new Error('Unexpected chart symbol ' + ch);
      }
    });
    board.par = distances(board)[board.start];
    if (board.par < 1) throw new Error('Chart must start unsolved and have a solution');
    return board;
  }

  // Rows run north to south. o = lighthouse, # = reef, / and z = mirror
  // diagonals, p and q = fixed splitters, and E/S/W/N = a lamp's heading.
  const catalog = [
    parse('Gull Harbour', [
      '........',
      '#./../..',
      '..o....o',
      '....#o..',
      'E./.././',
      '......#.'
    ]),
    parse('Seal Rock', [
      '..S.....',
      '..z..z.#',
      '.#..z../',
      '.....o..',
      '#...o..o',
      '....././'
    ]),
    parse('Brine Cut', [
      '.#....o.',
      '........',
      '#....#o.',
      '.../oz..',
      '.z./.z.W',
      './o...z.'
    ]),
    parse('Windward Reach', [
      '.......#',
      './../...',
      'o.....#.',
      'o...o.#.',
      '//o/...z',
      '.N.//...'
    ]),
    parse('Prism Sound', [
      '/o../...',
      'q..zo...',
      '..z.z#..',
      'E../....',
      '........',
      '.#o.#...'
    ]),
    parse('Lantern Bay', [
      '#S.o.z#.',
      'z....o./',
      '......#.',
      'q.oz....',
      '.z....oz',
      'z./.....'
    ]),
    parse('Shoal Passage', [
      '#.zz....',
      '........',
      '/..o.z..',
      '.#oz..q.',
      '/../....',
      '.#/z.No.'
    ]),
    parse('Moonlit Narrows', [
      '/.....z.',
      '..p/..o/',
      '../..ozW',
      'z.......',
      '.##o....',
      '..#/o.z.'
    ]),
    parse('Twin Channels', [
      '.#z..../',
      '..q./#..',
      '..#.po.o',
      './.oo..z',
      'E...z.z.',
      '.z../...'
    ]),
    parse('Glasswater Strait', [
      '..z.oz/#',
      '...zo/q.',
      '...o....',
      '#/...zz.',
      '.o/pz.#.',
      '.....N..'
    ]),
    parse('Northwatch Reef', [
      '..z//...',
      './.....W',
      '../...q.',
      '#o/oz#.o',
      './o...pz',
      '.o.z..#.'
    ]),
    parse('Midnight Crossing', [
      'o..S.#/z',
      '.zoz.../',
      '.qoz./..',
      '/..z#.o.',
      './....z.',
      '#....qo.'
    ])
  ];

  function randomGenerator(seed) {
    let word = 2166136261;
    for (const letter of seed) word = Math.imul(word ^ letter.codePointAt(0), 16777619);
    return function random() {
      word = (word + 0x6D2B79F5) >>> 0;
      let bits = Math.imul(word ^ word >>> 15, word | 1);
      bits ^= bits + Math.imul(bits ^ bits >>> 7, bits | 61);
      return ((bits ^ bits >>> 14) >>> 0) / 4294967296;
    };
  }

  function draw(random, items) {
    const index = Math.floor(random() * items.length);
    return items.splice(index, 1)[0];
  }

  function place(cell) {
    return { x: cell % cols, y: Math.floor(cell / cols) };
  }

  function buildLayout(random, spec) {
    const direction = Math.floor(random() * 4);
    const entry = (n) => 1 + Math.floor(random() * (n - 2));
    const x = dx[direction] ? (direction === 0 ? 0 : cols - 1) : entry(cols);
    const y = dy[direction] ? (direction === 1 ? 0 : rows - 1) : entry(rows);
    const source = { x, y, dir: headings[direction] };
    const span = dx[direction] ? cols : rows;
    const length = 1 + Math.floor(random() * (span - 2));
    const approach = new Set();
    for (let i = 0; i <= length; i++) approach.add(tile(x + dx[direction] * i, y + dy[direction] * i));
    const free = Array.from({ length: cols * rows }, (_, i) => i).filter(i => !approach.has(i));
    const mirrors = [{ x: x + dx[direction] * length, y: y + dy[direction] * length, id: 0 }];
    const prisms = [];
    for (let id = 1; id < spec.mirrors; id++) mirrors.push({ ...place(draw(random, free)), id });
    for (let i = 0; i < spec.prisms; i++) prisms.push({ ...place(draw(random, free)), slash: random() < .5 });
    return { cols, rows, source, mirrors, prisms, reefs: [], beacons: [] };
  }

  // Generate the path first. All targets must be reachable together and reefs
  // must be clear of that path. No winning state is stored in the final board.
  function tryLayout(random, spec) {
    const layout = buildLayout(random, spec);
    const count = 1 << layout.mirrors.length;
    let route;
    for (let i = 0; i < 32; i++) {
      const test = trace(layout, Math.floor(random() * count));
      if (test.hit.length < spec.par || test.water.size < spec.beacons + 3) continue;
      if (test.prisms.size !== spec.prisms) continue;
      route = test;
      break;
    }
    if (!route) return null;
    const firstMirror = layout.mirrors[0];
    const water = [...route.water].filter(cell => {
      const { x, y } = place(cell);
      const src = layout.source;
      if (src.x === firstMirror.x) return x !== src.x || (src.y - y) * (firstMirror.y - y) > 0;
      return y !== src.y || (src.x - x) * (firstMirror.x - x) > 0;
    });
    if (water.length < spec.beacons) return null;
    // Keep a target near the end of the route, so reaching it takes several turns.
    const ending = water.splice(-Math.max(1, Math.floor(water.length / 4)));
    const beacons = [{ id: 0, ...place(draw(random, ending)) }];
    water.push(...ending);
    for (let i = 1; i < spec.beacons; i++) beacons.push({ id: i, ...place(draw(random, water)) });
    const free = optics(layout).flatMap((item, i) => !item && !route.water.has(i) ? [i] : []);
    const reefs = [];
    while (free.length && reefs.length < spec.reefs) reefs.push(place(draw(random, free)));
    const board = { ...layout, beacons, reefs };
    const distance = distances(board);
    const options = [];
    for (let state = 0; state < distance.length; state++) {
      if (distance[state] === spec.par) options.push(state);
    }
    let best = -1;
    // Choose a start that already draws a legible beam and leaves real work.
    for (let trial = 0; trial < 22 && options.length; trial++) {
      const start = draw(random, options);
      const view = trace(board, start);
      const score = Math.min(view.water.size, 8) + Math.min(view.hit.length, 3) * 2 +
        (view.lit.length === 1 ? 6 : view.lit.length ? 3 : 0);
      if (score > best) {
        board.start = start;
        best = score;
      }
    }
    if (best < 0) return null;
    board.par = spec.par;
    return board;
  }

  function search(seed) {
    const random = randomGenerator('tideglass-v1|' + seed);
    const par = 3 + Math.floor(random() * 3);
    const spec = { par, mirrors: 7 + Math.floor(random() * 3), prisms: Math.floor(random() * 3),
      beacons: 3 + Math.floor(random() * 2), reefs: 3 + Math.floor(random() * 3) };
    for (let i = 0; i < 500; i++) {
      const board = tryLayout(random, spec);
      if (board) return board;
    }
    return null;
  }

  function generate(value) {
    const seed = String(value ?? 'morning').normalize('NFC').trim() || 'morning';
    // Cap work on any one seed. A known playable stream covers the unlikely
    // case in which all 500 layouts miss the requested difficulty.
    const board = search(seed) || search('fallback-3');
    return Object.assign(board, { id: 'generated', seed, title: 'Open Waters' });
  }

  function daily(date) {
    return Object.assign(generate(date), { id: 'daily', title: 'Daily Crossing' });
  }

  const api = { catalog, generate, daily, trace, flip, slash, solve, hint };
  root.TideEngine = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
