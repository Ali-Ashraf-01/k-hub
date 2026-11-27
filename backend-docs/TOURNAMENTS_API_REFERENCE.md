# KHub Tournaments — Frontend API Reference

> **Audience:** the React + Vite frontend consuming `KHub.Api`.
> **Source of truth:** the implemented controllers, request/response DTOs, enums and policies in this repository. Swagger is disabled (`Swagger:Enabled=false`), so this document and `frontend-types.ts` are the contract.
> Scope: the tournaments module + the shared pieces the frontend needs for it (auth, notifications, uploads). Courts/coaches/training endpoints are documented in [`docs/API_REFERENCE.md`](../API_REFERENCE.md).
>
> **Document status (2026-11-18):** every tournament endpoint added by the groups/feed/dashboard work is covered here from the code. The last live end-to-end verification was 2026-11-13 (Appendix A, still accurate for the pieces it covered); the 2026-11-18 additions were checked with a 6-call scratch-database smoke test (Appendix B). No live verification was run against the shared API for this revision.

---

## 1. Overview

### Base URLs

| Profile | URL |
|---|---|
| HTTP (Development) | `http://localhost:5187` |
| HTTPS (Development) | `https://localhost:7187` |

`UseHttpsRedirection` is active; on the HTTPS profile, plain-HTTP calls redirect (307) to HTTPS. In Development both profiles work; prefer `https://localhost:7187` in the browser.

### Auth scheme

- **JWT Bearer.** `Authorization: Bearer <accessToken>` on every non-public request.
- Token: symmetric-key JWT, issuer `KHub.Api`, audience `KHub.Client`, **120-minute expiry** (`Jwt:ExpirationInMinutes`, +1 min clock skew).
- Roles: `Admin`, `User` (role claim, standard `http://schemas.microsoft.com/ws/2008/06/identity/claims/role`). User id lives in the standard nameidentifier claim — the frontend never needs it; the token is opaque.
- Login endpoints: `POST /api/auth/register`, `POST /api/auth/login` → `AuthResponse { accessToken, expiresAt, … }`.
- **SignalR** authenticates with the same JWT via `?access_token=<token>` on the hub URL (see §7).

### CORS

Policy **`Frontend`**: `AllowAnyHeader()`, `AllowAnyMethod()`, `AllowCredentials()`. Allowed origins come from `Cors:AllowedOrigins` — currently `http://localhost:5173` (the Vite default) and `https://basel-six.vercel.app`. For the dev React app use `http://localhost:5173` or add your origin to that list. Because credentials are allowed, the exact origin is echoed; fetch/axios must use `credentials: "include"` semantics only if cookies are used (JWT is header-based; SignalR websockets need `withCredentials: true`).

### Common headers

| Header | Value |
|---|---|
| `Authorization` | `Bearer <accessToken>` (all non-public endpoints) |
| `Content-Type` | `application/json` for JSON bodies; **`multipart/form-data`** for registration + upload endpoints (let the browser set the boundary) |
| `Accept` | `application/json` |

Every response also carries security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`).

### Formats & conventions

| Concern | Convention |
|---|---|
| Date/time | **ISO 8601 `DateTimeOffset` with offset** (e.g. `2026-11-13T09:05:18.123+02:00`). UTC renders with a `+00:00` offset (not `Z`) and may carry 7 fractional digits: `2026-11-13T18:28:42.2662282+00:00`. Parse with `new Date(x)` — it accepts both. Compare/sort client-side; never construct `Date` from seconds. |
| Currency | `decimal` serialized as a JSON **number always carrying 2 decimals** (`100.00`, `70.00`, `0.00`), paired with an ISO currency string (`currency: "EGP"` — per-tournament, no server default). Never format server-side. |
| Enums | Serialized as **strings** (`JsonStringEnumConverter`), e.g. `"RegistrationOpen"`. Numeric values are listed in §3 for reference only. |
| `null` | Omitted from responses (`DefaultIgnoreCondition.WhenWritingNull`) — treat missing fields as nullable. |
| Pagination | **None** on list endpoints. The feed and global rankings take `take` (see their endpoint sections; both clamp to 1–100). Notifications clamp to 1–200. |
| Filtering | `GET /api/tournaments?sportType=Padel`; `GET /api/tournaments/admin?status=RegistrationOpen`; `GET /api/tournaments/{id}/registrations?status=Pending&paymentStatus=ProofUploaded`. |
| Sorting | Fixed server-side: participants by approval/creation order, teams by `Name`, notifications by `CreatedAt` desc, audit trail by `CreatedAt` desc, leaderboard by points desc → name asc, bracket by round/slot, upcoming fixtures by `scheduledAt` asc, recent fixtures newest first, feed by `sequenceNumber` asc. |
| Caching | Public catalog/detail/participants/groups/fixtures/dashboard/bracket/leaderboard/player-profile responses are output-cached **120 s** (`Caching:CatalogOutputSeconds`, clamped 10–3600), tag `tournaments`. Global rankings are cached **60 s** (`Caching:TournamentsRankingsOutputSeconds`, clamped 15–600). The public feed is cached **15 s** (`Caching:TournamentsFeedOutputSeconds`, clamped 5–60). Mutations evict the shared `tournaments` tag. Expect short staleness after a mutation. |

### Rate limits (429 on breach)

| Bucket | Scope | Limit |
|---|---|---|
| Global | per user id or IP | 180 requests / 60 s, fixed window |
| `Auth` | per IP (`/api/auth/*`) | 10 requests / 60 s, sliding |
| `Uploads` | per user id or IP (registration + uploads) | token bucket: max 8 tokens, +4 tokens / 60 s |

```json
{ "title": "Too many requests", "status": 429, "detail": "You have sent too many requests. Please try again later.", "retryAfterSeconds": 60 }
```

---

## 2. Error contract

Four response shapes exist:

**A. Service errors (most business rules)** — `{ "error": "<message>" }` with `400` (default / `validation`), `404` (`not_found`), `409` (`conflict`). `forbidden` maps to `403` with an **empty body**.

**B. Profile gate** — individual registration and manual roster add return **400** with a machine-readable code:

```json
{
  "error": "Your account needs a display name and a profile photo before registering for tournaments.",
  "code": "profile_incomplete"
}
```

Route the user to their profile page on `code === "profile_incomplete"`. (Manual add uses the message `The participant account needs a display name and a profile photo before being added.` with the same code.)

**C. Model-validation errors** (`[ApiController]` automatic) — RFC 7807 `ValidationProblemDetails`:

```json
{
  "type": "https://tools.ietf.org/html/rfc9110#section-15.5.1",
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": { "Title": ["The Title field is required."] },
  "traceId": "…"
}
```

**D. Framework errors** — 401 (no/invalid token; **empty body**), 500 `ProblemDetails { title, detail, traceId, instance }`, 409 concurrency `{ "error": "The data was modified by another request. Please reload and try again.", "traceId": "…" }`, 429 rate limit (above).

`traceId` is included on 500/409-framework responses and on every `ValidationProblemDetails`; surface it to users when reporting issues. Shape-C key casing differs by binder: **PascalCase** for JSON-body validation (`"errors": { "Title": [...] }`) and **camelCase** for form binding (`"errors": { "file": [...] }`). A JSON POST with no body at all yields `"errors": { "request": ["The request field is required."] }`.

### Error catalogue the UI must handle (tournaments module)

| HTTP | `error` message (exact) | When | UI hint |
|---|---|---|---|
| 404 | `Tournament was not found.` | bad id/slug (drafts look "not found" publicly) | "Tournament unavailable" |
| 409 | `Registration is not open for this tournament.` | registering outside the window/state | hide/disable register form |
| 409 | `Registration has not opened yet for this tournament.` | before `RegistrationOpensAt` | countdown |
| 409 | `The registration deadline has passed for this tournament.` | effectively unreachable — the lazy close runs during the register request's own load, so users get `Registration is not open…`; a detail GET shows `RegistrationClosed` | countdown zero |
| 409 | `The roster is locked by the administrator.` | register or self-cancel while `rosterLockedAt` is set | hide registration/cancel actions |
| 409 | `This tournament accepts team registrations only.` | individual register on a Team tournament | route to team flow |
| 409 | `This tournament accepts individual registrations only.` | team register on an Individual tournament | route to individual flow |
| 409 | `You already have an active registration for this tournament.` | duplicate active registration | "You're already registered" |
| 409 | `The tournament capacity is full.` | `usedCapacity == maxParticipants` | waitlist note / disable |
| 409 | `A team with this name already exists in this tournament.` | duplicate normalized team name | rename prompt |
| 409 | `You already manage a team in this tournament.` | second team per captain | "You already have a team" |
| 400 | `You must acknowledge that names and photos are public.` | `AcknowledgedPublicProfile` false / omitted | require the consent checkbox |
| 400 | `Your account needs a display name and a profile photo before registering for tournaments.` + `code: "profile_incomplete"` | individual account lacks `fullName` or profile photo | route to profile |
| 400 | `The participant account needs a display name and a profile photo before being added.` + `code: "profile_incomplete"` | manual roster add of an incomplete account | route to profile |
| 400 | `A team photo is required.` | team registration without `TeamPhoto` | require the photo field |
| 409 | `This payment transaction reference has already been used.` | reused transfer reference (global, across tournaments) | "Reference already used" |
| 400 | `Payment transaction reference is required.` / `Payment proof image is required.` / `A payment method is required.` | incomplete paid registration | form validation |
| 400 | `Tournament registration supports InstaPay or Vodafone Cash only.` | payment method outside the allow-list (config-driven) | method dropdown from app config |
| 400 | `A valid team name is required.` / `Team name cannot exceed 150 characters.` | team name rules | inline validation |
| 400 | `A team must have between {min} and {max} members.` | team size out of bounds | member-count hint |
| 400 | `A member name is duplicated in the team.` / `A member account is duplicated in the team.` | duplicate members | member editor |
| 409 | `A member with this name is already registered in another team of this tournament.` / `A member account is already registered in another team of this tournament.` | cross-team member duplicates | member editor |
| 403 | — (**empty body**, always) | admin-only actions with a User token; acting on someone else's registration | toast "Not allowed" |
| 404 | `Registration was not found.` | wrong registration id | — |
| 409 | `Only pending registrations can be cancelled.` | cancelling after approval | hide Cancel once approved |
| 409 | `The payment proof is not awaiting verification.` | verify/reject on a registration not in `ProofUploaded`/`Verified` | refresh list |
| 409 | `The tournament is cancelled.` | verifying against a cancelled tournament | — |
| 409 | `The payment amount or currency does not match the tournament.` | tampered proof data | — |
| 409 | `The payment proof image is missing.` | proof URL lost | ask for re-upload |
| 409 | `Only pending registrations can be approved.` / `Only approved registrations can be withdrawn.` / `Only active participants can be disqualified.` | admin action on wrong status | disable by current status |
| 409 | `The tournament already ended; withdrawal is no longer possible.` / `…disqualification is no longer possible.` / `The tournament already ended.` | admin action on `Completed`/`Cancelled` | disable |
| 400 | `A reason is required to remove a participant.` | withdraw/disqualify without `reviewNote` | require textarea |
| 409 | `Tournament details can no longer be edited in the current status.` | editing after publish (limited fields still editable while open) | lock form |
| 409 | `Maximum participants can only be increased while registration is open.` | shrinking capacity mid-registration | — |
| 409 | `Only draft tournaments can be published.` / `Only tournaments with open registration can be closed.` / `Only closed tournaments can be reopened before the draw.` / `A re-draw is only possible while the tournament is ongoing.` / `The tournament is already in a terminal state.` | lifecycle guards | status-driven buttons |
| 409 | `Registration deadline must be in the future before publishing.` / `Registration deadline must be in the future.` / `Registration deadline must be after the opening time.` / `Start date cannot be before the registration deadline.` | schedule validation | date pickers |
| 409 | `Not enough eligible participants to perform the draw ({n} of {min} required). No draw rows were created.` | draw below minimum | "Need more participants" |
| 409 | `The draw can only be performed while registration is closed.` | wrong draw timing | — |
| 409 | `The qualification settings do not fit {n} participants: …` | group config cannot produce valid groups/qualifiers for the roster | open the groups config |
| 404 | `No draw has been performed for this tournament yet.` | admin bracket before the first draw | draw-first empty state |
| 409 | `No active draw exists to replace.` | redraw without a draw | — |
| 409 | `The draw can no longer be replaced because match results already exist. Cancel the tournament instead.` | redraw with results | disable redraw |
| 409 | `The knockout stage already exists; qualifiers can no longer be changed.` / `The knockout stage already has results; qualifiers can no longer be changed.` | redraw/qualifier confirm after the knockout stage exists | lock the action |
| 409 | `Cannot correct: downstream matches already completed. Cancel the tournament and re-draw if needed.` | winner-changing correction with a decided next match | disable winner change |
| 409 | `Results can only be recorded while the tournament is ongoing.` / `This match was cancelled by a re-draw.` / `This match belongs to a superseded draw version.` / `The match is still waiting for its participants.` / `Both participants are out of the tournament; the match cannot be resolved.` | result entry guards | match-list state |
| 400 | `The scores are tied; name the winner.` / `The named winner must be one of the match participants.` / `The named winner does not match the scores.` / `Both scores are required.` / `Scores cannot be negative.` / `Scores cannot be recorded for a walkover.` / `The winner of a walkover cannot be changed.` / `The winner of a walkover is the participant who did not withdraw.` | result validation | form rules |
| 409 | `The match is decided; its status can no longer be changed.` | schedule status change on a decided match | hide status select |
| 400 | `The status can only be set to pending, ready or cancelled here; results and walkovers go through the result endpoint.` | schedule with `Completed`/`Walkover` | limit the dropdown |
| 400 | `A match can have at most 20 periods.` | periods array too long | limit the rows |
| 409 | `The points configuration is frozen once the draw has been performed.` | points config after draw | lock config |
| 409 | `The group configuration is frozen once the draw has been performed.` | groups config after draw | lock config |
| 400 | `Point amounts cannot be negative.` / `Forfeit winner and loser scores must be provided together.` / `Forfeit scores cannot be negative.` / `The forfeit winner score cannot be lower than the forfeit loser score.` | group/points config input | form rules |
| 400 | `Tie-breaker rules are invalid; provide rule names separated by commas.` | unknown/duplicate tie-breaker token | use the enum-name list |
| 400 | `A group count is required for a groups + knockout tournament.` / `Group count must be at least 2 for a groups + knockout tournament.` / `A qualifiers-per-group value is required for a groups + knockout tournament.` / `Qualifiers per group must be between 1 and 8.` / `Best-of-remaining count cannot be negative.` / `The knockout stage would have fewer than two participants.` / `Group configuration fields do not apply to knockout tournaments.` / `A round-robin tournament has a single group.` | format/group validation | format-aware form |
| 400 | `Provide exactly one of registrationId or teamId.` / `An adjustment amount other than zero is required.` | points adjust input | form rules |
| 409 | `This entry has already been reversed.` / `This entry is already a reversal.` | ledger guards | — |
| 404 | `Points entry was not found in this tournament.` / `Registration was not found in this tournament.` / `Team was not found in this tournament.` / `The team has no registration in this tournament.` | ledger guards | — |
| 400 | `A reason is required to re-draw the tournament.` / `A reason is required to reverse points.` / `A reason is required to unlock the roster.` / `A reason is required to add a participant.` / `A reason is required to delete a feed entry.` | missing reason on dangerous/admin actions | require textarea |
| 400 | `Participants can only be added manually to individual tournaments.` (409), `Participants can no longer be added after the draw has been performed.` (409), `This participant already has an active registration in this tournament.` (409) | manual roster add guards | hide add after draw |
| 404 | `User was not found.` | manual roster add with unknown/inactive user | — |
| 404 | `Player was not found.` | player profile with unknown user id | empty state |
| 400 | `The month must be formatted as yyyy-MM.` | monthly rankings with a bad month | month picker |
| 400 | `The entry text is required.` / `The entry text cannot exceed 1000 characters.` / `The entry text must be in Arabic.` | feed post text | Arabic textarea + counter |
| 400 | `Only MatchStarted, PeriodResult, Note and Announcement entries can be posted manually.` | posting a system type | restrict the type picker |
| 400 | `A linked PeriodResult entry must carry a positive period number.` / `A linked PeriodResult entry must carry both period scores.` | periods on a feed entry | form rules |
| 409 | `A deleted feed entry cannot be edited.` | editing a soft-deleted entry | refresh the admin feed |
| 409 | `Only active admins can post feed entries.` / `…edit feed entries.` / `…delete feed entries.` | inactive admin token | re-login |
| 404 | `Tournament was not found.` / `The feed entry was not found in this tournament.` | feed ids | refresh |
| 404 | `Team was not found.` | `GET …/mine` with no team | empty state |
| 400 | `Only valid JPG, PNG, and WEBP images are allowed.` / `The image must be between 1 byte and 5 MB.` / `The uploaded file content does not match its image type.` | upload validation | accept=".jpg,.jpeg,.png,.webp" |
| 429 | rate-limit body | any bucket breach | auto-retry after `retryAfterSeconds` |

---

## 3. Enums & statuses

All serialize as **strings**; numeric values are the persistence sentinels (never sent over JSON).

### `TournamentStatus` (lifecycle)

`Draft=1` → `RegistrationOpen=2` → `RegistrationClosed=3` → `Ongoing=4` → `Completed=5`; `Cancelled=6` is reachable from any non-terminal state; `Completed`/`Cancelled` are terminal.

Allowed transitions (server-enforced):

| From | Action | To |
|---|---|---|
| `Draft` | `POST …/publish` | `RegistrationOpen` |
| `RegistrationOpen` | `POST …/close` **or** deadline passes (lazy, on next public touch) | `RegistrationClosed` |
| `RegistrationClosed` | `POST …/reopen` *(dangerous policy, pre-draw only)* | `RegistrationOpen` |
| `RegistrationClosed` | `POST …/draw` | `Ongoing` (+ Active draw version; `stage` becomes `Groups` or `Knockout`) |
| `Ongoing` (Groups) | `POST …/qualifiers/confirm` | `Ongoing`, `stage: "Knockout"` (+ knockout bracket) |
| `Ongoing` (Knockout) | final decided (result/walkover cascade) | `Completed` (+ placements + `completedAt`) |
| `Ongoing` (RoundRobin) | `POST …/final-standings/confirm` | `Completed` (+ placements + `completedAt`) |
| any non-terminal | `POST …/cancel` *(dangerous policy)* | `Cancelled` |

### `TournamentStage`

`None=0` (no draw yet / legacy rows), `Groups=1` (group stage or RoundRobin league running), `Knockout=2` (knockout bracket running).

**UI action matrix:**

| Status | Stage | Show |
|---|---|---|
| `Draft` | `None` | admin only: Edit, Publish (not publicly listed) |
| `RegistrationOpen` | `None` | public: Register (individual/team), Participants, Teams; admin: Edit (limited), Close, Registrations, Roster lock |
| `RegistrationClosed` | `None` | admin: Draw (one button), Reopen (dangerous), Registrations, Roster lock/add; public: participants/teams read-only |
| `Ongoing` | `Groups` | public: Groups, Fixtures, Dashboard, Feed, Bracket (empty until qualifiers); admin: group config (frozen), schedule, periods, results, qualifier preview/confirm |
| `Ongoing` | `Knockout` | public: Bracket, Fixtures, Dashboard, Feed, Leaderboard; admin: schedule, periods, results, Redraw (dangerous), Withdraw/DQ |
| `Completed` | any | Bracket (final), Leaderboard, Dashboard, Feed; everything else disabled |
| `Cancelled` | any | read-only; bracket/dashboard show the frozen state |

### Registration & payment

```csharp
TournamentRegistrationStatus { Pending = 1, Approved = 2, Rejected = 3, Cancelled = 4 }
TournamentPaymentStatus     { ProofUploaded = 1, Verified = 2, Confirmed = 3, Rejected = 4, Refunded = 5, Waived = 6 }
TournamentParticipationStatus { None = 0, Active = 1, Withdrawn = 2, Disqualified = 3, Eliminated = 4, Champion = 5 }
```

Registration transitions: `Pending` → `Approved` (admin verify → auto-confirm **or** manual approve/waive) | `Rejected` (admin reject) | `Cancelled` (self, only while `Pending`). There is no in-place resubmission after rejection — the user registers again while the window is open (a *new* registration row).

Payment transitions: `ProofUploaded` → `Confirmed` (verify) | `Rejected` (reject) · `Waived` (manual approve or manual roster add). `Verified` is currently unused (verification confirms directly); `Refunded` is reserved (nothing sets it today). Tournaments are never free — every registration starts at `ProofUploaded` and goes through verification.

Participation: `None` → `Active` (on approval) → `Withdrawn` | `Disqualified` | `Eliminated` (lost a match, missed qualification, or qualified-out) → `Champion` (final winner at completion). **Placements 2–4 are not reflected in `participationStatus`** — the runner-up, 3rd and 4th finishers all show `Eliminated`; placements come only from the leaderboard's `placement` field.

### Structural enums

```csharp
TournamentFormat            { Knockout = 1, GroupsKnockout = 2, RoundRobin = 3 }
TournamentParticipationType { Individual = 1, Team = 2 }
TournamentStage             { None = 0, Groups = 1, Knockout = 2 }
TournamentDrawStatus        { Active = 0, Superseded = 1 }
TournamentDrawStage         { Knockout = 0, Groups = 1 }                  // internal version label
TournamentMatchStatus       { Pending = 0, Ready = 1, Completed = 2, Walkover = 3, Cancelled = 4 }
TournamentRoundType         { Main = 0, ThirdPlace = 1, Group = 2 }
TournamentPointsAction      { PlacementAward = 0, MatchWin = 1, ManualAdjustment = 2, Reversal = 3, GroupOutcome = 4 }
TournamentPointsRecipientType { Registration = 0, Team = 1, User = 2 }    // leaderboards count "Registration" only
TournamentPointsDistributionMode { TeamOnly = 0, TeamAndMembers = 1 }
TournamentTieBreakPolicy    { AdminMustDecide = 0, SecureCoinToss = 1 }
TournamentTieBreakerRule    { HeadToHead = 0, ScoreDifference = 1, ScoredFor = 2, AlphabeticalOrder = 3, NumberOfWins = 4 }
TournamentForfeitPolicy     { CancelUnplayed = 0, ScoreAsLoss = 1 }
TournamentQualifierSource   { GroupRank = 0, BestOfRemaining = 1, Overridden = 2 }
TournamentFeedEntryType     { MatchStarted = 0, PeriodResult = 1, Note = 2, Announcement = 3,
                              DrawCompleted = 4, MatchResult = 5, QualificationConfirmed = 6,
                              ParticipantRemoved = 7, ChampionDecided = 8 }
TournamentFeedAuthorType    { System = 0, Admin = 1 }
PaymentMethodType           { Cash, InstaPay, VodafoneCash, PayPal }      // tournaments allow InstaPay/VodafoneCash
```

`TieBreakers` on the tournament DTO is a comma-separated ordered CSV of `TournamentTieBreakerRule` names (e.g. `"HeadToHead,ScoreDifference,ScoredFor,NumberOfWins,AlphabeticalOrder"`). Points always rank first implicitly; the tournament's `TieBreakPolicy` (`AdminMustDecide` / `SecureCoinToss`) is the final fallback after the configured rules are exhausted. `TournamentForfeitPolicy` only changes how an unplayed fixture of a removed participant is counted in the standings (`CancelUnplayed` excludes it; `ScoreAsLoss` credits the opponent with `ForfeitWinnerScore`–`ForfeitLoserScore`) — scores are never persisted on the match row.

---

## 4. Endpoints

Conventions: all bodies are JSON unless marked `multipart/form-data`; success is `200` with a DTO body unless noted. Route ids are GUIDs; public tournament lookups are by slug.

### 4.1 Public (no token)

#### `GET /` — service banner
`200 { "service": "KHub API", "status": "Running", "utc": "2026-11-13T09:05:18.123+00:00" }`

#### `GET /health` — liveness probe
`200` plain text `Healthy`.

#### `GET /api/tournaments?sportType={sportType}`
Visible tournaments = **not `Draft`**, newest first. Query `sportType` optional, exact match. Output-cached 120 s.

```json
[{
  "id": "8f2a…", "slug": "autumn-padel-cup", "title": "Autumn Padel Cup",
  "description": "…", "sportType": "Padel", "format": "GroupsKnockout",
  "participationType": "Individual", "minTeamSize": null, "maxTeamSize": null,
  "maxParticipants": 16, "minParticipants": 4, "usedCapacity": 3,
  "entryFee": 100.00, "currency": "EGP",
  "registrationOpensAt": "2026-11-01T08:00:00+02:00",
  "registrationDeadline": "2026-11-20T22:00:00+02:00",
  "startsAt": "2026-11-25T10:00:00+02:00",
  "thirdPlaceMatchEnabled": true, "rulesText": "…",
  "status": "RegistrationOpen", "createdAt": "2026-10-20T14:00:00+02:00",
  "stage": "None", "groupCount": 2, "qualifiersPerGroup": 2, "bestOfRemainingCount": null,
  "pointsPerGroupWin": 3, "pointsPerGroupDraw": 1, "pointsPerGroupLoss": null,
  "tieBreakers": "HeadToHead,ScoreDifference,ScoredFor,NumberOfWins,AlphabeticalOrder",
  "forfeitPolicy": "CancelUnplayed", "forfeitWinnerScore": 3, "forfeitLoserScore": null,
  "rosterLockedAt": null, "completedAt": null
}]
```

`bestOfRemainingCount: 0` is stored and returned as `null` (no at-large slots); group win/draw/loss `0` is also stored as `null` (rule off). Omitted forfeit scores fall back to the configured defaults (the shipped appsettings default is 3–0).

#### `GET /api/tournaments/{slug}`
Same `TournamentDto`. Draft/nonexistent → `404 { "error": "Tournament was not found." }`. Output-cached 120 s.

#### `GET /api/tournaments/{slug}/participants`
Public participant gallery (alias of the `/api/public/tournaments/{slug}/participants` route below). One row per approved participant, created/approval order. **No ids, no phones, no payment data.**

```json
[{
  "name": "Omar Khaled", "type": "Individual",
  "photoUrl": "/uploads/profile-images/…png", "members": null
}, {
  "name": "Falcon United", "type": "Team",
  "photoUrl": "/uploads/team-photos/…png",
  "members": [
    { "fullName": "Ahmed Samir", "photoUrl": "/uploads/member-photos/…png" },
    { "fullName": "Sara Ali", "photoUrl": null }
  ]
}]
```

For individuals `photoUrl` is the account profile photo (snapshotted from the account at registration); for teams it is the required team photo and `members` always carries the member names/photos.

#### `GET /api/tournament-teams/{tournamentId}`
Approved teams of a tournament. Public: names and photos only.

```json
[{
  "id": "aa01…", "tournamentId": "8f2a…", "name": "Falcon United",
  "captainName": "Sara Ali", "memberCount": 2,
  "members": [
    { "id": "m1…", "fullName": "Ahmed Samir", "photoUrl": "/uploads/member-photos/…png" },
    { "id": "m2…", "fullName": "Sara Ali", "photoUrl": null }
  ],
  "registrationStatus": "Approved", "createdAt": "2026-11-13T09:15:00+02:00",
  "photoUrl": "/uploads/team-photos/…png"
}]
```

#### `GET /api/public/tournaments/{slug}/participants`
Gallery route used by the public dashboard. Identical body to `GET /api/tournaments/{slug}/participants`.

#### `GET /api/public/tournaments/{slug}/bracket`
Public bracket (names only). A tournament without a draw returns an **empty bracket shell** — never an error.

```json
{
  "tournamentId": "8f2a…", "slug": "autumn-padel-cup", "tournamentTitle": "Autumn Padel Cup",
  "status": "Ongoing", "versionNumber": 2, "drawnAt": "2026-11-14T18:00:00+00:00",
  "participantCount": 8, "bracketSize": 8, "byeCount": 0,
  "rounds": [{
    "roundNumber": 1, "roundType": "Main", "name": "Quarter-finals",
    "slotCount": 4, "matchCount": 4,
    "matches": [{
      "roundNumber": 1, "slotNumber": 1, "isThirdPlace": false, "status": "Completed",
      "participantAName": "Omar Khaled", "participantBName": "Sara Ali",
      "scoreA": 2, "scoreB": 0, "winnerName": "Omar Khaled", "tieBreakNote": null,
      "matchday": null, "scheduledAt": "2026-11-25T18:00:00+02:00",
      "venue": "Court 1", "periods": [{ "periodNumber": 1, "scoreA": 6, "scoreB": 4 }]
    }]
  }]
}
```

`roundType` can be `Main`, `ThirdPlace` (only when enabled and generated) or `Group` (group-stage matchdays; those matches also carry `matchday`). `periods` is nullable/omitted when no period scores were recorded. **No registration ids, actor ids, fingerprint, group ids, or internal metadata appear publicly.**

#### `GET /api/public/tournaments/{slug}/leaderboard`
Public leaderboard: one list per `participationType`, names/totals/placement only. Member distribution entries never appear.

```json
{
  "tournamentId": "8f2a…", "slug": "autumn-padel-cup", "participationType": "Individual",
  "status": "Completed", "completed": true,
  "entries": [
    { "position": 1, "name": "Omar Khaled", "totalPoints": 100, "placement": 1 },
    { "position": 2, "name": "Sara Ali", "totalPoints": 60, "placement": 2 }
  ]
}
```

Before completion `placement` is omitted/null. Withdrawn/disqualified participants are excluded from a completed leaderboard. Output-cached 120 s.

#### `GET /api/public/tournaments/{slug}/groups`
Computed public group tables (names and numbers only, no registration ids). Returns `{ "groups": [] }` before a group draw — never an error.

```json
{
  "tournamentId": "8f2a…", "slug": "autumn-padel-cup", "title": "Autumn Padel Cup",
  "status": "Ongoing", "stage": "Groups",
  "pointsPerGroupWin": 3, "pointsPerGroupDraw": 1, "pointsPerGroupLoss": 0,
  "groups": [{
    "groupNumber": 1, "name": "Group A", "participantCount": 4, "suggestionDecisive": true,
    "rows": [{
      "name": "Omar Khaled", "played": 3, "won": 2, "drawn": 1, "lost": 0,
      "scoredFor": 12, "scoredAgainst": 7, "difference": 5, "points": 7,
      "suggestedQualified": true, "confirmedQualified": false, "tieNote": null
    }]
  }]
}
```

Standings are recomputed from decided fixtures on every read; nothing is stored. `suggestedQualified` is the live suggestion, `confirmedQualified` flips after the admin confirms qualifiers.

#### `GET /api/public/tournaments/{slug}/fixtures`
Public fixture list (names only), ordered by matchday/schedule then stable server order. Empty list before any fixtures exist.

```json
[{
  "matchday": 1, "groupNumber": 1, "groupName": "Group A",
  "participantAName": "Omar Khaled", "participantBName": "Sara Ali",
  "scoreA": 2, "scoreB": 1, "status": "Completed",
  "scheduledAt": "2026-11-25T18:00:00+02:00", "venue": "Court 1",
  "isWalkover": false,
  "periods": [{ "periodNumber": 1, "scoreA": 6, "scoreB": 4 }]
}]
```

Knockout fixtures have `matchday`/`groupNumber`/`groupName` omitted; group fixtures carry all three. `isWalkover` is `true` only for `status: "Walkover"`. Walkover scores are `null` even under `ScoreAsLoss` (the score is applied to standings only, never stored).

#### `GET /api/public/tournaments/{slug}/dashboard`
Aggregated public dashboard, cached 120 s (same freshness as the catalog). One call powers the tournament landing page.

```json
{
  "tournamentId": "8f2a…", "slug": "autumn-padel-cup", "title": "Autumn Padel Cup",
  "sportType": "Padel", "status": "Ongoing", "stage": "Knockout",
  "participantCount": 8, "matchesPlayed": 5, "matchesTotal": 7,
  "thirdPlaceMatchEnabled": true, "championName": null,
  "groups": [ /* TournamentGroupStandingDto[] (same shape as /groups) */ ],
  "upcoming": [ /* TournamentFixtureDto[] — scheduled, undecided, soonest first */ ],
  "recent": [ /* TournamentFixtureDto[] — decided, newest first (correction/result/schedule) */ ],
  "bracket": { /* TournamentBracketDto, or omitted when no knockout rounds exist */ },
  "leaderboard": { /* TournamentLeaderboardDto, or omitted when empty */ },
  "recentFeed": [ /* the latest public feed entries, TournamentFeedEntryDto[] */ ],
  "topPerformers": [ /* up to 3 TournamentLeaderboardEntryDto */ ]
}
```

`groups` is empty before a group draw. `bracket` appears once knockout rounds exist (for a pure Knockout tournament, after the draw). `leaderboard` is always present (its `entries` may be empty). `recent` ordering is stable: latest correction, else latest result entry, else scheduled time, then match id.

#### `GET /api/public/tournaments/{slug}/feed?sinceSequence={n}&take={n}`
The public "المجريات" feed with **incremental polling**. Anonymous, short output cache (15 s) and tag eviction on every feed/draw/result/qualification mutation.

- `sinceSequence` (long, default `0`) — return entries with `sequenceNumber > sinceSequence`.
- `take` (int, default `50`, clamped **1–100**; `0` means the default).
- Entries are ordered by `sequenceNumber` ascending. `lastSequenceNumber` is the watermark to pass back on the next poll; when the page is empty it equals the requested watermark.

```json
{
  "lastSequenceNumber": 42,
  "entries": [{
    "sequenceNumber": 41, "type": "MatchResult",
    "text": "فوز عمر خالد على سارة علي 2-1",
    "matchId": "b6d1…", "groupNumber": 1, "matchday": 1,
    "periodNumber": null, "scoreA": 2, "scoreB": 1,
    "postedAt": "2026-11-25T19:30:00+00:00"
  }]
}
```

`type` may be any `TournamentFeedEntryType`. Public entries expose **facts only**: no author identity, no edit/delete metadata, no private removal reason. Use `matchId` to jump to the fixture/bracket node.

#### `GET /api/public/players/{userId}/tournament-profile`
Public player tournament profile derived purely from the append-only points ledger. No auth. `userId` is the public user id exposed by the rankings.

```json
{
  "userId": "c1aa…", "displayName": "Omar Khaled",
  "profileImageUrl": "/uploads/profile-images/…png", "totalPoints": 260,
  "achievements": [{
    "tournamentId": "8f2a…", "slug": "autumn-padel-cup", "title": "Autumn Padel Cup",
    "sportType": "Padel", "date": "2026-11-26T00:00:00+00:00", "placement": 1,
    "points": 100, "teamName": null, "teamPhotoUrl": null, "type": "individual"
  }],
  "monthly": [{ "month": "2026-11", "points": 260 }]
}
```

`type` is `"individual"` or `"team"`. A team achievement card carries `teamName`/`teamPhotoUrl` and the team's points; the team's ledger entries are **not** part of the captain's personal `totalPoints` — only their internal member distribution copies are. `monthly` is newest month first. Unknown user → `404 { "error": "Player was not found." }`. Cached 120 s.

#### `GET /api/public/rankings/all-time?take=50`
Global honorary rankings across all non-`Draft` tournaments. `take` default 50, clamped 1–100. Cached 60 s.

```json
{
  "period": "all-time",
  "individuals": [
    { "userId": "c1aa…", "name": "Omar Khaled", "photoUrl": "/uploads/profile-images/…png", "totalPoints": 260 }
  ],
  "teams": [
    { "teamId": "aa01…", "name": "Falcon United", "photoUrl": "/uploads/team-photos/…png", "totalPoints": 180 }
  ]
}
```

`userId` is the only individual id (profile link key); `teamId` is the only team id. Both sections are independently capped by `take`.

#### `GET /api/public/rankings/monthly/{yyyy-MM}?take=50`
Same `TournamentRankingsDto` with `period: "yyyy-MM"` and only ledger entries created in that month. Bad format → `400 { "error": "The month must be formatted as yyyy-MM." }`. Cached 60 s.

### 4.2 Auth (rate-limited `Auth` bucket)

#### `POST /api/auth/register`
```json
{ "fullName": "Sara Ali", "email": "sara@example.com", "password": "P@ssw0rd!", "phoneNumber": "01000000000" }
```
`200` → `AuthResponse`. Errors: `400 { "error": … }` — `A valid full name is required.` / `A valid email address is required.` / `The password must contain at least 8 characters.` / `A valid phone number is required.` / `An account with this email already exists.`

#### `POST /api/auth/login`
```json
{ "email": "admin@khub.com", "password": "…" }
```
`200` →
```json
{
  "userId": "c1aa…", "fullName": "K-HUB Admin", "email": "admin@khub.com",
  "phoneNumber": "01000000000", "role": "Admin",
  "accessToken": "eyJhbGciOiJIUzI1NiIs…", "expiresAt": "2026-11-13T20:28:43.5140047+00:00", "roles": ["Admin"]
}
```
Errors: `401 { "error": "Invalid email or password." }`; `429` after 10/min per IP.

### 4.3 User (any authenticated user)

#### `POST /api/tournament-registrations` — individual registration (`multipart/form-data`, `Uploads` bucket, 12 MB body cap)

Form fields (the display name is **no longer an input** — the server snapshots the account `fullName`):

| Field | Type | Rules |
|---|---|---|
| `TournamentId` | GUID | required (empty GUID → `400 { "error": "Tournament is required." }`) |
| `Phone` | string? | ≤ 30, optional; falls back to the account phone |
| `PaymentMethod` | enum | `InstaPay` \| `VodafoneCash`; required |
| `TransactionReference` | string | ≤ 150; required |
| `PaymentProofImage` | file? | JPG/PNG/WEBP, ≤ 5 MB, magic bytes verified; **required for every registration** |
| `AcknowledgedPublicProfile` | bool | **required `true`** — names and photos are public |

The account must have a display name and a profile photo (`profile_incomplete` otherwise). Every tournament charges a positive entry fee; there is no free/auto-approve path.

`200` →
```json
{
  "id": "b1e0…", "tournamentId": "8f2a…", "tournamentSlug": "autumn-padel-cup",
  "tournamentTitle": "Autumn Padel Cup", "status": "Pending",
  "paymentStatus": "ProofUploaded", "participationStatus": "None",
  "participantName": "Omar Khaled", "contactPhone": "01000000000",
  "paymentMethod": "InstaPay", "transactionReference": "TXN-2026-001",
  "paymentProofImageUrl": "/uploads/payment-proofs/9d1b….png",
  "amountDue": 100.00, "amountPaid": null, "currency": "EGP", "paidAt": null,
  "createdAt": "2026-11-13T09:10:00+02:00", "approvedAt": null,
  "acknowledgedPublicProfile": true
}
```

Side effects: reserves one capacity slot atomically, writes an audit row, notifies admins. **On failure the uploaded proof file is deleted** — the user retries cleanly. Errors: see §2 (window/capacity/duplicates/payment/profile/reference) → mostly `409`; `400` for form/validation problems.

#### `GET /api/tournament-registrations/mine`
The caller's registrations across tournaments, `TournamentRegistrationDto[]` (same shape as above).

#### `POST /api/tournament-registrations/{id}/cancel`
Cancels the caller's **own** registration, only while `Pending` and while the roster is unlocked. Releases the slot, writes an audit row, sends the *Registration Cancelled* notification (captain only for teams).
`200` → updated `TournamentRegistrationDto` (`status: "Cancelled"`).
Errors: `404 { "error": "Registration was not found." }`; `403` if not the owner; `409 Only pending registrations can be cancelled.`; `409 The roster is locked by the administrator.`.

#### `POST /api/tournament-teams/{tournamentId}` — team registration (`multipart/form-data`, `Uploads` bucket, 64 MB body cap)

The **caller is the captain/payer**. Form fields (indexed keys for member arrays):

| Field | Type | Rules |
|---|---|---|
| `TeamName` | string | required, 2–150, unique (normalized) per tournament |
| `TeamPhoto` | file? | **required** JPG/PNG/WEBP, ≤ 5 MB; stored in `team-photos` |
| `Members[i].FullName` | string | required, 2–150, unique per team |
| `Members[i].Phone` | string? | ≤ 30 |
| `Members[i].UserId` | GUID? | links an existing account (informational); optional |
| `Members[i].Photo` | file? | optional JPG/PNG/WEBP, ≤ 5 MB; stored in `member-photos` |
| `ContactPhone` | string? | ≤ 30 |
| `PaymentMethod` / `TransactionReference` / `PaymentProofImage` | — | same rules as individual |
| `AcknowledgedPublicProfile` | bool | **required `true`** (captain acknowledges for the team) |

(`form.TournamentId` is ignored — the route parameter is authoritative.) `MinTeamSize`/`MaxTeamSize` bounds are enforced (default min 1; max `AbsoluteMaxTeamSize` = 50).

`200` →
```json
{
  "id": "aa01…", "tournamentId": "8f2a…", "name": "Falcon United",
  "captainName": "Sara Ali", "memberCount": 2,
  "members": [
    { "id": "m1…", "fullName": "Ahmed Samir", "photoUrl": "/uploads/member-photos/…png" },
    { "id": "m2…", "fullName": "Omar Khaled", "photoUrl": null }
  ],
  "registrationStatus": "Pending", "createdAt": "2026-11-13T09:15:00+02:00",
  "photoUrl": "/uploads/team-photos/…png"
}
```

**Note:** the response carries the **team id**, not the registration id — poll `GET /api/tournament-teams/{tournamentId}/mine` for status. Uploaded files are deleted if the registration fails.

#### `GET /api/tournament-teams/{tournamentId}/mine`
The caller's **captained** team in that tournament. `200` → `TournamentTeamDto`; `404 { "error": "Team was not found." }` when none.

#### Notifications

| Endpoint | Success | Errors |
|---|---|---|
| `GET /api/notifications?unreadOnly=false&take=100` | `NotificationDto[]`, newest first (take clamped 1–200) | — |
| `GET /api/notifications/unread-count` | `{ "count": 3 }` | — |
| `PATCH /api/notifications/{id}/read` | `200` → `NotificationDto` (`isRead: true`) | `404 { "error": "Notification was not found." }` |
| `PATCH /api/notifications/read-all` | `204` no body | — |
| `DELETE /api/notifications/{id}` | `204` | `404` |
| `DELETE /api/notifications` | `204` | — |

`NotificationDto` shape (shared with the SignalR payload — see §7):
```json
{
  "id": "5f2c…", "userId": "b1e0…", "title": "تم تأكيد الدفع",
  "message": "تم تأكيد دفعك وقبول تسجيلك في بطولة Autumn Padel Cup. بالتوفيق!",
  "type": "success", "link": "/tournaments/autumn-padel-cup",
  "sourceType": "tournament-registration", "sourceId": "b1e0…", "status": "PaymentConfirmed",
  "isRead": false, "createdAt": "2026-11-13T09:20:00+02:00", "readAt": null
}
```

### 4.4 Admin (role `Admin`; ⚡ = also requires the `TournamentDangerousOperations` policy — same Admin role today, but a separate gate with full auditing)

#### Catalog & lifecycle

| # | Endpoint | Body / Query | Success | Notes / errors |
|---|---|---|---|---|
| 1 | `GET /api/tournaments/admin?status=` | `status?: TournamentStatus` | `TournamentDto[]` (all, incl. drafts) | — |
| 2 | `POST /api/tournaments` | `CreateTournamentRequest` | `TournamentDto` (`status: "Draft"`) | slug auto-generated when omitted (unique); validation errors `409/400` per §2 |
| 3 | `PUT /api/tournaments/{id}` | `UpdateTournamentRequest` (no format/participation/group fields) | `TournamentDto` | full edit while `Draft`; after publish only non-structural fields + capacity **increase** while open → else `409 Tournament details can no longer be edited in the current status.` |
| 4 | `POST /api/tournaments/{id}/publish` | — | `TournamentDto` (`RegistrationOpen`) | `409 Only draft tournaments can be published.`; deadline must be future |
| 5 | `POST /api/tournaments/{id}/close` | — | `TournamentDto` (`RegistrationClosed`) | `409 Only tournaments with open registration can be closed.` |
| 6 ⚡ | `POST /api/tournaments/{id}/reopen` | `{ "newDeadline": "2026-12-01T22:00:00+02:00" }?` | `TournamentDto` (`RegistrationOpen`) | pre-draw only (wrong status → `409 Only closed tournaments can be reopened before the draw.`); past `newDeadline` → `400 The new registration deadline must be in the future.`; a stored future deadline works with no body |
| 7 ⚡ | `POST /api/tournaments/{id}/cancel` | `{ "reason": "…" }?` | `TournamentDto` (`Cancelled`) | **fans out Registration-Cancelled notifications to every pending/approved registrant (captain only for teams) exactly once**; reason is audit-only (never sent to users) |

Create request:
```json
{
  "title": "Autumn Padel Cup", "description": "…", "sportType": "Padel",
  "format": "GroupsKnockout", "participationType": "Individual",
  "minTeamSize": null, "maxTeamSize": null, "maxParticipants": 16, "minParticipants": 4,
  "entryFee": 100.00, "currency": "EGP",
  "registrationOpensAt": "2026-11-01T08:00:00+02:00",
  "registrationDeadline": "2026-11-20T22:00:00+02:00",
  "startsAt": "2026-11-25T10:00:00+02:00",
  "thirdPlaceMatchEnabled": true, "rulesText": "…", "slug": "autumn-padel-cup",
  "groupCount": 2, "qualifiersPerGroup": 2, "bestOfRemainingCount": 0,
  "pointsPerGroupWin": 3, "pointsPerGroupDraw": 1, "pointsPerGroupLoss": 0,
  "tieBreakers": ["HeadToHead", "ScoreDifference", "ScoredFor", "NumberOfWins", "AlphabeticalOrder"],
  "forfeitPolicy": "CancelUnplayed", "forfeitWinnerScore": null, "forfeitLoserScore": null
}
```

Format rules:
- **`Knockout`** — no group fields allowed (`400 Group configuration fields do not apply to knockout tournaments.`).
- **`GroupsKnockout`** — `groupCount` ≥ 2 and `qualifiersPerGroup` (1–8) required; `bestOfRemainingCount` optional (≥ 0, default 0); `groupCount * qualifiersPerGroup + bestOfRemainingCount` must be ≥ 2. Points/tie-breakers default from `Tournaments:DefaultPoints` when omitted.
- **`RoundRobin`** — the league is a single group: `groupCount` is forced to 1, `qualifiersPerGroup`/`bestOfRemainingCount` are null. Group fields other than points/tie-breakers are rejected (`A round-robin tournament has a single group.`).
- **`UpdateTournamentRequest`** has the same fields as create minus `format`, `participationType` and the group-config fields; use `PUT …/groups/config` for those.

Other key validations: title ≥ 2 chars; `MinParticipants` ≥ 2 (default 2); `MaxParticipants ≥ MinParticipants`; team sizes need min before max; deadlines future-ordered; `StartsAt ≥ RegistrationDeadline`; `EntryFee > 0` (`Entry fee must be greater than zero.`); `Currency` required (max 10 — `A currency is required.`); max team size ≤ 50. There is no default currency.

#### Registrations, audit

| # | Endpoint | Success | Notes |
|---|---|---|---|
| 8 | `GET /api/tournaments/{id}/registrations?status=&paymentStatus=` | `TournamentRegistrationAdminDto[]` | both filters optional/combined; admin view adds `participantUserId`, `tournamentTeamId`, `teamName`, `paymentNote`, `reviewNote`, actor fields, `acknowledgedPublicProfile` |
| 9 | `GET /api/tournaments/{id}/audit` | `TournamentAuditLogDto[]` | newest first; `Action` values are `TournamentAuditActions` strings (`RegistrationCreated`, `PaymentConfirmed`, `DrawPerformed`, `RosterLocked`, `ParticipantManuallyAdded`, `FeedEntryEdited`, …) |

`TournamentRegistrationAdminDto`:
```json
{
  "id": "b1e0…", "tournamentId": "8f2a…", "participantUserId": "c1aa…",
  "participantUserEmail": "omar@example.com", "tournamentTeamId": null, "teamName": null,
  "participantName": "Omar Khaled", "contactPhone": "01000000000",
  "status": "Pending", "paymentStatus": "ProofUploaded", "participationStatus": "None",
  "paymentMethod": "InstaPay", "transactionReference": "TXN-2026-001",
  "paymentProofImageUrl": "/uploads/payment-proofs/9d1b….png",
  "amountDue": 100.00, "amountPaid": null, "currency": "EGP", "paidAt": null,
  "paymentNote": null, "reviewedByUserId": null, "reviewedAt": null, "reviewNote": null,
  "createdAt": "2026-11-13T09:10:00+02:00", "approvedAt": null,
  "acknowledgedPublicProfile": true
}
```

#### Payment decisions (on `/api/tournament-registrations/{id}`)

| # | Endpoint | Body | Success | Errors |
|---|---|---|---|---|
| 10 | `POST …/payment/verify` | `{ "paymentNote": "…" }?` (empty body OK) | `TournamentRegistrationAdminDto` with `paymentStatus: "Confirmed"`, `status: "Approved"`, `participationStatus: "Active"` | `409 The payment proof is not awaiting verification.` (also the **idempotent second call returns the unchanged state, no side effects**); `409 The tournament is cancelled.`; `409` amount/currency/proof-missing; sends Payment-Confirmed notification (captain only for teams) |
| 11 | `POST …/payment/reject` | `{ "reviewNote": "Wrong amount" }?` | DTO with `paymentStatus: "Rejected"`, `status: "Rejected"` | `409 The payment proof is not awaiting verification.`; releases the slot; `reviewNote` is included **only in the captain's notification** (safe reason) |
| 12 ⚡ | `POST …/approve` | `{ "paymentNote": "…", "reviewNote": "…" }?` | DTO with `status: "Approved"`, `paymentStatus: "Waived"`, `participationStatus: "Active"` | manual approval **without payment** (waiver); `409 Only pending registrations can be approved.`; **idempotent**: approving an already-approved registration returns 200 unchanged |
| 13 ⚡ | `POST …/withdraw` | `{ "reviewNote": "…", "reversePoints": true }` | DTO with `participationStatus: "Withdrawn"` (registration stays `Approved`) | a reason is required (`400 A reason is required to remove a participant.`); pre-draw releases the slot; post-draw resolves the player's ready match as a walkover; `reversePoints` (default `true`) reverses or keeps earned points; repeating returns 200 again; `409 Only approved registrations can be withdrawn.`; `409 The tournament already ended; withdrawal is no longer possible.` |
| 14 ⚡ | `POST …/disqualify` | `{ "reviewNote": "…", "reversePoints": true }` | DTO with `participationStatus: "Disqualified"` | same reason/pre-post-draw/reversePoints behavior as withdraw; `409 Only active participants can be disqualified.` |

All five accept an **empty JSON body** (parameters nullable server-side) — but withdraw/disqualify still require a non-empty `reviewNote` in the body.

#### Roster (Groups plan §6.4)

| # | Endpoint | Body | Success | Notes |
|---|---|---|---|---|
| 15 | `POST /api/tournaments/{id}/roster/lock` | `{ "note": "…" }?` | `TournamentDto` (`rosterLockedAt` set) | idempotent; refuses new registrations and self-cancels; allowed until `Completed`/`Cancelled`; audited |
| 16 | `POST /api/tournaments/{id}/roster/unlock` | `{ "reason": "…" }` (required) | `TournamentDto` (`rosterLockedAt` omitted) | **pre-draw only** (`409 The roster can only be unlocked before the draw has been performed.`); idempotent when already unlocked; audited |
| 17 ⚡ | `POST /api/tournaments/{id}/roster/add` | `{ "participantUserId": "…", "reason": "…" }` | `TournamentRegistrationAdminDto` (`paymentStatus: "Waived"`, `status: "Approved"`, `participationStatus: "Active"`) | **individual tournaments only**, pre-draw, capacity-guarded; account needs display name + photo (`profile_incomplete`); creates the registration + audit + `ParticipantAdded` notification; refuses duplicates (`409`) |

#### Draw, bracket, results, schedule, periods

| # | Endpoint | Body | Success | Notes |
|---|---|---|---|---|
| 18 | `POST /api/tournaments/{id}/draw` | — | `TournamentBracketAdminDto` (the active version: knockout rounds for `Knockout`, `Group` matchday rounds for groups/league) | requires `RegistrationClosed`; eligible = `Approved`+`Active`; below `MinParticipants` → `409 Not enough eligible participants…`; **crypto-random seeding — no ordering input exists anywhere**. Sets `Ongoing` + `stage`; notifies every participant (`tournament-draw`, group name for groups) |
| 19 ⚡ | `POST /api/tournaments/{id}/draw/redraw` | `{ "reason": "…" }` (required) | `TournamentBracketAdminDto` (new `versionNumber`, old matches `Cancelled`) | only while `Ongoing` and no results recorded yet; group redraw is allowed until the knockout stage exists |
| 20 | `GET /api/tournaments/{id}/bracket` | — | `TournamentBracketAdminDto` | `404 No draw has been performed for this tournament yet.` (before the first draw) |
| 21 | `GET /api/tournaments/{id}/groups` | — | `TournamentGroupsAdminDto` | computed standings with registration ids, live suggestion, confirmed badges and `tieNote` |
| 22 | `GET /api/tournaments/{id}/qualifiers/preview` | — | `TournamentQualifierPreviewDto` | pure computation (no writes) over the Active Groups version |
| 23 | `POST /api/tournaments/{id}/qualifiers/confirm` | `ConfirmTournamentQualifiersRequest` | `TournamentBracketAdminDto` | persists qualifiers, flips participation (`Qualified`/`Eliminated` notifications), generates the knockout bracket; idempotent on an identical list |
| 24 ⚡ | `POST /api/tournaments/{id}/final-standings/confirm` | `{ "reason": "…" }?` | `TournamentFinalStandingsDto` | **RoundRobin only**; requires every fixture decided (Cancelled fixtures don't block); completes the tournament, awards placements, notifies points/champion |
| 25 | `POST /api/tournament-matches/{matchId}/result` | `RecordTournamentMatchResultRequest` | `TournamentMatchAdminDto` | result/correction/walkover; see below |
| 26 | `PUT /api/tournament-matches/{matchId}/schedule` | `ScheduleTournamentMatchRequest` | `TournamentMatchAdminDto` | `scheduledAt`/`venue` null clears; status editable only within `Pending`/`Ready`/`Cancelled` and only while undecided |
| 27 | `PUT /api/tournament-matches/{matchId}/periods` | `{ "periods": [{ "periodNumber": 1, "scoreA": 6, "scoreB": 4 }] }` | `TournamentMatchAdminDto` | full-replace upsert; empty list clears all periods; scores nullable (partially known); max 20 periods |
| 28 | `GET /api/tournaments/{id}/leaderboard` | — | `TournamentLeaderboardAdminDto` | adds `registrationId` per entry |
| 29 | `GET /api/tournaments/{id}/points` | — | `TournamentPointsEntryAdminDto[]` | full append-only ledger |

**Draw note:** `POST …/draw` is a single button for every format and always returns the active version as a `TournamentBracketAdminDto`. `Knockout` generates bracket rounds (`Main`/`ThirdPlace`); `GroupsKnockout`/`RoundRobin` create balanced groups + round-robin fixtures, set `stage: "Groups"`, and the returned rounds are `Group` matchdays (the public/admin groups and fixtures endpoints become populated). There is no ordering/matching input and no per-participant pairing UI to build.

Result request/response:
```json
{ "scoreA": 2, "scoreB": 1, "winnerRegistrationId": "b1e0…", "note": "Great match" }
```
- `Pending/Ready` match → records a new result: winner advances (auto-advance via materialized feeders), loser → `Eliminated`, optional per-match-win points, completion cascade when the last match (final + optional third-place) is decided. **The response does not carry a completion flag** — observe the tournament flipping to `status: "Completed"`. When `thirdPlaceMatchEnabled`, the third-place match must also be recorded before completion fires.
- **Walkover:** omit scores and name the winner → `status: "Walkover"` (use for pre-decided forfeits).
- Re-submitting the **identical** result returns the current state with zero side effects (idempotent); a *different* result on a decided match is a **correction** (only while `Ongoing`; winner-changing corrections are refused once downstream matches are decided). **Group fixtures cannot be corrected once the knockout stage exists.**
- Validation failures are **400** (see §2): tie without winner, winner mismatch, negative/missing scores, winner not a participant.
- Tie under `AdminMustDecide` requires an explicit winner → `400 The scores are tied; name the winner.`; under `SecureCoinToss` a tie is resolved server-side (crypto coin toss, recorded in `tieBreakNote`).
- At completion the leaderboard gains `placement` 1–4 and the ledger gains `PlacementAward` entries; finishers other than the champion show `participationStatus: "Eliminated"`. Withdrawn/disqualified participants are excluded from the completed leaderboard.

`TournamentMatchAdminDto` carries ids (`participantA/BRegistrationId`, `winnerRegistrationId`, `loserRegistrationId`, `nextMatchId`, `feederSlot`, `resultEntered*`) plus the group-stage fields `groupId`, `matchday`, `scheduledAt`, `venue`, `periods`. The public bracket/fixtures expose names/scores only.

**Qualifier preview** (`TournamentQualifierPreviewDto`):
```json
{
  "tournamentId": "8f2a…", "groupsDrawVersionId": "dd01…", "groupCount": 2,
  "qualifiersPerGroup": 2, "bestOfRemainingCount": 1, "qualifiedCount": 5,
  "bracketSize": 8, "byes": 3, "roundNames": ["Quarter-finals", "Semi-finals", "Final"],
  "suggestionDecisive": true,
  "groups": [{
    "groupId": "gg01…", "groupNumber": 1, "name": "Group A",
    "suggested": [{ "registrationId": "b1e0…", "name": "Omar Khaled", "rankInGroup": 1, "points": 7, "tieNote": null }]
  }],
  "atLarge": [{ "registrationId": "b2e1…", "name": "Sara Ali", "sourceGroupNumber": 2, "rank": 1, "points": 6, "tieNote": null }],
  "problems": []
}
```
`problems` is empty when the confirmation can proceed; e.g. an unresolved `AdminMustDecide` tie straddling the boundary produces a problem string. `suggestionDecisive` is false when at least one group boundary is undecided.

**Qualifier confirm** body:
```json
{
  "groups": [{ "groupId": "gg01…", "qualifierRegistrationIds": ["b1e0…", "b2e1…"] }],
  "bestOfRemainingRegistrationIds": ["b3e2…"],
  "reasons": [{ "registrationId": "b3e2…", "reason": "Top scorer across groups" }]
}
```
- The body carries the **full confirmed list**. Omit a group to apply its suggestion. `bestOfRemainingRegistrationIds: null` applies the at-large suggestion; an explicit list (empty or not) overrides it.
- Every registration whose confirmed set/order deviates from the suggestion requires an entry in `reasons` (`400 A reason is required for every qualifier that deviates from the suggestion.`). Duplicated groups/registrations, unknown groups, and removed participants are rejected (`400`/`409`).
- Re-confirming the identical list is idempotent; the generated knockout bracket is returned. Once bracket results exist the qualifiers are frozen (`409 The knockout stage already has results; qualifiers can no longer be changed.`).

**RoundRobin final standings** response:
```json
{
  "tournamentId": "8f2a…", "completedAt": "2026-11-26T20:00:00+00:00",
  "championRegistrationId": "b1e0…", "championName": "Omar Khaled",
  "placements": [
    { "placement": 1, "registrationId": "b1e0…", "name": "Omar Khaled" },
    { "placement": 2, "registrationId": "b2e1…", "name": "Sara Ali" }
  ]
}
```
Only `RoundRobin` uses this route (`409 Only RoundRobin leagues confirm final standings…`); a Groups+Knockout tournament completes through the knockout final. Unresolved ties on points at the top/placement boundary block the confirm (`409`); the reason is optional but recorded in the audit.

#### Points

| # | Endpoint | Body | Success | Notes |
|---|---|---|---|---|
| 30 ⚡ | `POST /api/tournaments/{id}/points/adjust` | `{ "registrationId": "…", "teamId": null, "amount": 5, "note": "…" }` | `TournamentPointsEntryAdminDto` | exactly one of registrationId/teamId (`400` otherwise); amount ≠ 0 (`400`); `404` when the registration/team has no registration in this tournament; event key unique per tournament (`409` on collision) |
| 31 ⚡ | `POST /api/tournaments/{id}/points/{entryId}/reverse` | `{ "reason": "…" }` (required, `400` without) | `TournamentPointsEntryAdminDto` (mirrored negative entry, `action: "Reversal"`, `relatedEntryId` set) | **any** ledger entry can be reversed — including `PlacementAward`; double reversal → `409 This entry has already been reversed.`; reversing a reversal → `409 This entry is already a reversal.`; unknown entry → `404` |
| 32 | `PUT /api/tournaments/{id}/points/config` | `UpdateTournamentPointsConfigRequest` | `TournamentPointsConfigDto` | null fields unchanged; `409 The points configuration is frozen once the draw has been performed.` |
| 33 | `PUT /api/tournaments/{id}/groups/config` | `UpdateTournamentGroupsConfigRequest` | `TournamentDto` | null fields unchanged; same freeze as points config; format-aware validation |

Points-config body:
```json
{
  "pointsForChampion": 100, "pointsForRunnerUp": 60, "pointsForThird": 40, "pointsForFourth": 20,
  "pointsPerMatchWin": 0,
  "distributionMode": "TeamOnly", "memberPointsSharePercent": 50, "tieBreakPolicy": "AdminMustDecide",
  "pointsPerGroupWin": 3, "pointsPerGroupDraw": 1, "pointsPerGroupLoss": 0
}
```
(`pointsPerMatchWin: 0` disables the rule; group points with `0` are stored as null/off. Defaults come from `Tournaments:DefaultPoints`.)

Groups-config body:
```json
{
  "groupCount": 2, "qualifiersPerGroup": 2, "bestOfRemainingCount": 1,
  "pointsPerGroupWin": 3, "pointsPerGroupDraw": 1, "pointsPerGroupLoss": 0,
  "tieBreakers": ["HeadToHead", "ScoreDifference"],
  "forfeitPolicy": "ScoreAsLoss", "forfeitWinnerScore": 3, "forfeitLoserScore": 0
}
```

#### "المجريات" feed (admin)

| # | Endpoint | Body | Success | Notes |
|---|---|---|---|---|
| 34 | `POST /api/tournaments/{id}/feed` | `PostTournamentFeedEntryRequest` | `TournamentFeedEntryAdminDto` | manual types only: `MatchStarted`, `PeriodResult`, `Note`, `Announcement`; Arabic text required (≤ 1000); `matchId` must belong to the tournament's Active draw version; a linked `PeriodResult` requires `periodNumber` + both scores |
| 35 | `PUT /api/tournaments/feed/{entryId}` | `EditTournamentFeedEntryRequest` | `TournamentFeedEntryAdminDto` | text and/or facts; null fields unchanged; audited before/after; soft-deleted entries cannot be edited |
| 36 | `DELETE /api/tournaments/feed/{entryId}` | `{ "reason": "…" }` (required) | `TournamentFeedEntryAdminDto` (soft-deleted) | reason is audit-only, never shown on the feed |
| 37 | `GET /api/tournaments/{id}/feed` | — | `TournamentFeedEntryAdminDto[]` | includes soft-deleted entries, `eventKey`, author/editor/deleter names and timestamps |

`TournamentFeedEntryAdminDto`:
```json
{
  "id": "f1…", "tournamentId": "8f2a…", "sequenceNumber": 41,
  "authorType": "Admin", "type": "Note", "text": "…",
  "matchId": "b6d1…", "groupId": "gg01…", "groupNumber": 1, "matchday": 1,
  "periodNumber": null, "scoreA": null, "scoreB": null, "eventKey": null,
  "postedAt": "2026-11-25T19:30:00+00:00", "postedByName": "K-HUB Admin",
  "editedAt": null, "editedByName": null,
  "isDeleted": false, "deletedAt": null, "deletedByName": null
}
```

System entries (`DrawCompleted`, `MatchResult`, `QualificationConfirmed`, `ParticipantRemoved`, `ChampionDecided`) are created/refreshed automatically by the business operations and cannot be posted/edited/deleted manually. `ParticipantRemoved` text never includes the private removal reason. Every feed mutation evicts the public feed cache.

### 4.5 Admin uploads

#### `POST /api/uploads/image?folder=general` (`multipart/form-data`, `Uploads` bucket, 7 MB cap)
Field `file`. `folder` ∈ `courts | coaches | general` (query). `200 { "url": "/uploads/general/9d1b….png" }`.
Payment proofs, team photos and member photos are **not** uploaded here — they ride inside the registration multipart calls (§4.3). Errors: `400` invalid folder/empty file/validation per §2.

---

## 5. Admin console flow (the whole tournament in order)

1. **Create** — `POST /api/tournaments` with the format (`Knockout`, `GroupsKnockout`, `RoundRobin`), participation type, fee/currency, dates and (for group formats) the group config. The response is a `Draft` `TournamentDto`; edit with `PUT /api/tournaments/{id}`.
2. **Open registration** — `POST /api/tournaments/{id}/publish`. Optional: `POST …/roster/lock` (stops new registrations/self-cancels) and `POST …/roster/unlock` (reason required, pre-draw only). Use `POST …/roster/add` for manual individual entries. `POST …/close` closes the window (the deadline closes it lazily too).
3. **Registrations** — `GET /api/tournaments/{id}/registrations?status=&paymentStatus=` → review `paymentProofImageUrl` → `POST /api/tournament-registrations/{id}/payment/verify` (or `/payment/reject`, or `/approve` for a waiver). Withdraw/disqualify with `{ reviewNote, reversePoints }` when someone must leave.
4. **Configure (pre-draw)** — `PUT …/groups/config` and `PUT …/points/config`; both freeze forever after the first draw (`409`). Set group count/qualifiers/at-large count, group points, tie-breaker order, forfeit policy/scores.
5. **Draw (one button)** — `POST …/draw`. No participant ordering or manual pairing exists. Knockout → bracket; GroupsKnockout/RoundRobin → balanced groups + round-robin fixtures (`stage: "Groups"`). Re-draw only before results: `POST …/draw/redraw` with a reason.
6. **Groups & updates** — `GET …/groups` (admin, ids + suggestion) and `GET /api/public/tournaments/{slug}/groups`/`/fixtures` for the public view. Schedule with `PUT /api/tournament-matches/{id}/schedule` (`scheduledAt`, `venue`, optional `Pending/Ready/Cancelled`), add period scores with `PUT …/periods`, record results with `POST …/result`. Post the running commentary with `POST …/feed`; the public polls `GET /api/public/tournaments/{slug}/feed?sinceSequence=…`.
7. **Confirm qualifiers (GroupsKnockout)** — `GET …/qualifiers/preview` → `POST …/qualifiers/confirm` with the full per-group lists, at-large list and override reasons. This persists the qualifier rows, notifies `Qualified`/`Eliminated`, and generates the knockout bracket (`stage: "Knockout"`).
8. **Knockout** — schedule/periods/results as above. Winners advance automatically; losers are `Eliminated`. The third-place match (if enabled) must be decided too.
9. **Champion** — the final result flips the tournament to `Completed`; the ledger gains placement entries, the leaderboard gains `placement`, the feed gets `ChampionDecided`, the champion is notified. For **RoundRobin**, use `POST …/final-standings/confirm` instead of a final.
10. **Points** — inspect `GET …/leaderboard` and `GET …/points`; correct with `POST …/points/adjust` (⚡) and `POST …/points/{entryId}/reverse` (⚡). Public totals appear on `/api/public/rankings/*` and each player's `/api/public/players/{userId}/tournament-profile`.
11. **Publish** — the public dashboard (`GET /api/public/tournaments/{slug}/dashboard`) is the single landing-page call: stage, groups, upcoming/recent fixtures, bracket, leaderboard, latest feed and top performers.

---

## 6. Core frontend flows (exact call sequences)

### 6.1 Browse → detail → register (individual, paid)

1. `GET /api/tournaments` → list; show `status`, `usedCapacity/maxParticipants`, `registrationDeadline` countdown. Register button visible only while `status === "RegistrationOpen"`, not full, and `rosterLockedAt == null`.
2. `GET /api/tournaments/{slug}` → detail (`rulesText`, fees, format, group config).
3. `GET /api/tournaments/{slug}/participants` → participants tab; `GET /api/tournament-teams/{id}` → teams tab (use `tournamentId` from the detail DTO).
4. Login first (`POST /api/auth/login`); keep `accessToken` in memory/localStorage; attach `Authorization`.
5. `POST /api/tournament-registrations` (multipart with proof file + acknowledgment) → `status: "Pending"`, `paymentStatus: "ProofUploaded"` → UI: "awaiting payment verification" badge; disable the register button.
6. Admin verifies (`POST …/payment/verify`) → the user receives the *Payment Confirmed* notification (REST + SignalR) and `GET /api/tournament-registrations/mine` now shows `status: "Approved"`, `paymentStatus: "Confirmed"`, `participationStatus: "Active"`.
7. Rejected: `paymentStatus: "Rejected"`, `status: "Rejected"` → show the rejection reason from the notification; the user may **register again** while the window is open.
8. Cancelled (self): badge "cancelled"; re-register allowed while the window is open and the roster is unlocked.

### 6.2 No free tournaments
Every tournament charges a positive entry fee (`entryFee > 0`; create/update reject fee ≤ 0 and require a currency). Every registration posts the payment fields and always awaits payment verification — there is no auto-approve path.

### 6.3 Team registration (captain flow)
1. Tournament `participationType === "Team"` → team form: team name, required team photo, member rows (name required; account link and member photo optional).
2. Captain (logged-in) submits `POST /api/tournament-teams/{tournamentId}` (multipart) → `TournamentTeamDto` with `registrationStatus: "Pending"` and `photoUrl`.
3. Payment verification mirrors §6.1 — **the captain is the only notification recipient for teams** (members are not notified).
4. `GET /api/tournament-teams/{tournamentId}/mine` → captain's dashboard; public `GET /api/tournament-teams/{tournamentId}` lists only approved teams (with photos).
5. Cancelling the registration (captain, while `Pending`) notifies the captain only.

### 6.4 Public tournament page
1. `GET /api/public/tournaments/{slug}/dashboard` → hero, stage, champion, stats, top performers.
2. Render tabs from the same response: groups (`groups`), fixtures (`upcoming`/`recent`), bracket (`bracket`), leaderboard (`leaderboard`), news (`recentFeed`).
3. Poll the feed incrementally: keep `lastSequenceNumber`; call `GET /api/public/tournaments/{slug}/feed?sinceSequence={last}` every few seconds while the page is visible; append `entries` and replace the watermark.
4. Participant gallery: `GET /api/public/tournaments/{slug}/participants` (photos included).
5. Player profile links use `userId` from `players/{userId}/tournament-profile` / the rankings; team links use `teamId`.

### 6.5 Admin verification console
1. `GET /api/tournaments/{id}/registrations?status=Pending` → queue with `paymentProofImageUrl`, `transactionReference`, `amountDue/currency`.
2. Proof image: render `/uploads/payment-proofs/…` directly (static files, see §9).
3. Verify → `POST …/payment/verify` (optionally `paymentNote`); Reject → `POST …/payment/reject` with `reviewNote` (becomes the safe reason shown to the captain).
4. Waiver: `POST …/approve` for a `Pending` registration (skips payment, sets `Waived`).

### 6.6 Cancel registration
User: `POST /api/tournament-registrations/{id}/cancel` — only `Pending` and while the roster is unlocked. After approval, withdrawal is admin-mediated (`POST …/withdraw`).

---

## 7. Notifications (tournaments module)

Delivery channels: **REST** (`GET /api/notifications`) and **SignalR** (push). Every event creates one row per recipient (dedupe key: `userId + sourceType + sourceId + status`) and pushes it live.

**Teams are captain-only** across the whole module: member accounts are never notified, even when they have an account. The captain is the `participantUserId` of the team registration.

**Hub:** `GET /hubs/notifications` (`[Authorize]`) — negotiate with `access_token` query string:
```ts
new signalR.HubConnectionBuilder()
  .withUrl(`${baseUrl}/hubs/notifications`, { accessTokenFactory: () => token })
  .withAutomaticReconnect()
  .build();
```
(The server accepts `access_token` **only** on `/hubs/notifications` paths.) **Client event:** `NotificationReceived` with a single `NotificationDto` argument — the same shape as the REST list items. CORS `AllowCredentials` is enabled, which websockets require.

**Raw wire protocol:** `POST /hubs/notifications/negotiate?negotiateVersion=1` (Bearer header) → `{ "negotiateVersion": 1, "connectionId": "…", "connectionToken": "…", "availableTransports": [WebSockets | ServerSentEvents | LongPolling] }`. The websocket URL must carry the **`connectionToken`** as `?id=` (not `connectionId`): `ws://…/hubs/notifications?id={connectionToken}&access_token={jwt}`. Handshake: send `{"protocol":"json","version":1}\u001e`, the server replies `{}\u001e`; the push frame is `{"type":1,"target":"NotificationReceived","arguments":[NotificationDto]}\u001e`.

**Payload discriminators:**

| `sourceType` | Used by | `sourceId` |
|---|---|---|
| `tournament-registration` | registration/payment/removal events | registration id |
| `tournament-draw` | draw published | draw version id |
| `tournament-participation` | qualified/eliminated | registration id (knockout elimination uses the match id) |
| `tournament-points` | points awarded | ledger entry id |

| Event | `sourceType` / `status` | `type` | Recipients | Message intent (Arabic copy sent) | UI should |
|---|---|---|---|---|---|
| Payment Confirmed | `tournament-registration` / `PaymentConfirmed` | `success` | registrant / captain | `تم تأكيد دفعك وقبول تسجيلك في بطولة {title}. بالتوفيق!` | toast + refresh my-registrations |
| Payment Failed | `tournament-registration` / `PaymentFailed` | `danger` | registrant / captain | reserved — no trigger until a gateway/webhook exists | render generically if received |
| Payment Rejected | `tournament-registration` / `PaymentRejected` | `danger` | registrant / captain | `لم يتم تأكيد الدفع… السبب: {reason}. يمكنك تقديم طلب تسجيل جديد…` | show reason, offer "register again" |
| Registration Cancelled (self) | `tournament-registration` / `RegistrationCancelled` | `info` | registrant / captain | `تم إلغاء تسجيلك في بطولة {title}.` | clear pending-payment UI |
| Registration Cancelled (tournament cancelled) | `tournament-registration` / `RegistrationCancelled` | `info` | every pending/approved registrant (captain only for teams), exactly once | `تم إلغاء بطولة {title} من قِبل الإدارة؛ لن تشارك في هذه البطولة.` | big banner; no refunds promised |
| Registration created (admin-only) | `tournament-registration` / `Pending` \| `Approved` | `info` | all active admins | `قام {name} بالتسجيل في بطولة {title}…` | refresh registration queue |
| Payment waived / manual approve | `tournament-registration` / `Approved` | `success` | registrant / captain | `تمت الموافقة على تسجيلك في بطولة {title}. بالتوفيق!` | confirmed badge |
| Manual roster add | `tournament-registration` / `ParticipantAdded` | `success` | added user | `تمت إضافتك إلى بطولة {title} من قبل الإدارة. بالتوفيق!` | refresh my-registrations |
| Withdrawn (admin) | `tournament-registration` / `Withdrawn` | `info` | registrant / captain | `تم سحب تسجيلك من بطولة {title}.` | removed-from-bracket banner |
| Disqualified (admin) | `tournament-registration` / `Disqualified` | `danger` | registrant / captain | `تم استبعاد مشاركتك من بطولة {title}. راجع الإدارة لمزيد من التفاصيل.` | banner + contact admin |
| Draw performed | `tournament-draw` / `Draw` | `info` | each participant (registrant/captain) | `تم سحب قرعة بطولة {title}.` + `مجموعتك: {group}` for groups | link to bracket |
| Qualified | `tournament-participation` / `Qualified` | `success` | qualifier / captain | `تأهلت إلى مرحلة خروج المغلوب في بطولة {title}. بالتوفيق!` | knockout badge |
| Eliminated at qualification | `tournament-participation` / `Eliminated` | `info` | non-qualifier / captain | `لم تتأهل إلى مرحلة خروج المغلوب في بطولة {title}. شكرًا لمشاركتك.` | participation-ended badge |
| Eliminated from knockout | `tournament-participation` / `Eliminated` | `info` | loser / captain (sourceId = match id) | `انتهت مشاركتك في بطولة {title}. شكرًا لمشاركتك.` | bracket exit |
| Points awarded | `tournament-points` / `PointsAwarded` | `success` | registrant / captain | champion/placement/match-win/group copy; **no point amounts** | refresh profile/rankings |
| Champion | `tournament-points` / `PointsAwarded` (placement 1) | `success` | champion / captain | `حصلت على نقاط البطولة كبطل لبطولة {title}. مبروك!` | champion banner |

Guarantees: exactly-once per recipient/registration/event (even across concurrent duplicate events); notification failures never affect the business outcome (ops are already committed). Sensitive data never appears in payloads: no payment references, no proof URLs, no phones, no admin notes, no point amounts, no removal reasons (the reject `reason` to the captain is the only free text, by design).

---

## 8. Public API field exposure

Exposed publicly: tournament catalog fields (incl. `usedCapacity`, fees, schedule, format/stage, group config, tie-breakers, forfeit policy), participant **names + photos** (individual profile photo; team photo + member names/photos), team **names + captain name + member full names + photos** (no phones), bracket (names/scores/status/tie-break note/periods/schedule/venue, version/bye counts), group tables (names + numbers + suggestion flags), fixtures (matchday/group name/names/scores/periods/status/schedule/venue/walkover flag), leaderboard (position/name/points/placement), dashboard (aggregation of the above), feed (facts only), player profile (display name/photo/points/cards/monthly) and rankings (`userId`/`teamId` as public link keys).

**Intentionally never exposed publicly:** registration ids/user ids/emails on public tournament endpoints, `paymentProofImageUrl`, `transactionReference`, phones, `paymentNote`/`reviewNote`, audit trail (admin-only), draw fingerprint (admin-only), group ids (public groups/fixtures use numbers/names only), points ledger (`eventKey`, actors, amounts per entry — admin-only), internal member point-distribution entries (never in any leaderboard), feed author/edit/delete metadata and private removal reasons, and tournaments in `Draft` status (they 404 publicly). Admin DTOs (`TournamentBracketAdminDto`, `TournamentRegistrationAdminDto`, `TournamentPointsEntryAdminDto`, `TournamentGroupsAdminDto`, `TournamentFeedEntryAdminDto`, `TournamentQualifierPreviewDto`) carry the internals and require the Admin role.

---

## 9. File uploads

- **Field names:** `PaymentProofImage` (individual/team), `TeamPhoto` (team, required), `Members[i].Photo` (optional). All are single `IFormFile`s.
- **Allowed types:** `.jpg`/`.jpeg` (`image/jpeg`), `.png` (`image/png`), `.webp` (`image/webp`) — extension, content-type **and magic bytes** must all agree.
- **Size:** ≤ **5 MB** per file (server-side); the whole multipart body ≤ **12 MB** for individual registration and ≤ **64 MB** for team registration (`RequestSizeLimit`).
- **Endpoints:** proofs/team/member photos are uploaded **inline** with the registration calls — there is no separate upload endpoint for them. (Admin-only `POST /api/uploads/image` exists for courts/coaches/general images.)
- **Folders:** `/uploads/payment-proofs/…`, `/uploads/team-photos/…`, `/uploads/member-photos/…`; profile photos are served from their existing profile folder.
- **Retrieval:** files are stored under `wwwroot/uploads/{folder}/{guid}{ext}` and served as **static files** at `PublicPath = "/uploads"` — e.g. `"/uploads/payment-proofs/9d1b….png"` is a plain `<img src>` relative to the API base (`https://localhost:7187/uploads/payment-proofs/9d1b….png`). Static responses are `Cache-Control: public,max-age=604800,immutable` and pass through the CORS policy — no auth header needed; just set `src`.
- Failed registrations delete **all** files they uploaded (proof/team/member photos) — no orphans.
- `PaymentProofImageUrl` is visible **only** on own (`mine`) and admin DTOs — never publicly; `PhotoUrl` fields are public by design.

---

## 10. Business rules the UI should mirror

1. **Window:** registration is open only while `status === "RegistrationOpen"`, `now ∈ [registrationOpensAt, registrationDeadline]`, and `rosterLockedAt == null` (client-side clock is fine for UX; the server re-checks). The status string is not time-gated — gate the register button on the window times too.
2. **Capacity:** `usedCapacity >= maxParticipants` ⇒ full (slots are reserved at registration and released on reject/cancel/pre-start withdraw/DQ). `maxParticipants: null` ⇒ unlimited.
3. **Duplicates:** one active registration per user per tournament; one team per captain per tournament; team names unique (case/space-insensitive); payment references unique across **all** tournaments; member name/account unique across teams of the same tournament.
4. **Payment (all tournaments):** `entryFee > 0`; every registration requires method + reference + proof, then verification.
5. **Account gate (individual):** display name + profile photo required; `profile_incomplete` means "finish your profile first". Team registration does not gate the captain's profile — the team photo is required instead.
6. **Team sizes:** `minTeamSize ?? 1 … maxTeamSize ?? 50`; member names 2–150, unique per team; member photos optional.
7. **Self-cancel:** only while `Pending` and roster unlocked. After approval the user cannot leave — admin `withdraw`/`disqualify` only.
8. **Slug is the public key:** catalog/detail/bracket/groups/fixtures/dashboard/feed/leaderboard/participants address tournaments by slug; ids are only in admin routes (and the public player/team ids used as profile links).
9. **Public staleness:** catalog/detail/groups/fixtures/dashboard/bracket/leaderboard/profile ~120 s; rankings ~60 s; feed ~15 s. Poll the feed incrementally; rely on SignalR for notifications rather than hammering refresh.
10. **Deadlines are lazy:** when the deadline passes, the *next* public request flips the status — don't be surprised by a brief window where the list says `RegistrationOpen` but registration returns 409.
11. **Draw fairness:** admins cannot seed/order/reshuffle; the draw input is only the tournament id — don't build such controls. Re-draw requires a reason and is blocked after results.
12. **Freeze:** points config, groups config and roster unlock all freeze at the first draw (409 afterwards). Roster lock stays available but cannot be undone after the draw.
13. **One draw version is live:** re-draws supersede old versions (their matches become `Cancelled`); always render the bracket returned by the latest call/public endpoint.
14. **Qualifier confirmation is authoritative:** the body carries the full confirmed list; deviations need reasons; the generated bracket is the source of truth afterwards.
15. **RoundRobin is a single group:** it never confirms qualifiers; completion is `POST …/final-standings/confirm` once every fixture is decided.
16. **Feed is append-only for the public:** the admin can edit/soft-delete; public clients see only current (non-deleted) entries with a `sequenceNumber` watermark.

---

## 11. Known limitations / not implemented

- **Online payment gateway / webhooks:** none. Payment is manual proof review. The *Payment Failed* notification type exists but is reserved (no trigger until a gateway/webhook records failures).
- **Refunds:** `Refunded` payment status is reserved; no refund flow or policy exists (cancel notifications never mention refunds).
- **Below-minimum auto-cancel:** not implemented — the draw refuses (`409`) below `MinParticipants`; cancellation is always manual.
- **Registration edits after rejection:** none — rejections are final; users register anew.
- **Pagination:** none on list endpoints; the feed and rankings clamp `take`, notifications clamp to 200.
- **Admin "cancel registration" endpoint:** does not exist by design (admin-side exit = reject/withdraw/disqualify).
- **Result corrections after completion:** blocked — cancel + re-draw is the sanctioned recovery path.
- **`Verified` payment status:** currently unused (verification confirms directly).
- **Legacy knockout tournaments:** `stage` stays `None` until their existing draw is re-run/mapped; treat `None` with `format: "Knockout"` as a knockout tournament for rendering.

---

## Appendix A — Live verification (2026-11-13, historical)

Verified live against the running API (Development, HTTP profile `http://localhost:5187`) with a **scratch database** (`KHubApiDocVerify` on the local SQL Server, selected via a `ConnectionStrings__DefaultConnection` environment override — no shared database was touched), one seeded admin and four users registered through the API. ≈130 calls with `curl.exe` across five scripted phases; every status code, error message and field shape quoted for the original knockout/registration/payment surface was captured from a live response. Two tournaments were driven to full completion (8 recorded results, one by walkover), one tournament was cancelled with registrants in all three states, and a real websocket received a live push.

### What verification found and fixed

**Code fix (real bug):** `TournamentDrawService` and `TournamentMatchService` inject the *concrete* `TournamentPointsService`, which was not registered in DI — the API **crashed at startup**. Fixed by registering the concrete service and mapping the interface in `KHub.Infrastructure/DependencyInjection.cs`.

**Doc corrections applied from live responses:**

- Match-result and manual-adjust input validation return **400**, not 409; admin bracket before the first draw → **404**; the deadline-passed message is effectively unreachable.
- UTC timestamps render `+00:00` (not `Z`); decimals serialize with 2 decimals; `roles` is `string[]`.
- Cancel fan-out: `Rejected` got 0 notifications, `Approved`/`Pending` exactly 1 each.
- Manual approve and admin withdraw are idempotent (repeat 200); double reverse → 409; reversing a `PlacementAward` is allowed.
- The result response has no completion flag — completion is observed via the status flip; placements 2–4 only in the leaderboard; withdrawn participants excluded from the completed leaderboard.
- `ValidationProblemDetails` keys are PascalCase for JSON bodies and camelCase for form binding.

### Phase results (all checks green for the 2026-11-13 surface)

| Phase | Covered |
|---|---|
| S1 setup | banner/health, auth, CORS, tournament create/publish/edit/list, draft 404, republish 409, capacity-shrink 409, role 403 |
| S2 registrations | paid individual/team registrations, duplicate/capacity/window errors, admin payment verify/reject/waive, participants + cache staleness, notifications, audit |
| S3 knockout | public bracket shell, points config, close + draw, below-min 409, config freeze, result validation, advance/eliminate, idempotent resubmit, redraw, withdraw→walkover, leaderboards, ledger |
| S4 ops/errors | third place, placements 1–4, points adjust/reverse, cancel fan-out, reopen, uploads, 401/403/404/400/429 shapes |
| S4b fix-ups | disqualify, manual-approve waiver, SignalR end-to-end, notification CRUD |

---

## Appendix B — Scratch-database smoke test (2026-11-18)

The groups/feed/dashboard revision was checked with **6 tournament calls** against a brand-new scratch database (`KHubTournamentsSmoke20261118` via a `ConnectionStrings__DefaultConnection` environment override; the API's startup migration created the schema; the database was dropped at the end and no shared database was touched). Admin login and health-check startup were setup only. Because `POST /api/tournaments` always creates a `Draft`, the scratch row was flipped to `RegistrationOpen` directly in the scratch DB (setup, not an API call) so the public routes would render it. The six calls:

1. `POST /api/tournaments` — create a `GroupsKnockout` tournament with group config (admin) → `200`, `format: "GroupsKnockout"`, `stage: "None"`, group fields and normalized tie-breaker CSV present.
2. `GET /api/public/tournaments/{slug}/dashboard` → `200`, all documented keys present (`groups`, `upcoming`, `recent`, `leaderboard`, `recentFeed`, `topPerformers`), empty arrays for the un-drawn tournament; `bracket`/`championName` omitted while null.
3. `GET /api/public/tournaments/{slug}/participants` → `200 []` (no registrations yet).
4. `GET /api/public/tournaments/{slug}/fixtures` → `200 []` (no draw yet).
5. `GET /api/public/tournaments/{slug}/feed?sinceSequence=0&take=50` → `200 { "lastSequenceNumber": 0, "entries": [] }`.
6. `GET /api/public/players/{userId}/tournament-profile` → `200`, `totalPoints: 0`, empty `achievements`/`monthly`, `profileImageUrl` omitted (null).

No contract mismatch was found; the only doc adjustment was to state explicitly that `bestOfRemainingCount: 0` and group points `0` are stored/returned as `null`, and that the dashboard's `leaderboard` is always present while `bracket` is omitted until knockout rounds exist. The smoke test intentionally did not drive a draw or results; the deeper flows remain covered by unit tests (`304/304` on the full suite for this revision).
