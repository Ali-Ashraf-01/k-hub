import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import ImageUploadField from "../components/ImageUploadField.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";
import { apiGet } from "../services/apiClient.js";
import {
  coachToForm,
  createCoach,
  deleteCoachPermanently,
  getCoachAccount,
  getCoachCourts,
  getCoachForAdmin,
  getCoachesForAdmin,
  linkCoachAccount,
  setCoachCourts,
  unlinkCoachAccount,
  updateCoach,
} from "../services/coachService.js";
import { getCourtsForAdmin } from "../services/courtService.js";
import "./AdminManage.css";
import "./AdminExperience.css";

const emptyForm = {
  name: "",
  slug: "",
  sportType: "",
  title: "",
  bio: "",
  imageUrl: "",
  phoneNumber: "",
  phoneMasked: "",
  experienceYears: 0,
  rating: 0,
  sessionsCount: 0,
  price: 0,
  isActive: true,
  specialtiesText: "",
  championshipsText: "",
  certificatesText: "",
  experienceText: "",
};

// Maps ProblemDetails field keys (case-insensitive) to admin.field* translation keys.
const FIELD_ERROR_KEYS = {
  name: "fieldName",
  slug: "fieldSlug",
  sporttype: "fieldSport",
  title: "fieldTitle",
  bio: "fieldBio",
  imageurl: "fieldImage",
  phonenumber: "fieldPhone",
  experienceyears: "fieldExperience",
  rating: "fieldRating",
  sessionscount: "fieldSessions",
  sessionprice: "fieldSessionPrice",
  isactive: "fieldActive",
  specialties: "fieldSpecialties",
  championships: "fieldChampionships",
  certificates: "fieldCertificates",
  experiences: "fieldCoachExperience",
};

const USERS_PICKER_LIMIT = 8;

export default function AdminCoachesPage() {
  const { t, language } = useLanguage();
  const [coaches, setCoaches] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState(null);
  const [managingAccountId, setManagingAccountId] = useState(null);
  const [coachAccount, setCoachAccount] = useState(null);
  const [availableCourts, setAvailableCourts] = useState([]);
  const [selectedCourtIds, setSelectedCourtIds] = useState([]);
  const [accountEmail, setAccountEmail] = useState("");
  const [isLoadingAccount, setIsLoadingAccount] = useState(false);
  const [isSavingAccount, setIsSavingAccount] = useState(false);
  const [accountError, setAccountError] = useState("");
  const [accountMessage, setAccountMessage] = useState("");
  const [accountHint, setAccountHint] = useState("");
  const [availableUsers, setAvailableUsers] = useState([]);
  const [userSearch, setUserSearch] = useState("");
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [linkStatus, setLinkStatus] = useState({});
  const [linkStatusError, setLinkStatusError] = useState("");
  const linkStatusCacheRef = useRef(new Map());

  function describeError(requestError, fallback) {
    if (!requestError) return fallback || "";
    if (requestError.status === 403) return t("admin.accessDenied");
    if (requestError.status === 404) return t("admin.notFound");
    if (requestError.status === 429) {
      const seconds = requestError.retryAfter ? ` (${requestError.retryAfter}s)` : "";
      return `${t("admin.rateLimited")}${seconds}`;
    }
    if (requestError.status >= 500) return t("admin.serverError");
    return requestError.message || fallback || "";
  }

  function describeLinkError(requestError, fallback) {
    const message = requestError?.message || fallback || t("coachArea.loadError");
    if (requestError?.status === 409) {
      return `${t("admin.linkConflict")}: ${message}`;
    }
    return describeError(requestError, message);
  }

  function setLinkStatusFor(coachId, entry) {
    linkStatusCacheRef.current.set(coachId, entry);
    setLinkStatus((current) => ({ ...current, [coachId]: entry }));
  }

  // Loads Linked/Not-linked per row with a small queue: at most 2 concurrent
  // account requests, cached per coach id, stopping on 429 (Retry-After).
  async function loadLinkStatuses(coachList) {
    const pending = coachList.filter((coach) => !linkStatusCacheRef.current.has(coach.id));
    if (pending.length === 0) return;
    pending.forEach((coach) => linkStatusCacheRef.current.set(coach.id, { state: "loading" }));
    setLinkStatus((current) => {
      const next = { ...current };
      pending.forEach((coach) => { next[coach.id] = { state: "loading" }; });
      return next;
    });

    const queue = [...pending];
    let stopped = false;
    async function worker() {
      while (!stopped && queue.length > 0) {
        const coach = queue.shift();
        try {
          const account = await getCoachAccount(coach.id);
          const entry = account?.user
            ? { state: "linked", userName: account.user.fullName }
            : { state: "unlinked" };
          setLinkStatusFor(coach.id, entry);
        } catch (requestError) {
          if (requestError?.status === 429) {
            stopped = true;
            linkStatusCacheRef.current.delete(coach.id);
            setLinkStatus((current) => {
              const next = { ...current };
              delete next[coach.id];
              return next;
            });
            const seconds = requestError.retryAfter ? ` (${requestError.retryAfter}s)` : "";
            setLinkStatusError(`${t("admin.rateLimited")}${seconds}`);
            return;
          }
          setLinkStatusFor(coach.id, { state: "unknown" });
        }
      }
    }
    await Promise.all([worker(), worker()]);
  }

  useEffect(() => {
    if (!isLoading) loadLinkStatuses(coaches);
  }, [coaches, isLoading]);

  async function loadUsersForPicker() {
    setIsLoadingUsers(true);
    try {
      const users = await apiGet("/api/profiles");
      // Kept in local state only (never logged or persisted), name/email used in the UI.
      setAvailableUsers(Array.isArray(users) ? users : []);
    } catch (requestError) {
      setAccountError(describeError(requestError, t("admin.usersLoadFailed")));
    } finally {
      setIsLoadingUsers(false);
    }
  }

  async function openAccountManagement(coachId) {
    setManagingAccountId(coachId);
    setCoachAccount(null);
    setAvailableCourts([]);
    setSelectedCourtIds([]);
    setAccountEmail("");
    setAccountError("");
    setAccountMessage("");
    setAccountHint("");
    setAvailableUsers([]);
    setUserSearch("");
    setIsLoadingAccount(true);
    try {
      const [account, assignedCourts, courts] = await Promise.all([
        getCoachAccount(coachId),
        getCoachCourts(coachId),
        getCourtsForAdmin(),
      ]);
      setCoachAccount({ ...account, courts: assignedCourts });
      setSelectedCourtIds(assignedCourts.map((court) => court.id));
      setAvailableCourts(courts);
      if (!account?.user) {
        loadUsersForPicker();
      }
    } catch (requestError) {
      setAccountError(describeError(requestError, t("coachArea.loadError")));
    } finally {
      setIsLoadingAccount(false);
    }
  }

  async function handleLinkAccount() {
    const email = accountEmail.trim();
    if (!email) {
      setAccountError(t("coachArea.emailRequired"));
      return;
    }

    setIsSavingAccount(true);
    setAccountError("");
    setAccountMessage("");
    try {
      const account = await linkCoachAccount(managingAccountId, { email });
      setCoachAccount(account);
      setAccountEmail("");
      setAccountMessage(t("coachArea.saved"));
      setAccountHint(t("admin.assignCourtsHint"));
      setLinkStatusFor(managingAccountId, {
        state: "linked",
        userName: account?.user?.fullName,
      });
    } catch (requestError) {
      setAccountError(describeLinkError(requestError, t("coachArea.loadError")));
    } finally {
      setIsSavingAccount(false);
    }
  }

  async function handleLinkUser(user) {
    if (!managingAccountId || !user?.userId) return;
    const userLabel = [user.name, user.email].filter(Boolean).join(" · ");
    const confirmMessage = t("admin.confirmLinkAccount")
      .replace("{user}", userLabel || user.userId)
      .replace("{coach}", coachAccount?.coachName ?? "");
    if (!window.confirm(confirmMessage)) return;

    setIsSavingAccount(true);
    setAccountError("");
    setAccountMessage("");
    try {
      const account = await linkCoachAccount(managingAccountId, { userId: user.userId });
      setCoachAccount(account);
      setAccountMessage(t("coachArea.saved"));
      setAccountHint(t("admin.assignCourtsHint"));
      setLinkStatusFor(managingAccountId, {
        state: "linked",
        userName: account?.user?.fullName,
      });
      setAvailableUsers((current) =>
        current.filter((entry) => entry.userId !== user.userId)
      );
    } catch (requestError) {
      setAccountError(describeLinkError(requestError, t("coachArea.loadError")));
    } finally {
      setIsSavingAccount(false);
    }
  }

  async function handleUnlinkAccount() {
    if (!window.confirm(t("coachArea.confirmUnlink"))) return;

    setIsSavingAccount(true);
    setAccountError("");
    setAccountMessage("");
    try {
      const account = await unlinkCoachAccount(managingAccountId);
      setCoachAccount(account);
      setAccountMessage(t("coachArea.saved"));
      setAccountHint("");
      setLinkStatusFor(managingAccountId, { state: "unlinked" });
      loadUsersForPicker();
    } catch (requestError) {
      setAccountError(describeError(requestError, t("coachArea.loadError")));
    } finally {
      setIsSavingAccount(false);
    }
  }

  async function handleSaveCoachCourts() {
    const assignedCourtIds = (coachAccount?.courts ?? [])
      .map((court) => court.id)
      .sort();
    const replacementCourtIds = [...selectedCourtIds].sort();
    if (
      assignedCourtIds.length === replacementCourtIds.length &&
      assignedCourtIds.every((courtId, index) => courtId === replacementCourtIds[index])
    ) {
      return;
    }
    if (!window.confirm(t("coachArea.confirmCourts"))) return;

    setIsSavingAccount(true);
    setAccountError("");
    setAccountMessage("");
    try {
      const savedCourts = await setCoachCourts(managingAccountId, selectedCourtIds);
      setCoachAccount((current) => ({ ...current, courts: savedCourts }));
      setSelectedCourtIds(savedCourts.map((court) => court.id));
      setAccountMessage(t("coachArea.saved"));
      try {
        const refreshedCourts = await getCoachCourts(managingAccountId);
        setCoachAccount((current) => ({ ...current, courts: refreshedCourts }));
        setSelectedCourtIds(refreshedCourts.map((court) => court.id));
      } catch (refreshError) {
        setAccountError(
          `${t("coachArea.courtsSavedRefreshFailed")} ${refreshError.message || t("coachArea.loadError")}`
        );
      }
    } catch (requestError) {
      setAccountError(describeError(requestError, t("coachArea.loadError")));
    } finally {
      setIsSavingAccount(false);
    }
  }

  function toggleCourtAssignment(courtId) {
    setSelectedCourtIds((current) => (
      current.includes(courtId)
        ? current.filter((id) => id !== courtId)
        : [...current, courtId]
    ));
  }

  async function load() {
    setIsLoading(true);
    try {
      const data = await getCoachesForAdmin();
      setCoaches(data);
    } catch (err) {
      setError(describeError(err, t("admin.loadFailed")));
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return coaches;
    return coaches.filter((coach) =>
      [coach.name, coach.slug, coach.sportType, coach.title]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query))
    );
  }, [coaches, search]);

  const pickerUsers = useMemo(() => {
    const query = userSearch.trim().toLowerCase();
    const matches = query
      ? availableUsers.filter((user) =>
          [user.name, user.email]
            .filter(Boolean)
            .some((value) => String(value).toLowerCase().includes(query))
        )
      : availableUsers;
    return matches.slice(0, USERS_PICKER_LIMIT);
  }, [availableUsers, userSearch]);

  function openCreate() {
    setEditing({ mode: "create" });
    setForm(emptyForm);
    setError("");
    setFieldErrors(null);
  }

  async function openEdit(coach) {
    setEditing({ mode: "edit", id: coach.id });
    setError("");
    setFieldErrors(null);
    setIsLoadingDetails(true);
    try {
      const details = await getCoachForAdmin(coach.id);
      setForm({ ...coachToForm(details ?? coach), phoneNumber: "" });
    } catch (err) {
      setError(err.message || t("admin.detailsFailed"));
      setForm({ ...coachToForm(coach), phoneNumber: "" });
    } finally {
      setIsLoadingDetails(false);
    }
  }

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setFieldErrors(null);
    if (!form.name.trim() || !form.slug.trim() || !form.sportType.trim()) {
      setError(t("admin.requiredCoaches"));
      return;
    }
    if (!form.title.trim() || !form.bio.trim() || !form.imageUrl.trim()) {
      setError(t("admin.requiredCoachDetails"));
      return;
    }
    setIsSaving(true);
    try {
      if (editing?.mode === "create") {
        await createCoach(form);
      } else {
        await updateCoach(editing.id, form);
      }
      setEditing(null);
      await load();
    } catch (err) {
      const problemErrors = err?.payload?.errors;
      if (problemErrors && typeof problemErrors === "object") {
        setFieldErrors(problemErrors);
        setError(t("admin.validationFailed"));
      } else {
        setError(describeError(err, t("admin.saveFailed")));
      }
    } finally {
      setIsSaving(false);
    }
  }

  async function handleToggleActive(coach) {
    if (busyId) return;
    const willDeactivate = coach.isActive !== false;
    const confirmMessage = willDeactivate
      ? t("admin.confirmDeactivate")
      : t("admin.confirmActivate");
    if (!window.confirm(`${coach.name}\n${confirmMessage}`)) return;
    setError("");
    setFieldErrors(null);
    setBusyId(coach.id);
    try {
      const details = await getCoachForAdmin(coach.id);
      const current = details ?? coach;
      await updateCoach(coach.id, {
        ...coachToForm(current),
        phoneNumber: "",
        isActive: !(current.isActive ?? true),
      });
      await load();
    } catch (err) {
      setError(describeError(err, t("admin.updateFailed")));
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(coach) {
    if (busyId) return;
    const confirmed = window.confirm(
      `${coach.name}\n${t("admin.deletePermanentCoachConfirm")}`
    );
    if (!confirmed) return;
    setError("");
    setBusyId(coach.id);
    try {
      await deleteCoachPermanently(coach.id);
      await load();
    } catch (err) {
      setError(describeError(err, t("admin.deleteFailed")));
    } finally {
      setBusyId(null);
    }
  }

  function renderLinkBadge(coach) {
    const status = linkStatus[coach.id];
    if (!status || status.state === "loading") {
      return <span className="chip muted-chip">{t("admin.linkStatusLoading")}</span>;
    }
    if (status.state === "linked") {
      return (
        <span className="chip success" title={status.userName || undefined}>
          {t("admin.linked")}
        </span>
      );
    }
    if (status.state === "unlinked") {
      return <span className="chip muted-chip">{t("admin.notLinked")}</span>;
    }
    return <span className="chip muted-chip">{t("admin.linkStatusUnknown")}</span>;
  }

  return (
    <div className="page section admin-experience-page" dir={language === "ar" ? "rtl" : "ltr"}>
      <section className="courts-hero admin-hero">
        <div>
          <p className="eyebrow">{t("admin.coachesEyebrow")}</p>
          <h1>{t("admin.coachesTitle")}</h1>
          <p>{t("admin.coachesDesc")}</p>
        </div>
        <span className="admin-badge-big">COACHES</span>
      </section>

      <div className="manage-toolbar">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t("admin.searchCoaches")}
        />
        <strong>
          {filtered.length} {t("admin.coachesCount")}
        </strong>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          {t("admin.newCoach")}
        </button>
        <Link className="btn btn-light" to="/admin">
          {t("admin.backToDashboard")}
        </Link>
      </div>

      {error && !editing && <div className="manage-error">{error}</div>}

      {linkStatusError && !editing && (
        <div className="manage-error">
          {linkStatusError}{" "}
          <button
            type="button"
            className="btn btn-light"
            onClick={() => {
              setLinkStatusError("");
              loadLinkStatuses(coaches);
            }}
          >
            {t("admin.retryLinkStatus")}
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="empty-state">
          <h2>{t("admin.loadingCoaches")}</h2>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <h2>{t("admin.emptyCoaches")}</h2>
          <p>{t("admin.emptyCoachesText")}</p>
        </div>
      ) : (
        <div className="manage-table-wrap">
          <table className="manage-table">
            <thead>
                <tr>
                  <th>{t("admin.colCoach")}</th>
                  <th>{t("admin.colSport")}</th>
                  <th>{t("admin.colSessionPrice")}</th>
                  <th>{t("admin.colRating")}</th>
                  <th>{t("admin.colStatus")}</th>
                  <th>{t("admin.colActions")}</th>
                </tr>
            </thead>
            <tbody>
              {filtered.map((coach) => (
                <tr key={coach.id}>
                  <td>
                    <div className="manage-name-cell">
                      {coach.image && (
                        <img
                          src={coach.image}
                          alt={coach.name}
                          className="manage-row-thumb"
                        />
                      )}
                      <div>
                        <strong>{coach.name}</strong>
                        <br />
                        <small>{coach.title}</small>
                      </div>
                    </div>
                  </td>
                  <td>{coach.sportType}</td>
                  <td>{coach.price} ج.م</td>
                  <td>{coach.rating}</td>
                  <td>
                    <div style={{ display: "grid", gap: 4, justifyItems: "start" }}>
                      <span className={`chip ${coach.isActive === false ? "warning" : "success"}`}>
                        {coach.isActive === false ? t("admin.inactive") : t("admin.active")}
                      </span>
                      {renderLinkBadge(coach)}
                    </div>
                  </td>
                  <td>
                    <div className="manage-row-actions">
                      <button
                        type="button"
                        className="btn btn-light"
                        onClick={() => openEdit(coach)}
                      >
                        {t("admin.edit")}
                      </button>
                      <button
                        type="button"
                        className="btn btn-light"
                        onClick={() => handleToggleActive(coach)}
                        disabled={busyId === coach.id}
                      >
                        {coach.isActive === false
                          ? t("admin.activate")
                          : t("admin.deactivate")}
                      </button>
                      <button
                        type="button"
                        className="btn btn-light"
                        onClick={() => openAccountManagement(coach.id)}
                      >
                        {t("coachArea.manageAccount")}
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger"
                        onClick={() => handleDelete(coach)}
                        disabled={busyId === coach.id}
                      >
                        {t("admin.deletePermanent")}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <div className="manage-modal-backdrop" onClick={() => setEditing(null)}>
          <div className="manage-modal" onClick={(event) => event.stopPropagation()}>
            <h2>
              {editing.mode === "create"
                ? t("admin.newCoachTitle")
                : t("admin.editCoachTitle")}
            </h2>
            {isLoadingDetails ? (
              <p>{t("admin.loadingDetails")}</p>
            ) : (
              <form onSubmit={handleSubmit}>
                <div className="manage-form-grid">
                  <label>
                    {t("admin.fieldName")} *
                    <input
                      value={form.name}
                      onChange={(event) => updateField("name", event.target.value)}
                    />
                  </label>
                  <label>
                    {t("admin.fieldSlug")} *
                    <input
                      value={form.slug}
                      onChange={(event) => updateField("slug", event.target.value)}
                      placeholder="coach-ahmed-padel"
                      dir="ltr"
                    />
                  </label>
                  <label>
                    {t("admin.fieldSport")} *
                    <input
                      value={form.sportType}
                      onChange={(event) => updateField("sportType", event.target.value)}
                      placeholder="Padel"
                    />
                  </label>
                  <label>
                    {t("admin.fieldTitle")} *
                    <input
                      value={form.title}
                      onChange={(event) => updateField("title", event.target.value)}
                    />
                  </label>
                  <label className="manage-span-2">
                    {t("admin.fieldBio")} *
                    <textarea
                      value={form.bio}
                      onChange={(event) => updateField("bio", event.target.value)}
                    />
                  </label>
                  <div className="manage-span-2">
                    <ImageUploadField
                      label={t("admin.fieldImage")}
                      value={form.imageUrl}
                      onChange={(url) => updateField("imageUrl", url)}
                      folder="coaches"
                      required
                    />
                  </div>
                  <label>
                    {t("admin.fieldPhone")}
                    <input
                      value={form.phoneNumber}
                      onChange={(event) => updateField("phoneNumber", event.target.value)}
                      placeholder={form.phoneMasked || "01xxxxxxxxx"}
                      dir="ltr"
                    />
                  </label>
                  <label>
                    {t("admin.fieldExperience")}
                    <input
                      type="number"
                      min="0"
                      value={form.experienceYears}
                      onChange={(event) => updateField("experienceYears", event.target.value)}
                    />
                  </label>
                  <label>
                    {t("admin.fieldRating")}
                    <input
                      type="number"
                      min="0"
                      max="5"
                      step="0.1"
                      value={form.rating}
                      onChange={(event) => updateField("rating", event.target.value)}
                    />
                  </label>
                  <label>
                    {t("admin.fieldSessions")}
                    <input
                      type="number"
                      min="0"
                      value={form.sessionsCount}
                      onChange={(event) => updateField("sessionsCount", event.target.value)}
                    />
                  </label>
                  <label>
                    {t("admin.fieldSessionPrice")}
                    <input
                      type="number"
                      min="0"
                      value={form.price}
                      onChange={(event) => updateField("price", event.target.value)}
                    />
                  </label>
                  <label className="manage-span-2">
                    {t("admin.fieldSpecialties")}
                    <textarea
                      value={form.specialtiesText}
                      onChange={(event) => updateField("specialtiesText", event.target.value)}
                    />
                  </label>
                  <label className="manage-span-2">
                    {t("admin.fieldChampionships")}
                    <textarea
                      value={form.championshipsText}
                      onChange={(event) => updateField("championshipsText", event.target.value)}
                      placeholder="بطل القاهرة | 2024"
                    />
                  </label>
                  <label className="manage-span-2">
                    {t("admin.fieldCertificates")}
                    <textarea
                      value={form.certificatesText}
                      onChange={(event) => updateField("certificatesText", event.target.value)}
                    />
                  </label>
                  <label className="manage-span-2">
                    {t("admin.fieldCoachExperience")}
                    <textarea
                      value={form.experienceText}
                      onChange={(event) => updateField("experienceText", event.target.value)}
                      placeholder="K-HUB | مدرب رئيسي | 2021 – الآن"
                    />
                  </label>
                  {editing.mode === "edit" && (
                    <label className="manage-check-row">
                      <input
                        type="checkbox"
                        checked={form.isActive}
                        onChange={(event) => updateField("isActive", event.target.checked)}
                      />
                      {t("admin.fieldActive")}
                    </label>
                  )}
                </div>

                {error && <div className="manage-error">{error}</div>}

                {fieldErrors && (
                  <ul className="manage-error">
                    {Object.entries(fieldErrors).map(([field, messages]) => {
                      const labelKey = FIELD_ERROR_KEYS[String(field).toLowerCase()];
                      const fieldLabel = labelKey ? t(`admin.${labelKey}`) : field;
                      return (
                        <li key={field}>
                          <strong>{fieldLabel}:</strong>{" "}
                          {Array.isArray(messages) ? messages.join(" ") : String(messages)}
                        </li>
                      );
                    })}
                  </ul>
                )}

                <div className="manage-modal-actions">
                  <button
                    type="button"
                    className="btn btn-light"
                    onClick={() => setEditing(null)}
                    disabled={isSaving}
                  >
                    {t("admin.cancel")}
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={isSaving}>
                    {isSaving ? t("admin.saving") : t("admin.save")}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {managingAccountId && (
        <div
          className="manage-modal-backdrop"
          onClick={() => setManagingAccountId(null)}
        >
          <div
            className="manage-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <h2>{t("coachArea.accountTitle")}</h2>
            {isLoadingAccount ? (
              <p>{t("coachArea.loading")}</p>
            ) : !coachAccount ? (
              <div>
                <div className="manage-error">
                  {accountError || t("coachArea.loadError")}
                </div>
                <button
                  type="button"
                  className="btn btn-light"
                  onClick={() => openAccountManagement(managingAccountId)}
                >
                  {t("coachArea.retry")}
                </button>
              </div>
            ) : (
              <>
                {accountError && <div className="manage-error">{accountError}</div>}
                {accountMessage && <p className="profile-success">{accountMessage}</p>}
                {accountHint && <p className="profile-success">{accountHint}</p>}

                {coachAccount?.user ? (
                  <div>
                    <p>
                      {t("coachArea.linkedTo")}: {coachAccount.user.fullName}
                      {coachAccount.user.email ? ` (${coachAccount.user.email})` : ""}
                    </p>
                    <button
                      type="button"
                      className="btn btn-danger"
                      onClick={handleUnlinkAccount}
                      disabled={isSavingAccount}
                    >
                      {t("coachArea.unlinkAccount")}
                    </button>
                  </div>
                ) : (
                  <div>
                    <label>
                      {t("admin.pickUser")}
                      <input
                        type="search"
                        value={userSearch}
                        onChange={(event) => setUserSearch(event.target.value)}
                        placeholder={t("admin.searchUsers")}
                      />
                    </label>
                    {isLoadingUsers ? (
                      <p>{t("coachArea.loading")}</p>
                    ) : pickerUsers.length === 0 ? (
                      <p>{t("admin.noUsersFound")}</p>
                    ) : (
                      <div className="manage-form-grid">
                        {pickerUsers.map((user) => (
                          <div className="manage-check-row" key={user.userId}>
                            <div>
                              <strong>{user.name}</strong>
                              {user.email ? (
                                <>
                                  <br />
                                  <small dir="ltr">{user.email}</small>
                                </>
                              ) : null}
                            </div>
                            <button
                              type="button"
                              className="btn btn-light"
                              onClick={() => handleLinkUser(user)}
                              disabled={isSavingAccount}
                            >
                              {t("coachArea.linkAccount")}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <label>
                      {t("coachArea.accountEmail")}
                      <input
                        type="email"
                        value={accountEmail}
                        onChange={(event) => setAccountEmail(event.target.value)}
                        autoComplete="email"
                      />
                    </label>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={handleLinkAccount}
                      disabled={isSavingAccount}
                    >
                      {t("coachArea.linkAccount")}
                    </button>
                  </div>
                )}

                <h3>{t("coachArea.assignedCourts")}</h3>
                {availableCourts.length === 0 ? (
                  <p>{t("coachArea.noCourts")}</p>
                ) : (
                  <div className="manage-form-grid">
                    {availableCourts.map((court) => (
                      <label className="manage-check-row" key={court.id}>
                        <input
                          type="checkbox"
                          checked={selectedCourtIds.includes(court.id)}
                          onChange={() => toggleCourtAssignment(court.id)}
                        />
                        {court.name}
                        {court.isActive === false ? ` (${t("coachArea.inactive")})` : ""}
                      </label>
                    ))}
                  </div>
                )}
                <div className="manage-modal-actions">
                  <button
                    type="button"
                    className="btn btn-light"
                    onClick={() => setManagingAccountId(null)}
                    disabled={isSavingAccount}
                  >
                    {t("common.cancel")}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleSaveCoachCourts}
                    disabled={isSavingAccount || isLoadingAccount}
                  >
                    {t("coachArea.saveCourts")}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
