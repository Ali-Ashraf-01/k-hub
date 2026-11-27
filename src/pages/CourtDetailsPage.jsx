import { Link, useParams } from "react-router-dom";
import {
  getCourtTrainingSportId,
} from "../data/courts.js";
import { useLanguage } from "../context/LanguageContext.jsx";
import { useCatalog } from "../context/CatalogContext.jsx";
import ImageCredit from "../components/ImageCredit.jsx";

export default function CourtDetailsPage() {
  const { courtId } = useParams();
  const { t, pick } = useLanguage();
  const {
    findCourt,
    isCourtsLoading,
    courtsError,
    refreshCourts,
  } = useCatalog();
  const court = findCourt(courtId);

  if (isCourtsLoading && !court) {
    return (
      <div className="page section">
        <div className="empty-state">
          <h1>جاري تحميل بيانات الملعب...</h1>
        </div>
      </div>
    );
  }

  if (!court) {
    return (
      <div className="page section">
        <div className="empty-state">
          <h1>{courtsError ? "تعذر تحميل بيانات الملعب" : t("booking.unavailableCourt")}</h1>
          {courtsError && <p>{courtsError}</p>}
          {courtsError && (
            <button className="btn btn-primary" type="button" onClick={refreshCourts}>
              إعادة المحاولة
            </button>
          )}
          <Link className="btn btn-primary" to="/courts">
            {t("details.backToCourts")}
          </Link>
        </div>
      </div>
    );
  }

  const trainingSportId = getCourtTrainingSportId(court);
  const trainingUrl = trainingSportId
    ? `/training/${trainingSportId}?court=${encodeURIComponent(court.id)}`
    : "/courts";

  return (
    <div className="page section details-page">
      <div className="details-hero premium-card" style={{ "--accent": court.accent }}>
        <div className="details-image-col">
          <img src={court.gallery[0]} alt={pick(court.name)} className="details-main-image" />
          <ImageCredit credit={court.imageCredit} />
          <div className="details-gallery-row">
            {court.gallery.map((image, index) => (
              <img
                key={`${court.id}-${index}`}
                src={image}
                alt={`${pick(court.name)} ${index + 1}`}
                className="details-thumb"
              />
            ))}
          </div>
        </div>

        <div className="details-content-col">
          <p className="eyebrow">{pick(court.typeLabel)}</p>
          <h1>{pick(court.name)}</h1>
          <p>{pick(court.longDescription) || pick(court.description)}</p>

          <div className="court-meta-grid details-meta-grid">
            <div>
              <small>{t("details.price")}</small>
              <strong>{court.price} {t("common.cash")}</strong>
            </div>
            <div>
              <small>{t("details.duration")}</small>
              <strong>{court.duration} min</strong>
            </div>
            <div>
              <small>{t("details.capacity")}</small>
              <strong>{pick(court.capacity)}</strong>
            </div>
            <div>
              <small>{t("details.surface")}</small>
              <strong>{pick(court.surface)}</strong>
            </div>
            <div>
              <small>{t("details.location")}</small>
              <strong>{pick(court.location)}</strong>
            </div>
            <div>
              <small>{t("details.openHours")}</small>
              <strong>{court.openHours}</strong>
            </div>
          </div>

          <div className="details-section">
            <h3>{t("details.features")}</h3>
            <ul className="feature-list details-feature-list">
              {pick(court.features)?.map((feature) => (
                <li key={feature}>{feature}</li>
              ))}
            </ul>
          </div>

          <div className="details-section">
            <h3>التدريب على الملعب</h3>
            <p>
              ادخل على تفاصيل التدريب لمشاهدة المواعيد المتاحة فقط، واستعرض
              الكباتن وملفاتهم قبل إرسال طلب التسجيل.
            </p>
          </div>

          <div className="details-actions">
            <Link to="/courts" className="btn btn-light">
              {t("details.backToCourts")}
            </Link>
            <Link to={trainingUrl} className="btn btn-primary">
              عرض التدريب والكباتن
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
