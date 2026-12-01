import { hit, rowMap, rooms, score, scoreOf } from './engine.ts'
import type { AiRun } from './engine.ts'
import stored from './eval/ai-run.json'
import { decks } from './levels/index.ts'
import { revealHint } from './levels/observations.ts'
import type { Row, World } from './levels/observations.ts'
import { advance, encounter } from './encounter.ts'
import type { Encounter } from './encounter.ts'
import { askBoard, boardRequest, newReceipt, resultRequest, sendResult, visitRow } from './net.ts'
import type { Board, VisitRecord } from './net.ts'
import { aimTracker } from './aim.ts'
import { bindInput } from './input.ts'
import { load, save } from './stats.ts'
import { showResult } from './debrief.ts'
import { art, ICONS, itemOf, keep } from './items.ts'
import type { Item } from './items.ts'
import { MONSTER_MATERIALS, monsterDefs } from './gen.ts'
import { esc } from './chart.ts'
import { f } from './cards.ts'
import { ART, entry, layout, paint, passable, path, reach, step } from './view.ts'
import type { Scene, Spot } from './view.ts'
import type { Text } from './debrief.ts'

type Rec = VisitRecord & { t0: number; aimed: number; hit: boolean; gain: number; aim: ReturnType<typeof aimTracker>; encounter: Encounter }

const root = document.querySelector<HTMLElement>('.ftg')!
const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!
const json = <T>(s: string) => JSON.parse($(s).textContent!) as T
const text = JSON.parse(root.dataset.strings!) as Text
const { l } = text
const world = json<World>('.ftg-world')
const rows = rowMap(json<Row[]>('.ftg-rows'))
const all = rooms(world)
const byId = new Map(all.map((r) => [r.id, r]))
const level = Number(root.dataset.level)
const edition = root.dataset.edition!
const api = root.dataset.api
const ai = (stored as AiRun).picks
const hasNext = decks.observations.levels.some((x) => x.id === level + 1)

const pauseEl = $('.ftg-pause')
const briefingEl = $('.ftg-brief')
const briefingBtn = $<HTMLButtonElement>('.ftg-brief-toggle')
const live = $('.ftg-sr')
const calmBtn = $('.ftg-calm')
const studyBtn = $('.ftg-study')
const boardEl = $<HTMLFormElement>('.ftg-board')
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const surfaces = ['ui-paper', 'ui-backdrop', 'ui-rim', 'ui-brass', 'ui-map']
const materials = root.querySelector('#ftg-monster-art')!
const dress = () => {
  root.querySelectorAll<HTMLElement>('[data-art]').forEach((e) => (e.style.backgroundImage = `url(${art(e.dataset.art!)})`))
  surfaces.forEach((name) => root.style.setProperty(`--${name}`, `url(${art(name)})`))
  materials.innerHTML = monsterDefs(art)
}
dress()
Promise.all([...ART, ...Object.values(ICONS), ...surfaces, ...MONSTER_MATERIALS, 'git-hero-portrait', 'git-hero-intro'].map((n) => keep(n).catch(() => {}))).then(dress)

let room = byId.get(world.start)!
let lay = layout(world, room, rows)
let at: Spot = entry(lay)
let found = new Set<string>()
let accused = new Set<string>()
let visited = new Set<string>()
let dug = new Set<string>()
let recs = new Map<string, Rec>()
let order: Rec[] = []
let bag = new Map<Item, number>()
let lost = 0
let pausedAt = 0
let toggled = false
let first = false
let receipt = newReceipt()
let kept = ''
let sending = ''
let walkId = 0

const clock = () => (root.dataset.phase === 'paused' ? pausedAt : performance.now()) - lost
const rec = () => recs.get(room.id)

const scene = (): Scene => {
  const r = rec()
  return {
    world, room, lay, monsters: room.monsters.map((id) => rows.get(id)!), at, read: r?.stations ?? [], pick: r?.pick ?? -1,
    aimed: r?.aimed ?? -1, hit: r?.hit ?? false, gain: r?.gain ?? 0, score: score(world, rows, order), waiting: r?.encounter.waiting ?? -1, found, accused, visited, dug, bag, l,
  }
}

const phase = (p: string) => (root.dataset.phase = p)

const cancelWalk = () => {
  walkId++
  delete root.dataset.walking
}

const setBriefing = (open: boolean) => {
  briefingEl.hidden = !open
  briefingBtn.setAttribute('aria-expanded', String(open))
}

const setCalm = (b: boolean) => {
  calmBtn.setAttribute('aria-pressed', String(b))
  if (b) root.dataset.calm = ''
  else delete root.dataset.calm
}

const setPause = (p: boolean) => {
  if (root.dataset.phase !== (p ? 'play' : 'paused')) return
  cancelWalk()
  if (p) pausedAt = performance.now()
  else lost += performance.now() - pausedAt
  phase(p ? 'paused' : 'play')
  pauseEl.hidden = !p
  const focus = p ? $('.ftg-resume') : root
  focus.focus({ preventScroll: true })
}

const fin = (r: Rec) => {
  r.aim.lock(-1, clock(), false)
  Object.assign(r, r.aim.read(all[r.room]!.monsters.map((_, i) => i)))
}

const arrive = (turn = false, reveal = true) => {
  const r = rec()
  const before = reach(lay, at)
  before.hidden.forEach((d) => found.add(d.id))
  if (reveal && lay.spots.some((p) => p.x === at.x && p.y === at.y)) dug.add(`${room.id}|${at.x},${at.y}`)
  const k = reveal ? lay.items[before.station]?.code ?? -1 : -1
  const heard = !!r && r.pick < 0 && revealHint(room, r.stations, k)
  let motionEvent = ''
  if (r && r.pick < 0) {
    const waiting = r.encounter.waiting
    const count = lay.departed.size
    if (turn || heard) advance(r.encounter, at, heard)
    if (lay.departed.size > count) motionEvent = f(l.departed, waiting + 1)
    else if (waiting !== r.encounter.waiting && r.encounter.waiting >= 0) motionEvent = f(l.waiting, r.encounter.waiting + 1)
    const near = reach(lay, at)
    const i = near.monsters.includes(r.aimed) ? r.aimed : (near.monsters[0] ?? -1)
    if (i !== r.aimed) {
      r.aimed = i
      r.aim.lock(i, clock(), true)
    }
  }
  paint(root, scene())
  if (!root.contains(document.activeElement)) root.focus({ preventScroll: true })
  if (heard || motionEvent) live.textContent = [
    ...(heard ? [root.querySelector('.ftg-sheet')?.getAttribute('aria-label'), briefingBtn.getAttribute('aria-label')] : []),
    motionEvent,
  ].filter(Boolean).join('. ')
}

const go = (to: string) => {
  const from = room.id
  const left = rec()
  if (left && left.pick < 0 && left.aimed >= 0) {
    left.aimed = -1
    left.aim.lock(-1, clock(), true)
  }
  room = byId.get(to)!
  if (to === world.gate) return end()
  const previous = rec()
  lay = previous?.encounter.layout ?? layout(world, room, rows)
  at = entry(lay, from === to ? undefined : from)
  const firstEntry = !visited.has(to)
  visited.add(to)
  if (room.monsters.length && !previous) {
    const r: Rec = { room: all.indexOf(room), route: order.length, pick: -1, ms: 0, switches: 0, first, doors: found.size, stations: [], dwell: [], departed: 0, t0: clock(), aimed: -1, hit: false, gain: 0, aim: aimTracker(), encounter: encounter(lay, room.id, receipt % 2 ** 32) }
    recs.set(to, r)
    order.push(r)
  }
  arrive(false, false)
  briefingBtn.hidden = !room.monsters.length
  setBriefing(firstEntry && !!room.monsters.length)
}

const waitingAt = (p: Spot) => {
  const waiting = lay.monsters[rec()?.encounter.waiting ?? -1]
  return waiting?.x === p.x && waiting.y === p.y
}

const move = (dx: number, dy: number, reveal = true) => {
  const r = step(lay, at, dx, dy)
  if (!('to' in r)) {
    const moved = r !== at
    const turn = moved || waitingAt({ x: at.x + dx, y: at.y + dy })
    at = r
    return arrive(turn, reveal && moved)
  }
  if (passable(r, { found, accused, room, world })) go(r.to)
}

const walk = async (kind: string, i: number) => {
  cancelWalk()
  if (kind === 't') return stamp(i)
  if (kind === 'm' && reach(lay, at).monsters.includes(i)) return stamp(i)
  const active = walkId
  const from = room
  const door = kind === 'd' ? lay.doors[i] : undefined
  const goal = (p: Spot) => (kind === 'm' ? reach(lay, p).monsters.includes(i) : kind === 'h' && p.x === lay.spots[i]!.x && p.y === lay.spots[i]!.y)
  root.dataset.walking = ''
  try {
    for (let k = 0; k < lay.w * lay.h && active === walkId && room === from; k++) {
      const before = rec()?.encounter.waiting ?? -1
      const plan = door && waitingAt(entry(lay, door.to, true)) ? { ...lay, departed: new Set([...lay.departed, before]) } : lay
      const m = path(plan, at, goal, door)
      if (!m?.length) {
        if (kind === 'h' && m) arrive()
        return
      }
      const [dx, dy] = m[0]!
      move(dx, dy, kind === 'h' && m.length === 1)
      const waiting = rec()?.encounter.waiting ?? -1
      if (m.length === 1 && (kind === 'h' || door)) return
      if (waiting >= 0 && waiting !== before) await new Promise((resume) => setTimeout(resume, 320))
    }
  } finally {
    if (active === walkId) delete root.dataset.walking
  }
}

const travel = (id: string) => {
  if (!visited.has(id) || id === room.id) return
  cancelWalk()
  go(id)
}

const stamp = (i: number) => {
  cancelWalk()
  const r = rec()
  if (!r || r.pick >= 0) return
  const close = reach(lay, at).monsters
  const k = i < 0 ? (close.includes(r.aimed) ? r.aimed : (close[0] ?? -1)) : i
  if (!close.includes(k) && !lay.departed.has(k)) return
  r.pick = k
  r.departed = [...lay.departed].reduce((mask, i) => mask | 1 << i, 0)
  lay.resolved = true
  r.ms = clock() - r.t0
  fin(r)
  accused.add(room.id)
  r.hit = hit(rows, room, k)
  r.gain = room.certain ? scoreOf(r.hit, r.ms) : 0
  const item = itemOf(rows.get(room.monsters[k]!)!)
  bag.set(item, (bag.get(item) ?? 0) + 1)
  paint(root, scene())
  root.focus({ preventScroll: true })
  live.textContent = [room.certain ? (r.hit ? l.hit : l.miss) : '', f(l.dropped, l[item])].filter(Boolean).join('. ')
}

const start = () => {
  cancelWalk()
  contribute()
  found = new Set()
  accused = new Set()
  visited = new Set()
  dug = new Set()
  recs = new Map()
  order = []
  bag = new Map()
  receipt = newReceipt()
  kept = sending = ''
  lost = 0
  first = !load('observations', level, undefined, edition)?.plays
  room = byId.get(world.start)!
  delete root.dataset.room
  $('.ftg-end').hidden = true
  $('.ftg-start').hidden = true
  phase('play')
  root.focus({ preventScroll: true })
  go(world.start)
}

const study = () => { try { return localStorage.getItem('ftg:study') === '1' } catch { return false } }
const rowsOut = () => order.map(visitRow)
const contribute = () => {
  const visits = rowsOut()
  const key = JSON.stringify(visits)
  if (!api || !visits.length || !study() || key === kept || key === sending) return
  sending = key
  const mine = receipt
  sendResult(api, resultRequest(visits, edition, mine)).then((ok) => {
    if (mine !== receipt) return
    if (ok) kept = key
    if (sending === key) sending = ''
  })
}

const showBoard = (b: Board, name: string) => {
  const mine = b.top.findIndex(([who, s]) => who === name && s === b.score)
  const row = ([who, s]: [string, number], me: boolean, k?: number) => `<li${k ? ` value="${k}"` : ''}${me ? ' class="ftg-mine"' : ''}><span>${esc(who)}</span> <output>${s}</output></li>`
  $('.ftg-top').innerHTML = b.top.map((x, i) => row(x, i === mine)).join('') + (mine < 0 ? row([name, b.score], true, b.n - b.below) : '')
  const better = l.better!.replace('{p}', String(Math.round((100 * b.below) / b.n)))
  $('.ftg-norm').ariaLabel += `. ${better}`
  live.textContent = better
  $('.ftg-top').focus()
}

const end = () => {
  order.filter((r) => r.pick < 0).forEach((r) => {
    r.ms = clock() - r.t0
    fin(r)
  })
  phase('end')
  setBriefing(false)
  briefingBtn.hidden = true
  $('.ftg-end').hidden = false
  save('observations', level, score(world, rows, order), { mode: 'world', picks: order.map((r) => r.pick), edition })
  showResult(root, world, rows, order, ai, text, hasNext)
  boardEl.hidden = !api
  boardEl.querySelectorAll('input, button').forEach((e) => ((e as HTMLInputElement).disabled = false))
  $('.ftg-top').replaceChildren()
  contribute()
  $('.ftg-end').focus()
}

setCalm(motion.matches)
motion.onchange = (e) => !toggled && setCalm(e.matches)
phase('start')
root.tabIndex = -1
bindInput(root, { pause: () => setPause(root.dataset.phase === 'play'), move: (dx, dy) => { cancelWalk(); move(dx, dy) }, walk, stamp, travel })
$('.ftg-play').onclick = start
$('.ftg-again').onclick = start
briefingBtn.onclick = () => { if (root.dataset.phase === 'play') setBriefing(briefingEl.hidden === true) }
$('.ftg-brief-close').onclick = () => { setBriefing(false); briefingBtn.focus() }
briefingEl.onkeydown = (e) => {
  if (e.key !== 'Escape' || root.dataset.phase !== 'play') return
  e.stopPropagation()
  setBriefing(false)
  briefingBtn.focus()
}
calmBtn.onclick = () => (toggled = true) && setCalm(calmBtn.getAttribute('aria-pressed') !== 'true')
studyBtn.hidden = !api
studyBtn.setAttribute('aria-pressed', String(study()))
studyBtn.onclick = () => {
  const on = !study()
  try { localStorage.setItem('ftg:study', on ? '1' : '0') } catch {}
  studyBtn.setAttribute('aria-pressed', String(on))
  contribute()
}
boardEl.onsubmit = async (e) => {
  e.preventDefault()
  const name = (boardEl.elements.namedItem('nick') as HTMLInputElement).value.trim()
  if (!api || !name) return
  boardEl.querySelectorAll('input, button').forEach((x) => ((x as HTMLInputElement).disabled = true))
  const game = order
  const visits = rowsOut()
  const b = await askBoard(api, boardRequest(visits, edition, name, receipt))
  if (order !== game) return
  if (b) kept = JSON.stringify(visits)
  if (!b) {
    boardEl.querySelectorAll('input, button').forEach((x) => ((x as HTMLInputElement).disabled = false))
    live.textContent = ''
    setTimeout(() => (live.textContent = l.notSaved!), 50)
    return (boardEl.elements.namedItem('nick') as HTMLInputElement).focus()
  }
  showResult(root, world, rows, order, ai, text, hasNext)
  showBoard(b, name)
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return
  setPause(true)
  contribute()
})
addEventListener('pagehide', contribute)
