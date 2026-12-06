export {};

const clipboard = window.petClipboard;
const listing = document.querySelector<HTMLElement>("#clipboard-items")!;
const count = document.querySelector<HTMLElement>("#clipboard-count")!;
const feedback = document.querySelector<HTMLElement>("#clipboard-status")!;
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });
let dragged = false;
let pending: ClipboardSnapshot | undefined;

function showStatus(message: string, error = false) {
  feedback.textContent = message;
  feedback.dataset.error = String(error);
}

function paint(snapshot: ClipboardSnapshot) {
  if (dragged) {
    pending = snapshot;
    return;
  }
  const { entries, limit } = snapshot;
  count.textContent = entries.length + " / " + limit;
  if (entries.length === 0) {
    const empty = document.createElement("p");
    empty.className = "glass-card clipboard-empty";
    empty.textContent = "暂无记录";
    listing.replaceChildren(empty);
    return;
  }
  listing.replaceChildren(...entries.map((entry) => {
    const card = document.createElement("article");
    card.className = "glass-card clipboard-card";
    card.dataset.entry = entry.id;
    card.draggable = true;
    card.title = "拖动以复制到其他窗口";
    const header = document.createElement("div");
    header.className = "clipboard-label";
    const type = document.createElement("span");
    type.textContent = entry.kind === "text" ? "文字"
      : entry.kind === "image" ? `图片 · ${entry.width} × ${entry.height}`
      : (entry.cut ? "剪切 · " : "") + entry.files.length + " 个文件";
    const time = document.createElement("time");
    time.dateTime = new Date(entry.time).toISOString();
    time.textContent = timeFormat.format(entry.time);
    header.append(type, time);

    const contents = document.createElement("div");
    contents.append(header);
    if (entry.kind === "image") {
      const image = document.createElement("img");
      image.alt = "剪贴板图片";
      image.className = "clipboard-image";
      image.draggable = false;
      contents.append(image);
      void clipboard.preview(entry.id).then((url) => { image.src = url; }).catch(() => {
        const error = document.createElement("p");
        error.className = "clipboard-preview";
        error.textContent = "图片不可用";
        image.replaceWith(error);
      });
    } else {
      const preview = document.createElement("p");
      preview.className = "clipboard-preview";
      preview.textContent = entry.kind === "text" ? entry.text.slice(0, 240)
        : entry.files.slice(0, 12).map((file) => file.split(/[\\/]/).filter(Boolean).at(-1) ?? file).join("、");
      if (entry.kind === "files") preview.title = entry.files.join("\n");
      contents.append(preview);
    }

    const copy = document.createElement("button");
    copy.className = "action";
    copy.type = "button";
    copy.textContent = "复制";
    copy.addEventListener("click", async () => {
      try {
        await clipboard.restore(entry.id);
        showStatus("已复制到剪贴板");
      } catch (error) {
        showStatus(error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+': Error: /, "")
          : "复制失败", true);
      }
    });

    card.addEventListener("dragstart", (event) => {
      if (entry.kind !== "text") {
        event.preventDefault();
        clipboard.dragFiles(entry.id);
      } else if (event.dataTransfer) {
        dragged = true;
        event.dataTransfer.setData("text/plain", entry.text);
        event.dataTransfer.effectAllowed = "copy";
      }
    });
    card.addEventListener("dragend", () => {
      dragged = false;
      if (pending) {
        const latest = pending;
        pending = undefined;
        paint(latest);
      }
    });
    card.append(contents, copy);
    return card;
  }));
}

clipboard.onChange(paint);
clipboard.onError((error) => showStatus(error, true));
void clipboard.get().then(paint).catch(() => showStatus("暂时无法读取剪贴板仓库", true));
