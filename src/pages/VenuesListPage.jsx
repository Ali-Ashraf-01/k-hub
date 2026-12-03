import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import VenueCard from "../components/VenueCard.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";
import { listVenues } from "../services/venueRepository.js";
import { isVenueType } from "../utils/venueHours.js";
import "./VenuesListPage.css";

export default function VenuesListPage() {
  const { type } = useParams();
  const { t } = useLanguage();

  const validType = isVenueType(type);
  const [venues, setVenues] = useState([]);
  const [isLoading, setIsLoading] = useState(validType);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!validType) return undefined;

    let active = true;
    setIsLoading(true);
    setError("");

    listVenues(type)
      .then((data) => {
        if (active) setVenues(data);
      })
      .catch((requestError) => {
        if (active) {
          setVenues([]);
          setError(requestError?.message || "venues.loadFailed");
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [type, validType]);

  if (!validType) {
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

  return (
    <div className="page section venues-page">
      <header className="venues-header">
        <p className="eyebrow">{t("venues.eyebrow")}</p>
        <h1>{t(`venues.types.${type}`)}</h1>
        <p className="venues-subtitle">{t(`venues.typeDesc.${type}`)}</p>
        <Link className="link-btn venues-back" to="/">
          {t("venues.backToHome")}
        </Link>
      </header>

      {isLoading && (
        <div className="empty-state">
          <h2>{t("venues.loading")}</h2>
        </div>
      )}

      {!isLoading && error && (
        <div className="empty-state">
          <h2>{t("venues.loadFailedTitle")}</h2>
          <p>{t(error)}</p>
          <button className="btn btn-primary" type="button" onClick={() => window.location.reload()}>
            {t("venues.retry")}
          </button>
        </div>
      )}

      {!isLoading && !error && venues.length === 0 && (
        <div className="empty-state">
          <h2>{t("venues.emptyTitle")}</h2>
          <p>{t("venues.emptyText")}</p>
          <Link className="btn btn-primary" to="/">
            {t("venues.backToHome")}
          </Link>
        </div>
      )}

      {!isLoading && !error && venues.length > 0 && (
        <div className="venue-grid">
          {venues.map((venue) => (
            <VenueCard key={venue.id} venue={venue} />
          ))}
        </div>
      )}
    </div>
  );
}
