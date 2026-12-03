import { Link } from "react-router-dom";
import {
  Trophy, Store, Info, CalendarDays, Clock, MapPin, Phone,
  Coffee, ParkingSquare, BriefcaseMedical, Archive, Building2, ArrowUpLeft,
  UtensilsCrossed,
} from "lucide-react";
import SportIcon from "../components/SportIcon.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";
import { useCatalog } from "../context/CatalogContext.jsx";
import { getCourtTrainingSportId } from "../data/courts.js";
import "./HomePageNew.css";

export default function HomePageNew() {
  const { language, pick, t } = useLanguage();
  const { courts } = useCatalog();
  const ar = language === "ar";
  const tx = (en, arText) => (ar ? arText : en);

  const sports = [...new Map(courts.map((c) => [c.type, c])).values()];

  const quick = [
    { to: "/courts", icon: <Building2 size={24} />, label: tx("Sports", "الرياضات") },
    { to: "/tournaments", icon: <Trophy size={24} />, label: tx("Tournaments", "البطولات") },
    { to: "/about", icon: <Store size={24} />, label: tx("Shops", "المتاجر") },
    { to: "/about", icon: <Info size={24} />, label: tx("Facilities", "المرافق") },
    { to: "/courts", icon: <CalendarDays size={24} />, label: tx("My Bookings", "حجوزاتي") },
    { to: "/contact", icon: <Clock size={24} />, label: tx("Opening Hours", "المواعيد") },
    { to: "/contact", icon: <MapPin size={24} />, label: tx("Location", "الموقع") },
    { to: "/contact", icon: <Phone size={24} />, label: tx("Contact", "تواصل") },
  ];

  const facilities = [
    { to: "/venues/cafes", icon: <Coffee size={20} />, label: t("venues.facilityLabels.cafe") },
    { to: "/venues/sportswear", icon: <Store size={20} />, label: t("venues.facilityLabels.sportsShop") },
    { to: "/venues/restaurants", icon: <UtensilsCrossed size={20} />, label: t("venues.facilityLabels.restaurants") },
    { icon: <Archive size={20} />, label: t("venues.facilityLabels.lockerRooms") },
    { icon: <ParkingSquare size={20} />, label: t("venues.facilityLabels.parking") },
    { icon: <BriefcaseMedical size={20} />, label: t("venues.facilityLabels.firstAid") },
  ];

  return (
    <div className="hn" dir={ar ? "rtl" : "ltr"}>
      <section className="hn-hero">
        <img className="hn-logo" src="/k-hub-logo.png" alt="K-HUB logo" />
        <h1>{tx("Welcome to K-HUB", "أهلاً بك في K-HUB")}</h1>
        <p>
          {tx(
            "Book your court, join a tournament, and find everything you need inside the club.",
            "احجز ملعبك، انضم لبطولة، وابحث عن كل ما تحتاجه داخل النادي."
          )}
        </p>
        <div className="hn-hero-actions">
          <Link className="hn-btn hn-btn-primary" to="/courts">{tx("Book a court", "احجز ملعب")}</Link>
          <Link className="hn-btn hn-btn-ghost" to="/tournaments">{tx("View tournaments", "شاهد البطولات")}</Link>
        </div>
      </section>

      <section className="hn-quick">
        {quick.map((q, i) => (
          <Link key={i} to={q.to} className="hn-quick-item">
            <span className="hn-quick-icon">{q.icon}</span>
            <span>{q.label}</span>
          </Link>
        ))}
      </section>

      <section className="hn-section">
        <div className="hn-heading">
          <div>
            <h2>{tx("Sports", "الرياضات")}</h2>
            <p>{tx("Pick a sport to see times and book", "اختر رياضة لعرض المواعيد والحجز")}</p>
          </div>
          <Link to="/courts" className="hn-link">{tx("View all", "عرض الكل")}</Link>
        </div>
        <div className="hn-sports">
          {sports.map((c) => (
           <Link
  key={c.type}
to={`/training/${getCourtTrainingSportId(c) || c.type}?court=${c.id}`}
  className="hn-sport"
  style={c.image ? { "--hn-img": `url(${c.image})` } : undefined}
> 
              <span className="hn-sport-top">
                <SportIcon type={c.type} fallback={c.icon} size={22} />
                <small>{String(c.type).toUpperCase()}</small>
              </span>
              <strong>{pick(c.typeLabel)}</strong>
              <span className="hn-sport-book">{tx("Book", "احجز")}</span>
            </Link>
          ))}
        </div>
      </section>
      <section className="hn-section">
        <div className="hn-heading">
          <div>
            <h2>{tx("Tournaments", "البطولات")}</h2>
            <p>{tx("Upcoming tournaments at K-HUB", "البطولات القادمة في K-HUB")}</p>
          </div>
          <Link to="/tournaments" className="hn-link">{tx("View all", "عرض الكل")}</Link>
        </div>
        <Link to="/tournaments" className="hn-wide-card">
          <Trophy size={22} />
          <strong>{tx("Browse and register for tournaments", "تصفح البطولات وسجّل")}</strong>
          <ArrowUpLeft size={18} />
        </Link>
      </section>

      <section className="hn-section">
        <div className="hn-heading">
          <div>
            <h2>{tx("Shops & Facilities", "المتاجر والمرافق")}</h2>
            <p>{tx("Everything around the courts", "كل ما حول الملاعب")}</p>
          </div>
        </div>
        <div className="hn-facilities">
          {facilities.map((f) => {
            const content = (
              <>
                <span className="hn-quick-icon">{f.icon}</span>
                <strong>{f.label}</strong>
              </>
            );

            return f.to ? (
              <Link key={f.label} to={f.to} className="hn-facility">
                {content}
              </Link>
            ) : (
              <div key={f.label} className="hn-facility">
                {content}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}