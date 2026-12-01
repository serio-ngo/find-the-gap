import { expect, it } from 'vitest'
import { failed, gateReport } from '../../scripts/gates.ts'
import { briefing } from '../../src/game/cards.ts'
import { loot } from '../../src/game/debrief.ts'
import { rooms as allRooms } from '../../src/game/engine.ts'
import { advance, encounter } from '../../src/game/encounter.ts'
import { monster, skinOf } from '../../src/game/gen.ts'
import { hintsOf, hintBudget, revealHint } from '../../src/game/levels/observations.ts'
import { rows } from '../../src/game/levels/rows.ts'
import { world } from '../../src/game/levels/world.ts'
import strings from '../../src/game/strings.json'
import { entry, layout, path } from '../../src/game/view.ts'

const rooms = world.wings.flatMap((w) => w.suites.flatMap((s) => s.rooms)).filter((r) => r.monsters.length)
const byId = new Map(rows.map((r) => [r.id, r]))

it('#36 AC1: room clues lift the bounded reader and keep the leak gates', () => {
  const report = gateReport(world, rows)
  expect(report.readerAtBudget).toBeCloseTo(7 / 12)
  expect(report.readerBestPlayable).toBeCloseTo(31 / 48)
  expect(failed(report)).toEqual([])
  for (const room of rooms) {
    const board = layout(world, room, byId)
    expect(board.items.map(({ field }) => field)).toEqual(hintsOf(room).map(({ field }) => field))
  }
})

it('#36 AC2: the portrait briefing opens once and can be reopened', () => {
  const room = rooms[0]!
  const lay = layout(world, room, byId)
  const sameRoom = { room, lay, monsters: room.monsters.map((id) => byId.get(id)!), l: strings.labels.en }
  expect(briefing({ ...sameRoom, read: [] })).toContain('Clues remaining: 2 of 2')
  expect(briefing({ ...sameRoom, read: [lay.items[0]!.code] })).toContain('drone: clue revealed')
})

it('#36 AC3: clue budgets vary by room and survive revisits', () => {
  expect([2, 5, 0].map((n) => hintBudget(rooms.find((r) => r.clues.length === n)!))).toEqual([2, 3, 1])
  expect(hintsOf(rooms.find((r) => !r.clues.length)!)).toMatchObject([{ field: 'legend' }])
  const room = rooms.find((r) => r.clues.length === 5)!
  const [a, b, c, d] = hintsOf(room)
  const read: number[] = []
  expect([-1, a!.code, a!.code, b!.code, c!.code, d!.code].map((code) => revealHint(room, read, code))).toEqual([false, true, false, true, true, false])
  expect(read).toEqual([a!.code, b!.code, c!.code])
})

it('#36 AC4: creatures move and exit individually without losing picks', () => {
  const room = rooms.find((r) => r.monsters.length === 3)!
  const board = layout(world, room, byId)
  const s = encounter(board, room.id, 36)
  expect(s.order).toEqual(encounter(layout(world, room, byId), room.id, 36).order)
  const start = board.monsters.map((m) => ({ ...m }))
  const hero = { x: board.w >> 1, y: 1 }
  advance(s, hero, false)
  expect(board.monsters).toEqual(start)
  advance(s, hero, true)
  expect(board.departed.size).toBe(0)
  expect(board.monsters.map((p, i) => Math.abs(p.x - start[i]!.x) + Math.abs(p.y - start[i]!.y))).toEqual([1, 1, 1])
  for (let t = 0; t < 100 && board.departed.size < board.monsters.length; t++) {
    const waiting = s.waiting
    const before = board.departed.size
    advance(s, hero, false)
    expect(board.departed.size - before).toBe(waiting >= 0 ? 1 : 0)
    if (s.waiting >= 0) {
      expect(board.monsters[s.waiting]).toEqual(entry(board, s.door!.to, true))
      expect(path({ ...board, resolved: true }, hero, () => false, s.door)).not.toBeNull()
    }
  }
  expect([...board.departed]).toEqual(s.order)
  expect(board.monsters).toHaveLength(room.monsters.length)
  const first = rooms[0]!
  const firstBoard = layout(world, first, byId)
  advance(encounter(firstBoard, first.id, 3), firstBoard.items[0]!, true)
  expect(firstBoard.monsters.some((p) => firstBoard.items.some((h) => p.x === h.x && p.y === h.y))).toBe(false)
})

it('#36 AC5: original creature presets preserve evidence', () => {
  for (const row of [rows[0]!, rows.find((r) => r.rule !== 'odd_revision')!]) {
    const [a, b] = [0, 1].map((i) => monster(row, skinOf('t1', i)))
    expect(a).not.toBe(b)
    expect(a!.match(/<g data-(?:revision|eye|values).*$/)?.[0]).toBe(b!.match(/<g data-(?:revision|eye|values).*$/)?.[0])
  }
  const first = rooms[0]!
  const debrief = loot(world, byId, [{ room: allRooms(world).indexOf(first), pick: 0, ms: 0 }], { [first.id]: 1 }, { v: strings.visible.en, l: strings.labels.en })
  expect(debrief).toContain(monster(byId.get(first.monsters[0]!)!, skinOf(first.id, 0)))
  expect(debrief).toContain(monster(byId.get(first.monsters[1]!)!, skinOf(first.id, 1)))
})
