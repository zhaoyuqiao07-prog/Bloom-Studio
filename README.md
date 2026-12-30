# BLOOM STUDIO

**Pixel Art x Glassmorphism x Interactive 3D Flower Arrangement Platform**

https://bloomstudiopixelbouquet.netlify.app

Live demo (GitHub Pages): https://zhaoyuqiao07-prog.github.io/Bloom-Studio/

The live demo is served from the prebuilt single-file static site in `docs/index.html` (GitHub Pages source: `main` branch `/docs` folder). Rebuild it with `npm run build:docs` whenever copy or code changes.

A working bilingual pixel-art flower studio. Arrange bouquets from 35 individually drawn pixel flowers, choose wrapping paper and ribbon, write or generate a message, and turn the bouquet into a genuinely scannable **SCAN TO BLOOM** 3D voxel-flower QR code. Scanning it opens a public gift page that reconstructs the **original saved bouquet** in 3D, rather than a generic model.

## Quick Start

```bash
npm install
cp .env.example .env     # optional: DeepSeek / Supabase / public base URL
npm run dev              # web http://localhost:5173 + API http://localhost:8787
```

Production build and run:

```bash
npm run build
npm start                # Express serves dist/ and /api on port 8787
```

### Static single-file deployment (Netlify)

Netlify serves static files only, so it cannot run the Express `/api`. `npm run build:static` produces a single self-contained `outputs/bloom-studio-netlify.html` (about 1.9 MB, all JS/CSS/fonts/favicon inlined) that needs no backend:

```bash
npm run build:static     # writes outputs/bloom-studio-netlify.html
```

Upload `outputs/bloom-studio-netlify.html` to Netlify (drag-and-drop or as a publish directory containing only that file). In static mode the app uses hash routing (`#/`, `#/studio`, `#/result/:token`, `#/gift/:token`), so no server rewrite rules are needed. `src/lib/selfContained.ts` packs the entire bouquet (species, colours, positions, rotation, scale, depth, wrapping, ribbon, blooms-in-front flag, message, language, occasion, provider, timestamp) into a compact base64url token embedded directly in the share URL and QR code. Scanning the QR opens `#/gift/:token`, and the client decodes the token to rebuild the exact original 3D bouquet with zero API calls. Message generation uses the same offline inspiration templates as the server fallback.

Tests:

```bash
npm test                 # Vitest: species, QR decode, voxel top-view decode, validation, 3D rebuild, real API process
npm run test:e2e         # real headless Chrome (CDP) end-to-end, including jsQR decoding of rendered screenshots
npm run test:e2e:static  # full chain against the single static HTML (no /api), including jsQR + 3D gift rebuild
                         # requires local Chrome (override with CHROME_PATH)
```

## Features

- **Visual system**: pastel cream palette, frosted-glass UI panels, pixel icons / buttons / backdrops / wrapping paper. Flower sprites never use blur filters and render with `image-rendering: pixelated`.
- **Full bilingual support**: English by default, instant EN / 中文 switching with no reload and no loss of editing progress; language preference is stored in `localStorage`. All pages, flower names, descriptions, hints, errors and message templates are translated.
- **35 pixel flower species**: 12 Focal / 8 Line / 8 Filler / 7 Greenery, each with its own procedural `36 x 48` pixel drawing function, 29-colour palette, colour variants, size, stem length, default scale and bilingual descriptions. No photos, emoji or shared placeholder sprites.
- **Three-column studio**: left flower library (search, category, colour, click to add, drag), centre 900x900 interactive canvas (drag, select, two-finger pinch to scale and twist to rotate, depth, Front / Side / Top views, zoom), right composition / selected-flower / wrapping & ribbon panels.
- **Editing**: every flower is an independent object. Drag, duplicate, delete, reorder front-to-back, undo / redo, reset and clear, with automatic draft recovery. On touch screens, put two fingers on a flower to scale and rotate it directly on the canvas, with a live scale / angle badge; one undo reverts the whole gesture. Trackpad pinch (`Ctrl` + wheel) scales the flower under the cursor. Keyboard shortcuts: arrow keys move, `[` `]` rotate, `+` `-` scale, Delete removes, Esc deselects.
- **Sizes**: Petite / Classic / Grand / Deluxe affect overall scale, wrapping spread and suggested stem count without limiting how many stems you add.
- **Wrapping and ribbon**: Kraft / Ivory / Blush / White / Vintage Newspaper / Transparent paper; Satin / Silk / Cotton / No Ribbon; all support custom colours with live preview. The back layer holds the bouquet while the front paper edge sits below the bloom heads (`y = 616`): blooms stay fully visible above the paper, leaves and stems are tucked inside, and the ribbon bow rests on the paper surface.
- **Blooms-in-front toggle**: the "Blooms in front of paper" switch in the wrapping panel renders each bloom head one layer in front of the paper and bow while stems and leaves stay inside. Persisted with the bouquet and honoured on the result page, gift page and 3D QR palette.
- **AI messages**: write your own or generate one; 9 occasions, 6 tones, both languages, 280-character limit, live preview, regenerate and edit. DeepSeek is called server-side only; when unconfigured or unreachable it falls back to offline inspiration templates.
- **SCAN TO BLOOM**: a real QR matrix mapped to a 3D voxel-flower sculpture. Top view is a scannable orthographic QR; supports 360-degree rotation, zoom, pan, reset, return to Top View and gentle auto-rotation; includes a flat QR fallback and PNG download.
- **Public gift page**: `/gift/:id` reads saved data independently and shows the original bouquet's 3D voxel reconstruction, message card, wrapping, ribbon, size and flower list, with orbit, zoom, top view, default view and auto-rotation.
- **Responsive**: three columns on desktop; at <=900px the studio switches to Flowers / Bouquet / Style mobile tabs; the canvas supports direct two-finger flower scaling and rotation without leaving the canvas, and 3D scenes use touch gestures.

## Routes

| Route | Description |
| --- | --- |
| `/` | Home: hero bouquet, feature overview, three-step flow, real SCAN TO BLOOM pixel QR preview, species gallery |
| `/studio` | Interactive three-column studio; supports `/studio?flower=rose` deep link to add a species |
| `/result/:id` | Generation result: 3D QR sculpture, decode verification badge, share link, flat QR fallback, bouquet details |
| `/gift/:id` | Public scanned gift page: original bouquet 3D reconstruction and message |

## Environment Variables

See `.env.example`:

| Variable | Description |
| --- | --- |
| `PORT` | Express port, default `8787` |
| `PUBLIC_BASE_URL` | Public origin used for share links, e.g. `https://bloom.example.com`. When unset, the QR encodes the current request origin; if that is `localhost`, the result page detects the machine's LAN IPv4 and offers an extra phone-scan QR (works when phone and computer share Wi-Fi). For cross-network or public sharing, set this explicitly. |
| `DEEPSEEK_API_KEY` | Server-side only; without it, message generation uses offline templates |
| `DEEPSEEK_BASE_URL` | Default `https://api.deepseek.com` |
| `DEEPSEEK_MODEL` | Default `deepseek-chat` |
| `SUPABASE_URL` | Enables Supabase persistence when set |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service-role key, server-side only |
| `DATA_FILE` | Local JSON store path, default `server/data/bouquets.json` |

## Persistence

- **Local MVP (default)**: `LocalJsonStore` writes each full bouquet to `server/data/bouquets.json` using a serialised write queue and atomic temp-file rename to avoid concurrent overwrites.
- **Supabase**: `SupabaseStore` reads and writes `id / created_at / data(jsonb)` through REST `/rest/v1/bouquets`. Run [`supabase/schema.sql`](supabase/schema.sql) first, then set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. The table uses RLS with no public policies, so only the server-side service-role key can access it.
- Both implement the same `BouquetStore` interface; switching requires no route changes.

A saved `SavedBouquet` contains: `bouquet_id`, `created_at`, `bouquet_size`, `flowers`, `flower_positions`, `flower_rotations`, `flower_scales`, `flower_colors`, `wrapping_paper`, `ribbon`, `blooms_over_paper`, `message`, `language`, `share_url`, plus `occasion` and `message_provider`.

## QR to 3D Approach

1. `src/lib/qr.ts` generates a real QR matrix with `qrcode` (error correction level M); `share_url = ${PUBLIC_BASE_URL}/gift/${bouquet_id}`.
2. `buildQrTilePlan()` classifies each dark module as `finder` / `timing` / `data`; light modules produce no voxels.
3. `buildQrVoxelScene()` in `src/lib/voxel.ts` turns every dark module into a 3D voxel flower: a dark base grows a stem and leaves topped by a multi-layer volumetric bloom. Stem heights follow a bouquet dome (tall in the centre, shorter toward the edges) with natural variation, so from the side / 3D view the sculpture is a real bouquet rather than a decorated flat tile. Petal colours come from the saved bouquet's flowers; the base uses the wrapping paper and ribbon colours. Every voxel stays strictly within its own module footprint; light modules and a 4-module quiet zone stay completely empty.
4. **Dual mode (3D bouquet and scannable top view at once)**:
   - **3D / free view**: `scanCaps: false` renders only coloured stems, leaves and blooms with a tilted camera, drifting pixel petals and soft contact shadows.
   - **Top scan view**: `scanCaps: true` (default) places an opaque dark cap (`#2B2230`) with a 5x5 dark pixel-flower relief strictly above each module's tallest voxel. An orthographic top-down projection ignores height and sees only x/z, so every dark module reads as a stable high-contrast dark square. Directional light interference is reduced and drifting petals / contact shadows / overlays are hidden in this mode.
5. The top camera uses orthographic projection, resets to `(0, 20, 0.012)` and refits zoom. `tests/unit/qr-voxel-top.test.ts` projects the full voxel scene from above and decodes it directly with `jsQR`.
6. `validateQrMatrix()` checks the matrix; the result page also provides a conventional flat QR via `makeFlatQrDataUrl()` as a print / quick-scan fallback.

Note: the browser-rendered Top View and flat fallback have both passed real `jsQR` decoding (see `npm run test:e2e`). Cross-device scanning with a phone camera still depends on screen brightness, distance, glare and focus; if the QR points to `127.0.0.1` / `localhost`, set `PUBLIC_BASE_URL` to a LAN or public address for other phones.

## Gift Page 3D Reconstruction

`buildGiftVoxelScene(design)` in `src/lib/bouquet3d.ts` reads the saved `flowers`, `bouquet_size`, `wrapping_paper` and `ribbon`:

- **True spatial assembly**: `x / rotation` preserve the left-right fan, `z` layers spread real front-to-back depth, bloom heights follow a dome (tall centre, lower outer rim), and each flower carries a rigid 3x3 orientation matrix with its centre facing outward and upward.
- **Blooms are solid spheres; decorative leaves are thin sheets**: every flower head (Focal / Line / Filler) is a solid 3D voxel sphere (`layeredBloomSphere` / `radialBloomSphere` / `starBloomSphere` / `cupBloomSphere` / `spikeBloomSphere` / `fillerBloomSphere`) with round thickness from every angle. Only decorative foliage and grass (`greenerySpray`) stay thin.
- **Hollow 3D wrapping**: the paper is a tapered cone of 12 surrounding panels with an open cup mouth and overlapping front / back sheets; stems converge inside the cone and rise out through the opening. The ribbon is a 3D band wrapped around the cone with a front bow. Colours, transparency and textures come from the saved data.
- The camera fits the actual voxel bounds (`camera.target / fitHeight / fitWidth`) and defaults to a three-quarter elevated angle to show volume. `InstancedVoxels` batches by colour and supports arbitrary 3D rotation, and explicitly disposes the shared `BoxGeometry` on unmount.

## Project Structure

```text
src/
  components/            brand, pixel sprites, bouquet art, wrapping, 3D scene, studio subcomponents
  data/flowers.ts        29 colours + 35 species with individual drawing functions
  data/options.ts        sizes, paper, ribbon, occasions, tones, starter bouquet
  hooks/useBouquetStudio.ts  editing state, history stack, draft persistence
  i18n/                  bilingual dictionary and context
  lib/                   pixel / qr / voxel / bouquet3d / api / sprites / types / selfContained / localMessages
  pages/                 Home / Studio / Result / Gift
  styles/                global + home + studio + pages
server/
  index.ts               Express routes and production static hosting
  network.ts             local LAN IPv4 detection (phone scanning)
  validate.ts            request validation
  store.ts               LocalJsonStore / SupabaseStore
  messages.ts            DeepSeek proxy and offline fallback
vite.static.config.ts    single-file HTML build with all assets inlined
outputs/                 bloom-studio-netlify.html (ready to upload)
tests/unit/              unit tests and real-server API tests
tests/e2e/run-e2e.mjs         zero-Playwright CDP end-to-end suite (full backend)
tests/e2e/run-static-e2e.mjs  zero-Playwright CDP suite against the static single HTML
supabase/schema.sql      Supabase schema
```

## Verification Status and Known Boundaries

- **Automated checks passing (64 Vitest tests across 11 files + full E2E + static single-file E2E)**: 35 species rendering and unique colour variants, bilingual key and placeholder consistency, QR matrix `encode -> jsQR decode` round-trip, voxel base coverage and ideal top-view `jsQR` decode, 3D bouquet rebuild reflecting the original design, two-finger gesture math (scale ratio, clockwise twist, +/-180-degree wrap, clamping, tiny-span guard), draft sanitisation and coordinate clamping / 60-flower cap, LAN IP filtering, real Express process save / load / validate / message fallback. In real headless Chrome:
  - library click-to-add and auto-select, real mouse drag on canvas, keyboard nudge, scale / rotation / depth sliders, front-to-back layering, duplicate, delete, undo / redo, canvas click selection, live size / paper / ribbon previews, blooms-in-front toggle, offline AI message generation with provider badge;
  - save message -> Top View 3D render screenshot `jsQR` decode -> 3D orbit back to Top decode -> flat QR fallback decode;
  - Chinese public gift page restoring the original message, flowers and edited size / paper / ribbon;
  - 390x844 mobile: tab switching, real CDP touch-drag of a flower, real two-finger pinch + twist on a selected flower in the studio (scale 1.16 -> 1.75, rotation +30 degrees, live badge shown/hidden), one-step undo reverting scale and rotation together, single-finger drag leaving scale/rotation untouched, second finger landing outside the flower still pinching the active flower, page zoom staying at 1, background tap clearing selection, 3D gift bouquet touch-orbit (pixel diff > 0.8%), no horizontal overflow;
  - desktop regression: language preference and draft persistence across full reload, search and category filter, colour swatch switching, clear and reset, `]` rotate / Delete / Ctrl+Z / Esc, Front / Side / Top views and canvas zoom, `/studio?flower=rose` deep link with URL cleanup;
  - homepage SCAN TO BLOOM pixel QR (`QrPixelPreview`) decoded from a real browser screenshot to `/studio`;
  - zero uncaught exceptions / invalid SVG attribute errors across all routes (E2E collects `Runtime.exceptionThrown` and `Log.entryAdded` and asserts empty);
  - robustness edges: corrupt `localStorage` draft falls back to the starter bouquet, invalid `?flower=` deep links are ignored and cleaned, empty bouquet disables the finish button with a bilingual hint;
  - LAN phone scanning: `/api/network` returns the physical LAN IPv4 and the result page's phone fallback QR decodes to `http://<lan-ip>:<port>/gift/:id`;
  - static single-file HTML (`npm run test:e2e:static`): homepage `#/studio` QR decode, studio guide auto-open / reopen, no view switcher, studio edits, selected-flower quick controls on desktop and mobile, 3D Pixel preview canvas, desktop trackpad horizontal-swipe rotation of the selected flower (with live badge and one-step undo), offline AI message, self-contained token save, Top View 3D voxel QR and flat QR `jsQR` decode to the `#/gift/:token` URL, 3D orbit back to Top decode, gift page reconstructing the exact Chinese message / size / paper / ribbon / flower list from the token, mobile 390x844 3D touch-orbit, mobile top-bar finish button showing only the compact label without clipping, mobile studio two-finger pinch + twist with one-step undo and single-finger drag regression, EN / 中文 switching, zero `/api` requests and zero runtime errors.
- `package-lock.json` is committed (lockfileVersion 3, 349 packages, no symlinks or temp paths); `npm ci --dry-run` verifies it matches `package.json`. `vite.config.ts` sets `emptyOutDir: false` so builds overwrite in place.
- **DeepSeek live calls** require a real `DEEPSEEK_API_KEY`; **Supabase live read/write** requires a real project and schema. Both have been tested via their offline / local fallbacks.
- Cross-device phone-camera scanning of the 3D QR and real-device touch gestures are still recommended for on-device acceptance; simulated mobile viewport layouts pass automated tests.
- The studio focuses on high-quality 2D editing; the 3D voxel engine powers SCAN TO BLOOM and the gift page reconstruction, and does not yet offer direct in-scene 3D dragging.
