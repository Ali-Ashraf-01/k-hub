import { useLanguage } from "../context/LanguageContext.jsx";

/** Menu grouped by category. Unavailable items are flagged and dimmed. */
export default function VenueMenu({ venue }) {
  const { t, pick } = useLanguage();

  const categories = [...(venue.menuCategories ?? [])].sort(
    (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
  );

  if (categories.length === 0) {
    return (
      <div className="empty-state">
        <h3>{t("venues.menuEmptyTitle")}</h3>
        <p>{t("venues.menuEmptyText")}</p>
      </div>
    );
  }

  return (
    <div className="venue-menu">
      {categories.map((category) => (
        <section className="menu-category" key={category.id}>
          <h3 className="menu-category-title">{pick(category.name)}</h3>

          <ul className="menu-items">
            {category.items.map((item) => (
              <li
                key={item.id}
                className={`menu-item${item.isAvailable ? "" : " is-unavailable"}`}
              >
                {item.image ? (
                  <img
                    className="menu-item-image"
                    src={item.image}
                    alt={pick(item.name)}
                    loading="lazy"
                  />
                ) : (
                  <span className="menu-item-image menu-item-image--placeholder" />
                )}

                <span className="menu-item-main">
                  <span className="menu-item-top">
                    <strong className="menu-item-name">{pick(item.name)}</strong>
                    <span className="menu-item-price">
                      {item.price} {t("common.cash")}
                    </span>
                  </span>

                  <span className="menu-item-desc">{pick(item.description)}</span>

                  {!item.isAvailable && (
                    <span className="menu-item-flag">{t("venues.unavailable")}</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
