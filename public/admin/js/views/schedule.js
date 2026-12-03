import { api } from "../api.js";
import {
  esc,
  icon,
  toast,
  confirmDialog,
  formatDateBR,
  formatDateLong,
  todayISO,
} from "../dom.js";

const DAYS = [
  ["mon", "Segunda-feira"],
  ["tue", "Terça-feira"],
  ["wed", "Quarta-feira"],
  ["thu", "Quinta-feira"],
  ["fri", "Sexta-feira"],
  ["sat", "Sábado"],
  ["sun", "Domingo"],
];

const TIMEZONES = [
  "America/Sao_Paulo",
  "America/Manaus",
  "America/Belem",
  "America/Fortaleza",
  "America/Recife",
  "America/Cuiaba",
  "America/Porto_Velho",
  "America/Rio_Branco",
  "America/Noronha",
];

const state = {
  schedule: null,
  blocks: [],
  container: null,
  saving: false,
};

export async function mount(container, ctx) {
  state.container = container;
  ctx.setPage("Horários", "Defina os dias de atendimento, regras e bloqueios da agenda.");
  await load();
}

async function load() {
  state.container.innerHTML = `<div class="loading-panel"><span class="spinner"></span> Carregando horários…</div>`;
  try {
    const [scheduleData, blockData] = await Promise.all([
      api("/api/admin/schedule"),
      api(`/api/admin/blocks?from=${todayISO()}`),
    ]);
    state.schedule = scheduleData.schedule;
    state.blocks = blockData.blocks || [];
    render();
  } catch (error) {
    state.container.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">${icon("clock").outerHTML}</span>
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
  const schedule = state.schedule;
  const timezoneOptions = TIMEZONES.includes(schedule.timezone)
    ? TIMEZONES
    : [schedule.timezone, ...TIMEZONES];

  container.innerHTML = `
    <div class="settings-grid">
      <div>
        <section class="panel">
          <div class="panel-head">
            <div>
              <h2>Dias de atendimento</h2>
              <p>Desmarque os dias em que o studio não abre.</p>
            </div>
          </div>
          <div class="schedule-days">
            ${DAYS.map(([key, label]) => {
              const day = schedule.days[key];
              return `
                <div class="schedule-day ${day.closed ? "is-closed" : ""}" data-day="${key}">
                  <span class="day-name">${label}</span>
                  <label class="switch">
                    <input type="checkbox" data-day-open="${key}" ${day.closed ? "" : "checked"} />
                    <span class="switch-ui"></span>
                    <span class="small" data-day-label="${key}">${day.closed ? "Fechado" : "Aberto"}</span>
                  </label>
                  <div class="time-range">
                    <input type="time" data-day-start="${key}" value="${esc(day.open)}" aria-label="Abertura ${label}" ${day.closed ? "disabled" : ""} />
                    <span>às</span>
                    <input type="time" data-day-end="${key}" value="${esc(day.close)}" aria-label="Fechamento ${label}" ${day.closed ? "disabled" : ""} />
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        </section>

        <section class="panel">
          <div class="panel-head">
            <div>
              <h2>Regras da agenda</h2>
              <p>Como os horários são calculados e exibidos para as clientes.</p>
            </div>
          </div>
          <div class="rules-grid">
            <label class="field" style="margin-top:0">
              <span>Intervalo entre horários</span>
              <select data-rule="slot_interval">
                ${[15, 20, 30, 45, 60]
                  .map(
                    (value) =>
                      `<option value="${value}" ${Number(schedule.slot_interval) === value ? "selected" : ""}>${value} minutos</option>`,
                  )
                  .join("")}
              </select>
            </label>
            <label class="field" style="margin-top:0">
              <span>Intervalo de limpeza</span>
              <select data-rule="buffer_min">
                ${[0, 10, 15, 20, 30, 45, 60]
                  .map(
                    (value) =>
                      `<option value="${value}" ${Number(schedule.buffer_min) === value ? "selected" : ""}>${value === 0 ? "Sem intervalo" : `${value} minutos`}</option>`,
                  )
                  .join("")}
              </select>
            </label>
            <label class="field" style="margin-top:0">
              <span>Antecedência mínima</span>
              <select data-rule="min_notice_hours">
                ${[0, 2, 4, 8, 12, 24, 48]
                  .map(
                    (value) =>
                      `<option value="${value}" ${Number(schedule.min_notice_hours) === value ? "selected" : ""}>${value === 0 ? "Sem antecedência" : `${value} horas`}</option>`,
                  )
                  .join("")}
              </select>
            </label>
            <label class="field" style="margin-top:0">
              <span>Agenda aberta por</span>
              <select data-rule="max_advance_days">
                ${[15, 30, 45, 60, 90, 120, 180, 365]
                  .map(
                    (value) =>
                      `<option value="${value}" ${Number(schedule.max_advance_days) === value ? "selected" : ""}>${value} dias</option>`,
                  )
                  .join("")}
              </select>
            </label>
          </div>
          <label class="field">
            <span>Fuso horário do studio</span>
            <select data-rule="timezone">
              ${timezoneOptions
                .map(
                  (zone) =>
                    `<option value="${esc(zone)}" ${schedule.timezone === zone ? "selected" : ""}>${esc(zone.replaceAll("_", " "))}</option>`,
                )
                .join("")}
            </select>
          </label>
          <div class="divider"></div>
          <button class="btn btn-primary" id="save-schedule">${icon("check").outerHTML} Salvar horários</button>
        </section>
      </div>

      <div>
        <section class="panel">
          <div class="panel-head">
            <div>
              <h2>Bloqueios e folgas</h2>
              <p>Datas em que o studio não recebe clientes.</p>
            </div>
          </div>

          <form id="block-form">
            <div class="field-row" style="margin-top:0">
              <label class="field" style="margin-top:0">
                <span>Data</span>
                <input type="date" name="date" min="${todayISO()}" required />
              </label>
              <label class="field" style="margin-top:0">
                <span>Motivo <small>opcional</small></span>
                <input type="text" name="reason" maxlength="200" placeholder="Ex.: feriado, curso…" />
              </label>
            </div>
            <div class="field-row">
              <label class="field">
                <span>Início <small>opcional</small></span>
                <input type="time" name="start_time" />
              </label>
              <label class="field">
                <span>Fim <small>opcional</small></span>
                <input type="time" name="end_time" />
              </label>
            </div>
            <p class="help-text" style="margin-top:8px">
              Deixe os horários em branco para bloquear o dia inteiro.
            </p>
            <button class="btn btn-outline btn-block" type="submit" style="margin-top:12px">${icon("plus").outerHTML} Adicionar bloqueio</button>
          </form>

          <div class="block-list">
            ${
              state.blocks.length
                ? state.blocks
                    .map(
                      (block) => `
                      <div class="block-item" data-block="${block.id}">
                        <div class="block-date">
                          <strong>${esc(formatDateBR(block.date))}${block.start_time ? ` · ${esc(block.start_time)}${block.end_time ? `–${esc(block.end_time)}` : ""}` : ""}</strong>
                          <span>${esc(formatDateLong(block.date))}</span>
                        </div>
                        <span class="block-reason">${esc(block.reason || (block.start_time ? "Horário bloqueado" : "Dia inteiro"))}</span>
                        <button class="icon-btn" data-remove-block="${block.id}" aria-label="Remover bloqueio" title="Remover bloqueio">${icon("trash").outerHTML}</button>
                      </div>
                    `,
                    )
                    .join("")
                : `<p class="help-text">Nenhum bloqueio futuro. A agenda está livre.</p>`
            }
          </div>
        </section>

        <section class="panel">
          <div class="panel-head">
            <div>
              <h2>Como funciona</h2>
            </div>
          </div>
          <div class="info-list">
            <div class="info-row">${icon("clock").outerHTML}<div>O site mostra horários disponíveis considerando a duração de cada serviço, o intervalo de limpeza e os agendamentos já confirmados.</div></div>
            <div class="info-row">${icon("calendar").outerHTML}<div>Clientes só podem agendar dentro do período em que a agenda está aberta.</div></div>
            <div class="info-row">${icon("check").outerHTML}<div>Pedidos do site ficam <strong>pendentes</strong> até a sua confirmação no painel.</div></div>
          </div>
        </section>
      </div>
    </div>
  `;

  bind();
}

function bind() {
  const container = state.container;

  container.querySelectorAll("[data-day-open]").forEach((toggle) => {
    toggle.addEventListener("change", () => {
      const key = toggle.dataset.dayOpen;
      const row = container.querySelector(`[data-day="${key}"]`);
      const start = container.querySelector(`[data-day-start="${key}"]`);
      const end = container.querySelector(`[data-day-end="${key}"]`);
      const label = container.querySelector(`[data-day-label="${key}"]`);
      row.classList.toggle("is-closed", !toggle.checked);
      start.disabled = !toggle.checked;
      end.disabled = !toggle.checked;
      label.textContent = toggle.checked ? "Aberto" : "Fechado";
    });
  });

  container.querySelector("#save-schedule")?.addEventListener("click", saveSchedule);
  container.querySelector("#block-form")?.addEventListener("submit", createBlock);

  container.querySelectorAll("[data-remove-block]").forEach((button) => {
    button.addEventListener("click", () => removeBlock(Number(button.dataset.removeBlock)));
  });
}

async function saveSchedule() {
  if (state.saving) return;
  const container = state.container;
  const button = container.querySelector("#save-schedule");
  const original = button.innerHTML;

  const days = {};
  for (const [key] of DAYS) {
    const open = container.querySelector(`[data-day-open="${key}"]`).checked;
    days[key] = {
      closed: !open,
      open: container.querySelector(`[data-day-start="${key}"]`).value || "09:00",
      close: container.querySelector(`[data-day-end="${key}"]`).value || "18:00",
    };
    if (!days[key].closed && days[key].close <= days[key].open) {
      toast(`Confira o horário de ${key === "sun" ? "domingo" : "fechamento"}. O fim deve ser depois do início.`, "error");
      return;
    }
  }

  const schedule = {
    timezone: container.querySelector('[data-rule="timezone"]').value,
    slot_interval: Number(container.querySelector('[data-rule="slot_interval"]').value),
    buffer_min: Number(container.querySelector('[data-rule="buffer_min"]').value),
    min_notice_hours: Number(container.querySelector('[data-rule="min_notice_hours"]').value),
    max_advance_days: Number(container.querySelector('[data-rule="max_advance_days"]').value),
    days,
  };

  state.saving = true;
  button.disabled = true;
  button.textContent = "Salvando…";
  try {
    const data = await api("/api/admin/schedule", { method: "PUT", body: { schedule } });
    state.schedule = data.schedule;
    toast("Horários atualizados.", "success");
    render();
  } catch (error) {
    toast(error.message, "error");
  } finally {
    state.saving = false;
    button.disabled = false;
    button.innerHTML = original;
  }
}

async function createBlock(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  const date = String(data.get("date") || "");
  const start = String(data.get("start_time") || "");
  const end = String(data.get("end_time") || "");

  if (!date) {
    toast("Escolha a data do bloqueio.", "error");
    return;
  }
  if ((start && !end) || (!start && end)) {
    toast("Preencha o início e o fim do bloqueio, ou deixe os dois em branco.", "error");
    return;
  }

  const submit = form.querySelector('button[type="submit"]');
  submit.disabled = true;
  try {
    await api("/api/admin/blocks", {
      method: "POST",
      body: {
        date,
        start_time: start,
        end_time: end,
        reason: String(data.get("reason") || "").trim(),
      },
    });
    toast("Bloqueio adicionado.", "success");
    form.reset();
    await load();
  } catch (error) {
    toast(error.message, "error");
  } finally {
    submit.disabled = false;
  }
}

async function removeBlock(id) {
  const block = state.blocks.find((item) => item.id === id);
  if (!block) return;
  const confirmed = await confirmDialog({
    title: "Remover bloqueio?",
    message: `A data ${formatDateBR(block.date)} voltará a aceitar agendamentos.`,
    confirmLabel: "Remover",
    danger: true,
    iconName: "clock",
  });
  if (!confirmed) return;

  try {
    await api(`/api/admin/blocks/${id}`, { method: "DELETE" });
    toast("Bloqueio removido.", "success");
    await load();
  } catch (error) {
    toast(error.message, "error");
  }
}
