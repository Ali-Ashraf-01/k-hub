import { useLanguage } from "../context/LanguageContext.jsx";

const PLACEMENT_MEDALS = { 1: "🥇", 2: "🥈", 3: "🥉", 4: "4️⃣" };

/** Public/admin leaderboard table (§4.1 / §4.4 #19). */
export default function TournamentLeaderboard({ leaderboard }) {
  const { t } = useLanguage();
  const entries = Array.isArray(leaderboard?.entries) ? leaderboard.entries : [];

  return (
    <div className="tournament-leaderboard" dir="rtl">
      {!leaderboard?.completed && entries.length > 0 && (
        <p className="tournament-leaderboard-note">
          {t("tournaments.leaderboard.notCompleted")}
        </p>
      )}

      {entries.length === 0 ? (
        <div className="empty-state">
          <div aria-hidden="true">🏁</div>
          <h2>{t("tournaments.leaderboard.empty")}</h2>
        </div>
      ) : (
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
            {entries.map((entry) => (
              <tr key={entry.registrationId ?? entry.position} className={entry.position === 1 ? "is-first" : ""}>
                <td>{entry.position}</td>
                <td>{entry.name}</td>
                <td>{entry.totalPoints}</td>
                <td>{PLACEMENT_MEDALS[entry.placement] ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
