import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Award, Trophy, User } from "lucide-react";

import Card from "../components/ui/Card.jsx";
import Badge from "../components/ui/Badge.jsx";
import Button from "../components/ui/Button.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import Skeleton from "../components/ui/Skeleton.jsx";

import { getCourtTrainingSportId } from "../data/courts.js";
import { getTrainingSportForCourt } from "../data/trainingCatalog.js";
import { useCatalog } from "../context/CatalogContext.jsx";
import { fetchCoachDetails } from "../services/catalog.js";
import "./TrainingCatalog.css";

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
        <Card className="coach-profile-skeleton">
          <Skeleton width="96px" height="96px" radius="50%" />
          <Skeleton width="60%" height="24px" />
          <Skeleton width="40%" height="16px" />
          <Skeleton width="100%" height="12px" />
          <Skeleton width="100%" height="12px" />
        </Card>
      </div>
    );
  }

  if (!coach || !sport || !court || !courtMatchesSport) {
    return (
      <div className="training-catalog-page" dir="rtl">
        <EmptyState
          title={coachError || courtsError ? "تعذر تحميل بيانات الكابتن أو الملعب" : "بيانات الكابتن أو الملعب غير مكتملة"}
          message={coachError || courtsError || "اختار الملعب أولًا، وبعدها افتح الكباتن المتاحين للتدريب عليه."}
          action={
            <>
              {courtsError && (
                <Button variant="secondary" onClick={refreshCourts}>
                  إعادة تحميل الملاعب
                </Button>
              )}
              <Link className="training-action-button" to="/courts">
                الرجوع للملاعب
              </Link>
            </>
          }
        />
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
      <Card className="coach-profile-hero">
        <div className="coach-profile-hero__image">
          {coach.image ? (
            <img src={coach.image} alt={coach.name} />
          ) : (
            <span aria-hidden="true">
              <User size={40} />
            </span>
          )}
        </div>

        <div className="coach-profile-hero__content">
          <Link className="training-back-link dark" to={trainingDetailsUrl}>
            → الرجوع لمدربي {sport.name}
          </Link>
          {coach.title && <span className="coach-profile-title">{coach.title}</span>}
          <h1>{coach.name}</h1>
          <div className="coach-profile-specialization">
            <Badge variant="primary">{sport.name}</Badge>
            {coach.sportType && <Badge variant="muted">{coach.sportType}</Badge>}
          </div>
          {coach.bio && <p>{coach.bio}</p>}
          <div className="coach-profile-chips">
            {coach.specialties.map((specialty) => (
              <Badge key={specialty} variant="accent">
                {specialty}
              </Badge>
            ))}
          </div>
        </div>

        <div className="coach-profile-hero__side">
          {coachMetrics.map((metric) => (
            <Card key={metric.label} className="coach-metric-card">
              <small>{metric.label}</small>
              <strong>{metric.value}</strong>
            </Card>
          ))}
        </div>
      </Card>

      <section className="coach-profile-layout">
        <main className="coach-profile-main">
          {coach.experience.length > 0 && (
            <Card className="coach-profile-panel">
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
            </Card>
          )}

          {coach.certificates.length > 0 && (
            <Card className="coach-profile-panel">
              <p className="coach-profile-eyebrow">QUALIFICATIONS</p>
              <h2>الشهادات والدورات</h2>
              <div className="coach-certificates-grid">
                {coach.certificates.map((certificate) => (
                  <Card key={certificate} className="coach-certificate-card">
                    <Award size={16} />
                    <strong>{certificate}</strong>
                  </Card>
                ))}
              </div>
            </Card>
          )}

          {coach.championships.length > 0 && (
            <Card className="coach-profile-panel">
              <p className="coach-profile-eyebrow">ACHIEVEMENTS</p>
              <h2>البطولات والإنجازات</h2>
              <div className="coach-achievements-list">
                {coach.championships.map((championship, index) => (
                  <Card key={`${championship}-${index}`} className="coach-achievement-card">
                    <Trophy size={16} />
                    <strong>{championship}</strong>
                  </Card>
                ))}
              </div>
            </Card>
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
            <Card className="coach-masked-phone">
              <small>رقم الموبايل</small>
              <strong>{coach.phoneMasked}</strong>
            </Card>
          )}

          <Card className="coach-selected-slot">
            <small>الملعب</small>
            <strong>{court.name.ar}</strong>
          </Card>

          <Card className="coach-selected-slot">
            <small>مواعيد التدريب</small>
            <strong>تظهر في صفحة تفاصيل اللعبة — للعرض فقط</strong>
          </Card>

          <Link className="kh-btn kh-btn-primary full" to={trainingDetailsUrl}>
            الرجوع لتفاصيل التدريب
          </Link>
        </aside>
      </section>
    </div>
  );
}