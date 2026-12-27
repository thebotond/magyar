import { useState, useEffect, type ReactNode } from 'react'
import type { Language } from './navigation'
import { local } from './net'
let csrf = ''
const http = window.fetch.bind(window)
window.fetch = async (input, init) => {
  const url = new URL(
    input instanceof Request ? input.url : String(input),
    location.href,
  )
  if (url.origin !== location.origin || !url.pathname.startsWith('/api/v1/'))
    return http(input, init)
  const headers = new Headers(init?.headers)
  if (csrf && init?.method && init.method !== 'GET')
    headers.set('X-Magyarul-CSRF', csrf)
  const response = await http(input, { ...init, headers })
  if (response.status === 401 && !url.pathname.endsWith('/login'))
    window.dispatchEvent(new Event('renew-login'))
  return response
}
export function Access({
  lang,
  children,
}: {
  lang: Language
  children: ReactNode
}) {
  const hu = lang === 'hu'
  const [signed, set] = useState(false),
    [wait, loading] = useState(true),
    [configured, ready] = useState(true),
    [error, fail] = useState(''),
    [password, type] = useState(''),
    [renew, show] = useState(false)
  useEffect(() => {
    let active = true
    const expired = () => show(true)
    window.addEventListener('renew-login', expired)
    local<{ configured: boolean; csrf: string | null }>('/session')
      .then((v) => {
        if (active) {
          csrf = v.csrf || ''
          set(!!csrf)
          ready(v.configured)
        }
      })
      .catch(() => fail('network'))
      .finally(() => {
        if (active) loading(false)
      })
    return () => {
      active = false
      window.removeEventListener('renew-login', expired)
    }
  }, [])
  async function enter() {
    loading(true)
    fail('')
    try {
      csrf = (await local<{ csrf: string }>('/login', { password })).csrf
      type('')
      set(true)
      show(false)
    } catch (e) {
      fail(e instanceof Error ? e.message : 'network')
    } finally {
      loading(false)
    }
  }
  async function leave() {
    try {
      await local('/logout', {})
    } catch {
      if (
        !confirm(
          hu
            ? 'Megszakadt a kapcsolat. Bezárod a nézetet?'
            : 'Could not reach the host to revoke this session. Close this view?',
        )
      )
        return
    }
    csrf = ''
    sessionStorage.removeItem('magyarul.course')
    location.replace('#/')
    location.reload()
  }
  const login = (
    <form
      className="panel sign-in"
      onSubmit={(e) => {
        e.preventDefault()
        void enter()
      }}
    >
      <h2>{hu ? 'Bejelentkezés' : 'Sign in'}</h2>
      {!configured ? (
        <p>
          {hu
            ? 'Állíts be jelszót az otthoni gépen.'
            : 'Set your password on the home PC first.'}{' '}
          <code>cd ~/magyarul && make password</code>
        </p>
      ) : (
        <>
          <label htmlFor="password">
            {hu ? 'Magyarul-jelszó' : 'Magyarul password'}
          </label>
          <input
            type="password"
            autoComplete="current-password"
            id="password"
            maxLength={256}
            value={password}
            onChange={(e) => type(e.target.value)}
            required
          />
          <button className="action" disabled={wait || !password}>
            {hu ? 'Belépés' : 'Sign in'}
          </button>
        </>
      )}
      {error && (
        <p role="alert">
          {error === '429'
            ? hu
              ? 'Várj egy percet!'
              : 'Wait a minute before trying again.'
            : error === '401'
              ? hu
                ? 'Hibás jelszó.'
                : 'Incorrect password.'
              : hu
                ? 'Ellenőrizd a kapcsolatot!'
                : 'Check your connection and try again.'}
        </p>
      )}
      {renew && (
        <button type="button" onClick={leave}>
          {hu ? 'Kijelentkezés' : 'Sign out'}
        </button>
      )}
    </form>
  )
  if (!signed) return wait && !error ? <p role="status">…</p> : login
  return (
    <>
      {renew && login}
      <div hidden={renew}>
        {children}
        <div className="signout">
          <button className="text-button" onClick={leave}>
            {hu ? 'Kijelentkezés' : 'Sign out'}
          </button>
        </div>
      </div>
    </>
  )
}
