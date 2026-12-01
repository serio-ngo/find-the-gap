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
export const MONSTER_MATERIALS = ['monster-sandstone', 'monster-slate', 'monster-brass', 'monster-moss'] as const
const MATERIAL_COLORS = ['#C59B6C', '#818B87', '#B5824B', '#6E7447']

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
  ['gargoyle', 'M-40,-15 -30,-10 -24,-20 -16,-12 -10,-23 10,-23 16,-12 24,-20 30,-10 40,-15 33,3 30,14 19,9 14,25 -14,25 -19,9 -30,14 -33,3Z', 24],
  ['sentinel', 'M-34,12 -32,-9 -22,-18 -16,-14 -14,-23 14,-23 16,-14 22,-18 32,-9 34,12 24,23 16,20 14,27 -14,27 -16,20 -24,23Z', 26],
  ['automaton', 'M-36,4 -31,-9 -22,-10 -18,-21 18,-21 22,-10 31,-9 36,4 33,19 26,23 18,18 13,25 -13,25 -18,18 -26,23 -33,19Z', 24],
  ['moss-archivist', 'M-36,5 Q-40,-5 -28,-14 Q-28,-24 -14,-20 Q0,-31 10,-22 Q25,-26 27,-14 Q39,-11 36,6 L30,17 22,14 13,26 -13,26 -22,14 -30,17Z', 25],
] as const
const ACCENTS = [
  ['#72574A', 'M-32,-4l9,8m55,-8-9,8'],
  ['#C6B292', 'M-27,0h5m-6,5h5m44,-5h5m-4,5h5'],
  ['#B46E40', 'M-26,-5v10m52,-10v10'],
  ['#78905B', 'M-31,-2q5,-5 10,0m42,0q5,-5 10,0'],
] as const
type Skin = { shell: typeof SHELLS[number][0]; material: typeof MONSTER_MATERIALS[number]; accent: 0 | 1 | 2 | 3 }

export const skinOf = (room: string, index: number): Skin => {
  const seed = hash(room)
  return { shell: SHELLS[(seed + index) % SHELLS.length]![0], material: MONSTER_MATERIALS[((seed >>> 12) + index) % MONSTER_MATERIALS.length]!, accent: ((seed >>> 19) + index) % ACCENTS.length as Skin['accent'] }
}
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

export const mark = (v: string) => {
  if (v === '-') return `<circle r="1" fill="${INK}" opacity="0.5"/>`
  if (/^pass/.test(v)) return `<circle r="3" fill="#127C80" stroke="${INK}"/>`
  if (/^fail/.test(v)) return `<circle r="3" fill="#B4567A" stroke="${INK}"/><path d="M-1.4,-1.4 l2.8,2.8 m0,-2.8 l-2.8,2.8" stroke="#FFFDF5" stroke-width="1"/>`
  if (v === 'missing') return `<circle r="3" fill="none" stroke="${INK}" stroke-dasharray="1.5 1.5"/>`
  const h = hash(v)
  const n = 3 + (h % 4)
  const pts = Array.from({ length: n }, (_, i) => { const a = ((h >>> 3) % 8) * 0.4 + (i * 2 * Math.PI) / n; return `${(3.6 * Math.cos(a)).toFixed(1)},${(3.6 * Math.sin(a)).toFixed(1)}` })
  return `<polygon points="${pts.join(' ')}" fill="${TINTS[(h >>> 6) % 4]![1]}" stroke="${INK}"/>`
}

export const monster = ({ rule, values, context }: Pick<Row, 'rule' | 'values' | 'context'>, skin: Skin = skinOf('', 0)) => {
  const odd = rule === 'odd_revision'
  const [family, shell, bottom] = SHELLS.find(([name]) => name === skin.shell)!
  const material = MONSTER_MATERIALS.indexOf(skin.material)
  const [accent, inlay] = ACCENTS[skin.accent]
  const c = context?.criteria ?? 0
  const eyes = EYES[c <= 3 ? 0 : c === 4 ? 1 : 2]!.map((e) => EYE(...(e as [number, number, number, number, number, number]))).join('')
  const segments = odd ? '' : values.map((v, i) => `<g transform="translate(${(i - (values.length - 1) / 2) * 8},19.5)">${mark(v)}</g>`).join('')
  const plate = values.length * 4 + 2
  return `<svg viewBox="-46 -48 92 82" aria-hidden="true"><path d="${shell}" fill="#67442C" opacity=".25" transform="translate(2,3)"/>` +
    `<g fill="#74543D" stroke="${INK}" stroke-width="1.5"><ellipse cx="-12" cy="${bottom}" rx="7" ry="4.5"/><ellipse cx="12" cy="${bottom}" rx="7" ry="4.5"/></g>` +
    `<g data-shell="${family}"><path d="${shell}" fill="${MATERIAL_COLORS[material]}" stroke="${INK}" stroke-width="1.9" stroke-linejoin="round"/><g data-material="${MONSTER_MATERIALS[material]}"><path d="${shell}" fill="url(#rg-${MONSTER_MATERIALS[material]})" opacity=".74"/><path d="${shell}" fill="url(#rg-monster-light)"/></g>` +
    `<path d="${shell}" transform="scale(.88)" fill="none" stroke="#FFF0C5" opacity=".6" stroke-width="1.4" stroke-linejoin="round"/>` +
    `<path d="${inlay}" fill="none" stroke="${accent}" stroke-width="3" stroke-linecap="round" data-accent="${skin.accent}"/></g>` +
    (odd ? `<g data-revision="reported">${crystals(values[0]!)}</g><g data-revision="tested" transform="scale(-1,1)">${crystals(values[1]!)}</g>` : '') +
    `<g data-eyes>${eyes}</g>` +
    (odd ? `<path d="M0,-21 v4 M0,13 v8" fill="none" stroke="${INK}" stroke-opacity=".52" stroke-width="1.1"/>` :
      `<g data-values><path d="M-${plate},15 H${plate} l2,2.5 v4 l-2,2.5 H-${plate} l-2,-2.5 v-4 Z" fill="#EDD2A1" stroke="${INK}" stroke-width="1.2"/><path d="M-${plate},16.5 H${plate}" stroke="#FFF2D0" opacity=".9"/>${segments}</g>`) +
    '</svg>'
}
