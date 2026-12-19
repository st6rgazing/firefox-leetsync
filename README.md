<img src="assets/logo.svg" width="64" height="64" alt="LeetSync logo">

# LeetSync for Firefox

A personal record of LeetCode practice. Track every attempt, understand your topic range, and keep an organized collection of your code on GitHub.

**Version 0.2:** browser sign-in is configured and the [sign-in service is deployed](https://leetsync-auth.mis9424-a51.workers.dev/health). Service health, callback matching, and provider connectivity have been checked. Authenticated end-to-end syncing still needs testing with real accounts. See [publisher setup](docs/publisher-setup.md) for deployment maintenance; release packaging rejects missing configuration.

## What it does

- Captures accepted and unsuccessful submissions while you use LeetCode.
- Imports your available historical submissions, including difficulty and topic metadata.
- Optionally uploads historical source code to GitHub too.
- Shows lifetime solved totals, acceptance rate, a 12-week activity calendar, streaks, languages, and topic coverage.
- Suggests solved problems to revisit using failed attempts and time since the last accepted submission.
- Publishes a visual dashboard in your repository's main README, alongside a searchable Markdown solution index.
- Preserves each source file by submission ID. Failed uploads stay in a durable retry queue.
- Updates source files, problem documentation, progress data, and the README graphic in one GitHub commit per submission.

## Try it in Firefox

Requires Firefox Desktop 140 or newer. The source is a complete extension; no frontend build step is needed.

1. Download or clone this repository.
2. In Firefox, open `about:debugging#/runtime/this-firefox`.
3. Choose **Load Temporary Add-on**, then select `extension/manifest.json`.
4. Open LeetCode and refresh any LeetCode tabs that were already open.
5. The connection screen opens automatically. Connect your accounts there, then use the toolbar to open your practice overview.

Temporary add-ons are removed when Firefox restarts. Permanent installation requires a Mozilla-signed add-on; the generated ZIP is unsigned and has not been published to the Firefox Add-ons store. Firefox Android is declared at version 142+, but its layout and installation have not been device-tested.

## Connect once, then keep solving

1. Choose **Connect GitHub** and approve the GitHub sign-in screen.
2. Sign in to LeetCode normally. If you are already signed in, LeetSync detects that session.
3. LeetSync creates or reuses a private **leetcode-solutions** repository and starts syncing automatically. There is no third confirmation step and no token to create or copy.

To use another destination, expand **Use a different repository or change preferences**. Choose an existing repository or create another collection. Branch, folder, and unsuccessful-source preferences remain optional. A pre-existing public repository with the default name requires explicit selection; it is never silently assumed to be private.

Local tracking remains available without GitHub. Existing personal-token connections are preserved through an optional advanced fallback. GitHub's consent screen requests the OAuth repository scope; organization approval and branch protection still apply. LeetSync never force-pushes or changes an existing repository's visibility. Expiring GitHub credentials are renewed automatically; revoked authorization requires reconnecting.

## Bring in your existing progress

Sign in to LeetCode in Firefox and keep a LeetCode tab open. Choose **Refresh totals** to fetch lifetime solved totals. Choose **Import history** to retrieve the submission history available to your account, with difficulty and topic tags.

Check **Include past code in GitHub** before importing if you want to backfill source files. This is slower and requires GitHub to be connected. Accepted code is uploaded by default. **Include unsuccessful attempts on GitHub** is off by default and controls unsuccessful code, metadata, and derived GitHub statistics together. All attempts remain visible locally. Metadata-only imports do not upload source files. You can rerun an import without double-counting submissions.

Keep the LeetCode tab open until the import finishes. Stopping or closing it preserves completed batches. Restart the import to continue; already imported records are deduplicated by submission ID. LeetCode may restrict historical access or throttle requests, so only the history returned by its API can be imported.

## Your GitHub collection

```text
README.md                         # Your content + LeetSync's managed summary
LeetSync/
  assets/progress.svg             # Visual statistics dashboard
  assets/progress-dark.svg        # Same dashboard for dark mode
  progress.json                   # Profile snapshot and submission metadata
  two-sum/
    README.md                     # Difficulty, topics, and attempt history
    accepted/123.python3.py
    attempts/122.python3.py        # When unsuccessful-code uploads are enabled
```

The root README includes a progress graphic that follows light or dark mode (solved totals, practice calendar, difficulty, top topics), a table of solutions with the most recent first, and your topic and language mix. LeetSync replaces only the section between `<!-- LEETSYNC:START -->` and `<!-- LEETSYNC:END -->`. If those markers are absent, it appends a section. Existing content outside the markers is preserved. Use a dedicated collection folder: generated files inside it are managed by the extension.

In Connection settings → Your collection, use **Include unsuccessful attempts on GitHub** and **Save sharing preference** to change publication at any time. Turning it off discards queued unsuccessful-code uploads and uses accepted submissions only in future generated README statistics and progress data. It does not remove previously uploaded source files, problem pages, or Git history. Repository visibility controls who can see published data.

Imported metadata and captured submissions feed the same local dashboard. With unsuccessful-attempt sharing enabled, the GitHub README also shows library acceptance. Acceptance measures accepted submissions divided by all recorded attempts; problems solved counts distinct accepted problem slugs. A practice streak counts consecutive local calendar days with any submission, continuing through yesterday if you have not practiced today. It is a practice streak, not LeetCode's accepted-only streak. Topic coverage counts distinct solved problems per tag. No solving times are inferred.

## Development and checks

Node 20+ and Python 3.9+ are sufficient for the included tests and package builder.

```sh
npm test
npm run lint
npm run build
python3 scripts/preview.py
```

The preview is at `http://127.0.0.1:4174/extension/dashboard.html`. It uses clearly labelled sample records and makes no live account requests. Add `?empty` for first-use states or `?error` for a queued-upload error. Open `/mobile` for narrow-screen previews. Preview adapters are outside `extension/` and are excluded from the package.

`npm run lint` uses Mozilla's `web-ext` validator through npm. Without publisher configuration, `npm run build` creates `dist/leetsync-firefox-0.2.4-development.zip` and clearly reports sign-in as unavailable. After configuration, `python3 scripts/package.py --release` creates `dist/leetsync-firefox-0.2.4.zip`. The archive contains only extension files and bundled fonts; it excludes sample records, tests, server code, secrets, and preview tooling.

The automated tests cover submission validation, Unicode source, deduplication, account isolation, queue recovery, historical backfill, calendar boundaries, README preservation, and atomic GitHub publication. Authenticated end-to-end syncing still needs verification with your LeetCode account and a test repository.

## Privacy and account boundaries

GitHub sign-in uses a small publisher-operated service to exchange authorization codes and renew credentials. It does not receive solution code or progress, and has no user database or analytics. The app secret stays in that service. User credentials stay in local Firefox storage, which is not encrypted by LeetSync; they are excluded from progress exports. LeetCode uses your existing browser session and LeetSync does not retain its session cookie. See the [privacy policy](docs/privacy.md) for the full data flow and controls.

Submission metadata is retained locally. Source code is retained in the upload queue until it is successfully saved to your chosen repository. Published collections include your profile username, problems, verdicts, timestamps, topics, and performance metadata. Repository visibility controls who can read that collection. **Disconnect** removes the saved GitHub connection and queued uploads. **Reset local library** clears local progress after confirmation and leaves GitHub files intact.

One local library belongs to one LeetCode username. To switch accounts, export progress, stop any running import, and reset the local library. GitHub credentials remain connected unless you disconnect them separately.

## Reference and feedback

Inspired by [LeetSync/LeetSync](https://github.com/LeetSync/LeetSync), with a Firefox-specific implementation and a redesigned practice journal interface. This project is independent of the original extension. See [the feedback notes](docs/feedback.md) for the issues, pull requests, and reviews that informed the reliability and product decisions.
