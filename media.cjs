const { spawn } = require("node:child_process");
const { createInterface } = require("node:readline");
const { randomUUID } = require("node:crypto");

const noPlayer = { running: false, hidden: false, connected: false, playing: false, canToggle: false, title: "" };
const noLyrics = { title: "", artist: "", playing: false, ready: false, line: "", translation: "" };

function normalizeTitle(value = "") {
  return value.normalize("NFKC").replace(/[\u200b\ufeff]/gu, "").replace(/\s+/gu, " ").trim().toLowerCase();
}

function createReader(executable, onData, onClose) {
  const child = spawn(executable, [], { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
  const lines = createInterface({ input: child.stdout });
  lines.on("line", (line) => {
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      return;
    }
    onData(message);
  });
  child.stdin.on("error", () => {});
  child.on("error", () => {});
  child.once("close", onClose);
  return {
    write(command) {
      if (!child.stdin.writable) return false;
      child.stdin.write(command + "\n");
      return true;
    },
    dispose() {
      lines.close();
      child.stdin.end();
      child.kill();
    },
  };
}

function watchMedia(mediaExecutable, lyricsExecutable, onSnapshot) {
  let mediaReader;
  let lyricsReader;
  let mediaRestart;
  let lyricsRestart;
  let stopped = false;
  let lyricsEnabled = false;
  let player = noPlayer;
  let lyrics = noLyrics;
  const toggles = new Map();

  function emit() {
    const playerTitle = normalizeTitle(player.title);
    const lyricTitle = normalizeTitle(lyrics.title);
    const windowTitle = lyrics.artist ? normalizeTitle(lyrics.title + " - " + lyrics.artist) : lyricTitle;
    const matchingTrack = lyricTitle && (!playerTitle || playerTitle === lyricTitle || playerTitle === windowTitle);
    const playing = player.connected ? player.playing : lyrics.playing;
    const ready = Boolean(matchingTrack && lyrics.ready);
    const showLyrics = lyricsEnabled && player.hidden && playing && ready;
    onSnapshot({
      ...player,
      playing,
      title: player.title || lyrics.title,
      lyricsReady: ready,
      lyricLine: showLyrics ? lyrics.line : "",
      translation: showLyrics ? lyrics.translation : "",
    });
  }

  function syncLyricsReader() {
    if (!lyricsEnabled || !player.running) {
      clearTimeout(lyricsRestart);
      lyricsRestart = undefined;
      const reader = lyricsReader;
      lyricsReader = undefined;
      reader?.dispose();
      lyrics = noLyrics;
      return;
    }
    if (lyricsReader || lyricsRestart) return;
    const reader = createReader(lyricsExecutable, (snapshot) => {
      if (lyricsReader !== reader) return;
      lyrics = snapshot;
      emit();
    }, () => {
      if (stopped || lyricsReader !== reader) return;
      lyricsReader = undefined;
      lyrics = noLyrics;
      lyricsRestart = setTimeout(() => {
        lyricsRestart = undefined;
        syncLyricsReader();
      }, 5000);
      emit();
    });
    lyricsReader = reader;
  }

  function startMedia() {
    mediaReader = createReader(mediaExecutable, (snapshot) => {
      if (typeof snapshot.request === "string") {
        toggles.get(snapshot.request)?.(snapshot.ok === true);
        return;
      }
      player = snapshot;
      syncLyricsReader();
      emit();
    }, () => {
      for (const complete of toggles.values()) complete(false);
      if (stopped) return;
      player = noPlayer;
      syncLyricsReader();
      emit();
      mediaRestart = setTimeout(startMedia, 5000);
    });
  }

  startMedia();
  return {
    togglePlayback() {
      if (!player.canToggle || !mediaReader) return Promise.resolve(false);
      const request = randomUUID();
      return new Promise((resolve) => {
        const timeout = setTimeout(() => done(false), 2500);
        function done(ok) {
          clearTimeout(timeout);
          toggles.delete(request);
          resolve(ok);
        }
        toggles.set(request, done);
        if (!mediaReader.write("toggle:" + request)) done(false);
      });
    },
    setLyricsEnabled(enabled) {
      lyricsEnabled = enabled;
      syncLyricsReader();
      emit();
    },
    dispose() {
      stopped = true;
      clearTimeout(mediaRestart);
      clearTimeout(lyricsRestart);
      mediaReader?.dispose();
      lyricsReader?.dispose();
    },
  };
}

module.exports = { watchMedia };
