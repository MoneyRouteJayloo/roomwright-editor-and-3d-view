// Drives the built site in a real browser. Needs Playwright: npm i -D playwright && npx playwright install chromium
// Run: npm run build && npm run test:e2e
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { preview } from 'vite'
const { chromium } = createRequire(import.meta.url)('playwright')

const shots = new URL('./shots/', import.meta.url).pathname
mkdirSync(shots, { recursive: true })
const server = process.env.SITE ? null : await preview({ preview: { port: 4179, strictPort: true } })
const URL_ = process.env.SITE ?? 'http://localhost:4179/'
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
let failed = 0
const only = process.argv[2]

const queue = []
function test(name, options, run) { if (!only || name.includes(only)) queue.push([name, options, run]) }

async function execute([name, options, run]) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 860 }, acceptDownloads: true, ...options })
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  try {
    await page.goto(URL_)
    await run(page, new Helpers(page))
    assert.deepEqual(errors, [], 'browser errors')
    console.log('ok   ', name)
  } catch (e) {
    failed++
    console.log('FAIL ', name, '\n', String(e.stack).slice(0, 900), errors.slice(0, 3))
    await page.screenshot({ path: `${shots}FAIL-${name.replace(/\W+/g, '-')}.png` }).catch(() => {})
  }
  await context.close()
}

class Helpers {
  constructor(page) { this.page = page }
  stored = () => this.page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes(':project:')).map((k) => JSON.parse(localStorage[k])))
  design = async () => { await this.page.waitForTimeout(550); const id = (await this.page.evaluate(() => location.hash)).replace('#design-', ''); return (await this.stored()).find((p) => p.id === id).design }
  start = async (name) => {
    await this.page.locator('.starters').getByRole('button', { name }).click()
    await this.page.getByRole('button', { name: 'Open in the editor' }).click()
    await this.page.locator('svg.plan').waitFor()
    await this.page.waitForTimeout(300)
  }
  /** Screen position of a point in the room, in cm. */
  at = (x, y) => this.page.evaluate(([x, y]) => {
    const svg = document.querySelector('svg.plan')
    const p = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM())
    return [p.x, p.y]
  }, [x, y])
  drag = async (from, to, steps = 8) => {
    await this.page.mouse.move(...from); await this.page.mouse.down()
    await this.page.mouse.move(...to, { steps }); await this.page.mouse.up()
  }
  field = async (label, value) => { const f = this.page.getByLabel(label, { exact: true }); await f.fill(value); await f.press('Enter') }
  add = (label) => this.page.locator('.catalog').getByRole('button', { name: label }).first().click()
}

const near = (a, b, tol = 1.5) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`)

test('room size typed on the home page', {}, async (page, h) => {
  await page.screenshot({ path: shots + 'home.png' })
  await page.locator('.starters').getByRole('button', { name: 'Empty room' }).click()
  await h.field('Width', `14' 6"`)
  await h.field('Length', '10')
  await h.field('Ceiling', 'nonsense')
  assert.ok(await page.getByText(`Try 12' or 12' 6".`).isVisible())
  await h.field('Ceiling', '9')
  await page.getByRole('button', { name: 'Open in the editor' }).click()
  await page.locator('svg.plan').waitFor()
  await page.getByLabel('Design name').fill('Den')
  const { room } = await h.design()
  near(room.width, 441.96, 0.01); near(room.depth, 304.8, 0.01); near(room.height, 274.32, 0.01)
})

test('add, drag, rotate, remove, undo, redo', {}, async (page, h) => {
  await h.start('Empty room')
  await h.add('Armchair')
  let [item] = (await h.design()).items
  await h.drag(await h.at(item.x, item.y), await h.at(100, 120))
  let moved = (await h.design()).items[0]
  near(moved.x, 100, 3); near(moved.y, 120, 3)
  await h.drag(await h.at(moved.x, moved.y), await h.at(-300, 120))
  near((await h.design()).items[0].x, 42, 0.01) // stops at the wall
  await page.keyboard.press('Control+z'); near((await h.design()).items[0].x, moved.x, 0.01)
  // rotate handle, dragged to point right
  const box = await page.locator('.rotate-handle').boundingBox()
  await h.drag([box.x + box.width / 2, box.y + 8 + 12], await h.at(moved.x + 150, moved.y))
  assert.equal((await h.design()).items[0].rotation, 90)
  await page.keyboard.press('r'); assert.equal((await h.design()).items[0].rotation, 180)
  await page.keyboard.press('ArrowRight'); near((await h.design()).items[0].x, moved.x + 2.54, 0.01)
  await page.keyboard.press('Control+d'); assert.equal((await h.design()).items.length, 2)
  await page.keyboard.press('Delete'); assert.equal((await h.design()).items.length, 1)
  await page.getByRole('button', { name: 'Undo' }).click(); assert.equal((await h.design()).items.length, 2)
  await page.getByRole('button', { name: 'Redo' }).click(); assert.equal((await h.design()).items.length, 1)
  while (await page.getByRole('button', { name: 'Undo' }).isEnabled()) await page.getByRole('button', { name: 'Undo' }).click()
  assert.equal((await h.design()).items.length, 0)
})

test('drag from the catalog onto the plan', {}, async (page, h) => {
  await h.start('Empty room')
  const box = await page.locator('svg.plan').boundingBox()
  const [x, y] = await h.at(90, 250)
  await page.locator('.catalog').getByRole('button', { name: 'Potted plant' }).dragTo(page.locator('svg.plan'), { targetPosition: { x: x - box.x, y: y - box.y } })
  const [plant] = (await h.design()).items
  near(plant.x, 90); near(plant.y, 250)
})

test('item, room and budget panels', {}, async (page, h) => {
  await h.start('Bedroom')
  const before = await h.design()
  await page.getByRole('button', { name: 'Walls #a9b8bf' }).click()
  await page.getByRole('button', { name: 'Tile' }).click()
  const bed = before.items.find((i) => i.kind === 'bed-queen')
  await page.mouse.click(...(await h.at(bed.x, bed.y + 30)))
  await page.getByRole('button', { name: 'Color #5b6f86' }).click()
  await h.field('Price', '900')
  await h.field('Width', '5\'')
  let d = await h.design()
  assert.equal(d.room.wallColor, '#a9b8bf'); assert.equal(d.room.floorFinish, 'tile')
  const now = d.items.find((i) => i.id === bed.id)
  assert.equal(now.color, '#5b6f86'); assert.equal(now.price, 900); near(now.w, 152.4, 0.01)
  await page.locator('aside.right').getByRole('button', { name: 'Budget' }).click()
  const total = d.items.reduce((n, i) => n + i.price, 0)
  assert.equal(await page.locator('.totals .big-number').innerText(), '$' + total.toLocaleString('en-US'))
  await h.field('Budget', '1000')
  assert.match(await page.locator('.totals').innerText(), /over budget/)
})

test('measurement tool', {}, async (page, h) => {
  await h.start('Empty room')
  await page.getByRole('button', { name: 'Measure' }).click()
  await h.drag(await h.at(2, 3), await h.at(364, 2)) // both ends hook onto the corners
  await page.mouse.click(...(await h.at(100, 100)))
  await page.mouse.click(...(await h.at(100, 200)))
  let d = await h.design()
  assert.equal(d.measurements.length, 2)
  assert.deepEqual(d.measurements[0].a, { x: 0, y: 0 }); assert.deepEqual(d.measurements[0].b, { x: 366, y: 0 })
  near(Math.hypot(d.measurements[1].a.x - d.measurements[1].b.x, d.measurements[1].a.y - d.measurements[1].b.y), 100)
  await page.keyboard.press('v')
  await page.mouse.click(...(await h.at(100, 120)))
  await page.keyboard.press('Delete')
  assert.equal((await h.design()).measurements.length, 1)
})

test('zoom, pan and fit do not change the design', {}, async (page, h) => {
  await h.start('Office')
  const before = JSON.stringify(await h.design())
  const p = await h.at(100, 100)
  await page.mouse.move(...p); await page.mouse.wheel(0, -400)
  const q = await h.at(100, 100)
  near(p[0], q[0], 1); near(p[1], q[1], 1) // zooms about the pointer
  await page.getByRole('button', { name: 'Fit' }).first().click()
  assert.equal(JSON.stringify(await h.design()), before)
})

test('save, reload, copy, delete, undo delete', {}, async (page, h) => {
  await h.start('Gaming room')
  await page.getByLabel('Design name').fill('Game cave')
  await page.keyboard.press('Control+s')
  await page.getByText('Saved on this device.').waitFor()
  const before = await h.design()
  await page.reload(); await page.locator('svg.plan').waitFor()
  assert.equal(await page.getByLabel('Design name').inputValue(), 'Game cave')
  assert.deepEqual(await h.design(), before)
  await page.getByRole('link', { name: 'Back to home' }).click()
  await page.getByRole('button', { name: 'Duplicate Game cave' }).click()
  await page.getByText('Game cave copy').waitFor()
  await page.getByRole('button', { name: 'Delete Game cave', exact: true }).click()
  await page.locator('.cards article').nth(1).waitFor({ state: 'detached' })
  await page.locator('.toast').getByRole('button', { name: 'Undo' }).click()
  await page.locator('.cards article').nth(1).waitFor()
  await page.screenshot({ path: shots + 'home-saved.png', fullPage: true })
})

test('exports, and opening an exported file', {}, async (page, h) => {
  await h.start('Living room')
  await page.locator('canvas').waitFor(); await page.waitForTimeout(2500)
  await page.screenshot({ path: shots + 'editor.png' })
  const files = {}
  for (const name of ['Plan image', '3D image', 'Furniture list', 'Design file']) {
    await page.getByRole('button', { name: 'Export' }).click()
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('.menu-list').getByRole('button', { name }).click()])
    files[name] = shots + dl.suggestedFilename(); await dl.saveAs(files[name])
  }
  for (const n of ['Plan image', '3D image']) assert.ok(readFileSync(files[n]).length > 20_000 && readFileSync(files[n]).subarray(1, 4).toString() === 'PNG')
  assert.match(readFileSync(files['Furniture list'], 'utf8'), /Three-seat couch/)
  const before = await h.design()
  await page.getByRole('link', { name: 'Back to home' }).click()
  await page.getByLabel('Design file').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"no":1}') })
  await page.getByText('That is not a design file').waitFor()
  await page.getByLabel('Design file').setInputFiles(files['Design file'])
  await page.locator('svg.plan').waitFor()
  assert.deepEqual(await h.design(), before)
})

test('3D view: selecting by click', {}, async (page, h) => {
  await h.start('Empty room')
  await h.add('Queen bed')
  await page.keyboard.press('Escape')
  await page.locator('.topbar').getByRole('button', { name: '3D' }).click()
  await page.locator('canvas').waitFor(); await page.waitForTimeout(1500)
  await page.locator('aside.right').getByRole('button', { name: 'Item' }).click()
  const box = await page.locator('canvas').boundingBox()
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.6)
  assert.equal(await page.getByLabel('Name', { exact: true }).inputValue(), 'Queen bed')
  await page.waitForTimeout(400)
  await page.screenshot({ path: shots + '3d.png' })
})

test('phone', { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }, async (page, h) => {
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  assert.equal(await wide(), 0)
  await page.screenshot({ path: shots + 'phone-home.png', fullPage: true })
  await h.start('Bedroom')
  assert.equal(await wide(), 0)
  const bed = (await h.design()).items.find((i) => i.kind === 'bed-queen')
  await page.touchscreen.tap(...(await h.at(bed.x, bed.y)))
  await page.locator('.quick').getByRole('button', { name: 'Remove' }).tap()
  const n = (await h.design()).items.length
  await page.locator('.tabbar').getByRole('button', { name: 'Add' }).tap()
  await page.screenshot({ path: shots + 'phone-add.png' })
  await h.add('Twin bed')
  assert.equal((await h.design()).items.length, n + 1)
  await page.screenshot({ path: shots + 'phone-plan.png' })
  await page.locator('.quick').getByRole('button', { name: 'Edit' }).tap()
  await page.screenshot({ path: shots + 'phone-edit.png' })
  await page.getByRole('button', { name: 'Close' }).tap()
  await page.locator('.topbar').getByRole('button', { name: '3D' }).tap()
  await page.waitForTimeout(1500)
  await page.screenshot({ path: shots + 'phone-3d.png' })
})
test('DIY builder: change, save, export, place in a room', {}, async (page, h) => {
  await h.start('Living room')
  await page.getByRole('link', { name: 'Back to home' }).click()
  await page.getByRole('link', { name: 'Open the DIY builder' }).click()
  await page.locator('canvas').waitFor(); await page.waitForTimeout(1500)
  assert.equal(await page.evaluate(() => scrollY), 0)
  await page.screenshot({ path: shots + 'builder.png' })
  const total = () => page.locator('.build-list .big-number').innerText()
  await page.getByRole('button', { name: 'Shelving' }).click()
  const small = await total()
  await h.field('Width', `7'`)
  assert.notEqual(await total(), small)
  await page.getByRole('button', { name: 'Fewer: Bays' }).click()
  await page.getByText('long enough to sag').waitFor()
  await h.field('Name', 'Wide case')
  await page.getByRole('button', { name: 'Save build' }).click()
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export the lists' }).click()])
  await dl.saveAs(shots + 'cuts.csv'); assert.match(readFileSync(shots + 'cuts.csv', 'utf8'), /Side panel/)
  await page.reload()
  assert.equal(await page.getByLabel('Name', { exact: true }).inputValue(), 'Wide case') // the draft came back
  assert.equal(await page.locator('.saved-builds li').count(), 1)
  const cost = Number((await total()).replace(/[$,]/g, ''))
  await page.getByRole('button', { name: 'Add to room' }).click()
  await page.locator('svg.plan').waitFor()
  const custom = (await h.design()).items.find((i) => i.kind === 'custom')
  assert.equal(custom.name, 'Wide case'); near(custom.w, 213.36, 0.01); assert.equal(custom.price, cost)
  await page.locator('canvas').waitFor(); await page.waitForTimeout(1500)
  await page.screenshot({ path: shots + 'room-with-build.png' })
})

test('plan-only view fills the workspace, storage blocked still works', {}, async (page, h) => {
  await h.start('Office')
  await page.locator('.topbar').getByRole('button', { name: 'Plan' }).click()
  const stage = await page.locator('.stage').boundingBox()
  const plan = await page.locator('svg.plan').boundingBox()
  near(plan.height, stage.height, 2); near(plan.width, stage.width, 2)
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked') } }))
  await page.goto(URL_ + '?blocked')
  await page.getByRole('button', { name: 'Open in the editor' }).click()
  await page.getByText('storage is blocked').waitFor()
})

test('phone builder', { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }, async (page) => {
  await page.goto(URL_ + '#builder'); await page.locator('canvas').waitFor(); await page.waitForTimeout(1200)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0)
  for (const b of await page.locator('.place button').all()) assert.ok(await b.evaluate((el) => el.scrollWidth <= el.clientWidth), 'button text is cut off')
  await page.screenshot({ path: shots + 'phone-builder.png' })
})
//--more--

// Each test has its own browser profile, so three can run at once.
await Promise.all([1, 2, 3].map(async () => { while (queue.length) await execute(queue.shift()) }))
await browser.close()
await server?.close()
console.log(failed ? `${failed} failed` : 'all passed')
process.exit(failed ? 1 : 0)
