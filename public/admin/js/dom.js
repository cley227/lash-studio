let modalCount = 0;

export const qs = (selector, root = document) => root.querySelector(selector);
export const qsa = (selector, root = document) => [...root.querySelectorAll(selector)];

export function el(tag, className = "", text = null) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

export function icon(name, className = "") {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  if (className) svg.setAttribute("class", className);
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `#i-${name}`);
  svg.append(use);
  return svg;
}

export function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatMoney(cents) {
  const value = Number(cents) || 0;
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: value % 100 ? 2 : 0,
    maximumFractionDigits: value % 100 ? 2 : 0,
  }).format(value / 100);
}

export function formatMoneyInput(cents) {
  return ((Number(cents) || 0) / 100).toFixed(2).replace(".", ",");
}

export function parseMoney(value) {
  const raw = String(value || "").replace(/[^\d,.-]/g, "").trim();
  if (!raw) return 0;
  let normalized;
  if (raw.includes(",")) {
    normalized = raw.replace(/\./g, "").replace(",", ".");
  } else {
    normalized = raw;
  }
  const number = Number(normalized);
  return Number.isFinite(number) ? Math.max(0, Math.round(number * 100)) : 0;
}

export function formatDuration(minutes) {
  const total = Number(minutes) || 0;
  const hours = Math.floor(total / 60);
  const mins = total % 60;
  if (!hours) return `${mins} min`;
  if (!mins) return `${hours}h`;
  return `${hours}h${String(mins).padStart(2, "0")}`;
}

export function formatDateBR(date) {
  if (!date) return "";
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}

export function formatDateLong(date) {
  if (!date) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00Z`));
}

export function formatMonthShort(date) {
  if (!date) return "";
  const value = new Date(`${date}T12:00:00Z`);
  return new Intl.DateTimeFormat("pt-BR", { month: "short", timeZone: "UTC" })
    .format(value)
    .replace(".", "")
    .toUpperCase();
}

export function formatPhone(value) {
  const digits = String(value || "").replace(/\D/g, "").slice(-11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function onlyDigits(value) {
  return String(value || "").replace(/\D/g, "");
}

export function formatPhoneInput(value) {
  const digits = onlyDigits(value).slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function whatsappUrl(phone, message = "") {
  let digits = onlyDigits(phone);
  if (!digits) return "";
  if ((digits.length === 10 || digits.length === 11) && !digits.startsWith("55")) {
    digits = `55${digits}`;
  }
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function todayISO() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

export function addDays(date, amount) {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + amount);
  return value.toISOString().slice(0, 10);
}

export function truncate(value, max = 80) {
  const text = String(value || "");
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export function initials(name) {
  return String(name || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
}

export function statusLabel(status) {
  return (
    {
      pending: "Pendente",
      confirmed: "Confirmado",
      completed: "Concluído",
      cancelled: "Cancelado",
    }[status] || status
  );
}

export function statusBadge(status) {
  return `<span class="badge badge-${status}">${statusLabel(status)}</span>`;
}

export function toast(message, type = "success") {
  const container = qs("#toast-container");
  if (!container) return;
  const node = document.createElement("div");
  node.className = `toast is-${type}`;
  node.append(icon(type === "error" ? "close" : type === "info" ? "sparkle" : "check"));
  node.append(el("span", "", message));
  container.append(node);
  setTimeout(() => {
    node.classList.add("is-leaving");
    setTimeout(() => node.remove(), 250);
  }, 4200);
}

export function openModal({ title, subtitle = "", body = "", footer = "", wide = false, onClose = null }) {
  const root = qs("#modal-root");
  const backdrop = el("div", "modal-backdrop");
  const modal = el("div", `modal${wide ? " modal-wide" : ""}`);
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-label", title);

  const head = el("div", "modal-head");
  const heading = el("div");
  heading.append(el("h2", "", title));
  if (subtitle) heading.append(el("p", "", subtitle));
  const close = el("button", "modal-close");
  close.type = "button";
  close.setAttribute("aria-label", "Fechar");
  close.append(icon("close"));
  head.append(heading, close);

  const bodyNode = el("div", "modal-body");
  if (typeof body === "string") bodyNode.innerHTML = body;
  else bodyNode.append(body);

  const footNode = el("div", "modal-foot");
  if (typeof footer === "string") footNode.innerHTML = footer;
  else if (footer) footNode.append(footer);
  else footNode.hidden = true;

  modal.append(head, bodyNode, footNode);
  backdrop.append(modal);
  root.append(backdrop);
  lockScroll();

  let closed = false;
  const closeModal = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener("keydown", onKey);
    backdrop.remove();
    unlockScroll();
    onClose?.();
  };

  const onKey = (event) => {
    if (event.key === "Escape") closeModal();
  };

  close.addEventListener("click", closeModal);
  backdrop.addEventListener("click", (event) => {
    if (event.target === backdrop) closeModal();
  });
  document.addEventListener("keydown", onKey);

  setTimeout(() => {
    const focusable = modal.querySelector("input, textarea, select, button:not(.modal-close)");
    focusable?.focus();
  }, 40);

  return { root: backdrop, modal, body: bodyNode, footer: footNode, close: closeModal };
}

export function confirmDialog({
  title = "Confirmar ação",
  message = "",
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  danger = false,
  iconName = "trash",
}) {
  return new Promise((resolve) => {
    const root = qs("#confirm-root");
    const backdrop = el("div", "modal-backdrop");
    const box = el("div", "confirm-box");
    box.setAttribute("role", "alertdialog");
    box.setAttribute("aria-modal", "true");

    const iconWrap = el("div", "confirm-icon");
    iconWrap.append(icon(iconName));
    box.append(iconWrap);
    box.append(el("h2", "", title));
    if (message) box.append(el("p", "", message));

    const actions = el("div", "confirm-actions");
    const cancel = el("button", "btn btn-outline", cancelLabel);
    cancel.type = "button";
    const confirm = el("button", `btn ${danger ? "btn-danger" : "btn-primary"}`, confirmLabel);
    confirm.type = "button";
    actions.append(cancel, confirm);
    box.append(actions);
    backdrop.append(box);
    root.append(backdrop);
    lockScroll();

    let done = false;
    const finish = (value) => {
      if (done) return;
      done = true;
      document.removeEventListener("keydown", onKey);
      backdrop.remove();
      unlockScroll();
      resolve(value);
    };
    const onKey = (event) => {
      if (event.key === "Escape") finish(false);
      if (event.key === "Enter") finish(true);
    };
    cancel.addEventListener("click", () => finish(false));
    confirm.addEventListener("click", () => finish(true));
    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop) finish(false);
    });
    document.addEventListener("keydown", onKey);
    setTimeout(() => confirm.focus(), 40);
  });
}

export async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
    toast("Copiado para a área de transferência.", "info");
    return true;
  } catch {
    toast("Não foi possível copiar automaticamente.", "error");
    return false;
  }
}

export function downloadCsv(filename, rows) {
  if (!rows?.length) {
    toast("Não há dados para exportar.", "info");
    return;
  }
  const header = Object.keys(rows[0]);
  const lines = [
    header.join(";"),
    ...rows.map((row) =>
      header
        .map((key) => {
          const value = String(row[key] ?? "").replace(/"/g, '""').replace(/\r?\n/g, " ");
          return `"${value}"`;
        })
        .join(";"),
    ),
  ];
  const blob = new Blob([`\ufeff${lines.join("\r\n")}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function debounce(fn, wait = 300) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

function lockScroll() {
  modalCount += 1;
  document.body.classList.add("modal-open");
}

function unlockScroll() {
  modalCount = Math.max(0, modalCount - 1);
  if (modalCount === 0) document.body.classList.remove("modal-open");
}
