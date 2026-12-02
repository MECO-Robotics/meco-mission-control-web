#!/usr/bin/env bash
# Caller holds the deployment lock. The served index identifies the live release, including after an interrupted publish.
set -euo pipefail
export LC_ALL=C
bundle=${1:?validated dist directory}
root=${2:?deployment root}
site="$root/site"
history="$root/asset-history"
[[ -s "$bundle/index.html" && -d "$bundle/assets" ]]
mkdir -p "$site/assets" "$history"

index_id() { sha256sum < "$1" | cut -d' ' -f1; }
list_assets() { (cd "$1" && find . -type f -printf '%P\0' | sort -z); }

next=$(index_id "$bundle/index.html")
live=
if [[ -f "$site/index.html" ]]; then
  live=$(index_id "$site/index.html")
  # Bootstrap the existing in-place deployment the first time this publisher runs.
  if [[ ! -f "$history/$live/assets" ]]; then
    mkdir -p "$history/$live"
    list_assets "$site/assets" > "$history/$live/assets.tmp"
    mv "$history/$live/assets.tmp" "$history/$live/assets"
  fi
fi

mkdir -p "$history/$next"
list_assets "$bundle/assets" > "$history/$next/assets.tmp"
mv "$history/$next/assets.tmp" "$history/$next/assets"
if [[ "$live" != "$next" ]]; then
  printf '%s\n' "$live" > "$history/$next/previous.tmp"
  mv "$history/$next/previous.tmp" "$history/$next/previous"
fi

rsync -a --checksum "$bundle/assets/" "$site/assets/"
rsync -a --checksum --delete --exclude='/assets/' --exclude='/index.html' --exclude='/.well-known/' "$bundle/" "$site/"
# rsync replaces the file by rename after the transfer; readers see one complete index.
rsync -a --checksum "$bundle/index.html" "$site/index.html"

previous=
if [[ -f "$history/$next/previous" ]]; then read -r previous < "$history/$next/previous"; fi
manifests=("$history/$next/assets")
if [[ -n "$previous" ]]; then manifests+=("$history/$previous/assets"); fi

# Prune only files absent from both releases, after the new index is visible.
sort -zu "${manifests[@]}" > "$history/retained"
list_assets "$site/assets" > "$history/available"
comm -z -23 "$history/available" "$history/retained" |
  while IFS= read -r -d '' file; do rm -- "$site/assets/$file"; done
for release in "$history"/*/; do
  id=$(basename "$release")
  if [[ "$id" != "$next" && "$id" != "$previous" ]]; then rm -rf -- "$release"; fi
done
