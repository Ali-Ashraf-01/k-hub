import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";

import { useUserProfiles } from "../context/UserProfileContext.jsx";
import ProtectedImage from "../components/ProtectedImage.jsx";
import { validateImageFile } from "../utils/imageUtils.js";
import {
  describeTournamentError,
  getPlayerTournamentProfile,
} from "../services/tournamentService.js";
import "./UserProfilePage.css";
import "./AdminExperience.css";

function registrationStatus(status, t) {
  const normalizedStatus = String(status ?? "").toLowerCase();

  if (normalizedStatus === "approved") {
    return {
      label: t("userProfile.statusApproved"),
      className: "success",
    };
  }

  if (normalizedStatus === "rejected") {
    return {
      label: t("userProfile.statusRejected"),
      className: "danger-chip",
    };
  }

  if (normalizedStatus === "cancelled" || normalizedStatus === "canceled") {
    return {
      label: t("userProfile.statusCancelled"),
      className: "danger-chip",
    };
  }

  return {
    label: t("userProfile.statusPending"),
    className: "warning",
  };
}
function formatDate(value, language) {
  if (!value) return "";

  const locale = language === "ar" ? "ar-EG" : language === "fr" ? "fr-FR" : "en-US";
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function getInitials(name) {
  return String(name ?? "U")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function translatedValue(t, key, fallback) {
  const translated = t(key);
  return translated === key ? fallback : translated;
}

export default function UserProfilePage() {
  const { userId: routeUserId } = useParams();
  const { user, isAdmin } = useAuth();
  const { language, t } = useLanguage();
  const isArabic = language === "ar";

  const {
    getProfile,
    upsertProfile,
    trainingRegistrations,
    refreshAttendance,
    adjustPoints,
    updateTrainingStatus,
  } = useUserProfiles();

  const targetUserId = routeUserId ?? user?.id;
  const profile = getProfile(targetUserId);
  const isOwner = user?.id === targetUserId;
  const canView = Boolean(profile && (isOwner || isAdmin));

 
  const userRegistrations = useMemo(
    () =>
      trainingRegistrations
        .filter((registration) => registration.userId === targetUserId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [targetUserId, trainingRegistrations]
  );

  const [editForm, setEditForm] = useState(() => ({
    name: profile?.name ?? "",
    phone: profile?.phone ?? "",
    age: profile?.age ? String(profile.age) : "",
    preferredSport: profile?.preferredSport ?? "",
  }));
  const [profileImageFile, setProfileImageFile] = useState(null);
  const [profileMessage, setProfileMessage] = useState("");
  const [profileError, setProfileError] = useState("");
  const [pointsAmount, setPointsAmount] = useState("10");
  const [pointsNote, setPointsNote] = useState("");
  const [pointsMessage, setPointsMessage] = useState("");
  const [previewImage, setPreviewImage] = useState(null);
  const [attendanceHistory, setAttendanceHistory] = useState([]);
  const [attendanceError, setAttendanceError] = useState("");
  const [isAttendanceLoading, setIsAttendanceLoading] = useState(true);
  const [reviewingRegistrationId, setReviewingRegistrationId] = useState(null);
  const [honoraryProfile, setHonoraryProfile] = useState(null);
  const [honoraryError, setHonoraryError] = useState("");
  const [honoraryLoaded, setHonoraryLoaded] = useState(false);

  useEffect(() => {
    let isActive = true;
    setIsAttendanceLoading(true);
    refreshAttendance({ userId: targetUserId })
      .then((records) => {
        if (isActive) {
          setAttendanceHistory(records);
          setAttendanceError("");
        }
      })
      .catch((requestError) => {
        if (isActive) {
          setAttendanceError(requestError.message);
        }
      })
      .finally(() => {
        if (isActive) {
          setIsAttendanceLoading(false);
        }
      });

    return () => {
      isActive = false;
    };
  }, [refreshAttendance, targetUserId]);

  // Honorary tournament points (public player profile) — clearly separate from
  // training points.
  useEffect(() => {
    let isActive = true;
    setHonoraryLoaded(false);
    setHonoraryError("");
    getPlayerTournamentProfile(targetUserId)
      .then((data) => {
        if (isActive) {
          setHonoraryProfile(data);
          setHonoraryError("");
        }
      })
      .catch((requestError) => {
        if (isActive) {
          setHonoraryError(
            describeTournamentError(
              requestError,
              t("userProfile.tournamentPointsLoadFailed")
            )
          );
          setHonoraryProfile(null);
        }
      })
      .finally(() => {
        if (isActive) {
          setHonoraryLoaded(true);
        }
      });

    return () => {
      isActive = false;
    };
  }, [targetUserId, t]);

  useEffect(() => {
    if (!profile) {
      return;
    }

    setEditForm({
      name: profile.name ?? "",
      phone: profile.phone ?? "",
      age: profile.age ? String(profile.age) : "",
      preferredSport: profile.preferredSport ?? "",
    });
    setProfileImageFile(null);
    setProfileMessage("");
    setProfileError("");
  }, [
    targetUserId,
    profile?.age,
    profile?.name,
    profile?.phone,
    profile?.preferredSport,
  ]);

  if (!canView) {
    return (
      <div className="page section admin-experience-page user-profile-page" dir={isArabic ? "rtl" : "ltr"}>
        <div className="empty-state profile-unavailable">
          <h1>{t("userProfile.unavailableTitle")}</h1>
          <p>{t("userProfile.unavailableDescription")}</p>
          <Link className="btn btn-primary" to="/">
            {t("userProfile.home")}
          </Link>
        </div>
      </div>
    );
  }
const approvedRegistrationCount = userRegistrations.filter(
  (registration) =>
    String(registration.status ?? "").toLowerCase() === "approved"
).length;

const pendingRegistrationCount = userRegistrations.filter(
  (registration) =>
    String(registration.status ?? "").toLowerCase() === "pending"
).length;

async function saveProfile(event) {
  event.preventDefault();

  setProfileError("");
  setProfileMessage("");

  const age = Number(editForm.age);

  if (editForm.name.trim().length < 2) {
    setProfileError(t("userProfile.nameInvalid"));
    return;
  }

  if (
    editForm.age &&
    (!Number.isInteger(age) || age < 5 || age > 100)
  ) {
    setProfileError(t("userProfile.ageInvalid"));
    return;
  }

  try {
    if (profileImageFile) {
      const imageError = validateImageFile(
        profileImageFile,
        "الصورة الشخصية"
      );

      if (imageError) {
        setProfileError(imageError);
        return;
      }
    }

    await upsertProfile(targetUserId, {
      name: editForm.name.trim(),
      phone: editForm.phone.trim(),
      age: editForm.age ? age : "",
      preferredSport: editForm.preferredSport,
      ...(profileImageFile ? { profileImage: profileImageFile } : {}),
    });

    setProfileImageFile(null);
    setProfileMessage(
      t("userProfile.profileSaved")
    );
  } catch (error) {
    setProfileError(
      error instanceof Error
        ? error.message
        : t("userProfile.profileUpdateFailed")
    );
  }
}

async function changePoints(direction) {
  setPointsMessage("");

  try {
    const enteredAmount = Number(pointsAmount);
    if (!Number.isInteger(enteredAmount) || enteredAmount <= 0) {
      setPointsMessage(t("userProfile.pointsAmountInvalid"));
      return;
    }
    const amount = enteredAmount * direction;

    const updated = await adjustPoints({
      userId: targetUserId,
      amount,
      note: pointsNote,
    });

    setPointsMessage(
      t("userProfile.pointsUpdated").replace("{points}", String(updated.points))
    );

    setPointsNote("");
  } catch (error) {
    setPointsMessage(
      error instanceof Error
        ? error.message
        : t("userProfile.pointsUpdateFailed")
    );
  }
}

async function reviewFromProfile(registrationId, status) {
  setReviewingRegistrationId(registrationId);
  setProfileError("");
  setProfileMessage("");
  try {
    await updateTrainingStatus(registrationId, status);
    setProfileMessage(
      status === "approved"
        ? t("userProfile.registrationApproved")
        : t("userProfile.registrationRejected")
    );
  } catch (requestError) {
    setProfileError(requestError.message || t("userProfile.registrationReviewFailed"));
  } finally {
    setReviewingRegistrationId(null);
  }
}

  return (
    <div className="page section admin-experience-page user-profile-page" dir={isArabic ? "rtl" : "ltr"}>
      <section className="profile-hero-card">
        <div className="profile-avatar-wrap">
          <ProtectedImage
            src={profile.profileImage}
            alt={`${t("userProfile.profilePhoto")} ${profile.name}`}
            className="profile-avatar-image"
            fallback={<span>{getInitials(profile.name)}</span>}
          />
        </div>

        <div className="profile-hero-content">
          <p className="eyebrow">{t("userProfile.eyebrow")}</p>
          <h1>{profile.name}</h1>
          <p>{profile.email || t("userProfile.noValue")}</p>
          <div className="profile-meta-row">
            <span>{t("userProfile.privateProfile")}</span>
            {profile.role && (
              <span>
                {t("userProfile.role")}: {translatedValue(t, `userProfile.roles.${profile.role}`, profile.role)}
              </span>
            )}
            {typeof profile.isActive === "boolean" && (
              <span className={profile.isActive ? "profile-account-active" : "profile-account-inactive"}>
                {t("userProfile.accountStatus")}: {t(profile.isActive ? "userProfile.active" : "userProfile.inactive")}
              </span>
            )}
            {profile.age && <span>{t("userProfile.age")}: {profile.age} {t("userProfile.years")}</span>}
            {profile.preferredSport && (
              <span>
                {t("userProfile.favoriteSport")}: {translatedValue(t, `userProfile.sports.${profile.preferredSport}`, profile.preferredSport)}
              </span>
            )}
          </div>
        </div>

        <div className="points-orb">
          <small>{t("userProfile.pointsBalance")}</small>
          <strong>{profile.points}</strong>
          <span>{t("userProfile.pointUnit")}</span>
        </div>
      </section>

      <section className="profile-stats-grid" aria-label={t("userProfile.statistics")}>
        <article>
          <span aria-hidden="true">▤</span>
          <strong>{userRegistrations.length}</strong>
          <p>{t("userProfile.registrations")}</p>
        </article>
        <article>
          <span aria-hidden="true">✓</span>
          <strong>{approvedRegistrationCount}</strong>
          <p>{t("userProfile.approvedRegistrations")}</p>
        </article>
        <article>
          <span aria-hidden="true">◷</span>
          <strong>{pendingRegistrationCount}</strong>
          <p>{t("userProfile.pendingRegistrations")}</p>
        </article>
        <article>
          <span aria-hidden="true">＋</span>
          <strong>{profile.points}</strong>
          <p>{t("userProfile.currentPoints")}</p>
        </article>
      </section>

      <section
        className="profile-panel profile-honorary-panel"
        aria-label={t("userProfile.tournamentPointsTitle")}
      >
        <div className="profile-panel-heading">
          <div>
            <p className="eyebrow">{t("userProfile.tournamentPointsEyebrow")}</p>
            <h2>{t("userProfile.tournamentPointsTitle")}</h2>
          </div>
        </div>

        {!honoraryLoaded && (
          <p className="tournament-rules-empty">
            {t("userProfile.tournamentPointsLoading")}
          </p>
        )}
        {honoraryError && <p className="profile-error">{honoraryError}</p>}
        {honoraryProfile && (
          <>
            <div className="profile-honorary-total">
              <span>{t("userProfile.tournamentPointsTotal")}</span>
              <strong>{honoraryProfile.totalPoints ?? 0}</strong>
            </div>

            {(honoraryProfile.achievements ?? []).length > 0 ? (
              <ul className="profile-achievements-grid">
                {honoraryProfile.achievements.map((achievement, index) => (
                  <li
                    className="profile-achievement"
                    key={
                      achievement.tournamentId ??
                      achievement.slug ??
                      `${achievement.placement}-${index}`
                    }
                  >
                    <strong>{achievement.title}</strong>
                    <span>{achievement.sportType}</span>
                    <small>{formatDate(achievement.date, language)}</small>
                    <em>
                      {achievement.placement} ·{" "}
                      {achievement.points} {t("userProfile.tournamentPointsPoints")}
                    </em>
                    {achievement.teamName && (
                      <small className="profile-achievement-team">
                        {achievement.teamName}
                      </small>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="tournament-rules-empty">
                {t("userProfile.tournamentPointsEmpty")}
              </p>
            )}

            {(honoraryProfile.monthly ?? []).length > 0 && (
              <div className="profile-monthly-record">
                <h3>{t("userProfile.tournamentPointsMonthly")}</h3>
                <ul>
                  {honoraryProfile.monthly.map((entry) => (
                    <li key={entry.month}>
                      <span>{entry.month}</span>
                      <strong>{entry.points}</strong>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </section>

      <div className={`profile-columns${isAdmin ? " has-admin-tools" : ""}`}>
        <section className="profile-panel">
          <div className="profile-panel-heading">
            <div>
              <p className="eyebrow">{t("userProfile.informationEyebrow")}</p>
              <h2>{t("userProfile.informationTitle")}</h2>
            </div>
          </div>

          <dl className="profile-details-list">
            <div><dt>{t("userProfile.name")}</dt><dd>{profile.name || t("userProfile.noValue")}</dd></div>
            <div><dt>{t("userProfile.email")}</dt><dd>{profile.email || t("userProfile.noValue")}</dd></div>
            <div><dt>{t("userProfile.phone")}</dt><dd>{profile.phone || t("userProfile.noValue")}</dd></div>
            <div><dt>{t("userProfile.age")}</dt><dd>{profile.age ? `${profile.age} ${t("userProfile.years")}` : t("userProfile.noValue")}</dd></div>
            <div>
              <dt>{t("userProfile.preferredSport")}</dt>
              <dd>
                {profile.preferredSport
                  ? translatedValue(t, `userProfile.sports.${profile.preferredSport}`, profile.preferredSport)
                  : t("userProfile.noValue")}
              </dd>
            </div>
          </dl>

          {isOwner && (
            <form className="profile-edit-form" onSubmit={saveProfile}>
              <h3>{t("userProfile.editMyProfile")}</h3>
              <div className="profile-edit-grid">
                <label>
                  {t("userProfile.name")}
                  <input
                    value={editForm.name}
                    autoComplete="name"
                    onChange={(event) =>
                      setEditForm({ ...editForm, name: event.target.value })
                    }
                  />
                </label>
                <label>
                  {t("userProfile.phone")}
                  <input
                    value={editForm.phone}
                    autoComplete="tel"
                    inputMode="tel"
                    onChange={(event) =>
                      setEditForm({ ...editForm, phone: event.target.value })
                    }
                  />
                </label>
                <label>
                  {t("userProfile.age")}
                  <input
                    type="number"
                    min="5"
                    max="100"
                    value={editForm.age}
                    onChange={(event) =>
                      setEditForm({ ...editForm, age: event.target.value })
                    }
                  />
                </label>
                <label>
                  {t("userProfile.preferredSport")}
                  <select
                    value={editForm.preferredSport}
                    onChange={(event) =>
                      setEditForm({
                        ...editForm,
                        preferredSport: event.target.value,
                      })
                    }
                  >
                    <option value="">{t("userProfile.chooseSport")}</option>
                    {["Basketball", "Handball", "Tennis", "Padel", "Fitness"].map((value) => {
                      return <option key={value} value={value}>
                        {translatedValue(t, `userProfile.sports.${value}`, value)}
                      </option>;
                    })}
                  </select>
                </label>
              </div>

              <label className="profile-image-input">
                {t("userProfile.updateImage")}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => {
                    const file = event.target.files?.[0] ?? null;
                    const imageError = file
                      ? validateImageFile(file, "الصورة الشخصية")
                      : null;
                    if (imageError) {
                      event.target.value = "";
                      setProfileImageFile(null);
                      setProfileError(imageError);
                      return;
                    }
                    setProfileImageFile(file);
                    setProfileError("");
                  }}
                />
              </label>

              {profileError && <p className="profile-error" role="alert">{profileError}</p>}
              {profileMessage && <p className="profile-success" role="status">{profileMessage}</p>}

              <button className="btn btn-primary profile-save-button" type="submit">
                {t("userProfile.saveChanges")}
              </button>
            </form>
          )}
        </section>

        {isAdmin && (
          <section className="profile-panel admin-points-panel">
            <div className="profile-panel-heading">
              <div>
                <p className="eyebrow">{t("userProfile.pointsEyebrow")}</p>
                <h2>{t("userProfile.pointsTitle")}</h2>
              </div>
            </div>

            <label>
              {t("userProfile.pointsAmount")}
              <input
                type="number"
                min="1"
                step="1"
                value={pointsAmount}
                onChange={(event) => setPointsAmount(event.target.value)}
              />
            </label>
            <label>
              {t("userProfile.pointsReason")}
              <input
                value={pointsNote}
                onChange={(event) => setPointsNote(event.target.value)}
                placeholder={t("userProfile.pointsReasonPlaceholder")}
              />
            </label>
            <div className="points-actions">
              <button className="btn btn-primary" type="button" onClick={() => changePoints(1)}>
                {t("userProfile.addPoints")}
              </button>
              <button className="btn btn-danger" type="button" onClick={() => changePoints(-1)}>
                {t("userProfile.deductPoints")}
              </button>
            </div>
            {pointsMessage && <p className="points-message" role="status">{pointsMessage}</p>}
          </section>
        )}
      </div>



      <section className="profile-panel profile-wide-panel">
        <div className="profile-panel-heading">
          <div>
            <p className="eyebrow">{t("userProfile.requestsEyebrow")}</p>
            <h2>{t("userProfile.requestsTitle")}</h2>
          </div>
          {isOwner && (
            <Link className="link-btn profile-new-registration" to="/courts">
              {t("userProfile.newRegistration")}
            </Link>
          )}
        </div>

        {!isOwner && profileError && (
          <p className="profile-error" role="alert">{profileError}</p>
        )}
        {!isOwner && profileMessage && (
          <p className="profile-success" role="status">{profileMessage}</p>
        )}

        {userRegistrations.length === 0 ? (
          <div className="empty-state compact-empty">
            <h3>{t("userProfile.noRequests")}</h3>
          </div>
        ) : (
          <div className="training-history-grid">
            {userRegistrations.map((registration) => {
              const status = registrationStatus(registration.status, t);
              const paymentStatusKey = `userProfile.paymentStatuses.${String(registration.paymentStatus ?? "").replace(/[^a-zA-Z]/g, "")}`;
              const paymentStatus = translatedValue(
                t,
                paymentStatusKey,
                registration.paymentStatus
              );
              const translatedSport = translatedValue(
                t,
                `userProfile.sports.${registration.sportType}`,
                registration.sportType
              );

              return (
                <article className="training-history-card" key={registration.id}>
                  <div className="training-history-copy">
                    <span className={`chip ${status.className}`}>{status.label}</span>
                    <h3>{registration.sportName ?? translatedSport}</h3>
                    <p><span>{t("userProfile.player")}:</span> {registration.participantName ?? profile.name}</p>
                    {registration.assignedCoachName && (
                      <p><span>{t("userProfile.coach")}:</span> {registration.assignedCoachName}</p>
                    ) || <p><span>{t("userProfile.coach")}:</span> {t("userProfile.noValue")}</p>}
                    <p><span>{t("userProfile.court")}:</span> {registration.courtName || t("userProfile.noValue")}</p>
                    <p>
                      <span>{t("userProfile.age")}:</span>{" "}
                      {registration.age != null && registration.age !== ""
                        ? `${registration.age} ${t("userProfile.years")}`
                        : t("userProfile.noValue")}
                    </p>
                    <p><span>{t("userProfile.paymentMethod")}:</span> {registration.paymentMethod || t("userProfile.noValue")}</p>
                    <p><span>{t("userProfile.paymentStatus")}:</span> {paymentStatus || t("userProfile.noValue")}</p>
                    <p>
                      <span>{t("userProfile.amount")}:</span>{" "}
                      {registration.trainingPrice != null
                        ? `${registration.trainingPrice} ${t("userProfile.currency")}`
                        : t("userProfile.noValue")}
                    </p>
                    <p className="profile-transaction-reference">
                      <span>{t("userProfile.transactionReference")}:</span>{" "}
                      {registration.transactionReference || t("userProfile.noValue")}
                    </p>
                    <small>
                      {t("userProfile.submittedAt")}: {formatDate(registration.createdAt, language) || t("userProfile.noValue")}
                    </small>
                  </div>

                  {(registration.profileImageUrl || registration.paymentProofImageUrl) && (
                    <div className="training-history-images">
                      {registration.profileImageUrl && (
                        <div className="training-profile-image">
                          <ProtectedImage
                            src={registration.profileImageUrl}
                            alt={`${t("userProfile.profilePhoto")} ${registration.participantName ?? profile.name}`}
                          />
                          <span>{t("userProfile.player")}</span>
                        </div>
                      )}

                      {registration.paymentProofImageUrl && (
                        <button
                          className="training-payment-trigger"
                          type="button"
                          aria-label={`${t("userProfile.previewPaymentProof")}: ${registration.participantName ?? profile.name}`}
                          onClick={() =>
                            setPreviewImage({
                              src: registration.paymentProofImageUrl,
                              alt: `${t("userProfile.paymentProof")} - ${registration.participantName ?? profile.name}`,
                              isProtected: true,
                            })
                          }
                        >
                          <ProtectedImage
                            src={registration.paymentProofImageUrl}
                            alt={`${t("userProfile.paymentProof")} - ${registration.participantName ?? profile.name}`}
                            className="profile-proof-image"
                          />
                          <span>{t("userProfile.paymentProof")}</span>
                          <small>{t("userProfile.previewPaymentProof")}</small>
                        </button>
                      )}
                    </div>
                  )}

                  {isAdmin &&
                    String(registration.status).toLowerCase() === "pending" && (
                    <div className="training-admin-actions">
                      <button
                        className="btn btn-primary"
                        type="button"
                        disabled={reviewingRegistrationId === registration.id}
                        onClick={() => reviewFromProfile(registration.id, "approved")}
                      >
                        {t("userProfile.approve")}
                      </button>
                      <button
                        className="btn btn-danger"
                        type="button"
                        disabled={reviewingRegistrationId === registration.id}
                        onClick={() => reviewFromProfile(registration.id, "rejected")}
                      >
                        {t("userProfile.reject")}
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="profile-panel profile-wide-panel">
        <div className="profile-panel-heading">
          <div>
            <p className="eyebrow">{t("userProfile.attendanceEyebrow")}</p>
            <h2>{t("userProfile.attendanceTitle")}</h2>
          </div>
        </div>

        {isAttendanceLoading ? (
          <p className="muted-paragraph">{t("userProfile.attendanceLoading")}</p>
        ) : attendanceError ? (
          <p className="profile-error" role="alert">{attendanceError}</p>
        ) : attendanceHistory.length === 0 ? (
          <p className="muted-paragraph">{t("userProfile.noAttendance")}</p>
        ) : (
          <div className="points-history-list">
            {attendanceHistory.map((attendance) => (
              <article key={attendance.id}>
                <strong className={
                  String(attendance.status).toLowerCase() === "present"
                    ? "points-positive profile-attendance-present"
                    : "points-negative profile-attendance-absent"
                }>
                  {String(attendance.status).toLowerCase() === "present"
                    ? t("userProfile.present")
                    : String(attendance.status).toLowerCase() === "absent"
                      ? t("userProfile.absent")
                      : attendance.status}
                </strong>
                <div>
                  <p>{attendance.courtName ?? t("userProfile.noValue")} · {attendance.sessionDate ?? t("userProfile.noValue")}</p>
                  <small>
                    {attendance.sessionTime ?? t("userProfile.noValue")} · {attendance.coachName ?? t("userProfile.noValue")}
                  </small>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="profile-panel profile-wide-panel">
        <div className="profile-panel-heading">
          <div>
            <p className="eyebrow">{t("userProfile.pointsHistoryEyebrow")}</p>
            <h2>{t("userProfile.pointsHistoryTitle")}</h2>
          </div>
        </div>

        {profile.pointsHistory.length === 0 ? (
          <p className="muted-paragraph">{t("userProfile.noPointsHistory")}</p>
        ) : (
          <div className="points-history-list">
            {profile.pointsHistory.map((item) => (
              <article key={item.id}>
                <strong className={item.amount >= 0 ? "points-positive" : "points-negative"}>
                  {item.amount >= 0 ? "+" : ""}{item.amount}
                </strong>
                <div>
                  <p>{item.note}</p>
                  <small>{item.adminName || t("userProfile.noValue")} • {formatDate(item.createdAt, language)}</small>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {previewImage && (
        <div
          className="image-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={previewImage.alt}
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="image-lightbox-content"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="image-lightbox-close"
              type="button"
              aria-label={t("userProfile.closeImage")}
              onClick={() => setPreviewImage(null)}
            >
              ×
            </button>
           {previewImage.isProtected ? (
            <ProtectedImage
              src={previewImage.src}
              alt={previewImage.alt}
              className="payment-proof-image"
            />
          ) : (
            <img
              src={previewImage.src}
              alt={previewImage.alt}
              className="payment-proof-image"
            />
          )}
        </div>
      </div>
    )}
  </div>
);
}