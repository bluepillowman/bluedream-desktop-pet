const { ClipboardItem, clipboard, nativeImage, safeStorage } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { writeAtomic } = require("./pet-store.cjs");

const maxBytes = 24 * 1024 * 1024;
const maxPixels = 40 * 1024 * 1024;
const digestPattern = /^[a-f0-9]{64}$/;
const pngSignature = "89504e470d0a1a0a";

function dimensions(width, height) {
  return Number.isSafeInteger(width) && Number.isSafeInteger(height) &&
    width > 0 && height > 0 && width <= 8192 && height <= 8192 && width * height <= maxPixels;
}

function pngSize(png) {
  if (png.length < 24 || png.length > maxBytes ||
      png.subarray(0, 8).toString("hex") !== pngSignature ||
      png.toString("ascii", 12, 16) !== "IHDR") return;
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  if (dimensions(width, height)) return { width, height };
}

function digest(png) {
  return createHash("sha256").update(png).digest("hex");
}

function createClipboardImages(userData) {
  const directory = path.join(userData, "clipboard-images");
  const memory = new Map();
  const thumbnails = new Map();
  const dragFiles = new Map();
  const previousDrag = path.join(userData, "clipboard-image-drag");
  const fileFor = (hash) => path.join(directory, hash + ".bin");

  function clearDragFiles() {
    try {
      for (const name of fs.readdirSync(previousDrag)) {
        if (/^BlueDream-[a-f0-9]{64}\.png$/.test(name)) fs.unlinkSync(path.join(previousDrag, name));
      }
    } catch (error) {
      if (error.code !== "ENOENT") console.warn("Could not clear temporary clipboard images");
    }
    dragFiles.clear();
  }

  // These unencrypted copies exist only for the native file drag operation.
  clearDragFiles();

  function stored(entry) {
    if (!digestPattern.test(entry?.hash ?? "") || !dimensions(entry.width, entry.height) ||
        !Number.isSafeInteger(entry.bytes) || entry.bytes <= 0 || entry.bytes > maxBytes) return null;
    if (!safeStorage.isEncryptionAvailable() || !fs.existsSync(fileFor(entry.hash))) return null;
    return { kind: "image", hash: entry.hash, width: entry.width, height: entry.height, bytes: entry.bytes };
  }

  function normalize(original) {
    if (!pngSize(original)) return null;
    const image = nativeImage.createFromBuffer(original);
    if (image.isEmpty()) return null;
    const png = image.toPNG();
    const size = pngSize(png);
    return size && { value: { kind: "image", hash: digest(png), ...size, bytes: png.length }, png };
  }

  async function capture(base64) {
    if (typeof base64 === "string" && base64.length <= Math.ceil(maxBytes / 3) * 4) {
      const captured = normalize(Buffer.from(base64, "base64"));
      if (captured) return captured;
    }
    for (const item of await clipboard.read()) {
      if (!item.types.includes("image/png")) continue;
      const blob = await item.getType("image/png");
      if (blob.size <= maxBytes) return normalize(Buffer.from(await blob.arrayBuffer()));
    }
    return null;
  }

  function save(entry, png) {
    if (!safeStorage.isEncryptionAvailable()) {
      memory.set(entry.hash, png);
      return;
    }
    const filename = fileFor(entry.hash);
    if (fs.existsSync(filename)) return;
    fs.mkdirSync(directory, { recursive: true });
    writeAtomic(filename, safeStorage.encryptString(png.toString("base64")));
  }

  function read(entry) {
    const png = memory.get(entry.hash) ??
      Buffer.from(safeStorage.decryptString(fs.readFileSync(fileFor(entry.hash))), "base64");
    if (png.length !== entry.bytes || digest(png) !== entry.hash || !pngSize(png)) {
      throw Error("剪贴板图片已损坏");
    }
    return png;
  }

  function native(entry) {
    const image = nativeImage.createFromBuffer(read(entry));
    if (image.isEmpty()) throw Error("无法打开剪贴板图片");
    return image;
  }

  function dropUnreferenced(items, saved) {
    const keep = new Set(items.filter((item) => item.kind === "image").map((item) => item.hash));
    for (const cache of [memory, thumbnails]) {
      for (const hash of cache.keys()) if (!keep.has(hash)) cache.delete(hash);
    }
    if (!saved) return;
    try {
      for (const name of fs.readdirSync(directory)) {
        if (name.endsWith(".bin") && digestPattern.test(name.slice(0, -4)) && !keep.has(name.slice(0, -4))) {
          fs.unlinkSync(path.join(directory, name));
        }
      }
    } catch (error) {
      if (error.code !== "ENOENT") console.warn("Could not remove expired clipboard images");
    }
  }

  return {
    capture, save, stored, dropUnreferenced,
    preview(entry) {
      if (thumbnails.has(entry.hash)) return thumbnails.get(entry.hash);
      const image = native(entry);
      const scale = Math.min(1, 320 / entry.width, 144 / entry.height);
      const thumbnail = scale < 1 ? image.resize({
        width: Math.max(1, Math.round(entry.width * scale)),
        height: Math.max(1, Math.round(entry.height * scale)),
        quality: "good",
      }) : image;
      const url = thumbnail.toDataURL();
      thumbnails.set(entry.hash, url);
      return url;
    },
    restore(entry) {
      return clipboard.write([new ClipboardItem({ "image/png": new Blob([read(entry)], { type: "image/png" }) })]);
    },
    fileForDrag(entry) {
      const existing = dragFiles.get(entry.hash);
      if (existing) return existing;
      const filename = path.join(previousDrag, "BlueDream-" + entry.hash + ".png");
      fs.mkdirSync(previousDrag, { recursive: true });
      writeAtomic(filename, read(entry));
      dragFiles.set(entry.hash, filename);
      return filename;
    },
    dispose() { clearDragFiles(); },
  };
}

module.exports = { createClipboardImages };
