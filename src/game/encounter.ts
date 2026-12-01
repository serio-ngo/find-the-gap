import { rng } from './engine.ts'
import { hash } from './gen.ts'
import { connected, entry, path, step } from './view.ts'
import type { Gate, Lay, Spot } from './view.ts'

export type Encounter = { layout: Lay; order: number[]; turn: number; waiting: number; door?: Gate; seed: number }
const key = (p: Spot) => `${p.x},${p.y}`
const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const

export const encounter = (layout: Lay, room: string, seed: number): Encounter => {
  const random = rng(hash(room) ^ seed)
  const doors = layout.doors.filter((d) => !d.hidden && !d.trunk && !d.gate)
  return {
    layout, turn: 0, waiting: -1, seed: Math.floor(random() * 2 ** 32),
    order: layout.monsters.map((_, i) => [i, random()] as const).sort((a, b) => a[1] - b[1]).map(([i]) => i),
    door: doors[Math.floor(random() * doors.length)],
  }
}

export const advance = (s: Encounter, hero: Spot, revealed: boolean) => {
  if (!s.turn && !revealed) return
  const l = s.layout
  const lead = s.turn && s.door ? s.order.find((i) => !l.departed.has(i)) : undefined
  const target = s.door && entry(l, s.door.to, true)
  const thresholds = new Set(l.doors.map((d) => key(entry(l, d.to, true))))
  const stations = new Set(l.items.map(key))
  const board = { ...l, monsters: [...l.monsters, hero] }
  s.turn++

  const safe = (i: number) => {
    const occupied = l.monsters.flatMap((m, j) => i === j || l.departed.has(j) ? [] : [key(m)])
    return (p: Spot) => !stations.has(key(p)) && connected(l.w, l.h, new Set([...occupied, key(p)]), hero)
  }

  let clearPath = true
  let skip = lead
  if (lead !== undefined && target) {
    if (s.waiting === lead) {
      l.departed.add(lead)
      s.waiting = -1
    } else {
      const current = l.monsters[lead]!
      const route = path({ ...board, departed: new Set([...l.departed, lead]) }, current, (p) => key(p) === key(target), undefined, safe(lead))
      const next = route?.[0]
      if (next) l.monsters[lead] = board.monsters[lead] = { x: current.x + next[0], y: current.y + next[1] }
      else if (revealed && !route) skip = undefined
      clearPath = !!route || key(target) === key(hero)
      if (key(l.monsters[lead]!) === key(target)) s.waiting = lead
    }
  }
  if (revealed || !clearPath) for (const i of s.order) {
    if (i === skip || l.departed.has(i)) continue
    const at = l.monsters[i]!
    const canMove = safe(i)
    const options = dirs.flatMap(([dx, dy]) => {
      const p = step(board, at, dx, dy)
      return 'to' in p || p === at || thresholds.has(key(p)) || !canMove(p) ? [] : [p]
    })
    if (options.length) l.monsters[i] = board.monsters[i] = options[hash(`${s.seed}/${s.turn}/${i}`) % options.length]!
  }
}
