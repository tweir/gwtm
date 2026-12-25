# Requirements and decisions

## Original brief

A tab management extension for the Edge browser with a full-page UI.

1. The UI presents all open tabs in a tree with three levels: **Category › Site › Tab**.
2. **Category** is arbitrary. Membership is configured by a set of regular expressions matched against tab URLs.
3. **Site** groups all tabs on the same domain.
4. A site can appear in more than one category, depending on which patterns match.
5. The **Tab** level shows individual tabs with the page's icon and title.
6. Every level has a **close** button that closes all tabs enclosed by that node (a whole category, a whole
   site, or one tab).
7. **Double-clicking** a tab activates its window and focuses that tab. It must not open a new window or tab
   with the same URL.
8. Settings allow **managing categories**: adding and removing categories, and adding and removing patterns
   within a category.
9. The **windows** the tabs live in are not shown in the UI.
10. The toolbar icon shows the **total number of tabs**.

## Clarifications

These were ambiguous in the brief and were settled by asking.

| Question | Decision | Alternative that was offered |
|---|---|---|
| A tab's URL matches patterns in several categories. Where does it appear? | Under **every** matching category. Closing it in one place removes it everywhere. | First matching category only, with categories in priority order |
| A tab matches no category. | It goes in a built-in **Uncategorized** category, always last. Nothing is hidden. | Hide unmatched tabs |
| How does the Site level treat subdomains? | **Full hostname**: `mail.google.com` and `docs.google.com` are separate sites. | Registrable domain (`google.com`), with or without a subdomain hint on each tab |
| What does clicking the toolbar icon do? | Opens a **small popup** with per-category counts and an "Open tab manager" button. | Open the full-page manager directly |
| Closing a category or site can remove many tabs. What is the safety net? | An **Undo toast**. No confirmation dialogs. | Confirm dialog; both; neither |
| Technology | **TypeScript + Vite**, no UI framework. | Vanilla JS with no build step; React |

### Extras that were suggested and accepted

Tree:
- Search / filter box
- Quick "add to category" from a site or tab row
- Tab state indicators (pinned, playing audio, muted, sleeping) and protection of pinned tabs during bulk closes

Settings:
- Live pattern tester
- Import / export as JSON
- Sync across devices
- Category colour and ordering

## Assumed defaults

These were chosen without asking, listed in the approved plan as cheap to change.

| Topic | Behaviour |
|---|---|
| Regex semantics | JavaScript `RegExp`, case-insensitive, unanchored, tested against the full URL (the pending URL while a tab is still navigating). Invalid patterns are flagged in settings and ignored when matching. |
| Site key | The hostname with a leading `www.` dropped, so `www.github.com` and `github.com` are one site. A non-default port is part of the key (`localhost:3000`). Non-web tabs group by scheme (`edge://`, `file://`, `chrome-extension://`, `about:`). |
| The manager's own tab | Not listed in the tree. The badge counts every open tab including it, so the badge reads one higher than the manager's total. |
| Closing with a filter active | A category or site close button closes only the tabs currently shown under that row. Its tooltip states the count. |
| Pinned tabs | Skipped by category and site closes (a setting, on by default). A pinned tab's own close button always closes it. |
| Undo | Re-creates tabs from a snapshot of URL, window, position and pinned state. Works for any number of tabs, but back/forward history and form contents are not restored. |
| Tab count | Shown as the toolbar **badge**; the icon artwork itself does not change. |
| InPrivate | InPrivate tabs appear only if "Allow in InPrivate" is enabled for the extension. |
| Starter categories | Until a configuration is saved, four example categories are shown (Dev, Docs, Social, Media). |

## Changes made while building

- Icons are drawn by a dependency-free Node script (`scripts/make-icons.mjs`) rather than by converting an SVG
  with `sharp`.
- Extension pages group under `chrome-extension://` (the scheme the browser reports), not `extension://`.
- Added keyboard support beyond the plan: arrow-key navigation, `Delete` to close, `C` to add to a category.
- Choosing a category in the "add to category" menu that already has the site's rule **removes** the rule, so the
  menu works as a toggle.
- The popover used by the category and colour pickers was factored into `src/shared/menu.ts`.
