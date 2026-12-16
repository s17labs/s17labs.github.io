# s17labs.github.io documentation

Homepage and browser tools suite for **s17 Labs**, deployed at
<https://s17labs.github.io>. An Astro static site (zero runtime JS frameworks)
that also hosts the self-contained, privacy-first s17 Labs Tools.

> Agent? Read [`AGENTS.md`](../AGENTS.md) first. It has the build commands,
> guardrails, and commit/PR rules. This file is the human-oriented map of
> what's in the repo and where it lives.

## Stack

- **Astro 7** + **Tailwind CSS v4** (`@tailwindcss/vite`), **TypeScript** (`astro/tsconfigs/strict`)
- **Node >= 22** (CI uses Node 22), npm
- Static output → GitHub Pages via GitHub Actions (`.github/workflows/deploy.yml`, `main` only)

```sh
npm install         # install dependencies
npm run dev         # local dev server
npm run build       # production build to dist/
npm run preview     # preview the production build
npx astro check     # typecheck .astro/.ts (no test/lint scripts exist)
```

## Routes

| Route | Source | Notes |
|---|---|---|
| `/` | `src/pages/index.astro` | Homepage hero, card, footer |
| `/tools/` | `src/pages/tools/index.astro` | Tool listing and the three latest changelog entries |
| `/tools/<slug>/` | `src/pages/tools/<slug>.astro` | One page per tool (Icon Maker, Image Resizer, Image Compressor, SVG to PNG, Case Converter, QR Generator) |
| `/changelog/` | `src/pages/changelog.astro` | Full What's new history from `src/data/changelog.ts` |
| `/design/` | `src/pages/design.astro` | Design system + brand kit with live specimens |
| `/projects/` | `src/pages/projects.astro` | Project showcase, rendered from `src/data/projects.ts` |
| `/privacy/` | `src/pages/privacy.astro` | Privacy policy statement |
| `/terms/` | `src/pages/terms.astro` | Terms of use |
| `/404` | `src/pages/404.astro` | Not-found page |

## Architecture

```
src/
  layouts/BaseLayout.astro    # base HTML shell for all pages (head, top bar, footer)
  components/                 # BaseHead.astro, Icon.astro, TopBar.astro, SearchDialog.astro, SearchFab.astro, Footer.astro, ToolLayout.astro, ColorField.astro
  pages/                      # routes: index.astro, 404.astro, tools/index.astro, design.astro
  pages/tools/                # one .astro page per tool (/tools/<slug>)
  data/tools.ts               # single source of truth: the tools registry (name, slug, tags, icon)
  data/nav.ts                 # site nav + design-system section registry (top bar menu, search, /design/ pills)
  data/site.ts                # site metadata (urls, socials, projects)
  scripts/topbar.ts           # top bar: menu disclosure, client-side search, scroll-aware bar (all pages)
  scripts/range-fill.ts       # shared slider fill-trail painting
  scripts/tools/<slug>.ts     # client-side logic per tool (typechecked TypeScript)
  scripts/tools/lib.ts        # shared tool helpers (downloads, clipboard, rasterize, …)
  scripts/tools/color-picker.ts # shared swatch + canvas color picker engine
  scripts/tools/zip-export.ts # shared single-or-ZIP "Download All" flow
  styles/global.css           # top bar + homepage + footer styles (Tailwind v4), owns the shared chrome tokens
  styles/tool.css             # shared design system for the standard tools
  styles/design.css           # /design/ page styles (ds- namespaced, never competes)
  styles/tools/               # per-tool overrides (icon-maker.css)
  icons.ts                    # Font Awesome icon definitions (Icon component + iconSvg)
public/                       # served as-is (see Assets below)
docs/                         # repo docs: README.md (this map), PRIVACY.md + TERMS.md (canonical policy texts, mirrored on /privacy/ and /terms/)
```

Key patterns:

- **Adding a new tool** requires a page at `src/pages/tools/<slug>.astro`
  using `ToolLayout`, client logic in `src/scripts/tools/<slug>.ts`, and a
  registry entry in `src/data/tools.ts` for the listing.
- **Announcing a tool or feature** requires a changelog entry in the same PR for
  every new tool or user-facing tool feature. Add the date, title, description,
  and tool link to [`src/data/changelog.ts`](../src/data/changelog.ts), newest
  first. Both the full changelog and the Tools page's **What's new** card use
  that file. See [Changelog entry format](#changelog-entry-format).
- **Shared design system** (`src/styles/tool.css` + `ToolLayout.astro`).
  Anything used twice gets promoted from tool stylesheets into `tool.css`.
- **Upload preview tiles** use the shared `.dz-thumb img` rule (`object-fit: contain`
  shows the whole image, including the SVG tool's rendered artwork). Tiles are
  created at runtime in client TS, so this rule must stay unscoped in
  `tool.css`. A page-scoped `.dz-thumb` selector can never match them.
- **Production CSS order differs from dev.** Page stylesheets load BEFORE
  `tool.css`, so page overrides must win on specificity (e.g.
  `.workspace .panel`), never on source order.
- **New shared UI needs a specimen.** Add each new component, button, link
  style, token, or page pattern on `/design/`
  (`src/pages/design.astro`) using the real classes, or it will drift
  undocumented.
- Tools process files and generate results **client-side**; files are never
  uploaded. Icon Maker may fetch unbundled emoji artwork from jsDelivr.
  Pageviews and anonymous export counts (tool name only, via `trackExport()`
  in `src/scripts/tools/lib.ts`) go to GoatCounter, a cookieless analytics
  service with no personal data. The snippet lives in
  `src/components/BaseHead.astro`, which also carries the CSP allowances for
  `gc.zgo.at` and `s17labs.goatcounter.com`. See the
  [privacy policy](PRIVACY.md).

### Changelog entry format

Add an object to `CHANGELOG` in `src/data/changelog.ts` in the same PR as the
new tool or feature. Use the date it ships (`YYYY-MM-DD`) and keep the newest
entries first. Write a short, sentence-case title and one or two sentences
describing what users can do. Set `tool.name` to the tool's display name and
`tool.href` to its canonical site-relative URL, including the trailing slash.
Site-wide entries may omit `tool`.

```ts
{
  date: '2026-11-27',
  title: 'Look up icons in Icon Maker',
  description:
    'Use the Look up icons link in the Icon panel to open the Font Awesome free collection or Bootstrap Icons in a new tab and find the icon name you need.',
  tool: { name: 'Icon Maker', href: '/tools/icon-maker/' },
},
```

## Navigation

`BaseLayout.astro` renders the site chrome; pages never hand-roll a header.

| Component | Role |
|---|---|
| `TopBar.astro` | Sticky bar with a back link, page header, search, and hamburger menu. Props: `title`, `backHref`, `backLabel`, `width` |
| `SearchDialog.astro` | The search dialog. Rendered on **every** page so the bar button and the home FAB drive the same one |
| `SearchFab.astro` | Floating search button, used on `/` where there is no bar |

- Pages pass `barTitle` (plus optional `backHref` / `backLabel` / `barWidth`)
  to `BaseLayout`. The home page omits `barTitle` to show the floating search button on its own.
- **The bar and the content are separate measures.** `barWidth` sets the bar
  alone: 900px on every page that has one. The page column below it is sized by its page shell. The column is 680px on `/tools/` and `/projects/`, 900px on
  `/design/`, `/privacy/` and `/terms/`, 680px on the tool pages (900px for
  Icon Maker). So on most pages the bar is deliberately wider than the content;
  don't "fix" that by matching them, and don't let them drift apart by accident
  either. `.topbar-inner` uses the same 20px side padding as the page columns,
  so where the two measures do match (the design/policy pages, Icon Maker) they
  line up exactly.
- The bar's grid gives the back and action tracks fixed minimums, so a long
  title ellipsizes on narrow screens instead of squeezing the back button.
- **Search** (<kbd>/</kbd> or <kbd>⌘K</kbd>) indexes tools, projects, pages,
  and `/design/` sections straight from the existing registries. Arrow keys move, <kbd>Enter</kbd> opens,
  <kbd>Esc</kbd> closes. A result on the current page (a design section, a
  project) closes the dialog as well as navigating, since a hash change never
  unloads the page.
- The field's ✕ **clears** the query and only appears when there is text;
  <kbd>Esc</kbd> and the backdrop click close the dialog. The shortcut legend
  in the dialog's footer is hidden under 580px, where there is no keyboard to
  hint at and it would wrap.
- Chrome tokens live in `global.css` (page, `--surface-1` well, `--surface-2`
  panel, `--surface-3` raised, border, radius, motion) so the bar and footer
  never depend on `tool.css` being loaded.

## Tools

Native Astro pages sharing the s17 design system, served at
[s17labs.github.io/tools](https://s17labs.github.io/tools). Logic is
typechecked TypeScript in `src/scripts/tools/` (shared helpers in `lib.ts`
and `zip-export.ts`). Keep it free of Node-only APIs.

- **Icon Maker.** Create icons from Font Awesome, Bootstrap Icons, uploaded SVG
  artwork, text, or Noto/Twemoji. Recolor individual paths and merged regions
  in uploaded SVGs and add solid or gradient backgrounds. Export SVG, PNG, or
  a full Android launcher package (XMLs, mipmaps, Material You).
- **Image Resizer.** Resize batches of images with optional aspect ratio locking. Outputs are capped at 8000 px per side and 33.2 MP per image, with a clear error when a target is too large.
- **Image Compressor.** Compress or convert batches of images to JPEG, PNG, or WebP with a quality slider, before/after sizes and percentage saved, and single or ZIP downloads. In "Original" mode it keeps the source when a re-encode would be larger.
- **Palette & Gradient Studio.** Extract a palette from an image, build gradients, and export CSS variables, PNG, or SVG.
- **Favicon Generator.** Generate a favicon, PNG icons, an Apple touch icon, a web app manifest, and HTML tags from one SVG or PNG.
- **SVG to PNG.** Convert vector graphics to transparent PNGs. Outputs are capped at 8000 px per side and 33.2 MP per image, with a clear error when an SVG's scaled height is too large.
- **Case Converter.** Convert strings between programming and writing case conventions.
- **QR Generator.** Generate QR codes with custom colors and sizes, then export as PNG or SVG.

### Icon Maker: reopen an exported icon

Click **Open SVG** beside Preview and select a file exported by Icon Maker.
The editor restores the artwork, colors, background shape, scale, and offset
locally in the browser. New exports also store the original source, hidden
background colors, and path color assignments. Older exports restore settings
that can be recovered from the artwork and filename.

### Icon Maker: uploaded SVG artwork

The **Upload SVG** source parses artwork locally in the browser and renders it
from filled `<path>` elements only. The uploaded markup is never inserted into
the page, and the file never leaves the browser. Unsupported or active content
(document types and entities, unsupported CSS, scripts, external references,
transforms, strokes, filters, masks, clipping paths, gradients, and patterns)
is rejected with a clear error.

- **Path & Region Colors** lists every colorable item. Separate SVG paths are
  independently colorable; a merged path is split only where it contains
  visibly disconnected filled regions.
- Items without a custom color inherit **Icon Color**. Setting any custom
  path or region color locks Icon Color so the fallback color cannot drift;
  **Reset to Icon Color** removes every override and unlocks it again.
- Holes stay attached to their containing visible region rather than becoming
  separate color targets. Each split region keeps the source path's original
  `fill-rule`, including nonzero winding.
- A merged path remains intact when splitting would be unsafe or would change
  the artwork. This can occur with overlapping regions, translucent paths, ambiguous
  internal contours, or a split that fails comparison with the original
  compound fill.
- The upload card reports both the source path count and the resulting
  color-region count. Region labels identify the path, region number, and SVG
  `id` when one exists.
- Per-path and per-region colors are preserved in standalone SVG, PNG, and
  Android VectorDrawable exports. The Android package also includes its
  launcher PNGs, mipmaps, and Material You resources.

## Design System & Brand

The design page documents tokens, typography, iconography, and components
with live examples that use the site's CSS classes. The examples are defined in
`src/pages/design.astro` and `src/styles/design.css`.
[s17labs.github.io/design](https://s17labs.github.io/design/)

- Dark-first aesthetic; accent red `#ff4136`; Aldrich display, Verdana body,
  Courier New for data.
- Logo: accent square (`.cube`) + `s17 Labs.` wordmark. Official artwork lives
  in the [`s17labs/assets`](https://github.com/s17labs/assets) repo.

## Assets (`public/`)

Served as-is at the site root:

| File | Purpose |
|---|---|
| `favicon.ico` | Browser tab icon (see `BaseHead.astro`) |
| `fonts/aldrich-latin.woff2` | Display font, preloaded (see `BaseHead.astro`) |
| `fonts/icon-maker/` | Bundled woff2 typefaces for Icon Maker text (SIL OFL) |
| `s17labs-icon-large.png` | Brand icon, solid (from `s17labs/assets`) |
| `s17labs-icon-large-transparent.png` | Brand icon, transparent (from `s17labs/assets`) |
| `s17labs-logo-dark.png` | Brand lockup for dark backgrounds (from `s17labs/assets`) |
| `s17labs-logo-dark-transparent.png` | Brand lockup, transparent (from `s17labs/assets`) |
| `link_preview.png` | Social card (1280×640, see `BaseHead.astro` og/twitter tags) |
| `robots.txt` | Crawler rules |

Link previews / SEO live in `src/components/BaseHead.astro`: canonical URL,
`og:`/`twitter:` tags pointing at `/link_preview.png`, sitemap reference.

## Site Data & Footer

- `src/data/site.ts` defines the `SITE` object with URLs, social links, projects, and the byline.
  Footer sections (brand, Resources, Legal, Links) are defined in
  `src/components/Footer.astro`.
- `src/components/Footer.astro` renders the four footer columns plus
  copyright. To add a site page link, extend the Resources section.

## Deploy

`.github/workflows/deploy.yml`: every push to `main` builds (Node 22,
`withastro/action@v3`) and deploys `dist/` to GitHub Pages
(`actions/deploy-pages@v4`); `workflow_dispatch` supported. There are no
checks on PRs. Run `npm run build` locally before merging.

## Contributing

All changes land on `main` through pull requests: branch off `main` as
`<type>/<short-description>`, keep commits atomic with
`type(scope): short imperative summary` subjects, and never commit or push to
`main` directly. Full rules (commits, PR body, screenshots, attribution) are
in [`AGENTS.md`](../AGENTS.md).

Related repos: [`s17labs/assets`](https://github.com/s17labs/assets) (brand
artwork), [`s17labs/webshell`](https://github.com/s17labs/webshell),
[`s17labs/koda`](https://github.com/s17labs/koda).
