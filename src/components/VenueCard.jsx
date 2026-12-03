import { Link } from "react-router-dom";
import { Clock } from "lucide-react";

import { useLanguage } from "../context/LanguageContext.jsx";
import {
  formatTimeRange,
  getHoursForDay,
  isOpenNow,
} from "../utils/venueHours.js";

export default function VenueCard({ venue }) {
  const { t, pick } = useLanguage();

  const open = isOpenNow(venue);
  const today = getHoursForDay(venue, new Date().getDay());
  const hoursLabel =
    formatTimeRange(today) || t("venues.closedToday");

  return (
    <Link to={`/venues/${venue.type}/${venue.id}`} className="venue-card">
      <span className="venue-card-media">
        <img src={venue.image} alt={pick(venue.name)} loading="lazy" />
        <span
          className={`venue-status ${open ? "is-open" : "is-closed"}`}
        >
          {open ? t("venues.openNow") : t("venues.closed")}
        </span>
      </span>

      <span className="venue-card-body">
        <strong className="venue-card-name">{pick(venue.name)}</strong>
        <span className="venue-card-desc">{pick(venue.description)}</span>
        <span className="venue-card-hours">
          <Clock size={15} aria-hidden="true" />
          <span>{hoursLabel}</span>
        </span>
      </span>
    </Link>
  );
}
