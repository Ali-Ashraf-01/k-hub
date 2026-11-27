import { useLanguage } from "../context/LanguageContext.jsx";
import {
  tournamentFormatMeta,
  tournamentStageMeta,
} from "../utils/tournamentDisplay.js";

/**
 * Guided admin workflow rail. Steps are format-aware and driven by the
 * documented status/stage matrix; the optional `context` adds live match and
 * qualifier progress so the next action always points at the real next step.
 */
export function buildTournamentWorkflow(tournament, context = {}) {
  if (!tournament) {
    return { steps: [], nextAction: null };
  }

  const status = tournament.status ?? "Draft";
  const stage = tournament.stage ?? "None";
  const format = tournament.format ?? "Knockout";
  const drawn = stage !== "None" || ["Ongoing", "Completed"].includes(status);
  const completed = status === "Completed";
  const cancelled = status === "Cancelled";
  const {
    matchTotal = 0,
    matchDecided = 0,
    groupMatchTotal = 0,
    groupMatchDecided = 0,
    qualifierProblems = [],
    championName = "",
  } = context;
  const allMatchesDecided = matchTotal > 0 && matchDecided >= matchTotal;
  const allGroupMatchesDecided =
    groupMatchTotal > 0 && groupMatchDecided >= groupMatchTotal;
  const steps = [];

  function add(key, label, hint, state, actionKey) {
    steps.push({
      key,
      label,
      hint,
      state: cancelled && state !== "complete" ? "locked" : state,
      actionKey: actionKey ?? key,
    });
  }

  add(
    "setup",
    "الإعداد",
    "البيانات والرسوم",
    status === "Draft" ? "current" : "complete",
    "setup"
  );
  add(
    "registrations",
    "التسجيلات",
    "مراجعة الدفع والاعتماد",
    status === "Draft"
      ? "locked"
      : status === "RegistrationOpen"
        ? "current"
        : "complete",
    "registrations"
  );
  add(
    "roster",
    "قائمة المشاركين",
    tournament.rosterLockedAt ? "مقفلة" : "قفل وإضافة يدوية",
    status === "Draft"
      ? "locked"
      : drawn || tournament.rosterLockedAt
        ? "complete"
        : "current",
    "roster"
  );
  add(
    "draw",
    "القرعة",
    "تُجرى بعد إغلاق التسجيل",
    drawn ? "complete" : status === "RegistrationClosed" ? "current" : "locked",
    "draw"
  );

  if (format === "Knockout") {
    add(
      "knockout",
      "خروج المغلوب",
      matchTotal > 0
        ? `${matchDecided}/${matchTotal} مباراة محسومة`
        : "المباريات والنتائج",
      completed
        ? "complete"
        : stage === "Knockout" || status === "Ongoing"
          ? "current"
          : "locked",
      "knockout"
    );
    add(
      "champion",
      "البطل",
      completed ? championName || "تم التتويج" : "يُعلن بعد النهائي",
      completed ? "complete" : "locked",
      "champion"
    );
  } else if (format === "GroupsKnockout") {
    add(
      "groups",
      "المجموعات",
      groupMatchTotal > 0
        ? `${groupMatchDecided}/${groupMatchTotal} مباراة محسومة`
        : "جداول ونتائج المجموعات",
      completed || stage === "Knockout"
        ? "complete"
        : stage === "Groups"
          ? "current"
          : "locked",
      "groups"
    );
    add(
      "qualifiers",
      "المتأهلون",
      completed || stage === "Knockout"
        ? "تم تثبيت المتأهلين"
        : qualifierProblems.length > 0
          ? "توجد مشكلات تمنع التثبيت"
          : allGroupMatchesDecided
            ? "الاقتراح جاهز للتثبيت"
            : "أكمل مباريات المجموعات أولًا",
      completed || stage === "Knockout"
        ? "complete"
        : stage === "Groups"
          ? "current"
          : "locked",
      "qualifiers"
    );
    add(
      "knockout",
      "خروج المغلوب",
      matchTotal > 0
        ? `${matchDecided}/${matchTotal} مباراة محسومة`
        : "الأدوار الإقصائية",
      completed
        ? "complete"
        : stage === "Knockout"
          ? "current"
          : "locked",
      "knockout"
    );
    add(
      "champion",
      "البطل",
      completed ? championName || "تم التتويج" : "يُعلن بعد النهائي",
      completed ? "complete" : "locked",
      "champion"
    );
  } else {
    add(
      "groups",
      "الدوري",
      groupMatchTotal > 0
        ? `${groupMatchDecided}/${groupMatchTotal} مباراة محسومة`
        : "مباريات الدوري الواحد",
      completed ? "complete" : stage === "Groups" ? "current" : "locked",
      "groups"
    );
    add(
      "standings",
      "الترتيب النهائي",
      allGroupMatchesDecided ? "جاهز للاعتماد" : "ينتظر انتهاء كل المباريات",
      completed
        ? "complete"
        : stage === "Groups"
          ? allGroupMatchesDecided
            ? "current"
            : "locked"
          : "locked",
      "standings"
    );
    add(
      "champion",
      "البطل",
      completed ? championName || "تم التتويج" : "يُعلن بعد الاعتماد",
      completed ? "complete" : "locked",
      "champion"
    );
  }

  add(
    "points",
    "النقاط",
    drawn ? "السجل والإعدادات المقفلة" : "الإعداد قبل القرعة",
    "tool",
    "points"
  );
  add("feed", "المجريات", "نشر وتعديل الأخبار", "tool", "feed");
  add("audit", "سجل التدقيق", "كل الإجراءات الإدارية", "tool", "audit");

  let nextAction = null;
  if (cancelled) {
    nextAction = {
      key: "audit",
      title: "البطولة ملغاة",
      description:
        "لا توجد إجراءات تشغيلية متاحة؛ يمكنك مراجعة سجل التدقيق فقط.",
      cta: "فتح سجل التدقيق",
    };
  } else if (completed) {
    nextAction = {
      key: "champion",
      title: "البطولة مكتملة",
      description: championName
        ? `تم اعتماد النتائج وإعلان البطل: ${championName}.`
        : "اعتمدت النتائج والترتيب النهائي وأُعلن البطل.",
      cta: "عرض لوحة البطل",
    };
  } else if (status === "Draft") {
    nextAction = {
      key: "publish",
      title: "انشر البطولة لفتح التسجيل",
      description:
        "راجع البيانات والرسوم، ثم انشر المسودة. يجب أن يكون موعد إغلاق التسجيل في المستقبل.",
      cta: "نشر البطولة",
    };
  } else if (status === "RegistrationOpen") {
    nextAction = {
      key: "registrations",
      title: "راجع طلبات التسجيل",
      description:
        "ثبّت إثباتات الدفع واعتمد المشاركين. أغلق التسجيل عندما تنتهي المراجعة ثم أجرِ القرعة.",
      cta: "فتح قائمة التسجيلات",
    };
  } else if (status === "RegistrationClosed" && !drawn) {
    nextAction = {
      key: "draw",
      title: "أجرِ القرعة",
      description:
        "القرعة عشوائية بالكامل من الخادم. تحقق من عدد المشاركين المؤهلين قبل التنفيذ.",
      cta: "الانتقال إلى القرعة",
    };
  } else if (status === "Ongoing") {
    if (format === "Knockout") {
      nextAction = {
        key: "knockout",
        title: allMatchesDecided
          ? "راجع النهائي واكتمال البطولة"
          : "أدخل نتائج خروج المغلوب",
        description: matchTotal
          ? `${matchDecided} من ${matchTotal} مباراة محسومة. عدّل المواعيد والأشواط من بطاقات المباريات.`
          : "لم تُنشأ مباريات خروج المغلوب بعد؛ راجع القرعة.",
        cta: "فتح بطاقات المباريات",
      };
    } else if (format === "GroupsKnockout") {
      if (stage === "Knockout") {
        nextAction = {
          key: "knockout",
          title: allMatchesDecided
            ? "راجع النهائي واكتمال البطولة"
            : "أدخل نتائج خروج المغلوب",
          description: matchTotal
            ? `${matchDecided} من ${matchTotal} مباراة محسومة في الأدوار الإقصائية.`
            : "راجع بطاقات الأدوار الإقصائية.",
          cta: "فتح خروج المغلوب",
        };
      } else if (allGroupMatchesDecided) {
        nextAction = {
          key: "qualifiers",
          title:
            qualifierProblems.length > 0
              ? "راجع مشكلات التأهل قبل التثبيت"
              : "ثبّت المتأهلين إلى خروج المغلوب",
          description:
            qualifierProblems.length > 0
              ? qualifierProblems[0]
              : "اكتملت مباريات المجموعات. راجع الاقتراح، وثبّت القائمة أو عدّلها مع تسجيل أسباب التغيير.",
          cta: "مراجعة المتأهلين",
        };
      } else {
        nextAction = {
          key: "groups",
          title: "أدخل نتائج مباريات المجموعات",
          description: groupMatchTotal
            ? `${groupMatchDecided} من ${groupMatchTotal} مباراة محسومة. التعادل مسموح في مباريات المجموعات.`
            : "لم تُنشأ مباريات المجموعات بعد؛ راجع القرعة.",
          cta: "فتح المجموعات والمباريات",
        };
      }
    } else {
      nextAction = {
        key: allGroupMatchesDecided ? "standings" : "groups",
        title: allGroupMatchesDecided
          ? "اعتمد الترتيب النهائي والبطل"
          : "أدخل نتائج مباريات الدوري",
        description: allGroupMatchesDecided
          ? "كل المباريات محسومة. راجع الترتيب ثم اعتمد النهائي (المباريات الملغاة لا تمنع الاعتماد)."
          : groupMatchTotal
            ? `${groupMatchDecided} من ${groupMatchTotal} مباراة محسومة في الدوري.`
            : "لم تُنشأ مباريات الدوري بعد؛ راجع القرعة.",
        cta: allGroupMatchesDecided ? "فتح الترتيب النهائي" : "فتح مباريات الدوري",
      };
    }
  }

  return { steps, nextAction };
}

export default function AdminWorkflowRail({
  tournament,
  context,
  onAction,
  onStepSelect,
}) {
  const { pick } = useLanguage();
  const { steps, nextAction } = buildTournamentWorkflow(tournament, context);

  if (!tournament) {
    return null;
  }

  const formatMeta = tournamentFormatMeta[tournament.format] ?? tournamentFormatMeta.Knockout;
  const stageMeta = tournamentStageMeta[tournament.stage] ?? tournamentStageMeta.None;

  return (
    <section className="tournament-workflow" aria-label="مسار إدارة البطولة">
      <div className="tournament-workflow-head">
        <div>
          <p className="eyebrow">Guided workflow</p>
          <h2>مسار البطولة</h2>
          <p>
            {pick(formatMeta.label)} · المرحلة الحالية: {pick(stageMeta.label)}
          </p>
        </div>
        <div className="tournament-workflow-head-chips">
          <span className="chip">{pick(formatMeta.label)}</span>
          <span className="chip warning">{pick(stageMeta.label)}</span>
        </div>
      </div>

      <ol className="tournament-workflow-rail">
        {steps.map((step, index) => {
          const canOpen = Boolean(onStepSelect);
          return (
            <li
              key={step.key}
              className={`tournament-workflow-step is-${step.state}`}
              aria-current={step.state === "current" ? "step" : undefined}
            >
              <button
                type="button"
                onClick={() => onStepSelect?.(step.actionKey)}
                disabled={!canOpen}
              >
                <span className="tournament-workflow-index" aria-hidden="true">
                  {step.state === "complete"
                    ? "✓"
                    : step.state === "locked"
                      ? "🔒"
                      : step.state === "tool"
                        ? "⚙"
                        : String(index + 1).padStart(2, "0")}
                </span>
                <span className="tournament-workflow-copy">
                  <strong>{step.label}</strong>
                  <small>{step.hint}</small>
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      {nextAction && (
        <div className="tournament-next-action">
          <div>
            <p className="eyebrow">Next action</p>
            <h3>{nextAction.title}</h3>
            <p>{nextAction.description}</p>
          </div>
          {nextAction.cta && nextAction.key && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onAction?.(nextAction.key)}
            >
              {nextAction.cta}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
