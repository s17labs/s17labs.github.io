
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

- Routes live in **src/pages/** (`/`, `/tools`, `/design`, `/projects`, `/privacy`, `/terms`, `/404`)
- Shared UI lives in **src/components/** (`BaseHead`, `Icon`, `TopBar`, `SearchDialog`, `SearchFab`, `Footer`, …)
- **src/data/tools.ts** defines the tools listing.
- **src/data/nav.ts** defines the site navigation and `/design/` sections used by the toolbar menu, search, and design page pills.
- **public/** holds static assets served as-is (favicon, fonts, brand images, robots.txt)

Full repo documentation lives in [docs/README.md](docs/README.md).

## Development

Requires Node 22+.
```sh
npm install
npm run dev      # local dev server
npm run build    # production build to dist/
npm run preview  # preview the production build
```

## Tools

The s17 Labs Tools suite lives in this repo and is served at [s17labs.github.io/tools](https://s17labs.github.io/tools/). Tools are native Astro pages sharing a common design system (`src/styles/tool.css`, `ToolLayout.astro`) with logic typechecked in `src/scripts/tools/`. The tool registry lives in `src/data/tools.ts`.

All tools process your data in the browser — files are never uploaded. The site counts anonymous pageviews and tool exports with [GoatCounter](https://www.goatcounter.com) (cookieless, no personal data, no filenames or file contents) to see which tools people use; see the [privacy policy](docs/PRIVACY.md). In supported browsers, you can install s17 Labs Tools from the listing or any tool page. The installed app opens at `/tools/`. Shared color pickers have keyboard controls for hue, saturation, and brightness.

- **[Icon Maker](https://s17labs.github.io/tools/icon-maker/).** Create icons from Font Awesome, Bootstrap Icons, text, emoji, or SVG artwork. Export SVG, PNG, Android VectorDrawable, or a full Android launcher package.
  **Upload SVG** supports filled artwork and lets you recolor individual paths and regions that can be separated. These colors are preserved in SVG, PNG, and VectorDrawable exports. Paths and regions without a custom color inherit Icon Color, which you can edit again after resetting their custom colors.
  **Share** beside Preview puts the whole design in the URL for sharing. Agents can render headlessly with `?render=png&size=512&source=bi&name=flag-fill&color=facc15&bg=0e0e10` (also `render=svg`/`android`, share-hash designs, and a `window.s17IconMaker.render()` Blob API). **Transform controls** add horizontal offset, rotation, and flip. **Overlay Layer** adds a second Font Awesome or Bootstrap glyph, or custom text, on top of the main icon with its own color, scale, and position. A glyph overlay is included in the Android VectorDrawable; a text overlay exports as PNG only.
  **Open SVG** beside Preview reopens an Icon Maker export so you can edit its artwork, colors, background, scale, offset, and overlay layer. New SVG exports retain the original source and hidden color settings.
  Bundled emoji are available locally, with a CDN used for other available emoji artwork.
- **[Image Resizer](https://s17labs.github.io/tools/image-resizer/).** Resize batches of images with optional aspect ratio locking. Outputs are capped at 8000 px per side and 33.2 MP per image, with a clear error when a target is too large.
- **[Image Compressor](https://s17labs.github.io/tools/image-compressor/).** Re-encode images as JPEG, PNG, or WebP with a quality slider. Compare file sizes and percentage saved, then download results individually or as a ZIP. **Original** mode keeps the source file if re-encoding would make it larger.
- **[Palette & Gradient Studio](https://s17labs.github.io/tools/palette-studio/).** Extract a palette from an image, build gradients, and export CSS variables, PNG, or SVG.
- **[Favicon Generator](https://s17labs.github.io/tools/favicon-generator/).** Generate a favicon, PNG icons, an Apple touch icon, a web app manifest, and HTML tags from one SVG or PNG.
- **[SVG to PNG](https://s17labs.github.io/tools/svg-to-png/).** Convert SVG artwork to transparent PNGs. Outputs are capped at 8000 px per side and 33.2 MP per image, with a clear error when an SVG's scaled height is too large.
- **[Case Converter](https://s17labs.github.io/tools/case-converter/).** Convert text between writing and programming case conventions.
- **[QR Generator](https://s17labs.github.io/tools/qr-generator/).** Generate QR codes from text or URLs, customize colors and size, and export PNG or SVG.
- **[Video Toolkit](https://s17labs.github.io/tools/video-toolkit/).** A local workbench for video files: count a video’s frames exactly by playing it once, convert MP4 and other browser-playable video to animated GIFs (trim, frame rate, width, colors, playback speed, loop count, and a preview you can pause, loop, or hide), and export frame sheets from evenly spaced frames, **every frame**, or **every Nth frame** (stride 2, 3, or any number you pick). A live plan shows how many frames land on each sheet before anything is exported — one image per 25 frames, named in order so the sequence is obvious, downloadable individually or as a ZIP. Also grabs a full-resolution frame at the playhead and copies any result to the clipboard. Shows resolution, aspect ratio, duration, average frame rate, and total frame count; everything runs in the browser.

### Adding a new tool

1. Create `src/pages/tools/<slug>.astro` using `ToolLayout`
2. Put client logic in `src/scripts/tools/<slug>.ts`
3. Register it in `src/data/tools.ts`
4. Add a dated entry with a link to the tool in [`src/data/changelog.ts`](src/data/changelog.ts). Do this for new user-facing features in existing tools, too. The same entry feeds the changelog and the **What's new** card on the Tools page.
5. Add one bullet to the Tools list above in registry order. Use the linked tool name and keep its features within that bullet. Update the same entry when its features change.

## Design System

Find documentation and live examples for colors, typography, iconography, components, and the brand kit at [s17labs.github.io/design](https://s17labs.github.io/design/). New pages must use `ToolLayout` + the `tool.css` tokens. Anything used twice gets promoted from the tool stylesheet into `tool.css`.

## Navigation

Every page except the home page gets a sticky top bar from `BaseLayout`: back link, page header, search, and a menu. To configure the shared header, pass `barTitle` and any optional props you need (`backHref`, `backLabel`, or `barWidth`). The top bar and page content have independent widths. The bar is 900px on standard pages, while the tools and projects listings and most tool pages use a 680px content column. The home page renders a floating search button instead. Search (<kbd>/</kbd> or <kbd>⌘K</kbd>) indexes the tools, projects, pages, and design sections straight from the existing registries, so it stays current with no separate index to maintain.

The shared footer includes a TOP button on every page. It scrolls to the beginning of the page, using an immediate scroll when reduced motion is requested.

---
© 2026 [s17 Labs](https://s17labs.github.io)
