# GW Tab Manager privacy policy

Effective 24 December 2026.

GW Tab Manager is an extension for Microsoft Edge that lists your open tabs in one page so you can find, switch
to and close them. This policy explains what the extension reads, what it keeps, and what leaves your device.

**In short: the extension works entirely inside your browser. It has no server, no account, no analytics and no
advertising, and it sends nothing to its developer or to anyone else.**

## What the extension reads

To draw the list, the extension reads the following about each open tab, using the browser's `tabs` permission:

- the address (URL) and title
- the address of the tab's icon
- whether it is pinned, playing sound, muted or sleeping
- which window it is in and its position there

This is web browsing activity, and it is used only to display, count, filter, group, close and switch to tabs. It
is read each time the extension's pages are open and is not written to disk by the extension.

Tabs in InPrivate windows are read only if you turn on **Allow in InPrivate** for the extension in
`edge://extensions`.

The extension has no access to the content of web pages. It cannot read what is on a page, what you type, your
passwords, cookies or browsing history.

## What the extension stores

Using the browser's `storage` permission, the extension saves:

- your categories: each one's name, color and patterns. Patterns are text you write or approve, and usually
  contain site addresses, for example the pattern created when you add a site to a category
- your display settings, and which groups you have collapsed

Categories and settings are saved in the browser's synced extension storage. If you have sync turned on in
Microsoft Edge, the browser copies them between the devices where you are signed in. That copying is done by
Microsoft Edge under your Microsoft account and Microsoft's privacy statement; the developer of this extension
cannot see it. Without sync, or if the synced storage is full, the data stays in local extension storage on the
device.

When you close tabs, their addresses are held in memory for a few seconds so that **Undo** can reopen them. They
are not saved.

If you use **Export**, the extension creates a file containing your categories and settings and gives it to you
to save. It goes nowhere else.

## What leaves your device

Nothing is sent to the developer or to any third party. The extension contains no analytics, telemetry, error
reporting or advertising, and loads no code from the internet.

The tab manager page displays each tab's icon. Microsoft Edge loads that image from the address the tab reports,
which is normally the tab's own site. The site therefore receives an ordinary image request, as it does when you
visit it. The request is sent without a referrer, so it does not reveal that it came from this extension or which
other tabs you have open.

## Sharing and sale

The extension's developer receives no data, so there is nothing to share or sell.

## Removing your data

- Delete individual categories or patterns in the extension's settings page.
- Removing the extension from Microsoft Edge deletes everything it stored on that device.
- Synced copies are managed in Microsoft Edge under **Settings › Profiles › Sync**.

## Changes

If the extension changes in a way that affects this policy, the policy will be updated here and the effective
date changed. The history of this file is public at
<https://github.com/tweir/gwtm/commits/main/PRIVACY.md>.

## Contact

Questions or concerns: open an issue at <https://github.com/tweir/gwtm/issues>.
