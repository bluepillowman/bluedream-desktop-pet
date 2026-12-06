const { clipboard, safeStorage } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { createInterface } = require("node:readline");
const { randomUUID } = require("node:crypto");
const { writeAtomic } = require("./pet-store.cjs");
const { createClipboardImages } = require("./clipboard-images.cjs");

const historyLimit = 10;

function content(entry) {
  if (entry?.kind === "text" && typeof entry.text === "string" &&
      entry.text.length > 0 && entry.text.length <= 262144) {
    return { kind: "text", text: entry.text };
  }
  if (entry?.kind === "files" && Array.isArray(entry.files) && entry.files.length <= 4096 &&
      entry.files.length > 0 && entry.files.every((file) =>
        typeof file === "string" && file.length <= 32767 && path.win32.isAbsolute(file) && !file.includes("\0"))) {
    return { kind: "files", files: entry.files, cut: entry.cut === true };
  }
  return null;
}

function sameContent(a, b) {
  if (a.kind !== b.kind) return false;
  if (a.kind === "text") return a.text === b.text;
  if (a.kind === "image") return a.hash === b.hash;
  return a.files.length === b.files.length && a.files.every((file, index) =>
    file.toLowerCase() === b.files[index].toLowerCase());
}

function createClipboardHistory(userData, executable, onChange) {
  const filename = path.join(userData, "clipboard-history.bin");
  const images = createClipboardImages(userData);
  let items = [];
  let child;
  let restarting;
  let terminated = false;
  const requests = new Map();
  let recording = Promise.resolve();

  if (safeStorage.isEncryptionAvailable()) {
    try {
      const existing = JSON.parse(safeStorage.decryptString(fs.readFileSync(filename)));
      items = existing.flatMap((entry) => {
        const value = entry?.kind === "image" ? images.stored(entry) : content(entry);
        return value && typeof entry.id === "string" && Number.isFinite(entry.time)
          ? [{ ...value, id: entry.id, time: entry.time }]
          : [];
      }).slice(0, historyLimit);
      images.dropUnreferenced(items, true);
    } catch (error) {
      if (error.code !== "ENOENT") console.warn("Could not read clipboard history");
    }
  }

  function record(message, captured) {
    const value = captured?.value ?? content(message);
    if (!value) return;
    const same = items.find((item) => sameContent(item, value));
    if (same && same === items[0] && same.cut === value.cut) return;
    if (captured) images.save(captured.value, captured.png);

    items = [{ ...value, id: same?.id ?? randomUUID(), time: Date.now() },
      ...items.filter((item) => item.id !== same?.id)].slice(0, historyLimit);
    let saved = false;
    if (safeStorage.isEncryptionAvailable()) {
      try {
        writeAtomic(filename, safeStorage.encryptString(JSON.stringify(items)));
        saved = true;
      } catch {
        console.warn("Could not save clipboard history");
      }
    }
    images.dropUnreferenced(items, saved);
    onChange(snapshot());
  }

  function snapshot() {
    return items;
  }

  function launch() {
    child = spawn(executable, [], { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
    child.stdin.on("error", () => {});
    child.on("error", () => {});
    const output = createInterface({ input: child.stdout });
    output.on("line", (line) => {
      let message;
      try { message = JSON.parse(line); } catch { return; }
      if (typeof message?.request === "string") {
        requests.get(message.request)?.(message.ok === true);
      } else {
        const capture = message?.kind === "image" ? images.capture(message.png).catch(() => null) : null;
        recording = recording.then(async () => {
          const image = await capture;
          if (!terminated) record(message, image);
        }).catch(() => console.warn("Could not record clipboard entry"));
      }
    });
    child.once("close", () => {
      child = undefined;
      for (const done of requests.values()) done(false);
      if (!terminated) restarting = setTimeout(launch, 2500);
    });
  }

  function getFiles(id) {
    const entry = items.find((item) => item.id === id);
    if (entry?.kind !== "files") throw Error("找不到文件记录");
    if (!entry.files.every((file) => fs.existsSync(file))) throw Error("记录中的文件已移动或删除");
    return entry.files;
  }

  function writeFiles(files) {
    if (!child?.stdin.writable) return Promise.resolve(false);
    const request = randomUUID();
    return new Promise((resolve) => {
      const timeout = setTimeout(() => done(false), 2200);
      function done(ok) {
        clearTimeout(timeout);
        requests.delete(request);
        resolve(ok);
      }
      requests.set(request, done);
      child.stdin.write(JSON.stringify({ request, files }) + "\n", "utf8", (error) => {
        if (error) done(false);
      });
    });
  }

  launch();
  return {
    snapshot, limit: historyLimit,
    preview(id) {
      const entry = items.find((item) => item.id === id);
      if (entry?.kind !== "image") throw Error("找不到图片记录");
      return images.preview(entry);
    },
    getDragFiles(id) {
      const entry = items.find((item) => item.id === id);
      return entry?.kind === "image" ? [images.fileForDrag(entry)] : getFiles(id);
    },
    async restore(id) {
      const entry = items.find((item) => item.id === id);
      if (!entry) throw Error("找不到剪贴板记录");
      if (entry.kind === "text") await clipboard.writeText(entry.text);
      else if (entry.kind === "image") await images.restore(entry);
      else if (!await writeFiles(getFiles(id))) throw Error("Windows 剪贴板暂时不可用");
    },
    dispose() {
      terminated = true;
      clearTimeout(restarting);
      child?.stdin.end();
      child?.kill();
      images.dispose();
    },
  };
}

module.exports = { createClipboardHistory };
