import { test, expect } from '@playwright/test'

// Use an anonymous browser for every sign-in, independent of the course fixture.
test.use({ storageState: { cookies: [], origins: [] } })

for (const path of ['/', '/index.html?edition=hu#/grammar/present']) {
  test('sign in from another site and keep the destination ' + path, async ({
    page,
    baseURL,
  }) => {
    // localhost and 127.0.0.1 have different sites. No real launcher is contacted.
    const launcher = 'http://localhost:18421/open'
    await page.route(launcher, (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<a href="' + baseURL + path + '">Open Magyarul</a>',
      }),
    )
    await page.goto(launcher)
    await page.getByRole('link', { name: 'Open Magyarul' }).click()
    await expect(page.locator('#password')).toBeVisible()
    await expect(page.locator('script[src], main, img')).toHaveCount(0)
    await page.locator('#password').fill(process.env.MAGYARUL_TEST_SECRET)
    const response = page.waitForResponse(baseURL + '/api/v1/login')
    await page.getByRole('button', { name: 'Sign in' }).click()
    expect((await response).status()).toBe(200)
    await expect(page.locator(path === '/' ? '.welcome' : 'article table')).toBeVisible()
    await expect(page).toHaveURL(baseURL + path)
    await page.goBack()
    await expect(page).toHaveURL(launcher)
  })
}

test('report a missing session after sign-in and allow a retry', async ({ page }) => {
  const requests = []
  page.on('request', (request) => requests.push(new URL(request.url()).pathname))
  // Model the browser discarding Set-Cookie after a successful login.
  await page.route('**/api/v1/login', (route) => route.fulfill({ json: { csrf: 'fixture' } }), {
    times: 1,
  })
  await page.goto('/')
  await page.locator('#password').fill(process.env.MAGYARUL_TEST_SECRET)
  await page.locator('#password').press('Enter')
  await expect(page.getByRole('alert')).toContainText('Allow cookies')
  await expect(page.locator('#password')).toHaveValue('')
  expect(requests).toEqual(['/', '/api/v1/login', '/api/v1/session'])
  await page.locator('#password').fill(process.env.MAGYARUL_TEST_SECRET)
  await page.locator('#password').press('Enter')
  await expect(page.locator('.welcome')).toBeVisible()
})
