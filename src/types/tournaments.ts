/**
 * KHub Tournaments — frontend TypeScript types.
 *
 * Generated from the implemented contracts in this repository
 * (`src/KHub.Application/Contracts/**`, `src/KHub.Domain/Enums/**`,
 * `src/KHub.Api/Models/**` and the tournaments controllers).
 * Swagger is disabled; this file + `API_REFERENCE.md` are the contract.
 *
 * Verified live on 2026-11-13 for the original knockout/registration/payment
 * surface (see `API_REFERENCE.md` Appendix A) and with a 6-call scratch-DB
 * smoke test on 2026-11-18 for the groups/feed/dashboard surface (Appendix B).
 *
 * Conventions used by the API:
 *  - Every C# enum serializes as its **name string** (`"Approved"`, `"GroupsKnockout"`).
 *  - `DateTimeOffset` serializes as ISO 8601 **with offset**; UTC renders
 *    `+00:00` (never `Z`) and may carry 7 fractional digits
 *    (`"2026-11-13T18:28:42.2662282+00:00"`). `new Date(x)` parses it fine.
 *  - Money (`decimal`) is a JSON number always carrying 2 decimals (`100.00`).
 *  - Ids are GUID strings.
 *  - `null` fields are omitted in responses — treat missing fields as nullable.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Scalars
// ─────────────────────────────────────────────────────────────────────────────

/** ISO 8601 `DateTimeOffset` with offset, e.g. `"2026-11-13T20:28:43.5140047+02:00"`. */
export type ISODateTimeOffset = string;

/** `decimal` serialized as a JSON number, always 2 decimals (`100.00`). */
export type Money = number;

/** GUID string, e.g. `"0215d5e5-43de-4728-a7b2-a9986923f185"`. */
export type Guid = string;

// ─────────────────────────────────────────────────────────────────────────────
// Enums (string unions — the API serializes C# enums by name)
// ─────────────────────────────────────────────────────────────────────────────

/** `TournamentStatus` — full lifecycle. Cancelled/Completed are terminal. */
export type TournamentStatus =
  | 'Draft'
  | 'RegistrationOpen'
  | 'RegistrationClosed'
  | 'Ongoing'
  | 'Completed'
  | 'Cancelled';

/**
 * `TournamentFormat`.
 * - `Knockout`: single-elimination bracket.
 * - `GroupsKnockout`: balanced groups + round-robin fixtures, then an
 *   admin-confirmed knockout bracket.
 * - `RoundRobin`: one league group; completes via final-standings confirm.
 */
export type TournamentFormat = 'Knockout' | 'GroupsKnockout' | 'RoundRobin';

/** `TournamentStage` — the active competition stage (`None` = no draw yet). */
export type TournamentStage = 'None' | 'Groups' | 'Knockout';

/** `TournamentParticipationType`. */
export type TournamentParticipationType = 'Individual' | 'Team';

/**
 * `TournamentRegistrationStatus` — the payment/review pipeline.
 * The pipeline: Pending → Approved | Rejected; Pending → Cancelled (user or tournament cancel).
 */
export type TournamentRegistrationStatus =
  | 'Pending'
  | 'Approved'
  | 'Rejected'
  | 'Cancelled';

/**
 * `TournamentPaymentStatus`. Tournaments are never free — every registration
 * starts at `ProofUploaded` and goes through verification.
 * `Verified` and `Refunded` are reserved for a future gateway — don't rely on them yet.
 */
export type TournamentPaymentStatus =
  | 'ProofUploaded'
  | 'Verified' // reserved — no producer yet
  | 'Confirmed'
  | 'Rejected'
  | 'Refunded' // reserved — no producer yet
  | 'Waived';

/**
 * `TournamentParticipationStatus` — bracket-facing state.
 * None → Active (on approval) → Withdrawn | Disqualified | Eliminated → Champion.
 * Placements 2–4 are NOT reflected here; placements come only from the
 * leaderboard's `placement`.
 */
export type TournamentParticipationStatus =
  | 'None'
  | 'Active'
  | 'Withdrawn'
  | 'Disqualified'
  | 'Eliminated'
  | 'Champion';

/** `TournamentDrawStatus` — the live draw vs. versions kept for audit after a re-draw. */
export type TournamentDrawStatus = 'Active' | 'Superseded';

/** Internal draw-version stage label. */
export type TournamentDrawStage = 'Knockout' | 'Groups';

/** `TournamentMatchStatus`. `Pending` = feeder not decided yet. */
export type TournamentMatchStatus = 'Pending' | 'Ready' | 'Completed' | 'Walkover' | 'Cancelled';

/** `TournamentRoundType` — group matchdays use `Group`. */
export type TournamentRoundType = 'Main' | 'ThirdPlace' | 'Group';

/** `TournamentPointsAction` — ledger entry kinds. */
export type TournamentPointsAction =
  | 'PlacementAward'
  | 'MatchWin'
  | 'ManualAdjustment'
  | 'Reversal'
  | 'GroupOutcome';

/** `TournamentPointsRecipientType` — leaderboards aggregate `Registration` only. */
export type TournamentPointsRecipientType = 'Registration' | 'Team' | 'User';

/** `TournamentPointsDistributionMode`. */
export type TournamentPointsDistributionMode = 'TeamOnly' | 'TeamAndMembers';

/** `TournamentTieBreakPolicy` for tied scores. */
export type TournamentTieBreakPolicy = 'AdminMustDecide' | 'SecureCoinToss';

/** Ordered tie-breaker rules (points always rank first implicitly). */
export type TournamentTieBreakerRule =
  | 'HeadToHead'
  | 'ScoreDifference'
  | 'ScoredFor'
  | 'AlphabeticalOrder'
  | 'NumberOfWins';

/** How a removed participant's unplayed group fixtures count in the standings. */
export type TournamentForfeitPolicy = 'CancelUnplayed' | 'ScoreAsLoss';

/** How a confirmed qualifier earned their seat. */
export type TournamentQualifierSource = 'GroupRank' | 'BestOfRemaining' | 'Overridden';

/**
 * The kinds of "المجريات" feed entries. System types are generated by the
 * module; admins can only post `MatchStarted`, `PeriodResult`, `Note`,
 * `Announcement`.
 */
export type TournamentFeedEntryType =
  | 'MatchStarted'
  | 'PeriodResult'
  | 'Note'
  | 'Announcement'
  | 'DrawCompleted'
  | 'MatchResult'
  | 'QualificationConfirmed'
  | 'ParticipantRemoved'
  | 'ChampionDecided';

/** Who authored a feed entry (admin view only; never public). */
export type TournamentFeedAuthorType = 'System' | 'Admin';

/** `PaymentMethodType`. Tournaments allow `InstaPay` / `VodafoneCash`. */
export type PaymentMethodType = 'Cash' | 'InstaPay' | 'VodafoneCash' | 'PayPal';

/**
 * Role strings (`role` = primary role, `roles` = all role names).
 * A user may hold several (flags enum server-side); the strings below are exhaustive.
 */
export type Role = 'Admin' | 'Coach' | 'User';

// ─────────────────────────────────────────────────────────────────────────────
// Auth
// ─────────────────────────────────────────────────────────────────────────────

export interface RegisterRequest {
  fullName?: string | null;
  email?: string | null;
  password?: string | null;
  phoneNumber?: string | null;
}

export interface LoginRequest {
  email?: string | null;
  password?: string | null;
}

export interface AuthResponse {
  userId: Guid;
  fullName: string;
  email: string;
  phoneNumber: string | null;
  /** Primary role: Admin > Coach > User. */
  role: Role;
  accessToken: string;
  expiresAt: ISODateTimeOffset;
  /** All role names (flags), e.g. `["Admin"]` or `["Coach", "User"]`. */
  roles: Role[];
}

// ─────────────────────────────────────────────────────────────────────────────
// Tournaments
// ─────────────────────────────────────────────────────────────────────────────

export interface TournamentDto {
  id: Guid;
  /** URL slug (auto-generated from the title if not provided). Public lookups are by slug. */
  slug: string;
  title: string;
  description: string | null;
  /** Free-form string (e.g. "Padel"). */
  sportType: string;
  format: TournamentFormat;
  participationType: TournamentParticipationType;
  /** Team-size bounds; null for Individual tournaments. */
  minTeamSize: number | null;
  maxTeamSize: number | null;
  maxParticipants: number | null;
  minParticipants: number | null;
  /** Slots currently taken (registrations Pending+Approved count against capacity). */
  usedCapacity: number;
  entryFee: Money;
  currency: string; // required — set by the admin, no default
  registrationOpensAt: ISODateTimeOffset | null;
  registrationDeadline: ISODateTimeOffset | null;
  startsAt: ISODateTimeOffset | null;
  thirdPlaceMatchEnabled: boolean;
  rulesText: string | null;
  status: TournamentStatus;
  createdAt: ISODateTimeOffset;
  /** Competition stage; `None` until the draw (legacy knockout rows may stay `None`). */
  stage: TournamentStage;
  /** Group configuration (null for Knockout; 1/null/null for RoundRobin). */
  groupCount: number | null;
  qualifiersPerGroup: number | null;
  bestOfRemainingCount: number | null;
  pointsPerGroupWin: number | null;
  pointsPerGroupDraw: number | null;
  pointsPerGroupLoss: number | null;
  /** Ordered CSV of TournamentTieBreakerRule names, e.g. "HeadToHead,ScoreDifference". */
  tieBreakers: string;
  forfeitPolicy: TournamentForfeitPolicy;
  forfeitWinnerScore: number | null;
  forfeitLoserScore: number | null;
  rosterLockedAt: ISODateTimeOffset | null;
  completedAt: ISODateTimeOffset | null;
}

// ── Registrations ──

/** Own-registration view (`GET /api/tournament-registrations/mine`): includes own payment data. */
export interface TournamentRegistrationDto {
  id: Guid;
  tournamentId: Guid;
  tournamentSlug: string;
  tournamentTitle: string;
  status: TournamentRegistrationStatus;
  paymentStatus: TournamentPaymentStatus;
  participationStatus: TournamentParticipationStatus;
  participantName: string;
  contactPhone: string | null;
  paymentMethod: PaymentMethodType | null;
  transactionReference: string | null;
  /** Relative URL under `/uploads/...` — serve as-is from the API origin. */
  paymentProofImageUrl: string | null;
  amountDue: Money;
  amountPaid: Money | null;
  currency: string;
  paidAt: ISODateTimeOffset | null;
  createdAt: ISODateTimeOffset;
  approvedAt: ISODateTimeOffset | null;
  acknowledgedPublicProfile: boolean;
}

/** Admin view (`GET /api/tournaments/{id}/registrations`): adds actor/review internals. */
export interface TournamentRegistrationAdminDto {
  id: Guid;
  tournamentId: Guid;
  participantUserId: Guid;
  participantUserEmail: string;
  tournamentTeamId: Guid | null;
  teamName: string | null;
  participantName: string;
  contactPhone: string | null;
  status: TournamentRegistrationStatus;
  paymentStatus: TournamentPaymentStatus;
  participationStatus: TournamentParticipationStatus;
  paymentMethod: PaymentMethodType | null;
  transactionReference: string | null;
  paymentProofImageUrl: string | null;
  amountDue: Money;
  amountPaid: Money | null;
  currency: string;
  paidAt: ISODateTimeOffset | null;
  paymentNote: string | null;
  reviewedByUserId: Guid | null;
  reviewedAt: ISODateTimeOffset | null;
  reviewNote: string | null;
  createdAt: ISODateTimeOffset;
  approvedAt: ISODateTimeOffset | null;
  acknowledgedPublicProfile: boolean;
}

// ── Teams ──

/** Public view: names and photos only — no phones, accounts or payment data. */
export interface TournamentTeamMemberDto {
  id: Guid;
  fullName: string;
  photoUrl: string | null;
}

export interface TournamentTeamDto {
  id: Guid;
  tournamentId: Guid;
  name: string;
  captainName: string;
  memberCount: number;
  members: TournamentTeamMemberDto[];
  /** Null in some listings; set once the team's registration is known. */
  registrationStatus: TournamentRegistrationStatus | null;
  createdAt: ISODateTimeOffset;
  /** Required team photo, `/uploads/team-photos/...`. */
  photoUrl: string | null;
}

/** Admin view: adds member phones and linked account ids. */
export interface TournamentTeamMemberAdminDto {
  id: Guid;
  fullName: string;
  phone: string | null;
  userId: Guid | null;
  photoUrl: string | null;
}

export interface TournamentTeamAdminDto {
  id: Guid;
  tournamentId: Guid;
  name: string;
  captainUserId: Guid;
  captainName: string;
  memberCount: number;
  members: TournamentTeamMemberAdminDto[];
  registrationStatus: TournamentRegistrationStatus | null;
  createdAt: ISODateTimeOffset;
  photoUrl: string | null;
}

// ── Participants (public gallery) ──

export interface TournamentParticipantMemberDto {
  fullName: string;
  photoUrl: string | null;
}

export interface TournamentParticipantDto {
  name: string;
  type: TournamentParticipationType;
  /** Individual profile photo or team photo. */
  photoUrl: string | null;
  /** Members of a team; null for individuals. */
  members: TournamentParticipantMemberDto[] | null;
}

// ── Bracket / fixtures / draws ──

export interface TournamentMatchPeriodDto {
  periodNumber: number;
  scoreA: number | null;
  scoreB: number | null;
}

/** Public bracket (`GET /api/public/tournaments/{slug}/bracket`): names only. */
export interface TournamentBracketDto {
  tournamentId: Guid;
  slug: string;
  tournamentTitle: string;
  status: TournamentStatus;
  versionNumber: number;
  drawnAt: ISODateTimeOffset | null;
  participantCount: number;
  /** Power of two ≥ participantCount. */
  bracketSize: number;
  /** Free slots granted when participants < bracketSize. */
  byeCount: number;
  rounds: TournamentRoundDto[];
}

export interface TournamentRoundDto {
  roundNumber: number;
  roundType: TournamentRoundType;
  name: string;
  slotCount: number;
  matchCount: number;
  matches: TournamentMatchDto[];
}

export interface TournamentMatchDto {
  roundNumber: number;
  slotNumber: number;
  isThirdPlace: boolean;
  status: TournamentMatchStatus;
  participantAName: string | null;
  participantBName: string | null;
  scoreA: number | null;
  scoreB: number | null;
  winnerName: string | null;
  /** Coin-toss record under `SecureCoinToss`. */
  tieBreakNote: string | null;
  /** Group-stage matchday; null on knockout matches. */
  matchday: number | null;
  scheduledAt: ISODateTimeOffset | null;
  venue: string | null;
  periods: TournamentMatchPeriodDto[] | null;
}

/** Public fixture row (`GET /api/public/tournaments/{slug}/fixtures`). */
export interface TournamentFixtureDto {
  /** Group-stage matchday; null on knockout fixtures. */
  matchday: number | null;
  /** Group number/name; null on knockout fixtures. */
  groupNumber: number | null;
  groupName: string | null;
  participantAName: string;
  participantBName: string;
  scoreA: number | null;
  scoreB: number | null;
  status: TournamentMatchStatus;
  scheduledAt: ISODateTimeOffset | null;
  venue: string | null;
  isWalkover: boolean;
  periods: TournamentMatchPeriodDto[] | null;
}

/** Admin bracket (`GET /api/tournaments/{id}/bracket`): ids, feeders, actor data. */
export interface TournamentBracketAdminDto {
  tournamentId: Guid;
  drawVersionId: Guid;
  versionNumber: number;
  drawStatus: TournamentDrawStatus;
  drawnAt: ISODateTimeOffset;
  drawnByUserId: Guid | null;
  drawnByName: string;
  participantCount: number;
  bracketSize: number;
  byeCount: number;
  /** Content hash of the draw — display-only. */
  fingerprint: string;
  rounds: TournamentRoundAdminDto[];
}

export interface TournamentRoundAdminDto {
  id: Guid;
  roundNumber: number;
  roundType: TournamentRoundType;
  name: string;
  slotCount: number;
  matchCount: number;
  matches: TournamentMatchAdminDto[];
}

export interface TournamentMatchAdminDto {
  id: Guid;
  roundNumber: number;
  slotNumber: number;
  isThirdPlace: boolean;
  status: TournamentMatchStatus;
  participantARegistrationId: Guid | null;
  participantBRegistrationId: Guid | null;
  participantAName: string | null;
  participantBName: string | null;
  scoreA: number | null;
  scoreB: number | null;
  winnerRegistrationId: Guid | null;
  loserRegistrationId: Guid | null;
  winnerName: string | null;
  tieBreakNote: string | null;
  /** The match the winner advances to. */
  nextMatchId: Guid | null;
  /** Which slot of `nextMatchId` this winner feeds ("A" | "B"). */
  feederSlot: string | null;
  resultEnteredByUserId: Guid | null;
  resultEnteredByName: string | null;
  resultEnteredAt: ISODateTimeOffset | null;
  resultCorrectedAt: ISODateTimeOffset | null;
  /** Group-stage fields; null on knockout matches. */
  groupId: Guid | null;
  matchday: number | null;
  scheduledAt: ISODateTimeOffset | null;
  venue: string | null;
  periods: TournamentMatchPeriodDto[] | null;
}

// ── Groups & standings ──

/** Public group table row (names only). */
export interface TournamentGroupStandingRowDto {
  name: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  scoredFor: number;
  scoredAgainst: number;
  difference: number;
  points: number;
  suggestedQualified: boolean;
  confirmedQualified: boolean;
  tieNote: string | null;
}

export interface TournamentGroupStandingDto {
  groupNumber: number;
  name: string;
  participantCount: number;
  suggestionDecisive: boolean;
  rows: TournamentGroupStandingRowDto[];
}

/** Public groups (`GET /api/public/tournaments/{slug}/groups`). Empty before a group draw. */
export interface TournamentGroupsDto {
  tournamentId: Guid;
  slug: string;
  title: string;
  status: TournamentStatus;
  stage: TournamentStage;
  pointsPerGroupWin: number;
  pointsPerGroupDraw: number;
  pointsPerGroupLoss: number;
  groups: TournamentGroupStandingDto[];
}

/** Admin group table row: adds registration ids and seed. */
export interface TournamentGroupStandingRowAdminDto {
  registrationId: Guid;
  name: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  scoredFor: number;
  scoredAgainst: number;
  difference: number;
  points: number;
  seedNumber: number;
  suggestedQualified: boolean;
  confirmedQualified: boolean;
  tieNote: string | null;
}

export interface TournamentGroupStandingAdminDto {
  groupId: Guid;
  groupNumber: number;
  name: string;
  participantCount: number;
  suggestionDecisive: boolean;
  rows: TournamentGroupStandingRowAdminDto[];
}

/** Admin groups (`GET /api/tournaments/{id}/groups`). */
export interface TournamentGroupsAdminDto {
  tournamentId: Guid;
  groupsDrawVersionId: Guid;
  versionNumber: number;
  status: TournamentStatus;
  stage: TournamentStage;
  pointsPerGroupWin: number;
  pointsPerGroupDraw: number;
  pointsPerGroupLoss: number;
  groups: TournamentGroupStandingAdminDto[];
}

// ── Qualifiers & final standings ──

export interface TournamentQualifierPreviewRowDto {
  registrationId: Guid;
  name: string;
  rankInGroup: number;
  points: number;
  tieNote: string | null;
}

export interface TournamentQualifierPreviewGroupDto {
  groupId: Guid;
  groupNumber: number;
  name: string;
  suggested: TournamentQualifierPreviewRowDto[];
}

export interface TournamentQualifierPreviewAtLargeDto {
  registrationId: Guid;
  name: string;
  sourceGroupNumber: number;
  rank: number;
  points: number;
  tieNote: string | null;
}

/** Pure computation; no writes. `problems` empty means confirmation can proceed. */
export interface TournamentQualifierPreviewDto {
  tournamentId: Guid;
  groupsDrawVersionId: Guid;
  groupCount: number;
  qualifiersPerGroup: number;
  bestOfRemainingCount: number;
  qualifiedCount: number;
  bracketSize: number;
  byes: number;
  roundNames: string[];
  suggestionDecisive: boolean;
  groups: TournamentQualifierPreviewGroupDto[];
  atLarge: TournamentQualifierPreviewAtLargeDto[];
  problems: string[];
}

export interface TournamentPlacementDto {
  placement: number;
  registrationId: Guid;
  name: string;
}

/** RoundRobin completion response (`POST /api/tournaments/{id}/final-standings/confirm`). */
export interface TournamentFinalStandingsDto {
  tournamentId: Guid;
  completedAt: ISODateTimeOffset;
  championRegistrationId: Guid;
  championName: string;
  placements: TournamentPlacementDto[];
}

// ── Dashboard ──

/** Aggregated public dashboard (`GET /api/public/tournaments/{slug}/dashboard`). */
export interface TournamentDashboardDto {
  tournamentId: Guid;
  slug: string;
  title: string;
  sportType: string;
  status: TournamentStatus;
  stage: TournamentStage;
  participantCount: number;
  matchesPlayed: number;
  matchesTotal: number;
  thirdPlaceMatchEnabled: boolean;
  championName: string | null;
  groups: TournamentGroupStandingDto[];
  /** Scheduled, undecided fixtures — soonest first. */
  upcoming: TournamentFixtureDto[];
  /** Decided fixtures — newest first. */
  recent: TournamentFixtureDto[];
  /** Present once knockout rounds exist. */
  bracket: TournamentBracketDto | null;
  /** Always present; `entries` may be empty. */
  leaderboard: TournamentLeaderboardDto | null;
  recentFeed: TournamentFeedEntryDto[];
  /** Up to 3 entries. */
  topPerformers: TournamentLeaderboardEntryDto[];
}

// ── Leaderboard & points ──

/** Public leaderboard (`GET /api/public/tournaments/{slug}/leaderboard`). */
export interface TournamentLeaderboardDto {
  tournamentId: Guid;
  slug: string;
  participationType: TournamentParticipationType;
  status: TournamentStatus;
  completed: boolean;
  entries: TournamentLeaderboardEntryDto[];
}

export interface TournamentLeaderboardEntryDto {
  position: number;
  name: string;
  totalPoints: number;
  /** 1–4 once the tournament is Completed; null before. */
  placement: number | null;
}

/** Admin leaderboard (`GET /api/tournaments/{id}/leaderboard`). */
export interface TournamentLeaderboardAdminDto {
  tournamentId: Guid;
  slug: string;
  participationType: TournamentParticipationType;
  status: TournamentStatus;
  completed: boolean;
  entries: TournamentLeaderboardAdminEntryDto[];
}

export interface TournamentLeaderboardAdminEntryDto {
  registrationId: Guid;
  position: number;
  name: string;
  totalPoints: number;
  placement: number | null;
}

/** Ledger entry (`GET /api/tournaments/{id}/points`, adjust/reverse responses). */
export interface TournamentPointsEntryAdminDto {
  id: Guid;
  tournamentId: Guid;
  recipientType: TournamentPointsRecipientType;
  registrationId: Guid | null;
  teamId: Guid | null;
  /** Internal member-distribution copies only; null on leaderboard-visible entries. */
  userId: Guid | null;
  /** Negative on reversals. */
  amount: number;
  action: TournamentPointsAction;
  /** Set on `PlacementAward` entries (1–4). */
  placement: number | null;
  /** For `Reversal` entries: the entry being reversed. */
  relatedEntryId: Guid | null;
  /** Uniqueness key per tournament (drives 409 on duplicate events). */
  eventKey: string;
  actorUserId: Guid | null;
  actorName: string | null;
  actorRole: string | null;
  note: string | null;
  createdAt: ISODateTimeOffset;
}

/** Points rules (`PUT /api/tournaments/{id}/points/config`). Frozen after the draw. */
export interface TournamentPointsConfigDto {
  tournamentId: Guid;
  /** `null` = rule off (`PointsPerMatchWin = 0` is stored as null too). */
  pointsForChampion: number | null;
  pointsForRunnerUp: number | null;
  pointsForThird: number | null;
  pointsForFourth: number | null;
  pointsPerMatchWin: number | null;
  distributionMode: TournamentPointsDistributionMode;
  /** 0–100. */
  memberPointsSharePercent: number;
  tieBreakPolicy: TournamentTieBreakPolicy;
  pointsPerGroupWin: number | null;
  pointsPerGroupDraw: number | null;
  pointsPerGroupLoss: number | null;
}

// ── Feed ──

/** Public feed entry — facts only, never author/edit/delete metadata. */
export interface TournamentFeedEntryDto {
  sequenceNumber: number;
  type: TournamentFeedEntryType;
  text: string;
  matchId: Guid | null;
  groupNumber: number | null;
  matchday: number | null;
  periodNumber: number | null;
  scoreA: number | null;
  scoreB: number | null;
  postedAt: ISODateTimeOffset;
}

/** Public incremental feed page. Pass `lastSequenceNumber` back as `sinceSequence`. */
export interface TournamentFeedPageDto {
  lastSequenceNumber: number;
  entries: TournamentFeedEntryDto[];
}

/** Admin feed entry (`GET /api/tournaments/{id}/feed`). */
export interface TournamentFeedEntryAdminDto {
  id: Guid;
  tournamentId: Guid;
  sequenceNumber: number;
  authorType: TournamentFeedAuthorType;
  type: TournamentFeedEntryType;
  text: string;
  matchId: Guid | null;
  groupId: Guid | null;
  groupNumber: number | null;
  matchday: number | null;
  periodNumber: number | null;
  scoreA: number | null;
  scoreB: number | null;
  eventKey: string | null;
  postedAt: ISODateTimeOffset;
  postedByName: string | null;
  editedAt: ISODateTimeOffset | null;
  editedByName: string | null;
  isDeleted: boolean;
  deletedAt: ISODateTimeOffset | null;
  deletedByName: string | null;
}

// ── Player profile & rankings ──

export interface TournamentPlayerAchievementCardDto {
  tournamentId: Guid;
  slug: string;
  title: string;
  sportType: string;
  date: ISODateTimeOffset;
  placement: number | null;
  points: number;
  teamName: string | null;
  teamPhotoUrl: string | null;
  /** "individual" | "team". */
  type: string;
}

export interface TournamentPlayerMonthlyPointsDto {
  /** "yyyy-MM". */
  month: string;
  points: number;
}

/** Public player profile (`GET /api/public/players/{userId}/tournament-profile`). */
export interface TournamentPlayerProfileDto {
  userId: Guid;
  displayName: string;
  profileImageUrl: string | null;
  /** Personal total: individual entries + internal member-distribution copies. */
  totalPoints: number;
  achievements: TournamentPlayerAchievementCardDto[];
  monthly: TournamentPlayerMonthlyPointsDto[];
}

export interface TournamentRankingIndividualDto {
  /** Public user id and profile link key. */
  userId: Guid;
  name: string;
  photoUrl: string | null;
  totalPoints: number;
}

export interface TournamentRankingTeamDto {
  /** Public team id and link key. */
  teamId: Guid;
  name: string;
  photoUrl: string | null;
  totalPoints: number;
}

/** Global rankings (`/api/public/rankings/all-time` and `/monthly/{yyyy-MM}`). */
export interface TournamentRankingsDto {
  /** "all-time" or "yyyy-MM". */
  period: string;
  individuals: TournamentRankingIndividualDto[];
  teams: TournamentRankingTeamDto[];
}

// ── Audit ──

export interface TournamentAuditLogDto {
  id: Guid;
  tournamentId: Guid;
  registrationId: Guid | null;
  actorUserId: Guid | null;
  actorName: string;
  actorRole: string;
  /** e.g. TournamentCreated, RegistrationCreated, RosterLocked, ParticipantManuallyAdded… */
  action: string;
  details: string | null;
  createdAt: ISODateTimeOffset;
}

// ─────────────────────────────────────────────────────────────────────────────
// Notifications
// ─────────────────────────────────────────────────────────────────────────────

export type NotificationType = 'success' | 'danger' | 'info';

/**
 * `sourceType` values produced by the tournaments module.
 * Teams are captain-only across all of them.
 */
export type NotificationSourceType =
  | 'tournament-registration'
  | 'tournament-draw'
  | 'tournament-participation'
  | 'tournament-points';

/**
 * `status` = the domain event that produced the notification.
 * Registration: Pending, Approved, PaymentConfirmed, PaymentRejected,
 * RegistrationCancelled, ParticipantAdded, Withdrawn, Disqualified.
 * Draw: Draw. Participation: Qualified, Eliminated.
 * Points: PointsAwarded. PaymentFailed is reserved (no producer yet).
 * Kept as `string` so new events don't break the client.
 */
export type NotificationStatus = string;

export interface NotificationDto {
  id: Guid;
  userId: Guid;
  title: string;
  /** Arabic copy. */
  message: string;
  type: NotificationType;
  /** In-app route, e.g. "/tournaments/{slug}". May be empty. */
  link: string;
  sourceType: NotificationSourceType;
  sourceId: Guid | null;
  status: NotificationStatus;
  isRead: boolean;
  createdAt: ISODateTimeOffset;
  readAt: ISODateTimeOffset | null;
}

/** Unread count (`GET /api/notifications/unread-count`). */
export interface UnreadCountDto {
  count: number;
}

/** SignalR client event (`/hubs/notifications`): `connection.on("NotificationReceived", cb)`. */
export type NotificationReceivedHandler = (notification: NotificationDto) => void;

// ─────────────────────────────────────────────────────────────────────────────
// Request payloads (JSON bodies)
// ─────────────────────────────────────────────────────────────────────────────

// ── Tournament lifecycle ──

export interface CreateTournamentRequest {
  title: string;
  description?: string | null;
  sportType: string;
  format: TournamentFormat;
  participationType: TournamentParticipationType;
  minTeamSize?: number | null;
  maxTeamSize?: number | null;
  maxParticipants?: number | null;
  minParticipants?: number | null;
  entryFee: Money;
  /** Required — the server rejects fee ≤ 0 and a missing currency. */
  currency: string;
  registrationOpensAt?: ISODateTimeOffset | null;
  registrationDeadline?: ISODateTimeOffset | null;
  startsAt?: ISODateTimeOffset | null;
  thirdPlaceMatchEnabled: boolean;
  rulesText?: string | null;
  /** Optional — auto-generated from the title when omitted/duplicate. */
  slug?: string | null;
  /** GroupsKnockout only: required, ≥ 2. RoundRobin: forced to 1. Knockout: rejected. */
  groupCount?: number | null;
  /** GroupsKnockout only: required, 1–8. */
  qualifiersPerGroup?: number | null;
  /** GroupsKnockout only: ≥ 0 (default 0). */
  bestOfRemainingCount?: number | null;
  pointsPerGroupWin?: number | null;
  pointsPerGroupDraw?: number | null;
  pointsPerGroupLoss?: number | null;
  /** Ordered rule names; omitted → configured defaults. */
  tieBreakers?: TournamentTieBreakerRule[] | null;
  forfeitPolicy?: TournamentForfeitPolicy | null;
  /** Both-or-neither, winner ≥ loser ≥ 0. */
  forfeitWinnerScore?: number | null;
  forfeitLoserScore?: number | null;
}

/** No format/participation/group fields — use the groups-config endpoint for those. */
export interface UpdateTournamentRequest {
  title: string;
  description?: string | null;
  sportType: string;
  minTeamSize?: number | null;
  maxTeamSize?: number | null;
  maxParticipants?: number | null;
  minParticipants?: number | null;
  entryFee: Money;
  /** Required — the server rejects fee ≤ 0 and a missing currency. */
  currency: string;
  registrationOpensAt?: ISODateTimeOffset | null;
  registrationDeadline?: ISODateTimeOffset | null;
  startsAt?: ISODateTimeOffset | null;
  thirdPlaceMatchEnabled: boolean;
  rulesText?: string | null;
  slug?: string | null;
}

/** ⚡ Dangerous operation. Reopen only from `RegistrationClosed`, pre-draw. */
export interface ReopenTournamentRequest {
  /** Must be in the future (400 otherwise). Omit to keep the stored deadline. */
  newDeadline?: ISODateTimeOffset | null;
}

/** ⚡ Cancel: terminal; fans out `RegistrationCancelled` to Pending+Approved (captains only for teams). */
export interface CancelTournamentRequest {
  reason?: string | null;
}

// ── Roster & groups config ──

export interface LockTournamentRosterRequest {
  note?: string | null;
}

/** Unlock is pre-draw only; the reason is required. */
export interface UnlockTournamentRosterRequest {
  reason: string;
}

/** ⚡ Manual add: individual tournaments only, pre-draw, reason required. */
export interface AddTournamentParticipantRequest {
  participantUserId: Guid;
  reason: string;
}

/** Null fields are left unchanged; frozen after the first draw (409). */
export interface UpdateTournamentGroupsConfigRequest {
  groupCount?: number | null;
  qualifiersPerGroup?: number | null;
  bestOfRemainingCount?: number | null;
  pointsPerGroupWin?: number | null;
  pointsPerGroupDraw?: number | null;
  pointsPerGroupLoss?: number | null;
  tieBreakers?: TournamentTieBreakerRule[] | null;
  forfeitPolicy?: TournamentForfeitPolicy | null;
  forfeitWinnerScore?: number | null;
  forfeitLoserScore?: number | null;
}

// ── Draw, qualifiers, final standings ──

/** ⚡ Re-draw: only while no result has been recorded; requires a reason. */
export interface RedrawTournamentRequest {
  reason?: string | null;
}

export interface ConfirmTournamentQualifiersGroupRequest {
  groupId: Guid;
  /** The full confirmed list for the group (not a delta). */
  qualifierRegistrationIds: Guid[];
}

export interface ConfirmTournamentQualifiersReasonRequest {
  registrationId: Guid;
  reason: string;
}

/**
 * `groups` omitted → apply the suggestion for every group.
 * `bestOfRemainingRegistrationIds` omitted/null → apply the at-large suggestion;
 * an explicit list (including empty) overrides it. Reasons are required for
 * every registration that deviates from the suggestion.
 */
export interface ConfirmTournamentQualifiersRequest {
  groups?: ConfirmTournamentQualifiersGroupRequest[] | null;
  bestOfRemainingRegistrationIds?: Guid[] | null;
  reasons?: ConfirmTournamentQualifiersReasonRequest[] | null;
}

/** ⚡ RoundRobin completion; reason optional but audited. */
export interface ConfirmFinalStandingsRequest {
  reason?: string | null;
}

// ── Payment / participation actions (admin) ──

export interface VerifyTournamentPaymentRequest {
  paymentNote?: string | null;
}

export interface RejectTournamentPaymentRequest {
  reviewNote?: string | null;
}

/** Manual approval without payment (waiver). Idempotent on already-approved. */
export interface ApproveTournamentRegistrationRequest {
  paymentNote?: string | null;
  reviewNote?: string | null;
}

/** ⚡ Admin withdraw. Reason required; `reversePoints` defaults to true. */
export interface WithdrawTournamentRegistrationRequest {
  reviewNote: string;
  reversePoints?: boolean;
}

/** ⚡ Admin disqualify. Reason required; `reversePoints` defaults to true. */
export interface DisqualifyTournamentParticipationRequest {
  reviewNote: string;
  reversePoints?: boolean;
}

// ── Matches ──

/**
 * Record a match result.
 * Walkover: omit `scoreA`/`scoreB` and name the `winnerRegistrationId`.
 * Tie + `AdminMustDecide`: explicit winner required (400 otherwise).
 */
export interface RecordTournamentMatchResultRequest {
  scoreA?: number | null;
  scoreB?: number | null;
  winnerRegistrationId?: Guid | null;
  note?: string | null;
}

/**
 * Admin scheduling. `scheduledAt`/`venue` null clears them.
 * `status` only Pending | Ready | Cancelled, and only while undecided.
 */
export interface ScheduleTournamentMatchRequest {
  scheduledAt?: ISODateTimeOffset | null;
  venue?: string | null;
  status?: Extract<TournamentMatchStatus, 'Pending' | 'Ready' | 'Cancelled'> | null;
}

export interface TournamentMatchPeriodInput {
  periodNumber: number;
  scoreA?: number | null;
  scoreB?: number | null;
}

/** Full-replace upsert; an empty list clears all periods; max 20 periods. */
export interface UpdateTournamentMatchPeriodsRequest {
  periods: TournamentMatchPeriodInput[];
}

// ── Points ──

/** Exactly one of registrationId / teamId (400 otherwise); amount ≠ 0 (400). */
export interface AdjustTournamentPointsRequest {
  registrationId?: Guid | null;
  teamId?: Guid | null;
  amount: number;
  note?: string | null;
}

/** ⚡ Reverse any ledger entry (incl. PlacementAward); reason required (400 without). */
export interface ReverseTournamentPointsRequest {
  reason?: string | null;
}

/** Points rules; null fields unchanged; frozen after the draw (409). */
export interface UpdateTournamentPointsConfigRequest {
  pointsForChampion?: number | null;
  pointsForRunnerUp?: number | null;
  pointsForThird?: number | null;
  pointsForFourth?: number | null;
  pointsPerMatchWin?: number | null;
  distributionMode?: TournamentPointsDistributionMode | null;
  memberPointsSharePercent?: number | null;
  tieBreakPolicy?: TournamentTieBreakPolicy | null;
  pointsPerGroupWin?: number | null;
  pointsPerGroupDraw?: number | null;
  pointsPerGroupLoss?: number | null;
}

// ── Feed ──

/** Manual types only: MatchStarted, PeriodResult, Note, Announcement. */
export interface PostTournamentFeedEntryRequest {
  type: TournamentFeedEntryType;
  /** Arabic text, required, ≤ 1000. */
  text: string;
  matchId?: Guid | null;
  periodNumber?: number | null;
  scoreA?: number | null;
  scoreB?: number | null;
}

/** Null fields are left unchanged. */
export interface EditTournamentFeedEntryRequest {
  text?: string | null;
  matchId?: Guid | null;
  periodNumber?: number | null;
  scoreA?: number | null;
  scoreB?: number | null;
}

/** Soft delete; the reason is required and audit-only. */
export interface DeleteTournamentFeedEntryRequest {
  reason: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Multipart forms (registrations are `multipart/form-data`, not JSON)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * `POST /api/tournament-registrations` field names.
 * No display name — the server snapshots the account full name and requires a
 * profile photo (`profile_incomplete` otherwise).
 */
export interface RegisterIndividualForm {
  tournamentId: Guid;
  phone?: string; // ≤30
  /** Required — tournaments are never free. */
  paymentMethod?: PaymentMethodType;
  /** Required. */
  transactionReference?: string; // ≤150
  /** Required (JPG/PNG/WEBP, ≤5 MB). */
  paymentProofImage?: File;
  /** Required true — names/photos are public. */
  acknowledgedPublicProfile: boolean;
}

/**
 * `POST /api/tournament-teams/{tournamentId}` field names.
 * Members are indexed form fields: `Members[0].FullName`, `Members[0].Phone`,
 * `Members[0].UserId`, `Members[0].Photo`.
 */
export interface TeamMemberForm {
  fullName: string; // required, 2–150
  phone?: string; // ≤30
  userId?: Guid;
  /** Optional member photo (JPG/PNG/WEBP, ≤5 MB). */
  photo?: File;
}

export interface TeamRegistrationForm {
  teamName: string; // required, 2–150
  /** Required team photo (JPG/PNG/WEBP, ≤5 MB). */
  teamPhoto?: File;
  members: TeamMemberForm[];
  contactPhone?: string; // ≤30
  /** Required — tournaments are never free. */
  paymentMethod?: PaymentMethodType;
  /** Required. */
  transactionReference?: string; // ≤150
  /** Required (JPG/PNG/WEBP, ≤5 MB). */
  paymentProofImage?: File;
  /** Required true — the captain acknowledges for the team. */
  acknowledgedPublicProfile: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// Uploads
// ─────────────────────────────────────────────────────────────────────────────

/** `POST /api/uploads/image` (admin) response. `folder` ∈ courts | coaches | general. */
export interface UploadImageResponse {
  /** Relative URL, e.g. `/uploads/general/9d1b….png` — serve as-is from the API origin. */
  url: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Error shapes (§2 of API_REFERENCE.md)
// ─────────────────────────────────────────────────────────────────────────────

/** 400 (service-level), 404 and 409 bodies: `{ "error": "…" }`. */
export interface ApiError {
  error: string;
}

/**
 * 400 profile gate for individual registration / manual roster add.
 * Route the user to their profile page when `code === "profile_incomplete"`.
 */
export interface ProfileIncompleteError extends ApiError {
  code: 'profile_incomplete';
}

/**
 * 400 framework-validation body (`ValidationProblemDetails`).
 * The `errors` keys are property names — **PascalCase** for JSON-body validation
 * (`"Title"`), **camelCase** for form binding (`"file"`). `traceId` is always present.
 */
export interface ValidationProblemDetails {
  type: string;
  title: string;
  status: number;
  errors: Record<string, string[]>;
  traceId: string;
}

/** 429 body (also sets the `Retry-After` header with the same seconds). */
export interface TooManyRequests {
  title: 'Too many requests';
  status: 429;
  detail: string;
  retryAfterSeconds: number;
}

/** 401 and 403 responses have **empty bodies** — check `response.status` only. */
export type EmptyBody = null;
