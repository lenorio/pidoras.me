#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
project="$PWD"
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT

alpine=https://dl-cdn.alpinelinux.org/alpine/v3.23
output="$project/assets/runtime"
mkdir -p "$output" "$scratch/root" "$scratch/tools" "$scratch/kernel" "$scratch/debian"

curl --fail --silent --show-error --retry 2 -o "$scratch/alpine.tar.gz" \
  "$alpine/releases/x86/alpine-minirootfs-3.23.8-x86.tar.gz"
curl --fail --silent --show-error --retry 2 -o "$scratch/alpine.tar.gz.sha256" \
  "$alpine/releases/x86/alpine-minirootfs-3.23.8-x86.tar.gz.sha256"
(cd "$scratch"; sha256sum --check --ignore-missing <(sed 's/  .*/  alpine.tar.gz/' alpine.tar.gz.sha256))
tar -xzf "$scratch/alpine.tar.gz" --no-same-owner -C "$scratch/root"

curl --fail --silent --show-error --retry 2 -o "$scratch/apk.tar.gz" \
  "$alpine/main/x86_64/apk-tools-static-3.0.11-r0.apk"
tar --warning=no-unknown-keyword -xzf "$scratch/apk.tar.gz" -C "$scratch/tools" sbin/apk.static

apk="$scratch/tools/sbin/apk.static"
apk_options=(--root "$scratch/root" --arch x86
  --repository "$alpine/main" --repository "$alpine/community")
"$apk" "${apk_options[@]}" --no-cache --no-scripts --usermode add \
  bash coreutils grep sed findutils gawk diffutils less vim nano ncurses \
  file tree util-linux procps-ng which zip unzip fastfetch

curl --fail --silent --show-error --retry 2 -o "$scratch/root/usr/bin/neofetch" \
  'https://raw.githubusercontent.com/dylanaraps/neofetch/7.1.0/neofetch'
chmod 755 "$scratch/root/usr/bin/neofetch"

curl --fail --silent --show-error --retry 2 -o "$scratch/kernel.apk" \
  "$alpine/main/x86/linux-lts-6.18.67-r0.apk"
"$apk" "${apk_options[@]}" verify "$scratch/kernel.apk"
tar --warning=no-unknown-keyword -xzf "$scratch/kernel.apk" -C "$scratch/kernel"
kernel_modules=("$scratch/kernel/lib/modules/"*)
kernel_version=${kernel_modules[0]##*/}

package() {
  local root=$1 name=$2
  install -m 755 vm/init "$root/portfolio-init"
  install -D -m 644 vm/profile.sh "$root/etc/profile.d/portfolio.sh"
  install -D -m 755 vm/links "$root/usr/local/bin/links"
  ln -sf links "$root/usr/local/bin/projects"

  local module_tree="lib/modules/$kernel_version"
  mkdir -p "$root/$module_tree"
  cp "$scratch/kernel/$module_tree"/modules.builtin* "$root/$module_tree/"
  cp "$scratch/kernel/$module_tree"/modules.order "$root/$module_tree/"
  for module in virtio_pci 9pnet_virtio 9p; do
    while read -r action path options; do
      if [[ $action == insmod ]]; then
        local relative=${path#"$scratch/kernel/"}
        local target="$root/${relative%.gz}"
        mkdir -p "$(dirname "$target")"
        if [[ $path == *.gz ]]; then
          gzip -dc "$path" > "$target"
        else
          cp "$path" "$target"
        fi
      fi
    done < <(modprobe -d "$scratch/kernel" -S "$kernel_version" --show-depends "$module")
  done
  depmod -b "$root" "$kernel_version"
  python3 vm/initramfs.py "$root" "$scratch/$name.gz"
}

package "$scratch/root" alpine
"$apk" "${apk_options[@]}" --no-cache --no-scripts --usermode add \
  apk-tools python3 nodejs gcc musl-dev git curl htop tmux openssh
package "$scratch/root" alpine-dev

bash vm/debian.sh "$scratch"
package "$scratch/debian" debian

cp "$scratch/kernel/boot/vmlinuz-lts" "$output/linux.bin"
python3 vm/images.py "$scratch" "$output"
