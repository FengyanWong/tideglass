(() => {
  'use strict';

  const engine = window.TideEngine;
  const voyage = engine.catalog;
  const byId = id => document.getElementById(id);
  const dialog = byId('dialog');
  const board = TideBoard.mount(byId('chart'), { onTurn: turn });
  const pad = n => String(n).padStart(2, '0');
  const today = () => new Date().toISOString().slice(0, 10);
  const seedPattern = /^[A-Za-z0-9_-]{1,24}$/;
  const chapters = [
    ['The harbour', 'harbour', 'A striped lighthouse over a teal sea at dusk', '64% 23%'],
    ['The sound', 'sound', 'A sea arch and a distant light in the evening mist', '82% 43%'],
    ['The crossing', 'crossing', 'Twin beams meet above a moonlit strait', '88% 28%']
  ];
  const objects = [
    ['source', 'Lamp', 'The gold lamp sends a beam in one fixed direction.'],
    ['mirror', 'Mirror', 'Tap a brass ring to rotate its mirror by a quarter turn.'],
    ['beacon', 'Lighthouse', 'Light a window by sending the beam through it. The beam keeps going.'],
    ['reef', 'Reef', 'A jagged reef stops the beam. Find another way around.'],
    ['prism', 'Prism', 'A fixed prism sends light both straight ahead and along a reflected path.']
  ];
  const paths = {
    book: 'M12 6C9 4 6 4 2 4.5V19q6-1 10 1 4-2 10-1V4.5Q16 3.5 12 6v14',
    calendar: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7.5 3v4m9-4v4M3 10h18M8 14h1m3 0h1m3 0h1m-9 3h1m3 0h1',
    mute: 'M3 9h4l5-4v14l-5-4H3ZM16 10l5 5m0-5-5 5',
    sound: 'M3 9h4l5-4v14l-5-4H3ZM16 8q4 4 0 8m3-11q6 7 0 14',
    help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9.2 9a3 3 0 1 1 4.5 2.8Q12 13 12 14.4M12 17.3v.1',
    info: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 10v7m0-10v.1',
    undo: 'M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v1',
    reset: 'M4 4v6h6M4 10a8.5 8.5 0 1 1 .8 6',
    hint: 'M9 17c0-4-4-3-4-9a7 7 0 0 1 14 0c0 6-4 5-4 9ZM10 21h4',
    compass: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM17 7l-3 7-7 3 3-7ZM10 10l4 4',
    check: 'M4 12l5 5L20 6',
    close: 'M5 5l14 14m0-14L5 19',
    next: 'M3 12h17m-7-7 7 7-7 7'
  };
  function icon(name) {
    return '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="' + paths[name] + '"/></svg>';
  }
  document.querySelectorAll('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon));

  // The log is the single source of truth for the current mirror positions.
  // Keep an in-memory copy when the browser disallows storage on file URLs.
  const memory = new Map();
  function read(id) {
    if (memory.has(id)) return memory.get(id);
    try { return JSON.parse(localStorage.getItem('tideglass:1:' + id)); }
    catch { return null; }
  }
  function write(id, value) {
    memory.set(id, value);
    try { localStorage.setItem('tideglass:1:' + id, JSON.stringify(value)); }
    catch { /* A private session can still switch charts and undo. */ }
  }

  let level, run, trace, mask, suggestion, winTimer;
  let sound = read('sound') === true;
  let audio;
  const key = () => level.id + (level.seed ? '/' + level.seed : '');
  function best(item) {
    const score = read(item.id)?.best;
    return Number.isSafeInteger(score) && score >= item.par ? score : null;
  }
  const finished = items => items.filter(best).length;
  const chapter = () => chapters[level.seed ? 2 : Math.floor(voyage.indexOf(level) / 4)];
  const position = m => String.fromCharCode(65 + m.x) + (m.y + 1);

  function soundButton() {
    const control = byId('sound');
    control.innerHTML = icon(sound ? 'sound' : 'mute');
    control.setAttribute('aria-pressed', String(sound));
    control.title = sound ? 'Turn sound off' : 'Turn sound on';
  }
  function chime(...notes) {
    if (!sound || !window.AudioContext) return;
    try {
      audio ??= new AudioContext();
      if (audio.state === 'suspended') audio.resume();
      notes.forEach((frequency, i) => {
        const time = audio.currentTime + 0.09 * i;
        const tone = audio.createOscillator();
        const volume = audio.createGain();
        tone.frequency.value = frequency;
        volume.gain.setValueAtTime(0, time);
        volume.gain.linearRampToValueAtTime(0.065, time + 0.012);
        volume.gain.exponentialRampToValueAtTime(0.0001, time + 0.58);
        tone.connect(volume).connect(audio.destination);
        tone.start(time);
        tone.stop(time + 0.6);
      });
    } catch { /* Audio is optional. */ }
  }

  function requestedChart() {
    const query = new URLSearchParams(location.search);
    if (query.has('daily')) {
      const date = query.get('daily');
      const valid = /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) &&
        new Date(date).toISOString().slice(0, 10) === date;
      return engine.daily(valid ? date : today());
    }
    if (seedPattern.test(query.get('seed') || '')) return engine.generate(query.get('seed'));
    return voyage.find(item => item.id === query.get('chart')) || voyage[0];
  }

  function openChart(item, navigate = true) {
    clearTimeout(winTimer);
    if (dialog.open) dialog.close();
    level = item;
    const index = voyage.indexOf(item);
    const isDaily = item.id === 'daily';
    if (navigate) {
      const url = new URL(location.href);
      url.search = new URLSearchParams(item.seed ?
        { [isDaily ? 'daily' : 'seed']: item.seed } : { chart: item.id });
      url.hash = '';
      if (url.href !== location.href) {
        try { history.pushState(null, '', url); } catch { /* Local file preview. */ }
      }
    }
    const previous = read(key());
    const validLog = Array.isArray(previous?.moves) && previous.moves.every(
      id => Number.isInteger(id) && id >= 0 && id < item.mirrors.length);
    run = {
      moves: validLog ? previous.moves.slice() : [],
      best: Number.isSafeInteger(previous?.best) && previous.best >= item.par ? previous.best : null
    };
    mask = run.moves.reduce(engine.flip, item.start);
    suggestion = null;
    document.title = 'Tideglass · ' + item.title;
    byId('daily').setAttribute('aria-current', String(isDaily));
    byId('level-title').textContent = item.title;
    byId('chapter').textContent = isDaily
      ? new Date(item.seed).toLocaleDateString('en-GB', { timeZone: 'UTC', dateStyle: 'medium' })
      : 'Chart ' + pad(index + 1) + ' / ' + voyage.length;
    if (item.id === 'generated') {
      const code = document.createElement('span');
      code.className = 'seed-code';
      code.textContent = item.seed;
      byId('chapter').replaceChildren('Seed ', code);
    }
    const [, picture, alt, focus] = chapter();
    const art = byId('illustration');
    art.src = 'assets/' + picture + '.webp';
    art.alt = alt;
    art.style.objectPosition = focus;
    const count = ['zero', 'one', 'two', 'three', 'four', 'five'][item.beacons.length];
    byId('objective').textContent = item.prisms.length
      ? 'Prisms split the beam. Light all ' + count + ' lighthouses at once.'
      : 'Turn the mirrors to light all ' + count + ' lighthouses at once.';
    byId('total').textContent = ' / ' + item.beacons.length;
    byId('par').textContent = item.par;
    byId('key-items').innerHTML = objects.filter(([type]) => type !== 'prism' || item.prisms.length)
      .map(([type, title]) => '<div class="key-item"><span aria-hidden="true">' +
        TideBoard.symbol(type) + '</span><span>' + title + '</span></div>').join('');
    drawVoyage();
    draw(item.title + '. ');
    if (navigate) {
      byId('level-title').focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }

  function drawVoyage() {
    byId('voyage-score').textContent = finished(voyage) + ' / ' + voyage.length;
    byId('stops').innerHTML = voyage.map((item, i) => {
      const done = best(item);
      const name = 'Chart ' + pad(i + 1) + ', ' + item.title + (done ? ', best ' + done : '');
      return '<button class="stop' + (done ? ' cleared' : '') + '" data-index="' + i +
        '" aria-current="' + (level === item) + '" title="' + name + '" aria-label="' + name + '">' +
        (done && level !== item ? icon('check') : pad(i + 1)) + '</button>';
    }).join('');
  }

  function draw(announcement = '') {
    trace = engine.trace(level, mask);
    board.update(level, mask, trace, suggestion);
    byId('turns').textContent = run.moves.length;
    byId('lit').textContent = trace.lit.length;
    byId('undo').disabled = !run.moves.length;
    byId('reset').disabled = !run.moves.length;
    const hint = suggestion === null ? '' : position(level.mirrors[suggestion]);
    const message = byId('tool-message');
    message.classList.toggle('complete', trace.solved);
    message.textContent = trace.solved ? 'All beacons lit' : hint ? 'Rotate the mirror at ' + hint + '.' : '';
    byId('assist').innerHTML = trace.solved ? 'Results' + icon('next') :
      hint ? 'Turn ' + hint : icon('hint') + 'Hint';
    byId('live').textContent = announcement + (message.textContent ||
      (trace.lit.length + ' of ' + level.beacons.length + ' lit. Turns ' + run.moves.length + '.'));
  }

  function turn(id) {
    if (trace.solved) return results();
    const before = trace.lit.length;
    suggestion = null;
    mask = engine.flip(mask, id);
    run.moves.push(id);
    draw(position(level.mirrors[id]) + ' turned. ');
    if (trace.solved) {
      run.best = Math.min(run.best ?? Infinity, run.moves.length);
      chime(392, 493.88, 587.33, 783.99);
      winTimer = setTimeout(results, 650);
    } else if (trace.lit.length > before) chime(523.25, 659.25);
    else chime(trace.lit.length < before ? 246.94 : 329.63);
    write(key(), run);
    if (trace.solved) drawVoyage();
  }

  function undo() {
    if (!run.moves.length) return;
    clearTimeout(winTimer);
    suggestion = null;
    mask = engine.flip(mask, run.moves.pop());
    write(key(), run);
    draw('Undone. ');
    chime(293.66);
  }
  function restart() {
    clearTimeout(winTimer);
    dialog.close();
    mask = level.start;
    suggestion = null;
    run.moves = [];
    write(key(), run);
    draw('Chart reset. ');
    byId('chart').focus({ preventScroll: true });
  }
  function assist() {
    if (trace.solved) return results();
    if (suggestion !== null) return turn(suggestion);
    suggestion = engine.hint(level, mask);
    draw();
  }

  function modal(label, title, body) {
    clearTimeout(winTimer);
    byId('content').innerHTML = '<div class="modal-top"><span class="modal-kicker">' + label +
      '</span><button class="close" data-command="close" aria-label="Close">' + icon('close') +
      '</button></div><h2 id="dialog-title" tabindex="-1">' + title + '</h2>' + body;
    document.body.classList.add('open');
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    byId('dialog-title').focus({ preventScroll: true });
  }
  const button = (command, text, primary = false) => '<button data-command="' + command +
    '" class="' + (primary ? 'main-action' : 'secondary') + '">' + text + '</button>';
  const paragraph = copy => '<p class="dialog-copy">' + copy + '</p>';
  const actions = (...buttons) => '<div class="dialog-actions">' + buttons.join('') + '</div>';

  function help() {
    modal('Keeper’s guide', 'How to play',
      paragraph('Use one beam to light every lighthouse at the same time. Follow the gold line from the lamp to see where to turn it next.') +
      '<div class="help-list">' + objects.map(([type, name, copy]) =>
        '<div class="help-entry"><span class="help-symbol" aria-hidden="true">' +
        TideBoard.symbol(type) + '</span><div><strong>' + name + '</strong><p>' +
        copy + '</p></div></div>').join('') + '</div>' +
      '<p class="keyboard">Use the arrow keys between mirrors and Enter or Space to turn. Press Z to undo. Hint marks a mirror on a shortest route from your current position.</p>' +
      actions(button('close', 'Back to chart', true)));
  }

  function book() {
    let rows = '';
    chapters.forEach(([name], section) => {
      const items = voyage.slice(section * 4, section * 4 + 4);
      rows += '<h3 class="book-chapter">' + name + '<span class="chapter-count">' +
        finished(items) + ' / ' + items.length + '</span></h3>';
      items.forEach(item => {
        const i = voyage.indexOf(item);
        const turns = best(item);
        const score = turns ? icon('check') + (turns === item.par ? 'Par ' : 'Best ') + turns :
          read(item.id)?.moves?.length ? 'In progress' : 'Par ' + item.par;
        rows += '<button class="book-row" data-index="' + i + '"><span class="book-index">' +
          pad(i + 1) + '</span><span class="book-title">' + item.title + '</span><span class="book-status' +
          (turns ? ' done' : '') + '">' + score + '</span></button>';
      });
    });
    modal('Your voyage · ' + finished(voyage) + ' / ' + voyage.length, 'Chart book',
      paragraph('Pick any chart. Your progress is saved in this browser when storage is available.') +
      '<div class="alternatives">' + button('daily', icon('calendar') + 'Daily chart') +
      button('random', 'Random chart') + '</div>' +
      '<form id="seed-form"><label class="seed-label" for="seed">Play a shared seed</label>' +
      '<div class="seed-entry"><input id="seed" maxlength="24" required pattern="[A-Za-z0-9_\\-]{1,24}" ' +
      'placeholder="e.g. seaglass" autocapitalize="off" spellcheck="false" ' +
      'title="Use letters, numbers, underscores or hyphens"><button class="main-action">Play</button></div></form>' +
      rows);
  }

  function results() {
    if (!trace.solved) return;
    const next = voyage.indexOf(level) + 1;
    const more = next > 0 && next < voyage.length;
    const complete = next && finished(voyage) === voyage.length;
    const optimal = run.moves.length === level.par;
    const message = complete ? 'Every lighthouse on all twelve charts is shining. The passage is safe from Gull Harbour to Midnight Crossing.' :
      level.id === 'daily' ? 'The strait is clear for today. A fresh chart arrives at midnight UTC.' :
      level.title + ' is bright again. ' + (optimal ? 'You used the fewest possible turns.' : 'Try again to reach par or sail on.');
    modal(level.title, complete ? 'Voyage complete' : optimal ? 'A perfect crossing' : 'All beacons lit',
      '<img class="won-art" src="assets/' + chapter()[1] + '.webp" alt="">' +
      paragraph(message) + '<div class="finish-stat">' + icon('check') + run.moves.length +
      ' turns &nbsp;·&nbsp; Par ' + level.par + ' &nbsp;·&nbsp; Best ' + run.best + '</div>' +
      actions(more ? button('next', 'Next chart' + icon('next'), true) :
        button('random', 'Random chart' + icon('next'), true),
      button('restart', 'Replay'), button('close', 'View chart')));
  }

  const commands = {
    help, book, undo, restart, hint: assist,
    daily: () => openChart(engine.daily(today())),
    random: () => openChart(engine.generate(Math.random().toString(36).slice(2, 10))),
    next: () => openChart(voyage[voyage.indexOf(level) + 1]),
    close: () => dialog.close(),
    reset: () => modal(level.title, 'Reset this chart?',
      paragraph('Start over from the first turn. Your best score and other charts will stay saved.') +
      actions(button('restart', 'Reset chart', true), button('close', 'Keep playing'))),
    par: () => modal('Scoring', 'What is par?',
      paragraph('Par is the fewest mirror turns needed to solve a chart from the start. Here it’s ' + level.par + '.') +
      paragraph('Take as many turns as you like. Undo removes a turn from your count. Hints are free.') +
      actions(button('close', 'Got it', true))),
    sound: () => {
      sound = !sound;
      write('sound', sound);
      soundButton();
      if (sound) chime(392, 523.25);
    }
  };
  document.addEventListener('click', event => {
    const el = event.target.closest('button');
    if (!el || el.disabled) return;
    if (el.dataset.index !== undefined) openChart(voyage[Number(el.dataset.index)]);
    else if (el.dataset.command) commands[el.dataset.command]();
  });
  document.addEventListener('submit', event => {
    if (event.target.id !== 'seed-form') return;
    event.preventDefault();
    const seed = byId('seed').value.trim();
    if (seedPattern.test(seed)) openChart(engine.generate(seed));
  });
  document.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey || dialog.open || event.repeat) return;
    if (event.key.toLowerCase() === 'z') undo();
  });
  dialog.addEventListener('close', () => document.body.classList.toggle('open', dialog.open));
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  window.addEventListener('popstate', () => openChart(requestedChart(), false));
  soundButton();
  openChart(requestedChart(), false);
})();
