# Tournaments — Premium Arabic-First Design Plan

Status: **Design only — awaiting approval.** Supersedes the phase list in `TOURNAMENTS_FRONTEND_PLAN.md`. Backend contract is final.

Contract check: `src/types/tournaments.ts` is the 2026-11-18 revision. The matching reference currently sits at `src/utils/backend-docs/TOURNAMENTS_API_REFERENCE.md`; the copy under `backend-docs/` is still the 11-13 edition. Step 0 moves/replaces it so docs and types agree. Nothing below invents fields or endpoints.

## 1. Visual direction — “clubhouse championship”

- Deep navy ink on warm ivory paper, trophy gold hairlines, one live accent. Arabic editorial display type, generous whitespace, oversized tabular numerals. It should feel like a members’ club tournament board, not a SaaS dashboard.
- Reuse the existing K-HUB V8 palette (`--primary`, `--gold`, `--cream`, `--shadow`) and `Cairo`; no new font. Add a scoped tournament layer for surfaces, radii and motion.
- Arabic-first: RTL by default via `dir`, logical CSS (`margin-inline`, `inset-inline`), mirrored chevrons. Copy lives in `ar` first, then `en`/`fr`. Scores, dates and fees use `ar-EG-u-nu-latn` `Intl` formatting so digits stay Latin and scannable.
- Imagery: full-bleed sport photography under a navy scrim for heroes; cream cards for content; gold only for achievement, never for every border.

## 2. Design tokens (scoped `.tq`; aliases, not a second global theme)

```css
--tq-ink:#0B2233; --tq-ink-2:#143A52; --tq-paper:#F4EDDF; --tq-surface:#FFFDF7;
--tq-gold:#C4A46B; --tq-gold-soft:#EAD9B4; --tq-line:#E2D4BA; --tq-muted:#746B5B;
--tq-green:#1F8A5B; --tq-live:#C24B3F;
--tq-r-sm:12px; --tq-r:18px; --tq-r-lg:28px;
--tq-shadow:0 18px 50px rgba(7,27,42,.12); --tq-shadow-sm:0 8px 24px rgba(7,27,42,.08);
--tq-ease:cubic-bezier(.22,.61,.36,1); --tq-fast:140ms; --tq-base:220ms;
type: display clamp(2rem,6vw,3.5rem)/800; h2 1.5rem/800; body .95rem/1.65; labels .75rem/700 tracking .08em
```

## 3. Motion & responsiveness

- Entrance: 8px rise + fade, 220ms, stagger 40ms capped at five children. Press: scale .985, 120ms. Live dot: 2s pulse. New feed row: 1.2s gold wash. Winner emphasis: 200ms.
- `@media (prefers-reduced-motion: reduce)` removes transforms, pulses and stagger; no JS animation dependency and no confetti. The live dot stops pulsing under reduced motion.
- Mobile-first from 360px: one column, 16px gutters, 44px targets, safe-area bottom bar. At 768px two columns; at 1100px a 12-column hub with sticky side rail.
- Standings scroll horizontally with a sticky name column; the bracket uses horizontal snap columns; admin actions use bottom sheets on mobile, centered dialogs on desktop (native `<dialog>`, no dependency).

## 4. Pages

**Tournaments list (`/tournaments`)** — editorial hero with season eyebrow, featured open/live event and count stat; sticky filter bar with status segments (مفتوحة / جارية / مكتملة), sport chips and search. Cards show 16:10 sport art, status, format, participation, date, capacity meter, fee and countdown; “سجّل” appears only when the window is open, roster unlocked, not full and no active registration. Skeleton, empty and retry states.

**Tournament hub (`/tournaments/:slug`)** — full-bleed hero with breadcrumb, title, status/stage/format chips, stats strip (participants, matches, fee, dates) and a champion plaque when completed. Sticky section nav: نظرة عامة · المشاركون · الترتيب · المجريات · المجموعات · خروج المغلوب; `?section=` deep-links, sections load lazily, sticky register/status bar on mobile.
- Overview: story/rules, timeline (opens → deadline → starts), top performers, upcoming fixtures.
- Participants: portrait gallery, initials fallback, individual photo or team photo; team cards expand the roster with member names/photos; never phones.
- Standings: sub-tabs “ترتيب المجموعات” and “نقاط البطولة”; qualification badges, tie notes, placement medals; mobile-sticky participant column.
- Match updates: “المجريات” timeline polls the feed every 15s only while visible, keeps `lastSequenceNumber`, pauses on hidden tab, shows a live dot, type icon, score chips and match deep-link; new rows get a brief gold wash and `aria-live="polite"` on additions only.
- Groups: group cards plus fixtures by matchday; RoundRobin renders one league; section hidden for pure Knockout.
- Bracket: round columns with connector lines, byes, third-place match, winner emphasis, scores/periods, schedule/venue; empty shell when no draw.

**Individual registration (`/tournaments/:slug/register`)** — three steps: identity → payment → confirm. Identity is a read-only account card (photo + name from auth/profile, no name input); missing photo/name shows a profile-completeness gate to `/profile`. Payment block is always present (InstaPay/VodafoneCash, reference, proof preview). Confirm includes the required public-data notice (“اسمك وصورتك سيظهران للمشاركين والجمهور”) before submit. Success shows pending-payment status and link to my registrations.

**Team registration (`/tournaments/:slug/register-team`)** — team name, required team photo, member repeater (name, optional phone, optional member photo) bounded by `minTeamSize`/`maxTeamSize`, captain contact, payment, public notice acknowledged by the captain. Client checks duplicate names and size; success returns the team, then status is tracked in my registrations.

**My registrations (`/tournaments/my-registrations`)** — status filter chips, cards with tournament link, registration/payment/participation chips, proof thumbnail, method/reference and dates. Cancel only while `Pending` and roster unlocked. Rejected cards link to notifications for the reason and offer re-register while open. Team captains also see their `getMyTeam` card; 404 is an empty state. Auto-refreshes on tournament notifications.

**Player profile (`/players/:userId`, plus a section on `/profile`)** — public hero with photo/name and big total honorary points (نقاط الشرف); achievement cards with placement, tournament link, sport, date, points, team name/photo; monthly record as a CSS bar chart plus list, newest first. Own profile adds the same section using `user.id`. Empty states for new players.

**Rankings (`/rankings`)** — all-time/monthly toggle with a native month picker (`?month=yyyy-MM`), top-three podium, individuals/teams tabs, top-50 rows with photo, points and links to individual player profiles. Teams have no profile route, so their rows are not fake links.

**Admin catalog (`/admin/tournaments`)** — status-filtered table/cards, stat cards, draft edit, lifecycle actions. “Create” opens a four-step wizard: basics → format & participation → schedule/fee/rules → review. Format cards explain Knockout, GroupsKnockout, RoundRobin; group, points, tie-break, forfeit fields appear only when relevant. Create saves a Draft, then optional points config; publish requires a future deadline.

**Admin workflow (`/admin/tournaments/:id`)** — a guided rail, not free tabs. Knockout: Setup → Registrations → Roster → Draw → Bracket → Champion. GroupsKnockout: the same, then Groups → Qualifiers → Knockout → Champion. RoundRobin: Groups → Final standings → Champion. The rail shows completed/current/locked states and a contextual “next action” card; irrelevant steps are hidden. Pre-draw config (groups/points) freezes after draw; the UI explains the freeze.
- Registrations: payment proof review, verify/reject, waiver approve; “إزالة المشارك” opens a dialog with withdraw/disqualify intent, required reason and a `reversePoints` toggle (default on).
- Roster: lock with note, unlock with required reason (pre-draw only), manual individual add with reason.
- Draw: eligibility count, one button, no seeding controls; redraw with required reason only before results.
- Competition: group standings/fixtures and knockout board; schedule/venue, period scores, result/walkover entry, corrections; live feed composer beside the board. Composer supports MatchStarted, PeriodResult, Note, Announcement; match/period/score fields appear conditionally. Admin feed list shows edit/soft-delete with audit-only reason.
- Qualifiers: preview problems, per-group selection, at-large list, reasons for deviations, confirm; then knockout.
- Champion: completed banner, placements, points ledger with adjust/reverse, audit trail; RoundRobin uses final-standings confirm.

## 5. Components (flat under `src/components/`, repo convention)

| Layer | Components |
|---|---|
| Public | `TournamentHero`, `TournamentSectionNav`, `TournamentCard` (upgrade), `TournamentStatusChip` (upgrade), `TournamentCountdown`, `ParticipantGallery`, `StandingsTable`, `TournamentFeed`, `TournamentBracket` (upgrade), `TournamentLeaderboard` (upgrade), `MatchSheet` |
| Profile | `AchievementCard`, `MonthlyPointsChart`, `RankingsBoard` |
| Forms | `RegistrationStepper`, `ProfileCompletenessCard`, `PaymentFields`, `PublicProfileNotice`, `TournamentMembersEditor` (upgrade) |
| Admin | `TournamentCreateWizard`, `AdminWorkflowRail`, `RegistrationReviewQueue`, `ParticipantRemovalDialog`, `DrawPanel`, `FixtureBoard`, `MatchResultForm` (upgrade), `QualifierPanel`, `ChampionPanel`, `PointsLedger`, `FeedComposer` |

Dialogs use native `<dialog>` + focus return; tables get captions/scope; toast/banner errors reuse existing patterns.

## 6. Routes

| Route | Guard | Page |
|---|---|---|
| `/tournaments` | public | list |
| `/tournaments/my-registrations` | Protected | my registrations (declared before `:slug`) |
| `/tournaments/:slug` | public | hub, `?section=` |
| `/tournaments/:slug/register` | Protected | individual |
| `/tournaments/:slug/register-team` | Protected | team |
| `/players/:userId` | public | player profile |
| `/rankings` | public | rankings, `?month=` |
| `/admin/tournaments` | Admin | catalog + create wizard |
| `/admin/tournaments/:id` | Admin | guided workflow, `?step=` |

## 7. Services, state, contracts

- **`tournamentService.js` (public/user/player):** catalog, detail, participants, teams, dashboard, groups, fixtures, bracket, leaderboard, incremental feed, player profile, rankings (all-time/monthly), my registrations, cancel, my team, individual/team registration. **Fix stale builders:** remove `ParticipantName`; add `AcknowledgedPublicProfile=true`, `TeamPhoto`, `Members[i].Photo`; keep exact PascalCase form keys and proof limits.
- **`tournamentAdminService.js`:** lifecycle, registrations filters/actions, audit, roster lock/unlock/add, groups/points config, draw/redraw, groups/qualifiers/final standings, match result/schedule/periods, leaderboard/ledger/adjust/reverse, feed CRUD. One exported function per endpoint.
- **`tournamentDisplay.js`:** status/stage/format/feed-type meta maps, window/capacity/roster gating, money/date/countdown formatters, error translator (including `profile_incomplete` → profile CTA). API errors surface `error/detail/title`; validation errors flatten.
- **State:** `TournamentContext` keeps the catalog + my registrations and notification-driven refresh (already mounted). Hub data is page-local and cached 120s; feed is `useTournamentFeed(slug)` with watermark, 15s timer, visibility pause and append-only merge. Admin workflow state is page-local and refetched after each mutation; no global store, no new dependency.

## 8. File-by-file

**New:** `src/services/tournamentAdminService.js` · `src/hooks/useTournamentFeed.js` · `src/hooks/useTournamentDashboard.js` · `src/pages/TournamentRegisterPage.jsx/.css` · `TournamentTeamRegisterPage.jsx` · `MyTournamentRegistrationsPage.jsx/.css` · `TournamentPlayerPage.jsx/.css` · `RankingsPage.jsx/.css` · `AdminTournamentsPage.jsx/.css` · `AdminTournamentWorkflowPage.jsx/.css` · `src/pages/TournamentExperience.css` (scoped tokens/primitives) · the public/profile/form/admin components listed in §5 with only bracket/feed/gallery/standings getting co-located CSS.

**Modified:** `App.jsx` (routes) · `TournamentContext.jsx` · `tournamentService.js` · `tournamentDisplay.js` · `TournamentCard.jsx`, `TournamentBracket.jsx/.css`, `TournamentLeaderboard.jsx`, `TournamentStatusChip.jsx`, `TournamentMembersEditor.jsx`, `MatchResultForm.jsx` · `TournamentsPage.jsx/.css` and `TournamentDetailsPage.jsx/.css` (reworked in place into list/hub) · `UserProfilePage.jsx/.css` (honorary section) · `LanguageContext.jsx` (`tournaments`, `players`, `rankings`, `adminTournaments` × ar/en/fr) · `Navbar.jsx` + `AdminDashboardPage.jsx` (admin tournaments entry) · `main.jsx` only if hook/provider wiring needs it.

**Unchanged:** `NotificationContext`, `NotificationsPage`, `api.js`, `apiClient.js`, `src/types/tournaments.ts` (documentation; project stays JS/JSX).

## 9. Build order (small, each step builds before the next)

0. Move the 11-18 reference into `backend-docs/`; confirm types/endpoints; no UI.
1. Tokens/primitives + motion/reduced-motion + shared display utils.
2. Services and form builders against the new contract (build + endpoint smoke).
3. Routes, i18n skeleton, context refresh, navbar/admin entry.
4. List page + cards + filters.
5. Hub shell, overview, participant gallery, standings/groups.
6. Bracket + match sheet; feed hook + polling UI.
7. Individual and team registration, my registrations.
8. Player profile section and rankings.
9. Admin catalog + create wizard/lifecycle.
10. Admin registrations, roster, participant removal.
11. Admin draw, fixtures/results/periods, qualifiers, champion, points, feed composer.
12. Mobile/a11y/perf pass: reduced motion, focus, contrast, 360/768/1280 checks; final build.

No step starts until the previous builds cleanly; no new dependency is proposed. Out of scope stays as the reference: online gateway/refunds, seeding controls, pagination, post-completion corrections, team profile pages.

**Approval requested:** reply with approval or amendments. Implementation begins only after your go-ahead.
