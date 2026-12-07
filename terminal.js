"use strict";

const mount = document.querySelector("#console");
const status = document.querySelector("#status");
const restart = document.querySelector("#restart");
const keys = document.querySelector("#terminal-keys");
const contacts = document.querySelector("#contacts");
const allowedLinks = new Set(
  Array.from(document.querySelectorAll("#directory a"), anchor => anchor.href)
);
const runtime = "assets/runtime/";
const encoder = new TextEncoder();
const keyData = { tab: "\t", up: "\x1b[A", down: "\x1b[B", interrupt: "\x03" };

function openContact(event, uri) {
  event.preventDefault();
  if (!allowedLinks.has(uri)) return;
  if (uri.startsWith("mailto:")) window.location.href = uri;
  else window.open(uri, "_blank", "noopener,noreferrer");
}

if (typeof Terminal !== "function" || typeof V86 !== "function" ||
    typeof FitAddon !== "object" || typeof WebLinksAddon !== "object") {
  status.textContent = "Терминал недоступен";
  mount.textContent = "Не удалось загрузить терминал. Контакты доступны внизу.";
} else {
  startTerminal();
}

function startTerminal() {
  const term = new Terminal({
    fontFamily: '"Cascadia Mono", Consolas, "Liberation Mono", monospace',
    fontSize: window.matchMedia("(max-width: 600px)").matches ? 13 : 15,
    lineHeight: 1.24,
    cursorBlink: true,
    cursorStyle: "block",
    scrollback: 2500,
    theme: {
      background: "#151a13",
      foreground: "#e5ecde",
      cursor: "#c5f58a",
      cursorAccent: "#151a13",
      selectionBackground: "#46583b",
      black: "#151a13",
      red: "#e89786",
      green: "#a9d885",
      yellow: "#e5c484",
      blue: "#92b8ec",
      magenta: "#d8a4d8",
      cyan: "#91d2c3",
      white: "#e5ecde",
      brightBlack: "#819176",
      brightRed: "#ffc0b1",
      brightGreen: "#c5f58a",
      brightYellow: "#ffe0a2",
      brightBlue: "#b2cfff",
      brightMagenta: "#eec5ec",
      brightCyan: "#b5f0e2",
      brightWhite: "#f6fbf3",
    },
    linkHandler: { allowNonHttpProtocols: true, activate: openContact },
  });

  const fit = new FitAddon.FitAddon();
  term.loadAddon(fit);
  term.loadAddon(new WebLinksAddon.WebLinksAddon(openContact));
  term.open(mount);
  term.textarea.setAttribute("aria-label", "Ввод команд Linux");
  fit.fit();
  new ResizeObserver(() => fit.fit()).observe(mount);

  let guest;
  let ready = false;
  let loading = false;
  let bootTimer;
  let outputTimer;
  let pending = [];

  function bytes(port, data) {
    for (const byte of data) guest.bus.send(port, byte);
  }

  function resizeGuest() {
    if (ready) bytes("serial1-input", encoder.encode(`${term.rows} ${term.cols}\n`));
  }

  function flush() {
    clearTimeout(outputTimer);
    outputTimer = undefined;
    if (!pending.length) return;
    term.write(Uint8Array.from(pending));
    pending = [];
  }

  function print(byte) {
    pending.push(byte);
    if (pending.length >= 8192) flush();
    else if (!outputTimer) outputTimer = setTimeout(flush, 12);
  }

  function fail() {
    clearTimeout(bootTimer);
    loading = false;
    ready = false;
    status.textContent = "Ошибка загрузки";
    restart.disabled = false;
    keys.hidden = true;
    contacts.open = true;
    term.writeln("\r\nLinux не загрузился. Перезапустите сессию или откройте контакты.");
  }

  async function boot() {
    if (loading) return;
    loading = true;
    ready = false;
    restart.disabled = true;
    keys.hidden = true;
    status.textContent = "Загрузка Linux";
    clearTimeout(outputTimer);
    outputTimer = undefined;
    pending = [];
    try {
      if (guest) await guest.destroy();
      term.reset();
      term.writeln("Загрузка Alpine Linux…");
      guest = new V86({
        wasm_path: runtime + "v86.wasm",
        bios: { url: runtime + "seabios.bin" },
        vga_bios: { url: runtime + "vgabios.bin" },
        bzimage: { url: runtime + "linux.bin" },
        initrd: { url: runtime + "initramfs.gz" },
        cmdline: "console=ttyS0,115200 rdinit=/portfolio-init rootfstype=ramfs quiet loglevel=2 tsc=reliable noapic acpi=off random.trust_cpu=on",
        memory_size: 256 * 1024 * 1024,
        uart1: true,
        disable_keyboard: true,
        disable_mouse: true,
        autostart: true,
      });
      guest.add_listener("serial0-output-byte", print);
      guest.add_listener("download-error", fail);
      bootTimer = setTimeout(fail, 120000);
    } catch (error) {
      console.error(error);
      fail();
    }
  }

  term.parser.registerOscHandler(777, data => {
    if (data !== "pidoras-ready") return false;
    if (loading) {
      clearTimeout(bootTimer);
      status.textContent = "Bash";
      contacts.open = false;
      if (window.matchMedia("(pointer: fine)").matches && document.activeElement === document.body) {
        term.focus();
      }
    }
    ready = true;
    loading = false;
    restart.disabled = false;
    keys.hidden = false;
    resizeGuest();
    return true;
  });
  term.onResize(resizeGuest);
  term.onData(data => {
    if (ready) bytes("serial0-input", encoder.encode(data));
  });
  term.onBinary(data => {
    if (ready) bytes("serial0-input", Uint8Array.from(data, char => char.charCodeAt(0)));
  });
  keys.addEventListener("click", event => {
    const button = event.target.closest("button[data-key]");
    if (button && ready) {
      bytes("serial0-input", encoder.encode(keyData[button.dataset.key]));
      term.focus();
    }
  });
  restart.addEventListener("click", boot);
  restart.hidden = false;
  boot();
}
