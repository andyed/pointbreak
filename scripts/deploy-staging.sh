#!/bin/bash
# Publish a staging build of the Pleasure Point page and simulation to the
# gh-pages branch of andyed/pointbreak, served at
# https://andyed.github.io/pointbreak/ (essay) and .../sim/web-three/ (app).
#
# Same shape as El Niño Surfer's scripts/deploy-staging.sh: it builds from a
# clean export of a pushed commit, never the working tree, so staging cannot
# carry uncommitted edits. Production is separate: scripts/build_site.py into
# mindbendingpixels-www/pleasurepoint, deployed from that repo.
#
#   scripts/deploy-staging.sh            # stage HEAD (must be pushed)
#   scripts/deploy-staging.sh <commit>   # stage another pushed commit
#   TESTS_SKIP=1 scripts/deploy-staging.sh   # stage without running the tests, and say so
#   SWASH_SKIP=1 scripts/deploy-staging.sh   # run the tests but not the drawn swash check
set -euo pipefail
REPO="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO"

# No GitHub pushes on weekdays between 10:00 and 15:00 Pacific
# (HOLIDAY=1 opts out on weekday holidays).
DOW=$(TZ=America/Los_Angeles date +%u)
HOUR=$(TZ=America/Los_Angeles date +%H)
if [ "$DOW" -le 5 ] && [ "$HOUR" -ge 10 ] && [ "$HOUR" -lt 15 ]; then
  if [ -n "${HOLIDAY:-}" ]; then
    echo "warning: HOLIDAY set, bypassing weekday 10:00-15:00 PT push block" >&2
  else
    echo "refusing: weekday 10:00-15:00 PT, no pushes (set HOLIDAY=1 on a holiday)" >&2
    exit 2
  fi
fi

git fetch origin --quiet
SRC=$(git rev-parse --verify "${1:-HEAD}^{commit}")
SHORT=$(git rev-parse --short "$SRC")
# Staging must be reproducible from GitHub: the commit has to be on a pushed branch.
if [ -z "$(git branch -r --contains "$SRC" 2>/dev/null)" ]; then
  echo "refusing: $SHORT is not on any pushed branch; push it first" >&2
  exit 3
fi

TMP=$(mktemp -d)
cleanup() {
  git -C "$REPO" worktree remove --force "$TMP/pages" >/dev/null 2>&1 || true
  rm -rf "$TMP"
}
trap cleanup EXIT

# Clean source: the commit's tree only.
mkdir "$TMP/src"
git archive "$SRC" | tar -x -C "$TMP/src"

# The gate is the test suite, run on the exported tree (no dependencies to install).
if [ -n "${TESTS_SKIP:-}" ]; then
  echo "warning: TESTS_SKIP set, staging $SHORT without running the tests" >&2
else
  ( cd "$TMP/src" && npm test >"$TMP/test.log" 2>&1 ) || { tail -30 "$TMP/test.log" >&2; echo "refusing: tests fail at $SHORT" >&2; exit 6; }
fi

# Second gate: draw the page. npm test never opens WebGL, so a shader edit can
# keep it green and still put bed slivers through the swash or freeze the
# waterline; check_swash.mjs measures both across a full set cycle. It needs
# Playwright (PLAYWRIGHT_DIR, see the script) and runs against the exported
# tree on its own port, so it never touches the dev server on 8127.
if [ -n "${TESTS_SKIP:-}" ] || [ -n "${SWASH_SKIP:-}" ]; then
  echo "warning: staging $SHORT without the swash check" >&2
else
  SWASH_PORT=$(node -e 'const s=require("net").createServer().listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
  ( cd "$TMP/src" && exec python3 scripts/serve.py "$SWASH_PORT" ) >"$TMP/serve.log" 2>&1 &
  SWASH_SERVER=$!
  SWASH_OK=0
  for _ in $(seq 1 50); do
    curl -s -o /dev/null "http://127.0.0.1:$SWASH_PORT/web-three/" && break
    sleep 0.1
  done
  node "$TMP/src/scripts/check_swash.mjs" --base="http://127.0.0.1:$SWASH_PORT/web-three/" \
    --out="$TMP/swash" >"$TMP/swash.log" 2>&1 || SWASH_OK=$?
  kill "$SWASH_SERVER" 2>/dev/null || true
  if [ "$SWASH_OK" -ne 0 ]; then
    tail -30 "$TMP/swash.log" >&2
    echo "refusing: swash check fails at $SHORT (SWASH_SKIP=1 stages without it)" >&2
    exit 7
  fi
fi

python3 "$TMP/src/scripts/build_site.py" --out "$TMP/dist" >/dev/null

# noindex on the staged pages only; production keeps its own head.
for page in index.html sim/web-three/index.html; do
  perl -0pi -e 's|<head>|<head>\n<meta name="robots" content="noindex, nofollow">|' "$TMP/dist/$page"
  grep -q 'name="robots"' "$TMP/dist/$page" || { echo "noindex not injected in $page" >&2; exit 5; }
done

# What is staged, for checking the live site against.
cat > "$TMP/dist/build.json" <<JSON
{
  "version": "$(git describe --tags --always "$SRC")",
  "commit": "$(git rev-parse "$SRC")",
  "short": "$SHORT",
  "subject": $(git log -1 --format=%s "$SRC" | node -e 'process.stdout.write(JSON.stringify(require("fs").readFileSync(0,"utf8").trim()))'),
  "builtAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
}
JSON
touch "$TMP/dist/.nojekyll"

git worktree add --detach "$TMP/pages" >/dev/null
cd "$TMP/pages"
# Detached, so a local gh-pages branch checked out elsewhere cannot block this.
if git show-ref --verify --quiet refs/remotes/origin/gh-pages; then
  git checkout --detach origin/gh-pages >/dev/null 2>&1
else
  git checkout --orphan gh-pages >/dev/null 2>&1
  git rm -r -f --cached . >/dev/null
fi
find . -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
cp -R "$TMP/dist/." .
git add -A
git commit -m "chore(deploy): staging from $SHORT" >/dev/null || echo "no changes to deploy"
git push origin HEAD:refs/heads/gh-pages
echo "staged $SHORT -> https://andyed.github.io/pointbreak/  (check build.json)"
