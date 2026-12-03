import { api } from "../api.js";
import {
  el,
  esc,
  formatDuration,
  formatMoney,
  formatMoneyInput,
  parseMoney,
  icon,
  toast,
  openModal,
  confirmDialog,
} from "../dom.js";

const state = {
  services: [],
  container: null,
};

export async function mount(container, ctx) {
  state.container = container;
  ctx.setPage("Serviços", "Edite nomes, preços, durações e a ordem no site.");
  await load();
}

async function load() {
  state.container.innerHTML = `<div class="loading-panel"><span class="spinner"></span> Carregando serviços…</div>`;
  try {
    const data = await api("/api/admin/services");
    state.services = data.services || [];
    render();
  } catch (error) {
    state.container.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">${icon("scissors").outerHTML}</span>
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
  const activeCount = state.services.filter((service) => service.active).length;

  container.innerHTML = `
    <div class="section-title">
      <div>
        <h2>Seus serviços</h2>
        <p>${state.services.length} cadastrados · ${activeCount} visíveis no site</p>
      </div>
      <button class="btn btn-primary" id="add-service">${icon("plus").outerHTML} Novo serviço</button>
    </div>

    ${
      state.services.length
        ? `<div class="service-admin-grid">${state.services.map(serviceCard).join("")}</div>`
        : `<div class="empty-state">
            <span class="empty-icon">${icon("scissors").outerHTML}</span>
            <h3>Nenhum serviço cadastrado</h3>
            <p>Adicione os serviços que você oferece para que as clientes possam agendar pelo site.</p>
            <button class="btn btn-primary" data-add>${icon("plus").outerHTML} Criar primeiro serviço</button>
          </div>`
    }
  `;

  bind();
}

function serviceCard(service, index) {
  return `
    <article class="service-admin-card ${service.active ? "" : "is-inactive"}" data-service="${service.id}">
      <div class="service-admin-top">
        <div>
          <h3>${esc(service.name)}</h3>
          <div class="service-admin-meta" style="margin-top:6px">
            <span class="badge ${service.active ? "badge-confirmed" : "badge-neutral"}">${service.active ? "Ativo" : "Oculto"}</span>
            <span class="badge badge-neutral">${esc(formatDuration(service.duration_min))}</span>
          </div>
        </div>
        <span class="service-admin-price">${esc(formatMoney(service.price_cents))}</span>
      </div>
      ${service.description ? `<p class="service-admin-desc">${esc(service.description)}</p>` : ""}
      <div class="service-admin-actions">
        <button class="btn btn-outline btn-sm" data-edit="${service.id}">${icon("edit").outerHTML} Editar</button>
        <button class="btn btn-ghost btn-sm" data-delete="${service.id}" aria-label="Excluir ${esc(service.name)}">${icon("trash").outerHTML}</button>
        <div class="service-order">
          <button class="icon-btn" data-move="${service.id}" data-direction="-1" title="Mover para cima" aria-label="Mover para cima" ${index === 0 ? "disabled" : ""}>${icon("arrow-up").outerHTML}</button>
          <button class="icon-btn" data-move="${service.id}" data-direction="1" title="Mover para baixo" aria-label="Mover para baixo" ${index === state.services.length - 1 ? "disabled" : ""}>${icon("arrow-down").outerHTML}</button>
        </div>
        <label class="switch" title="Exibir no site">
          <input type="checkbox" data-toggle="${service.id}" ${service.active ? "checked" : ""} />
          <span class="switch-ui"></span>
          <span class="small">No site</span>
        </label>
      </div>
    </article>
  `;
}

function bind() {
  const container = state.container;

  container.querySelector("#add-service")?.addEventListener("click", () => openEditor());
  container.querySelector("[data-add]")?.addEventListener("click", () => openEditor());

  container.querySelectorAll("[data-edit]").forEach((button) => {
    button.addEventListener("click", () => {
      const service = state.services.find((item) => item.id === Number(button.dataset.edit));
      if (service) openEditor(service);
    });
  });

  container.querySelectorAll("[data-delete]").forEach((button) => {
    button.addEventListener("click", () => remove(Number(button.dataset.delete)));
  });

  container.querySelectorAll("[data-toggle]").forEach((input) => {
    input.addEventListener("change", () => toggleActive(Number(input.dataset.toggle), input));
  });

  container.querySelectorAll("[data-move]").forEach((button) => {
    button.addEventListener("click", () => {
      move(Number(button.dataset.move), Number(button.dataset.direction));
    });
  });
}

function openEditor(service = null) {
  const isEdit = Boolean(service);
  const body = document.createElement("form");
  body.id = "service-form";
  body.innerHTML = `
    <label class="field" style="margin-top:0">
      <span>Nome do serviço</span>
      <input type="text" name="name" maxlength="100" required value="${esc(service?.name || "")}" placeholder="Ex.: Extensão fio a fio" />
    </label>
    <label class="field">
      <span>Descrição <small>aparece no card do site</small></span>
      <textarea name="description" maxlength="600" placeholder="Explique o efeito, a técnica e para quem é indicado…">${esc(service?.description || "")}</textarea>
    </label>
    <div class="field-row">
      <label class="field">
        <span>Duração (minutos)</span>
        <input type="number" name="duration_min" min="10" max="600" step="5" required value="${service?.duration_min || 120}" />
      </label>
      <label class="field">
        <span>Preço</span>
        <div class="currency-wrap">
          <span class="currency-prefix">R$</span>
          <input type="text" name="price" inputmode="decimal" required value="${esc(formatMoneyInput(service?.price_cents || 0))}" placeholder="0,00" />
        </div>
      </label>
    </div>
    <label class="switch" style="margin-top:16px">
      <input type="checkbox" name="active" ${service?.active === 0 ? "" : "checked"} />
      <span class="switch-ui"></span>
      <span>Mostrar este serviço no site</span>
    </label>
    <p class="form-error" data-error role="alert" hidden></p>
  `;

  const footer = document.createElement("div");
  footer.style.cssText = "display:flex;gap:8px;width:100%";
  const cancel = el("button", "btn btn-outline", "Cancelar");
  cancel.type = "button";
  const spacer = el("span");
  spacer.style.flex = "1";
  const submit = el("button", "btn btn-primary", isEdit ? "Salvar alterações" : "Adicionar serviço");
  submit.type = "submit";
  submit.setAttribute("form", "service-form");
  footer.append(cancel, spacer, submit);

  const modal = openModal({
    title: isEdit ? "Editar serviço" : "Novo serviço",
    subtitle: "As alterações aparecem no site assim que você salvar.",
    body,
    footer,
  });

  cancel.addEventListener("click", modal.close);

  const form = modal.body.querySelector("#service-form");
  const errorBox = form.querySelector("[data-error]");

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    errorBox.hidden = true;
    const data = new FormData(form);
    const price = parseMoney(data.get("price"));

    const payload = {
      name: String(data.get("name") || "").trim(),
      description: String(data.get("description") || "").trim(),
      duration_min: Number(data.get("duration_min")),
      price_cents: price,
      active: data.get("active") === "on",
    };

    if (payload.name.length < 2) {
      errorBox.textContent = "Informe o nome do serviço.";
      errorBox.hidden = false;
      return;
    }
    if (!payload.duration_min) {
      errorBox.textContent = "Informe a duração em minutos.";
      errorBox.hidden = false;
      return;
    }

    submit.disabled = true;
    submit.textContent = "Salvando…";
    try {
      if (isEdit) {
        await api(`/api/admin/services/${service.id}`, { method: "PUT", body: payload });
      } else {
        await api("/api/admin/services", { method: "POST", body: payload });
      }
      toast(isEdit ? "Serviço atualizado." : "Serviço criado.", "success");
      modal.close();
      await load();
    } catch (error) {
      errorBox.textContent = error.message;
      errorBox.hidden = false;
    } finally {
      submit.disabled = false;
      submit.textContent = isEdit ? "Salvar alterações" : "Adicionar serviço";
    }
  });
}

async function toggleActive(id, input) {
  const service = state.services.find((item) => item.id === id);
  if (!service) return;
  input.disabled = true;
  try {
    await api(`/api/admin/services/${id}`, {
      method: "PUT",
      body: { active: input.checked },
    });
    service.active = input.checked ? 1 : 0;
    toast(input.checked ? "Serviço visível no site." : "Serviço oculto do site.", "success");
    render();
  } catch (error) {
    input.checked = !input.checked;
    toast(error.message, "error");
  } finally {
    input.disabled = false;
  }
}

async function move(id, direction) {
  const index = state.services.findIndex((service) => service.id === id);
  const swapIndex = index + direction;
  if (index < 0 || swapIndex < 0 || swapIndex >= state.services.length) return;

  const current = state.services[index];
  const target = state.services[swapIndex];
  const currentOrder = current.sort_order;
  const targetOrder = target.sort_order;

  try {
    await Promise.all([
      api(`/api/admin/services/${current.id}`, {
        method: "PUT",
        body: { sort_order: targetOrder },
      }),
      api(`/api/admin/services/${target.id}`, {
        method: "PUT",
        body: { sort_order: currentOrder },
      }),
    ]);
    await load();
  } catch (error) {
    toast(error.message, "error");
  }
}

async function remove(id) {
  const service = state.services.find((item) => item.id === id);
  if (!service) return;
  const confirmed = await confirmDialog({
    title: "Excluir serviço?",
    message: `O serviço "${service.name}" será removido. Agendamentos antigos não serão afetados.`,
    confirmLabel: "Excluir serviço",
    danger: true,
  });
  if (!confirmed) return;

  try {
    await api(`/api/admin/services/${id}`, { method: "DELETE" });
    toast("Serviço excluído.", "success");
    await load();
  } catch (error) {
    toast(error.message, "error");
  }
}
