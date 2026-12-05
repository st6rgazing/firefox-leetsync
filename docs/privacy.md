# LeetSync privacy policy

LeetSync processes your LeetCode username, submitted code, problem metadata, submission results, timestamps, languages, and available performance information to display practice statistics and save a collection to the GitHub repository you configure.

## Account connections

GitHub sign-in takes place on GitHub through Firefox's identity flow. A publisher-operated sign-in service exchanges the temporary authorization code for credentials and renews expiring credentials. The service processes codes and credentials transiently; it has no user database and does not intentionally retain or log them. The deployed service origin is declared in the extension's permissions. Hosting providers may process network information under their own policies.

The sign-in service does not receive your LeetCode source code, submission history, repository files, or passwords. GitHub credentials are retained locally in Firefox extension storage and are sent only to GitHub and, for renewal, the configured sign-in service. Local extension storage is not encrypted by LeetSync.

LeetCode authentication takes place on LeetCode. LeetSync uses your existing signed-in browser session to request your profile and submissions. It does not ask for your password or retain your LeetCode session cookie.

An optional advanced connection accepts a GitHub personal access token. That token stays locally and is sent only to GitHub; it is not sent to the sign-in service.

## Practice data

Submission metadata is retained locally. Source code awaiting upload remains in a local retry queue. Code and progress data are uploaded directly to your chosen GitHub repository. Unsuccessful-attempt sharing is off by default. Unless enabled, future GitHub uploads and generated statistics include accepted submissions only; all attempts remain available locally. Turning sharing off does not erase previously published files or Git history. Repository visibility determines who can access the collection. New default collections are private; LeetSync does not change an existing repository's visibility.

LeetSync does not include advertising or analytics and does not sell data. Fonts and application code are packaged locally. Progress exports do not include GitHub credentials.

## Control and deletion

You can pause syncing from the toolbar. Disconnecting GitHub removes its saved local connection, renewal credentials, and queued code uploads. It does not revoke the app authorization on GitHub; you can revoke it in GitHub's Authorized OAuth Apps settings. Resetting the local library clears its practice history after confirmation. These actions do not delete files already uploaded to GitHub; manage those in your repository.

For privacy questions, use [the project’s support page](https://github.com/st6rgazing/firefox-leetsync/issues). Do not include passwords, access tokens, or private submission code in public issues.
