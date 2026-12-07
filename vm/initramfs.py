"""Package a distro root filesystem and portfolio files as a Linux initramfs."""

import gzip
import os
from pathlib import Path
import stat
import sys
from html.parser import HTMLParser


class Directory(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = {}

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "a" and "data-alias" in attrs:
            self.links[attrs["data-alias"]] = attrs["href"]


def write_entry(archive, number, name, mode, data=b"", user=0, device=(0, 0)):
    name = os.fsencode(name) + b"\0"
    values = (number, mode, user, user, 1, 0, len(data), 0, 0, *device, len(name), 0)
    archive.write(b"070701" + "".join(f"{value:08x}" for value in values).encode())
    archive.write(name + bytes(-(110 + len(name)) % 4))
    archive.write(data + bytes(-len(data) % 4))


def package(root, destination):
    directory = Directory()
    directory.feed(Path("index.html").read_text(encoding="utf-8"))
    if set(directory.links) != {"telegram", "github", "discord", "fakecrime", "music", "email"}:
        raise ValueError("The home page must supply the six guest links")

    guest = 1000
    regular = stat.S_IFREG | 0o644
    folder = stat.S_IFDIR | 0o755
    extra = {
        "dev/console": (stat.S_IFCHR | 0o600, b"", 0, (5, 1)),
        "home/guest": (folder, b"", guest, (0, 0)),
        "home/guest/links": (folder, b"", guest, (0, 0)),
        "home/guest/projects": (folder, b"", guest, (0, 0)),
        "home/guest/shared": (stat.S_IFLNK | 0o777, b"/mnt/shared", guest, (0, 0)),
        "home/guest/about.txt": (
            regular, "Lenorio\nФулстек-разработчик. Пишу код и занимаюсь дизайном.\n".encode(),
            guest, (0, 0),
        ),
    }
    for alias, url in directory.links.items():
        extra[f"home/guest/links/{alias}"] = (regular, (url + "\n").encode(), guest, (0, 0))
    for alias in ("github", "fakecrime"):
        extra[f"home/guest/projects/{alias}"] = (
            stat.S_IFLNK | 0o777, f"../links/{alias}".encode(), guest, (0, 0),
        )

    account = {
        "etc/passwd": b"guest:x:1000:1000:Lenorio guest:/home/guest:/bin/bash\n",
        "etc/group": b"guest:x:1000:\n",
        "etc/shadow": b"guest:!:20000:0:99999:7:::\n",
    }
    with destination.open("wb") as target, gzip.GzipFile(
        filename="", fileobj=target, mode="wb", mtime=0,
    ) as archive:
        number = 1
        for path in sorted(root.rglob("*")):
            name = path.relative_to(root).as_posix()
            if name in extra:
                continue
            mode = path.lstat().st_mode
            data = b""
            if stat.S_ISLNK(mode):
                data = os.fsencode(os.readlink(path))
            elif stat.S_ISREG(mode):
                data = path.read_bytes()
                if name in account:
                    entries = (line for line in data.splitlines(keepends=True)
                               if not line.startswith(b"guest:"))
                    data = b"".join(entries) + account[name]
            elif not stat.S_ISDIR(mode):
                continue
            write_entry(archive, number, name, mode, data)
            number += 1
        for name, (mode, data, user, device) in extra.items():
            write_entry(archive, number, name, mode, data, user, device)
            number += 1
        write_entry(archive, number, "TRAILER!!!", 0)


if __name__ == "__main__":
    package(Path(sys.argv[1]), Path(sys.argv[2]))
