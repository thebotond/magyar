import { test, expect } from '@playwright/test'

const response = {
  model: 'fixture-model',
  reply: {
    reply_hu: 'Természetesen! Mást is kér?',
    help_text: 'The baker asks whether you want anything else.',
    correction: {
      original: 'pogácsákat',
      revised: 'pogácsát',
      explanation: 'Use a singular noun after a number.',
      kind: 'error',
    },
    suggestions: ['Nem, köszönöm.'],
  },
}

test('conversation, role-play, writing, review, accents and retry at mobile width', async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 360, height: 760 })
  const payloads = []
  const external = []
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== baseURL) {
      external.push(url.href)
      return route.abort()
    }
    if (url.pathname === '/api/v1/chat/status')
      return route.fulfill({ json: { state: 'cold', model: 'fixture-model' } })
    if (url.pathname === '/api/v1/chat') {
      const body = route.request().postDataJSON()
      payloads.push(body)
      if (body.message === 'Foglalt.')
        return route.fulfill({ status: 409, json: { error: 'gpu_busy' } })
      return route.fulfill({
        json:
          body.feedback !== 'immediate' && body.operation === 'reply'
            ? { ...response, reply: { ...response.reply, correction: null } }
            : response,
      })
    }
    return route.continue()
  })
  await page.goto('/#/chat')
  await expect(page.getByText('fixture-model')).toBeVisible()
  await page.getByRole('button', { name: 'Role-play', exact: true }).click()
  await page
    .getByRole('combobox', { name: 'Situation', exact: true })
    .selectOption('bakery')
  await page
    .getByRole('combobox', { name: 'Level', exact: true })
    .selectOption('elementary')
  await page
    .getByRole('combobox', { name: 'Corrections', exact: true })
    .selectOption('on_request')
  const area = page.getByRole('textbox', { name: 'Your message' })
  await area.fill('Két pogácsákat kérek.')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(
    page.getByText('Természetesen! Mást is kér?', { exact: true }),
  ).toBeVisible()
  expect(payloads[0]).toMatchObject({
    mode: 'guided',
    scene: 'bakery',
    level: 'elementary',
    feedback: 'on_request',
  })
  await expect(page.locator('.correction')).toHaveCount(0)
  await expect(page.getByRole('combobox', { name: 'Situation' })).toBeDisabled()
  const downloading = page.waitForEvent('download')
  await page
    .getByRole('button', { name: 'Download transcript', exact: true })
    .click()
  expect((await downloading).suggestedFilename()).toBe(
    'magyarul-conversation.txt',
  )
  await page
    .getByRole('button', { name: 'Review this message', exact: true })
    .click()
  await expect(page.locator('.review-box')).toBeVisible()
  expect(payloads[1].operation).toBe('review')
  await page
    .locator('.review-box')
    .getByRole('button', { name: 'Revise and retry' })
    .click()
  await expect(area).toHaveValue('Két pogácsát kérek.')
  await area.fill('Foglalt.')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('busy')
  await expect(area).toHaveValue('Foglalt.')
  expect(payloads[2].history).toHaveLength(2)
  await page.getByRole('button', { name: 'Writing desk', exact: true }).click()
  await expect(area).toHaveValue('')
  await area.fill('j')
  await page.getByRole('button', { name: 'ó', exact: true }).click()
  await expect(area).toHaveValue('jó')
  await page
    .getByRole('combobox', { name: 'Tutor support', exact: true })
    .selectOption('hungarian')
  await area.fill('Két pogácsákat kérek.')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.locator('.tutor-bubble')).toBeVisible()
  expect(payloads.at(-1)).toMatchObject({
    mode: 'writing',
    support: 'hungarian',
    history: [],
  })
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
  await page.getByRole('button', { name: 'Magyar', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Írásgyakorlat', exact: true }),
  ).toBeVisible()
  await page.locator('.brand').click()
  expect(external).toEqual([])
})

test('cancel prevents a late reply, retains the draft, and preserves the conversation', async ({
  page,
}) => {
  let release
  let ident
  let cancelled
  await page.route('**/api/v1/chat/cancel', async (route) => {
    cancelled = route.request().headers()['x-magyarul-request']
    await route.fulfill({ json: { state: 'cancelled' } })
  })
  const waiting = new Promise((resolve) => {
    release = resolve
  })
  await page.route('**/api/v1/chat', async (route) => {
    ident = route.request().postDataJSON().request_id
    await waiting
    await route.fulfill({ json: response }).catch(() => {})
  })
  await page.goto('/#/chat')
  const area = page.getByRole('textbox', { name: 'Your message' })
  await area.fill('Szia!')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect.poll(() => ident).toMatch(/^[0-9a-f]{32}$/)
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await expect.poll(() => cancelled).toBe(ident)
  await expect(page.getByRole('alert')).toContainText('Reply stopped')
  release()
  await expect(area).toHaveValue('Szia!')
  await expect(page.locator('.tutor-bubble')).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Scripted practice' }),
  ).toHaveCount(0)
})
