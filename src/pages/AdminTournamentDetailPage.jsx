import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";

import AdminWorkflowRail from "../components/AdminWorkflowRail.jsx";
import TournamentConfirmDialog from "../components/TournamentConfirmDialog.jsx";
import TournamentMatchCard from "../components/TournamentMatchCard.jsx";
import TournamentStatusChip from "../components/TournamentStatusChip.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";
import { getAllProfiles } from "../services/profileService.js";
import {
  addTournamentParticipant,
  adjustPoints,
  approveRegistration,
  cancelTournament,
  closeTournament,
  confirmFinalStandings,
  confirmQualifiers,
  deleteFeedEntry,
  describeTournamentError,
  disqualifyRegistration,
  editFeedEntry,
  getAdminBracket,
  getAdminFeed,
  getAdminGroups,
  getAdminLeaderboard,
  getAdminQualifierPreview,
  getAdminRegistrations,
  getAdminTournament,
  getPointsLedger,
  getTournamentAudit,
  isProfileIncompleteError,
  lockTournamentRoster,
  performDraw,
  postFeedEntry,
  publishTournament,
  recordMatchResult,
  rejectPayment,
  reopenTournament,
  reversePointsEntry,
  unlockTournamentRoster,
  updateMatchPeriods,
  updateMatchSchedule,
  updatePointsConfig,
  verifyPayment,
  withdrawRegistration,
} from "../services/tournamentService.js";
import { resolveImageUrl } from "../utils/imageUtils.js";
import {
  formatDateTimeOffset,
  formatMoney,
  matchStatusMeta,
  participationStatusMeta,
  participationTypeMeta,
  paymentStatusMeta,
  registrationStatusMeta,
  tournamentFormatMeta,
  tournamentStageMeta,
} from "../utils/tournamentDisplay.js";
import "./AdminManage.css";
import "./AdminExperience.css";
import "./AdminTournaments.css";

const REGISTRATION_STATUS_FILTERS = ["all", "Pending", "Approved", "Rejected", "Cancelled"];
const PAYMENT_STATUS_FILTERS = ["all", "ProofUploaded", "Confirmed", "Rejected", "Waived", "Refunded"];

const MATCH_DECIDED_STATUSES = ["Completed", "Walkover", "Cancelled"];
const POINTS_CONFIG_FIELDS = [
  ["pointsForChampion", "نقاط البطل"],
  ["pointsForRunnerUp", "نقاط الوصيف"],
  ["pointsForThird", "نقاط المركز الثالث"],
  ["pointsForFourth", "نقاط المركز الرابع"],
  ["pointsPerMatchWin", "نقاط الفوز بالمباراة"],
  ["memberPointsSharePercent", "نسبة حصة أعضاء الفريق %"],
  ["pointsPerGroupWin", "نقاط فوز المجموعة"],
  ["pointsPerGroupDraw", "نقاط تعادل المجموعة"],
  ["pointsPerGroupLoss", "نقاط خسارة المجموعة"],
];

const FEED_TYPE_LABELS = {
  MatchStarted: "بدء مباراة",
  PeriodResult: "نتيجة شوط",
  Note: "ملاحظة",
  Announcement: "إعلان",
  DrawCompleted: "اكتمال القرعة",
  MatchResult: "نتيجة مباراة",
  QualificationConfirmed: "تأكيد المتأهلين",
  ParticipantRemoved: "إزالة مشارك",
  ChampionDecided: "إعلان البطل",
};

const POINTS_ACTION_LABELS = {
  PlacementAward: "مكافأة ترتيب",
  MatchWin: "فوز بمباراة",
  ManualAdjustment: "تعديل يدوي",
  Reversal: "عكس قيد",
  GroupOutcome: "نتيجة مجموعة",
};

const MANUAL_FEED_TYPES = ["MatchStarted", "PeriodResult", "Note", "Announcement"];

function emptyPointsConfigForm(tournament) {
  return {
    pointsForChampion: "",
    pointsForRunnerUp: "",
    pointsForThird: "",
    pointsForFourth: "",
    pointsPerMatchWin: "",
    memberPointsSharePercent: "",
    pointsPerGroupWin: tournament?.pointsPerGroupWin ?? "",
    pointsPerGroupDraw: tournament?.pointsPerGroupDraw ?? "",
    pointsPerGroupLoss: tournament?.pointsPerGroupLoss ?? "",
    distributionMode: "",
    tieBreakPolicy: "",
  };
}

function toIso(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function displayName(profile) {
  return profile?.name || profile?.fullName || profile?.email || "مستخدم";
}

const ADMIN_DETAIL_TABS = [
  { key: "overview", label: "نظرة عامة" },
  { key: "registrations-roster", label: "التسجيلات وقائمة المشاركين" },
  { key: "draw-groups", label: "القرعة والمجموعات" },
  { key: "fixtures-results", label: "المباريات والنتائج" },
  { key: "qualifiers-knockout", label: "المتأهلون والمغلوب" },
  { key: "feed", label: "المجريات" },
  { key: "points", label: "النقاط" },
  { key: "audit", label: "سجل التدقيق" },
];

function defaultTabFor(current) {
  if (!current) return "overview";
  if (current.status === "Completed") return "fixtures-results";
  if (current.format === "Knockout") return "fixtures-results";
  if (current.stage === "Knockout") return "fixtures-results";
  if (current.status === "Ongoing") return "fixtures-results";
  if (current.stage === "Groups" || current.stage === "None") {
    return "draw-groups";
  }
  if (
    current.status === "RegistrationOpen" ||
    current.status === "RegistrationClosed"
  ) {
    return "registrations-roster";
  }
  return "overview";
}

export default function AdminTournamentDetailPage() {
  const { id } = useParams();
  const { language, pick } = useLanguage();

  const [tournament, setTournament] = useState(null);
  const [registrations, setRegistrations] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [drawError, setDrawError] = useState("");
  const [drawResult, setDrawResult] = useState(null);

  const [groupsData, setGroupsData] = useState(null);
  const [qualifierPreview, setQualifierPreview] = useState(null);
  const [bracketData, setBracketData] = useState(null);
  const [feedEntries, setFeedEntries] = useState([]);
  const [pointsLedger, setPointsLedger] = useState([]);
  const [leaderboardData, setLeaderboardData] = useState(null);
  const [auditEntries, setAuditEntries] = useState([]);
  const [supportErrors, setSupportErrors] = useState([]);
  const [finalStandings, setFinalStandings] = useState(null);
  const loadSupportingBusyRef = useRef(false);
  const [activeTab, setActiveTab] = useState(() => defaultTabFor(tournament));

  useEffect(() => {
    const hash =
      typeof window !== "undefined" ? window.location.hash.replace(/^#/, "") : "";
    if (hash && ADMIN_DETAIL_TABS.some((tab) => tab.key === hash)) {
      setActiveTab(hash);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") {
      return undefined;
    }
    const onHashChange = () => {
      const hash = window.location.hash.replace(/^#/, "");
      if (
        hash &&
        hash !== activeTab &&
        ADMIN_DETAIL_TABS.some((tab) => tab.key === hash)
      ) {
        setActiveTab(hash);
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [activeTab]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.location.hash = `#${activeTab}`;
    }
    document
      .querySelectorAll(".tournament-admin-section[data-tab]")
      .forEach((el) => el.removeAttribute("data-active"));
    document
      .querySelectorAll(`.tournament-admin-section[data-tab="${activeTab}"]`)
      .forEach((el) => el.setAttribute("data-active", "true"));
  }, [activeTab]);

  const [qualifierDraft, setQualifierDraft] = useState({
    groups: {},
    atLarge: [],
  });
  const [qualifierReasons, setQualifierReasons] = useState({});

  const [feedType, setFeedType] = useState("Note");
  const [feedText, setFeedText] = useState("");
  const [feedMatchId, setFeedMatchId] = useState("");
  const [feedPeriodNumber, setFeedPeriodNumber] = useState("1");
  const [feedScoreA, setFeedScoreA] = useState("");
  const [feedScoreB, setFeedScoreB] = useState("");
  const [feedBusy, setFeedBusy] = useState(false);
  const [feedError, setFeedError] = useState("");
  const [editingFeedId, setEditingFeedId] = useState("");
  const [editingFeedText, setEditingFeedText] = useState("");

  const [matchResultForms, setMatchResultForms] = useState({});
  const [matchResultErrors, setMatchResultErrors] = useState({});
  const [matchPeriods, setMatchPeriods] = useState({});
  const [matchPeriodErrors, setMatchPeriodErrors] = useState({});
  const [standingsConfirmReason, setStandingsConfirmReason] = useState("");
  const [pointsAdjustForm, setPointsAdjustForm] = useState({
    registrationId: "",
    teamId: "",
    amount: "",
    note: "",
  });
  const [pointsAdjustError, setPointsAdjustError] = useState("");
  const [pointsReverseEntryId, setPointsReverseEntryId] = useState("");
  const [pointsReverseReason, setPointsReverseReason] = useState("");
  const [feedPostError, setFeedPostError] = useState("");
  const [feedEditError, setFeedEditError] = useState("");
  const [feedDeleteReason, setFeedDeleteReason] = useState("");

  const [pointsConfigForm, setPointsConfigForm] = useState(
    emptyPointsConfigForm(null)
  );
  const [pointsConfigError, setPointsConfigError] = useState("");
  const qualifierInitializedRef = useRef("");

  const [statusFilter, setStatusFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");

  const [profiles, setProfiles] = useState([]);
  const [profilesError, setProfilesError] = useState("");

  const [dialog, setDialog] = useState(null);
  const [dialogReason, setDialogReason] = useState("");
  const [dialogReversePoints, setDialogReversePoints] = useState(true);
  const [dialogParticipantUserId, setDialogParticipantUserId] = useState("");
  const [dialogNewDeadline, setDialogNewDeadline] = useState("");
  const [dialogAcknowledged, setDialogAcknowledged] = useState(false);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [dialogScoreA, setDialogScoreA] = useState("");
  const [dialogScoreB, setDialogScoreB] = useState("");
  const [dialogWinnerId, setDialogWinnerId] = useState("");
  const [dialogWalkover, setDialogWalkover] = useState(false);
  const [dialogPointsRegistrationId, setDialogPointsRegistrationId] = useState("");
  const [dialogPointsAmount, setDialogPointsAmount] = useState("");

  const loadSupporting = useCallback(
    async (currentTournament) => {
      if (!currentTournament || loadSupportingBusyRef.current) {
        return;
      }
      loadSupportingBusyRef.current = true;

      const drawnNow =
        currentTournament.stage !== "None" ||
        ["Ongoing", "Completed"].includes(currentTournament.status);

      const jobs = [
        ["feed", getAdminFeed(id)],
        ["audit", getTournamentAudit(id)],
        ["points", getPointsLedger(id)],
      ];
      if (drawnNow) {
        jobs.push(["leaderboard", getAdminLeaderboard(id)]);
      }

      if (drawnNow) {
        jobs.push(["bracket", getAdminBracket(id)]);
      }
      if (drawnNow && currentTournament.format !== "Knockout") {
        jobs.push(["groups", getAdminGroups(id)]);
      }
      if (
        drawnNow &&
        currentTournament.format === "GroupsKnockout" &&
        currentTournament.stage === "Groups"
      ) {
        jobs.push(["preview", getAdminQualifierPreview(id)]);
      }

      const settled = await Promise.allSettled(jobs.map(([, promise]) => promise));
      const values = {};
      const errors = [];
      settled.forEach((result, index) => {
        const key = jobs[index][0];
        if (result.status === "fulfilled") {
          values[key] = result.value;
        } else {
          values[key] = null;
          errors.push(
            describeTournamentError(
              result.reason,
              "تعذر تحميل بيانات إضافية للبطولة."
            )
          );
        }
      });

      setFeedEntries(Array.isArray(values.feed) ? values.feed : []);
      setAuditEntries(Array.isArray(values.audit) ? values.audit : []);
      setPointsLedger(Array.isArray(values.points) ? values.points : []);
      setLeaderboardData(values.leaderboard ?? null);
      setBracketData(drawnNow ? values.bracket ?? null : null);
      setGroupsData(
        drawnNow && currentTournament.format !== "Knockout"
          ? values.groups ?? null
          : null
      );
      setQualifierPreview(
        currentTournament.format === "GroupsKnockout" &&
          currentTournament.stage === "Groups"
          ? values.preview ?? null
          : null
      );
      setSupportErrors([...new Set(errors)]);
      loadSupportingBusyRef.current = false;
    },
    [id]
  );

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    try {
      const [freshTournament, freshRegistrations] = await Promise.all([
        getAdminTournament(id),
        getAdminRegistrations(id),
      ]);
      if (!freshTournament) {
        setTournament(null);
        setLoadError("البطولة غير موجودة أو حُذفت.");
        return;
      }
      setTournament(freshTournament);
      setRegistrations(freshRegistrations);
      setPointsConfigForm(emptyPointsConfigForm(freshTournament));
      setFinalStandings(null);
      await loadSupporting(freshTournament);
    } catch (requestError) {
      setLoadError(
        describeTournamentError(requestError, "تعذر تحميل بيانات البطولة.")
      );
    } finally {
      setIsLoading(false);
    }
  }, [id, loadSupporting]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    let active = true;
    getAllProfiles()
      .then((list) => {
        if (active) {
          setProfiles(Array.isArray(list) ? list : []);
          setProfilesError("");
        }
      })
      .catch((requestError) => {
        if (active) {
          setProfilesError(requestError.message || "تعذر تحميل قائمة المستخدمين.");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  async function refreshAfterAction() {
    try {
      const [freshTournament, freshRegistrations] = await Promise.all([
        getAdminTournament(id),
        getAdminRegistrations(id),
      ]);
      if (freshTournament) {
        setTournament(freshTournament);
        await loadSupporting(freshTournament);
      }
      setRegistrations(freshRegistrations);
    } catch {
      // The mutation already succeeded; the local state is still valid.
    }
  }

  function openDialog(type, registration = null) {
    setDialog({ type, registration });
    setDialogReason("");
    setDialogReversePoints(true);
    setDialogParticipantUserId("");
    setDialogNewDeadline("");
    setDialogAcknowledged(false);
    setDialogError("");
  }

  function closeDialog() {
    setDialog(null);
    setDialogReason("");
    setDialogReversePoints(true);
    setDialogParticipantUserId("");
    setDialogNewDeadline("");
    setDialogAcknowledged(false);
    setDialogError("");
  }

  async function submitMatchResult(matchId) {
    const form = matchResultForms[matchId] || {};
    const body = {};
    if (form.scoreA !== "" && form.scoreA != null) body.scoreA = Number(form.scoreA);
    if (form.scoreB !== "" && form.scoreB != null) body.scoreB = Number(form.scoreB);
    if (form.winnerRegistrationId) body.winnerRegistrationId = form.winnerRegistrationId;
    if (form.note && String(form.note).trim()) body.note = String(form.note).trim();
    if (!body.scoreA && !body.scoreB && !body.winnerRegistrationId) {
      setMatchResultErrors((cur) => ({
        ...cur,
        [matchId]: "ادخل النتيجة (أو احتسب حسم المباراة) ثم أكد التسجيل.",
      }));
      return;
    }
    try {
      await recordMatchResult(matchId, body);
      await refreshAfterAction();
      setMatchResultErrors((cur) => ({ ...cur, [matchId]: "" }));
      setMatchResultForms((cur) => ({ ...cur, [matchId]: { ...form } }));
      setNotice("تم تسجيل النتيجة.");
    } catch (error) {
      setMatchResultErrors((cur) => ({ ...cur, [matchId]: describeTournamentError(error) }));
    }
  }

  function updateMatchResultForm(matchId, patch) {
    setMatchResultForms((cur) => ({
      ...cur,
      [matchId]: { ...(cur[matchId] || {}), ...patch },
    }));
  }

  async function submitMatchPeriods(matchId) {
    const raw = matchPeriods[matchId];
    if (!raw) {
      setMatchPeriodErrors((cur) => ({ ...cur, [matchId]: "أدخل عدد الأشواط." }));
      return;
    }
    const periods = raw.map((period, index) => ({
      periodNumber: index + 1,
      scoreA: period.scoreA === "" ? null : Number(period.scoreA),
      scoreB: period.scoreB === "" ? null : Number(period.scoreB),
    }));
    try {
      await updateMatchPeriods(matchId, periods);
      await refreshAfterAction();
      setMatchPeriodErrors((cur) => ({ ...cur, [matchId]: "" }));
      setNotice("تم تحديث الأشواط.");
    } catch (error) {
      setMatchPeriodErrors((cur) => ({ ...cur, [matchId]: describeTournamentError(error) }));
    }
  }

  async function submitFinalStandingsConfirm() {
    const reason = standingsConfirmReason.trim();
    try {
      await confirmFinalStandings(id, reason);
      await refreshAfterAction();
      setStandingsConfirmReason("");
      setNotice("تم اعتماد الترتيب النهائي وإعلان البطل.");
    } catch (error) {
      setStandingsConfirmReason("");
      setNotice(`لم يُحفظ الترتيب: ${describeTournamentError(error)}`);
    }
  }

  async function submitPointsAdjust() {
    const { registrationId, teamId, amount, note } = pointsAdjustForm;
    try {
      await adjustPoints(id, {
        registrationId: registrationId || null,
        teamId: teamId || null,
        amount: Number(amount),
        note: note ? String(note).trim() : null,
      });
      await refreshAfterAction();
      setPointsAdjustForm({ registrationId: "", teamId: "", amount: "", note: "" });
      setPointsAdjustError("");
      setNotice("تم تعديل النقاط.");
    } catch (error) {
      setPointsAdjustError(describeTournamentError(error));
    }
  }

  async function submitPointsReverse() {
    if (!pointsReverseEntryId) {
      setPointsAdjustError("اختر الإدخال المراد عكسه.");
      return;
    }
    const reason = pointsReverseReason.trim();
    try {
      await reversePointsEntry(id, pointsReverseEntryId, reason);
      await refreshAfterAction();
      setPointsReverseEntryId("");
      setPointsReverseReason("");
      setPointsAdjustError("");
      setNotice("تم عكس الإدخال.");
    } catch (error) {
      setPointsAdjustError(describeTournamentError(error));
    }
  }

  async function submitFeedPost() {
    setFeedPostError("");
    const body = {
      type: feedType,
      text: feedText.trim(),
    };
    if (feedType === "MatchStarted" || feedType === "PeriodResult") {
      body.matchId = feedMatchId.trim();
      body.periodNumber = Number(feedPeriodNumber);
      body.scoreA = feedScoreA === "" ? null : Number(feedScoreA);
      body.scoreB = feedScoreB === "" ? null : Number(feedScoreB);
    }
    if (feedType === "Note" || feedType === "Announcement") {
      body.text = feedText.trim();
    }
    try {
      await postFeedEntry(id, body);
      setFeedText("");
      setFeedMatchId("");
      setFeedPeriodNumber("1");
      setFeedScoreA("");
      setFeedScoreB("");
      setFeedError("");
      await refreshAfterAction();
    } catch (error) {
      setFeedPostError(describeTournamentError(error));
    }
  }

  async function submitFeedEdit(entryId) {
    const text = editingFeedText.trim();
    if (!text) {
      setFeedEditError("اكتب النص الجديد.");
      return;
    }
    try {
      await editFeedEntry(entryId, { text });
      setEditingFeedId("");
      setEditingFeedText("");
      setFeedEditError("");
      await refreshAfterAction();
    } catch (error) {
      setFeedEditError(describeTournamentError(error));
    }
  }

  async function submitFeedDelete(entryId) {
    const reason = feedDeleteReason.trim();
    if (!reason) {
      setFeedEditError("السبب مطلوب للحذف المؤقت.");
      return;
    }
    try {
      await deleteFeedEntry(entryId, reason);
      setFeedDeleteReason("");
      setFeedEditError("");
      await refreshAfterAction();
    } catch (error) {
      setFeedEditError(describeTournamentError(error));
    }
  }

  function scrollToSection(key) {
    const element = document.getElementById(`tournament-admin-${key}`);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    setNotice("أدوات هذه المرحلة تُستكمل في الجزء الثاني من لوحة الإدارة.");
  }

  async function handleWorkflowAction(key) {
    if (!key) return;

    const tabForKey = {
      setup: "overview",
      registrations: "registrations-roster",
      roster: "registrations-roster",
      draw: "draw-groups",
      groups: "draw-groups",
      qualifiers: "qualifiers-knockout",
      knockout: "fixtures-results",
      standings: "fixtures-results",
      champion: "fixtures-results",
      points: "points",
      feed: "feed",
      audit: "audit",
    };
    if (tabForKey[key]) {
      setActiveTab(tabForKey[key]);
    }
    if (key === "publish") {
      openDialog("publish");
      return;
    }
    if (key === "public") {
      if (tournament?.slug) {
        window.open(`/tournaments/${tournament.slug}`, "_blank", "noopener");
      }
      return;
    }
    if (key === "setup") {
      // Already in view, no-op
      return;
    }
    if (key === "registrations") {
      // Already in view, no-op
      return;
    }
    if (key === "roster") {
      // Already in view, no-op
      return;
    }
    if (key === "draw") {
      // Already in view, no-op
      return;
    }
    if (key === "groups") {
      scrollToSection("groups");
      return;
    }
    if (key === "qualifiers") {
      // Refresh qualifier data
      await refreshAfterAction();
      return;
    }
    if (key === "knockout") {
      scrollToSection("knockout");
      return;
    }
    if (key === "champion") {
      scrollToSection("champion");
      return;
    }
    if (key === "points") {
      scrollToSection("points");
      return;
    }
    if (key === "feed") {
      scrollToSection("feed");
      return;
    }
    if (key === "audit") {
      scrollToSection("audit");
      return;
    }
    scrollToSection(key);
  }

  const status = tournament?.status ?? "Draft";
  const stage = tournament?.stage ?? "None";
  const isTerminal = status === "Completed" || status === "Cancelled";
  const isPreDraw = stage === "None";
  const drawn =
    stage !== "None" || status === "Ongoing" || status === "Completed";

  const eligibleCount = useMemo(
    () =>
      registrations.filter(
        (registration) =>
          registration.status === "Approved" &&
          registration.participationStatus === "Active"
      ).length,
    [registrations]
  );

  const pendingPayments = useMemo(
    () =>
      registrations.filter(
        (registration) => registration.paymentStatus === "ProofUploaded"
      ).length,
    [registrations]
  );

  const pendingRegistrations = useMemo(
    () =>
      registrations.filter((registration) => registration.status === "Pending")
        .length,
    [registrations]
  );

  const statusCounts = useMemo(() => {
    const counts = { all: registrations.length, Pending: 0, Approved: 0, Rejected: 0, Cancelled: 0 };
    registrations.forEach((registration) => {
      if (counts[registration.status] != null) {
        counts[registration.status] += 1;
      }
    });
    return counts;
  }, [registrations]);

  const visibleRegistrations = useMemo(() => {
    return [...registrations]
      .filter(
        (registration) =>
          statusFilter === "all" || registration.status === statusFilter
      )
      .filter(
        (registration) =>
          paymentFilter === "all" ||
          registration.paymentStatus === paymentFilter
      )
      .sort(
        (a, b) => new Date(b.createdAt ?? 0) - new Date(a.createdAt ?? 0)
      );
  }, [paymentFilter, registrations, statusFilter]);

  const availableUsers = useMemo(() => {
    const activeUserIds = new Set(
      registrations
        .filter(
          (registration) =>
            registration.participantUserId &&
            ["Pending", "Approved"].includes(registration.status)
        )
        .map((registration) => String(registration.participantUserId))
    );

    return profiles
      .filter((profile) => !activeUserIds.has(String(profile.userId)))
      .sort((a, b) => displayName(a).localeCompare(displayName(b), "ar"));
  }, [profiles, registrations]);

  const canLockRoster = !isTerminal && !tournament?.rosterLockedAt;
  const canUnlockRoster =
    !isTerminal && Boolean(tournament?.rosterLockedAt) && isPreDraw;
  const canAddParticipant =
    !isTerminal &&
    isPreDraw &&
    tournament?.participationType === "Individual" &&
    ["RegistrationOpen", "RegistrationClosed"].includes(status);
  const canDraw = status === "RegistrationClosed" && !drawn;

  function getDialogConfig() {
    if (!dialog) return {};

    const registration = dialog.registration;
    const participant = registration?.participantName ?? "المشارك";

    switch (dialog.type) {
      case "publish":
        return {
          title: "نشر البطولة",
          message:
            "ستظهر البطولة للجمهور ويُفتح التسجيل. تأكد من أن موعد إغلاق التسجيل في المستقبل.",
          confirmLabel: "نشر البطولة",
        };
      case "close":
        return {
          title: "إغلاق التسجيل",
          message:
            "لن تُقبل تسجيلات جديدة. تظل قائمة التسجيلات الحالية متاحة للمراجعة قبل القرعة.",
          confirmLabel: "إغلاق التسجيل",
        };
      case "reopen":
        return {
          title: "إعادة فتح التسجيل",
          message:
            "متاح فقط قبل إجراء القرعة. ستسمح إعادة الفتح بتسجيلات جديدة؛ يمكنك تحديد موعد إغلاق جديد أو ترك الموعد المخزن.",
          confirmLabel: "إعادة فتح التسجيل",
          danger: true,
          acknowledgement: {
            label:
              "أفهم أن إعادة الفتح ستسمح بتسجيلات جديدة، وأنها متاحة قبل القرعة فقط.",
            checked: dialogAcknowledged,
            onChange: setDialogAcknowledged,
          },
        };
      case "cancel":
        return {
          title: "إلغاء البطولة",
          message:
            "الإلغاء نهائي ولا يمكن التراجع عنه. سيُرسل إشعار إلى كل المسجلين. السبب يُحفظ في سجل التدقيق فقط.",
          confirmLabel: "إلغاء البطولة",
          danger: true,
          reasonRequired: true,
          reasonLabel: "سبب الإلغاء",
          reasonPlaceholder: "مثال: عدم اكتمال العدد المطلوب لبدء البطولة.",
        };
      case "verify":
        return {
          title: `تأكيد دفع ${participant}`,
          message:
            "راجع صورة الإثبات والمبلغ قبل التأكيد. سيؤدي التأكيد إلى اعتماد التسجيل وتفعيل المشاركة.",
          confirmLabel: "تأكيد الدفع",
          showReason: true,
          reasonLabel: "ملاحظة الدفع (اختياري)",
          reasonPlaceholder: "ملاحظة داخلية عن عملية الدفع…",
        };
      case "reject":
        return {
          title: `رفض دفع ${participant}`,
          message:
            "سيُرفض التسجيل وتُحرر السعة. سبب الرفض يُرسل للمشارك (أو قائد الفريق) في الإشعار.",
          confirmLabel: "رفض الدفع",
          danger: true,
          reasonRequired: true,
          reasonLabel: "سبب الرفض (يظهر للاعب)",
          reasonPlaceholder: "مثال: قيمة التحويل لا تطابق الاشتراك.",
        };
      case "approve":
        return {
          title: `اعتماد ${participant} بدون دفع`,
          message:
            "هذا اعتماد استثنائي (waiver) يتجاوز مراجعة الدفع ويجعل التسجيل معتمدًا ونشطًا. يُسجَّل الإجراء في التدقيق.",
          confirmLabel: "اعتماد بدون دفع",
          danger: true,
          reasonRequired: true,
          reasonLabel: "سبب الاعتماد بدون دفع",
          reasonPlaceholder: "مثال: دعوة إدارية معفاة من الرسوم.",
        };
      case "withdraw":
        return {
          title: `سحب ${participant}`,
          message:
            "السحب يبقي التسجيل معتمدًا لكنه يزيل المشاركة. قبل القرعة تُحرر السعة، وبعدها تُحسم المباراة الجاهزة بالانصراف.",
          confirmLabel: "سحب المشارك",
          danger: true,
          reasonRequired: true,
          reasonLabel: "سبب السحب",
          reasonPlaceholder: "اكتب سبب سحب المشارك…",
          extra: (
            <label className="manage-check-row tournament-confirm-check">
              <input
                type="checkbox"
                checked={dialogReversePoints}
                onChange={(event) => setDialogReversePoints(event.target.checked)}
                disabled={dialogBusy}
              />
              <span>عكس النقاط المكتسبة (موصى به)</span>
            </label>
          ),
        };
      case "disqualify":
        return {
          title: `استبعاد ${participant}`,
          message:
            "الاستبعاد يزيل المشاركة نهائيًا من البطولة. قبل القرعة تُحرر السعة، وبعدها تُحسم المباراة الجاهزة بالانصراف.",
          confirmLabel: "استبعاد المشارك",
          danger: true,
          reasonRequired: true,
          reasonLabel: "سبب الاستبعاد",
          reasonPlaceholder: "اكتب سبب الاستبعاد…",
          extra: (
            <label className="manage-check-row tournament-confirm-check">
              <input
                type="checkbox"
                checked={dialogReversePoints}
                onChange={(event) => setDialogReversePoints(event.target.checked)}
                disabled={dialogBusy}
              />
              <span>عكس النقاط المكتسبة (موصى به)</span>
            </label>
          ),
        };
      case "lock-roster":
        return {
          title: "قفل قائمة المشاركين",
          message:
            "سيمنع القفل التسجيلات الجديدة وإلغاء التسجيلات الذاتية. تظل الإدارة قادرة على الإضافة اليدوية قبل القرعة.",
          confirmLabel: "قفل القائمة",
          showReason: true,
          reasonLabel: "ملاحظة القفل (اختياري)",
          reasonPlaceholder: "مثال: اكتمال العدد المطلوب.",
        };
      case "unlock-roster":
        return {
          title: "فتح قائمة المشاركين",
          message:
            "سيعود التسجيل الذاتي متاحًا. الفتح متاح قبل القرعة فقط، والسبب مطلوب ويُحفظ في التدقيق.",
          confirmLabel: "فتح القائمة",
          reasonRequired: true,
          reasonLabel: "سبب فتح القائمة",
          reasonPlaceholder: "مثال: انسحاب مشارك قبل القرعة.",
        };
      case "add-participant":
        return {
          title: "إضافة مشارك يدويًا",
          message:
            "إضافة إدارية مباشرة لبطولة أفراد قبل القرعة. تُنشأ المشاركة معفاة من الدفع (Waived) وتُحتسب ضمن السعة.",
          confirmLabel: "إضافة المشارك",
          danger: true,
          reasonRequired: true,
          reasonLabel: "سبب الإضافة",
          reasonPlaceholder: "مثال: دعوة مباشرة من الإدارة.",
          extra: (
            <label className="registration-field">
              <span>المستخدم *</span>
              <select
                value={dialogParticipantUserId}
                onChange={(event) => setDialogParticipantUserId(event.target.value)}
                disabled={dialogBusy}
              >
                <option value="">-- اختر مستخدمًا --</option>
                {availableUsers.map((profile) => (
                  <option key={profile.userId} value={profile.userId}>
                    {displayName(profile)}
                    {profile.email ? ` — ${profile.email}` : ""}
                  </option>
                ))}
              </select>
            </label>
          ),
        };
      case "draw":
        return {
          title: "إجراء القرعة",
          message: `سيوزع الخادم ${eligibleCount} مشاركًا مؤهلًا عشوائيًا بالكامل. لا توجد أدوات ترتيب أو توزيع يدوي. ${
            tournament?.format === "Knockout"
              ? "ستُنشأ مباريات خروج المغلوب."
              : "ستُنشأ المجموعات ومباريات الدوري، ثم يُفعّل دور التأهل في الجزء الثاني."
          }`,
          confirmLabel: "إجراء القرعة",
        };
      default:
        return {};
    }
  }

  const dialogConfig = getDialogConfig();

  const groupNamesById = useMemo(() => {
    const map = new Map();
    (groupsData?.groups ?? []).forEach((group) => {
      if (group?.groupId) map.set(group.groupId, group.name);
    });
    return map;
  }, [groupsData]);

  const upcomingFixtures = useMemo(() => {
    const seen = new Set();
    const list = [];
    const addMatch = (match) => {
      const key = match.matchId ?? match.id;
      if (key) {
        if (seen.has(key)) return;
        seen.add(key);
      }
      list.push({
        id: key ?? `${match.roundNumber ?? ""}-${match.slotNumber ?? ""}`,
        participantAName:
          match.participantAName ?? match.participants?.[0]?.name ?? "",
        participantBName:
          match.participantBName ?? match.participants?.[1]?.name ?? "",
        scoreA: match.scoreA,
        scoreB: match.scoreB,
        status: match.status,
        venue: match.venue,
        scheduledAt: match.scheduledAt,
        matchday: match.matchday,
        groupName: match.groupName ?? groupNamesById.get(match.groupId),
        isWalkover: match.isWalkover,
      });
    };

    // Group-stage matches come from the admin groups data (by tournament id).
    // The admin bracket keeps the same matches once drawn; merge both so the
    // list is complete even while the bracket loads or is refreshed.
    (groupsData?.groups ?? []).forEach((group) => {
      (group.fixtures ?? group.matches ?? []).forEach(addMatch);
    });
    (bracketData?.rounds ?? [])
      .flatMap((round) => round.matches ?? [])
      .forEach(addMatch);

    list.sort(
      (a, b) => new Date(a.scheduledAt ?? 0) - new Date(b.scheduledAt ?? 0)
    );
    return list.filter((fixture) => !fixture.scoreA && !fixture.scoreB);
  }, [bracketData, groupNamesById, groupsData]);

  async function handleDialogConfirm() {
    if (!dialog) return;

    if (dialogConfig.reasonRequired && !dialogReason.trim()) {
      setDialogError("السبب مطلوب لتنفيذ هذا الإجراء.");
      return;
    }
    if (dialog.type === "add-participant" && !dialogParticipantUserId) {
      setDialogError("اختر المستخدم الذي ستضيفه.");
      return;
    }
    if (dialog.type === "reopen") {
      if (!dialogAcknowledged) {
        setDialogError("يجب تأكيد إعادة فتح التسجيل.");
        return;
      }
      if (
        dialogNewDeadline &&
        new Date(dialogNewDeadline).getTime() <= Date.now()
      ) {
        setDialogError("موعد إغلاق التسجيل الجديد يجب أن يكون في المستقبل.");
        return;
      }
    }

    setDialogBusy(true);
    setDialogError("");
    if (dialog.type === "draw") {
      setDrawError("");
    }

    try {
      switch (dialog.type) {
        case "publish": {
          const updated = await publishTournament(id);
          setTournament(updated);
          setNotice("تم نشر البطولة وفتح التسجيل.");
          break;
        }
        case "close": {
          const updated = await closeTournament(id);
          setTournament(updated);
          setNotice("تم إغلاق التسجيل. أصبحت البطولة جاهزة للقرعة.");
          break;
        }
        case "reopen": {
          const updated = await reopenTournament(id, toIso(dialogNewDeadline));
          setTournament(updated);
          setNotice("تم إعادة فتح التسجيل.");
          break;
        }
        case "cancel": {
          const updated = await cancelTournament(id, dialogReason.trim());
          setTournament(updated);
          setNotice("تم إلغاء البطولة وإشعار المسجلين.");
          break;
        }
        case "verify": {
          const updated = await verifyPayment(
            dialog.registration.id,
            dialogReason.trim() || undefined
          );
          setRegistrations((current) =>
            current.map((item) =>
              String(item.id) === String(updated.id) ? updated : item
            )
          );
          setNotice(`تم تأكيد دفع ${updated.participantName}.`);
          break;
        }
        case "reject": {
          const updated = await rejectPayment(
            dialog.registration.id,
            dialogReason.trim()
          );
          setRegistrations((current) =>
            current.map((item) =>
              String(item.id) === String(updated.id) ? updated : item
            )
          );
          setNotice(`تم رفض دفع ${updated.participantName} وتحرير السعة.`);
          break;
        }
        case "approve": {
          const updated = await approveRegistration(dialog.registration.id, {
            reviewNote: dialogReason.trim(),
          });
          setRegistrations((current) =>
            current.map((item) =>
              String(item.id) === String(updated.id) ? updated : item
            )
          );
          setNotice(`تم اعتماد ${updated.participantName} بدون دفع.`);
          break;
        }
        case "withdraw": {
          const updated = await withdrawRegistration(dialog.registration.id, {
            reviewNote: dialogReason.trim(),
            reversePoints: dialogReversePoints,
          });
          setRegistrations((current) =>
            current.map((item) =>
              String(item.id) === String(updated.id) ? updated : item
            )
          );
          setNotice(`تم سحب ${updated.participantName} من البطولة.`);
          break;
        }
        case "disqualify": {
          const updated = await disqualifyRegistration(dialog.registration.id, {
            reviewNote: dialogReason.trim(),
            reversePoints: dialogReversePoints,
          });
          setRegistrations((current) =>
            current.map((item) =>
              String(item.id) === String(updated.id) ? updated : item
            )
          );
          setNotice(`تم استبعاد ${updated.participantName} من البطولة.`);
          break;
        }
        case "lock-roster": {
          const updated = await lockTournamentRoster(
            id,
            dialogReason.trim() || undefined
          );
          setTournament(updated);
          setNotice("تم قفل قائمة المشاركين.");
          break;
        }
        case "unlock-roster": {
          const updated = await unlockTournamentRoster(id, dialogReason.trim());
          setTournament(updated);
          setNotice("تم فتح قائمة المشاركين.");
          break;
        }
        case "add-participant": {
          const created = await addTournamentParticipant(id, {
            participantUserId: dialogParticipantUserId,
            reason: dialogReason.trim(),
          });
          setRegistrations((current) => [created, ...current]);
          setNotice(`تمت إضافة ${created.participantName} إلى البطولة.`);
          break;
        }
        case "draw": {
          const bracket = await performDraw(id);
          setDrawResult(bracket);
          setNotice(
            `تمت القرعة بنجاح: ${bracket.participantCount} مشاركًا، ${bracket.rounds?.length ?? 0} جولة.`
          );
          break;
        }
        default:
          break;
      }

      closeDialog();
      await refreshAfterAction();
    } catch (requestError) {
      const message = describeTournamentError(
        requestError,
        "تعذر تنفيذ الإجراء."
      );
      if (isProfileIncompleteError(requestError)) {
        setDialogError(
          "حساب المشارك يحتاج اسمًا وصورة شخصية قبل الإضافة. اطلب منه إكمال الملف الشخصي ثم أعد المحاولة."
        );
      } else {
        setDialogError(message);
      }
      if (dialog.type === "draw") {
        setDrawError(message);
      }
    } finally {
      setDialogBusy(false);
    }
  }

  if (isLoading) {
    return (
      <div
        className="page section admin-experience-page admin-tournaments-page"
        dir={language === "ar" ? "rtl" : "ltr"}
      >
        <div className="empty-state">
          <h2>جارٍ تحميل البطولة…</h2>
        </div>
      </div>
    );
  }

  if (loadError || !tournament) {
    return (
      <div
        className="page section admin-experience-page admin-tournaments-page"
        dir={language === "ar" ? "rtl" : "ltr"}
      >
        <div className="empty-state">
          <h2>تعذر عرض البطولة</h2>
          <p>{loadError || "البطولة غير موجودة."}</p>
          <div className="tournament-admin-empty-actions">
            <button type="button" className="btn btn-primary" onClick={loadData}>
              إعادة المحاولة
            </button>
            <Link className="btn btn-light" to="/admin/tournaments">
              كتالوج البطولات
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const formatMeta =
    tournamentFormatMeta[tournament.format] ?? tournamentFormatMeta.Knockout;
  const stageMeta =
    tournamentStageMeta[tournament.stage] ?? tournamentStageMeta.None;
  const participationMeta =
    participationTypeMeta[tournament.participationType] ??
    participationTypeMeta.Individual;
  const minParticipants = tournament.minParticipants ?? 2;

  return (
    <div
      className="page section admin-experience-page admin-tournaments-page"
      dir={language === "ar" ? "rtl" : "ltr"}
    >
      <div className="tournament-admin-tabs" role="tablist" aria-label="التبويبات">
        {ADMIN_DETAIL_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.key}
            className={`tournament-admin-tab${activeTab === tab.key ? " is-active" : ""}`}
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <section className="courts-hero admin-hero tournament-detail-hero" data-tab="overview">
        <div>
          <p className="eyebrow">Tournament workflow</p>
          <h1>{tournament.title}</h1>
          <p>
            {tournament.sportType} · {pick(formatMeta.label)} ·{" "}
            {pick(participationMeta.label)} ·{" "}
            {formatMoney(tournament.entryFee, tournament.currency, language)}
          </p>
          <div className="tournament-detail-chips">
            <TournamentStatusChip status={tournament.status} />
            <span className="chip">{pick(stageMeta.label)}</span>
            {tournament.rosterLockedAt && (
              <span className="chip warning">قائمة المشاركين مقفلة</span>
            )}
          </div>
        </div>
        <div className="tournament-detail-hero-actions">
          <Link className="btn btn-light" to="/admin/tournaments">
            كتالوج البطولات
          </Link>
          {tournament.status !== "Draft" && (
            <Link
              className="btn btn-light"
              to={`/tournaments/${tournament.slug}`}
              target="_blank"
            >
              العرض العام
            </Link>
          )}
          {tournament.status === "Draft" && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => openDialog("publish")}
            >
              نشر البطولة
            </button>
          )}
          {tournament.status === "RegistrationOpen" && (
            <button
              type="button"
              className="btn btn-light"
              onClick={() => openDialog("close")}
            >
              إغلاق التسجيل
            </button>
          )}
          {tournament.status === "RegistrationClosed" && isPreDraw && (
            <button
              type="button"
              className="btn btn-light"
              onClick={() => openDialog("reopen")}
            >
              إعادة فتح التسجيل
            </button>
          )}
          {!isTerminal && (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => openDialog("cancel")}
            >
              إلغاء البطولة
            </button>
          )}
        </div>
      </section>

      <AdminWorkflowRail
        tournament={tournament}
        onAction={handleWorkflowAction}
        onStepSelect={handleWorkflowAction}
      />

      {notice && (
        <p className="profile-success tournament-admin-notice" role="status">
          {notice}
        </p>
      )}

      <section className="admin-stats-grid tournament-detail-stats" data-tab="overview">
        <article className="admin-stat-card">
          <span aria-hidden="true">◇</span>
          <strong>
            {tournament.usedCapacity ?? 0}
            {tournament.maxParticipants != null
              ? ` / ${tournament.maxParticipants}`
              : " / ∞"}
          </strong>
          <p>المشاركون في السعة</p>
        </article>
        <article className="admin-stat-card">
          <span aria-hidden="true">✓</span>
          <strong>{eligibleCount}</strong>
          <p>مؤهلون للقرعة (الحد الأدنى {minParticipants})</p>
        </article>
        <article className="admin-stat-card">
          <span aria-hidden="true">◷</span>
          <strong>{pendingRegistrations}</strong>
          <p>تسجيلات قيد المراجعة</p>
        </article>
        <article className="admin-stat-card">
          <span aria-hidden="true">◌</span>
          <strong>{pendingPayments}</strong>
          <p>إثباتات دفع بانتظار المراجعة</p>
        </article>
      </section>

      <section
        id="tournament-admin-setup"
        className="tournament-admin-section"
        data-tab="overview"
      >
        <div className="section-heading">
          <div>
            <p className="eyebrow">Setup</p>
            <h2>بيانات البطولة</h2>
          </div>
          <span className="chip muted-chip">
            {pick(participationMeta.label)} · {pick(formatMeta.label)}
          </span>
        </div>

        <dl className="tournament-admin-details">
          <div>
            <dt>قيمة الاشتراك</dt>
            <dd>{formatMoney(tournament.entryFee, tournament.currency, language)}</dd>
          </div>
          <div>
            <dt>السعة</dt>
            <dd>
              {tournament.maxParticipants ?? "غير محدودة"} · الحد الأدنى{" "}
              {tournament.minParticipants ?? 2}
            </dd>
          </div>
          {tournament.participationType === "Team" && (
            <div>
              <dt>حجم الفريق</dt>
              <dd>
                {tournament.minTeamSize ?? 1} – {tournament.maxTeamSize ?? 50}
              </dd>
            </div>
          )}
          <div>
            <dt>يفتح التسجيل</dt>
            <dd>
              {formatDateTimeOffset(tournament.registrationOpensAt, language) || "—"}
            </dd>
          </div>
          <div>
            <dt>يغلق التسجيل</dt>
            <dd>
              {formatDateTimeOffset(tournament.registrationDeadline, language) || "—"}
            </dd>
          </div>
          <div>
            <dt>بداية البطولة</dt>
            <dd>{formatDateTimeOffset(tournament.startsAt, language) || "—"}</dd>
          </div>
          <div>
            <dt>المرحلة</dt>
            <dd>{pick(stageMeta.label)}</dd>
          </div>
          <div>
            <dt>قائمة المشاركين</dt>
            <dd>
              {tournament.rosterLockedAt
                ? `مقفلة منذ ${formatDateTimeOffset(tournament.rosterLockedAt, language)}`
                : "مفتوحة"}
            </dd>
          </div>
        </dl>

        {tournament.format !== "Knockout" && (
          <div className="tournament-admin-subsection">
            <h3>إعدادات المنافسة</h3>
            <dl className="tournament-admin-details">
              {tournament.format === "GroupsKnockout" && (
                <>
                  <div>
                    <dt>عدد المجموعات</dt>
                    <dd>{tournament.groupCount ?? "—"}</dd>
                  </div>
                  <div>
                    <dt>المتأهلون من كل مجموعة</dt>
                    <dd>{tournament.qualifiersPerGroup ?? "—"}</dd>
                  </div>
                  <div>
                    <dt>أفضلية عامة</dt>
                    <dd>{tournament.bestOfRemainingCount ?? 0}</dd>
                  </div>
                </>
              )}
              <div>
                <dt>نقاط الفوز/التعادل/الخسارة</dt>
                <dd>
                  {tournament.pointsPerGroupWin ?? "—"} /{" "}
                  {tournament.pointsPerGroupDraw ?? "—"} /{" "}
                  {tournament.pointsPerGroupLoss ?? "0"}
                </dd>
              </div>
              <div>
                <dt>كسر التعادل</dt>
                <dd>{tournament.tieBreakers || "—"}</dd>
              </div>
              <div>
                <dt>سياسة الانصراف</dt>
                <dd>
                  {tournament.forfeitPolicy === "ScoreAsLoss"
                    ? `احتساب خسارة ${tournament.forfeitWinnerScore ?? "افتراضي"}–${tournament.forfeitLoserScore ?? "افتراضي"}`
                    : "إلغاء المباريات غير الملعوبة"}
                </dd>
              </div>
            </dl>
          </div>
        )}

        {tournament.format === "GroupsKnockout" && tournament.stage === "Groups" && (
          <section id="tournament-admin-groups" className="tournament-admin-section" data-tab="draw-groups">
            <div className="section-heading">
              <div>
                <p className="eyebrow">Groups tables</p>
                <h2>جداول المجموعات</h2>
                <p>
                  عرض الترتيب المقترح للمجموعات بعد انتهاء مبارياتها، وتثبيت المتأهلين لدور الخروج من ثمن النهائي.
                </p>
              </div>
            </div>

            {qualifierPreview ? (
              <div className="tournament-groups-table">
                {qualifierPreview.groups.map((group) => (
                  <div key={group.groupId} className="tournament-group-table">
                    <h3>مجموعة {group.groupNumber}</h3>
                    <table>
                      <thead>
                        <tr>
                          <th>اسم participant</th>
                          <th>لعب</th>
                          <th>فاز</th>
                          <th>تعادل</th>
                          <th>خسر</th>
                          <th>Scored For</th>
                          <th>Scored Against</th>
                          <th>Diff</th>
                          <th>Points</th>
                          <th>Qualified</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.rows.map((row) => (
                          <tr key={row.registrationId}>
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
                              {row.suggestedQualified ? (
                                <span className="chip success">مؤهل مقترح</span>
                              ) : (
                                <span className="chip muted-chip">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
                {qualifierPreview.groups.map((group) => (
                  <div className="tournament-group-results" key={group.groupId + "-results"}>
                    <h4 className="tournament-admin-h3">
                      نتائج المجموعة {group.groupNumber} · التعديل المقترح
                    </h4>
                    <div className="tournament-result-editors">
                      {group.rows.map((row) => {
                        const form = matchResultForms[row.registrationId] || {};
                        return (
                          <div className="tournament-result-editor" key={row.registrationId + "-editor"}>
                            <span className="tournament-result-name">{row.name}</span>
                            <label>
                              <input
                                type="number"
                                className="tournament-result-score"
                                placeholder="A"
                                value={form.scoreA ?? ""}
                                onChange={(event) =>
                                  updateMatchResultForm(row.registrationId, { scoreA: event.target.value })
                                }
                              />
                            </label>
                            <label>
                              <input
                                type="number"
                                className="tournament-result-score"
                                placeholder="B"
                                value={form.scoreB ?? ""}
                                onChange={(event) =>
                                  updateMatchResultForm(row.registrationId, { scoreB: event.target.value })
                                }
                              />
                            </label>
                            <label>
                              <select
                                value={form.winnerRegistrationId ?? ""}
                                onChange={(event) =>
                                  updateMatchResultForm(row.registrationId, {
                                    winnerRegistrationId: event.target.value,
                                  })
                                }
                              >
                                <option value="">— حسم المباراة —</option>
                                {group.rows.map((candidate) => (
                                  <option key={candidate.registrationId} value={candidate.registrationId}>
                                    {candidate.name}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <input
                              type="text"
                              placeholder="ملاحظة"
                              value={form.note ?? ""}
                              onChange={(event) =>
                                updateMatchResultForm(row.registrationId, { note: event.target.value })
                              }
                            />
                            <button
                              type="button"
                              className="btn btn-primary"
                              onClick={() => submitMatchResult(row.registrationId)}
                            >
                              تسجيل نتيجة
                            </button>
                            {matchResultErrors[row.registrationId] && (
                              <small className="tournament-error">{matchResultErrors[row.registrationId]}</small>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="tournament-group-period-editors">
                      {group.rows.map((row) => {
                        const periods = matchPeriods[row.registrationId] || [];
                        return (
                          <div className="tournament-group-period-editor" key={row.registrationId + "-periods"}>
                            <span>{row.name} — أشواط</span>
                            <button
                              type="button"
                              onClick={() =>
                                setMatchPeriods((cur) => ({
                                  ...cur,
                                  [row.registrationId]: [
                                    ...(cur[row.registrationId] || []),
                                    { scoreA: "", scoreB: "" },
                                  ],
                                }))
                              }
                            >
                              إضافة دورة
                            </button>
                            <button type="button" onClick={() => submitMatchPeriods(row.registrationId)}>
                              تحديث الأشواط
                            </button>
                            <div className="tournament-group-period-list">
                              {periods.map((period, index) => (
                                <span key={index} className="tournament-period-row">
                                  <input
                                    type="number"
                                    placeholder="A"
                                    value={period.scoreA ?? ""}
                                    onChange={(event) =>
                                      setMatchPeriods((cur) => {
                                        const list = (cur[row.registrationId] || []).slice();
                                        list[index] = { ...list[index], scoreA: event.target.value };
                                        return { ...cur, [row.registrationId]: list };
                                      })
                                    }
                                  />
                                  <input
                                    type="number"
                                    placeholder="B"
                                    value={period.scoreB ?? ""}
                                    onChange={(event) =>
                                      setMatchPeriods((cur) => {
                                        const list = (cur[row.registrationId] || []).slice();
                                        list[index] = { ...list[index], scoreB: event.target.value };
                                        return { ...cur, [row.registrationId]: list };
                                      })
                                    }
                                  />
                                </span>
                              ))}
                            </div>
                            {matchPeriodErrors[row.registrationId] && (
                              <small className="tournament-error">
                                {matchPeriodErrors[row.registrationId]}
                              </small>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
                {qualifierPreview.atLarge.length > 0 && (
                  <div className="tournament-group-table">
                    <h3>المتأهلون من remaining (at-large)</h3>
                    <table>
                      <thead>
                        <tr>
                          <th>اسم participant</th>
                          <th>الGroup</th>
                          <th>Rank</th>
                          <th>Points</th>
                          <th>Qualified</th>
                        </tr>
                      </thead>
                      <tbody>
                        {qualifierPreview.atLarge.map((row) => (
                          <tr key={row.registrationId}>
                            <td>{row.name}</td>
                            <td>{row.sourceGroupNumber}</td>
                            <td>{row.rank}</td>
                            <td>{row.points}</td>
                            <td>
                              {row.points > 0 ? (
                                <span className="chip success">مؤهل</span>
                              ) : (
                                <span className="chip muted-chip">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ) : (
              <p className="tournament-admin-hint">
                لم يتم تحميل بيانات التأهل بعد. راجع المباريات المحسومة.
              </p>
            )}

            <div className="tournament-groups-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => openDialog("qualifiers")}
              >
                تأكيد المتأهلين
              </button>
              <span className="chip muted-chip">
                {qualifierPreview?.problems?.length > 0
                  ? `${qualifierPreview.problems.length} مشكلة>`
                  : "لا توجد مشكلات"}
              </span>
            </div>
          </section>
        )}

        </section>

        {tournament.format !== "Knockout" && (
          <section id="tournament-admin-fixtures" className="tournament-admin-section" data-tab="fixtures-results">
            <div className="section-heading">
              <div>
                <p className="eyebrow">Fixtures</p>
                <h2>المباريات مع الجدول</h2>
                <p>
                  مباريات المجموعات مع المواعيد والأراضي والوضع، والأشواط المسجلة.
                </p>
              </div>
            </div>

            {upcomingFixtures.length > 0 ? (
              <div className="tournament-fixtures-list">
                {upcomingFixtures.map((fixture) => (
                  <div key={fixture.id} className="tournament-fixtures-row">
                    <div>
                      <strong>يوم {fixture.matchday ?? "—"}</strong>
                      {fixture.groupName ? <span>{fixture.groupName}</span> : null}
                      <span>
                        {fixture.scheduledAt
                          ? formatDateTimeOffset(fixture.scheduledAt, language)
                          : "—"}
                      </span>
                      <span>{fixture.venue || "—"}</span>
                    </div>
                    <div>
                      <span>{fixture.participantAName}</span>
                      <span>{fixture.scoreA ?? "—"}</span>
                      <small>VS</small>
                      <span>{fixture.scoreB ?? "—"}</span>
                      <span>{fixture.participantBName}</span>
                    </div>
                    <div>
                      <span>{pick(matchStatusMeta[fixture.status]?.label) ?? fixture.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="tournament-admin-hint">
                لم تُنشأ مباريات بعد، أو جميع المباريات محسومة.
              </p>
            )}
          </section>
        )}

        {tournament.format === "Knockout" && (
          <section id="tournament-admin-knockout" className="tournament-admin-section" data-tab="fixtures-results">
            <div className="section-heading">
              <div>
                <p className="eyebrow">Fixtures</p>
                <h2>مباريات خروج المغلوب</h2>
                <p>
                  المباريات الإقصائية مع المواعيد والأراضي والوضع.
                </p>
              </div>
            </div>

            {upcomingFixtures.length > 0 ? (
              <div className="tournament-fixtures-list">
                {upcomingFixtures.map((fixture) => (
                  <div key={fixture.id} className="tournament-fixtures-row">
                    <div>
                      <strong>جولة {fixture.roundNumber}</strong>
                      <span>{fixture.venue || "—"}</span>
                    </div>
                    <div>
                      <span>{fixture.participantAName}</span>
                      <span>{fixture.scoreA ?? "—"}</span>
                      <small>VS</small>
                      <span>{fixture.scoreB ?? "—"}</span>
                      <span>{fixture.participantBName}</span>
                    </div>
                    <div>
                      <span>{pick(matchStatusMeta[fixture.status]?.label) ?? fixture.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="tournament-admin-hint">
                لا توجد مباريات إقصائية بعد، أو جميع المباريات محسومة.
              </p>
            )}
            {bracketData && (
              <div className="tournament-bracket-view" id="tournament-admin-bracket">
                <h3 className="tournament-admin-h3">المسار (Knockout)</h3>
                <div className="tournament-bracket-rounds">
                  {(bracketData.rounds ?? []).map((round, roundIndex) => (
                    <div className="tournament-bracket-round" key={round.roundName ?? roundIndex}>
                      <h4>{round.roundName ?? round.name ?? `جولة ${roundIndex + 1}`}</h4>
                      <div className="tournament-bracket-matches">
                        {(round.matches ?? []).map((match) => {
                          const matchId = match.matchId ?? match.id;
                          const form = matchResultForms[matchId] || {};
                          const participants = match.participants ?? [];
                          const matchScoreA = match.scoreA ?? form.scoreA ?? "";
                          const matchScoreB = match.scoreB ?? form.scoreB ?? "";
                          return (
                            <div className="tournament-bracket-match" key={matchId ?? `${roundIndex}-${match.slot ?? 0}`}>
                              <div className="tournament-bracket-match-info">
                                <span className="tournament-bracket-name">
                                  {participants[0]?.name ?? match.participantAName ?? ""}
                                </span>
                                <span className="tournament-bracket-score">{matchScoreA}</span>
                                <span> — </span>
                                <span className="tournament-bracket-score">{matchScoreB}</span>
                                <span className="tournament-bracket-name">
                                  {participants[1]?.name ?? match.participantBName ?? ""}
                                </span>
                                {match.status && <span className="chip">{match.status}</span>}
                              </div>
                              <label className="tournament-bracket-editor">
                                <input
                                  type="number"
                                  placeholder="A"
                                  value={form.scoreA ?? ""}
                                  onChange={(event) => updateMatchResultForm(matchId, { scoreA: event.target.value })}
                                />
                                <input
                                  type="number"
                                  placeholder="B"
                                  value={form.scoreB ?? ""}
                                  onChange={(event) => updateMatchResultForm(matchId, { scoreB: event.target.value })}
                                />
                                <select
                                  value={form.winnerRegistrationId ?? ""}
                                  onChange={(event) =>
                                    updateMatchResultForm(matchId, { winnerRegistrationId: event.target.value })
                                  }
                                >
                                  <option value="">— حسم المباراة —</option>
                                  {participants.map((participant) => (
                                    <option
                                      key={participant.registrationId ?? participant.name}
                                      value={participant.registrationId ?? ""}
                                    >
                                      {participant.name}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="text"
                                  placeholder="ملاحظة"
                                  value={form.note ?? ""}
                                  onChange={(event) => updateMatchResultForm(matchId, { note: event.target.value })}
                                />
                                <button
                                  type="button"
                                  className="btn btn-primary"
                                  onClick={() => submitMatchResult(matchId)}
                                >
                                  تسجيل نتيجة
                                </button>
                              </label>
                              {matchResultErrors[matchId] && (
                                <small className="tournament-error">{matchResultErrors[matchId]}</small>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {tournament.format === "RoundRobin" && tournament.stage === "Groups" && (
          <section id="tournament-admin-standings" className="tournament-admin-section" data-tab="fixtures-results">
            <div className="section-heading">
              <div>
                <p className="eyebrow">Final standings</p>
                <h2>الترتيب النهائي</h2>
                <p>
                  اعتماد الترتيب النهائي وإعلان البطل بعد قرار الكل المباريات محسومة.
                </p>
              </div>
            </div>
            {(leaderboardData?.entries ?? leaderboardData?.leaderboard ?? []).length > 0 && (
              <div className="tournament-leaderboard-table">
                <table>
                  <thead>
                    <tr>
                      <th>المركز</th>
                      <th>اسم participant</th>
                      <th>Points</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(leaderboardData?.entries ?? leaderboardData?.leaderboard ?? []).map((entry, index) => (
                      <tr key={entry.registrationId ?? entry.name ?? index}>
                        <td>{entry.placement ?? index + 1}</td>
                        <td>{entry.name}</td>
                        <td>{entry.points}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {tournament.status !== "Completed" && (
              <div className="tournament-standings-confirm">
                <textarea
                  className="registration-field"
                  placeholder="سبب التعديل (اختياري — يُسجل في التدقيق)"
                  value={standingsConfirmReason}
                  onChange={(event) => setStandingsConfirmReason(event.target.value)}
                  disabled={tournament.status === "Completed"}
                />
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={tournament.status === "Completed"}
                  onClick={submitFinalStandingsConfirm}
                >
                  اعتماد الترتيب النهائي
                </button>
              </div>
            )}
          </section>
        )}

        <section id="tournament-admin-feed" className="tournament-admin-section" data-tab="feed">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Feed</p>
              <h2>المجريات</h2>
              <p>نشر وتعديل الأخبار المؤقتة علنًا.</p>
            </div>
          </div>

          <div className="tournament-feed-composer">
            <select value={feedType} onChange={(event) => setFeedType(event.target.value)}>
              <option value="Note">ملاحظة</option>
              <option value="Announcement">إعلان</option>
              <option value="MatchStarted">بداية المباراة</option>
              <option value="PeriodResult">نتيجة الأشواط</option>
            </select>
            <textarea
              placeholder="النص (بالعربية)"
              value={feedText}
              onChange={(event) => setFeedText(event.target.value)}
              maxLength={1000}
            />
            <div className="tournament-feed-composer-meta">
              {["MatchStarted", "PeriodResult"].includes(feedType) && (
                <>
                  <input
                    type="text"
                    placeholder="معرّف المباراة"
                    value={feedMatchId}
                    onChange={(event) => setFeedMatchId(event.target.value)}
                  />
                  <input
                    type="number"
                    placeholder="رقم الدورة"
                    value={feedPeriodNumber}
                    min={1}
                    onChange={(event) => setFeedPeriodNumber(event.target.value)}
                  />
                  <input
                    type="number"
                    placeholder="نقطة أ"
                    value={feedScoreA}
                    onChange={(event) => setFeedScoreA(event.target.value)}
                  />
                  <input
                    type="number"
                    placeholder="نقطة ب"
                    value={feedScoreB}
                    onChange={(event) => setFeedScoreB(event.target.value)}
                  />
                </>
              )}
            </div>
            <button type="button" className="btn btn-primary" onClick={submitFeedPost}>
              نشر
            </button>
            {feedPostError && <small className="tournament-error">{feedPostError}</small>}
          </div>

          <div className="tournament-feed-entries">
            {(feedEntries ?? []).map((entry) => (
              <div key={entry.entryId ?? entry.id} className="tournament-feed-entry">
                <span className="tournament-feed-type">{entry.type}</span>
                <p>{entry.text}</p>
                {entry.matchId && <small>{entry.matchId}</small>}
                {!entry.isDeleted && (
                  <div className="tournament-feed-actions">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingFeedId(entry.entryId ?? entry.id);
                        setEditingFeedText(entry.text ?? "");
                      }}
                    >
                      تعديل
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFeedDeleteReason("");
                        setFeedEditError("");
                        setEditingFeedId(entry.entryId ?? entry.id);
                      }}
                    >
                      حذف
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {editingFeedId && (
            <div className="tournament-feed-edit">
              <textarea
                value={editingFeedText}
                onChange={(event) => setEditingFeedText(event.target.value)}
                maxLength={1000}
              />
              <button type="button" onClick={() => submitFeedEdit(editingFeedId)}>
                حفظ التعديل
              </button>
              <input
                type="text"
                placeholder="سبب الحذف (مطلوب)"
                value={feedDeleteReason}
                onChange={(event) => setFeedDeleteReason(event.target.value)}
              />
              <button type="button" className="btn btn-danger" onClick={() => submitFeedDelete(editingFeedId)}>
                حذف بشكل مؤقت
              </button>
              <button type="button" onClick={() => { setEditingFeedId(""); setEditingFeedText(""); }}>
                إلغاء
              </button>
              {feedEditError && <small className="tournament-error">{feedEditError}</small>}
            </div>
          )}
        </section>

        <section id="tournament-admin-audit" className="tournament-admin-section" data-tab="audit">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Audit</p>
              <h2>سجل التدقيق</h2>
            </div>
          </div>
          <div className="tournament-audit-table">
            {(auditEntries ?? []).map((entry, index) => (
              <div key={entry.auditId ?? index} className="tournament-audit-entry">
                <span className="chip">{entry.action ?? entry.actionName ?? ""}</span>
                <span>{entry.createdAt ? new Date(entry.createdAt).toLocaleString("ar-EG") : ""}</span>
                <span>{entry.actorName ?? entry.actor ?? ""}</span>
                <p>{entry.description ?? entry.detail ?? ""}</p>
              </div>
            ))}
          </div>
        </section>

        {(leaderboardData?.entries ?? leaderboardData?.leaderboard ?? []).some(
          (entry) => entry.placement === 1
        ) && (
          <section id="tournament-admin-champion" className="tournament-admin-section" data-tab="fixtures-results">
            <div className="section-heading">
              <div>
                <p className="eyebrow">Champion</p>
                <h2>البطل</h2>
              </div>
            </div>
            <div className="tournament-champion-banner">
              <strong>
                {(leaderboardData?.entries ?? leaderboardData?.leaderboard ?? []).find(
                  (entry) => entry.placement === 1
                )?.name ?? tournament?.championName ?? ""}
              </strong>
              <p>حصل على نقاط البطولة كبطل.</p>
            </div>
          </section>
        )}

        <section id="tournament-admin-points" className="tournament-admin-section" data-tab="points">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Points</p>
              <h2>النقاط</h2>
            </div>
          </div>

          <div className="tournament-points-ledger">
            <h3 className="tournament-admin-h3">السجل</h3>
            <table>
              <thead>
                <tr>
                  <th>المبلغ</th>
                  <th>participant</th>
                  <th>سبب</th>
                  <th>عكس</th>
                </tr>
              </thead>
              <tbody>
                {(pointsLedger ?? []).map((entry, index) => (
                  <tr key={entry.entryId ?? index}>
                    <td>{entry.amount ?? entry.points}</td>
                    <td>{entry.participantName ?? entry.registrationId ?? entry.teamId ?? ""}</td>
                    <td>{entry.note ?? entry.action ?? ""}</td>
                    <td>
                      {entry.isReversed ? (
                        <span className="chip muted-chip">معكوس</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setPointsReverseEntryId(entry.entryId ?? entry.id);
                            setPointsReverseReason("");
                            setPointsAdjustError("");
                          }}
                        >
                          عكس
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="tournament-points-adjust">
            <input
              type="text"
              placeholder="مستلم (ID تسجيل)"
              value={pointsAdjustForm.registrationId}
              onChange={(event) =>
                setPointsAdjustForm((cur) => ({ ...cur, registrationId: event.target.value }))
              }
            />
            <input
              type="text"
              placeholder="فريق (ID)"
              value={pointsAdjustForm.teamId}
              onChange={(event) => setPointsAdjustForm((cur) => ({ ...cur, teamId: event.target.value }))}
            />
            <input
              type="number"
              placeholder="المبلغ"
              value={pointsAdjustForm.amount}
              onChange={(event) => setPointsAdjustForm((cur) => ({ ...cur, amount: event.target.value }))}
            />
            <input
              type="text"
              placeholder="ملاحظة"
              value={pointsAdjustForm.note}
              onChange={(event) => setPointsAdjustForm((cur) => ({ ...cur, note: event.target.value }))}
            />
            <button type="button" className="btn btn-primary" onClick={submitPointsAdjust}>
              تعديل النقاط
            </button>
            {pointsAdjustError && <small className="tournament-error">{pointsAdjustError}</small>}
          </div>

          <div className="tournament-points-reverse">
            {pointsReverseEntryId && (
              <>
                <input
                  type="text"
                  placeholder="سبب العكس (مطلوب)"
                  value={pointsReverseReason}
                  onChange={(event) => setPointsReverseReason(event.target.value)}
                />
                <button type="button" onClick={submitPointsReverse}>
                  تأكيد العكس
                </button>
                <button type="button" onClick={() => setPointsReverseEntryId("")}>
                  إلغاء
                </button>
              </>
            )}
          </div>
        </section>

        {tournament.description && (
          <div className="tournament-admin-subsection" data-tab="overview">
            <h3>الوصف</h3>
            <p>{tournament.description}</p>
          </div>
        )}
        {tournament.rulesText && (
          <div className="tournament-admin-subsection" data-tab="overview">
            <h3>القواعد</h3>
            <p className="tournament-admin-preline">{tournament.rulesText}</p>
          </div>
        )}

        {tournament.format === "GroupsKnockout" && tournament.stage === "Groups" && (
          <section id="tournament-admin-qualifiers" className="tournament-admin-section" data-tab="qualifiers-knockout">
            <div className="section-heading">
              <div>
                <p className="eyebrow">Qualifiers</p>
                <h2>تأكيد المتأهلين</h2>
                <p>
                  مراجعة الاقتراح وتثبيت المتأهلين لدور خروج المغلوب، مع تسجيل أسباب التعديل.
                </p>
              </div>
            </div>

            {qualifierPreview ? (
              <div>
                <div className="tournament-qualifier-preview">
                  <h3>اقتراح التأهل من المجموعات</h3>
                  {qualifierPreview.suggestionDecisive ? (
                    <p>الاقتراح definitive - لا يمكن التعديل</p>
                  ) : (
                    <p>
                      {qualifierPreview.problems?.length > 0
                        ? `(${qualifierPreview.problems.length} مشكلة>`
                        : "لا توجد مشكلات"}
                    </p>
                  )}
                  <div>
                    {qualifierPreview.groups.map((group) => (
                      <div key={group.groupId} className="tournament-qualifier-group">
                        <h4>مجموعة {group.groupNumber}</h4>
                        <table>
                          <thead>
                            <tr>
                              <th>اسم participant</th>
                              <th>Rank</th>
                              <th>Points</th>
                              <th>Qualified</th>
                              <th>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {group.suggested.map((row) => (
                              <tr key={row.registrationId}>
                                <td>{row.name}</td>
                                <td>{row.rankInGroup}</td>
                                <td>{row.points}</td>
                                <td>
                                  {row.suggestedQualified ? (
                                    <span className="chip success">مؤهل</span>
                                  ) : (
                                    <span className="chip muted-chip">—</span>
                                  )}
                                </td>
                                <td>
                                  <button
                                    type="button"
                                    className="btn btn-light btn-sm"
                                    onClick={() =>
                                      openDialog(
                                        "confirm-qualifier-reason",
                                        row.registrationId
                                      )
                                    }
                                  >
                                    تعديل
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        <div>
                          {group.atLarge.length > 0 && (
                            <div>
                              <strong>at-large:</strong>
                              {group.atLarge.map((row) => (
                                <span key={row.registrationId} className="chip muted-chip">
                                  {row.name} (Group {row.sourceGroupNumber})
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="tournament-qualifier-at-large">
                  <h3>at-large qualifiers</h3>
                  {qualifierPreview.atLarge.length === 0 ? (
                    <p>لا يوجد متأهلو at-large</p>
                  ) : (
                    <table>
                      <thead>
                        <tr>
                          <th>اسم participant</th>
                          <th>Group</th>
                          <th>Rank</th>
                          <th>Points</th>
                          <th>Reason</th>
                        </tr>
                      </thead>
                      <tbody>
                        {qualifierPreview.atLarge.map((row) => (
                          <tr key={row.registrationId}>
                            <td>{row.name}</td>
                            <td>{row.sourceGroupNumber}</td>
                            <td>{row.rank}</td>
                            <td>{row.points}</td>
                            <td>
                              <input
                                type="text"
                                defaultValue={qualifierReasons[row.registrationId] || ""}
                                onChange={(e) =>
                                  setQualifierReasons({
                                    ...qualifierReasons,
                                    [row.registrationId]: e.target.value,
                                  })
                                }
                                className="tournament-qualifier-reason-input"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                <div className="tournament-qualifier-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => openDialog("confirm-qualifiers")}
                  >
                    تأكيد المتأهلين
                  </button>
                  <span className="chip muted-chip">
                    {qualifierPreview.problems?.length > 0
                      ? `${qualifierPreview.problems.length} مشكلة>`
                      : "لا توجد مشكلات"}
                  </span>
                </div>
              </div>
            ) : (
              <p className="tournament-admin-hint">
                لم يتم تحميل بيانات التأهل بعد. راجع المباريات المحسومة.
              </p>
            )}
          </section>
        )}

      <section
        id="tournament-admin-registrations"
        className="tournament-admin-section"
        data-tab="registrations-roster"
      >
        <div className="section-heading">
          <div>
            <p className="eyebrow">Registrations</p>
            <h2>مراجعة التسجيلات</h2>
            <p>راجع إثبات الدفع قبل التأكيد، واعتمد الاستثناءات بسبب موثق.</p>
          </div>
          <div className="tournament-detail-heading-chips">
            <span className="chip warning">{pendingPayments} دفع للمراجعة</span>
            <span className="chip success">{statusCounts.Approved} معتمد</span>
          </div>
        </div>

        <div className="tournament-registration-filters">
          <div className="tournament-admin-filter-tabs" role="group" aria-label="تصفية التسجيلات">
            {REGISTRATION_STATUS_FILTERS.map((filter) => {
              const meta =
                filter === "all" ? null : registrationStatusMeta[filter];
              return (
                <button
                  key={filter}
                  type="button"
                  className={`tournament-admin-filter ${
                    statusFilter === filter ? "is-active" : ""
                  }`}
                  aria-pressed={statusFilter === filter}
                  onClick={() => setStatusFilter(filter)}
                >
                  {filter === "all" ? "الكل" : pick(meta?.label)}
                  <span>{statusCounts[filter] ?? 0}</span>
                </button>
              );
            })}
          </div>
          <label className="tournament-registration-payment-filter">
            <span>حالة الدفع</span>
            <select
              value={paymentFilter}
              onChange={(event) => setPaymentFilter(event.target.value)}
            >
              <option value="all">الكل</option>
              {PAYMENT_STATUS_FILTERS.filter((item) => item !== "all").map(
                (filter) => (
                  <option key={filter} value={filter}>
                    {pick(paymentStatusMeta[filter]?.label) || filter}
                  </option>
                )
              )}
            </select>
          </label>
        </div>

        {visibleRegistrations.length === 0 ? (
          <div className="empty-state">
            <h2>لا توجد تسجيلات مطابقة</h2>
            <p>غيّر تصفية الحالة أو حالة الدفع.</p>
          </div>
        ) : (
          <div className="tournament-registration-list">
            {visibleRegistrations.map((registration) => {
              const proofUrl = resolveImageUrl(
                registration.paymentProofImageUrl
              );
              const canReviewPayment =
                !isTerminal &&
                registration.paymentStatus === "ProofUploaded";
              const canApprove =
                !isTerminal && registration.status === "Pending";
              const canWithdraw =
                !isTerminal && registration.status === "Approved";
              const canDisqualify =
                canWithdraw &&
                registration.participationStatus === "Active";
              const hasActions =
                canReviewPayment || canApprove || canWithdraw || canDisqualify;

              return (
                <article
                  className="tournament-registration-card"
                  key={registration.id}
                >
                  <div className="tournament-registration-card-head">
                    <div>
                      <div className="tournament-registration-chips">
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
                      <h3>
                        {registration.participantName}
                        {registration.teamName && (
                          <span> — {registration.teamName}</span>
                        )}
                      </h3>
                      <p>
                        {registration.participantUserEmail || "—"}
                        {registration.contactPhone
                          ? ` · ${registration.contactPhone}`
                          : ""}
                      </p>
                      <small>
                        سُجّل في{" "}
                        {formatDateTimeOffset(registration.createdAt, language)}
                      </small>
                    </div>

                    {proofUrl ? (
                      <a
                        className="tournament-proof-link"
                        href={proofUrl}
                        target="_blank"
                        rel="noreferrer"
                        title="فتح صورة إثبات الدفع"
                      >
                        <img src={proofUrl} alt="إثبات الدفع" />
                        <span>فتح الإثبات</span>
                      </a>
                    ) : (
                      <div className="tournament-proof-missing">
                        لا توجد صورة إثبات
                      </div>
                    )}
                  </div>

                  <dl className="tournament-registration-meta">
                    <div>
                      <dt>طريقة الدفع</dt>
                      <dd>{registration.paymentMethod || "—"}</dd>
                    </div>
                    <div>
                      <dt>رقم التحويل</dt>
                      <dd dir="ltr">{registration.transactionReference || "—"}</dd>
                    </div>
                    <div>
                      <dt>المبلغ المستحق</dt>
                      <dd>
                        {formatMoney(
                          registration.amountDue ?? tournament.entryFee,
                          registration.currency ?? tournament.currency,
                          language
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt>المبلغ المدفوع</dt>
                      <dd>
                        {registration.amountPaid == null
                          ? "—"
                          : formatMoney(
                              registration.amountPaid,
                              registration.currency ?? tournament.currency,
                              language
                            )}
                      </dd>
                    </div>
                    <div>
                      <dt>الموافقة على الظهور العام</dt>
                      <dd>
                        {registration.acknowledgedPublicProfile ? "نعم" : "لا"}
                      </dd>
                    </div>
                  </dl>

                  {registration.paymentNote && (
                    <p className="tournament-registration-note">
                      ملاحظة الدفع: {registration.paymentNote}
                    </p>
                  )}
                  {registration.reviewNote && (
                    <p className="tournament-registration-note is-danger">
                      ملاحظة المراجعة: {registration.reviewNote}
                    </p>
                  )}

                  {hasActions ? (
                    <div className="tournament-registration-actions">
                      {canReviewPayment && (
                        <>
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => openDialog("verify", registration)}
                          >
                            تأكيد الدفع
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger"
                            onClick={() => openDialog("reject", registration)}
                          >
                            رفض الدفع
                          </button>
                        </>
                      )}
                      {canApprove && (
                        <button
                          type="button"
                          className="btn btn-light"
                          onClick={() => openDialog("approve", registration)}
                        >
                          اعتماد بدون دفع
                        </button>
                      )}
                      {canWithdraw && (
                        <button
                          type="button"
                          className="btn btn-light"
                          onClick={() => openDialog("withdraw", registration)}
                        >
                          سحب المشارك
                        </button>
                      )}
                      {canDisqualify && (
                        <button
                          type="button"
                          className="btn btn-danger"
                          onClick={() => openDialog("disqualify", registration)}
                        >
                          استبعاد
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className="tournament-registration-no-actions">
                      لا توجد إجراءات متاحة لهذا التسجيل في حالته الحالية.
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section id="tournament-admin-roster" className="tournament-admin-section" data-tab="registrations-roster">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Roster</p>
            <h2>قائمة المشاركين</h2>
            <p>
              القفل يمنع التسجيلات والإلغاء الذاتي. الفتح يتطلب سببًا ومتاح قبل
              القرعة فقط.
            </p>
          </div>
          <span
            className={`chip ${
              tournament.rosterLockedAt ? "warning" : "muted-chip"
            }`}
          >
            {tournament.rosterLockedAt ? "مقفلة" : "مفتوحة"}
          </span>
        </div>

        <div className="tournament-roster-summary">
          <span>
            <strong>{tournament.usedCapacity ?? 0}</strong>
            مشارك في السعة
          </span>
          <span>
            <strong>{eligibleCount}</strong>
            معتمد ونشط
          </span>
          <span>
            <strong>{pendingRegistrations}</strong>
            قيد المراجعة
          </span>
          <span>
            <strong>
              {tournament.rosterLockedAt
                ? formatDateTimeOffset(tournament.rosterLockedAt, language)
                : "—"}
            </strong>
            وقت القفل
          </span>
        </div>

        <div className="tournament-roster-actions">
          {canLockRoster && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => openDialog("lock-roster")}
            >
              قفل القائمة
            </button>
          )}
          {canUnlockRoster && (
            <button
              type="button"
              className="btn btn-light"
              onClick={() => openDialog("unlock-roster")}
            >
              فتح القائمة
            </button>
          )}
          {canAddParticipant && (
            <button
              type="button"
              className="btn btn-light"
              onClick={() => openDialog("add-participant")}
            >
              إضافة مشارك يدويًا
            </button>
          )}
        </div>

        {!canAddParticipant &&
          tournament.participationType === "Individual" &&
          !isPreDraw && (
            <p className="tournament-admin-hint">
              الإضافة اليدوية مغلقة بعد إجراء القرعة.
            </p>
          )}
        {!canAddParticipant &&
          tournament.participationType === "Team" && (
            <p className="tournament-admin-hint">
              الإضافة اليدوية متاحة لبطولات الأفراد فقط؛ استخدم مراجعة تسجيلات
              الفرق.
            </p>
          )}
        {profilesError && (
          <p className="profile-error" role="alert">
            {profilesError}
          </p>
        )}
      </section>

      <section id="tournament-admin-draw" className="tournament-admin-section" data-tab="draw-groups">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Draw</p>
            <h2>القرعة</h2>
            <p>
              القرعة عشوائية بالكامل من الخادم. لا توجد أدوات ترتيب أو توزيع
              يدوي.
            </p>
          </div>
          <span className="chip">{pick(stageMeta.label)}</span>
        </div>

        <div className="tournament-draw-panel">
          <div className="tournament-draw-count">
            <strong>{eligibleCount}</strong>
            <span>مشارك مؤهل</span>
          </div>
          <div className="tournament-draw-copy">
            <p>
              الحد الأدنى المطلوب: <strong>{minParticipants}</strong> · حالة
              قائمة المشاركين:{" "}
              <strong>{tournament.rosterLockedAt ? "مقفلة" : "مفتوحة"}</strong>
            </p>
            {eligibleCount < minParticipants && !drawn && (
              <p className="tournament-admin-warning">
                عدد المؤهلين أقل من الحد الأدنى. سيشرح الخادم سبب الرفض عند
                الضغط على زر القرعة.
              </p>
            )}
            {status === "Draft" || status === "RegistrationOpen" ? (
              <p className="tournament-admin-hint">
                القرعة متاحة بعد إغلاق التسجيل فقط.
              </p>
            ) : null}
            {status === "Cancelled" && (
              <p className="tournament-admin-warning">
                البطولة ملغاة؛ لا يمكن إجراء القرعة.
              </p>
            )}
          </div>
          <div className="tournament-draw-actions">
            {drawn ? (
              <div className="tournament-draw-complete">
                <span className="chip success">تمت القرعة</span>
                <p>
                  المرحلة: {pick(stageMeta.label)}
                  {drawResult
                    ? ` · ${drawResult.participantCount} مشاركًا · ${drawResult.rounds?.length ?? 0} جولة`
                    : ""}
                </p>
              </div>
            ) : canDraw ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => openDialog("draw")}
              >
                إجراء القرعة ({eligibleCount})
              </button>
            ) : (
              <span className="chip muted-chip">
                القرعة غير متاحة في الحالة الحالية
              </span>
            )}
          </div>
        </div>

        {drawError && (
          <p className="profile-error tournament-draw-error" role="alert">
            {drawError}
          </p>
        )}
      </section>

      <TournamentConfirmDialog
        open={Boolean(dialog)}
        title={dialogConfig.title ?? ""}
        message={dialogConfig.message}
        confirmLabel={dialogConfig.confirmLabel}
        danger={dialogConfig.danger}
        busy={dialogBusy}
        error={dialogError}
        reason={dialogReason}
        onReasonChange={setDialogReason}
        reasonRequired={Boolean(dialogConfig.reasonRequired)}
        showReason={Boolean(dialogConfig.showReason)}
        reasonLabel={dialogConfig.reasonLabel}
        reasonPlaceholder={dialogConfig.reasonPlaceholder}
        acknowledgement={dialogConfig.acknowledgement}
        extra={
          <>
            {dialog?.type === "reopen" && (
              <label className="registration-field">
                <span>موعد إغلاق جديد (اختياري)</span>
                <input
                  type="datetime-local"
                  value={dialogNewDeadline}
                  onChange={(event) => setDialogNewDeadline(event.target.value)}
                  disabled={dialogBusy}
                />
              </label>
            )}
            {dialogConfig.extra}
          </>
        }
        onConfirm={handleDialogConfirm}
        onClose={closeDialog}
      />
    </div>
  );
}
