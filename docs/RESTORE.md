# Restoring the history

The collected record (data snapshots, events, forecasts) exists only in this repository's git history. `.github/workflows/history-copy.yml` saves all of `main` once a week as `history.bundle` on a release named `history-YYYY-MM-DD`, and restores each copy once before saving it.

**Limit:** the releases are in the same GitHub account. They survive a bad push, not the loss of the account or the repository. Download one now and then and keep it somewhere else.

Get the full project back from a copy:

```bash
git clone --branch main history.bundle restored
```

Then compare `git -C restored log -1` with the commit named in the release. To put a damaged `main` right, make a branch from the restored commit and merge it. Do not force-push.

Make a copy by hand:

```bash
bash scripts/history-copy.sh ~/history.bundle
```

Tried on Dec. 31, 2026: 362 commits, 6.7 MB, restored with the same last commit, commit count and files.
