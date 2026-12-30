# BLOOM STUDIO

**Pixel Art x Glassmorphism x Interactive 3D Flower Arrangement Platform**

- Live demo (GitHub Pages): https://zhaoyuqiao07-prog.github.io/Bloom-Studio/
- Netlify: https://bloomstudiopixelbouquet.netlify.app

A bilingual pixel-art flower studio. Arrange a bouquet from 35 hand-drawn pixel flowers, pick wrapping paper and ribbon, write or generate a message, and turn the bouquet into a genuinely scannable **SCAN TO BLOOM** 3D voxel-flower QR code. Scanning the QR opens a public gift page that rebuilds the exact saved bouquet in 3D.

## Quick Start

```bash
npm install
cp .env.example .env         # optional: DeepSeek / Supabase / public base URL
npm run dev                  # web http://localhost:5173 + API http://localhost:8787

npm run build && npm start   # Express serves dist/ + /api on port 8787
```

## Deploy

**Netlify (single static HTML, no backend)**

```bash
npm run build:static         # writes outputs/bloom-studio-netlify.html (~1.9 MB, all assets inlined)
```

Upload `outputs/bloom-studio-netlify.html` to Netlify. Static mode uses hash routes (`#/`, `#/studio`, `#/result/:token`, `#/gift/:token`), so no rewrite rules are needed. The whole bouquet (flowers, colours, positions, rotation, scale, depth, wrapping, ribbon, blooms-in-front flag, message, language, occasion, timestamp) is packed into a self-contained base64url token in the share URL and QR code; scanning rebuilds the exact bouquet with zero API calls. Message generation uses the offline templates.

**GitHub Pages (live demo)**

The live demo is served from `docs/index.html` on the `main` branch `/docs` folder. Rebuild it with:

```bash
npm run build:docs           # builds the single file and copies it to docs/index.html
```

## Features

- **Bilingual**: English by default, instant EN / 中文 switching with no reload or progress loss; preference is saved in `localStorage`.
- **35 pixel flowers**: 12 Focal / 8 Line / 8 Filler / 7 Greenery, each with its own procedural `36 x 48` sprite, 29-colour palette, colour variants and bilingual descriptions.
- **Studio**: three columns (flower library, 900x900 canvas, composition / selected flower / wrapping & ribbon). At `<= 900px` it switches to Flowers / Bouquet / Style tabs.
- **Overall guide**: opens automatically on the first studio visit of each session and has 7 sections (quick buttons, mouse & trackpad, touch gestures, changing flowers, changing paper, changing ribbon, 3D preview). Reopen it any time from the top-right Guide button; fully bilingual.
- **Selected-flower quick controls**: selecting a flower shows toolbars on the canvas corners — top-left enlarge / shrink / remove, top-right rotate left / right, send back, bring forward, blooms-in-front toggle. No panel switching needed on a phone.
- **Editing**: drag, duplicate, delete, front-to-back ordering, undo / redo, reset / clear and draft recovery. Touch: two-finger pinch + twist directly on a flower with a live scale / angle badge, and one-step undo. Desktop: trackpad pinch or `Ctrl/Cmd` + wheel scales; two-finger horizontal swipe rotates the selected flower (Safari gesture events included). Keys: arrows move, `[` `]` rotate, `+` `-` scale, Delete removes, Esc deselects, `Ctrl/Cmd+Z` undo, `Shift+Ctrl/Cmd+Z` or `Ctrl+Y` redo.
- **3D Pixel preview**: the top-right "3D Pixel" button opens the gift-page 3D voxel sculpture for the current bouquet, with default / top camera, zoom, reset and gentle spin.
- **Sizes, paper and ribbon**: Petite / Classic / Grand / Deluxe; Kraft / Ivory / Blush / White / Vintage Newspaper / Transparent paper; Satin / Silk / Cotton / No Ribbon; custom colours with live preview. Blooms sit above the front paper edge, and "Blooms in front of paper" moves bloom heads one layer in front of the paper and bow — persisted and honoured on the result page, gift page and 3D palette.
- **Messages**: write your own or generate one — 9 occasions, 6 tones, both languages, 280-character limit. DeepSeek is called server-side only and falls back to offline templates when unconfigured or unreachable.
- **SCAN TO BLOOM QR**: a real QR matrix (error correction M) mapped to a 3D voxel-flower sculpture. The top view is a scannable orthographic QR; the result page supports orbit, zoom, pan, reset, auto-rotation, a flat QR fallback and PNG download.
- **Gift page**: shows the original bouquet's 3D reconstruction, message card, wrapping, ribbon, size and flower list, with orbit, zoom, top view, default view and auto-rotation.
- **Home**: hero, feature overview, three-step flow, scannable pixel QR preview and species gallery.

## Routes

| Route | Description |
| --- | --- |
| `/` | Home |
| `/studio` | Studio; `/studio?flower=rose` deep-links a species |
| `/result/:id` | 3D QR sculpture, decode badge, share link, flat QR fallback |
| `/gift/:id` | Public gift page: original bouquet in 3D + message |

Static builds use the same paths under `#/`.

## Environment Variables

| Variable | Description |
| --- | --- |
| `PORT` | Express port, default `8787` |
| `PUBLIC_BASE_URL` | Public origin for share links. When unset the QR uses the request origin; on `localhost` the result page also offers a LAN-IP QR for phones on the same Wi-Fi. Set it for cross-network sharing. |
| `DEEPSEEK_API_KEY` | Server-side only; unset falls back to offline message templates |
| `DEEPSEEK_BASE_URL` | Default `https://api.deepseek.com` |
| `DEEPSEEK_MODEL` | Default `deepseek-chat` |
| `SUPABASE_URL` | Enables Supabase persistence when set |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side only |
| `DATA_FILE` | Local JSON store path, default `server/data/bouquets.json` |

## Persistence

- **Local JSON (default)**: `LocalJsonStore` writes to `server/data/bouquets.json` with a serialised queue and atomic temp-file rename.
- **Supabase**: `SupabaseStore` reads / writes `id / created_at / data(jsonb)` through REST `/rest/v1/bouquets`. Run `supabase/schema.sql` first, then set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. RLS has no public policies, so only the service-role key can access the table.
- Both implement `BouquetStore`; switching requires no route changes.

## How the 3D Works

**QR to voxel sculpture** (`src/lib/qr.ts`, `src/lib/voxel.ts`)

- Each dark QR module becomes a 3D voxel flower (dark base, stem, leaves, layered bloom). Stem heights follow a bouquet dome; petal colours come from the saved flowers and base colours from the wrapping paper and ribbon. Voxels stay inside their module footprint, and light modules plus the 4-module quiet zone stay empty.
- Free 3D view (`scanCaps: false`) renders coloured stems and blooms with a tilted camera, drifting petals and soft shadows.
- Top scan view (`scanCaps: true`, default) places an opaque dark cap with a 5x5 pixel-flower relief above each module's tallest voxel. The orthographic top-down camera sees only x/z, so every dark module reads as a high-contrast square; drifting petals, shadows and overlays are hidden in this mode.
- The result page also offers a flat QR (`makeFlatQrDataUrl()`) as a print / quick-scan fallback.

**Gift-page reconstruction** (`buildGiftVoxelScene` in `src/lib/bouquet3d.ts`)

- `x / rotation` keep the left-right fan, `z` spreads real front-to-back depth, bloom heights follow a dome, and each flower carries a 3x3 orientation matrix facing outward and upward.
- Flower heads (Focal / Line / Filler) are solid voxel spheres; only decorative greenery stays thin.
- Wrapping is a hollow 12-panel cone with an open mouth and overlapping front / back sheets; the ribbon is a 3D band with a front bow.
- The camera fits the actual voxel bounds and defaults to a three-quarter elevated view. `InstancedVoxels` batches by colour, supports arbitrary 3D rotation and disposes its shared geometry on unmount.

## Project Structure

```text
src/
  components/            brand, pixel sprites, bouquet art, wrapping, 3D scene, studio subcomponents
  data/                  29 colours + 35 species; sizes, paper, ribbon, occasions, tones, starter bouquet
  hooks/                 editing state, history stack, draft persistence
  i18n/                  bilingual dictionary and context
  lib/                   pixel / qr / voxel / bouquet3d / api / sprites / types / selfContained / localMessages
  pages/                 Home / Studio / Result / Gift
  styles/                global + home + studio + pages
server/                  Express routes, LAN detection, validation, stores, DeepSeek proxy + fallback
vite.static.config.ts    single-file HTML build with all assets inlined
outputs/                 bloom-studio-netlify.html (ready to upload)
docs/                    index.html + .nojekyll (GitHub Pages)
tests/unit/              Vitest unit tests + real-server API tests
tests/e2e/               zero-Playwright CDP suites (backend and static single file)
supabase/schema.sql      Supabase schema
```

## Tests

```bash
npm test                 # 69 Vitest tests across 11 files
npm run test:e2e         # full backend E2E in headless Chrome (CDP + jsQR)
npm run test:e2e:static  # full chain against the static single HTML (no /api)
```

The E2E suites need local Chrome (override with `CHROME_PATH`). They cover:

- Studio guide auto-open / reopen, no Front / Side / Top view switcher, selected-flower quick controls, 3D Pixel preview, editing, undo / redo, clear / reset, keyboard shortcuts, colour swatches, search / filter, deep links and corrupt-draft recovery.
- Desktop trackpad swipe rotation with one-step undo; mobile 390x844 tabs, touch drag, two-finger pinch + twist, one-step undo, quick controls on canvas, compact finish label, 3D touch-orbit and no horizontal overflow.
- Save -> Top View 3D screenshot `jsQR` decode -> 3D orbit -> Top decode -> flat QR decode; gift page rebuilding the original message, flowers, size, paper and ribbon; homepage QR decoding to the studio.
- Static build: self-contained token, zero `/api` requests, zero runtime errors.

## Known Boundaries

- DeepSeek live calls require a real `DEEPSEEK_API_KEY`; Supabase live read / write requires a real project and schema. Automated tests cover their offline / local fallbacks.
- The studio is a 2D editor; the 3D voxel engine powers SCAN TO BLOOM, the gift page and the 3D Pixel preview (no direct in-scene 3D dragging yet).
- Real-device phone-camera scanning of the 3D QR and real touch gestures are still recommended for final acceptance; simulated mobile layouts pass automated tests. For phones on another network, set `PUBLIC_BASE_URL`.
