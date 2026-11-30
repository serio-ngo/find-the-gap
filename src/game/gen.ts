import type { Row } from './levels/observations.ts'

export const hash = (s: string) => {
  let n = 2166136261
  for (const c of s) n = Math.imul(n ^ c.codePointAt(0)!, 16777619)
  return n >>> 0
}

export const digits = (v: string) => [...(v.length > 7 ? hash(v).toString(16) : v).padEnd(7, '0').slice(0, 7)].map((c) => {
  const d = parseInt(c, 16)
  return Number.isNaN(d) ? c.codePointAt(0)! % 16 : d
})

export const druse = (v: string) => {
  const d = digits(v)
  return { count: 2 + (d[0]! % 3), tint: d[6]! % 4, length: (j: number) => 9 + d[j + 1]! }
}

const INK = '#38291F'
export const MONSTER_MATERIALS = ['monster-sandstone', 'monster-slate', 'monster-brass'] as const
const MATERIAL_COLORS = ['#C59B6C', '#818B87', '#B5824B']

export const monsterDefs = (resolve: (name: string) => string) => MONSTER_MATERIALS.map((name) =>
  `<pattern id="rg-${name}" x="-32" y="-31" width="64" height="63" patternUnits="userSpaceOnUse" viewBox="0 0 64 63"><image href="${resolve(name)}" width="64" height="63" preserveAspectRatio="xMidYMid slice"/></pattern>`
).join('') +
  '<linearGradient id="rg-monster-light" x2="0.7" y2="1"><stop stop-color="#FFF2CF" stop-opacity=".54"/><stop offset=".48" stop-color="#FFF2CF" stop-opacity="0"/><stop offset="1" stop-color="#392518" stop-opacity=".45"/></linearGradient>'

const TINTS = [['#5FC3C0', '#127C80'], ['#B7A0F0', '#6F58B8'], ['#C6E87A', '#84A640'], ['#F08FB0', '#B4567A']]
const HORNS: Record<number, number[][]> = {
  2: [[-7, -21, -18], [-15, -17, -42]],
  3: [[-7, -22, -12], [-13, -20, -32], [-19, -15, -52]],
  4: [[-7, -22, -8], [-12, -21, -24], [-17, -18, -40], [-22, -15, -56]],
}
const CRYSTALS = [
  ['M-3.5,0 -3.5,-14 0,-20 3.5,-14 3.5,0Z', 'M0,0 0,-20 3.5,-14 3.5,0Z'],
  ['M-4,0 -4,-10 -2,-15 0,-20 4,-13 3,-5 2,0Z', 'M-1,0 0,-20 4,-13 3,-5 2,0Z'],
  ['M-4.5,0 -4.5,-16 -2,-20 2,-20 4.5,-16 4.5,0Z', 'M0,0 0,-17 2,-20 4.5,-16 4.5,0Z'],
  ['M-3.5,0 -5,-12 -3,-17 1,-20 5,-15 5,-11 3.5,0Z', 'M1,0 -1,-13 1,-20 5,-15 5,-11 3.5,0Z'],
] as const
const SHELLS = [
  ['tablet', 'M-26,-11 L-19,-22 C-7,-27 7,-27 19,-22 L26,-11 26,14 C25,19 23,22 19,24 L12,27 -10,27 -20,24 C-24,22 -26,19 -26,14Z', 27],
  ['geode', 'M-27,-3 -22,-17 -10,-25 7,-26 21,-19 28,-5 26,13 19,22 7,27 -10,26 -23,20 -28,8Z', 26],
  ['cairn', 'M-30,9 C-29,2 -26,-3 -22,-8 L-16,-19 C-14,-22 -10,-24 -6,-24 L9,-24 C14,-22 16,-21 19,-17 L25,-7 C28,-2 30,5 30,12 L25,21 15,26 -14,26 -25,22Z', 26],
  ['coffer', 'M-26,-16 -19,-23 17,-23 25,-17 28,-3 28,17 20,25 -20,25 -28,17 -28,-3Z', 25],
  ['keystone', 'M-30,-10 -21,-22 -10,-25 10,-25 21,-22 30,-10 27,8 21,23 13,28 -13,28 -21,23 -27,8Z', 28],
] as const
const EYE = (x: number, y: number, rx: number, ry: number, r: number, w: number) =>
  `<ellipse cx="${x}" cy="${y}" rx="${+(rx * 1.3).toFixed(1)}" ry="${+(ry * 1.3).toFixed(1)}" fill="#FFF5D9" stroke="${INK}" stroke-width="${w}"/><circle cx="${x}" cy="${y + 0.6}" r="${+(r * 1.3).toFixed(1)}" fill="#195E60"/><circle cx="${x - 0.8}" cy="${y - 0.5}" r="1.1" fill="#FFFDF5"/>`
const EYES = [
  [[0, -5, 8, 7, 3.6, 2]],
  [[-8, -5, 6, 5.4, 2.8, 1.9], [8, -5, 6, 5.4, 2.8, 1.9]],
  [[-11, -4, 5, 4.6, 2.3, 1.8], [0, -8, 5, 4.6, 2.3, 1.8], [11, -4, 5, 4.6, 2.3, 1.8]],
]

const crystals = (v: string) => {
  const { count, tint, length } = druse(v)
  const [lit, shade] = TINTS[tint]!
  const [outline, facet] = CRYSTALS[tint]!
  return HORNS[count]!.map(([x, y, a], j) => {
    return `<g transform="translate(${x},${y}) rotate(${a}) scale(${length(j) / 20})"><path d="${outline}" fill="${lit}"/><path d="${facet}" fill="${shade}"/><path d="${outline}" fill="none" stroke="${INK}" stroke-width="1.25" stroke-linejoin="round"/></g>`
  }).join('')
}

const mark = (v: string) => {
  if (v === '-') return `<circle r="1" fill="${INK}" opacity="0.5"/>`
  if (/^pass/.test(v)) return `<circle r="3" fill="#127C80" stroke="${INK}"/>`
  if (/^fail/.test(v)) return `<circle r="3" fill="#B4567A" stroke="${INK}"/><path d="M-1.4,-1.4 l2.8,2.8 m0,-2.8 l-2.8,2.8" stroke="#FFFDF5" stroke-width="1"/>`
  if (v === 'missing') return `<circle r="3" fill="none" stroke="${INK}" stroke-dasharray="1.5 1.5"/>`
  const h = hash(v)
  const n = 3 + (h % 4)
  const pts = Array.from({ length: n }, (_, i) => { const a = ((h >>> 3) % 8) * 0.4 + (i * 2 * Math.PI) / n; return `${(3.6 * Math.cos(a)).toFixed(1)},${(3.6 * Math.sin(a)).toFixed(1)}` })
  return `<polygon points="${pts.join(' ')}" fill="${TINTS[(h >>> 6) % 4]![1]}" stroke="${INK}"/>`
}

export const monster = ({ rule, values, context }: Pick<Row, 'rule' | 'values' | 'context'>) => {
  const odd = rule === 'odd_revision'
  const seed = hash(`${rule}:${values.join(',')}`)
  const [family, shell, bottom] = SHELLS[seed % SHELLS.length]!
  const material = (seed >>> 8) % MONSTER_MATERIALS.length
  const c = context?.criteria ?? 0
  const eyes = EYES[c <= 3 ? 0 : c === 4 ? 1 : 2]!.map((e) => EYE(...(e as [number, number, number, number, number, number]))).join('')
  const segments = odd ? '' : values.map((v, i) => `<g transform="translate(${(i - (values.length - 1) / 2) * 8},19.5)">${mark(v)}</g>`).join('')
  const plate = values.length * 4 + 2
  return `<svg viewBox="-46 -48 92 82" aria-hidden="true"><path d="${shell}" fill="#67442C" opacity=".25" transform="translate(2,3)"/>` +
    `<g fill="#74543D" stroke="${INK}" stroke-width="1.5"><ellipse cx="-12" cy="${bottom}" rx="7" ry="4.5"/><ellipse cx="12" cy="${bottom}" rx="7" ry="4.5"/></g>` +
    `<g data-shell="${family}"><path d="${shell}" fill="${MATERIAL_COLORS[material]}" stroke="${INK}" stroke-width="1.9" stroke-linejoin="round"/><g data-material="${MONSTER_MATERIALS[material]}"><path d="${shell}" fill="url(#rg-${MONSTER_MATERIALS[material]})" opacity=".74"/><path d="${shell}" fill="url(#rg-monster-light)"/></g>` +
    `<path d="${shell}" transform="scale(.88)" fill="none" stroke="#FFF0C5" opacity=".6" stroke-width="1.4" stroke-linejoin="round"/>` +
    `<path d="M-20,9 l3,1 m-2,-6 2,1 M20,9 l-3,1 m2,-6 -2,1" fill="none" stroke="${INK}" opacity=".45" stroke-linecap="round"/></g>` +
    (odd ? `<g data-revision="reported">${crystals(values[0]!)}</g><g data-revision="tested" transform="scale(-1,1)">${crystals(values[1]!)}</g>` : '') +
    `<g data-eyes>${eyes}</g>` +
    (odd ? `<path d="M0,-21 v4 M0,13 v8" fill="none" stroke="${INK}" stroke-opacity=".52" stroke-width="1.1"/>` :
      `<g data-values><path d="M-${plate},15 H${plate} l2,2.5 v4 l-2,2.5 H-${plate} l-2,-2.5 v-4 Z" fill="#EDD2A1" stroke="${INK}" stroke-width="1.2"/><path d="M-${plate},16.5 H${plate}" stroke="#FFF2D0" opacity=".9"/>${segments}</g>`) +
    '</svg>'
}
