import { api } from "./api.js";

const MAX_INPUT_BYTES = 30 * 1024 * 1024;
let webpSupportPromise = null;

function supportsWebp() {
  if (!webpSupportPromise) {
    webpSupportPromise = new Promise((resolve) => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 1;
        canvas.height = 1;
        canvas.toBlob((blob) => resolve(blob?.type === "image/webp"), "image/webp", 0.8);
      } catch {
        resolve(false);
      }
    });
  }
  return webpSupportPromise;
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Não foi possível ler esta imagem. Use JPG, PNG ou WebP."));
    };
    image.src = url;
  });
}

async function processImage(file, options = {}) {
  const { maxWidth = 1800, maxHeight = 1800, quality = 0.86, keepPng = false } = options;

  if (!file || !String(file.type || "").startsWith("image/")) {
    throw new Error("Selecione um arquivo de imagem (JPG, PNG ou WebP).");
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error("A imagem original é muito grande. Use uma foto de até 30 MB.");
  }

  let source;
  try {
    source = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    source = await loadImageElement(file);
  }

  const width = source.width || source.naturalWidth;
  const height = source.height || source.naturalHeight;
  if (!width || !height) {
    throw new Error("Não foi possível identificar o tamanho desta imagem.");
  }

  const scale = Math.min(1, maxWidth / width, maxHeight / height);
  const targetWidth = Math.max(1, Math.round(width * scale));
  const targetHeight = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Seu navegador não conseguiu processar a imagem.");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";

  const useWebp = await supportsWebp();
  const outputType = useWebp ? "image/webp" : keepPng && file.type === "image/png" ? "image/png" : "image/jpeg";
  if (outputType === "image/jpeg") {
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, targetWidth, targetHeight);
  }

  context.drawImage(source, 0, 0, targetWidth, targetHeight);
  if (typeof source.close === "function") source.close();

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (value) => (value ? resolve(value) : reject(new Error("Não foi possível otimizar a imagem."))),
      outputType,
      quality,
    );
  });

  const extension = outputType === "image/webp" ? "webp" : outputType === "image/png" ? "png" : "jpg";
  const baseName = String(file.name || "foto").replace(/\.[^.]+$/, "").slice(0, 60) || "foto";
  return new File([blob], `${baseName}.${extension}`, { type: outputType });
}

export async function uploadGalleryImage(file, { caption = "", onProgress } = {}) {
  onProgress?.("Otimizando foto…", 8);
  const main = await processImage(file, { maxWidth: 1800, maxHeight: 1800, quality: 0.86 });

  onProgress?.("Criando miniatura…", 28);
  const thumb = await processImage(file, { maxWidth: 640, maxHeight: 640, quality: 0.76 });

  const formData = new FormData();
  formData.append("image", main, main.name);
  formData.append("thumb", thumb, thumb.name);
  if (caption) formData.append("caption", caption);

  onProgress?.("Enviando para o site…", 45);
  const data = await api("/api/admin/gallery", { method: "POST", formData });
  onProgress?.("Foto publicada!", 100);
  return data.item;
}

export async function uploadSiteImage(file, options = {}) {
  const processed = await processImage(file, {
    maxWidth: options.maxWidth || 1800,
    maxHeight: options.maxHeight || 1800,
    quality: options.quality || 0.9,
    keepPng: options.keepPng || false,
  });

  const formData = new FormData();
  formData.append("file", processed, processed.name);
  return api("/api/admin/media", { method: "POST", formData });
}
