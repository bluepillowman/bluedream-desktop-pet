const fs = require("node:fs");
const path = require("node:path");
const { createHash, randomUUID } = require("node:crypto");
const { nativeImage, net } = require("electron");
const fallbackCatalog = require("./catalog.json");

const channel = new URL("https://bluedream.pro/pets/catalog.json");
const fallbackBase = new URL("https://raw.githubusercontent.com/bluepillowman/bluepillowman.github.io/42010390bd92c202db049f1bfc7636447ddff624/public/pets/");
const layouts = { humanoid: [352, 32], hover: [96, 24], dual: [352, 64] };
const fallbackPets = new Map(fallbackCatalog.pets.map((pet) => [pet.id, pet]));
const hashPattern = /^[a-f0-9]{64}$/;
const maxPets = 32;

function validPet(pet) {
  return pet && /^[a-z][a-z0-9-]{0,23}$/.test(pet.id) && !["all", "off", "emotes"].includes(pet.id) &&
    typeof pet.name === "string" && pet.name.trim() && pet.name.length <= 24 &&
    Object.hasOwn(layouts, pet.layout) &&
    (!fallbackPets.has(pet.id) || pet.layout === fallbackPets.get(pet.id).layout) &&
    Number.isSafeInteger(pet.version) && pet.version >= 1 &&
    typeof pet.sha256 === "string" && hashPattern.test(pet.sha256);
}

function validFile(file) {
  return typeof file === "string" && /^[a-zA-Z0-9_-]+\.png$/.test(file);
}

function writeAtomic(filename, contents) {
  const pending = filename + "." + randomUUID() + ".tmp";
  fs.writeFileSync(pending, contents, { flag: "wx" });
  try {
    fs.renameSync(pending, filename);
  } finally {
    if (fs.existsSync(pending)) fs.unlinkSync(pending);
  }
}

async function readLimited(url, maximum) {
  const answer = await net.fetch(url, { redirect: "error", signal: AbortSignal.timeout(8000) });
  if (!answer.ok || !answer.body) throw Error("渠道暂时无法访问");
  const reader = answer.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maximum) throw Error("渠道文件超出大小限制");
      chunks.push(value);
    }
    return Buffer.concat(chunks, size);
  } finally {
    await reader.cancel().catch(() => {});
  }
}

async function loadSprite(pet, remote) {
  const url = new URL(pet.file, remote ? channel : fallbackBase);
  const data = await readLimited(url, 2 * 1024 * 1024);
  if (createHash("sha256").update(data).digest("hex") !== pet.sha256) throw Error("角色素材校验失败");

  // Check the PNG header and dimensions before asking Chromium to decode it.
  const [width, height] = layouts[pet.layout];
  if (data.length < 24 || data.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
      data.readUInt32BE(16) !== width || data.readUInt32BE(20) !== height) {
    throw Error("角色图片版式不正确");
  }
  const image = nativeImage.createFromBuffer(data);
  if (image.isEmpty()) throw Error("角色图片版式不正确");
  return { data, image };
}

function bundledPreview(id) {
  return fs.promises.readFile(path.join(__dirname, "renderer", "pet-previews", id + ".png"));
}

function createPetStore(userData) {
  const directory = path.join(userData, "pets");
  const statePath = path.join(userData, "pet-settings.json");
  fs.mkdirSync(directory, { recursive: true });

  function assetPath(sha256) {
    return path.join(directory, sha256 + ".png");
  }

  let disabled = new Set();
  let naviInitialized = false;
  let installed = new Map();
  try {
    const saved = JSON.parse(fs.readFileSync(statePath, "utf8"));
    if (Array.isArray(saved.disabled)) disabled = new Set(saved.disabled.filter((id) => typeof id === "string"));
    naviInitialized = saved.naviInitialized === true ||
      (Array.isArray(saved.removed) && saved.removed.includes("navi"));
    if (Array.isArray(saved.installed)) {
      const usable = saved.installed.filter((pet) => validPet(pet) && fs.existsSync(assetPath(pet.sha256)));
      installed = new Map(usable.slice(0, maxPets).map((pet) => [pet.id, pet]));
      if (installed.has("navi")) naviInitialized = true;
    }
  } catch (error) {
    if (error.code !== "ENOENT") console.warn("Could not read pet settings:", error.message);
  }

  let published = new Map();
  let channelState = "bundled";
  let refreshRequest;
  const downloading = new Map();
  const previewRequests = new Map();

  function save(nextDisabled, nextInstalled, nextNaviInitialized = naviInitialized) {
    writeAtomic(statePath, JSON.stringify({
      disabled: [...nextDisabled], installed: [...nextInstalled.values()], naviInitialized: nextNaviInitialized,
    }));
    disabled = nextDisabled;
    installed = nextInstalled;
    naviInitialized = nextNaviInitialized;
  }

  function roster() {
    return [...installed.values()].map(({ id, name, layout, sha256 }) => ({
      id, name, layout, enabled: !disabled.has(id),
      sprite: "/downloaded/" + sha256 + ".png",
    }));
  }

  function usedBy(hash, entries) {
    return [...entries.values()].some((item) => item.sha256 === hash);
  }

  function catalog() {
    const choices = new Map([...fallbackPets, ...published]);
    return {
      channelState,
      pets: [...choices.values()].map(({ id, name, layout, version, sha256 }) => {
        const current = installed.get(id);
        return {
          id, name, layout, version,
          preview: current ? "/downloaded/" + current.sha256 + ".png"
            : "/previews/" + id + "/" + sha256 + ".png",
          downloaded: Boolean(current),
          available: !current || version > current.version ||
            (version === current.version && sha256 !== current.sha256),
        };
      }),
    };
  }

  function refresh() {
    if (!refreshRequest) {
      refreshRequest = (async () => {
        try {
          const manifest = JSON.parse((await readLimited(channel, 64 * 1024)).toString("utf8"));
          if (manifest.schema !== 1 || !Array.isArray(manifest.pets) || manifest.pets.length > maxPets ||
              !manifest.pets.every((pet) => validPet(pet) && validFile(pet.file)) ||
              new Set(manifest.pets.map((pet) => pet.id)).size !== manifest.pets.length) {
            throw Error("渠道目录格式不正确");
          }
          published = new Map(manifest.pets.map((pet) => [pet.id, pet]));
          previewRequests.clear();
          channelState = "live";
        } catch {
          channelState = published.size ? "cached" : "bundled";
        }
        return catalog();
      })().finally(() => { refreshRequest = undefined; });
    }
    return refreshRequest;
  }

  async function preview(id, sha256) {
    const bundled = fallbackPets.get(id);
    const pet = published.get(id) ?? bundled;
    if (!pet || pet.sha256 !== sha256) return null;
    if (bundled?.sha256 === sha256) return bundledPreview(id);

    const key = id + "/" + sha256;
    let request = previewRequests.get(key);
    if (!request) {
      request = loadSprite(pet, true).then(({ image }) => {
        const size = pet.layout === "hover" ? 24 : 32;
        return image.crop({ x: 0, y: 0, width: size, height: size }).toPNG();
      }).catch(() => {
        if (previewRequests.get(key) === request) previewRequests.delete(key);
        return bundled ? bundledPreview(id) : null;
      });
      previewRequests.set(key, request);
    }
    return request;
  }

  function download(id) {
    if (downloading.has(id)) return downloading.get(id);
    const task = (async () => {
      const remote = published.get(id);
      const pet = remote ?? fallbackPets.get(id);
      if (!pet) throw Error("目录中找不到该角色");
      const current = installed.get(id);
      if (current && current.version > pet.version) throw Error("已安装的版本更新");

      const { data } = await loadSprite(pet, Boolean(remote));

      const next = new Map(installed);
      if (!next.has(id) && next.size >= maxPets) {
        throw Error("已达到可安装角色数上限");
      }
      const { name, layout, version, sha256 } = pet;
      const destination = assetPath(sha256);
      if (!fs.existsSync(destination)) writeAtomic(destination, data);
      next.set(id, { id, name, layout, version, sha256 });
      save(disabled, next, naviInitialized || id === "navi");
      if (current && !usedBy(current.sha256, next)) {
        try {
          fs.unlinkSync(assetPath(current.sha256));
        } catch (error) {
          if (error.code !== "ENOENT") console.warn("Could not remove previous pet sprite:", error.code);
        }
      }
      return roster();
    })().finally(() => downloading.delete(id));
    downloading.set(id, task);
    return task;
  }

  return {
    channel: channel.href,
    roster, catalog, refresh, download, preview,
    async ensureDefault() {
      if (naviInitialized) return null;
      await refresh();
      if (naviInitialized) return null;
      return download("navi");
    },
    setEnabled(id, value) {
      if (!roster().some((pet) => pet.id === id)) throw Error("找不到该角色");
      const next = new Set(disabled);
      if (value) next.delete(id);
      else next.add(id);
      save(next, installed);
      return roster();
    },
    remove(id) {
      if (downloading.has(id)) throw Error("请等下载完成");
      const pet = installed.get(id);
      if (!pet) return roster();

      const nextInstalled = new Map(installed);
      nextInstalled.delete(id);
      const nextDisabled = new Set(disabled);
      nextDisabled.delete(id);
      const filename = assetPath(pet.sha256);
      let backup;
      if (!usedBy(pet.sha256, nextInstalled)) {
        try {
          backup = fs.readFileSync(filename);
          fs.unlinkSync(filename);
        } catch (error) {
          if (error.code !== "ENOENT") throw Error("无法删除角色本地文件", { cause: error });
        }
      }
      try {
        save(nextDisabled, nextInstalled, naviInitialized || id === "navi");
      } catch (error) {
        if (backup) writeAtomic(filename, backup);
        throw error;
      }
      return roster();
    },
    resolveAsset(sha256) {
      if (!hashPattern.test(sha256) || ![...installed.values()].some((pet) => pet.sha256 === sha256)) return null;
      return assetPath(sha256);
    },
  };
}

module.exports = { createPetStore, writeAtomic };
