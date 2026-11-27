import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { useLanguage } from "../context/LanguageContext.jsx";
import {
  describeTournamentError,
  getAllTimeRankings,
  getMonthlyRankings,
} from "../services/tournamentService.js";
import { resolveImageUrl } from "../utils/imageUtils.js";
import "./RankingsPage.css";

function currentMonthValue() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${date.getFullYear()}-${month}`;
}

export default function RankingsPage() {
  const { language, t } = useLanguage();
  const isArabic = language === "ar";

  const [period, setPeriod] = useState("all");
  const [month, setMonth] = useState(() => currentMonthValue());
  const [allTime, setAllTime] = useState(null);
  const [allTimeError, setAllTimeError] = useState("");
  const [isLoadingAll, setIsLoadingAll] = useState(true);
  const [monthly, setMonthly] = useState(null);
  const [monthlyError, setMonthlyError] = useState("");
  const [isLoadingMonthly, setIsLoadingMonthly] = useState(false);

  useEffect(() => {
    let active = true;
    setIsLoadingAll(true);
    getAllTimeRankings()
      .then((data) => {
        if (active) {
          setAllTime(data);
          setAllTimeError("");
        }
      })
      .catch((requestError) => {
        if (active) {
          setAllTimeError(
            describeTournamentError(requestError, t("rankings.loadFailed"))
          );
          setAllTime(null);
        }
      })
      .finally(() => {
        if (active) {
          setIsLoadingAll(false);
        }
      });
    return () => {
      active = false;
    };
  }, [t]);

  useEffect(() => {
    let active = true;
    setIsLoadingMonthly(true);
    setMonthlyError("");
    getMonthlyRankings(month)
      .then((data) => {
        if (active) {
          setMonthly(data);
          setMonthlyError("");
        }
      })
      .catch((requestError) => {
        if (active) {
          setMonthlyError(
            describeTournamentError(requestError, t("rankings.loadFailed"))
          );
          setMonthly(null);
        }
      })
      .finally(() => {
        if (active) {
          setIsLoadingMonthly(false);
        }
      });
    return () => {
      active = false;
    };
  }, [month, t]);

  const currentData = period === "all" ? allTime : monthly;
  const currentError = period === "all" ? allTimeError : monthlyError;
  const isLoadingCurrent = period === "all" ? isLoadingAll : isLoadingMonthly;

  const individuals = Array.isArray(currentData?.individuals) ? currentData.individuals : [];
  const teams = Array.isArray(currentData?.teams) ? currentData.teams : [];

  function renderSection(labelKey, emptyKey, rows, renderRow) {
    return (
      <section className="rankings-section">
        <h2>{t(labelKey)}</h2>
        {isLoadingCurrent && <p className="rankings-loading">{t("rankings.loading")}</p>}
        {!isLoadingCurrent && currentError && <p className="profile-error">{currentError}</p>}
        {!isLoadingCurrent && !currentError && rows.length === 0 && (
          <p className="rankings-empty">{t(emptyKey)}</p>
        )}
        {!isLoadingCurrent && !currentError && rows.length > 0 && (
          <ul className="rankings-list">{rows.map(renderRow)}</ul>
        )}
      </section>
    );
  }

  return (
    <div className="page section rankings-page" dir={isArabic ? "rtl" : "ltr"}>
      <div className="rankings-hero">
        <div>
          <h1>{t("rankings.title")}</h1>
          <p>{t("rankings.desc")}</p>
        </div>
        <div className="rankings-toolbar">
          <button
            type="button"
            className={period === "all" ? "active" : ""}
            onClick={() => setPeriod("all")}
          >
            {t("rankings.periodAll")}
          </button>
          <button
            type="button"
            className={period === "month" ? "active" : ""}
            onClick={() => setPeriod("month")}
          >
            {t("rankings.periodMonth")}
          </button>
          <label className="rankings-month-input">
            <input
              type="month"
              value={month}
              onChange={(event) => setMonth(event.target.value || currentMonthValue())}
            />
          </label>
        </div>
      </div>

      <div className="rankings-sections">
        {renderSection(
          "rankings.individuals",
          "rankings.noIndividuals",
          individuals,
          (row) => (
            <li key={row.userId ?? row.name}>
              <Link to={`/players/${encodeURIComponent(row.userId)}`} className="rankings-row">
                {row.photoUrl && (
                  <img
                    src={resolveImageUrl(row.photoUrl)}
                    alt={row.name}
                    className="rankings-photo"
                    loading="lazy"
                    decoding="async"
                  />
                )}
                <span className="rankings-name">
                  <strong>{row.name}</strong>
                  <span>{row.totalPoints} {t("rankings.points")}</span>
                </span>
              </Link>
            </li>
          )
        )}
        {renderSection(
          "rankings.teams",
          "rankings.noTeams",
          teams,
          (row) => (
            <li key={row.teamId ?? row.name}>
              <span className="rankings-row">
                {row.photoUrl && (
                  <img
                    src={resolveImageUrl(row.photoUrl)}
                    alt={row.name}
                    className="rankings-photo"
                    loading="lazy"
                    decoding="async"
                  />
                )}
                <span className="rankings-name">
                  <strong>{row.name}</strong>
                  <span>{row.totalPoints} {t("rankings.points")}</span>
                </span>
              </span>
            </li>
          )
        )}
      </div>
    </div>
  );
}
