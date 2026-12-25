# GW Tab Manager

A Microsoft Edge extension (Manifest V3) that shows every open tab, across all windows, in one full-page tree:

**Category › Site › Tab**

- **Category** – a named set of regular expressions matched against tab URLs. A tab is listed under *every*
  category it matches; tabs matching none go to the built-in **Uncategorized** group.
- **Site** – tabs grouped by full hostname (`mail.google.com` and `docs.google.com` are separate; a leading
  `www.` is ignored). Internal pages group by scheme (`edge://`, `file://`).
- **Tab** – favicon, title, and indicators for pinned / playing audio / muted / sleeping tabs.

Windows are intentionally not shown.

## Using it

| Action | How |
|---|---|
| Switch to a tab | Double-click it (or select it and press Enter). The existing tab and its window are focused; nothing new is opened. |
| Close tabs | The ✕ on a category, site or tab row closes everything inside that row. A toast offers **Undo**. |
| Filter | Type in the filter box (`/` focuses it, `Esc` clears). Close buttons then act only on what is shown. |
| Add a site to a category | The tag button on a site or tab row (or `C`), then pick a category or name a new one. |
| Keyboard | Arrow keys move and expand/collapse, `Delete` closes the selected row. |

The toolbar icon's badge shows the total number of open tabs. Clicking it opens a small popup with per-category
counts and a button for the full-page manager (an already open manager tab is reused).

### Settings

Right-click the toolbar icon › **Extension options**, or use **Settings** in the manager.

- Add, rename, recolour, reorder (drag the grip or use the arrows) and delete categories.
- Add, edit and remove patterns. The **pattern tester** shows which open tabs a pattern matches as you type and
  flags invalid regular expressions.
- **Skip pinned tabs** when closing a category or site (on by default).
- **Export / Import** the configuration as JSON.

Patterns are JavaScript regular expressions, case-insensitive, matched anywhere in the full URL. Anchor them
yourself when you need to, e.g. `^https?://(www\.)?github\.com/`.

Categories are stored in the browser's synced extension storage, so they follow your Edge profile. If the
configuration ever outgrows the sync quota it is kept on the device instead, and the settings page says so.

### Good to know

- **Undo** re-opens closed tabs at their old positions, but as fresh page loads: back/forward history and form
  contents are not restored.
- The manager does not list its own tab; the badge counts every tab, so it reads one higher than the manager's total.
- InPrivate tabs appear only if you enable *Allow in InPrivate* for the extension.
- Favicons are loaded from the address each tab reports, so the manager page may fetch them from the sites.
- Closing hundreds of tabs at once takes the browser a few seconds. The tree updates immediately and Undo is
  offered when the browser has finished.

## Install (unpacked)

```
npm install
npm run build
```

Then in Edge: `edge://extensions` › turn on **Developer mode** › **Load unpacked** › choose the `dist` folder.
After changing code, run `npm run build` again and press **Reload** on the extension card.

## Development

| Command | What it does |
|---|---|
| `npm run dev` | Rebuild `dist/` on every change |
| `npm run build` | Type-check and build `dist/` |
| `npm test` | Unit tests (Vitest) for matching, site grouping, tree building and config validation |
| `npm run e2e` | End-to-end test: loads `dist/` into Chromium and drives the real pages (needs `npm run build` and, once, `npx playwright install chromium`). Set `E2E_CHANNEL=msedge` to run it in the installed Edge instead. |
| `npm run icons` | Regenerate `public/icons/*.png` |
| `npm run stress` | Time the pages with 1,200 sleeping tabs (`npm run stress -- 3000` for another count) |
| `npm run package` | Build and write `release/gw-tab-manager-<version>.zip` for the store. CI runs this on every push to `main` and publishes the zip as a [GitHub release](docs/publishing.md#github-releases). |
| `npm run store-assets` | Regenerate the store listing images in `store/` |
| `npm run check-listing` | Check the store listing text against the store's limits |

```
manager.html, popup.html, options.html   page entry points
public/manifest.json                     extension manifest (copied to dist/)
src/background.ts                        service worker: toolbar badge count
src/shared/                              types, regex matcher, site key, tree builder, storage, tab helpers
src/manager/                             full-page tree
src/options/                             settings: categories, patterns, tester, import/export
src/popup/                               toolbar popup
tests/                                   unit tests
e2e/                                     browser test
scripts/                                 icons, store images, stress test, store package
store/                                   generated images for the store listing
```

Permissions: `tabs` (read tab titles/URLs, close and focus tabs) and `storage` (save categories). No host
permissions and no content scripts — the extension never reads or changes page content. See the
[privacy policy](PRIVACY.md).

## Documentation

More detail lives in [`docs/`](docs/README.md):

- [Requirements and decisions](docs/requirements.md) – the brief, what was clarified, what was assumed
- [Architecture](docs/architecture.md) – pages, modules and data flow
- [Configuration reference](docs/configuration.md) – pattern syntax, site grouping, JSON format, storage
- [Testing](docs/testing.md) – what the test suites cover and how to run them
- [Limitations and ideas](docs/backlog.md)
- [Publishing](docs/publishing.md) and the [store listing](docs/store-listing.md) – submitting to Microsoft Edge
  Add-ons

## License

[MIT](LICENSE)
