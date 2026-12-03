import { useState } from "react";

import {
  CategoryForm,
  ItemForm,
  VenueInfoForm,
  WorkingHoursForm,
} from "./VenueAdminForms.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";
import {
  deleteCategory,
  deleteItem,
  setManualOverride,
} from "../services/venueRepository.js";
import "./VenueAdminForms.css";

const OVERRIDES = ["auto", "open", "closed"];

/**
 * Inline management panel. Rendered only when the existing AuthContext
 * reports isAdmin — anonymous and non-admin users never see it.
 */
export default function VenueAdminPanel({ venue, onVenueChange }) {
  const { t } = useLanguage();

  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState(null);
  const [categoryForm, setCategoryForm] = useState(null);
  const [itemForm, setItemForm] = useState(null);

  async function run(action, work) {
    setBusy(action);
    setNotice(null);
    try {
      const updated = await work();
      if (updated) onVenueChange(updated);
      setNotice({ kind: "ok", text: t("venues.admin.saved") });
      return updated;
    } catch (error) {
      setNotice({
        kind: "error",
        text: t(error?.message || "venues.errors.saveFailed"),
      });
      return null;
    } finally {
      setBusy("");
    }
  }

  function handleOverride(value) {
    if (value === venue.manualOverride) return;
    run("override", () => setManualOverride(venue.id, value));
  }

  function handleDeleteCategory(categoryId) {
    if (!window.confirm(t("venues.admin.confirmDeleteCategory"))) return;
    run("category", () => deleteCategory(venue.id, categoryId)).then((updated) => {
      if (!updated) return;
      setCategoryForm(null);
      if (itemForm?.categoryId === categoryId) setItemForm(null);
    });
  }

  function handleDeleteItem(categoryId, itemId) {
    if (!window.confirm(t("venues.admin.confirmDeleteItem"))) return;
    run("item", () => deleteItem(venue.id, itemId)).then((updated) => {
      if (!updated) return;
      if (itemForm?.itemId === itemId) setItemForm(null);
    });
  }

  const categories = [...(venue.menuCategories ?? [])].sort(
    (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
  );

  return (
    <section className="venue-admin" aria-labelledby="venue-admin-title">
      <header className="venue-admin-head">
        <h2 id="venue-admin-title">{t("venues.admin.title")}</h2>
        <p>{t("venues.admin.hint")}</p>
      </header>

      {notice && (
        <p className={`venue-admin-notice is-${notice.kind}`} role="status">
          {notice.text}
        </p>
      )}

      {/* Manual open / closed override */}
      <div className="venue-admin-block">
        <h3>{t("venues.admin.overrideTitle")}</h3>
        <div
          className="venue-override"
          role="group"
          aria-label={t("venues.admin.overrideTitle")}
        >
          {OVERRIDES.map((value) => (
            <button
              key={value}
              type="button"
              data-value={value}
              className={`venue-override-btn${
                venue.manualOverride === value ? " is-active" : ""
              }`}
              aria-pressed={venue.manualOverride === value}
              disabled={busy === "override"}
              onClick={() => handleOverride(value)}
            >
              {t(`venues.admin.override.${value}`)}
            </button>
          ))}
        </div>
        <p className="venue-admin-note">{t("venues.admin.overrideHint")}</p>
      </div>

      {/* Venue info */}
      <div className="venue-admin-block">
        <h3>{t("venues.admin.infoTitle")}</h3>
        <VenueInfoForm venue={venue} run={run} busy={busy} />
      </div>

      {/* Weekly working hours */}
      <div className="venue-admin-block">
        <h3>{t("venues.admin.hoursTitle")}</h3>
        <WorkingHoursForm venue={venue} run={run} busy={busy} />
      </div>

      {/* Menu */}
      <div className="venue-admin-block">
        <div className="venue-admin-block-head">
          <h3>{t("venues.admin.menuTitle")}</h3>
          <button
            className="btn btn-ghost"
            type="button"
            onClick={() => setCategoryForm({ categoryId: null })}
          >
            {t("venues.admin.addCategory")}
          </button>
        </div>

        {categoryForm?.categoryId === null && (
          <CategoryForm
            venue={venue}
            categoryId={null}
            run={run}
            busy={busy}
            onDone={() => setCategoryForm(null)}
          />
        )}

        {categories.length === 0 && (
          <p className="venue-admin-note">{t("venues.admin.noCategories")}</p>
        )}

        <div className="venue-categories">
          {categories.map((category) => (
            <div className="venue-category" key={category.id}>
              <div className="venue-category-head">
                <strong>{category.name?.ar || category.name?.en}</strong>
                <span className="venue-category-actions">
                  <button
                    className="btn btn-ghost"
                    type="button"
                    onClick={() =>
                      setCategoryForm({ categoryId: category.id })
                    }
                  >
                    {t("venues.admin.rename")}
                  </button>
                  <button
                    className="btn btn-ghost btn-danger-ghost"
                    type="button"
                    disabled={busy === "category"}
                    onClick={() => handleDeleteCategory(category.id)}
                  >
                    {t("venues.admin.delete")}
                  </button>
                </span>
              </div>

              {categoryForm?.categoryId === category.id && (
                <CategoryForm
                  venue={venue}
                  categoryId={category.id}
                  run={run}
                  busy={busy}
                  onDone={() => setCategoryForm(null)}
                />
              )}

              <ul className="venue-category-items">
                {category.items.map((item) => (
                  <li key={item.id} className="venue-category-item">
                    <span className="venue-category-item-main">
                      <strong>{item.name?.ar || item.name?.en}</strong>
                      <span className="venue-category-item-meta">
                        {item.price} {t("common.cash")}
                        {!item.isAvailable && ` · ${t("venues.unavailable")}`}
                      </span>
                    </span>

                    <span className="venue-category-actions">
                      <button
                        className="btn btn-ghost"
                        type="button"
                        onClick={() =>
                          setItemForm({
                            categoryId: category.id,
                            itemId: item.id,
                          })
                        }
                      >
                        {t("venues.admin.edit")}
                      </button>
                      <button
                        className="btn btn-ghost btn-danger-ghost"
                        type="button"
                        disabled={busy === "item"}
                        onClick={() => handleDeleteItem(category.id, item.id)}
                      >
                        {t("venues.admin.delete")}
                      </button>
                    </span>

                    {itemForm?.itemId === item.id && (
                      <ItemForm
                        venue={venue}
                        categoryId={category.id}
                        itemId={item.id}
                        run={run}
                        busy={busy}
                        onDone={() => setItemForm(null)}
                      />
                    )}
                  </li>
                ))}
              </ul>

              {itemForm && itemForm.itemId === null && itemForm.categoryId === category.id && (
                <ItemForm
                  venue={venue}
                  categoryId={category.id}
                  itemId={null}
                  run={run}
                  busy={busy}
                  onDone={() => setItemForm(null)}
                />
              )}

              <button
                className="btn btn-ghost venue-add-item"
                type="button"
                onClick={() => setItemForm({ categoryId: category.id, itemId: null })}
              >
                {t("venues.admin.addItem")}
              </button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
