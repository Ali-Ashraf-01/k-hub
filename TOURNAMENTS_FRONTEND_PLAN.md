# Tournaments Frontend Plan (KHub.Api → React + Vite)

Status: **Approved — executing Phase 2 steps 1–2.**

Rev. 2026-11-14: reference updated to remove free tournaments — every tournament is paid (`entryFee > 0` + required `currency`, no backend default), every registration always sends payment data (`PaymentMethod` + `TransactionReference` + `PaymentProofImage` all required) and always awaits verification; `NotRequired` no longer exists in `TournamentPaymentStatus`.

Sources of truth (read in full; nothing invented beyond them):

- `backend-docs/TOURNAMENTS_API_REFERENCE.md` — endpoints (§4), core flows (§5), notification events (§6), field exposure (§7), uploads (§8), UI-mirrored business rules (§9), error catalogue (§2), status matrix (§3), Appendix A (live verification).
- `src/types/tournaments.ts` — DTO/enum field-name reference. The project stays plain JS/JSX; the types file is used as documentation (optionally via JSDoc `@type {import('../types/tournaments').TournamentDto}` annotations — comments only, no runtime import, nothing converted).

---

## 1. What exists today (inspection summary)

| Area | File(s) | Conventions to reuse |
|---|---|---|
| Routing | `src/App.jsx` | Flat `Routes`; guards `ProtectedRoute` (login), `AdminRoute` (admin → `/admin-denied`); pages imported from `src/pages/` |
| HTTP | `src/services/api.js` | `API_BASE_URL` from `VITE_API_BASE_URL` (default `http://localhost:5187` = reference HTTP dev profile); `ApiError {status, payload, retryAfter}`; `apiRequest` already: Bearer header, `FormData` passthrough (no Content-Type override), JSON otherwise, 401 → `khub:unauthorized` event, message from `payload.error ?? detail ?? title`, 429 + `Retry-After` |
| HTTP helpers | `src/services/apiClient.js` | `apiGet/apiPost/apiPut/apiPatch/apiDelete` with token from `localStorage("accessToken")` — used by `notificationService`, `uploadService` |
| Auth | `src/context/AuthContext.jsx` | `useAuth()` → `user`, `accessToken`, `isAuthenticated`, `isAdmin`; `hasRole(user, role)` |
| Notifications | `src/context/NotificationContext.jsx`, `src/pages/NotificationsPage.jsx` | REST list + unread count; SignalR hub `/hubs/notifications` with `accessTokenFactory`, event `NotificationReceived` → dedupe/prepend + refresh + dispatches window event `khub-notification-created`; card UI keyed by `type` (`success`/`danger`/`info`); clicking a notification marks read and `navigate(notification.link)` |
| i18n / RTL | `src/context/LanguageContext.jsx` | `t('ns.key')` with `ar`/`en`/`fr` namespaces (all three exist: lines 14/575/1137); Arabic-first copy, `dir="rtl"` |
| Lists/cards | `src/pages/CourtsPage.jsx`, `src/components/CourtCard.jsx` | hero (`eyebrow`/title/desc/stat card), `filter-bar` + `sport-tabs` + `search-box`, `cards-grid`, `empty-state` with retry, `btn btn-primary/btn-light` |
| Multipart forms | `src/pages/TrainingRegistrationPage.jsx` | payment-method radio cards (`InstaPay`, `VodafoneCash`), transaction reference input, proof upload with preview, `validateImageFile` (JPG/PNG/WEBP ≤ 5 MB) + `fileToOptimizedFile` compression, 12 MB total guard, error/success banners, submit disabled while sending |
| Admin screens | `src/pages/AdminTrainingRegistrationsPage.jsx`, `AdminDashboardPage.jsx`, `AdminExperience.css` | hero + `admin-stats-grid`/`admin-stat-card`, status `chip` meta maps, per-row action forms, quick-action cards on the dashboard |
| Sport art | `src/data/courts.js` | `getCourtImageForSport(sportType)` reusable for tournament card images (with a fallback) |
| Static images | `src/services/api.js` (`resolveBackendUrl`), `src/utils/imageUtils.js` (`resolveImageUrl`) | `/uploads/...` are **public static files** (§8) → plain `<img src>`; `ProtectedImage` (token-fetched) is for the *training* module only — tournament payment proofs do **not** need it |

Dev proxy (`vite.config.js`): `/api` and `/uploads` → API base; CORS in the API already allows `http://localhost:5173`.

---

## 2. Routes (added to `src/App.jsx`)

| Route | Guard | Page | Backed by |
|---|---|---|---|
| `/tournaments` | public | `TournamentsPage` | `GET /api/tournaments?sportType=` |
| `/tournaments/my-registrations` | `ProtectedRoute` | `MyTournamentRegistrationsPage` | `GET /api/tournament-registrations/mine`, `GET /api/tournament-teams/{tournamentId}/mine`, `POST /api/tournament-registrations/{id}/cancel` |
| `/tournaments/:slug` | public | `TournamentDetailsPage` | detail + participants + teams + public bracket + public leaderboard |
| `/tournaments/:slug/register` | `ProtectedRoute` | `TournamentRegisterPage` | `POST /api/tournament-registrations` (multipart) |
| `/tournaments/:slug/register-team` | `ProtectedRoute` | `TournamentTeamRegisterPage` | `POST /api/tournament-teams/{tournamentId}` (multipart) |
| `/admin/tournaments` | `AdminRoute` | `AdminTournamentsPage` | admin catalog, create/edit, lifecycle |
| `/admin/tournaments/:id` | `AdminRoute` | `AdminTournamentDetailPage` | registrations review, draw/bracket/results, points, audit |

Notes:
- React Router v6 ranks the static segment above `:slug`, but `my-registrations` is declared before the dynamic route anyway.
- Notification `link` values from the API are `/tournaments/{slug}` — they resolve against the detail route with **zero notification-pipeline changes**.

---

## 3. API service layer — new `src/services/tournamentService.js`

One function per documented endpoint, camelCase DTO passthrough (no renaming; mappers may only add derived display fields, like `catalog.js` does). Multipart keys use the exact documented names (ASP.NET form binding is case-insensitive; the training page already works with camelCase — we use the doc's PascalCase).

**Public (no token)**
| Function | Call |
|---|---|
| `getTournaments(sportType?)` | `GET /api/tournaments?sportType=` |
| `getTournamentBySlug(slug)` | `GET /api/tournaments/{slug}` |
| `getTournamentParticipants(slug)` | `GET /api/tournaments/{slug}/participants` |
| `getTournamentTeams(tournamentId)` | `GET /api/tournament-teams/{tournamentId}` |
| `getPublicBracket(slug)` | `GET /api/public/tournaments/{slug}/bracket` |
| `getPublicLeaderboard(slug)` | `GET /api/public/tournaments/{slug}/leaderboard` |

**User**
| Function | Call |
|---|---|
| `registerIndividual(formData)` | `POST /api/tournament-registrations` — fields `TournamentId`, `ParticipantName`, `Phone?`, `PaymentMethod` (required), `TransactionReference` (required), `PaymentProofImage` (required) |
| `getMyRegistrations()` | `GET /api/tournament-registrations/mine` |
| `cancelMyRegistration(id)` | `POST /api/tournament-registrations/{id}/cancel` |
| `registerTeam(tournamentId, formData)` | `POST /api/tournament-teams/{tournamentId}` — `TeamName`, `Members[i].FullName`, `Members[i].Phone?`, `Members[i].UserId?`, `ContactPhone?`, payment fields |
| `getMyTeam(tournamentId)` | `GET /api/tournament-teams/{tournamentId}/mine` |

**Admin** (all token-required; ⚡ = dangerous-operations endpoints, plain calls — the API enforces the policy)
| Function | Call |
|---|---|
| `getAdminTournaments(status?)` | `GET /api/tournaments/admin?status=` |
| `createTournament(body)` | `POST /api/tournaments` |
| `updateTournament(id, body)` | `PUT /api/tournaments/{id}` |
| `publishTournament(id)` | `POST /api/tournaments/{id}/publish` |
| `closeTournament(id)` | `POST /api/tournaments/{id}/close` |
| `reopenTournament(id, body?)` | `POST /api/tournaments/{id}/reopen` ⚡ |
| `cancelTournament(id, body?)` | `POST /api/tournaments/{id}/cancel` ⚡ |
| `getAdminRegistrations(id, filters)` | `GET /api/tournaments/{id}/registrations?status=&paymentStatus=` |
| `getTournamentAudit(id)` | `GET /api/tournaments/{id}/audit` |
| `verifyPayment(registrationId, body?)` | `POST /api/tournament-registrations/{id}/payment/verify` |
| `rejectPayment(registrationId, body?)` | `POST /api/tournament-registrations/{id}/payment/reject` |
| `approveRegistration(registrationId, body?)` | `POST /api/tournament-registrations/{id}/approve` ⚡ |
| `withdrawRegistration(registrationId, body?)` | `POST /api/tournament-registrations/{id}/withdraw` ⚡ |
| `disqualifyRegistration(registrationId, body?)` | `POST /api/tournament-registrations/{id}/disqualify` ⚡ |
| `performDraw(id)` | `POST /api/tournaments/{id}/draw` |
| `redraw(id, reason)` | `POST /api/tournaments/{id}/draw/redraw` ⚡ (reason required) |
| `getAdminBracket(id)` | `GET /api/tournaments/{id}/bracket` |
| `recordMatchResult(matchId, body)` | `POST /api/tournament-matches/{matchId}/result` |
| `getAdminLeaderboard(id)` | `GET /api/tournaments/{id}/leaderboard` |
| `getPointsLedger(id)` | `GET /api/tournaments/{id}/points` |
| `adjustPoints(id, body)` | `POST /api/tournaments/{id}/points/adjust` ⚡ |
| `reversePointsEntry(id, entryId, reason)` | `POST /api/tournaments/{id}/points/{entryId}/reverse` ⚡ |
| `updatePointsConfig(id, body)` | `PUT /api/tournaments/{id}/points/config` |

Service-layer helpers in the same file:
- `requireArray` guard (catalog.js pattern) for every list endpoint.
- `describeTournamentError(error)` — translates `ApiError` into Arabic UI text: reads `error.payload.error/detail/title` (done by `api.js` already), flattens `ValidationProblemDetails.errors` (`payload.errors` — PascalCase JSON keys / camelCase form keys) into a single message, maps the §2 409 catalogue to friendly copy, and 403 (empty body) → "غير مسموح لك بتنفيذ هذا الإجراء".
- FormData builders: `buildIndividualRegistrationForm(...)` and `buildTeamRegistrationForm(...)` (indexed `Members[i]` keys) so pages stay declarative. Proof files go through `validateImageFile` + optional `fileToOptimizedFile` (same as training flow; keeps ≤ 5 MB and readable).

---

## 4. State handling

**New `src/context/TournamentContext.jsx`** (thin; follows AuthContext/NotificationContext patterns):
- `tournaments` — public list cache + `refreshTournaments()` (survives navigation between list ↔ detail; output-cached 120 s server-side, so we don't re-poll aggressively).
- `myRegistrations` — `GET .../mine` on login; `refreshMyRegistrations()`.
- `upsertRegistration(updated)` — replace-by-id after submit/cancel.
- **SignalR-adjacent integration:** listens for the existing `khub-notification-created` window events whose `sourceType` starts with `tournament-` (`PaymentConfirmed`, `PaymentRejected`, `RegistrationCancelled`, `Approved`, `Withdrawn`, `Disqualified`, `Draw`, `Pending`) → `refreshMyRegistrations()` (debounced). This is the only wiring needed; the push pipeline itself is untouched.
- Guards everything on `accessToken`; clears on logout (same as NotificationContext).

**Everything else stays page-local** (detail tabs, admin queues) — fetched on mount + after mutations, exactly like `AdminTrainingRegistrationsPage`.

---

## 5. Display utilities — new `src/utils/tournamentDisplay.js`

Single home for the §9 rules and status maps (used by cards, detail, forms, admin):
- Status → `{ chipClass, label }` maps: `tournamentStatusMeta`, `registrationStatusMeta`, `paymentStatusMeta`, `participationStatusMeta`, `matchStatusMeta` (chip classes reuse the existing `chip success/warning/danger-chip/muted-chip` vocabulary).
- `isRegistrationWindowOpen(tournament, now)` — `status === "RegistrationOpen"` **and** `now ∈ [registrationOpensAt ?? -∞, registrationDeadline ?? +∞]` (client clock; server re-checks — §9.1, status string alone is not time-gated).
- `isFull(tournament)` — `usedCapacity >= maxParticipants` when `maxParticipants != null`.
- `registrationEntryRoute(tournament)` — Individual → `/tournaments/{slug}/register`, Team → `/tournaments/{slug}/register-team`.
- `formatMoney(amount, currency)` — JSON number with 2 decimals + ISO currency (`100.00 EGP` → `100 ج.م` for ar / `100 EGP` for en).
- `formatDateTimeOffset(value, language)` — `new Date(x)` parsing (accepts `+00:00` + 7 fractional digits), `Intl.DateTimeFormat("ar-EG"/"en-US")`.
- Countdown helper for the deadline (detail + cards).

---

## 6. Pages — behavior specs

### 6.1 `TournamentsPage` (public list)
- Hero + sport filter tabs (distinct `sportType` values from the fetched list, like CourtsPage) + client-side search.
- Cards (`TournamentCard`): sport image (`getCourtImageForSport` fallback), status chip, participation type, entry fee + currency (always > 0 — no free label), capacity `usedCapacity/maxParticipants` (unlimited when `maxParticipants: null`), registration window + deadline countdown.
- Register button per §3 matrix: visible only when the window is open and not full (route per participation type); Draft never appears publicly (server 404s drafts).
- Empty / loading / error-with-retry states (`empty-state`).

### 6.2 `TournamentDetailsPage` (public detail)
- `GET /api/tournaments/{slug}`; 404 → "البطولة غير متاحة" state.
- Header: title, sport, format (`Knockout`), participation type, status chip, fee, capacity, window + countdown, `startsAt`, `rulesText`.
- CTA logic: window open + not full + (not already registered) → Register button (route by type). Already pending/approved → status badge + link to `/tournaments/my-registrations` (from `myRegistrations`, plus `getMyTeam(tournamentId)` for Team tournaments). Cancelled → full-width banner (§6 event: `RegistrationCancelled` tournament-cancelled copy).
- Lazy tabs (fetch on first open): **Overview** (rules), **Participants** (`.../{slug}/participants`), **Teams** (`/api/tournament-teams/{tournamentId}` — approved teams only), **Bracket** (public bracket; empty `rounds` → "لم يتم إجراء القرعة بعد" shell, never an error), **Leaderboard** (public; `placement` only when `completed`).

### 6.3 `TournamentRegisterPage` (individual, protected)
- Pre-checks (client mirrors §9, server re-checks): window/capacity/type; `participationType !== "Individual"` → redirect to team page; existing Pending/Approved registration → info state, no form.
- All tournaments are paid (§5.2 — no free branch exists): name (≤150) + phone (≤30) + payment method radio cards (`InstaPay`/`VodafoneCash`) + `TransactionReference` (≤150) + proof upload (preview, `validateImageFile`, optional compression, ≤5 MB). The payment block is **always** shown and its three fields are always required.
- Submit → `registerIndividual` → success screen with the returned badges: `Pending`/`ProofUploaded` = "بانتظار مراجعة الدفع" (there is no auto-approve path); then link to my-registrations.
- Errors via `describeTournamentError`: e.g. 409 duplicate active → "أنت مسجل بالفعل"; capacity → disable form; window → countdown note.

### 6.4 `TournamentTeamRegisterPage` (captain, protected)
- Same gating; requires `participationType === "Team"`.
- Team name (≤150) + member rows (`TournamentMembersEditor`: name required 2–150, unique; phone ≤30; no account-link picker in v1 — `Members[i].UserId` is optional/informational, skip for now) + contact phone + payment block (always shown — tournaments are never free).
- Submit `registerTeam` (indexed keys). Response is the **team**, not a registration — show "تم إرسال طلب الفريق" + poll/display via `getMyTeam` on the my-registrations page.
- 409 hints: duplicate team name → rename prompt; second team per captain → "لديك فريق بالفعل".

### 6.5 `MyTournamentRegistrationsPage` (protected)
- `getMyRegistrations()` list: tournament title (link to detail), status/payment/participation chips, method + reference (own view is allowed to show them — §7), `amountDue/amountPaid`, proof thumbnail (`<img src={resolveImageUrl(paymentProofImageUrl)}>`), timestamps.
- Cancel button only while `status === "Pending"` (§9.6) with confirm dialog; on success update row via `upsertRegistration`. Rejected rows show the reason text from the matching notification (§5.1 step 7) and a "سجّل من جديد" affordance while the window is open.
- For team tournaments: `getMyTeam(tournamentId)` card (captain view) with `registrationStatus`; 404 (`Team was not found.`) → empty state, not an error.
- Auto-refresh on tournament notifications (context listener).

### 6.6 `AdminTournamentsPage` (admin)
- `GET /api/tournaments/admin?status=` with status filter chips + stat cards (Draft/Open/Closed/Ongoing counts).
- **Create form** (`CreateTournamentRequest` exact fields): title, description, sportType (text, e.g. "Padel"), `format: "Knockout"` fixed, participationType select, min/maxParticipants, min/maxTeamSize (Team only, min ≤ max, max ≤ 50), **entryFee required > 0** (server: `Entry fee must be greater than zero.`), **currency required** (max 10 chars; no backend default — the form UI pre-fills `"EGP"` only), `registrationOpensAt`/`registrationDeadline`/`startsAt` (datetime-local inputs; deadline > opens, starts ≥ deadline — §4.4 validations), `thirdPlaceMatchEnabled`, rulesText, optional slug.
- **Edit** (`UpdateTournamentRequest`): disabled per status — while `Draft` full edit; after publish structural fields (format/participationType) and shrink-capacity disabled (409s documented); unlock "limited edit" while open.
- **Lifecycle buttons per §3 matrix:** Publish (Draft), Close (RegistrationOpen), Reopen ⚡ (RegistrationClosed, optional new deadline), Cancel ⚡ (non-terminal, required-reason textarea + typed confirm). Success → refreshed DTO.
- Row link → `/admin/tournaments/{id}`.

### 6.7 `AdminTournamentDetailPage` (admin) — tabs
1. **Registrations** — `getAdminRegistrations(id, {status, paymentStatus})`; rows: participant name/email, team, status + payment + participation chips, method, reference, `amountDue`, **proof image** (`<img src={resolveBackendUrl(paymentProofImageUrl)}>` — static, no auth) with click-to-open; note fields. Actions gated by current status (§2 catalogue):
   - `paymentStatus === "ProofUploaded"` → **Verify** (`paymentNote?`) / **Reject** (`reviewNote?` — becomes the captain's safe reason).
   - `status === "Pending"` → **Approve / waiver** ⚡ (skips payment → `Waived`).
   - `status === "Approved"` → **Withdraw** ⚡ (idempotent); `participationStatus === "Active"` → **Disqualify** ⚡. Disabled on Completed/Cancelled tournaments.
2. **Bracket & results** — before first draw: `getAdminBracket` 404 ("No draw has been performed…") → draw-first empty state + **Perform draw** (only when `RegistrationClosed`; below-minimum → exact 409 copy shown). After draw: admin bracket with ids/feeder slots; **Redraw** ⚡ with required reason (enabled only while `Ongoing` with no results — otherwise disabled per §2). Match rows: `Pending` (feeder) / `Ready` / `Completed` / `Walkover` / `Cancelled` (superseded versions) with `tieBreakNote`.
3. **Result entry** (`MatchResultForm`, in the bracket tab) — for `Pending/Ready` matches: scores A/B, or walkover mode (no scores + winner select from the two participants), optional note; ties: winner select always offered (server enforces `AdminMustDecide` vs `SecureCoinToss`). Decided matches: show result; correction allowed only while `Ongoing` (winner-changing corrections may 409 with the DT8 message — surfaced verbatim). Completion has **no flag in the response** — the page re-fetches the tournament and shows the status flip to `Completed` (§4.4 #18).
4. **Points** — config form (`PUT /api/tournaments/{id}/points/config`; fields with "off = 0/null" semantics; **frozen after the draw** → 409 → lock form); admin leaderboard (adds `registrationId`); ledger (`GET /api/tournaments/{id}/points`) with **Adjust** ⚡ (radio: registration or team recipient — exactly one; integer amount ≠ 0; note) and **Reverse** ⚡ per row (required reason; reversing `PlacementAward` allowed; double-reverse 409 surfaced).
5. **Audit** — `GET /api/tournaments/{id}/audit`, newest first, `action` + actor + details.

---

## 7. Components (new, flat under `src/components/` per repo convention)

| Component | Purpose |
|---|---|
| `TournamentCard.jsx` | list card (mirrors `CourtCard` markup/classes) |
| `TournamentStatusChip.jsx` | status → chip, labels from `tournamentDisplay` |
| `TournamentBracket.jsx` | rounds → match columns; props `{bracket, variant: "public" | "admin"}` (admin adds ids/winner-picker hooks); handles empty `rounds`, third-place round, walkover/cancelled states, `tieBreakNote` |
| `TournamentLeaderboard.jsx` | position / name / points / placement table |
| `TournamentMembersEditor.jsx` | team member rows → `Members[i]` form keys, client-side uniqueness + size bounds (`minTeamSize ?? 1 … maxTeamSize ?? 50`) |
| `MatchResultForm.jsx` | result / walkover / correction entry (admin) |

Each with a small co-located CSS file only where the global tokens don't already cover it (bracket grid definitely needs one).

---

## 8. Notifications integration (phase 4)

- **No changes required** to `NotificationContext` / `NotificationsPage` / SignalR — the pipeline is generic and already receives tournament events (`sourceType: "tournament-registration" | "tournament-draw"`); `type` (`success`/`danger`/`info`) already drives card styling; `link: "/tournaments/{slug}"` navigates to the new detail route.
- Additions: the `TournamentContext` listener (refresh my-registrations on push) and a small display nicety on the detail page for the "tournament cancelled by admin" banner when `status === "Cancelled"`.
- Explicitly **not** built: anything for the reserved `PaymentFailed` event (rendered generically if it ever arrives), no notification-filter UI.

---

## 9. i18n & styling

- `LanguageContext.jsx`: new `tournaments: {...}` namespace added under **ar** (source of truth, Arabic-first), **en**, and **fr** (lines 14/575/1137): nav link, list, detail, tabs, register (individual/team), my-registrations, bracket/leaderboard, admin (catalog/lifecycle/review/bracket/points/audit) keys, status labels.
- All pages `dir`-aware like CourtsPage (`dir={language === 'ar' ? 'rtl' : 'ltr'}`), Arabic copy in `t()` keys — no hard-coded strings except the existing pattern's exceptions.
- Reuse global tokens: `page section`, `btn`, `chip`, `empty-state`, `cards-grid`, `filter-bar`, `search-box`, `eyebrow`, `courts-hero`, `admin-stats-grid`, `admin-stat-card`, `profile-error`, `registration-*` form styles (from `TrainingRegistrationPage.css` classes already global-ish via that import — new pages get their own CSS importing the same class vocabulary where needed).

---

## 10. File-by-file change list

**New (20)**
| File | Role |
|---|---|
| `src/services/tournamentService.js` | all endpoints + mappers + error/FormData helpers |
| `src/utils/tournamentDisplay.js` | status maps + §9 rule helpers + formatters |
| `src/context/TournamentContext.jsx` | public list + my registrations + notification-driven refresh |
| `src/pages/TournamentsPage.jsx` + `TournamentsPage.css` | public list |
| `src/pages/TournamentDetailsPage.jsx` + `TournamentDetailsPage.css` | public detail + lazy tabs |
| `src/pages/TournamentRegisterPage.jsx` + `TournamentRegisterPage.css` | individual registration (shared form styles for both register pages) |
| `src/pages/TournamentTeamRegisterPage.jsx` | team registration (reuses the register CSS) |
| `src/pages/MyTournamentRegistrationsPage.jsx` + `MyTournamentRegistrationsPage.css` | my registrations + cancel + my team |
| `src/pages/AdminTournamentsPage.jsx` + `AdminTournaments.css` | admin catalog + create/edit + lifecycle |
| `src/pages/AdminTournamentDetailPage.jsx` | admin manage (registrations/bracket/results/points/audit; reuses `AdminTournaments.css` + `AdminExperience.css`) |
| `src/components/TournamentCard.jsx` | card |
| `src/components/TournamentStatusChip.jsx` | chip |
| `src/components/TournamentBracket.jsx` + `TournamentBracket.css` | bracket rendering (public + admin) |
| `src/components/TournamentLeaderboard.jsx` | leaderboard table |
| `src/components/TournamentMembersEditor.jsx` | member rows editor |
| `src/components/MatchResultForm.jsx` | result/walkover form |

**Modified (4)**
| File | Change |
|---|---|
| `src/App.jsx` | 7 new routes + imports (public ×3, protected ×3, admin ×2 — 7 pages) |
| `src/components/Navbar.jsx` | `NavLink` "البطولات / Tournaments" → `/tournaments`; admin cluster link → `/admin/tournaments` |
| `src/context/LanguageContext.jsx` | `tournaments` namespace ×3 languages |
| `src/pages/AdminDashboardPage.jsx` | quick-action card → `/admin/tournaments` |

**Touched but unchanged (verification only)**
`src/context/NotificationContext.jsx`, `src/pages/NotificationsPage.jsx`, `src/services/api.js`, `src/services/apiClient.js`, `src/styles.css`, `src/types/tournaments.ts` (documentation reference; stays TS, nothing converted).

---

## 11. Out of scope (per the reference — will not be built)

Round-robin/group UI (§10 — only `Knockout` exists) · online payments/refunds (`PaymentFailed`/`Refunded` reserved) · draw seeding/ordering controls (§9.10 — none exist server-side) · admin "cancel registration" endpoint (doesn't exist by design) · pagination (none) · rejected-registration editing (users re-register) · member account-link picker (`Members[i].UserId` informational; skip in v1).

---

## 12. Phase 2 execution order & verification (after approval)

1. **Service layer** — `tournamentService.js` + `tournamentDisplay.js` + `TournamentContext.jsx` (+ context mount in `main.jsx` if needed) → `pnpm build` (imports/syntax) + hit each endpoint once against the dev API.
2. **Public pages** — list, detail (+ tabs), components, routes, navbar → build + smoke on `pnpm dev`.
3. **User flows** — individual register, team register, my-registrations, cancel → build + smoke (paid tournament with proof upload, reject/re-register path).
4. **Notifications** — verify live: push arrives via existing SignalR, card renders, link navigates, my-registrations auto-refresh.
5. **Admin pages** — catalog/lifecycle → review → draw → results → points (+ audit) → build + smoke.

Errors are fixed within each step before moving on; no step starts until the previous one builds cleanly.

---

**Approval request:** reply with approval (or amendments). Phase 2 begins only after your go-ahead, in the order above.
