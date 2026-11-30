import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import curation from '../../scripts/deck/curation.json'
import { gateReport } from '../../scripts/gates.ts'
import { buildWorld } from '../../scripts/world.ts'
import { map } from '../../src/game/cards.ts'
import { gapOf } from '../../src/game/levels/observations.ts'
import { rows } from '../../src/game/levels/rows.ts'
import { world } from '../../src/game/levels/world.ts'
import { decal, entry, layout, look, reach, step, tile } from '../../src/game/view.ts'

const archive = 'C:/Users/Lenovo/Repos/lifecycle-runs'
const levels = (name: string) => fileURLToPath(new URL(`../../src/game/levels/${name}`, import.meta.url))
const rooms = world.wings.flatMap((w) => w.suites.flatMap((s) => s.rooms)).filter((r) => r.monsters.length)
const byId = new Map(rows.map((r) => [r.id, r]))
const certain = rooms.filter((r) => r.certain)

describe('world', () => {
  it.skipIf(!existsSync(archive))('rebuilds byte-identical from the archive', () => {
    const files = buildWorld({ observations: readFileSync(`${archive}/observations.jsonl`, 'utf8'), cases: readFileSync(`${archive}/cases.jsonl`, 'utf8'), snapshots: Object.fromEntries(['serio-focus', 'lifecycle-sandbox'].map((r) => [r, readFileSync(`${archive}/snapshot/serio-ngo/${r}.json`, 'utf8')])) }, curation)
    expect(Object.keys(files).length).toBeGreaterThan(2)
    for (const [name, text] of Object.entries(files)) expect(text).toBe(readFileSync(levels(name), 'utf8'))
  })

  it('gives each certain room on the trunk exactly one gap, 3 to 4 monsters and one relation', () => {
    expect(certain).toHaveLength(4)
    const trunk = world.wings.find((w) => w.repo.endsWith('serio-focus'))!.trunk
    for (const r of certain) {
      expect(trunk).toContain(r.id)
      expect(r.monsters.length).toBeGreaterThanOrEqual(3)
      expect(r.monsters.length).toBeLessThanOrEqual(4)
      expect(r.monsters.filter((id) => gapOf[byId.get(id)!.rule]!(byId.get(id)!.values))).toHaveLength(1)
      expect(new Set(r.monsters.map((id) => byId.get(id)!.rule)).size).toBe(1)
    }
  })

  it('places every row in exactly one room of 3 to 4 monsters of one relation', () => {
    const placed = rooms.flatMap((r) => r.monsters)
    expect(new Set(placed).size).toBe(placed.length)
    expect([...placed].sort()).toEqual(rows.map((r) => r.id).sort())
    for (const r of rooms) {
      expect(r.monsters.length).toBeGreaterThanOrEqual(3)
      expect(r.monsters.length).toBeLessThanOrEqual(4)
      expect(new Set(r.monsters.map((id) => byId.get(id)!.rule)).size).toBe(1)
    }
  })

  it('starts in a room with monsters, has no empty room but the exit gate and at most 4 dead ends', () => {
    const all = world.wings.flatMap((w) => w.suites.flatMap((s) => s.rooms))
    expect(all.filter((r) => !r.monsters.length).map((r) => r.id)).toEqual([world.gate])
    expect(rooms.map((r) => r.id)).toContain(world.start)
    const ends = rooms.filter((r) => world.doors.filter((d) => d.a === r.id || d.b === r.id).length === 1)
    expect(ends.length).toBeLessThanOrEqual(4)
  })

  it('raises a flag on the map over a PR suite once every room in it is stamped', () => {
    const suite = world.wings.flatMap((w) => w.suites).find((u) => u.prs.length)!
    const ids = suite.rooms.map((r) => r.id)
    const drawn = (accused: string[]) => map({ world, room: suite.rooms[0]!, visited: new Set(ids), found: new Set(), accused: new Set(accused), l: {} } as never)
    expect(drawn(ids.slice(1))).not.toContain(`data-flag="${suite.id}"`)
    expect(drawn(ids)).toContain(`data-flag="${suite.id}"`)
  })

  it('passes the field, reader, red herring and permutation gates', () => {
    const g = gateReport(world, rows)
    for (const share of Object.values(g.fields)) expect(share).toBeLessThanOrEqual(0.65)
    expect(g.reader).toBeLessThanOrEqual(0.65)
    expect(g.herrings).toBeGreaterThanOrEqual(2)
    expect(g.p).toBeGreaterThanOrEqual(0.05)
  })

  it('dresses every room from its id alone: six room types, one base floor with lone accent cells under 10%', () => {
    const all = world.wings.flatMap((w) => w.suites.flatMap((s) => s.rooms.map((r) => ({ r }))))
    const floors = all.map(({ r }) => ((lay) => Array.from({ length: lay.h }, (_, y) => Array.from({ length: lay.w }, (_, x) => tile(r, x, y))))(layout(world, r, byId)))
    for (const { r } of all) {
      const l = look(r)
      expect(look({ ...r, monsters: [], certain: !r.certain })).toEqual(l)
      expect(l.carpet !== undefined).toBe(l.type === 'archive' || l.type === 'hall')
      expect(tile(r, 3, 2)).toEqual(tile({ ...r, monsters: [] }, 3, 2))
      expect(decal(r, 3, 2)).toEqual(decal({ ...r, monsters: [] }, 3, 2))
    }
    for (const f of floors) f.forEach((row, y) => row.forEach((v, x) => {
      if (v) for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) expect(f[y + dy!]?.[x + dx!] ?? 0).toBe(0)
    }))
    const cells = floors.flat(2)
    expect(new Set(all.map(({ r }) => look(r).type)).size).toBe(6)
    expect(new Set(cells)).toEqual(new Set([0, 1, 2, 3]))
    expect(cells.filter((v) => v > 0).length / cells.length).toBeLessThanOrEqual(0.1)
    expect(cells.filter((v) => v > 0).length / cells.length).toBeGreaterThan(0.04)
  })

  it('hides every item under one of twice as many reachable floor marks', () => {
    for (const room of rooms) {
      const lay = layout(world, room, byId)
      expect(lay.spots).toHaveLength(2 * lay.items.length)
      const seen = new Set([`${lay.w >> 1},${lay.h - 1}`])
      for (const k of seen) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const r = step(lay, { x: Number(k.split(',')[0]), y: Number(k.split(',')[1]) }, dx, dy)
        if (!('to' in r)) seen.add(`${r.x},${r.y}`)
      }
      expect(lay.spots.every((p) => seen.has(`${p.x},${p.y}`))).toBe(true)
      expect(lay.items.map((o, k) => reach(lay, o).station === k && lay.spots.some((p) => p.x === o.x && p.y === o.y))).not.toContain(false)
      expect(lay.doors.map((d) => entry(lay, d.to)).filter((e) => reach(lay, e).station >= 0)).toEqual([])
    }
  })

  it('fits a monster room in 14 by 4 cells, spreads monsters at least 3 cells apart and keeps items off the cells beside them', () => {
    const d = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))
    const beside: boolean[] = []
    for (const room of rooms) {
      const lay = layout(world, room, byId)
      expect([lay.w, lay.h]).toEqual([14, 4])
      lay.monsters.forEach((a, i) => lay.monsters.slice(i + 1).forEach((b) => expect(d(a, b)).toBeGreaterThanOrEqual(3)))
      beside.push(...lay.items.map((o) => lay.monsters.some((m) => d(o, m) <= 1)))
    }
    expect(beside.filter(Boolean).length / beside.length).toBeLessThan(0.01)
  })

  it('places no row of the curation list', () => {
    const placed = new Set(rooms.flatMap((r) => r.monsters))
    for (const id of Object.keys(curation)) expect(placed.has(id)).toBe(false)
  })
})
