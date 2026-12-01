# Design system

## Tokens (see `src/app/globals.css`)
Surfaces: `--bg` page, `--rail` side rail, `--bar` title/status bars, `--cell` cards, `--cellom` muted cells, `--line` borders.
Text: `--txt` primary, `--txt2` secondary, `--mut` labels, `--mut2` helper text.
Accent: `--acc` (blue), `--rep-bg` primary button (lime in dark, navy in light).
Status: `--good`, `--warn`, `--info`, `--bad` (+ `-bg` tints). Equipment: `--c-lift/gen/ac/filter/panel`.
Screen tone: `.tone-energy|water|alarm|sched|hist|light` sets the header icon tile colours per theme.

## Type
Inter 400–700. Screen title 32/700, card label 13/700 letter-spaced, big value 40/700 tabular numbers, body 14–17.

## Spacing and shape
Workspace padding 24/32; card radius 18, padding 22/24; controls 44–48 px high (touch/operator friendly); switches 64×36.

## Components (src/components/ui/primitives.tsx)
Card, Chip(good|warn|info|bad), Toggle, Segmented, RouteTabs, ActionButton, ReportButton, IconButton, StatTile, KV.

## Rules we kept
1. Icons sit directly on the surface (no filled tile) for equipment/alarm illustrations.
2. Dark and light use identical layout; only token values change.
3. Animated equipment states must reflect *confirmed* feedback, never the command (industrial-safety rule).
4. Fixed 1920×1080 artboard: the title bar is drawn at real Windows size (32 px tall, 46×32 caption buttons) and is not scaled; everything below it is laid out at 1920×1040 px and `ScaleToFit` (in `AppShell`) scales that content to the space under the title bar and stretches the stage along any extra width or height, so it always fills the window with no bars. Design in pixels at that size and let flex layouts absorb extra space (do not assume exactly 1920 wide); do not use `vw`/`vh` inside the UI (use `%` of the stage instead).

## Assets and font

| Item | Location | Notes |
|---|---|---|
| Main-menu building photo | `public/images/building-hero.jpg` | Full-cover `<img>` behind the hero; overlay `#6D6D6ECC` (grey, 80 % opacity) sits on top |
| DIMO logo | `public/branding/dimo-logo.png` | Shown in the white "About" bar, height 64 px |
| Equipment / alarm SVGs | `public/equipment/`, `public/alarms/` | Custom icon kits |
| Font | `@fontsource-variable/inter` (npm) | Self-hosted, imported in `src/app/layout.tsx`; works offline inside Electron (no Google Fonts link) |

Main-page values (hero padding 68/60, h1 58 px white `#FFFFFF` (dark `#202020` was unreadable on the grey overlay), cards 144 px, tiles 72 px, menu columns max 700 px) are the `.hero*` / `.menu-*` classes in `globals.css`.

## Motion

Library: [Motion](https://motion.dev) (`motion` package) for JS-driven animation; the View Transitions API for the theme switch.
Shared settings live in `src/lib/motion.ts`. Keep motion short and calm (operator screen).

| Animation | Where | Notes |
|---|---|---|
| Theme switch | `ThemeProvider` | New theme grows as a circle from the theme button (`document.startViewTransition` + `clip-path`). CSS transitions are frozen during the switch (`.theme-switching`). |
| Screen entrance | `PageEntrance` (in `AppShell`) → `playEntrance` | Staggered fade-up of headers and cards, ~0.4 s. The main-menu photo only fades in (0.9 s, opacity only, never moves). |
| Dialog open | `MaintenanceDialog` → `playDialogOpen` | Backdrop fade + panel scale-up. |
| Hover | `globals.css` | Cards/buttons lift with the `translate` property (never `transform`, which the entrance animation writes). |

Rules: large background images are preloaded and only fade in, never move; every animation is skipped when the OS asks for reduced motion; never animate equipment state from a command (feedback only).
