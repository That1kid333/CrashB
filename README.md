# Crash Bandicoot — Mobile Tribute

A fan-made, mobile-first 3D platformer that rebuilds the feel of the original PS1 Crash Bandicoot as a web game. It runs in the phone browser, installs as a PWA, works offline, and supports **two-phone online co-op** so two people can play the same stage together.

- 🎮 **28 stages across 3 islands** — every stage from the original campaign, including all four bosses
- 📱 **Built for touch** — virtual joystick, JUMP and SPIN buttons, plus full keyboard support
- 🧱 **Crash rules** — crates, TNT fuses, bounce crates, Aku Aku masks (with the floating mask shield), checkpoints, Wumpa fruit, gems, lives and bosses
- 👥 **Two-phone co-op** — host creates a room, friend joins with a 5-letter code, both play the same stage, share crate/fruit/enemy/boss progress, and see each other's Crash in real time
- 🎨 **Original code-generated art** — low-poly PS1-flavoured models, pixel textures, water, torches, fog and weather, with no external assets
- 🎵 **Live synthesized audio** — every music loop and sound effect is generated with WebAudio
- 📴 **PWA + offline** — manifest, icons, and service worker; install it to your Home Screen

![Title screen](docs/preview-title.png)
![Gameplay](docs/preview-gameplay.png)
![Stage select](docs/preview-map.png)
![Co-op lobby](docs/preview-coop.png)

## Play locally

Requires Node 18+ (built and tested on Node 24).

```bash
npm install
npm run dev          # http://localhost:5173
```

Production build:

```bash
npm run build
npm run preview
```

## How to play

| Action | Touch | Keyboard |
| --- | --- | --- |
| Move in 3D | Left joystick | WASD / Arrow keys |
| Jump | JUMP button | Space |
| Spin attack | SPIN button | E / K / Shift |
| Pause | ❚❚ button | Esc / P |

- **Crates:** spin or stomp to break them. **Bounce crates** launch you high. **TNT** starts a 3-second fuse — get clear or use the blast on nearby crates and enemies. **Aku Aku crates** give a mask; each mask absorbs one hit (up to 3). **Checkpoint** crates set your respawn point.
- **Gems:** break every crate in a stage to earn its gem. Boss stages don't have gems.
- **Bosses** can only be hurt while they're dizzy. Dodge the attack, then spin into them during the stun window.
- **100 fruit** awards an extra life.
- Stages unlock in order across the three islands.

## Two-phone co-op

1. Both phones open the game and tap **PLAY WITH FRIEND**.
2. One player chooses **HOST A ROOM**, picks an unlocked stage, and taps **CREATE ROOM**.
3. They share the 5-letter room code.
4. The other player chooses **JOIN A ROOM**, enters the code, and taps **JOIN ROOM**.
5. Once connected, the host taps **START STAGE**.

The phones connect directly to each other over WebRTC using the public PeerJS signalling broker (no account or server of your own). Both players run the same deterministic stage layout, exchange player positions, crate/fruit/enemy events, and sync bosses from the host. The host picks the next stage after a clear. If the connection fails, put both phones on the same Wi-Fi and try a new room; the default config also includes public STUN and TURN servers for tougher networks.

> Co-op is online only (no same-device split screen). It is designed for two players; three or more isn't supported.

## Stages

**Island 1 — N. Sanity Island**
1. N. Sanity Beach
2. Jungle Rollers
3. The Great Gate
4. Boulders
5. Upstream
6. Rolling Stones
7. Hog Wild
8. The Native Fortress
9. **Papu Papu** (boss)

**Island 2 — Wumpa Island**
10. The Lost City
11. Temple Ruins
12. Road to Nowhere
13. Boulder Dash
14. Sunset Vista
15. **Koala Kong** (boss)
16. Heavy Machinery
17. Cortex Power
18. Generator Room
19. Toxic Waste

**Island 3 — Cortex Island**
20. The High Road
21. Slippery Climb
22. Lights Out
23. Jaws of Darkness
24. Castle Machinery
25. **Dr. Nitrus Brio** (boss)
26. The Lab
27. The Great Hall
28. **Dr. Neo Cortex** (boss)

Each stage is assembled deterministically from a hand-tuned mix of segment types (runs, gaps on water, stairs, narrow ledges, bridges, islands, side paths, moving platforms, tunnels), with stage-specific themes: beach, jungle, canyon, river, ruins, sunset, factory, toxic, castle, storm, dark, lab and boss arenas. Enemy sets, crate density, boulders, rain, slippery floors and lighting vary per stage.

## Deploy to Netlify

`netlify.toml` is already configured (`npm run build` → publish `dist`, SPA redirect, service-worker cache header). No environment variables are needed.

**Option A — Git deploy:** push this repo to GitHub, then in Netlify choose *Add new site → Import an existing project*, pick the repo, and accept the detected settings (build `npm run build`, publish `dist`).

**Option B — CLI:**

```bash
npm install -g netlify-cli
netlify login
npm run build
netlify deploy --prod --dir=dist
```

**Option C — Drag and drop:** run `npm run build` and drag the `dist` folder onto Netlify Drop.

HTTPS (which Netlify provides) is required for the service worker and WebRTC co-op. On a phone, open the Netlify URL and use *Add to Home Screen* / *Install app*.

## Tech

- [Vite](https://vite.dev/) + vanilla ES modules
- [Three.js](https://threejs.org/) for 3D rendering
- [PeerJS](https://peerjs.com/) for WebRTC data connections
- Canvas-generated pixel textures and WebAudio-synthesized music/SFX
- localStorage save (unlocked stages, gems, best times, settings)
- PWA manifest + service worker for offline play

### Source layout

```
index.html              UI shell, menus, HUD, touch controls
src/main.js             App state, menus, lobby, HUD, input wiring
src/game.js             Game loop, player physics, crates, enemies, bosses, co-op sync
src/world.js            Deterministic stage generator + collision queries
src/art.js              Themes, generated textures, low-poly models, decor, bosses
src/audio.js            WebAudio music sequencer + sound effects
src/levels.js           28 stage definitions, islands, boss data
src/net.js              PeerJS WebRTC wrapper and room codes
src/style.css           Mobile-first UI
public/                 PWA manifest, service worker, icons
tests/smoke.mjs         End-to-end smoke test (single-player, bosses, touch, co-op)
```

### Tests

```bash
npm test                  # end-to-end smoke test (single-player + real two-page WebRTC co-op)
npm run test:regression   # keyboard directions, crate/TNT/hazard/respawn, co-op rewards, victory hop
npm run playtest          # fast bot playthrough of all 28 stages (2–4 seconds)
```

- `npm test` builds the game, starts a preview server, and drives real Chromium pages: it validates all 28 stage layouts, checks keyboard directions, touch controls, pause/settings, crate blocking, TNT landing, mask/hazard reset, a normal stage clear and a boss, then runs a full two-page co-op session (room create/join, state sync, crate/fruit reward sync, finish sync, next-stage sync, boss attacks and co-op boss hits).
- `npm run test:regression` covers the bug-fix regressions: WASD/arrow directions, Aku Aku mask reset on death, hazard cleanup on respawn, TNT landing, side-island collision, raised-goal victory hop, lives carrying to the next stage, and co-op crate/fruit reward sync.
- `npm run playtest` fast-forwards the simulation with a bot that runs, spins, jumps gaps/boulders and fights every boss, confirming all 28 stages can be completed with zero page errors.

Tests need Chromium (`/usr/bin/chromium` or set `CHROME_PATH`). The co-op tests also need network access for the public PeerJS signalling broker.

## Design notes & honest limitations

- This is a **tribute/recreation, not a ROM or asset rip**. Models, textures, sounds and music are original and generated in code; stage names and the 3-island / 28-stage structure follow the original game as homage.
- Stage layouts are deterministic procedural mixes of segment archetypes, not 1:1 copies of the original level geometry.
- It's a web game (Three.js), not a PS1 emulator or decompilation.
- Co-op is host-authoritative for shared world events/bosses while each phone simulates its own movement for responsiveness. Remote players are visual ghosts (they don't block or push you).
- On very weak phones, switch **Settings → Graphics → LOW** for a chunkier, faster frame rate.

## Credits & legal

Fan-made by That1kid333. Crash Bandicoot is a trademark of Activision Publishing, Inc.; the original games were created by Naughty Dog. Not affiliated with or endorsed by Activision, Naughty Dog, or Sony. Code released under the MIT License (see `LICENSE`).
