import { test, expect } from '@playwright/test'

const reply = {
  model: 'fixture',
  reply: {
    reply_hu: 'Szia! Hogy vagy?',
    help_text: 'Hello!',
    correction: null,
    suggestions: [],
  },
}
test('profile opt-in, saved history and guest isolation after reload', async ({
  page,
}) => {
  await page.route('**/api/v1/chat', (route) => route.fulfill({ json: reply }))
  await page.goto('/#/chat')
  const panel = page.locator('.learner-panel')
  await panel.locator('summary').click()
  await panel
    .getByRole('textbox', { name: 'New profile name' })
    .fill('Synthetic profile')
  await panel
    .getByRole('button', { name: 'Create profile', exact: true })
    .click()
  await expect(
    panel.getByRole('combobox', { name: 'Profile' }),
  ).not.toHaveValue('')
  const form = page.getByRole('textbox', { name: 'Your message' })
  await page
    .getByRole('combobox', { name: 'Reply length' })
    .selectOption('detailed')
  await form.fill('Jó reggelt!')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(panel.getByText('Saved locally', { exact: true })).toBeVisible()
  await expect(
    panel.getByRole('button', { name: /^Jó reggelt!/ }),
  ).toBeVisible()
  await page.reload()
  await panel.locator('summary').click()
  await expect(panel.getByRole('combobox', { name: 'Profile' })).toHaveValue('')
  await expect(page.locator('.tutor-bubble')).toHaveCount(0)
  await panel
    .getByRole('combobox', { name: 'Profile' })
    .selectOption({ label: 'Synthetic profile' })
  await panel.getByRole('button', { name: /^Jó reggelt!/ }).click()
  await expect(
    page.getByText('Szia! Hogy vagy?', { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('combobox', { name: 'Reply length' }),
  ).toHaveValue('detailed')
  page.once('dialog', (dialog) => dialog.accept())
  await panel.getByRole('button', { name: 'Delete profile' }).click()
  await expect(panel.getByRole('combobox', { name: 'Profile' })).toHaveValue('')
  await expect(page.locator('.tutor-bubble')).toHaveCount(0)
})

test('speech requires opt-in and offers transcript review with no automatic send', async ({
  page,
}) => {
  let capture = 0,
    transcriptions = 0
  await page.addInitScript(() => {
    window.__captures = 0
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async () => {
        window.__captures++
        return { getTracks: () => [{ stop() {} }] }
      },
    })
    window.MediaRecorder = class {
      static isTypeSupported() {
        return true
      }
      state = 'inactive'
      mimeType = 'audio/webm'
      start() {
        this.state = 'recording'
      }
      stop() {
        this.state = 'inactive'
        this.ondataavailable?.({
          data: new Blob(['synthetic'], { type: 'audio/webm' }),
        })
        this.onstop?.()
      }
    }
  })
  await page.route('**/api/v1/speech/status', (r) =>
    r.fulfill({ json: { voices: ['anna', 'imre'], recognition: true } }),
  )
  await page.route('**/api/v1/speech/recognise', (r) => {
    transcriptions++
    expect(r.request().headers()['x-magyarul-consent']).toBe('yes')
    return r.fulfill({ json: { text: 'Jó reggelt!', seconds: 1 } })
  })
  await page.route('**/api/v1/chat', (r) => {
    capture++
    return r.fulfill({ json: reply })
  })
  await page.goto('/#/chat')
  const speak = page.getByRole('button', { name: 'Speak', exact: false })
  await expect(speak).toBeDisabled()
  expect(await page.evaluate(() => window.__captures)).toBe(0)
  await page
    .getByRole('checkbox', { name: 'Allow microphone recording', exact: false })
    .check()
  await speak.click()
  await page.getByRole('button', { name: 'Finish recording' }).click()
  await expect(page.getByRole('textbox', { name: 'Your message' })).toHaveValue(
    'Jó reggelt!',
  )
  expect(capture).toBe(0)
  expect(transcriptions).toBe(1)
  await page.locator('.practice-box summary').click()
  await page.getByRole('button', { name: 'Repeat phrase' }).click()
  await page.getByRole('button', { name: 'Finish recording' }).click()
  expect(transcriptions).toBe(1)
  await expect(page.locator('.practice-box audio')).toBeVisible()
  await page.getByRole('button', { name: 'Check what I said' }).click()
  await expect(
    page.getByText('Recognised speech', { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByText('This compares the recognised words', { exact: false }),
  ).toBeVisible()
  expect(transcriptions).toBe(2)
  expect(capture).toBe(0)
  await page.locator('.voice-settings summary').click()
  await page
    .getByRole('checkbox', { name: 'Send recognised speech automatically' })
    .check()
  await speak.click()
  await page.getByRole('button', { name: 'Finish recording' }).click()
  await expect(page.locator('.tutor-bubble')).toBeVisible()
  expect(capture).toBe(1)
  expect(transcriptions).toBe(3)
})

test('save an existing guest chat by choice, keep typing if the microphone is refused', async ({
  page,
}) => {
  await page.route('**/api/v1/chat', (r) => r.fulfill({ json: reply }))
  await page.route('**/api/v1/speech/status', (r) =>
    r.fulfill({ json: { voices: ['anna', 'imre'], recognition: true } }),
  )
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: async () => {
          throw new DOMException('Permission denied', 'NotAllowedError')
        },
      },
    }),
  )
  await page.goto('/#/chat')
  await page
    .getByRole('checkbox', { name: /Allow microphone recording/ })
    .check()
  await page.getByRole('button', { name: 'Speak', exact: false }).click()
  await expect(page.locator('.voice-box [role=alert]')).toBeVisible()
  await page
    .getByRole('textbox', { name: 'Your message' })
    .fill('Vendégként írok.')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.locator('.tutor-bubble')).toBeVisible()
  const panel = page.locator('.learner-panel')
  await panel.locator('summary').click()
  await panel
    .getByRole('textbox', { name: 'New profile name' })
    .fill('Save on request')
  await panel.getByRole('button', { name: 'Save this chat' }).click()
  await expect(panel.getByText('Saved locally', { exact: true })).toBeVisible()
  await expect(
    panel.getByRole('button', { name: /^Vendégként írok/ }),
  ).toBeVisible()
  await expect(page.locator('.tutor-bubble')).toBeVisible()
})
