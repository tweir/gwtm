# Store listing

Everything to enter in Partner Center for the Microsoft Edge Add-ons listing, ready to paste. The order follows
the submission pages. [publishing.md](publishing.md) has the steps around it.

`npm run check-listing` checks the text in this file against the store's length limits and for names of other
browsers, which the store's policies do not allow in a listing.

## Package

Upload `release/gw-tab-manager-<version>.zip`, produced by `npm run package`, or the zip attached to a
[GitHub release](publishing.md#github-releases).

## Availability

| Field | Value |
|---|---|
| Visibility | **Hidden** for the first submission. The listing is reachable only by its direct link until you have installed the store build and checked it; then change this to Public. |
| Markets | All markets |

## Properties

| Field | Value |
|---|---|
| Category | Productivity |
| Does the extension access, collect or transmit personal information? | **Yes** - it reads tab addresses and titles, which the store's policies count as web browsing activity, even though nothing leaves the browser |
| Privacy policy URL | `https://github.com/tweir/gwtm/blob/main/PRIVACY.md` |
| Website URL | `https://github.com/tweir/gwtm` |
| Support contact | `https://github.com/tweir/gwtm/issues` |
| Mature content | No |

The privacy policy URL only works once `PRIVACY.md` is on the `main` branch on GitHub. Open the link before
submitting.

## Privacy

### Single purpose

<!-- listing:single-purpose -->
GW Tab Manager has one purpose: to show all of the user's open tabs in a single organized list, grouped by
user-defined category and by site, so that the user can find, switch to and close tabs.
<!-- /listing -->

### Permission justifications

**tabs**

<!-- listing:justify-tabs -->
Needed to read the address, title and icon of each open tab so they can be listed, grouped by site and matched
against the user's category patterns; to count open tabs for the toolbar badge; and to close tabs or switch to a
tab when the user asks. Tab data is used only inside the extension's own pages and is not transmitted anywhere.
The only tab data that is saved is the site name in a category pattern, when the user chooses to add a site to
a category.
<!-- /listing -->

**storage**

<!-- listing:justify-storage -->
Needed to save the user's categories (name, color and patterns) and display settings. Synced storage is used so
that the categories are available on the user's other signed-in devices, with local storage as a fallback and
for remembering which groups are collapsed.
<!-- /listing -->

### Remote code

**No.** All code is inside the package. The extension loads no scripts from the network, uses no `eval`, and the
package is not minified or obfuscated.

### Data usage

The form lists kinds of data and asks which ones the extension handles. The exact list is only visible on the
form, so read each option; this is the reasoning to apply:

- **Web history / browsing activity** is the one category that applies: the extension reads the addresses and
  titles of open tabs. Tick it if the question is about data the extension *accesses* or *handles*.
- If the question is about data that is *collected* or *transmitted off the device*, the answer is none.
- Nothing else applies: no personally identifiable information, health, financial, authentication, personal
  communications, location, user activity (clicks, keystrokes) or page content.

The three certifications usually asked for are all true and can be ticked: the data is not sold or transferred
to third parties, is not used for purposes unrelated to the extension's single purpose, and is not used to
determine creditworthiness or for lending.

## Store listing (English)

| Field | Value |
|---|---|
| Display name | GW Tab Manager (taken from the package) |
| Short description | Taken from the package: `extDescription` in `public/_locales/en/messages.json` |
| Extension logo | `store/logo-300.png` |
| Small promotional tile | `store/tile-440x280.png` |
| Large promotional tile | `store/tile-1400x560.png` |
| Screenshots | `store/screenshot-1-tree.png` to `store/screenshot-5-dark.png`, in that order |
| YouTube video URL | Leave empty |

### Description

<!-- listing:description -->
GW Tab Manager is for people who keep hundreds of tabs open, or more than a thousand, and want them back under control.

It opens a full page that lists every tab from every window in one tree: Category > Site > Tab.

CATEGORIES YOU DEFINE
A category is a name, a color and a list of patterns (regular expressions) matched against tab addresses. A tab appears under every category it matches; anything unmatched goes to Uncategorized. Starter categories are included and can be changed or removed.

GROUPED BY SITE
Inside a category, tabs are grouped by site, so forty tabs from one site fold into a single row.

CLEAN UP IN ONE CLICK
Every category, site and tab has a close button. Closing a category closes everything in it. Every close can be undone: Undo reopens the tabs where they were, as fresh page loads. Pinned tabs can be protected from bulk closing.

FIND AND SWITCH
Type to filter by title or address. Double-click a tab, or press Enter, to switch to it in its own window. No duplicate tab is opened.

ORGANIZE AS YOU GO
Add a site to a category straight from the tree, without writing a pattern. In settings, a live tester shows which open tabs a pattern matches while you type. Reorder, recolor, export and import your categories.

AT A GLANCE
The toolbar button shows how many tabs are open, and its popup shows the count for each category. Indicators mark pinned, playing, muted and sleeping tabs. Light and dark themes follow your system setting.

PRIVATE BY DESIGN
The extension asks only for the "tabs" and "storage" permissions. It cannot read or change the content of pages. It has no analytics and sends nothing to its developer or anyone else; the only network requests it causes are for the site icons shown beside each tab. Your categories are saved in the browser and, if you use sync, follow you to your other devices.

KEYBOARD
/ filters, arrow keys move, Enter switches to a tab, Delete closes, C adds a site to a category.

Open source under the MIT license: https://github.com/tweir/gwtm
<!-- /listing -->

### Search terms

One per line. Limits: 7 terms, 30 characters each, 21 words in total.

<!-- listing:search-terms -->
tab manager
tab organizer
close tabs
too many tabs
tab groups
tab tree
regex
<!-- /listing -->

## Notes for certification

<!-- listing:certification-notes -->
No account or sign-in is needed. The extension has no server; the only network requests it causes are for the site icons shown in the tab list.

To test:
1. Open several tabs on different sites, then click the toolbar button. The badge shows the number of open tabs; the popup lists the count per category.
2. Click "Open tab manager". Every open tab is listed as Category > Site > Tab. Tabs that match no category are under "Uncategorized".
3. Double-click a tab row to switch to that tab.
4. Hover a site row and click its X to close all of that site's tabs. Click "Undo" in the message at the bottom to reopen them.
5. Hover a site row and click the tag button to add the site to a category.
6. Click "Settings" to add, remove, reorder and recolor categories and edit their patterns. Selecting a pattern shows the open tabs it matches in the "Pattern tester" panel.

Permissions: "tabs" is used to list, count, close and switch to tabs; "storage" saves the categories. There are no host permissions and no content scripts.
<!-- /listing -->
