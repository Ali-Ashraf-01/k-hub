import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { useLanguage } from "../context/LanguageContext.jsx";
import {
  describeTournamentError,
  getPlayerTournamentProfile,
} from "../services/tournamentService.js";
import { formatDateTimeOffset } from "../utils/tournamentDisplay.js";
import { resolveImageUrl } from "../utils/imageUtils.js";
import "./PlayerProfilePage.css";

/**
 * Public player tournament profile — `GET /api/public/players/{id}/tournament-profile`.
 * Shows only public data: display name, profile photo, total honorary points,
 * achievement cards per tournament and the monthly points record.
 */
export default function PlayerProfilePage() {
  const { id } = useParams();
  const { language, t } = useLanguage();
  const isArabic = language === "ar";

  const [profile, setProfile] = useState(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError("");
    getPlayerTournamentProfile(id)
      .then((data) => {
        if (active) {
          setProfile(data);
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(
            describeTournamentError(requestError, t("playerProfile.loadFailed"))
          );
          setProfile(null);
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [id, t]);

  return (
    <div className="page section player-profile-page" dir={isArabic ? "rtl" : "ltr"}>
      <Link className="player-profile-back-link" to="/rankings">
        ← {t("rankings.nav")}
      </Link>

      {isLoading && (
        <div className="empty-state">
          <h2>{t("playerProfile.loading")}</h2>
        </div>
      )}

      {error && (
        <div className="empty-state">
          <h2>{t("playerProfile.loadFailed")}</h2>
          <p>{error}</p>
        </div>
      )}

      {!isLoading && !error && profile && (
        <>
          <header className="player-profile-hero">
            {profile.profileImageUrl && (
              <img
                className="player-profile-photo"
                src={resolveImageUrl(profile.profileImageUrl)}
                alt={profile.displayName}
                loading="lazy"
                decoding="async"
              />
            )}
            <div>
              <h1>{profile.displayName}</h1>
              <p className="player-profile-total">
                <span>{t("playerProfile.totalPoints")}</span>
                <strong>{profile.totalPoints ?? 0}</strong>
              </p>
            </div>
          </header>

          <section className="player-profile-achievements" aria-label={t("playerProfile.achievements")}>
            <h2>{t("playerProfile.achievements")}</h2>
            {(profile.achievements ?? []).length === 0 ? (
              <p className="player-profile-empty">{t("playerProfile.noAchievements")}</p>
            ) : (
              <ul className="player-achievements-grid">
                {profile.achievements.map((achievement) => (
                  <li
                    className="player-achievement"
                    key={achievement.tournamentId ?? achievement.slug ?? achievement.title}
                  >
                    <strong>{achievement.title}</strong>
                    <span>{achievement.sportType}</span>
                    <small>
                      {achievement.placement} · {achievement.points} {t("playerProfile.points")} ·{" "}
                      {formatDateTimeOffset(achievement.date, language)}
                    </small>
                    {achievement.teamName && (
                      <span className="player-achievement-team">
                        {achievement.teamPhotoUrl && (
                          <img
                            className="player-achievement-team-photo"
                            src={resolveImageUrl(achievement.teamPhotoUrl)}
                            alt={achievement.teamName}
                            loading="lazy"
                          />
                        )}
                        {achievement.teamName}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {(profile.monthly ?? []).length > 0 && (
            <section className="player-profile-monthly" aria-label={t("playerProfile.monthly")}>
              <h2>{t("playerProfile.monthly")}</h2>
              <ul>
                {profile.monthly.map((entry) => (
                  <li key={entry.month}>
                    <span>{entry.month}</span>
                    <strong>{entry.points}</strong>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
