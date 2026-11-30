import { expect, test } from '@playwright/test'
import { Run, expectEnd, open, playButton, trunk } from './helpers.ts'

const [t1] = trunk

test('every button and link has an accessible name and the floor is hidden from screen readers', async ({ page }) => {
  await open(page)
  const named = async () => {
    const all = [...(await page.getByRole('button').all()), ...(await page.getByRole('link').all())]
    expect(all.length).toBeGreaterThan(0)
    for (const e of all) await expect(e).toHaveAccessibleName(/\S/)
  }
  await named()
  await playButton(page).click()
  await expect(page.locator('.ftg-floor')).toHaveAttribute('aria-hidden', 'true')
  await new Run(page).go(t1!.id)
  await named()
})

test('a keyboard-only player finishes the level with the arrow keys and the stamp', async ({ page }) => {
  await open(page)
  await playButton(page).click()
  await new Run(page, true).finish()
  await expectEnd(page)
})
