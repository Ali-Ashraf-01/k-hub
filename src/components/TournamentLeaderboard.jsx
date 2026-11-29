import { Medal, Trophy } from "lucide-react";
import { useLanguage } from "../context/LanguageContext.jsx";

const GOLD = "var(--gold, var(--accent))";
const PLACEMENT_MEDALS = { 1: "🥇", 2: "🥈", 3: "🥉" };

/** Public/admin leaderboard table (§4.1 / §4.4 #19). */
export default function TournamentLeaderboard({ leaderboard, loading = false }) {
  const { t } = useLanguage();

  if (loading || !leaderboard) {
    return (
      <div className="tournament-leaderboard" dir="rtl">
        <div className="tournament-leaderboard-skeleton">
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="tournament-leaderboard-skeleton-row" />
          ))}
        </div>
      </div>
    );
  }

  const entries = Array.isArray(leaderboard.entries) ? leaderboard.entries : [];

  if (entries.length === 0) {
    return (
      <div className="tournament-leaderboard" dir="rtl">
        <div className="empty-state">
          <div aria-hidden="true">
            <Trophy size={32} />
          </div>
          <h2>{t("tournaments.leaderboard.empty")}</h2>
          <p>{t("tournaments.leaderboard.notCompleted")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="tournament-leaderboard" dir="rtl">
      {!leaderboard.completed && (
        <p className="tournament-leaderboard-note">
          {t("tournaments.leaderboard.notCompleted")}
        </p>
      )}

      <table className="tournament-leaderboard-table">
        <thead>
          <tr>
            <th>{t("tournaments.leaderboard.position")}</th>
            <th>{t("tournaments.leaderboard.name")}</th>
            <th>{t("tournaments.leaderboard.points")}</th>
            <th>{t("tournaments.leaderboard.placement")}</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => {
            const isTop3 = entry.position <= 3;
            const medalColor =
              entry.position === 1
                ? GOLD
                : entry.position === 2
                ? "var(--silver, var(--text-secondary))"
                : entry.position === 3
                ? "var(--bronze, var(--accent))"
                : undefined;
            return (
              <tr
                key={entry.registrationId ?? entry.position}
                className={isTop3 ? "is-top" : ""}
                style={medalColor ? { color: medalColor } : undefined}
              >
                <td>
                  {entry.position <= 3 ? (
                    <Medal size={16} style={{ color: medalColor }} />
                  ) : (
                    entry.position
                  )}
                </td>
                <td>{entry.name}</td>
                <td>{entry.totalPoints}</td>
                <td>{PLACEMENT_MEDALS[entry.placement] ?? "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}