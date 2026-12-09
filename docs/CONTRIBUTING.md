# Contributing to Folio

Welcome! This guide covers how we design, build, and ship Folio. Read it
before your first PR — the conventions here exist because they keep the
design system coherent.

## Before You Start

1. Read `docs/DESIGN-SYSTEM.md` (tokens, colors, radius, layers, motion).
2. Read `docs/MARKDOWN-STYLE.md` (the 0.7 markdown spec: GFM + mx
   extensions, type scale, spacing).
3. Read `docs/FEATURE.md` for the feature registry (what exists, what's
   planned, e.g. §17 mobile nav tray).
4. Check the open tasks at the bottom of this file before starting work —
   don't take something someone else already claimed.

## Git Conventions

- **Branches**: one feature branch per change (`feat/...`, `fix/...`,
  `docs/...`). Version branches (`v0.5`, `v0.6`, `v0.7`) collect a release.
- **Commits**: English, imperative, small steps. One commit = one thing.
  Use conventional prefixes when it helps: `feat(scope):`, `fix(scope):`,
  `docs(scope):`, `test(scope):`, `refactor(scope):`, `chore(scope):`.
  Title under ~70 chars; add a body when the *why* isn't obvious.
  Example: `fix(prose): remove the diary drop cap`.
- **Never force-push shared branches**, and don't rewrite history on
  `v*` branches that others may have pulled.
- **Push is the maintainer's job** unless agreed otherwise. Feature work
  lands as commits; the maintainer reviews and pushes.
- One logical change per PR. If you find an unrelated issue, mention it in
  the PR instead of sneaking it in.

## Verification Before Commit

Both must pass, no exceptions:

```bash
pnpm vitest run      # full suite (takes ~30s+, don't cut it short)
npx tsc --noEmit     # type check
```

- If a test fails, fix the real cause. **Never relax or delete a contract
  test just to make it pass** — a contract test that needs changing means
  the design rule itself changed; say so in the PR.
- For visual changes, also run the dev server (`pnpm dev`) and check the
  relevant routes, plus light **and** dark themes. Mobile layout changes
  should be checked at ~390px and a touch-tablet size (~820px).

## Design Rules

- **Tokens only.** Never hardcode colors, radii, or spacing in components.
  Everything lives in `src/design-system/tokens/tokens.css` as a CSS
  variable. New tokens must have a single source of truth — no aliasing
  two values.
- **Dark theme is not free.** Every new color/contrast decision needs an
  independent check in dark mode; same hue ≠ same contrast.
- **Contrast floor**: interactive text/background pairs stay ≥ 3:1; body
  text stays readable in both themes. The contract tests in
  `tests/design-color-system.test.ts` guard this — respect the thresholds.
- **Scope discipline**: change only what the task requires. Drive-by
  refactors, "while I'm here" cleanups, or renaming unrelated things will
  be asked to be split out.
- **Motion**: respect `prefers-reduced-motion`; every animation needs a
  reduced-motion fallback.

## Styling Architecture

Styles are layered under `src/design-system/styles/`:

| File | Role |
| --- | --- |
| `prose.css` | article body typography |
| `reading.css` | reading-page blocks (article info, AI disclosure, banners) |
| `code-block.css` | code card shell |
| `link-pop.css` | URL hover popover |
| `material.css` / `controls.css` | surfaces and buttons |

Global chrome (nav, sheets) lives in `src/app/globals.css`. When adding
styles, put them in the matching layer, not ad hoc in components.

## Testing

- Contract tests (`tests/design-*`, `tests/markdown-css-contract*`) pin
  design decisions. If you change a design decision, update the contract
  **in the same PR**, with a commit that references the rule change.
- New features get tests: unit for logic, component tests for UI, and
  visual fixtures (`src/visual-tests/`) for markdown/style work.
- `docs/audits/` is local-only research material — never commit it.

## Docs Sync

- Behavior changes → update `docs/FEATURE.md`.
- Token/design-system changes → update `docs/DESIGN-SYSTEM.md`.
- Markdown style changes → update `docs/MARKDOWN-STYLE.md`.
- `tests/design-doc-sync.test.ts` enforces parts of this — keep docs and
  tests moving together.

## PR Checklist

- [ ] `pnpm vitest run` passes (full suite)
- [ ] `npx tsc --noEmit` clean
- [ ] Commits are small, English, imperative
- [ ] No hardcoded values that should be tokens
- [ ] Dark theme checked
- [ ] Docs updated if behavior/design changed
- [ ] Scope contained to the stated goal

## Current Open Tasks

Pick one, comment on it, then work on a feature branch.

| Task | Scope | Notes |
| --- | --- | --- |
| TOC mobile entry | article pages, mobile header | Pending decision: lightweight icon entry + reuse bottom sheet. Wait for maintainer sign-off before coding. |
| More-button restyle | `src/components/reading/action-rail.tsx`, `controls.css` | Subscribe → solid, Like → pressed-first, Share → outline; hover raises contrast only. Spec in the 0.7 audit notes. |
| mx markdown extensions | `src/lib/content/markdown.ts`, style layers | Spec in `docs/MARKDOWN-STYLE.md` (§ mx extensions). Start small: one extension per PR. |
| Diary width question | `src/app/notes/[nid]/page.tsx` | Investigate whether the diary body should widen to match posts; decide with Shiro reference before changing. |
| NOT TESTED items | `docs/audits/MARKDOWN-STYLE-0.7-IMPLEMENTATION-2026-12-08.md` | B3/D2 visual checks (kbd/mark) after dev-server restart; D7 checkbox size decision. |

*Last updated: 2026-12-09.*
