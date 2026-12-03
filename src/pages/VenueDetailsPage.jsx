import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import VenueAdminPanel from "../components/VenueAdminPanel.jsx";
import VenueHoursList from "../components/VenueHoursList.jsx";
import VenueMenu from "../components/VenueMenu.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";
import { getVenue } from "../services/venueRepository.js";
import { formatTimeRange, getHoursForDay, isOpenNow, isVenueType } from "../utils/venueHours.js";
import "./VenueDetailsPage.css";

export default function VenueDetailsPage() {
  const { type, id } = useParams();
  const { t, pick } = useLanguage();
  const { isAdmin } = useAuth();

  const validType = isVenueType(type);
  const [venue, setVenue] = useState(null);
  const [isLoading, setIsLoading] = useState(validType);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    if (!validType) return;
    let active = true;

    setIsLoading(true);
    setError("");

    getVenue(type, id)
      .then((data) => {
        if (active) setVenue(data);
      })
      .catch((requestError) => {
        if (active) {
          setVenue(null);
          setError(requestError?.message || "venues.loadFailed");
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [type, id, validType]);

  useEffect(() => load(), [load]);

  if (!validType || (!isLoading && !error && !venue)) {
    return (
      <div className="page section venues-page">
        <div className="empty-state">
          <h1>{t("venues.notFoundTitle")}</h1>
          <p>{t("venues.notFoundText")}</p>
          <Link className="btn btn-primary" to="/">
            {t("venues.backToHome")}
          </Link>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="page section venues-page">
        <div className="empty-state">
          <h1>{t("venues.loading")}</h1>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="page section venues-page">
        <div className="empty-state">
          <h1>{t("venues.loadFailedTitle")}</h1>
          <p>{t(error)}</p>
          <button className="btn btn-primary" type="button" onClick={load}>
            {t("venues.retry")}
          </button>
        </div>
      </div>
    );
  }

  const open = isOpenNow(venue);
  const today = getHoursForDay(venue, new Date().getDay());

  return (
    <div className="page section venues-page">
      <Link className="link-btn venues-back" to={`/venues/${venue.type}`}>
        {t("venues.backToList")}
      </Link>

      <header className="venue-hero">
        <span className="venue-hero-media">
          <img src={venue.image} alt={pick(venue.name)} />
        </span>

        <div className="venue-hero-info">
          <p className="eyebrow">{t(`venues.types.${venue.type}`)}</p>
          <h1>{pick(venue.name)}</h1>

          <span className={`venue-hero-badge ${open ? "is-open" : "is-closed"}`}>
            {open ? t("venues.openNow") : t("venues.closed")}
          </span>

          <p className="venue-hero-desc">{pick(venue.description)}</p>

          <p className="venue-hero-today">
            <strong>{t("venues.today")}</strong>
            <span>{formatTimeRange(today) || t("venues.closedToday")}</span>
          </p>
        </div>
      </header>

      <div className="venue-layout">
        <section className="venue-panel">
          <h2 className="venue-panel-title">{t("venues.hoursTitle")}</h2>
          <VenueHoursList venue={venue} />
        </section>

        <section className="venue-panel venue-panel--menu">
          <h2 className="venue-panel-title">{t("venues.menuTitle")}</h2>
          <VenueMenu venue={venue} />
        </section>
      </div>

      {isAdmin && (
        <VenueAdminPanel venue={venue} onVenueChange={setVenue} />
      )}
    </div>
  );
}
