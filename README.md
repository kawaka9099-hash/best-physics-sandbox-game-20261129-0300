# Toppleworks — a physics sandbox game

<!-- SPDX-License-Identifier: MIT -->

[![make.fun bounty](https://make.fun/badge/bounty/best-physics-sandbox-game-20261129-0300)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

A complete, original physics sandbox game built for the [make.fun bounty](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300): **Make the best physics sandbox game**. It runs in a desktop browser from static files, with no network request.

## Play it

Open `game/index.html` in desktop Chrome (or serve `game/` with any static server, e.g. `node serve.ts` → http://localhost:8080).

## How to play

Build with the toolbar while the world is paused, then press **Run** and watch physics take over.

- **Parts (keys 1–8):** wood block, wood plank, steel beam, stone block, bouncy ball, wheel, TNT crate, rope.
- **Tools:** Build, Grab (G — drag bodies mid-flight), Delete, Weld (fuse two parts), Rope (tie two parts), Cannon (drag to aim, F to fire).
- **Q / E** rotate the part you are placing. **Space** pauses, **R** resets.
- **Challenges:** *Tower Topple* — knock the golden crate off its tower with the cannon; *Bridge Run* — build a bridge over the chasm and drive the cart to the flag; *Free Build* — an open yard with every part, a cannon and TNT.
- Win a challenge to earn up to three stars, based on how few balls and parts you used.

## What is inside

- A 2D rigid-body engine written from scratch (`game/src/physics.js`): circles and boxes, SAT collision, sequential impulses with friction and restitution, pin / rope / weld joints, and sleeping bodies so tall stacks settle.
- Scenes, goals and scoring in `game/src/world.js`; canvas rendering in `game/src/render.js`; input and the toolbar in `game/src/input.js`; synthesized WebAudio sound (no audio files) in `game/src/audio.js`; the game loop and HUD in `game/src/main.js`.
- Screenshots are real renders of the game's own code, staged by `game/src/shots.js` (`?shot=cover|collapse|bridge|result`).

## Hand-in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see [LICENSE](./LICENSE).
