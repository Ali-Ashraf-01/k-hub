import { useState } from "react";
import { useLanguage } from "../context/LanguageContext.jsx";
import { matchStatusMeta } from "../utils/tournamentDisplay.js";

function MatchParticipantsLine({ match }) {
  const { pick } = useLanguage();
  const waitingLabel = pick(matchStatusMeta.Pending.label);

  return (
    <div className="bracket-match-line">
      <span className={match.winnerName && match.winnerName === match.participantAName ? "bracket-participant is-winner" : "bracket-participant"}>
        {match.participantAName ?? waitingLabel}
      </span>
      <span className="bracket-score">
        {match.scoreA ?? "–"}
        <small>VS</small>
        {match.scoreB ?? "–"}
      </span>
      <span className={match.winnerName && match.winnerName === match.participantBName ? "bracket-participant is-winner" : "bracket-participant"}>
        {match.participantBName ?? waitingLabel}
      </span>
    </div>
  );
}

/**
 * Bracket tree — public (§4.1, names/scores only) and admin (§4.4 #17) variants.
 * `variant="admin"` + `renderMatchActions(match)` let the admin bracket tab
 * inject its result-entry UI per match (phase 2 step 5).
 * A bracket without a draw has an empty `rounds` array — never an error (§4.1).
 */
export default function TournamentBracket({
  bracket,
  variant = "public",
  renderMatchActions,
}) {
  const { pick, t } = useLanguage();
  const isAdmin = variant === "admin";
  const rounds = Array.isArray(bracket?.rounds) ? bracket.rounds : [];
  const [activeRound, setActiveRound] = useState(0);

  if (rounds.length === 0) {
    return (
      <div className="empty-state bracket-empty">
        <div aria-hidden="true">🎲</div>
        <h2>{t("tournaments.bracket.notDrawnTitle")}</h2>
        <p>{t("tournaments.bracket.notDrawnText")}</p>
      </div>
    );
  }

  return (
    <div className={`bracket-scroll${isAdmin ? " bracket-scroll--admin" : ""}`}>
      <div className="bracket-meta" dir="rtl">
        {isAdmin && bracket.drawnByName && (
          <span>
            {t("tournaments.bracket.drawnBy")}: <strong>{bracket.drawnByName}</strong>
          </span>
        )}
        <span>
          {t("tournaments.bracket.version")}: <strong>#{bracket.versionNumber}</strong>
        </span>
        <span>
          {t("tournaments.bracket.participants")}: <strong>{bracket.participantCount}</strong>
        </span>
        {bracket.byeCount > 0 && (
          <span>
            {t("tournaments.bracket.byes")}: <strong>{bracket.byeCount}</strong>
          </span>
        )}
      </div>

      <div className="bracket-round-tabs" aria-label="rounds">
        {rounds.map((round, index) => (
          <button
            key={`tab-${round.roundNumber}-${round.roundType}`}
            type="button"
            className={`bracket-round-tab ${activeRound === index ? "active" : ""}`}
            onClick={() => setActiveRound(index)}
          >
            {round.name}
          </button>
        ))}
      </div>
      <div className="bracket-rounds">
        {rounds.map((round, index) => (
          <section className={`bracket-round ${activeRound === index ? "is-active" : ""}`} key={`${round.roundNumber}-${round.roundType}`}>
            <header className="bracket-round-header">
              <h3>{round.name}</h3>
              <span>
                {round.roundType === "ThirdPlace"
                  ? t("tournaments.bracket.thirdPlace")
                  : `${t("tournaments.bracket.round")} ${round.roundNumber}`}
              </span>
            </header>

            <div className="bracket-matches">
              {round.matches.map((match) => (
                <article
                  className={`bracket-match bracket-match--${String(match.status).toLowerCase()}`}
                  key={`${match.roundNumber}-${match.slotNumber}`}
                >
                  <header className="bracket-match-header">
                    <span>#{match.slotNumber}</span>
                    <span className="bracket-match-status">
                      {pick(matchStatusMeta[match.status]?.label) ?? match.status}
                    </span>
                  </header>

                  <MatchParticipantsLine match={match} />

                  {match.tieBreakNote && (
                    <p className="bracket-tiebreak">{match.tieBreakNote}</p>
                  )}

                  {isAdmin && renderMatchActions && (
                    <div className="bracket-match-actions">
                      {renderMatchActions(match)}
                    </div>
                  )}
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
