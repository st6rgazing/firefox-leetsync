# Feedback informing this build

The original repository and its Chrome Web Store reviews were reviewed during development. Reports below are user experiences or proposed upstream changes, not independently reproduced diagnoses of the original extension.

| Source | Signal | Applied here |
| --- | --- | --- |
| [PR #385](https://github.com/LeetSync/LeetSync/pull/385) | Credential-loading races, timestamp-based deduplication, and unclear API failures | Credentials load before requests; exact submission IDs deduplicate; errors remain visible; tokens stay in local storage |
| [Issue #613](https://github.com/LeetSync/LeetSync/issues/613) | Local statistics can lag behind successful uploads | Submission metadata is saved before uploading; local statistics do not depend on a successful GitHub request |
| [Issue #606](https://github.com/LeetSync/LeetSync/issues/606) | Streak history should extend beyond the current week | Calendar-based streaks span weeks and months; a 12-week calendar shows historical activity |
| [Issue #619](https://github.com/LeetSync/LeetSync/issues/619) | Intermittent sync and incorrect problem numbers | A persistent queue retries failures; folders use stable problem slugs rather than internal question numbers |
| [PR #437](https://github.com/LeetSync/LeetSync/pull/437) | Repository URLs with trailing `.git` can generate wrong API paths | Setup normalizes GitHub URLs, trailing slashes, and `.git` |
| [PR #444](https://github.com/LeetSync/LeetSync/pull/444) | Folder-prefix correctness and Pandas source support | Slug-based folders avoid number mismatches; Pandas source uses `.py` |
| [Issue #617](https://github.com/LeetSync/LeetSync/issues/617) and [PR #618](https://github.com/LeetSync/LeetSync/pull/618) | Revision should reflect actual weak areas and past practice | A transparent revision score uses failures and time since acceptance; topic coverage and seven-day reports use real recorded metadata |
| [PR #272](https://github.com/LeetSync/LeetSync/pull/272) | Users want control over problem-description publishing | This build publishes concise problem metadata and links rather than copying full descriptions |
| [Chrome Web Store reviews](https://chromewebstore.google.com/detail/leetsync-leetcode-to-gith/ppkbejeolfcbaomanmbpjdbkfcjfhjnd/reviews) | Confusing setup, needing to refresh after installation, silent upload failures, repeated submissions, wrong problem numbers, and uncertainty about private repositories | Verified connection setup, explicit refresh guidance, visible queue errors, manual retry, exact-ID deduplication, stable slugs, and documented private-repository support |

The visual direction is a personal practice journal: warm paper, dark ink, forest-green data, Newsreader headings, Instrument Sans controls, and IBM Plex Mono figures. The popup, dashboard, connection settings, logo, and generated README graphic share the same system. Fonts are bundled locally with their licenses.

## Follow-up opportunities

- Complete the publisher's GitHub OAuth registration and deploy the included sign-in service; browser sign-in and renewal are implemented in version 0.2.
- Device testing on Firefox Android and authenticated end-to-end testing against a test repository.
- A signed release through Mozilla Add-ons.
- Optional notes, explicit revision scheduling, and longer-term weekly comparisons.

These follow-ups are not represented as completed features in the interface.
