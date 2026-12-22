export type Mode = 'free' | 'guided' | 'writing'
export type Support = 'english' | 'hungarian' | 'none'
export type Feedback = 'immediate' | 'after' | 'on_request'
export type ModelChoice = 'automatic' | 'fast' | 'large'
export type ResponseLength = 'concise' | 'balanced' | 'detailed'
export type Level = 'beginner' | 'elementary' | 'intermediate'
export type Scene = 'bakery' | 'introductions' | 'restaurant' | 'travel' | 'home' | 'shopping'
export type Turn = { role: 'user' | 'assistant'; text: string }
export type Correction = { original: string; revised: string; explanation: string; kind: 'error' | 'alternative' }
export type Reply = { reply_hu: string; help_text: string | null; correction: Correction | null; suggestions: string[] }
export type Exchange = { message: string; reply: Reply; support: Support; review?: {reply: Reply; support: Support} | null }
export interface Settings { mode: Mode; scene: Scene; level: Level; support: Support; feedback: Feedback; response_length: ResponseLength; model_choice: ModelChoice }
export const defaults: Settings = {
  mode: 'free', scene: 'introductions', level: 'beginner', support: 'english', feedback: 'immediate', response_length: 'balanced', model_choice: 'automatic',
}

export function context(exchanges: Exchange[], message: string): Turn[] {
  // Keep complete recent pairs; match the server's context limits.
  let size = message.trim().length
  const history: Turn[] = []
  for (const pair of exchanges.slice(-6).reverse()) {
    const cost = pair.message.length + pair.reply.reply_hu.length
    if (size + cost > 7000) break
    history.unshift({ role: 'user', text: pair.message }, { role: 'assistant', text: pair.reply.reply_hu })
    size += cost
  }
  return history
}

function isReply(value: unknown): value is Reply {
  if (!value || typeof value !== 'object') return false
  const r = value as Reply
  const c = r.correction
  return typeof r.reply_hu === 'string' && !!r.reply_hu.trim() &&
    (r.help_text === null || typeof r.help_text === 'string') &&
    Array.isArray(r.suggestions) && r.suggestions.every(x => typeof x === 'string') &&
    (c === null || (!!c && ['error','alternative'].includes(c.kind) &&
      [c.original,c.revised,c.explanation].every(x => typeof x === 'string' && !!x)))
}

export function cancelInference(requestId: string) {
  // Separate same-origin request so stopping a browser fetch also stops server work.
  void fetch('/api/v1/chat/cancel', { method: 'POST', keepalive: true,
    credentials: 'same-origin', headers: {'X-Magyarul-Request': requestId} }).catch(() => {})
}

export async function ask(settings: Settings, exchanges: Exchange[], message: string,
                          operation: 'reply' | 'review', signal: AbortSignal, requestId: string) {
  const response = await fetch('/api/v1/chat', {
    method: 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...settings, operation, message, request_id: requestId, history: context(exchanges, message) }),
    signal,
  })
  const result = await response.json()
  if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : 'unavailable')
  if (!isReply(result.reply) || typeof result.model !== 'string') throw new Error('invalid_reply')
  return { reply: result.reply as Reply, model: result.model as string }
}
