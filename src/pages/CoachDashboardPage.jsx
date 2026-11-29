import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useLanguage } from "../context/LanguageContext.jsx";
import { toLocalDateInputValue } from "../utils/bookingUtils.js";
import {
  adjustCoachTraineePoints,
  getCoachMe,
  getCoachTrainees,
  recordCoachAttendance,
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

function CoachTraineeAvatar({ name, imageUrl }) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <div
      className="admin-user-avatar coach-trainee-avatar"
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

function getCoachInitials(name) {
  const parts = String(name ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return (parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts)
    .map((part) => Array.from(part)[0] ?? "")
    .join("")
    .toLocaleUpperCase();
}

function CoachProfileAvatar({ name, imageUrl }) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <div className="admin-user-avatar coach-profile-avatar" role="img" aria-label={name}>
      {imageUrl && !imageFailed ? (
        <img
          src={resolveImageUrl(imageUrl)}
          alt={name}
          onError={() => setImageFailed(true)}
        />
      ) : (
        <span aria-hidden="true">{getCoachInitials(name)}</span>
      )}
    </div>
  );
}

function CourtIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
      <path d="M12 5v14M4 12h16M8 5v14m8-14v14" />
    </svg>
  );
}

function ProfileIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20c.7-3.3 3.2-5 7-5s6.3 1.7 7 5" />
    </svg>
  );
}

export default function CoachDashboardPage() {
  const { language, t } = useLanguage();
  const [coach, setCoach] = useState(null);
  const [trainees, setTrainees] = useState([]);
  const [courtId, setCourtId] = useState("");
  const [sessionDate, setSessionDate] = useState(toLocalDateInputValue());
  const [sessionTime, setSessionTime] = useState("");
  const [pointInputs, setPointInputs] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [busyAttendanceId, setBusyAttendanceId] = useState("");
  const [busyPointsUserId, setBusyPointsUserId] = useState("");
  const [error, setError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [attendanceWriteResponse, setAttendanceWriteResponse] = useState(null);
  const [traineesLoadFailed, setTraineesLoadFailed] = useState(false);
  const attendanceRequestInFlight = useRef(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError("");
    const results = await Promise.allSettled([
      getCoachMe(),
      getCoachTrainees(courtId || undefined),
    ]);

    const [coachResult, traineesResult] = results;
    setCoach(coachResult.status === "fulfilled" ? coachResult.value : null);
    setTrainees(
      traineesResult.status === "fulfilled" ? traineesResult.value : []
    );
    setTraineesLoadFailed(traineesResult.status === "rejected");

    const errors = coachResult.status === "rejected"
      ? [getCoachErrorMessage(coachResult.reason, t)]
      : results
          .filter((result) => result.status === "rejected")
          .map((result) => getCoachErrorMessage(result.reason, t));
    setError(errors.join(" "));
    setIsLoading(false);
  }, [courtId, t]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleRecordAttendance(trainee, status) {
    if (attendanceRequestInFlight.current) return;
    if (!sessionDate) {
      setError(t("coachArea.dateRequired"));
      return;
    }
    attendanceRequestInFlight.current = true;
    setBusyAttendanceId(trainee.registrationId);
    setError("");
    setActionMessage("");
    setAttendanceWriteResponse(null);
    try {
      const response = await recordCoachAttendance({
        trainingRegistrationId: trainee.registrationId,
        sessionDate,
        ...(sessionTime ? { sessionTime: `${sessionTime}:00` } : {}),
        status,
      });
      setAttendanceWriteResponse(response);
      setActionMessage(t("coachArea.attendanceSaved"));
      await load();
    } catch (requestError) {
      if (requestError.status === 409) {
        await load();
        setError(requestError.message || t("coachArea.attendanceConflict"));
      } else {
        setError(getCoachErrorMessage(requestError, t));
      }
    } finally {
      attendanceRequestInFlight.current = false;
      setBusyAttendanceId("");
    }
  }

  async function handleAdjustPoints(trainee) {
    const values = pointInputs[trainee.userId] ?? {};
    const amount = Number(values.amount);
    const note = String(values.note ?? "").trim();
    if (!Number.isInteger(amount) || amount === 0 || !note) {
      setError(t("coachArea.requiredPoints"));
      return;
    }

    setBusyPointsUserId(trainee.userId);
    setError("");
    setActionMessage("");
    try {
      const result = await adjustCoachTraineePoints(trainee.userId, {
        amount,
        note,
      });
      setTrainees((current) => current.map((item) => (
        String(item.userId) === String(result.userId)
          ? {
            ...item,
            points: result.points,
            pointsHistory: result.history,
          }
          : item
      )));
      setPointInputs((current) => ({
        ...current,
        [trainee.userId]: { amount: "", note: "" },
      }));
      setActionMessage(t("coachArea.pointsSaved"));
    } catch (requestError) {
      setError(getCoachErrorMessage(requestError, t));
    } finally {
      setBusyPointsUserId("");
    }
  }

  const assignedCourts = Array.isArray(coach?.courts) ? coach.courts : [];

  return (
    <div
      className="page section coach-dashboard"
      dir={language === "ar" ? "rtl" : "ltr"}
    >
      {coach && (
        <section className="coach-profile-panel">
          <div className="coach-profile-panel__avatar">
            <CoachProfileAvatar name={coach.name} imageUrl={coach.imageUrl} />
          </div>
          <div className="coach-profile-panel__content">
            <p className="coach-profile-label">
              <ProfileIcon />
              {t("coachArea.coachName")}
            </p>
            <h1>{coach.name}</h1>
            {coach.title && (
              <p className="coach-profile-panel__role">{coach.title}</p>
            )}
            {coach.sportType && (
              <span className="coach-profile-panel__sport">{coach.sportType}</span>
            )}
          </div>
          {typeof coach.isActive === "boolean" && (
            <span
              className={`coach-account-status ${coach.isActive ? "is-active" : "is-inactive"}`}
            >
              {coach.isActive ? t("coachArea.active") : t("coachArea.inactive")}
            </span>
          )}
        </section>
      )}

      {error && coach && <p className="profile-error" role="alert">{error}</p>}
      {actionMessage && <p className="profile-success" role="status">{actionMessage}</p>}
      {attendanceWriteResponse && (
        <>
          <p className="muted-paragraph" role="status">
            {t("coachArea.attendanceRecordedBy").replace(
              "{name}",
              getAttendanceRecorder(attendanceWriteResponse, t)
            )}
          </p>
          {getAttendanceOverwriteMessage(attendanceWriteResponse, language, t) && (
            <p className="profile-success" role="status">
              {getAttendanceOverwriteMessage(attendanceWriteResponse, language, t)}
            </p>
          )}
        </>
      )}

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
          <section className="coach-courts-panel" aria-labelledby="coach-courts-title">
            <div className="coach-section-heading">
              <div>
                <p className="eyebrow">{t("coachArea.courts")}</p>
                <h2 id="coach-courts-title">{t("coachArea.assignedCourts")}</h2>
              </div>
              <span className="coach-courts-count">
                {assignedCourts.length} · {t("coachArea.courts")}
              </span>
            </div>
            {assignedCourts.length ? (
              <div className="coach-court-grid">
                {assignedCourts.map((court) => (
                  <article className="coach-court-card" key={court.id}>
                    <span className="coach-court-card__icon"><CourtIcon /></span>
                    <div>
                      <h3>{court.name}</h3>
                      {court.sportType && <p>{court.sportType}</p>}
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="coach-courts-empty">{t("coachArea.noCourts")}</p>
            )}
          </section>

          <nav className="coach-dashboard-nav" aria-label={t("coachArea.dashboardNavigation")}>
            <a className="coach-dashboard-nav__link is-current" href="#coach-trainees">
              {t("coachArea.trainees")}
            </a>
            <Link to="/coach/attendance" className="coach-dashboard-nav__link">
              {t("coachArea.attendance")}
            </Link>
          </nav>

          <section className="filters">
            <label>
              {t("coachArea.courts")}
              <select value={courtId} onChange={(event) => setCourtId(event.target.value)}>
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
            <label>
              {t("coachArea.time")}
              <input
                type="time"
                value={sessionTime}
                onChange={(event) => setSessionTime(event.target.value)}
              />
            </label>
          </section>

          <section className="section compact-section coach-trainees-section" id="coach-trainees">
            <div className="section-heading coach-section-heading">
              <div>
                <p className="eyebrow">{t("coachArea.eyebrow")}</p>
                <h2>{t("coachArea.trainees")}</h2>
              </div>
            </div>
            {isLoading ? (
              <div className="empty-state"><p>{t("coachArea.loading")}</p></div>
            ) : traineesLoadFailed ? (
              <div className="empty-state">
                <p>{t("coachArea.loadError")}</p>
                <button type="button" className="btn btn-light" onClick={load}>
                  {t("coachArea.retry")}
                </button>
              </div>
            ) : trainees.length === 0 ? (
              <div className="empty-state"><p>{t("coachArea.noTrainees")}</p></div>
            ) : (
              <div className="coach-trainee-grid">
                {trainees.map((trainee) => {
                  const pointValues = pointInputs[trainee.userId] ?? {
                    amount: "",
                    note: "",
                  };
                  return (
                    <article className="coach-trainee-card" key={trainee.registrationId}>
                      <div className="coach-trainee-identity">
                        <CoachTraineeAvatar
                          key={`${trainee.registrationId}:${trainee.profileImageUrl ?? ""}`}
                          name={trainee.participantName}
                          imageUrl={trainee.profileImageUrl}
                        />
                        <div className="coach-trainee-details">
                          <h3>{trainee.participantName}</h3>
                          <p>{trainee.courtName} · {trainee.sportType}</p>
                          <p>
                            {trainee.assignedDate ?? ""}
                            {trainee.assignedTime
                              ? ` · ${trainee.assignedTime.slice(0, 5)}`
                              : ""}
                          </p>
                          {typeof trainee.points === "number" && (
                            <p>{t("coachArea.points")}: {trainee.points}</p>
                          )}
                        </div>
                      </div>
                      <div className="coach-trainee-attendance-actions">
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={Boolean(busyAttendanceId) || isLoading}
                          onClick={() => handleRecordAttendance(trainee, "Present")}
                        >
                          {t("coachArea.recordPresent")}
                        </button>
                        <button
                          type="button"
                          className="btn btn-light"
                          disabled={Boolean(busyAttendanceId) || isLoading}
                          onClick={() => handleRecordAttendance(trainee, "Absent")}
                        >
                          {t("coachArea.recordAbsent")}
                        </button>
                      </div>
                      <div className="coach-trainee-points">
                        <label>
                          {t("coachArea.amount")}
                          <input
                            type="number"
                            step="1"
                            required
                            value={pointValues.amount}
                            onChange={(event) => setPointInputs((current) => ({
                              ...current,
                              [trainee.userId]: {
                                ...current[trainee.userId],
                                amount: event.target.value,
                              },
                            }))}
                          />
                        </label>
                        <label>
                          {t("coachArea.note")}
                          <input
                            required
                            value={pointValues.note}
                            onChange={(event) => setPointInputs((current) => ({
                              ...current,
                              [trainee.userId]: {
                                ...current[trainee.userId],
                                note: event.target.value,
                              },
                            }))}
                          />
                        </label>
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={Boolean(busyPointsUserId) || isLoading}
                          onClick={() => handleAdjustPoints(trainee)}
                        >
                          {busyPointsUserId === trainee.userId
                            ? t("coachArea.working")
                            : t("coachArea.adjustPoints")}
                        </button>
                      </div>
                      {Array.isArray(trainee.pointsHistory) &&
                        trainee.pointsHistory.slice(0, 3).map((entry) => (
                          <p key={entry.id}>
                            {entry.amount > 0 ? "+" : ""}
                            {entry.amount} · {entry.note} · {entry.balanceAfter}
                            {" · "}
                            {t("coachArea.pointsHistoryBy")
                              .replace(
                                "{name}",
                                entry.performedByName
                                  || entry.performedByUserId
                                  || t("common.noData")
                              )
                              .replace(
                                "{role}",
                                entry.performedByRole || t("common.noData")
                              )}
                          </p>
                        ))}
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
