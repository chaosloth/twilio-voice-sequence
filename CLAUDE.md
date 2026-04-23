# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

Package manager is pnpm (see `pnpm-workspace.yaml`, `pnpm-lock.yaml`), though the README suggests `npm i`. Both work.

- `pnpm dev` — start Vite dev server
- `pnpm build` — production build via `vite build`

There is no test runner, linter, or typechecker configured. There is no `tsconfig.json` — TypeScript is transpiled by Vite only, so type errors will not fail the build.

## Project origin

This is a Figma Make export (see `package.json` name `@figma/my-make-file`, README links to Figma). Two constraints flow from that:

- `vite.config.ts` comment: the React and Tailwind plugins "are both required for Make, even if Tailwind is not being actively used – do not remove them."
- The config declares a custom `figma:asset/` resolver that rewrites `figma:asset/<filename>` imports to `src/assets/<filename>`. Imports in the codebase may use this prefix.
- `assetsInclude` whitelist in `vite.config.ts` is restricted to `.svg` and `.csv`. The config explicitly warns against adding `.css`, `.tsx`, or `.ts`.

## Architecture

Single-page React app. `src/main.tsx` mounts `<App />`, which renders only `<SequenceDiagram />`. `SequenceDiagram` owns the view-mode state and swaps between three fullscreen views via `ViewModeSwitcher`:

- **Sequence** (`src/app/components/sequence-diagram.tsx`, ~1500 lines) — the default and primary view. Renders an animated SIP/voice-AI call flow between ~16 hand-authored `Participant`s using a large hand-authored `Step[]` array of `note` and `message` entries. Each step carries `details` and `extendedDetails` surfaced by click-through UI. Playback/zoom/step controls live here.
- **Architecture** (`architecture-view.tsx`) — spatial node-and-edge diagram of the same systems, built from a hand-authored `ArchNode[]` with absolute `x/y/w/h` coordinates grouped by `group` (e.g. `ai`, `twilio`). `ArchConnection[]` defines edges.
- **Explanation** (`explanation-view.tsx`) — accordion of `Phase` entries summarizing each phase of the sequence.

The three views are **parallel descriptions of the same conceptual model** (a voice-AI call through Twilio). The canonical source is the `steps`/`participants` data in `sequence-diagram.tsx`; `architecture-view.tsx` nodes and `explanation-view.tsx` phases are curated re-framings of that same content. When editing call-flow semantics, update all three to keep them in sync. Phase labels in `explanation-view.tsx` reference step ranges (e.g. "Steps 15–20") that must match the sequence.

All diagram content — participant metadata, message labels, phase groupings, node positions, connection lines — is hand-authored in those component files. There is no data/content layer to edit separately.

## Styling

- Tailwind v4 via `@tailwindcss/vite`. Entry CSS is `src/styles/index.css`, which imports `fonts.css`, `tailwind.css`, and `theme.css`.
- `src/styles/theme.css` defines the design tokens (light + `.dark` variants) and a base layer that sets default typography for `h1`–`h4`, `p`, `label`, `button`, `input`. These base styles apply automatically; Tailwind utilities (`text-sm`, `font-normal`, etc.) override them.
- shadcn/ui components live in `src/app/components/ui/`. Use the `cn()` helper from `src/app/components/ui/utils.ts` (clsx + tailwind-merge) for class composition.
- Path alias: `@` → `src` (configured in `vite.config.ts`).
- Animations use `motion/react` (Framer Motion successor). Icons from `lucide-react`.

## Conventions

- `guidelines/Guidelines.md` is an unfilled template from Figma Make — not project-specific guidance.
- No git history in this directory (`Is a git repository: false`).
