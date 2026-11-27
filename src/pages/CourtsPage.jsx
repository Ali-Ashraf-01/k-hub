import { useEffect, useMemo, useState } from 'react';
import CourtCard from '../components/CourtCard.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import { useCatalog } from '../context/CatalogContext.jsx';

export default function CourtsPage() {
  const { language, t, pick } = useLanguage();
  const {
    courts,
    coaches,
    isCourtsLoading,
    courtsError,
    refreshCourts,
  } = useCatalog();
  const [activeType, setActiveType] = useState(t('courts.all'));
  const [searchTerm, setSearchTerm] = useState('');

  const sportTypes = useMemo(
    () => [
      t('courts.all'),
      ...new Set(courts.map((court) => pick(court.typeLabel))),
    ],
    [courts, language, pick, t]
  );

  useEffect(() => {
    setActiveType(t('courts.all'));
  }, [language, t]);

  const filteredCourts = useMemo(() => {
    return courts.filter((court) => {
      const currentType = pick(court.typeLabel);
      const matchesType = activeType === t('courts.all') || currentType === activeType;
      const search = searchTerm.trim().toLowerCase();
      const pool = [pick(court.name), currentType, pick(court.description)].join(' ').toLowerCase();
      const matchesSearch = !search || pool.includes(search);
      return matchesType && matchesSearch;
    });
  }, [activeType, courts, searchTerm, pick, t]);

  return (
    <div className="page section courts-page">
      <div className="courts-hero" dir={language === 'ar' ? 'rtl' : 'ltr'}>
        <div className="courts-hero-copy">
          <p className="eyebrow courts-hero-eyebrow">{t('courts.eyebrow')}</p>
          <h1>{t('courts.title')}</h1>
          <p className="courts-hero-description">{t('courts.desc')}</p>
        </div>
        <div className="courts-hero-card courts-hero-stat">
          <strong aria-live="polite" aria-atomic="true">{filteredCourts.length}</strong>
          <span>{t('courts.visible')}</span>
        </div>
      </div>

      <div className="filter-bar" role="search">
        <div className="search-box">
          <span>🔎</span>
          <input
            type="search"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder={t('courts.searchPlaceholder')}
            aria-label={t('courts.searchPlaceholder')}
          />
        </div>

        <div className="sport-tabs">
          {sportTypes.map((type) => (
            <button
              key={type}
              type="button"
              className={activeType === type ? 'active' : ''}
              aria-pressed={activeType === type}
              onClick={() => setActiveType(type)}
            >
              {type}
            </button>
          ))}
        </div>
      </div>

      {isCourtsLoading ? (
        <div className="empty-state">
          <h2>جاري تحميل الملاعب...</h2>
        </div>
      ) : courtsError ? (
        <div className="empty-state">
          <h2>تعذر تحميل الملاعب</h2>
          <p>{courtsError}</p>
          <button className="btn btn-primary" type="button" onClick={refreshCourts}>
            إعادة المحاولة
          </button>
        </div>
      ) : filteredCourts.length === 0 ? (
        <div className="empty-state">
          <h2>{t('courts.emptyTitle')}</h2>
          <p>{t('courts.emptyText')}</p>
        </div>
      ) : (
        <div className="cards-grid">
          {filteredCourts.map((court) => {
            const coachCount = coaches.filter(
              (coach) => String(coach.sportType) === String(court.type)
            ).length;
            return <CourtCard key={court.id} court={court} coachCount={coachCount} />;
          })}
        </div>
      )}
    </div>
  );
}
