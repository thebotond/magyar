import { flushSync } from 'react-dom'
import { note, uid } from './net'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ScriptedChat } from './ScriptedChat'
import type { Language } from './navigation'
import {
  ask,
  cancelInference,
  defaults,
  type Exchange,
  type Settings,
  type Reply,
  type Support,
} from './tutor'
import { LearnerPanel, useLearner } from './learner'
import { VoiceComposer, VoiceSettings, useSpeech, type Speech } from './voice'
import './tutor.css'

const labels = {
  en: {
    free: 'Conversation',
    guided: 'Role-play',
    writing: 'Writing desk',
    offline: 'Scripted practice',
    level: 'Level',
    beginner: 'Beginner · A1',
    elementary: 'Elementary · A2',
    intermediate: 'Intermediate · B1',
    support: 'Tutor support',
    english: 'English help',
    hungarian: 'Hungarian help',
    none: 'Hungarian only',
    model_choice: 'Model preference',
    automatic: 'Automatic',
    fast: 'Fast · Gemma 26B',
    large: 'Larger · Gemma 31B',
    response_length: 'Reply length',
    concise: 'Concise',
    balanced: 'Adaptive',
    detailed: 'Detailed',
    feedback: 'Corrections',
    immediate: 'As we talk',
    after: 'After the exchange',
    on_request: 'On request',
    scene: 'Situation',
    introductions: 'Getting to know someone',
    bakery: 'At a bakery',
    restaurant: 'At a restaurant',
    travel: 'Finding your way',
    home: 'At home',
    shopping: 'Shopping',
    welcome: 'Szia! Beszélgessünk magyarul.',
    freeHint: 'Start with a greeting, a question or any topic you like.',
    guidedHint: 'Choose a situation and start speaking as your character.',
    writingHint:
      'Write a short message in Hungarian. Ask for feedback, grammar help or a natural alternative.',
    message: 'Your message',
    placeholder: 'Írj magyarul…',
    send: 'Send',
    stop: 'Stop',
    reset: 'New conversation',
    working:
      'Preparing a reply… The first reply may take longer while the model loads.',
    review: 'Review my last message',
    suggestion: 'Try saying',
    error: 'Suggested correction',
    alternative: 'Suggested alternative',
    privacy: 'Local AI · Draft language advice',
    unavailable:
      'The local tutor is unavailable. Your draft is still here. Retry or use scripted practice.',
    busy: 'The tutor or GPU is busy. Try again when it is free, or switch to scripted practice.',
    invalid:
      'The model could not produce reliable structured feedback. Try rephrasing your message.',
    disabled:
      'The local tutor is disabled for this installation. Scripted practice is available.',
    stopped: 'Reply stopped. You can try again.',
    apply: 'Revise and retry',
    export: 'Download transcript',
    reviewTitle: 'Review',
    loading: 'Checking local tutor…',
    ready: 'Local tutor available',
    cold: 'Model loads on demand',
    pending: 'Local tutor busy',
  },
  hu: {
    free: 'Beszélgetés',
    guided: 'Szerepjáték',
    writing: 'Írásgyakorlat',
    offline: 'Előre megírt párbeszéd',
    level: 'Szint',
    beginner: 'Kezdő · A1',
    elementary: 'Alapszint · A2',
    intermediate: 'Középszint · B1',
    support: 'Nyelvi segítség',
    english: 'Angol segítség',
    hungarian: 'Magyar segítség',
    none: 'Csak magyarul',
    model_choice: 'Nyelvi modell',
    automatic: 'Automatikus',
    fast: 'Gyors · Gemma 26B',
    large: 'Nagyobb · Gemma 31B',
    response_length: 'Válasz hossza',
    concise: 'Rövid',
    balanced: 'Alkalmazkodó',
    detailed: 'Részletes',
    feedback: 'Javítás',
    immediate: 'Beszélgetés közben',
    after: 'A párbeszéd után',
    on_request: 'Kérésre',
    scene: 'Helyzet',
    introductions: 'Ismerkedés',
    bakery: 'A pékségben',
    restaurant: 'Az étteremben',
    travel: 'Útbaigazítás',
    home: 'Otthon',
    shopping: 'Vásárlás',
    welcome: 'Szia! Beszélgessünk magyarul.',
    freeHint: 'Köszönj, kérdezz, vagy válassz egy témát!',
    guidedHint: 'Válassz egy helyzetet, és szólalj meg a szerepedben!',
    writingHint:
      'Írj egy rövid magyar szöveget, és kérj nyelvtani vagy stilisztikai visszajelzést.',
    message: 'Üzeneted',
    placeholder: 'Írj magyarul…',
    send: 'Küldés',
    stop: 'Leállítás',
    reset: 'Új beszélgetés',
    working:
      'Készül a válasz… Az első válasz a modell betöltése miatt tovább tarthat.',
    review: 'Az utolsó üzenet ellenőrzése',
    suggestion: 'Próbáld így',
    error: 'Javasolt javítás',
    alternative: 'Másik megfogalmazás',
    privacy: 'Helyi AI · Próbaüzem',
    unavailable:
      'A helyi modell nem elérhető. Az üzeneted megmaradt. Próbáld újra, vagy válts a párbeszédre.',
    busy: 'A modell vagy a videókártya foglalt. Próbáld később, vagy válts a párbeszédre.',
    invalid:
      'A modell válasza nem volt ellenőrizhető. Próbáld meg másképp megfogalmazni!',
    disabled:
      'A helyi modell ki van kapcsolva. Az előre megírt párbeszéd elérhető.',
    stopped: 'A válasz leállt. Újra próbálhatod.',
    apply: 'Javítás és újrapróbálás',
    export: 'Beszélgetés letöltése',
    reviewTitle: 'Visszajelzés',
    loading: 'Helyi modell ellenőrzése…',
    ready: 'A helyi modell elérhető',
    cold: 'A modell kérésre töltődik be',
    pending: 'A helyi modell foglalt',
  },
}
type Labels = typeof labels.en
const modes = ['free', 'guided', 'writing', 'offline'] as const
const accents = 'áéíóöőúüűÁÉÍÓÖŐÚÜŰ'.split('')

function ReplyCard({
  reply,
  support,
  t,
  onSuggestion,
  originalMessage,
  speech,
  lang,
  locked,
}: {
  reply: Reply
  support: Support
  t: Labels
  onSuggestion?: (s: string) => void
  originalMessage?: string
  speech: Speech
  lang: Language
  locked: boolean
}) {
  const c = reply.correction
  return (
    <div className="tutor-response">
      <div className="bubble tutor-bubble">
        <p lang="hu">{reply.reply_hu}</p>
        {reply.reply_hu.match(/\[[RT][a-zA-Z0-9_-]+\]/g)?.map((id, i) => (
          <a
            key={i}
            className="text-button"
            href={id.startsWith('[R') ? '#/lessons/reference' : '#/culture'}
          >
            {id} · {lang === 'hu' ? 'Forrás' : 'Reference'}
          </a>
        ))}
        {reply.help_text && support !== 'none' && (
          <p className="reply-help" lang={support === 'english' ? 'en' : 'hu'}>
            {reply.help_text}
          </p>
        )}
      </div>
      {(speech.status.voices.length > 0 || speech.status.recognition) && (
        <div className="voice-toolbar">
          {!!speech.status.voices.length && (
            <button
              className="voice-button"
              type="button"
              disabled={locked}
              onClick={() =>
                void speech.play(
                  reply.reply_hu.replace(/\[[RT][a-zA-Z0-9_-]+\]/g, ''),
                )
              }
            >
              {lang === 'hu' ? 'Meghallgatás' : 'Listen'}
            </button>
          )}
          {speech.status.recognition && (
            <button
              className="text-button"
              type="button"
              disabled={locked}
              onClick={() => speech.practice(reply.reply_hu)}
            >
              {lang === 'hu' ? 'Kiejtés gyakorlása' : 'Practise saying this'}
            </button>
          )}
        </div>
      )}
      {c && (
        <aside className="correction">
          <strong>{c.kind === 'error' ? t.error : t.alternative}</strong>
          <div className="revision">
            <span lang="hu" className={c.kind === 'error' ? 'incorrect' : ''}>
              {c.original}
            </span>
            <span aria-hidden="true">→</span>
            <strong lang="hu">{c.revised}</strong>
          </div>
          <p lang={support === 'english' ? 'en' : 'hu'}>{c.explanation}</p>
          {onSuggestion && originalMessage?.includes(c.original) && (
            <button
              className="text-button"
              onClick={() =>
                onSuggestion(originalMessage.replace(c.original, c.revised))
              }
            >
              {t.apply}
            </button>
          )}
        </aside>
      )}
      {!!reply.suggestions.length && onSuggestion && (
        <div className="reply-suggestions">
          <small>{t.suggestion}</small>
          <div>
            {reply.suggestions.map((s, i) => (
              <button key={i} lang="hu" onClick={() => onSuggestion(s)}>
                {s}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export function Chat({ lang }: { lang: Language }) {
  const t = labels[lang]
  const [settings, setSettings] = useState<Settings>(defaults)
  const [offline, setOffline] = useState(false)
  const [exchanges, setExchanges] = useState<Exchange[]>([])
  const [draft, setDraft] = useState('')
  const [previous, remember] = useState<string | null>(null)
  const [exampleState, setExampleState] = useState('')
  const replaceDraft = (s: string) => {
    remember(draft)
    setDraft(s)
    field.current?.focus()
  }
  async function keep(text: string) {
    if (!learner.profile) return
    try {
      await note(learner.profile, 'chat.' + uid(), text)
      setExampleState(lang === 'hu' ? 'Elmentve' : 'Saved in your notebook')
    } catch {
      setExampleState(lang === 'hu' ? 'Sikertelen mentés' : 'Could not save')
    }
  }
  const learner = useLearner()
  const speech = useSpeech((text, autoSend) => {
    const spoken = text.slice(0, 1200)
    setDraft(spoken)
    if (autoSend) void send('reply', undefined, spoken)
  })
  const capturing = ['permission', 'recording', 'transcribing'].includes(
    speech.phase,
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('loading')
  const [model, setModel] = useState<string | null>(null)
  const active = useRef<AbortController | null>(null)
  const activeId = useRef<string | null>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const log = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const abort = new AbortController()
    fetch('/api/v1/chat/status', { signal: abort.signal, cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        setStatus(data.state)
        setModel(data.model)
      })
      .catch(() => {
        if (!abort.signal.aborted) setStatus('unavailable')
      })
    return () => {
      abort.abort()
      if (activeId.current) cancelInference(activeId.current)
      active.current?.abort()
      active.current = null
      activeId.current = null
    }
  }, [])
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [exchanges, busy])
  const update = <K extends keyof Settings>(key: K, value: Settings[K]) =>
    setSettings((s) => ({ ...s, [key]: value }))
  function cancel() {
    if (activeId.current) cancelInference(activeId.current)
    active.current?.abort()
    active.current = null
    activeId.current = null
    setBusy(false)
    setError('stopped')
  }
  function clearChat() {
    remember(null)
    setExampleState('')
    cancel()
    speech.stopPlayback()
    speech.resetPractice()
    setExchanges([])
    setDraft('')
    setError('')
  }
  function reset() {
    if (
      learner.state === 'unsaved' &&
      !window.confirm(
        lang === 'hu'
          ? 'Elveted a nem mentett párbeszédet?'
          : 'Discard the unsaved conversation?',
      )
    )
      return false
    clearChat()
    learner.newSession()
    return true
  }
  function select(mode: (typeof modes)[number]) {
    if (mode === 'offline') {
      remember(null)
      setExampleState('')
      cancel()
      speech.stopPlayback()
      setOffline(true)
      return
    }
    if (settings.mode !== mode) {
      if (!reset()) return
      update('mode', mode)
    }
    setOffline(false)
  }
  async function send(
    operation: 'reply' | 'review',
    index = exchanges.length - 1,
    spoken?: string,
  ) {
    if (
      busy ||
      active.current ||
      capturing ||
      learner.working ||
      learner.state === 'saving'
    )
      return
    const selected = exchanges[index]
    const message =
      operation === 'review'
        ? selected?.message
        : (spoken ?? draft).trim().normalize('NFC')
    if (!message) return
    if (operation === 'reply' && learner.profile && exchanges.length >= 100) {
      setError('session_limit')
      return
    }
    speech.stopPlayback()
    const controller = new AbortController()
    const requestId = crypto.randomUUID().replaceAll('-', '')
    active.current = controller
    activeId.current = requestId
    setBusy(true)
    setError('')
    const timer = window.setTimeout(() => {
      cancelInference(requestId)
      controller.abort()
    }, 185000)
    try {
      const data = await ask(
        settings,
        operation === 'review' ? exchanges.slice(0, index) : exchanges,
        message,
        operation,
        controller.signal,
        requestId,
      )
      if (active.current !== controller) return
      setModel(data.model)
      setStatus('ready')
      if (operation === 'review') {
        const next = exchanges.map((entry, i) =>
          i === index
            ? {
                ...entry,
                review: { reply: data.reply, support: settings.support },
              }
            : entry,
        )
        setExchanges(next)
        await learner.save(settings, next)
      } else {
        const next = [
          ...exchanges,
          { message, reply: data.reply, support: settings.support },
        ]
        setExchanges(next)
        setDraft('')
        if (speech.auto) void speech.play(data.reply.reply_hu)
        await learner.save(settings, next)
      }
    } catch (e) {
      if (active.current === controller)
        setError(
          controller.signal.aborted
            ? 'stopped'
            : e instanceof Error
              ? e.message
              : 'unavailable',
        )
    } finally {
      clearTimeout(timer)
      if (active.current === controller) {
        active.current = null
        activeId.current = null
        setBusy(false)
        field.current?.focus()
      }
    }
  }
  function typeAccent(letter: string) {
    const el = field.current
    if (!el) return
    const a = el.selectionStart,
      b = el.selectionEnd
    if (draft.length - (b - a) >= 1200) return
    flushSync(() => setDraft(draft.slice(0, a) + letter + draft.slice(b)))
    el.focus()
    el.setSelectionRange(a + 1, a + 1)
  }
  function download() {
    const content = exchanges
      .map((e) =>
        [
          'You: ' + e.message,
          'Magyarul: ' + e.reply.reply_hu,
          e.reply.help_text,
          e.reply.correction &&
            e.reply.correction.original +
              ' → ' +
              e.reply.correction.revised +
              '\n' +
              e.reply.correction.explanation,
          e.review &&
            'Review: ' +
              e.review.reply.reply_hu +
              '\n' +
              (e.review.reply.correction?.explanation || ''),
        ]
          .filter(Boolean)
          .join('\n'),
      )
      .join('\n\n')
    const url = URL.createObjectURL(
      new Blob([content], { type: 'text/plain;charset=utf-8' }),
    )
    const link = document.createElement('a')
    link.href = url
    link.download = 'magyarul-conversation.txt'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  function options<K extends keyof Settings>(
    key: K,
    title: string,
    values: readonly Settings[K][],
  ) {
    return (
      <label className="tutor-setting">
        {title}
        <select
          aria-label={title}
          disabled={
            busy ||
            capturing ||
            learner.working ||
            learner.state === 'saving' ||
            (key === 'scene' && exchanges.length > 0)
          }
          value={settings[key]}
          onChange={(e) => update(key, e.target.value as Settings[K])}
        >
          {values.map((value) => (
            <option value={value} key={value}>
              {t[value as keyof Labels]}
            </option>
          ))}
        </select>
      </label>
    )
  }
  const errorText =
    error === 'session_limit'
      ? lang === 'hu'
        ? 'Kezdj új párbeszédet a mentési határ miatt.'
        : 'Start a new conversation after 100 saved turns.'
      : error === 'disabled'
        ? t.disabled
        : error === 'stopped'
          ? t.stopped
          : error === 'invalid_reply'
            ? t.invalid
            : ['busy', 'gpu_busy', 'port_busy'].includes(error)
              ? t.busy
              : t.unavailable
  const stateText =
    status === 'loading'
      ? t.loading
      : status === 'disabled'
        ? t.disabled
        : status === 'cold'
          ? t.cold
          : status === 'ready'
            ? t.ready
            : ['loading', 'thinking'].includes(status)
              ? t.pending
              : t.unavailable

  return (
    <div className="tutor-suite">
      <div
        className="tutor-modes"
        role="group"
        aria-label={lang === 'en' ? 'Conversation mode' : 'Gyakorlási mód'}
      >
        {modes.map((mode) => (
          <button
            key={mode}
            aria-pressed={offline ? mode === 'offline' : mode === settings.mode}
            onClick={() => select(mode)}
            disabled={
              busy || capturing || learner.working || learner.state === 'saving'
            }
          >
            {t[mode]}
          </button>
        ))}
      </div>
      {offline ? (
        <ScriptedChat lang={lang} />
      ) : (
        <>
          <LearnerPanel
            lang={lang}
            learner={learner}
            disabled={busy || capturing}
            exchanges={exchanges}
            settings={settings}
            onSwitch={clearChat}
            onLoad={(saved) => {
              clearChat()
              setSettings({ ...defaults, ...saved.settings })
              setExchanges(saved.exchanges)
            }}
          />
          <div className="tutor-layout">
            <aside className="panel tutor-controls">
              <img src="/sprig.svg" width="116" height="34" alt="" />
              <p className="model-status" role="status">
                {stateText}
                {model && <small>{model}</small>}
              </p>
              {options('level', t.level, [
                'beginner',
                'elementary',
                'intermediate',
              ])}
              {settings.mode === 'guided' &&
                options('scene', t.scene, [
                  'introductions',
                  'bakery',
                  'restaurant',
                  'travel',
                  'home',
                  'shopping',
                ])}
              {options('support', t.support, ['english', 'hungarian', 'none'])}
              {options('feedback', t.feedback, [
                'immediate',
                'after',
                'on_request',
              ])}
              {options('response_length', t.response_length, [
                'concise',
                'balanced',
                'detailed',
              ])}
              {options('model_choice', t.model_choice, [
                'automatic',
                'fast',
                'large',
              ])}
              <VoiceSettings
                s={speech}
                lang={lang}
                disabled={busy || capturing}
              />
              <button
                className="text-button"
                disabled={busy || capturing || learner.working}
                onClick={reset}
              >
                {t.reset}
              </button>
              <button
                className="text-button"
                disabled={!exchanges.length || busy}
                onClick={download}
              >
                {t.export}
              </button>
            </aside>
            <section className="panel tutor-chat">
              <div className="bar tutor-title">
                <strong>{t[settings.mode]}</strong>
                <span className="muted">
                  {t.privacy} ·{' '}
                  {learner.profile
                    ? lang === 'hu'
                      ? 'Helyi mentés'
                      : 'Local saving'
                    : lang === 'hu'
                      ? 'Vendég, nincs mentés'
                      : 'Guest, no saving'}
                </span>
              </div>
              <div
                className="tutor-log"
                ref={log}
                role="log"
                aria-label={t[settings.mode]}
              >
                {!exchanges.length && (
                  <div className="chat-empty">
                    <h2 lang="hu">{t.welcome}</h2>
                    <p>
                      {settings.mode === 'free'
                        ? t.freeHint
                        : settings.mode === 'guided'
                          ? t.guidedHint
                          : t.writingHint}
                    </p>
                  </div>
                )}
                {exchanges.map((e, i) => (
                  <div className="exchange" key={i}>
                    <div className="bubble user-bubble" lang="hu">
                      {e.message}
                    </div>
                    {settings.feedback !== 'immediate' && !busy && (
                      <button
                        className="text-button review-turn"
                        onClick={() => void send('review', i)}
                      >
                        {lang === 'en'
                          ? 'Review this message'
                          : 'Üzenet ellenőrzése'}
                      </button>
                    )}
                    <ReplyCard
                      reply={e.reply}
                      support={e.support}
                      t={t}
                      originalMessage={e.message}
                      speech={speech}
                      lang={lang}
                      locked={busy || capturing}
                      onSuggestion={
                        i === exchanges.length - 1 && !busy
                          ? replaceDraft
                          : undefined
                      }
                    />
                    {settings.mode === 'writing' && (
                      <div className="compare-writing">
                        <div>
                          <b>{lang === 'hu' ? 'Eredeti' : 'Original'}</b>
                          <p lang="hu">{e.message}</p>
                        </div>
                        <div>
                          <b>{lang === 'hu' ? 'Átdolgozás' : 'Revision'}</b>
                          <p lang="hu">
                            {[
                              e.review?.reply.correction || e.reply.correction,
                            ].map((c) =>
                              c
                                ? e.message.replace(c.original, c.revised)
                                : e.message,
                            )}
                          </p>
                          <button
                            className="text-button"
                            disabled={busy}
                            onClick={() => replaceDraft(e.message)}
                          >
                            {lang === 'hu' ? 'Szerkesztés' : 'Edit original'}
                          </button>
                        </div>
                      </div>
                    )}
                    {learner.profile && (
                      <button
                        className="text-button"
                        onClick={() => keep(e.reply.reply_hu)}
                      >
                        {lang === 'hu' ? 'Mentés a füzetbe' : 'Save example'}
                      </button>
                    )}
                    {e.review && (
                      <div className="review-box">
                        <strong>{t.reviewTitle}</strong>
                        <ReplyCard
                          reply={e.review.reply}
                          support={e.review.support}
                          t={t}
                          originalMessage={e.message}
                          speech={speech}
                          lang={lang}
                          locked={busy || capturing}
                          onSuggestion={!busy ? replaceDraft : undefined}
                        />
                      </div>
                    )}
                  </div>
                ))}
                {busy && (
                  <div className="wait-reply" role="status">
                    {t.working}
                  </div>
                )}
              </div>
              {error && (
                <p className="chat-error" role="alert">
                  {errorText}
                </p>
              )}
              {exchanges.length > 0 && !busy && (
                <button
                  className="text-button"
                  onClick={() => void send('review')}
                >
                  {t.review}
                </button>
              )}
              {exampleState && <span role="status">{exampleState}</span>}
              {previous !== null && (
                <button
                  className="text-button"
                  onClick={() => {
                    setDraft(previous)
                    remember(null)
                  }}
                >
                  {lang === 'hu' ? 'Visszavonás' : 'Undo edit'}
                </button>
              )}
              {error && (
                <a className="text-button" href="#/lessons/reference">
                  {lang === 'hu' ? 'Kisokos' : 'Look up a rule'}
                </a>
              )}
              <VoiceComposer
                s={speech}
                lang={lang}
                disabled={busy || learner.working}
              />
              <form
                className="compose"
                onSubmit={(e: FormEvent) => {
                  e.preventDefault()
                  void send('reply')
                }}
              >
                <label className="sr-only" htmlFor="draft">
                  {t.message}
                </label>
                <textarea
                  id="draft"
                  ref={field}
                  rows={3}
                  value={draft}
                  maxLength={1200}
                  disabled={busy || capturing || learner.working}
                  spellCheck={false}
                  placeholder={t.placeholder}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                      e.preventDefault()
                      void send('reply')
                    }
                  }}
                />
                <div className="compose-tools">
                  <div
                    className="accent-keys"
                    aria-label={
                      lang === 'en' ? 'Hungarian accents' : 'Magyar ékezetek'
                    }
                  >
                    {accents.map((letter) => (
                      <button
                        type="button"
                        disabled={busy || capturing}
                        key={letter}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => typeAccent(letter)}
                      >
                        {letter}
                      </button>
                    ))}
                  </div>
                  {busy ? (
                    <button
                      key="stop"
                      type="button"
                      className="action"
                      onClick={(e) => {
                        e.preventDefault()
                        cancel()
                      }}
                    >
                      {t.stop}
                    </button>
                  ) : (
                    <button
                      key="send"
                      type="submit"
                      className="action"
                      disabled={
                        !draft.trim() ||
                        capturing ||
                        learner.working ||
                        learner.state === 'saving'
                      }
                    >
                      {t.send}
                    </button>
                  )}
                </div>
              </form>
            </section>
          </div>
        </>
      )}
    </div>
  )
}
