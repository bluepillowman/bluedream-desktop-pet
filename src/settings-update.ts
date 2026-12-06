export {};

const api = window.petSettings;
const action = document.querySelector<HTMLButtonElement>("#update-action")!;
const release = document.querySelector<HTMLButtonElement>("#update-release")!;
const version = document.querySelector<HTMLElement>("#update-version")!;
const feedback = document.querySelector<HTMLOutputElement>("#update-status")!;
const progress = document.querySelector<HTMLProgressElement>("#update-progress")!;

let current: UpdateState | undefined;

function paint(state: UpdateState) {
  current = state;
  version.textContent = "v" + state.version;
  action.disabled = ["checking", "downloading", "installing"].includes(state.status);
  action.textContent = {
    idle: "检查更新",
    checking: "检查中…",
    current: "检查更新",
    available: "下载更新",
    downloading: "下载中…",
    downloaded: "安装更新",
    installing: "正在打开…",
    unavailable: "重试",
  }[state.status];

  const percent = state.progress ?? 0;
  progress.hidden = state.status !== "downloading";
  progress.value = percent;
  const status = {
    idle: "",
    checking: "",
    current: "已是最新版本",
    available: `可更新至 v${state.latest}`,
    downloading: `${percent}%`,
    downloaded: `v${state.latest} 已下载并校验`,
    installing: "正在启动安装程序",
    unavailable: "",
  }[state.status];
  feedback.textContent = state.message ?? status;
  feedback.dataset.error = String(Boolean(state.message));
  feedback.hidden = !feedback.textContent;
}

function showError(error: unknown) {
  feedback.textContent = error instanceof Error
    ? error.message.replace(/^Error invoking remote method '[^']+': Error: /, "")
    : "更新操作失败";
  feedback.dataset.error = "true";
  feedback.hidden = false;
  action.disabled = false;
}

action.addEventListener("click", () => {
  if (!current) return;
  const next = current.status === "available" ? api.downloadUpdate
    : current.status === "downloaded" ? api.installUpdate : api.checkUpdate;
  action.disabled = true;
  void next().catch(showError);
});
release.addEventListener("click", () => void api.openRelease().catch(showError));

api.onUpdate(paint);
void api.getUpdate().then(paint).catch(showError);
