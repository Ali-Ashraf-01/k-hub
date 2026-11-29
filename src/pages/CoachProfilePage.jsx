import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Award } from "lucide-react";
import { getCourtTrainingSportId } from "../data/courts.js";
import { getTrainingSportForCourt } from "../data/trainingCatalog.js";
import { useCatalog } from "../context/CatalogContext.jsx";
import { fetchCoachDetails } from "../services/catalog.js";
import "./TrainingCatalog.css";
import "./CoachOverride.css";

export default function CoachProfilePage() {
  const { coachId } = useParams();
  const [searchParams] = useSearchParams();
  const { findCourt, isCourtsLoading, courtsError, refreshCourts } = useCatalog();
  const [coach, setCoach] = useState(null);
  const [coachError, setCoachError] = useState("");
  const [isCoachLoading, setIsCoachLoading] = useState(true);
  const sportId = searchParams.get("sport") || coach?.sportId;
  const courtId = searchParams.get("court") || "";
  const court = findCourt(courtId);

  useEffect(() => {
    let isActive = true;
    setIsCoachLoading(true);
    setCoachError("");
    fetchCoachDetails(coachId)
      .then((result) => {
        if (isActive) setCoach(result);
      })
      .catch((error) => {
        if (isActive) {
          setCoach(null);
          setCoachError(error instanceof Error ? error.message : "تعذر تحميل بيانات الكابتن.");
        }
      })
      .finally(() => {
        if (isActive) setIsCoachLoading(false);
      });
    return () => {
      isActive = false;
    };
  }, [coachId]);

  const sport = getTrainingSportForCourt(sportId, court);

  const courtMatchesSport =
    court && sport && getCourtTrainingSportId(court) === sport.id;

  if (isCoachLoading || (courtId && isCourtsLoading && !court)) {
    return (
      <div className="training-catalog-page" dir="rtl">
        <div className="training-catalog-empty">
          <h1>جاري تحميل بيانات الكابتن والملعب...</h1>
        </div>
      </div>
    );
  }

  if (!coach || !sport || !court || !courtMatchesSport) {
    return (
      <div className="training-catalog-page" dir="rtl">
        <div className="training-catalog-empty">
          <h1>{coachError || courtsError ? "تعذر تحميل بيانات الكابتن أو الملعب" : "بيانات الكابتن أو الملعب غير مكتملة"}</h1>
          {(coachError || courtsError) && <p>{coachError || courtsError}</p>}
          {courtsError && (
            <button className="training-action-button" type="button" onClick={refreshCourts}>
              إعادة تحميل الملاعب
            </button>
          )}
          <p>اختار الملعب أولًا، وبعدها افتح الكباتن المتاحين للتدريب عليه.</p>
          <Link className="training-action-button" to="/courts">
            الرجوع للملاعب
          </Link>
        </div>
      </div>
    );
  }

  const trainingDetailsUrl = `/training/${sport.id}?court=${court.id}#coaches`;
  const coachMetrics = [
    Number.isFinite(coach.experienceYears) && coach.experienceYears > 0
      ? { label: "الخبرة", value: `${coach.experienceYears} سنوات` }
      : null,
    Number.isFinite(coach.rating) && coach.rating > 0
      ? { label: "التقييم", value: `⭐ ${coach.rating}` }
      : null,
    Number.isFinite(coach.sessions) && coach.sessions > 0
      ? { label: "الحصص", value: `${coach.sessions}+` }
      : null,
    Number.isFinite(coach.price) && coach.price > 0
      ? { label: "سعر الحصة", value: `${coach.price} ج.م` }
      : null,
  ].filter(Boolean);

  return (
    <div className="training-catalog-page" dir="rtl">
      <section className="coach-profile-hero" aria-label="الملف المهني للكابتن">
        <div className="coach-profile-hero__image">
          {coach.image ? (
            <img src={coach.image} alt={coach.name} />
          ) : (
            <span aria-hidden="true">{coach.name.charAt(0)}</span>
          )}
        </div>

        <div className="coach-profile-hero__content">
          <Link className="training-back-link dark" to={trainingDetailsUrl}>
            → الرجوع لمدربي {sport.name}
          </Link>
          {coach.title && <span className="coach-profile-title">{coach.title}</span>}
          <h1>{coach.name}</h1>
          <div className="coach-profile-specialization">
            <span>{sport.name}</span>
            {coach.sportType && <span>{coach.sportType}</span>}
          </div>
          {coach.bio && <p>{coach.bio}</p>}
          <div className="coach-profile-chips">
            {coach.specialties.map((specialty) => (
              <span key={specialty}>{specialty}</span>
            ))}
          </div>
        </div>

        <div className="coach-profile-hero__side">
          {coachMetrics.map((metric) => (
            <div key={metric.label}>
              <small>{metric.label}</small>
              <strong>{metric.value}</strong>
            </div>
          ))}
        </div>
      </section>

      <section className="coach-profile-layout">
        <main className="coach-profile-main">
          {coach.experience.length > 0 && (
            <article className="coach-profile-panel">
              <p className="coach-profile-eyebrow">EXPERIENCE</p>
              <h2>الخبرات العملية</h2>
              <div className="coach-timeline">
                {coach.experience.map((item) => (
                  <div key={`${item.place}-${item.period}-${item.role}`}>
                    <span />
                    <div>
                      {item.period && <small>{item.period}</small>}
                      {item.role && <h3>{item.role}</h3>}
                      {item.place && <p>{item.place}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </article>
          )}

          {coach.certificates.length > 0 && (
            <article className="coach-profile-panel">
              <p className="coach-profile-eyebrow">QUALIFICATIONS</p>
              <h2>الشهادات والدورات</h2>
              <div className="coach-certificates-grid">
                {coach.certificates.map((certificate) => (
                  <div key={certificate}>
                    <Award size={16} />
                    <strong>{certificate}</strong>
                  </div>
                ))}
              </div>
            </article>
          )}

          {coach.championships.length > 0 && (
            <article className="coach-profile-panel">
              <p className="coach-profile-eyebrow">ACHIEVEMENTS</p>
              <h2>البطولات والإنجازات</h2>
              <div className="coach-achievements-list">
                {coach.championships.map((championship, index) => (
                  <div key={`${championship}-${index}`}>
                    <span aria-hidden="true">🏆</span>
                    <strong>{championship}</strong>
                  </div>
                ))}
              </div>
            </article>
          )}
        </main>

        <aside className="coach-contact-card">
          <span>ملف الكابتن</span>
          <h2>التفاصيل والـ CV للعرض فقط</h2>
          <p>
            تقدر تشوف خبرات الكابتن وبطولاته وشهاداته وبياناته. اختيار الكابتن
            مش مطلوب أثناء التسجيل، والإدارة هي اللي بتحدد الكابتن المناسب بعد
            مراجعة الطلب.
          </p>

          {coach.phoneMasked && (
            <div className="coach-masked-phone">
              <small>رقم الموبايل</small>
              <strong>{coach.phoneMasked}</strong>
            </div>
          )}

          <div className="coach-selected-slot">
            <small>الملعب</small>
            <strong>{court.name.ar}</strong>
          </div>

          <div className="coach-selected-slot">
            <small>مواعيد التدريب</small>
            <strong>تظهر في صفحة تفاصيل اللعبة — للعرض فقط</strong>
          </div>

          <Link className="training-action-button full" to={trainingDetailsUrl}>
            الرجوع لتفاصيل التدريب
          </Link>
        </aside>
      </section>
    </div>
  );
}
