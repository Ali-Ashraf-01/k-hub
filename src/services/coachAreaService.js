import { apiGet, apiPatch, apiPost } from "./apiClient.js";

function requireArray(response, endpoint) {
  if (!Array.isArray(response)) {
    throw new Error(`Unexpected response from ${endpoint}.`);
  }
  return response;
}

export async function getCoachMe() {
  const coach = await apiGet("/api/coach/me");
  if (
    !coach ||
    typeof coach.id !== "string" ||
    typeof coach.userId !== "string" ||
    typeof coach.name !== "string" ||
    typeof coach.sportType !== "string" ||
    !Array.isArray(coach.courts)
  ) {
    throw new Error("Unexpected response from /api/coach/me.");
  }
  return {
    ...coach,
    title: coach.title ?? "",
    imageUrl: coach.imageUrl ?? "",
    courts: coach.courts,
  };
}

export async function getCoachTrainees(courtId) {
  const query = new URLSearchParams();
  if (courtId) query.set("courtId", courtId);
  const suffix = query.size ? `?${query.toString()}` : "";
  const endpoint = `/api/coach/trainees${suffix}`;
  return requireArray(await apiGet(endpoint), endpoint);
}

export async function getCoachAttendance({ sessionDate, courtId } = {}) {
  const query = new URLSearchParams();
  if (sessionDate) query.set("sessionDate", sessionDate);
  if (courtId) query.set("courtId", courtId);
  const suffix = query.size ? `?${query.toString()}` : "";
  const endpoint = `/api/coach/attendance${suffix}`;
  return requireArray(await apiGet(endpoint), endpoint).map(
    (record) => mapCoachAttendanceFromApi(record, endpoint)
  );
}

function mapCoachAttendanceFromApi(record, endpoint) {
  if (
    !record ||
    typeof record.id !== "string" ||
    typeof record.participantName !== "string" ||
    !record.participantName.trim()
  ) {
    throw new Error(
      `Unexpected response from ${endpoint}: participantName is missing.`
    );
  }

  return {
    ...record,
    playerName: record.participantName.trim(),
  };
}

export async function recordCoachAttendance(request) {
  return apiPost("/api/coach/attendance", request);
}

export async function updateCoachAttendance(attendanceId, status) {
  const endpoint = `/api/coach/attendance/${encodeURIComponent(attendanceId)}`;
  const updatedRecord = await apiPatch(
    endpoint,
    { status }
  );
  return mapCoachAttendanceFromApi(updatedRecord, endpoint);
}

export async function adjustCoachTraineePoints(userId, { amount, note }) {
  const numericAmount = Number(amount);
  const normalizedNote = String(note ?? "").trim();
  if (!Number.isInteger(numericAmount) || numericAmount === 0 || !normalizedNote) {
    throw new Error("A non-zero integer amount and a note are required.");
  }

  return apiPost(
    `/api/coach/trainees/${encodeURIComponent(userId)}/points`,
    { amount: numericAmount, note: normalizedNote }
  );
}
