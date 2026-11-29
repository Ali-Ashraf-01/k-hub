import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useLanguage } from "../context/LanguageContext.jsx";
import { toLocalDateInputValue } from "../utils/bookingUtils.js";
import {
  getCoachAttendance,
  getCoachMe,
  getCoachTrainees,
  updateCoachAttendance,
} from "../services/coachAreaService.js";
import {
  getAttendanceOverwriteMessage,
  getAttendanceRecorder,
} from "../utils/attendanceDisplay.js";
import { resolveImageUrl } from "../utils/imageUtils.js";
import "./TrainingCatalog.css";
import "./CoachDashboardPage.css";
import "./CoachOverride.css";

function getCoachErrorMessage(error, t) {
  if (error?.status === 403) return t("coachArea.accessDenied");
  if (error?.status === 404) return t("coachArea.notFound");
  if (error?.status >= 500) return t("coachArea.serverError");
  return error?.message || t("coachArea.loadError");
}

function formatAttendanceDate(value, language) {
  if (!value) return "";
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return "";
  const date = new Date(year, month - 1, day);
  const locale = {
    ar: "ar-EG",
    en: "en-US",
    fr: "fr-FR",
  }[language] ?? "en-US";
  return new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(date);
}

function getPlayerInitials(name) {
  const parts = String(name ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return (parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts)
    .map((part) => Array.from(part)[0] ?? "")
    .join("")
    .toLocaleUpperCase();
}

function CoachAttendanceAvatar({ name, imageUrl }) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <div
      className="admin-user-avatar coach-attendance-avatar"
      role="img"
      aria-label={name}
    >
      {imageUrl && !imageFailed ? (
        <img
          src={resolveImageUrl(imageUrl)}
          alt={name}
          onError={() => setImageFailed(true)}
        />
      ) : (
        <span aria-hidden="true">{getPlayerInitials(name)}</span>
      )}
    </div>
  );
}

export default function CoachAttendancePage() {
  const { language, t } = useLanguage();
  const [coach, setCoach] = useState(null);
  const [trainees, setTrainees] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [courtId, setCourtId] = useState("");
  const [sessionDate, setSessionDate] = useState(toLocalDateInputValue());
  const [isLoading, setIsLoading] = useState(true);
  const [busyAttendanceId, setBusyAttendanceId] = useState("");
  const [error, setError] = useState("");
  const [attendanceLoadFailed, setAttendanceLoadFailed] = useState(false);
  const attendanceRequestInFlight = useRef(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError("");

    const results = await Promise.allSettled([
      getCoachMe(),
      getCoachTrainees(courtId || undefined),
      getCoachAttendance({
        sessionDate: sessionDate || undefined,
        courtId: courtId || undefined,
      }),
    ]);
    const [coachResult, traineesResult, attendanceResult] = results;

    setCoach(coachResult.status === "fulfilled" ? coachResult.value : null);
    setTrainees(
      traineesResult.status === "fulfilled" ? traineesResult.value : []
    );
    setAttendance(
      attendanceResult.status === "fulfilled" ? attendanceResult.value : []
    );
    setAttendanceLoadFailed(attendanceResult.status === "rejected");

    const failures = results
      .filter((result) => result.status === "rejected")
      .map((result) => getCoachErrorMessage(result.reason, t));
    setError(failures.join(" "));
    setIsLoading(false);
  }, [courtId, sessionDate, t]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleUpdateAttendance(record, status) {
    if (attendanceRequestInFlight.current || record.status === status) return;
    attendanceRequestInFlight.current = true;
    setBusyAttendanceId(record.id);
    setError("");

    try {
      const updatedRecord = await updateCoachAttendance(record.id, status);
      setAttendance((current) => current.map((item) => (
        item.id === updatedRecord.id ? updatedRecord : item
      )));
    } catch (requestError) {
      setError(getCoachErrorMessage(requestError, t));
    } finally {
      attendanceRequestInFlight.current = false;
      setBusyAttendanceId("");
    }
  }

  const assignedCourts = Array.isArray(coach?.courts) ? coach.courts : [];

  return (
    <div className="page section" dir={language === "ar" ? "rtl" : "ltr"}>
      <section className="section-heading coach-attendance-page-heading">
        <div>
          <p className="eyebrow">{t("coachArea.eyebrow")}</p>
          <h1>{t("coachArea.attendance")}</h1>
        </div>
        <Link to="/coach" className="btn btn-light">
          {t("coachArea.backToDashboard")}
        </Link>
      </section>

      {error && coach && <p className="profile-error" role="alert">{error}</p>}

      {isLoading && !coach ? (
        <div className="empty-state"><p>{t("coachArea.loading")}</p></div>
      ) : !coach ? (
        <div className="empty-state">
          <h2>{error || t("coachArea.loadError")}</h2>
          <button type="button" className="btn btn-light" onClick={load}>
            {t("coachArea.retry")}
          </button>
        </div>
      ) : (
        <>
          <section className="filters coach-attendance-filters">
            <label>
              {t("coachArea.courts")}
              <select
                value={courtId}
                onChange={(event) => setCourtId(event.target.value)}
              >
                <option value="">{t("coachArea.allCourts")}</option>
                {assignedCourts.map((court) => (
                  <option key={court.id} value={court.id}>{court.name}</option>
                ))}
              </select>
            </label>
            <label>
              {t("coachArea.date")}
              <input
                type="date"
                value={sessionDate}
                onChange={(event) => setSessionDate(event.target.value)}
              />
            </label>
          </section>

          <section className="section compact-section">
            {isLoading ? (
              <div className="empty-state"><p>{t("coachArea.loading")}</p></div>
            ) : attendanceLoadFailed ? (
              <div className="empty-state">
                <p>{t("coachArea.loadError")}</p>
                <button type="button" className="btn btn-light" onClick={load}>
                  {t("coachArea.retry")}
                </button>
              </div>
            ) : attendance.length === 0 ? (
              <div className="empty-state"><p>{t("coachArea.noAttendance")}</p></div>
            ) : (
              <div className="coach-attendance-grid">
                {attendance.map((record) => {
                  const player = trainees.find(
                    (trainee) =>
                      trainee.registrationId === record.trainingRegistrationId
                  );
                  const playerImageUrl = player?.profileImageUrl;

                  return (
                    <article className="coach-attendance-card" key={record.id}>
                      <header className="coach-attendance-card__header">
                        <div className="coach-attendance-card__identity">
                          <CoachAttendanceAvatar
                            key={`${record.id}:${playerImageUrl ?? ""}`}
                            name={record.playerName}
                            imageUrl={playerImageUrl}
                          />
                          <div className="coach-attendance-card__player">
                            <h3>{record.playerName}</h3>
                            <p>{record.courtName?.trim() || t("common.noData")}</p>
                          </div>
                        </div>
                        <span
                          className={`coach-attendance-status coach-attendance-status--${String(record.status ?? "").toLowerCase()}`}
                        >
                          {record.status === "Present"
                            ? t("coachArea.present")
                            : record.status === "Absent"
                              ? t("coachArea.absent")
                              : record.status || t("common.noData")}
                        </span>
                      </header>
                      <div className="coach-attendance-card__details">
                        <p>
                          <span>{t("coachArea.date")}</span>
                          <strong>
                            {formatAttendanceDate(record.sessionDate, language) ||
                              t("common.noData")}
                          </strong>
                        </p>
                        {record.sessionTime && (
                          <p>
                            <span>{t("coachArea.time")}</span>
                            <strong>{record.sessionTime.slice(0, 5)}</strong>
                          </p>
                        )}
                      </div>
                      <p className="muted-paragraph">
                        {t("coachArea.attendanceRecordedBy").replace(
                          "{name}",
                          getAttendanceRecorder(record, t)
                        )}
                      </p>
                      {getAttendanceOverwriteMessage(record, language, t) && (
                        <p className="profile-success" role="status">
                          {getAttendanceOverwriteMessage(record, language, t)}
                        </p>
                      )}
                      {record.status === "Present" && (
                        <div className="coach-attendance-card__actions">
                          <button
                            type="button"
                            className="btn btn-light coach-attendance-action coach-attendance-action--absent"
                            disabled={Boolean(busyAttendanceId) || isLoading}
                            onClick={() => handleUpdateAttendance(record, "Absent")}
                          >
                            {busyAttendanceId === record.id
                              ? t("coachArea.working")
                              : t("coachArea.updateAbsent")}
                          </button>
                        </div>
                      )}
                      {record.status === "Absent" && (
                        <div className="coach-attendance-card__actions">
                          <button
                            type="button"
                            className="btn btn-primary coach-attendance-action coach-attendance-action--present"
                            disabled={Boolean(busyAttendanceId) || isLoading}
                            onClick={() => handleUpdateAttendance(record, "Present")}
                          >
                            {busyAttendanceId === record.id
                              ? t("coachArea.working")
                              : t("coachArea.updatePresent")}
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
