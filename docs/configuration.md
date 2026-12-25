# Configuration reference

## Categories and patterns

A category is a name, a colour and a list of patterns. The order of categories in settings is the order they
appear in the tree.

A tab belongs to a category when **any** of the category's patterns matches the tab's URL. A tab can belong to
several categories and is listed under each. A tab that belongs to none is listed under **Uncategorized**, which
is built in, always last, and cannot be edited or removed.

Categories with no matching tabs are hidden in the manager. The popup lists them with a count of 0.

### Pattern syntax

Patterns are JavaScript regular expressions.

| Rule | Detail |
|---|---|
| Case | Case-insensitive |
| Anchoring | Unanchored: the pattern may match anywhere in the URL. Use `^` and `$` to anchor. |
| Tested against | The whole URL including scheme, query string and fragment. While a tab is navigating, its pending URL is used. |
| Empty pattern | Rejected, because it would match every tab |
| Invalid regex | Kept and shown in red in settings, but ignored when matching |

Examples:

| Pattern | Matches |
|---|---|
| `github\.com` | Any URL containing `github.com`, including `gist.github.com` and `example.com/?next=github.com` |
| `^https?://(www\.)?github\.com/` | Only pages on `github.com` itself |
| `^https?://([a-z0-9-]+\.)?google\.com/` | `google.com` and any single-level subdomain |
| `^https?://localhost(:\d+)?/` | Local development servers on any port |
| `/pull/\d+` | Pull request pages on any host |
| `^edge://` | Browser internal pages |

Remember to escape dots (`\.`); an unescaped `.` matches any character.

### Rules created by "add to category"

The tag button on a site or tab row writes a pattern for that row's site:

| Site | Generated pattern |
|---|---|
| `github.com` | `^https?://(www\.)?github\.com(/\|:\|$)` |
| `localhost:3000` | `^https?://(www\.)?localhost:3000(/\|$)` |
| `edge://` | `^edge://` |

A host without a port matches that host on any port; a host with a port matches only that port. Choosing a
category that already contains the exact generated pattern removes it.

## Site grouping

The Site level is derived from each tab's URL:

| URL | Site |
|---|---|
| `https://mail.google.com/mail/u/0/` | `mail.google.com` |
| `https://www.GitHub.com/tweir` | `github.com` (leading `www.` dropped, lower-cased) |
| `http://localhost:3000/app` | `localhost:3000` (non-default port kept) |
| `edge://settings/profiles` | `edge://` |
| `file:///C:/notes/todo.txt` | `file://` |
| `about:blank` | `about:` |
| empty or unparseable | `(no address)` |

Within a category, sites are sorted alphabetically and a site's tabs keep their browser order (by window, then
position).

## Settings

| Setting | Default | Effect |
|---|---|---|
| Skip pinned tabs when closing a category or site | On | Bulk closes leave pinned tabs open and say how many were kept. A pinned tab's own close button still closes it. |

## Import and export

**Export JSON** downloads `gw-tab-manager-YYYY-MM-DD.json`:

```json
{
  "app": "gw-tab-manager",
  "version": 1,
  "categories": [
    {
      "id": "dev",
      "name": "Dev",
      "color": "#2563eb",
      "patterns": ["^https?://(www\\.)?github\\.com/", "^https?://localhost(:\\d+)?/"]
    }
  ],
  "settings": { "protectPinned": true }
}
```

**Import JSON** replaces the whole configuration. Before anything changes, a preview lists the categories that
would be added, changed and removed (compared by name) along with any warnings.

A hand-written file only needs `categories`, each with a `name` and a `patterns` list:

```json
{ "categories": [{ "name": "News", "patterns": ["bbc\\.co\\.uk", "nytimes\\.com"] }] }
```

| Field | Rule |
|---|---|
| `version` | Optional; if present must be `1` |
| `categories` | Required list |
| `name` | Required, non-empty |
| `patterns` | Required list of strings. Duplicates are dropped. Invalid regexes are imported with a warning. |
| `id` | Optional. Generated when missing, malformed or duplicated. |
| `color` | Optional `#rrggbb`. Otherwise the next unused palette colour is assigned. |
| `settings.protectPinned` | Optional boolean, default `true` |

A structural problem in any category blocks the import and is reported in the preview.

## How settings are stored

Categories are written to `chrome.storage.sync`, so they follow the signed-in Edge profile to other devices.

| Key | Area | Value |
|---|---|---|
| `meta` | sync | `{ version, order: [category ids], settings }` |
| `cat:<id>` | sync | One category |
| `storageArea` | local | `"local"` when the sync fallback below is in effect |
| `collapsed` | local | Keys of collapsed tree nodes (per device) |

Each category has its own key because synced storage limits a single item to about 8 KB and the whole area to
about 100 KB. If a save is rejected by sync (normally because a quota was exceeded), the full configuration is
written to `chrome.storage.local` instead and the settings page states that it is stored on this device only.
Every later save tries sync again first.

Nothing is written until the first change is made. Until then the starter categories are shown from code, so a
newly signed-in device does not overwrite a configuration that is still arriving through sync.
