# K-HUB API — Gaps Analysis

**Audit date:** 2026-11-02 · Updated 2026-11-05 (attendance collision contract: parallel races are last-write-wins, no 409; overwrite report fields added to the attendance DTOs) · **Read-only audit** (no endpoint, service, or schema was changed; only new files were added under `docs/`).

This file separates the two kinds of "gaps" found by the audit:

- **§A — Missing backend functionality:** capabilities that do not exist in code (no route, no service, no schema support). Feature work is required.
- **§B — Missing documentation / contract defects:** capabilities that **do exist and work**, but are absent, incomplete, or misleading in `openapi.json` (mirrored as `docs/openapi.json`). Documentation work is required.
- **§C — Design notes:** intentional behaviors that look like gaps but are documented design decisions, plus consistency checks against the older root-level audit drafts.

All claims are verified against source and, where noted, live runtime captures.

---

## A. Missing backend functionality (no code exists)

These are **not** documentation problems — the backend genuinely cannot do them today. Each is backed by a source-level search that found no route or service support.

| # | Capability | Evidence from source | Impact |
|---|-----------|----------------------|--------|
| A1 | **No refresh-token flow** | `AuthService` issues only a single JWT from `LoginAsync`; no token entity, no `refresh` route, no rotation logic. | Long-lived client sessions force repeated logins after token expiry. |
| A2 | **No logout / token revocation** | No `api/auth/logout` route; no token blacklisting or `jti` store anywhere in `KHub.Infrastructure`. | Tokens are valid until their `exp` even after compromise; "logout" is client-side only. |
| A3 | **No `GET /api/auth/me`** | `AuthController` has only `register`/`login`. Identity parsing is scattered; `CoachController.Me` exists only for coaches. | Frontend has no generic "who am I / roles" bootstrap endpoint. |
| A4 | **No pagination on any list endpoint** | All list actions (`Courts.GetAll`, `Coaches.GetAll`/`GetAllForAdmin`, `ProfilesController.GetAll`, `TrainingRegistrations.GetAll`, `NotificationsController.GetMine` (non-paged list with only a `take` cutoff), attendance queries) return full arrays. `GetForUserAsync` caps via `take` but is offset-free. | Unbounded payloads as courts/users/registrations grow; no cursor/page contract for the frontend. |
| A5 | **No admin statistics/summary endpoints** | Nothing in `Program.cs` or controllers aggregates counts (registrations by status, revenue, attendance rates). Admin UI must compute stats client-side from full lists. | Dashboard work blocked or inefficient at scale. |
| A6 | **No roles management** | Roles come from a hardcoded set (`Admin`, `Coach`, `Trainee`) seeded/derived in the DB; no CRUD for roles and no route to change a user's roles. Existing role flags are only touched indirectly (coach link/unlink toggles a user's `CoachId`). | Role changes require direct DB edits. |
| A7 | **No user activate/deactivate route** | `CoachService.DeleteAsync` deactivates coaches and courts have soft delete, but there is no generic endpoint to enable/disable a *user account*; `ProfilesController.GetAll` returns active users only with no toggle. | Suspension of trainees requires manual DB intervention. |
| A8 | **Coach-facing trainee-points history getter exists in the service but has no route** | `IUserProfileService.GetCoachTraineePointsAsync` is implemented in `UserProfileService` and consumed by tests, but no controller action maps it. `CoachController` exposes point *adjustment* only. | Coaches cannot list per-trainee point histories without admin rights; dead service API. |
| A9 | **No admin "send notification" endpoint** | Notifications are created exclusively inside business flows (`NotificationService` methods invoked by registration review, coach linking, etc.). `INotificationPublisher` pushes to SignalR only. | Admins cannot broadcast a custom message through the API. |
| A10 | **`UserProfileSummaryDto` is unused** | Defined in `src/KHub.Application/Contracts/Profiles/` but referenced by no controller/service mapping. | Dead contract; risk of doc/tooling drift. |

*(Not gaps by absence of intent, but nothing scheduled: file management beyond upload — listing/deleting stored images — has no route either; `IFileStorageService` delete is only called internally on rollback/save-mismatch paths.)*

## B. Missing documentation & OpenAPI contract defects

Source: `openapi.json` statistics computed programmatically: **40 paths, 54 operations, 20 request bodies, 20 schemas, every operation documents exactly one response (`200`); one global security requirement (Bearer) with zero per-operation security.**

| # | Defect | Evidence | Effect |
|---|--------|----------|--------|
| B1 | **`GET /health` missing from OpenAPI** | Registered in `Program.cs` (`MapHealthChecks`), described in `API_ENDPOINT_INVENTORY.md` §10; verified live returning 200. | Monitoring/ops tooling cannot discover the probe. |
| B2 | **SignalR hub missing from OpenAPI** — both `WS /hubs/notifications` and its `POST /hubs/notifications/negotiate`. | `MapHub<NotificationHub>("/hubs/notifications")`; negotiate verified live (401 unauthenticated — auth enforced via JWT in the hub's map config). | Real-time features are completely undiscoverable from the contract; frontend devs must read source to learn the hub name and transport. |
| B3 | **Every operation documents only a bare `200`** (verified: 0/54 operations have any other status). | Controllers routinely return 400 (`{ error }`), 401, 403 (empty body), 404, and the global rate limiter returns 429 with a distinct problem-style body. All captured live. | The contract claims every call can only succeed; error-handling code paths in clients are guesswork (`429 Retry-After`, `409` concurrency messages, `403` empty-body distinction). |
| B4 | **No per-operation security** — one global `security: [{Bearer}]` requirement is stamped on all 54 operations. | Generated by `AddSecurityRequirement` in `Program.cs`; 0 operations carry a per-op `security` field. | Two wrong directions: `api/auth/register` and `api/auth/login` (and `GET /`) — verified anonymous — appear to require a token; while the *roles* requirements (`Admin` vs `Coach` policy vs plain JWT) — the actual enforcement differences across 40+ endpoints — are invisible. |
| B5 | **The 3 multipart endpoints have no real request schema.** | `POST /api/training-registrations`, `PUT /api/profiles/{userId}`, `POST /api/uploads/image` are consumed via `[FromForm]` view-models (`CreateTrainingRegistrationForm`, `UpdateUserProfileForm`, `IFormFile file` + query `folder`); verified `UpdateUserProfileForm` (and the other form types) are absent from `components.schemas` (20 schemas = JSON DTOs only). | The contract documents a `requestBody` without field names/types — required fields (`CourtId`, `PaymentProofImage`), file formats, and the 7 MB / 12 MB size caps are undocumented. |
| B6 | **No request/response examples.** | No `example` or `examples` anywhere in the export. | The live captures in `API_REFERENCE.md` had to be written from runtime captures rather than being derivable from the contract. |
| B7 | **Validation rules & formats absent.** | String enums (e.g., payment methods, attendance status) serialize as strings (verified) but mostly lack schema-level enum lists; `TimeOnly` fields require `HH:mm:ss` on input (verified live: the `HH:mm` form is rejected); date formats (`yyyy-MM-dd` query params) and email/password strength rules live only in services/`AttendanceSessionConstraint`. | Contract consumers send `HH:mm` and fail with no contract-level hint. |
| B8 | **No 401/403 enforcement descriptions for role-gated endpoints.** | `Authorize(Roles = "Admin")` on 30 controller actions and the DB-backed `Coach` policy on `api/coach` produce *identical* OpenAPI security metadata. Verified live: 401 without token, 403 with wrong role (empty body for 403). | Cannot tell from the document alone which endpoints an Authenticated non-admin may call. |

## C. Design notes — verified "looks like a gap, isn't one"

1. **`PATCH` and `PUT` are intentionally equivalent** on `api/training-attendance/{id}` — both actions call the same `ITrainingAttendanceService.UpdateAsync` (two controller actions exist, `Update` [PUT] and `Patch` [PATCH], identical bodies). This is a deliberate compatibility shim for the frontend, not incomplete work. Same file, lines 52–66.
2. **Payment transitions are deliberately unrestricted by design:** `UpdateTrainingPaymentRequest` patches amount fields in either order (verified live: clearing `AmountPaid` zeroes it, set-after-clear works) — the service trusts the admin reviewer to enter correct transitions rather than enforcing a payment state machine.
3. **Delete semantics differ per resource by design:** courts and coaches have soft delete (`DELETE /{id}`) plus guarded hard delete (`DELETE /{id}/permanent`, returns 400 when registrations exist — verified live with 204 then 400); notifications and coach-account links delete hard immediately. Consistent with source `CourtService`, `CoachService`, `NotificationsController`.
4. **Coach `experience` naming:** input DTO uses `experiences` (collection) while the public coach summary renders a comma-joined `experience` string — verified live. This asymmetry is intentional formatting, not a lost field.
5. **Consistency vs older drafts:** the previously untracked root-level `API_REFERENCE.md` (§14 "not implemented" table) predicted several of §A's findings (no refresh, no stats, no pagination) — its gaps list remains accurate; both `API_REFERENCE.md` and `API_INTEGRATION.md` at the repo root are outdated drafts superseded by `docs/` versions and can be archived.
6. **One methodological caveat for future re-audits:** a WebApplicationFactory/`IEndpointDataSource` probe failed with `Microsoft.Data.SqlClient` `PlatformNotSupportedException` (native SNI load in the TestServer process). Endpoint enumeration above relies on the runtime swagger export (proven byte-identical to source) plus direct source reads — adequate, but a future harness should resolve SNI or use `RemoveDbContextSupport` style isolation if full `EndpointDataSource` enumeration is wanted.
7. **Attendance parallel races are last-write-wins by design (updated 2026-11-05):** two parallel attendance writes on the same session — via the admin endpoints (`POST/PUT/PATCH /api/training-attendance`) or the coach endpoints (`POST/PATCH /api/coach/attendance*`) — both return `200` and converge on a single row; the loser re-applies its values on the winner's row in-process (duplicate-key catch → tracker clear → reload → overwrite). Overwrites are reported in the response: `overwrote`, `previousStatus`, `previousRecordedByUserId`, `previousRecordedByUserName`, `previousUpdatedAt`, plus the durable `firstRecordedByUserId` (new non-blocking FK column) added to `TrainingAttendanceDto` and `CoachAttendanceDto`. This is an intentional last-write-wins design — the response body carries the conflict record instead of a conflict status code. Only the rare fallback (losing insert cannot reconcile the row with its session key) still surfaces `409`.
