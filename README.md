
<p align="center">
  <a href="https://s17labs.github.io">
    <img width="240" height="102" alt="1000007191" src="https://github.com/user-attachments/assets/9506db8d-5fd9-41aa-9c58-e6eca8145c2d" />
  </a>
</p>
<p align="center">
  Clean and minimal homepage for s17 Labs.
</p>

## Stack

Built with [Astro](https://astro.build) + [Tailwind CSS](https://tailwindcss.com) v4. Static output, zero runtime JavaScript frameworks, deployed to GitHub Pages via GitHub Actions.

- **src/pages/** — routes (`/`, `/tools`, `/design`, `/projects`, `/privacy`, `/terms`, `/404`)
- **src/components/** — shared UI (`BaseHead`, `Icon`, `TopBar`, `SearchDialog`, `SearchFab`, `Footer`, …)
- **src/data/tools.ts** — single source of truth for the tools listing
- **src/data/nav.ts** — site nav and `/design/` sections, shared by the toolbar menu, search, and the design page pills
- **public/** — static assets served as-is (favicon, fonts, brand images, robots.txt)

Full repo documentation lives in [docs/README.md](docs/README.md).

## Development

Requires Node 22+.
```sh
npm install
npm run dev      # local dev server
npm run build    # production build to dist/
npm run preview  # preview the production build
```

## Design System

Colors, typography, iconography, components, and brand kit — documented and showcased with live specimens at [s17labs.github.io/design](https://s17labs.github.io/design/). New pages must use `ToolLayout` + the `tool.css` tokens; anything used twice gets promoted from the tool stylesheet into `tool.css`.

## Navigation

Every page except the home page gets a sticky top bar from `BaseLayout`: back link, page header, search, and a menu — pass `barTitle` (plus optional `backHref` / `backLabel` / `barWidth`) rather than hand-rolling a page header. The bar is sized to the page's content measure so it and the column below share both edges. The home page renders a floating search button instead. Search (<kbd>/</kbd> or <kbd>⌘K</kbd>) indexes the tools, projects, pages, and design sections straight from the existing registries, so it stays current with no separate index to maintain.

The shared footer includes a TOP button on every page. It scrolls to the beginning of the page, using an immediate scroll when reduced motion is requested.

## Tools

The s17 Labs Tools suite lives in this repo and is served at [s17labs.github.io/tools](https://s17labs.github.io/tools/). Tools are native Astro pages sharing a common design system (`src/styles/tool.css`, `ToolLayout.astro`) with logic typechecked in `src/scripts/tools/` — see `src/data/tools.ts` for the registry.

- **Icon Maker, Image Resizer, Image Compressor, SVG to PNG, Case Converter, QR Generator** — Astro pages sharing the s17 design system (`src/styles/tool.css`, `ToolLayout.astro`)

Icon Maker's **Upload SVG** source parses filled artwork locally, supports colors for individual paths and safely separated merged regions, and preserves those colors in SVG, PNG, and Android VectorDrawable exports. Items without a custom color inherit Icon Color; resetting the path and region colors unlocks Icon Color again.

Use **Open SVG** beside Preview to reopen an Icon Maker export and edit its artwork, colors, background, scale, and offset. New SVG exports also remember the original source and hidden color settings.

**Image Compressor** re-encodes images locally to JPEG, PNG, or WebP with a quality slider, reports before/after file sizes and the percentage saved, and downloads results individually or as a ZIP. In "Original" mode it keeps the source file when re-encoding would make it bigger.

All tools run fully client-side — no server endpoints. Font Awesome icon data comes from npm packages; client logic is typechecked TypeScript in `src/scripts/tools/`. Note: emoji SVGs in Icon Maker are fetched from a CDN at runtime, so emoji sources need network access. The registry lives in `src/data/tools.ts`.

### Adding a new tool

1. Create `src/pages/tools/<slug>.astro` using `ToolLayout`
2. Put client logic in `src/scripts/tools/<slug>.ts`
3. Register it in `src/data/tools.ts`
4. Add a dated entry with a link to the tool in [`src/data/changelog.ts`](src/data/changelog.ts). Do this for new user-facing features in existing tools, too. The same entry feeds the changelog and the **What's new** card on the Tools page.

---
© 2026 [s17 Labs](https://s17labs.github.io)
