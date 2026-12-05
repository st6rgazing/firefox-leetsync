<img src="assets/logo.svg" width="64" height="64" alt="LeetSync logo">

# LeetSync for Firefox

A personal record of LeetCode practice. Track every attempt, understand your topic range, and keep an organized collection of your code on GitHub.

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
5. Open the LeetSync toolbar button, then **Open practice overview**.

Temporary add-ons are removed when Firefox restarts. Permanent installation requires a Mozilla-signed add-on; the generated ZIP is unsigned and has not been published to the Firefox Add-ons store. Firefox Android is declared at version 142+, but its layout and installation have not been device-tested.

## Connect GitHub

1. Create a repository and initialize it with a README. Private repositories work.
2. Create a [fine-grained GitHub token](https://github.com/settings/personal-access-tokens/new), restricted to that repository, with **Contents: read and write**.
3. Open **Connection settings** in LeetSync. Paste a repository URL or enter its owner and name, choose a dedicated collection folder, and enter your token.
4. Choose **Verify & connect**. LeetSync validates the repository and branch before saving.
5. Enable **Include unsuccessful attempts on GitHub** if you want their source code uploaded alongside accepted solutions.

Branch protection and organization token-approval rules still apply. LeetSync never force-pushes your solution repository.

## Bring in your existing progress

Sign in to LeetCode in Firefox and keep a LeetCode tab open. Choose **Refresh totals** to fetch lifetime solved totals. Choose **Import history** to retrieve the submission history available to your account, with difficulty and topic tags.

Check **Include past code in GitHub** before importing if you want to backfill source files. This is slower and requires GitHub to be connected. Accepted code is uploaded by default; unsuccessful code follows your connection setting. Metadata-only imports do not upload source files. You can rerun an import without double-counting submissions.

Keep the LeetCode tab open until the import finishes. Stopping or closing it preserves completed batches. Restart the import to continue; already imported records are deduplicated by submission ID. LeetCode may restrict historical access or throttle requests, so only the history returned by its API can be imported.

## Your GitHub collection

```text
README.md                         # Your content + LeetSync's managed summary
LeetSync/
  assets/progress.svg             # Visual statistics dashboard
  progress.json                   # Profile snapshot and submission metadata
  two-sum/
    README.md                     # Difficulty, topics, and attempt history
    accepted/123.python3.py
    attempts/122.python3.py        # When unsuccessful-code uploads are enabled
```

The root README includes lifetime solved totals, library acceptance, a practice calendar, difficulty breakdown, topic range, language mix, and links to saved code. LeetSync replaces only the section between `<!-- LEETSYNC:START -->` and `<!-- LEETSYNC:END -->`. If those markers are absent, it appends a section. Existing content outside the markers is preserved. Use a dedicated collection folder: generated files inside it are managed by the extension.

Imported metadata and captured submissions feed the same dashboard. Acceptance measures accepted submissions divided by all recorded attempts; problems solved counts distinct accepted problem slugs. A practice streak counts consecutive local calendar days with any submission, continuing through yesterday if you have not practiced today. It is a practice streak, not LeetCode's accepted-only streak. Topic coverage counts distinct solved problems per tag. No solving times are inferred.

## Development and checks

Node 20+ and Python 3.9+ are sufficient for the included tests and package builder.

```sh
npm test
npm run lint
npm run build
python3 scripts/preview.py
```

The preview is at `http://127.0.0.1:4174/extension/dashboard.html`. It uses clearly labelled sample records and makes no live account requests. Add `?empty` for first-use states or `?error` for a queued-upload error. Open `/mobile` for narrow-screen previews. Preview adapters are outside `extension/` and are excluded from the package.

`npm run lint` uses Mozilla's `web-ext` validator through npm. `npm run build` creates `dist/leetsync-firefox-0.1.0.zip`. The archive contains only production extension files, including locally bundled, openly licensed fonts. It does not contain sample records, test files, tokens, or preview tooling.

The automated tests cover submission validation, Unicode source, deduplication, account isolation, queue recovery, historical backfill, calendar boundaries, README preservation, and atomic GitHub publication. Authenticated end-to-end syncing still needs verification with your LeetCode account and a test repository.

## Privacy and account boundaries

There is no LeetSync server or analytics. The GitHub token is stored in Firefox's local extension storage, which is not encrypted, and sent only to `api.github.com`. It is never included in exported progress. LeetCode requests use your existing browser session; LeetSync does not store your session cookie.

Submission metadata is retained locally. Source code is retained in the upload queue until it is successfully saved to your chosen repository. Published collections include your profile username, problems, verdicts, timestamps, topics, and performance metadata. Repository visibility controls who can read that collection. **Disconnect** removes the saved GitHub connection and queued uploads. **Reset local library** clears local progress after confirmation and leaves GitHub files intact.

One local library belongs to one LeetCode username. To switch accounts, export progress, stop any running import, and reset the local library. GitHub credentials remain connected unless you disconnect them separately.

## Reference and feedback

Inspired by [LeetSync/LeetSync](https://github.com/LeetSync/LeetSync), with a Firefox-specific implementation and a redesigned practice journal interface. This project is independent of the original extension. See [the feedback notes](docs/feedback.md) for the issues, pull requests, and reviews that informed the reliability and product decisions.
