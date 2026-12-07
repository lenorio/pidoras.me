#!/usr/bin/env bash
set -euo pipefail

scratch=$1
layer=1cde02d171534450b668912ef8ef66ab259bfca33204cf933a2860bfd06fe63b
token=$(curl --fail --silent --show-error \
  'https://auth.docker.io/token?service=registry.docker.io&scope=repository:library/debian:pull' |
  python3 -c 'import json, sys; print(json.load(sys.stdin)["token"])')
curl --fail --silent --show-error --retry 2 --location -H "Authorization: Bearer $token" \
  -o "$scratch/debian.tar.gz" "https://registry-1.docker.io/v2/library/debian/blobs/sha256:$layer"
(cd "$scratch"; printf '%s  debian.tar.gz\n' "$layer" | sha256sum --check)
tar -xzf "$scratch/debian.tar.gz" --no-same-owner -C "$scratch/debian"

curl --fail --silent --show-error --retry 2 -o "$scratch/busybox.deb" \
  'https://deb.debian.org/debian/pool/main/b/busybox/busybox-static_1.35.0-4+deb12u1+b1_i386.deb'
dpkg-deb --fsys-tarfile "$scratch/busybox.deb" > "$scratch/busybox.tar"
tar -xOf "$scratch/busybox.tar" ./bin/busybox > "$scratch/debian/usr/bin/busybox"
chmod 755 "$scratch/debian/usr/bin/busybox"
