import { describe, expect, it } from 'vitest'
import { wilson } from '../../src/game/stats.ts'

describe('stats', () => {
  it('gives a 95% Wilson interval', () => {
    const [lo, hi] = wilson(6, 100)
    expect(lo).toBeCloseTo(0.0278, 3)
    expect(hi).toBeCloseTo(0.1247, 3)
  })
})
