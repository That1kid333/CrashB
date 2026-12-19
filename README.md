# Boltbound

A mobile-first 3D platformer for one or two players. Race a rabbit courier and a chain-lightning drone through Cirrus Keys, Ember Mesa and Nova Drift.

![Boltbound start screen](docs/preview-title.png)

## Play

- **Play** opens 24 courses and four boss arenas. Finish a stage to unlock the next one. Each course has a fixed route, with seeded scenery, enemies and cargo.
- **Two-player** lets a host choose an unlocked stage and share an invite link or five-character code. Your friend opens the invite and taps Join Room. The host starts the stage. Either player can reach the gate for the team.
- **Daily Run** rotates through the non-boss courses at midnight UTC. The daily best is separate from campaign progress. Share Run sends a challenge with your time and best chain through the device share sheet or clipboard.

![Cirrus Keys](docs/preview-gameplay.png)

### Controls

- Move with the stick, WASD or arrows. Tap Jump or Space again in the air to fire the jet boots. Run over green arrows to launch.
- Hold Fire or F to chain shots through up to three targets. Five hits with less than three seconds between hits give you five seconds of magnetic pickups and six-target volleys. Stay near your teammate to get six-target shots together.
- Spin with E or Shift. Jump over attacks and spin into a stunned boss.
- Break blue supply crates for shields. Avoid red cargo after the fuse starts. Collect 100 bolts for an extra life, and clear every crate on a course to earn a gem.
- Use the pause button or Esc. In co-op, pausing is local. The host controls stage changes.

## Run locally

Use Node 22.12+ and npm.

```sh
npm ci
npm run dev
```

Run `npm run build` and publish `dist` for Netlify. The included `netlify.toml` sets both values. Run `npm run preview` for a local production preview.

Installable on HTTPS. Solo play works offline after the service worker finishes installing. Saves live in browser storage under `boltbound_save_v1`. This campaign starts fresh and leaves the old game's save intact.

Co-op needs internet for PeerJS signaling and compatible WebRTC networks. A shared Wi-Fi network can help if the phones cannot connect over cellular. Session codes are temporary. Invite links require both players to have access to the same deployment.

## Verification

Chrome or Chromium is required. Set `CHROME_PATH` if it is outside the standard locations.

- `npm test` checks stage construction, controls, progression and co-op across two browser pages.
- `npm run test:regression` checks controls, jet jumps, chain shots, daily saves, collisions and synchronized rewards.
- `npm run playtest` drives all 28 stages at accelerated simulation speed with rendering disabled and extra lives.
- `npm run previews` refreshes screenshots with the preview server running on port 4173. Set `PREVIEW_URL` for another address.

Built with Three.js, PeerJS, Vite and synthesized Web Audio. The cover and three sky paintings are AI-generated original artwork. The characters, environment geometry and gameplay effects are rendered in real time.
