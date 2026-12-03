/** Venue types that map to the /venues/:type routes. */
export const VENUE_TYPES = ["cafes", "restaurants", "sportswear"];

/** Index matches Date#getDay(): 0 = Sunday … 6 = Saturday. */
export const DAY_KEYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

export function isVenueType(value) {
  return VENUE_TYPES.includes(String(value ?? "").toLowerCase());
}

export function getDayKey(dayIndex) {
  return DAY_KEYS[dayIndex] ?? DAY_KEYS[0];
}

/** Parses "HH:mm" into minutes since midnight, or null when invalid. */
function toMinutes(value) {
  if (typeof value !== "string") return null;
  const parts = value.trim().split(":");
  if (parts.length !== 2) return null;
  const [hours, minutes] = parts.map(Number);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return null;
  if (hours < 0 || hours > 24 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function getHoursForDay(venue, dayIndex) {
  const hours = Array.isArray(venue?.workingHours) ? venue.workingHours : [];
  return hours.find((entry) => entry?.day === dayIndex) ?? null;
}

/**
 * A venue is open when the manual override says so; otherwise the current
 * time must fall inside today's working hours.
 */
export function isOpenNow(venue, now = new Date()) {
  if (!venue) return false;

  if (venue.manualOverride === "open") return true;
  if (venue.manualOverride === "closed") return false;

  const entry = getHoursForDay(venue, now.getDay());
  if (!entry || entry.closedAllDay) return false;

  const start = toMinutes(entry.open);
  const end = toMinutes(entry.close);
  if (start === null || end === null) return false;

  const current = now.getHours() * 60 + now.getMinutes();
  return current >= start && current < end;
}

/** "08:00 – 23:00", or "" when the day is closed all day. */
export function formatTimeRange(entry) {
  if (!entry || entry.closedAllDay) return "";
  return `${entry.open} – ${entry.close}`;
}

/* --- Form validation -------------------------------------------------- */
/* Each validator returns null when valid, otherwise an i18n message key. */

export function validateVenueName(name) {
  const value = typeof name === "string" ? name.trim() : "";
  return value.length > 0 ? null : "venues.errors.nameRequired";
}

export function validatePrice(price) {
  if (price === "" || price === null || price === undefined) {
    return "venues.errors.priceRequired";
  }
  const value = typeof price === "number" ? price : Number(price);
  if (!Number.isFinite(value)) return "venues.errors.priceInvalid";
  if (value <= 0) return "venues.errors.pricePositive";
  return null;
}

export function validateTimeRange(open, close, closedAllDay) {
  if (closedAllDay) return null;
  const start = toMinutes(open);
  const end = toMinutes(close);
  if (start === null || end === null) return "venues.errors.timeInvalid";
  if (start >= end) return "venues.errors.timeOrder";
  return null;
}
