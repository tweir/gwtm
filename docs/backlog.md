# Limitations and ideas

## Known limitations

| Limitation | Why | Possible improvement |
|---|---|---|
| Undo reopens tabs as fresh page loads; back/forward history, scroll position and form contents are lost. | Tabs are re-created with `tabs.create`. The browser's own session restore keeps history but only remembers the 25 most recently closed entries, which is not enough for a bulk close. | Use `sessions.restore` when 25 or fewer tabs were closed, and fall back to re-creating them otherwise. Needs the `sessions` permission. |
| Only the most recent close can be undone. | One toast, one snapshot. | Keep a short history of closes. |
| The badge reads one higher than the manager's total. | The badge counts every tab; the manager omits its own. | Subtract manager tabs from the badge, or show the manager's tab in the tree. |
| Favicons may be fetched from the sites. | The page displays the icon URL each tab reports. | Use the browser's local favicon cache (`_favicon` API, `favicon` permission). |
| A tab's "add to category" tick only reflects the exact generated rule. | A site can already be in a category through a broader hand-written pattern, which the menu does not detect. | Show which categories currently match the site, separately from which contain the generated rule. |
| Closing hundreds of tabs takes the browser several seconds. | The time is spent inside the browser after one `tabs.remove` call; the tree updates at once and a message is shown meanwhile. | Nothing in the extension's hands. |
| With several thousand tabs the popup takes most of a second to open. | It reads every tab to count them per category; see the stress test in [testing.md](testing.md#stress-test). | Show the total from the badge first and fill in the categories afterwards. |
| Only English. | The name, description and tooltip are in `_locales/en`; text in the pages is still in the code. | Move page text to `chrome.i18n` messages, then add languages. |
| Grouping is by full hostname only. | Chosen during requirements. | A setting to group by registrable domain (`google.com`), which needs a bundled public-suffix list. |

## Ideas considered but not built

Offered during requirements and not selected:

- **Duplicate detection** – flag tabs sharing a URL and offer "close duplicates".
- **First-match categories** – a tab appears only in the first category it matches, with categories as a priority
  list.
- **Registrable-domain grouping** – with or without a subdomain hint on each tab row.
- **Confirmation dialogs** for large closes, alone or in addition to Undo.
- **Toolbar click opens the manager directly**, with no popup.

Not raised, but natural next steps:

- Sort options for sites and tabs (by title, by most recently used).
- Bulk actions on a category or site other than close: move to a new window, bookmark, sleep (discard).
- A scratch input in the pattern tester for trying a pattern without adding it.
- A keyboard shortcut (`commands` in the manifest) to open the manager.
- Matching on tab title as well as URL.
- A "reset to starter categories" button.
- Drawing the count into the icon itself for larger digits than the badge allows.
- Uploading to the store from the CI workflow's release job, using the Partner Center publish API. It needs API
  credentials stored as repository secrets; today the zip is uploaded by hand ([publishing.md](publishing.md)).
