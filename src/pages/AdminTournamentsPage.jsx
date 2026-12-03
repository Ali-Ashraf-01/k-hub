import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Trophy, FileText, DoorOpen, Shuffle, Activity, CheckCircle2, XCircle } from "lucide-react";
import TournamentConfirmDialog from "../components/TournamentConfirmDialog.jsx";
import TournamentCreateWizard from "../components/TournamentCreateWizard.jsx";
import TournamentStatusChip from "../components/TournamentStatusChip.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";
import {
  cancelTournament,
  closeTournament,
  describeTournamentError,
  getAdminTournaments,
  publishTournament,
  reopenTournament,
} from "../services/tournamentService.js";
import {
  formatDateTimeOffset,
  formatMoney,
  participationTypeMeta,
  tournamentFormatMeta,
  tournamentStageMeta,
} from "../utils/tournamentDisplay.js";
import "./AdminManage.css";
import "./AdminExperience.css";
import "./AdminTournaments.css";

const STATUS_TABS = [
  "all",
  "Draft",
  "RegistrationOpen",
  "RegistrationClosed",
  "Ongoing",
  "Completed",
  "Cancelled",
];

const STATUS_LABELS = {
  all: "الكل",
  Draft: "مسودة",
  RegistrationOpen: "التسجيل مفتوح",
  RegistrationClosed: "التسجيل مغلق",
  Ongoing: "جارية",
  Completed: "مكتملة",
  Cancelled: "ملغاة",
};

function toIso(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export default function AdminTournamentsPage() {
  const { language, pick } = useLanguage();
  const [tournaments, setTournaments] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [successMessage, setSuccessMessage] = useState("");
  const [createdTournament, setCreatedTournament] = useState(null);
  const [isWizardOpen, setIsWizardOpen] = useState(false);

  const [confirmAction, setConfirmAction] = useState(null);
  const [reason, setReason] = useState("");
  const [newDeadline, setNewDeadline] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState("");

  const loadTournaments = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      setTournaments(await getAdminTournaments());
    } catch (requestError) {
      setError(describeTournamentError(requestError, "تعذر تحميل البطولات."));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTournaments();
  }, [loadTournaments]);

  const counts = useMemo(() => {
    const result = {
      total: tournaments.length,
      Draft: 0,
      RegistrationOpen: 0,
      RegistrationClosed: 0,
      Ongoing: 0,
      Completed: 0,
      Cancelled: 0,
    };
    tournaments.forEach((tournament) => {
      if (result[tournament.status] != null) {
        result[tournament.status] += 1;
      }
    });
    return result;
  }, [tournaments]);

  const visibleTournaments = useMemo(() => {
    const list =
      statusFilter === "all"
        ? tournaments
        : tournaments.filter((tournament) => tournament.status === statusFilter);
    return [...list].sort(
      (a, b) => new Date(b.createdAt ?? 0) - new Date(a.createdAt ?? 0)
    );
  }, [statusFilter, tournaments]);

  function openConfirm(type, tournament) {
    setConfirmAction({ type, tournament });
    setReason("");
    setNewDeadline("");
    setAcknowledged(false);
    setDialogError("");
  }

  function closeConfirm() {
    setConfirmAction(null);
    setReason("");
    setNewDeadline("");
    setAcknowledged(false);
    setDialogError("");
  }

  async function handleConfirm() {
    if (!confirmAction) return;
    const { type, tournament } = confirmAction;

    if (type === "cancel" && !reason.trim()) {
      setDialogError("سبب الإلغاء مطلوب.");
      return;
    }
    if (type === "reopen" && !acknowledged) {
      setDialogError("يجب تأكيد إعادة فتح التسجيل.");
      return;
    }
    if (type === "reopen" && newDeadline && new Date(newDeadline).getTime() <= Date.now()) {
      setDialogError("موعد إغلاق التسجيل الجديد يجب أن يكون في المستقبل.");
      return;
    }

    setDialogBusy(true);
    setDialogError("");
    try {
      let updated;
      if (type === "publish") {
        updated = await publishTournament(tournament.id);
      } else if (type === "close") {
        updated = await closeTournament(tournament.id);
      } else if (type === "reopen") {
        updated = await reopenTournament(tournament.id, toIso(newDeadline));
      } else {
        updated = await cancelTournament(tournament.id, reason.trim());
      }

      setTournaments((current) =>
        current.map((item) =>
          String(item.id) === String(updated.id) ? updated : item
        )
      );
      setCreatedTournament(null);
      setSuccessMessage(
        type === "publish"
          ? `تم نشر «${updated.title}» وفتح التسجيل.`
          : type === "close"
            ? `تم إغلاق التسجيل في «${updated.title}».`
            : type === "reopen"
              ? `تم إعادة فتح التسجيل في «${updated.title}».`
              : `تم إلغاء «${updated.title}» وإشعار المسجلين.`
      );
      closeConfirm();
    } catch (requestError) {
      setDialogError(
        describeTournamentError(requestError, "تعذر تنفيذ إجراء البطولة.")
      );
    } finally {
      setDialogBusy(false);
    }
  }

  function handleCreated(created, warning) {
    setIsWizardOpen(false);
    setCreatedTournament(created);
    setSuccessMessage(
      warning
        ? `تم إنشاء «${created.title}» كمسودة. ${warning}`
        : `تم إنشاء «${created.title}» كمسودة. راجعها ثم انشرها لفتح التسجيل.`
    );
    loadTournaments();
  }

  const confirmDetails = {
    publish: {
      title: "نشر البطولة",
      message:
        "ستظهر البطولة للجمهور ويُفتح التسجيل. تأكد من أن موعد إغلاق التسجيل في المستقبل.",
      confirmLabel: "نشر البطولة",
      danger: false,
    },
    close: {
      title: "إغلاق التسجيل",
      message:
        "لن تُقبل تسجيلات جديدة. تظل قائمة التسجيلات الحالية متاحة للمراجعة قبل القرعة.",
      confirmLabel: "إغلاق التسجيل",
      danger: false,
    },
    reopen: {
      title: "إعادة فتح التسجيل",
      message:
        "ستعود البطولة مفتوحة للتسجيلات الجديدة. متاح فقط قبل إجراء القرعة. يمكنك تحديد موعد إغلاق جديد أو ترك الموعد المخزن.",
      confirmLabel: "إعادة فتح التسجيل",
      danger: true,
    },
    cancel: {
      title: "إلغاء البطولة",
      message:
        "الإلغاء نهائي ولا يمكن التراجع عنه. سيُرسل إشعار إلغاء إلى كل المسجلين المعتمدين وقيد المراجعة. السبب يُحفظ في سجل التدقيق ولا يُرسل للاعبين.",
      confirmLabel: "إلغاء البطولة",
      danger: true,
    },
  };

  const activeConfirm = confirmAction ? confirmDetails[confirmAction.type] : null;

  return (
    <div
      className="page section admin-experience-page admin-tournaments-page"
      dir={language === "ar" ? "rtl" : "ltr"}
    >
      <section className="courts-hero admin-hero admin-tournaments-hero">
        <div>
          <p className="eyebrow">Tournaments console</p>
          <h1>إدارة البطولات</h1>
          <p>
            أنشئ البطولة كنظام واضح: مسودة ← فتح التسجيل ← مراجعة ← قرعة. كل إجراء خطر
            يحتاج تأكيدًا وسببًا حيث يفرضه الخادم.
          </p>
        </div>
        <span className="admin-badge-big" aria-hidden="true">
          K-HUB / TOURNAMENTS
        </span>
      </section>

      <section className="admin-stats-grid tournament-admin-stats">
  <article className="admin-stat-card">
    <span aria-hidden="true"><Trophy size={20} /></span>
    <strong>{counts.total}</strong>
    <p>كل البطولات</p>
  </article>
  <article className="admin-stat-card">
    <span aria-hidden="true"><FileText size={20} /></span>
    <strong>{counts.Draft}</strong>
    <p>مسودات</p>
  </article>
  <article className="admin-stat-card">
    <span aria-hidden="true"><DoorOpen size={20} /></span>
    <strong>{counts.RegistrationOpen}</strong>
    <p>التسجيل مفتوح</p>
  </article>
  <article className="admin-stat-card">
    <span aria-hidden="true"><Shuffle size={20} /></span>
    <strong>{counts.RegistrationClosed}</strong>
    <p>جاهزة للقرعة</p>
  </article>
  <article className="admin-stat-card">
    <span aria-hidden="true"><Activity size={20} /></span>
    <strong>{counts.Ongoing}</strong>
    <p>جارية</p>
  </article>
  <article className="admin-stat-card">
    <span aria-hidden="true"><CheckCircle2 size={20} /></span>
    <strong>{counts.Completed}</strong>
    <p>مكتملة</p>
  </article>
  <article className="admin-stat-card">
    <span aria-hidden="true"><XCircle size={20} /></span>
    <strong>{counts.Cancelled}</strong>
    <p>ملغاة</p>
  </article>
</section>

      <div className="tournament-admin-toolbar">
        <div className="tournament-admin-filter-tabs" role="group" aria-label="تصفية البطولات">
          {STATUS_TABS.map((status) => (
            <button
              key={status}
              type="button"
              className={`tournament-admin-filter ${
                statusFilter === status ? "is-active" : ""
              }`}
              aria-pressed={statusFilter === status}
              onClick={() => setStatusFilter(status)}
            >
              {STATUS_LABELS[status]}
              {status !== "all" && counts[status] > 0 && (
                <span>{counts[status]}</span>
              )}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setIsWizardOpen(true)}
        >
          + إنشاء بطولة
        </button>
      </div>

      {error && (
        <p className="profile-error" role="alert">
          {error}{" "}
          <button type="button" className="btn btn-light" onClick={loadTournaments}>
            إعادة المحاولة
          </button>
        </p>
      )}

      {successMessage && (
        <div className="profile-success tournament-admin-notice" role="status">
          <span>{successMessage}</span>
          {createdTournament && (
            <Link to={`/admin/tournaments/${createdTournament.id}`}>
              إدارة البطولة
            </Link>
          )}
        </div>
      )}

      {isLoading ? (
        <div className="empty-state">
          <h2>جارٍ تحميل البطولات…</h2>
        </div>
      ) : visibleTournaments.length === 0 ? (
        <div className="empty-state">
          <h2>لا توجد بطولات في هذا التصنيف</h2>
          <p>أنشئ مسودة جديدة أو غيّر التصفية.</p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setIsWizardOpen(true)}
          >
            إنشاء بطولة
          </button>
        </div>
      ) : (
        <div className="tournament-admin-list">
          {visibleTournaments.map((tournament) => {
            const isTerminal =
              tournament.status === "Completed" || tournament.status === "Cancelled";
            const canReopen =
              tournament.status === "RegistrationClosed" &&
              (tournament.stage ?? "None") === "None";
            const formatMeta =
              tournamentFormatMeta[tournament.format] ?? tournamentFormatMeta.Knockout;
            const stageMeta =
              tournamentStageMeta[tournament.stage] ?? tournamentStageMeta.None;
            const participationMeta =
              participationTypeMeta[tournament.participationType] ??
              participationTypeMeta.Individual;

            return (
              <article className="tournament-admin-card" key={tournament.id}>
                <div className="tournament-admin-card-main">
                  <div className="tournament-admin-card-badges">
                    <TournamentStatusChip status={tournament.status} />
                    <span className="chip">{pick(formatMeta.label)}</span>
                    <span className="chip muted-chip">
                      {tournament.stage && tournament.stage !== "None"
                        ? pick(stageMeta.label)
                        : pick(participationMeta.label)}
                    </span>
                    {tournament.rosterLockedAt && (
                      <span className="chip warning">قائمة المشاركين مقفلة</span>
                    )}
                  </div>

                  <h2>
                    <Link to={`/admin/tournaments/${tournament.id}`}>
                      {tournament.title}
                    </Link>
                  </h2>
                  <p className="tournament-admin-meta">
                    {tournament.sportType} · {pick(participationMeta.label)} ·{" "}
                    {formatMoney(tournament.entryFee, tournament.currency, language)}
                  </p>

                  <div className="tournament-admin-metrics">
                    <span>
                      <strong>
                        {tournament.usedCapacity ?? 0}
                        {tournament.maxParticipants != null
                          ? ` / ${tournament.maxParticipants}`
                          : " / ∞"}
                      </strong>
                      المشاركون
                    </span>
                    <span>
                      <strong>
                        {formatDateTimeOffset(
                          tournament.registrationDeadline,
                          language
                        ) || "—"}
                      </strong>
                      إغلاق التسجيل
                    </span>
                    <span>
                      <strong>
                        {formatDateTimeOffset(tournament.startsAt, language) || "—"}
                      </strong>
                      بداية البطولة
                    </span>
                  </div>
                </div>

                <div className="tournament-admin-card-actions">
                  <Link
                    className="btn btn-primary"
                    to={`/admin/tournaments/${tournament.id}`}
                  >
                    إدارة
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
                      className="btn btn-light"
                      onClick={() => openConfirm("publish", tournament)}
                    >
                      نشر
                    </button>
                  )}
                  {tournament.status === "RegistrationOpen" && (
                    <button
                      type="button"
                      className="btn btn-light"
                      onClick={() => openConfirm("close", tournament)}
                    >
                      إغلاق التسجيل
                    </button>
                  )}
                  {canReopen && (
                    <button
                      type="button"
                      className="btn btn-light"
                      onClick={() => openConfirm("reopen", tournament)}
                    >
                      إعادة فتح
                    </button>
                  )}
                  {!isTerminal && (
                    <button
                      type="button"
                      className="btn btn-danger"
                      onClick={() => openConfirm("cancel", tournament)}
                    >
                      إلغاء
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <TournamentCreateWizard
        open={isWizardOpen}
        onClose={() => setIsWizardOpen(false)}
        onCreated={handleCreated}
      />

      <TournamentConfirmDialog
        open={Boolean(confirmAction)}
        title={activeConfirm?.title ?? ""}
        message={activeConfirm?.message}
        confirmLabel={activeConfirm?.confirmLabel}
        danger={activeConfirm?.danger}
        busy={dialogBusy}
        error={dialogError}
        reason={reason}
        onReasonChange={setReason}
        reasonRequired={confirmAction?.type === "cancel"}
        reasonLabel="سبب الإلغاء"
        reasonPlaceholder="مثال: عدم اكتمال العدد المطلوب لبدء البطولة."
        extra={
          confirmAction?.type === "reopen" ? (
            <label className="registration-field">
              <span>موعد إغلاق جديد (اختياري)</span>
              <input
                type="datetime-local"
                value={newDeadline}
                onChange={(event) => setNewDeadline(event.target.value)}
                disabled={dialogBusy}
              />
            </label>
          ) : null
        }
        acknowledgement={
          confirmAction?.type === "reopen"
            ? {
                label:
                  "أفهم أن إعادة الفتح ستسمح بتسجيلات جديدة، وأنها متاحة قبل القرعة فقط.",
                checked: acknowledged,
                onChange: setAcknowledged,
              }
            : null
        }
        onConfirm={handleConfirm}
        onClose={closeConfirm}
      />
    </div>
  );
}
