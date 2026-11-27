import { ApiError } from "./api.js";
import { apiDelete, apiGet, apiPost, apiPut } from "./apiClient.js";
import { fileToOptimizedFile, validateImageFile } from "../utils/imageUtils.js";

/**
 * Tournaments API service — one function per documented endpoint in
 * `backend-docs/TOURNAMENTS_API_REFERENCE.md` §4. Nothing is invented: every
 * path, body and field name comes from the reference (and `src/types/tournaments.ts`).
 *
 * DTOs are passed through camelCase as returned; list endpoints are guarded
 * with `requireArray` (catalog.js pattern).
 */

function requireArray(response, endpoint) {
  if (!Array.isArray(response)) {
    throw new Error(`Unexpected response from ${endpoint}.`);
  }
  return response;
}

function optionalJsonBody(body) {
  // §4.4: the five payment/participation actions accept an empty JSON body.
  return body && Object.keys(body).length > 0 ? body : {};
}

// ─────────────────────────────────────────────────────────────────────────────
// Public (no token) — §4.1
// ─────────────────────────────────────────────────────────────────────────────

export async function getTournaments(sportType) {
  const query = new URLSearchParams();
  if (sportType) {
    query.set("sportType", sportType);
  }
  const suffix = query.size > 0 ? `?${query.toString()}` : "";
  return requireArray(await apiGet(`/api/tournaments${suffix}`), "/api/tournaments");
}

export async function getTournamentBySlug(slug) {
  return apiGet(`/api/tournaments/${encodeURIComponent(slug)}`);
}

export async function getTournamentParticipants(slug) {
  return requireArray(
    await apiGet(`/api/tournaments/${encodeURIComponent(slug)}/participants`),
    "/api/tournaments/{slug}/participants"
  );
}

export async function getTournamentTeams(tournamentId) {
  return requireArray(
    await apiGet(`/api/tournament-teams/${encodeURIComponent(tournamentId)}`),
    "/api/tournament-teams/{tournamentId}"
  );
}

export async function getPublicBracket(slug) {
  return apiGet(`/api/public/tournaments/${encodeURIComponent(slug)}/bracket`);
}

export async function getPublicLeaderboard(slug) {
  return apiGet(`/api/public/tournaments/${encodeURIComponent(slug)}/leaderboard`);
}

export async function getPublicDashboard(slug) {
  return apiGet(`/api/public/tournaments/${encodeURIComponent(slug)}/dashboard`);
}

export async function getPublicGroups(slug) {
  return apiGet(`/api/public/tournaments/${encodeURIComponent(slug)}/groups`);
}

export async function getPublicFixtures(slug) {
  return requireArray(
    await apiGet(`/api/public/tournaments/${encodeURIComponent(slug)}/fixtures`),
    "/api/public/tournaments/{slug}/fixtures"
  );
}

export async function getPublicFeed(slug, { sinceSequence = 0, take = 50 } = {}) {
  const query = new URLSearchParams({
    sinceSequence: String(sinceSequence),
    take: String(take),
  });
  return apiGet(
    `/api/public/tournaments/${encodeURIComponent(slug)}/feed?${query.toString()}`
  );
}

export async function getPlayerTournamentProfile(userId) {
  return apiGet(`/api/public/players/${encodeURIComponent(userId)}/tournament-profile`);
}

export async function getAllTimeRankings(take = 50) {
  return apiGet(`/api/public/rankings/all-time?take=${Number(take)}`);
}

export async function getMonthlyRankings(month, take = 50) {
  return apiGet(
    `/api/public/rankings/monthly/${encodeURIComponent(month)}?take=${Number(take)}`
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// User — §4.3
// ─────────────────────────────────────────────────────────────────────────────

export async function getMyRegistrations() {
  return requireArray(await apiGet("/api/tournament-registrations/mine"), "/api/tournament-registrations/mine");
}

export async function cancelMyRegistration(registrationId) {
  return apiPost(`/api/tournament-registrations/${encodeURIComponent(registrationId)}/cancel`);
}

export async function getMyTeam(tournamentId) {
  return apiGet(`/api/tournament-teams/${encodeURIComponent(tournamentId)}/mine`);
}

export async function registerIndividual(formData) {
  return apiPost("/api/tournament-registrations", formData);
}

export async function registerTeam(tournamentId, formData) {
  return apiPost(`/api/tournament-teams/${encodeURIComponent(tournamentId)}`, formData);
}

/**
 * Individual registration multipart (§4.3). Field names match the reference
 * exactly. The account display name is snapshotted server-side, so there is no
 * `ParticipantName` field. Every tournament is paid; the public-profile notice
 * is always acknowledged explicitly.
 */
export async function buildIndividualRegistrationForm({
  tournamentId,
  phone,
  paymentMethod,
  transactionReference,
  paymentProofImage,
  acknowledgedPublicProfile,
}) {
  const proof = await prepareImage(paymentProofImage, "صورة إثبات الدفع", true);

  const formData = new FormData();
  formData.append("TournamentId", String(tournamentId));
  formData.append("PaymentMethod", String(paymentMethod));
  formData.append("TransactionReference", String(transactionReference).trim());
  if (String(phone ?? "").trim()) {
    formData.append("Phone", String(phone).trim());
  }
  formData.append("PaymentProofImage", proof, proof.name);
  formData.append(
    "AcknowledgedPublicProfile",
    acknowledgedPublicProfile ? "true" : "false"
  );
  return formData;
}

/**
 * Team registration multipart (§4.3). Members use indexed keys:
 * `Members[0].FullName`, `Members[0].Phone`, `Members[0].Photo`. The route
 * parameter carries the tournament id (`form.TournamentId` is ignored).
 */
export async function buildTeamRegistrationForm({
  tournamentId,
  teamName,
  teamPhoto,
  members,
  contactPhone,
  paymentMethod,
  transactionReference,
  paymentProofImage,
  acknowledgedPublicProfile,
}) {
  const preparedTeamPhoto = await prepareImage(teamPhoto, "صورة الفريق", true);
  const proof = await prepareImage(paymentProofImage, "صورة إثبات الدفع", true);

  const formData = new FormData();
  formData.append("TeamName", String(teamName).trim());
  formData.append("TeamPhoto", preparedTeamPhoto, preparedTeamPhoto.name);
  formData.append("PaymentMethod", String(paymentMethod));
  formData.append("TransactionReference", String(transactionReference).trim());
  if (String(contactPhone ?? "").trim()) {
    formData.append("ContactPhone", String(contactPhone).trim());
  }

  const memberList = Array.isArray(members) ? members : [];
  for (const [index, member] of memberList.entries()) {
    formData.append(`Members[${index}].FullName`, String(member.fullName).trim());
    if (String(member.phone ?? "").trim()) {
      formData.append(`Members[${index}].Phone`, String(member.phone).trim());
    }
    if (member.userId) {
      formData.append(`Members[${index}].UserId`, String(member.userId));
    }
    if (member.photo) {
      const memberPhoto = await prepareImage(member.photo, "صورة العضو", false);
      formData.append(`Members[${index}].Photo`, memberPhoto, memberPhoto.name);
    }
  }

  formData.append("PaymentProofImage", proof, proof.name);
  formData.append(
    "AcknowledgedPublicProfile",
    acknowledgedPublicProfile ? "true" : "false"
  );
  return formData;
}

async function prepareImage(file, label, required) {
  if (!file) {
    if (required) {
      throw new Error(`${label} مطلوبة.`);
    }
    return null;
  }

  const validationError = validateImageFile(file, label);
  if (validationError) {
    throw new Error(validationError);
  }

  // Same optimization pipeline as the training registration (keeps uploads
  // readable and under the server's 5 MB per-file limit).
  const optimized = await fileToOptimizedFile(file);
  const optimizedError = validateImageFile(optimized, label);
  if (optimizedError) {
    throw new Error(optimizedError);
  }

  return optimized;
}

/** `profile_incomplete` gate from individual registration / manual roster add. */
export function isProfileIncompleteError(error) {
  const payload = error?.payload;
  return (
    payload?.code === "profile_incomplete" ||
    payload?.error?.code === "profile_incomplete" ||
    error?.code === "profile_incomplete"
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Admin — §4.4 (⚡ dangerous-operations endpoints are plain calls; the API
// enforces the policy and auditing.)
// ─────────────────────────────────────────────────────────────────────────────

export async function getAdminTournaments(status) {
  const query = new URLSearchParams();
  if (status) {
    query.set("status", status);
  }
  const suffix = query.size > 0 ? `?${query.toString()}` : "";
  return requireArray(await apiGet(`/api/tournaments/admin${suffix}`), "/api/tournaments/admin");
}

/** There is no admin GET-by-id endpoint; the admin catalog is the source. */
export async function getAdminTournament(id) {
  const items = await getAdminTournaments();
  return items.find((item) => String(item.id) === String(id)) ?? null;
}

export async function createTournament(body) {
  return apiPost("/api/tournaments", body);
}

export async function updateTournament(id, body) {
  return apiPut(`/api/tournaments/${encodeURIComponent(id)}`, body);
}

export async function publishTournament(id) {
  return apiPost(`/api/tournaments/${encodeURIComponent(id)}/publish`);
}

export async function closeTournament(id) {
  return apiPost(`/api/tournaments/${encodeURIComponent(id)}/close`);
}

export async function reopenTournament(id, newDeadline) {
  const body = newDeadline ? { newDeadline } : optionalJsonBody(null);
  return apiPost(`/api/tournaments/${encodeURIComponent(id)}/reopen`, body);
}

export async function cancelTournament(id, reason) {
  const body = reason ? { reason } : optionalJsonBody(null);
  return apiPost(`/api/tournaments/${encodeURIComponent(id)}/cancel`, body);
}

export async function getAdminRegistrations(id, { status, paymentStatus } = {}) {
  const query = new URLSearchParams();
  if (status) query.set("status", status);
  if (paymentStatus) query.set("paymentStatus", paymentStatus);
  const suffix = query.size > 0 ? `?${query.toString()}` : "";
  return requireArray(
    await apiGet(`/api/tournaments/${encodeURIComponent(id)}/registrations${suffix}`),
    "/api/tournaments/{id}/registrations"
  );
}

export async function getTournamentAudit(id) {
  return requireArray(
    await apiGet(`/api/tournaments/${encodeURIComponent(id)}/audit`),
    "/api/tournaments/{id}/audit"
  );
}

export async function verifyPayment(registrationId, paymentNote) {
  return apiPost(
    `/api/tournament-registrations/${encodeURIComponent(registrationId)}/payment/verify`,
    optionalJsonBody(paymentNote ? { paymentNote } : null)
  );
}

export async function rejectPayment(registrationId, reviewNote) {
  return apiPost(
    `/api/tournament-registrations/${encodeURIComponent(registrationId)}/payment/reject`,
    optionalJsonBody(reviewNote ? { reviewNote } : null)
  );
}

export async function approveRegistration(registrationId, { paymentNote, reviewNote } = {}) {
  return apiPost(
    `/api/tournament-registrations/${encodeURIComponent(registrationId)}/approve`,
    optionalJsonBody({ paymentNote, reviewNote })
  );
}

export async function withdrawRegistration(
  registrationId,
  { reviewNote, reversePoints = true } = {}
) {
  return apiPost(
    `/api/tournament-registrations/${encodeURIComponent(registrationId)}/withdraw`,
    {
      reviewNote: String(reviewNote ?? "").trim(),
      reversePoints: Boolean(reversePoints),
    }
  );
}

export async function disqualifyRegistration(
  registrationId,
  { reviewNote, reversePoints = true } = {}
) {
  return apiPost(
    `/api/tournament-registrations/${encodeURIComponent(registrationId)}/disqualify`,
    {
      reviewNote: String(reviewNote ?? "").trim(),
      reversePoints: Boolean(reversePoints),
    }
  );
}

export async function lockTournamentRoster(id, note) {
  return apiPost(
    `/api/tournaments/${encodeURIComponent(id)}/roster/lock`,
    optionalJsonBody(note ? { note } : null)
  );
}

export async function unlockTournamentRoster(id, reason) {
  return apiPost(`/api/tournaments/${encodeURIComponent(id)}/roster/unlock`, {
    reason: String(reason ?? "").trim(),
  });
}

export async function addTournamentParticipant(id, { participantUserId, reason }) {
  return apiPost(`/api/tournaments/${encodeURIComponent(id)}/roster/add`, {
    participantUserId,
    reason: String(reason ?? "").trim(),
  });
}

export async function performDraw(id) {
  return apiPost(`/api/tournaments/${encodeURIComponent(id)}/draw`);
}

export async function redraw(id, reason) {
  return apiPost(`/api/tournaments/${encodeURIComponent(id)}/draw/redraw`, { reason });
}

export async function getAdminBracket(id) {
  return apiGet(`/api/tournaments/${encodeURIComponent(id)}/bracket`);
}

export async function getAdminGroups(id) {
  return apiGet(`/api/tournaments/${encodeURIComponent(id)}/groups`);
}

export async function getAdminQualifierPreview(id) {
  return apiGet(`/api/tournaments/${encodeURIComponent(id)}/qualifiers/preview`);
}

export async function confirmQualifiers(id, body) {
  return apiPost(
    `/api/tournaments/${encodeURIComponent(id)}/qualifiers/confirm`,
    body
  );
}

export async function confirmFinalStandings(id, reason) {
  return apiPost(
    `/api/tournaments/${encodeURIComponent(id)}/final-standings/confirm`,
    optionalJsonBody(reason ? { reason } : null)
  );
}

export async function updateMatchSchedule(matchId, body) {
  return apiPut(
    `/api/tournament-matches/${encodeURIComponent(matchId)}/schedule`,
    body
  );
}

export async function updateMatchPeriods(matchId, periods) {
  return apiPut(
    `/api/tournament-matches/${encodeURIComponent(matchId)}/periods`,
    { periods }
  );
}

export async function getAdminFeed(id) {
  return requireArray(
    await apiGet(`/api/tournaments/${encodeURIComponent(id)}/feed`),
    "/api/tournaments/{id}/feed"
  );
}

export async function postFeedEntry(id, body) {
  return apiPost(`/api/tournaments/${encodeURIComponent(id)}/feed`, body);
}

export async function editFeedEntry(entryId, body) {
  return apiPut(
    `/api/tournaments/feed/${encodeURIComponent(entryId)}`,
    body
  );
}

export async function deleteFeedEntry(entryId, reason) {
  return apiDelete(
    `/api/tournaments/feed/${encodeURIComponent(entryId)}`,
    { reason }
  );
}

export async function recordMatchResult(matchId, body) {
  return apiPost(`/api/tournament-matches/${encodeURIComponent(matchId)}/result`, body);
}

export async function getAdminLeaderboard(id) {
  return apiGet(`/api/tournaments/${encodeURIComponent(id)}/leaderboard`);
}

export async function getPointsLedger(id) {
  return requireArray(
    await apiGet(`/api/tournaments/${encodeURIComponent(id)}/points`),
    "/api/tournaments/{id}/points"
  );
}

export async function adjustPoints(id, { registrationId, teamId, amount, note }) {
  return apiPost(`/api/tournaments/${encodeURIComponent(id)}/points/adjust`, {
    registrationId: registrationId ?? null,
    teamId: teamId ?? null,
    amount: Number(amount),
    note: note ? String(note).trim() : null,
  });
}

export async function reversePointsEntry(id, entryId, reason) {
  return apiPost(
    `/api/tournaments/${encodeURIComponent(id)}/points/${encodeURIComponent(entryId)}/reverse`,
    { reason }
  );
}

export async function updatePointsConfig(id, body) {
  return apiPut(`/api/tournaments/${encodeURIComponent(id)}/points/config`, body);
}

// ─────────────────────────────────────────────────────────────────────────────
// Error presentation — §2 error contract
// ─────────────────────────────────────────────────────────────────────────────

const PREFIX_MESSAGES = [
  ["Not enough eligible participants", "عدد المشاركين المؤهلين غير كافٍ لإجراء القرعة."],
  ["Registration deadline must be", "موعد إغلاق التسجيل غير صالح؛ راجع التواريخ."],
  ["A team must have between", "عدد أعضاء الفريق خارج الحدود المسموحة."],
  ["The qualification settings do not fit", "إعدادات المجموعات والتأهل لا تناسب عدد المشاركين الحالي؛ راجع إعدادات المجموعات."],
  ["Only RoundRobin leagues confirm final standings", "اعتماد الترتيب النهائي متاح لدوري المجموعة الواحدة فقط."],
];

const ERROR_MESSAGES = {
  "Tournament was not found.": "البطولة غير متاحة.",
  "Registration is not open for this tournament.": "التسجيل غير متاح حاليًا لهذه البطولة.",
  "Registration has not opened yet for this tournament.": "لم يفتح التسجيل بعد لهذه البطولة.",
  "The registration deadline has passed for this tournament.": "انتهى موعد التسجيل لهذه البطولة.",
  "This tournament accepts team registrations only.": "هذه البطولة تقبل تسجيل الفرق فقط.",
  "This tournament accepts individual registrations only.": "هذه البطولة تقبل تسجيل الأفراد فقط.",
  "You already have an active registration for this tournament.": "أنت مسجل بالفعل في هذه البطولة.",
  "The tournament capacity is full.": "اكتملت السعة لهذه البطولة.",
  "A team with this name already exists in this tournament.": "يوجد فريق بهذا الاسم بالفعل في هذه البطولة.",
  "You already manage a team in this tournament.": "لديك فريق بالفعل في هذه البطولة.",
  "Tournament registration supports InstaPay or Vodafone Cash only.": "التسجيل يدعم إنستاباي أو فودافون كاش فقط.",
  "This payment transaction reference has already been used.": "مرجع عملية الدفع مستخدم بالفعل.",
  "Payment transaction reference is required.": "مرجع عملية الدفع مطلوب.",
  "Payment proof image is required.": "صورة إثبات الدفع مطلوبة.",
  "A payment method is required.": "طريقة الدفع مطلوبة.",
  "A valid participant name is required.": "اسم المشارك مطلوب.",
  "A valid team name is required.": "اسم الفريق مطلوب.",
  "Team name cannot exceed 150 characters.": "اسم الفريق لا يمكن أن يتجاوز 150 حرفًا.",
  "A member name is duplicated in the team.": "يوجد اسم مكرر داخل الفريق.",
  "A member account is duplicated in the team.": "يوجد حساب مكرر داخل الفريق.",
  "Registration was not found.": "التسجيل غير موجود.",
  "Only pending registrations can be cancelled.": "يمكن إلغاء التسجيلات قيد الانتظار فقط.",
  "The payment proof is not awaiting verification.": "إثبات الدفع ليس في انتظار المراجعة؛ حدّث القائمة.",
  "The tournament is cancelled.": "البطولة ملغاة.",
  "The payment amount or currency does not match the tournament.": "قيمة الدفع أو العملة لا تطابق البطولة.",
  "The payment proof image is missing.": "صورة إثبات الدفع مفقودة؛ اطلب إعادة الرفع.",
  "Only pending registrations can be approved.": "يمكن قبول التسجيلات قيد الانتظار فقط.",
  "Only approved registrations can be withdrawn.": "يمكن سحب التسجيلات المقبولة فقط.",
  "Only active participants can be disqualified.": "يمكن استبعاد المشاركين النشطين فقط.",
  "The tournament already ended; withdrawal is no longer possible.": "انتهت البطولة؛ لم يعد السحب ممكنًا.",
  "The tournament already ended; disqualification is no longer possible.": "انتهت البطولة؛ لم يعد الاستبعاد ممكنًا.",
  "The tournament already ended.": "انتهت البطولة.",
  "A reason is required to remove a participant.": "السبب مطلوب لسحب أو استبعاد المشارك.",
  "A reason is required to unlock the roster.": "السبب مطلوب لفتح قائمة المشاركين.",
  "A reason is required to add a participant.": "السبب مطلوب لإضافة مشارك يدويًا.",
  "The roster can only be unlocked before the draw has been performed.": "يمكن فتح قائمة المشاركين قبل إجراء القرعة فقط.",
  "Participants can only be added manually to individual tournaments.": "الإضافة اليدوية متاحة لبطولات الأفراد فقط.",
  "Participants can no longer be added after the draw has been performed.": "لا يمكن إضافة مشاركين بعد إجراء القرعة.",
  "This participant already has an active registration in this tournament.": "هذا المشارك مسجل بالفعل في البطولة.",
  "The participant account needs a display name and a profile photo before being added.": "يجب أن يملك حساب المشارك اسمًا وصورة شخصية قبل إضافته.",
  "User was not found.": "المستخدم غير موجود.",
  "The new registration deadline must be in the future.": "موعد إغلاق التسجيل الجديد يجب أن يكون في المستقبل.",
  "Tournament details can no longer be edited in the current status.": "لا يمكن تعديل بيانات البطولة في الحالة الحالية.",
  "Maximum participants can only be increased while registration is open.": "يمكن زيادة السعة فقط أثناء فتح التسجيل.",
  "Only draft tournaments can be published.": "يمكن نشر مسودات البطولات فقط.",
  "Only tournaments with open registration can be closed.": "يمكن إغلاق البطولات ذات التسجيل المفتوح فقط.",
  "Only closed tournaments can be reopened before the draw.": "يمكن إعادة فتح البطولات المغلقة قبل القرعة فقط.",
  "A re-draw is only possible while the tournament is ongoing.": "إعادة القرعة متاحة فقط أثناء سير البطولة.",
  "The tournament is already in a terminal state.": "البطولة في حالة نهائية بالفعل.",
  "Registration deadline must be in the future before publishing.": "موعد إغلاق التسجيل يجب أن يكون في المستقبل قبل النشر.",
  "Registration deadline must be in the future.": "موعد إغلاق التسجيل يجب أن يكون في المستقبل.",
  "Registration deadline must be after the opening time.": "موعد الإغلاق يجب أن يكون بعد موعد الفتح.",
  "Start date cannot be before the registration deadline.": "تاريخ البدء لا يمكن أن يكون قبل موعد إغلاق التسجيل.",
  "No draw has been performed for this tournament yet.": "لم يتم إجراء القرعة لهذه البطولة بعد.",
  "No active draw exists to replace.": "لا توجد قرعة نشطة لاستبدالها.",
  "The draw can only be performed while registration is closed.": "إجراء القرعة متاح فقط بعد إغلاق التسجيل.",
  "The draw can no longer be replaced because match results already exist. Cancel the tournament instead.": "لا يمكن إعادة القرعة بعد تسجيل نتائج؛ ألغِ البطولة بدلًا من ذلك.",
  "Cannot correct: downstream matches already completed. Cancel the tournament and re-draw if needed.": "لا يمكن التعديل: مباريات لاحقة اكتملت بالفعل.",
  "Results can only be recorded while the tournament is ongoing.": "تسجيل النتائج متاح فقط أثناء سير البطولة.",
  "This match was cancelled by a re-draw.": "أُلغيت هذه المباراة بإعادة القرعة.",
  "This match belongs to a superseded draw version.": "هذه المباراة من نسخة قرعة مستبدلة.",
  "The match is still waiting for its participants.": "المباراة لا تزال بانتظار لاعبيها.",
  "Both participants are out of the tournament; the match cannot be resolved.": "كلا المشاركين خارج البطولة؛ لا يمكن حسم المباراة.",
  "The scores are tied; name the winner.": "النتيجة متعادلة؛ حدد الفائز.",
  "The named winner must be one of the match participants.": "الفائز المحدد يجب أن يكون أحد طرفي المباراة.",
  "The named winner does not match the scores.": "الفائز المحدد لا يطابق النتيجة.",
  "Both scores are required.": "يجب إدخال النتيجتين.",
  "Scores cannot be negative.": "لا يمكن أن تكون النتيجة سالبة.",
  "Scores cannot be recorded for a walkover.": "لا يمكن تسجيل نتيجة لمباراة انتصار بالانصراف.",
  "The winner of a walkover cannot be changed.": "لا يمكن تغيير فائز الانتصار بالانصراف.",
  "The winner of a walkover is the participant who did not withdraw.": "فائز الانتصار بالانصراف هو الطرف الذي لم ينسحب.",
  "The points configuration is frozen once the draw has been performed.": "تم تجميد إعدادات النقاط بعد إجراء القرعة.",
  "Provide exactly one of registrationId or teamId.": "حدد مستلمًا واحدًا فقط (تسجيل أو فريق).",
  "An adjustment amount other than zero is required.": "قيمة تعديل النقاط لا يمكن أن تكون صفرًا.",
  "Point amounts cannot be negative.": "لا يمكن أن تكون قيم النقاط سالبة.",
  "This entry has already been reversed.": "تم عكس هذا القيد بالفعل.",
  "This entry is already a reversal.": "هذا القيد هو عكس بالفعل.",
  "A reason is required to re-draw the tournament.": "السبب مطلوب لإعادة القرعة.",
  "A reason is required to reverse points.": "السبب مطلوب لعكس قيد النقاط.",
  "Team was not found.": "الفريق غير موجود.",
  "The roster is locked by the administrator.": "قائمة المشاركين مقفلة من قبل الإدارة.",
  "Entry fee must be greater than zero.": "قيمة الاشتراك يجب أن تكون أكبر من صفر.",
  "A currency is required.": "العملة مطلوبة.",
  "The knockout stage already exists; qualifiers can no longer be changed.": "بدأ دور خروج المغلوب؛ لم يعد ممكنًا تغيير المتأهلين.",
  "The knockout stage already has results; qualifiers can no longer be changed.": "توجد نتائج في دور خروج المغلوب؛ لم يعد ممكنًا تغيير المتأهلين.",
  "A reason is required for every qualifier that deviates from the suggestion.": "يلزم سبب لكل متأهل يختلف عن الاقتراح.",
  "Only RoundRobin leagues confirm final standings through this action.": "اعتماد الترتيب النهائي متاح لدوري المجموعة الواحدة فقط.",
  "A reason is required to delete a feed entry.": "يلزم سبب لحذف منشور المجريات.",
  "The entry text is required.": "نص المنشور مطلوب.",
  "The entry text cannot exceed 1000 characters.": "نص المنشور لا يتجاوز 1000 حرف.",
  "The entry text must be in Arabic.": "يجب أن يكون نص المنشور بالعربية.",
  "Only MatchStarted, PeriodResult, Note and Announcement entries can be posted manually.": "يمكن نشر أنواع بدء المباراة ونتيجة الشوط والملاحظة والإعلان فقط.",
  "A linked PeriodResult entry must carry a positive period number.": "منشور نتيجة الشوط يحتاج رقم شوط صحيحًا.",
  "A linked PeriodResult entry must carry both period scores.": "منشور نتيجة الشوط يحتاج نتيجتي الشوط معًا.",
  "A deleted feed entry cannot be edited.": "لا يمكن تعديل منشور محذوف.",
  "Only active admins can post feed entries.": "نشر المجريات متاح للمديرين النشطين فقط.",
  "Only active admins can edit feed entries.": "تعديل المجريات متاح للمديرين النشطين فقط.",
  "Only active admins can delete feed entries.": "حذف المجريات متاح للمديرين النشطين فقط.",
  "The feed entry was not found in this tournament.": "لم يُعثر على منشور المجريات في هذه البطولة.",
  "The match is decided; its status can no longer be changed.": "المباراة محسومة؛ لا يمكن تغيير حالتها.",
  "The status can only be set to pending, ready or cancelled here; results and walkovers go through the result endpoint.": "من هنا يمكن ضبط الحالة إلى بانتظار اللاعبين أو جاهزة أو ملغاة فقط؛ النتائج والانصراف عبر إدخال النتيجة.",
  "A match can have at most 20 periods.": "الحد الأقصى 20 شوطًا للمباراة.",
  "The group configuration is frozen once the draw has been performed.": "إعدادات المجموعات مقفلة بعد إجراء القرعة.",
  "Points entry was not found in this tournament.": "لم يُعثر على قيد النقاط في هذه البطولة.",
  "Registration was not found in this tournament.": "لم يُعثر على التسجيل في هذه البطولة.",
  "Team was not found in this tournament.": "لم يُعثر على الفريق في هذه البطولة.",
  "The team has no registration in this tournament.": "لا يوجد تسجيل لهذا الفريق في البطولة.",
  "Forfeit winner and loser scores must be provided together.": "يجب إدخال نتيجتي الانصراف معًا.",
  "Forfeit scores cannot be negative.": "نتائج الانصراف لا يمكن أن تكون سالبة.",
  "The forfeit winner score cannot be lower than the forfeit loser score.": "نتيجة الفائز بالانصراف لا تقل عن نتيجة المنسحب.",
  "Tie-breaker rules are invalid; provide rule names separated by commas.": "قواعد كسر التعادل غير صحيحة؛ اكتب أسماء القواعد مفصولة بفواصل.",
};

/**
 * Maps an `ApiError` (or any thrown error) to Arabic UI copy:
 * - `ValidationProblemDetails.errors` (Shape B) → first message per field, joined.
 * - The §2 409/400 catalogue → translated text (exact + prefix matches).
 * - 403 (empty body) → "not allowed"; everything else falls back to the raw message.
 */
export function describeTournamentError(error, fallback = "تعذر تنفيذ العملية.") {
  if (!(error instanceof Error)) {
    return fallback;
  }

  const payload = error.payload;
  if (payload && typeof payload === "object" && payload.errors && typeof payload.errors === "object") {
    const fieldMessages = [];
    for (const key of Object.keys(payload.errors)) {
      const messages = payload.errors[key];
      if (Array.isArray(messages) && messages.length > 0) {
        fieldMessages.push(messages[0]);
      }
    }
    if (fieldMessages.length > 0) {
      return fieldMessages
        .map((message) => translateMessage(message))
        .join(" ");
    }
  }

  if (error instanceof ApiError && error.status === 403) {
    return "غير مسموح لك بتنفيذ هذا الإجراء.";
  }

  const translated = translateMessage(error.message);
  if (translated) {
    return translated;
  }

  return error.message || fallback;
}

function translateMessage(message) {
  if (!message) {
    return null;
  }

  if (ERROR_MESSAGES[message]) {
    return ERROR_MESSAGES[message];
  }

  const prefixMatch = PREFIX_MESSAGES.find(([prefix]) => message.startsWith(prefix));
  return prefixMatch ? prefixMatch[1] : null;
}
