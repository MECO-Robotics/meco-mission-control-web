#!/usr/bin/env bash
set -euo pipefail
publisher="$(dirname "$0")/publish-web.sh"
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
root="$scratch/root"
site="$root/site"

for version in a b c; do
  bundle="$scratch/$version"
  mkdir -p "$bundle/assets"
  printf '<script src="/assets/%s.js"></script>' "$version" > "$bundle/index.html"
  printf '%s' "$version" > "$bundle/assets/$version.js"
  printf 'shared' > "$bundle/assets/shared.js"
done

# Start with a pre-upgrade live site, then redeploy B before cutting over to C.
mkdir -p "$site/.well-known/acme-challenge"
touch "$site/.well-known/acme-challenge/test"
cp -a "$scratch/a/." "$site/"
for version in b b c; do
  bash "$publisher" "$scratch/$version" "$root"
  cmp "$scratch/$version/index.html" "$site/index.html"
  [[ -f "$site/assets/$version.js" && -f "$site/assets/shared.js" && -f "$site/.well-known/acme-challenge/test" ]]
  if [[ "$version" == b ]]; then [[ -f "$site/assets/a.js" ]]; fi
done
[[ -f "$site/assets/b.js" && ! -e "$site/assets/a.js" ]]

# Rolling back to B keeps C's tab working until the next distinct release.
bash "$publisher" "$scratch/b" "$root"
cmp "$scratch/b/index.html" "$site/index.html"
[[ -f "$site/assets/b.js" && -f "$site/assets/c.js" && ! -e "$site/assets/a.js" ]]
[[ $(find "$root/asset-history" -mindepth 1 -maxdepth 1 -type d | wc -l) -eq 2 ]]
