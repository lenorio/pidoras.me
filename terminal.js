"use strict";

const directory = document.querySelector("#directory");
const links = new Map(Array.from(directory.querySelectorAll("a"), link => [link.dataset.alias, link]));
const form = document.querySelector("#prompt");
const input = document.querySelector("#command");
const label = document.querySelector("#prompt-label");
const output = document.querySelector("#output");
const screen = document.querySelector("#screen");
const welcome = document.querySelector("#welcome");
const shortcuts = document.querySelector("#shortcuts");
const home = "/home/guest";
const folders = new Map([
  [home, ["about.txt", "links/", "projects/"]],
  [home + "/links", [...links.keys()]],
  [home + "/projects", ["github", "fakecrime"]],
]);
const history = [];
let cwd = home;
let cursor = 0;
let draft = "";

function promptText() {
  return "guest@pidoras.me:" + cwd.replace(home, "~") + "$";
}

function resolve(path) {
  const absolute = path === "~" || path.startsWith("~/") ? home + path.slice(1) : path;
  const parts = [];
  for (const part of (absolute.startsWith("/") ? absolute : cwd + "/" + absolute).split("/")) {
    if (part === "..") parts.pop();
    else if (part && part !== ".") parts.push(part);
  }
  return "/" + parts.join("/");
}

function paragraph(parent, value) {
  const line = document.createElement("p");
  line.textContent = value;
  parent.append(line);
}

function showLinks(parent, aliases) {
  const list = document.createElement("ul");
  list.className = "link-group";
  for (const alias of aliases) {
    const item = document.createElement("li");
    item.append(links.get(alias).cloneNode(true));
    list.append(item);
  }
  parent.append(list);
}

function fetchCard(parent, fast) {
  const panel = document.createElement("div");
  panel.className = "fetch";
  const art = document.createElement("pre");
  art.setAttribute("aria-hidden", "true");
  art.textContent = fast
    ? "   /\\\n  /  \\\n /_/\\_\\\n   ||"
    : "   .--.\n  |o_o |\n  |:_/ |\n //   \\\\\n(|     |)\n/'\\_   _/`\\\n\\___)=(___/";
  const details = document.createElement("div");
  const title = document.createElement("strong");
  title.textContent = "guest@pidoras.me";
  details.append(title);
  paragraph(details, fast
    ? "Хостинг  GitHub Pages\nСессия   Браузер\nПрофиль  Lenorio"
    : "Хостинг  GitHub Pages\nShell    JavaScript\nАвтор    Lenorio\nСсылки   " + links.size);
  panel.append(art, details);
  parent.append(panel);
}

const commands = {
  help: result => paragraph(result,
    "whoami         О Lenorio\n" +
    "links          Все ссылки\n" +
    "projects       Проекты и код\n" +
    "ls [путь]      Содержимое папки\n" +
    "cd [путь]      Перейти в папку\n" +
    "cat <файл>     Прочитать файл\n" +
    "pwd            Текущий путь\n" +
    "clear          Очистить экран\n\n" +
    "Можно ввести имя ссылки как команду.\n↑ ↓ — история. Tab — автодополнение."),
  whoami: result => paragraph(result, "Lenorio · Фулстек-разработчик\nПишу код и занимаюсь дизайном."),
  links: result => showLinks(result, links.keys()),
  projects: result => showLinks(result, folders.get(home + "/projects")),
  pwd: result => paragraph(result, cwd),
  ls: (result, arg) => {
    const files = folders.get(resolve(arg || "."));
    paragraph(result, files ? files.join("  ") : "ls: путь не найден: " + arg);
  },
  cd: (result, arg) => {
    const path = resolve(arg || "~");
    if (folders.has(path)) cwd = path;
    else paragraph(result, "cd: папка не найдена: " + arg);
  },
  cat: (result, arg) => {
    if (!arg) {
      paragraph(result, "Использование: cat <файл>");
      return;
    }
    const path = resolve(arg);
    if (path === home + "/about.txt") {
      commands.whoami(result);
      return;
    }
    const slash = path.lastIndexOf("/");
    const alias = path.slice(slash + 1);
    const files = folders.get(path.slice(0, slash));
    if (files?.includes(alias) && links.has(alias)) showLinks(result, [alias]);
    else paragraph(result, "cat: файл не найден: " + arg);
  },
  neofetch: result => fetchCard(result, false),
  fastfetch: result => fetchCard(result, true),
  sudo: result => paragraph(result, "guest не входит в sudoers. Зато в links пускают всех."),
};

function clear() {
  output.replaceChildren();
  welcome.hidden = true;
}

function run(value) {
  const line = value.trim();
  if (!line) return;
  history.push(line);
  if (history.length > 100) history.shift();
  cursor = history.length;
  draft = "";
  input.value = "";

  const [name, ...args] = line.split(/\s+/);
  const command = name.toLowerCase();
  if (command === "clear") {
    clear();
    return;
  }

  const entry = document.createElement("div");
  entry.className = "entry";
  const echo = document.createElement("p");
  echo.className = "command-line";
  echo.textContent = promptText() + " ";
  const echoCommand = document.createElement("span");
  echoCommand.textContent = line;
  echo.append(echoCommand);
  const result = document.createElement("div");
  result.className = "response";

  if (Object.hasOwn(commands, command)) commands[command](result, args.join(" "));
  else if (links.has(command)) showLinks(result, [command]);
  else paragraph(result, name + ": команда не найдена. Введи help.");

  entry.append(echo, result);
  output.append(entry);
  label.textContent = promptText();
  screen.scrollTop = screen.scrollHeight;
}

form.addEventListener("submit", event => {
  event.preventDefault();
  run(input.value);
  input.focus();
});

shortcuts.addEventListener("click", event => {
  const button = event.target.closest("button[data-command]");
  if (!button) return;
  run(button.dataset.command);
  if (window.matchMedia("(pointer: fine)").matches) input.focus();
});

input.addEventListener("keydown", event => {
  if (event.isComposing || event.shiftKey || event.altKey || event.metaKey) return;
  if (event.ctrlKey) {
    if (event.key.toLowerCase() === "l") {
      event.preventDefault();
      clear();
    }
    return;
  }
  if (event.key === "ArrowUp" || event.key === "ArrowDown") {
    if (!history.length) return;
    event.preventDefault();
    if (cursor === history.length) draft = input.value;
    cursor = Math.max(0, Math.min(history.length, cursor + (event.key === "ArrowUp" ? -1 : 1)));
    input.value = history[cursor] ?? draft;
    input.setSelectionRange(input.value.length, input.value.length);
  }
  if (event.key === "Tab") {
    const value = input.value;
    const names = [...Object.keys(commands), "clear", ...links.keys()];
    const matches = names.filter(name => name.startsWith(value.toLowerCase()));
    if (value && matches.length === 1 && matches[0] !== value) {
      event.preventDefault();
      input.value = matches[0];
    }
  }
});

directory.hidden = true;
form.hidden = false;
shortcuts.hidden = false;
