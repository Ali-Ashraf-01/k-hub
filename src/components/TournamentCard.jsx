import { Link } from "react-router-dom";

import { getCourtImageForSport } from "../data/courts.js";
import { useLanguage } from "../context/LanguageContext.jsx";
import {
  formatCountdownLabel,
  formatDateTimeOffset,
  formatMoney,
  getTimeRemaining,
  isFull,
  isRegistrationWindowOpen,
  participationTypeMeta,
  tournamentFormatMeta,
  tournamentStageMeta,
} from "../utils/tournamentDisplay.js";
import TournamentStatusChip from "./TournamentStatusChip.jsx";

/** Tournament list card (mirrors CourtCard markup/classes). */
export default function TournamentCard({ tournament }) {
  const { language, pick, t } = useLanguage();
  const detailUrl = `/tournaments/${encodeURIComponent(tournament.slug)}`;
  const sportImage = getCourtImageForSport(tournament.sportType);
  const windowOpen = isRegistrationWindowOpen(tournament);
  const full = isFull(tournament);
  const canRegister = windowOpen && !full && !tournament.rosterLockedAt;

  const deadlineRemaining = getTimeRemaining(tournament.registrationDeadline);
  const deadlineLabel = formatCountdownLabel(deadlineRemaining, language);

  return (
    <article className="kh-card tournament-card">
      <div className="court-image-wrap">
        {sportImage ? (
          <img
            src={sportImage}
            alt={tournament.title}
            className="court-image"
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="tournament-card-image-placeholder" aria-hidden="true">
            🏆
          </div>
        )}
        <div className="court-gradient" />
        <span className="court-badge">
          {pick(participationTypeMeta[tournament.participationType]?.label) ?? tournament.participationType}
        </span>
        <span className="court-tag tournament-card-status">
          <TournamentStatusChip status={tournament.status} />
        </span>
        <span className="chip tournament-card-format">
          {pick(tournamentFormatMeta[tournament.format]?.label) ?? tournament.format}
        </span>
        <span className="chip tournament-card-stage">
          {pick(tournamentStageMeta[tournament.stage]?.label) ?? tournament.stage}
        </span>
      </div>

      <div className="court-content">
        <div className="court-title-row">
          <div>
            <h3>{tournament.title}</h3>
            <span className="court-type-label">{tournament.sportType} • {tournament.format}</span>
            {tournament.description && (
              <p className="court-description">{tournament.description}</p>
            )}
          </div>
        </div>

        <div className="court-meta-grid">
          <div>
            <small>{t("tournaments.entryFee")}</small>
            <strong>{formatMoney(tournament.entryFee, tournament.currency, language)}</strong>
          </div>
          <div>
            <small>{t("tournaments.capacity")}</small>
            <strong>
              {tournament.usedCapacity}
              {" / "}
              {tournament.maxParticipants == null
                ? t("tournaments.unlimited")
                : tournament.maxParticipants}
            </strong>
          </div>
          <div>
            <small>{t("tournaments.window")}</small>
            <strong>
              {deadlineLabel
                ? `${t("tournaments.windowCloses")} ${deadlineLabel}`
                : formatDateTimeOffset(tournament.registrationDeadline, language) ||
                  t("tournaments.windowClosed")}
            </strong>
          </div>
        </div>

        {tournament.maxParticipants != null && (
          <div className="tournament-progress">
            <div className="tournament-progress-bar">
              <span style={{ width: `${Math.min(100, (tournament.usedCapacity / tournament.maxParticipants) * 100)}%` }} />
            </div>
            <small>
              {tournament.usedCapacity} / {tournament.maxParticipants}
            </small>
          </div>
        )}

        <div className="card-actions">
          <Link className="btn btn-light full-width" to={detailUrl}>
            {t("tournaments.detailsCta")}
          </Link>
          {canRegister && (
            <Link
              className="btn btn-primary full-width"
              to={
                tournament.participationType === "Team"
                  ? `${detailUrl}/register-team`
                  : `${detailUrl}/register`
              }
            >
              {tournament.participationType === "Team"
                ? t("tournaments.registerTeamCta")
                : t("tournaments.registerCta")}
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
