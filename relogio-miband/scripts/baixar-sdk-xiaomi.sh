#!/usr/bin/env bash
# Baixa o SDK oficial da Xiaomi (xms-wearable-lib 1.4) do pacote de exemplo da própria Xiaomi
# e coloca em android/app/libs/. O arquivo não vai para o git.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="$ROOT/android/app/libs/xms-wearable-lib_1.4_release.aar"
URL="https://cdn.cnbj3-fusion.fds.api.mi-img.com/quickapp-vela/interconnect_dev_test_demo.zip"
SHA256="8e3d74eebda558e2bef45e32f0965c5b77ef939a06cdc55136929f9427a95ca7"
MEMBER="interconnect_dev_test_demo/XMS Wearable Demo/xms-wearable-sdk/app/libs/xms-wearable-lib_1.4_release.aar"

if [[ -s "$DEST" ]]; then
  echo "SDK já está em $DEST"
  exit 0
fi

mkdir -p "$(dirname "$DEST")"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
curl --fail --location --retry 2 --connect-timeout 15 --max-time 180 "$URL" -o "$TMP/demo.zip"
echo "$SHA256  $TMP/demo.zip" | sha256sum --check
unzip -p "$TMP/demo.zip" "$MEMBER" > "$DEST"
test -s "$DEST"
echo "SDK salvo em $DEST"
