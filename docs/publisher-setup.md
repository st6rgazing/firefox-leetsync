# One-time GitHub sign-in setup

This setup is for the extension publisher. People installing the configured release click **Connect GitHub**, approve GitHub's consent screen, and sign in to LeetCode. No personal tokens or developer registration are required from them.

This repository is now configured for `https://leetsync-auth.mis9424-a51.workers.dev`. The service is deployed and its [health check](https://leetsync-auth.mis9424-a51.workers.dev/health) returns `{"ok":true}`. The instructions below describe recreating or maintaining that setup, not steps every installer must perform.

The implementation uses Firefox's identity flow, OAuth state validation, PKCE S256, and automatic credential refresh. GitHub requires the OAuth app's client secret during the authorization-code exchange, so the secret belongs in the included sign-in service, never in the downloadable extension.

## 1. Register the OAuth app

For this repository's current extension ID, `firefox-leetsync@st6rgazing`, the standard Firefox callback is:

```text
https://eca3acad2135438db79b0f90c4841fde244d3f46.extensions.allizom.org/
```

Paste that complete address, including the final slash, into GitHub's Authorization callback URL field. You can also confirm it by loading the development extension in Firefox and opening Connection settings → one-time app registration. The publisher page calls `browser.identity.getRedirectURL()` directly. Preserve the extension ID across releases; a different ID produces a different callback.

In [GitHub's OAuth app registration](https://github.com/settings/applications/new), use:

- Application name: **LeetSync for Firefox**
- Homepage URL: **https://github.com/st6rgazing/firefox-leetsync**
- Authorization callback URL: **the address above**
- Wildcard callbacks: **off**
- Device flow: **off**

Keep expiring tokens enabled if GitHub offers that setting. The extension requests `offline_access` and supports renewal. Copy the public Client ID for the configuration step. Generate a client secret and enter it directly into the service's secret prompt below; do not commit it or send it in chat.

## 2. Deploy the sign-in service

The included service targets Cloudflare Workers. It can run without a database. Cloudflare account limits and terms apply; no paid plan is required by the code itself.

Use a current Node.js LTS release and the official Wrangler CLI:

```sh
cd auth-service
npx wrangler login
npx wrangler secret put GITHUB_CLIENT_ID
npx wrangler secret put GITHUB_CLIENT_SECRET
npx wrangler secret put EXTENSION_REDIRECT_URI
npx wrangler deploy
```

Enter the public Client ID at the first prompt, the generated app secret at the second, and the exact callback URL at the third. These are Worker bindings, not extension files. Wrangler's first secret command may offer to create the Worker before deployment.

The deployed `https://…workers.dev/health` endpoint reports `{"ok":true}` when all three settings are present. The service accepts only its configured Client ID and exact callback, requires a PKCE verifier for exchanges, bounds request size, disables response caching, and returns sanitized errors. Application observability is disabled in `wrangler.jsonc`. Review platform-level logging and privacy settings before a public release.

The service processes authorization codes and access/refresh credentials transiently. It does not receive LeetCode code, submission history, repository content, or passwords. It does not persist credentials or maintain a user database. The OAuth app secret remains an encrypted Worker binding.

## 3. Configure the extension and build

From the repository root:

```sh
python3 scripts/configure-oauth.py \
  --client-id YOUR_PUBLIC_CLIENT_ID \
  --service-url https://YOUR-SERVICE.workers.dev
python3 scripts/package.py --release
```

Replace the two values with the real public Client ID and deployed HTTPS service origin. The helper updates `extension/oauth-config.js` and adds only that service origin to the extension's host permissions. It does not accept a client secret. Commit the public configuration before distributing the release.

Without configuration, ordinary builds are labelled `-development.zip`, the setup page clearly reports sign-in as unavailable, and `--release` refuses to package. Existing manually configured token connections remain usable through the advanced fallback.

## 4. Verify before distributing

Use a test GitHub account/repository and an actual Firefox installation:

1. Install the configured extension and click Connect GitHub.
2. Check that GitHub shows the correct registered application and repository scope.
3. Close authorization once and verify that no connection is saved.
4. Connect GitHub, then sign in on LeetCode. Verify automatic private collection creation, or reuse of an existing private `leetcode-solutions` repository.
5. Capture an accepted and an unsuccessful submission. Verify the source policy and README statistics.
6. Import history; optionally backfill source. Check the activity calendar and topic counts.
7. Disconnect and reconnect. Confirm queued code is preserved until an explicit disconnect and that an account change cannot silently redirect the existing collection.
8. Check renewal with an expiring authorization and revoked access.

OAuth's `repo` scope grants broader repository access than a fine-grained token; GitHub displays that scope during consent. LeetSync lists writable repositories and writes only to the collection the user configures. It never changes repository visibility or force-pushes. A public repository with the default name is never silently treated as a private one.

Update the Mozilla privacy disclosure for the deployed sign-in service before uploading version 0.2.1. The old statement that LeetSync has no sign-in service no longer describes OAuth operation. See [the privacy policy](privacy.md).
