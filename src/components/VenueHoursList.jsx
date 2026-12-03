import { useLanguage } from "../context/LanguageContext.jsx";
import {
  DAY_KEYS,
  formatTimeRange,
  getHoursForDay,
} from "../utils/venueHours.js";

/** Weekly working-hours table. Today's row is highlighted. */
export default function VenueHoursList({ venue }) {
  const { t } = useLanguage();
  const todayIndex = new Date().getDay();

  return (
    <ul className="venue-hours">
      {DAY_KEYS.map((key, index) => {
        const entry = getHoursForDay(venue, index);
        const label = formatTimeRange(entry) || t("venues.closedAllDay");

        return (
          <li
            key={key}
            className={index === todayIndex ? "is-today" : undefined}
          >
            <span className="venue-hours-day">{t(`venues.days.${key}`)}</span>
            <span className="venue-hours-time">{label}</span>
          </li>
        );
      })}
    </ul>
  );
}
