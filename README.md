# Tideglass

<p>
  <img width="32%" src="dist/assets/harbour.webp" alt="The harbour at dusk">
  <img width="32%" src="dist/assets/sound.webp" alt="The sea arch in the evening mist">
  <img width="32%" src="dist/assets/crossing.webp" alt="A moonlit crossing">
</p>

One lamp. Twelve sea charts. Turn the mirrors to light every lighthouse on a chart at the same time.

**Play offline** by opening `dist/index.html` in a modern browser. All art, fonts and code ship with the game. There are no dependencies to install.

For a local server, run this from the repository root and open [the harbour](http://127.0.0.1:8000/).

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

## How to play

- Tap or click any brass mirror to turn it a quarter turn. You can also use the arrow keys between mirrors and press Enter or Space to rotate.
- Follow the gold beam. It passes through lighthouses, stops at reefs and splits in two at a fixed prism.
- Try to match **par**, the fewest turns needed from the starting position. There's no turn limit. Undo with **Z**, or choose **Hint** to highlight one move on a shortest route from your current position.
- The chart book lets you jump between puzzles. When browser storage is available, each chart remembers your moves and best score. Reset keeps your best score.

## Beyond the voyage

The daily chart uses the UTC date, so everyone gets the same puzzle. Use **Chart book → Random chart** for a fresh layout or enter a shared seed to challenge a friend. Seeds are case-sensitive and accept up to 24 letters, digits, underscores or hyphens.

You can also open a specific chart by adding a query to the game URL.

| Query | Opens |
| --- | --- |
| `?chart=prism-sound` | The first chart with a prism |
| `?daily=2026-12-12` | The daily chart for 12 December 2026 |
| `?seed=seaglass-17` | A reproducible puzzle in Open Waters |

## Under the hood

[`engine.js`](dist/engine.js) traces light over an 8 × 6 grid, tracking each cell and incoming direction to break loops safely. A bit per mirror encodes the board. A breadth-first search starting at all winning positions gives the exact distance to the nearest solution. The hint system favours mirrors on the active beam.

[`board.js`](dist/board.js) draws the chart as SVG with keyboard-accessible controls. [`game.js`](dist/game.js) handles navigation, progress, hints and optional Web Audio chimes. The three chapter illustrations were created with ImageGen. The bundled typefaces are [Fraunces](dist/assets/fraunces-license.txt) and [DM Sans](dist/assets/dm-sans-license.txt), both under the SIL Open Font License.

## Verify the puzzles

Run with Node.js 18 or newer.

```sh
node verify.cjs
```

The test suite compares the game with an independent ray tracer, checks all 6,432 campaign positions, and verifies solvability and minimum turn counts across 1,000 generated charts. It also covers deterministic generation, loops, blocked rays and hint replay.
