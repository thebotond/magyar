import { useEffect, useRef, useState } from 'react'
import type { Language } from './navigation'

type Voice = 'anna' | 'imre'
type VoiceStatus = { voices: Voice[]; recognition: boolean }
type Alignment = {
  words: { target: string | null; heard: string | null; kind: string }[]
  edits: number
  reference_words: number
}
type Recording = {
  recorder: MediaRecorder
  stream: MediaStream
  discard: boolean
  timer: number
}
const root = '/api/v1/speech'
const empty: VoiceStatus = { voices: [], recognition: false }
const defaultPhrase = 'Jó reggelt! Hogy vagy?'

export function useSpeech(onText: (text: string, autoSend: boolean) => void) {
  const [status, setStatus] = useState<VoiceStatus>(empty)
  const [voice, setVoice] = useState<Voice>('anna')
  const [speed, setSpeed] = useState(1)
  const [auto, setAuto] = useState(false)
  const [autoSend, setAutoSend] = useState(false)
  const [consent, setConsent] = useState(false)
  const [phase, setPhase] = useState('')
  const [error, setError] = useState('')
  const [reference, setReference] = useState(defaultPhrase)
  const [heard, setHeard] = useState<string | null>(null)
  const [comparison, setComparison] = useState<Alignment | null>(null)
  const [practiceOpen, setPracticeOpen] = useState(false)
  const [take, setTake] = useState<{
    blob: Blob
    url: string
    target: string
  } | null>(null)
  useEffect(
    () => () => {
      if (take) URL.revokeObjectURL(take.url)
    },
    [take],
  )
  const recording = useRef<Recording | null>(null)
  const audio = useRef<{ element: HTMLAudioElement; url: string } | null>(null)
  const speaking = useRef<AbortController | null>(null)
  const transcription = useRef<AbortController | null>(null)
  const alive = useRef(true)
  const acquiring = useRef(false)
  useEffect(() => {
    alive.current = true
    const abort = new AbortController()
    fetch(root + '/status', { signal: abort.signal, cache: 'no-store' })
      .then((r) => r.json())
      .then((s) => {
        if (alive.current) {
          setStatus(s)
          if (s.voices.length && !s.voices.includes('anna'))
            setVoice(s.voices[0])
        }
      })
      .catch(() => {})
    return () => {
      alive.current = false
      abort.abort()
      speaking.current?.abort()
      transcription.current?.abort()
      if (audio.current) {
        audio.current.element.pause()
        URL.revokeObjectURL(audio.current.url)
        audio.current = null
      }
      const r = recording.current
      if (r) {
        r.discard = true
        window.clearTimeout(r.timer)
        r.stream.getTracks().forEach((t) => t.stop())
        if (r.recorder.state !== 'inactive') r.recorder.stop()
        recording.current = null
      }
    }
  }, [])
  function stopPlayback() {
    speaking.current?.abort()
    speaking.current = null
    if (audio.current) {
      audio.current.element.pause()
      URL.revokeObjectURL(audio.current.url)
      audio.current = null
    }
    setPhase((p) => (p === 'speaking' || p === 'synthesising' ? '' : p))
  }
  async function play(text: string) {
    if (
      !status.voices.includes(voice) ||
      !text.trim() ||
      recording.current ||
      acquiring.current ||
      transcription.current
    )
      return
    stopPlayback()
    setError('')
    setPhase('synthesising')
    const request = new AbortController()
    speaking.current = request
    try {
      const r = await fetch(root + '/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text.slice(0, 3000), voice, speed }),
        signal: request.signal,
      })
      if (!r.ok) throw Error('speech')
      const blob = await r.blob()
      if (!alive.current || speaking.current !== request) return
      const url = URL.createObjectURL(blob),
        element = new Audio(url)
      audio.current = { element, url }
      element.onended = () => {
        if (audio.current?.element === element) {
          URL.revokeObjectURL(url)
          audio.current = null
          setPhase('')
        }
      }
      element.onerror = () => {
        if (audio.current?.element === element) {
          stopPlayback()
          setError('playback')
        }
      }
      setPhase('speaking')
      await element.play()
    } catch {
      if (speaking.current === request && !request.signal.aborted) {
        stopPlayback()
        setError('playback')
      }
    } finally {
      if (speaking.current === request) speaking.current = null
    }
  }
  function stopRecord(discard = false) {
    const r = recording.current
    if (!r) return
    r.discard = discard
    window.clearTimeout(r.timer)
    if (r.recorder.state !== 'inactive') r.recorder.stop()
    r.stream.getTracks().forEach((t) => t.stop())
    if (discard) {
      recording.current = null
      setPhase('')
    }
  }
  async function transcribe(blob: Blob, target: string | null) {
    if (!consent || transcription.current || !status.recognition) return
    stopPlayback()
    setError('')
    const abort = new AbortController()
    transcription.current = abort
    setPhase('transcribing')
    try {
      const response = await fetch(root + '/recognise', {
        method: 'POST',
        headers: { 'Content-Type': blob.type, 'X-Magyarul-Consent': 'yes' },
        body: blob,
        signal: abort.signal,
      })
      if (!response.ok) throw Error('recognise')
      const result = (await response.json()) as {
        text: string
        warning?: string
      }
      if (!alive.current || abort.signal.aborted) return
      if (!result.text.trim()) {
        setError(result.warning || 'silence')
        return
      }
      if (target !== null) {
        setHeard(result.text)
        const compared = await fetch(root + '/compare', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reference: target, transcript: result.text }),
          signal: abort.signal,
        })
        if (!compared.ok) throw Error('recognise')
        const data = (await compared.json()) as Alignment
        if (alive.current && !abort.signal.aborted) setComparison(data)
      } else onText(result.text, autoSend)
    } catch {
      if (!abort.signal.aborted && alive.current) setError('recognise')
    } finally {
      if (transcription.current === abort) {
        transcription.current = null
        if (alive.current) setPhase('')
      }
    }
  }
  async function record(practice: boolean) {
    if (
      !consent ||
      (!practice && !status.recognition) ||
      recording.current ||
      acquiring.current ||
      transcription.current
    )
      return
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setError('unsupported')
      return
    }
    stopPlayback()
    setError('')
    setPhase('permission')
    acquiring.current = true
    const target = practice ? reference.trim() : null
    if (practice) clearPractice()
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1 },
        video: false,
      })
      if (!alive.current) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      const formats = [
        'audio/webm;codecs=opus',
        'audio/ogg;codecs=opus',
        'audio/mp4',
        'audio/webm',
      ]
      const mime = formats.find((f) => MediaRecorder.isTypeSupported(f))
      let recorder: MediaRecorder
      try {
        recorder = new MediaRecorder(
          stream,
          mime ? { mimeType: mime } : undefined,
        )
      } catch {
        stream.getTracks().forEach((t) => t.stop())
        throw Error('unsupported')
      }
      const chunks: Blob[] = []
      const r: Recording = { recorder, stream, discard: false, timer: 0 }
      recording.current = r
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data)
      }
      recorder.onerror = () => {
        r.discard = true
        stopRecord(true)
        setError('record')
      }
      recorder.onstop = async () => {
        window.clearTimeout(r.timer)
        stream.getTracks().forEach((t) => t.stop())
        if (recording.current === r) recording.current = null
        if (r.discard || !alive.current) return
        const blob = new Blob(chunks, {
          type: (recorder.mimeType || chunks[0]?.type || 'audio/webm').split(
            ';',
          )[0],
        })
        if (!blob.size) {
          setError('record')
          setPhase('')
          return
        }
        if (target !== null) {
          setTake({ blob, url: URL.createObjectURL(blob), target })
          setPhase('')
          return
        }
        await transcribe(blob, null)
      }
      recorder.start()
      r.timer = window.setTimeout(() => stopRecord(), practice ? 15000 : 25000)
      setPhase('recording')
    } catch {
      if (recording.current) stopRecord(true)
      if (alive.current) {
        setError('permission')
        setPhase('')
      }
    } finally {
      acquiring.current = false
    }
  }
  function practice(text: string) {
    setReference(text.slice(0, 500))
    clearPractice()
    setPracticeOpen(true)
  }
  function clearPractice() {
    setHeard(null)
    setComparison(null)
    setTake(null)
  }
  function resetPractice() {
    clearPractice()
    setReference(defaultPhrase)
    setPracticeOpen(false)
  }
  return {
    status,
    voice,
    setVoice,
    speed,
    setSpeed,
    auto,
    setAuto,
    autoSend,
    setAutoSend,
    consent,
    setConsent,
    phase,
    error,
    reference,
    setReference,
    heard,
    comparison,
    practiceOpen,
    setPracticeOpen,
    play,
    stopPlayback,
    record,
    stopRecord,
    practice,
    clearPractice,
    resetPractice,
    take,
    transcribe,
  }
}
export type Speech = ReturnType<typeof useSpeech>

export function VoiceSettings({
  s,
  lang,
  disabled,
}: {
  s: Speech
  lang: Language
  disabled: boolean
}) {
  const hu = lang === 'hu'
  const available = s.status.voices.length > 0 || s.status.recognition
  return (
    <details className="voice-settings">
      <summary>{hu ? 'Hangbeállítások' : 'Voice settings'}</summary>
      {!available && (
        <p className="muted">
          {hu
            ? 'A helyi hangmodellek nem elérhetők.'
            : 'Local speech models are unavailable.'}
        </p>
      )}
      {!!s.status.voices.length && (
        <>
          <label className="tutor-setting">
            {hu ? 'Hang' : 'Voice'}
            <select
              aria-label={hu ? 'Hang' : 'Voice'}
              value={s.voice}
              disabled={disabled}
              onChange={(e) => s.setVoice(e.target.value as Voice)}
            >
              {s.status.voices.includes('anna') && (
                <option value="anna">Anna · {hu ? 'női' : 'female'}</option>
              )}
              {s.status.voices.includes('imre') && (
                <option value="imre">Imre · {hu ? 'férfi' : 'male'}</option>
              )}
            </select>
          </label>
          <label className="tutor-setting">
            {hu ? 'Beszédtempó' : 'Speech speed'}
            <select
              aria-label={hu ? 'Beszédtempó' : 'Speech speed'}
              value={s.speed}
              disabled={disabled}
              onChange={(e) => s.setSpeed(Number(e.target.value))}
            >
              <option value="0.75">0.75×</option>
              <option value="0.85">{hu ? 'Lassú' : 'Slow'} · 0.85×</option>
              <option value="1">{hu ? 'Normál' : 'Normal'} · 1×</option>
              <option value="1.15">{hu ? 'Gyors' : 'Fast'} · 1.15×</option>
            </select>
          </label>
          <label className="voice-check">
            <input
              type="checkbox"
              checked={s.auto}
              disabled={disabled}
              onChange={(e) => s.setAuto(e.target.checked)}
            />
            {hu ? 'Válaszok felolvasása' : 'Read replies aloud'}
          </label>
        </>
      )}
      {s.status.recognition && (
        <label className="voice-check">
          <input
            type="checkbox"
            checked={s.autoSend}
            disabled={disabled}
            onChange={(e) => s.setAutoSend(e.target.checked)}
          />
          {hu
            ? 'Az átírt üzenet automatikus küldése'
            : 'Send recognised speech automatically'}
        </label>
      )}
    </details>
  )
}

export function VoiceComposer({
  s,
  lang,
  disabled,
}: {
  s: Speech
  lang: Language
  disabled: boolean
}) {
  const hu = lang === 'hu'
  const capturing = ['permission', 'recording', 'transcribing'].includes(
    s.phase,
  )
  const speakBusy = s.phase === 'synthesising' || s.phase === 'speaking'
  const t = hu
    ? {
        record: 'Mikrofon',
        stop: 'Felvétel befejezése',
        cancel: 'Mégse',
        play: 'Meghallgatás',
        practice: 'Kiejtés gyakorlása',
        consent:
          'Engedélyezem a mikrofon használatát a helyi átíráshoz. A hangot nem mentjük.',
        working: 'Helyi átírás…',
        recording: 'Felvétel folyamatban (legfeljebb 25 mp)',
        permission: 'Mikrofonengedély…',
        reference: 'Gyakorlómondat',
        heard: 'Felismert szöveg',
        note: 'Az átírás eltéréseit mutatjuk. Ez nem fonéma- vagy kiejtési pontszám.',
        tips: 'Hallgasd meg újra a mintát. Figyelj az á–a, é–e, ö–ő, ü–ű és a rövid–hosszú magánhangzókra.',
        error:
          'A hangművelet nem sikerült. Ellenőrizd a mikrofont vagy próbáld újra.',
        silence: 'Nem ismertünk fel beszédet. Próbáld újra.',
        stopAudio: 'Hang leállítása',
      }
    : {
        record: 'Speak',
        stop: 'Finish recording',
        cancel: 'Discard recording',
        play: 'Listen to reference',
        practice: 'Pronunciation practice',
        consent:
          'Allow microphone recording for local transcription. Audio is not saved.',
        working: 'Transcribing locally…',
        recording: 'Recording (up to 25 seconds)',
        permission: 'Waiting for microphone permission…',
        reference: 'Practice phrase',
        heard: 'Recognised speech',
        note: 'This compares the recognised words with your reference. It is not a phoneme-level pronunciation score.',
        tips: 'Listen to the reference again. Pay attention to a–á, e–é, ö–ő, ü–ű and short versus long vowels.',
        error:
          'Speech could not be processed. Check microphone permissions or try again.',
        silence: 'No speech was recognised. Try again.',
        stopAudio: 'Stop audio',
      }
  return (
    <div className="voice-box">
      {
        <label className="voice-check">
          <input
            type="checkbox"
            checked={s.consent}
            disabled={capturing || disabled}
            onChange={(e) => {
              s.setConsent(e.target.checked)
              if (!e.target.checked) s.clearPractice()
            }}
          />
          {t.consent}
        </label>
      }
      <div className="voice-toolbar">
        {s.status.recognition && !capturing && (
          <button
            type="button"
            className="voice-button"
            disabled={!s.consent || disabled}
            onClick={() => void s.record(false)}
          >
            🎙 {t.record}
          </button>
        )}
        {s.phase === 'recording' && (
          <>
            <button
              type="button"
              className="action"
              onClick={() => s.stopRecord()}
            >
              {t.stop}
            </button>
            <button
              type="button"
              className="text-button"
              onClick={() => s.stopRecord(true)}
            >
              {t.cancel}
            </button>
          </>
        )}
        {speakBusy && (
          <button
            type="button"
            className="text-button"
            onClick={s.stopPlayback}
          >
            {t.stopAudio}
          </button>
        )}
        {capturing && (
          <span role="status" className="muted">
            {s.phase === 'recording'
              ? t.recording
              : s.phase === 'permission'
                ? t.permission
                : t.working}
          </span>
        )}
      </div>
      {!!s.error && (
        <p role="alert" className="chat-error">
          {s.error === 'clipping'
            ? hu
              ? 'Túl hangos a felvétel. Próbáld meg távolabbról!'
              : 'The recording is distorted. Move away from the microphone and try again.'
            : s.error === 'uncertain'
              ? hu
                ? 'Bizonytalan az átírás. Próbáld meg újra!'
                : 'The transcription is uncertain. Please try again.'
              : s.error === 'silence'
                ? t.silence
                : t.error}
        </p>
      )}
      {
        <details
          open={s.practiceOpen}
          onToggle={(e) => {
            s.setPracticeOpen(e.currentTarget.open)
            if (!e.currentTarget.open) s.clearPractice()
          }}
          className="practice-box"
        >
          <summary>{t.practice}</summary>
          <label className="tutor-setting">
            {t.reference}
            <textarea
              rows={2}
              maxLength={500}
              disabled={capturing || disabled}
              value={s.reference}
              onChange={(e) => {
                s.setReference(e.target.value)
                s.clearPractice()
              }}
            />
          </label>
          <div className="voice-toolbar">
            {!!s.status.voices.length && (
              <button
                type="button"
                className="voice-button"
                disabled={capturing || disabled || !s.reference.trim()}
                onClick={() => void s.play(s.reference)}
              >
                {t.play}
              </button>
            )}
            {!capturing && (
              <button
                type="button"
                className="voice-button"
                disabled={!s.consent || disabled || !s.reference.trim()}
                onClick={() => void s.record(true)}
              >
                {hu ? 'Mondd el' : 'Repeat phrase'}
              </button>
            )}
          </div>
          <p className="muted">
            {hu
              ? 'Legfeljebb 15 másodperc. Mikrofon nélkül mondd el a társadnak, majd hallgassátok meg a mintát!'
              : 'Up to 15 seconds. Without a microphone, say it to a partner and compare with the example.'}
          </p>
          {s.take && (
            <div className="voice-toolbar">
              <audio
                controls
                aria-label={hu ? 'Saját felvétel' : 'Your recording'}
                style={{ maxWidth: '100%' }}
                src={s.take.url}
              />
              {s.status.recognition && (
                <button
                  className="voice-button"
                  type="button"
                  disabled={capturing || disabled || !s.consent}
                  onClick={() => {
                    if (s.take) void s.transcribe(s.take.blob, s.take.target)
                  }}
                >
                  {hu ? 'Mit mondtam?' : 'Check what I said'}
                </button>
              )}
              <button
                type="button"
                disabled={capturing}
                className="text-button"
                onClick={s.clearPractice}
              >
                {t.cancel}
              </button>
            </div>
          )}
          {s.heard !== null && (
            <div className="pronunciation-result">
              <strong>{t.heard}</strong>
              <p lang="hu">{s.heard}</p>
              {s.comparison && (
                <div className="word-alignment">
                  {s.comparison.words.map((w, i) => (
                    <span className={'word-' + w.kind} key={i} lang="hu">
                      {w.kind === 'match'
                        ? w.target
                        : w.kind === 'missing'
                          ? w.target + ' → —'
                          : w.kind === 'extra'
                            ? '— → ' + w.heard
                            : w.target + ' → ' + w.heard}
                    </span>
                  ))}
                </div>
              )}
              <button
                type="button"
                className="text-button"
                onClick={s.clearPractice}
              >
                {hu
                  ? 'Mást mondtam, újrapróbálom'
                  : 'That’s not what I said · Try again'}
              </button>
              <p className="muted">{t.note}</p>
              <p className="muted">{t.tips}</p>
            </div>
          )}
        </details>
      }
    </div>
  )
}
