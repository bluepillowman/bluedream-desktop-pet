const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");
const { execFile, spawn } = require("node:child_process");
const { promisify } = require("node:util");
const { createHash, randomUUID } = require("node:crypto");
const { Transform } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const { app, net, shell } = require("electron");

const runFile = promisify(execFile);
const versionPattern = /^v?(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
const digestPattern = /^sha256:([a-f0-9]{64})$/i;
const maxInstaller = 512 * 1024 * 1024;
const githubDownloadOrigins = new Set([
  "https://github.com",
  "https://release-assets.githubusercontent.com",
  "https://objects.githubusercontent.com",
]);
const ghEnv = { ...process.env, GH_PROMPT_DISABLED: "1", GH_NO_UPDATE_NOTIFIER: "1" };

function githubCli() {
  return [process.env.ProgramW6432, process.env.ProgramFiles, process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "Programs")]
    .filter(Boolean)
    .map((root) => path.join(root, "GitHub CLI", "gh.exe"))
    .find((filename) => fs.existsSync(filename));
}

function newer(remote, local) {
  const versions = [remote, local].map((version) => versionPattern.exec(version)?.slice(1).map(Number));
  if (versions.some((version) => !version)) return false;
  const [a, b] = versions;
  for (let part = 0; part < a.length; part++) {
    if (a[part] !== b[part]) return a[part] > b[part];
  }
  return false;
}

function installerAsset(release, version, projectUrl) {
  const match = versionPattern.exec(release?.tag_name ?? "");
  if (!match || release.draft || release.prerelease) throw Error("GitHub 发布版本无效");
  const latest = match.slice(1).join(".");
  if (!newer(latest, version)) return null;

  const name = "BlueDream-Pet-Setup-" + latest + "-x64.exe";
  const url = projectUrl + "/releases/download/" + release.tag_name + "/" + name;
  const asset = release.assets?.find((item) => item.name === name && item.state === "uploaded");
  const digest = digestPattern.exec(asset?.digest ?? "")?.[1].toLowerCase();
  if (!asset || !digest || !Number.isSafeInteger(asset.id) || asset.id <= 0 ||
      !Number.isSafeInteger(asset.size) || asset.size < 2 || asset.size > maxInstaller ||
      asset.browser_download_url !== url) {
    throw Error("新版发布缺少可校验的 Windows x64 安装包");
  }
  return { version: latest, id: asset.id, name, size: asset.size, digest, url };
}

async function verifyFile(filename, asset) {
  try {
    if ((await fsp.stat(filename)).size !== asset.size) return false;
    const hash = createHash("sha256");
    for await (const chunk of fs.createReadStream(filename)) hash.update(chunk);
    return hash.digest("hex") === asset.digest;
  } catch {
    return false;
  }
}

function installerResponse(request, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const fail = () => reject(Error("无法下载 GitHub 安装包，请重试或打开发布页"));
    const timeout = () => reject(Error("下载 GitHub 安装包超时"));
    signal.addEventListener("abort", timeout, { once: true });
    request.once("close", () => signal.removeEventListener("abort", timeout));
    request.on("error", fail);
    // Electron's fetch response does not expose the final URL reliably.
    request.on("redirect", (_status, _method, target) => {
      const url = URL.parse(target);
      if (url && githubDownloadOrigins.has(url.origin) && !url.username && !url.password) {
        request.followRedirect();
      } else {
        fail();
      }
    });
    request.once("response", (response) => {
      if (response.statusCode === 200) resolve(response);
      else fail();
    });
    request.end();
  });
}

function createUpdater(projectUrl, onUpdate) {
  const version = app.getVersion();
  const slug = projectUrl && new URL(projectUrl).pathname.slice(1);
  const directory = path.join(app.getPath("userData"), "updates");
  let state = { version, status: "idle" };
  let operation;
  let selected;

  function publish(status, details = {}) {
    state = { version, status, ...details };
    onUpdate(state);
  }

  function run(action) {
    if (operation) return operation;
    operation = Promise.resolve().then(action).finally(() => { operation = undefined; });
    return operation;
  }

  async function loadRelease() {
    const endpoint = "/repos/" + slug + "/releases/latest";
    try {
      const response = await net.fetch("https://api.github.com" + endpoint, {
        headers: { Accept: "application/vnd.github+json" },
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(6000),
      });
      if (response.ok) return { release: await response.json() };
    } catch {
      // Try an existing GitHub CLI session on devices with private repository access.
    }
    const gh = githubCli();
    if (!gh) throw Error("无法读取发布。可打开发布页，或使用已登录的 GitHub CLI。");
    try {
      const { stdout } = await runFile(gh, ["api", "--hostname", "github.com", endpoint], {
        env: ghEnv, windowsHide: true, timeout: 10000, maxBuffer: 1024 * 1024,
      });
      return { release: JSON.parse(stdout), gh };
    } catch {
      throw Error("GitHub CLI 无法访问发布。可打开发布页。");
    }
  }

  function check() {
    return run(async () => {
      publish("checking");
      selected = undefined;
      try {
        if (!slug || process.platform !== "win32" || process.arch !== "x64") {
          throw Error("此版本不支持 Windows x64 更新");
        }
        const { release, gh } = await loadRelease();
        const asset = installerAsset(release, version, projectUrl);
        if (!asset) {
          publish("current");
          return;
        }
        selected = { ...asset, gh, filename: path.join(directory, asset.name) };
        publish(await verifyFile(selected.filename, selected) ? "downloaded" : "available", { latest: asset.version });
      } catch (error) {
        publish("unavailable", { message: error.message });
      }
    });
  }

  async function downloadAsset(asset, temp) {
    const signal = AbortSignal.timeout(10 * 60 * 1000);
    const hash = createHash("sha256");
    let received = 0;
    let previous = -1;
    const progress = new Transform({
      transform(chunk, _encoding, done) {
        received += chunk.length;
        if (received > asset.size) return done(Error("下载长度与发布记录不符"));
        hash.update(chunk);
        const percent = Math.min(99, Math.floor(received * 100 / asset.size));
        if (percent !== previous) {
          previous = percent;
          publish("downloading", { latest: asset.version, progress: percent });
        }
        done(null, chunk);
      },
    });

    let child;
    let request;
    try {
      let source;
      let completed;
      if (asset.gh) {
        child = spawn(asset.gh, ["api", "--hostname", "github.com",
          "/repos/" + slug + "/releases/assets/" + asset.id, "-H", "Accept: application/octet-stream"], {
          env: ghEnv, windowsHide: true, stdio: ["ignore", "pipe", "ignore"],
        });
        completed = new Promise((resolve, reject) => {
          child.once("error", reject);
          child.once("close", (code) => code === 0 ? resolve() : reject(Error("GitHub CLI 下载失败")));
        });
        source = child.stdout;
      } else {
        request = net.request({ url: asset.url, redirect: "manual", credentials: "omit" });
        source = await installerResponse(request, signal);
      }
      await Promise.all([
        pipeline(source, progress, fs.createWriteStream(temp, { flags: "wx" }), { signal }), completed,
      ]);
      if (received !== asset.size || hash.digest("hex") !== asset.digest) {
        throw Error("安装包 SHA-256 校验失败");
      }
    } finally {
      request?.abort();
      if (child?.exitCode === null) child.kill();
    }
  }

  function download() {
    return run(async () => {
      const asset = selected;
      if (!asset || state.status !== "available") return;
      publish("downloading", { latest: asset.version, progress: 0 });
      const temp = asset.filename + "." + randomUUID() + ".part";
      try {
        await fsp.mkdir(directory, { recursive: true });
        await downloadAsset(asset, temp);
        await fsp.rename(temp, asset.filename);
        publish("downloaded", { latest: asset.version });
      } catch (error) {
        publish("available", { latest: asset.version, message: error.message });
      } finally {
        try { await fsp.unlink(temp); } catch {}
      }
    });
  }

  function install() {
    return run(async () => {
      const asset = selected;
      if (!asset || state.status !== "downloaded") return;
      publish("installing", { latest: asset.version });
      if (!await verifyFile(asset.filename, asset)) {
        publish("available", { latest: asset.version, message: "安装包校验失败，请重新下载" });
        return;
      }
      if (!app.isPackaged) {
        publish("downloaded", { latest: asset.version, message: "请从正式安装版启动安装程序" });
        return;
      }
      try {
        await new Promise((resolve, reject) => {
          const child = spawn(asset.filename, [], { detached: true, stdio: "ignore" });
          child.once("spawn", () => { child.unref(); resolve(); });
          child.once("error", reject);
        });
        app.quit();
      } catch {
        publish("downloaded", { latest: asset.version, message: "Windows 无法运行此安装包" });
      }
    });
  }

  return {
    current: () => state, check, download, install,
    openRelease: () => projectUrl && shell.openExternal(projectUrl + "/releases/latest"),
  };
}

module.exports = { createUpdater };
