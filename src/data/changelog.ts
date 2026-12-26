/** A release/change worth surfacing in the "What's new" surface.
    Dates are the dates of the commits that shipped the change. */
export interface ChangelogEntry {
  date: string;
  title: string;
  description: string;
  /** Optional deep link into the tool suite. */
  tool?: { name: string; href: string };
}

/** Recent, shipped changes — newest first. Derived from the repo history and
    the current tools registry; do not add entries for planned work. */
export const CHANGELOG: ChangelogEntry[] = [
  {
    date: '2026-12-26',
    title: 'Icon Maker headless render mode',
    description:
      'Agents can render an Icon Maker design straight from a URL with render, size, and readable design params, or through the window.s17IconMaker API.',
    tool: { name: 'Icon Maker', href: '/tools/icon-maker/' },
  },
  {
    date: '2026-12-25',
    title: 'Icon Maker tap targets',
    description:
      'Icon Maker tabs, choice and flip buttons, color fields, text inputs, export size presets, and the icon lookup link now have bigger tap areas.',
  },
  {
    date: '2026-12-25',
    title: 'Slider tracks and tap targets',
    description:
      'Slider tracks across the tools now have properly rounded ends and a bigger tap area, and footer and changelog links are easier to tap.',
  },
      {
    date: '2026-12-23',
    title: 'Icon Maker transform controls',
    description:
      'The Icon Maker now has horizontal offset, rotation, and horizontal/vertical flip for the main icon, carried in share links and exports.',
  },
{
    date: '2026-12-23',
    title: 'Icon Maker source spacing',
    description:
      'Tighter Icon section header spacing in the Icon Maker, and all source inputs share the same font.',
  },
{
    date: '2026-12-23',
    title: 'Icon Maker shareable design links',
    description:
      'Share beside the Icon Maker preview puts the whole design in the URL, so opening the link restores the icon, overlay, colors, and layout.',
    tool: { name: 'Icon Maker', href: '/tools/icon-maker/' },
  },
  {
    date: '2026-12-20',
    title: 'Icon Maker layout rework',
    description:
      'Icon Maker controls now sit in Icon, Style, and Export tabs beside a larger pinned preview. On phones everything scrolls together in one page scroll, and the tool description collapses to two lines until tapped.',
    tool: { name: 'Icon Maker', href: '/tools/icon-maker/' },
  },
  {
    date: '2026-12-20',
    title: 'Icon Maker mobile tab fix',
    description:
      'Fixed the Icon, Style, and Export tabs painting over the pinned preview while scrolling on phones, and gave the overlay source buttons the same provider icons as the main source picker.',
    tool: { name: 'Icon Maker', href: '/tools/icon-maker/' },
  },
  {
    date: '2026-12-20',
    title: 'Icon Maker controls in tabs',
    description:
      'Icon Maker controls now sit in Icon, Style, and Export tabs instead of one long column, and the preview stays pinned while you scroll, compact on phones, so the icon is always in view while you tweak it.',
    tool: { name: 'Icon Maker', href: '/tools/icon-maker/' },
  },
  {
    date: '2026-12-20',
    title: 'Overlay layers in Icon Maker',
    description:
      'Add a second Font Awesome or Bootstrap glyph, or custom text, on top of your icon with its own color, scale, and position — a teal badge on a warm drawer, say. Glyph overlays are included in the Android VectorDrawable and Material You layer, text overlays export as PNG only, and reopening an exported SVG restores the overlay for editing.',
    tool: { name: 'Icon Maker', href: '/tools/icon-maker/' },
  },
  {
    date: '2026-12-16',
    title: 'Anonymous usage counts',
    description:
      'The site now counts pageviews and tool exports with GoatCounter, a cookieless analytics service, so we can see which tools people actually use. No cookies, no personal data, and your files still process locally and are never uploaded — export counts contain only the tool name.',
    tool: { name: 'Privacy policy', href: '/privacy/' },
  },
  {
    date: '2026-12-06',
    title: 'Export size limits in Image Resizer and SVG to PNG',
    description:
      'Both tools now cap exports at 8000 px per side and 33.2 MP per image (8K UHD). An oversized target shows a clear error under the size fields instead of silently clamping the dimensions or allocating a canvas that exhausts memory.',
  },
  {
    date: '2026-12-06',
    title: 'Video Toolkit',
    description:
      'A new suite of local video tools: count a video’s frames exactly by playing it once, convert MP4 and other browser-playable video to animated GIFs (trim, frame rate, width, colors, speed, loop count, and a pausable preview), export frame sheets from evenly spaced frames, every frame, or every Nth frame — with a live preview of how many frames land on each sheet, one image per 25 frames, named in order — grab a full-resolution frame at the playhead, and inspect resolution, duration, average frame rate, and file size.',
    tool: { name: 'Video Toolkit', href: '/tools/video-toolkit/' },
  },
  {
    date: '2026-11-30',
    title: 'Adjust picker colors with the keyboard',
    description:
      'Use the arrow keys on the hue, saturation, and brightness sliders in shared color pickers. Press Escape to close the picker and return to its swatch.',
    tool: { name: 'Tools', href: '/tools/' },
  },
  {
    date: '2026-11-29',
    title: 'Reopen SVGs in Icon Maker',
    description:
      'Use Open SVG to load a previously exported icon and edit its artwork, colors, background, scale, and offset.',
    tool: { name: 'Icon Maker', href: '/tools/icon-maker/' },
  },
  {
    date: '2026-11-27',
    title: 'Look up icons in Icon Maker',
    description:
      'Use the Look up icons link in the Icon panel to open the Font Awesome free collection or Bootstrap Icons in a new tab and find the icon name you need.',
    tool: { name: 'Icon Maker', href: '/tools/icon-maker/' },
  },
  {
    date: '2026-11-18',
    title: 'Palette & Gradient Studio',
    description:
      'A new tool that pulls a color palette out of any image, then builds gradients from those swatches — per-stop position and color, presets, and export as CSS variables, PNG, or SVG.',
    tool: { name: 'Palette & Gradient Studio', href: '/tools/palette-studio/' },
  },
  {
    date: '2026-11-18',
    title: 'Favicon Generator',
    description:
      'Turn one SVG or PNG into a complete web icon set: favicon.ico, PNG sizes up to 512, an Apple touch icon, the web manifest, and the HTML tags — all from a single upload.',
    tool: { name: 'Favicon Generator', href: '/tools/favicon-generator/' },
  },
  {
    date: '2026-11-18',
    title: 'Settings that stick, and links that share them',
    description:
      'Case Converter, QR Generator, Image Resizer, Image Compressor, and SVG to PNG remember your options between visits, and the URL carries them so a shared link opens with the same setup. Files and results are never stored.',
  },
  {
    date: '2026-11-18',
    title: 'Related tools and a way to ask for more',
    description:
      'Every tool page now ends with related tools from the same family, and the tools page gained a request panel that opens a pre-filled issue.',
  },
  {
    date: '2026-11-18',
    title: 'Emoji artwork in Icon Maker',
    description:
      'The common Noto and Twemoji glyphs ship with the site and load instantly, even offline. Anything outside that set still loads artwork from the set you picked, so the two sources always look different.',
    tool: { name: 'Icon Maker', href: '/tools/icon-maker/' },
  },
  {
    date: '2026-11-18',
    title: 'Install the tool suite as an app',
    description:
      'The site is now an installable app with an offline cache for the pages and tools you visit, and every tool carries its own social preview image when shared.',
  },
  {
    date: '2026-11-18',
    title: "A 'What's new' page",
    description:
      'Shipped changes now have a home at /changelog/, and the three most recent ones surface on the tools page.',
  },
  {
    date: '2026-11-17',
    title: 'Image Compressor',
    description:
      'A new tool for batch compression and JPEG, PNG, and WebP conversion, with a quality slider, before/after sizes, and single or ZIP download. Originals are kept when re-encoding would make them larger.',
    tool: { name: 'Image Compressor', href: '/tools/image-compressor/' },
  },
  {
    date: '2026-11-16',
    title: 'Colorable SVG artwork in Icon Maker',
    description:
      'Uploaded SVGs can be recolored per path or per region, with custom colors carried through SVG, PNG, and Android VectorDrawable exports.',
    tool: { name: 'Icon Maker', href: '/tools/icon-maker/' },
  },
  {
    date: '2026-10-28',
    title: 'Back to top button',
    description:
      'The footer gained a TOP button that scrolls back to the start of the page and respects reduced-motion preferences.',
  },
  {
    date: '2026-10-27',
    title: 'Web standards pass',
    description:
      'Valid HTML and metadata plus accessibility fixes across the pages and tools, with keyboard and screen-reader behavior tightened up.',
  },
  {
    date: '2026-10-26',
    title: 'Unified button and link treatments',
    description:
      'Buttons and links now share one hover language, and disabled states look and behave consistently everywhere.',
  },
  {
    date: '2026-10-21',
    title: 'Shared top bar with search and menu',
    description:
      'Every page now carries one sticky bar with the page title, back link, instant search, and a compact site menu.',
  },
  {
    date: '2026-10-21',
    title: 'Tool card and control polish',
    description:
      'Tool cards, range sliders, and color inputs got a visual pass — cards lift on hover without shifting layout.',
  },
  {
    date: '2026-09-25',
    title: 'Projects, policies, and the design system',
    description:
      'Added the project showcase, the privacy and terms pages, and a live design-system reference built from the real classes.',
  },
];
