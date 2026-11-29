#!/bin/sh
# Regenerates src/lib/fonts/*.json from the fonts in src/assets (needs gcc and FreeType headers).
set -eu
here=$(cd "$(dirname "$0")" && pwd)
pkg=$(cd "$here/../.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

gcc -O2 -o "$tmp/font_metrics" "$here/font_metrics.c" $(pkg-config --cflags --libs freetype2)
"$tmp/font_metrics" "$pkg/src/assets/Arimo-Regular.ttf" 6 64 > "$pkg/src/lib/fonts/arimo-regular.json"
echo "wrote src/lib/fonts/arimo-regular.json"
