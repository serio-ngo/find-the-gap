import { expect, test, type Page } from '@playwright/test'
import { step, type Spot } from '../../src/game/view.ts'
import { Run, open, playButton, strings, trunk } from './helpers.ts'

const l = strings.labels.en
const [t1] = trunk
const hero = (page: Page) => page.locator('.ftg-hero').getAttribute('style')

test('the hot spots and the D-pad walk the hero', async ({ page }) => {
  await open(page)
  await playButton(page).click()
  const r = new Run(page)
  await r.go(t1!.id)
  const root = page.locator('.ftg')
  const briefing = page.locator('.ftg-brief')
  await expect(briefing).toBeVisible()
  await expect(briefing.locator('[data-art="git-hero-portrait"]')).toHaveCSS('background-image', /url\(/)
  await page.locator('.ftg-brief-close').click()
  await page.locator('.ftg-brief-toggle').click()
  await page.locator('.ftg-brief-close').press('p')
  await expect(page.locator('.ftg-resume')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(briefing).toBeVisible()
  await page.locator('[data-walk="m2"]').dispatchEvent('click')
  await expect(page.locator('.ftg-mon').nth(2)).toHaveAttribute('data-near', '')
  await expect(page.locator('.ftg-st[data-read]')).toHaveCount(0)
  for (const [k, it] of r.lay.items.entries()) {
    await page.locator(`[data-walk="h${r.lay.spots.findIndex((p) => p.x === it.x && p.y === it.y)}"]`).dispatchEvent('click')
    await expect(page.locator('.ftg-st').nth(k)).toHaveAttribute('data-read', String(k))
  }
  const before = await hero(page)
  for (const [dir, dx, dy] of [[l.down, 0, 1], [l.up, 0, -1], [l.left, -1, 0], [l.right, 1, 0]] as const) {
    await r.sync()
    const pos: Spot = r.at
    const at = await hero(page)
    const to = step(r.lay, pos, dx, dy)
    await page.getByRole('button', { name: dir, exact: true }).click()
    if (!('to' in to) && (to.x !== pos.x || to.y !== pos.y)) await expect.poll(() => hero(page)).not.toBe(at)
  }
  expect(before).not.toBeNull()
  await expect(root).toHaveAttribute('data-phase', 'play')
})
