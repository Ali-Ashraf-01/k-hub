import { useEffect } from "react";

/**
 * Confirmation modal for tournament admin actions. Dangerous operations pass
 * `reasonRequired` (or an acknowledgement checkbox) so the confirm button stays
 * disabled until the admin records the reason the API requires.
 */
export default function TournamentConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "تأكيد",
  cancelLabel = "إلغاء",
  danger = false,
  busy = false,
  error = "",
  reason = "",
  onReasonChange,
  reasonRequired = false,
  showReason = false,
  reasonLabel = "السبب",
  reasonPlaceholder = "اكتب سبب الإجراء…",
  acknowledgement = null,
  extra = null,
  onConfirm,
  onClose,
}) {
  useEffect(() => {
    if (!open) {
      return undefined;
    }

    function handleKeyDown(event) {
      if (event.key === "Escape" && !busy) {
        onClose?.();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [busy, onClose, open]);

  if (!open) {
    return null;
  }

  const showReasonField = reasonRequired || showReason;
  const reasonMissing = reasonRequired && !reason.trim();
  const acknowledgementMissing = Boolean(
    acknowledgement && !acknowledgement.checked
  );
  const canConfirm = !busy && !reasonMissing && !acknowledgementMissing;

  function submit(event) {
    event.preventDefault();
    if (canConfirm) {
      onConfirm?.();
    }
  }

  return (
    <div className="manage-modal-backdrop" role="presentation">
      <form
        className="manage-modal tournament-confirm-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tournament-confirm-title"
        onSubmit={submit}
      >
        <h2 id="tournament-confirm-title">{title}</h2>
        {message && <p className="tournament-confirm-message">{message}</p>}

        {showReasonField && (
          <label className="registration-field tournament-confirm-reason">
            <span>
              {reasonLabel}
              {reasonRequired ? " *" : ""}
            </span>
            <textarea
              rows={3}
              value={reason}
              onChange={(event) => onReasonChange?.(event.target.value)}
              placeholder={reasonPlaceholder}
              disabled={busy}
              autoFocus
            />
          </label>
        )}

        {extra}

        {acknowledgement && (
          <label className="manage-check-row tournament-confirm-check">
            <input
              type="checkbox"
              checked={acknowledgement.checked}
              onChange={(event) =>
                acknowledgement.onChange?.(event.target.checked)
              }
              disabled={busy}
            />
            <span>{acknowledgement.label}</span>
          </label>
        )}

        {error && (
          <p className="profile-error" role="alert">
            {error}
          </p>
        )}

        <div className="manage-modal-actions">
          <button
            type="button"
            className="btn btn-light"
            onClick={onClose}
            disabled={busy}
          >
            {cancelLabel}
          </button>
          <button
            type="submit"
            className={`btn ${danger ? "btn-danger" : "btn-primary"}`}
            disabled={!canConfirm}
          >
            {busy ? "جارٍ التنفيذ…" : confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
