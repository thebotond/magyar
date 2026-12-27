import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
const byName = (p, name) => p.getByRole('button', { name, exact: true })

test('a second browser cannot read progress or use an inherited login', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  })
  try {
    const p = await context.newPage()
    await p.goto(baseURL + '/#/lessons')
    await expect(p.getByLabel('Magyarul password')).toBeVisible()
    expect(
      (await context.request.get(baseURL + '/api/v1/profiles')).status(),
    ).toBe(401)
    await p
      .getByLabel('Magyarul password')
      .fill(process.env.MAGYARUL_TEST_SECRET)
    await byName(p, 'Sign in').click()
    await expect(p.locator('.unit')).toHaveCount(6)
    await byName(p, 'Sign out').click()
    await expect(p.getByLabel('Magyarul password')).toBeVisible()
    expect(
      (await context.request.get(baseURL + '/api/v1/course')).status(),
    ).toBe(401)
  } finally {
    await context.close()
  }
})

for (const hu of [false, true])
  test(
    'bakery, lost response, accent, retry and resume ' + (hu ? 'HU' : 'EN'),
    async ({ page }) => {
      await page.setViewportSize({ width: hu ? 360 : 1070, height: 780 })
      await page.goto('/#/lessons/2-1')
      if (hu) await byName(page, 'Magyar').click()
      await page
        .getByLabel(hu ? 'Új név' : 'New learner name')
        .fill('Fixture ' + (hu ? 'HU' : 'EN'))
      await byName(page, hu ? 'Profil létrehozása' : 'Create profile').click()
      const task = page.locator('article.task')
      const step = async (n, total = 6) =>
        expect(task.locator('progress'))
          .toHaveAttribute('value', String(n - 1))
          .then(() =>
            expect(task.locator('progress')).toHaveAttribute(
              'max',
              String(total),
            ),
          )
      const send = () =>
        byName(page, hu ? 'Ellenőrzés' : 'Check answer').click()
      await step(1)
      await byName(page, 'két sajtos pogácsát').click()
      await page.route(
        '**/api/v1/attempts/*',
        async (route) => {
          const r = await route.fetch()
          expect(r.status()).toBe(200)
          await route.abort()
        },
        { times: 1 },
      )
      await send()
      await byName(page, hu ? 'Újra' : 'Retry').click()
      await step(2)
      await page.reload()
      await step(2)
      await byName(page, 'két sajtos pogácsát').click()
      await send()
      await step(3)
      await byName(page, 'pogácsát').click()
      await send()
      await step(4)
      const box = page.getByLabel(hu ? 'Válasz' : 'Your answer', {
        exact: true,
      })
      await box.fill('pogcst')
      await box.evaluate((e) => e.setSelectionRange(3, 3))
      await byName(page, 'á').click()
      await box.evaluate((e) => e.setSelectionRange(6, 6))
      await byName(page, 'á').click()
      await expect(box).toHaveValue('pogácsát')
      await send()
      await step(5)
      await box.fill('Két sajtos pogácsákat kérek.')
      await send()
      await expect(task.locator('.fix')).toContainText(
        hu ? 'egyes szám' : 'singular',
      )
      await box.fill('Kérek két sajtos pogácsát.')
      await send()
      await step(6, 7)
      await box.fill('Három sajtos pogácsát kérek.')
      await send()
      await step(7, 7)
      await box.fill('Két sajtos pogácsát kérek.')
      await send()
      await expect(task.locator('h2')).toHaveText(
        hu ? 'Készen vagy!' : 'Complete',
      )
      await byName(page, hu ? 'Kifejezés mentése' : 'Save expression').click()
      await expect(task.locator('button').first()).toHaveText('✓')
      await page.goto('/#/lessons/progress')
      await expect(
        page.getByText('Két sajtos pogácsát kérek.', { exact: true }),
      ).toBeVisible()
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true)
    },
  )

test('ingredient scaling, shopping list and independent reading edition', async ({
  page,
}) => {
  await page.goto('/#/cuisine/pogacsa')
  const rows = page.locator('.shopping-row')
  const first = await rows.nth(0).innerText()
  const servings = page.getByLabel('Servings')
  await servings.selectOption((await servings.inputValue()) === '8' ? '4' : '8')
  await expect(rows.nth(0)).not.toHaveText(first)
  await rows.first().getByRole('checkbox').check()
  const omitted = await rows.first().innerText()
  const included = await rows.nth(1).innerText()
  const file = page.waitForEvent('download')
  await byName(page, 'Download remaining items').click()
  const text = await readFile(await (await file).path(), 'utf8')
  expect(text).toContain(included)
  expect(text).not.toContain(omitted)
  await byName(page, 'HU').click()
  await expect(
    page.locator('article.reading > p[lang=hu]').first(),
  ).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-GB')
  await page.goto('/#/arts')
  const genre = page.getByLabel('Genre', { exact: true })
  await expect(genre).toBeVisible()
  const options = await genre
    .locator('option')
    .evaluateAll((ops) => ops.map((o) => o.value).filter(Boolean))
  expect(options.length).toBeGreaterThanOrEqual(7)
  for (const value of options) {
    await genre.selectOption(value)
    await expect(page.locator('.topics a').first()).toBeVisible()
    await expect(page.locator('.topics')).toHaveAttribute('lang', 'hu')
  }
})
