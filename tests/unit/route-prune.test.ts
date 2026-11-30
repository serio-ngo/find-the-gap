import { afterEach, expect, it, vi } from 'vitest'
import { CERTAIN, fakeEnv, resultBody, send, visits } from './route-env.ts'

const result = resultBody(visits(CERTAIN))
const on = (n: number) => vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2031, 0, n) })
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('a failed prune still stores the result and is retried by the next request', async () => {
  on(2)
  const { env, results, deleted, fail } = fakeEnv()
  fail.delete = true
  expect((await send('/api/game/result', result, env)).status).toBe(204)
  expect(results).toHaveLength(1)
  fail.delete = false
  await send('/api/game/result', result, env)
  expect(deleted).toHaveLength(3)
})
