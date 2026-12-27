// End-to-end loopback latency, including browser playback. Synthetic input only.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  args: ['--autoplay-policy=no-user-gesture-required'],
})
try {
  const page = await browser.newPage({ serviceWorkers: 'block' })
  const url = 'http://127.0.0.1:18423'
  let outside = 0
  await page.route('**/*', (r) => {
    const u = new URL(r.request().url())
    if (u.origin === url) return r.continue()
    outside++
    return r.abort()
  })
  page.on('console', (msg) => {
    if (msg.text().startsWith('pilot ')) console.log(msg.text())
  })
  await page.goto(url + '/#/lessons')
  await page
    .getByLabel('Magyarul password')
    .fill(process.env.MAGYARUL_TEST_SECRET)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.locator('.unit').first().waitFor()
  const report = await page.evaluate(async () => {
    const end = '/api/v1/'
    async function post(
      path,
      data,
      headers = { 'Content-Type': 'application/json' },
    ) {
      const r = await fetch(end + path, {
        method: 'POST',
        headers,
        body: data instanceof Blob ? data : JSON.stringify(data),
      })
      if (!r.ok) throw Error(path.split('/')[0] + ' ' + r.status)
      return r.headers.get('content-type').includes('audio')
        ? r.blob()
        : r.json()
    }
    const { id } = await post('profiles', { name: 'Synthetic pilot' })
    const stats = (values) => {
      const [cold, ...rest] = values,
        sorted = rest.sort((a, b) => a - b)
      return {
        cold_ms: Math.round(cold),
        n: rest.length,
        warm_p95_ms: Math.round(sorted[Math.ceil(rest.length * 0.95) - 1]),
      }
    }
    const saves = [],
      audio = [],
      chat = [],
      lengths = []
    async function practice() {
      for (let i = 0; i < 31; i++) {
        const { token, revision, step, turn } = await post('lesson/' + id, {
          route: '2-1',
          repeat: true,
        })
        const t = performance.now()
        const clip = await post('listen/' + id, {
          token,
          step,
          voice: i % 2 ? 'imre' : 'anna',
        })
        const u = URL.createObjectURL(clip)
        const player = new Audio(u)
        player.playbackRate = 0.85
        player.preservesPitch = true
        await player.play()
        audio.push(performance.now() - t)
        player.pause()
        URL.revokeObjectURL(u)
        const fields = {
          token,
          revision,
          step,
          turn,
          id: crypto.randomUUID().replaceAll('-', ''),
          op: 'submit',
          answer: 'két sajtos pogácsát',
        }
        const start = performance.now()
        const answer = await post('attempts/' + id, fields)
        saves.push(performance.now() - start)
        if (!answer.correct) throw Error('practice failed')
        // Finish the remaining private practice items to start a fresh run.
        let current = answer
        for (const a of [
          'két sajtos pogácsát',
          'pogácsát',
          'pogácsát',
          'Két sajtos pogácsát kérek.',
          'Három sajtos pogácsát kérek.',
        ]) {
          current = await post('attempts/' + id, {
            ...fields,
            step: current.step,
            turn: current.turn,
            id: crypto.randomUUID().replaceAll('-', ''),
            answer: a,
          })
          if (!current.correct) throw Error('practice variant rejected')
        }
        if (!current.done) throw Error('practice did not finish')
      }
      console.log(
        'pilot ' + JSON.stringify({ audio: stats(audio), saves: stats(saves) }),
      )
    }
    async function speak() {
      for (const voice of ['anna', 'imre']) {
        const wav = await post('speech/tts', {
          voice,
          text: 'Jó reggelt! Kérek egy pohár vizet.',
        })
        if (wav.size < 1000) throw Error('Empty clip')
        const heard = await post('speech/recognise', wav, {
          'Content-Type': 'audio/wav',
          'X-Magyarul-Consent': 'yes',
        })
        if (!heard.text.trim()) throw Error('Empty transcription')
        console.log('pilot ' + voice + ' voice and transcription available')
      }
    }
    async function talk() {
      let failed = 0
      const inputs = [
        'Szia! Hogy vagy?',
        'Kérhetek egy pohár vizet?',
        'Milyen idő van ma?',
        'Van kedved moziba menni?',
        'Hol lehet jegyet venni?',
        'Mit reggeliztél?',
        'Hová megyünk holnap?',
        'Mit szeretsz olvasni?',
        'Jól aludtál?',
        'Szereted a túrós palacsintát?',
      ]
      for (let i = 0; i < 31; i++) {
        const start = performance.now()
        try {
          const r = await post('chat', {
            message: inputs[i % inputs.length],
            response_length: 'concise',
          })
          if (!r.reply.reply_hu) throw Error('empty')
          chat.push(performance.now() - start)
        } catch (e) {
          if (!i || ++failed > 2) throw e
        }
      }
      for (const response_length of ['concise', 'balanced', 'detailed']) {
        const r = await post('chat', {
          response_length,
          message:
            'Explain how to order food politely in a Hungarian café, with examples.',
        })
        lengths.push({
          response_length,
          words: r.reply.reply_hu.trim().split(/\s+/).length,
        })
      }
      console.log(
        'pilot ' + JSON.stringify({ short_chat: stats(chat), failed, lengths }),
      )
      return failed
    }
    const [failures] = await Promise.all([talk(), practice(), speak()])
    return {
      failed: failures,
      audio: stats(audio),
      saves: stats(saves),
      chat: stats(chat),
      lengths,
    }
  })
  assert.equal(outside, 0)
  console.log('Browser requested only local resources.')
  assert.equal(report.failed, 0)
  assert.ok(report.audio.warm_p95_ms < 1000 && report.saves.warm_p95_ms < 1000)
  assert.ok(report.chat.warm_p95_ms < 8000)
} finally {
  await browser.close()
}
