"""Send only the current synchronized lyric line to the desktop app."""

import json
import sys
import threading

from netease_lyric import NeteaseLyric


def watch():
    stop = threading.Event()

    def wait_for_parent():
        sys.stdin.read()
        stop.set()

    threading.Thread(target=wait_for_parent, daemon=True).start()

    previous = None
    with NeteaseLyric(poll_interval=0.20) as lyrics:
        while not stop.is_set():
            state = lyrics.state()
            track = state["track"] or {}
            line = state["line"] or {}
            synchronized = state["clock_ready"] and state["position_ms"] is not None
            playing = state["playing"] and not state["paused"]
            current = {
                "title": track.get("name") or "",
                "artist": track.get("artist") or "",
                "playing": playing,
                "ready": synchronized,
                "line": line.get("text", "") if synchronized and playing else "",
                "translation": line.get("translation", "") if synchronized and playing else "",
            }
            if current != previous:
                sys.stdout.buffer.write((json.dumps(current) + "\n").encode("utf-8"))
                sys.stdout.buffer.flush()
                previous = current
            stop.wait(0.20)


if __name__ == "__main__":
    try:
        watch()
    except BrokenPipeError:
        pass
