import { API_BASE_URL, resolveBackendUrl } from "../services/api.js";

const DEFAULT_MAX_DIMENSION = 1280;
const DEFAULT_QUALITY = 0.82;

export function resolveImageUrl(path) {
  if (!path) {
    return "";
  }

  if (/^(?:https?:)?\/\//i.test(path) || /^(?:data|blob):/i.test(path)) {
    return path;
  }

  return resolveBackendUrl(path);
}

export function toStoredImageUrl(value) {
  const imageUrl = String(value ?? "").trim();
  if (!imageUrl || !/^https?:\/\//i.test(imageUrl)) {
    return imageUrl;
  }

  const parsedUrl = new URL(imageUrl);
  const backendUrl = new URL(API_BASE_URL);
  if (parsedUrl.origin !== backendUrl.origin) {
    return imageUrl;
  }

  return `${parsedUrl.pathname}${parsedUrl.search}${parsedUrl.hash}`;
}

export function validateImageFile(file, label = "الصورة", maximumBytes = 5 * 1024 * 1024) {
  if (!file) {
    return `${label} مطلوبة.`;
  }

  const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

  if (!allowedTypes.includes(file.type)) {
    return `${label} لازم تكون JPG أو PNG أو WEBP.`;
  }

  if (file.size > maximumBytes) {
    return `حجم ${label} لازم يكون أقل من 5 ميجابايت.`;
  }

  return null;
}

export function fileToOptimizedFile(
  file,
  {
    maxDimension = DEFAULT_MAX_DIMENSION,
    quality = DEFAULT_QUALITY,
  } = {}
) {
  return new Promise((resolve, reject) => {
    const supportedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
    if (!supportedTypes.has(file?.type)) {
      reject(new Error("الصورة لازم تكون JPG أو PNG أو WEBP."));
      return;
    }

    const reader = new FileReader();

    reader.onerror = () => reject(new Error("تعذر قراءة الصورة."));
    reader.onload = () => {
      const image = new Image();

      image.onerror = () => reject(new Error("ملف الصورة غير صالح."));
      image.onload = () => {
        const scale = Math.min(
          1,
          maxDimension / Math.max(image.width, image.height)
        );

        const width = Math.max(1, Math.round(image.width * scale));
        const height = Math.max(1, Math.round(image.height * scale));
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d");

        if (!context) {
          reject(new Error("تعذر تجهيز الصورة."));
          return;
        }

        canvas.width = width;
        canvas.height = height;
        context.drawImage(image, 0, 0, width, height);

        const outputType = file.type === "image/png" ? "image/webp" : file.type;
        canvas.toBlob((blob) => {
          if (!blob) {
            reject(new Error("تعذر تجهيز الصورة."));
            return;
          }

          const extensionByType = {
            "image/jpeg": ".jpg",
            "image/png": ".png",
            "image/webp": ".webp",
          };
          const extension = extensionByType[blob.type];
          if (!extension) {
            reject(new Error("تعذر تجهيز الصورة بنوع ملف مدعوم."));
            return;
          }

          const baseName = String(file.name ?? "image").replace(/\.[^.]*$/, "");
          resolve(new File([blob], `${baseName}${extension}`, {
            type: blob.type,
            lastModified: Date.now(),
          }));
        }, outputType, quality);
      };

      image.src = String(reader.result);
    };

    reader.readAsDataURL(file);
  });
}
