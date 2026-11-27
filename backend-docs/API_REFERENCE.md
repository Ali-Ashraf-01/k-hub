# K-HUB API Reference

**Version audited:** 2026-11-02 · runtime build of the current working tree (KHub.Api, .NET 8)
**Sources of truth:** source code (controllers, models, services) **plus** runtime verification against a live, disposable instance (fresh SQL Server database `KHubApiAuditDocs`, seeded demo content in Development). Nothing below is asserted without a code-level or runtime-level confirmation.

> **JSON kernels of the API**
> - All JSON is `camelCase` (System.Text.Json). Enums serialize as **strings** (`"Pending"`, `"InstaPay"`, `"Present"`, …) and accept string input on the wire (undefined names are validated by handlers; invalid enum JSON values bind as errors).
> - `null` properties are **omitted** from responses (`JsonIgnoreCondition.WhenWritingNull`).
> - `date` fields serialize as `YYYY-MM-dd` (`DateOnly`), `time` fields as `HH:mm:ss` (`TimeOnly`), timestamps as ISO-8601 DateTimeOffset UTC (`yyyy-MM-ddTHH:mm:ss.ffffff+00:00`).
> - **`TimeOnly` input must be sent as `HH:mm:ss`** (e.g. `"15:30:00"`); `HH:mm` is *rejected* with a 400 `ProblemDetails` binding error. This applies to `assignedTime`, `sessionTime`.
> - Error payloads: handlers return `{"error": "…"}` (single string) or `{}` (empty body, e.g. `403 Forbid()`). `GlobalExceptionHandler` returns RFC-9110 `ProblemDetails` (`title`, `status`, `detail`, `instance`, `traceId`) for 500s and for Model-binding failures the framework produces `{"type":…,"title":"One or more validation errors occurred.","status":400,"errors":{field:[…]},"traceId":…}`.
> - Concurrency: EF `DbUpdateConcurrencyException` → `409` `{"error":"The data was modified by another request. Please reload and try again.","traceId":…}`.
> - Attendance races: **no `409` for normal parallel writes** — both writers return `200` and converge on a single row (last write wins; the loser re-applies its values on the winner's row, admin *and* coach endpoints). Overwrites are reported in the response: `overwrote`, `previousStatus`, `previousRecordedByUserId`, `previousRecordedByUserName`, `previousUpdatedAt` (row as it was before this write) and the durable `firstRecordedByUserId` (original recorder, never changes on overwrite). `recordedByUserId` is always the **last updater**; `coachId` is the **last writer's** coach id (admin writes set it to the registration's assigned coach). A rare unrecoverable race (loser cannot reconcile the row with its session key) still returns `409` `{"error":"Attendance for this session has already been recorded by another request. Reload the attendance data and try again.","traceId":…}`.
> - Authentication: JWT Bearer (`Authorization: Bearer {accessToken}`), issuer `KHub.Api`, audience `KHub.Client`, expiry from `Jwt:ExpirationInMinutes` (default 120 min). `role` claim is the primary role (`Admin` > `Coach` > `User`); roles are flags and a user can be `Coach` + `User` simultaneously. Coach access is **not** role-claim based — the `Coach` policy checks a live database record (active coach linked to the caller), so stale tokens are still enforced after unlink/deactivation.
> - Rate limiting (on top of a global 180 req/60 s limit keyed by user or client IP): `Auth` policy on auth endpoints (sliding window, default 10/min per IP), `Uploads` policy on upload endpoints (token bucket, default burst 8 / refill 4 per 60 s). Rejections: `429` with `Retry-After` header and `{"title":"Too many requests","status":429,"detail":"…","retryAfterSeconds":N}`.
> - Image URLs returned by the API are relative paths under `/uploads/…`; serve them from the API origin. Static files are cached 7 days.
> - ALL list endpoints return complete arrays — **no pagination exists anywhere**.
> - SignalR: `GET/WS /hubs/notifications` (`NotificationHub`), auth via `access_token` query string. Client method `NotificationReceived`.

---

## 1. Authentication — `api/auth` (public, rate-limited `Auth`)

### 1.1 `POST /api/auth/register` — create an account
- **Auth:** none (anonymous). Rate limit: 10/min/IP.
- **Body** (`application/json`):
  | Field | Type | Required | Validation |
  |---|---|---|---|
  | `fullName` | string | ✔ | trimmed length ≥ 2 |
  | `email` | string | ✔ | valid e-mail; stored lowercase & trimmed |
  | `password` | string | ✔ | ≥ 8 chars |
  | `phoneNumber` | string | ✔ | trimmed length ≥ 8 |
- **Validation/business rules:** duplicate email → `400 {"error":"An account with this email already exists."}`. New users get role `User`, `IsActive = true`, 0 points.
- **Responses:** `200` [`AuthResponse`](#authresponse) · `400` validation error (also frameworkProblemDetails if body malformed).
- **Example 200:**
```json
{
  "userId": "307c8f3c-167a-4bc7-a1dd-1c64218f066a",
  "fullName": "Audit Trainee",
  "email": "trainee1793582687225@example.com",
  "phoneNumber": "01098765432",
  "role": "User",
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.…",
  "expiresAt": "2026-11-02T03:24:48.3069345+00:00",
  "roles": ["User"]
}
```

### 1.2 `POST /api/auth/login` — obtain a JWT
- **Auth:** none. Rate limit: 10/min/IP.
- **Body**: `email` (string, required), `password` (string, required).
- **Rules:** missing either → `400 {"error":"Email and password are required."}`; unknown email, wrong password, or **inactive user** → `401` with `{"error":"Invalid email or password."}`. Note: **returns 401 (not 400)** on credential mismatch.
- **Responses:** `200` [`AuthResponse`](#authresponse) · `400` · `401`.
- Response shape is identical to register; `roles: ["Admin"]`, `["Coach","User"]`, `["User"]` depending on flags (verified: after coach linking, a re-login returns `role:"Coach"`, `roles:["Coach","User"]`).

Not implemented (do not build against): refresh tokens, logout/revocation, `GET /api/auth/me`, password reset, role management.

---

## 2. Current user's profile — `api/profiles` (all require JWT)

JWT identity claims used: `ClaimTypes.NameIdentifier` (user id). The `Coach` policy (see §6) is DB-backed.

### 2.1 `GET /api/profiles/me` — own profile
- **Auth:** any authenticated user. **Responses:** `200` [`UserProfileDto`](#userprofiledto) · `404` (empty body) if the account no longer exists.

### 2.2 `GET /api/profiles/{userId}` — single profile (self or Admin)
- **Auth:** JWT. Rules: `userId != caller` **and** not Admin → `403` **empty body**; unknown id → `404` empty body.
- **Responses:** `200` [`UserProfileDto`](#userprofiledto) · `403` · `404`.

### 2.3 `GET /api/profiles` — all active users
- **Auth:** JWT **+ Admin role** (`[Authorize(Roles = "Admin")]`); Coach gets `403` (verified).
- **Responses:** `200` array of [`UserProfileDto`](#userprofiledto), sorted by `fullName`.

### 2.4 `PUT /api/profiles/{userId}` — update profile (multipart)
- **Auth:** self or Admin (otherwise `403` empty body). Rate limit: `Uploads`. `multipart/form-data`, request limits: `MultipartBodyLengthLimit = 7 MB`, `RequestSizeLimit = 7 MB` (overflow → 400 binding error).
- **Form fields** (`UpdateUserProfileForm`):
  | Field | Type | Required | Validation (service) |
  |---|---|---|---|
  | `Name` | string | ✔ | trimmed length ≥ 2 → else `400 {"error":"A valid name is required."}` |
  | `Phone` | string | – | trimmed |
  | `Age` | int | – | 5–100 → else `400 {"error":"Age must be between 5 and 100."}` |
  | `PreferredSport` | string | – | trimmed |
  | `ProfileImage` | file | – | see [uploads rules](#7-uploads--apiuploads-admin-only) |
- The saved image URL replaces `profileImage` only when provided; on downgrade cases where storage save succeeds but profile update fails, the uploaded file is deleted again.
- **Responses:** `200` [`UserProfileDto`](#userprofiledto) (updated) · `400` · `403` · `404`.
- **Example 200:**
```json
{
  "userId": "307c8f3c-167a-4bc7-a1dd-1c64218f066a",
  "name": "Audit Trainee Renamed",
  "email": "trainee1793582687225@example.com",
  "phone": "01098765433",
  "age": 27,
  "profileImage": "/uploads/profiles/3bd2d906c34c4c378af6a81c2ca8436f.png",
  "preferredSport": "Tennis",
  "role": "Coach",
  "points": 3,
  "pointsHistory": [
    { "id": "c5cda20a-8429-4118-bce6-6f69ec8f7f9c", "amount": -2, "balanceAfter": 3, "note": "penalty",
      "adminId": "8965319c-8987-4482-b721-0fa08d1c4622", "adminName": "K-HUB Admin",
      "createdAt": "2026-11-02T01:29:21.8465186+00:00" }
  ],
  "createdAt": "2026-11-02T01:24:48.2956589+00:00",
  "updatedAt": "2026-11-02T01:27:16.5328719+00:00"
}
```

### 2.5 `POST /api/profiles/{userId}/points` — adjust points (Admin)
- **Auth:** JWT **+ Admin role** (`CurrentUserId` becomes the acting actor).
- **Body (`AdjustPointsRequest`):** `amount` (int, required non-zero; e.g. `5` or `-2`) — applied to `User.Points` in a **serializable + `UPDLOCK,ROWLOCK` transaction** (concurrency-safe; verified by 32 parallel test adjustments); `note` (string, optional → default `"Points updated by administration"`).
- **Rules:** `amount == 0` → `400 {"error":"Points amount cannot be zero."}`; missing → `400 {"error":"Points amount is required."}`; balance floor is `0` — a deduction larger than the balance is applied only to zero (record the applied delta), while **no-op deductions** produce `400 {"error":"There are not enough points to deduct."}` (verified). A history row (`UserPointHistory`) records amount, `balanceAfter`, note, actor id/name/role (`PerfomedBy*` columns; `"Admin"` for this route).
- **Responses:** `200` [`UserProfileDto`](#userprofiledto) · `400` · `404` `{ "error": "User was not found." }`.

> Coach-side equivalent: §6.5 uses the same engine with role `"Coach"` and mandatory note.

---

## 3. Courts catalog — `api/courts`

Reads are public and output-cached (`CourtsCatalog` policy: 120 s default, tag `courts`; evicted by admin writes; distributed cache `khub:` prefix where Redis configured).

### 3.1 `GET /api/courts` — public catalog (active only)
- **Auth:** none. **Responses:** `200` array of [`CourtDto`](#courtdto) (sorted by name). Also served from output cache.
- **Example item:**
```json
{
  "id": "3bbd30d0-75f7-40f1-9f43-142a014d396a",
  "slug": "auditcourt1793582687225",
  "name": "Audit Court 1793582687225",
  "sportType": "Tennis",
  "description": "desc",
  "longDescription": "long",
  "location": "loc",
  "imageUrl": "/uploads/courts/x.jpg",
  "gallery": ["/a.jpg"],
  "features": ["net"],
  "surface": "clay",
  "icon": "T",
  "accent": "#123",
  "tag": "court",
  "rating": 4.6,
  "pricePerHour": 120.0,
  "durationMinutes": 60,
  "capacity": 10,
  "openingTime": "08:00:00",
  "closingTime": "23:00:00",
  "isActive": true
}
```

### 3.2 `GET /api/courts/admin` — full catalog (Admin)
- **Auth:** JWT **+ Admin**. Includes inactive courts. **Responses:** `200` array of `CourtDto` · `401` without token (verified).

### 3.3 `GET /api/courts/{id:guid}` — court by id
- **Auth:** none. Rules: inactive or missing → `404` (empty body). **Responses:** `200` `CourtDto` · `404`.

### 3.4 `GET /api/courts/by-slug/{slug}` — court by slug (public)
- **Auth:** none. Slug normalized server-side (lowercase, spaces/underscores → `-`). **Responses:** `200` `CourtDto` · `404` (inactive/missing).

### 3.5 `POST /api/courts` — create court (Admin)
- **Auth:** JWT **+ Admin**. Body [`CreateCourtRequest`](#createcourtrequestupdatecourtrequest).
- **Rules:** `name`/`slug` required else `400 {"error":"Court name and slug are required."}`; `pricePerHour ≥ 0`, `capacity > 0`, `durationMinutes > 0` else `400 {"error":"Court price, capacity, and duration must be valid."}`; slug uniqueness (normalized) → `400 {"error":"A court with this slug already exists."}` (verified). Rating has **no range validation**; `isActive` is implicitly `true` on create (not accepted in the body).
- **Responses:** `201` `CourtDto` + `Location: /api/courts/{id}` (verified) · `400`.
- **Example 201:** body as in §3.1 (`isActive: true` is always server-set on create).

### 3.6 `PUT /api/courts/{id:guid}` — update court (Admin)
- **Auth:** JWT **+ Admin**. Body: [`UpdateCourtRequest`](#createcourtrequestupdatecourtrequest) — same as create **plus `isActive`**.
- **Rules:** same validations as create; slug uniqueness excluding own id. Evicts the `courts` output-cache tag. Unknown id → `404 {"error":"Court was not found."}`.
- **Responses:** `200` `CourtDto` (verified) · `400` · `404`.

### 3.7 `DELETE /api/courts/{id:guid}` — soft delete (Admin)
- **Auth:** JWT **+ Admin**. Sets `isActive = false` (no data removal). **Responses:** `204` · `404 {"error":"Court was not found."}`.

### 3.8 `DELETE /api/courts/{id:guid}/permanent` — hard delete (Admin)
- **Auth:** JWT **+ Admin**. Rules: deletion is refused when **any** training registrations reference the court → `400 {"error":"This court has training registrations and cannot be permanently deleted. Deactivate it instead."}`; otherwise deletes the row **and the image/gallery files from disk**, then cache-evicts. Second call (already deleted) → `400 {"error":"Court was not found."}` (verified).
- **Responses:** `204` (verified) · `400`.

---

## 4. Coaches catalog & admin CRUD — `api/coaches`

Public reads are cached (`CoachesCatalog` output-cache policy varies by `sportType`, tag `coaches`) plus distributed `catalog:coaches:*` keys (5 min default). Privacy rule: phone numbers are **masked** in all coach DTOs (`"010 •••• 5678"`, Arabic `"غير متاح"` when empty).

### 4.1 `GET /api/coaches?sportType={sportType}` — public directory
- **Auth:** none. Query `sportType` (optional, case-insensitive; matches stored `sportType.ToLower()`).
- **Responses:** `200` array of [`CoachSummaryDto`](#coachsummarydto) sorted by rating desc, then name.
- **Example item (from seeded demo):**
```json
{
  "id": "60eda353-6cab-4dcb-975b-ce6603c1f648",
  "slug": "coach-ahmed-padel",
  "sportType": "Padel",
  "name": "كابتن أحمد فؤاد",
  "title": "مدرب بادل معتمد",
  "bio": "مدرب بادل متخصص في اللعب الثنائي والتحكم في الحائط وتحسين التمركز.",
  "imageUrl": "https://images.unsplash.com/photo-…",
  "experienceYears": 8,
  "rating": 4.9,
  "sessions": 430,
  "price": 700.0,
  "phoneMasked": "010 •••• 5540"
}
```

### 4.2 `GET /api/coaches/admin?sportType={sportType}` — admin directory (Admin)
- **Auth:** JWT **+ Admin**. Includes inactive coaches, no cache. **Responses:** `200` array of `CoachSummaryDto`.

### 4.3 `GET /api/coaches/{id:guid}` — coach details (public)
- **Auth:** none. Filters to active coaches only. **Responses:** `200` [`CoachDetailsDto`](#coachdetailsdto) · `404` empty body.

### 4.4 `GET /api/coaches/by-slug/{slug}` — coach by slug (public)
- **Auth:** none. Active only. **Responses:** `200` `CoachDetailsDto` · `404`.

### 4.5 `GET /api/coaches/admin/{id:guid}+` — coach details for admin (Admin)
- **Auth:** JWT **+ Admin**. Returns the details DTO of an active coach; falls back to a summary from the admin list for **inactive** coaches (documented quirk: an inactive coach's trimmed fields come from the summary shape — same fields).
- **Responses:** `200` `CoachDetailsDto` · `404` empty body.

### 4.6 `POST /api/coaches` — create coach (Admin)
- **Auth:** JWT **+ Admin**. Body [`CreateCoachRequest`](#createcoachrequestupdatecoachrequest).
- **Rules:** `name`/`slug`/`sportType` required → else `400 {"error":"Coach name, slug, and sport type are required."}`; slug normalized + uniqueness → `400 {"error":"A coach with this slug already exists."}` (verified). Clamps: `experienceYears ≥ 0`, `rating ∈ [0,5]`, `sessionsCount ≥ 0`, `sessionPrice ≥ 0`. Empty `title`/`bio`/`imageUrl` string-trimmed (accepted). Child collections (specialties / championships / certificates / experiences) are inserted with display order; blank titles/places are skipped. New coach is `IsActive = true`.
- **Responses:** `201` [`CoachDetailsDto`](#coachdetailsdto) + `Location: /api/coaches/{id}` (verified) · `400`.
- **Example 201:**
```json
{
  "id": "7d580756-cbd9-4449-b315-09bbb69ebe1b",
  "slug": "auditcoach1793582687225",
  "sportType": "Tennis",
  "name": "Audit Coach 1793582687225",
  "title": "T1",
  "bio": "bio",
  "imageUrl": "/uploads/coaches/c.jpg",
  "experienceYears": 3,
  "rating": 4.2,
  "sessions": 10,
  "price": 250.0,
  "phoneMasked": "010 •••• 5678",
  "specialties": ["serve", "volley"],
  "championships": [{ "title": "Cup", "year": 2024 }],
  "certificates": [{ "title": "Cert", "issuer": "Fed", "year": 2023 }],
  "experience": [{ "place": "Club", "role": "Coach", "period": "2020-2024" }]
}
```
(note the singular `"experience"` key in the response.)

### 4.7 `PUT /api/coaches/{id:guid}` — update coach (Admin)
- **Auth:** JWT **+ Admin**. Body [`UpdateCoachRequest`](#createcoachrequestupdatecoachrequest).
- **Rules:** same validations; `phoneNumber` left untouched when the input is blank; `isActive` controls visibility. **Child collections are replaced wholesale** (delete + re-insert). Concurrent updates are retried up to 3× on `DbUpdateConcurrencyException` (last write wins).
- **Responses:** `200` `CoachDetailsDto` · `400` · `404 {"error":"Coach was not found."}`.

### 4.8 `DELETE /api/coaches/{id:guid}` — soft delete / deactivate (Admin)
- **Auth:** JWT **+ Admin**. `isActive = false`; linked user's `role` flags untouched. **Responses:** `204` (verified) · `404 {"error":"Coach was not found."}`.

### 4.9 `DELETE /api/coaches/{id:guid}/permanent` — hard delete (Admin)
- **Auth:** JWT **+ Admin**. Deletes child collections + coach row, deletes the image file, and **removes the `Coach` flag from the user only when that user is not linked to another active coach**. No registration-dependency check exists (unlike courts).
- **Responses:** `204` · `400 {"error":"Coach was not found."}`.

### 4.10 `GET /api/coaches/admin/{id:guid}/account` — linked user & courts (Admin)
- **Auth:** JWT **+ Admin**. **Responses:** `200` [`CoachAccountDto`](#coachaccountdto) · `404 {"error":"Coach was not found."}`.
- **Example 200:**
```json
{
  "coachId": "7d580756-cbd9-4449-b315-09bbb69ebe1b",
  "coachName": "Audit Coach 1793582687225",
  "isActive": true,
  "user": {
    "userId": "307c8f3c-167a-4bc7-a1dd-1c64218f066a",
    "fullName": "Audit Trainee",
    "email": "trainee1793582687225@example.com",
    "role": "Coach",
    "roles": ["Coach", "User"],
    "isActive": true
  },
  "courts": [
    { "id": "3bbd30d0-75f7-40f1-9f43-142a014d396a", "name": "Audit Court 1793582687225", "sportType": "Tennis", "isActive": true }
  ]
}
```

### 4.11 `POST /api/coaches/{id:guid}/account-link` — link a user account (Admin)
- **Auth:** JWT **+ Admin**. Body: **exactly one of** `userId` (guid ≠ empty) or `email` (lower-cased match) → else `400 {"error":"Provide exactly one of userId or email."}`.
- **Rules:** unknown user → `404 {"error":"User was not found."}`; user already linked to another coach → `409 {"error":"This user is already linked to another coach."}`; coach already linked to a different user → `409 {"error":"This coach is already linked to another user. Unlink it first."}`. On success the user gains the `Coach` flag (verified), keeping `User`.
- **Responses:** `200` [`CoachAccountDto`](#coachaccountdto) · `400/404/409` as above.

### 4.12 `DELETE /api/coaches/{id:guid}/account-link` — unlink (Admin)
- **Auth:** JWT **+ Admin**. Removes `Coach` role flag when no other coach references the user. Unlinking an unlinked coach is a no-op `200`.
- **Responses:** `200` `CoachAccountDto` (with `user: null`, verified) · `404`.

### 4.13 `GET /api/coaches/{id:guid}/courts` — assigned courts of a coach (Admin)
- **Auth:** JWT **+ Admin**. **Responses:** `200` array of [`CoachCourtDto`](#coachcourtdto) (sorted by court name) · `404 {"error":"Coach was not found."}`.

### 4.14 `PUT /api/coaches/{id:guid}/courts` — replace court assignments (Admin)
- **Auth:** JWT **+ Admin**. Body: `{ "courtIds": ["guid", …] }` (duplicates & empty guids ignored; **empty/full replaced array semantics**).
- **Rules:** any unknown id → `404 {"error":"One or more courts were not found."}` (verified). Removes unlisted assignments and inserts the rest.
- **Responses:** `200` array of `CoachCourtDto` · `404`.

---

## 5. Coach area — `api/coach` (policy `Coach`, DB-backed)

The whole controller requires the **`Coach` policy**: an active coach row in the database linked to the caller's user id (an `auth.js` role claim alone is not sufficient). Unauthenticated → `401`; a non-coach → `403` (empty body); a coach whose record was unlinked/deactivated → `403` too (stale token safe).

Service results additionally restrict data to the **coach's court assignments**; out-of-scope ids are reported as `404` with the same shape as non-existent ids.

### 5.1 `GET /api/coach/me` — the acting coach
- **Responses:** `200` [`CoachMeDto`](#coachmedto) · `403 {"error":"An active coach account was not found for this user."}` (only when the policy passed but data changed in between).
- **Example 200:**
```json
{
  "id": "7d580756-cbd9-4449-b315-09bbb69ebe1b",
  "userId": "307c8f3c-167a-4bc7-a1dd-1c64218f066a",
  "slug": "auditcoach1793582687225",
  "name": "Audit Coach 1793582687225",
  "sportType": "Tennis",
  "title": "T1",
  "imageUrl": "/uploads/coaches/c.jpg",
  "isActive": true,
  "courts": []
}
```

### 5.2 `GET /api/coach/trainees?courtId={guid}` — approved registrations in scope
- **Query:** `courtId` optional; a `courtId` outside the coach's assignments → `404 {"error":"Court was not found for this coach."}` (verified).
- **Responses:** `200` array of [`CoachTraineeDto`](#coachtraineedto) sorted by assigned date/time then name (only `Status = Approved` registrations on the coach's courts; empty list when none).
- **Example item shape:**
```json
{
  "registrationId": "c070a2ec-d2b4-41a1-8970-949ad8b611f3",
  "userId": "307c8f3c-167a-4bc7-a1dd-1c64218f066a",
  "participantName": "Audit Participant",
  "age": 25,
  "profileImageUrl": "/uploads/profiles/….png",
  "points": 3,
  "courtId": "3bbd30d0-75f7-40f1-9f43-142a014d396a",
  "courtName": "Audit Court 1793582687225",
  "sportType": "Tennis",
  "assignedDate": "2026-11-05",
  "assignedTime": "15:30:00",
  "status": "Approved"
}
```

### 5.3 `GET /api/coach/attendance?sessionDate={yyyy-MM-dd}&courtId={guid}` — attendance in coach scope
- Both query params optional. Out-of-scope `courtId` → `404 {"error":"Court was not found for this coach."}`; empty scope (coach with no court assignments) is allowed and returns `[]`.
- **Responses:** `200` array of [`CoachAttendanceDto`](#coachattendancedto) — sorted by `sessionDate`, then `sessionTime`.

### 5.4 `POST /api/coach/attendance` — record / upsert attendance as coach
- **Body [`RecordTrainingAttendanceRequest`](#recordtrainingattendancerequestupdatetrainingattendancerequest).**
- **Rules:** only registrations with `Status = Approved` (`400 {"error":"Only approved registrations can receive attendance."}`); the registration's court must be in the coach's scope → `404 {"error":"Training registration was not found for this coach."}` (verified); `sessionTime` defaults to the registration's assigned time; `status` must be `Present`/`Absent`; same **(registration, date, time)** implicitly updates the existing record (upsert; also matched by `sessionId` when supplied, else a fresh guid is generated). The attendance row records `CoachId` = the acting **coach entity id** (so a later writer's coach becomes `CoachId` — last write wins) and `RecordedByUserId` = acting user id (**last updater**). Parallel DB-index races resolve without conflict: both writers return `200` and converge on a single row; overwrites report `overwrote`, `previousStatus`, `previousRecordedByUserId`, `previousRecordedByUserName`, `previousUpdatedAt` and the durable `firstRecordedByUserId` (original recorder). Only a rare unrecoverable race returns `409` with the duplicate-session message (§0 kernels).
- **Responses:** `200` [`CoachAttendanceDto`](#coachattendancedto) · `400/404` (rare race → `409`).

### 5.5 `PATCH /api/coach/attendance/{attendanceId:guid}` — update status as coach
- **Body:** `{ "status": "Present" | "Absent" }` (any other value → `400 {"error":"Attendance status must be Present or Absent."}`).
- **Rules:** attendance record must exist on a registration in the coach's scope → else `404 {"error":"Attendance record was not found for this coach."}` (verified); only `Approved` registrations can receive attendance → `400 {"error":"Only approved registrations can receive attendance."}`. The record's `coachId` is re-pointed to the acting coach (`recordedByUserId` = acting coach user — the **last updater**); the response reports the replaced row: `overwrote`, `previousStatus`, `previousRecordedByUserId`, `previousRecordedByUserName`, `previousUpdatedAt` + durable `firstRecordedByUserId`.
- **Responses:** `200` `CoachAttendanceDto` · `400/404`. **PATCH only — the admin-side PUT route is not available on the coach path.**

### 5.6 `POST /api/coach/trainees/{userId:guid}/points` — adjust a trainee's points as coach
- **Body:** same [`AdjustPointsRequest`](#adjustpointsrequest) as admin: `amount` `int ≠ 0`, `note` string.
- **Rules:** trainee must have an `Approved` registration on a court assigned to this coach → else `404 {"error":"Trainee was not found for this coach."}` (verified); **`note` is mandatory** → `400 {"error":"A note is required for coach points changes."}`; `amount == 0` → `400 {"error":"Points amount cannot be zero."}`; balance floor and history shelves as in §2.5 with actor role `"Coach"` (history response carries `performedByRole: "Coach"` from the coach endpoints' variant of the DTO).
- **Responses:** `200` [`CoachTraineePointsDto`](#coachtraineepointsdto) · `400/404`.

> Not implemented (deliberate): a coach-facing `GET` of one trainee's points. The service method `IUserProfileService.GetCoachTraineePointsAsync` exists but **no route exposes it**.

---

## 6. Training registrations — `api/training-registrations` (JWT required)

### 6.1 `POST /api/training-registrations` — register for training (multipart)
- **Auth:** any authenticated user. Rate limit: `Uploads`. Limits: form 12 MB, request 12 MB. `multipart/form-data`.
- **Form fields (`CreateTrainingRegistrationForm`):**
  | Field | Type | Required | Validation |
  |---|---|---|---|
  | `CourtId` | guid | ✔ | ≠ empty (`400 {"error":"Court is required."}`); court must exist & be active |
  | `ParticipantName` | string ≤150 | ✔ | trimmed ≥ 2 chars |
  | `Age` | int | – | controller data annotation `Range(4,100)` (binding) but service requires 5–100 (`400 {"error":"Age must be between 5 and 100."}`) |
  | `Phone` | string ≤30 | – | trimmed; falls back to the account's `phoneNumber` |
  | `PaymentMethod` | enum string | ✔ | only `InstaPay` / `VodafoneCash` (`400 {"error":"Training registration supports InstaPay or Vodafone Cash only."}` — verified) |
  | `TransactionReference` | string ≤150 | ✔ | trimmed; **globally unique per payment method** (`400 {"error":"This payment transaction reference has already been used."}`) |
  | `ProfileImage` | file | – | validated by file-storage rules |
  | `PaymentProofImage` | file | ✔ | `400 {"error":"Payment proof image is required."}` if missing |
- **Rules:** one **pending** registration per user per court → `400 {"error":"You already have a pending training request for this court."}` (verified). Price is server-side from `Training:Prices` config (`Basketball 450, Handball 420, Tennis 550, Padel 600, Fitness 500` EGP) — falls back to `court.pricePerHour` for unknown sport. `paymentStatus = Pending`, `amountDue = price`, `currency = "EGP"`. uploaded files are deleted again when the registration is rejected. On success, all active admins get a notification (SignalR push + polling), linked to `/admin/training-registrations`.
- **Responses:** `200` [`TrainingRegistrationDto`](#trainingregistrationdto) (**Ok — not 201**; verified) · `400` with error envelope · `401`.
- **Example 200 (nulls omitted):**
```json
{
  "id": "c070a2ec-d2b4-41a1-8970-949ad8b611f3",
  "userId": "307c8f3c-167a-4bc7-a1dd-1c64218f066a",
  "userEmail": "trainee1793582687225@example.com",
  "phone": "01099999999",
  "participantName": "Audit Participant",
  "age": 25,
  "sportType": "Tennis",
  "sportName": "Audit Court 1793582687225",
  "courtId": "3bbd30d0-75f7-40f1-9f43-142a014d396a",
  "courtSlug": "auditcourt1793582687225",
  "courtName": "Audit Court 1793582687225",
  "paymentMethod": "InstaPay",
  "transactionReference": "REF-1793582687225",
  "trainingPrice": 550.0,
  "profileImageUrl": "/uploads/profiles/bd702b75affb40968d93565f01169f06.png",
  "paymentProofImageUrl": "/uploads/payment-proofs/8dc8610212ae457f896cda835db9ba8a.png",
  "status": "Pending",
  "createdAt": "2026-11-02T01:24:48.5237735+00:00",
  "paymentStatus": "Pending",
  "amountDue": 550.0,
  "currency": "EGP",
  "paymentTransactionReference": "REF-1793582687225"
}
```

### 6.2 `GET /api/training-registrations/mine` — own registrations (any user)
- **Responses:** `200` array of `TrainingRegistrationDto`, newest first (all statuses, incl. rejected).

### 6.3 `GET /api/training-registrations?status={Pending|Approved|Rejected|Cancelled}&userId={guid}` — all (Admin)
- **Auth:** JWT **+ Admin**. Both filters optional. **Responses:** `200` array of `TrainingRegistrationDto`, newest first.

### 6.4 `PATCH /api/training-registrations/{id:guid}/review` — approve/reject + assign schedule & coach (Admin)
- **Auth:** JWT **+ Admin** (`ReviewedByUserId` = acting admin).
- **Body [`ReviewTrainingRegistrationRequest`](#reviewtrainingregistrationrequest):**
  | Field | Type | Required | Validation |
  |---|---|---|---|
  | `status` | enum | ✔ | must be `Approved` or `Rejected` → else `400 {"error":"The review status must be Approved or Rejected."}` (verified) |
  | `assignedCoachId` | guid | – | must be an **active coach whose `sportType` matches the registration** → `400 {"error":"Assigned coach was not found."}` (verified) / `400 {"error":"Assigned coach does not match the registration sport."}` |
  | `assignedDate` | `YYYY-MM-dd` | – | set when given |
  | `assignedTime` | `HH:mm:ss` | – | **`HH:mm` alone fails binding** (verified) |
  | `reviewNote` | string | – | trimmed |
- Rules: unknown id → `400 {"error":"Training registration was not found."}`; approval sends a notification (Arabic message, type `success`, link `/profile`) with coach/date/time interpolation.
- **Responses:** `200` `TrainingRegistrationDto` · `400`.

### 6.5 `PATCH /api/training-registrations/{id:guid}/payment` — manage the payment record (Admin)
- **Auth:** JWT **+ Admin**.
- **Body [`UpdateTrainingPaymentRequest`](#updatetrainingpaymentrequest):**
  | Field | Type | Required | Rules |
  |---|---|---|---|
  | `paymentStatus` | enum string | ✔ | any defined value (`Pending`, `Paid`, `Failed`, `Refunded`, `PartiallyPaid`) — no transition policy is enforced by design |
  | `amountPaid` | decimal | – | `null` = leave unchanged; **cannot be negative** (`400 {"error":"Amount paid cannot be negative."}`) |
  | `paymentTransactionReference` | string | – | `null` = unchanged; blank = clears |
  | `paymentNote` | string | – | `null` = unchanged; blank = clears |
  | `clearAmountPaid` | bool | – | default false; when `true` server nulls `amountPaid`/`paidAt` and `amountPaid` must be absent; `400 {"error":"Amount paid cannot be supplied when ClearAmountPaid is true."}` and `400 {"error":"Amount paid cannot be cleared while the payment status is Paid."}` (verified) |
- Rules: unknown id → `400 {"error":"Training registration was not found."}`; `paymentStatus = Paid` auto-fills `amountPaid` with `amountDue` and stamps `paidAt` when still empty; `Pending`/`Failed` null out `paidAt`; `paymentTransactionReference` and `currency` default to the source transaction reference/`"EGP"` when unset.
- **Responses:** `200` `TrainingRegistrationDto` · `400`.

---

## 7. Attendance — `api/training-attendance` (JWT required)

### 7.1 `GET /api/training-attendance?sessionDate={yyyy-MM-dd}&courtId={guid}` — all (Admin)
- **Auth:** JWT **+ Admin**. Filters optional; sorted by session date then time. **Responses:** `200` array of [`TrainingAttendanceDto`](#trainingattendancedto).

### 7.2 `GET /api/training-attendance/mine` — own attendance (any user)
- **Responses:** `200` array of `TrainingAttendanceDto`, newest session date first. `sessionUserName` = the trainee (your own name).

### 7.3 `GET /api/training-attendance/user/{userId:guid}` — one user's attendance (Admin)
- **Auth:** JWT **+ Admin**. **Responses:** `200` array of `TrainingAttendanceDto`.

### 7.4 `POST /api/training-attendance` — record / upsert (Admin)
- **Auth:** JWT **+ Admin**; `RecordedByUserId` = acting admin; coach row copied from the registration's assigned coach.
- **Body/behavior:** same as §5.4 minus coach-scope restriction: unknown registration → `400 {"error":"Training registration was not found."}`; approved-only (`400 {"error":"Only approved registrations can receive attendance."}`); upsert on (registrationId, sessionDate, sessionTime) or sessionId; `NotRecorded` status is **invalid** (`400 {"error":"Attendance status must be Present or Absent."}` — verified); `CoachId` stays the registration's assigned coach on every write; `RecordedByUserId` = acting admin (last updater). Parallel DB-index races resolve without conflict — both writers return `200` and converge on one row; overwrites report `overwrote`, `previousStatus`, `previousRecordedByUserId`, `previousRecordedByUserName`, `previousUpdatedAt` and the durable `firstRecordedByUserId`. Only a rare unrecoverable race returns `409` (§0).
- **Responses:** `200` `TrainingAttendanceDto` · `400` (rare race → `409`).
- **Example 200:**
```json
{
  "id": "3c12d461-7210-42ec-81f6-31ae34729bea",
  "sessionId": "5471a4a9-fa60-43d3-875b-577eab82af61",
  "trainingRegistrationId": "c070a2ec-d2b4-41a1-8970-949ad8b611f3",
  "sessionUserId": "307c8f3c-167a-4bc7-a1dd-1c64218f066a",
  "sessionUserName": "Audit Trainee Renamed",
  "courtId": "3bbd30d0-75f7-40f1-9f43-142a014d396a",
  "courtName": "Audit Court 1793582687225",
  "coachId": "1676a133-6e04-49ac-8995-b6cac0d7ecc0",
  "coachName": "Audit Coach 1793582586222",
  "sessionDate": "2026-11-05",
  "sessionTime": "15:30:00",
  "status": "Present",
  "recordedByUserId": "8965319c-8987-4482-b721-0fa08d1c4622",
  "recordedByUserName": "K-HUB Admin",
  "firstRecordedByUserId": "8965319c-8987-4482-b721-0fa08d1c4622",
  "overwrote": true,
  "previousStatus": "NotRecorded",
  "previousRecordedByUserId": "8965319c-8987-4482-b721-0fa08d1c4622",
  "previousRecordedByUserName": "K-HUB Admin",
  "previousUpdatedAt": "2026-11-02T01:26:10.0000000+00:00",
  "createdAt": "2026-11-02T01:26:03.7188461+00:00",
  "updatedAt": "2026-11-02T01:26:22.9673989+00:00"
}
```

On a first (non-overwriting) record the response only adds
`"overwrote": false` plus the durable `firstRecordedByUserId`; all
`previous*` fields are omitted (nulls are not serialized).

### 7.5 `PUT /api/training-attendance/{attendanceId:guid}` and `PATCH …{attendanceId:guid}` — update status (Admin)
- **Auth:** JWT **+ Admin**. Body `{ "status": "Present" | "Absent" }`. Identical behavior on both verbs (verified both → `200`).
- **Rules:** unknown id → `400 {"error":"Attendance record was not found."}` (verified); invalid status → `400 {"error":"Attendance status must be Present or Absent."}`. The update sets `recordedByUserId` = acting admin (last updater) and reports the replaced row: `overwrote`, `previousStatus`, `previousRecordedByUserId`, `previousRecordedByUserName`, `previousUpdatedAt` + durable `firstRecordedByUserId`.
- **Responses:** `200` `TrainingAttendanceDto` · `400`.

---

## 8. Notifications — `api/notifications` (any authenticated user, own data only)

Notifications are generated server-side (new registration → admins; review result → the trainee). There is **no endpoint to create/send a notification**.

### 8.1 `GET /api/notifications?unreadOnly={bool}&take={int}` — own notifications
- **Defaults:** `unreadOnly=false`, `take=100` (max not enforced — and `take` is passed straight through).
- **Responses:** `200` array of [`NotificationDto`](#notificationdto), newest first.
- **Example item:**
```json
{
  "id": "e6b58c11-5527-4b78-a5b2-8ee390196edb",
  "userId": "8965319c-8987-4482-b721-0fa08d1c4622",
  "title": "طلب تسجيل تدريب جديد",
  "message": "قام Audit Trainee بالتسجيل للتدريب في Audit Court 1793582687225.",
  "type": "info",
  "link": "/admin/training-registrations",
  "sourceType": "training",
  "sourceId": "c070a2ec-d2b4-41a1-8970-949ad8b611f3",
  "status": "Pending",
  "isRead": false,
  "createdAt": "2026-11-02T01:24:48.5628445+00:00"
}
```

### 8.2 `GET /api/notifications/unread-count`
- **Responses:** `200` `{ "count": 3 }`.

### 8.3 `PATCH /api/notifications/{id:guid}/read` — mark one as read
- **Rules:** another user's or unknown id → `404 {"error":"Notification was not found."}` (verified). **Responses:** `200` `NotificationDto` (`isRead: true`) · `404`.

### 8.4 `PATCH /api/notifications/read-all`
- **Responses:** `204` (verified). Marks all own notifications read.

### 8.5 `DELETE /api/notifications/{id:guid}`
- **Responses:** `204` · `404 {"error":"Notification was not found."}` (foreign ids).

### 8.6 `DELETE /api/notifications`
- **Responses:** `204` (verified). Deletes **all** the caller's notifications.

---

## 9. Prime — `GET /`
- **Auth:** none. Health-banner for the API itself: `200 {"service":"KHub API","status":"Running","utc":"2026-11-02T…Z"}` (runtime-verified). Present in the OpenAPI doc.

## 10. `GET /health` — infrastructure health
- **Auth:** none. ASP.NET health checks include a **`sql-server` DbContext check**; `"Healthy"` only when the database responds (`200 text "Healthy"`; runtime-verified). **Not in the OpenAPI document.**

## 11. `WS /hubs/notifications` + `POST /hubs/notifications/negotiate` — SignalR
- NotificationHub broadcasts `NotificationReceived` to per-user groups whenever the backend `SignalRNotificationPublisher` pushes a notification (registration, review, etc.).
- Protocol: JSON; auth with JWT passed as `access_token` query string by the negotiate request (`OnMessageReceived` only matches `/hubs/notifications`).
- `MaximumReceiveMessageSize` 64 KB; Redis backplane when configured.
- **Not in the OpenAPI document.** Runtime-verified up to auth (negotiate without token → `401`).

---

## 12. Data models

Conventions repeated: camelCase, string enums, nulls omitted, `date` = `YYYY-MM-dd`, `time` = `HH:mm:ss`, timestamps UTC ISO. JSON examples from live runtime captures on a seeded disposable DB.

<a id="authresponse"></a>
### `AuthResponse` (register & login)
| Field | Type | Notes |
|---|---|---|
| `userId` | guid | |
| `fullName` | string | |
| `email` | string | |
| `phoneNumber` | string/null | |
| `role` | string | primary role: `Admin` > `Coach` > `User` |
| `accessToken` | string | JWT signed with `Jwt:SecretKey` |
| `expiresAt` | datetime | |
| `roles` | string[] | all flags, ordered `["Admin"]` / `["Coach","User"]` / `["User"]` |

<a id="courtdto"></a>
### `CourtDto`
`id`, `slug`, `name`, `sportType`, `description?`, `longDescription?`, `location?`, `imageUrl?`, `gallery: string[]`, `features: string[]`, `surface?`, `icon?`, `accent?`, `tag?`, `rating` (decimal), `pricePerHour` (decimal), `durationMinutes` (int), `capacity` (int), `openingTime` / `closingTime` (`HH:mm:ss`), `isActive`.

<a id="createcourtrequestupdatecourtrequest"></a>
### `CreateCourtRequest` / `UpdateCourtRequest` (JSON body of admin endpoints)
All field names exactly like `CourtDto` minus `id`/`isActive` for create; **`Update` adds `isActive`**. `gallery`/`features` arrays serialized server-side as JSON blobs.

<a id="coachsummarydto"></a>
### `CoachSummaryDto`
`id`, `slug`, `sportType`, `name`, `title`, `bio`, `imageUrl`, `experienceYears` (int), `rating` (decimal 0–5), `sessions` (int), `price` (decimal), `phoneMasked` (string).

<a id="coachdetailsdto"></a>
### `CoachDetailsDto` (get/create/update response)
Summary fields **plus**: `specialties: string[]`, `championships: [{title, year?}]`, `certificates: [{title, issuer?, year?, imageUrl?}]`, `experience: [{place, role, period}]` — note the singular **`experience`** key in the response.

<a id="createcoachrequestupdatecoachrequest"></a>
### `CreateCoachRequest` / `UpdateCoachRequest`
`slug`, `sportType`, `name`, `title`, `bio`, `imageUrl`, `phoneNumber?`; numeric clamps as D развитию; `Update` adds `isActive`; child arrays keyed `specialties`, `championships`, `certificates`, `experiences` (note: **plural`experiences` input** but singular `experience` output — verified).

<a id="coachaccountdto"></a>
### `CoachAccountDto`
`coachId`, `coachName`, `isActive`, `user?` → `CoachLinkedUserDto(userId, fullName, email, role, roles[], isActive)`, `courts: CoachCourtDto[]`.

<a id="coachcourtdto"></a>
### `CoachCourtDto`
`id`, `name`, `sportType`, `isActive`.

<a id="coachmedto"></a>
### `CoachMeDto`
`id` (coach entity id), `userId`, `slug`, `name`, `sportType`, `title`, `imageUrl`, `isActive`, `courts: CoachCourtDto[]`.

<a id="coachtraineedto"></a>
### `CoachTraineeDto`
`registrationId`, `userId`, `participantName`, `age`, `profileImageUrl?`, `points`, `courtId`, `courtName`, `sportType`, `assignedDate?`, `assignedTime?`, `status` (string, always `"Approved"` from this endpoint).

<a id="coachattendancedto"></a>
### `CoachAttendanceDto`
Identical shape to `TrainingAttendanceDto` (including the overwrite fields `firstRecordedByUserId/overwrote/previous*`; admin uses `sessionUserName`, the coach DTO uses `userId` + `participantName` instead) except `sessionUserName` = the registration's **participant name** instead of the account name.

<a id="coachtraineepointsdto"></a>
### `CoachTraineePointsDto` (coach-points endpoints)
`userId`, `points`, `history: [{id, amount, balanceAfter, note, createdAt, performedByUserId, performedByName, performedByRole}]` — the history entries also exist in the Admin DTO with legacy `adminId`/`adminName` columns retained (see `UserProfileDto`).

<a id="userprofiledto"></a>
### `UserProfileDto` (§2 responses and profiles/me)
`userId`, `name`, `email`, `phone?`, `age?`, `profileImage?`, `preferredSport?`, `role` (primary), `points`, `pointsHistory: [PointHistoryDto…]` (newest first), `createdAt`, `updatedAt?`.
`PointHistoryDto`: `id`, `amount`, `balanceAfter`, `note`, `adminId`, `adminName`, `createdAt`. *(The admin path keeps `adminId`/`adminName`; the coach variants expose `performedByUserId`/`performedByName`/`performedByRole`.)*

<a id="userprofilesummarydto"></a>
### `UserProfileSummaryDto`
Defined in code (`userId, name, email, phone?, age?, profileImage?, preferredSport?, role, points, trainingRegistrationsCount, createdAt`) — **not returned by any current endpoint** (dead model).

<a id="trainingregistrationdto"></a>
### `TrainingRegistrationDto`
`id`, `userId`, `userEmail`, `phone?`, `participantName`, `age`, `sportType`, `sportName`, `courtId`, `courtSlug`, `courtName`, `paymentMethod` (`Cash` | `InstaPay` | `VodafoneCash` | `PayPal`), `transactionReference`, `trainingPrice`, `profileImageUrl?`, `paymentProofImageUrl`, `status` (`Pending`/`Approved`/`Rejected`/`Cancelled`), `assignedCoachId?`, `assignedCoachName?`, `assignedDate?`, `assignedTime?`, `reviewNote?`, `reviewedByUserId?`, `createdAt`, `reviewedAt?`, `paymentStatus` (`Pending`/`Paid`/`Failed`/`Refunded`/`PartiallyPaid`), `amountPaid?`, `amountDue?`, `currency?`, `paidAt?`, `paymentTransactionReference?`, `paymentNote?`. All omitted when null.

<a id="trainingattendancedto"></a>
### `TrainingAttendanceDto`
`id`, `sessionId`, `trainingRegistrationId`, `sessionUserId`, `sessionUserName`, `courtId`, `courtName`, `coachId?`, `coachName?`, `sessionDate` (`YYYY-MM-dd`), `sessionTime?` (`HH:mm:ss`), `status` (`NotRecorded`/`Present`/`Absent`), `recordedByUserId?`, `recordedByUserName?`, `firstRecordedByUserId?` (durable original recorder — never changes on overwrite), `overwrote` (bool — true when this write replaced an existing row), `previousStatus?`, `previousRecordedByUserId?`, `previousRecordedByUserName?`, `previousUpdatedAt?` (the row as it was before this write; dropped on a first record), `createdAt`, `updatedAt?`.

<a id="notificationdto"></a>
### `NotificationDto`
`id`, `userId`, `title`, `message`, `type` (string: `info`/`success`/`danger`), `link` (frontend route), `sourceType` (e.g. `training`, `general`), `sourceId?`, `status?`, `isRead` (bool), `createdAt`, `readAt?`.

<a id="recordtrainingattendancerequestupdatetrainingattendancerequest"></a>
### `RecordTrainingAttendanceRequest` / `UpdateTrainingAttendanceRequest`
Record: `trainingRegistrationId` (guid), `sessionDate` (`YYYY-MM-dd`), `sessionTime?` (`HH:mm:ss`, default = registration assigned time), `status` (`Present`/`Absent`), `sessionId?` (matches an existing session). Update: `status` only.

<a id="reviewtrainingregistrationrequest"></a>
### `ReviewTrainingRegistrationRequest`
`status` (`Approved`/`Rejected`), `assignedCoachId?`, `assignedDate?`, `assignedTime?` (`HH:mm:ss`), `reviewNote?`.

<a id="updatetrainingpaymentrequest"></a>
### `UpdateTrainingPaymentRequest`
`paymentStatus`, `amountPaid?`, `paymentTransactionReference?`, `paymentNote?`, `clearAmountPaid = false`.

<a id="adjustpointsrequest"></a>
### `AdjustPointsRequest`
`amount` (int, required, ≠ 0) and `note` (string). Coach variant requires a non-empty note.

---

## 13. Status codes — global reference

| Status | When | Body |
|---|---|---|
| `200` | success (list, single, update, pay, review, attendance) | DTO / array |
| `201` | created court/coach (`CreatedAtAction` + Location header) | DTO |
| `204` | delete/read-all (`NoContent`) | — |
| `400` | validation errors, service-level failures, binding problems | `{"error": "…"}` or framework `ProblemDetails` with `errors` |
| `401` | missing/invalid JWT; login failed | empty or `{"error":"Invalid email or password."}` |
| `403` | role/policy/ownership denied | **empty** (Forbid) |
| `404` | not found / out-of-scope (empty) or `{"error": …}`; resource-specific per endpoint | |
| `405` | (only via mistunders URL paths; e.g. trailing "/" matching a GET template) | — |
| `409` | optimistic concurrency conflict; rare fallback for a parallel attendance race loser that cannot reconcile with its session key (normal attendance races both return `200`, last write wins) | `{"error": …, "traceId"}` |
| `429` | rate limits | `{"title":"Too many requests","status":429,"detail":…,"retryAfterSeconds":N}` + `Retry-After` |
| `500` | unhandled exception | `ProblemDetails` with `detail` (only dev shows raw message) |
