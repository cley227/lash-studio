const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const DAY_LABELS = {
  mon: "Segunda",
  tue: "Terça",
  wed: "Quarta",
  thu: "Quinta",
  fri: "Sexta",
  sat: "Sábado",
  sun: "Domingo",
};

const state = {
  site: null,
  step: 1,
  serviceId: null,
  date: "",
  time: "",
  slots: [],
  slotsRequest: 0,
  submitting: false,
  lastBooking: null,
};

const els = {};

document.addEventListener("DOMContentLoaded", init);

async function init() {
  cacheElements();
  setupHeader();
  setupReveal();
  setupLightbox();
  setupYear();
  setupBookingEvents();

  try {
    const data = await api("/api/site");
    state.site = data;
    applySite(data);
  } catch (error) {
    console.error(error);
    showLoadError();
  }
}

function cacheElements() {
  els.header = $("[data-header]");
  els.menuToggle = $("[data-menu-toggle]");
  els.mobileMenu = $("[data-mobile-menu]");
  els.servicesGrid = $("[data-services-grid]");
  els.galleryGrid = $("[data-gallery-grid]");
  els.testimonialsGrid = $("[data-testimonials-grid]");
  els.hoursList = $("[data-hours-list]");
  els.heroBadges = $("[data-hero-badges]");
  els.aboutStats = $("[data-about-stats]");
  els.serviceOptions = $("[data-service-options]");
  els.dateInput = $("[data-date-input]");
  els.slots = $("[data-slots]");
  els.selectedDateLabel = $("[data-selected-date-label]");
  els.bookingSummary = $("[data-booking-summary]");
  els.bookingAlert = $("[data-booking-alert]");
  els.bookingForm = $("[data-booking-form]");
  els.bookingCard = $(".booking-card");
  els.progress = $("[data-progress]");
  els.successDetails = $("[data-success-details]");
  els.confirmWa = $("[data-confirm-wa]");
  els.lightbox = $("[data-lightbox]");
  els.lightboxImg = $("[data-lightbox-img]");
  els.lightboxCaption = $("[data-lightbox-caption]");
}

/* =========================================================
   API e utilidades
   ========================================================= */

async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: "same-origin",
    ...options,
    headers: {
      ...(options.body ? { "content-type": "application/json" } : {}),
      ...(options.headers || {}),
    },
  });

  let data = {};
  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (!response.ok) {
    const error = new Error(data.error || "Não foi possível concluir agora.");
    error.status = response.status;
    error.code = data.code || "";
    throw error;
  }

  return data;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function icon(name, className = "") {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  if (className) svg.setAttribute("class", className);
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `#icon-${name}`);
  svg.append(use);
  return svg;
}

function getPath(object, path) {
  return path.split(".").reduce((value, key) => value?.[key], object);
}

function digits(value) {
  return String(value || "").replace(/\D/g, "");
}

function formatWhatsapp(number) {
  let value = digits(number);
  if (!value) return "";
  if ((value.length === 10 || value.length === 11) && !value.startsWith("55")) {
    value = `55${value}`;
  }
  return value;
}

function formatPrice(cents) {
  const value = Number(cents) || 0;
  const hasCents = value % 100 !== 0;
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  }).format(value / 100);
}

function formatDuration(minutes) {
  const total = Number(minutes) || 0;
  const hours = Math.floor(total / 60);
  const mins = total % 60;
  if (!hours) return `${mins} min`;
  if (!mins) return `${hours}h`;
  return `${hours}h${String(mins).padStart(2, "0")}`;
}

function formatDateLong(date) {
  if (!date) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00Z`));
}

function formatPhone(value) {
  const valueDigits = digits(value).slice(0, 11);
  if (valueDigits.length <= 2) return valueDigits;
  if (valueDigits.length <= 6) return `(${valueDigits.slice(0, 2)}) ${valueDigits.slice(2)}`;
  if (valueDigits.length <= 10) {
    return `(${valueDigits.slice(0, 2)}) ${valueDigits.slice(2, 6)}-${valueDigits.slice(6)}`;
  }
  return `(${valueDigits.slice(0, 2)}) ${valueDigits.slice(2, 7)}-${valueDigits.slice(7)}`;
}

function addDays(date, amount) {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + amount);
  return value.toISOString().slice(0, 10);
}

function weekdayKey(date) {
  const index = new Date(`${date}T12:00:00Z`).getUTCDay();
  return ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][index];
}

function nextOpenDate(today) {
  let date = today;
  for (let index = 0; index < 21; index++) {
    const day = state.site?.schedule?.days?.[weekdayKey(date)];
    if (day && !day.closed) return date;
    date = addDays(date, 1);
  }
  return today;
}

function whatsappUrl(number, message) {
  const target = formatWhatsapp(number);
  if (!target) return "";
  return `https://wa.me/${target}?text=${encodeURIComponent(message || "")}`;
}

/* =========================================================
   Conteúdo do site
   ========================================================= */

function applySite(data) {
  const content = data.content;
  bindTextContent(content);
  applyBrand(content.brand);
  applyColors(content.brand);
  applyLinks(content);
  applySeo(content);
  renderHeroBadges(content.hero.badges || []);
  renderStats(content.about.stats || []);
  renderHours(data.schedule);
  renderServices(data.services || []);
  renderGallery(data.gallery || []);
  renderTestimonials(data.testimonials || []);
  renderBookingServices(data.services || []);
  setupBookingDefaults(data);
}

function bindTextContent(content) {
  $$("[data-text]").forEach((node) => {
    const value = getPath(content, node.dataset.text);
    if (value !== undefined && value !== null) {
      node.textContent = value;
    }
  });
  $$("[data-src]").forEach((node) => {
    const value = getPath(content, node.dataset.src);
    if (value) node.src = value;
  });
}

function applyBrand(brand) {
  const initial = (brand.name || "L").trim().charAt(0).toUpperCase() || "L";
  $$("[data-brand-mark]").forEach((node) => {
    node.textContent = initial;
  });

  const logo = $("[data-logo]");
  if (logo) {
    if (brand.logoUrl) {
      logo.src = brand.logoUrl;
      logo.alt = `${brand.name} ${brand.suffix}`.trim();
      logo.hidden = false;
      $$(".site-header [data-brand-mark]").forEach((node) => {
        node.hidden = true;
      });
    } else {
      logo.hidden = true;
    }
  }
}

function applyColors(brand) {
  const root = document.documentElement;
  if (brand.primaryColor) root.style.setProperty("--primary", brand.primaryColor);
  if (brand.accentColor) root.style.setProperty("--accent", brand.accentColor);
  const meta = $('meta[name="theme-color"]');
  if (meta && brand.primaryColor) meta.setAttribute("content", brand.primaryColor);
}

function applyLinks(content) {
  const message = content.contact.whatsappMessage || "Olá! Vim pelo site e gostaria de agendar um horário.";
  const wa = whatsappUrl(content.brand.whatsapp, message);

  $$("[data-wa-link]").forEach((node) => {
    if (wa) {
      node.href = wa;
      node.target = "_blank";
      node.rel = "noopener";
      node.hidden = false;
    } else {
      node.href = "#contato";
      if (node.classList.contains("whatsapp-float")) node.hidden = true;
    }
  });

  const instagram = content.brand.instagram
    ? `https://instagram.com/${content.brand.instagram.replace(/^@/, "")}`
    : "#contato";
  $$("[data-insta-link]").forEach((node) => {
    node.href = instagram;
    if (content.brand.instagram) {
      node.target = "_blank";
      node.rel = "noopener";
    }
  });

  $$("[data-email-link]").forEach((node) => {
    if (content.brand.email) {
      node.href = `mailto:${content.brand.email}`;
    } else {
      node.href = "#contato";
    }
  });

  const mapsUrl =
    content.contact.mapsUrl ||
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(content.contact.address || "")}`;
  $$("[data-maps-link]").forEach((node) => {
    node.href = mapsUrl;
    if (!content.contact.address) node.hidden = true;
  });
}

function applySeo(content) {
  if (content.seo?.title) document.title = content.seo.title;
  const description = content.seo?.description || content.hero?.subtitle || "";
  const metaDescription = $('meta[name="description"]');
  if (metaDescription) metaDescription.setAttribute("content", description);

  const ogTitle = $('meta[property="og:title"]');
  if (ogTitle) ogTitle.setAttribute("content", content.seo?.title || content.brand.name);
  const ogDescription = $('meta[property="og:description"]');
  if (ogDescription) ogDescription.setAttribute("content", description);

  const heroImage = content.hero?.imageUrl || "/images/hero.jpg";
  const absoluteImage = new URL(heroImage, window.location.origin).href;
  const ogImage = $('meta[property="og:image"]');
  if (ogImage) ogImage.setAttribute("content", absoluteImage);

  const structured = $("#structured-data");
  if (structured) {
    const data = {
      "@context": "https://schema.org",
      "@type": "BeautySalon",
      name: `${content.brand.name} ${content.brand.suffix}`.trim(),
      description,
      image: absoluteImage,
      url: window.location.origin,
      telephone: content.brand.whatsapp ? `+${formatWhatsapp(content.brand.whatsapp)}` : undefined,
      address: content.contact.address
        ? { "@type": "PostalAddress", streetAddress: content.contact.address, addressCountry: "BR" }
        : undefined,
      priceRange: "R$ 80–300",
    };
    structured.textContent = JSON.stringify(data);
  }
}

function renderHeroBadges(badges) {
  if (!els.heroBadges) return;
  els.heroBadges.innerHTML = "";
  badges.forEach((badge) => {
    const item = el("li");
    item.append(icon("check"), document.createTextNode(` ${badge}`));
    els.heroBadges.append(item);
  });
  els.heroBadges.hidden = badges.length === 0;
}

function renderStats(stats) {
  if (!els.aboutStats) return;
  els.aboutStats.innerHTML = "";
  stats.forEach((stat) => {
    const item = el("div");
    item.append(el("strong", null, stat.value), el("span", null, stat.label));
    els.aboutStats.append(item);
  });
}

function renderHours(schedule) {
  if (!els.hoursList) return;
  els.hoursList.innerHTML = "";
  const days = schedule?.days || {};
  Object.entries(DAY_LABELS).forEach(([key, label]) => {
    const day = days[key];
    if (!day) return;
    const item = el("li");
    item.append(
      el("span", null, label),
      el("strong", null, day.closed ? "Fechado" : `${day.open} – ${day.close}`),
    );
    els.hoursList.append(item);
  });
}

function renderServices(services) {
  if (!els.servicesGrid) return;
  els.servicesGrid.innerHTML = "";

  if (!services.length) {
    const message = el("p", "loading-line", "Os serviços serão publicados em breve.");
    els.servicesGrid.append(message);
    return;
  }

  services.forEach((service, index) => {
    const card = el("article", "service-card");
    const number = String(index + 1).padStart(2, "0");
    card.append(el("span", "service-number", number));
    card.append(el("h3", null, service.name));
    if (service.description) card.append(el("p", "service-description", service.description));

    const meta = el("div", "service-meta");
    const price = el("div", "service-price");
    price.append(document.createTextNode(formatPrice(service.price_cents)));
    if (service.duration_min) {
      price.append(el("small", null, ` · ${formatDuration(service.duration_min)}`));
    }
    meta.append(price);

    const duration = el("span", "service-duration");
    duration.append(icon("clock"), document.createTextNode(formatDuration(service.duration_min)));
    meta.append(duration);
    card.append(meta);

    const link = el("a", "service-link");
    link.href = "#agendar";
    link.dataset.bookService = String(service.id);
    link.append(document.createTextNode("Agendar este serviço"), icon("arrow"));
    card.append(link);

    els.servicesGrid.append(card);
  });

  const cta = el("article", "service-card service-card-cta");
  cta.append(el("span", "service-number", "✦"));
  cta.append(el("h3", null, "Não sabe qual escolher?"));
  cta.append(
    el(
      "p",
      "service-description",
      "Me conte o efeito que você deseja e eu te ajudo a encontrar a técnica ideal para o seu olhar.",
    ),
  );
  const ctaLink = el("a", "service-link");
  const ctaUrl = state.site?.content
    ? whatsappUrl(
        state.site.content.brand.whatsapp,
        "Olá! Vim pelo site e gostaria de ajuda para escolher o serviço ideal.",
      )
    : "";
  ctaLink.href = ctaUrl || "#contato";
  if (ctaUrl) {
    ctaLink.target = "_blank";
    ctaLink.rel = "noopener";
  }
  ctaLink.append(document.createTextNode("Falar com o studio"), icon("whatsapp"));
  cta.append(ctaLink);
  els.servicesGrid.append(cta);

  els.servicesGrid.addEventListener("click", (event) => {
    const link = event.target.closest("[data-book-service]");
    if (!link) return;
    event.preventDefault();
    chooseServiceFromCard(Number(link.dataset.bookService));
  });
}

function renderGallery(items) {
  const section = $("#galeria");
  if (!els.galleryGrid) return;
  els.galleryGrid.innerHTML = "";

  if (!items.length) {
    if (section) section.hidden = true;
    return;
  }

  items.forEach((item) => {
    const button = el("button", "gallery-item");
    button.type = "button";
    button.setAttribute("aria-label", `Ampliar foto: ${item.caption || "extensão de cílios"}`);
    const image = document.createElement("img");
    image.src = item.thumb_url || item.image_url;
    image.alt = item.caption || "Extensão de cílios";
    image.loading = "lazy";
    image.decoding = "async";
    image.addEventListener("error", () => {
      button.hidden = true;
    });
    button.append(image);

    if (item.caption) {
      const caption = el("span", "gallery-caption");
      caption.append(document.createTextNode(item.caption), icon("arrow"));
      button.append(caption);
    }

    button.addEventListener("click", () => openLightbox(item));
    els.galleryGrid.append(button);
  });
}

function renderTestimonials(items) {
  const section = $("#depoimentos");
  if (!els.testimonialsGrid) return;
  els.testimonialsGrid.innerHTML = "";

  if (!items.length) {
    if (section) section.hidden = true;
    return;
  }

  items.forEach((item) => {
    const card = el("article", "testimonial-card");
    const stars = el("div", "stars");
    stars.setAttribute("aria-label", `Avaliação ${item.rating} de 5`);
    for (let index = 0; index < 5; index++) {
      const star = el("span", index < item.rating ? "is-on" : "", "★");
      stars.append(star);
    }
    card.append(stars);
    card.append(el("p", "testimonial-text", `“${item.text}”`));

    const author = el("div", "testimonial-author");
    author.append(el("strong", null, item.name));
    if (item.service) author.append(el("span", null, item.service));
    card.append(author);
    els.testimonialsGrid.append(card);
  });
}

/* =========================================================
   Agendamento
   ========================================================= */

function renderBookingServices(services) {
  if (!els.serviceOptions) return;
  els.serviceOptions.innerHTML = "";
  state.serviceId = null;

  if (!services.length) {
    els.serviceOptions.append(
      el("p", "slots-empty", "Os agendamentos estão temporariamente fechados. Fale com o studio pelo WhatsApp."),
    );
    return;
  }

  services.forEach((service) => {
    const label = el("label", "service-option");
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "service_id";
    input.value = String(service.id);
    label.append(input);

    const mark = el("span", "service-option-mark");
    label.append(mark);

    const body = el("span", "service-option-body");
    body.append(el("strong", null, service.name));
    body.append(el("span", null, `${formatDuration(service.duration_min)} · desenho personalizado`));
    label.append(body);

    label.append(el("span", "service-option-price", formatPrice(service.price_cents)));
    els.serviceOptions.append(label);
  });
}

function setupBookingDefaults(data) {
  if (!els.dateInput) return;
  els.dateInput.min = data.today;
  els.dateInput.max = data.max_date;
  els.dateInput.value = "";

  if (!data.services?.length) {
    const nextButton = $('[data-next-step="1"]');
    if (nextButton) nextButton.disabled = true;
  }
}

function setupBookingEvents() {
  if (els.serviceOptions) {
    els.serviceOptions.addEventListener("change", (event) => {
      const input = event.target.closest('input[name="service_id"]');
      if (!input) return;
      state.serviceId = Number(input.value);
      const nextButton = $('[data-next-step="1"]');
      if (nextButton) nextButton.disabled = false;
    });
  }

  $$('[data-next-step="1"]').forEach((button) => {
    button.addEventListener("click", () => {
      if (!state.serviceId) {
        showBookingAlert("Escolha um serviço para continuar.");
        return;
      }
      goToStep(2);
    });
  });

  $$('[data-next-step="2"]').forEach((button) => {
    button.addEventListener("click", () => {
      if (!state.date || !state.time) {
        showBookingAlert("Escolha uma data e um horário para continuar.");
        return;
      }
      goToStep(3);
    });
  });

  $$("[data-back-step]").forEach((button) => {
    button.addEventListener("click", () => {
      const target = Number(button.dataset.backStep);
      goToStep(target);
    });
  });

  if (els.dateInput) {
    els.dateInput.addEventListener("change", () => {
      state.time = "";
      updateSlotSelection();
      updateNextButton(2);
      loadSlots(els.dateInput.value);
    });
  }

  if (els.slots) {
    els.slots.addEventListener("click", (event) => {
      const button = event.target.closest(".slot");
      if (!button) return;
      state.time = button.dataset.time;
      updateSlotSelection();
      updateNextButton(2);
    });
  }

  if (els.bookingForm) {
    els.bookingForm.addEventListener("submit", submitBooking);
  }

  const phoneInput = $("[data-phone]");
  if (phoneInput) {
    phoneInput.addEventListener("input", () => {
      const formatted = formatPhone(phoneInput.value);
      if (phoneInput.value !== formatted) phoneInput.value = formatted;
    });
  }

  $("[data-new-booking]")?.addEventListener("click", resetBooking);
}

function chooseServiceFromCard(serviceId) {
  const input = document.querySelector(`input[name="service_id"][value="${serviceId}"]`);
  if (input) {
    input.checked = true;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }
  document.getElementById("agendar")?.scrollIntoView({ behavior: "smooth", block: "start" });
  goToStep(2);
}

function goToStep(step) {
  if (!state.site) return;
  hideBookingAlert();

  if (step === 2) {
    if (!state.date) {
      const initial = nextOpenDate(state.site.today);
      state.date = initial;
      els.dateInput.value = initial;
      loadSlots(initial, { autoAdvance: true });
    } else if (!state.slots.length) {
      loadSlots(state.date);
    }
  }

  if (step === 3) {
    updateSummary();
  }

  state.step = step;
  $$("[data-booking-step]").forEach((panel) => {
    panel.hidden = Number(panel.dataset.bookingStep) !== step;
  });

  updateProgress(step);

  const heading = $(`[data-booking-step="${step}"] h3`);
  if (heading) {
    heading.setAttribute("tabindex", "-1");
    heading.focus({ preventScroll: true });
  }

  if (step === 4) {
    els.progress.hidden = true;
  } else {
    els.progress.hidden = false;
  }
}

function updateProgress(step) {
  $$("[data-progress-step]").forEach((node) => {
    const value = Number(node.dataset.progressStep);
    node.classList.toggle("is-active", value === step);
    node.classList.toggle("is-done", value < step);
  });
}

async function loadSlots(date, options = {}) {
  if (!date || !state.serviceId) return;
  const { autoAdvance = false, attempt = 0 } = options;

  const requestId = ++state.slotsRequest;
  state.slots = [];
  state.time = "";
  updateSlotSelection();
  updateNextButton(2);

  els.slots.innerHTML = "";
  const loading = el("div", "slots-loading");
  loading.append(el("span", "spinner"), document.createTextNode("Buscando horários…"));
  els.slots.append(loading);

  const label = els.selectedDateLabel;
  if (label) label.textContent = formatDateLong(date);

  try {
    const data = await api(
      `/api/availability?service_id=${encodeURIComponent(state.serviceId)}&date=${encodeURIComponent(date)}`,
    );
    if (requestId !== state.slotsRequest) return;

    // Ao abrir a agenda, pula automaticamente dias sem horário para
    // mostrar a primeira data realmente disponível.
    if (
      autoAdvance &&
      !data.slots?.length &&
      attempt < 8 &&
      data.reason !== "past" &&
      data.reason !== "max_advance"
    ) {
      const next = addDays(date, 1);
      if (next <= state.site.max_date) {
        state.date = next;
        els.dateInput.value = next;
        return loadSlots(next, { autoAdvance: true, attempt: attempt + 1 });
      }
    }

    renderAvailability(data);
  } catch (error) {
    if (requestId !== state.slotsRequest) return;
    els.slots.innerHTML = "";
    els.slots.append(el("p", "slots-empty", error.message || "Não foi possível carregar os horários."));
  }
}

function renderAvailability(data) {
  state.slots = data.slots || [];
  els.slots.innerHTML = "";

  if (data.closed) {
    els.slots.append(el("p", "slots-empty", "O studio está fechado nesse dia. Escolha outra data."));
    updateNextButton(2);
    return;
  }

  if (!state.slots.length) {
    let message = "Não há horários livres nesse dia. Tente outra data.";
    if (data.reason === "past") message = "Essa data já passou. Escolha uma data futura.";
    if (data.reason === "max_advance") message = "Essa data está além do período de agendamento.";
    els.slots.append(el("p", "slots-empty", message));
    updateNextButton(2);
    return;
  }

  state.slots.forEach((time) => {
    const button = el("button", "slot", time);
    button.type = "button";
    button.dataset.time = time;
    els.slots.append(button);
  });
  updateSlotSelection();
  updateNextButton(2);
}

function updateSlotSelection() {
  $$(".slot", els.slots).forEach((button) => {
    button.classList.toggle("is-selected", button.dataset.time === state.time);
    button.setAttribute("aria-pressed", button.dataset.time === state.time ? "true" : "false");
  });
}

function updateNextButton(step) {
  if (step === 1) {
    const button = $('[data-next-step="1"]');
    if (button) button.disabled = !state.serviceId;
  }
  if (step === 2) {
    const button = $('[data-next-step="2"]');
    if (button) button.disabled = !state.date || !state.time;
  }
}

function selectedService() {
  return state.site?.services?.find((service) => service.id === state.serviceId) || null;
}

function updateSummary() {
  if (!els.bookingSummary) return;
  const service = selectedService();
  els.bookingSummary.innerHTML = "";
  if (!service) return;

  els.bookingSummary.append(el("strong", null, service.name));
  const details = `${formatDateLong(state.date)} às ${state.time} · ${formatDuration(service.duration_min)} · ${formatPrice(service.price_cents)}`;
  els.bookingSummary.append(el("span", null, details));
}

async function submitBooking(event) {
  event.preventDefault();
  if (state.submitting) return;

  hideBookingAlert();

  if (!state.serviceId || !state.date || !state.time) {
    showBookingAlert("Volte e escolha o serviço, a data e o horário.");
    return;
  }

  if (!els.bookingForm.checkValidity()) {
    els.bookingForm.reportValidity();
    return;
  }

  const formData = new FormData(els.bookingForm);
  const phone = digits(formData.get("client_phone"));
  if (phone.length < 10) {
    showBookingAlert("Informe um WhatsApp válido com DDD.");
    $('[name="client_phone"]')?.focus();
    return;
  }

  const payload = {
    service_id: state.serviceId,
    date: state.date,
    time: state.time,
    client_name: String(formData.get("client_name") || "").trim(),
    client_phone: phone,
    client_email: String(formData.get("client_email") || "").trim(),
    notes: String(formData.get("notes") || "").trim(),
    consent: formData.get("consent") === "on",
    website: String(formData.get("website") || ""),
  };

  state.submitting = true;
  const submitButton = $("[data-submit]");
  const originalLabel = submitButton?.innerHTML;
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = "Enviando…";
  }

  try {
    const data = await api("/api/bookings", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    state.lastBooking = data.booking;
    showSuccess(data);
  } catch (error) {
    if (error.status === 409) {
      goToStep(2);
      loadSlots(state.date);
      showBookingAlert("Esse horário acabou de ser reservado. Escolha outro, por favor.");
    } else {
      showBookingAlert(error.message || "Não foi possível enviar seu pedido. Tente novamente.");
    }
  } finally {
    state.submitting = false;
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.innerHTML = originalLabel;
    }
  }
}

function showSuccess(data) {
  const booking = data.booking;
  state.step = 4;
  hideBookingAlert();
  $$("[data-booking-step]").forEach((panel) => {
    panel.hidden = Number(panel.dataset.bookingStep) !== 4;
  });
  els.progress.hidden = true;

  els.successDetails.innerHTML = "";
  const list = document.createElement("dl");
  const rows = [
    ["Código", booking.code],
    ["Serviço", booking.service_name],
    ["Data", formatDateLong(booking.date)],
    ["Horário", booking.time],
    ["Status", "Aguardando confirmação"],
  ];
  rows.forEach(([label, value]) => {
    const row = document.createElement("div");
    row.append(el("dt", null, label), el("dd", null, value));
    list.append(row);
  });
  els.successDetails.append(list);

  if (data.whatsapp_url) {
    els.confirmWa.href = data.whatsapp_url;
    els.confirmWa.hidden = false;
  } else {
    els.confirmWa.hidden = true;
  }

  $(".booking-card")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function resetBooking() {
  state.step = 1;
  state.serviceId = null;
  state.date = "";
  state.time = "";
  state.slots = [];
  state.lastBooking = null;

  els.bookingForm.reset();
  $$('input[name="service_id"]').forEach((input) => {
    input.checked = false;
  });
  els.dateInput.value = "";
  els.slots.innerHTML = "";
  els.selectedDateLabel.textContent = "";
  els.bookingSummary.innerHTML = "";
  hideBookingAlert();
  updateNextButton(1);
  updateNextButton(2);
  goToStep(1);
  els.bookingCard?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function showBookingAlert(message) {
  if (!els.bookingAlert) return;
  els.bookingAlert.textContent = message;
  els.bookingAlert.hidden = false;
  els.bookingAlert.classList.remove("is-success");
}

function hideBookingAlert() {
  if (!els.bookingAlert) return;
  els.bookingAlert.hidden = true;
  els.bookingAlert.textContent = "";
}

/* =========================================================
   Interface
   ========================================================= */

function setupHeader() {
  if (!els.header) return;

  const updateScroll = () => {
    els.header.classList.toggle("is-scrolled", window.scrollY > 24);
  };
  updateScroll();
  window.addEventListener("scroll", updateScroll, { passive: true });

  const closeMenu = () => {
    els.header.classList.remove("menu-open");
    document.body.classList.remove("menu-open");
    els.mobileMenu.hidden = true;
    els.menuToggle.setAttribute("aria-expanded", "false");
    els.menuToggle.setAttribute("aria-label", "Abrir menu");
  };

  els.menuToggle?.addEventListener("click", () => {
    const open = !els.header.classList.contains("menu-open");
    els.header.classList.toggle("menu-open", open);
    document.body.classList.toggle("menu-open", open);
    els.mobileMenu.hidden = !open;
    els.menuToggle.setAttribute("aria-expanded", String(open));
    els.menuToggle.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
  });

  $$("#mobile-menu a").forEach((link) => link.addEventListener("click", closeMenu));
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu();
  });
  window.addEventListener("resize", () => {
    if (window.innerWidth > 900) closeMenu();
  });
}

function setupReveal() {
  const nodes = $$(".reveal");
  if (!nodes.length) return;

  if (
    !("IntersectionObserver" in window) ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    nodes.forEach((node) => node.classList.add("is-visible"));
    return;
  }

  document.documentElement.classList.add("reveal-enabled");
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    },
    { threshold: 0.12, rootMargin: "0px 0px -40px 0px" },
  );

  nodes.forEach((node) => observer.observe(node));
}

function openLightbox(item) {
  if (!els.lightbox) return;
  els.lightboxImg.src = item.image_url || item.thumb_url;
  els.lightboxImg.alt = item.caption || "Extensão de cílios";
  els.lightboxCaption.textContent = item.caption || "";
  if (typeof els.lightbox.showModal === "function") {
    els.lightbox.showModal();
    document.body.style.overflow = "hidden";
  }
}

function setupLightbox() {
  if (!els.lightbox) return;
  const close = () => {
    els.lightbox.close();
    document.body.style.overflow = "";
    els.lightboxImg.src = "";
  };
  $("[data-lightbox-close]")?.addEventListener("click", close);
  els.lightbox.addEventListener("close", () => {
    document.body.style.overflow = "";
    els.lightboxImg.src = "";
  });
  els.lightbox.addEventListener("click", (event) => {
    if (event.target === els.lightbox) close();
  });
}

function setupYear() {
  $$("[data-year]").forEach((node) => {
    node.textContent = new Date().getFullYear();
  });
}

function showLoadError() {
  if (els.servicesGrid) {
    els.servicesGrid.innerHTML = "";
    els.servicesGrid.append(
      el("p", "loading-line", "Não foi possível carregar os serviços agora. Recarregue a página ou fale com o studio."),
    );
  }
  if (els.galleryGrid) {
    els.galleryGrid.innerHTML = "";
    els.galleryGrid.append(el("p", "loading-line", "Não foi possível carregar a galeria agora."));
  }
  if (els.testimonialsGrid) {
    els.testimonialsGrid.innerHTML = "";
  }
  showBookingAlert("Não foi possível carregar a agenda agora. Recarregue a página, por favor.");
}
