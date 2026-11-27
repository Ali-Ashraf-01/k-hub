import { useState } from "react";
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
    coaches,
    isCourtsLoading,
    courtsError,
    refreshCourts,
  } = useCatalog();
  const court = findCourt(courtId);
  const [activeTab, setActiveTab] = useState("about");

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

  const courtCoaches = coaches.filter(
    (coach) => String(coach.sportType) === String(court.type)
  );

  const tabs = [
    { id: "about", label: t("details.about") ?? "نبذة" },
    { id: "coaches", label: t("details.coaches") ?? "المدربون" },
    { id: "schedule", label: t("details.schedule") ?? "الجدول" },
  ];

  return (
    <div className="page section details-page">
      <div className="details-hero premium-card court-details-hero" style={{ "--accent": court.accent }}>
        <div className="details-image-col court-details-image-col">
          <img src={court.gallery?.[0] || court.image} alt={pick(court.name)} className="details-main-image court-details-main-image" />
          <ImageCredit credit={court.imageCredit} />
        </div>

        <div className="details-content-col">
          <p className="eyebrow">{pick(court.typeLabel)}</p>
          <h1>{pick(court.name)}</h1>
          <p>{pick(court.longDescription) || pick(court.description)}</p>

          <div className="court-tabs" role="tablist">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                className={activeTab === tab.id ? "active" : ""}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === "about" && (
            <div className="court-tab-panel">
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
            </div>
          )}

          {activeTab === "coaches" && (
            <div className="court-tab-panel">
              {courtCoaches.length === 0 ? (
                <div className="empty-state">
                  <p>لا يوجد مدربون لهذا الملعب حالياً.</p>
                </div>
              ) : (
                <div className="coaches-mini-grid">
                  {courtCoaches.map((coach) => (
                    <div key={coach.id} className="kh-card coach-mini-card">
                      <img src={coach.image} alt={coach.name} className="coach-mini-photo" />
                      <div>
                        <strong>{coach.name}</strong>
                        <span>{coach.sportType}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === "schedule" && (
            <div className="court-tab-panel">
              <div className="schedule-box">
                <h3>{t("details.openHours")}</h3>
                <p>{court.openHours}</p>
                <p>للتسجيل، انتقل إلى صفحة التدريب لاختيار الموعد المناسب.</p>
              </div>
            </div>
          )}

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

      <div className="sticky-register-bar">
        <Link to={trainingUrl} className="kh-btn kh-btn-primary full-width">
          عرض التدريب والكباتن
        </Link>
      </div>
    </div>
  );
}
