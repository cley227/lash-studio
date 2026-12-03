import { api } from "../api.js";
import {
  el,
  esc,
  formatDateBR,
  formatMonthShort,
  formatMoney,
  formatDuration,
  statusBadge,
  icon,
} from "../dom.js";

export async function mount(container, ctx) {
  ctx.setPage("Visão geral", "Acompanhe o dia a dia do seu studio.");
  container.innerHTML = `<div class="loading-panel"><span class="spinner"></span> Carregando o painel…</div>`;

  try {
    const data = await api("/api/admin/overview");
    render(container, data, ctx);
  } catch (error) {
    container.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">${icon("bell").outerHTML}</span>
        <h3>Não foi possível carregar</h3>
        <p>${esc(error.message)}</p>
        <button class="btn btn-primary" data-retry>Recarregar painel</button>
      </div>
    `;
    container.querySelector("[data-retry]")?.addEventListener("click", () => mount(container, ctx));
  }
}

function render(container, data, ctx) {
  const counts = data.counts || {};
  const upcoming = data.upcoming || [];
  const recent = data.recent_pending || [];
  const brandName = data.brand?.name || "seu studio";

  container.innerHTML = `
    <div class="stat-grid">
      ${statCard("calendar", counts.pending || 0, "Aguardando confirmação", counts.pending ? "is-alert" : "")}
      ${statCard("clock", counts.today || 0, "Atendimentos hoje", "is-dark")}
      ${statCard("sparkle", counts.month || 0, "Agendamentos no mês", "")}
      ${statCard("image", counts.gallery || 0, "Fotos publicadas", "")}
    </div>

    <div class="dashboard-grid">
      <div>
        <section class="panel">
          <div class="panel-head">
            <div>
              <h2>Próximos atendimentos</h2>
              <p>Os horários que estão por vir no ${esc(brandName)}.</p>
            </div>
            <button class="btn btn-outline btn-sm" data-go="bookings">Ver todos ${icon("chevron").outerHTML}</button>
          </div>
          ${
            upcoming.length
              ? `<div class="dash-list">${upcoming.map((booking) => dashBooking(booking)).join("")}</div>`
              : emptyBlock(
                  "calendar",
                  "Nenhum atendimento à frente",
                  "Quando uma cliente agendar pelo site, o horário aparecerá aqui.",
                )
          }
        </section>

        <section class="panel">
          <div class="panel-head">
            <div>
              <h2>Pedidos recentes</h2>
              <p>Agendamentos que ainda precisam da sua confirmação.</p>
            </div>
            ${
              recent.length
                ? `<button class="btn btn-ghost btn-sm" data-go="bookings" data-status="pending">Ver pendentes ${icon("chevron").outerHTML}</button>`
                : ""
            }
          </div>
          ${
            recent.length
              ? `<div class="dash-list">${recent.map((booking) => dashBooking(booking, true)).join("")}</div>`
              : emptyBlock("check", "Tudo em dia", "Não há pedidos pendentes no momento.")
          }
        </section>
      </div>

      <aside>
        <section class="panel">
          <div class="panel-head">
            <div>
              <h2>Ações rápidas</h2>
              <p>Atalhos para o que você mais usa.</p>
            </div>
          </div>
          <div class="quick-actions">
            ${quickAction("plus", "Novo agendamento", "Registre um horário manualmente", "bookings", "new")}
            ${quickAction("image", "Adicionar fotos", "Atualize o portfólio do site", "gallery")}
            ${quickAction("layout", "Editar conteúdo", "Textos, cores e imagens", "content")}
            ${quickAction("clock", "Ajustar horários", "Dias, regras e bloqueios", "schedule")}
          </div>
        </section>

        <div class="setup-card">
          <p class="eyebrow light">Seu site</p>
          <h3>Deixe tudo com a sua cara</h3>
          <p>Estes são os primeiros passos para o site ficar pronto para receber clientes.</p>
          <div class="setup-list">
            <span class="setup-item ${counts.gallery ? "is-done" : ""}"><i>${counts.gallery ? "✓" : "1"}</i> Envie fotos reais do seu trabalho</span>
            <span class="setup-item ${counts.services ? "is-done" : ""}"><i>${counts.services ? "✓" : "2"}</i> Revise serviços, preços e durações</span>
            <span class="setup-item"><i>3</i> Confira WhatsApp, endereço e redes sociais</span>
            <span class="setup-item"><i>4</i> Ative as notificações de novos pedidos</span>
          </div>
          <button class="btn" data-go="settings">Configurar meu site ${icon("chevron").outerHTML}</button>
        </div>
      </aside>
    </div>
  `;

  container.querySelectorAll("[data-go]").forEach((button) => {
    button.addEventListener("click", () => {
      const view = button.dataset.go;
      const params = {};
      if (button.dataset.status) params.status = button.dataset.status;
      if (button.dataset.go === "bookings" && button.dataset.action) params.action = button.dataset.action;
      ctx.navigate(view, params);
    });
  });

  container.querySelectorAll("[data-booking-id]").forEach((node) => {
    node.addEventListener("click", () => {
      ctx.navigate("bookings", { open: Number(node.dataset.bookingId) });
    });
  });
}

function statCard(iconName, value, label, extraClass = "") {
  return `
    <article class="stat-card ${extraClass}">
      <span class="stat-icon">${icon(iconName).outerHTML}</span>
      <strong class="stat-value">${esc(value)}</strong>
      <span class="stat-label">${esc(label)}</span>
    </article>
  `;
}

function dashBooking(booking, showCode = false) {
  return `
    <button type="button" class="dash-booking" data-booking-id="${booking.id}">
      <span class="dash-date">
        <strong>${esc(booking.date.slice(8, 10))}</strong>
        <span>${esc(formatMonthShort(booking.date))}</span>
      </span>
      <span class="dash-booking-main">
        <strong>${esc(booking.client_name)}${showCode ? ` <span class="booking-code">${esc(booking.code)}</span>` : ""}</strong>
        <span>${esc(booking.service_name)} · ${esc(formatDuration(booking.duration_min))} · ${esc(formatMoney(booking.price_cents))}</span>
      </span>
      <span class="dash-time">${esc(booking.time)}</span>
      ${statusBadge(booking.status)}
    </button>
  `;
}

function quickAction(iconName, title, subtitle, view, action = "") {
  return `
    <button class="quick-action" data-go="${esc(view)}" data-action="${esc(action)}">
      ${icon(iconName).outerHTML}
      <div><strong>${esc(title)}</strong><span>${esc(subtitle)}</span></div>
    </button>
  `;
}

function emptyBlock(iconName, title, text) {
  return `
    <div class="empty-state">
      <span class="empty-icon">${icon(iconName).outerHTML}</span>
      <h3>${esc(title)}</h3>
      <p>${esc(text)}</p>
    </div>
  `;
}
