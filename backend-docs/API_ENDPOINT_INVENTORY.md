# K-HUB API — Endpoint Inventory (source-verified)

**Audit date:** 2026-11-02 · **Branch/worktree state at audit:** uncommitted working tree (unmodified — read-only audit)
**Sources of truth for this file:** `src/KHub.Api/Program.cs`, all 9 controllers under `src/KHub.Api/Controllers/`, `src/KHub.Infrastructure/DependencyInjection.cs` (health checks), service layer in `src/KHub.Infrastructure/Services/`.
**Companion documents:** [`API_REFERENCE.md`](API_REFERENCE.md) (full behavior reference) · [`API_GAPS.md`](API_GAPS.md) (gaps analysis) · [`openapi.json`](openapi.json) (runtime-generated Swagger export, byte-identical to the developer instance's `/swagger/v1/swagger.json`).

---

## Verification methodology

1. **Static pass.** Every `[Http*]` route attribute, `Authorize` attribute, rate-limit policy, output-cache policy, and minimal-API registration was read directly from source. Service-method attribution comes from the controller bodies.
2. **Runtime inventory.** `/swagger/v1/swagger.json` was exported from the developer's running instance (`http://localhost:5187`) and, separately, regenerated from a **disposable build** of the exact same source (`DOTNET_OUTPUT` directed to `%TEMP%\opencode\khubbuild`, booted on `127.0.0.1:5199` against a disposable database `KHubApiAuditDocs`). The two documents are **byte-identical (SHA-256 `CDD8D509F04661A88767ADE9E521B5D5BFCEAD039ED72B345D54E333A179019C`)** — proving the running instance matches the audited source.
3. **Live exercise.** Nearly all endpoints were exercised against the disposable instance with real HTTP captures (success and error paths): validation errors, 401/403/404/409s, slug rules, masking, `TimeOnly` format, payment rules, points arithmetic, uploads, notifications, multipart. `GET /` returned its status JSON; `/health` returned 200; `/hubs/notifications/negotiate` returned 401 unauthenticated (as expected).
4. **Tests.** `dotnet test tests/KHub.Tests -c Release` — **59/59 passed**
   (updated 2026-11-05; was 55/55 at the audit date).
5. **EndpointDataSource note.** A WebApplicationFactory/TestServer probe of `IEndpointDataSource` was attempted first but abandoned: `Microsoft.Data.SqlClient` throws `PlatformNotSupportedException` inside the probe process (native SNI assembly load), so the swagger-based runtime inventory above was used instead. This is a tooling limitation of the probe, not of the API.

**Column legend:** *"Live" = exercised end-to-end against the disposable runtime instance* · *"OpenAPI" = present in `openapi.json`*.

---

## 1. Auth — `AuthController` (`api/auth`)

| # | Method | Route | Source | Service call | Auth | Rate limit | OpenAPI | Live |
|---|--------|-------|--------|--------------|------|-----------|---------|------|
| 1 | POST | `/api/auth/register` | `AuthController.Register` | `IAuthService.RegisterAsync` | Anonymous | Global + `Auth` (sliding, per-IP) | ✓ | ✓ |
| 2 | POST | `/api/auth/login` | `AuthController.Login` | `IAuthService.LoginAsync` | Anonymous | Global + `Auth` (sliding, per-IP) | ✓ | ✓ |

## 2. Profiles — `ProfilesController` (`api/profiles`) — controller-level `[Authorize]`

| # | Method | Route | Source | Service call | Auth | Rate limit | OpenAPI | Live |
|---|--------|-------|--------|--------------|------|-----------|---------|------|
| 3 | GET | `/api/profiles/me` | `ProfilesController.Me` | `IUserProfileService.GetAsync(CurrentUserId)` | JWT (self) | Global | ✓ | ✓ |
| 4 | GET | `/api/profiles/{userId:guid}` | `ProfilesController.GetById` | `IUserProfileService.GetAsync` | JWT (self or Admin — code check) | Global | ✓ | ✓ |
| 5 | GET | `/api/profiles` | `ProfilesController.GetAll` | `IUserProfileService.GetAllAsync` | JWT + `Roles="Admin"` | Global | ✓ | ✓ |
| 6 | PUT | `/api/profiles/{userId:guid}` | `ProfilesController.Update` | `IFileStorageService.SaveAsync` + `IUserProfileService.UpdateAsync` | JWT (self or Admin); multipart, 7 MB cap | `Uploads` (token bucket) | ✓ | ✓ |
| 7 | POST | `/api/profiles/{userId:guid}/points` | `ProfilesController.AdjustPoints` | `IUserProfileService.AdjustPointsAsync(userId, CurrentUserId, …)` | JWT + `Roles="Admin"` | Global | ✓ | ✓ |

## 3. Courts — `CourtsController` (`api/courts`)

| # | Method | Route | Source | Service call | Auth | Rate limit | Cache | OpenAPI | Live |
|---|--------|-------|--------|--------------|------|-----------|-------|---------|------|
| 8 | GET | `/api/courts` | `CourtsController.GetAll` | `ICourtService.GetAllAsync(includeInactive: false)` | Anonymous | Global | `CourtsCatalog` output cache | ✓ | ✓ |
| 9 | GET | `/api/courts/admin` | `CourtsController.GetAllForAdmin` | `ICourtService.GetAllAsync(includeInactive: true)` | JWT + `Roles="Admin"` | Global | — | ✓ | ✓ |
| 10 | GET | `/api/courts/{id:guid}` | `CourtsController.GetById` | `ICourtService.GetByIdAsync` (active only) | Anonymous | Global | `CourtsCatalog` | ✓ | ✓ |
| 11 | GET | `/api/courts/by-slug/{slug}` | `CourtsController.GetBySlug` | `ICourtService.GetBySlugAsync` (active only) | Anonymous | Global | `CourtsCatalog` | ✓ | ✓ |
| 12 | POST | `/api/courts` | `CourtsController.Create` | `ICourtService.CreateAsync` + evict tag `courts` | JWT + `Roles="Admin"` | Global | — | ✓ | ✓ |
| 13 | PUT | `/api/courts/{id:guid}` | `CourtsController.Update` | `ICourtService.UpdateAsync` + evict tag `courts` | JWT + `Roles="Admin"` | Global | — | ✓ | ✓ |
| 14 | DELETE | `/api/courts/{id:guid}` | `CourtsController.Delete` | `ICourtService.DeleteAsync` (soft) + evict tag `courts` | JWT + `Roles="Admin"` | Global | — | ✓ | ✓ |
| 15 | DELETE | `/api/courts/{id:guid}/permanent` | `CourtsController.DeletePermanently` | `ICourtService.DeletePermanentlyAsync` + evict tag `courts` | JWT + `Roles="Admin"` | Global | — | ✓ | ✓ |

## 4. Coaches — `CoachesController` (`api/coaches`)

| # | Method | Route | Source | Service call | Auth | Rate limit | Cache | OpenAPI | Live |
|---|--------|-------|--------|--------------|------|-----------|-------|---------|------|
| 16 | GET | `/api/coaches?sportType={x}` | `CoachesController.GetAll` | `ICoachService.GetAllAsync(sportType)` | Anonymous | Global | `CoachesCatalog` (vary by `sportType`) | ✓ | ✓ |
| 17 | GET | `/api/coaches/admin?sportType={x}` | `CoachesController.GetAllForAdmin` | `ICoachService.GetAllForAdminAsync` | JWT + `Roles="Admin"` | Global | — | ✓ | ✓ |
| 18 | GET | `/api/coaches/{id:guid}` | `CoachesController.GetById` | `ICoachService.GetByIdAsync` | Anonymous | Global | `CoachesCatalog` | ✓ | ✓ |
| 19 | GET | `/api/coaches/by-slug/{slug}` | `CoachesController.GetBySlug` | `ICoachService.GetBySlugAsync` | Anonymous | Global | `CoachesCatalog` | ✓ | ✓ |
| 20 | GET | `/api/coaches/admin/{id:guid}` | `CoachesController.GetByIdForAdmin` | `ICoachService.GetByIdAsync` + `GetAllForAdminAsync` fallback | JWT + `Roles="Admin"` | Global | — | ✓ | ✓ |
| 21 | GET | `/api/coaches/admin/{id:guid}/account` | `CoachesController.GetAccount` | `ICoachAccountService.GetAsync` | JWT + `Roles="Admin"` | Global | — | ✓ | ✓ |
| 22 | POST | `/api/coaches/{id:guid}/account-link` | `CoachesController.LinkAccount` | `ICoachAccountService.LinkAsync` | JWT + `Roles="Admin"` | Global | — | ✓ | ✓ |
| 23 | DELETE | `/api/coaches/{id:guid}/account-link` | `CoachesController.UnlinkAccount` | `ICoachAccountService.UnlinkAsync` | JWT + `Roles="Admin"` | Global | — | ✓ | ✓ |
| 24 | GET | `/api/coaches/{id:guid}/courts` | `CoachesController.GetCourts` | `ICoachAccountService.GetCourtsAsync` | JWT + `Roles="Admin"` | Global | — | ✓ | ✓ |
| 25 | PUT | `/api/coaches/{id:guid}/courts` | `CoachesController.SetCourts` | `ICoachAccountService.SetCourtsAsync` | JWT + `Roles="Admin"` | Global | — | ✓ | ✓ |
| 26 | POST | `/api/coaches` | `CoachesController.Create` | `ICoachService.CreateAsync` + evict tag `coaches` | JWT + `Roles="Admin"` | Global | — | ✓ | ✓ |
| 27 | PUT | `/api/coaches/{id:guid}` | `CoachesController.Update` | `ICoachService.UpdateAsync` + evict tag `coaches` | JWT + `Roles="Admin"` | Global | — | ✓ | ✓ |
| 28 | DELETE | `/api/coaches/{id:guid}` | `CoachesController.Delete` | `ICoachService.DeleteAsync` (soft) + evict tag `coaches` | JWT + `Roles="Admin"` | Global | — | ✓ | ✓ |
| 29 | DELETE | `/api/coaches/{id:guid}/permanent` | `CoachesController.DeletePermanently` | `ICoachService.DeletePermanentlyAsync` + evict tag `coaches` | JWT + `Roles="Admin"` | Global | — | ✓ | ✓ |

## 5. Coach area — `CoachController` (`api/coach`) — controller-level policy `Coach` (DB-backed: user must have `CoachId` and `IsActive`)

| # | Method | Route | Source | Service call | Auth | Rate limit | OpenAPI | Live |
|---|--------|-------|--------|--------------|------|-----------|---------|------|
| 30 | GET | `/api/coach/me` | `CoachController.Me` | `ICoachAreaService.GetMeAsync(CurrentUserId)` | Policy `Coach` | Global | ✓ | ✓ |
| 31 | GET | `/api/coach/trainees?courtId={guid}` | `CoachController.Trainees` | `ICoachAreaService.GetTraineesAsync` | Policy `Coach` | Global | ✓ | ✓ |
| 32 | GET | `/api/coach/attendance?sessionDate={yyyy-MM-dd}&courtId={guid}` | `CoachController.Attendance` | `ITrainingAttendanceService.GetForCoachAsync` | Policy `Coach` | Global | ✓ | ✓ |
| 33 | POST | `/api/coach/attendance` | `CoachController.RecordAttendance` | `ITrainingAttendanceService.RecordAsCoachAsync` | Policy `Coach` | Global | ✓ | ✓ |
| 34 | PATCH | `/api/coach/attendance/{attendanceId:guid}` | `CoachController.UpdateAttendance` | `ITrainingAttendanceService.UpdateAsCoachAsync` | Policy `Coach` | Global | ✓ | ✓ |
| 35 | POST | `/api/coach/trainees/{userId:guid}/points` | `CoachController.AdjustPoints` | `IUserProfileService.AdjustPointsAsCoachAsync` | Policy `Coach` | Global | ✓ | ✓ ¹ |

¹ Error paths (out-of-scope trainee → 404, etc.) verified live; the success path is covered by the service-layer test suite (55/55) rather than a live HTTP capture.

## 6. Notifications — `NotificationsController` (`api/notifications`) — controller-level `[Authorize]`

| # | Method | Route | Source | Service call | Auth | Rate limit | OpenAPI | Live |
|---|--------|-------|--------|--------------|------|-----------|---------|------|
| 36 | GET | `/api/notifications?unreadOnly={b}&take={n}` | `NotificationsController.GetMine` | `INotificationService.GetForUserAsync` | JWT (self) | Global | ✓ | ✓ |
| 37 | GET | `/api/notifications/unread-count` | `NotificationsController.GetUnreadCount` | `INotificationService.GetUnreadCountAsync` | JWT (self) | Global | ✓ | ✓ |
| 38 | PATCH | `/api/notifications/{id:guid}/read` | `NotificationsController.MarkAsRead` | `INotificationService.MarkAsReadAsync(id, CurrentUserId)` | JWT (self) | Global | ✓ | ✓ |
| 39 | PATCH | `/api/notifications/read-all` | `NotificationsController.MarkAllAsRead` | `INotificationService.MarkAllAsReadAsync` | JWT (self) | Global | ✓ | ✓ |
| 40 | DELETE | `/api/notifications/{id:guid}` | `NotificationsController.Delete` | `INotificationService.DeleteAsync(id, CurrentUserId)` | JWT (self) | Global | ✓ | ✓ |
| 41 | DELETE | `/api/notifications` | `NotificationsController.DeleteAll` | `INotificationService.DeleteAllAsync` | JWT (self) | Global | ✓ | ✓ |

## 7. Uploads — `UploadsController` (`api/uploads`)

| # | Method | Route | Source | Service call | Auth | Rate limit | OpenAPI | Live |
|---|--------|-------|--------|--------------|------|-----------|---------|------|
| 42 | POST | `/api/uploads/image?folder={courts\|coaches\|general}` | `UploadsController.UploadImage` | `IFileStorageService.SaveAsync` (multipart; 7 MB cap) | JWT + `Roles="Admin"` | `Uploads` (token bucket) | ✓ | ✓ |

## 8. Training registrations — `TrainingRegistrationsController` (`api/training-registrations`) — controller-level `[Authorize]`

| # | Method | Route | Source | Service call | Auth | Rate limit | OpenAPI | Live |
|---|--------|-------|--------|--------------|------|-----------|---------|------|
| 43 | POST | `/api/training-registrations` | `TrainingRegistrationsController.Create` | `IFileStorageService.SaveAsync` (payment proof + optional profile image) → `ITrainingRegistrationService.CreateAsync`; multipart, 12 MB cap | JWT (self) | `Uploads` (token bucket) | ✓ | ✓ |
| 44 | GET | `/api/training-registrations/mine` | `TrainingRegistrationsController.Mine` | `ITrainingRegistrationService.GetMineAsync` | JWT (self) | Global | ✓ | ✓ |
| 45 | GET | `/api/training-registrations?status={x}&userId={guid}` | `TrainingRegistrationsController.GetAll` | `ITrainingRegistrationService.GetAllAsync` | JWT + `Roles="Admin"` | Global | ✓ | ✓ |
| 46 | PATCH | `/api/training-registrations/{id:guid}/review` | `TrainingRegistrationsController.Review` | `ITrainingRegistrationService.ReviewAsync(id, CurrentUserId, …)` | JWT + `Roles="Admin"` | Global | ✓ | ✓ |
| 47 | PATCH | `/api/training-registrations/{id:guid}/payment` | `TrainingRegistrationsController.UpdatePayment` | `ITrainingRegistrationService.UpdatePaymentAsync` | JWT + `Roles="Admin"` | Global | ✓ | ✓ |

## 9. Training attendance — `TrainingAttendanceController` (`api/training-attendance`) — controller-level `[Authorize]`

> **Collision contract (updated 2026-11-05):** parallel attendance writes no
> longer lose with `409` — both the admin (`POST/PUT/PATCH` here) and coach
> (`POST/PATCH` in §5) endpoints return `200` and converge on a single row
> (last write wins). Overwrites are reported in the response: `overwrote`,
> `previousStatus`, `previousRecordedByUserId`, `previousRecordedByUserName`,
> `previousUpdatedAt`, plus the durable `firstRecordedByUserId`.
> `recordedByUserId` is always the last updater; `coachId` is the last
> writer's coach id (admin writes keep the registration's assigned coach).

| # | Method | Route | Source | Service call | Auth | Rate limit | OpenAPI | Live |
|---|--------|-------|--------|--------------|------|-----------|---------|------|
| 48 | GET | `/api/training-attendance?sessionDate={yyyy-MM-dd}&courtId={guid}` | `TrainingAttendanceController.Get` | `ITrainingAttendanceService.GetBySessionAsync` | JWT + `Roles="Admin"` | Global | ✓ | ✓ |
| 49 | GET | `/api/training-attendance/mine` | `TrainingAttendanceController.Mine` | `ITrainingAttendanceService.GetByUserAsync(CurrentUserId)` | JWT (self) | Global | ✓ | ✓ |
| 50 | GET | `/api/training-attendance/user/{userId:guid}` | `TrainingAttendanceController.GetByUser` | `ITrainingAttendanceService.GetByUserAsync(userId)` | JWT + `Roles="Admin"` | Global | ✓ | ✓ |
| 51 | POST | `/api/training-attendance` | `TrainingAttendanceController.Record` | `ITrainingAttendanceService.RecordAsync(CurrentUserId, …)` | JWT + `Roles="Admin"` | Global | ✓ | ✓ |
| 52 | PUT | `/api/training-attendance/{attendanceId:guid}` | `TrainingAttendanceController.Update` | `ITrainingAttendanceService.UpdateAsync` | JWT + `Roles="Admin"` | Global | ✓ | ✓ |
| 53 | PATCH | `/api/training-attendance/{attendanceId:guid}` | `TrainingAttendanceController.Patch` | `ITrainingAttendanceService.UpdateAsync` (same as PUT — PATCH↔PUT are equivalent by design) | JWT + `Roles="Admin"` | Global | ✓ | ✓ |

## 10. Minimal APIs & infrastructure endpoints (`Program.cs`)

| # | Method | Route | Source | Behavior | Auth | Rate limit | OpenAPI | Live |
|---|--------|-------|--------|----------|------|-----------|---------|------|
| 54 | GET | `/` | `app.MapGet("/", …)` | Returns `{ service: "KHub API", status: "Running", utc }` (200) | Anonymous | Global | ✓ | ✓ |
| 55 | GET | `/health` | `MapHealthChecks` + `AddHealthChecks().AddDbContextCheck<KHubDbContext>("sql-server")` (`DependencyInjection.cs`) | DB connectivity check; 200 healthy / unhealthy otherwise | Anonymous | Global | ✗ missing from OpenAPI | ✓ (200) |
| 56 | POST | `/hubs/notifications/negotiate` | auto-generated by `MapHub<NotificationHub>("/hubs/notifications")` | SignalR transport negotiation | **JWT required** (hub authorize; 401 anonymous — verified live) | Global | ✗ missing from OpenAPI | ✓ (401 anon) |
| 57 | WS | `/hubs/notifications` | `MapHub<NotificationHub>` (`KHub.Api/Hubs/NotificationHub.cs`, published via `INotificationPublisher`) | Real-time notification pushes to authenticated users | JWT | Global | ✗ missing from OpenAPI | ✗ not driven by the HTTP exercise script |

---

## Totals

| Metric | Count |
|--------|-------|
| Controller action endpoints (9 controllers) | 53 |
| Minimal-API / infrastructure endpoints (`GET /`, `/health`, negotiate, hub WS) | 4 |
| **Total registered HTTP endpoints** | **57** |
| Documented in `openapi.json` | 54 (all controller ops + `GET /`) |
| Missing from `openapi.json` | 3: `GET /health`, `WS /hubs/notifications`, `POST /hubs/notifications/negotiate` |
| Runtime-verified live (HTTP) | 55 of 56 HTTP endpoints (only `/hubs/notifications` WebSocket upgrade not driven by script; its negotiate counterpart verified 401 and the hub is covered by `SignalRNotificationPublisher` wiring + tests) |
| Method/route mismatches between source and OpenAPI | 0 |

### Policy summaries (from `Program.cs`)

- **Rate limiting** — global fixed window (default 180 req / 60 s, keyed by user id when authenticated, else client IP; 429 JSON with `Retry-After`); `Auth` sliding window 10/60 s per IP on `api/auth`; `Uploads` token bucket (4 tokens per 60 s, capacity 8) on the three multipart endpoints.
- **Output caching** — `CourtsCatalog` (tag `courts`) and `CoachesCatalog` (tag `coaches`, vary by `sportType`), expiry `Caching:CatalogOutputSeconds` clamped 10–3600 s (default 120 s); write paths evict by tag. Redis-backed when `ConnectionStrings:Redis` is configured.
- **Security middleware** — forwarded headers, HSTS (non-dev), HTTPS redirect, static-file headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`), CORS policy `Frontend` (origin allowlist incl. default `http://localhost:5173`, credentials allowed), Brotli/Gzip response compression.
- **Swagger** — enabled only when `Swagger:Enabled=true`; bearer security is declared globally, which also paints the two anonymous `api/auth` endpoints as bearer-authenticated (see `API_GAPS.md` §B).
