

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";

import TournamentBracket from "../components/TournamentBracket.jsx";
import TournamentLeaderboard from "../components/TournamentLeaderboard.jsx";
import TournamentStatusChip from "../components/TournamentStatusChip.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";
import { useTournaments } from "../context/TournamentContext.jsx";
import { ApiError } from "../services/api.js";
import {
  describeTournamentError,
  getPublicDashboard,
  getPublicFeed,
  getTournamentBySlug,
  getTournamentParticipants,
  performDraw,
} from "../services/tournamentService.js";
import { resolveImageUrl } from "../utils/imageUtils.js";
import {
  findBlockingRegistration,
  formatCountdownLabel,
  formatDateTimeOffset,
  formatMoney,
  getTimeRemaining,
  isFull,
  isRegistrationWindowOpen,
  matchStatusMeta,
  tournamentFormatMeta,
  tournamentStageMeta,
} from "../utils/tournamentDisplay.js";
import "./TournamentDetailsPage.css";

const HUB_TABS = [
  "overview",
  "draw",
  "matches",
  "standings",
  "participants",
];

const FEED_TYPE_LABELS = {
  MatchStarted: "labelMatchStarted",
  PeriodResult: "labelPeriodResult",
  MatchResult: "labelMatchResult",
  Note: "labelNote",
  Announcement: "labelAnnouncement",
  DrawCompleted: "labelDrawCompleted",
  QualificationConfirmed: "labelQualifierConfirmed",
  ParticipantRemoved: "labelParticipantRemoved",
  ChampionDecided: "labelChampionDecided",
};

const FEED_POLL_INTERVAL_MS = 15000;

function readInitialTab() {
  if (typeof window === "undefined") {
    return "overview";
  }
  const hash = (window.location.hash || "").replace(/^#/, "");
  return HUB_TABS.includes(hash) ? hash : "overview";
}

function useNowTicker(intervalMs) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

function FixtureRow({ fixture, language, pick, t }) {
  const isWalkover = Boolean(fixture.isWalkover);
  const hasPeriods = Array.isArray(fixture.periods) && fixture.periods.length > 0;
  return (
    <article className="tournament-fixture-row">
      <div className="tournament-fixture-meta">
        {fixture.matchday != null && (
          <span className="chip">{`${t("tournaments.fixturesList.matchday")} ${fixture.matchday}`}</span>
        )}
        {fixture.groupName && <span className="chip muted-chip">{fixture.groupName}</span>}
        {fixture.scheduledAt && (
          <span className="tournament-fixture-schedule">
            {formatDateTimeOffset(fixture.scheduledAt, language)}
          </span>
        )}
        <span className="tournament-fixture-status">
          {isWalkover
            ? t("tournaments.fixturesList.walkover")
            : pick(matchStatusMeta[fixture.status]?.label) ?? fixture.status}
        </span>
      </div>
      <div className="tournament-fixture-line">
        <span>{fixture.participantAName || "—"}</span>
        <strong>{isWalkover ? "—" : fixture.scoreA ?? "—"}</strong>
        <small>VS</small>
        <strong>{isWalkover ? "—" : fixture.scoreB ?? "—"}</strong>
        <span>{fixture.participantBName || "—"}</span>
      </div>
      {hasPeriods && (
        <small className="tournament-fixture-periods">
          {fixture.periods
            .map((period) => `${period.scoreA ?? "–"}–${period.scoreB ?? "–"}`)
            .join(" · ")}
        </small>
      )}
    </article>
  );
}

export default function TournamentDetailsPage() {
  const { slug } = useParams();
  const { isAdmin } = useAuth();
  const { language, pick, t } = useLanguage();
  const { myRegistrations } = useTournaments();

  const [dashboard, setDashboard] = useState(null);
  const [details, setDetails] = useState(null); // TournamentDto — rulesText, fees, capacity, dates.
  const [gallery, setGallery] = useState([]);
  const [feedEntries, setFeedEntries] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState(readInitialTab);
  const [feedFilter, setFeedFilter] = useState("all");
  const [isDrawing, setIsDrawing] = useState(false);
  const isActive = (tab) => activeTab === tab;
  const lastSequenceRef = useRef(0);

  const now = useNowTicker(60000);

  // Keep the URL hash in sync with the tab.
  useEffect(() => {
    window.location.hash = `#${activeTab}`;
  }, [activeTab]);

  // External hash changes (or remounts) select the matching tab — the guard
  // skips the writes issued by the effect above.
  useEffect(() => {
    const onHashChange = () => {
      const next = window.location.hash.replace(/^#/, "");
      if (next !== activeTab && HUB_TABS.includes(next)) {
        setActiveTab(next);
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [activeTab]);

  const loadHub = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      // First load: the single dashboard endpoint.
      const dash = await getPublicDashboard(slug);
      if (!dash || typeof dash !== "object") {
        throw new Error("Tournament not found");
      }
      setDashboard(dash);
      lastSequenceRef.current = dash.recentFeed?.reduce(
        (max, entry) => Math.max(max, Number(entry.sequenceNumber || 0)),
        0
      );
      setFeedEntries(Array.isArray(dash.recentFeed) ? dash.recentFeed : []);

      // Rules + participant gallery from the detail DTO. Drafts 404 above and
      // never reach these public calls.
      const [detail, galleryData] = await Promise.all([
        getTournamentBySlug(slug).catch(() => null),
        getTournamentParticipants(slug).catch(() => []),
      ]);
      setDetails(detail);
      setGallery(Array.isArray(galleryData) ? galleryData : []);
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.status === 404) {
        setError(t("tournaments.unavailableTitle"));
        setDashboard(null);
      } else {
        setError(describeTournamentError(requestError, t("tournaments.loadFailed")));
      }
    } finally {
      setIsLoading(false);
    }
  }, [slug, t]);

  useEffect(() => {
    lastSequenceRef.current = 0;
    setDashboard(null);
    setDetails(null);
    setGallery([]);
    setFeedEntries([]);
    setIsLoading(true);
    loadHub();
  }, [loadHub]);

  // Match updates feed — polls sinceSequence while the page is visible and
  // pauses while the browser tab is hidden.
  useEffect(() => {
    if (!dashboard || !isActive("feed")) {
      return undefined;
    }
    let cancelled = false;
    const pollOnce = async () => {
      if (document.visibilityState !== "visible") {
        return;
      }
      try {
        const page = await getPublicFeed(slug, { sinceSequence: lastSequenceRef.current });
        if (cancelled || !page) {
          return;
        }
        const newEntries = Array.isArray(page.entries) ? page.entries : [];
        if (newEntries.length > 0) {
          setFeedEntries((current) => {
            const seen = new Set(current.map((entry) => entry.sequenceNumber));
            const merged = [...current];
            for (const entry of newEntries) {
              if (!seen.has(entry.sequenceNumber)) {
                seen.add(entry.sequenceNumber);
                merged.push(entry);
              }
            }
            return merged;
          });
        }
        if (
          typeof page.lastSequenceNumber === "number" &&
          page.lastSequenceNumber > lastSequenceRef.current
        ) {
          lastSequenceRef.current = page.lastSequenceNumber;
        }
      } catch {
        // Transient failure — polling continues.
      }
    };
    const interval = window.setInterval(pollOnce, FEED_POLL_INTERVAL_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        pollOnce();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [dashboard, slug, activeTab]);

  const isArabic = language === "ar";
  const tournament = details ?? dashboard;

  const windowOpen = tournament ? isRegistrationWindowOpen(tournament, now) : false;
  const full = isFull(tournament);
  const blockingRegistration = findBlockingRegistration(
    myRegistrations,
    tournament?.id ?? tournament?.tournamentId ?? null
  );
  const canRegister =
    Boolean(tournament) &&
    windowOpen &&
    !full &&
    !blockingRegistration &&
    !tournament?.rosterLockedAt;

  const opensAt = tournament?.registrationOpensAt ? new Date(tournament.registrationOpensAt) : null;
  const opensInFuture = Boolean(opensAt && opensAt.getTime() > now.getTime());
  const opensCountdown = opensInFuture
    ? formatCountdownLabel(getTimeRemaining(tournament.registrationOpensAt, now), language)
    : "";
  const deadlineCountdown = formatCountdownLabel(
    getTimeRemaining(tournament?.registrationDeadline, now),
    language
  );

  const fixtures = useMemo(
    () => [
      ...(Array.isArray(dashboard?.upcoming) ? dashboard.upcoming : []),
      ...(Array.isArray(dashboard?.recent) ? dashboard.recent : []),
    ],
    [dashboard]
  );

  const filteredFeedEntries = useMemo(() => {
    const today = new Date().toDateString();
    return feedEntries.filter((entry) => {
      if (feedFilter === "all") return true;
      if (feedFilter === "live")
        return entry.type === "MatchStarted" || entry.type === "PeriodResult";
      if (feedFilter === "finished")
        return entry.type === "MatchResult" || entry.type === "ChampionDecided";
      if (feedFilter === "today")
        return entry.postedAt
          ? new Date(entry.postedAt).toDateString() === today
          : false;
      return true;
    });
  }, [feedEntries, feedFilter]);

  const handleStartDraw = async () => {
    if (!tournament?.id || isDrawing) return;
    setIsDrawing(true);
    try {
      await performDraw(tournament.id);
      await loadHub();
    } catch {
      // surfaced by loadHub error state
    } finally {
      setIsDrawing(false);
    }
  };

  const feedTypeLabel = (type) => {
    const key = FEED_TYPE_LABELS[type];
    return key ? t(`tournaments.feedList.${key}`) : String(type ?? "");
  };

  const tabLabels = {
    overview: t("tournaments.tabs.overview"),
    draw: t("tournaments.tabs.bracket"),
    matches: t("tournaments.tabs.fixtures"),
    standings: t("tournaments.tabs.standings"),
    participants: t("tournaments.tabs.participants"),
  };

  if (isLoading) {
    return (
      <div className="page section" dir={isArabic ? "rtl" : "ltr"}>
        <div className="empty-state">
          <h2>{t("tournaments.loadingDetails")}</h2>
        </div>
      </div>
    );
  }

  if (error || !dashboard) {
    return (
      <div className="page section" dir={isArabic ? "rtl" : "ltr"}>
        <div className="empty-state">
          <h2>{t("tournaments.unavailableTitle")}</h2>
          <p>{error || t("tournaments.unavailableText")}</p>
          <Link className="btn btn-primary" to="/tournaments">
            {t("tournaments.backToTournaments")}
          </Link>
        </div>
      </div>
    );
  }

  const formatMeta =
    tournamentFormatMeta[tournament.format] ?? tournamentFormatMeta.Knockout;
  const stageMeta =
    tournamentStageMeta[tournament.stage] ?? tournamentStageMeta.None;

  return (
    <div className="page section tournament-details-page" dir={isArabic ? "rtl" : "ltr"}>
      <Link className="tournament-back-link" to="/tournaments">
        ← {t("tournaments.backToTournaments")}
      </Link>

      <header className="tournament-details-header" data-tab="overview" data-active={isActive("overview") ? "true" : undefined}>
        <div className="tournament-details-heading">
          <div className="tournament-details-chips">
            <TournamentStatusChip status={dashboard.status} />
            <span className="chip">{pick(formatMeta.label) ?? tournament.format}</span>
            <span className="chip">{pick(stageMeta.label) ?? tournament.stage}</span>
          </div>
          <h1>{dashboard.title}</h1>
          {details?.description && <p>{details.description}</p>}
        </div>

        {details && (
          <div className="tournament-details-panel">
            <div>
              <small>{t("tournaments.entryFee")}</small>
              <strong>{formatMoney(tournament.entryFee, tournament.currency, language)}</strong>
            </div>
            <div>
              <small>{t("tournaments.capacity")}</small>
              <strong>
                {tournament.usedCapacity}
                {" / "}
                {tournament.maxParticipants == null ? t("tournaments.unlimited") : tournament.maxParticipants}
              </strong>
            </div>
            <div>
              <small>{t("tournaments.windowOpens")}</small>
              <strong>{formatDateTimeOffset(tournament.registrationOpensAt, language) || "—"}</strong>
            </div>
            <div>
              <small>{t("tournaments.windowCloses")}</small>
              <strong>
                {formatDateTimeOffset(tournament.registrationDeadline, language) || "—"}
                {deadlineCountdown && <span className="tournament-countdown"> ({deadlineCountdown})</span>}
              </strong>
            </div>
            <div>
              <small>{t("tournaments.startsAt")}</small>
              <strong>{formatDateTimeOffset(tournament.startsAt, language) || "—"}</strong>
            </div>
          </div>
        )}

        {tournament.status === "Cancelled" && (
          <div className="tournament-cancelled-banner" role="alert">
            <strong>{t("tournaments.cancelledBannerTitle")}</strong>
            <span>{t("tournaments.cancelledBannerText")}</span>
          </div>
        )}

        <div className="tournament-register-box">
          {blockingRegistration ? (
            <div className="tournament-register-note is-registered">
              <strong>{t("tournaments.alreadyRegistered")}</strong>
              <span className="tournament-register-status">
                <TournamentStatusChip kind="registration" status={blockingRegistration.status} />
              </span>
              <small>{t("tournaments.alreadyRegisteredHint")}</small>
              <Link className="btn btn-light full-width" to="/tournaments/my-registrations">
                {t("tournamentRegistration.viewMine")}
              </Link>
            </div>
          ) : canRegister ? (
            <Link
              className="btn btn-primary full-width"
              to={
                tournament.participationType === "Team"
                  ? `/tournaments/${encodeURIComponent(tournament.slug)}/register-team`
                  : `/tournaments/${encodeURIComponent(tournament.slug)}/register`
              }
            >
              {tournament.participationType === "Team"
                ? t("tournaments.registerTeamCta")
                : t("tournaments.registerCta")}
            </Link>
          ) : (
            <div className="tournament-register-note">
              <strong>
                {full
                  ? t("tournaments.full")
                  : tournament.rosterLockedAt
                    ? t("tournamentRegistration.rosterLockedShort")
                    : opensInFuture
                      ? t("tournaments.windowNotOpenedYet")
                      : t("tournaments.windowClosedNote")}
              </strong>
              {opensInFuture && opensCountdown && (
                <small>
                  {t("tournaments.windowOpensIn")} {opensCountdown}
                </small>
              )}
            </div>
          )}
        </div>
      </header>

      <nav className="tournament-tabs" aria-label={t("tournaments.tabsLabel")} data-tab="overview" data-active={isActive("overview") ? "true" : undefined}>
        {HUB_TABS.map((tabKey) => (
          <button
            key={tabKey}
            type="button"
            className={isActive(tabKey) ? "active" : ""}
            aria-pressed={isActive(tabKey)}
            onClick={() => setActiveTab(tabKey)}
          >
            {tabLabels[tabKey]}
          </button>
        ))}
      </nav>

      <section className="tournament-hub-section tournament-tab-content" data-tab="overview" data-active={isActive("overview") ? "true" : undefined}>
        <h2>{t("tournaments.rules")}</h2>
        {details?.rulesText ? (
          <p className="tournament-rules-text">{details.rulesText}</p>
        ) : (
          <p className="tournament-rules-empty">{t("tournaments.noRules")}</p>
        )}
      </section>

      <section className="tournament-hub-section tournament-tab-content" data-tab="participants" data-active={isActive("participants") ? "true" : undefined}>
        <h2>{t("tournaments.tabs.participants")}</h2>
        <div className="tournament-gallery-list">
          {gallery.length === 0 ? (
            <div className="empty-state">
              <div aria-hidden="true">👥</div>
              <h2>{t("tournaments.participants.empty")}</h2>
            </div>
          ) : (
            gallery.map((participant, index) => (
              <div className="tournament-gallery-card" key={`${participant.name}-${participant.type}-${index}`}>
                {participant.photoUrl && (
                  <img
                    className="tournament-gallery-photo"
                    src={resolveImageUrl(participant.photoUrl)}
                    alt={participant.name}
                    loading="lazy"
                    decoding="async"
                  />
                )}
                <div>
                  <strong>{participant.name}</strong>
                  {Array.isArray(participant.members) && participant.members.length > 0 && (
                    <small>
                      {t("tournaments.gallery.teamMembers")}:{" "}
                      {participant.members.map((member) => member.fullName).join("، ")}
                    </small>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="tournament-hub-section tournament-tab-content" data-tab="standings" data-active={isActive("standings") ? "true" : undefined}>
        <h2>{t("tournaments.tabs.standings")}</h2>
        <div className="tournament-standings-wrap">
          <TournamentLeaderboard leaderboard={dashboard.leaderboard} />
        </div>
      </section>

      <section className="tournament-hub-section tournament-tab-content" data-tab="matches" data-active={isActive("matches") ? "true" : undefined}>
        <h2>{t("tournaments.tabs.feed")}</h2>
        <div className="feed-filters">
          {["all", "live", "today", "finished"].map((filterKey) => (
            <button
              key={filterKey}
              type="button"
              className={`feed-filter-btn ${feedFilter === filterKey ? "active" : ""}`}
              onClick={() => setFeedFilter(filterKey)}
            >
              {filterKey}
            </button>
          ))}
        </div>
        <ul className="tournament-hub-feed">
          {filteredFeedEntries.length === 0 ? (
            <li className="tournament-feed-empty">{t("tournaments.feedList.empty")}</li>
          ) : (
            filteredFeedEntries.map((entry, index) => (
              <li className="tournament-feed-entry slide-down" key={entry.sequenceNumber ?? entry.matchId ?? index}>
                <span className="chip">{feedTypeLabel(entry.type)}</span>
                <p>{entry.text}</p>
                <div className="tournament-feed-meta">
                  {entry.matchId && (
                    <small>
                      {t("tournaments.feedList.matchId")}: {entry.matchId}
                    </small>
                  )}
                  {(entry.groupNumber != null || entry.matchday != null) && (
                    <small>
                      {entry.matchday != null
                        ? `${t("tournaments.fixturesList.matchday")} ${entry.matchday}`
                        : `${t("tournaments.fixturesList.group")} ${entry.groupNumber}`}
                    </small>
                  )}
                  {entry.postedAt && (
                    <small>{formatDateTimeOffset(entry.postedAt, language)}</small>
                  )}
                </div>
              </li>
            ))
          )}
        </ul>
      </section>

      <section className="tournament-hub-section tournament-tab-content" data-tab="draw" data-active={isActive("draw") ? "true" : undefined}>
        <h2>{t("tournaments.tabs.groups")}</h2>
        <div className="tournament-groups-grid">
          {(dashboard.groups ?? []).length === 0 ? (
            <div className="empty-state">
              <div aria-hidden="true">🏆</div>
              <h2>{t("tournaments.groupsList.empty")}</h2>
            </div>
          ) : (
            dashboard.groups.map((group) => (
              <div className="tournament-group-standing" key={group.groupNumber ?? group.groupId}>
                <h3>{group.name || `مجموعة ${group.groupNumber}`}</h3>
                <table className="tournament-group-standing-table">
                  <thead>
                    <tr>
                      <th>{t("tournaments.groupsList.participantCount")}</th>
                      <th>{t("tournaments.groupsList.played")}</th>
                      <th>{t("tournaments.groupsList.won")}</th>
                      <th>{t("tournaments.groupsList.drawn")}</th>
                      <th>{t("tournaments.groupsList.lost")}</th>
                      <th>{t("tournaments.groupsList.scoredFor")}</th>
                      <th>{t("tournaments.groupsList.scoredAgainst")}</th>
                      <th>{t("tournaments.groupsList.difference")}</th>
                      <th>{t("tournaments.groupsList.points")}</th>
                      <th>{t("tournaments.groupsList.suggestedQualified")}</th>
                      <th>{t("tournaments.groupsList.confirmedQualified")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.rows.map((row) => (
                      <tr key={row.name}>
                        <td>{row.name}</td>
                        <td>{row.played}</td>
                        <td>{row.won}</td>
                        <td>{row.drawn}</td>
                        <td>{row.lost}</td>
                        <td>{row.scoredFor}</td>
                        <td>{row.scoredAgainst}</td>
                        <td>{row.difference}</td>
                        <td>{row.points}</td>
                        <td>
                          <span className="chip muted-chip">
                            {row.suggestedQualified ? t("tournaments.groupsList.suggestedQualified") : "—"}
                          </span>
                        </td>
                        <td>
                          <span className={`chip ${row.confirmedQualified ? "success" : "muted-chip"}`}>
                            {row.confirmedQualified ? t("tournaments.groupsList.confirmedQualified") : "—"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="tournament-hub-section tournament-tab-content" data-tab="matches" data-active={isActive("matches") ? "true" : undefined}>
        <h2>{t("tournaments.tabs.fixtures")}</h2>
        <div className="tournament-fixtures-view">
          {fixtures.length === 0 ? (
            <div className="empty-state">
              <div aria-hidden="true">📅</div>
              <h2>{t("tournaments.fixturesList.empty")}</h2>
            </div>
          ) : (
            fixtures.map((fixture, index) => (
              <FixtureRow key={fixture.matchday ?? index} fixture={fixture} language={language} pick={pick} t={t} />
            ))
          )}
        </div>
      </section>

      <section className="tournament-hub-section tournament-tab-content" data-tab="draw" data-active={isActive("draw") ? "true" : undefined}>
        <h2>{t("tournaments.tabs.bracket")}</h2>
        {Array.isArray(dashboard?.bracket?.rounds) && dashboard.bracket.rounds.length > 0 ? (
          <TournamentBracket bracket={dashboard.bracket} variant="public" />
        ) : (
          <div className="tournament-predraw">
            <div className="tournament-predraw-grid">
              {gallery.map((participant, index) => (
                <div
                  className="tournament-predraw-card"
                  key={`${participant.name}-${index}`}
                >
                  {participant.photoUrl && (
                    <img
                      src={resolveImageUrl(participant.photoUrl)}
                      alt={participant.name}
                      loading="lazy"
                    />
                  )}
                  <span>{participant.name}</span>
                </div>
              ))}
            </div>
            {isAdmin && (
              <button
                type="button"
                className="btn btn-primary tournament-predraw-start"
                onClick={handleStartDraw}
                disabled={isDrawing}
              >
                {isDrawing ? "…" : "إجراء القرعة"}
              </button>
            )}
            {isDrawing && (
              <div className="tournament-predraw-animation" aria-hidden="true">
                <div className="tournament-predraw-skeleton" />
              </div>
            )}
          </div>
        )}
      </section>

      <section className="tournament-hub-section tournament-tab-content" data-tab="overview" data-active={isActive("overview") ? "true" : undefined}>
        <h2>{t("tournaments.tabs.champion")}</h2>
        <div className="tournament-champion-banner">
          <span className="tournament-champion-crown" aria-hidden="true">🏆</span>
          <div>
            <strong>{dashboard.championName || t("tournaments.championBanner.none")}</strong>
          </div>
        </div>
      </section>
    </div>
  );
}
