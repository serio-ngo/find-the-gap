import { rooms } from './engine.ts'
import { esc } from './chart.ts'
import { hash, mark, monster, skinOf } from './gen.ts'
import { art, icon, itemOf } from './items.ts'
import { BINDINGS, clueOf, hintBudget } from './levels/observations.ts'
import type { Binding, Hint, Relation } from './levels/observations.ts'
import { look } from './view.ts'
import type { Scene, Slim } from './view.ts'

export const ICON: Record<Binding['station'], string> = { lamp: 'lamp', padlock: 'lock', ring: 'ring10', drone: 'drone', crack: 'crack' }
export const hintIcon = (h: Hint) => h.field === 'legend' ? 'unknown' : ICON[h.station]
const GEM = '<rect x="5" y="5" width="14" height="14" stroke="#2B2620" stroke-width="1.6" transform="rotate(45 12 12)"'
const TINT: Record<string, string> = { odd_revision: '#DDEFEC', missing_link: '#F3DCE7', pair: '#E5DFF5', lock_only: '#F5E6CF' }
const LEGEND: Record<Relation, string> = {
  odd_revision: '◆ = ◆　◆ ≠ ◇', missing_link: '● ◆ ∅', pair: '● ◆ ●',
  lock_only: `<svg viewBox="0 0 58 26" width="128" height="58"><g transform="translate(11 13) scale(2)">${mark('passed')}</g><path d="M22 13h14m-5-5 5 5-5 5" fill="none" stroke="#38291F" stroke-width="1.5"/><g transform="translate(47 13) scale(2)">${mark('fail')}</g></svg>`,
}

export const f = (s: string | undefined, ...v: (string | number)[]) => v.reduce<string>((t, x) => t.replace(/\{\w+\}/, String(x)), s ?? '')

export const memo = (el: Element, key: string, html: () => string) => {
  const e = el as HTMLElement
  if (e.dataset.k !== key) {
    e.dataset.k = key
    e.innerHTML = html()
  }
}

const glyph = (v: string) => (/^pass/.test(v) ? '✓' : /^fail/.test(v) ? '✗' : v === '-' ? '·' : v === 'missing' ? '∅' : '◆●■▲▼◐◑★'[hash(v) % 8]!)

export const foot = ({ rule, values }: Slim) =>
  rule === 'odd_revision' ? `${values[0]} ${values[0] === values[1] ? '=' : '≠'} ${values[1]}` : values.map(glyph).join(' ')

export const describe = (m: Slim, l: Scene['l']) => {
  const c = m.context?.criteria ?? 0
  return `${m.values.join(', ')}; ${f(l.eyes, c <= 3 ? 1 : c === 4 ? 2 : 3)}`
}

const symbol = (name: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#rg-i-${name}"/></svg>`
const figure = (s: Scene, i: number) => monster(s.monsters[i]!, skinOf(s.room.id, i))
const numbered = (s: Scene, i: number) => `<div class="ftg-col" data-suspect="${i}">${figure(s, i)}<b aria-hidden="true">${i + 1}</b>`

const clue = (b: Binding, m: Slim, l: Scene['l']) => {
  const v = clueOf(b.field, m.context!)
  const on = b.field === 'job' ? v === 'success' : Number(v) > 0
  const n = b.field === 'locks' || b.field === 'share' ? v : ''
  const say = b.field === 'job' ? (on ? l.lit : l.smoking) : b.field === 'share' ? f(l.ringOf, v ?? 0) : b.field === 'locks' ? String(v) : on ? l.yes : l.no
  const name = l[b.station]!
  return { name, say, svg: (size: string) => `<svg class="${size}" viewBox="0 0 24 24" opacity="${on || b.field === 'share' ? 1 : 0.2}"><use href="#rg-i-${b.field === 'job' && !on ? 'smoke' : ICON[b.station]}"/>${n === '' ? '' : `<text x="23" y="23" text-anchor="end">${n}</text>`}</svg>` }
}

export const panel = (s: Scene, k: number, mon = -1) => {
  const st = s.lay.items[k]
  if ((!st || !s.read.includes(st.code)) && mon >= 0) return `<div class="ftg-sheet" role="group" aria-label="${esc(describe(s.monsters[mon]!, s.l))}">${numbered(s, mon)}</div></div>`
  if (!st || !s.read.includes(st.code)) return `<div class="ftg-idle" role="img" aria-label="${s.l.idle}">${symbol('unknown')}${symbol('unknown')}</div>`
  if (st.field === 'legend') {
    const r = s.room.relation!
    return `<div class="ftg-sheet" role="img" aria-label="${s.l[`legend_${r}`]}"><div class="ftg-legend" aria-hidden="true">${LEGEND[r]}</div></div>`
  }
  const cs = s.monsters.map((m) => clue(st, m, s.l))
  return `<div class="ftg-sheet ftg-comparison" role="group" aria-label="${f(s.l.reading, cs[0]!.name, cs.map((c, i) => `${f(s.l.pick, i + 1)} ${c.say}`).join(', '))}"><div class="ftg-base">${symbol(hintIcon(st))}</div>${cs.map((c, i) => `${numbered(s, i)}${c.svg('ftg-clue')}</div>`).join('')}</div>`
}

export const briefing = (s: Pick<Scene, 'room' | 'monsters' | 'lay' | 'read' | 'l'>) => {
  const relation = s.room.relation
  const stage = s.monsters[0] ? BINDINGS.filter((b) => s.room.stage.includes(b.field)).map((b) => clue(b, s.monsters[0]!, s.l)) : []
  const budget = hintBudget(s.room)
  const marks = s.lay.items.map((h) => {
    const read = s.read.includes(h.code)
    const label = f(read ? s.l.hintRead : s.l.hintUnread, s.l[h.field === 'legend' ? 'legendName' : h.station]!)
    return `<span role="img" aria-label="${esc(label)}"${read ? ' data-read' : ''}>${symbol(hintIcon(h))}</span>`
  })
  return `<span class="ftg-brief-relation" role="img" aria-label="${relation ? s.l[relation] : s.l.brief}">${relation ? icon(relation) : symbol('seal')}</span>` +
    `<span class="ftg-brief-stage">${stage.map((c) => `<span role="img" aria-label="${c.name}: ${c.say}">${c.svg('ftg-clue')}</span>`).join('')}</span>` +
    `<span class="ftg-brief-clues" role="group" aria-label="${f(s.l.remaining, budget - s.read.length, budget)}">${marks.join('')}</span>`
}

export const trail = (s: Scene) => [...s.lay.departed].map((i) =>
  `<button data-walk="t${i}" aria-label="${esc(f(s.l.trail, i + 1, describe(s.monsters[i]!, s.l)))}"${s.pick >= 0 ? ' disabled' : ''}>${figure(s, i)}<span aria-hidden="true">${symbol('trail')}<b>${i + 1}</b></span></button>`).join('')

export const result = (s: Scene) => {
  const m = s.monsters[s.pick]!
  const mark = s.room.certain ? `<svg viewBox="0 0 24 24" role="img" aria-label="${s.hit ? s.l.hit : s.l.miss}">${GEM} fill="${s.hit ? '#E8C26A' : '#CFC6AF'}"/><path d="${s.hit ? 'M8,12 L11,15 L16,9' : 'M9,9 L15,15 M15,9 L9,15'}" stroke="#2B2620" stroke-width="2" fill="none"/></svg><b>+${s.gain}</b>` : ''
  return `<div class="ftg-done">${mark}<span class="ftg-sha">${esc(foot(m))}</span><span role="img" aria-label="${s.l[itemOf(m)]}">${icon(itemOf(m))}</span></div>`
}

export const branch = (s: Scene) => {
  const end = 30 + 24 * s.world.key
  return `<svg viewBox="0 0 ${end + 24} 44" role="img" aria-label="${f(s.l.branch, s.accused.size, s.world.key)}"><path d="M30,26 H${end}" stroke="#2B2620" stroke-width="2"/>${Array.from({ length: s.world.key }, (_, k) => `<circle cx="${30 + 24 * k}" cy="26" r="6" fill="${k < s.accused.size ? '#2B2620' : '#F6EFDD'}" stroke="#2B2620" stroke-width="2"${k < s.accused.size ? '' : ' stroke-dasharray="2 2"'}/>`).join('')}<rect x="${end - 6}" y="20" width="12" height="12" fill="#E8C26A" stroke="#2B2620" stroke-width="2" transform="rotate(45 ${end} 26)"/></svg>`
}

const U = 10
const SPAN = 29

export const map = (s: Scene) => {
  const all = new Map(rooms(s.world).map((r) => [r.id, r]))
  const ids = [...all.keys()]
  const seen = (id: string) => s.visited.has(id)
  const ok = (d: Scene['world']['doors'][number]) => d.kind === 'open' || s.found.has(`${d.a}>${d.b}`)
  const links = s.world.doors.filter((d) => ok(d) && (seen(d.a) || seen(d.b)))
  const known = new Set([...s.visited, ...links.flatMap((d) => [d.a, d.b])])
  const cells = [...known].map((id) => all.get(id)!)
  const ys = [...all.values()].map((r) => r.cell[1])
  const c = (r: { cell: number[] }) => [r.cell[0]! * U + U / 2, r.cell[1]! * U + U / 2] as const
  const box = [(s.room.cell[0] - (SPAN >> 1)) * U, Math.min(...ys) * U, SPAN * U, (Math.max(...ys) - Math.min(...ys) + 1) * U]
  const open = s.accused.size >= s.world.key
  return `<svg viewBox="${box.join(' ')}" preserveAspectRatio="xMidYMid slice" role="group" aria-label="${f(s.l.map, s.visited.size)}"><defs>${[...new Set(cells.filter((r) => seen(r.id)).map((r) => look(r).type))].map((t) => `<image id="ftg-w-${t}" href="${art(`painted-wall-${t}`)}" width="7" height="7" preserveAspectRatio="xMidYMid slice"/>`).join('')}</defs>${links.map((d) => { const [x1, y1] = c(all.get(d.a)!); const [x2, y2] = c(all.get(d.b)!); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${d.kind === 'hidden' ? '#C9962B' : '#2B2620'}" stroke-width="${d.kind === 'hidden' ? 1.4 : 1.2}"${d.kind === 'hidden' ? ' stroke-dasharray="2 1.2"' : ''}/>` }).join('')}${cells.map((r) => {
    const [x, y] = c(r)
    const mark = r.id === s.world.gate
      ? `<rect x="${x - 3.2}" y="${y - 3.2}" width="6.4" height="6.4" fill="${open ? '#E8C26A' : '#CDB98F'}" stroke="#2B2620" stroke-width="0.8" transform="rotate(45 ${x} ${y})"/>${open ? '' : `<use href="#rg-i-lock" x="${x - 2.5}" y="${y - 2.6}" width="5" height="5"/>`}`
      : seen(r.id)
        ? `<rect x="${x - 4.5}" y="${y - 4.5}" width="9" height="9" rx="1" fill="${r.relation ? TINT[r.relation] : '#F4EEDD'}" stroke="${r.certain ? '#C9962B' : '#2B2620'}" stroke-width="${r.certain ? 1.2 : 0.7}"/><use href="#ftg-w-${look(r).type}" x="${x - 3.5}" y="${y - 3.5}"/>${s.accused.has(r.id) ? `<use href="#rg-i-seal" x="${x + 1}" y="${y - 5.5}" width="4.5" height="4.5"/>` : ''}`
        : `<rect x="${x - 4}" y="${y - 4}" width="8" height="8" rx="1" fill="#F6EFDD" stroke="#2B2620" stroke-width="0.6" stroke-dasharray="1.5 1.2"/><text x="${x}" y="${y + 1.8}" text-anchor="middle">?</text>`
    const here = r.id === s.room.id ? `<circle class="ftg-here" cx="${x}" cy="${y}" r="5.6" fill="none" stroke="#127C80" stroke-width="0.9"/><image href="${art('painted-hero')}" x="${x - 2}" y="${y - 4.2}" width="4" height="8.3"/>` : ''
    return seen(r.id) && r.id !== s.room.id ? `<a href="#" data-cell data-go="${r.id}" aria-label="${f(s.l.room, ids.indexOf(r.id) + 1)}">${mark}</a>` : `<g data-cell>${mark}${here}</g>`
  }).join('')}${s.world.wings.flatMap((w) => w.suites).filter((u) => u.prs.length && u.rooms.every((r) => s.accused.has(r.id))).map((u) => {
    const [x, y] = c(u.rooms[0]!)
    return `<g data-flag="${u.id}"><path d="M${x - 5.5},${y + 4.5}V${y - 8}" stroke="#2B2620" stroke-width="0.8"/><path d="M${x - 5.5},${y - 8}l7,2.5l-7,2.5Z" fill="#A8326E" stroke="#2B2620" stroke-width="0.4"/></g>`
  }).join('')}</svg>`
}
