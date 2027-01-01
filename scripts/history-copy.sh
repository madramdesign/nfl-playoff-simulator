#!/usr/bin/env bash
# Saves the whole history of the current commit as one file (a git bundle), then restores it in a temporary folder and
# checks that the restored copy is complete and identical (DEC-048). Changes nothing in this repository.
# Run: bash scripts/history-copy.sh FILE
set -euo pipefail
out="${1:?give the file to write}"
case "$out" in /*) ;; *) out="$PWD/$out" ;; esac
if [ "$(git rev-parse --is-shallow-repository)" = "true" ]; then echo "This checkout holds only part of the history." >&2; exit 1; fi
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
head="$(git rev-parse HEAD)"
git clone --quiet --bare --no-local --single-branch . "$tmp/from.git"
git -C "$tmp/from.git" update-ref refs/heads/main "$head"
git -C "$tmp/from.git" bundle create --quiet "$out.tmp" refs/heads/main
git clone --quiet --branch main "$out.tmp" "$tmp/back"
git -C "$tmp/back" fsck --full --no-progress
[ "$(git -C "$tmp/back" rev-parse HEAD)" = "$head" ] || { echo "The restored copy ends at another commit." >&2; exit 1; }
[ "$(git -C "$tmp/back" rev-list --count HEAD)" = "$(git rev-list --count HEAD)" ] || { echo "The restored copy lacks commits." >&2; exit 1; }
[ "$(git -C "$tmp/back" rev-parse 'HEAD^{tree}')" = "$(git rev-parse 'HEAD^{tree}')" ] || { echo "The restored files differ." >&2; exit 1; }
mv "$out.tmp" "$out"
echo "Saved and restored once: $(git rev-list --count HEAD) commits, $(wc -c < "$out") bytes, up to $head"
