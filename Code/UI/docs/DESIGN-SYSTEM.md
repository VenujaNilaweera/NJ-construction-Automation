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
