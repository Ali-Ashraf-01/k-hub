import SportIcon from "../components/SportIcon.jsx";
import { Link } from "react-router-dom";
import { ArrowUpLeft, Building2, Trophy, Wallet, Inbox } from "lucide-react";
import { paymentMethods } from "../data/courts.js";
import CourtCard from "../components/CourtCard.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";
import { useCatalog } from "../context/CatalogContext.jsx";
import "./HomePage.css";

export default function HomePage() {
  const { language, t, pick } = useLanguage();
  const {
    courts,
    isCourtsLoading,
    courtsError,
    refreshCourts,
  } = useCatalog();
  const featuredCourts = courts.slice(0, 3);
  const sportCards = [...new Map(courts.map((court) => [court.type, court])).values()];
  const heroCourt = courts.find((court) => court.image);
  const trainingPaymentMethods = paymentMethods.filter(
    (method) => method.id === "instapay" || method.id === "vodafone-cash"
  );
  const catalogUnavailable = isCourtsLoading || Boolean(courtsError);

  return (
    <div className="page home-page" dir={language === "ar" ? "rtl" : "ltr"}>
      <section className="home-hero" aria-labelledby="home-hero-title">
        <div className="home-hero-copy">
          <p className="home-eyebrow">{t("home.eyebrow")}</p>
          <h1 id="home-hero-title">{t("home.title")}</h1>
          <p className="home-hero-description">{t("home.desc")}</p>

          <div className="home-hero-actions">
            <Link className="home-button home-button-primary" to="/courts">
              {t("home.chooseCourt")}
              <span aria-hidden="true">↗</span>
            </Link>
            <Link className="home-button home-button-secondary" to="/about">
              {t("nav.about")}
            </Link>
          </div>

          <div className="home-hero-trust">
            <span className="home-trust-mark" aria-hidden="true">✓</span>
            <span>{t("home.heroNote")}</span>
          </div>
        </div>

        <div className="home-hero-visual">
          <div className="home-hero-image-wrap">
            <img
              className="home-hero-image"
              src={heroCourt?.image || "/training-placeholder.svg"}
              alt={heroCourt ? pick(heroCourt.name) : t("home.heroImageAlt")}
              fetchPriority="high"
              onError={(event) => {
                event.currentTarget.onerror = null;
                event.currentTarget.src = "/training-placeholder.svg";
              }}
            />
            <div className="home-hero-image-shade" />
            {heroCourt && (
              <div className="home-hero-court-label">
               <SportIcon type={heroCourt.type} fallback={heroCourt.icon} />
             <span className="home-hero-court-icon" aria-hidden="true">
  <SportIcon type={heroCourt.type} fallback={heroCourt.icon} />
</span>
              </div>
            )}
          </div>
          <div className="home-hero-caption">
            <span className="home-caption-indicator" aria-hidden="true" />
            <span>{t("home.heroCaption")}</span>
            {heroCourt && (
              <strong>
                {heroCourt.price} {t("common.cash")} / {heroCourt.duration} min
              </strong>
            )}
          </div>
        </div>
      </section>

      <section className="home-stats" aria-label={t("home.overviewLabel")}>
        <div className="home-stat">
          <span className="home-stat-icon" aria-hidden="true"><Building2 size={22} /></span>
          <strong>{catalogUnavailable ? "—" : courts.length}</strong>
          <span>{t("home.courtsCount")}</span>
        </div>
        <div className="home-stat">
          <span className="home-stat-icon" aria-hidden="true"><Trophy size={22} /></span>
          <strong>{catalogUnavailable ? "—" : sportCards.length}</strong>
          <span>{t("home.sportsCount")}</span>
        </div>
        <div className="home-stat">
          <span className="home-stat-icon" aria-hidden="true"><Wallet size={22} /></span>
          <strong>{trainingPaymentMethods.length}</strong>
          <span>{t("home.onlineMethods")}</span>
        </div>
      </section>

      <section className="home-section" aria-labelledby="home-sports-title">
        <div className="home-section-heading">
          <div>
            <p className="home-section-kicker">{t("home.sportsEyebrow")}</p>
            <h2 id="home-sports-title">{t("nav.courts")}</h2>
            <p>{t("home.sportsDescription")}</p>
          </div>
          <Link to="/courts" className="home-text-link">
            {t("home.allCourts")}
            <span aria-hidden="true">←</span>
          </Link>
        </div>

        {courtsError && <p className="home-error" role="alert">{courtsError}</p>}
        <div className="home-sports-grid">
          {isCourtsLoading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <div className="home-skeleton-card" key={i} aria-hidden="true">
                <div className="home-skeleton-line" style={{ width: "40%" }} />
                <div className="home-skeleton-line" style={{ width: "80%" }} />
                <div className="home-skeleton-line" style={{ width: "60%" }} />
              </div>
            ))
          ) : courtsError ? (
            <div className="home-error-state" role="alert">
              <p>{courtsError}</p>
              <button className="home-retry-button" type="button" onClick={refreshCourts}>
                {t("home.retry")}
              </button>
            </div>
          ) : sportCards.length ? (
            sportCards.map((court) => (
              <Link
                key={court.type}
                className="home-sport-card"
                to="/courts"
                style={{ "--home-accent": court.accent }}
              >
                <span className="home-sport-icon" aria-hidden="true"><SportIcon type={court.type} fallback={court.icon} /></span>
                <span className="home-sport-copy">
                  <strong>{pick(court.typeLabel)}</strong>
                  <span>{pick(court.description)}</span>
                </span>
                <span className="home-sport-arrow" aria-hidden="true"><ArrowUpLeft size={18} /></span>
              </Link>
            ))
          ) : (
            <div className="home-empty-state">
              <Inbox size={32} aria-hidden="true" />
              <span>{t("home.noCourts")}</span>
            </div>
          )}
        </div>
      </section>

      <section className="home-section home-courts-section" aria-labelledby="home-courts-title">
        <div className="home-section-heading">
          <div>
            <p className="home-section-kicker">{t("home.featuredEyebrow")}</p>
            <h2 id="home-courts-title">{t("home.featuredTitle")}</h2>
            <p>{t("home.courtsDescription")}</p>
          </div>
          <Link to="/courts" className="home-text-link">
            {t("home.allCourts")}
            <span aria-hidden="true">←</span>
          </Link>
        </div>

        <div className="home-courts-grid">
          {isCourtsLoading ? (
            Array.from({ length: 3 }).map((_, i) => (
              <div className="home-skeleton-card" key={i} aria-hidden="true" style={{ minHeight: 240 }}>
                <div className="home-skeleton-line" style={{ width: "60%", height: 16 }} />
                <div className="home-skeleton-line" style={{ width: "100%", height: 120 }} />
                <div className="home-skeleton-line" style={{ width: "80%" }} />
              </div>
            ))
          ) : courtsError ? (
            <div className="home-error-state" role="alert">
              <p>{courtsError}</p>
              <button className="home-retry-button" type="button" onClick={refreshCourts}>
                {t("home.retry")}
              </button>
            </div>
          ) : featuredCourts.length ? (
            featuredCourts.map((court) => <CourtCard key={court.id} court={court} />)
          ) : (
            <div className="home-empty-state">
              <Inbox size={32} aria-hidden="true" />
              <span>{t("home.noCourts")}</span>
            </div>
          )}
        </div>
      </section>

      <section className="home-section home-steps-section" aria-labelledby="home-steps-title">
        <div className="home-section-heading">
          <div>
            <p className="home-section-kicker">{t("home.stepsEyebrow")}</p>
            <h2 id="home-steps-title">{t("home.stepsHeading")}</h2>
          </div>
        </div>
        <div className="home-steps-grid">
          {[
            ["1", t("home.stepsTitle1"), t("home.stepsText1")],
            ["2", t("home.stepsTitle2"), t("home.stepsText2")],
            ["3", t("home.stepsTitle3"), t("home.stepsText3")],
          ].map(([number, title, description]) => (
            <article className="home-step-card" key={number}>
              <span className="home-step-number">{number}</span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="home-section home-payment-section" aria-labelledby="home-payment-title">
        <div className="home-section-heading">
          <div>
            <p className="home-section-kicker">{t("home.paymentEyebrow")}</p>
            <h2 id="home-payment-title">{t("home.paymentTitle")}</h2>
            <p>{t("home.paymentDesc")}</p>
          </div>
        </div>
        <div className="home-payment-grid">
          {trainingPaymentMethods.map((method) => (
            <article
              className="home-payment-card"
              key={method.id}
              style={{ "--home-accent": method.accent }}
            >
              <span className="home-payment-badge">{method.short}</span>
              <span>
                <strong>{pick(method.name)}</strong>
                <small>{pick(method.description)}</small>
              </span>
            </article>
          ))}
        </div>
      </section>

      <section className="home-cta">
        <div>
          <p className="home-section-kicker">{t("home.ctaEyebrow")}</p>
          <h2>{t("home.ctaTitle")}</h2>
          <p>{t("home.ctaDesc")}</p>
        </div>
        <Link className="home-button home-button-primary" to="/courts">
          {t("home.chooseCourt")}
          <span aria-hidden="true">↗</span>
        </Link>
      </section>
    </div>
  );
}
