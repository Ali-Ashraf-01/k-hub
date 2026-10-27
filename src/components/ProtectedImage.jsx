import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";
import { resolveBackendUrl } from "../services/api.js";

function buildImageUrl(path) {
  if (!path) {
    return "";
  }

  if (
    path.startsWith("http://") ||
    path.startsWith("https://")
  ) {
    return path;
  }

  return resolveBackendUrl(path);
}

export default function ProtectedImage({
  src,
  alt = "صورة محمية",
  className = "",
  fallback = null,
}) {
  const { accessToken } = useAuth();
console.log("[ProtectedImage] src:", src);
console.log("[ProtectedImage] has access token:", Boolean(accessToken));
  const [imageUrl, setImageUrl] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!src || !accessToken) {
      setImageUrl("");
      setIsLoading(false);
      setError("الصورة غير متاحة.");

      return undefined;
    }

    const controller = new AbortController();
    let objectUrl = "";

    async function loadImage() {
      try {
        setIsLoading(true);
        setError("");

        const response = await fetch(
          buildImageUrl(src),
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
            signal: controller.signal,
          }
        );

        if (response.status === 401) {
          window.dispatchEvent(new CustomEvent("khub:unauthorized"));
          throw new Error(
            "انتهت جلسة تسجيل الدخول."
          );
        }

        if (response.status === 403) {
          throw new Error(
            "ليس لديك صلاحية لعرض الصورة."
          );
        }

        if (response.status === 404) {
          throw new Error(
            "الصورة غير موجودة."
          );
        }

        if (!response.ok) {
          throw new Error(
            "تعذر تحميل الصورة."
          );
        }

        const blob = await response.blob();

        if (!blob.type.startsWith("image/")) {
          throw new Error(
            "الملف المستلم ليس صورة صالحة."
          );
        }

        objectUrl = URL.createObjectURL(blob);
        setImageUrl(objectUrl);
      } catch (requestError) {
        if (requestError.name !== "AbortError") {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "تعذر تحميل الصورة."
          );
        }
      } finally {
        setIsLoading(false);
      }
    }

    loadImage();

    return () => {
      controller.abort();

      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [accessToken, src]);

  if (isLoading) {
    if (fallback) {
      return null;
    }

    return (
      <div className={className}>
        جاري تحميل الصورة...
      </div>
    );
  }

  if (error || !imageUrl) {
    if (fallback) {
      return fallback;
    }

    return (
      <div className={className}>
        {error || "الصورة غير متاحة."}
      </div>
    );
  }

  return (
    <img
      src={imageUrl}
      alt={alt}
      className={className}
      onError={() => {
        setImageUrl("");
        setError("تعذر عرض الصورة.");
      }}
    />
  );
}