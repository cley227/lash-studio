import { api } from "../api.js";
import { uploadGalleryImage } from "../media.js";
import {
  esc,
  icon,
  toast,
  confirmDialog,
  debounce,
} from "../dom.js";

const state = {
  gallery: [],
  container: null,
  uploading: false,
};

export async function mount(container, ctx) {
  state.container = container;
  ctx.setPage("Galeria", "Envie e organize as fotos que aparecem no portfólio.");
  await load();
}

async function load() {
  state.container.innerHTML = `<div class="loading-panel"><span class="spinner"></span> Carregando galeria…</div>`;
  try {
    const data = await api("/api/admin/gallery");
    state.gallery = data.gallery || [];
    render();
  } catch (error) {
    state.container.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">${icon("image").outerHTML}</span>
        <h3>Não foi possível carregar</h3>
        <p>${esc(error.message)}</p>
        <button class="btn btn-primary" data-retry>Recarregar</button>
      </div>
    `;
    state.container.querySelector("[data-retry]")?.addEventListener("click", load);
  }
}

function render() {
  const container = state.container;
  const active = state.gallery.filter((item) => item.active).length;

  container.innerHTML = `
    <section class="panel">
      <div class="panel-head">
        <div>
          <h2>Fotos do portfólio</h2>
          <p>${state.gallery.length} fotos · ${active} visíveis no site. Fotos grandes são otimizadas automaticamente.</p>
        </div>
        <span class="badge badge-neutral">JPG · PNG · WebP</span>
      </div>

      <label class="upload-zone" id="upload-zone">
        <input type="file" id="gallery-input" accept="image/jpeg,image/png,image/webp" multiple />
        <span class="upload-icon">${icon("upload").outerHTML}</span>
        <strong>Arraste fotos aqui ou clique para escolher</strong>
        <span>Pode enviar várias de uma vez · até 30 MB por foto</span>
      </label>
      <div id="upload-progress" class="upload-progress" hidden>
        <div style="display:flex;justify-content:space-between;gap:12px;font-size:.72rem">
          <span id="upload-label">Preparando…</span>
          <strong id="upload-percent">0%</strong>
        </div>
        <div class="upload-progress-bar"><i id="upload-bar"></i></div>
      </div>

      <div class="admin-gallery" id="admin-gallery">
        ${
          state.gallery.length
            ? state.gallery.map(photoCard).join("")
            : `<div class="empty-state" style="grid-column:1/-1;margin-top:10px">
                <span class="empty-icon">${icon("image").outerHTML}</span>
                <h3>Seu portfólio está vazio</h3>
                <p>Envie as primeiras fotos para mostrar o seu trabalho no site.</p>
              </div>`
        }
      </div>
    </section>

    <p class="help-text" style="margin-top:14px">
      Dica: use fotos verticais e bem iluminadas. A primeira foto da lista aparece primeiro no site.
    </p>
  `;

  bind();
}

function photoCard(item, index) {
  return `
    <article class="admin-photo ${item.active ? "" : "is-inactive"}" data-photo="${item.id}">
      <div class="admin-photo-media">
        <img src="${esc(item.thumb_url || item.image_url)}" alt="${esc(item.caption || "Foto do portfólio")}" loading="lazy" />
        <span class="photo-order">${index + 1}</span>
      </div>
      <div class="admin-photo-body">
        <input class="photo-caption" type="text" maxlength="200" value="${esc(item.caption || "")}" placeholder="Legenda da foto" data-caption="${item.id}" aria-label="Legenda da foto" />
        <div class="photo-actions">
          <button class="icon-btn" data-move="${item.id}" data-direction="-1" title="Mover para trás" aria-label="Mover para trás" ${index === 0 ? "disabled" : ""}>${icon("arrow-up").outerHTML}</button>
          <button class="icon-btn" data-move="${item.id}" data-direction="1" title="Mover para frente" aria-label="Mover para frente" ${index === state.gallery.length - 1 ? "disabled" : ""}>${icon("arrow-down").outerHTML}</button>
          <button class="icon-btn" data-delete="${item.id}" title="Excluir foto" aria-label="Excluir foto">${icon("trash").outerHTML}</button>
          <label class="switch" title="Exibir no site">
            <input type="checkbox" data-toggle="${item.id}" ${item.active ? "checked" : ""} />
            <span class="switch-ui"></span>
          </label>
        </div>
      </div>
    </article>
  `;
}

function bind() {
  const container = state.container;
  const input = container.querySelector("#gallery-input");
  const zone = container.querySelector("#upload-zone");

  input?.addEventListener("change", () => {
    const files = [...input.files];
    input.value = "";
    if (files.length) uploadFiles(files);
  });

  ["dragenter", "dragover"].forEach((type) => {
    zone?.addEventListener(type, (event) => {
      event.preventDefault();
      zone.classList.add("is-dragover");
    });
  });
  ["dragleave", "drop"].forEach((type) => {
    zone?.addEventListener(type, (event) => {
      event.preventDefault();
      zone.classList.remove("is-dragover");
    });
  });
  zone?.addEventListener("drop", (event) => {
    const files = [...(event.dataTransfer?.files || [])].filter((file) =>
      String(file.type).startsWith("image/"),
    );
    if (files.length) uploadFiles(files);
  });

  container.querySelectorAll("[data-caption]").forEach((field) => {
    const id = Number(field.dataset.caption);
    const save = debounce(async () => {
      const item = state.gallery.find((photo) => photo.id === id);
      if (!item) return;
      const caption = field.value.trim();
      if (caption === (item.caption || "")) return;
      try {
        await api(`/api/admin/gallery/${id}`, { method: "PATCH", body: { caption } });
        item.caption = caption;
        toast("Legenda atualizada.", "success");
      } catch (error) {
        field.value = item.caption || "";
        toast(error.message, "error");
      }
    }, 700);
    field.addEventListener("input", save);
    field.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        field.blur();
      }
    });
  });

  container.querySelectorAll("[data-toggle]").forEach((toggle) => {
    toggle.addEventListener("change", () => toggleActive(Number(toggle.dataset.toggle), toggle));
  });

  container.querySelectorAll("[data-move]").forEach((button) => {
    button.addEventListener("click", () => {
      move(Number(button.dataset.move), Number(button.dataset.direction));
    });
  });

  container.querySelectorAll("[data-delete]").forEach((button) => {
    button.addEventListener("click", () => remove(Number(button.dataset.delete)));
  });
}

async function uploadFiles(files) {
  if (state.uploading) {
    toast("Aguarde o envio atual terminar.", "info");
    return;
  }
  state.uploading = true;

  const progress = state.container.querySelector("#upload-progress");
  const label = state.container.querySelector("#upload-label");
  const percent = state.container.querySelector("#upload-percent");
  const bar = state.container.querySelector("#upload-bar");
  progress.hidden = false;

  let done = 0;
  let failed = 0;

  for (const file of files) {
    const setProgress = (message, value) => {
      label.textContent = `${file.name} · ${message}`;
      percent.textContent = `${Math.round((done + (value / 100)) / files.length * 100)}%`;
      bar.style.width = `${((done + value / 100) / files.length) * 100}%`;
    };

    try {
      setProgress("Otimizando…", 5);
      await uploadGalleryImage(file, {
        onProgress: (message, value) => setProgress(message, value),
      });
      done += 1;
      setProgress("Publicada", 100);
    } catch (error) {
      failed += 1;
      done += 1;
      console.error(error);
      setProgress(`Falhou: ${error.message}`, 100);
    }
  }

  state.uploading = false;
  percent.textContent = "100%";
  bar.style.width = "100%";

  if (done - failed > 0) {
    toast(
      done - failed === 1 ? "Foto publicada no site." : `${done - failed} fotos publicadas no site.`,
      "success",
    );
  }
  if (failed) {
    toast(failed === 1 ? "Uma foto não pôde ser enviada." : `${failed} fotos não puderam ser enviadas.`, "error");
  }

  await new Promise((resolve) => setTimeout(resolve, 600));
  await load();
}

async function toggleActive(id, input) {
  const item = state.gallery.find((photo) => photo.id === id);
  if (!item) return;
  input.disabled = true;
  try {
    await api(`/api/admin/gallery/${id}`, { method: "PATCH", body: { active: input.checked } });
    item.active = input.checked ? 1 : 0;
    toast(input.checked ? "Foto visível no site." : "Foto oculta do site.", "success");
    render();
  } catch (error) {
    input.checked = !input.checked;
    toast(error.message, "error");
  } finally {
    input.disabled = false;
  }
}

async function move(id, direction) {
  const index = state.gallery.findIndex((item) => item.id === id);
  const swapIndex = index + direction;
  if (index < 0 || swapIndex < 0 || swapIndex >= state.gallery.length) return;

  const current = state.gallery[index];
  const target = state.gallery[swapIndex];

  try {
    await Promise.all([
      api(`/api/admin/gallery/${current.id}`, {
        method: "PATCH",
        body: { sort_order: target.sort_order },
      }),
      api(`/api/admin/gallery/${target.id}`, {
        method: "PATCH",
        body: { sort_order: current.sort_order },
      }),
    ]);
    await load();
  } catch (error) {
    toast(error.message, "error");
  }
}

async function remove(id) {
  const item = state.gallery.find((photo) => photo.id === id);
  if (!item) return;
  const confirmed = await confirmDialog({
    title: "Excluir foto?",
    message: "A foto será removida do site e do armazenamento. Essa ação não pode ser desfeita.",
    confirmLabel: "Excluir foto",
    danger: true,
    iconName: "image",
  });
  if (!confirmed) return;

  try {
    await api(`/api/admin/gallery/${id}`, { method: "DELETE" });
    toast("Foto excluída.", "success");
    await load();
  } catch (error) {
    toast(error.message, "error");
  }
}
