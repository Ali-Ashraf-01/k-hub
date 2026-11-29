import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import TournamentStatusChip from "../components/TournamentStatusChip.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";
import { useTournaments } from "../context/TournamentContext.jsx";
import {
  describeTournamentError,
  getMyTeam,
} from "../services/tournamentService.js";
import {
  findBlockingRegistration,
  formatDateTimeOffset,
  formatMoney,
  isFull,
  isRegistrationWindowOpen,
  registrationEntryRoute,
} from "../utils/tournamentDisplay.js";
import { resolveImageUrl } from "../utils/imageUtils.js";
import "./TournamentRegisterPage.css";
import "./TournamentRegistrationOverride.css";

const FILTERS = ["All", "Pending", "Approved", "Rejected", "Cancelled"];

const FILTER_LABEL_KEYS = {
  All: "myTournaments.filterAll",
  Pending: "myTournaments.filterPending",
  Approved: "myTournaments.filterApproved",
  Rejected: "myTournaments.filterRejected",
  Cancelled: "myTournaments.filterCancelled",
};

function paymentMethodLabel(method) {
  if (method === "VodafoneCash") return "Vodafone Cash";
  return method ?? "—";
}

export default function MyTournamentRegistrationsPage() {
  const { language, t } = useLanguage();
  const {
    tournaments,
    myRegistrations,
    myRegistrationsError,
    isMyRegistrationsLoading,
    refreshMyRegistrations,
    cancelRegistration,
  } = useTournaments();

  const [filter, setFilter] = useState("All");
  const [confirmingId, setConfirmingId] = useState("");
  const [cancellingId, setCancellingId] = useState("");
  const [actionError, setActionError] = useState("");
  const [teams, setTeams] = useState([]);

  const tournamentById = useMemo(() => {
    const map = new Map();
    for (const tournament of tournaments) {
      map.set(String(tournament.id), tournament);
    }
    return map;
  }, [tournaments]);

  const teamTournamentIds = useMemo(() => {
    const ids = new Set();
    for (const registration of myRegistrations) {
      const tournament = tournamentById.get(String(registration.tournamentId));
      if (tournament?.participationType === "Team") {
        ids.add(String(registration.tournamentId));
      }
    }
    return Array.from(ids);
  }, [myRegistrations, tournamentById]);

  useEffect(() => {
    let active = true;

    if (teamTournamentIds.length === 0) {
      setTeams([]);
      return undefined;
    }

    Promise.allSettled(teamTournamentIds.map((id) => getMyTeam(id))).then(
      (results) => {
        if (!active) return;
        setTeams(
          results
            .filter((result) => result.status === "fulfilled" && result.value)
            .map((result) => result.value)
        );
      }
    );

    return () => {
      active = false;
    };
  }, [teamTournamentIds]);

  const filtered = useMemo(
    () =>
      filter === "All"
        ? myRegistrations
        : myRegistrations.filter(
            (registration) => registration.status === filter
          ),
    [filter, myRegistrations]
  );

  async function handleCancel(registrationId) {
    setCancellingId(registrationId);
    setActionError("");
    try {
      await cancelRegistration(registrationId);
      setConfirmingId("");
    } catch (requestError) {
      setActionError(
        describeTournamentError(requestError, t("myTournaments.cancelFailed"))
      );
    } finally {
      setCancellingId("");
    }
  }

  const dir = language === "ar" ? "rtl" : "ltr";
  const isEmpty = myRegistrations.length === 0 && teams.length === 0;

  return (
    <main className="my-tournaments-page" dir={dir}>
      <div className="my-tournaments-shell">
        <header className="my-tournaments-header">
          <div>
            <small>K-HUB TOURNAMENTS</small>
            <h1>{t("myTournaments.title")}</h1>
            <p>{t("myTournaments.subtitle")}</p>
          </div>
          <Link className="btn btn-light" to="/tournaments">
            {t("myTournaments.browse")}
          </Link>
        </header>

        {actionError && (
          <div className="registration-message error" role="alert">
            {actionError}
          </div>
        )}

        {isMyRegistrationsLoading && myRegistrations.length === 0 ? (
          <div className="my-tournaments-state">
            <h2>{t("myTournaments.loading")}</h2>
          </div>
        ) : myRegistrationsError && myRegistrations.length === 0 ? (
          <div className="my-tournaments-state">
            <h2>{t("myTournaments.loadFailed")}</h2>
            <p>{myRegistrationsError}</p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => refreshMyRegistrations()}
            >
              {t("myTournaments.retry")}
            </button>
          </div>
        ) : isEmpty ? (
          <div className="my-tournaments-state">
            <h2>{t("myTournaments.emptyTitle")}</h2>
            <p>{t("myTournaments.emptyText")}</p>
            <Link className="btn btn-primary" to="/tournaments">
              {t("myTournaments.browse")}
            </Link>
          </div>
        ) : (
          <>
            <div className="my-registration-filters" role="group" aria-label={t("myTournaments.statusTitle")}>
              {FILTERS.map((status) => (
                <button
                  type="button"
                  key={status}
                  className={`chip ${filter === status ? "success" : "muted-chip"}`}
                  onClick={() => setFilter(status)}
                  aria-pressed={filter === status}
                >
                  {t(FILTER_LABEL_KEYS[status])}
                </button>
              ))}
            </div>

            {filtered.length === 0 ? (
              <div className="my-tournaments-state">
                <p>{t("myTournaments.noResults")}</p>
              </div>
            ) : (
              <div className="my-registration-list">
                {filtered.map((registration) => {
                  const tournament = tournamentById.get(
                    String(registration.tournamentId)
                  );
                  const canCancel =
                    registration.status === "Pending" &&
                    !tournament?.rosterLockedAt;
                  const canReRegister =
                    (registration.status === "Rejected" ||
                      registration.status === "Cancelled") &&
                    tournament &&
                    isRegistrationWindowOpen(tournament) &&
                    !isFull(tournament) &&
                    !tournament.rosterLockedAt &&
                    !findBlockingRegistration(
                      myRegistrations,
                      registration.tournamentId
                    );
                  const proofUrl = resolveImageUrl(
                    registration.paymentProofImageUrl
                  );

                  return (
                    <article
                      className="my-registration-card"
                      key={registration.id}
                    >
                      <header>
                        <div>
                          <small>{registration.tournamentTitle}</small>
                          <h2>
                            <Link to={`/tournaments/${registration.tournamentSlug}`}>
                              {registration.participantName}
                            </Link>
                          </h2>
                        </div>
                        <div className="my-registration-chips">
                          <TournamentStatusChip
                            kind="registration"
                            status={registration.status}
                          />
                          <TournamentStatusChip
                            kind="payment"
                            status={registration.paymentStatus}
                          />
                          <TournamentStatusChip
                            kind="participation"
                            status={registration.participationStatus}
                          />
                        </div>
                      </header>

                      <dl className="my-registration-meta">
                        <div>
                          <dt>{t("myTournaments.amount")}</dt>
                          <dd>
                            {formatMoney(
                              registration.amountDue,
                              registration.currency,
                              language
                            )}
                          </dd>
                        </div>
                        <div>
                          <dt>{t("myTournaments.method")}</dt>
                          <dd>{paymentMethodLabel(registration.paymentMethod)}</dd>
                        </div>
                        <div>
                          <dt>{t("myTournaments.reference")}</dt>
                          <dd>{registration.transactionReference || "—"}</dd>
                        </div>
                        <div>
                          <dt>{t("myTournaments.createdAt")}</dt>
                          <dd>
                            {formatDateTimeOffset(
                              registration.createdAt,
                              language
                            ) || "—"}
                          </dd>
                        </div>
                      </dl>

                      {registration.contactPhone && (
                        <p className="my-registration-contact">
                          <span>{t("tournamentRegistration.phone")}</span>
                          <strong dir="ltr">{registration.contactPhone}</strong>
                        </p>
                      )}

                      {proofUrl && (
                        <a
                          className="my-registration-proof"
                          href={proofUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <img
                            src={proofUrl}
                            alt={t("myTournaments.viewProof")}
                          />
                          <span>{t("myTournaments.viewProof")}</span>
                        </a>
                      )}

                      {tournament?.rosterLockedAt &&
                        registration.status === "Pending" && (
                          <p className="my-registration-lock">
                            {t("myTournaments.rosterLocked")}
                          </p>
                        )}

                      <footer>
                        <Link
                          className="btn btn-light"
                          to={`/tournaments/${registration.tournamentSlug}`}
                        >
                          {t("myTournaments.viewTournament")}
                        </Link>

                        {registration.status === "Rejected" && (
                          <Link className="btn btn-light" to="/notifications">
                            {t("myTournaments.statusTitle")}
                          </Link>
                        )}

                        {canReRegister && (
                          <Link
                            className="btn btn-light"
                            to={registrationEntryRoute(tournament)}
                          >
                            {t("myTournaments.reRegister")}
                          </Link>
                        )}

                        {canCancel &&
                          (confirmingId === registration.id ? (
                            <span className="my-registration-confirm">
                              <span>{t("myTournaments.confirmCancel")}</span>
                              <button
                                type="button"
                                className="btn btn-primary"
                                onClick={() => handleCancel(registration.id)}
                                disabled={cancellingId === registration.id}
                              >
                                {cancellingId === registration.id
                                  ? t("myTournaments.cancelling")
                                  : t("myTournaments.cancel")}
                              </button>
                              <button
                                type="button"
                                className="btn btn-light"
                                onClick={() => setConfirmingId("")}
                                disabled={cancellingId === registration.id}
                              >
                                {t("myTournaments.keep")}
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-light my-registration-cancel"
                              onClick={() => setConfirmingId(registration.id)}
                            >
                              {t("myTournaments.cancel")}
                            </button>
                          ))}
                      </footer>
                    </article>
                  );
                })}
              </div>
            )}

            {teamTournamentIds.length > 0 && (
              <section className="my-teams-section">
                <h2>{t("myTournaments.teamTitle")}</h2>
                {teams.length === 0 ? (
                  <p className="my-teams-empty">{t("myTournaments.teamEmpty")}</p>
                ) : (
                  <div className="my-teams-grid">
                    {teams.map((team) => (
                      <article className="my-team-card" key={team.id}>
                        <header>
                          {team.photoUrl ? (
                            <img
                              src={resolveImageUrl(team.photoUrl)}
                              alt={team.name}
                            />
                          ) : (
                            <span aria-hidden="true">K</span>
                          )}
                          <div>
                            <strong>{team.name}</strong>
                            <small>
                              {t("myTournaments.teamCaptain")}:{" "}
                              {team.captainName}
                            </small>
                          </div>
                          {team.registrationStatus && (
                            <TournamentStatusChip
                              kind="registration"
                              status={team.registrationStatus}
                            />
                          )}
                        </header>
                        <p className="my-team-count">
                          {t("myTournaments.teamMembers")}:{" "}
                          {team.memberCount ?? team.members?.length ?? 0}
                        </p>
                        <ul>
                          {(team.members ?? []).map((member) => (
                            <li key={member.id ?? member.fullName}>
                              {member.photoUrl ? (
                                <img
                                  src={resolveImageUrl(member.photoUrl)}
                                  alt={member.fullName}
                                />
                              ) : (
                                <span aria-hidden="true">
                                  {String(member.fullName ?? "K")
                                    .trim()
                                    .charAt(0)
                                    .toUpperCase()}
                                </span>
                              )}
                              {member.fullName}
                            </li>
                          ))}
                        </ul>
                        <Link
                          className="btn btn-light"
                          to={`/tournaments/${
                            tournamentById.get(String(team.tournamentId))?.slug ??
                            ""
                          }`}
                        >
                          {t("myTournaments.viewTournament")}
                        </Link>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
