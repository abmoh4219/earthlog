#!/bin/bash
# Vercel's "ignoreCommand": exit 0 skips the deploy, exit 1 builds. A deployment is kept in the
# free plan's storage, so a push that changes nothing a visitor sees shouldn't make one.
# Everything since the last successful deployment counts (VERCEL_GIT_PREVIOUS_SHA), so an
# earlier change is never left behind. Any doubt (no such commit in Vercel's shallow copy, a
# git error) means: build.
last="${VERCEL_GIT_PREVIOUS_SHA:-}"
[ -n "$last" ] || { echo "No earlier deployment known: build."; exit 1; }
if git diff --quiet "$last" HEAD -- ':(top)' ':(top,exclude)docs' ':(top,exclude).claude' \
  ':(top,exclude)test' ':(top,exclude).github' ':(top,exclude,glob)*.md'; then
  echo "Only docs, tests or team files changed since $last: no deploy."
  exit 0
fi
echo "The site may have changed since $last: build."
exit 1
