import { test, expect } from '@playwright/test'

const fits = async (p) =>
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true)

test('before a valid password only the form can load, including deep links', async ({
  browser,
  baseURL,
}) => {
  const ctx = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  })
  try {
    const p = await ctx.newPage()
    const files = []
    p.on('request', (r) => files.push(new URL(r.url()).pathname))
    await p.goto(baseURL + '/#/history/honfoglalas')
    await expect(
      p.locator('header,main,nav,article,script[src],link[rel=stylesheet],img'),
    ).toHaveCount(0)
    await p.locator('#password').fill('deliberately wrong')
    await p.getByRole('button', { name: 'Sign in' }).click()
    await expect(p.getByRole('alert')).toHaveText('Incorrect password.')
    expect(files).toEqual(['/', '/api/v1/login'])
    for (const path of [
      '/api/v1/grammar',
      '/api/v1/topics',
      '/assets/app.js',
      '/folk.svg',
      '/tulip.svg',
    ]) {
      expect((await ctx.request.get(baseURL + path)).status()).toBe(401)
    }
    await p.locator('#password').fill(process.env.MAGYARUL_TEST_SECRET)
    await p.locator('#password').press('Enter')
    await expect(p.locator('article h2')).toContainText('conquest')
    const other = await ctx.newPage()
    await other.goto(baseURL + '/')
    await expect(other.locator('.welcome')).toBeVisible()
    await p.getByRole('button', { name: 'Sign out' }).click()
    await expect(p.locator('#password')).toBeVisible()
    await expect(other.locator('#password')).toBeVisible()
    await expect(other.locator('.welcome')).toHaveCount(0)
  } finally {
    await ctx.close()
  }
})

test('all library articles have two local editions and no study tasks', async ({
  page,
}) => {
  test.setTimeout(85000)
  await page.setViewportSize({ width: 320, height: 700 })
  for (const [section, num] of Object.entries({
    history: 24,
    explore: 12,
    culture: 14,
    arts: 20,
    cuisine: 13,
  })) {
    await page.goto('/#/' + section)
    const index = page.locator('.topics a')
    await expect(index).toHaveCount(num)
    await fits(page)
    const links = await index.evaluateAll((nodes) => nodes.map((a) => a.hash))
    for (const link of links) {
      await page.evaluate((hash) => (location.hash = hash), link)
      await expect(page.locator('article')).toHaveCount(1)
      await expect(page.locator('article>p[lang=en]')).toHaveCount(2)
      await expect(
        page.locator(
          'article a[href^=http], article a[href*="lessons"], .vocabulary, .together',
        ),
      ).toHaveCount(0)
      await fits(page)
      await page.locator('.edition button').last().click()
      await expect(page.locator('article>p[lang=hu]')).toHaveCount(2)
      await fits(page)
      await page.locator('.edition button').first().click()
    }
  }
})

test('subpages, accent-insensitive search and topic history', async ({
  page,
}) => {
  for (const [section, category, count] of [
    ['culture', 'traditions', 5],
    ['culture', 'folklore', 5],
    ['arts', 'music', 9],
    ['arts', 'film', 5],
    ['arts', 'pictures', 6],
    ['cuisine', 'starters', 4],
    ['cuisine', 'mains', 5],
    ['cuisine', 'desserts', 4],
  ]) {
    await page.goto('/#/' + section)
    await page.locator('a[href="#/' + section + '/' + category + '"]').click()
    await expect(page.locator('.topics a')).toHaveCount(count)
    await page.locator('.topics a').first().click()
    await expect(page.locator('article')).toBeVisible()
    await page.goBack()
    await expect(page.locator('.topics a')).toHaveCount(count)
  }
  await page.goto('/#/culture')
  await page.getByRole('searchbox').fill('Taltos')
  await expect(page.locator('a[href="#/culture/taltos"]')).toBeVisible()
})

test('grammar search, conjugation patterns and every chapter on a small screen', async ({
  page,
}) => {
  test.setTimeout(60000)
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#/grammar')
  await expect(page.locator('.chapter-list a')).toHaveCount(40)
  const links = await page
    .locator('.chapter-list a')
    .evaluateAll((a) => a.map((x) => x.hash))
  await page.getByRole('searchbox').fill('varjatok')
  await page.locator('a[href="#/grammar/imperative"]').click()
  await expect(page.locator('tbody tr')).toHaveCount(6)
  await page
    .locator('.paradigms select')
    .selectOption({ label: 'olvas · read' })
  await expect(page.locator('table')).toContainText('olvassátok')
  for (const hash of links) {
    await page.evaluate((h) => (location.hash = h), hash)
    await expect(page.locator('.grammar-example').first()).toBeVisible()
    await fits(page)
  }
  await page.goto('/#/grammar/focus')
  await page.getByRole('button', { name: 'Magyar', exact: true }).click()
  await expect(page.locator('article h2')).toHaveText('Fókusz és kiemelés')
  await fits(page)
})
