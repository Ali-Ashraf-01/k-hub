import { useEffect, useRef, useState } from "react";
import { validateImageFile } from "../utils/imageUtils.js";

/**
 * Inline image picker for tournament multipart forms. Unlike ImageUploadField
 * this does NOT upload immediately: the file is sent with the registration call
 * under the documented field name.
 */
export default function TournamentImageField({
  id,
  label,
  hint,
  value,
  onChange,
  variant = "payment",
  required = false,
}) {
  const inputRef = useRef(null);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!value) {
      setPreview("");
      return undefined;
    }

    const objectUrl = URL.createObjectURL(value);
    setPreview(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [value]);

  function handleChange(event) {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    setError("");

    if (!file) {
      onChange(null);
      return;
    }

    const validationError = validateImageFile(file, label);
    if (validationError) {
      setError(validationError);
      return;
    }

    onChange(file);
  }

  return (
    <div className={`tournament-image-field tournament-image-field--${variant}`}>
      <span className="tournament-image-label">
        {label} {required && <b aria-hidden="true">*</b>}
      </span>
      <button
        type="button"
        className={`registration-upload registration-upload--${variant}`}
        onClick={() => inputRef.current?.click()}
        aria-label={label}
      >
        {preview ? (
          <img
            src={preview}
            alt={label}
            className={`registration-image-preview registration-image-preview--${variant}`}
          />
        ) : (
          <span className="registration-upload-placeholder">
            <strong aria-hidden="true">＋</strong>
            <small>{hint}</small>
          </span>
        )}
      </button>
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleChange}
        hidden
      />
      {hint && preview && <small className="tournament-image-hint">{hint}</small>}
      {error && (
        <small className="tournament-image-error" role="alert">
          {error}
        </small>
      )}
    </div>
  );
}
