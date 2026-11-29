import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";

import TournamentPaymentFields from "../components/TournamentPaymentFields.jsx";
import TournamentStatusChip from "../components/TournamentStatusChip.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";
import { useTournaments } from "../context/TournamentContext.jsx";
import { useUserProfiles } from "../context/UserProfileContext.jsx";
import {
  buildIndividualRegistrationForm,
  describeTournamentError,
  getTournamentBySlug,
  isProfileIncompleteError,
  registerIndividual,
} from "../services/tournamentService.js";
import {
  findBlockingRegistration,
  formatDateTimeOffset,
  formatMoney,
  isFull,
  isRegistrationWindowOpen,
} from "../utils/tournamentDisplay.js";
import { resolveImageUrl } from "../utils/imageUtils.js";
import "./TrainingRegistrationPage.css";
import "./TournamentRegisterPage.css";
import "./TournamentRegistrationOverride.css";

function initials(name) {
  return String(name ?? "K")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

export default function TournamentRegisterPage() {
  const { slug } = useParams();
  const { user } = useAuth();
  const { language, t } = useLanguage();
  const { myRegistrations, refreshMyRegistrations } = useTournaments();
  const { getProfile, isLoading: isProfileLoading } = useUserProfiles();

  const [tournament, setTournament] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [form, setForm] = useState({
    phone: "",
    paymentMethod: "",
    transactionReference: "",
  });
  const [proofImage, setProofImage] = useState(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [profileGate, setProfileGate] = useState(false);

  const profile = getProfile(user?.id);
  const profileName = profile?.name || user?.name || "";
  const profileImage = profile?.profileImage || "";
  const blockingRegistration = useMemo(
    () => findBlockingRegistration(myRegistrations, tournament?.id),
    [myRegistrations, tournament?.id]
  );

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setLoadError("");
    getTournamentBySlug(slug)
      .then((data) => {
        if (active) setTournament(data);
      })
      .catch((requestError) => {
        if (active) {
          setTournament(null);
          setLoadError(
            describeTournamentError(requestError, t("tournamentRegistration.loadFailed"))
          );
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, t]);

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setError("");
  }

  function validate() {
    if (String(form.phone).trim().length > 30) {
      return t("tournamentRegistration.phoneTooLong");
    }
    if (!form.paymentMethod) return t("tournamentRegistration.paymentRequired");
    if (!form.transactionReference.trim()) {
      return t("tournamentRegistration.referenceRequired");
    }
    if (form.transactionReference.trim().length > 150) {
      return t("tournamentRegistration.requiredFields");
    }
    if (!proofImage) return t("tournamentRegistration.proofRequired");
    if (!acknowledged) return t("tournamentRegistration.ackRequired");
    return null;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setIsSubmitting(true);
    try {
      const body = await buildIndividualRegistrationForm({
        tournamentId: tournament.id,
        phone: form.phone,
        paymentMethod: form.paymentMethod,
        transactionReference: form.transactionReference,
        paymentProofImage: proofImage,
        acknowledgedPublicProfile: acknowledged,
      });
      const registration = await registerIndividual(body);
      setResult(registration);
      await refreshMyRegistrations().catch(() => undefined);
    } catch (requestError) {
      if (isProfileIncompleteError(requestError)) {
        setProfileGate(true);
      } else {
        setError(
          describeTournamentError(
            requestError,
            t("tournamentRegistration.loadFailed")
          )
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  const dir = language === "ar" ? "rtl" : "ltr";

  if (isLoading) {
    return (
      <main className="training-registration-page tournament-registration-page" dir={dir}>
        <section className="training-registration-missing">
          <h1>{t("tournamentRegistration.loading")}</h1>
        </section>
      </main>
    );
  }

  if (loadError || !tournament) {
    return (
      <main className="training-registration-page tournament-registration-page" dir={dir}>
        <section className="training-registration-missing">
          <h1>{t("tournamentRegistration.blockedTitle")}</h1>
          <p>{loadError || t("tournamentRegistration.loadFailed")}</p>
          <Link className="btn btn-primary" to="/tournaments">
            {t("tournamentRegistration.viewTournament")}
          </Link>
        </section>
      </main>
    );
  }

  if (result) {
    return (
      <main className="training-registration-page tournament-registration-page" dir={dir}>
        <section className="training-registration-shell">
          <header className="training-registration-header">
            <Link to={`/tournaments/${tournament.slug}`} className="registration-back-link">
              ← {t("tournamentRegistration.back")}
            </Link>
            <span>K-HUB TOURNAMENT ENTRY</span>
            <h1>{t("tournamentRegistration.successTitle")}</h1>
            <p>{t("tournamentRegistration.successText")}</p>
          </header>
          <div className="tournament-success-panel">
            <div className="tournament-success-chips">
              <TournamentStatusChip kind="registration" status={result.status} />
              <TournamentStatusChip kind="payment" status={result.paymentStatus} />
            </div>
            <dl>
              <div>
                <dt>{t("tournamentRegistration.fee")}</dt>
                <dd>{formatMoney(result.amountDue, result.currency, language)}</dd>
              </div>
              <div>
                <dt>{t("tournamentRegistration.summary")}</dt>
                <dd>{result.tournamentTitle}</dd>
              </div>
            </dl>
            <div className="tournament-success-actions">
              <Link className="btn btn-primary" to="/tournaments/my-registrations">
                {t("tournamentRegistration.viewMine")}
              </Link>
              <Link className="btn btn-light" to={`/tournaments/${tournament.slug}`}>
                {t("tournamentRegistration.viewTournament")}
              </Link>
            </div>
          </div>
        </section>
      </main>
    );
  }

  const windowOpen = isRegistrationWindowOpen(tournament);
  const full = isFull(tournament);
  const rosterLocked = Boolean(tournament.rosterLockedAt);
  const profileComplete = Boolean(profileName && profileImage);

  let blockedMessage = "";
  if (tournament.participationType !== "Individual") {
    blockedMessage = t("tournamentRegistration.wrongTypeIndividual");
  } else if (blockingRegistration) {
    blockedMessage = t("tournamentRegistration.alreadyRegistered");
  } else if (full) {
    blockedMessage = t("tournamentRegistration.full");
  } else if (rosterLocked) {
    blockedMessage = t("tournamentRegistration.rosterLocked");
  } else if (!windowOpen) {
    blockedMessage = t("tournamentRegistration.notOpen");
  }

  if (profileGate) {
    return (
      <main className="training-registration-page tournament-registration-page" dir={dir}>
        <section className="training-registration-shell">
          <header className="training-registration-header">
            <Link to={`/tournaments/${tournament.slug}`} className="registration-back-link">
              ← {t("tournamentRegistration.back")}
            </Link>
            <span>K-HUB TOURNAMENT ENTRY</span>
            <h1>{t("tournamentRegistration.profileIncompleteTitle")}</h1>
            <p>{t("tournamentRegistration.profileIncompleteText")}</p>
          </header>
          <div className="tournament-success-panel">
            <Link className="btn btn-primary" to="/profile">
              {t("tournamentRegistration.completeProfile")}
            </Link>
          </div>
        </section>
      </main>
    );
  }

  if (blockedMessage) {
    return (
      <main className="training-registration-page tournament-registration-page" dir={dir}>
        <section className="training-registration-shell">
          <header className="training-registration-header">
            <Link to={`/tournaments/${tournament.slug}`} className="registration-back-link">
              ← {t("tournamentRegistration.back")}
            </Link>
            <span>K-HUB TOURNAMENT ENTRY</span>
            <h1>{t("tournamentRegistration.blockedTitle")}</h1>
            <p>{blockedMessage}</p>
          </header>
          <div className="tournament-success-panel">
            <Link className="btn btn-primary" to={`/tournaments/${tournament.slug}`}>
              {t("tournamentRegistration.viewTournament")}
            </Link>
            <Link className="btn btn-light" to="/tournaments/my-registrations">
              {t("tournamentRegistration.viewMine")}
            </Link>
          </div>
        </section>
      </main>
    );
  }

  if (isProfileLoading) {
    return (
      <main className="training-registration-page tournament-registration-page" dir={dir}>
        <section className="training-registration-missing">
          <h1>{t("tournamentRegistration.loading")}</h1>
        </section>
      </main>
    );
  }

  if (!profileComplete) {
    return (
      <main className="training-registration-page tournament-registration-page" dir={dir}>
        <section className="training-registration-shell">
          <header className="training-registration-header">
            <Link to={`/tournaments/${tournament.slug}`} className="registration-back-link">
              ← {t("tournamentRegistration.back")}
            </Link>
            <span>K-HUB TOURNAMENT ENTRY</span>
            <h1>{t("tournamentRegistration.profileIncompleteTitle")}</h1>
            <p>{t("tournamentRegistration.profileIncompleteText")}</p>
          </header>
          <div className="tournament-success-panel">
            <Link className="btn btn-primary" to="/profile">
              {t("tournamentRegistration.completeProfile")}
            </Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="training-registration-page tournament-registration-page" dir={dir}>
      <section className="training-registration-shell">
        <header className="training-registration-header">
          <Link to={`/tournaments/${tournament.slug}`} className="registration-back-link">
            ← {t("tournamentRegistration.back")}
          </Link>
          <span>K-HUB TOURNAMENT ENTRY</span>
          <h1>{t("tournamentRegistration.title")}</h1>
          <p>{t("tournamentRegistration.subtitle")}</p>
        </header>

        <section className="tournament-registration-summary" aria-label={t("tournamentRegistration.summary")}>
          <div>
            <small>{t("tournamentRegistration.summary")}</small>
            <strong>{tournament.title}</strong>
            <span>{tournament.sportType} · {tournament.format}</span>
          </div>
          <div>
            <small>{t("tournamentRegistration.fee")}</small>
            <strong>{formatMoney(tournament.entryFee, tournament.currency, language)}</strong>
          </div>
          <div>
            <small>{t("tournamentRegistration.capacity")}</small>
            <strong>
              {tournament.usedCapacity} / {tournament.maxParticipants ?? "∞"}
            </strong>
          </div>
          <div>
            <small>{t("tournamentRegistration.status")}</small>
            <TournamentStatusChip status={tournament.status} />
          </div>
        </section>

        <form className="training-registration-form" onSubmit={handleSubmit} noValidate>
          <section className="registration-form-section">
            <div className="registration-section-title">
              <span>01</span>
              <div>
                <small>PLAYER IDENTITY</small>
                <h2>{t("tournamentRegistration.profileTitle")}</h2>
              </div>
            </div>

            <div className="tournament-profile-card">
              <div className="tournament-profile-avatar">
                {profileImage ? (
                  <img src={resolveImageUrl(profileImage)} alt={profileName} />
                ) : (
                  <span aria-hidden="true">{initials(profileName)}</span>
                )}
              </div>
              <div>
                <small>{t("tournamentRegistration.profileAccount")}</small>
                <strong>{profileName}</strong>
                <span>{user?.email}</span>
              </div>
              <span className="chip success" aria-hidden="true">✓</span>
            </div>
            <p className="tournament-section-note">
              {t("tournamentRegistration.profileHint")}
            </p>

            <label className="registration-field">
              <span>{t("tournamentRegistration.phone")}</span>
              <input
                type="text"
                name="phone"
                value={form.phone}
                onChange={(event) => updateField("phone", event.target.value)}
                placeholder={t("tournamentRegistration.phonePlaceholder")}
                maxLength={30}
                inputMode="tel"
                autoComplete="tel"
              />
            </label>
          </section>

          <TournamentPaymentFields
            paymentMethod={form.paymentMethod}
            transactionReference={form.transactionReference}
            onFieldChange={updateField}
            proofImage={proofImage}
            onProofChange={setProofImage}
          />

          <section className="registration-form-section tournament-public-section">
            <div className="registration-section-title">
              <span>03</span>
              <div>
                <small>PUBLIC DATA</small>
                <h2>{t("tournamentRegistration.publicTitle")}</h2>
              </div>
            </div>
            <p className="tournament-section-note">
              {t("tournamentRegistration.publicText")}
            </p>
            <label className="tournament-checkbox">
              <input
                type="checkbox"
                checked={acknowledged}
                onChange={(event) => {
                  setAcknowledged(event.target.checked);
                  setError("");
                }}
              />
              <span>{t("tournamentRegistration.acknowledge")}</span>
            </label>
          </section>

          <p className="tournament-deadline-note">
            {t("tournaments.windowCloses")}: {formatDateTimeOffset(tournament.registrationDeadline, language) || "—"}
          </p>

          {error && (
            <div className="registration-message error" role="alert">
              {error}
            </div>
          )}

          <button
            className="registration-submit-button"
            type="submit"
            disabled={isSubmitting || !acknowledged}
          >
            {isSubmitting
              ? t("tournamentRegistration.submitting")
              : t("tournamentRegistration.submit")}
          </button>
        </form>
      </section>
    </main>
  );
}
