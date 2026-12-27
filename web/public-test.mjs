// Only use with scripts/web_probe.sh and its random, disposable account.
import { chromium, firefox } from 'playwright'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const url = (await readFile(process.env.MAGYARUL_PROBE_LINK, 'utf8')).trim()
assert.match(url, /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/)
assert.equal(process.env.MAGYARUL_WEB_PROBE, '1')
const browser = await chromium.launch()
try {
  const p = await browser.newPage({
    viewport: { width: 360, height: 780 },
    serviceWorkers: 'block',
  })
  const assets = []
  p.on('request', (r) => assets.push(new URL(r.url()).pathname))
  p.on('pageerror', (e) => console.log(e.message.slice(0, 90)))
  await p.goto(url + '/#/grammar/present')
  await p.locator('#password').waitFor()
  assert.equal(
    await p.locator('main, header, img, script[src*="/assets/"]').count(),
    0,
  )
  assert.ok(!assets.some((path) => path.startsWith('/assets/')))
  await p.locator('#password').fill(process.env.FIXTURE)
  await p.locator('#password').press('Enter')
  await p.locator('article table').waitFor()
  assert.equal(await p.locator('tbody tr').count(), 6)
  const cookies = await p.context().cookies()
  const token = cookies.find((c) => c.name === '__Host-magyarul')
  assert.ok(
    token?.secure &&
      token.httpOnly &&
      token.sameSite === 'Strict' &&
      token.path === '/',
  )
  await p.goto(url + '/#/history/honfoglalas')
  await p.locator('article h2').waitFor()
  await p.getByRole('button', { name: 'HU', exact: true }).click()
  await p.locator('article > p[lang=hu]').first().waitFor()
  const getURL = (path) => url + path
  const unauth = await browser.newContext()
  try {
    for (const path of [
      '/api/v1/profiles',
      '/api/v1/grammar',
      '/tulip.svg',
      assets.find((x) => x.endsWith('.js')),
    ]) {
      assert.equal((await unauth.request.get(getURL(path))).status(), 401)
    }
  } finally {
    await unauth.close()
  }
  const media = await p.request.get(
    getURL('/api/v1/topics/honfoglalas/clip/anna?part=reading'),
    { headers: { Range: 'bytes=0-127' } },
  )
  assert.equal(media.status(), 206)
  assert.equal((await media.body()).subarray(0, 4).toString(), 'RIFF')
  await p.getByRole('button', { name: 'Sign out' }).click()
  await p.locator('#password').waitFor()
  assert.equal((await p.request.get(getURL('/api/v1/topics'))).status(), 401)
  console.log(
    'HTTPS browser verified sign-in, mobile grammar, editions, secure cookie, isolated visitor, audio range and logout.',
  )
} finally {
  await browser.close()
}

// A direct page.goto does not reproduce Firefox's cross-site reload behaviour.
// Keep the launcher offline and send only the disposable login to the test tunnel.
const fox = await firefox.launch()
try {
  const page = await fox.newPage({ serviceWorkers: 'block' })
  const launcher = 'https://launcher.test/open'
  await page.route(launcher, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<a href="' + url + '/">Open Magyarul</a>',
    }),
  )
  await page.goto(launcher)
  await page.getByRole('link', { name: 'Open Magyarul' }).click()
  await page.locator('#password').waitFor()
  assert.equal(await page.locator('script[src], main, img').count(), 0)
  await page.locator('#password').fill(process.env.FIXTURE)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.locator('.welcome').waitFor()
  assert.equal(page.url(), url + '/')
  const token = (await page.context().cookies()).find(
    (c) => c.name === '__Host-magyarul',
  )
  assert.ok(token?.secure && token.httpOnly && token.sameSite === 'Strict')
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.locator('#password').waitFor()
  assert.equal((await page.request.get(url + '/api/v1/topics')).status(), 401)
  console.log('Firefox opened the HTTPS site from another site and signed out.')
} finally {
  await fox.close()
}
