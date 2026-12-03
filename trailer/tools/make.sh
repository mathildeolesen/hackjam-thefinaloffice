#!/bin/bash
# Renders the trailer from the running game.
#
#   npm run dev -- --port 5199 --strictPort     (in another terminal, and leave it running)
#   bash trailer/tools/make.sh                  everything: frames, sound, MP4
#   bash trailer/tools/make.sh mix              only mix the sound and encode (frames kept from last time)
#   bash trailer/tools/make.sh audio            record the game's own music and effects again
#
# Needs Node, ffmpeg and Chrome. The frames (about 650 MB) go to a temp folder,
# not into the repo. Do not edit files under src/ while it runs: the dev server
# would reload the page in the middle of the render.
set -e
HERE="$(cd "$(dirname "$0")/.." && pwd)"
WORK="${TRAILER_WORK:-${TMPDIR:-/tmp}/final-office-trailer}"
CHROME="${CHROME:-/c/Program Files/Google/Chrome/Application/chrome.exe}"
PORT="${PORT:-5199}"
OUT="$HERE/the-final-office-trailer.mp4"
STEP="${1:-all}"
mkdir -p "$WORK"

# capture <page> <dir> [query]: open a trailer page in headless Chrome and wait until it reports done.
capture() {
  if ! curl -s -o /dev/null "http://localhost:$PORT/"; then
    echo "Fant ikke spillet på port $PORT. Start det først: npm run dev -- --port $PORT --strictPort"
    exit 1
  fi
  mkdir -p "$2"
  node "$HERE/tools/server.mjs" "$2" &
  local srv=$!
  local profile
  profile="$(cygpath -m "$WORK" 2>/dev/null || echo "$WORK")/chrome-profile"
  "$CHROME" --headless=new --no-first-run --disable-extensions --hide-scrollbars --enable-unsafe-swiftshader \
    --autoplay-policy=no-user-gesture-required "--user-data-dir=$profile" --window-size=1000,620 \
    "http://localhost:$PORT/trailer/$1?$3" > "$2/chrome.log" 2>&1 &
  local chrome=$!
  wait $srv || true
  kill $chrome 2>/dev/null || true
}

if [ "$STEP" = "audio" ]; then
  capture audio.html "$WORK/audio"
  cp "$WORK"/audio/*.webm "$HERE/assets/game/"
  echo "Nye opptak ligger i trailer/assets/game/"
  exit 0
fi

if [ "$STEP" = "all" ]; then
  rm -rf "$WORK/frames" "$WORK/timeline.json"
  capture index.html "$WORK" "$TRAILER_QUERY"
fi

if [ ! -f "$WORK/timeline.json" ]; then
  echo "Ingen bilder å sette sammen i $WORK. Kjør uten «mix» først."
  exit 1
fi

node "$HERE/tools/mix.mjs" "$WORK" "$WORK/mix.wav" "$HERE/assets"
ffmpeg -v error -y -framerate 60 -i "$WORK/frames/f_%05d.png" -i "$WORK/mix.wav" \
  -vf "scale=in_range=full:out_range=tv:out_color_matrix=bt709:flags=neighbor,format=yuv420p" \
  -c:v libx264 -preset slow -crf 15 -profile:v high -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
  -af "loudnorm=I=-14:TP=-1.5:LRA=11" -c:a aac -b:a 256k -ar 48000 \
  -movflags +faststart -shortest "$OUT"
echo "Ferdig: $OUT"
