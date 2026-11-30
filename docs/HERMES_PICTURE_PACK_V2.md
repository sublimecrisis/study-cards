# Hermes picture pack v2 — spec + Mac mini notes

Picture packs add pictures and short captions to Study Cards. Since 2026-11-30 the app reads **v2 packs**: Hermes downloads, resizes and **embeds** each picture, so pictures can come from any source (the app no longer downloads anything itself).

## Mac mini: what to update (do these in order)
1. **Pull the app repo:**
   - `cd` to the study-cards checkout on the mini, then run `git pull`.
   - The app side is already live: commits `00d4851` (packs v2) and `ced5623` (Stats charts).
2. **Update the Hermes `study-cards-pictures` skill to this spec.** The steps below replace the Wikimedia-only search and the URL-only output.
3. **API keys.** Paul creates these himself and pastes them into Hermes's environment on the mini. Never put them in a pack, the repo, chat or Discord.
   - `PEXELS_API_KEY`: free, from pexels.com/api.
   - `PIXABAY_API_KEY`: free, from pixabay.com/api/docs.
   - Openverse and Wikimedia need no key.
4. **Tools on the mini:** `ffmpeg` for GIFs. For stills, ffmpeg or `sips` (built into macOS).
5. **Test:**
   - Make a pack for about 10 cards, including 2 that Paul flagged.
   - Import it on the test copy (port 5175, signed out) first, then on Paul's live account: Import → 🖼 Picture packs.
   - Check the result line: "Added N pictures (M replaced a flagged one)".

## Input
`study-cards-for-hermes.json` (Import → Export cards for Hermes) contains, for each card: `id, course, set, term, definition, hasImage, hasCaption`.

**Paul's flags:** a card flagged in Scroll (⚐) usually means the picture, GIF or emoji doesn't match well. Treat flagged cards that have an imported picture as candidates for `replace: true`. The export doesn't include flags yet; Paul can list them, or add `needsCheck` to the export as a small follow-up.

## Output
`study-cards-picture-pack.json`:

```json
{ "kind": "study-cards-picture-pack", "version": 2, "items": [
  { "id": "<card id>", "term": "...", "definition": "...",
    "caption": "one punchy line, max 140 chars (optional)",
    "image_data": "data:image/jpeg;base64,....",
    "source": "https://<page the picture came from>",
    "author": "<creator name>", "license": "CC BY 4.0",
    "provider": "openstax | wikimedia | openverse | pexels | pixabay",
    "replace": false }
] }
```

App rules (enforced in `app/src/picturePack.ts`):
- **`image_data`:** must be `data:image/(jpeg|png|webp|gif);base64,…` and at most **4 MB decoded**. Anything else is rejected. No SVG; rasterize it to PNG first.
- **Stills** are shrunk to 800 px by the app. **GIFs** are kept as they are, so they stay animated.
- **`replace: true`** swaps a card's picture **only if that picture came from an earlier pack**. Paul's own pictures are never replaced.
- **`source`:** must be `https://`. Otherwise the credit shows as text with no link.
- **Card matching:** by `id`. Without one, by term + definition (twins in other chapters get the picture too), else by a unique term.
- **v1 packs** (`image_url` from Wikimedia) still work.

## Where to search (in this order)
1. **Anatomy and physiology** (muscles, bones, systems, syndromes):
   - OpenStax *Anatomy & Physiology* figures (CC BY 4.0; many are mirrored on Wikimedia Commons as `1xxx ….png`).
   - Wikimedia **"Category:Animations of human muscles from Anatomography"** (rotating 3D, CC BY-SA 2.1 jp).
   - Gray's Anatomy plates (public domain).
2. **Openverse API** (`api.openverse.org/v1/images/?q=…&license_type=commercial,modification`, no key). It searches Wikimedia, Flickr and other collections. Allowed licenses: CC0, PDM, BY, BY-SA. Skip NC and ND.
3. **Pexels** (`api.pexels.com/v1/search`, header `Authorization: $PEXELS_API_KEY`): people, gym, exercise, food, lifestyle. Credit "Photo: <photographer> · Pexels".
4. **Pixabay** (`pixabay.com/api/?key=$PIXABAY_API_KEY&q=…&safesearch=true`): photos and illustrations. Credit "<user> · Pixabay".
   - Pixabay does not allow hotlinking. Downloading and embedding is fine, which is what v2 does.

## Picking the picture (quality bar Paul cares about)
- It must **show the card's concept**: the actual muscle, posture or tool. A loose mood picture doesn't count.
- If no picture clearly fits, **leave the card without one.** A wrong picture is worse than none.
- **No text that gives away the answer**: no labels naming the term on the question side. Labels are fine when they explain (pictures go on the answer side).
- **People:** no children, nothing sensitive or embarrassing, no identifiable private person in a bad light.
- **Plenty of women (Paul asked, 2026-11-30):** when a card shows people doing something (training, coaching,
  exercising, analysts at a SOC desk, negotiating, facial expressions), pick a woman doing it at least half the time.
  Adults only, normal workout or work clothes, the activity must be the point of the picture. Pexels/Pixabay help here.
- **Real photos** with drawing on top beat clip art; animations beat stills for Scroll.

## Resizing
- **Stills:**
  - longest side 1000 px
  - JPEG quality about 80 (PNG only for line drawings)
  - under 400 KB
- **GIFs:**
  - Target ≤ 2 MB, hard limit 4 MB.
  - ffmpeg: `ffmpeg -i in.gif -vf "fps=12,scale=300:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=64[p];[b][p]paletteuse=dither=bayer" out.gif`
  - If it's still too big, lower `fps` to 8 or the width to 260.
  - Check the result still clearly shows the highlighted part.

## Captions (optional)
- One line, at most 140 characters, plain words, accurate.
- Never contradict the card.
- No made-up facts. If unsure, leave it out.

## Size of one pack
- Embedded pictures make packs big.
- Keep each pack **under about 60 MB** (roughly 150 stills or 30 GIFs). Split into several packs if needed.

## Wikimedia throttling (seen on both Macs, 2026-11-30)
Wikimedia returns **HTTP 429** after a burst of requests, and large originals (10–15 MB GIFs) download slowly.
- **Identify yourself:** send a descriptive `User-Agent` (e.g. `study-cards-pictures/2.0 (personal study app)`). Generic agents get throttled sooner.
- **Batch the API:** one request with up to 50 `titles` and `prop=imageinfo&iiprop=url|size|extmetadata` instead of one call per file.
- **Pace yourself:** about 1 request per second. On a 429, honour `Retry-After` (or wait 30 s, 60 s, 120 s), then retry at most 4 times.
- **Prefer thumbnails:** download `thumburl` (request `iiurlwidth=1000`; for a GIF, `iiurlwidth=300` gives an animated thumbnail) instead of the full original.
- **Spread searches** across OpenStax, Openverse, Pexels and Pixabay so no single site gets hammered. Cache what you've already fetched between runs.

## Next jobs for the Mac mini (queued 2026-11-30)
1. **Install this v2 skill** and add the Pexels and Pixabay keys (see the top of this file).
2. **Picture pass for the other courses**, one pack per course, NASM-style quality bar:
   - CompTIA CySA+: diagrams of concepts (network, SIEM, kill chain, CVSS) rather than stock "hacker" photos.
   - Body Language & Micro Expressions: real photos of people showing the cue (Pexels and Pixabay are strong here). The cue must actually be visible.
   - Game Theory: real-world scenes (auctions, negotiations, traffic, sports) plus the existing drawn payoff tables.
3. **Fix Paul's flagged Scroll cards:** a better picture or GIF with `replace: true`.
4. **Muscle gallery:** done from the MacBook on 2026-11-30 (NASM CPT7 → "Muscle gallery" set). Only add pictures for muscles that still have none.
5. **Also for the mini:**
   - pictures for the existing NASM cards about one muscle (e.g. "Rotator cuff muscles", "Infraspinatus in different roles", "What the diaphragm does during breathing"); reuse the Muscle gallery's pictures where they fit
   - Paul's 3 picture-flagged NASM cards: Exercise metabolism, Cardiorespiratory system, Adherence

**Lesson from the muscle gallery:** a picture on the answer side is also shown with "definition → name" questions. A printed label that names the muscle gives the answer away, so blur or white it out, or pick an unlabelled picture.
