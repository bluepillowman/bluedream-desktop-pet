import "./liquid-glass";
import { BlogOraclePet } from "./oracle-pet";

customElements.define("blog-oracle-pet", BlogOraclePet);

const pet = document.querySelector<BlogOraclePet>("blog-oracle-pet")!;
const modeButton = document.querySelector<HTMLButtonElement>("#pet-mode")!;
const modeLabel = document.querySelector<HTMLElement>("#pet-mode-label")!;
const playbackButton = document.querySelector<HTMLButtonElement>("#pet-playback")!;
const settingsButton = document.querySelector<HTMLButtonElement>("#pet-settings")!;
const lyricsButton = document.querySelector<HTMLButtonElement>("#pet-lyrics")!;
const desktop = window.petDesktop;
const lyricsKey = "bluedream-desktop-lyrics";

let lyricsOn = localStorage.getItem(lyricsKey) === "1";
let media: NetEaseSnapshot | undefined;
let playbackPending = false;
let roster: PetRosterItem[] = [];
let previousRegions = "";
let regionsFrame = 0;
let activePointer: number | null = null;

function syncControls() {
  const mode = pet.dataset.mode ?? "all";
  modeLabel.textContent = roster.find((pet) => pet.id === mode)?.name ?? mode.toUpperCase();
  modeButton.dataset.resting = String(mode === "off");
  lyricsButton.hidden = !media?.running;
  playbackButton.hidden = !media?.running;
  playbackButton.disabled = !media?.canToggle || playbackPending;
  playbackButton.dataset.playing = String(media?.playing === true);
  const playbackLabel = media?.playing ? "暂停网易云音乐" : "播放网易云音乐";
  playbackButton.setAttribute("aria-label", playbackLabel);
  playbackButton.title = media?.canToggle ? playbackLabel : "网易云系统媒体控件不可用";
  lyricsButton.setAttribute("aria-pressed", String(lyricsOn));
  lyricsButton.title = lyricsOn && media?.hidden && media.playing && !media.lyricsReady
    ? "正在同步网易云播放进度"
    : "网易云收进托盘后，在桌宠旁显示歌词";

  const show = lyricsOn && mode !== "off" && media?.hidden && media.playing;
  pet.setLyrics(show ? media?.lyricLine ?? "" : "", show ? media?.translation ?? "" : "");
}

function publishRegions() {
  regionsFrame = 0;
  const targets = document.querySelectorAll<HTMLElement>(
    ".oracle-actor:not([hidden]), [data-pet-controls]",
  );
  const regions = Array.from(targets, (target) => {
    const { left, top, right, bottom } = target.getBoundingClientRect();
    return [Math.ceil(left), Math.ceil(top), Math.floor(right), Math.floor(bottom)];
  });
  const signature = JSON.stringify(regions);
  if (signature !== previousRegions) {
    previousRegions = signature;
    desktop.updateRegions(regions);
  }
}

function queueRegions() {
  if (!regionsFrame) regionsFrame = requestAnimationFrame(publishRegions);
}

function releasePointer(event?: PointerEvent) {
  if (activePointer === null || (event && event.pointerId !== activePointer)) return;
  activePointer = null;
  desktop.setPointerCaptured(false);
}

modeButton.addEventListener("click", () => pet.cycleMode());
settingsButton.addEventListener("click", () => desktop.openPanel("settings"));
playbackButton.addEventListener("click", async () => {
  playbackPending = true;
  syncControls();
  try {
    if (!await desktop.togglePlayback()) playbackButton.title = "网易云当前无法响应";
  } catch {
    playbackButton.title = "网易云当前无法响应";
  } finally {
    playbackPending = false;
    playbackButton.disabled = !media?.canToggle;
  }
});
lyricsButton.addEventListener("click", () => {
  lyricsOn = !lyricsOn;
  localStorage.setItem(lyricsKey, lyricsOn ? "1" : "0");
  desktop.setLyricsEnabled(lyricsOn);
  syncControls();
});

window.addEventListener("contextmenu", (event) => {
  if (!(event.target instanceof Element) ||
      !event.target.closest(".oracle-actor, [data-pet-controls]")) return;
  event.preventDefault();
  if (event.target.closest(".oracle-actor")) desktop.openPanel("clipboard");
  else desktop.openMenu();
});

window.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || activePointer !== null ||
      !(event.target instanceof Element) || !event.target.closest(".oracle-actor")) return;
  activePointer = event.pointerId;
  desktop.setPointerCaptured(true);
});
window.addEventListener("pointerup", releasePointer);
window.addEventListener("pointercancel", releasePointer);
window.addEventListener("lostpointercapture", releasePointer);
window.addEventListener("blur", () => releasePointer());
window.addEventListener("resize", queueRegions);

new MutationObserver((changes) => {
  if (changes.some((change) => change.attributeName === "data-mode")) syncControls();
  queueRegions();
}).observe(document.body, {
  subtree: true,
  childList: true,
  attributes: true,
  attributeFilter: ["style", "hidden", "data-mode"],
});

desktop.onCommand((action, value) => {
  if (action === "mode" && value) pet.setMode(value);
  if (action === "perform") window.dispatchEvent(new Event("bluedream:perform"));
});

desktop.onMedia((snapshot) => {
  media = snapshot;
  pet.setMusic(snapshot.playing);
  syncControls();
});

function updateRoster(items: PetRosterItem[]) {
  releasePointer();
  roster = items;
  pet.setRoster(items);
  pet.hidden = false;
  syncControls();
}

desktop.onRoster(updateRoster);
void desktop.getRoster().then(updateRoster);
desktop.setLyricsEnabled(lyricsOn);
syncControls();
queueRegions();
