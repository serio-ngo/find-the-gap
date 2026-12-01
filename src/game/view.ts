import { branch, briefing, describe, f, hintIcon, map, memo, panel, result, trail } from './cards.ts'
import { esc } from './chart.ts'
import { rooms } from './engine.ts'
import { hash, monster, skinOf } from './gen.ts'
import { art, collection } from './items.ts'
import type { Item } from './items.ts'
import type { Text } from './debrief.ts'
import { hintBudget, hintsOf, place } from './levels/observations.ts'
import type { Hint, Room, Row, World } from './levels/observations.ts'

export type Slim = Pick<Row, 'id' | 'rule' | 'values' | 'context'>
export type Spot = { x: number; y: number }
export type Gate = Spot & { id: string; to: string; dx: number; dy: number; hidden: boolean; trunk: boolean; gate: boolean }
export type Lay = { w: number; h: number; monsters: Spot[]; departed: Set<number>; resolved: boolean; items: (Spot & Hint)[]; spots: (Spot & { kind: number })[]; doors: Gate[] }
export type Scene = {
  world: World; room: Room; lay: Lay; monsters: Slim[]; at: Spot; read: number[]; pick: number; aimed: number; hit: boolean; gain: number; score: number; waiting: number
  found: Set<string>; accused: Set<string>; visited: Set<string>; dug: Set<string>; bag: Map<Item, number>; l: Text['l']
}

export const T = 64
export const P = 56
const px = (v: number) => P + T * v + T / 2
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const WIDE = 14
const mix = (s: string) => { let n = hash(s); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); return (n ^ (n >>> 16)) >>> 0 }
const MARKS = ['dirt', 'pebbles', 'stain'].flatMap((k) => [...'abcd'].map((v) => `painted-mark-${k}-${v}`))
const TYPES = ['archive', 'vault', 'hall', 'greenhouse', 'cavern', 'workshop']
export const ART = [...TYPES.flatMap((t) => [`wall-${t}`, `door-${t}`, ...[...'ab'].map((v) => `floor-${t}-${v}`)]), ...MARKS, ...TYPES.flatMap((t) => [`painted-wall-${t}`, `painted-door-${t}`]), 'painted-carpet-a', 'painted-door-library', 'painted-door-hidden', 'painted-hero']

export const look = (room: Room) => {
  const type = TYPES[mix(`${room.id}/type`) % TYPES.length]!
  return { type }
}

const seed = (room: Room, x: number, y: number) => mix(`${room.id}/${x},${y}`)
const lone = (room: Room, x: number, y: number) => seed(room, x, y) % 5 === 0

export const tile = (room: Room, x: number, y: number) =>
  lone(room, x, y) && ![[-1, 0], [-1, -1], [0, -1], [1, -1]].some(([dx, dy]) => lone(room, x + dx!, y + dy!)) ? 1 + ((seed(room, x, y) >>> 8) % 3) : 0

export const decal = (room: Room, x: number, y: number) => {
  const k = mix(`${room.id}#${x},${y}`)
  return { turn: (k >>> 6) % 360 }
}
export const connected = (w: number, h: number, objs: Set<string>, start = { x: w >> 1, y: h - 1 }) => {
  const seen = new Set([`${start.x},${start.y}`])
  const queue = [[start.x, start.y]] as [number, number][]
  for (const [x, y] of queue) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const k = `${x + dx},${y + dy}`
      if (x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < h && !objs.has(k) && !seen.has(k)) {
        seen.add(k)
        queue.push([x + dx, y + dy])
      }
    }
  }
  const open = (x: number, y: number) => [-1, 0, 1].some((dx) => [-1, 0, 1].some((dy) => x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < h && !objs.has(`${x + dx},${y + dy}`)))
  return seen.size === w * h - objs.size && [...objs].every((k) => open(...(k.split(',').map(Number) as [number, number])))
}

export const layout = (world: World, room: Room, rows: Map<string, Slim>): Lay => {
  const all = new Map(rooms(world).map((r) => [r.id, r]))
  const trunk = world.wings.find((x) => x.trunk.includes(room.id))?.trunk ?? []
  const w = WIDE
  const h = 4
  const objs = new Set<string>()
  const cells = Array.from({ length: h * (w - 2) }, (_, i) => ({ x: (i % (w - 2)) + 1, y: Math.floor(i / (w - 2)) }))
  const put = (rank: (c: Spot) => number) => {
    for (const c of [...cells].sort((a, b) => rank(a) - rank(b))) {
      const k = `${c.x},${c.y}`
      if (objs.has(k) || k === `${w >> 1},${h - 1}`) continue
      objs.add(k)
      if (connected(w, h, objs)) return c
      objs.delete(k)
    }
    throw new Error('room full')
  }
  const found = room.monsters.map((id, m) => ({ m, id, p: place(rows.get(id) as Row) })).sort((a, b) => (a.id < b.id ? -1 : 1))
  const monsters: Spot[] = []
  found.slice().sort((a, b) => a.p.band - b.p.band || a.p.y - b.p.y).forEach(({ m, p }, k) => {
    const sx = 1 + Math.floor(((k + 0.5) * (w - 2)) / found.length)
    monsters[m] = put((c) => +monsters.some((o) => o && near(o, c)) * 1e5 + 10 * Math.abs(c.y - p.y) + Math.abs(c.x - sx))
  })
  const used = new Set<string>()
  const doors = world.doors.flatMap((d): Gate[] => {
    if (d.a !== room.id && d.b !== room.id) return []
    const to = d.a === room.id ? d.b : d.a
    const [ax, ay] = all.get(to)!.cell
    const wide = Math.abs(ax - room.cell[0]) >= Math.abs(ay - room.cell[1])
    const dx = wide ? Math.sign(ax - room.cell[0]) || 1 : 0
    const dy = wide ? 0 : Math.sign(ay - room.cell[1])
    const span = wide ? h : w - 2
    let k = hash(room.id + to) % span
    while (used.has(`${dx}${dy}${k}`) || (dy && objs.has(`${k + 1},${dy > 0 ? h - 1 : 0}`))) k = (k + 1) % span
    used.add(`${dx}${dy}${k}`)
    return [{ id: `${d.a}>${d.b}`, to, dx, dy, x: dx ? (dx > 0 ? w : -1) : k + 1, y: dy ? (dy > 0 ? h : -1) : k, hidden: d.kind === 'hidden', trunk: room.certain && to === trunk[trunk.indexOf(room.id) + 1], gate: to === world.gate }]
  })
  const free = cells.filter((c) => !objs.has(`${c.x},${c.y}`) && ![{ x: w >> 1, y: h - 1 }, ...doors.map((d) => ({ x: clamp(d.x, 0, w - 1), y: clamp(d.y, 0, h - 1) }))].some((e) => e.x === c.x && e.y === c.y)).sort((a, b) => mix(`${room.id}:${a.x},${a.y}`) - mix(`${room.id}:${b.x},${b.y}`))
  const hints = hintsOf(room)
  const spots = free.slice(0, 2 * hints.length).sort((a, b) => a.y - b.y || a.x - b.x).map((c) => ({ ...c, kind: mix(`${room.id}|${c.x},${c.y}`) % MARKS.length }))
  const items = hints.map((hint, i) => ({ ...hint, ...free[i]! }))
  return { w, h, doors, monsters, items, spots, departed: new Set(), resolved: false }
}

export const entry = (l: Lay, from?: string, threshold = false): Spot => {
  const d = l.doors.find((x) => x.to === from)
  const p = d ? { x: clamp(d.x, 0, l.w - 1), y: clamp(d.y, 0, l.h - 1) } : { x: l.w >> 1, y: l.h - 1 }
  if (threshold || !l.monsters.some((m, i) => !l.departed.has(i) && m.x === p.x && m.y === p.y)) return p
  return [{ x: p.x - (d?.dx ?? 0), y: p.y - (d?.dy ?? 1) }, { x: p.x + 1, y: p.y }, { x: p.x - 1, y: p.y }, { x: p.x, y: p.y + 1 }, { x: p.x, y: p.y - 1 }]
    .find((a) => a.x >= 0 && a.x < l.w && a.y >= 0 && a.y < l.h && !l.monsters.some((m, i) => !l.departed.has(i) && m.x === a.x && m.y === a.y)) ?? p
}

export const step = (l: Lay, at: Spot, dx: number, dy: number): Spot | Gate => {
  const x = at.x + dx
  const y = at.y + dy
  const d = l.doors.find((g) => g.x === x && g.y === y)
  const acrossThreshold = l.resolved && l.doors.some((door) => x === door.x - door.dx && y === door.y - door.dy)
  const blocked = !acrossThreshold && l.monsters.some((o, i) => !l.departed.has(i) && o.x === x && o.y === y)
  return d ?? (x < 0 || y < 0 || x >= l.w || y >= l.h || blocked ? at : { x, y })
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const

export const path = (l: Lay, from: Spot, goal: (p: Spot) => boolean, door?: Gate, allowed: (p: Spot) => boolean = () => true) => {
  const seen = new Set([`${from.x},${from.y}`])
  const queue = [{ p: from, m: [] as (readonly [number, number])[] }]
  for (const { p, m } of queue) {
    if (goal(p)) return m
    for (const d of DIRS) {
      const r = step(l, p, d[0], d[1])
      if ('to' in r) {
        if (r === door) return [...m, d]
      } else if (!seen.has(`${r.x},${r.y}`) && allowed(r)) {
        seen.add(`${r.x},${r.y}`)
        queue.push({ p: r, m: [...m, d] })
      }
    }
  }
  return null
}

const near = (a: Spot, b: Spot) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= 1

export const reach = (l: Lay, at: Spot) => ({
  monsters: l.monsters.flatMap((m, i) => (!l.departed.has(i) && near(m, at) ? [i] : [])),
  station: l.items.findIndex((o) => o.x === at.x && o.y === at.y),
  hidden: l.doors.filter((d) => d.hidden && near(d, at)),
})

export const passable = (d: Gate, s: Pick<Scene, 'found' | 'accused' | 'room' | 'world'>) =>
  (!d.hidden || s.found.has(d.id)) && (!d.trunk || s.accused.has(s.room.id)) && (!d.gate || s.accused.size >= s.world.key)

const floor = (s: Scene) => {
  const { lay, room, l } = s
  const W = lay.w * T + 2 * P
  const H = lay.h * T + 2 * P
  const fw = lay.w * T
  const fh = lay.h * T
  const pc = (x: number, y: number, w: number, h: number) => [x / W, y / H, w / W, h / H].map((v) => `${100 * v}%`).join(' ')
  const hot = (key: string, label: string, x: number, y: number, w: number, h: number) => `<button class="ftg-hot" data-walk="${key}" data-pc="${pc(x, y, w, h)}" aria-label="${esc(label)}"></button>`
  const rect = (fill: string, x = 0, y = 0, w = W, h = H) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`
  const { type } = look(room)
  const cells = Array.from({ length: lay.w * lay.h }, (_, i) => `<use href="#ftg-f${tile(room, i % lay.w, Math.floor(i / lay.w))}" x="${P + T * (i % lay.w)}" y="${P + T * Math.floor(i / lay.w)}"/>`)
  const lines = `<path d="${Array.from({ length: lay.w + 1 }, (_, i) => `M${P + T * i},${P}V${P + fh}`).join('')}${Array.from({ length: lay.h + 1 }, (_, j) => `M${P},${P + T * j}H${P + fw}`).join('')}" stroke="#2B2620" stroke-width="1" opacity="0.16"/>`
  const doors = lay.doors.map((d, i) => {
    const cx = d.dx ? (d.dx > 0 ? P + fw : P) : px(d.x)
    const cy = d.dy ? (d.dy > 0 ? P + fh : P) : px(d.y)
    return { cx, cy, svg: `<g class="ftg-door" transform="translate(${cx},${cy}) rotate(${d.dx > 0 ? 90 : d.dx < 0 ? -90 : d.dy > 0 ? 180 : 0})"><g class="ftg-arch"><image href="${art(`door-${type}`)}" x="-22" y="-56" width="44" height="56" preserveAspectRatio="none"/><use href="#rg-branch"/></g><path class="ftg-crack" d="M3,6 L8,11 L6,14 L12,17 L15,13 L21,19" transform="translate(-14,-30) scale(1.1667)" stroke="#A8326E" stroke-width="2" fill="none"/></g>`, i }
  })
  const stations = lay.items.map((_, i) => `<g class="ftg-st" data-st="${i}"></g>`)
  const spots = lay.spots.map((p, i) => `<g class="ftg-spot" data-spot="${i}" transform="translate(${px(p.x)},${px(p.y)})"><image href="${art(MARKS[p.kind]!)}" x="-24" y="-24" width="48" height="48" transform="rotate(${MARKS[p.kind]!.includes('stain') ? decal(room, p.x, p.y).turn : 0})"/></g>`)
  const mons = lay.monsters.map((_, i) => `<g class="ftg-mon" data-mon="${i}"><ellipse class="ftg-ring" rx="36" ry="34"/><ellipse cy="6" rx="34" ry="26" fill="#EFE5CF" stroke="#2B2620" stroke-width="1.3" stroke-dasharray="4 5"/>${monster(s.monsters[i]!, skinOf(room.id, i)).replace('<svg ', '<svg x="-32" y="-34" width="64" height="57" ')}<use class="ftg-seal" href="#rg-i-seal" x="12" y="8" width="22" height="22"/><text class="ftg-mon-number" x="-26" y="24">${i + 1}</text></g>`)
  return `<div class="ftg-slide"><svg class="ftg-floor" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs><filter id="ftg-gray"><feColorMatrix type="saturate" values="0"/></filter>${[...'abbb'].map((v, i) => `<image id="ftg-f${i}" href="${art(`floor-${type}-${v}`)}" width="${T}" height="${T}"/>`).join('')}</defs><pattern id="ftg-wall" width="80" height="80" patternUnits="userSpaceOnUse"><image href="${art(`wall-${type}`)}" width="80" height="80"/></pattern>${rect('#E3D6B6')}${rect('url(#ftg-wall)')}${cells.join('')}${lines}<rect x="${P}" y="${P}" width="${fw}" height="${fh}" fill="none" stroke="#2B2620" stroke-width="2.5"/>${doors.map((d) => d.svg).join('')}${spots.join('')}${stations.join('')}${mons.join('')}<image class="ftg-hero" href="${art('painted-hero')}" width="28" height="58"/></svg>${s.monsters.map((m, i) => hot(`m${i}`, f(l.monster, i + 1, describe(m, l)), px(lay.monsters[i]!.x) - 34, px(lay.monsters[i]!.y) - 34, 68, 68)).join('')}${lay.spots.map((p, i) => hot(`h${i}`, l.hint!, px(p.x) - 30, px(p.y) - 30, 60, 60)).join('')}${doors.map((d) => hot(`d${d.i}`, l.door!, d.cx - 24, d.cy - 24, 48, 48)).join('')}</div>`
}

export const paint = (root: HTMLElement, s: Scene) => {
  const q = <E extends Element = HTMLElement>(c: string) => root.querySelector<E>(c)!
  const all = <E extends Element = HTMLElement>(c: string) => root.querySelectorAll<E>(c)
  const { lay } = s
  const room = q('.ftg-room')
  if (root.dataset.room !== s.room.id) {
    root.dataset.room = s.room.id
    room.style.setProperty('--w', String(lay.w * T + 2 * P))
    room.style.setProperty('--h', String(lay.h * T + 2 * P))
    room.innerHTML = floor(s)
    const { type } = look(s.room)
    q('.ftg-banner').innerHTML = `<span></span><img src="${art(`painted-door-${type}`)}" alt="">`
    q('.ftg-banner span').style.backgroundImage = `url(${art(`painted-wall-${type}`)})`
    all('.ftg-hot').forEach((e) => { [e.style.left, e.style.top, e.style.width, e.style.height] = e.dataset.pc!.split(' ') as [string, string, string, string] })
  }
  const at = reach(lay, s.at)
  const done = s.pick >= 0
  room.style.setProperty('--cx', ((P + T * (s.at.x + 0.5)) / (lay.w * T + 2 * P)).toFixed(3))
  const hero = q<SVGElement>('.ftg-hero')
  hero.dataset.x = String(s.at.x)
  hero.dataset.y = String(s.at.y)
  hero.style.transform = `translate(${P + T * s.at.x + 18}px,${P + T * s.at.y + 3}px)`
  all<SVGElement>('.ftg-mon').forEach((e, i) => {
    const { x, y } = lay.monsters[i]!
    const hot = q<HTMLButtonElement>(`[data-walk="m${i}"]`)
    const departed = lay.departed.has(i)
    e.dataset.x = String(x)
    e.dataset.y = String(y)
    e.style.transform = `translate(${px(x)}px,${px(y)}px)`
    hot.style.left = `${100 * (px(x) - 34) / (lay.w * T + 2 * P)}%`
    hot.style.top = `${100 * (px(y) - 34) / (lay.h * T + 2 * P)}%`
    hot.hidden = departed
    e.toggleAttribute('data-departed', departed)
    e.toggleAttribute('data-waiting', s.waiting === i && !done)
    e.toggleAttribute('data-near', at.monsters.includes(i) && !done)
    e.toggleAttribute('data-picked', s.pick === i)
  })
  all('.ftg-st').forEach((e, i) => {
    const st = lay.items[i]!
    const read = s.read.indexOf(st.code)
    e.toggleAttribute('data-near', i === at.station)
    if (read < 0) e.removeAttribute('data-read')
    else e.dataset.read = String(read)
    if (read >= 0 && !e.firstChild) e.innerHTML = `<ellipse class="ftg-ring" cx="${px(st.x)}" cy="${px(st.y) - 4}" rx="30" ry="30"/><use href="#rg-i-${hintIcon(st)}" x="${px(st.x) - 17}" y="${px(st.y) - 30}" width="34" height="34"/>`
  })
  all('.ftg-spot').forEach((e, i) => {
    const dug = s.dug.has(`${s.room.id}|${lay.spots[i]!.x},${lay.spots[i]!.y}`)
    e.toggleAttribute('data-dug', dug)
    q(`[data-walk="h${i}"]`).ariaLabel = (dug ? s.l.checked : s.l.hint)!
  })
  const mon = at.monsters.includes(s.aimed) ? s.aimed : (at.monsters[0] ?? -1)
  all('.ftg-door').forEach((e, i) => { e.toggleAttribute('data-hidden', lay.doors[i]!.hidden && !s.found.has(lay.doors[i]!.id)); e.toggleAttribute('data-lock', !passable(lay.doors[i]!, s)) })
  const station = s.read.includes(lay.items[at.station]?.code ?? -1) ? at.station : lay.items.findIndex((h) => h.code === s.read.at(-1))
  memo(q('.ftg-panel'), done ? `r${s.room.id}|${s.pick}|${s.hit}|${s.gain}` : `p${s.room.id}|${station}|${mon}`, () => (done ? result(s) : panel(s, station, mon)))
  const budget = hintBudget(s.room)
  const remaining = budget - s.read.length
  q('.ftg-hint-count').textContent = String(remaining)
  q('.ftg-brief-toggle').ariaLabel = f(s.l.briefCount, remaining, budget)
  memo(q('.ftg-brief-data'), `${s.room.id}|${s.read.length}`, () => briefing(s))
  const trails = q('.ftg-trails')
  trails.hidden = !lay.departed.size
  memo(trails, `${s.room.id}|${lay.departed.size}|${done}`, () => trail(s))
  q('.ftg-hits').textContent = String(s.score)
  memo(q('.ftg-branch'), `${s.accused.size}`, () => branch(s))
  all('.ftg-items').forEach((e) => memo(e, `${[...s.bag]}`, () => collection(s.bag, s.l)))
  memo(q('.ftg-map'), `${s.room.id}${s.visited.size}${s.found.size}${s.accused.size}`, () => map(s))
}
