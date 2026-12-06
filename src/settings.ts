import "./settings-update";

export {};

const settings = window.petSettings;
const autostart = document.querySelector<HTMLInputElement>("#autostart")!;
const rosterHost = document.querySelector<HTMLElement>("#roster")!;
const catalogHost = document.querySelector<HTMLElement>("#catalog")!;
const refreshButton = document.querySelector<HTMLButtonElement>("#refresh-catalog")!;
const aboutGithub = document.querySelector<HTMLAnchorElement>("#about-github")!;
const aboutProject = document.querySelector<HTMLButtonElement>("#about-project")!;
const status = document.querySelector<HTMLElement>("#settings-status")!;

let roster: PetRosterItem[] = [];
let catalog: CatalogState | undefined;
let catalogOpened = false;
const downloads = new Set<string>();
const changing = new Set<string>();

function message(text: string, error = false) {
  status.textContent = text;
  status.dataset.error = String(error);
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+': Error: /, "")
    : "操作暂时无法完成";
}

function card(name: string, layout: SpriteLayout, sprite: string, detail = "", thumbnail = false) {
  const container = document.createElement("article");
  container.className = "glass-card pet-card";
  const preview = document.createElement("span");
  preview.className = "pet-preview";
  preview.dataset.layout = layout;
  preview.toggleAttribute("data-thumbnail", thumbnail);
  preview.setAttribute("aria-hidden", "true");
  if (sprite) {
    const image = document.createElement("img");
    image.alt = "";
    image.loading = "lazy";
    image.addEventListener("error", () => { preview.textContent = "+"; }, { once: true });
    image.src = sprite;
    preview.append(image);
  } else {
    preview.textContent = "+";
  }

  const info = document.createElement("div");
  info.className = "pet-info";
  const title = document.createElement("strong");
  title.textContent = name;
  info.append(title);
  if (detail) {
    const description = document.createElement("span");
    description.textContent = detail;
    info.append(description);
  }
  container.append(preview, info);
  return container;
}

function renderRoster() {
  if (roster.length === 0) {
    const empty = document.createElement("p");
    empty.className = "glass-card clipboard-empty";
    empty.textContent = "暂无角色";
    rosterHost.replaceChildren(empty);
    return;
  }
  rosterHost.replaceChildren(...roster.map((pet) => {
    const tile = card(pet.name, pet.layout, pet.sprite);
    const enabled = document.createElement("input");
    enabled.type = "checkbox";
    enabled.className = "switch";
    enabled.checked = pet.enabled;
    enabled.disabled = changing.has(pet.id);
    enabled.setAttribute("aria-label", "显示 " + pet.name);
    enabled.addEventListener("change", async () => {
      changing.add(pet.id);
      enabled.disabled = true;
      try {
        roster = await settings.setEnabled(pet.id, enabled.checked);
        message("");
      } catch (error) {
        message(errorMessage(error), true);
      } finally {
        changing.delete(pet.id);
        renderRoster();
        rosterHost.querySelector<HTMLInputElement>('[aria-label="' + CSS.escape("显示 " + pet.name) + '"]')?.focus();
      }
    });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "action remove-pet";
    remove.textContent = "删除";
    remove.disabled = changing.has(pet.id);
    remove.setAttribute("aria-label", "删除 " + pet.name);
    remove.addEventListener("click", async () => {
      changing.add(pet.id);
      enabled.disabled = true;
      remove.disabled = true;
      let removed = false;
      try {
        const result = await settings.remove(pet.id);
        if (result) {
          roster = result.roster;
          catalog = result.catalog;
          renderCatalog();
          message(pet.name + " 已删除");
          removed = true;
        }
      } catch (error) {
        message(errorMessage(error), true);
      } finally {
        changing.delete(pet.id);
        renderRoster();
        if (!removed) rosterHost.querySelector<HTMLButtonElement>(
          '[aria-label="' + CSS.escape("删除 " + pet.name) + '"]',
        )?.focus();
      }
    });
    const actions = document.createElement("div");
    actions.className = "pet-actions";
    actions.append(enabled, remove);
    tile.append(actions);
    return tile;
  }));
}

function renderCatalog() {
  if (!catalog) return;
  catalogHost.replaceChildren(...catalog.pets.map((pet) => {
    const tile = card(pet.name, pet.layout, pet.preview, "版本 " + pet.version, !pet.downloaded);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "action";
    button.dataset.pet = pet.id;
    button.textContent = downloads.has(pet.id) ? "下载中…"
      : pet.available ? (pet.downloaded ? "更新" : "下载") : "已下载";
    button.disabled = downloads.has(pet.id) || !pet.available;
    button.addEventListener("click", async () => {
      downloads.add(pet.id);
      renderCatalog();
      try {
        catalog = await settings.download(pet.id);
        message(pet.name + " 已下载");
      } catch (error) {
        message(errorMessage(error), true);
      } finally {
        downloads.delete(pet.id);
        renderCatalog();
      }
    });
    tile.append(button);
    return tile;
  }));
}

async function refresh() {
  refreshButton.disabled = true;
  refreshButton.textContent = "刷新中…";
  try {
    catalog = await settings.refresh();
    renderCatalog();
  } catch (error) {
    message(errorMessage(error), true);
  } finally {
    refreshButton.textContent = "刷新目录";
    refreshButton.disabled = false;
  }
}

for (const tab of document.querySelectorAll<HTMLButtonElement>(".nav-item")) {
  tab.addEventListener("click", () => {
    for (const item of document.querySelectorAll(".nav-item")) item.removeAttribute("aria-current");
    tab.setAttribute("aria-current", "page");
    for (const name of ["settings", "catalog", "about"]) {
      document.getElementById(name + "-view")!.hidden = tab.dataset.view !== name;
    }
    message("");
    if (tab.dataset.view === "catalog" && !catalogOpened) {
      catalogOpened = true;
      void refresh();
    }
  });
}
refreshButton.addEventListener("click", () => void refresh());
autostart.addEventListener("change", async () => {
  const next = autostart.checked;
  autostart.disabled = true;
  try {
    autostart.checked = await settings.autostart(next);
    message("");
  } catch (error) {
    autostart.checked = !next;
    message(errorMessage(error), true);
  } finally {
    autostart.disabled = false;
  }
});

function openAbout(destination: "github" | "project") {
  void settings.openAbout(destination).catch((error: unknown) => message(errorMessage(error), true));
}
aboutGithub.addEventListener("click", (event) => {
  event.preventDefault();
  openAbout("github");
});
aboutProject.addEventListener("click", () => openAbout("project"));

settings.onRoster((items) => { roster = items; renderRoster(); });
void settings.get().then((initial) => {
  roster = initial.roster;
  catalog = initial.catalog;
  autostart.checked = initial.autostart;
  autostart.disabled = false;
  renderRoster();
  renderCatalog();
}).catch((error: unknown) => message(errorMessage(error), true));
