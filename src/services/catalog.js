import {
  getCourtImageForSport,
  handballImageCredit,
} from "../data/courts.js";
import { trainingSports } from "../data/trainingCatalog.js";
import { apiRequest, resolveBackendUrl } from "./api.js";

const sportLabels = {
  Padel: { ar: "بادل", en: "Padel", fr: "Padel" },
  Basketball: { ar: "باسكت", en: "Basketball", fr: "Basket-ball" },
  Handball: { ar: "هاند بول", en: "Handball", fr: "Handball" },
  Tennis: { ar: "تنس", en: "Tennis", fr: "Tennis" },
};

function requireArray(value, endpoint) {
  if (!Array.isArray(value)) {
    throw new Error(`Unexpected response from ${endpoint}.`);
  }
  return value;
}

function localize(value) {
  return { ar: value, en: value, fr: value };
}

function getCapacityLabels(capacity) {
  return {
    ar: `${capacity} لاعبًا`,
    en: `${capacity} players`,
    fr: `${capacity} joueurs`,
  };
}

function formatTime(value) {
  return typeof value === "string" ? value.slice(0, 5) : "";
}

function getSportId(sportType) {
  return trainingSports.find(
    (sport) => sport.value.toLowerCase() === String(sportType).toLowerCase()
  )?.id ?? String(sportType).toLowerCase();
}

export function mapCourtDto(court) {
  if (!court || typeof court.id !== "string" || typeof court.name !== "string") {
    throw new Error("Unexpected court response from /api/courts.");
  }

  const description = court.description ?? "";
  const longDescription = court.longDescription ?? description;
  const gallery = requireArray(court.gallery, "/api/courts").map((image) =>
    resolveBackendUrl(image)
  );
  const features = requireArray(court.features, "/api/courts");
  const sportImage = getCourtImageForSport(court.sportType);

  return {
    ...court,
    name: localize(court.name),
    type: court.sportType,
    typeLabel: sportLabels[court.sportType] ?? localize(court.sportType),
    icon: court.icon ?? "",
    accent: court.accent ?? "",
    price: court.pricePerHour,
    duration: court.durationMinutes,
    capacity: getCapacityLabels(court.capacity),
    tag: localize(court.tag ?? ""),
    image: sportImage || resolveBackendUrl(court.imageUrl ?? ""),
    imageCredit:
      String(court.sportType).toLowerCase() === "handball"
        ? handballImageCredit
        : null,
    gallery: sportImage ? [sportImage] : gallery,
    description: localize(description),
    longDescription: localize(longDescription),
    features: localize(features),
    surface: localize(court.surface ?? ""),
    location: localize(court.location ?? ""),
    openHours: `${formatTime(court.openingTime)} - ${formatTime(court.closingTime)}`,
  };
}

export function mapCoachDto(coach) {
  if (!coach || typeof coach.id !== "string" || typeof coach.name !== "string") {
    throw new Error("Unexpected coach response from /api/coaches.");
  }

  return {
    ...coach,
    sportId: getSportId(coach.sportType),
    image: resolveBackendUrl(coach.imageUrl),
    sessions: coach.sessions ?? coach.sessionsCount,
    price: coach.price ?? coach.sessionPrice,
    phoneMasked: coach.phoneMasked ?? "",
    championships: Array.isArray(coach.championships)
      ? coach.championships.map((item) =>
        typeof item === "string"
          ? item
          : [item.title, item.year].filter(Boolean).join(" · ")
      )
      : [],
    certificates: Array.isArray(coach.certificates)
      ? coach.certificates.map((item) =>
        typeof item === "string"
          ? item
          : [item.title, item.issuer, item.year].filter(Boolean).join(" · ")
      )
      : [],
    experience: Array.isArray(coach.experience)
      ? coach.experience
      : Array.isArray(coach.experiences)
        ? coach.experiences
        : [],
    specialties: Array.isArray(coach.specialties) ? coach.specialties : [],
  };
}

export async function fetchCourts() {
  const response = await apiRequest("/api/courts");
  return requireArray(response, "/api/courts").map(mapCourtDto);
}

export async function fetchCoaches(sportType) {
  const query = new URLSearchParams();
  if (sportType) {
    query.set("sportType", sportType);
  }
  const suffix = query.size > 0 ? `?${query.toString()}` : "";
  const endpoint = `/api/coaches${suffix}`;
  const response = await apiRequest(endpoint);
  return requireArray(response, endpoint).map(mapCoachDto);
}

export async function fetchCoachDetails(identifier) {
  const isGuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    .test(identifier);
  const endpoint = isGuid
    ? `/api/coaches/${encodeURIComponent(identifier)}`
    : `/api/coaches/by-slug/${encodeURIComponent(identifier)}`;
  const response = await apiRequest(endpoint);
  return mapCoachDto(response);
}
