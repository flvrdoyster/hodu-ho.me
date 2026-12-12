#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/honeymoon/map"
VENDOR="$ROOT/honeymoon/vendor"
WORK="${MAP_WORK:-$(mktemp -d)}"
MAXZOOM="${MAXZOOM:-14}"
PMTILES_VER="1.31.2"
MAPLIBRE_VER="${MAPLIBRE_VER:-5}"
PMTILES_JS_VER="${PMTILES_JS_VER:-4}"

case "$(uname -m)" in
  arm64) ARCH=arm64 ;;
  *) ARCH=x86_64 ;;
esac

BBOX_barcelona="2.128,41.361,2.217,41.433"
BBOX_granada="-3.634,37.158,-3.563,37.200"
BBOX_madrid="-3.735,40.387,-3.655,40.439"

mkdir -p "$WORK/bin" "$OUT" "$VENDOR"

if [ ! -x "$WORK/bin/pmtiles" ]; then
  base="https://github.com/protomaps/go-pmtiles/releases/download/v$PMTILES_VER"
  zip="go-pmtiles-${PMTILES_VER}_Darwin_${ARCH}.zip"
  curl -fsSL -o "$WORK/$zip" "$base/$zip"
  unzip -oq "$WORK/$zip" -d "$WORK/bin"
fi

if [ -z "${BUILD:-}" ]; then
  for i in $(seq 0 14); do
    d="$(date -u -v-"${i}"d +%Y%m%d)"
    if curl -fsI "https://build.protomaps.com/$d.pmtiles" >/dev/null; then BUILD="$d"; break; fi
  done
fi
echo "build: $BUILD"

for city in barcelona granada madrid; do
  var="BBOX_$city"
  "$WORK/bin/pmtiles" extract "https://build.protomaps.com/$BUILD.pmtiles" "$OUT/$city.pmtiles" \
    --bbox="${!var}" --maxzoom="$MAXZOOM"
done

cd "$WORK"
npm pack --silent "maplibre-gl@$MAPLIBRE_VER" "pmtiles@$PMTILES_JS_VER" "@protomaps/basemaps"
for t in *.tgz; do mkdir -p "x/${t%.tgz}" && tar -xzf "$t" -C "x/${t%.tgz}"; done

ML="$(ls -d x/maplibre-gl-*/package)"
cp "$ML/dist/maplibre-gl.js" "$ML/dist/maplibre-gl.css" "$VENDOR/"
cp "$ML/LICENSE.txt" "$VENDOR/maplibre-gl.LICENSE.txt"
PM="$(ls -d x/pmtiles-*/package)"
cp "$PM/dist/pmtiles.js" "$VENDOR/"
curl -fsSL -o "$VENDOR/pmtiles.LICENSE" "https://raw.githubusercontent.com/protomaps/PMTiles/main/LICENSE"

BM="$WORK/$(ls -d x/protomaps-basemaps-*/package)"

curl -fsSL -o assets.tgz "https://codeload.github.com/protomaps/basemaps-assets/tar.gz/refs/heads/main"
mkdir -p assets && tar -xzf assets.tgz -C assets --strip-components=1

rm -rf "$OUT/glyphs" "$OUT/sprites"
for font in "Noto Sans Regular" "Noto Sans Medium" "Noto Sans Italic"; do
  mkdir -p "$OUT/glyphs/$font"
  cp "assets/fonts/$font/0-255.pbf" "assets/fonts/$font/256-511.pbf" "assets/fonts/$font/8192-8447.pbf" "$OUT/glyphs/$font/"
done
mkdir -p "$OUT/sprites"
cp assets/sprites/v4/light.json assets/sprites/v4/light.png "assets/sprites/v4/light@2x.json" "assets/sprites/v4/light@2x.png" "$OUT/sprites/"

node "$ROOT/scripts/honeymoon-map-style.mjs" "$BM" "$OUT/style.json"

ls -l "$OUT"/*.pmtiles
