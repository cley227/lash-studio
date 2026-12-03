import { api, ApiError } from "./api.js";
import { qs, qsa, icon, toast } from "./dom.js";
import * as dashboard from "./views/dashboard.js";
import * as bookings from "./views/bookings.js";
import * as services from "./views/services.js";
import * as gallery from "./views/gallery.js";
import * as testimonials from "./views/testimonials.js";
import * as content from "./views/content.js";
import * as schedule from "./views/schedule.js";
import * as settings from "./views/settings.js";

const VIEWS = {
  dashboard: { module: dashboard, title: "Visão geral", subtitle: "Acompanhe o dia a dia do seu studio." },
  bookings: { module: bookings, title: "Agendamentos", subtitle: "Gerencie os pedidos e a agenda do studio." },
  services: { module: services, title: "Serviços", subtitle: "Edite nomes, preços, durações e a ordem no site." },
  gallery: { module: gallery, title: "Galeria", subtitle: "Envie e organize as fotos que aparecem no portfólio." },
  testimonials: { module: testimonials, title: "Depoimentos", subtitle: "Publique avaliações reais de clientes no site." },
  content: { module: content, title: "Conteúdo do site", subtitle: "Edite textos, cores, imagens e informações de contato." },
  schedule: { module: schedule, title: "Horários", subtitle: "Defina os dias de atendimento, regras e bloqueios da agenda." },
  settings: { module: settings, title: "Configurações", subtitle: "Segurança, notificações e integrações do painel." },
};

const state = {
  view: "dashboard",
  authenticated: false,
  loadingView: false,
  pendingIds: null,
  notifyTimer: null,
  sidebarOpen: false,
};

const loginScreen = qs("#login-screen");
const appShell = qs("#app-shell");
const loginForm = qs("#login-form");
const loginError = qs("#login-error");
const loginSubmit = qs("#login-submit");
const viewContainer = qs("#view");

document.addEventListener("DOMContentLoaded", init);

async function init() {
  qsa("[data-year]").forEach((node) => {
    node.textContent = String(new Date().getFullYear());
  });

  setupLogin();
  setupNavigation();
  setupSidebar();
  setupLogout();
  setupNotificationsButton();
  window.addEventListener("auth:expired", () => {
    state.authenticated = false;
    showLogin("Sua sessão expirou. Entre novamente para continuar.");
  });
  window.addEventListener("admin:logout", logout);

  const initialView = readHash();
  if (initialView) state.view = initialView;

  const [meResult, siteResult] = await Promise.allSettled([
    api("/api/admin/me"),
    api("/api/site"),
  ]);

  if (siteResult.status === "fulfilled") {
    applyBranding(siteResult.value.content);
  }

  try {
    if (meResult.status !== "fulfilled") throw meResult.reason;
    const data = meResult.value;
    if (data.authenticated) {
      enterApp();
    } else {
      showLogin();
      if (!data.configured) {
        const note = qs("#login-note");
        if (note) {
          note.innerHTML =
            "O painel ainda não foi configurado. Defina a variável <strong>ADMIN_PASSWORD</strong> na Cloudflare e recarregue esta página.";
          note.hidden = false;
        }
      }
    }
  } catch (error) {
    showLogin();
    showLoginError(error.message);
  }
}

function applyBranding(content) {
  if (!content?.brand) return;
  const name = content.brand.name || "Ana Lash";
  const suffix = content.brand.suffix || "Studio";
  const mark = (name.trim().charAt(0) || "A").toUpperCase();

  qsa("[data-admin-brand-name]").forEach((node) => {
    node.textContent = name;
  });
  qsa("[data-admin-brand-suffix]").forEach((node) => {
    node.textContent = suffix;
  });
  qsa("[data-admin-brand-mark]").forEach((node) => {
    node.textContent = mark;
  });
  qsa("[data-admin-studio]").forEach((node) => {
    node.textContent = `${name} ${suffix}`.trim();
  });

  const hero = qs("[data-admin-hero]");
  if (hero && content.hero?.imageUrl) hero.src = content.hero.imageUrl;

  if (!state.authenticated && loginScreen && !loginScreen.hidden) {
    document.title = `Painel do studio — ${name}`;
  }
}

/* =========================================================
   Login
   ========================================================= */

function setupLogin() {
  if (!loginForm) return;

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    hideLoginError();

    const password = qs("#login-password").value;
    if (!password) {
      showLoginError("Digite a senha de acesso.");
      return;
    }

    const original = loginSubmit.innerHTML;
    loginSubmit.disabled = true;
    loginSubmit.textContent = "Entrando…";

    try {
      await api("/api/admin/login", {
        method: "POST",
        body: { password },
      });
      loginForm.reset();
      enterApp();
    } catch (error) {
      showLoginError(error.message);
      qs("#login-password")?.focus();
    } finally {
      loginSubmit.disabled = false;
      loginSubmit.innerHTML = original;
    }
  });

  qs("#toggle-password")?.addEventListener("click", () => {
    const input = qs("#login-password");
    input.type = input.type === "password" ? "text" : "password";
  });
}

function showLogin(message = "") {
  state.authenticated = false;
  stopNotificationPolling();
  if (loginScreen) loginScreen.hidden = false;
  if (appShell) appShell.hidden = true;
  document.body.classList.remove("modal-open");
  if (message) showLoginError(message);
  setTimeout(() => qs("#login-password")?.focus(), 80);
}

function showLoginError(message) {
  if (!loginError) return;
  loginError.textContent = message;
  loginError.hidden = false;
}

function hideLoginError() {
  if (!loginError) return;
  loginError.hidden = true;
  loginError.textContent = "";
}

async function enterApp() {
  state.authenticated = true;
  if (loginScreen) loginScreen.hidden = true;
  if (appShell) appShell.hidden = false;
  hideLoginError();
  startNotificationPolling();
  await loadView(state.view);
}

/* =========================================================
   Navegação
   ========================================================= */

function setupNavigation() {
  qsa("[data-view]").forEach((button) => {
    button.addEventListener("click", () => {
      closeSidebar();
      navigate(button.dataset.view);
    });
  });

  window.addEventListener("hashchange", () => {
    const view = readHash();
    if (view && view !== state.view) {
      state.view = view;
      if (state.authenticated) loadView(view);
    }
  });

  window.addEventListener("popstate", () => {
    const view = readHash();
    if (view && view !== state.view) {
      state.view = view;
      if (state.authenticated) loadView(view);
    }
  });
}

function readHash() {
  const value = window.location.hash.replace(/^#\/?/, "").split("?")[0];
  return VIEWS[value] ? value : "";
}

function navigate(view, params = {}) {
  if (!VIEWS[view]) return;
  state.view = view;
  history.replaceState(null, "", `#${view}`);
  loadView(view, params);
}

function setPage(title, subtitle) {
  const titleNode = qs("#page-title");
  const subtitleNode = qs("#page-subtitle");
  if (titleNode) titleNode.textContent = title;
  if (subtitleNode) subtitleNode.textContent = subtitle;
  const brandName = qs("[data-admin-brand-name]")?.textContent?.trim() || "Ana Lash";
  document.title = `${title} — Painel ${brandName}`;
}

async function loadView(view, params = {}) {
  if (state.loadingView) return;
  state.loadingView = true;

  const config = VIEWS[view] || VIEWS.dashboard;
  qsa("[data-view]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.view === view);
  });
  setPage(config.title, config.subtitle);
  viewContainer?.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: "auto" });

  const ctx = { setPage, navigate };

  try {
    await config.module.mount(viewContainer, ctx, params);
  } catch (error) {
    console.error(error);
    if (viewContainer) {
      viewContainer.innerHTML = `
        <div class="empty-state">
          <span class="empty-icon">${icon("close").outerHTML}</span>
          <h3>Algo deu errado</h3>
          <p>${escapeHtml(error.message || "Não foi possível abrir esta área.")}</p>
          <button class="btn btn-primary" data-reload-view>Recarregar</button>
        </div>
      `;
      viewContainer.querySelector("[data-reload-view]")?.addEventListener("click", () => {
        state.loadingView = false;
        loadView(view);
        return;
      });
    }
  } finally {
    state.loadingView = false;
  }
}

/* =========================================================
   Sidebar mobile
   ========================================================= */

function setupSidebar() {
  qs("#sidebar-toggle")?.addEventListener("click", openSidebar);
  qs("#sidebar-close")?.addEventListener("click", closeSidebar);
  qs("#sidebar-overlay")?.addEventListener("click", closeSidebar);

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && state.sidebarOpen) closeSidebar();
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 960) closeSidebar();
  });
}

function openSidebar() {
  state.sidebarOpen = true;
  qs("#sidebar")?.classList.add("is-open");
  const overlay = qs("#sidebar-overlay");
  if (overlay) overlay.hidden = false;
}

function closeSidebar() {
  state.sidebarOpen = false;
  qs("#sidebar")?.classList.remove("is-open");
  const overlay = qs("#sidebar-overlay");
  if (overlay) overlay.hidden = true;
}

/* =========================================================
   Logout
   ========================================================= */

function setupLogout() {
  qs("#logout-btn")?.addEventListener("click", logout);
  qs("#logout-btn-side")?.addEventListener("click", logout);
}

async function logout() {
  try {
    await api("/api/admin/logout", { method: "POST" });
  } catch {
    // segue para a tela de login mesmo assim
  }
  showLogin();
  history.replaceState(null, "", "#dashboard");
  state.view = "dashboard";
}

/* =========================================================
   Notificações de novos pedidos
   ========================================================= */

function setupNotificationsButton() {
  const button = qs("#notify-btn");
  if (!button) return;
  if (!("Notification" in window)) {
    button.hidden = true;
    return;
  }
  updateNotifyButton();
  button.addEventListener("click", async () => {
    if (Notification.permission === "granted") {
      new Notification("Ana Lash Studio", {
        body: "Notificações já estão ativas neste navegador.",
        icon: "/favicon.svg",
      });
      localStorage.setItem("lash_notify", "1");
      updateNotifyButton();
      return;
    }
    if (Notification.permission === "denied") {
      toast("Libere as notificações nas configurações do navegador.", "error");
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission === "granted") {
      localStorage.setItem("lash_notify", "1");
      new Notification("Notificações ativadas", {
        body: "Você será avisada quando uma cliente solicitar um horário.",
        icon: "/favicon.svg",
      });
      updateNotifyButton();
    } else {
      toast("Permissão de notificação não concedida.", "info");
    }
  });
}

function updateNotifyButton() {
  const button = qs("#notify-btn");
  if (!button || !("Notification" in window)) return;
  const enabled = Notification.permission === "granted";
  button.classList.toggle("is-enabled", enabled);
  button.title = enabled ? "Notificações ativadas" : "Ativar notificações de novos agendamentos";
}

function startNotificationPolling() {
  if (state.notifyTimer) return;
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  if (localStorage.getItem("lash_notify") !== "1") return;

  pollPending(true);
  state.notifyTimer = setInterval(() => pollPending(false), 45000);
}

function stopNotificationPolling() {
  if (state.notifyTimer) {
    clearInterval(state.notifyTimer);
    state.notifyTimer = null;
  }
  state.pendingIds = null;
}

async function pollPending(baseline) {
  try {
    const data = await api("/api/admin/overview");
    const pending = data.recent_pending || [];
    const ids = new Set(pending.map((booking) => booking.id));

    if (!baseline && state.pendingIds) {
      const fresh = pending.filter((booking) => !state.pendingIds.has(booking.id));
      if (fresh.length) {
        const latest = fresh[0];
        new Notification(
          fresh.length === 1 ? "Novo pedido de agendamento" : `${fresh.length} novos pedidos`,
          {
            body:
              fresh.length === 1
                ? `${latest.client_name} · ${latest.service_name} · ${formatDateShort(latest.date)} às ${latest.time}`
                : "Abra o painel para confirmar os novos horários.",
            icon: "/favicon.svg",
            tag: "lash-bookings",
          },
        );
      }
      updatePendingBadge(data.counts?.pending || 0);
    }

    state.pendingIds = ids;
  } catch {
    // silencioso: a tela principal já avisa em caso de erro
  }
}

function updatePendingBadge(total) {
  const badge = qs("#pending-badge");
  if (!badge) return;
  badge.textContent = String(Math.min(99, total));
  badge.hidden = total === 0;
}

/* =========================================================
   Utilitários
   ========================================================= */

function formatDateShort(date) {
  if (!date) return "";
  const [, month, day] = date.split("-");
  return `${day}/${month}`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Garante que erros de módulos não deixem a tela de login visível por engano.
window.addEventListener("unhandledrejection", (event) => {
  if (event.reason instanceof ApiError && event.reason.status === 401 && state.authenticated) {
    showLogin("Sua sessão expirou. Entre novamente.");
  }
});
