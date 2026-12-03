import { api } from "../api.js";
import { uploadSiteImage } from "../media.js";
import { esc, icon, toast } from "../dom.js";

const state = {
  content: null,
  container: null,
  saving: false,
};

export async function mount(container, ctx) {
  state.container = container;
  ctx.setPage("Conteúdo do site", "Edite textos, cores, imagens e informações de contato.");
  await load();
}

async function load() {
  state.container.innerHTML = `<div class="loading-panel"><span class="spinner"></span> Carregando conteúdo…</div>`;
  try {
    const data = await api("/api/admin/content");
    state.content = data.content;
    render();
  } catch (error) {
    state.container.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">${icon("layout").outerHTML}</span>
        <h3>Não foi possível carregar</h3>
        <p>${esc(error.message)}</p>
        <button class="btn btn-primary" data-retry>Recarregar</button>
      </div>
    `;
    state.container.querySelector("[data-retry]")?.addEventListener("click", load);
  }
}

function textField(label, key, value, { hint = "", maxlength = 200, placeholder = "", type = "text" } = {}) {
  return `
    <label class="field">
      <span>${esc(label)}${hint ? ` <small>${esc(hint)}</small>` : ""}</span>
      <input type="${type}" data-field="${key}" maxlength="${maxlength}" value="${esc(value)}" placeholder="${esc(placeholder)}" />
    </label>
  `;
}

function areaField(label, key, value, { hint = "", maxlength = 2500, rows = 4 } = {}) {
  return `
    <label class="field">
      <span>${esc(label)}${hint ? ` <small>${esc(hint)}</small>` : ""}</span>
      <textarea data-field="${key}" maxlength="${maxlength}" rows="${rows}">${esc(value)}</textarea>
    </label>
  `;
}

function imagePicker(key, url, { title, hint, fallback = "", removable = false }) {
  return `
    <div class="field">
      <span>${esc(title)}</span>
      <div class="media-picker">
        <div class="media-preview" data-preview="${key}">
          ${
            url
              ? `<img src="${esc(url)}" alt="Prévia da imagem" />`
              : `<span class="media-placeholder">${icon("image").outerHTML}</span>`
          }
        </div>
        <div class="media-controls">
          <strong>Imagem atual</strong>
          <span>${esc(hint)}</span>
          <label class="btn btn-outline btn-sm">
            ${icon("upload").outerHTML} Enviar imagem
            <input type="file" accept="image/jpeg,image/png,image/webp" data-upload="${key}" data-fallback="${esc(fallback)}" />
          </label>
          ${
            removable
              ? `<button type="button" class="btn btn-ghost btn-sm" data-remove-image="${key}">Remover</button>`
              : ""
          }
        </div>
        <input type="hidden" data-field="${key}" value="${esc(url)}" />
      </div>
    </div>
  `;
}

function sectionCard(iconName, title, description, fields) {
  return `
    <section class="form-section">
      <div class="form-section-head">
        <span class="form-section-icon">${icon(iconName).outerHTML}</span>
        <div>
          <h2>${esc(title)}</h2>
          <p>${esc(description)}</p>
        </div>
      </div>
      ${fields}
    </section>
  `;
}

function render() {
  const c = state.content;
  const container = state.container;

  container.innerHTML = `
    <div class="content-layout">
      <form class="content-main" id="content-form" novalidate>
        ${sectionCard(
          "sparkle",
          "Marca e identidade",
          "Nome, contatos, cores e logotipo do studio.",
          `
            <div class="field-row">
              ${textField("Nome da marca", "brand.name", c.brand.name, { maxlength: 40, placeholder: "Ana Lash" })}
              ${textField("Complemento do nome", "brand.suffix", c.brand.suffix, { maxlength: 40, placeholder: "Lash Studio" })}
            </div>
            ${textField("Frase da marca", "brand.tagline", c.brand.tagline, { maxlength: 140, hint: "aparece no rodapé" })}
            <div class="field-row">
              ${textField("WhatsApp", "brand.whatsapp", c.brand.whatsapp, { hint: "com DDI e DDD", maxlength: 20, placeholder: "5511999999999" })}
              ${textField("Instagram", "brand.instagram", c.brand.instagram, { hint: "somente o @", maxlength: 80, placeholder: "seu.studio" })}
            </div>
            ${textField("E-mail", "brand.email", c.brand.email, { type: "email", maxlength: 120, placeholder: "contato@studio.com" })}
            <div class="field-row" style="margin-top:14px">
              <div class="field" style="margin-top:0">
                <span>Cor principal</span>
                <div class="color-row">
                  <input type="color" data-color-picker="brand.primaryColor" value="${esc(c.brand.primaryColor)}" aria-label="Selecionar cor principal" />
                  <input type="text" data-field="brand.primaryColor" maxlength="7" value="${esc(c.brand.primaryColor)}" />
                </div>
              </div>
              <div class="field" style="margin-top:0">
                <span>Cor de destaque</span>
                <div class="color-row">
                  <input type="color" data-color-picker="brand.accentColor" value="${esc(c.brand.accentColor)}" aria-label="Selecionar cor de destaque" />
                  <input type="text" data-field="brand.accentColor" maxlength="7" value="${esc(c.brand.accentColor)}" />
                </div>
              </div>
            </div>
            ${imagePicker("brand.logoUrl", c.brand.logoUrl, {
              title: "Logotipo",
              hint: "PNG com fundo transparente ou imagem horizontal",
              removable: true,
            })}
          `,
        )}

        ${sectionCard(
          "layout",
          "Seção inicial",
          "A primeira coisa que a cliente vê ao abrir o site.",
          `
            ${textField("Linha superior", "hero.eyebrow", c.hero.eyebrow, { hint: "ex.: Extensão de cílios · São Paulo", maxlength: 100 })}
            <div class="field-row">
              ${textField("Título", "hero.title", c.hero.title, { maxlength: 90 })}
              ${textField("Trecho em destaque", "hero.highlight", c.hero.highlight, { maxlength: 90, hint: "aparece em itálico dourado" })}
            </div>
            ${areaField("Subtítulo", "hero.subtitle", c.hero.subtitle, { maxlength: 500, rows: 3 })}
            <div class="field-row">
              ${textField("Botão principal", "hero.ctaPrimary", c.hero.ctaPrimary, { maxlength: 50 })}
              ${textField("Botão secundário", "hero.ctaSecondary", c.hero.ctaSecondary, { maxlength: 50 })}
            </div>
            <div class="field">
              <span>Destaques <small>até 4 itens curtos</small></span>
              <div class="badges-editor">
                ${Array.from({ length: 4 })
                  .map(
                    (_, index) => `
                    <input type="text" data-badge="${index}" maxlength="60" value="${esc(c.hero.badges[index] || "")}" placeholder="Ex.: Desenho personalizado" />
                  `,
                  )
                  .join("")}
              </div>
            </div>
            ${imagePicker("hero.imageUrl", c.hero.imageUrl, {
              title: "Foto principal",
              hint: "Foto vertical, rosto ou olhar em destaque",
              fallback: "/images/hero.jpg",
            })}
          `,
        )}

        ${sectionCard(
          "user",
          "Sobre o studio",
          "Conte a história e o diferencial do seu atendimento.",
          `
            ${textField("Linha superior", "about.eyebrow", c.about.eyebrow, { maxlength: 100 })}
            ${textField("Título", "about.title", c.about.title, { maxlength: 120 })}
            ${areaField("Texto", "about.text", c.about.text, { maxlength: 2500, rows: 6 })}
            ${textField("Assinatura", "about.signature", c.about.signature, { maxlength: 100, hint: "ex.: — Ana Clara, lash artist" })}
            <div class="field">
              <span>Números do studio <small>até 4</small></span>
              <div class="stats-editor">
                ${Array.from({ length: 4 })
                  .map((_, index) => {
                    const stat = c.about.stats[index] || { value: "", label: "" };
                    return `
                      <div class="stat-edit-row">
                        <input type="text" data-stat-value="${index}" maxlength="24" value="${esc(stat.value)}" placeholder="+500" aria-label="Número ${index + 1}" />
                        <input type="text" data-stat-label="${index}" maxlength="50" value="${esc(stat.label)}" placeholder="olhares transformados" aria-label="Legenda ${index + 1}" />
                      </div>
                    `;
                  })
                  .join("")}
              </div>
            </div>
            ${imagePicker("about.imageUrl", c.about.imageUrl, {
              title: "Foto da seção sobre",
              hint: "Ambiente do studio ou momento de atendimento",
              fallback: "/images/about.jpg",
            })}
          `,
        )}

        ${sectionCard(
          "image",
          "Galeria",
          "Título e chamada da seção de portfólio.",
          sectionFields("services", c) +
            sectionFields("gallery", c) +
            sectionFields("testimonials", c) +
            sectionFields("contact", c),
        )}

        ${sectionCard(
          "calendar",
          "Agendamento",
          "Textos da área onde a cliente escolhe o horário.",
          `
            ${textField("Linha superior", "booking.eyebrow", c.booking.eyebrow, { maxlength: 100 })}
            ${textField("Título", "booking.title", c.booking.title, { maxlength: 120 })}
            ${areaField("Subtítulo", "booking.subtitle", c.booking.subtitle, { maxlength: 600, rows: 3 })}
            ${areaField("Aviso importante", "booking.notice", c.booking.notice, { maxlength: 1200, rows: 4 })}
          `,
        )}

        ${sectionCard(
          "whatsapp",
          "Contato e localização",
          "Endereço, mapa e mensagem pré-preenchida do WhatsApp.",
          `
            ${textField("Endereço", "contact.address", c.contact.address, { maxlength: 220 })}
            ${textField("Link do mapa", "contact.mapsUrl", c.contact.mapsUrl, { hint: "cole o link do Google Maps", maxlength: 600 })}
            ${areaField("Mensagem do WhatsApp", "contact.whatsappMessage", c.contact.whatsappMessage, { maxlength: 600, rows: 3 })}
          `,
        )}

        ${sectionCard(
          "search",
          "Rodapé e busca",
          "Texto do rodapé e informações que aparecem no Google.",
          `
            ${textField("Texto do rodapé", "footer.text", c.footer.text, { maxlength: 300 })}
            <div class="divider"></div>
            <p class="help-text" style="margin-bottom:8px">SEO — como o site aparece nos mecanismos de busca</p>
            ${textField("Título da página", "seo.title", c.seo.title, { maxlength: 140 })}
            ${areaField("Descrição da página", "seo.description", c.seo.description, { maxlength: 320, rows: 3 })}
          `,
        )}
      </form>

      <aside>
        <div class="save-bar">
          <h3>Pronto para publicar?</h3>
          <p>As alterações são aplicadas ao site imediatamente após salvar. Revise as informações de contato antes.</p>
          <div class="content-actions">
            <button class="btn btn-primary" id="save-content" type="button" form="content-form">${icon("check").outerHTML} Salvar alterações</button>
            <a class="btn btn-outline" href="/" target="_blank" rel="noopener">${icon("external").outerHTML} Ver site</a>
          </div>
          <div class="content-preview">
            ${icon("sparkle").outerHTML}
            <span>Dica: use frases curtas e diretas. Você pode editar tudo quantas vezes quiser.</span>
          </div>
        </div>
      </aside>
    </div>
  `;

  bind();
}

function sectionFields(key, content) {
  const labels = {
    services: "Serviços",
    gallery: "Galeria",
    testimonials: "Depoimentos",
    contact: "Contato",
  };
  const section = content.sections[key];
  return `
    <div class="divider"></div>
    <p class="help-text" style="margin-bottom:2px;font-weight:500;color:var(--ink)">Seção: ${labels[key]}</p>
    <div class="field-row">
      ${textField("Linha superior", `sections.${key}.eyebrow`, section.eyebrow, { maxlength: 100 })}
      ${textField("Título", `sections.${key}.title`, section.title, { maxlength: 120 })}
    </div>
    ${areaField("Subtítulo", `sections.${key}.subtitle`, section.subtitle, { maxlength: 400, rows: 2 })}
  `;
}

function bind() {
  const container = state.container;
  const form = container.querySelector("#content-form");

  container.querySelector("#save-content")?.addEventListener("click", save);

  container.querySelectorAll("[data-color-picker]").forEach((picker) => {
    const key = picker.dataset.colorPicker;
    const textInput = form.querySelector(`[data-field="${key}"]`);
    picker.addEventListener("input", () => {
      textInput.value = picker.value;
    });
    textInput.addEventListener("input", () => {
      if (/^#[0-9a-f]{6}$/i.test(textInput.value)) picker.value = textInput.value;
    });
  });

  container.querySelectorAll("[data-upload]").forEach((input) => {
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      input.value = "";
      if (!file) return;
      const key = input.dataset.upload;
      const label = input.closest(".btn");
      const original = label.innerHTML;
      label.textContent = "Enviando…";
      try {
        const data = await uploadSiteImage(file, {
          maxWidth: key === "brand.logoUrl" ? 900 : 1800,
          maxHeight: key === "brand.logoUrl" ? 400 : 1800,
          quality: 0.9,
          keepPng: key === "brand.logoUrl",
        });
        setField(key, data.url);
        updatePreview(key, data.url);
        toast("Imagem atualizada. Não esqueça de salvar.", "success");
      } catch (error) {
        toast(error.message, "error");
      } finally {
        label.innerHTML = original;
      }
    });
  });

  container.querySelectorAll("[data-remove-image]").forEach((button) => {
    button.addEventListener("click", () => {
      const key = button.dataset.removeImage;
      setField(key, "");
      updatePreview(key, "");
      toast("Imagem removida do formulário. Salve para aplicar.", "info");
    });
  });
}

function updatePreview(key, url) {
  const preview = state.container.querySelector(`[data-preview="${key}"]`);
  if (!preview) return;
  preview.innerHTML = url
    ? `<img src="${esc(url)}" alt="Prévia da imagem" />`
    : `<span class="media-placeholder">${icon("image").outerHTML}</span>`;
}

function setField(key, value) {
  const input = state.container.querySelector(`[data-field="${key}"]`);
  if (input) input.value = value;
}

function getField(key) {
  return state.container.querySelector(`[data-field="${key}"]`)?.value ?? "";
}

function buildContent() {
  const badges = [...state.container.querySelectorAll("[data-badge]")]
    .map((input) => input.value.trim())
    .filter(Boolean);

  const stats = [];
  state.container.querySelectorAll("[data-stat-value]").forEach((input) => {
    const index = input.dataset.statValue;
    const label = state.container.querySelector(`[data-stat-label="${index}"]`)?.value || "";
    const value = input.value;
    if (value.trim() || label.trim()) stats.push({ value: value.trim(), label: label.trim() });
  });

  return {
    brand: {
      name: getField("brand.name"),
      suffix: getField("brand.suffix"),
      tagline: getField("brand.tagline"),
      logoUrl: getField("brand.logoUrl"),
      primaryColor: getField("brand.primaryColor"),
      accentColor: getField("brand.accentColor"),
      whatsapp: getField("brand.whatsapp"),
      instagram: getField("brand.instagram"),
      email: getField("brand.email"),
    },
    hero: {
      eyebrow: getField("hero.eyebrow"),
      title: getField("hero.title"),
      highlight: getField("hero.highlight"),
      subtitle: getField("hero.subtitle"),
      imageUrl: getField("hero.imageUrl"),
      ctaPrimary: getField("hero.ctaPrimary"),
      ctaSecondary: getField("hero.ctaSecondary"),
      badges,
    },
    about: {
      eyebrow: getField("about.eyebrow"),
      title: getField("about.title"),
      text: getField("about.text"),
      imageUrl: getField("about.imageUrl"),
      signature: getField("about.signature"),
      stats,
    },
    contact: {
      address: getField("contact.address"),
      mapsUrl: getField("contact.mapsUrl"),
      hoursNote: state.content.contact.hoursNote || "",
      whatsappMessage: getField("contact.whatsappMessage"),
    },
    booking: {
      eyebrow: getField("booking.eyebrow"),
      title: getField("booking.title"),
      subtitle: getField("booking.subtitle"),
      notice: getField("booking.notice"),
    },
    sections: {
      services: {
        eyebrow: getField("sections.services.eyebrow"),
        title: getField("sections.services.title"),
        subtitle: getField("sections.services.subtitle"),
      },
      gallery: {
        eyebrow: getField("sections.gallery.eyebrow"),
        title: getField("sections.gallery.title"),
        subtitle: getField("sections.gallery.subtitle"),
      },
      testimonials: {
        eyebrow: getField("sections.testimonials.eyebrow"),
        title: getField("sections.testimonials.title"),
        subtitle: getField("sections.testimonials.subtitle"),
      },
      contact: {
        eyebrow: getField("sections.contact.eyebrow"),
        title: getField("sections.contact.title"),
        subtitle: getField("sections.contact.subtitle"),
      },
    },
    footer: {
      text: getField("footer.text"),
    },
    seo: {
      title: getField("seo.title"),
      description: getField("seo.description"),
    },
  };
}

async function save() {
  if (state.saving) return;
  const button = state.container.querySelector("#save-content");
  const original = button.innerHTML;
  const content = buildContent();

  if (!content.brand.name.trim()) {
    toast("Informe o nome da marca.", "error");
    return;
  }
  if (content.brand.primaryColor && !/^#[0-9a-f]{6}$/i.test(content.brand.primaryColor)) {
    toast("A cor principal precisa estar no formato #abcdef.", "error");
    return;
  }
  if (content.brand.accentColor && !/^#[0-9a-f]{6}$/i.test(content.brand.accentColor)) {
    toast("A cor de destaque precisa estar no formato #abcdef.", "error");
    return;
  }

  state.saving = true;
  button.disabled = true;
  button.textContent = "Salvando…";

  try {
    const data = await api("/api/admin/content", { method: "PUT", body: { content } });
    state.content = data.content;
    toast("Conteúdo do site atualizado.", "success");
  } catch (error) {
    toast(error.message, "error");
  } finally {
    state.saving = false;
    button.disabled = false;
    button.innerHTML = original;
  }
}
