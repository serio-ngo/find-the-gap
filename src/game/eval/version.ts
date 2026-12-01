import { canonical } from '../engine.ts'
import type { Row, World } from '../levels/observations.ts'

export const sha256 = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((x) => x.toString(16).padStart(2, '0')).join('')

export const LAYOUT = 7
export const ROOM_OWNED_EDITION = 'world:e0e5d8a2b604'
const editions = new Map<World, [Row[], Promise<string>]>()
export const edition = (w: World, rows: Row[]) => {
  if (editions.get(w)?.[0] !== rows) editions.set(w, [rows, sha256(canonical([LAYOUT, w, rows])).then((h) => `world:${h.slice(0, 12)}`)])
  return editions.get(w)![1]
}

export const EARLIER = { editions: ['world:567dffa147ea', 'world:d1d22c244834'], hidden: 3, rooms: ['sh0', 'sh1', 'sh2', 'sh3', 'sh4', 'gate', 't1', 't2', 't3', 't4', 's85.0', 's85.1', 's85.2', 's85.3', 's85.4', 's85.5', 's85.6', 's85.7', 's92.0', 's92.1', 's92.2', 's92.3', 's92.4', 's92.5', 's92.6', 's99.0', 's99.1', 's99.2', 's99.3', 's99.4', 's99.5', 's99.6', 's99.7', 's99.8', 's101.0', 's101.1', 's101.2', 's101.3', 's101.4', 's101.5', 's101.6', 's101.7', 's101.8', 's101.9', 's101.10', 's113.0', 's113.1', 's113.2', 's113.3', 's113.4', 's113.5', 's113.6', 's113.7', 's113.8', 's113.9', 's113.10', 's126.0', 's126.1', 's126.2', 's126.3', 's131.0', 'vault', 'lh1', 'l4.0', 'l4.1', 'l4.2', 'l4.3', 'l4.4', 'l4.5', 'l20.0', 'l20.1', 'l20.2', 'l20.3', 'l20.4', 'l20.5', 'l20.6'] }
export const roomOf = (version: string, at: number, ids: string[]) => (EARLIER.editions.includes(version) ? ids.indexOf(EARLIER.rooms[at] ?? '') : at)
