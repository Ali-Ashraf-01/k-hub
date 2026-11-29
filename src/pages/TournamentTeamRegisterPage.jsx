import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";

import TournamentImageField from "../components/TournamentImageField.jsx";
import TournamentMembersEditor from "../components/TournamentMembersEditor.jsx";
import TournamentPaymentFields from "../components/TournamentPaymentFields.jsx";
import TournamentStatusChip from "../components/TournamentStatusChip.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";
import { useTournaments } from "../context/TournamentContext.jsx";
import {
  buildTeamRegistrationForm,
  describeTournamentError,
  getMyTeam,
  getTournamentBySlug,
  registerTeam,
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

function emptyMember() {
  return { fullName: "", phone: "", photo: null };
}

export default function TournamentTeamRegisterPage() {
  const { slug } = useParams();
  const { language, t } = useLanguage();
  const { myRegistrations, refreshMyRegistrations } = useTournaments();

  const [tournament, setTournament] = useState(null);
  const [myTeam, setMyTeam] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [form, setForm] = useState({
    teamName: "",
    contactPhone: "",
    paymentMethod: "",
    transactionReference: "",
  });
  const [teamPhoto, setTeamPhoto] = useState(null);
  const [members, setMembers] = useState([emptyMember()]);
  const [proofImage, setProofImage] = useState(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState(null);

  const minTeamSize = Math.max(1, Number(tournament?.minTeamSize) || 1);
  const maxTeamSize = Math.min(50, Number(tournament?.maxTeamSize) || 50);
  const blockingRegistration = useMemo(
    () => findBlockingRegistration(myRegistrations, tournament?.id),
    [myRegistrations, tournament?.id]
  );

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setLoadError("");

    async function load() {
      try {
        const loaded = await getTournamentBySlug(slug);
        if (!active) return;

        setTournament(loaded);
        const minimum = Math.max(1, Number(loaded?.minTeamSize) || 1);
        setMembers(
          Array.from({ length: minimum }, () => emptyMember())
        );

        try {
          const team = await getMyTeam(loaded.id);
          if (active) setMyTeam(team ?? null);
        } catch (teamError) {
          if (teamError?.status !== 404) {
            throw teamError;
          }
          if (active) setMyTeam(null);
        }
      } catch (requestError) {
        if (!active) return;
        setTournament(null);
        setLoadError(
          describeTournamentError(requestError, t("tournamentRegistration.loadFailed"))
        );
      } finally {
        if (active) setIsLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [slug, t]);

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setError("");
  }

  function validate() {
    const teamName = form.teamName.trim();
    if (teamName.length < 2 || teamName.length > 150) {
      return t("tournamentRegistration.teamNameRequired");
    }
    if (!teamPhoto) {
      return t("tournamentRegistration.teamPhotoRequired");
    }
    if (members.length < minTeamSize || members.length > maxTeamSize) {
      return t("tournamentRegistration.teamSizeError");
    }

    const names = new Set();
    for (const member of members) {
      const fullName = String(member.fullName ?? "").trim();
      if (fullName.length < 2 || fullName.length > 150) {
        return t("tournamentRegistration.memberNameRequired");
      }
      const normalized = fullName.toLocaleLowerCase();
      if (names.has(normalized)) {
        return t("tournamentRegistration.memberDuplicate");
      }
      names.add(normalized);
      if (String(member.phone ?? "").trim().length > 30) {
        return t("tournamentRegistration.phoneTooLong");
      }
    }

    if (String(form.contactPhone).trim().length > 30) {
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
      const body = await buildTeamRegistrationForm({
        tournamentId: tournament.id,
        teamName: form.teamName,
        teamPhoto,
        members: members.map((member) => ({
          fullName: member.fullName,
          phone: member.phone,
          photo: member.photo,
        })),
        contactPhone: form.contactPhone,
        paymentMethod: form.paymentMethod,
        transactionReference: form.transactionReference,
        paymentProofImage: proofImage,
        acknowledgedPublicProfile: acknowledged,
      });
      const team = await registerTeam(tournament.id, body);
      setResult(team);
      await refreshMyRegistrations().catch(() => undefined);
    } catch (requestError) {
      setError(
        describeTournamentError(
          requestError,
          t("tournamentRegistration.loadFailed")
        )
      );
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
            <span>K-HUB TOURNAMENT TEAM</span>
            <h1>{t("tournamentRegistration.teamSuccessTitle")}</h1>
            <p>{t("tournamentRegistration.teamSuccessText")}</p>
          </header>

          <div className="tournament-success-panel">
            <div className="tournament-success-team">
              {result.photoUrl ? (
                <img src={resolveImageUrl(result.photoUrl)} alt={result.name} />
              ) : (
                <span aria-hidden="true">K</span>
              )}
              <div>
                <strong>{result.name}</strong>
                <small>
                  {t("myTournaments.teamCaptain")}: {result.captainName}
                </small>
              </div>
              {result.registrationStatus && (
                <TournamentStatusChip
                  kind="registration"
                  status={result.registrationStatus}
                />
              )}
            </div>

            <ul className="tournament-success-members">
              {(result.members ?? []).map((member) => (
                <li key={member.id ?? member.fullName}>{member.fullName}</li>
              ))}
            </ul>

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

  let blockedMessage = "";
  if (tournament.participationType !== "Team") {
    blockedMessage = t("tournamentRegistration.wrongTypeTeam");
  } else if (myTeam) {
    blockedMessage = t("tournamentRegistration.alreadyRegisteredTeam");
  } else if (blockingRegistration) {
    blockedMessage = t("tournamentRegistration.alreadyRegistered");
  } else if (full) {
    blockedMessage = t("tournamentRegistration.full");
  } else if (rosterLocked) {
    blockedMessage = t("tournamentRegistration.rosterLocked");
  } else if (!windowOpen) {
    blockedMessage = t("tournamentRegistration.notOpen");
  }

  if (blockedMessage) {
    return (
      <main className="training-registration-page tournament-registration-page" dir={dir}>
        <section className="training-registration-shell">
          <header className="training-registration-header">
            <Link to={`/tournaments/${tournament.slug}`} className="registration-back-link">
              ← {t("tournamentRegistration.back")}
            </Link>
            <span>K-HUB TOURNAMENT TEAM</span>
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

  return (
    <main className="training-registration-page tournament-registration-page" dir={dir}>
      <section className="training-registration-shell">
        <header className="training-registration-header">
          <Link to={`/tournaments/${tournament.slug}`} className="registration-back-link">
            ← {t("tournamentRegistration.back")}
          </Link>
          <span>K-HUB TOURNAMENT TEAM</span>
          <h1>{t("tournamentRegistration.teamTitle")}</h1>
          <p>{t("tournamentRegistration.teamSubtitle")}</p>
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
                <small>TEAM IDENTITY</small>
                <h2>{t("tournamentRegistration.teamName")}</h2>
              </div>
            </div>

            <label className="registration-field">
              <span>{t("tournamentRegistration.teamName")}</span>
              <input
                type="text"
                name="teamName"
                value={form.teamName}
                onChange={(event) => updateField("teamName", event.target.value)}
                maxLength={150}
                autoComplete="organization"
              />
            </label>

            <TournamentImageField
              id="tournament-team-photo"
              label={t("tournamentRegistration.teamPhoto")}
              hint={t("tournamentRegistration.teamPhotoHint")}
              value={teamPhoto}
              onChange={setTeamPhoto}
              variant="team"
              required
            />

            <label className="registration-field">
              <span>{t("tournamentRegistration.contactPhone")}</span>
              <input
                type="text"
                name="contactPhone"
                value={form.contactPhone}
                onChange={(event) => updateField("contactPhone", event.target.value)}
                placeholder={t("tournamentRegistration.phonePlaceholder")}
                maxLength={30}
                inputMode="tel"
                autoComplete="tel"
              />
              <small className="tournament-field-hint">
                {t("tournamentRegistration.contactPhoneHint")}
              </small>
            </label>
          </section>

          <TournamentMembersEditor
            members={members}
            onChange={setMembers}
            min={minTeamSize}
            max={maxTeamSize}
          />

          <TournamentPaymentFields
            step="03"
            paymentMethod={form.paymentMethod}
            transactionReference={form.transactionReference}
            onFieldChange={updateField}
            proofImage={proofImage}
            onProofChange={setProofImage}
          />

          <section className="registration-form-section tournament-public-section">
            <div className="registration-section-title">
              <span>04</span>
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
