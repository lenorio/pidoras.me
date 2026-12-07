import { copyFile, mkdir, writeFile } from "node:fs/promises";

const output = new URL("../assets/runtime/", import.meta.url);
const modules = new URL("../node_modules/", import.meta.url);
const version = "3d290f2fcdde31e41a70374fc87fc6ba19bc6849";
const files = {
  "xterm.js": "@xterm/xterm/lib/xterm.js",
  "xterm.css": "@xterm/xterm/css/xterm.css",
  "addon-fit.js": "@xterm/addon-fit/lib/addon-fit.js",
  "addon-serialize.js": "@xterm/addon-serialize/lib/addon-serialize.js",
  "addon-web-links.js": "@xterm/addon-web-links/lib/addon-web-links.js",
  "libv86.js": "v86/build/libv86.js",
  "v86.wasm": "v86/build/v86.wasm",
  "v86-fallback.wasm": "v86/build/v86-fallback.wasm",
  "LICENSE-xterm.txt": "@xterm/xterm/LICENSE",
  "LICENSE-v86.txt": "v86/LICENSE",
};

await mkdir(output, { recursive: true });
await Promise.all(Object.entries(files).map(([name, path]) =>
  copyFile(new URL(path, modules), new URL(name, output))
));
await Promise.all(["seabios.bin", "vgabios.bin"].map(async name => {
  const response = await fetch(`https://raw.githubusercontent.com/copy/v86/${version}/bios/${name}`);
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  await writeFile(new URL(name, output), new Uint8Array(await response.arrayBuffer()));
}));
