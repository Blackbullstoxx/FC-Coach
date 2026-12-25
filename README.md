# FC Coach — static dashboard

This repository contains the browser-hosted read-only dashboard and the standalone deterministic FC Coach engine in `engine/`. It reuses the original analysis engine, visual design, and user-owned icons. The private match data is **not part of this repository**. No external JavaScript or server is required.

## Local testing

Serve the directory over localhost (for example `python3 -m http.server 8000`) and open it. Choose a schema-version-1 FC Coach export under **Open a local backup instead**. The browser reads the user-selected file locally. Run `npm test` for analytical and snapshot tests.

## Dropbox connection (read-only)

1. In the Dropbox App Console (https://www.dropbox.com/developers/apps), create a scoped Dropbox API application with **App folder** access. Use a unique app name, e.g. FC Coach Dashboard. Do not select Full Dropbox.
2. Enable `files.metadata.read` and `files.content.read` only and save. Register the exact redirect URL shown in FC Coach Settings, including its trailing slash. Disable implicit grant if available.
3. The deployed dashboard is preconfigured with its public Dropbox app key. Select **Connect Dropbox** and approve read-only access. For your own development deployment, enter only the public app key. Never share the app secret or access token. The code uses authorization code + PKCE, a random state and short-lived sessions. The short-lived token is in browser session storage. Optionally select **Stay signed in on this device** before connecting to request a reusable refresh token. It is encrypted using a non-extractable Web Crypto key and stored in IndexedDB on that browser only. The key is in the same browser database, so this does not defend against compromised same-origin scripts. Neither credential is stored in GitHub.
4. Copy an existing `/FC-Coach/Backups/FC-Coach-YYYY-MM-DD-<timestamp>.json` export into the newly created `/Apps/<app name>/` root on Dropbox. The browser automatically finds the newest correctly named backup and validates its schema. Use the same naming convention for later exports. The dashboard can only read the app folder; it cannot edit records or other Dropbox files.
5. Click **Sync Dropbox** to load the latest export. With remembered sign-in, the dashboard restores the connection and syncs automatically on launch; otherwise reconnect when the session expires. Disconnect removes the local credential and displayed data. For iOS, open the GitHub Pages URL in Safari and use Add to Home Screen.

## Primary workflow

The deployed dashboard uses the latest verified private Dropbox snapshot. The standalone FC Coach plugin (Dropbox-based) is the primary writer; its source is in `plugin/` and the deterministic engine is in [engine/README.md](engine/README.md). After importing or correcting data, the plugin publishes a new immutable snapshot to the private backup folder and verifies the copy in the dedicated read-only Dropbox app folder. Verification and synchronisation occur after every successful change; no scheduled task is required. The legacy Site and database are held read-only as a safety net, not used to write the live dataset. The synthetic Dropbox round-trip and duplicate tests passed; the first real PS5 screenshot batch remains to be verified. No two writers should operate concurrently.

## Security

Do not commit data exports, OAuth tokens, client secrets, screenshots, session state, or environment files. The deployed page may be public, but data is fetched after personal Dropbox authorisation or opened locally. The app does not cache private data persistently. Only the public app key is retained by default; opting into remembered sign-in also retains an encrypted read-only refresh credential. Use it only on a personal device. Browser storage eviction or Dropbox revocation can require another connection. Treat every export as private. On any shared device, disconnect and close the tab after use.
