import { expect, test, type Page } from '@playwright/test'
import { path, step } from '../../src/game/view.ts'
import { Run, open, playButton, strings } from './helpers.ts'

for (const lang of ['pl', 'en'] as const) {
  test(`#36 AC2: the portrait briefing opens once and can be reopened (${lang})`, async ({ page }, info) => {
    await open(page, lang)
    await expect(page.locator('.ftg-intro')).toHaveText(strings.intro[lang])
    await playButton(page, lang).click()
    const r = new Run(page)
    const briefing = page.locator('.ftg-brief')
    const toggle = page.locator('.ftg-brief-toggle')
    await expect(briefing).toBeVisible()
    await expect(briefing.locator('.ftg-brief-portrait')).toHaveCSS('background-image', /url\(/)
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(briefing.locator('.ftg-brief-relation')).toHaveAccessibleName(strings.labels[lang].odd_revision)
    await info.attach('room-briefing', { body: await page.locator('.ftg').screenshot(), contentType: 'image/png' })
    await briefing.getByRole('button', { name: strings.labels[lang].closeBrief }).click()
    await expect(toggle).toBeFocused()
    await r.station(0)
    await expect(toggle.locator('.ftg-hint-count')).toHaveText('1')
    await toggle.focus()
    await page.keyboard.press('Enter')
    await expect(briefing.locator('[data-read]')).toHaveCount(1)
    const first = r.room.id
    await r.door(r.lay.doors.find((d) => !d.trunk && !d.hidden)!.to)
    await expect(briefing).toBeVisible()
    await r.door(first)
    await expect(briefing).toBeHidden()
    await expect(toggle.locator('.ftg-hint-count')).toHaveText('1')
    await toggle.click()
    await expect(briefing.locator('[data-read]')).toHaveCount(1)
  })
}

const fixedRoll = (page: Page) =>
  page.addInitScript(() => {
    localStorage.setItem('ftg:study', '1')
    const fill = crypto.getRandomValues.bind(crypto)
    crypto.getRandomValues = (a) => {
      if (a instanceof Uint32Array && a.length === 2) {
        a.set([0, 7])
        return a
      }
      return fill(a)
    }
  })

test('#36 AC4: creatures wait at the door and leave a pickable trail', async ({ page }, info) => {
  await fixedRoll(page)
  await page.route('**/api/game/result', (route) => route.fulfill({ status: 204 }))
  await open(page)
  await playButton(page).click()
  const r = new Run(page)
  await r.sync()
  const initial = r.lay.monsters.map((m) => ({ ...m }))
  const stage = page.locator('.ftg')
  const waiting = stage.locator('.ftg-mon[data-waiting]')
  await r.station(0)
  expect(r.lay.monsters).not.toEqual(initial)
  await expect(stage.locator('.ftg-comparison .ftg-col')).toHaveCount(initial.length)
  await r.station(0)
  await expect(stage.locator('.ftg-hint-count')).toHaveText('1')
  const departures: number[] = []
  for (let t = 0; t < 72 && departures.length < 2; t++) {
    const [queued] = await waiting.evaluateAll((elements) => elements.map((e) => e.getAttribute('data-mon')))
    const dirs = t % 2 ? [[-1, 0], [1, 0], [0, -1], [0, 1]] as const : [[1, 0], [-1, 0], [0, 1], [0, -1]] as const
    const d = dirs.find(([dx, dy]) => {
      const p = step(r.lay, r.at, dx, dy)
      return p !== r.at && !('to' in p)
    })!
    if (queued != null && !departures.length) await info.attach('at-the-door', { body: await stage.screenshot(), contentType: 'image/png' })
    await r.move(d)
    const newest = [...r.lay.departed].filter((i) => !departures.includes(i))
    if (newest.length) {
      expect(newest).toEqual([Number(queued)])
      departures.push(...newest)
    }
  }
  expect(departures).toHaveLength(2)
  await info.attach('creature-trails', { body: await stage.screenshot(), contentType: 'image/png' })
  const trail = page.locator(`[data-walk="t${departures[0]}"]`)
  await expect(trail.locator('[data-revision]')).toHaveCount(2)
  await trail.click()
  await expect(stage.locator(`[data-mon="${departures[0]}"]`)).toHaveAttribute('data-picked', '')
  const sent = page.waitForRequest((req) => req.url().endsWith('/api/game/result'))
  await page.evaluate(() => dispatchEvent(new Event('pagehide')))
  const visit = (await sent).postDataJSON().visits[0]
  expect([visit[2], visit[23]]).toEqual([departures[0], (1 << departures[0]!) | (1 << departures[1]!)])
})

test('a tap and arrow keys advance creature turns over the same walking route', async ({ page }) => {
  await fixedRoll(page)
  const enter = async () => {
    await open(page)
    await playButton(page).click()
    const r = new Run(page)
    await r.station(0)
    return r
  }
  const a = await enter()
  const route = path(a.lay, a.at, (p) => p.x === a.lay.items[1]!.x && p.y === a.lay.items[1]!.y)!
  expect(route.length).toBeGreaterThan(2)
  await a.station(1)
  const b = await enter()
  await b.walk((p) => p.x === b.lay.items[1]!.x && p.y === b.lay.items[1]!.y)
  expect(b.at).toEqual(a.at)
  expect(b.lay.monsters).toEqual(a.lay.monsters)
  expect([...b.lay.departed]).toEqual([...a.lay.departed])
})
