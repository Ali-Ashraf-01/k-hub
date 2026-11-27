import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useLanguage } from "../context/LanguageContext.jsx";
import { useUserProfiles } from "../context/UserProfileContext.jsx";
import ProtectedImage from "../components/ProtectedImage.jsx";
import {
  getCoachAccount,
  getCoachesForAdmin,
  linkCoachAccount,
} from "../services/coachService.js";
import "./AdminManage.css";
import "./UserProfilePage.css";
import "./AdminExperience.css";

function initials(name) {
  return String(name ?? "U")
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

export default function AdminUsersPage() {
  const { language, t } = useLanguage();
  const {
    knownUsers,
    trainingRegistrations,
    loadAllProfiles,
    isLoading: isProfilesLoading,
    error: profilesError,
  } = useUserProfiles();
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [coachLinks, setCoachLinks] = useState([]);
  const [isLoadingCoachLinks, setIsLoadingCoachLinks] = useState(true);
  const [coachLinksError, setCoachLinksError] = useState("");
  const [convertingUser, setConvertingUser] = useState(null);
  const [selectedCoachId, setSelectedCoachId] = useState("");
  const [isLinking, setIsLinking] = useState(false);
  const [conversionError, setConversionError] = useState("");
  const [notice, setNotice] = useState("");

  const loadCoachLinks = useCallback(async () => {
    setIsLoadingCoachLinks(true);
    setCoachLinksError("");
    try {
      const coaches = await getCoachesForAdmin();
      const accounts = await Promise.all(
        coaches.map(async (coach) => ({
          coach,
          account: await getCoachAccount(coach.id),
        }))
      );
      setCoachLinks(accounts);
      return true;
    } catch (error) {
      setCoachLinksError(error.message || t("adminUsers.coachLoadFailed"));
      return false;
    } finally {
      setIsLoadingCoachLinks(false);
    }
  }, [t]);

  useEffect(() => {
    loadCoachLinks();
  }, [loadCoachLinks]);

  function openConversion(user) {
    setConvertingUser(user);
    setSelectedCoachId("");
    setConversionError("");
    setNotice("");
  }

  async function handleConvertUser() {
    const coachEntry = coachLinks.find(
      ({ coach }) => String(coach.id) === String(selectedCoachId)
    );
    if (!convertingUser || !coachEntry || coachEntry.account?.user) {
      setConversionError(t("adminUsers.coachUnavailable"));
      return;
    }
    if (
      !window.confirm(
        `${t("adminUsers.confirmLink")}\n\n${convertingUser.name} → ${coachEntry.coach.name}`
      )
    ) {
      return;
    }

    setIsLinking(true);
    setConversionError("");
    try {
      const account = await linkCoachAccount(coachEntry.coach.id, {
        userId: convertingUser.userId,
      });
      setCoachLinks((current) =>
        current.map((entry) =>
          String(entry.coach.id) === String(coachEntry.coach.id)
            ? { ...entry, account }
            : entry
        )
      );
      setConvertingUser(null);
      setNotice(
        t("adminUsers.converted").replace("{name}", convertingUser.name)
      );
      try {
        await loadAllProfiles();
      } catch (error) {
        setNotice(
          `${t("adminUsers.converted").replace("{name}", convertingUser.name)} ${t("adminUsers.refreshFailed")}`
        );
      }
    } catch (error) {
      setConversionError(error.message || t("adminUsers.conversionFailed"));
    } finally {
      setIsLinking(false);
    }
  }

  const visibleUsers = useMemo(() => knownUsers.filter((profile) => {
    if (profile.role !== "Admin") return true;
    return coachLinks.some(
      ({ account }) => String(account?.user?.userId) === String(profile.userId)
    );
  }), [coachLinks, knownUsers]);

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();

    return visibleUsers.filter((profile) => {
      if (roleFilter !== "all" && profile.role !== roleFilter) return false;
      if (!query) return true;

      return [profile.name, profile.email, profile.phone]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    });
  }, [roleFilter, search, visibleUsers]);

  const roleCounts = useMemo(() => ({
    User: visibleUsers.filter((profile) => profile.role === "User").length,
    Coach: visibleUsers.filter((profile) => profile.role === "Coach").length,
    Admin: visibleUsers.filter((profile) => profile.role === "Admin").length,
  }), [visibleUsers]);
  const trainingCounts = useMemo(() => {
    const counts = new Map();
    trainingRegistrations.forEach(({ userId }) => {
      if (userId) counts.set(userId, (counts.get(userId) ?? 0) + 1);
    });
    return counts;
  }, [trainingRegistrations]);
  const usersText = (key) => t(`adminExperience.users.${key}`);

  return (
    <div className="page section admin-experience-page admin-users-page" dir={language === "ar" ? "rtl" : "ltr"}>
      <section className="courts-hero admin-hero users-admin-hero">
        <div>
          <p className="eyebrow">{usersText("eyebrow")}</p>
          <h1>{usersText("title")}</h1>
          <p>{usersText("description")}</p>
        </div>
        <span className="admin-badge-big" aria-hidden="true">K-HUB / USERS</span>
      </section>

      <section className="admin-user-stats" aria-label={usersText("totalUsers")}>
        <article className="admin-user-stat-card admin-user-stat-primary">
          <span aria-hidden="true">♙</span>
          <div>
            <strong>{visibleUsers.length}</strong>
            <p>{usersText("totalUsers")}</p>
          </div>
        </article>
        <article className="admin-user-stat-card">
          <span aria-hidden="true">●</span>
          <div>
            <strong>{roleCounts.User}</strong>
            <p>{usersText("members")}</p>
          </div>
        </article>
        <article className="admin-user-stat-card">
          <span aria-hidden="true">◇</span>
          <div>
            <strong>{roleCounts.Coach}</strong>
            <p>{usersText("coaches")}</p>
          </div>
        </article>
        <article className="admin-user-stat-card">
          <span aria-hidden="true">▣</span>
          <div>
            <strong>{roleCounts.Admin}</strong>
            <p>{usersText("admins")}</p>
          </div>
        </article>
      </section>

      <section className="admin-users-toolbar admin-users-filterbar" aria-label={usersText("title")}>
        <label className="admin-user-search">
          <span className="admin-sr-only">{usersText("searchPlaceholder")}</span>
          <span aria-hidden="true">⌕</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={usersText("searchPlaceholder")}
          />
        </label>
        <label className="admin-user-role-filter">
          <span className="admin-sr-only">{usersText("allRoles")}</span>
          <select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}>
            <option value="all">{usersText("allRoles")}</option>
            {["User", "Coach", "Admin"].map((role) => (
              <option key={role} value={role}>
                {t(`userProfile.roles.${role}`)}
              </option>
            ))}
          </select>
        </label>
        <strong className="admin-users-result-count">
          {filteredUsers.length} {usersText("usersCount")}
        </strong>
      </section>

      {profilesError && <p className="profile-error" role="alert">{profilesError}</p>}
      {filteredUsers.length === 0 ? (
        <div className="empty-state admin-users-empty" aria-live="polite">
          {(isProfilesLoading || isLoadingCoachLinks) && visibleUsers.length === 0 ? (
            <p>{usersText("loading")}</p>
          ) : visibleUsers.length > 0 ? (
            <>
              <h2>{usersText("noMatches")}</h2>
              <button
                type="button"
                className="btn btn-light"
                onClick={() => {
                  setSearch("");
                  setRoleFilter("all");
                }}
              >
                {usersText("clearFilters")}
              </button>
            </>
          ) : (
            <>
              <h2>{usersText("noUsersTitle")}</h2>
              <p>{usersText("noUsersDescription")}</p>
            </>
          )}
        </div>
      ) : (
        <section className="admin-users-grid">
          {filteredUsers.map((profile) => {
            const trainingCount = trainingCounts.get(profile.userId) ?? 0;
            const linkedCoach = coachLinks.find(
              ({ account }) =>
                String(account?.user?.userId) === String(profile.userId)
            );
            const canConvert =
              profile.role === "User" && !linkedCoach && Boolean(profile.userId);

            return (
              <article className="admin-user-card" key={profile.userId}>
                <div className="admin-user-avatar admin-user-card-avatar">
                  {profile.profileImage ? (
                    <ProtectedImage src={profile.profileImage} alt={profile.name} />
                  ) : (
                    <span>{initials(profile.name)}</span>
                  )}
                </div>
                <div className="admin-user-copy">
                  <h2>{profile.name}</h2>
                  <span className="admin-user-role-badge">
                    {t(`userProfile.roles.${profile.role}`)}
                  </span>
                  {(typeof profile.isActive === "boolean" || profile.status) && (
                    <span className={`admin-user-status-badge ${profile.isActive === false ? "is-inactive" : "is-active"}`}>
                      {typeof profile.isActive === "boolean"
                        ? t(profile.isActive ? "userProfile.active" : "userProfile.inactive")
                        : profile.status}
                    </span>
                  )}
                  <p dir="auto">{profile.email || usersText("noEmail")}</p>
                  <p dir="auto">{profile.phone || usersText("noPhone")}</p>
                </div>
                <div className="admin-user-mini-stats">
                  <span><strong>{usersText("bookingsUnavailable")}</strong> {usersText("bookings")}</span>
                  <span><strong>{trainingCount}</strong> {usersText("trainings")}</span>
                  <span><strong>{profile.points}</strong> {usersText("points")}</span>
                </div>
                <Link
                  className="btn btn-primary full-width admin-user-profile-link"
                  to={`/admin/users/${profile.userId}`}
                >
                  {usersText("openProfile")}
                </Link>
                {linkedCoach ? (
                  <p className="profile-success" role="status">
                    {usersText("coachAccount")}:{" "}
                    {linkedCoach.account.coachName || linkedCoach.coach.name}
                  </p>
                ) : canConvert && !isLoadingCoachLinks && !coachLinksError ? (
                  <button
                    type="button"
                    className="btn btn-light full-width"
                    onClick={() => openConversion(profile)}
                  >
                    {t("adminUsers.convert")}
                  </button>
                ) : null}
              </article>
            );
          })}
        </section>
      )}

      {notice && <p className="profile-success" role="status">{notice}</p>}
      {coachLinksError && (
        <p className="profile-error" role="alert">{coachLinksError}</p>
      )}

      {convertingUser && (
        <div
          className="manage-modal-backdrop"
          onClick={() => setConvertingUser(null)}
        >
          <section
            className="manage-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="convert-user-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="convert-user-title">{t("adminUsers.convertTitle")}</h2>
            <p>
              {t("adminUsers.converting")} {convertingUser.name}
            </p>
            {isLoadingCoachLinks ? (
              <p>{t("coachArea.loading")}</p>
            ) : coachLinksError ? (
              <p className="manage-error" role="alert">{coachLinksError}</p>
            ) : coachLinks.filter(({ account }) => !account?.user).length === 0 ? (
              <div>
                <p>{t("adminUsers.noAvailableCoach")}</p>
                <Link className="btn btn-primary" to="/admin/coaches">
                  {t("adminUsers.createCoach")}
                </Link>
              </div>
            ) : (
              <label>
                {t("adminUsers.selectCoach")}
                <select
                  value={selectedCoachId}
                  onChange={(event) => setSelectedCoachId(event.target.value)}
                  disabled={isLinking}
                >
                  <option value="">{t("adminUsers.chooseCoach")}</option>
                  {coachLinks
                    .filter(({ account }) => !account?.user)
                    .map(({ coach }) => (
                      <option key={coach.id} value={coach.id}>
                        {coach.name} — {coach.sportType}
                      </option>
                    ))}
                </select>
              </label>
            )}
            {conversionError && (
              <p className="manage-error" role="alert">{conversionError}</p>
            )}
            <div className="manage-modal-actions">
              <button
                type="button"
                className="btn btn-light"
                onClick={() => setConvertingUser(null)}
                disabled={isLinking}
              >
                {t("common.cancel")}
              </button>
              {coachLinks.some(({ account }) => !account?.user) && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleConvertUser}
                  disabled={isLinking || isLoadingCoachLinks || !selectedCoachId}
                >
                  {isLinking ? t("coachArea.working") : t("adminUsers.confirmConvert")}
                </button>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
