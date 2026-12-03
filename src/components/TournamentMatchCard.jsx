import { useEffect, useState } from "react";

import { useLanguage } from "../context/LanguageContext.jsx";
import { formatDateTimeOffset } from "../utils/tournamentDisplay.js";
import TournamentStatusChip from "./TournamentStatusChip.jsx";
import "./TournamentMatchCard.css";

const DECIDED_STATUSES = ["Completed", "Walkover"];
const EDITABLE_STATUSES = ["Pending", "Ready", "Cancelled"];

function toDateTimeLocal(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (part) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toIso(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function normalizePeriods(periods) {
  return (Array.isArray(periods) ? periods : [])
    .slice()
    .sort((a, b) => Number(a.periodNumber) - Number(b.periodNumber))
    .map((period) => ({
      periodNumber: period.periodNumber ?? "",
      scoreA: period.scoreA ?? "",
      scoreB: period.scoreB ?? "",
    }));
}

/**
 * One fixture inside the admin console: score, schedule editor, period editor
 * and the result-entry hook. All mutations are delegated to the page so it can
 * refresh the whole tournament after each write.
 */
export default function TournamentMatchCard({
  match,
  canManage = false,
  resultLocked = false,
  onResult,
  onSaveSchedule,
  onSavePeriods,
}) {
  const { language } = useLanguage();
  const decided = DECIDED_STATUSES.includes(match.status);
  const hasParticipants = Boolean(
    match.participantARegistrationId && match.participantBRegistrationId
  );
  const canEditStatus = !decided;

  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduledAt, setScheduledAt] = useState(
    toDateTimeLocal(match.scheduledAt)
  );
  const [venue, setVenue] = useState(match.venue ?? "");
  const [nextStatus, setNextStatus] = useState(
    EDITABLE_STATUSES.includes(match.status) ? match.status : "Pending"
  );
  const [periodsOpen, setPeriodsOpen] = useState(false);
  const [periods, setPeriods] = useState(normalizePeriods(match.periods));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setScheduledAt(toDateTimeLocal(match.scheduledAt));
    setVenue(match.venue ?? "");
    setNextStatus(
      EDITABLE_STATUSES.includes(match.status) ? match.status : "Pending"
    );
    setPeriods(normalizePeriods(match.periods));
    setError("");
  }, [
    match.id,
    match.periods,
    match.scheduledAt,
    match.status,
    match.venue,
  ]);

  async function saveSchedule() {
    setBusy(true);
    setError("");
    try {
      const body = {
        scheduledAt: toIso(scheduledAt),
        venue: venue.trim() || null,
      };
      if (canEditStatus) {
        body.status = nextStatus;
      }
      await onSaveSchedule?.(match, body);
      setScheduleOpen(false);
    } catch (requestError) {
      setError(requestError?.message || "تعذر حفظ الموعد.");
    } finally {
      setBusy(false);
    }
  }

  async function savePeriods() {
    setBusy(true);
    setError("");
    try {
      if (periods.length > 20) {
        throw new Error("الحد الأقصى 20 شوطًا للمباراة.");
      }
      const payload = periods.map((period, index) => {
        const periodNumber = Number(period.periodNumber) || index + 1;
        if (periodNumber < 1) {
          throw new Error("رقم الشوط يجب أن يكون 1 أو أكثر.");
        }
        return {
          periodNumber,
          scoreA: period.scoreA === "" ? null : Number(period.scoreA),
          scoreB: period.scoreB === "" ? null : Number(period.scoreB),
        };
      });
      await onSavePeriods?.(match, payload);
      setPeriodsOpen(false);
    } catch (requestError) {
      setError(requestError?.message || "تعذر حفظ الأشواط.");
    } finally {
      setBusy(false);
    }
  }

  function updatePeriod(index, field, value) {
    setPeriods((current) =>
      current.map((period, periodIndex) =>
        periodIndex === index ? { ...period, [field]: value } : period
      )
    );
  }

  function addPeriod() {
    setPeriods((current) => {
      const nextNumber =
        current.reduce(
          (highest, period) =>
            Math.max(highest, Number(period.periodNumber) || 0),
          0
        ) + 1;
      return [
        ...current,
        { periodNumber: nextNumber, scoreA: "", scoreB: "" },
      ];
    });
  }

  function removePeriod(index) {
    setPeriods((current) =>
      current.filter((_, periodIndex) => periodIndex !== index)
    );
  }

  const resultDisabled =
    !canManage || resultLocked || !hasParticipants || match.status === "Cancelled";

  return (
    <article
      className={`tournament-match-card ${
        decided ? "is-decided" : ""
      } ${match.status === "Cancelled" ? "is-cancelled" : ""}`}
    >
      <div className="tournament-match-head">
        <div>
          <span className="tournament-match-round">
            {match.isThirdPlace
              ? "مباراة المركز الثالث"
              : `الجولة ${match.roundNumber} · المباراة ${match.slotNumber}`}
            {match.groupId ? ` · مجموعة ${match.matchday ?? ""}` : ""}
          </span>
          <h4>
            {match.participantAName || "بانتظار المتأهل"}
            <span aria-hidden="true"> ضد </span>
            {match.participantBName || "بانتظار المتأهل"}
          </h4>
        </div>
        <TournamentStatusChip kind="match" status={match.status} />
      </div>

      <div className="tournament-match-score" aria-label="النتيجة">
        <div
          className={
            match.winnerRegistrationId &&
            match.winnerRegistrationId === match.participantARegistrationId
              ? "is-winner"
              : ""
          }
        >
          <span>{match.participantAName || "—"}</span>
          <strong>{match.scoreA ?? "—"}</strong>
        </div>
        <span className="tournament-match-vs">:</span>
        <div
          className={
            match.winnerRegistrationId &&
            match.winnerRegistrationId === match.participantBRegistrationId
              ? "is-winner"
              : ""
          }
        >
          <strong>{match.scoreB ?? "—"}</strong>
          <span>{match.participantBName || "—"}</span>
        </div>
      </div>

      {(match.winnerName || match.tieBreakNote) && (
        <p className="tournament-match-note">
          {match.winnerName ? `الفائز: ${match.winnerName}` : ""}
          {match.tieBreakNote ? ` · ${match.tieBreakNote}` : ""}
        </p>
      )}

      <div className="tournament-match-meta">
        <span>
          {match.scheduledAt
            ? formatDateTimeOffset(match.scheduledAt, language)
            : "لم يُحدد الموعد"}
        </span>
        <span>{match.venue || "دون ملعب"}</span>
        {Array.isArray(match.periods) && match.periods.length > 0 && (
          <span>
            الأشواط:{" "}
            {match.periods
              .map(
                (period) =>
                  `${period.periodNumber}) ${period.scoreA ?? "—"}-${
                    period.scoreB ?? "—"
                  }`
              )
              .join(" · ")}
          </span>
        )}
      </div>

      {canManage && (
        <div className="tournament-match-actions">
          <button
            type="button"
            className="btn btn-light"
            aria-expanded={scheduleOpen}
            onClick={() => {
              setScheduleOpen((open) => !open);
              setError("");
            }}
          >
            {scheduleOpen ? "إغلاق التوقيت" : "تعديل التوقيت"}
          </button>
          <button
            type="button"
            className="btn btn-light"
            aria-expanded={periodsOpen}
            onClick={() => {
              setPeriodsOpen((open) => !open);
              setError("");
            }}
          >
            {periodsOpen ? "إغلاق الأشواط" : "الأشواط"}
          </button>
          <button
            type="button"
            className={`btn ${decided ? "btn-light" : "btn-primary"}`}
            onClick={() => onResult?.(match)}
            disabled={resultDisabled}
            title={
              resultLocked
                ? "لا يمكن تصحيح مباريات المجموعة بعد بدء خروج المغلوب."
                : !hasParticipants
                  ? "تنتظر المباراة اكتمال طرفيها."
                  : match.status === "Cancelled"
                    ? "المباراة ملغاة."
                    : undefined
            }
          >
            {decided ? "تصحيح النتيجة" : "إدخال النتيجة"}
          </button>
        </div>
      )}

      {resultLocked && decided && (
        <p className="tournament-admin-hint">
          تصحيح مباريات المجموعة غير متاح بعد بدء خروج المغلوب.
        </p>
      )}

      {scheduleOpen && (
        <div className="tournament-match-editor">
          <label>
            <span>الموعد</span>
            <input
              type="datetime-local"
              value={scheduledAt}
              onChange={(event) => setScheduledAt(event.target.value)}
              disabled={busy}
            />
          </label>
          <label>
            <span>الملعب</span>
            <input
              type="text"
              value={venue}
              maxLength={200}
              onChange={(event) => setVenue(event.target.value)}
              placeholder="اسم الملعب أو الملعب الرئيسي"
              disabled={busy}
            />
          </label>
          <label>
            <span>الحالة</span>
            <select
              value={nextStatus}
              onChange={(event) => setNextStatus(event.target.value)}
              disabled={busy || !canEditStatus}
            >
              <option value="Pending">بانتظار اللاعبين</option>
              <option value="Ready">جاهزة</option>
              <option value="Cancelled">ملغاة</option>
            </select>
          </label>
          <div className="tournament-match-editor-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={saveSchedule}
              disabled={busy}
            >
              {busy ? "جارٍ الحفظ…" : "حفظ التوقيت"}
            </button>
          </div>
        </div>
      )}

      {periodsOpen && (
        <div className="tournament-match-editor tournament-period-editor">
          <div className="tournament-period-list">
            {periods.length === 0 && (
              <p className="tournament-admin-hint">
                لا توجد أشواط مسجلة. أضف شوطًا أو احفظ القائمة الفارغة لمسحها.
              </p>
            )}
            {periods.map((period, index) => (
              <div className="tournament-period-row" key={index}>
                <label>
                  <span>الشوط</span>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={period.periodNumber}
                    onChange={(event) =>
                      updatePeriod(index, "periodNumber", event.target.value)
                    }
                    disabled={busy}
                  />
                </label>
                <label>
                  <span>نتيجة A</span>
                  <input
                    type="number"
                    min="0"
                    value={period.scoreA}
                    onChange={(event) =>
                      updatePeriod(index, "scoreA", event.target.value)
                    }
                    disabled={busy}
                  />
                </label>
                <label>
                  <span>نتيجة B</span>
                  <input
                    type="number"
                    min="0"
                    value={period.scoreB}
                    onChange={(event) =>
                      updatePeriod(index, "scoreB", event.target.value)
                    }
                    disabled={busy}
                  />
                </label>
                <button
                  type="button"
                  className="btn btn-light"
                  onClick={() => removePeriod(index)}
                  disabled={busy}
                >
                  حذف
                </button>
              </div>
            ))}
          </div>
          <div className="tournament-match-editor-actions">
            <button
              type="button"
              className="btn btn-light"
              onClick={addPeriod}
              disabled={busy || periods.length >= 20}
            >
              إضافة شوط
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={savePeriods}
              disabled={busy}
            >
              {busy ? "جارٍ الحفظ…" : "حفظ الأشواط"}
            </button>
          </div>
        </div>
      )}

      {error && (
        <p className="profile-error" role="alert">
          {error}
        </p>
      )}
    </article>
  );
}
