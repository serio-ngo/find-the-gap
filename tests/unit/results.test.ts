import { describe, expect, it } from 'vitest'
import { encounters, rooms, rowMap, typicalOf } from '../../src/game/engine.ts'
import { summarize } from '../../scripts/results.ts'
import { EARLIER, edition } from '../../src/game/eval/version.ts'
import { BINDINGS, hintBudget, hintsOf } from '../../src/game/levels/observations.ts'
import { rows } from '../../src/game/levels/rows.ts'
import { world } from '../../src/game/levels/world.ts'

const RS = rooms(world)
const ENC = encounters(world)
const ROWS = rowMap(rows)
const certain = ENC.filter((r) => r.certain)
const research = ENC.filter((r) => !r.certain)
const gap = (r: (typeof ENC)[number]) => r.monsters.findIndex((id) => ROWS.get(id)!.gap)
const read = (r: (typeof ENC)[number]) => hintsOf(r).slice(0, hintBudget(r)).map((h) => h.code)
const row = (r: (typeof ENC)[number], pick: number, o: { first?: number; ms?: number; stations?: number[]; dwell?: (k: number) => number; departed?: number } = {}) => {
  const st = o.stations ?? read(r)
  return [RS.indexOf(r), 0, pick, o.ms ?? 1000, 1, o.first ?? 1, 0, ...st, ...Array(12 - st.length).fill(-1), ...Array.from({ length: 4 }, (_, k) => (k < r.monsters.length ? (o.dwell ?? (() => 100))(k) : 0)), o.departed ?? 0]
}
const play = async (waves: number[][], ai = {} as Record<string, number | null>) =>
  summarize([{ version: await edition(world, rows), level: 1, mode: 0, waves: JSON.stringify(waves) }], ai)

it('reads only results of the current edition and splits human and AI hits by gap case', async () => {
  const r = certain[0]!
  const right = gap(r)
  const waves = JSON.stringify([row(r, right, { dwell: (k) => (k === right ? 500 : 100) }), row(r, (right + 1) % r.monsters.length, { ms: 3000, dwell: (k) => (k === right ? 1500 : 300) })])
  const ai = { [r.id]: right }
  const out = await summarize([
    { version: await edition(world, rows), level: 1, mode: 0, waves },
    { version: 'world:000000000000', level: 1, mode: 0, waves },
  ], ai)
  const typical = typicalOf(ROWS)(ROWS.get(r.monsters[right]!)!)
  expect(out).toMatchObject({ edition: await edition(world, rows), games: 1, otherEditions: 1 })
  expect(out.certain).toEqual({ shown: 2, human: 0.5, ai: 1 })
  expect(out.hardest).toEqual([{ id: r.monsters[right], typical, shown: 2, human: 0.5, ai: 1 }])
  expect(out.patterns).toEqual({ [typical ? 'typical' : 'atypical']: { shown: 2, human: 0.5, ai: 1 } })
  expect(out).not.toHaveProperty('waves')
  expect(out.aim.hit).toMatchObject({ n: 1, ms: 1000, gap: 500, others: 100 })
  expect(out.aim.miss).toMatchObject({ n: 1, ms: 3000, gap: 1500, others: 300 })
  expect(out.peers).toEqual([{ room: r.id, n: 2, enough: false }])
})

describe('research summary', () => {
  const round3 = (x: number) => Math.round(x * 1000) / 1000

  it('analyzes layout-5 research picks in their own edition', async () => {
    const r = research[0]!
    const current = await edition(world, rows)
    const previous = EARLIER.editions[1]!
    const old = row(r, 0).slice(0, 23)
    old[0] = EARLIER.rooms.indexOf(r.id)
    const out = await summarize([
      { version: current, level: 1, mode: 0, waves: JSON.stringify([row(r, 0)]) },
      { version: previous, level: 1, mode: 0, waves: JSON.stringify([old]) },
    ], {})
    expect(old[0]).not.toBe(RS.indexOf(r))
    expect(out).toMatchObject({
      edition: current,
      games: 1,
      research: { [r.relation!]: { picks: 1 } },
      previous: [{ edition: previous, games: 1, research: { [r.relation!]: { picks: 1 } } }],
    })
  })

  it('lifts a gap pick by how rare gap monsters are, reads stations only when read, and counts no research room as a certain room', async () => {
    const r = research.find((x) => x.monsters.some((id) => ROWS.get(id)!.gap) && x.clues.length)!
    const pick = gap(r)
    const k = read(r)[0]!
    const out = await play([row(r, pick, { stations: [k], departed: 1 << pick })])
    const res = out.research[r.relation!]!
    expect(res.lift.gap.gap!['true']!.lift).toBe(round3(r.monsters.length / r.monsters.filter((id) => ROWS.get(id)!.gap).length))
    expect(Object.keys(res.lift.stations)).toEqual([BINDINGS[k % BINDINGS.length]!.station])
    expect(res.lift.exposure?.creature?.trail?.picks).toBe(1)
    expect(res.aim.visits).toBe(0)
    expect(out.visitsWithDepartures).toBe(1)
    expect(JSON.stringify(out.research)).not.toContain('"human"')
    expect([out.certain, out.patterns, out.hardest]).toEqual([null, {}, []])
  })
})
