import { api } from "../api.js";
import { el, esc, icon, toast, openModal, confirmDialog } from "../dom.js";

const state = {
  testimonials: [],
  container: null,
};

export async function mount(container, ctx) {
  state.container = container;
  ctx.setPage("Depoimentos", "Publique avaliações reais de clientes no site.");
  await load();
}

async function load() {
  state.container.innerHTML = `<div class="loading-panel"><span class="spinner"></span> Carregando depoimentos…</div>`;
  try {
    const data = await api("/api/admin/testimonials");
    state.testimonials = data.testimonials || [];
    render();
  } catch (error) {
    state.container.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">${icon("star").outerHTML}</span>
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
  const active = state.testimonials.filter((item) => item.active).length;

  container.innerHTML = `
    <div class="section-title">
      <div>
        <h2>Depoimentos</h2>
        <p>${state.testimonials.length} cadastrados · ${active} visíveis no site</p>
      </div>
      <button class="btn btn-primary" id="add-testimonial">${icon("plus").outerHTML} Novo depoimento</button>
    </div>

    ${
      state.testimonials.length
        ? `<div class="testimonial-admin-grid">${state.testimonials.map(card).join("")}</div>`
        : `<div class="empty-state">
            <span class="empty-icon">${icon("star").outerHTML}</span>
            <h3>Nenhum depoimento ainda</h3>
            <p>Adicione avaliações de clientes para aumentar a confiança de quem visita o site.</p>
            <button class="btn btn-primary" data-add>${icon("plus").outerHTML} Criar depoimento</button>
          </div>`
    }

    <p class="help-text" style="margin-top:14px">
      Use apenas depoimentos reais e com autorização das clientes. Iniciais são suficientes para preservar a privacidade.
    </p>
  `;

  bind();
}

function stars(rating) {
  return Array.from({ length: 5 })
    .map((_, index) => `<span class="${index < rating ? "is-on" : ""}">★</span>`)
    .join("");
}

function card(item) {
  return `
    <article class="testimonial-admin-card ${item.active ? "" : "is-inactive"}" data-testimonial="${item.id}">
      <div class="testimonial-stars">${stars(item.rating)}</div>
      <p class="testimonial-admin-text">“${esc(item.text)}”</p>
      <div class="testimonial-admin-author">
        ${esc(item.name)}
        <span>${esc(item.service || "Cliente do studio")}</span>
      </div>
      <div class="testimonial-admin-actions">
        <button class="btn btn-outline btn-sm" data-edit="${item.id}">${icon("edit").outerHTML} Editar</button>
        <button class="btn btn-ghost btn-sm" data-delete="${item.id}" aria-label="Excluir depoimento">${icon("trash").outerHTML}</button>
        <label class="switch" title="Exibir no site">
          <input type="checkbox" data-toggle="${item.id}" ${item.active ? "checked" : ""} />
          <span class="switch-ui"></span>
          <span class="small">No site</span>
        </label>
      </div>
    </article>
  `;
}

function bind() {
  const container = state.container;
  container.querySelector("#add-testimonial")?.addEventListener("click", () => openEditor());
  container.querySelector("[data-add]")?.addEventListener("click", () => openEditor());

  container.querySelectorAll("[data-edit]").forEach((button) => {
    button.addEventListener("click", () => {
      const item = state.testimonials.find((entry) => entry.id === Number(button.dataset.edit));
      if (item) openEditor(item);
    });
  });

  container.querySelectorAll("[data-delete]").forEach((button) => {
    button.addEventListener("click", () => remove(Number(button.dataset.delete)));
  });

  container.querySelectorAll("[data-toggle]").forEach((input) => {
    input.addEventListener("change", () => toggleActive(Number(input.dataset.toggle), input));
  });
}

function openEditor(item = null) {
  const isEdit = Boolean(item);
  const body = document.createElement("form");
  body.id = "testimonial-form";
  body.innerHTML = `
    <div class="field-row" style="margin-top:0">
      <label class="field" style="margin-top:0">
        <span>Nome da cliente</span>
        <input type="text" name="name" maxlength="80" required value="${esc(item?.name || "")}" placeholder="Ex.: Mariana S." />
      </label>
      <label class="field" style="margin-top:0">
        <span>Serviço <small>opcional</small></span>
        <input type="text" name="service" maxlength="100" value="${esc(item?.service || "")}" placeholder="Ex.: Extensão fio a fio" />
      </label>
    </div>
    <label class="field">
      <span>Depoimento</span>
      <textarea name="text" maxlength="1000" required placeholder="O que a cliente contou sobre a experiência…" style="min-height:120px">${esc(item?.text || "")}</textarea>
    </label>
    <div class="field">
      <span>Avaliação</span>
      <div class="rating-picker" data-rating-picker>
        ${[1, 2, 3, 4, 5]
          .map(
            (value) => `
            <button type="button" data-rating="${value}" class="${(item?.rating || 5) >= value ? "is-on" : ""}" aria-label="${value} estrelas">★</button>
          `,
          )
          .join("")}
      </div>
      <input type="hidden" name="rating" value="${item?.rating || 5}" />
    </div>
    <label class="switch" style="margin-top:16px">
      <input type="checkbox" name="active" ${item?.active === 0 ? "" : "checked"} />
      <span class="switch-ui"></span>
      <span>Mostrar este depoimento no site</span>
    </label>
    <p class="form-error" data-error role="alert" hidden></p>
  `;

  const footer = document.createElement("div");
  footer.style.cssText = "display:flex;gap:8px;width:100%";
  const cancel = el("button", "btn btn-outline", "Cancelar");
  cancel.type = "button";
  const spacer = el("span");
  spacer.style.flex = "1";
  const submit = el("button", "btn btn-primary", isEdit ? "Salvar alterações" : "Publicar depoimento");
  submit.type = "submit";
  submit.setAttribute("form", "testimonial-form");
  footer.append(cancel, spacer, submit);

  const modal = openModal({
    title: isEdit ? "Editar depoimento" : "Novo depoimento",
    subtitle: "Depoimentos reais deixam o site mais confiável.",
    body,
    footer,
  });

  cancel.addEventListener("click", modal.close);

  const form = modal.body.querySelector("#testimonial-form");
  const errorBox = form.querySelector("[data-error]");
  const ratingInput = form.querySelector('[name="rating"]');
  const picker = form.querySelector("[data-rating-picker]");

  picker.addEventListener("click", (event) => {
    const button = event.target.closest("[data-rating]");
    if (!button) return;
    const value = Number(button.dataset.rating);
    ratingInput.value = String(value);
    picker.querySelectorAll("[data-rating]").forEach((node) => {
      node.classList.toggle("is-on", Number(node.dataset.rating) <= value);
    });
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    errorBox.hidden = true;
    const data = new FormData(form);
    const payload = {
      name: String(data.get("name") || "").trim(),
      text: String(data.get("text") || "").trim(),
      service: String(data.get("service") || "").trim(),
      rating: Number(data.get("rating")),
      active: data.get("active") === "on",
    };

    if (!payload.name || !payload.text) {
      errorBox.textContent = "Informe o nome e o depoimento.";
      errorBox.hidden = false;
      return;
    }

    submit.disabled = true;
    submit.textContent = "Salvando…";
    try {
      if (isEdit) {
        await api(`/api/admin/testimonials/${item.id}`, { method: "PUT", body: payload });
      } else {
        await api("/api/admin/testimonials", { method: "POST", body: payload });
      }
      toast(isEdit ? "Depoimento atualizado." : "Depoimento publicado.", "success");
      modal.close();
      await load();
    } catch (error) {
      errorBox.textContent = error.message;
      errorBox.hidden = false;
    } finally {
      submit.disabled = false;
      submit.textContent = isEdit ? "Salvar alterações" : "Publicar depoimento";
    }
  });
}

async function toggleActive(id, input) {
  const item = state.testimonials.find((entry) => entry.id === id);
  if (!item) return;
  input.disabled = true;
  try {
    await api(`/api/admin/testimonials/${id}`, {
      method: "PUT",
      body: { active: input.checked },
    });
    item.active = input.checked ? 1 : 0;
    toast(input.checked ? "Depoimento visível no site." : "Depoimento oculto do site.", "success");
    render();
  } catch (error) {
    input.checked = !input.checked;
    toast(error.message, "error");
  } finally {
    input.disabled = false;
  }
}

async function remove(id) {
  const item = state.testimonials.find((entry) => entry.id === id);
  if (!item) return;
  const confirmed = await confirmDialog({
    title: "Excluir depoimento?",
    message: `O depoimento de ${item.name} será removido definitivamente.`,
    confirmLabel: "Excluir",
    danger: true,
    iconName: "star",
  });
  if (!confirmed) return;

  try {
    await api(`/api/admin/testimonials/${id}`, { method: "DELETE" });
    toast("Depoimento excluído.", "success");
    await load();
  } catch (error) {
    toast(error.message, "error");
  }
}
