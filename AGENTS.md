# Agent Guidelines

Follow `CLAUDE.md`, `CONTRIBUTING.md`, and `docs/canvas-workspace-plan.md` for repository rules and module boundaries.

- Run `npm run format:check`, `npm run lint`, `npm test`, `npm run build`, `npm run build:demo`, and `npm run test:e2e` before opening a pull request.
- Keep English (`en`), Chinese (`zh`), and Japanese (`ja`) locale parity in `src/newtab/locales/index.js`.
- Never commit local credentials, bookmark exports, browser profiles, or generated artifacts (`build/`, `dist-demo/`, `releases/`).
