import { describe, expect, it } from 'vitest'
import { monster } from '../../src/game/gen.ts'
import { rows } from '../../src/game/levels/rows.ts'

const segments = (values: string[]) => (monster({ rule: 'pair', values, context: null }).match(/,19\.5\)">.*?<\/g>/g) ?? [])

describe('the monster carries the evidence', () => {
  it('draws one segment per item: equal names give equal glyphs, a status a rivet', () => {
    const [a, b, c] = segments(['same name', 'same name', 'other name'])
    expect(a).toBe(b)
    expect(a).not.toBe(c)
    expect(new Set(segments(['passed', 'failed', 'missing'])).size).toBe(3)
  })

  it('never reads the gap flag or the id, and draws every row', () => {
    for (const r of rows) {
      const svg = monster(r)
      expect(svg).toBe(monster({ rule: r.rule, values: r.values, context: r.context }))
      expect(svg.startsWith('<svg')).toBe(true)
    }
  })

})
