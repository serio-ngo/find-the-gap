import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { encounters, rowMap } from '../src/game/engine.ts'
import { monster, monsterDefs } from '../src/game/gen.ts'
import { rows } from '../src/game/levels/rows.ts'
import { world } from '../src/game/levels/world.ts'

export const html = () => {
  const map = rowMap(rows)
  const room = encounters(world).find((r) => r.certain)!
  const row = (id: string) => `<div style="width:${100 / room.monsters.length}%">${monster(map.get(id)!)}</div>`
  const defs = monsterDefs((name) => `data:image/webp;base64,${readFileSync(new URL(`../src/game/art/${name}.webp`, import.meta.url)).toString('base64')}`)
  return `<body style="margin:0;width:1200px;height:630px;display:flex;align-items:center;background:#E8DCC0"><svg width="0" height="0" style="position:absolute"><defs>${defs}</defs></svg>${room.monsters.map(row).join('')}</body>`
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  await page.setContent(html())
  await page.screenshot({ path: fileURLToPath(new URL('../src/game/levels/preview-1.png', import.meta.url)) })
  await browser.close()
}
