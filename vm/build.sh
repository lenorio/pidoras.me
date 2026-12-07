#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
project="$PWD"
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT

alpine=https://dl-cdn.alpinelinux.org/alpine/v3.23
output="$project/assets/runtime"
mkdir -p "$output" "$scratch/root" "$scratch/tools"

curl --fail --silent --show-error --retry 2 -o "$scratch/alpine.tar.gz" \
  "$alpine/releases/x86/alpine-minirootfs-3.23.8-x86.tar.gz"
curl --fail --silent --show-error --retry 2 -o "$scratch/alpine.tar.gz.sha256" \
  "$alpine/releases/x86/alpine-minirootfs-3.23.8-x86.tar.gz.sha256"
(cd "$scratch"; sha256sum --check --ignore-missing <(sed 's/  .*/  alpine.tar.gz/' alpine.tar.gz.sha256))
tar -xzf "$scratch/alpine.tar.gz" --no-same-owner -C "$scratch/root"

curl --fail --silent --show-error --retry 2 -o "$scratch/apk.tar.gz" \
  "$alpine/main/x86_64/apk-tools-static-3.0.11-r0.apk"
tar --warning=no-unknown-keyword -xzf "$scratch/apk.tar.gz" -C "$scratch/tools" sbin/apk.static

"$scratch/tools/sbin/apk.static" --root "$scratch/root" --arch x86 \
  --repository "$alpine/main" --repository "$alpine/community" \
  --no-cache --no-scripts --usermode add \
  bash coreutils grep sed findutils gawk diffutils less vim nano ncurses \
  file tree util-linux procps-ng which zip unzip fastfetch

curl --fail --silent --show-error --retry 2 -o "$scratch/root/usr/bin/neofetch" \
  'https://raw.githubusercontent.com/dylanaraps/neofetch/7.1.0/neofetch'
chmod 755 "$scratch/root/usr/bin/neofetch"
install -m 755 vm/init "$scratch/root/portfolio-init"
install -D -m 644 vm/profile.sh "$scratch/root/etc/profile.d/portfolio.sh"
install -D -m 755 vm/links "$scratch/root/usr/local/bin/links"
ln -s links "$scratch/root/usr/local/bin/projects"

curl --fail --silent --show-error --retry 2 -o "$scratch/linux.bin" \
  "$alpine/releases/x86/netboot/vmlinuz-lts"
python3 vm/initramfs.py "$scratch/root" "$scratch/initramfs.gz"
cp "$scratch/linux.bin" "$scratch/initramfs.gz" "$output/"
