import { useEffect, useState } from "react";

import {
  createTournament,
  describeTournamentError,
  updatePointsConfig,
} from "../services/tournamentService.js";
import {
  formatDateTimeOffset,
  formatMoney,
  tournamentFormatMeta,
} from "../utils/tournamentDisplay.js";

const FORMAT_OPTIONS = [
  {
    value: "Knockout",
    title: "خروج المغلوب",
    description: "قرعة إقصائية مباشرة حتى النهائي مع مباراة مركز ثالث اختيارية.",
  },
  {
    value: "GroupsKnockout",
    title: "مجموعات + خروج المغلوب",
    description: "توزيع متوازن على مجموعات، دوري داخل كل مجموعة، ثم تأهل للأدوار الإقصائية.",
  },
  {
    value: "RoundRobin",
    title: "دوري من دور واحد",
    description: "مجموعة واحدة يلعب فيها الجميع ضد الجميع، ثم اعتماد الترتيب النهائي.",
  },
];

const TIE_BREAKER_OPTIONS = [
  { value: "HeadToHead", label: "المواجهة المباشرة" },
  { value: "ScoreDifference", label: "فارق النقاط" },
  { value: "ScoredFor", label: "النقاط المسجلة" },
  { value: "NumberOfWins", label: "عدد الانتصارات" },
  { value: "AlphabeticalOrder", label: "الترتيب الأبجدي" },
];

function localInputValue(date) {
  const shifted = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return shifted.toISOString().slice(0, 16);
}

function createInitialForm() {
  const now = new Date();
  const opens = new Date(now.getTime() + 60 * 60 * 1000);
  const deadline = new Date(now.getTime() + 7 * 86400000);
  const starts = new Date(now.getTime() + 8 * 86400000);

  return {
    title: "",
    description: "",
    sportType: "Padel",
    slug: "",
    rulesText: "",
    format: "Knockout",
    participationType: "Individual",
    minParticipants: "4",
    maxParticipants: "16",
    minTeamSize: "1",
    maxTeamSize: "4",
    entryFee: "100",
    currency: "EGP",
    registrationOpensAt: localInputValue(opens),
    registrationDeadline: localInputValue(deadline),
    startsAt: localInputValue(starts),
    thirdPlaceMatchEnabled: true,
    groupCount: "2",
    qualifiersPerGroup: "2",
    bestOfRemainingCount: "",
    pointsPerGroupWin: "3",
    pointsPerGroupDraw: "1",
    pointsPerGroupLoss: "",
    pointsForChampion: "100",
    pointsForRunnerUp: "60",
    pointsForThird: "40",
    pointsForFourth: "20",
    pointsPerMatchWin: "0",
    distributionMode: "TeamOnly",
    memberPointsSharePercent: "50",
    tieBreakPolicy: "AdminMustDecide",
    tieBreakers: TIE_BREAKER_OPTIONS.map((option) => option.value),
    forfeitPolicy: "CancelUnplayed",
    forfeitWinnerScore: "",
    forfeitLoserScore: "",
  };
}

function numberOrNull(value) {
  if (value === "" || value == null) {
    return null;
  }
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function integerOrNull(value) {
  const numeric = numberOrNull(value);
  return numeric == null ? null : Math.trunc(numeric);
}

function toIso(value) {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function sanitizeSlug(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^a-z0-9-]+/g, "")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export default function TournamentCreateWizard({ open, onClose, onCreated }) {
  const [form, setForm] = useState(createInitialForm);
  const [step, setStep] = useState(1);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(createInitialForm());
      setStep(1);
      setError("");
      setIsSubmitting(false);
    }
  }, [open]);

  if (!open) {
    return null;
  }

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setError("");
  }

  function toggleTieBreaker(value) {
    setForm((current) => {
      const selected = new Set(current.tieBreakers);
      if (selected.has(value)) {
        selected.delete(value);
      } else {
        selected.add(value);
      }
      return {
        ...current,
        tieBreakers: TIE_BREAKER_OPTIONS.filter((option) =>
          selected.has(option.value)
        ).map((option) => option.value),
      };
    });
    setError("");
  }

  function validateStep(stepNumber) {
    const title = form.title.trim();
    const sportType = form.sportType.trim();
    const currency = form.currency.trim();
    const minParticipants = integerOrNull(form.minParticipants);
    const maxParticipants = integerOrNull(form.maxParticipants);
    const minTeamSize = integerOrNull(form.minTeamSize);
    const maxTeamSize = integerOrNull(form.maxTeamSize);
    const fee = numberOrNull(form.entryFee);

    if (stepNumber === 1) {
      if (title.length < 2) return "عنوان البطولة مطلوب (حرفان على الأقل).";
      if (!sportType) return "نوع الرياضة مطلوب.";
    }

    if (stepNumber === 2) {
      if (!FORMAT_OPTIONS.some((option) => option.value === form.format)) {
        return "اختر نظام البطولة.";
      }
      if (minParticipants == null || minParticipants < 2) {
        return "الحد الأدنى للمشاركين يجب أن يكون 2 على الأقل.";
      }
      if (maxParticipants != null && maxParticipants < minParticipants) {
        return "الحد الأقصى للمشاركين يجب ألا يقل عن الحد الأدنى.";
      }
      if (form.participationType === "Team") {
        if (minTeamSize == null || minTeamSize < 1) {
          return "الحد الأدنى لأعضاء الفريق يجب أن يكون 1 على الأقل.";
        }
        if (maxTeamSize == null || maxTeamSize > 50 || maxTeamSize < minTeamSize) {
          return "الحد الأقصى لأعضاء الفريق يجب أن يكون بين الحد الأدنى و50.";
        }
      }
    }

    if (stepNumber === 3) {
      if (fee == null || fee <= 0) {
        return "قيمة الاشتراك يجب أن تكون أكبر من صفر.";
      }
      if (!currency || currency.length > 10) {
        return "العملة مطلوبة (10 أحرف كحد أقصى).";
      }
      if (!form.registrationOpensAt || !form.registrationDeadline || !form.startsAt) {
        return "مواعيد فتح التسجيل وإغلاقه وبدء البطولة مطلوبة.";
      }
      const opens = new Date(form.registrationOpensAt);
      const deadline = new Date(form.registrationDeadline);
      const starts = new Date(form.startsAt);
      if ([opens, deadline, starts].some((date) => Number.isNaN(date.getTime()))) {
        return "تحقق من صحة صيغة المواعيد.";
      }
      if (opens >= deadline) {
        return "موعد إغلاق التسجيل يجب أن يكون بعد موعد فتحه.";
      }
      if (starts < deadline) {
        return "تاريخ بدء البطولة لا يمكن أن يسبق موعد إغلاق التسجيل.";
      }
    }

    if (stepNumber === 4) {
      if (form.format === "GroupsKnockout") {
        const groupCount = integerOrNull(form.groupCount);
        const qualifiers = integerOrNull(form.qualifiersPerGroup);
        const atLarge = integerOrNull(form.bestOfRemainingCount) ?? 0;
        if (groupCount == null || groupCount < 2) {
          return "عدد المجموعات يجب أن يكون 2 على الأقل.";
        }
        if (qualifiers == null || qualifiers < 1 || qualifiers > 8) {
          return "عدد المتأهلين من كل مجموعة يجب أن يكون بين 1 و8.";
        }
        if (atLarge < 0) {
          return "عدد المتأهلين بأفضلية عامة لا يمكن أن يكون سالبًا.";
        }
        if (groupCount * qualifiers + atLarge < 2) {
          return "إعدادات المجموعات يجب أن تنتج مشاركين اثنين على الأقل في الأدوار الإقصائية.";
        }
      }

      if (form.forfeitPolicy === "ScoreAsLoss") {
        const winnerScore = numberOrNull(form.forfeitWinnerScore);
        const loserScore = numberOrNull(form.forfeitLoserScore);
        if ((winnerScore == null) !== (loserScore == null)) {
          return "أدخل نتيجتي الانصراف معًا أو اتركهما فارغتين لاستخدام الافتراضي.";
        }
        if (
          winnerScore != null &&
          loserScore != null &&
          (winnerScore < loserScore || loserScore < 0)
        ) {
          return "نتيجة الانصراف غير صالحة: يجب أن تكون نتيجة الفائز أكبر أو مساوية وبدون قيم سالبة.";
        }
      }

      const nonNegativeFields = [
        "pointsPerGroupWin",
        "pointsPerGroupDraw",
        "pointsPerGroupLoss",
        "pointsForChampion",
        "pointsForRunnerUp",
        "pointsForThird",
        "pointsForFourth",
        "pointsPerMatchWin",
      ];
      if (nonNegativeFields.some((field) => (numberOrNull(form[field]) ?? 0) < 0)) {
        return "قيم النقاط لا يمكن أن تكون سالبة.";
      }

      const memberShare = integerOrNull(form.memberPointsSharePercent);
      if (
        form.participationType === "Team" &&
        form.distributionMode === "TeamAndMembers" &&
        (memberShare == null || memberShare < 0 || memberShare > 100)
      ) {
        return "نسبة توزيع النقاط على الأعضاء يجب أن تكون بين 0 و100.";
      }
    }

    return "";
  }

  function goNext() {
    const validationError = validateStep(step);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError("");
    setStep((current) => Math.min(4, current + 1));
  }

  function goBack() {
    setError("");
    setStep((current) => Math.max(1, current - 1));
  }

  function buildCreateBody() {
    const minParticipants = integerOrNull(form.minParticipants) ?? 2;
    const isTeam = form.participationType === "Team";
    const isGroupFormat = form.format !== "Knockout";

    const body = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      sportType: form.sportType.trim(),
      format: form.format,
      participationType: form.participationType,
      minTeamSize: isTeam ? integerOrNull(form.minTeamSize) : null,
      maxTeamSize: isTeam ? integerOrNull(form.maxTeamSize) : null,
      maxParticipants: integerOrNull(form.maxParticipants),
      minParticipants,
      entryFee: Number(form.entryFee),
      currency: form.currency.trim(),
      registrationOpensAt: toIso(form.registrationOpensAt),
      registrationDeadline: toIso(form.registrationDeadline),
      startsAt: toIso(form.startsAt),
      thirdPlaceMatchEnabled:
        form.format === "RoundRobin" ? false : Boolean(form.thirdPlaceMatchEnabled),
      rulesText: form.rulesText.trim() || null,
      slug: sanitizeSlug(form.slug) || null,
    };

    if (form.format === "GroupsKnockout") {
      body.groupCount = integerOrNull(form.groupCount);
      body.qualifiersPerGroup = integerOrNull(form.qualifiersPerGroup);
      body.bestOfRemainingCount = integerOrNull(form.bestOfRemainingCount) ?? 0;
    }

    if (isGroupFormat) {
      const groupWin = integerOrNull(form.pointsPerGroupWin);
      const groupDraw = integerOrNull(form.pointsPerGroupDraw);
      const groupLoss = integerOrNull(form.pointsPerGroupLoss);
      if (groupWin != null) body.pointsPerGroupWin = groupWin;
      if (groupDraw != null) body.pointsPerGroupDraw = groupDraw;
      if (groupLoss != null) body.pointsPerGroupLoss = groupLoss;
      if (form.tieBreakers.length > 0) body.tieBreakers = form.tieBreakers;
      body.forfeitPolicy = form.forfeitPolicy;
      if (form.forfeitPolicy === "ScoreAsLoss") {
        const winnerScore = numberOrNull(form.forfeitWinnerScore);
        const loserScore = numberOrNull(form.forfeitLoserScore);
        if (winnerScore != null) body.forfeitWinnerScore = winnerScore;
        if (loserScore != null) body.forfeitLoserScore = loserScore;
      }
    }

    return body;
  }

  function buildPointsBody() {
    const body = {};
    const isGroupFormat = form.format !== "Knockout";

    if (isGroupFormat) {
      const groupWin = integerOrNull(form.pointsPerGroupWin);
      const groupDraw = integerOrNull(form.pointsPerGroupDraw);
      const groupLoss = integerOrNull(form.pointsPerGroupLoss);
      if (groupWin != null) body.pointsPerGroupWin = groupWin;
      if (groupDraw != null) body.pointsPerGroupDraw = groupDraw;
      if (groupLoss != null) body.pointsPerGroupLoss = groupLoss;
    }

    const placementFields = [
      ["pointsForChampion", "pointsForChampion"],
      ["pointsForRunnerUp", "pointsForRunnerUp"],
      ["pointsForThird", "pointsForThird"],
      ["pointsForFourth", "pointsForFourth"],
      ["pointsPerMatchWin", "pointsPerMatchWin"],
    ];
    for (const [formField, bodyField] of placementFields) {
      const value = integerOrNull(form[formField]);
      if (value != null) {
        body[bodyField] = value;
      }
    }

    body.tieBreakPolicy = form.tieBreakPolicy;

    if (form.participationType === "Team") {
      body.distributionMode = form.distributionMode;
      if (form.distributionMode === "TeamAndMembers") {
        body.memberPointsSharePercent =
          integerOrNull(form.memberPointsSharePercent) ?? 0;
      }
    }

    return body;
  }

  async function submit() {
    const validationError = validateStep(4);
    if (validationError) {
      setError(validationError);
      return;
    }

    setIsSubmitting(true);
    setError("");
    try {
      const created = await createTournament(buildCreateBody());
      const pointsBody = buildPointsBody();
      let warning = "";
      if (Object.keys(pointsBody).length > 0) {
        try {
          await updatePointsConfig(created.id, pointsBody);
        } catch (pointsError) {
          warning = `أُنشئت المسودة، لكن تعذر حفظ إعدادات النقاط: ${describeTournamentError(
            pointsError,
            "تعذر حفظ إعدادات النقاط."
          )}`;
        }
      }
      onCreated?.(created, warning);
    } catch (requestError) {
      setError(describeTournamentError(requestError, "تعذر إنشاء البطولة."));
    } finally {
      setIsSubmitting(false);
    }
  }

  const isGroupFormat = form.format !== "Knockout";
  const isTeam = form.participationType === "Team";
  const feePreview = formatMoney(
    Number(form.entryFee) || 0,
    form.currency.trim() || "EGP",
    "ar"
  );

  return (
    <div className="manage-modal-backdrop" role="presentation">
      <div
        className="manage-modal tournament-wizard"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tournament-wizard-title"
      >
        <div className="tournament-wizard-head">
          <div>
            <p className="eyebrow">Create tournament</p>
            <h2 id="tournament-wizard-title">إنشاء بطولة جديدة</h2>
            <p>تُحفظ البطولة كمسودة حتى تنشرها من الكتالوج.</p>
          </div>
          <button
            type="button"
            className="btn btn-light"
            onClick={onClose}
            disabled={isSubmitting}
          >
            إغلاق
          </button>
        </div>

        <ol className="tournament-wizard-progress" aria-label="خطوات الإنشاء">
          {["الأساسيات", "النظام والمشاركة", "المواعيد والرسوم", "الإعدادات والمراجعة"].map(
            (label, index) => {
              const number = index + 1;
              return (
                <li
                  key={label}
                  className={
                    number === step
                      ? "is-current"
                      : number < step
                        ? "is-complete"
                        : ""
                  }
                  aria-current={number === step ? "step" : undefined}
                >
                  <span>{number < step ? "✓" : number}</span>
                  <strong>{label}</strong>
                </li>
              );
            }
          )}
        </ol>

        <div className="tournament-wizard-body">
          {step === 1 && (
            <section className="tournament-wizard-section">
              <h3>بيانات البطولة</h3>
              <div className="manage-form-grid">
                <label className="manage-span-2">
                  عنوان البطولة *
                  <input
                    value={form.title}
                    onChange={(event) => update("title", event.target.value)}
                    placeholder="مثال: بطولة الخريف للبادل"
                    maxLength={150}
                  />
                </label>
                <label>
                  نوع الرياضة *
                  <input
                    value={form.sportType}
                    onChange={(event) => update("sportType", event.target.value)}
                    placeholder="Padel"
                  />
                </label>
                <label>
                  الرابط المختصر (اختياري)
                  <input
                    value={form.slug}
                    onChange={(event) => update("slug", sanitizeSlug(event.target.value))}
                    placeholder="autumn-padel-cup"
                    dir="ltr"
                    maxLength={200}
                  />
                </label>
                <label className="manage-span-2">
                  الوصف
                  <textarea
                    value={form.description}
                    onChange={(event) => update("description", event.target.value)}
                    rows={3}
                    placeholder="وصف مختصر يظهر في صفحة البطولة."
                  />
                </label>
                <label className="manage-span-2">
                  القواعد
                  <textarea
                    value={form.rulesText}
                    onChange={(event) => update("rulesText", event.target.value)}
                    rows={4}
                    placeholder="نظام المباريات، عدد الأشواط، شروط المشاركة…"
                  />
                </label>
              </div>
            </section>
          )}

          {step === 2 && (
            <section className="tournament-wizard-section">
              <h3>نظام البطولة والمشاركة</h3>
              <div className="tournament-format-grid" role="radiogroup" aria-label="نظام البطولة">
                {FORMAT_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={form.format === option.value}
                    className={`tournament-format-card ${
                      form.format === option.value ? "is-selected" : ""
                    }`}
                    onClick={() => update("format", option.value)}
                  >
                    <strong>{option.title}</strong>
                    <small>{option.description}</small>
                  </button>
                ))}
              </div>

              <div className="tournament-choice-grid" role="radiogroup" aria-label="نوع المشاركة">
                {[
                  { value: "Individual", label: "أفراد", hint: "تسجيل لاعب واحد لكل حساب." },
                  { value: "Team", label: "فرق", hint: "قائد الفريق يسجل الأعضاء والدفع." },
                ].map((option) => (
                  <label
                    key={option.value}
                    className={`tournament-choice ${
                      form.participationType === option.value ? "is-selected" : ""
                    }`}
                  >
                    <input
                      type="radio"
                      name="participationType"
                      value={option.value}
                      checked={form.participationType === option.value}
                      onChange={() => update("participationType", option.value)}
                    />
                    <span>
                      <strong>{option.label}</strong>
                      <small>{option.hint}</small>
                    </span>
                  </label>
                ))}
              </div>

              <div className="manage-form-grid">
                <label>
                  الحد الأدنى للمشاركين *
                  <input
                    type="number"
                    min="2"
                    step="1"
                    value={form.minParticipants}
                    onChange={(event) => update("minParticipants", event.target.value)}
                  />
                </label>
                <label>
                  الحد الأقصى للمشاركين
                  <input
                    type="number"
                    min="2"
                    step="1"
                    value={form.maxParticipants}
                    onChange={(event) => update("maxParticipants", event.target.value)}
                    placeholder="اتركه فارغًا لسعة غير محدودة"
                  />
                </label>
                {isTeam && (
                  <>
                    <label>
                      الحد الأدنى لأعضاء الفريق *
                      <input
                        type="number"
                        min="1"
                        max="50"
                        step="1"
                        value={form.minTeamSize}
                        onChange={(event) => update("minTeamSize", event.target.value)}
                      />
                    </label>
                    <label>
                      الحد الأقصى لأعضاء الفريق *
                      <input
                        type="number"
                        min="1"
                        max="50"
                        step="1"
                        value={form.maxTeamSize}
                        onChange={(event) => update("maxTeamSize", event.target.value)}
                      />
                    </label>
                  </>
                )}
              </div>
            </section>
          )}

          {step === 3 && (
            <section className="tournament-wizard-section">
              <h3>المواعيد والرسوم</h3>
              <div className="manage-form-grid">
                <label>
                  قيمة الاشتراك *
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={form.entryFee}
                    onChange={(event) => update("entryFee", event.target.value)}
                  />
                </label>
                <label>
                  العملة *
                  <input
                    value={form.currency}
                    onChange={(event) => update("currency", event.target.value)}
                    maxLength={10}
                    dir="ltr"
                  />
                </label>
                <label>
                  يفتح التسجيل *
                  <input
                    type="datetime-local"
                    value={form.registrationOpensAt}
                    onChange={(event) => update("registrationOpensAt", event.target.value)}
                  />
                </label>
                <label>
                  يغلق التسجيل *
                  <input
                    type="datetime-local"
                    value={form.registrationDeadline}
                    onChange={(event) => update("registrationDeadline", event.target.value)}
                  />
                </label>
                <label>
                  بدء البطولة *
                  <input
                    type="datetime-local"
                    value={form.startsAt}
                    onChange={(event) => update("startsAt", event.target.value)}
                  />
                </label>
                {form.format !== "RoundRobin" && (
                  <label className="manage-check-row">
                    <input
                      type="checkbox"
                      checked={form.thirdPlaceMatchEnabled}
                      onChange={(event) =>
                        update("thirdPlaceMatchEnabled", event.target.checked)
                      }
                    />
                    <span>توليد مباراة المركز الثالث</span>
                  </label>
                )}
              </div>
              <p className="tournament-wizard-hint">
                جميع البطولات مدفوعة: الاشتراك {feePreview}. لا يمكن النشر قبل أن يكون موعد
                إغلاق التسجيل في المستقبل.
              </p>
            </section>
          )}

          {step === 4 && (
            <section className="tournament-wizard-section">
              <h3>إعدادات المجموعات والنقاط</h3>

              {form.format === "GroupsKnockout" && (
                <div className="manage-form-grid">
                  <label>
                    عدد المجموعات *
                    <input
                      type="number"
                      min="2"
                      step="1"
                      value={form.groupCount}
                      onChange={(event) => update("groupCount", event.target.value)}
                    />
                  </label>
                  <label>
                    المتأهلون من كل مجموعة *
                    <input
                      type="number"
                      min="1"
                      max="8"
                      step="1"
                      value={form.qualifiersPerGroup}
                      onChange={(event) =>
                        update("qualifiersPerGroup", event.target.value)
                      }
                    />
                  </label>
                  <label>
                    متأهلون بأفضلية عامة
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={form.bestOfRemainingCount}
                      onChange={(event) =>
                        update("bestOfRemainingCount", event.target.value)
                      }
                      placeholder="0"
                    />
                  </label>
                </div>
              )}

              {form.format === "RoundRobin" && (
                <p className="tournament-wizard-hint">
                  الدوري من دور واحد يُلعب في مجموعة واحدة، ثم يُعتمد الترتيب النهائي من لوحة
                  البطولة.
                </p>
              )}

              {isGroupFormat && (
                <>
                  <h4>نقاط مرحلة المجموعات</h4>
                  <div className="manage-form-grid">
                    <label>
                      نقاط الفوز
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={form.pointsPerGroupWin}
                        onChange={(event) =>
                          update("pointsPerGroupWin", event.target.value)
                        }
                      />
                    </label>
                    <label>
                      نقاط التعادل
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={form.pointsPerGroupDraw}
                        onChange={(event) =>
                          update("pointsPerGroupDraw", event.target.value)
                        }
                      />
                    </label>
                    <label>
                      نقاط الخسارة (0 = دون نقاط)
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={form.pointsPerGroupLoss}
                        onChange={(event) =>
                          update("pointsPerGroupLoss", event.target.value)
                        }
                        placeholder="اتركه فارغًا للإيقاف"
                      />
                    </label>
                    <label>
                      سياسة الانصراف
                      <select
                        value={form.forfeitPolicy}
                        onChange={(event) =>
                          update("forfeitPolicy", event.target.value)
                        }
                      >
                        <option value="CancelUnplayed">إلغاء المباريات غير الملعوبة</option>
                        <option value="ScoreAsLoss">احتسابها خسارة بنتيجة محددة</option>
                      </select>
                    </label>
                    {form.forfeitPolicy === "ScoreAsLoss" && (
                      <>
                        <label>
                          نتيجة الفائز
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={form.forfeitWinnerScore}
                            onChange={(event) =>
                              update("forfeitWinnerScore", event.target.value)
                            }
                            placeholder="الافتراضي من الخادم"
                          />
                        </label>
                        <label>
                          نتيجة الخاسر
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={form.forfeitLoserScore}
                            onChange={(event) =>
                              update("forfeitLoserScore", event.target.value)
                            }
                            placeholder="الافتراضي من الخادم"
                          />
                        </label>
                      </>
                    )}
                  </div>

                  <h4>ترتيب كسر التعادل</h4>
                  <div className="tournament-tiebreakers">
                    {TIE_BREAKER_OPTIONS.map((option) => (
                      <label key={option.value}>
                        <input
                          type="checkbox"
                          checked={form.tieBreakers.includes(option.value)}
                          onChange={() => toggleTieBreaker(option.value)}
                        />
                        <span>{option.label}</span>
                      </label>
                    ))}
                  </div>
                  <p className="tournament-wizard-hint">
                    النقاط تتصدر الترتيب دائمًا، ثم تُطبق هذه القواعد بالترتيب المحدد قبل
                    سياسة كسر التعادل النهائية.
                  </p>
                </>
              )}

              <h4>نقاط البطولة</h4>
              <div className="manage-form-grid">
                <label>
                  نقاط البطل
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={form.pointsForChampion}
                    onChange={(event) =>
                      update("pointsForChampion", event.target.value)
                    }
                  />
                </label>
                <label>
                  نقاط الوصيف
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={form.pointsForRunnerUp}
                    onChange={(event) =>
                      update("pointsForRunnerUp", event.target.value)
                    }
                  />
                </label>
                <label>
                  نقاط المركز الثالث
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={form.pointsForThird}
                    onChange={(event) => update("pointsForThird", event.target.value)}
                  />
                </label>
                <label>
                  نقاط المركز الرابع
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={form.pointsForFourth}
                    onChange={(event) =>
                      update("pointsForFourth", event.target.value)
                    }
                  />
                </label>
                <label>
                  نقاط كل فوز
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={form.pointsPerMatchWin}
                    onChange={(event) =>
                      update("pointsPerMatchWin", event.target.value)
                    }
                  />
                </label>
                <label>
                  التعادل عند التساوي
                  <select
                    value={form.tieBreakPolicy}
                    onChange={(event) =>
                      update("tieBreakPolicy", event.target.value)
                    }
                  >
                    <option value="AdminMustDecide">يحددها المدير</option>
                    <option value="SecureCoinToss">قرعة عشوائية آمنة</option>
                  </select>
                </label>
                {isTeam && (
                  <label>
                    توزيع النقاط
                    <select
                      value={form.distributionMode}
                      onChange={(event) =>
                        update("distributionMode", event.target.value)
                      }
                    >
                      <option value="TeamOnly">للفريق فقط</option>
                      <option value="TeamAndMembers">للفريق والأعضاء</option>
                    </select>
                  </label>
                )}
                {isTeam && form.distributionMode === "TeamAndMembers" && (
                  <label>
                    نسبة نصيب الأعضاء (%)
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="1"
                      value={form.memberPointsSharePercent}
                      onChange={(event) =>
                        update("memberPointsSharePercent", event.target.value)
                      }
                    />
                  </label>
                )}
              </div>

              <div className="tournament-review">
                <h4>مراجعة سريعة</h4>
                <dl>
                  <div>
                    <dt>البطولة</dt>
                    <dd>{form.title.trim() || "—"}</dd>
                  </div>
                  <div>
                    <dt>النظام</dt>
                    <dd>{tournamentFormatMeta[form.format]?.label.ar}</dd>
                  </div>
                  <div>
                    <dt>المشاركة</dt>
                    <dd>{isTeam ? "فرق" : "أفراد"}</dd>
                  </div>
                  <div>
                    <dt>الاشتراك</dt>
                    <dd>{feePreview}</dd>
                  </div>
                  <div>
                    <dt>السعة</dt>
                    <dd>
                      {form.minParticipants} – {form.maxParticipants || "غير محدودة"}
                    </dd>
                  </div>
                  <div>
                    <dt>إغلاق التسجيل</dt>
                    <dd>{formatDateTimeOffset(toIso(form.registrationDeadline), "ar")}</dd>
                  </div>
                  <div>
                    <dt>بدء البطولة</dt>
                    <dd>{formatDateTimeOffset(toIso(form.startsAt), "ar")}</dd>
                  </div>
                </dl>
                <p>ستُحفظ كمسودة. النشر متاح من كتالوج البطولات بعد المراجعة.</p>
              </div>
            </section>
          )}

          {error && (
            <p className="profile-error tournament-wizard-error" role="alert">
              {error}
            </p>
          )}
        </div>

        <div className="tournament-wizard-footer">
          <button
            type="button"
            className="btn btn-light"
            onClick={goBack}
            disabled={step === 1 || isSubmitting}
          >
            السابق
          </button>
          {step < 4 ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={goNext}
            >
              التالي
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={submit}
              disabled={isSubmitting}
            >
              {isSubmitting ? "جارٍ إنشاء المسودة…" : "إنشاء المسودة"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
