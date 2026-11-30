/**
 * Giphy search for the Scroll feed. GIFs are shown live from Giphy (never stored) with
 * "Powered by GIPHY", as Giphy's API terms ask. Results are cached per search for the
 * session, so a whole feed uses a few dozen API calls at most.
 */
const cache = new Map<string, Promise<string[]>>()

interface GiphyResult { images?: { fixed_height?: { webp?: string; url?: string } } }

export function giphySearch(key: string, q: string, rating: 'g' | 'pg-13' | 'r' = 'g'): Promise<string[]> {
  const k = `${key}|${q}|${rating}`
  let p = cache.get(k)
  if (!p) {
    const url = `https://api.giphy.com/v1/gifs/search?${new URLSearchParams({ api_key: key, q, limit: '25', rating, lang: 'en' })}`
    p = fetch(url)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j: { data?: GiphyResult[] }) =>
        (j.data ?? []).map((d) => d.images?.fixed_height?.webp || d.images?.fixed_height?.url || '').filter(Boolean),
      )
      .catch(() => {
        cache.delete(k) // try again next time (e.g. offline)
        return []
      })
    cache.set(k, p)
  }
  return p
}

/** Searches shown as a reward when a combo multiplier kicks in. */
export const CELEBRATE = ['nailed it', 'you got this', 'celebrate', 'mind blown', 'lets go', 'smart']
