import { api } from "../api.js";
import {
  el,
  esc,
  formatDateBR,
  formatDateLong,
  formatMonthShort,
  formatMoney,
  formatDuration,
  formatPhoneInput,
  onlyDigits,
  statusBadge,
  statusLabel,
  icon,
  toast,
  openModal,
  confirmDialog,
  downloadCsv,
  whatsappUrl,
  todayISO,
} from "../dom.js";

const STATUS_FILTERS = [
  { value: "all", label: "Todos" },
  { value: "pending", label: "Pendentes" },
  { value: "confirmed", label: "Confirmados" },
  { value: "completed", label: "Concluídos" },
  { value: "cancelled", label: "Cancelados" },
];

const state = {
  bookings: [],
  services: [],
  filters: { status: "all", q: "", from: "", to: "", sort: "asc" },
  loading: false,
  container: null,
  ctx: null,
  searchTimer: null,
};

export async function mount(container, ctx, params = {}) {
  state.container = container;
  state.ctx = ctx;
  state.filters = {
    status: params.status || "all",
    q: "",
    from: params.from || "",
    to: params.to || "",
    sort: "asc",
  };
  ctx.setPage("Agendamentos", "Gerencie os pedidos e a agenda do studio.");

  container.innerHTML = `<div class="loading-panel"><span class="spinner"></span> Carregando agendamentos…</div>`;
  await loadAll();

  if (params.open) {
    const booking = state.bookings.find((item) => item.id === Number(params.open));
    if (booking) openBooking(booking);
  }
  if (params.action === "new") openNewBooking();
}

async function loadAll() {
  state.loading = true;
  try {
    const [bookingsData, servicesData] = await Promise.all([
      api(`/api/admin/bookings?${queryString()}`),
      api("/api/admin/services"),
    ]);
    state.bookings = bookingsData.bookings || [];
    state.services = servicesData.services || [];
    render();
  } catch (error) {
    renderError(error);
  } finally {
    state.loading = false;
  }
}

function queryString() {
  const params = new URLSearchParams();
  if (state.filters.status !== "all") params.set("status", state.filters.status);
  if (state.filters.q) params.set("q", state.filters.q);
  if (state.filters.from) params.set("from", state.filters.from);
  if (state.filters.to) params.set("to", state.filters.to);
  params.set("sort", state.filters.sort);
  return params.toString();
}

function render() {
  const container = state.container;
  const counts = countByStatus(state.bookings);
  const hasFilters =
    state.filters.status !== "all" || state.filters.q || state.filters.from || state.filters.to;

  container.innerHTML = `
    <div class="toolbar">
      <div class="search-box">
        ${icon("search").outerHTML}
        <input type="search" id="booking-search" placeholder="Buscar por cliente, telefone ou código…" value="${esc(state.filters.q)}" />
      </div>
      <div class="date-filter">
        <input type="date" id="filter-from" value="${esc(state.filters.from)}" aria-label="Data inicial" />
        <span class="muted small">até</span>
        <input type="date" id="filter-to" value="${esc(state.filters.to)}" aria-label="Data final" />
      </div>
      <div class="toolbar-spacer"></div>
      <button class="btn btn-outline btn-sm" id="export-csv">${icon("download").outerHTML} Exportar</button>
      <button class="btn btn-primary btn-sm" id="new-booking">${icon("plus").outerHTML} Novo agendamento</button>
    </div>

    <div class="chip-row" style="margin-bottom: 18px">
      ${STATUS_FILTERS.map(
        (filter) => `
          <button class="chip ${state.filters.status === filter.value ? "is-active" : ""}" data-status="${filter.value}">
            ${filter.label}
            <span class="chip-count">${filter.value === "all" ? state.bookings.length : counts[filter.value] || 0}</span>
          </button>
        `,
      ).join("")}
      ${
        hasFilters
          ? `<button class="chip" id="clear-filters">${icon("close").outerHTML} Limpar filtros</button>`
          : ""
      }
      <div class="toolbar-spacer"></div>
      <button class="chip" id="toggle-sort">${state.filters.sort === "asc" ? "Mais próximos primeiro" : "Mais recentes primeiro"}</button>
    </div>

    ${
      state.bookings.length
        ? `<div class="booking-list">${state.bookings.map(bookingItem).join("")}</div>`
        : emptyState(hasFilters)
    }
  `;

  bindEvents();
}

function bookingItem(booking) {
  const phone = onlyDigits(booking.client_phone);
  return `
    <article class="booking-item status-${booking.status}" data-booking="${booking.id}" tabindex="0" role="button" aria-label="Abrir agendamento de ${esc(booking.client_name)}">
      <div class="booking-date">
        <strong>${esc(booking.date.slice(8, 10))}</strong>
        <span>${esc(formatMonthShort(booking.date))}</span>
      </div>
      <div class="booking-main">
        <div class="booking-name">
          ${esc(booking.client_name)}
          <span class="booking-code">${esc(booking.code)}</span>
          ${statusBadge(booking.status)}
        </div>
        <div class="booking-meta">
          <span>${esc(booking.service_name)}</span>
          <span>${esc(formatDuration(booking.duration_min))}</span>
          <span>${esc(formatMoney(booking.price_cents))}</span>
          <span>${esc(formatPhoneInput(phone))}</span>
          <span>${esc(formatDateBR(booking.date))} às ${esc(booking.time)}</span>
        </div>
      </div>
      <div class="booking-right">
        <span class="booking-time">${esc(booking.time)}</span>
        <div class="booking-actions">
          ${
            phone
              ? `<a class="icon-btn is-wa" href="${esc(whatsappUrl(phone, `Olá, ${booking.client_name.split(" ")[0]}! Sobre o seu agendamento no studio...`))}" target="_blank" rel="noopener" title="Falar no WhatsApp" aria-label="Falar no WhatsApp" data-stop>${icon("whatsapp").outerHTML}</a>`
              : ""
          }
          <button class="icon-btn" title="Ver detalhes" aria-label="Ver detalhes" data-open="${booking.id}">${icon("eye").outerHTML}</button>
        </div>
      </div>
    </article>
  `;
}

function bindEvents() {
  const container = state.container;

  container.querySelectorAll("[data-booking]").forEach((node) => {
    node.addEventListener("click", (event) => {
      if (event.target.closest("[data-stop]")) return;
      const booking = state.bookings.find((item) => item.id === Number(node.dataset.booking));
      if (booking) openBooking(booking);
    });
    node.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        const booking = state.bookings.find((item) => item.id === Number(node.dataset.booking));
        if (booking) openBooking(booking);
      }
    });
  });

  container.querySelectorAll("[data-open]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      const booking = state.bookings.find((item) => item.id === Number(button.dataset.open));
      if (booking) openBooking(booking);
    });
  });

  container.querySelectorAll("[data-status]").forEach((chip) => {
    chip.addEventListener("click", () => {
      state.filters.status = chip.dataset.status;
      loadAll();
    });
  });

  container.querySelector("#booking-search")?.addEventListener("input", (event) => {
    clearTimeout(state.searchTimer);
    const value = event.target.value;
    state.searchTimer = setTimeout(() => {
      state.filters.q = value.trim();
      loadAll();
    }, 380);
  });

  container.querySelector("#filter-from")?.addEventListener("change", (event) => {
    state.filters.from = event.target.value;
    loadAll();
  });
  container.querySelector("#filter-to")?.addEventListener("change", (event) => {
    state.filters.to = event.target.value;
    loadAll();
  });

  container.querySelector("#clear-filters")?.addEventListener("click", () => {
    state.filters = { status: "all", q: "", from: "", to: "", sort: "asc" };
    loadAll();
  });

  container.querySelector("#toggle-sort")?.addEventListener("click", () => {
    state.filters.sort = state.filters.sort === "asc" ? "desc" : "asc";
    loadAll();
  });

  container.querySelector("#export-csv")?.addEventListener("click", exportCsv);
  container.querySelector("#new-booking")?.addEventListener("click", openNewBooking);

  container.querySelector("[data-retry]")?.addEventListener("click", loadAll);
  container.querySelector("[data-new]")?.addEventListener("click", openNewBooking);
  container.querySelector("[data-clear]")?.addEventListener("click", () => {
    state.filters = { status: "all", q: "", from: "", to: "", sort: "asc" };
    loadAll();
  });
}

function emptyState(filtered) {
  return `
    <div class="empty-state">
      <span class="empty-icon">${icon("calendar").outerHTML}</span>
      <h3>${filtered ? "Nenhum resultado" : "Sua agenda está livre"}</h3>
      <p>${
        filtered
          ? "Não encontramos agendamentos com esses filtros. Tente limpar a busca."
          : "Quando uma cliente solicitar um horário pelo site, ele aparecerá aqui para você confirmar."
      }</p>
      ${
        filtered
          ? `<button class="btn btn-outline" data-clear>Limpar filtros</button>`
          : `<button class="btn btn-primary" data-new>${icon("plus").outerHTML} Criar agendamento</button>`
      }
    </div>
  `;
}

function renderError(error) {
  state.container.innerHTML = `
    <div class="empty-state">
      <span class="empty-icon">${icon("calendar").outerHTML}</span>
      <h3>Não foi possível carregar</h3>
      <p>${esc(error.message)}</p>
      <button class="btn btn-primary" data-retry>Recarregar</button>
    </div>
  `;
  bindEvents();
}

function openBooking(booking) {
  const phone = onlyDigits(booking.client_phone);
  const wa = whatsappUrl(
    phone,
    `Olá, ${booking.client_name.split(" ")[0]}! Aqui é do studio. Estou entrando em contato sobre o seu agendamento ${booking.code}.`,
  );

  const actions = [
    ["pending", "Marcar pendente", "btn-outline"],
    ["confirmed", "Confirmar", "btn-gold"],
    ["completed", "Concluir", "btn-outline"],
    ["cancelled", "Cancelar", "btn-soft-danger"],
  ];

  const body = `
    <div class="booking-detail-grid">
      <div class="detail-block"><span>Cliente</span><strong>${esc(booking.client_name)}</strong></div>
      <div class="detail-block"><span>Código</span><strong>${esc(booking.code)}</strong></div>
      <div class="detail-block"><span>Serviço</span><strong>${esc(booking.service_name)}</strong></div>
      <div class="detail-block"><span>Valor</span><strong>${esc(formatMoney(booking.price_cents))} · ${esc(formatDuration(booking.duration_min))}</strong></div>
      <div class="detail-block"><span>Data</span><strong>${esc(formatDateLong(booking.date))}</strong></div>
      <div class="detail-block"><span>Horário</span><strong>${esc(booking.time)}</strong></div>
      <div class="detail-block"><span>WhatsApp</span><strong>${esc(formatPhoneInput(phone))}</strong></div>
      <div class="detail-block"><span>E-mail</span><strong>${esc(booking.client_email || "—")}</strong></div>
      <div class="detail-block"><span>Status</span><strong>${statusBadge(booking.status)}</strong></div>
      <div class="detail-block"><span>Origem</span><strong>${booking.source === "admin" ? "Cadastrado no painel" : "Site"}</strong></div>
      ${
        booking.notes
          ? `<div class="detail-block full"><span>Observações</span><strong class="detail-note">${esc(booking.notes)}</strong></div>`
          : ""
      }
      <div class="detail-block full"><span>Recebido em</span><strong>${esc(formatDateTime(booking.created_at))}</strong></div>
    </div>

    <div class="divider"></div>
    <p class="help-text">Atualize o status conforme o atendimento. Ao confirmar, o horário permanece reservado na agenda.</p>
    <div style="display:flex;flex-wrap:wrap;gap:7px;margin-top:12px">
      ${actions
        .filter(([status]) => status !== booking.status)
        .map(
          ([status, label, cls]) =>
            `<button class="btn btn-sm ${cls}" data-set-status="${status}">${label}</button>`,
        )
        .join("")}
    </div>
  `;

  const footer = document.createElement("div");
  footer.style.cssText = "display:flex;align-items:center;gap:8px;width:100%";

  const remove = el("button", "btn btn-ghost btn-sm", "Excluir");
  remove.type = "button";
  remove.innerHTML = `${icon("trash").outerHTML} Excluir`;

  const spacer = el("span");
  spacer.style.flex = "1";

  footer.append(remove, spacer);

  if (wa) {
    const link = el("a", "btn btn-gold btn-sm");
    link.href = wa;
    link.target = "_blank";
    link.rel = "noopener";
    link.innerHTML = `${icon("whatsapp").outerHTML} WhatsApp`;
    footer.append(link);
  }

  const closeBtn = el("button", "btn btn-outline btn-sm", "Fechar");
  closeBtn.type = "button";
  footer.append(closeBtn);

  const modal = openModal({
    title: "Detalhes do agendamento",
    subtitle: `${formatDateBR(booking.date)} às ${booking.time} · ${statusLabel(booking.status)}`,
    body,
    footer,
  });

  closeBtn.addEventListener("click", modal.close);

  modal.modal.querySelectorAll("[data-set-status]").forEach((button) => {
    button.addEventListener("click", () => updateStatus(booking, button.dataset.setStatus, modal));
  });

  remove.addEventListener("click", async () => {
    const confirmed = await confirmDialog({
      title: "Excluir agendamento?",
      message: `O agendamento ${booking.code} de ${booking.client_name} será removido definitivamente. Essa ação não pode ser desfeita.`,
      confirmLabel: "Excluir",
      danger: true,
    });
    if (!confirmed) return;

    try {
      await api(`/api/admin/bookings/${booking.id}`, { method: "DELETE" });
      toast("Agendamento excluído.", "success");
      modal.close();
      await loadAll();
    } catch (error) {
      toast(error.message, "error");
    }
  });
}

async function updateStatus(booking, status, modal) {
  try {
    await api(`/api/admin/bookings/${booking.id}`, {
      method: "PATCH",
      body: { status },
    });
    toast(`Agendamento ${statusLabel(status).toLowerCase()}.`, "success");
    modal.close();
    await loadAll();
  } catch (error) {
    toast(error.message, "error");
  }
}

function openNewBooking() {
  if (!state.services.length) {
    toast("Cadastre pelo menos um serviço antes de criar um agendamento.", "info");
    return;
  }

  const body = document.createElement("form");
  body.id = "new-booking-form";
  body.innerHTML = `
    <div class="field" style="margin-top:0">
      <span>Serviço</span>
      <select name="service_id" required>
        ${state.services
          .filter((service) => service.active)
          .map(
            (service) =>
              `<option value="${service.id}">${esc(service.name)} · ${esc(formatMoney(service.price_cents))} · ${esc(formatDuration(service.duration_min))}</option>`,
          )
          .join("")}
      </select>
    </div>
    <div class="field-row">
      <label class="field">
        <span>Data</span>
        <input type="date" name="date" min="${todayISO()}" value="${todayISO()}" required />
      </label>
      <label class="field">
        <span>Horário</span>
        <div id="slot-wrap"><span class="help-text">Escolha a data para ver os horários livres.</span></div>
      </label>
    </div>
    <label class="switch" style="margin-top:12px">
      <input type="checkbox" name="force" />
      <span class="switch-ui"></span>
      <span>Encaixe manual (ignorar horários livres)</span>
    </label>
    <div id="force-time" hidden>
      <label class="field">
        <span>Horário do encaixe</span>
        <input type="time" name="force_time" value="09:00" />
      </label>
    </div>
    <div class="divider"></div>
    <div class="field-row">
      <label class="field">
        <span>Nome da cliente</span>
        <input type="text" name="client_name" maxlength="90" required placeholder="Nome completo" />
      </label>
      <label class="field">
        <span>WhatsApp</span>
        <input type="tel" name="client_phone" maxlength="16" required placeholder="(11) 91234-5678" data-phone />
      </label>
    </div>
    <label class="field">
      <span>E-mail <small>opcional</small></span>
      <input type="email" name="client_email" maxlength="120" placeholder="cliente@email.com" />
    </label>
    <label class="field">
      <span>Observações <small>opcional</small></span>
      <textarea name="notes" maxlength="600" placeholder="Preferências, alergias, indicações…"></textarea>
    </label>
    <label class="field">
      <span>Status inicial</span>
      <select name="status">
        <option value="confirmed">Confirmado</option>
        <option value="pending">Pendente</option>
      </select>
    </label>
    <p class="form-error" id="new-booking-error" role="alert" hidden></p>
  `;

  const footer = document.createElement("div");
  footer.style.cssText = "display:flex;gap:8px;width:100%";

  const cancel = el("button", "btn btn-outline", "Cancelar");
  cancel.type = "button";
  const spacer = el("span");
  spacer.style.flex = "1";
  const submit = el("button", "btn btn-primary", "Salvar agendamento");
  submit.type = "submit";
  submit.setAttribute("form", "new-booking-form");
  footer.append(cancel, spacer, submit);

  const modal = openModal({
    title: "Novo agendamento",
    subtitle: "Registre um horário manualmente para uma cliente.",
    body,
    footer,
    wide: true,
  });

  cancel.addEventListener("click", modal.close);

  const form = modal.body.querySelector("#new-booking-form");
  const serviceSelect = form.querySelector('[name="service_id"]');
  const dateInput = form.querySelector('[name="date"]');
  const slotWrap = form.querySelector("#slot-wrap");
  const forceInput = form.querySelector('[name="force"]');
  const forceTime = form.querySelector("#force-time");
  const errorBox = form.querySelector("#new-booking-error");
  const selected = { time: "" };

  const showError = (message) => {
    errorBox.textContent = message;
    errorBox.hidden = false;
  };

  const loadSlots = async () => {
    selected.time = "";
    slotWrap.innerHTML = `<span class="help-text">Buscando horários…</span>`;
    try {
      const data = await api(
        `/api/availability?service_id=${serviceSelect.value}&date=${dateInput.value}`,
      );
      if (forceInput.checked) return;
      if (data.closed) {
        slotWrap.innerHTML = `<span class="help-text">Studio fechado nesse dia.</span>`;
        return;
      }
      if (!data.slots?.length) {
        slotWrap.innerHTML = `<span class="help-text">Sem horários livres. Use o encaixe manual se precisar.</span>`;
        return;
      }
      slotWrap.innerHTML = `<div class="chip-row">${data.slots
        .map(
          (time) =>
            `<button type="button" class="chip" data-slot="${esc(time)}">${esc(time)}</button>`,
        )
        .join("")}</div>`;
      slotWrap.querySelectorAll("[data-slot]").forEach((chip) => {
        chip.addEventListener("click", () => {
          selected.time = chip.dataset.slot;
          slotWrap.querySelectorAll("[data-slot]").forEach((node) => {
            node.classList.toggle("is-active", node === chip);
          });
        });
      });
    } catch (error) {
      slotWrap.innerHTML = `<span class="help-text">${esc(error.message)}</span>`;
    }
  };

  serviceSelect.addEventListener("change", loadSlots);
  dateInput.addEventListener("change", loadSlots);
  forceInput.addEventListener("change", () => {
    forceTime.hidden = !forceInput.checked;
    if (forceInput.checked) {
      slotWrap.innerHTML = `<span class="help-text">Modo encaixe: informe o horário abaixo.</span>`;
      selected.time = "";
    } else {
      loadSlots();
    }
  });

  form.querySelector("[name='client_phone']").addEventListener("input", (event) => {
    const value = formatPhoneInput(event.target.value);
    if (event.target.value !== value) event.target.value = value;
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    errorBox.hidden = true;

    const data = new FormData(form);
    const time = forceInput.checked ? String(data.get("force_time") || "") : selected.time;
    if (!time) {
      showError("Escolha um horário para a cliente.");
      return;
    }
    const phone = onlyDigits(data.get("client_phone"));
    if (phone.length < 10) {
      showError("Informe um WhatsApp válido com DDD.");
      return;
    }

    submit.disabled = true;
    submit.textContent = "Salvando…";
    try {
      await api("/api/admin/bookings", {
        method: "POST",
        body: {
          service_id: Number(data.get("service_id")),
          date: String(data.get("date")),
          time,
          client_name: String(data.get("client_name") || "").trim(),
          client_phone: phone,
          client_email: String(data.get("client_email") || "").trim(),
          notes: String(data.get("notes") || "").trim(),
          status: String(data.get("status")),
          force: forceInput.checked,
        },
      });
      toast("Agendamento criado.", "success");
      modal.close();
      await loadAll();
    } catch (error) {
      showError(error.message);
    } finally {
      submit.disabled = false;
      submit.textContent = "Salvar agendamento";
    }
  });

  loadSlots();
}

function exportCsv() {
  if (!state.bookings.length) {
    toast("Não há agendamentos para exportar com esses filtros.", "info");
    return;
  }
  downloadCsv(
    `agendamentos-${todayISO()}.csv`,
    state.bookings.map((booking) => ({
      Código: booking.code,
      Data: formatDateBR(booking.date),
      Horário: booking.time,
      Cliente: booking.client_name,
      WhatsApp: formatPhoneInput(booking.client_phone),
      "E-mail": booking.client_email || "",
      Serviço: booking.service_name,
      Duração: formatDuration(booking.duration_min),
      Valor: formatMoney(booking.price_cents),
      Status: statusLabel(booking.status),
      Observações: booking.notes || "",
    })),
  );
}

function countByStatus(bookings) {
  return bookings.reduce((acc, booking) => {
    acc[booking.status] = (acc[booking.status] || 0) + 1;
    return acc;
  }, {});
}

function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(String(value).replace(" ", "T") + "Z");
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  }).format(date);
}
