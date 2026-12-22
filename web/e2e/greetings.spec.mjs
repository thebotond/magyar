import { test, expect } from '@playwright/test'

for (const [width, height] of [[1320, 840], [360, 760], [640, 400]]) {
  test('practice and navigation at ' + width + 'px', async ({ page, baseURL }, testInfo) => {
    const external = []
    const errors = []
    page.on('pageerror', err => errors.push(err.message))
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin === baseURL) return route.continue()
      external.push(url.origin)
      return route.abort()
    })
    await page.setViewportSize({ width, height })
    await page.goto('/')
    const word = page.getByRole('heading', { level: 2 })
    await expect(word).toHaveText('Szia!')
    await page.evaluate(() => document.fonts.ready)
    if (process.env.MAGYARUL_PREVIEW && testInfo.project.name === 'chromium') {
      await page.screenshot({ path: 'test-results/view-' + width + '.png', fullPage: true })
    }
    const button = name => page.getByRole('button', { name, exact: true })
    await page.keyboard.press('Tab')
    await expect(button('English')).toBeFocused()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await expect(page.locator('html')).toHaveAttribute('lang', 'hu')
    await page.keyboard.press('Tab')
    await expect(button('Mutasd a jelentést')).toBeFocused()
    await page.keyboard.press('Space')
    await expect(word).toHaveText('Hi!')
    await expect(word).toHaveAttribute('lang', 'en')
    await page.keyboard.press('ArrowLeft')
    await expect(word).toHaveText('Viszlát!')
    await button('Következő').click()
    await expect(word).toHaveText('Szia!')
    for (let i = 1; i <= 5; i++) {
      await button('Kártya ' + i).click()
      await expect(word).toHaveAttribute('lang', 'hu')
      await button('Mutasd a jelentést').click()
      await expect(word).toHaveAttribute('lang', 'en')
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }
    await button('English').click()
    await expect(word).toHaveText('Goodbye!')
    await button('Previous').click()
    await expect(word).toHaveText('Jó estét!')
    await page.keyboard.press('ArrowRight')
    await expect(word).toHaveText('Viszlát!')
    expect(external).toEqual([])
    expect(errors).toEqual([])
  })
}

test('returns to practice after a failed request', async ({ page }) => {
  await page.route('**/api/v1/greetings', route => route.abort(), { times: 1 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: 'Szia!' })).toBeVisible()
})
