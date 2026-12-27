import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/fraunces'
import {
  initialLanguage,
  parseRoute,
  sections,
  titles,
  type Language,
  type Route,
  type Section,
} from './navigation'
import { Access } from './Access'
import { Course } from './Course'
import { Chat } from './Chat'
import { Guide } from './Guide'
import { Grammar } from './Grammar'
import './style.css'

function Emblem({ name }: { name: Section }) {
  return (
    <svg className="emblem" aria-hidden="true" viewBox="0 0 96 84">
      <use href={'/sections.svg#' + name} width="96" height="84" />
    </svg>
  )
}

function Masthead({
  page,
  lang,
  onLanguage,
}: {
  page: Route['page']
  lang: Language
  onLanguage: (l: Language) => void
}) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const header = useRef<HTMLElement>(null)
  const t = titles[lang]
  const hu = lang === 'hu'

  useEffect(() => {
    if (!open) return
    function dismiss(e: Event) {
      if (!header.current?.contains(e.target as Node)) setOpen(false)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false)
        button.current?.focus()
      }
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  return (
    <header ref={header}>
      <div className="masthead">
        <a
          href="#/"
          className="brand"
          aria-label={'Magyarul · ' + t.home}
          onClick={() => setOpen(false)}
        >
          <img src="/tulip.svg" alt="" />
          <span lang="hu">Magyarul</span>
        </a>
        {page !== 'home' && (
          <>
            <button
              className="menu-trigger"
              ref={button}
              aria-label={hu ? 'Menü' : 'Menu'}
              aria-controls="sections"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
            >
              <svg
                width="24"
                height="24"
                aria-hidden="true"
                viewBox="0 0 24 24"
              >
                <path
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  d={open ? 'M5 5l14 14M5 19 19 5' : 'M3 5h18M3 12h18M3 19h18'}
                />
              </svg>
            </button>
            <nav
              id="sections"
              className={open ? 'sections open' : 'sections'}
              aria-label={hu ? 'Főmenü' : 'Main menu'}
            >
              <a className="menu-home" href="#/" onClick={() => setOpen(false)}>
                {t.home}
              </a>
              {sections.map((s) => (
                <a
                  href={'#/' + s}
                  key={s}
                  aria-current={page === s ? 'page' : undefined}
                  onClick={() => setOpen(false)}
                >
                  {t[s]}
                </a>
              ))}
            </nav>
          </>
        )}
        <div
          role="group"
          aria-label={hu ? 'A felület nyelve' : 'Interface language'}
          className="languages"
        >
          {(['en', 'hu'] as const).map((code) => (
            <button
              key={code}
              lang={code}
              aria-label={code === 'en' ? 'English' : 'Magyar'}
              aria-pressed={code === lang}
              onClick={() => onLanguage(code)}
            >
              {code.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
    </header>
  )
}

function Welcome({ lang }: { lang: Language }) {
  const second = lang === 'en' ? 'hu' : 'en'
  return (
    <>
      <section className="welcome" aria-labelledby="greeting">
        <div className="salute">
          <div className="thread" aria-hidden="true" />
          <h1 lang="hu" id="greeting">
            Isten hozott!
          </h1>
          <p>
            {lang === 'en' ? 'Welcome to Magyarul' : 'Örülünk, hogy itt vagy!'}
          </p>
        </div>
        <img
          src="/folk.svg"
          className="birds"
          alt=""
          width="440"
          height="360"
        />
      </section>
      <nav
        className="destinations"
        aria-label={lang === 'en' ? 'Main menu' : 'Főmenü'}
      >
        {sections.map((s) => (
          <a
            key={s}
            href={'#/' + s}
            aria-label={titles[lang][s]}
            className={'to-' + s}
          >
            <Emblem name={s} />
            <span className="names">
              <strong>{titles[lang][s]}</strong>
              <span lang={second}>{titles[second][s]}</span>
            </span>
          </a>
        ))}
      </nav>
      <div className="flourish" aria-hidden="true">
        <img src="/sprig.svg" alt="" width="116" height="34" />
      </div>
    </>
  )
}

function Screen({ route, lang }: { route: Route; lang: Language }) {
  const { page, item } = route
  if (page === 'home') return <Welcome lang={lang} />
  return (
    <div className="inside">
      <a href="#/" className="back">
        ← {titles[lang].home}
      </a>
      <div className="page-title">
        <Emblem name={page} />
        <h1>{titles[lang][page]}</h1>
      </div>
      {page === 'grammar' ? (
        <Grammar lang={lang} item={item} />
      ) : page === 'lessons' ? (
        <Course lang={lang} item={item} />
      ) : page === 'chat' ? (
        <Chat lang={lang} />
      ) : (
        <Guide lang={lang} collection={page} item={item} key={page} />
      )}
    </div>
  )
}

function App() {
  const [lang, setLanguage] = useState(initialLanguage)
  const [route, setRoute] = useState(() => parseRoute(location.hash))
  const main = useRef<HTMLElement>(null)
  useEffect(() => {
    function update() {
      setRoute(parseRoute(location.hash))
    }
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  useEffect(() => {
    document.documentElement.lang = lang === 'hu' ? 'hu' : 'en-GB'
    const label = titles[lang][route.page]
    document.title = label + ' · Magyarul'
  }, [lang, route])
  useEffect(() => {
    main.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [route])

  function choose(l: Language) {
    setLanguage(l)
    try {
      localStorage.setItem('magyarul.language', l)
    } catch {
      /* In-memory choice still works. */
    }
  }
  return (
    <Access lang={lang}>
      <Masthead
        key={route.page}
        page={route.page}
        lang={lang}
        onLanguage={choose}
      />
      <main
        ref={main}
        tabIndex={-1}
        className={route.page === 'home' ? 'home' : 'interior'}
      >
        <Screen route={route} lang={lang} />
      </main>
    </Access>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
