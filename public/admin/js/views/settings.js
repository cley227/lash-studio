import { api } from "../api.js";
import { esc, icon, toast, openModal, el } from "../dom.js";

const state = {
  container: null,
  settings: null,
  loading: true,
};

export async function mount(container, ctx) {
  state.container = container;
  ctx.setPage("Configurações", "Segurança, notificações e integrações do painel.");
  await load();
}

async function load() {
  state.container.innerHTML = `<div class="loading-panel"><span class="spinner"></span> Carregando configurações…</div>`;
  try {
    const data = await api("/api/admin/settings");
    state.settings = data.settings || { telegram_token: "", telegram_chat_id: "" };
    state.loading = false;
    render();
  } catch (error) {
    state.container.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">${icon("settings").outerHTML}</span>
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
  const notificationStatus = getNotificationStatus();

  container.innerHTML = `
    <div class="settings-grid">
      <section class="settings-card">
        <h2>Senha de acesso</h2>
        <p>Altere a senha usada para entrar neste painel. Use uma senha longa e única.</p>
        <form id="password-form">
          <label class="field">
            <span>Senha atual</span>
            <div class="input-with-action">
              <input type="password" name="current_password" autocomplete="current-password" required />
              <button type="button" class="input-action" data-toggle-pass aria-label="Mostrar senha">${icon("eye").outerHTML}</button>
            </div>
          </label>
          <label class="field">
            <span>Nova senha</span>
            <div class="input-with-action">
              <input type="password" name="new_password" autocomplete="new-password" minlength="8" required />
              <button type="button" class="input-action" data-toggle-pass aria-label="Mostrar senha">${icon("eye").outerHTML}</button>
            </div>
          </label>
          <label class="field">
            <span>Confirmar nova senha</span>
            <input type="password" name="confirm_password" autocomplete="new-password" minlength="8" required />
          </label>
          <p class="help-text" style="margin-top:8px">Mínimo de 8 caracteres. Você continuará conectada neste dispositivo.</p>
          <p class="form-error" data-error role="alert" hidden></p>
          <button class="btn btn-primary" type="submit">${icon("check").outerHTML} Atualizar senha</button>
        </form>
      </section>

      <section class="settings-card">
        <h2>Notificações no navegador</h2>
        <p>Receba um aviso neste computador quando uma cliente solicitar um horário pelo site.</p>
        <div class="info-list">
          <div class="info-row">${icon("bell").outerHTML}<div>As notificações funcionam enquanto o painel estiver aberto em uma aba.</div></div>
          <div class="info-row">${icon("check").outerHTML}<div>Status atual: <strong data-notification-status>${esc(notificationStatus.label)}</strong></div></div>
        </div>
        <button class="btn ${notificationStatus.enabled ? "btn-outline" : "btn-primary"}" id="enable-notifications">
          ${icon("bell").outerHTML} ${notificationStatus.enabled ? "Enviar notificação de teste" : "Ativar notificações"}
        </button>
      </section>

      <section class="settings-card" style="grid-column:1/-1">
        <h2>Notificações pelo Telegram</h2>
        <p>Receba cada novo agendamento no celular pelo Telegram. É gratuito e opcional.</p>
        <form id="telegram-form">
          <div class="field-row">
            <label class="field" style="margin-top:0">
              <span>Token do bot</span>
              <input type="password" name="telegram_token" maxlength="200" value="${esc(state.settings.telegram_token || "")}" placeholder="123456789:AA..." autocomplete="off" />
            </label>
            <label class="field" style="margin-top:0">
              <span>Chat ID</span>
              <input type="text" name="telegram_chat_id" maxlength="80" value="${esc(state.settings.telegram_chat_id || "")}" placeholder="Ex.: 123456789" autocomplete="off" />
            </label>
          </div>
          <p class="form-error" data-error role="alert" hidden></p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px">
            <button class="btn btn-primary" type="submit">${icon("check").outerHTML} Salvar integração</button>
            <button class="btn btn-outline" type="button" id="test-telegram">${icon("sparkle").outerHTML} Enviar teste</button>
          </div>
        </form>
        <div class="divider"></div>
        <ol class="steps">
          <li>No Telegram, fale com <strong>@BotFather</strong> e envie <code>/newbot</code>. Copie o token gerado.</li>
          <li>Envie qualquer mensagem para o seu novo bot (ou adicione-o a um grupo).</li>
          <li>Fale com <strong>@userinfobot</strong> para descobrir o seu Chat ID e cole acima.</li>
          <li>Salve e clique em “Enviar teste”. Se a mensagem chegar, está funcionando.</li>
        </ol>
      </section>

      <section class="settings-card">
        <h2>Acesso ao painel</h2>
        <p>O endereço do seu painel é <strong>/admin</strong> no mesmo domínio do site.</p>
        <div class="copy-field">
          <code>${esc(window.location.origin)}/admin</code>
          <button class="icon-btn" id="copy-admin-url" title="Copiar endereço" aria-label="Copiar endereço">${icon("copy").outerHTML}</button>
        </div>
        <div class="info-list">
          <div class="info-row">${icon("check").outerHTML}<div>O painel não aparece no Google e exige senha para acessar.</div></div>
          <div class="info-row">${icon("clock").outerHTML}<div>A sessão expira automaticamente após 7 dias sem uso.</div></div>
        </div>
      </section>

      <section class="settings-card">
        <h2>Precisa de ajuda?</h2>
        <p>Consulte o guia de uso e publicação que acompanha o projeto.</p>
        <div class="info-list">
          <div class="info-row">${icon("layout").outerHTML}<div>Para trocar textos, cores e fotos, use <strong>Conteúdo do site</strong> e <strong>Galeria</strong>.</div></div>
          <div class="info-row">${icon("calendar").outerHTML}<div>Para férias e folgas, use <strong>Horários → Bloqueios</strong>.</div></div>
          <div class="info-row">${icon("whatsapp").outerHTML}<div>Para trocar o WhatsApp, edite em <strong>Conteúdo do site → Marca e identidade</strong>.</div></div>
        </div>
        <button class="btn btn-outline" id="logout-settings">${icon("logout").outerHTML} Sair do painel</button>
      </section>
    </div>
  `;

  bind();
}

function bind() {
  const container = state.container;

  container.querySelectorAll("[data-toggle-pass]").forEach((button) => {
    button.addEventListener("click", () => {
      const input = button.parentElement.querySelector("input");
      input.type = input.type === "password" ? "text" : "password";
    });
  });

  container.querySelector("#password-form")?.addEventListener("submit", changePassword);
  container.querySelector("#telegram-form")?.addEventListener("submit", saveTelegram);
  container.querySelector("#test-telegram")?.addEventListener("click", testTelegram);
  container.querySelector("#enable-notifications")?.addEventListener("click", requestNotifications);
  container.querySelector("#copy-admin-url")?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/admin`);
      toast("Endereço copiado.", "info");
    } catch {
      toast("Não foi possível copiar.", "error");
    }
  });
  container.querySelector("#logout-settings")?.addEventListener("click", () => {
    window.dispatchEvent(new CustomEvent("admin:logout"));
  });
}

async function changePassword(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  const errorBox = form.querySelector("[data-error]");
  errorBox.hidden = true;

  const current = String(data.get("current_password") || "");
  const next = String(data.get("new_password") || "");
  const confirm = String(data.get("confirm_password") || "");

  if (next.length < 8) {
    showError(errorBox, "A nova senha precisa ter pelo menos 8 caracteres.");
    return;
  }
  if (next !== confirm) {
    showError(errorBox, "A confirmação não confere com a nova senha.");
    return;
  }
  if (next === current) {
    showError(errorBox, "Escolha uma senha diferente da atual.");
    return;
  }

  const submit = form.querySelector('button[type="submit"]');
  submit.disabled = true;
  try {
    await api("/api/admin/password", {
      method: "POST",
      body: { current_password: current, new_password: next },
    });
    form.reset();
    toast("Senha atualizada com sucesso.", "success");
  } catch (error) {
    showError(errorBox, error.message);
  } finally {
    submit.disabled = false;
  }
}

async function saveTelegram(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  const errorBox = form.querySelector("[data-error]");
  errorBox.hidden = true;

  const submit = form.querySelector('button[type="submit"]');
  submit.disabled = true;
  try {
    const payload = {
      telegram_token: String(data.get("telegram_token") || "").trim(),
      telegram_chat_id: String(data.get("telegram_chat_id") || "").trim(),
    };
    await api("/api/admin/settings", { method: "PUT", body: { settings: payload } });
    state.settings = payload;
    toast("Integração salva.", "success");
  } catch (error) {
    showError(errorBox, error.message);
  } finally {
    submit.disabled = false;
  }
}

async function testTelegram() {
  const form = state.container.querySelector("#telegram-form");
  const data = new FormData(form);
  const errorBox = form.querySelector("[data-error]");
  errorBox.hidden = true;

  const button = state.container.querySelector("#test-telegram");
  button.disabled = true;
  try {
    await api("/api/admin/telegram/test", {
      method: "POST",
      body: {
        telegram_token: String(data.get("telegram_token") || "").trim(),
        telegram_chat_id: String(data.get("telegram_chat_id") || "").trim(),
      },
    });
    toast("Mensagem de teste enviada. Confira o Telegram.", "success");
  } catch (error) {
    showError(errorBox, error.message);
  } finally {
    button.disabled = false;
  }
}

function showError(box, message) {
  box.textContent = message;
  box.hidden = false;
}

function getNotificationStatus() {
  if (!("Notification" in window)) {
    return { label: "não suportado neste navegador", enabled: false };
  }
  if (Notification.permission === "granted") {
    return { label: "ativadas", enabled: true };
  }
  if (Notification.permission === "denied") {
    return { label: "bloqueadas pelo navegador", enabled: false };
  }
  return { label: "ainda não ativadas", enabled: false };
}

async function requestNotifications() {
  if (!("Notification" in window)) {
    toast("Este navegador não suporta notificações.", "error");
    return;
  }

  if (Notification.permission === "granted") {
    new Notification("Lumière Lash Studio", {
      body: "As notificações estão funcionando. Você será avisada quando chegar um novo pedido.",
      icon: "/favicon.svg",
    });
    localStorage.setItem("lash_notify", "1");
    return;
  }

  if (Notification.permission === "denied") {
    toast("As notificações estão bloqueadas. Libere nas configurações do navegador para este site.", "error");
    return;
  }

  const permission = await Notification.requestPermission();
  if (permission === "granted") {
    localStorage.setItem("lash_notify", "1");
    new Notification("Notificações ativadas", {
      body: "Você será avisada quando uma cliente solicitar um horário.",
      icon: "/favicon.svg",
    });
    render();
  } else {
    toast("Permissão de notificação não concedida.", "info");
  }
}
