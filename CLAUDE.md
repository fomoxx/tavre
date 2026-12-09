# Contributor / agent guidance

Read `docs/canvas-workspace-plan.md` completely before product changes. It is the Development Standard; do not reopen its confirmed MVP boundaries.

- Keep workspace persistence, render geometry, built-in widgets, and shared UI separate.
- Use one canonical layout. Scale first (down to 80%) across both width and height, derive packed fallback only below that floor (fitting within one screen with no vertical or horizontal scrollbar). Never save responsive coordinates.
- Built-in widgets live in `src/newtab/widgets/` and are placed in `workspaces[].items` with `kind: 'widget'`, default `2×1` (`wide`) and optional `2×2` (`large`) spans, and synced inside WebDAV `workspaces`.
- Search is centered in the surrounding Canvas in a non-droppable reserved region.
- Never allow horizontal scrolling on the page or Dock.
- Maintain English, Chinese and Japanese together.
- Keep short non-looping motion and a reduced-motion fallback.
- Preserve existing user changes. No unrelated cleanup or broad architecture layers.
- Run build, lint, unit tests and browser tests; keep demo fixtures synthetic.
- Never commit local credentials, bookmark exports, profiles or generated packages.

See `CONTRIBUTING.md` for commands and module boundaries.
