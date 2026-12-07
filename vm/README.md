# Browser Linux

The GitHub Pages site serves the VM from `assets/runtime/`. v86 boots Alpine Linux x86 and connects two virtual UARTs to xterm.js. The first carries the shell and the second carries the terminal dimensions. Each tab boots a separate RAM filesystem. The VM has no network relay, shared host directory, or persistent disk.

To rebuild the browser libraries, run `npm ci` and `npm run vendor`. To rebuild the guest, run `bash vm/build.sh` from Linux or `wsl -e bash vm/build.sh` from Windows. The guest build uses curl, tar and Python 3 and needs no root privileges. It installs packages from Alpine's signed v3.23 repositories and reads contact URLs from the HTML. Rebuild the guest after changing any of those URLs or the files under `vm/`.

Upstream source and licensing

- [Alpine v3.23 packages and build recipes](https://gitlab.alpinelinux.org/alpine/aports/-/tree/3.23-stable), including the Linux kernel, GNU tools and Fastfetch. Package names and versions are available in the guest with `apk info -v`.
- [Neofetch 7.1.0](https://github.com/dylanaraps/neofetch/tree/7.1.0).
- [v86 source and BIOS build references](https://github.com/copy/v86/tree/3d290f2fcdde31e41a70374fc87fc6ba19bc6849/bios), with the emulator license in `assets/runtime/LICENSE-v86.txt`.
- [xterm.js and add-ons](https://github.com/xtermjs/xterm.js), with the license in `assets/runtime/LICENSE-xterm.txt`.
