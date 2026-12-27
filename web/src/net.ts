export const root = '/api/v1'
export async function local<T>(
  path: string,
  data?: unknown,
  method = data === undefined ? 'GET' : 'POST',
): Promise<T> {
  const r = await fetch(root + path, {
    method,
    cache: 'no-store',
    ...(data === undefined
      ? {}
      : {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }),
  })
  if (!r.ok) throw Error(String(r.status))
  return r.json()
}
export const uid = () => crypto.randomUUID().replaceAll('-', '')
export const learnerId = () => sessionStorage.getItem('magyarul.course') || ''
export function note(id: string, tag: string, text: string) {
  return local('/notebook/' + id, { tag, text }, 'PUT')
}
