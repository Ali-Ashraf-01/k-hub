import { useEffect, useState } from "react";

import { useLanguage } from "../context/LanguageContext.jsx";
import {
  addCategory,
  addItem,
  updateCategory,
  updateItem,
  updateVenue,
  setWorkingHours,
} from "../services/venueRepository.js";
import {
  DAY_KEYS,
  validatePrice,
  validateTimeRange,
  validateVenueName,
} from "../utils/venueHours.js";
import "./VenueAdminForms.css";

/**
 * Writes `value` into the active language and backfills any language that is
 * still empty, so pick() never renders a blank string.
 */
function fillLanguages(current, language, value) {
  const next = { ...(current ?? {}), [language]: value };
  for (const key of ["ar", "en", "fr"]) {
    if (!String(next[key] ?? "").trim()) next[key] = value;
  }
  return next;
}

function initialHours(venue) {
  return DAY_KEYS.map((_, index) => {
    const found = (venue.workingHours ?? []).find((entry) => entry.day === index);
    return found
      ? { ...found }
      : { day: index, open: "09:00", close: "17:00", closedAllDay: false };
  });
}

function FieldError({ message }) {
  const { t } = useLanguage();
  if (!message) return null;
  return <span className="venue-field-error">{t(message)}</span>;
}

/* ------------------------------------------------------- venue info */

export function VenueInfoForm({ venue, run, busy }) {
  const { t, language } = useLanguage();
  const [name, setName] = useState(() => venue.name?.[language] ?? "");
  const [description, setDescription] = useState(
    () => venue.description?.[language] ?? ""
  );
  const [error, setError] = useState("");

  useEffect(() => {
    setName(venue.name?.[language] ?? "");
    setDescription(venue.description?.[language] ?? "");
    setError("");
  }, [venue, language]);

  async function handleSubmit(event) {
    event.preventDefault();
    const nameError = validateVenueName(name);
    if (nameError) {
      setError(nameError);
      return;
    }
    setError("");

    await run("info", () =>
      updateVenue(venue.id, {
        name: fillLanguages(venue.name, language, name.trim()),
        description: fillLanguages(venue.description, language, description.trim()),
      })
    );
  }

  return (
    <form className="venue-form" onSubmit={handleSubmit}>
      <div className="venue-form-grid">
        <label>
          {t("venues.admin.fieldName")} *
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-invalid={Boolean(error)}
          />
          <FieldError message={error} />
        </label>

        <label className="venue-form-span-2">
          {t("venues.admin.fieldDescription")}
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>
      </div>

      <div className="venue-form-actions">
        <button className="btn btn-primary" type="submit" disabled={busy === "info"}>
          {busy === "info" ? t("venues.admin.saving") : t("venues.admin.save")}
        </button>
      </div>
    </form>
  );
}

/* --------------------------------------------------- working hours */

export function WorkingHoursForm({ venue, run, busy }) {
  const { t } = useLanguage();
  const [hours, setHours] = useState(() => initialHours(venue));
  const [errors, setErrors] = useState({});

  useEffect(() => {
    setHours(initialHours(venue));
    setErrors({});
  }, [venue]);

  function updateDay(day, patch) {
    setHours((previous) =>
      previous.map((entry) => (entry.day === day ? { ...entry, ...patch } : entry))
    );
    setErrors((previous) => {
      if (!previous[day]) return previous;
      const next = { ...previous };
      delete next[day];
      return next;
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const found = {};
    for (const entry of hours) {
      const message = validateTimeRange(entry.open, entry.close, entry.closedAllDay);
      if (message) found[entry.day] = message;
    }
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    await run("hours", () => setWorkingHours(venue.id, hours));
  }

  return (
    <form className="venue-form" onSubmit={handleSubmit}>
      <div className="venue-hours-editor">
        {hours.map((entry) => (
          <div className="venue-hours-row" key={entry.day}>
            <span className="venue-hours-row-day">
              {t(`venues.days.${DAY_KEYS[entry.day]}`)}
            </span>

            <label className="venue-hours-closed">
              <input
                type="checkbox"
                checked={entry.closedAllDay}
                onChange={(event) =>
                  updateDay(entry.day, { closedAllDay: event.target.checked })
                }
              />
              {t("venues.admin.closedAllDay")}
            </label>

            <span className="venue-hours-times">
              <input
                type="time"
                aria-label={t("venues.admin.from")}
                value={entry.open}
                disabled={entry.closedAllDay}
                onChange={(event) => updateDay(entry.day, { open: event.target.value })}
              />
              <span aria-hidden="true">–</span>
              <input
                type="time"
                aria-label={t("venues.admin.to")}
                value={entry.close}
                disabled={entry.closedAllDay}
                onChange={(event) => updateDay(entry.day, { close: event.target.value })}
              />
            </span>

            <FieldError message={errors[entry.day]} />
          </div>
        ))}
      </div>

      <div className="venue-form-actions">
        <button className="btn btn-primary" type="submit" disabled={busy === "hours"}>
          {busy === "hours" ? t("venues.admin.saving") : t("venues.admin.saveHours")}
        </button>
      </div>
    </form>
  );
}

/* ------------------------------------------------------ categories */

export function CategoryForm({ venue, categoryId, run, busy, onDone }) {
  const { t, language } = useLanguage();
  const existing = categoryId
    ? venue.menuCategories.find((entry) => entry.id === categoryId)
    : null;

  const [name, setName] = useState(() => existing?.name?.[language] ?? "");
  const [error, setError] = useState("");

  useEffect(() => {
    setName(existing?.name?.[language] ?? "");
    setError("");
  }, [existing, language]);

  async function handleSubmit(event) {
    event.preventDefault();
    const nameError = validateVenueName(name);
    if (nameError) {
      setError(nameError);
      return;
    }
    setError("");

    const updated = await run("category", () =>
      existing
        ? updateCategory(
            venue.id,
            categoryId,
            fillLanguages(existing.name, language, name.trim())
          )
        : addCategory(venue.id, fillLanguages({}, language, name.trim()))
    );
    if (updated && onDone) onDone();
  }

  return (
    <form className="venue-form venue-form--inline" onSubmit={handleSubmit}>
      <label>
        {t("venues.admin.fieldCategoryName")} *
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-invalid={Boolean(error)}
        />
        <FieldError message={error} />
      </label>

      <div className="venue-form-actions">
        <button className="btn btn-primary" type="submit" disabled={busy === "category"}>
          {busy === "category" ? t("venues.admin.saving") : t("venues.admin.save")}
        </button>
        <button className="btn btn-ghost" type="button" onClick={onDone}>
          {t("venues.admin.cancel")}
        </button>
      </div>
    </form>
  );
}

/* ---------------------------------------------------------- items */

export function ItemForm({ venue, categoryId, itemId, run, busy, onDone }) {
  const { t, language } = useLanguage();

  const existingCategory = venue.menuCategories.find(
    (entry) => entry.id === categoryId
  );
  const existing = itemId
    ? existingCategory?.items.find((entry) => entry.id === itemId)
    : null;

  const [name, setName] = useState(() => existing?.name?.[language] ?? "");
  const [description, setDescription] = useState(
    () => existing?.description?.[language] ?? ""
  );
  const [price, setPrice] = useState(() =>
    existing ? String(existing.price) : ""
  );
  const [image, setImage] = useState(() => existing?.image ?? "");
  const [isAvailable, setIsAvailable] = useState(() => existing?.isAvailable ?? true);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    setName(existing?.name?.[language] ?? "");
    setDescription(existing?.description?.[language] ?? "");
    setPrice(existing ? String(existing.price) : "");
    setImage(existing?.image ?? "");
    setIsAvailable(existing?.isAvailable ?? true);
    setErrors({});
  }, [existing, language]);

  async function handleSubmit(event) {
    event.preventDefault();

    const found = {};
    const nameError = validateVenueName(name);
    if (nameError) found.name = nameError;

    const priceError = validatePrice(price);
    if (priceError) found.price = priceError;

    setErrors(found);
    if (Object.keys(found).length > 0) return;

    const payload = {
      name: fillLanguages(existing?.name, language, name.trim()),
      description: fillLanguages(existing?.description, language, description.trim()),
      price: Number(price),
      image: image.trim(),
      isAvailable,
      categoryId,
    };

    const updated = await run("item", () =>
      existing
        ? updateItem(venue.id, itemId, payload)
        : addItem(venue.id, payload)
    );
    if (updated && onDone) onDone();
  }

  return (
    <form className="venue-form" onSubmit={handleSubmit}>
      <div className="venue-form-grid">
        <label>
          {t("venues.admin.fieldItemName")} *
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-invalid={Boolean(errors.name)}
          />
          <FieldError message={errors.name} />
        </label>

        <label>
          {t("venues.admin.fieldPrice")} *
          <input
            type="number"
            min="0"
            step="0.01"
            inputMode="decimal"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
            aria-invalid={Boolean(errors.price)}
          />
          <FieldError message={errors.price} />
        </label>

        <label className="venue-form-span-2">
          {t("venues.admin.fieldItemDescription")}
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>

        <label className="venue-form-span-2">
          {t("venues.admin.fieldItemImage")}
          <input
            value={image}
            dir="ltr"
            placeholder="/venue-images/item.svg"
            onChange={(event) => setImage(event.target.value)}
          />
        </label>

        <label className="venue-form-check">
          <input
            type="checkbox"
            checked={isAvailable}
            onChange={(event) => setIsAvailable(event.target.checked)}
          />
          {t("venues.admin.fieldAvailable")}
        </label>
      </div>

      <div className="venue-form-actions">
        <button className="btn btn-primary" type="submit" disabled={busy === "item"}>
          {busy === "item" ? t("venues.admin.saving") : t("venues.admin.save")}
        </button>
        <button className="btn btn-ghost" type="button" onClick={onDone}>
          {t("venues.admin.cancel")}
        </button>
      </div>
    </form>
  );
}
