import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { useUserProfiles } from "../context/UserProfileContext.jsx";
import ProtectedImage from "../components/ProtectedImage.jsx";
import { useCatalog } from "../context/CatalogContext.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";
import {
  getAttendanceOverwriteMessage,
  getAttendanceRecorder,
} from "../utils/attendanceDisplay.js";
import "./AdminExperience.css";

function normalizeStatus(status) {
  return String(status ?? "").toLowerCase();
}

function getLocalDateKey(value) {
  const date = value instanceof Date
    ? value
    : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const year = date.getFullYear();
  const month = String(
    date.getMonth() + 1
  ).padStart(2, "0");

  const day = String(
    date.getDate()
  ).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatDate(value, language) {
  if (!value || Number.isNaN(new Date(value).getTime())) return "--";

  const locale = language === "ar" ? "ar-EG" : language === "fr" ? "fr-FR" : "en-US";
  return new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeStyle: "short",
  }).format(new Date(value));
}

function translatedValue(t, key, fallback) {
  const value = t(key);
  return value === key ? fallback : value;
}

export default function AdminDashboardPage() {
  const { language, t } = useLanguage();
  const isArabic = language === "ar";
  const dashboardText = (key) => t(`adminExperience.dashboard.${key}`);
  const formatNumber = (value) => new Intl.NumberFormat(
    language === "ar" ? "ar-EG" : language === "fr" ? "fr-FR" : "en-US",
    { maximumFractionDigits: 2 }
  ).format(value);
  const {
    trainingRegistrations,
    attendanceRecords,
    knownUsers,
    updateTrainingStatus,
    updateTrainingPayment,
    refreshAttendance,
    recordAttendance,
    updateAttendanceStatus,
    isLoading,
    error,
  } = useUserProfiles();
  const {
    coaches,
    isCoachesLoading,
    coachesError,
    refreshCoaches,
  } = useCatalog();

  const [reviewingId, setReviewingId] =
    useState(null);
  const [reviewAssignments, setReviewAssignments] = useState({});

  const [actionError, setActionError] =
    useState("");

  const [actionMessage, setActionMessage] =
    useState("");

  const [paymentUpdatingId, setPaymentUpdatingId] = useState(null);
  const [paymentError, setPaymentError] = useState("");
  const [paymentMessage, setPaymentMessage] = useState("");
  const [attendanceDate, setAttendanceDate] = useState(
    () => getLocalDateKey(new Date())
  );
  const [attendanceCourtId, setAttendanceCourtId] = useState("");
  const [attendanceTime, setAttendanceTime] = useState("");
  const [attendanceStatuses, setAttendanceStatuses] = useState({});
  const [attendanceUpdatingId, setAttendanceUpdatingId] = useState(null);
  const [attendanceError, setAttendanceError] = useState("");
  const [attendanceMessage, setAttendanceMessage] = useState("");
  const [attendanceWriteResponse, setAttendanceWriteResponse] = useState(null);

  const today = getLocalDateKey(
    new Date()
  );

  useEffect(() => {
    let active = true;
    setAttendanceError("");
    refreshAttendance({
      sessionDate: attendanceDate,
      courtId: attendanceCourtId || undefined,
    }).catch((requestError) => {
      if (active) {
        setAttendanceError(requestError.message);
      }
    });
    return () => {
      active = false;
    };
  }, [attendanceCourtId, attendanceDate, refreshAttendance]);

  const pendingRegistrations = useMemo(
    () =>
      trainingRegistrations.filter(
        (registration) =>
          normalizeStatus(
            registration.status
          ) === "pending"
      ),
    [trainingRegistrations]
  );

  const approvedRegistrations = useMemo(
    () =>
      trainingRegistrations.filter(
        (registration) =>
          normalizeStatus(
            registration.status
          ) === "approved"
      ),
    [trainingRegistrations]
  );

  const todayRegistrations = useMemo(
    () =>
      trainingRegistrations.filter(
        (registration) =>
          getLocalDateKey(
            registration.createdAt
          ) === today
      ),
    [today, trainingRegistrations]
  );

  const revenue = useMemo(
    () =>
      approvedRegistrations.reduce(
        (total, registration) =>
          total +
          Number(
            registration.trainingPrice ??
              0
          ),
        0
      ),
    [approvedRegistrations]
  );

  async function reviewRegistration(registrationId, status) {
    setReviewingId(registrationId);
    setActionError("");
    setActionMessage("");

    try {
      const assignment = reviewAssignments[registrationId] ?? {};
      const review = {
        status: status === "approved" ? "Approved" : "Rejected",
        reviewNote: status === "approved"
          ? "تم التأكد من إثبات الدفع وقبول الطلب"
          : "تم رفض الطلب بعد مراجعة إثبات الدفع",
      };
      if (status === "approved") {
        if (assignment.coachId) review.assignedCoachId = assignment.coachId;
        if (assignment.assignedDate) review.assignedDate = assignment.assignedDate;
        if (assignment.assignedTime) {
          review.assignedTime = `${assignment.assignedTime}:00`;
        }
      }
      await updateTrainingStatus(registrationId, review);

      setActionMessage(
        status === "approved"
          ? dashboardText("registrationApproved")
          : dashboardText("registrationRejected")
      );
    } catch (requestError) {
      setActionError(
        requestError instanceof Error
          ? requestError.message
          : dashboardText("reviewFailed")
      );
    } finally {
      setReviewingId(null);
    }
  }

  async function savePayment(registrationId, changes) {
    setPaymentUpdatingId(registrationId);
    setPaymentError("");
    setPaymentMessage("");
    try {
      await updateTrainingPayment(registrationId, changes);
      setPaymentMessage(dashboardText("paymentSaved"));
    } catch (requestError) {
      setPaymentError(requestError.message || dashboardText("paymentSaveFailed"));
    } finally {
      setPaymentUpdatingId(null);
    }
  }

  async function saveAttendance(registration, status) {
    setAttendanceUpdatingId(registration.id);
    setAttendanceError("");
    setAttendanceMessage("");
    setAttendanceWriteResponse(null);
    try {
      const response = await recordAttendance({
        trainingRegistrationId: registration.id,
        sessionDate: attendanceDate,
        ...(attendanceTime ? { sessionTime: `${attendanceTime}:00` } : {}),
        status,
        courtId: attendanceCourtId || undefined,
      });
      setAttendanceWriteResponse(response);
      setAttendanceMessage(dashboardText("attendanceSaved"));
    } catch (requestError) {
      setAttendanceError(requestError.message || dashboardText("attendanceSaveFailed"));
    } finally {
      setAttendanceUpdatingId(null);
    }
  }

  async function saveAttendanceStatus(attendanceId, status) {
    setAttendanceUpdatingId(attendanceId);
    setAttendanceError("");
    setAttendanceMessage("");
    setAttendanceWriteResponse(null);
    try {
      const response = await updateAttendanceStatus(attendanceId, status);
      setAttendanceWriteResponse(response);
      setAttendanceMessage(dashboardText("attendanceUpdated"));
    } catch (requestError) {
      setAttendanceError(requestError.message || dashboardText("attendanceUpdateFailed"));
    } finally {
      setAttendanceUpdatingId(null);
    }
  }

  return (
    <div className="page section admin-experience-page admin-dashboard-page" dir={isArabic ? "rtl" : "ltr"}>
      <section className="courts-hero admin-hero admin-dashboard-hero">
        <div>
          <p className="eyebrow">{dashboardText("eyebrow")}</p>
          <h1>{dashboardText("title")}</h1>
          <p>{dashboardText("description")}</p>
        </div>
        <span className="admin-badge-big" aria-label={dashboardText("adminRole")}>
          K-HUB <span aria-hidden="true">/</span> {dashboardText("adminRole")}
        </span>
      </section>

      <section className="admin-stats-grid admin-dashboard-stats" aria-label={dashboardText("eyebrow")}>
        <article className="admin-stat-card">
          <span aria-hidden="true">◷</span>
          <strong>{formatNumber(todayRegistrations.length)}</strong>
          <p>{dashboardText("todayRequests")}</p>
        </article>

        <article className="admin-stat-card">
          <span aria-hidden="true">◌</span>
          <strong>{formatNumber(pendingRegistrations.length)}</strong>
          <p>{dashboardText("pendingRequests")}</p>
        </article>

        <article className="admin-stat-card">
          <span aria-hidden="true">✓</span>
          <strong>{formatNumber(approvedRegistrations.length)}</strong>
          <p>{dashboardText("approvedRequests")}</p>
        </article>

        <article className="admin-stat-card">
          <span aria-hidden="true">{t("userProfile.currency")}</span>
          <strong>{formatNumber(revenue)}</strong>
          <p>{dashboardText("approvedRevenue")} · {t("userProfile.currency")}</p>
        </article>

        <article className="admin-stat-card">
          <span aria-hidden="true">♙</span>
          <strong>{formatNumber(knownUsers.length)}</strong>
          <p>{dashboardText("usersCount")}</p>
        </article>
      </section>

      <section className="admin-dashboard-actions-section">
        <div className="section-heading admin-dashboard-section-heading">
          <div>
            <h2>{dashboardText("quickActions")}</h2>
          </div>
        </div>
        <div className="admin-actions-grid admin-dashboard-actions">
          <a className="admin-action-card" href="#pending-training-requests">
            <span aria-hidden="true">01</span>
            <div>
              <h3>{dashboardText("reviewRequests")}</h3>
              <p>{dashboardText("reviewRequestsDescription")}</p>
            </div>
          </a>
          <Link className="admin-action-card" to="/courts">
            <span aria-hidden="true">02</span>
            <div>
              <h3>{dashboardText("publicCourts")}</h3>
              <p>{dashboardText("publicCourtsDescription")}</p>
            </div>
          </Link>
          <Link className="admin-action-card" to="/admin/users">
            <span aria-hidden="true">03</span>
            <div>
              <h3>{dashboardText("users")}</h3>
              <p>{dashboardText("usersDescription")}</p>
            </div>
          </Link>
          <Link className="admin-action-card" to="/admin/courts">
            <span aria-hidden="true">04</span>
            <div>
              <h3>{dashboardText("manageCourts")}</h3>
              <p>{dashboardText("manageCourtsDescription")}</p>
            </div>
          </Link>
          <Link className="admin-action-card" to="/admin/coaches">
            <span aria-hidden="true">05</span>
            <div>
              <h3>{dashboardText("manageCoaches")}</h3>
              <p>{dashboardText("manageCoachesDescription")}</p>
            </div>
          </Link>
          <Link className="admin-action-card" to="/admin/training-registrations">
            <span aria-hidden="true">06</span>
            <div>
              <h3>{dashboardText("allRequests")}</h3>
              <p>{dashboardText("allRequestsDescription")}</p>
            </div>
          </Link>
          <Link className="admin-action-card" to="/admin/tournaments">
            <span aria-hidden="true">07</span>
            <div>
              <h3>{dashboardText("manageTournaments")}</h3>
              <p>{dashboardText("manageTournamentsDescription")}</p>
            </div>
          </Link>
          <a className="admin-action-card" href="#payment-management">
            <span aria-hidden="true">08</span>
            <div>
              <h3>{dashboardText("paymentUpdateTitle")}</h3>
              <p>{dashboardText("paymentsShortcutDescription")}</p>
            </div>
          </a>
          <a className="admin-action-card" href="#attendance-management">
            <span aria-hidden="true">09</span>
            <div>
              <h3>{dashboardText("attendanceTitle")}</h3>
              <p>{dashboardText("attendanceShortcutDescription")}</p>
            </div>
          </a>
        </div>
      </section>

      <section
        id="pending-training-requests"
        className="section compact-section admin-dashboard-section"
      >
        <div className="section-heading">
          <div>
            <p className="eyebrow">{dashboardText("pendingEyebrow")}</p>
            <h2>{dashboardText("pendingTitle")}</h2>
          </div>

          <span className="chip warning">
            {formatNumber(pendingRegistrations.length)} {dashboardText("requestUnit")}
          </span>
        </div>

        {error && (
          <p className="profile-error" role="alert">
            {error}
          </p>
        )}

        {actionError && (
          <p className="profile-error" role="alert">
            {actionError}
          </p>
        )}

        {actionMessage && (
          <p className="profile-success" role="status">
            {actionMessage}
          </p>
        )}

        {isLoading ? (
          <div className="empty-state">
            <h2>{dashboardText("loadingRequests")}</h2>
          </div>
        ) : pendingRegistrations.length ===
          0 ? (
          <div className="empty-state">
            <h2>{dashboardText("noPendingTitle")}</h2>
            <p>{dashboardText("noPendingDescription")}</p>
          </div>
        ) : (
          <div className="admin-pending-grid">
            {pendingRegistrations.map(
              (registration) => (
                <article
                  className="pending-payment-card"
                  key={registration.id}
                >
                  <div>
                    <span className="chip warning">
                      {dashboardText("pending")}
                    </span>

                    <h3>
                      {registration.courtName ??
                        registration.sportName ??
                        registration.sportType}
                    </h3>

                    <p>
                      {dashboardText("trainee")}: {registration.participantName}
                    </p>

                    <p>
                      {dashboardText("phone")}: {registration.phone || "--"}
                    </p>

                    <p>
                      {dashboardText("age")}: {registration.age} {dashboardText("years")}
                    </p>

                    <p>
                      {dashboardText("paymentMethod")}: {registration.paymentMethod || "--"}
                    </p>

                    <p>
                      {dashboardText("amount")}: {formatNumber(registration.trainingPrice ?? 0)}{" "}
                      {t("userProfile.currency")}
                    </p>

                    <p>
                      {dashboardText("transactionReference")}: {registration.transactionReference || "--"}
                    </p>

                    <small>
                      {formatDate(registration.createdAt, language)}
                    </small>
                  </div>

                  {registration.paymentProofImageUrl ? (
                    <ProtectedImage
                      src={
                        registration.paymentProofImageUrl
                      }
                      alt={`${t("userProfile.paymentProof")} ${registration.participantName}`}
                      className="profile-proof-image"
                    />
                  ) : (
                    <div className="proof-placeholder">
                      {dashboardText("noProof")}
                    </div>
                  )}

                  <div className="profile-edit-grid">
                    <label>
                      {dashboardText("coachOptional")}
                      <select
                        value={reviewAssignments[registration.id]?.coachId ?? ""}
                        disabled={isCoachesLoading}
                        onChange={(event) => setReviewAssignments((current) => ({
                          ...current,
                          [registration.id]: {
                            ...current[registration.id],
                            coachId: event.target.value,
                          },
                        }))}
                      >
                        <option value="">{dashboardText("noCoach")}</option>
                        {coaches
                          .filter((coach) =>
                            String(coach.sportType).toLowerCase() ===
                            String(registration.sportType).toLowerCase()
                          )
                          .map((coach) => (
                            <option key={coach.id} value={coach.id}>
                              {coach.name}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label>
                      {dashboardText("assignedDate")}
                      <input
                        type="date"
                        value={reviewAssignments[registration.id]?.assignedDate ?? ""}
                        onChange={(event) => setReviewAssignments((current) => ({
                          ...current,
                          [registration.id]: {
                            ...current[registration.id],
                            assignedDate: event.target.value,
                          },
                        }))}
                      />
                    </label>
                    <label>
                      {dashboardText("assignedTime")}
                      <input
                        type="time"
                        value={reviewAssignments[registration.id]?.assignedTime ?? ""}
                        onChange={(event) => setReviewAssignments((current) => ({
                          ...current,
                          [registration.id]: {
                            ...current[registration.id],
                            assignedTime: event.target.value,
                          },
                        }))}
                      />
                    </label>
                  </div>
                  {coachesError && (
                    <p className="profile-error" role="alert">
                      {dashboardText("coachesLoadFailed")} {coachesError}
                      <button type="button" className="btn btn-light" onClick={refreshCoaches}>
                        {dashboardText("retry")}
                      </button>
                    </p>
                  )}
                  {!isCoachesLoading &&
                    !coachesError &&
                    !coaches.some((coach) =>
                      String(coach.sportType).toLowerCase() ===
                      String(registration.sportType).toLowerCase()
                    ) && (
                      <p className="muted-paragraph">
                        {dashboardText("noCoachForSport")}
                      </p>
                    )}

                  <div className="admin-review-actions">
                    <button
                      className="btn btn-primary"
                      type="button"
                      disabled={
                        reviewingId ===
                        registration.id
                      }
                      onClick={() =>
                        reviewRegistration(
                          registration.id,
                          "approved"
                        )
                      }
                    >
                      {reviewingId ===
                      registration.id
                        ? dashboardText("reviewing")
                        : dashboardText("approve")}
                    </button>

                    <button
                      className="btn btn-danger"
                      type="button"
                      disabled={
                        reviewingId ===
                        registration.id
                      }
                      onClick={() =>
                        reviewRegistration(
                          registration.id,
                          "rejected"
                        )
                      }
                    >
                      {dashboardText("reject")}
                    </button>
                  </div>
                </article>
              )
            )}
          </div>
        )}
      </section>

      <section id="payment-management" className="section compact-section admin-dashboard-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">{dashboardText("paymentUpdateEyebrow")}</p>
            <h2>{dashboardText("paymentUpdateTitle")}</h2>
          </div>
        </div>

        {paymentError && <p className="profile-error" role="alert">{paymentError}</p>}
        {paymentMessage && <p className="profile-success" role="status">{paymentMessage}</p>}

        {trainingRegistrations.length === 0 ? (
          <div className="empty-state">
            <h2>{dashboardText("noPayments")}</h2>
          </div>
        ) : (
          <div className="admin-pending-grid admin-payment-grid">
            {trainingRegistrations.map((registration) => (
              <PaymentManagementForm
                key={`${registration.id}-${registration.paymentStatus}-${registration.amountPaid ?? ""}-${registration.paymentNote ?? ""}`}
                registration={registration}
                isSaving={paymentUpdatingId === registration.id}
                onSave={savePayment}
              />
            ))}
          </div>
        )}
      </section>

      <section id="attendance-management" className="section compact-section admin-dashboard-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">{dashboardText("attendanceEyebrow")}</p>
            <h2>{dashboardText("attendanceTitle")}</h2>
          </div>
        </div>

        <div className="profile-edit-grid admin-attendance-filters">
          <label>
            {dashboardText("sessionDate")}
            <input
              type="date"
              value={attendanceDate}
              onChange={(event) => setAttendanceDate(event.target.value)}
            />
          </label>
          <label>
            {dashboardText("court")}
            <select
              value={attendanceCourtId}
              onChange={(event) => setAttendanceCourtId(event.target.value)}
            >
              <option value="">{dashboardText("allCourts")}</option>
              {[...new Map(
                trainingRegistrations
                  .filter((item) => item.courtId)
                  .map((item) => [item.courtId, item.courtName])
              )].map(([courtId, courtName]) => (
                <option key={courtId} value={courtId}>{courtName ?? courtId}</option>
              ))}
            </select>
          </label>
          <label>
            {dashboardText("sessionTimeOptional")}
            <input
              type="time"
              value={attendanceTime}
              onChange={(event) => setAttendanceTime(event.target.value)}
            />
          </label>
        </div>

        {attendanceError && <p className="profile-error" role="alert">{attendanceError}</p>}
        {attendanceMessage && <p className="profile-success" role="status">{attendanceMessage}</p>}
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

        <h3 className="admin-dashboard-subheading">{dashboardText("approvedForAttendance")}</h3>
        {approvedRegistrations.length === 0 ? (
          <p className="muted-paragraph">{dashboardText("noApprovedRegistrations")}</p>
        ) : (
          <div className="admin-pending-grid">
            {approvedRegistrations
              .filter((registration) =>
                !attendanceCourtId || registration.courtId === attendanceCourtId
              )
              .map((registration) => (
                <article className="pending-payment-card admin-attendance-card" key={registration.id}>
                  <h3>{registration.participantName}</h3>
                  <p>{registration.courtName ?? registration.sportName}</p>
                  <label>
                    {dashboardText("attendanceStatus")}
                    <select
                      value={attendanceStatuses[registration.id] ?? "Present"}
                      onChange={(event) => setAttendanceStatuses((current) => ({
                        ...current,
                        [registration.id]: event.target.value,
                      }))}
                    >
                      <option value="Present">{dashboardText("present")}</option>
                      <option value="Absent">{dashboardText("absent")}</option>
                    </select>
                  </label>
                  <button
                    className="btn btn-primary"
                    type="button"
                    disabled={attendanceUpdatingId === registration.id}
                    onClick={() => saveAttendance(
                      registration,
                      attendanceStatuses[registration.id] ?? "Present"
                    )}
                  >
                    {attendanceUpdatingId === registration.id
                      ? dashboardText("saving")
                      : dashboardText("saveAttendance")}
                  </button>
                </article>
              ))}
          </div>
        )}

        <h3 className="admin-dashboard-subheading">{dashboardText("sessionHistory")}</h3>
        {attendanceRecords.length === 0 ? (
          <p className="muted-paragraph">{dashboardText("noAttendance")}</p>
        ) : (
          <div className="points-history-list admin-attendance-list">
            {attendanceRecords.map((attendance) => (
              <article key={attendance.id}>
                <strong className={String(attendance.status).toLowerCase() === "present" ? "admin-status-present" : "admin-status-absent"}>
                  {String(attendance.status).toLowerCase() === "present" ? dashboardText("present") : dashboardText("absent")}
                </strong>
                <div>
                  <p>{attendance.sessionUserName} · {attendance.courtName}</p>
                  <small>{attendance.sessionDate} {attendance.sessionTime ?? ""}</small>
                  <small>
                    {t("coachArea.attendanceRecordedBy").replace(
                      "{name}",
                      getAttendanceRecorder(attendance, t)
                    )}
                  </small>
                  {getAttendanceOverwriteMessage(attendance, language, t) && (
                    <small>{getAttendanceOverwriteMessage(attendance, language, t)}</small>
                  )}
                </div>
                <label>
                  {dashboardText("changeStatus")}
                  <select
                    value={attendance.status}
                    onChange={(event) => saveAttendanceStatus(
                      attendance.id,
                      event.target.value
                    )}
                    disabled={attendanceUpdatingId === attendance.id}
                  >
                    <option value="Present">{dashboardText("present")}</option>
                    <option value="Absent">{dashboardText("absent")}</option>
                  </select>
                </label>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function PaymentManagementForm({ registration, isSaving, onSave }) {
  const { t } = useLanguage();
  const text = (key) => t(`adminExperience.dashboard.${key}`);
  const [paymentStatus, setPaymentStatus] = useState(
    registration.paymentStatus ?? "Pending"
  );
  const [amountPaid, setAmountPaid] = useState(
    registration.amountPaid == null ? "" : String(registration.amountPaid)
  );
  const [reference, setReference] = useState(
    registration.paymentTransactionReference ?? ""
  );
  const [note, setNote] = useState(registration.paymentNote ?? "");

  useEffect(() => {
    setPaymentStatus(registration.paymentStatus ?? "Pending");
    setAmountPaid(registration.amountPaid == null ? "" : String(registration.amountPaid));
    setReference(registration.paymentTransactionReference ?? "");
    setNote(registration.paymentNote ?? "");
  }, [
    registration.amountPaid,
    registration.paymentNote,
    registration.paymentStatus,
    registration.paymentTransactionReference,
  ]);

  function submit(event) {
    event.preventDefault();
    const changes = { paymentStatus };
    const currentAmount = registration.amountPaid == null
      ? ""
      : String(registration.amountPaid);

    if (amountPaid !== currentAmount) {
      if (amountPaid === "") {
        if (registration.amountPaid != null) {
          changes.clearAmountPaid = true;
        }
      } else {
        changes.amountPaid = Number(amountPaid);
      }
    }
    if (reference !== (registration.paymentTransactionReference ?? "")) {
      changes.paymentTransactionReference = reference;
    }
    if (note !== (registration.paymentNote ?? "")) {
      changes.paymentNote = note;
    }

    onSave(registration.id, changes);
  }

  return (
    <form className="pending-payment-card" onSubmit={submit}>
      <h3>{registration.participantName}</h3>
      <p>{registration.courtName ?? registration.sportName}</p>
      <p className="admin-registration-status">
        <span>{text("paymentStatus")}:</span>{" "}
        {translatedValue(
          t,
          `userProfile.status${String(registration.status ?? "").toLowerCase().replace(/^./, (letter) => letter.toUpperCase())}`,
          registration.status
        )}
      </p>
      <label>
        {t("userProfile.paymentStatus")}
        <select
          value={paymentStatus}
          onChange={(event) => setPaymentStatus(event.target.value)}
        >
          {["Pending", "Paid", "Failed", "Refunded", "PartiallyPaid"].map((status) => (
            <option key={status} value={status}>
              {translatedValue(t, `userProfile.paymentStatuses.${status}`, status)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {text("amountPaid")}
        <input
          type="number"
          min="0"
          step="0.01"
          value={amountPaid}
          onChange={(event) => setAmountPaid(event.target.value)}
          placeholder={registration.amountDue == null
            ? text("amountUnspecified")
            : `${text("dueAmount")} ${registration.amountDue}`}
        />
      </label>
      <label>
        {text("paymentReference")}
        <input
          value={reference}
          onChange={(event) => setReference(event.target.value)}
        />
      </label>
      <label>
        {text("paymentNote")}
        <input
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>
      <button className="btn btn-primary" type="submit" disabled={isSaving}>
        {isSaving ? text("saving") : text("savePayment")}
      </button>
    </form>
  );
}