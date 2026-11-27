import { Link } from "react-router-dom";
import { Users } from "lucide-react";
import { getCourtTrainingSportId } from "../data/courts.js";
import ImageCredit from "./ImageCredit.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";

export default function CourtCard({ court, coachCount = 0 }) {
  const { t, pick } = useLanguage();
  const trainingSportId = getCourtTrainingSportId(court);
  const trainingUrl = trainingSportId
    ? `/training/${trainingSportId}?court=${encodeURIComponent(court.id)}`
    : `/courts/${court.id}`;

  return (
    <article className="kh-card court-card-v2" style={{ "--accent": court.accent }}>
      <div className="court-image-wrap court-image-16x9">
        <img
          src={court.image}
          alt={pick(court.name)}
          className="court-image"
          loading="lazy"
          decoding="async"
        />
        <div className="court-gradient" />
        <span className="court-badge court-sport-badge">
          {court.icon} {pick(court.typeLabel)}
        </span>
        <ImageCredit credit={court.imageCredit} className="court-image-credit" />
      </div>

      <div className="court-content">
        <div className="court-title-row">
          <div>
            <h3>{pick(court.name)}</h3>
            <span className="court-type-label">{pick(court.typeLabel)}</span>
          </div>
          <span className="rating">★ {court.rating}</span>
        </div>

        <p className="court-description">{pick(court.description)}</p>

        <div className="court-meta-row">
          <span className="court-meta-chip">
            <Users size={14} />
            {coachCount} {t("coaches.title") ?? "coaches"}
          </span>
          <span className="court-meta-chip">{court.price} {t("common.cash")}</span>
        </div>

        <div className="card-actions">
          <Link className="kh-btn kh-btn-secondary full-width" to={`/courts/${court.id}`}>
            {t("common.viewDetails")}
          </Link>
          <Link className="kh-btn kh-btn-primary full-width" to={trainingUrl}>
            {t("courts.register") ?? "تسجيل"}
          </Link>
        </div>
      </div>
    </article>
  );
}
