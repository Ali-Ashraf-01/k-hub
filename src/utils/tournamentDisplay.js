/**
 * Tournaments display helpers — status meta, business-rule gates (API reference §9),
 * and formatters. Pure functions only; labels are `{ ar, en, fr }` objects picked
 * with `useLanguage().pick`.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Status meta (chip classes reuse the global .chip vocabulary)
// ─────────────────────────────────────────────────────────────────────────────

export const tournamentStatusMeta = {
  Draft: { chipClass: "muted-chip", label: { ar: "مسودة", en: "Draft", fr: "Brouillon" } },
  RegistrationOpen: { chipClass: "success", label: { ar: "التسجيل مفتوح", en: "Registration open", fr: "Inscriptions ouvertes" } },
  RegistrationClosed: { chipClass: "warning", label: { ar: "التسجيل مغلق", en: "Registration closed", fr: "Inscriptions fermées" } },
  Ongoing: { chipClass: "", label: { ar: "جارية الآن", en: "Ongoing", fr: "En cours" } },
  Completed: { chipClass: "muted-chip", label: { ar: "مكتملة", en: "Completed", fr: "Terminée" } },
  Cancelled: { chipClass: "danger-chip", label: { ar: "ملغاة", en: "Cancelled", fr: "Annulée" } },
};

export const registrationStatusMeta = {
  Pending: { chipClass: "warning", label: { ar: "قيد المراجعة", en: "Pending", fr: "En attente" } },
  Approved: { chipClass: "success", label: { ar: "مقبول", en: "Approved", fr: "Approuvé" } },
  Rejected: { chipClass: "danger-chip", label: { ar: "مرفوض", en: "Rejected", fr: "Refusé" } },
  Cancelled: { chipClass: "muted-chip", label: { ar: "ملغي", en: "Cancelled", fr: "Annulé" } },
};

export const paymentStatusMeta = {
  ProofUploaded: { chipClass: "warning", label: { ar: "بانتظار مراجعة الدفع", en: "Awaiting payment review", fr: "Paiement en revue" } },
  Verified: { chipClass: "muted-chip", label: { ar: "تم التحقق", en: "Verified", fr: "Vérifié" } },
  Confirmed: { chipClass: "success", label: { ar: "تم تأكيد الدفع", en: "Payment confirmed", fr: "Paiement confirmé" } },
  Rejected: { chipClass: "danger-chip", label: { ar: "تم رفض الدفع", en: "Payment rejected", fr: "Paiement refusé" } },
  Refunded: { chipClass: "muted-chip", label: { ar: "مسترد", en: "Refunded", fr: "Remboursé" } },
  Waived: { chipClass: "success", label: { ar: "موافقة إدارية", en: "Waived", fr: "Approuvé" } },
};

export const participationStatusMeta = {
  None: { chipClass: "muted-chip", label: { ar: "غير مشارك", en: "Not participating", fr: "Non participant" } },
  Active: { chipClass: "success", label: { ar: "مشارك", en: "Active", fr: "Actif" } },
  Withdrawn: { chipClass: "warning", label: { ar: "منسحب", en: "Withdrawn", fr: "Retiré" } },
  Disqualified: { chipClass: "danger-chip", label: { ar: "مستبعد", en: "Disqualified", fr: "Disqualifié" } },
  Eliminated: { chipClass: "", label: { ar: "خرج من البطولة", en: "Eliminated", fr: "Éliminé" } },
  Champion: { chipClass: "success", label: { ar: "بطل البطولة 🏆", en: "Champion 🏆", fr: "Champion 🏆" } },
};

export const matchStatusMeta = {
  Pending: { chipClass: "muted-chip", label: { ar: "بانتظار اللاعبين", en: "Waiting for players", fr: "En attente" } },
  Ready: { chipClass: "warning", label: { ar: "جاهزة", en: "Ready", fr: "Prêt" } },
  Completed: { chipClass: "success", label: { ar: "انتهت", en: "Completed", fr: "Terminé" } },
  Walkover: { chipClass: "warning", label: { ar: "انتصار بالانصراف", en: "Walkover", fr: "Forfait" } },
  Cancelled: { chipClass: "muted-chip", label: { ar: "ملغاة", en: "Cancelled", fr: "Annulé" } },
};

export const participationTypeMeta = {
  Individual: { label: { ar: "أفراد", en: "Individual", fr: "Individuel" } },
  Team: { label: { ar: "فرق", en: "Team", fr: "Équipe" } },
};

export const tournamentFormatMeta = {
  Knockout: { label: { ar: "خروج المغلوب", en: "Knockout", fr: "Élimination directe" } },
  GroupsKnockout: { label: { ar: "مجموعات + خروج المغلوب", en: "Groups + knockout", fr: "Groupes + élimination" } },
  RoundRobin: { label: { ar: "دوري من دور واحد", en: "Round robin", fr: "Championnat" } },
};

export const tournamentStageMeta = {
  None: { label: { ar: "لم تُجرَ القرعة", en: "Not drawn", fr: "Tirage non effectué" } },
  Groups: { label: { ar: "مرحلة المجموعات", en: "Group stage", fr: "Phase de groupes" } },
  Knockout: { label: { ar: "خروج المغلوب", en: "Knockout stage", fr: "Phase finale" } },
};

// ─────────────────────────────────────────────────────────────────────────────
// Business-rule gates (§9)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * §9.1 — registration is open only while `status === "RegistrationOpen"` AND
 * `now ∈ [registrationOpensAt, registrationDeadline]`. The status string alone
 * is NOT time-gated; gate CTAs on the window too.
 */
export function isRegistrationWindowOpen(tournament, now = new Date()) {
  if (!tournament || tournament.status !== "RegistrationOpen") {
    return false;
  }

  const opensAt = tournament.registrationOpensAt ? new Date(tournament.registrationOpensAt) : null;
  const deadline = tournament.registrationDeadline ? new Date(tournament.registrationDeadline) : null;

  if (opensAt && !Number.isNaN(opensAt.getTime()) && now < opensAt) {
    return false;
  }

  if (deadline && !Number.isNaN(deadline.getTime()) && now > deadline) {
    return false;
  }

  return true;
}

/** §9.2 — `maxParticipants: null` ⇒ unlimited. */
export function isFull(tournament) {
  if (!tournament || tournament.maxParticipants == null) {
    return false;
  }

  return tournament.usedCapacity >= tournament.maxParticipants;
}

/** §10.1 — registration is refused while the admin roster lock is set. */
export function isRosterLocked(tournament) {
  return Boolean(tournament?.rosterLockedAt);
}

/**
 * §9.3 — one active registration per user per tournament. Pending/Approved block
 * re-registering; Rejected/Cancelled do not (§5.1 steps 7–8).
 */
export function findBlockingRegistration(myRegistrations, tournamentId) {
  if (!Array.isArray(myRegistrations)) {
    return null;
  }

  return (
    myRegistrations.find(
      (registration) =>
        String(registration?.tournamentId) === String(tournamentId) &&
        (registration.status === "Pending" || registration.status === "Approved")
    ) ?? null
  );
}

/** Route to the registration form matching the tournament's participation type. */
export function registrationEntryRoute(tournament) {
  if (!tournament) {
    return "/tournaments";
  }

  const path = tournament.participationType === "Team" ? "register-team" : "register";
  return `/tournaments/${encodeURIComponent(tournament.slug)}/${path}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Formatters
// ─────────────────────────────────────────────────────────────────────────────

const CURRENCY_AR_LABELS = { EGP: "ج.م" };

/** `entryFee` is a JSON number always > 0 (there are no free tournaments). */
export function formatMoney(amount, currency = "EGP", language = "ar") {
  const numeric = Number(amount ?? 0);
  const formatted = new Intl.NumberFormat(
    language === "ar" ? "ar-EG-u-nu-latn" : language === "fr" ? "fr-FR" : "en-US",
    { maximumFractionDigits: 2 }
  ).format(numeric);

  if (language === "ar") {
    return `${formatted} ${CURRENCY_AR_LABELS[currency] ?? currency}`;
  }

  return `${formatted} ${currency}`;
}

/** Parses ISO `DateTimeOffset` (accepts `+00:00` + 7 fractional digits). */
export function formatDateTimeOffset(value, language = "ar") {
  if (!value || Number.isNaN(new Date(value).getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat(
    language === "ar" ? "ar-EG-u-nu-latn" : language === "fr" ? "fr-FR" : "en-US",
    { dateStyle: "medium", timeStyle: "short" }
  ).format(new Date(value));
}

/** Countdown parts for the registration deadline (negative ⇒ passed). */
export function getTimeRemaining(target, now = new Date()) {
  const targetTime = new Date(target ?? 0).getTime();
  if (!target || Number.isNaN(targetTime)) {
    return { expired: true, days: 0, hours: 0, minutes: 0 };
  }

  const remaining = targetTime - now.getTime();
  if (remaining <= 0) {
    return { expired: true, days: 0, hours: 0, minutes: 0 };
  }

  return {
    expired: false,
    days: Math.floor(remaining / 86400000),
    hours: Math.floor((remaining % 86400000) / 3600000),
    minutes: Math.floor((remaining % 3600000) / 60000),
  };
}

/** "٣ يوم و٥ ساعة" / "in 3d 5h" / "dans 3j 5h" from `getTimeRemaining` output. */
export function formatCountdownLabel(remaining, language = "ar") {
  if (!remaining || remaining.expired) {
    return "";
  }

  if (language === "ar") {
    const parts = [];
    if (remaining.days > 0) parts.push(`${remaining.days} يوم`);
    if (remaining.hours > 0) parts.push(`${remaining.hours} ساعة`);
    return parts.length > 0 ? parts.join(" و") : "أقل من ساعة";
  }

  if (language === "fr") {
    const parts = [];
    if (remaining.days > 0) parts.push(`${remaining.days} j`);
    if (remaining.hours > 0) parts.push(`${remaining.hours} h`);
    return parts.length > 0 ? `dans ${parts.join(" ")}` : "dans moins d'une heure";
  }

  const parts = [];
  if (remaining.days > 0) parts.push(`${remaining.days}d`);
  if (remaining.hours > 0) parts.push(`${remaining.hours}h`);
  return parts.length > 0 ? `in ${parts.join(" ")}` : "in less than an hour";
}
