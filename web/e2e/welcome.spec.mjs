import { test, expect } from '@playwright/test'

const areas = [
  'Chat',
  'Lessons',
  'Grammar',
  'Explore Hungary',
  'History',
  'Culture',
  'Arts',
  'Cuisine',
]
const routes = [
  'chat',
  'lessons',
  'grammar',
  'explore',
  'history',
  'culture',
  'arts',
  'cuisine',
]
const exact = (page, role, name) => page.getByRole(role, { name, exact: true })
const fits = async (page) =>
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)

for (const width of [360, 640, 1320]) {
  test(
    'welcome and all eight destinations at ' + width + 'px',
    async ({ page, baseURL }) => {
      const errors = []
      const requests = []
      page.on('pageerror', (err) => errors.push(err.message))
      await page.route('**/*', (route) => {
        const url = new URL(route.request().url())
        if (
          url.origin === baseURL &&
          (!url.pathname.startsWith('/api/') ||
            [
              '/api/v1/session',
              '/api/v1/grammar',
              '/api/v1/topics',
              '/api/v1/course',
              '/api/v1/chat/status',
              '/api/v1/profiles',
              '/api/v1/speech/status',
            ].includes(url.pathname))
        )
          return route.continue()
        requests.push(url.href)
        return route.abort()
      })
      await page.setViewportSize({ width, height: 760 })
      await page.goto('/')
      await expect(page.locator('h1')).toHaveText('Isten hozott!')
      await expect(page.locator('link[rel=icon]')).toHaveAttribute(
        'href',
        '/tulip.svg',
      )
      await expect(page.locator('main nav a')).toHaveCount(8)
      await expect
        .poll(() => page.locator('.birds').evaluate((el) => el.naturalWidth))
        .toBeGreaterThan(0)
      await expect
        .poll(() =>
          page
            .locator('.emblem use')
            .evaluateAll((drawings) =>
              drawings.every((el) => el.getBBox().width > 0),
            ),
        )
        .toBe(true)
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
    },
  )
}

test('language, keyboard access, mobile menu and browser history', async ({
  page,
}) => {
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
  await expect(page.locator('.lesson-link')).toHaveCount(0)
  await page.goBack()
  await expect(page.locator('h1')).toHaveText('Beszélgetés')
  await page.locator('.brand').click()
  await expect(page.locator('.destinations a')).toHaveCount(8)
  await expect(page.locator('.menu-trigger')).toHaveCount(0)
})
