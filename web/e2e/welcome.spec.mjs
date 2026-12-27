import { test, expect } from '@playwright/test'

const areas = ['Chat', 'Lessons', 'Explore Hungary', 'History', 'Culture', 'Arts', 'Cuisine']
const routes = ['chat', 'lessons', 'explore', 'history', 'culture', 'arts', 'cuisine']
const exact = (page, role, name) => page.getByRole(role, { name, exact: true })
const fits = async page => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

for (const width of [360, 640, 1320]) {
  test('welcome and all seven destinations at ' + width + 'px', async ({ page, baseURL }) => {
    const errors = []
    const requests = []
    page.on('pageerror', err => errors.push(err.message))
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin === baseURL && (!url.pathname.startsWith('/api/') || ['/api/v1/session','/api/v1/topics','/api/v1/course','/api/v1/chat/status','/api/v1/profiles','/api/v1/speech/status'].includes(url.pathname))) return route.continue()
      requests.push(url.href)
      return route.abort()
    })
    await page.setViewportSize({ width, height: 760 })
    await page.goto('/')
    await expect(page.locator('h1')).toHaveText('Isten hozott!')
    await expect(page.locator('link[rel=icon]')).toHaveAttribute('href', '/tulip.svg')
    await expect(page.locator('main nav a')).toHaveCount(7)
    await expect.poll(() => page.locator('.birds').evaluate(el => el.naturalWidth)).toBeGreaterThan(0)
    await expect.poll(() => page.locator('.emblem use').evaluateAll(
      drawings => drawings.every(el => el.getBBox().width > 0))).toBe(true)
    await expect(page.getByText('Szia!', { exact: true })).toHaveCount(0)
    await fits(page)
    for (const [index, area] of areas.entries()) {
      await exact(page, 'link', area).click()
      await expect(page.locator('h1')).toHaveText(area)
      await expect(page).toHaveURL(baseURL + '/#/' + routes[index])
      await fits(page)
      await page.locator('main a.back').click()
      await expect(page.locator('.welcome')).toBeVisible()
    }
    expect(requests).toEqual([])
    expect(errors).toEqual([])
  })
}

test('language, keyboard access, mobile menu and browser history', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 })
  await page.goto('/')
  await exact(page, 'button', 'Magyar').click()
  await page.keyboard.press('Tab')
  await expect(exact(page, 'link', 'Beszélgetés')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('h1')).toHaveText('Beszélgetés')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'hu')
  const menu = exact(page, 'button', 'Menü')
  await menu.click()
  await page.keyboard.press('Escape')
  await expect(menu).toBeFocused()
  await expect(menu).toHaveAttribute('aria-expanded', 'false')
  await menu.click()
  await exact(page, 'link', 'Leckék').click()
  await expect(page.locator('h1')).toHaveText('Leckék')
  await page.locator('.lesson-link').click()
  await expect(page.getByRole('heading',{name:'Szia!',exact:true})).toBeVisible()
  await page.goBack()
  await expect(page.locator('h1')).toHaveText('Leckék')
  await page.goBack()
  await expect(page.locator('h1')).toHaveText('Beszélgetés')
  await page.locator('.brand').click()
  await expect(page.locator('.destinations a')).toHaveCount(7)
  await expect(page.locator('.menu-trigger')).toHaveCount(0)
})

test('linked notes work offline and the vocabulary reveal resets on topic change', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 690 })
  for (const [name, count] of [['explore', 4], ['history', 4], ['arts', 12], ['culture', 9], ['cuisine', 6]]) {
    await page.goto('/#/' + name)
    const links = page.locator('.topics a')
    await expect(links).toHaveCount(count)
    for (let index = 0; index < count; index++) {
      const link = links.nth(index)
      const expected = await link.locator('strong').innerText()
      await link.click()
      await expect(page.getByRole('heading',{name:expected,exact:true})).toBeVisible()
      await expect(page.locator('article footer a')).toHaveAttribute('href', /^https:\/\//)
      await exact(page, 'button', 'Show meaning').click()
      await expect(page.locator('.vocabulary [role=status]')).toBeVisible()
      await fits(page)
    }
  }
  await page.reload()
  await expect(page.locator('h2')).toHaveText('Töltött káposzta')
  await exact(page, 'button', 'Magyar').click()
  await expect(page.locator('article.reading > p[lang=en]')).toBeVisible()
})

test('scripted chat handles typing, suggestions, reset and navigation without sending messages', async ({ page, baseURL }) => {
  // Font and SVG requests can start after load. Permit only exact same-origin
  // assets, never requests carrying a query string, payload or user input.
  const sent = []
  await page.route('**/*', route => {
    const req = route.request()
    const url = new URL(req.url())
    const known = /^\/(?:|(?:sections|tulip|folk|sprig|stitches)\.svg|assets\/[\w-]+\.(?:js|css|woff2))$/
    if (url.origin === baseURL && !url.search && req.method() === 'GET' &&
        !req.postData() && (known.test(url.pathname) || ['/api/v1/session','/api/v1/topics','/api/v1/course','/api/v1/chat/status','/api/v1/profiles','/api/v1/speech/status'].includes(url.pathname))) return route.continue()
    sent.push(req.method() + ' ' + url.pathname)
    return route.abort()
  })
  await page.routeWebSocket('**/*', ws => { sent.push('socket'); ws.close() })
  await page.goto('/#/chat')
  await exact(page, 'button', 'Scripted practice').click()
  const box = page.getByRole('textbox')
  await box.fill('Nem olvasok.')
  await box.press('Enter')
  await expect(page.getByText('Próbáljuk meg az egyik lenti választ!')).toBeVisible()
  await box.fill('Jo\u0301l vagyok, ko\u0308szo\u0308no\u0308m.')
  await box.press('Enter')
  await exact(page, 'button', 'Sétálok egyet.').click()
  await expect(page.getByText('Jó sétát!')).toBeVisible()
  await exact(page, 'button', 'Szia!').click()
  await expect(page.getByText('End of conversation.')).toBeVisible()
  await exact(page, 'button', 'Start over').click()
  await expect(box).toBeVisible()
  await page.getByRole('checkbox').uncheck()
  await expect(page.getByText('Hi! How are you?')).toHaveCount(0)
  expect(sent).toEqual([])
  await exact(page, 'button', 'Kicsit fáradt vagyok.').click()
  await page.locator('.brand').click()
  await exact(page, 'link', 'Chat').click()
  await exact(page, 'button', 'Scripted practice').click()
  await expect(page.locator('.messages .mine')).toHaveCount(0)
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([])
  expect(sent).toEqual([])
})
