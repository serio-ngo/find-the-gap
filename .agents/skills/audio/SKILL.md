---
name: audio
description: Use when changing game sound, `src/game/audio/`, the sound button, or which room or action plays which audio.
---

# Audio

- Module `src/game/audio/sound.ts` is importable in Node and touches no DOM at import. It exports `createSound(env)`.
- `env` is `{ storage: Pick<Storage,'getItem'|'setItem'>; media(url): Media; now(): number; after(ms, fn): void; hidden(): boolean }`. `Media` is the used subset of `HTMLAudioElement`: `src`, `loop`, `volume`, `currentTime`, `paused`, `play()`, `pause()`, `addEventListener` for `'error'` and `'ended'`.
- Every `env.media` call is one network request. Nothing calls it while sound is off or before an activation gesture. No preload.
- The returned object has:
  - `on`: the saved setting.
  - `toggle()`: an activation gesture that flips and persists the setting. Turning sound on plays the `audio.enable` cue.
  - `gesture()`: any other player activation; unlocks playback when the setting is on.
  - `screen(key)`: a room id from `assets.json` `rooms`, or `start`, `end`, `paused`.
  - `visible(shown)`: page visibility; `env.hidden()` gives the state at creation.
  - `cue(event, id?)`: `event` is an `actions` key; a repeated `id` sounds once.
  - `replay()`: starts a fresh attempt and drops loads pending from the prior one.
- A bed change is one crossfade timer of `crossfadeMs` through `env.after`; an effect voice frees its slot on `ended`. At the voice limit, a clue, fragment or completion cue pauses a movement voice.
- Data: `src/game/audio/assets.json` is the only source of profiles, the room to profile map, actions (cue, gain, cooldownMs, null is silent) and mix (mutedByDefault, crossfadeMs, maxConcurrentEffects).
- Only the setting persists, in localStorage `ftg:sound`, like `ftg:study`.
- `src/game/client.ts` creates one sound object from `Audio`, `localStorage`, `performance.now`, `setTimeout` and `document.hidden`. It reports committed visible events only; `contribute()` saves and redundant navigation stay silent.
- Clue events follow `revealHint`: budget spent and unread real clue gives `clue.exhausted`; already read gives `clue.reread`; no matching hint gives `clue.decoy`.
- UI: one button in the HUD button row of `Game.astro`, named by `strings.json` `labels.sound`, state in `aria-pressed`, no visible text.
- Checks: `npm test`, `npm run typecheck`, `npm run size`.
