# Agent instructions

GW Tab Manager is a Microsoft Edge extension (Manifest V3, TypeScript + Vite, no UI framework). It shows every
open tab in a full-page **Category › Site › Tab** tree, where categories are user-defined regexes matched
against tab URLs. The toolbar badge shows the tab count; a popup and a settings page complete it.

Read [docs/requirements.md](docs/requirements.md) before changing behaviour and
[docs/architecture.md](docs/architecture.md) before changing structure.

## Commands

| Task | Command |
|---|---|
| Type-check and build `dist/` | `npm run build` |
| Unit tests | `npm test` |
| One unit test file / one test | `npx vitest run tests/tree.test.ts` / `npx vitest run -t "filters by title"` |
| End-to-end tests (build first) | `npm run e2e` |
| e2e in installed Edge | `E2E_CHANNEL=msedge npm run e2e` |
| Rebuild on change | `npm run dev` |
| Regenerate icons | `npm run icons` |

The e2e suite loads `dist/`, so it tests whatever was last built: run `npm run build` first. Its tests are one
serial flow in a shared browser, each building on the one before, so always run the whole file (about 4 seconds);
selecting a single test with `-g` fails. If the browser fails to launch with `spawn UNKNOWN`, see "Running it"
in [docs/testing.md](docs/testing.md).

Before reporting a change as done, run `npm run build`, `npm test` and `npm run e2e`, and say which you ran.

## Layout

```
manager.html, popup.html, options.html   page entry points (Vite inputs)
public/manifest.json, public/icons/      copied to dist/ unchanged
src/background.ts                        service worker: badge count only, stateless
src/shared/                              types, site key, regex matcher, tree builder, config + storage, tab helpers, DOM helpers
src/manager/ src/options/ src/popup/     one folder per page
tests/                                   Vitest, pure logic only
e2e/                                     Playwright, real browser with the built extension
docs/                                    requirements, architecture, configuration, testing, backlog
dist/                                    build output - never edit by hand
```

## Rules that are easy to break

**Product rules live in pure functions.** `src/shared/site.ts`, `matcher.ts`, `tree.ts` and the validation part
of `config.ts` must stay free of `chrome.*` and DOM calls so Vitest can run them in Node. Put new matching,
grouping or filtering behaviour there, with unit tests, not in page code.

**Tab titles and URLs are untrusted text.** Build DOM with `h()` from `src/shared/dom.ts`, which sets
`textContent`. Do not use `innerHTML` with anything derived from a tab, a category name or a pattern. The only
`innerHTML` in the codebase is `icon()`, fed by a constant table.

**Manager page: delegated events, full re-render.** `src/manager/main.ts` has one `click`, `dblclick` and
`keydown` listener on the tree root and finds model objects through `data-kind` / `data-cat` / `data-site` /
`data-tab`. Do not attach listeners to individual rows; they are rebuilt on every change. `render()` skips the
DOM update when its JSON signature is unchanged, so anything that should affect the display must be part of the
signature.

**Settings page: text edits must not re-render.** Name and pattern edits commit on `change`, which fires as
focus leaves the field, usually because something else was clicked. Rebuilding the list then destroys the click
target. Use `commit(next, { rerender: false })` and update the DOM in place for text edits; re-render only for
structural changes.

**All configuration I/O goes through `src/shared/config.ts`.** Storage is one key per category (`cat:<id>`) plus
`meta`, to stay under sync's per-item quota, with a fallback to local storage. `loadConfig()` must not write:
starter categories are returned from code so a new device does not overwrite a config still arriving via sync.

**Focusing a tab never creates one.** `focusTab` only calls `tabs.update` and `windows.update`. This is a stated
requirement.

**Keep the worker stateless.** MV3 suspends `background.ts` at will. It recounts from `tabs.query` on every
event rather than tracking a count.

**Build names are load-bearing.** `manifest.json` refers to `background.js`, `manager.html`, `popup.html` and
`options.html` by name; `vite.config.ts` pins entry file names for that reason. Vite 8 calls the option
`build.rolldownOptions`.

**TypeScript is strict with `noUncheckedIndexedAccess`.** Indexing an array yields `T | undefined`; handle it
rather than casting.

## Ask before doing

- Adding a permission, host permission or content script. The extension currently needs only `tabs` and
  `storage` and never touches page content; that is a selling point.
- Adding a runtime dependency or a UI framework. There are none today.
- Changing any decision recorded in [docs/requirements.md](docs/requirements.md), for example listing a tab
  under every matching category, grouping by full hostname, or Undo instead of confirmation dialogs.
- Changing the storage layout or export format in a way that old saved configs or exported files cannot load.

## Tests

- New rule in `src/shared` → unit test in `tests/`.
- New user-visible flow → a test in `e2e/smoke.spec.ts`. Tests there run serially and share one browser and one
  manager page, so leave the tabs and configuration as you found them (the existing tests use Undo for this).
- e2e pages are served from a local HTTP server on `*.localhost` names. Real domains such as `github.com` cannot
  be used over HTTP because the browser forces them to HTTPS.
- [docs/testing.md](docs/testing.md) lists what is not covered; update that list when you close a gap.

## Docs

When behaviour changes, update the page in `docs/` that describes it and the usage section of `README.md` in the
same change. Limitations and unbuilt ideas go in [docs/backlog.md](docs/backlog.md).
