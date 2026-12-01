import { describe, expect, it } from 'vitest'
import manifest from '../../src/game/audio/assets.json'
import { createSound, clueEvent } from '../../src/game/audio/sound.ts'
import { rooms } from '../../src/game/engine.ts'
import { hintsOf, hintBudget } from '../../src/game/levels/observations.ts'
import { world } from '../../src/game/levels/world.ts'

type Profile = { loop: string; gain: number }
const profiles = manifest.profiles as Record<string, Profile | null>
const roomProfile = (id: string) => profiles[(manifest.rooms as Record<string, string>)[id]!]!
const actions = manifest.actions as Record<string, { cue: string; gain: number; cooldownMs?: number } | null>
const ids = Object.keys(manifest.rooms).filter((id) => id !== 'gate')
const sameProfile = ids.flatMap((a) => ids.filter((b) => b !== a && roomProfile(a) === roomProfile(b)).map((b) => [a, b] as const))[0]!
const otherProfile = ids.find((id) => roomProfile(id) !== roomProfile(sameProfile[0]))!

const env = (opts: { saved?: string; play?: (a: any) => Promise<void>; broken?: boolean } = {}) => {
  const made: any[] = []
  const timers: { at: number; fn: () => void }[] = []
  const store = new Map<string, string>(opts.saved ? [['ftg:sound', opts.saved]] : [])
  let t = 0
  class FakeAudio {
    src: string
    volume = 1
    currentTime = 0
    loop = false
    playing = false
    plays = 0
    pauses = 0
    muted = false
    preload = ''
    constructor(src = '') {
      if (opts.broken) throw new Error('unsupported')
      this.src = src
      made.push(this)
    }
    load() {}
    addEventListener() {}
    removeEventListener() {}
    play() {
      this.plays++
      if (opts.play) return opts.play(this)
      this.playing = true
      return Promise.resolve()
    }
    pause() {
      this.playing = false
      this.pauses++
    }
  }
  const sound = createSound({
    Audio: FakeAudio as any,
    now: () => t,
    after: (fn: () => void, ms: number) => timers.push({ at: t + ms, fn }),
    storage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) },
    url: (file: string) => file,
  })
  const advance = (ms: number) => {
    t += ms
    timers.filter((x) => x.at <= t).forEach((x) => { timers.splice(timers.indexOf(x), 1); x.fn() })
  }
  const beds = () => made.filter((a) => a.loop && a.playing)
  const effects = () => made.filter((a) => !a.loop)
  const played = () => effects().flatMap((a) => Array.from({ length: a.plays }, () => [a.src, a.volume]))
  const heard = () => effects().reduce((n, a) => n + a.plays, 0)
  return { made, store, sound, advance, beds, effects, heard, played }
}

describe('audio', () => {

  it('sound stays unrequested until enabled and a saved setting still waits for an activation gesture', () => {
    const fresh = env()
    fresh.sound.scene('start')
    fresh.sound.scene(sameProfile[0])
    fresh.sound.play(1, 'hero.step')
    fresh.sound.gesture()
    expect(fresh.sound.on).toBe(false)
    expect(fresh.made).toHaveLength(0)
    expect(fresh.store.get('ftg:sound')).toBeUndefined()

    fresh.sound.toggle()
    expect(fresh.sound.on).toBe(true)
    expect(fresh.store.get('ftg:sound')).toBe('1')

    const reload = env({ saved: '1' })
    reload.sound.scene('start')
    expect(reload.sound.on).toBe(true)
    expect(reload.made).toHaveLength(0)
    reload.sound.gesture()
    expect(reload.beds().map((a) => a.src)).toEqual([profiles.start!.loop])

    reload.sound.toggle()
    expect(reload.store.get('ftg:sound')).toBe('0')
    const muted = env({ saved: '0' })
    muted.sound.scene('start')
    muted.sound.gesture()
    expect(muted.sound.on).toBe(false)
    expect(muted.made).toHaveLength(0)
  })

  it('the ambient bed follows screen and room profile, keeps position and stays silent in pause and background', () => {
    const e = env({ saved: '1' })
    const crossfade = manifest.mix.crossfadeMs
    const bedOf = (id: string) => id === 'start' || id === 'end' ? profiles[id]! : roomProfile(id)
    const settle = () => e.advance(crossfade)
    const only = (key: string) => {
      expect(e.beds().map((a) => a.src)).toEqual([bedOf(key).loop])
      expect(e.beds()[0].volume).toBe(bedOf(key).gain)
    }

    e.sound.scene('start')
    e.sound.gesture()
    only('start')

    e.sound.scene('t1')
    expect(e.beds()).toHaveLength(2)
    e.advance(crossfade - 1)
    expect(e.beds()).toHaveLength(2)
    e.advance(1)
    only('t1')

    e.sound.scene('t2')
    settle()
    only('t2')

    e.sound.scene(otherProfile)
    settle()
    only(otherProfile)

    e.sound.scene(sameProfile[0])
    settle()
    e.beds()[0].currentTime = 37
    const before = e.made.length
    e.sound.scene(sameProfile[1])
    settle()
    expect(e.made).toHaveLength(before)
    expect(e.beds()).toHaveLength(1)
    expect(e.beds()[0].currentTime).toBe(37)

    e.sound.scene('paused')
    settle()
    expect(e.beds()).toHaveLength(0)
    e.sound.scene(sameProfile[1])
    settle()
    only(sameProfile[1])

    e.sound.hidden(true)
    settle()
    expect(e.beds()).toHaveLength(0)
    e.sound.scene(otherProfile)
    settle()
    expect(e.beds()).toHaveLength(0)
    e.sound.hidden(false)
    settle()
    only(otherProfile)

    e.sound.scene('gate')
    settle()
    only('end')

    e.sound.replay()
    e.sound.scene('start')
    settle()
    only('start')
  })

  it('each committed visible game event plays its manifest cue once or stays silent as the manifest says', () => {
    Object.entries(actions).forEach(([name, spec]) => {
      const e = env({ saved: '1' })
      e.sound.gesture()
      const base = e.heard()
      const plays = e.effects().map((a) => a.plays)
      e.sound.play(1, name)
      const fresh = e.effects().filter((a, i) => a.plays !== (plays[i] ?? 0))
      if (!spec) {
        expect(e.heard() - base, name).toBe(0)
        return
      }
      expect(e.heard() - base, name).toBe(1)
      expect(fresh.map((a) => a.src), name).toEqual([spec.cue])
      expect(fresh[0].volume, name).toBe(spec.gain)
    })

    const decoy = env({ saved: '1' })
    decoy.sound.gesture()
    decoy.sound.play(1, 'clue.decoy')
    decoy.advance(1000)
    decoy.sound.play(2, 'clue.exhausted')
    expect(decoy.played()).toEqual(Array(2).fill([actions['clue.decoy']!.cue, actions['clue.decoy']!.gain]))
    expect(actions['clue.decoy']).toEqual(actions['clue.exhausted'])

    const pick = env({ saved: '1' })
    pick.sound.gesture()
    pick.sound.play(1, 'suspect.pick')
    pick.sound.play(2, 'trail.pick')
    expect(pick.played()).toEqual(Array(2).fill([actions['suspect.pick']!.cue, actions['suspect.pick']!.gain]))

    const room = rooms(world).find((r) => hintsOf(r).length > hintBudget(r))!
    const hints = hintsOf(room)
    const budget = hintBudget(room)
    const read = hints.slice(0, budget).map((h) => h.code)
    expect(clueEvent(room, [], hints[0]!.code)).toBe('clue.reveal')
    expect(clueEvent(room, [], -1)).toBe('clue.decoy')
    expect(clueEvent(room, [hints[0]!.code], hints[0]!.code)).toBe('clue.reread')
    expect(clueEvent(room, read, hints[budget]!.code)).toBe('clue.exhausted')
    expect(read).toHaveLength(budget)
  })

  it('cue arbitration applies cooldowns, the voice limit and priority, and plays one cue per committed event', () => {
    const e = env({ saved: '1' })
    e.sound.gesture()
    const step = actions['hero.step']!
    e.sound.play(1, 'hero.step')
    e.advance(step.cooldownMs! - 1)
    e.sound.play(2, 'hero.step')
    expect(e.heard()).toBe(1)
    e.advance(1)
    e.sound.play(3, 'hero.step')
    expect(e.heard()).toBe(2)

    e.advance(1000)
    e.sound.play(3, 'door.enter')
    expect(e.heard()).toBe(2)

    const voices = env({ saved: '1' })
    voices.sound.gesture()
    const many = ['door.enter', 'map.travel', 'briefing.open', 'briefing.close', 'creature.wait']
    voices.sound.play(1, ...many)
    expect(voices.heard()).toBe(manifest.mix.maxConcurrentEffects)

    for (const winner of ['clue.reveal', 'key.pickup', 'run.complete']) {
      const p = env({ saved: '1' })
      p.sound.gesture()
      p.sound.play(1, 'hero.step', 'creature.move', winner)
      expect(p.effects().filter((a) => a.plays).map((a) => a.src), winner).toEqual([actions[winner]!.cue])
      expect(p.heard(), winner).toBe(1)
    }
  })

  it('blocked, missing or stale audio stays silent, retries later and leaves progress and research data unchanged', async () => {
    let reject = true
    const blocked = env({
      saved: '1',
      play: (a) => {
        if (reject) return Promise.reject(new Error('NotAllowedError'))
        a.playing = true
        return Promise.resolve()
      },
    })
    blocked.sound.scene('start')
    expect(() => blocked.sound.gesture()).not.toThrow()
    await new Promise((r) => setTimeout(r))
    expect(blocked.beds()).toHaveLength(0)
    expect(() => blocked.sound.play(1, 'door.enter')).not.toThrow()
    reject = false
    blocked.sound.gesture()
    await new Promise((r) => setTimeout(r))
    expect(blocked.beds().map((a) => a.src)).toEqual([profiles.start!.loop])

    const missing = env({ saved: '1', broken: true })
    missing.sound.scene('start')
    expect(() => missing.sound.gesture()).not.toThrow()
    expect(() => missing.sound.play(1, 'door.enter')).not.toThrow()
    expect(missing.beds()).toHaveLength(0)

    const finish: (() => void)[] = []
    const late = env({
      saved: '1',
      play: (a) => new Promise<void>((resolve) => finish.push(() => { a.playing = true; resolve() })),
    })
    late.sound.scene('start')
    late.sound.gesture()
    late.sound.toggle()
    finish.forEach((f) => f())
    await new Promise((r) => setTimeout(r))
    expect(late.beds()).toHaveLength(0)

    const replayed = env({
      saved: '1',
      play: (a) => new Promise<void>((resolve) => finish.push(() => { a.playing = true; resolve() })),
    })
    finish.length = 0
    replayed.sound.scene('t1')
    replayed.sound.gesture()
    replayed.sound.replay()
    finish.forEach((f) => f())
    await new Promise((r) => setTimeout(r))
    expect(replayed.beds()).toHaveLength(0)

    const rejecting = env({ saved: '1', play: () => Promise.reject(new Error('blocked')) })
    const unhandled: unknown[] = []
    const catcher = (r: unknown) => unhandled.push(r)
    process.on('unhandledRejection', catcher)
    rejecting.sound.scene('t1')
    rejecting.sound.gesture()
    rejecting.sound.toggle()
    rejecting.sound.toggle()
    rejecting.sound.scene('t2')
    rejecting.sound.hidden(true)
    rejecting.sound.hidden(false)
    rejecting.sound.play(1, 'clue.reveal', 'hero.step')
    rejecting.sound.replay()
    rejecting.sound.gesture()
    await new Promise((r) => setTimeout(r))
    process.off('unhandledRejection', catcher)
    expect(unhandled).toEqual([])
    expect(rejecting.beds()).toHaveLength(0)
  })
})
