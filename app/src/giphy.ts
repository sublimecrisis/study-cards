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

export interface WikiGif { url: string; credit: string; page: string }
const wikiCache = new Map<string, Promise<WikiGif[]>>()
const OK_LICENSE = /^(cc0|public domain|pd|cc by(-sa)?)/i

/**
 * Wikimedia Commons (no key; CORS via origin=*): animated GIFs, or with `still` Commons' hand-picked
 * Featured pictures. Standard-size thumbnails (330px GIFs, 640px stills).
 */
export function wikiGifSearch(q: string, still = false): Promise<WikiGif[]> {
  const ck = `${still ? 's' : 'g'}|${q}`
  let p = wikiCache.get(ck)
  if (!p) {
    const url = `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({
      origin: '*', action: 'query', format: 'json', generator: 'search', gsrnamespace: '6',
      gsrsearch: still ? `${q} incategory:"Featured_pictures_on_Wikimedia_Commons" filetype:bitmap` : `${q} filemime:image/gif`,
      gsrlimit: '20', prop: 'imageinfo', iiprop: 'url|extmetadata|size', iiurlwidth: still ? '640' : '330',
    })}`
    type Page = { title: string; imageinfo?: { thumburl?: string; descriptionurl?: string; size?: number; extmetadata?: Record<string, { value?: string }> }[] }
    p = fetch(url)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j: { query?: { pages?: Record<string, Page> } }) =>
        Object.values(j.query?.pages ?? {}).flatMap((pg) => {
          const ii = pg.imageinfo?.[0]
          const md = ii?.extmetadata ?? {}
          const lic = (md.LicenseShortName?.value ?? '').replace(/<[^>]+>/g, '').trim()
          const artist = (md.Artist?.value ?? '').replace(/<[^>]+>/g, '').trim().slice(0, 40)
          if (!ii?.thumburl || !OK_LICENSE.test(lic) || (!still && (ii.size ?? 0) > 15_000_000)) return []
          return [{ url: ii.thumburl.split('?')[0], credit: `${artist || 'Wikimedia Commons'} · ${lic}`, page: ii.descriptionurl ?? '' }]
        }),
      )
      .catch(() => {
        wikiCache.delete(ck)
        return []
      })
    wikiCache.set(ck, p)
  }
  return p
}

const unsplashCache = new Map<string, Promise<WikiGif[]>>()
const UTM = 'utm_source=study_cards&utm_medium=referral'

/**
 * Unsplash photo search (professional photographers/models; content_filter=high = no nudity).
 * Shown live from Unsplash with "Photo by … on Unsplash", as Unsplash's API guidelines require.
 */
export function unsplashSearch(key: string, q: string): Promise<WikiGif[]> {
  const ck = `${key}|${q}`
  let p = unsplashCache.get(ck)
  if (!p) {
    const url = `https://api.unsplash.com/search/photos?${new URLSearchParams({ query: q, per_page: '30', content_filter: 'high', orientation: 'portrait' })}`
    type Photo = { urls?: { regular?: string }; user?: { name?: string }; links?: { html?: string } }
    p = fetch(url, { headers: { Authorization: `Client-ID ${key}`, 'Accept-Version': 'v1' } })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j: { results?: Photo[] }) =>
        (j.results ?? []).flatMap((ph) =>
          ph.urls?.regular ? [{ url: ph.urls.regular, credit: `Photo by ${ph.user?.name ?? 'Unsplash'} on Unsplash`, page: `${ph.links?.html ?? 'https://unsplash.com'}?${UTM}` }] : [],
        ),
      )
      .catch(() => {
        unsplashCache.delete(ck)
        return []
      })
    unsplashCache.set(ck, p)
  }
  return p
}
