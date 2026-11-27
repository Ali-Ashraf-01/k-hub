import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import TournamentCard from "../components/TournamentCard.jsx";
import TournamentStatusChip from "../components/TournamentStatusChip.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";
import { useTournaments } from "../context/TournamentContext.jsx";
import { getTimeRemaining, formatCountdownLabel } from "../utils/tournamentDisplay.js";
import "./TournamentsPage.css";

export default function TournamentsPage() {
  const { language, t } = useLanguage();
  const { isAdmin } = useAuth();
  const {
    tournaments,
    isTournamentsLoading,
    tournamentsError,
    refreshTournaments,
  } = useTournaments();
  const [activeType, setActiveType] = useState(t("tournaments.all"));
  const [searchTerm, setSearchTerm] = useState("");

  const sportTypes = useMemo(
    () => [
      t("tournaments.all"),
      ...new Set(tournaments.map((tournament) => tournament.sportType)),
    ],
    [tournaments, t]
  );

  useEffect(() => {
    setActiveType(t("tournaments.all"));
  }, [t]);

  const filteredTournaments = useMemo(() => {
    const search = searchTerm.trim().toLowerCase();
    return tournaments.filter((tournament) => {
      const matchesType =
        activeType === t("tournaments.all") || tournament.sportType === activeType;
      const pool = [
        tournament.title,
        tournament.sportType,
        tournament.description ?? "",
      ]
        .join(" ")
        .toLowerCase();
      const matchesSearch = !search || pool.includes(search);
      return matchesType && matchesSearch;
    });
  }, [activeType, searchTerm, tournaments, t]);

  const featuredTournament = tournaments.find((t) => t.status === "Open" || t.status === "RegistrationOpen") || tournaments[0];
  const featuredCountdown = featuredTournament
    ? formatCountdownLabel(getTimeRemaining(featuredTournament.startsAt || featuredTournament.registrationDeadline, new Date()), language)
    : "";

  return (
    <div className="page section tournaments-page" dir={language === "ar" ? "rtl" : "ltr"}>
      {featuredTournament && (
        <div className="kh-card tournament-featured-hero">
          <div>
            <p className="eyebrow">Featured Tournament</p>
            <h2>{featuredTournament.title}</h2>
            <TournamentStatusChip status={featuredTournament.status} />
            {featuredCountdown && <p className="tournament-countdown">Starts in {featuredCountdown}</p>}
          </div>
          <Link className="kh-btn kh-btn-primary" to={`/tournaments/${encodeURIComponent(featuredTournament.slug)}`}>
            View
          </Link>
        </div>
      )}
      <div className="courts-hero" dir={language === "ar" ? "rtl" : "ltr"}>
        <div className="courts-hero-copy">
          <p className="eyebrow tournaments-hero-eyebrow">{t("tournaments.eyebrow")}</p>
          <h1>{t("tournaments.title")}</h1>
          <p className="courts-hero-description">{t("tournaments.desc")}</p>
        </div>
        <div className="courts-hero-card courts-hero-stat">
          <strong aria-live="polite" aria-atomic="true">{filteredTournaments.length}</strong>
          <span>{t("tournaments.visible")}</span>
        </div>
      </div>

      {isAdmin && (
        <Link to="/admin/tournaments" className="btn btn-primary tournaments-create-btn">
          Create tournament
        </Link>
      )}

      <div className="filter-bar" role="search">
        <div className="search-box">
          <span>🔎</span>
          <input
            type="search"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder={t("tournaments.searchPlaceholder")}
            aria-label={t("tournaments.searchPlaceholder")}
          />
        </div>

        <div className="sport-tabs">
          {sportTypes.map((type) => (
            <button
              key={type}
              type="button"
              className={activeType === type ? "active" : ""}
              aria-pressed={activeType === type}
              onClick={() => setActiveType(type)}
            >
              {type}
            </button>
          ))}
        </div>
      </div>

      {isTournamentsLoading && tournaments.length === 0 ? (
        <div className="empty-state">
          <h2>{t("tournaments.loading")}</h2>
        </div>
      ) : tournamentsError && tournaments.length === 0 ? (
        <div className="empty-state">
          <h2>{t("tournaments.loadFailed")}</h2>
          <p>{tournamentsError}</p>
          <button className="btn btn-primary" type="button" onClick={refreshTournaments}>
            {t("tournaments.retry")}
          </button>
        </div>
      ) : filteredTournaments.length === 0 ? (
        <div className="empty-state">
          <h2>{t("tournaments.emptyTitle")}</h2>
          <p>{t("tournaments.emptyText")}</p>
        </div>
      ) : (
        <div className="cards-grid">
          {filteredTournaments.map((tournament) => (
            <TournamentCard key={tournament.id} tournament={tournament} />
          ))}
        </div>
      )}
    </div>
  );
}
