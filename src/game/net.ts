import { MAX_MS } from './engine.ts'

export type VisitRecord = { room: number; route: number; pick: number; ms: number; switches: number; first: boolean; doors: number; stations: number[]; dwell: number[]; departed: number }
export type Board = { top: [string, number][]; n: number; below: number; score: number }

const post = (api: string, path: string, body: unknown, init: RequestInit) =>
  fetch(`${api}/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), ...init })

const ms = (x: number) => Math.min(MAX_MS, Math.max(0, Math.round(x)))
const pad = (xs: number[], n: number, fill: number) => Array.from({ length: n }, (_, i) => xs[i] ?? fill)

export const visitRow = (v: VisitRecord) => [
  v.room, v.route, v.pick, ms(v.ms), Math.min(99, v.switches), +v.first, v.doors, ...pad(v.stations, 12, -1), ...pad(v.dwell, 4, 0).map(ms), v.departed,
]

export const sendResult = (api: string, body: unknown) => post(api, 'result', body, { keepalive: true }).then((r) => r.ok, () => false)

export const newReceipt = () => {
  const [hi, lo] = crypto.getRandomValues(new Uint32Array(2))
  return (hi! % 0x1fffff) * 2 ** 32 + lo! + 2 ** 32
}

export const resultRequest = (visits: number[][], edition: string, receipt: number) => ({ v: 0, level: 1, visits, edition, receipt })

export const boardRequest = (visits: number[][], edition: string, name: string, receipt: number) => ({ ...resultRequest(visits, edition, receipt), name })

export const askBoard = async (api: string, body: unknown): Promise<Board | null> => {
  try {
    const r = await post(api, 'board', body, { signal: AbortSignal.timeout(5000) })
    const a = await r.json()
    return r.ok && Array.isArray(a?.top) && Number.isInteger(a.n) ? a : null
  } catch {
    return null
  }
}
