import { loadImage, loadImages, loadSnapshot, packState, saveSnapshot, unpackState } from "./vm-client.js?v=3";

const mount = document.querySelector("#console");
const status = document.querySelector("#status");
const restart = document.querySelector("#restart");
const keys = document.querySelector("#terminal-keys");
const contacts = document.querySelector("#contacts");
const settings = document.querySelector("#settings");
const system = document.querySelector("#distro");
const ram = document.querySelector("#memory");
const machine = document.querySelector("#machine");
const sessionName = document.querySelector("#session-name");
const message = document.querySelector("#machine-message");
const rootButton = document.querySelector("#toggle-root");
const saveButton = document.querySelector("#save-state");
const restoreButton = document.querySelector("#restore-state");
const uploadInput = document.querySelector("#upload");
const downloadButton = document.querySelector("#download");
const profiles = {
  alpine: { label: "Alpine Linux", memory: 256 },
  "alpine-dev": { label: "Alpine Dev", memory: 768 },
  debian: { label: "Debian 12", memory: 256 },
};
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
    typeof FitAddon !== "object" || typeof SerializeAddon !== "object" ||
    typeof WebLinksAddon !== "object") {
  status.textContent = "Терминал недоступен";
  mount.textContent = "Не удалось загрузить терминал. Контакты доступны внизу.";
} else {
  startTerminal();
}

function startTerminal() {
  const options = {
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
  };

  let guest;
  let ready = false;
  let busy = false;
  let activePort = 0;
  let running;
  let images;
  let finishBoot;
  const consoles = new Map([
    [0, makeConsole(mount, 0, "Ввод команд Linux")],
    [2, makeConsole(document.querySelector("#root-console"), 2, "Ввод команд root")],
  ]);
  const surface = mount.closest(".terminal");

  function makeConsole(element, port, name) {
    const term = new Terminal(options);
    const fit = new FitAddon.FitAddon();
    const serializer = new SerializeAddon.SerializeAddon();
    term.loadAddon(fit);
    term.loadAddon(serializer);
    term.loadAddon(new WebLinksAddon.WebLinksAddon(openContact));
    term.open(element);
    term.textarea.setAttribute("aria-label", name);
    fit.fit();
    new ResizeObserver(() => fit.fit()).observe(element);
    let pending = [];
    let timer;

    function flush() {
      clearTimeout(timer);
      timer = undefined;
      if (!pending.length) return;
      term.write(Uint8Array.from(pending));
      pending = [];
    }

    term.onResize(() => {
      if (ready) resizeGuest(port, term);
    });
    term.onData(data => {
      if (ready && !busy) bytes(`serial${port}-input`, encoder.encode(data));
    });
    term.onBinary(data => {
      if (ready && !busy) {
        bytes(`serial${port}-input`, Uint8Array.from(data, char => char.charCodeAt(0)));
      }
    });
    return {
      term, fit, serializer, element, flush,
      print(byte) {
        pending.push(byte);
        if (pending.length >= 8192) flush();
        else if (!timer) timer = setTimeout(flush, 12);
      },
    };
  }

  function bytes(port, data) {
    for (const byte of data) guest.bus.send(port, byte);
  }

  function resizeGuest(port, term) {
    bytes("serial1-input", encoder.encode(`${port} ${term.rows} ${term.cols}\n`));
  }

  function showConsole(port, focus = false) {
    activePort = port;
    for (const [number, console] of consoles) {
      console.element.setAttribute("aria-hidden", String(number !== port));
    }
    sessionName.textContent = port === 2 ? "root@pidoras.me" : "guest@pidoras.me";
    rootButton.textContent = port === 2 ? "Вернуться к guest" : "Открыть root";
    rootButton.setAttribute("aria-pressed", String(port === 2));
    const console = consoles.get(port);
    console.fit.fit();
    if (focus) console.term.focus();
  }

  function updateControls() {
    restart.disabled = busy;
    restoreButton.disabled = busy;
    ram.disabled = busy;
    system.disabled = busy;
    keys.hidden = !ready;
    for (const button of [rootButton, saveButton, uploadInput, downloadButton]) {
      button.disabled = !ready || busy;
    }
  }

  async function perform(action) {
    if (busy) return;
    busy = true;
    updateControls();
    message.textContent = "";
    try {
      await action();
    } catch (error) {
      message.textContent = error.message || "Операция завершилась ошибкой.";
    } finally {
      busy = false;
      updateControls();
    }
  }

  async function boot(id, memory, snapshot) {
    const profile = profiles[id];
    const console = consoles.get(0);
    let timer;
    try {
      images ??= await loadImages();
      const image = images[id];
      if (snapshot && (snapshot.revision !== 1 || snapshot.digest !== image.digest)) {
        throw new Error("Снимок сделан для другой версии образа.");
      }
      ready = false;
      updateControls();
      if (guest) await guest.destroy();
      guest = undefined;
      for (const device of consoles.values()) {
        device.flush();
        device.term.reset();
      }
      showConsole(0);
      machine.textContent = `${profile.label} · ${memory} МиБ`;
      status.textContent = snapshot ? "Восстановление" : "Загрузка образа";
      if (!snapshot) console.term.writeln(`Загрузка ${profile.label}…`);

      const disks = snapshot
        ? { initial_state: { buffer: await unpackState(snapshot.data) } }
        : {
            bzimage: { url: runtime + "linux.bin?v=" + image.digest },
            initrd: { buffer: await loadImage(image, percent => {
              const label = `Загрузка ${percent}%`;
              if (status.textContent !== label) status.textContent = label;
            }) },
          };
      if (!snapshot) status.textContent = "Запуск Linux";
      await new Promise((resolve, reject) => {
        finishBoot = resolve;
        guest = new V86({
          wasm_path: runtime + "v86.wasm",
          bios: { url: runtime + "seabios.bin" },
          vga_bios: { url: runtime + "vgabios.bin" },
          ...disks,
          cmdline: "console=ttyS0,115200 rdinit=/portfolio-init rootfstype=ramfs quiet loglevel=2 tsc=reliable noapic acpi=off random.trust_cpu=on",
          memory_size: memory * 1024 * 1024,
          filesystem: {},
          uart1: true,
          uart2: true,
          disable_keyboard: true,
          disable_mouse: true,
          disable_speaker: true,
          autostart: true,
        });
        for (const [port, console] of consoles) {
          guest.add_listener(`serial${port}-output-byte`, console.print);
        }
        guest.add_listener("download-error", () => reject(new Error("Не загрузились файлы Linux.")));
        if (snapshot) guest.add_listener("emulator-started", resolve);
        timer = setTimeout(() => reject(new Error("Linux не запустился вовремя.")), 240000);
      });
      if (snapshot) {
        for (const [port, console] of consoles) {
          await new Promise(resolve => console.term.write(snapshot.consoles[port], resolve));
        }
        showConsole(snapshot.port);
      }
      running = { id, memory, digest: image.digest };
      ready = true;
      status.textContent = "Bash";
      contacts.open = false;
      for (const [port, console] of consoles) resizeGuest(port, console.term);
      if (window.matchMedia("(pointer: fine)").matches && document.activeElement === document.body) {
        consoles.get(activePort).term.focus();
      }
    } catch (error) {
      if (!ready) {
        status.textContent = "Ошибка загрузки";
        contacts.open = true;
        console.term.writeln(`\r\n${error.message}`);
      }
      throw error;
    } finally {
      clearTimeout(timer);
      finishBoot = undefined;
    }
  }

  consoles.get(0).term.parser.registerOscHandler(777, data => {
    if (data !== "pidoras-ready") return false;
    finishBoot?.();
    return true;
  });

  system.addEventListener("change", () => {
    ram.value = profiles[system.value].memory;
  });
  document.querySelector("#machine-form").addEventListener("submit", event => {
    event.preventDefault();
    void perform(async () => {
      const memory = Number(ram.value);
      if (memory < profiles[system.value].memory) {
        throw new Error(`Этому образу нужно от ${profiles[system.value].memory} МиБ памяти.`);
      }
      await boot(system.value, memory);
      settings.open = false;
    });
  });
  rootButton.addEventListener("click", () => {
    settings.open = false;
    showConsole(activePort === 0 ? 2 : 0, true);
  });
  saveButton.addEventListener("click", () => void perform(async () => {
    status.textContent = "Сохранение";
    await guest.stop();
    try {
      const displays = {};
      for (const [port, console] of consoles) {
        console.flush();
        await new Promise(resolve => console.term.write("", resolve));
        displays[port] = console.serializer.serialize();
      }
      const data = await packState(await guest.save_state());
      await saveSnapshot(running.id, {
        ...running, revision: 1, data, port: activePort, consoles: displays,
      });
      message.textContent = `Снимок ${profiles[running.id].label} сохранён в этом браузере.`;
    } finally {
      await guest.run();
      status.textContent = "Bash";
    }
  }));
  restoreButton.addEventListener("click", () => void perform(async () => {
    const snapshot = await loadSnapshot(system.value);
    if (!snapshot) throw new Error("Для выбранной системы пока нет снимка.");
    await boot(system.value, snapshot.memory, snapshot);
    ram.value = snapshot.memory;
    settings.open = false;
  }));

  function filePath(name) {
    if (!name || name === "." || name === ".." || /[/\\\u0000-\u001f]/.test(name)) {
      throw new Error("Укажите имя одного файла в ~/shared.");
    }
    return "/" + name;
  }

  function upload(files) {
    if (!ready) return;
    void perform(async () => {
      settings.open = true;
      const uploaded = [];
      for (const file of files) {
        const path = filePath(file.name);
        const existing = await guest.read_file(path).catch(() => undefined);
        if (existing) throw new Error(`Файл ${file.name} уже есть в ~/shared.`);
        await guest.create_file(path, new Uint8Array(await file.arrayBuffer()));
        uploaded.push(file.name);
      }
      message.textContent = `В ~/shared: ${uploaded.join(", ")}`;
    });
  }

  uploadInput.addEventListener("change", () => {
    upload(Array.from(uploadInput.files));
    uploadInput.value = "";
  });
  surface.addEventListener("dragover", event => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = ready && !busy ? "copy" : "none";
    surface.classList.toggle("is-dropping", ready && !busy);
  });
  surface.addEventListener("dragleave", event => {
    if (!surface.contains(event.relatedTarget)) surface.classList.remove("is-dropping");
  });
  surface.addEventListener("drop", event => {
    if (!event.dataTransfer.files.length) return;
    event.preventDefault();
    surface.classList.remove("is-dropping");
    upload(Array.from(event.dataTransfer.files));
  });
  document.querySelector("#download-form").addEventListener("submit", event => {
    event.preventDefault();
    void perform(async () => {
      const name = document.querySelector("#download-name").value;
      const bytes = await guest.read_file(filePath(name)).catch(() => undefined);
      if (!bytes) throw new Error(`Файл ${name} не найден в ~/shared.`);
      const url = URL.createObjectURL(new Blob([bytes]));
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  });

  keys.addEventListener("click", event => {
    const button = event.target.closest("button[data-key]");
    if (button && ready && !busy) {
      bytes(`serial${activePort}-input`, encoder.encode(keyData[button.dataset.key]));
      consoles.get(activePort).term.focus();
    }
  });
  settings.hidden = false;
  void perform(() => boot(system.value, Number(ram.value)));
}
