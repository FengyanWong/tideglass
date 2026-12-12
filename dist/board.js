(function(root) {
  'use strict';

  const CELL = 100;
  const LEFT = 27;
  const TOP = 27;
  const GUTTER = 40;
  let instance = 0;

  const cellName = ({
    x,
    y
  }) => String.fromCharCode(65 + x) + (y + 1);
  const cx = x => LEFT + CELL * (x + 0.5);
  const cy = y => TOP + CELL * (y + 0.5);
  const centre = ({
    x,
    y
  }) => `translate(${cx(x)} ${cy(y)})`;

  // Every board and legend entry owns its paint servers. A preview can sit
  // beside the playable chart without resolving a gradient in the wrong SVG.
  const unique = markup => markup.replaceAll('@tg-', 'tc' + (++instance) + '-');
  const svgPaint = `
    <linearGradient id="@tg-sea" x1="0" x2=".7" y1=".1" y2="1">
      <stop stop-color="#153f49"/><stop offset=".45" stop-color="#123440"/>
      <stop offset="1" stop-color="#0d2c39"/>
    </linearGradient>
    <radialGradient id="@tg-depth">
      <stop stop-color="#368788" stop-opacity=".28"/>
      <stop offset=".57" stop-color="#287578" stop-opacity=".13"/>
      <stop offset="1" stop-color="#26777d" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="@tg-brass" cx=".29" cy=".17" r=".86">
      <stop stop-color="#fff0bc"/><stop offset=".3" stop-color="#d6a364"/>
      <stop offset=".67" stop-color="#b07641"/><stop offset=".9" stop-color="#92643e"/>
      <stop offset="1" stop-color="#63452f"/>
    </radialGradient>
    <linearGradient id="@tg-inset" x1=".2" y1=".05" x2=".85" y2="1">
      <stop stop-color="#39515b"/><stop offset=".5" stop-color="#183844"/>
      <stop offset="1" stop-color="#102633"/>
    </linearGradient>
    <linearGradient id="@tg-glass" x1="0" x2="1" y1="0" y2="1">
      <stop stop-color="#c6faf9"/><stop offset=".23" stop-color="#8dd8d8"/>
      <stop offset=".65" stop-color="#41888e"/><stop offset="1" stop-color="#215968"/>
    </linearGradient>
    <linearGradient id="@tg-ivory">
      <stop stop-color="#d1b88b"/><stop offset=".26" stop-color="#fff0cc"/>
      <stop offset=".55" stop-color="#eee0bd"/><stop offset=".77" stop-color="#bfb8a2"/>
      <stop offset="1" stop-color="#818e87"/>
    </linearGradient>
    <linearGradient id="@tg-red">
      <stop stop-color="#a04737"/><stop offset=".35" stop-color="#f0714f"/>
      <stop offset=".75" stop-color="#c8523e"/><stop offset="1" stop-color="#8c342e"/>
    </linearGradient>
    <radialGradient id="@tg-light">
      <stop stop-color="#fff5ae"/><stop offset=".18" stop-color="#ffd56c" stop-opacity=".86"/>
      <stop offset=".42" stop-color="#ffb84c" stop-opacity=".43"/>
      <stop offset=".7" stop-color="#ffac38" stop-opacity=".14"/>
      <stop offset="1" stop-color="#ffbc4a" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="@tg-black">
      <stop stop-color="#03141b" stop-opacity=".91"/>
      <stop offset=".62" stop-color="#061c24" stop-opacity=".75"/>
      <stop offset="1" stop-color="#051821" stop-opacity="0"/>
    </radialGradient>`;

  function waves(width, height) {
    // A seeded distribution avoids obvious tile repeats in the open water.
    let seed = 213151;

    function random() {
      seed = Math.imul(1664525, seed) + 1013904223 >>> 0;
      return seed / 4294967296;
    }
    const swells = ['', '', ''];
    for (let i = 0; i < 540; i++) {
      const x = Math.round(random() * width);
      const y = Math.round(random() * height);
      const len = 3 + Math.round(7 * random());
      const line = `M${x} ${y}q${len / 2} 2 ${len} 0t${len} 0`;
      swells[i % 3] += line;
      if (i % 5 === 0) swells[i % 3] += `m-${len} 4q3 1 7 0`;
    }
    return `<g fill="none" stroke-linecap="round">
      <path stroke="#76babb" stroke-opacity=".115" d="${swells[0]}"/>
      <path stroke="#031c29" stroke-opacity=".27" stroke-width="1.2" d="${swells[1]}"/>
      <path stroke="#88beb6" stroke-opacity=".07" d="${swells[2]}"/>
    </g>`;
  }

  function chartGrid(level) {
    let lines = '',
      labels = '',
      crosses = '';
    for (let x = 0; x <= level.cols; x++) {
      const px = LEFT + x * CELL;
      lines += `M${px} ${TOP}v${level.rows * CELL}`;
      if (x < level.cols) {
        labels += `<text x="${cx(x)}" y="14.5">${String.fromCharCode(65 + x)}</text>`;
      }
      for (let y = 0; y <= level.rows; y++) {
        const py = TOP + y * CELL;
        if (x === 0) {
          lines += `M${LEFT} ${py}h${level.cols * CELL}`;
          if (y < level.rows) labels += `<text x="13" y="${cy(y)}">${y + 1}</text>`;
        }
        if (x && y && x < level.cols && y < level.rows) {
          crosses += `M${px - 3.5} ${py}h7m-3.5 -3.5v7`;
        }
      }
    }
    return `<g fill="none" stroke="#94c4c2">
      <path d="${lines}" stroke-opacity=".2" stroke-width="1"/>
      <path d="${crosses}" stroke-opacity=".48" stroke-width="1.2"/>
    </g><g class="tg-coordinate">${labels}</g>`;
  }

  function shoal(tile, index) {
    const turn = [8, -11, 16, -5, 4][index % 5];
    return `<g transform="${centre(tile)} rotate(${turn})">
      <ellipse rx="95" ry="68" fill="url(#@tg-depth)"/>
      <g stroke="#64a5a5" stroke-linecap="round" fill="none">
        <path stroke-opacity=".2" d="M-64 15Q-72 6-56-11C-35-41-27-21-7-31S34-35 49-22Q69-16 66-3T49 22C27 25 8 44-11 38S-51 31-64 15Z"/>
        <path stroke-opacity=".24" d="M-52 6C-53-9-41-17-24-17S-3-27 18-26Q51-26 55-9T41 16C28 23 6 32-12 29S-47 24-52 6Z"/>
        <path stroke-opacity=".35" d="M-43 9Q-43-9-27-10C-11-12-9-21 14-20Q50-20 46 1T13 21Q-24 32-43 9Z"/>
        <path stroke-opacity=".3" d="M-37 30q17 7 31 5M26-32q16 3 23 12M-57-23q11-10 20-9"/>
      </g>
    </g>`;
  }

  const rocks =
    `
    <ellipse cy="14" rx="40" ry="19" fill="url(#@tg-black)"/>
    <path d="M-37 10l7-7 14-1 6-9 13 3 5-6 16 4 11 13-3 7-13 4-10 5-18-3-12 1-14-4Z"
          fill="#1a4145" stroke="#497879" stroke-width="1.4"/>
    <path d="M-31 11l5-10 8-4 6-13 11-6 11 3 8 15 9-1 8 13-13 8-7-1-11 4-12-3-10-1-8 1Z"
          fill="#253d41" stroke="#102830" stroke-width="2"/>
    <path fill="#76817a" d="M-21-2l7-13 12-7 3 4-7 12-7 6zM8-18l9 14-6 3-11-7 2-9zM19-4l8-1 6 10-7-1-6 2zM-29 6l4-6 6-1 4 5-7 2z"/>
    <path fill="#50676a" d="M-13 0l11-8 2-10 7 2 5 14-9 13-12 3zM13 0l5-4 6 10-4 6-10-1zM-26 8l5-2 4-3 7 9-8 1z"/>
    <path fill="none" stroke="#afb4a1" stroke-width="1.3" stroke-linecap="round" d="M-19-6l6-9 10-6m9 2 5 2 4 7M-28 4l4-4 4-1M22-4l4 1 3 4"/>
    <path fill="none" stroke="#93c6bc" stroke-width="1.5" stroke-linecap="round" d="M-37 6l-2 5 6 4 6 1m4 5 11 2m14-1 10 2 6-3m11-4 6-3 2-4"/>
    <path fill="none" stroke="#70a5a6" stroke-width="1" stroke-linecap="round" d="M-31 19l4 1M-6 26l10 1m19-5 7-2M37 3l3 4"/>`;

  function reef(index) {
    const sign = index % 2 ? -1 : 1;
    const small = index % 3 === 1 ? .82 : .93;
    return `<g transform="scale(${small * sign} ${small})">${rocks}
      <path d="M-31-13l3-7 5-2 6 6-6 4zM28 22l5-3 5 4-8 2z" fill="#4a6b6b" stroke="#26414a"/>
      <path d="M-28-20l5-2 3 3m53 38 3 2" fill="none" stroke="#a3aa90" stroke-width="1.4"/>
    </g>`;
  }

  function beacon() {
    return `<g transform="translate(0 8)">
      <ellipse cy="22" rx="53" ry="25" fill="url(#@tg-depth)"/>
      <g transform="translate(0 21) scale(.98 .65)">${rocks}</g>
      <path d="M-19 19l3-6 8-2 11 4 7-4 13 4 4 6-9 5-16 2-19-3z" fill="#849067" stroke="#33494a" stroke-width="1.5"/>
      <path d="M-16 19l3-4 5 1 4 1 11-1 10-2 6 4-16 4-13-2z" fill="#bbb181"/>
      <path d="M-12 23l4-28H8l4 28q-12 5-24 0z" fill="url(#@tg-ivory)" stroke="#182f38" stroke-width="2"/>
      <path d="M-7.9-4H8l1.1 8Q0 7-9 4zM-10 11q10 3 20 0l1.2 8q-12 3-22.4 0z" fill="url(#@tg-red)"/>
      <path d="M-3 25v-6q3-4 6 0v6zM-2 10V6h4v4z" fill="#24373b"/>
      <path d="M-12-6h24v4l-3 2H-9l-3-2z" fill="#483f32" stroke="#132933" stroke-width="1.4"/>
      <path d="M-8-18H8v13H-8z" fill="#203640" stroke="#142933" stroke-width="2"/>
      <path d="M-7-16H7v9H-7z" fill="#6b9392"/>
      <path class="tg-powered" d="M-7-16H7v9H-7z" fill="#fff6a6"/>
      <path d="M-3-17v11m6-11v11m-15 1v-5m24 5v-5m-24 1H-7m14 0h5M0-29v6" stroke="#1b3137" stroke-width="1.7"/>
      <path d="M-11-17l3-3 6-5h4l6 5 3 3z" fill="url(#@tg-red)" stroke="#192e36" stroke-width="1.7"/>
      <path d="M-7-20l5-4m-7 19h11" stroke="#f4cda0" stroke-width="1.2"/>
      <g class="tg-shine">
        <circle cy="-11.5" r="44" fill="url(#@tg-light)"/>
        <ellipse cy="-11.5" rx="5" ry="4" fill="#fff9c1"/>
        <path d="M-26-11h12m28 0h12" stroke="#ffe58b" stroke-linecap="round" stroke-width="1.7"/>
      </g>
    </g>`;
  }

  function source(dir) {
    const angle = {
      E: 0,
      S: 90,
      W: 180,
      N: -90
    } [dir];
    return `<circle r="50" fill="url(#@tg-light)" opacity=".52"/>
      <ellipse cy="8" rx="39" ry="32" fill="url(#@tg-black)"/>
      <circle r="28" fill="#293b3f" stroke="#0d2a35" stroke-width="3.5"/>
      <circle r="24" fill="#354848" stroke="#a57945" stroke-width="3"/>
      <circle r="20" fill="none" stroke="#dac591" stroke-dasharray="2 5" stroke-width="2"/>
      <g transform="rotate(${angle})">
        <path d="M-28-10h12l7-7h13l19-6v46L4 17H-9l-7-7h-12z" fill="url(#@tg-brass)" stroke="#4a3b2b" stroke-width="2"/>
        <path d="M-26-7h8v14h-8zm11 0h3v14h-3zM-10-12h7v24h-7z" fill="#584934" stroke="#ba8854" stroke-width="1.1"/>
        <path d="M-7-12h9l18-6M-25-6h5" fill="none" stroke="#efd59c" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M4 8l15 5v6L4 14z" fill="#775130"/>
        <ellipse cx="22" rx="8" ry="22" fill="#eaba67" stroke="#6d4c2d" stroke-width="2"/>
        <ellipse cx="23" rx="5.5" ry="18" fill="#ffebb2"/>
        <ellipse cx="24" rx="33" ry="37" fill="url(#@tg-light)" opacity=".94"/>
        <ellipse cx="24" rx="3" ry="14" fill="#fffbce"/>
      </g>`;
  }

  function mirror() {
    return `<ellipse cy="8" rx="39" ry="34" fill="url(#@tg-black)"/>
      <circle r="30" cy="2" fill="#091f29" stroke="#10262c" stroke-width="2"/>
      <circle r="29" fill="url(#@tg-brass)" stroke="#12262a" stroke-width="1.6"/>
      <circle r="27" fill="none" stroke="#ebc889" stroke-width="1.2"/>
      <circle r="22" fill="url(#@tg-inset)" stroke="#66482f" stroke-width="2.5"/>
      <path d="M-19 8a21 21 0 0 1 30-26" fill="none" stroke="#9ac6c9" stroke-opacity=".55" stroke-width="1.4"/>
      <path d="M-2-24h4m-4 48h4m22-26v4m-48-4v4" stroke="#56432f" stroke-width="1.8" stroke-linecap="round"/>
      <circle r="39" class="tg-shine" fill="url(#@tg-light)" opacity=".48"/>
      <g class="tg-angle" transform="rotate(-45)">
        <rect x="-31" y="-6" width="62" height="12" rx="3" fill="#173a43" stroke="#0c242e" stroke-width="2"/>
        <rect x="-28" y="-4.2" width="56" height="8.4" rx="2" fill="url(#@tg-glass)" stroke="#8ac5cb" stroke-width="1.6"/>
        <path d="M-26-2h52M-10 2h9" fill="none" stroke="#effff4" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M-29-7h6V7h-6q-4-7 0-14zM29-7h-6V7h6q4-7 0-14z" fill="url(#@tg-brass)" stroke="#594834" stroke-width="1.25"/>
        <path d="M-28-5h4m0 0v6m49-6h3" fill="none" stroke="#f1d294" stroke-width="1.3"/>
      </g>
      <g class="tg-powered">
        <circle r="11" fill="url(#@tg-light)"/><circle r="2.8" fill="#fff6c4"/>
      </g>
      <g class="tg-suggestion" fill="none" stroke="#ffe887">
        <circle r="41" stroke-width="2.8" stroke-dasharray="13 5"/>
        <circle r="35" stroke-width="1.3"/>
      </g>`;
  }

  function prism(slash) {
    return `<ellipse cy="10" rx="37" ry="31" fill="url(#@tg-black)"/>
      <g transform="scale(${slash ? 1 : -1} 1)">
        <path d="M-26 23 0-27 26 23Z" fill="#183944" stroke="#102933" stroke-width="4"/>
        <path d="M-26 21 0-29 26 21Z" fill="url(#@tg-glass)" stroke="#9becdb" stroke-width="2.4"/>
        <path d="M0-27 3 7-23 20z" fill="#62bbba"/>
        <path d="M3 7 23 20h-46z" fill="#306b7d"/>
        <path d="M0-26 3 7-21 19M3 7l21 13" fill="none" stroke="#9ee8e6" stroke-width="1.7"/>
        <path d="M-14 14 9-9" stroke="#e1fff0" stroke-width="3" stroke-linecap="round"/>
        <path d="M-17 9-3-18" stroke="#d5fff0" stroke-width="2.2" stroke-linecap="round"/>
      </g>`;
  }

  function symbol(type) {
    const tokens = {
      mirror,
      beacon,
      reef: () => reef(0),
      source: () => source('E'),
      prism: () => prism(true)
    };
    if (!Object.hasOwn(tokens, type)) return '';
    return unique(`<svg class="tg-symbol" viewBox="-46 -46 92 92" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <defs>${svgPaint}</defs><g>${tokens[type]()}</g></svg>`);
  }


  function beams() {
    const layers = [
      ['#ffd836', 32, .045],
      ['#ffb831', 20, .075],
      ['#ffbd35', 12, .15],
      ['#ffb329', 7.5, .57],
      ['#ffdb6b', 4.7, 1],
      ['#fff8ca', 2.1, 1]
    ];
    return `<g fill="none" stroke-linecap="round" stroke-linejoin="round" class="tg-rays">
      ${layers.map(([color, width, opacity]) => `<path stroke="${color}" stroke-width="${width}" opacity="${opacity}"/>`).join('')}
      <path class="tg-stream" stroke="#fffef6" stroke-opacity=".9" stroke-width="3" stroke-dasharray="3 42"/>
    </g>`;
  }

  function draw(chart, level) {
    const width = level.cols * CELL + GUTTER;
    const height = level.rows * CELL + GUTTER;
    const controls = level.mirrors.map(m => {
      const left = 100 * (cx(m.x) - CELL / 2) / width;
      const top = 100 * (cy(m.y) - CELL / 2) / height;
      return `<button type="button" class="tg-turn" data-turn="${m.id}"
        style="left:${left}%;top:${top}%;width:${100 * CELL / width}%;height:${100 * CELL / height}%"></button>`;
    }).join('');
    const tileGroup = (tiles, fn) => tiles.map((t, i) => `<g transform="${centre(t)}">${fn(t,i)}</g>`).join(
      '');
    chart.innerHTML = unique(`<svg viewBox="0 0 ${width} ${height}" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <defs>${svgPaint}</defs>
      <rect width="100%" height="100%" fill="url(#@tg-sea)"/>
      <g>${[...level.reefs,...level.beacons].map(shoal).join('')}</g>
      ${waves(width,height)}
      ${chartGrid(level)}
      ${beams()}
      ${tileGroup(level.reefs,(_,i)=>reef(i))}
      ${tileGroup(level.prisms,p=>prism(p.slash))}
      <g transform="${centre(level.source)}">${source(level.source.dir)}</g>
      ${tileGroup(level.beacons,b=>`<g class="tg-beacon" data-tower="${b.id}">${beacon()}</g>`)}
      ${tileGroup(level.mirrors,m=>`<g class="tg-mirror" data-optic="${m.id}">${mirror()}</g>`)}
    </svg>${controls}`);
    return {
      rays: chart.querySelectorAll('.tg-rays path'),
      towers: chart.querySelectorAll('[data-tower]'),
      optics: chart.querySelectorAll('[data-optic]'),
      buttons: chart.querySelectorAll('[data-turn]')
    };
  }

  function mount(host, {
    onTurn
  }) {
    const chart = document.createElement('div');
    chart.className = 'tide-chart';
    chart.setAttribute('role', 'group');
    host.replaceChildren(chart);
    let level = null;
    let nodes = null;

    function update(nextLevel, state, trace, hintIndex = null) {
      if (nextLevel !== level) {
        level = nextLevel;
        nodes = draw(chart, level);
      }
      const line = trace.segments.map(({
          from,
          to
        }) =>
        `M${cx(from.x)} ${cy(from.y)}L${cx(to.x)} ${cy(to.y)}`).join('');
      nodes.rays.forEach(el => el.setAttribute('d', line));
      nodes.towers.forEach(el => el.classList.toggle('is-lit', trace.lit.includes(Number(el.dataset
        .tower))));
      level.mirrors.forEach((m, i) => {
        const optic = nodes.optics[i],
          turn = nodes.buttons[i];
        const slash = root.TideEngine.slash(state, m.id);
        const powered = trace.hit.includes(m.id);
        const highlighted = hintIndex === m.id;
        const angle = optic.querySelector('.tg-angle');
        angle.classList.toggle('tg-slash', slash);
        angle.classList.toggle('tg-backslash', !slash);
        optic.classList.toggle('is-lit', powered);
        optic.classList.toggle('tg-hinted', highlighted);
        const label =
          `Mirror ${cellName(m)}, ${slash ? 'forward slash' : 'backslash'}, ${powered ? 'lit' : 'unlit'}`;
        turn.setAttribute('aria-label', label + (highlighted ? ', suggested turn' : ''));
        turn.title = `Rotate mirror ${cellName(m)}`;
      });
      const directions = {
        N: 'north',
        S: 'south',
        E: 'east',
        W: 'west'
      };
      const beaconLabels = level.beacons.map(b => cellName(b) + (trace.lit.includes(b.id) ? ' lit' :
        ' unlit'));
      const prisms = level.prisms.map(p => cellName(p) + (p.slash ? ' forward slash' : ' backslash'));
      chart.setAttribute('aria-label', [
        `${level.title}. Lamp ${cellName(level.source)} facing ${directions[level.source.dir]}.`,
        `Lighthouses: ${beaconLabels.join(', ')}.`,
        level.reefs.length ? `Reefs: ${level.reefs.map(cellName).join(', ')}.` : '',
        prisms.length ? `Prisms: ${prisms.join(', ')}.` : '',
        'Use arrow keys to focus a mirror. Press Enter or Space to turn it.'
      ].filter(Boolean).join(' '));
    }

    function onClick(event) {
      const target = event.target.closest('[data-turn]');
      if (target) onTurn(Number(target.dataset.turn));
    }

    const keys = {
      ArrowRight: [1, 0],
      ArrowLeft: [-1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1]
    };

    function onKey(event) {
      const vector = keys[event.key];
      if (!vector || !event.target.matches('[data-turn]') || event.altKey || event.metaKey || event.ctrlKey)
        return;
      event.preventDefault();
      const current = level.mirrors.find(m => m.id === Number(event.target.dataset.turn));
      const [ux, uy] = vector;
      let best = Infinity;
      let focus = null;
      for (let i = 0; i < level.mirrors.length; i++) {
        const target = level.mirrors[i];
        const dx = target.x - current.x,
          dy = target.y - current.y;
        const forward = dx * ux + dy * uy;
        if (forward <= 0) continue;
        const score = forward + 2.5 * Math.abs(dx * uy - dy * ux);
        if (score < best) {
          focus = nodes.buttons[i];
          best = score;
        }
      }
      focus?.focus();
    }

    chart.addEventListener('click', onClick);
    chart.addEventListener('keydown', onKey);
    return {
      update,
      destroy() {
        chart.removeEventListener('click', onClick);
        chart.removeEventListener('keydown', onKey);
        chart.remove();
      }
    };
  }

  root.TideBoard = {
    mount,
    symbol
  };
})(globalThis);
