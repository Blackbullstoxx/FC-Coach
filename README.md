# FC Coach — static dashboard

This repository contains the browser-hosted read-only dashboard and the standalone deterministic FC Coach engine in `engine/`. It reuses the original analysis engine, visual design, and user-owned icons. The private match data is **not part of this repository**. No external JavaScript or server is required.

## Local testing

Serve the directory over localhost (for example `python3 -m http.server 8000`) and open it. Choose a schema-version-1 FC Coach export under **Open a local backup instead**. The browser reads the user-selected file locally. Run `npm test` for analytical and snapshot tests.

## Dropbox connection (read-only)

1. In the Dropbox App Console (https://www.dropbox.com/developers/apps), create a scoped Dropbox API application with **App folder** access. Use a unique app name, e.g. FC Coach Dashboard. Do not select Full Dropbox.
2. Enable `files.metadata.read` and `files.content.read` only and save. Register the exact redirect URL shown in FC Coach Settings, including its trailing slash. Disable implicit grant if available.
3. The deployed dashboard is preconfigured with its public Dropbox app key. Select **Connect Dropbox** and approve read-only access. For your own development deployment, enter only the public app key. Never share the app secret or access token. The code uses authorization code + PKCE, a random state and short-lived sessions. The short-lived token is in browser session storage, not GitHub or persistent local storage.
4. Copy an existing `/FC-Coach/Backups/FC-Coach-YYYY-MM-DD-<timestamp>.json` export into the newly created `/Apps/<app name>/` root on Dropbox. The browser automatically finds the newest correctly named backup and validates its schema. Use the same naming convention for later exports. The dashboard can only read the app folder; it cannot edit records or other Dropbox files.
5. Click **Sync Dropbox** to load the latest export. Reconnect if the short-lived session expires. For iOS, open the GitHub Pages URL in Safari and use Add to Home Screen.

## Migration status

FC Coach's existing ChatGPT plugin and authenticated live database remain the authoritative source until a replacement import/write workflow has passed equivalence testing. Never operate two independent writers simultaneously. Existing snapshots are retained. The standalone engine is documented in [engine/README.md](engine/README.md). The static dashboard is intentionally read-only; corrections, screenshot extraction, profile changes and coaching happen in ChatGPT. The existing FC Coach plugin is configured to copy verified new backups into the dedicated app folder after changes, with a daily backup/synchronisation task as fallback. The first new live import is still to be verified end to end. Do not retire the existing Site until it is no longer needed by the plugin or backups.

## Security

Do not commit data exports, OAuth tokens, client secrets, screenshots, session state, or environment files. The deployed page may be public, but data is fetched after personal Dropbox authorisation or opened locally. The app does not cache private data persistently. Only the public app key is retained on your device. Treat every export as private. On any shared device, disconnect and close the tab after use.
