![Tune Tap](banner.webp)

# Tune Tap

Tap the bubbles as they fall in time with the music. A rhythm game for kids, built for
[KidtopiaPlay](https://kidtopiaplay.com) — **[play it here](https://kidtopiaplay.com/play/tunetap/)**,
no install and no account.

## What makes it different

**The falling pattern *is* the melody.** The bubbles are not a chart drawn on top of a
track: one bubble is one note the song is actually playing, and its lane comes from how
high that note is. A tune climbing a scale walks left to right across the screen, and a
leap in the melody is a leap under your fingers. The chart and the audio come out of the
same event list, so they cannot drift apart.

**Two shelves of songs.** Twenty are composed by the game itself from a seed each, in five
moods. Twenty-four are real pieces — Pachelbel, Vivaldi, Bach, Handel, Haydn, Mozart,
Beethoven, Chopin, Tchaikovsky, Grieg, Saint-Saëns — grouped Baroque / Classical / Romantic
and arranged down to the single line that fits four lanes. Every one is public domain
(every composer died before 1930, and a test asserts it), typed in as note data rather than
sampled from anyone's recording. Each carries a few sentences about its composer on the
results screen; none of it is quizzed and none of it gates a song.

**Bring your own song.** Pick an audio file and the game finds its beat and builds a chart.
The file is read in the browser and never leaves the device — there is no upload path.

**Zero asset files.** No images, no audio files, no fonts — not one. Every visual is Canvas
or CSS and every sound is synthesized with the Web Audio API, which is why the whole game
is a couple of hundred kilobytes and starts the instant you press Play.
`scripts/check-licenses.mjs` fails the build if an asset file ever appears under `src/`,
`public/` or `dist/`, and it runs as part of `npm run build`.

## Controls

| | |
|---|---|
| `D` `F` `J` `K` or arrows | the four lanes, left to right |
| touch | tap the lane the bubble is falling in |
| hold | keep pressing until the trail ends — letting go early is the one thing that turns a hit into a miss |
| `P` · `ESC` · `M` | pause · back · mute |

English and Spanish, following `localStorage['kidtopia:lang']` if the site set it. Dark mode
and a reduced-motion setting are in Settings.

## Development

```bash
npm install
npm run dev          # http://localhost:5176
npm test             # vitest — 131 tests
npm run typecheck    # tsc --noEmit
npm run build        # tsc + vite + the zero-asset licence gate
node scripts/smoke.mjs   # boots dist/ in headless Chrome and drives the whole flow
```

`scripts/smoke.mjs` is the ship gate: it serves `dist/`, boots Chrome over CDP, and asserts
what the browser actually laid out — the menu is on top at boot, settings round-trips, the
shelf leaves the screen when a song starts, the field paints, an imported file previews and
plays, and no console error fired. It writes `scripts/smoke-*.png` to look at afterwards.

## Layout

```
src/core/     audio, instruments (ADSR voices), input, save, the controller
src/sim/      the pure simulation: compose, arrange, chart, play — no DOM, no audio
src/render/   canvas: the field, the notes, the backdrop
src/ui/       the DOM shell: menu, shelf, settings, results
src/data/     the song seeds, the classical repertoire, the composers
src/i18n/     the string tables (English is the type; Spanish must cover it)
src/import/   file → beat detection → chart
```

The sim imports nothing from the renderer or the audio layer, so the interesting half is
testable in Node — that is where most of the 131 tests live.

## Credits

First-party game for KidtopiaPlay, © the site owner. The melodies are public-domain works
arranged as note data. The banner above is original generated artwork made for this repo.
