# Publishing to Microsoft Edge Add-ons

How to submit the extension, and how to ship an update. The text and images to enter are in
[store-listing.md](store-listing.md) and `store/`.

Store requirements quoted here were read from Microsoft Learn on 2026-12-24:
[Publish an extension](https://learn.microsoft.com/microsoft-edge/extensions/publish/publish-extension),
[Register as a developer](https://learn.microsoft.com/microsoft-edge/extensions/publish/create-dev-account) and
[Developer policies](https://learn.microsoft.com/microsoft-edge/extensions/store-policies/developer-policies).
Check them again if a page in Partner Center does not match what is described below.

## Once: register as a developer

Registration is free. It needs a personal Microsoft account (a work or school account is not accepted) and takes
you through Partner Center's Microsoft Edge program.

Two choices cannot easily be undone:

- **Account type**, Individual or Company. It cannot be changed afterwards. Company accounts go through business
  verification.
- **Publisher display name**, at most 50 characters. It is shown publicly beside the extension.

## Before each submission

1. Make sure `main` on GitHub has the current `PRIVACY.md`; the listing links to it.
2. Check the version. It is written in two places that must agree: `version` in `package.json` and in
   `public/manifest.json`. An update must have a higher version than the one in the store.
3. Run the checks and build the package:

   ```
   npm test
   npm run package
   npm run e2e
   npm run check-listing
   ```

   `npm run package` builds `dist/` and writes `release/gw-tab-manager-<version>.zip`. It stops if the two
   versions differ or if a file named in the manifest is missing.
4. Optional but worthwhile: test the zip itself rather than `dist/`. Unzip it to a folder and run the
   end-to-end suite against that folder (PowerShell):

   ```
   Expand-Archive release/gw-tab-manager-0.1.0.zip -DestinationPath release/unzipped
   $env:E2E_EXTENSION_DIR = 'release/unzipped'; $env:E2E_CHANNEL = 'msedge'; npm run e2e
   ```

5. If the interface changed, regenerate the images with `npm run store-assets` and look at each one.

## First submission

In Partner Center, open the Microsoft Edge program and choose **Create new extension**. Then, page by page:

| Page | What to do |
|---|---|
| Packages | Upload the zip. Partner Center validates the manifest and shows the name, version and permissions it found. |
| Availability | Visibility **Hidden**; all markets. |
| Properties | Category, privacy policy URL, website and support URLs, mature content: values in [store-listing.md](store-listing.md#properties). |
| Privacy | Single purpose, one justification per permission, remote code **No**, data usage: text in [store-listing.md](store-listing.md#privacy). |
| Store listings | For English: description, logo, tiles, screenshots, search terms. |
| Submit | Paste the notes for certification, then **Publish**. |

Certification can take up to seven business days. The result arrives by email and is shown on the extension's
overview page. If it fails, the report names the policy; fix it, raise the version if the package changed, and
submit again.

## After certification

1. Open the listing through its direct link (on the overview page) and install the extension from the store in a
   normal Edge profile. Remove any unpacked copy first so there is only one.
2. Check the badge count, the popup, the manager tree, closing with Undo, and settings.
3. Change **Availability › Visibility** to **Public** and publish again. This is a listing change and goes
   through certification once more.

## Shipping an update

1. Raise the version in both `package.json` and `public/manifest.json`, and commit.
2. Tag the commit `v<version>` and push the tag. The release workflow checks that the tag matches the manifest,
   runs the tests, builds the zip and attaches it to a GitHub release.
3. In Partner Center open the extension, choose **Update**, replace the package with the new zip, adjust the
   listing if needed, and publish.

Uploading to the store is done by hand. Partner Center has an API that could do it from the release workflow;
see [backlog.md](backlog.md).
