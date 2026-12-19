#!/usr/bin/env bash
# Exporta a chave do APK (keystore) para o formato que o aiot-toolkit usa no .rpk.
# A Xiaomi só deixa a pulseira conversar com o app do celular se os dois tiverem a MESMA assinatura.
# Uso: chave-da-pulseira.sh <keystore> <senha> <alias>
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
KS="$1"
PASS="$2"
ALIAS="$3"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

keytool -importkeystore -noprompt -srckeystore "$KS" -srcstorepass "$PASS" -srcalias "$ALIAS" -srckeypass "$PASS" \
  -destkeystore "$TMP/k.p12" -deststoretype PKCS12 -deststorepass "$PASS" -destkeypass "$PASS" -destalias "$ALIAS" >/dev/null
openssl pkcs12 -in "$TMP/k.p12" -nodes -passin "pass:$PASS" -out "$TMP/k.pem"
for d in debug release; do
  mkdir -p "$ROOT/band/sign/$d"
  openssl pkey -in "$TMP/k.pem" -out "$ROOT/band/sign/$d/private.pem"
  openssl x509 -in "$TMP/k.pem" -out "$ROOT/band/sign/$d/certificate.pem"
done
echo "Chave exportada para band/sign/debug e band/sign/release"
