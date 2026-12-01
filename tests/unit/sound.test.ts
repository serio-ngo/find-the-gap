import { describe, expect, it } from 'vitest'
import assets from '../../src/game/audio/assets.json'
import { encounters, report, rooms, rowMap, score } from '../../src/game/engine.ts'
import { rows } from '../../src/game/levels/rows.ts'
import { world } from '../../src/game/levels/world.ts'
type Env = {
  storage: { getItem(k: string): string | null; setItem(k: string, v: string): void }
  media(url: string): Fake; now(): number; after(ms: number, fn: () => void): void; hidden(): boolean
}
type Sound = {
  on: boolean; toggle(): void; gesture(): void; screen(k: string): void
  visible(shown: boolean): void; cue(event: string, id?: string): void; replay(): void
}
const load = async (env: Env) =>
  ((await import('../../src/game/audio/' + 'sound.ts')) as { createSound: (env: Env) => Sound }).createSound(env)
const { mix, actions, rooms: roomMap, profiles } = assets as unknown as {
  mix: { crossfadeMs: number; maxConcurrentEffects: number }
  actions: Record<string, { cue: string; gain: number; cooldownMs?: number } | null>
  rooms: Record<string, string>
  profiles: Record<string, { loop: string; gain: number } | null>
}
const loopOf = (p: string) => profiles[p]!.loop, tick = () => new Promise((r) => setTimeout(r, 0))
class Fake {
  loop = false; volume = 1; currentTime = 0; paused = true; plays = 0; subs: Record<string, (() => void)[]> = {}
  held: (() => void)[] = []; src: string; mode: () => string
  constructor(src: string, mode: () => string) { this.src = src; this.mode = mode }
  play() {
    this.plays++
    if (this.mode() === 'reject') return Promise.reject(new Error('blocked'))
    this.paused = false
    return this.mode() === 'hold' ? new Promise<void>((r) => this.held.push(r)) : Promise.resolve()
  }
  pause() { this.paused = true }
  addEventListener(type: 'error' | 'ended', fn: () => void) { (this.subs[type] ??= []).push(fn) }
  fire(type: 'error' | 'ended') { this.paused = true; this.subs[type]?.forEach((f) => f()) }
  release() { this.held.forEach((r) => r()) }
}
const fx = (data?: Record<string, string>) => {
  const state = { mode: 'ok', now: 1000, hidden: false }
  const queue: { at: number; fn: () => void }[] = []
  const store = new Map(Object.entries(data ?? {}))
  const reqs: Fake[] = []
  const env: Env = {
    storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) },
    media: (url) => { const m = new Fake(String(url), () => state.mode); reqs.push(m); return m },
    now: () => state.now,
    after: (ms, fn) => void queue.push({ at: state.now + ms, fn }),
    hidden: () => state.hidden,
  }
  const due = (end: number) => (queue.sort((x, y) => x.at - y.at), queue[0] && queue[0].at <= end ? queue.shift() : undefined)
  const advance = (ms: number) => {
    const end = state.now + ms
    for (let q = due(end); q; q = due(end)) { state.now = Math.max(state.now, q.at); q.fn() }
    state.now = end
  }
  const playing = () => reqs.filter((m) => !m.paused)
  const wavs = (from = 0) => reqs.slice(from).filter((m) => m.src.endsWith('.wav'))
  const ogg = () => reqs.filter((m) => m.src.endsWith('.ogg'))
  return { env, state, store, reqs, advance, playing, wavs, ogg }
}
const started = async () => {
  const f = fx()
  const s = await load(f.env)
  s.toggle(); s.gesture()
  f.reqs.forEach((m) => m.fire('ended')); f.reqs.length = 0
  return { f, s }
}
describe('sound', () => {
  it('sound stays unrequested until enabled and a saved setting still waits for an activation gesture', async () => {
    const f = fx()
    const s = await load(f.env)
    expect(s.on).toBe(false)
    ;['start', 't1', 't2'].forEach((k) => s.screen(k)); s.cue('hero.step', 'a')
    expect(f.reqs).toHaveLength(0)
    s.toggle()
    expect(f.store.get('ftg:sound')).toBeDefined()
    const g = fx(Object.fromEntries(f.store))
    const again = await load(g.env)
    expect(again.on).toBe(true)
    again.screen('t1'); again.cue('hero.step', 'b')
    expect(g.reqs).toHaveLength(0)
    again.gesture()
    expect(g.ogg().length).toBeGreaterThan(0)
    again.toggle()
    expect((await load(fx(Object.fromEntries(g.store)).env)).on).toBe(false)
  })
  it('the ambient bed follows screen and room profile, keeps position and stays silent in pause and background', async () => {
    const { f, s } = await started()
    const bed = () => f.playing().filter((m) => m.src.endsWith('.ogg'))
    s.screen('start')
    expect(bed().map((m) => m.src)).toEqual([expect.stringMatching(new RegExp(loopOf('start') + '$'))])
    s.screen('t1')
    expect(bed()).toHaveLength(2)
    f.advance(mix.crossfadeMs)
    expect(bed().map((m) => m.src.endsWith(loopOf(roomMap.t1!)))).toEqual([true])
    s.screen('t2')
    f.advance(mix.crossfadeMs)
    const t2 = bed()[0]!
    expect(t2.src.endsWith(loopOf(roomMap.t2!))).toBe(true)
    t2.currentTime = 7
    const before = f.reqs.length
    s.screen(Object.keys(roomMap).find((k) => k !== 't2' && roomMap[k] === roomMap.t2)!)
    f.advance(mix.crossfadeMs)
    expect(f.reqs).toHaveLength(before)
    expect(bed()).toEqual([t2])
    expect(t2.currentTime).toBe(7)
    s.screen('paused')
    f.advance(mix.crossfadeMs)
    expect(f.playing()).toHaveLength(0)
    s.screen('t1'); f.state.hidden = true; s.visible(false)
    f.advance(mix.crossfadeMs)
    expect(f.playing()).toHaveLength(0)
    f.state.hidden = false; s.visible(true)
    f.advance(mix.crossfadeMs)
    expect(bed()).toHaveLength(1)
    s.screen('gate')
    f.advance(mix.crossfadeMs)
    expect(bed().map((m) => m.src.endsWith(loopOf(roomMap.gate!)))).toEqual([true])
    s.replay(); s.screen('start')
    f.advance(mix.crossfadeMs)
    expect(bed()).toHaveLength(1)
  })
  it('each committed visible game event plays its manifest cue once or stays silent as the manifest says', async () => {
    for (const [key, action] of Object.entries(actions)) {
      const { f, s } = await started()
      s.screen('t1')
      f.advance(1000)
      const from = f.reqs.length
      s.cue(key, 'e1')
      const got = f.wavs(from)
      if (!action) { expect(got, key).toHaveLength(0); continue }
      expect(got, key).toHaveLength(1)
      expect(got[0]!.src.endsWith(action.cue), key).toBe(true)
      expect(got[0]!.volume, key).toBe(action.gain)
    }
  })
  it('cue arbitration applies cooldowns, the voice limit and priority, and plays one cue per committed event', async () => {
    const step = actions['hero.step']!
    const a = await started()
    a.s.cue('hero.step', 'a'); a.f.advance(step.cooldownMs! - 1); a.s.cue('hero.step', 'b')
    a.s.cue('run.start', 'x'); a.s.cue('run.start', 'x')
    expect(a.f.wavs()).toHaveLength(2)
    const b = await started()
    Object.keys(actions).filter((k) => actions[k] && !actions[k]!.cooldownMs).forEach((k) => b.s.cue(k, k))
    expect(b.f.wavs().filter((m) => !m.paused).length).toBeLessThanOrEqual(mix.maxConcurrentEffects)
    const c = await started()
    ;['hero.step', 'creature.move', 'hero.step'].forEach((k, i) => { c.s.cue(k, 'm' + i); c.f.advance(500) })
    const vip = ['clue.reveal', 'key.pickup', 'run.complete']
    vip.forEach((k) => c.s.cue(k, k))
    const live = c.f.wavs().filter((m) => !m.paused).map((m) => m.src)
    expect(live.length).toBeLessThanOrEqual(mix.maxConcurrentEffects)
    vip.forEach((k) => expect(live.some((u) => u.endsWith(actions[k]!.cue)), k).toBe(true))
  })
  it('blocked, missing or stale audio stays silent, retries later and leaves progress and research data unchanged', async () => {
    const a = await started()
    a.f.state.mode = 'reject'; a.s.screen('t1')
    await tick()
    expect(a.f.playing()).toHaveLength(0)
    a.f.state.mode = 'ok'
    const plays = a.f.reqs.reduce((n, m) => n + m.plays, 0)
    a.s.gesture()
    await tick()
    expect(a.f.reqs.reduce((n, m) => n + m.plays, 0)).toBeGreaterThan(plays)
    expect(a.f.playing().length).toBeGreaterThan(0)
    const b = await started()
    b.s.screen('t1')
    b.f.ogg().forEach((m) => m.fire('error'))
    b.s.cue('hero.blocked', 'w')
    await tick()
    expect(b.f.ogg().filter((m) => !m.paused)).toHaveLength(0)
    expect(b.f.wavs().filter((m) => !m.paused)).toHaveLength(1)
    for (const act of [(s: Sound) => s.toggle(), (s: Sound) => s.screen('t2'), (s: Sound) => s.replay()]) {
      const { f, s } = await started()
      f.state.mode = 'hold'
      s.screen('t1')
      const first = f.reqs[0]!
      act(s)
      f.advance(mix.crossfadeMs)
      f.reqs.forEach((m) => m.release())
      await tick()
      expect(first.paused).toBe(true)
    }
    const map = rowMap(rows)
    const [x, y] = encounters(world).filter((r) => r.certain) as [any, any]
    const at = (id: string) => rooms(world).findIndex((r) => r.id === id)
    const slot = (r: any) => r.monsters.findIndex((id: string) => map.get(id)!.gap)
    const ai = { [x.id]: slot(x), [y.id]: slot(y) }
    const run = (s?: Sound) => {
      const visits = [{ room: at(x.id), pick: slot(x), ms: 1200 }, { room: at(y.id), pick: slot(y) + 1, ms: 2000 }]
      visits.forEach((v) => { s?.cue('suspect.pick', String(v.room)); s?.screen('t2') })
      return { visits, score: score(world, map, visits), report: report(world, map, visits, ai) }
    }
    const c = await started()
    c.f.state.mode = 'reject'
    expect(run(c.s)).toEqual(run())
  })
})
