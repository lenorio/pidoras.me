# Browser Linux

The GitHub Pages site serves the VM from `assets/runtime/`. v86 boots an x86 Linux kernel with an Alpine, Alpine Dev or Debian 12 root filesystem. UART0 and UART2 carry separate guest and root shells. UART1 carries terminal dimensions. The virtual machine can use loopback and has no external network relay. Files under `~/shared` transfer through an in-memory virtio-9p device.

The default 256 MiB Alpine boots the portfolio quickly. Alpine Dev requires at least 768 MiB and adds Python, Node.js, GCC with musl headers, Git, curl, htop, tmux and OpenSSH. The site stores one snapshot per profile in IndexedDB and checks the guest image fingerprint before restoring it.

To rebuild the browser libraries, run `npm ci` and `npm run vendor`. To rebuild the guests, run `bash vm/build.sh` from Linux or `wsl -e bash vm/build.sh` from Windows. The build uses curl, tar, Python 3, kmod and dpkg-deb and needs no root privileges. It installs packages from signed Alpine repositories, verifies the pinned Debian image layer and reads contact URLs from the HTML. The image manifest describes the archive chunks. Rebuild the guests after changing contacts or their VM configuration.

Upstream source and licensing

- [Alpine v3.23 packages and build recipes](https://gitlab.alpinelinux.org/alpine/aports/-/tree/3.23-stable), including the Linux kernel, GNU tools and Fastfetch. Package names and versions are available in the guest with `apk info -v`.
- [Neofetch 7.1.0](https://github.com/dylanaraps/neofetch/tree/7.1.0).
- [Official Debian container images](https://github.com/debuerreotype/docker-debian-artifacts) and [Debian packages](https://packages.debian.org/bookworm/).
- [v86 source and BIOS build references](https://github.com/copy/v86/tree/3d290f2fcdde31e41a70374fc87fc6ba19bc6849/bios), with the emulator license in `assets/runtime/LICENSE-v86.txt`.
- [xterm.js and add-ons](https://github.com/xtermjs/xterm.js), with the license in `assets/runtime/LICENSE-xterm.txt`.
