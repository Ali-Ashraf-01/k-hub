import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { useUserProfiles } from "../context/UserProfileContext.jsx";
import ProtectedImage from "../components/ProtectedImage.jsx";
import { useCatalog } from "../context/CatalogContext.jsx";

function normalizeStatus(status) {
  return String(status ?? "").toLowerCase();
}

function getLocalDateKey(value) {
  const date = value instanceof Date
    ? value
    : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const year = date.getFullYear();
  const month = String(
    date.getMonth() + 1
  ).padStart(2, "0");

  const day = String(
    date.getDate()
  ).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatDate(value) {
  if (!value) {
    return "--";
  }

  return new Intl.DateTimeFormat(
    "ar-EG",
    {
      dateStyle: "medium",
      timeStyle: "short",
    }
  ).format(new Date(value));
}

export default function AdminDashboardPage() {
  const {
    trainingRegistrations,
    attendanceRecords,
    knownUsers,
    updateTrainingStatus,
    updateTrainingPayment,
    refreshAttendance,
    recordAttendance,
    updateAttendanceStatus,
    isLoading,
    error,
  } = useUserProfiles();
  const {
    coaches,
    isCoachesLoading,
    coachesError,
    refreshCoaches,
  } = useCatalog();

  const [reviewingId, setReviewingId] =
    useState(null);
  const [reviewAssignments, setReviewAssignments] = useState({});

  const [actionError, setActionError] =
    useState("");

  const [actionMessage, setActionMessage] =
    useState("");

  const [paymentUpdatingId, setPaymentUpdatingId] = useState(null);
  const [paymentError, setPaymentError] = useState("");
  const [paymentMessage, setPaymentMessage] = useState("");
  const [attendanceDate, setAttendanceDate] = useState(
    () => getLocalDateKey(new Date())
  );
  const [attendanceCourtId, setAttendanceCourtId] = useState("");
  const [attendanceTime, setAttendanceTime] = useState("");
  const [attendanceStatuses, setAttendanceStatuses] = useState({});
  const [attendanceUpdatingId, setAttendanceUpdatingId] = useState(null);
  const [attendanceError, setAttendanceError] = useState("");
  const [attendanceMessage, setAttendanceMessage] = useState("");

  const today = getLocalDateKey(
    new Date()
  );

  useEffect(() => {
    let active = true;
    setAttendanceError("");
    refreshAttendance({
      sessionDate: attendanceDate,
      courtId: attendanceCourtId || undefined,
    }).catch((requestError) => {
      if (active) {
        setAttendanceError(requestError.message);
      }
    });
    return () => {
      active = false;
    };
  }, [attendanceCourtId, attendanceDate, refreshAttendance]);

  const pendingRegistrations = useMemo(
    () =>
      trainingRegistrations.filter(
        (registration) =>
          normalizeStatus(
            registration.status
          ) === "pending"
      ),
    [trainingRegistrations]
  );

  const approvedRegistrations = useMemo(
    () =>
      trainingRegistrations.filter(
        (registration) =>
          normalizeStatus(
            registration.status
          ) === "approved"
      ),
    [trainingRegistrations]
  );

  const todayRegistrations = useMemo(
    () =>
      trainingRegistrations.filter(
        (registration) =>
          getLocalDateKey(
            registration.createdAt
          ) === today
      ),
    [today, trainingRegistrations]
  );

  const revenue = useMemo(
    () =>
      approvedRegistrations.reduce(
        (total, registration) =>
          total +
          Number(
            registration.trainingPrice ??
              0
          ),
        0
      ),
    [approvedRegistrations]
  );

  async function reviewRegistration(registrationId, status) {
    setReviewingId(registrationId);
    setActionError("");
    setActionMessage("");

    try {
      const assignment = reviewAssignments[registrationId] ?? {};
      const review = {
        status: status === "approved" ? "Approved" : "Rejected",
        reviewNote: status === "approved"
          ? "تم التأكد من إثبات الدفع وقبول الطلب"
          : "تم رفض الطلب بعد مراجعة إثبات الدفع",
      };
      if (status === "approved") {
        if (assignment.coachId) review.assignedCoachId = assignment.coachId;
        if (assignment.assignedDate) review.assignedDate = assignment.assignedDate;
        if (assignment.assignedTime) {
          review.assignedTime = `${assignment.assignedTime}:00`;
        }
      }
      await updateTrainingStatus(registrationId, review);

      setActionMessage(
        status === "approved"
          ? "تم قبول طلب التدريب."
          : "تم رفض طلب التدريب."
      );
    } catch (requestError) {
      setActionError(
        requestError instanceof Error
          ? requestError.message
          : "تعذر مراجعة الطلب."
      );
    } finally {
      setReviewingId(null);
    }
  }

  async function savePayment(registrationId, changes) {
    setPaymentUpdatingId(registrationId);
    setPaymentError("");
    setPaymentMessage("");
    try {
      await updateTrainingPayment(registrationId, changes);
      setPaymentMessage("تم تحديث بيانات الدفع.");
    } catch (requestError) {
      setPaymentError(requestError.message || "تعذر تحديث بيانات الدفع.");
    } finally {
      setPaymentUpdatingId(null);
    }
  }

  async function saveAttendance(registration, status) {
    setAttendanceUpdatingId(registration.id);
    setAttendanceError("");
    setAttendanceMessage("");
    try {
      await recordAttendance({
        trainingRegistrationId: registration.id,
        sessionDate: attendanceDate,
        ...(attendanceTime ? { sessionTime: `${attendanceTime}:00` } : {}),
        status,
        courtId: attendanceCourtId || undefined,
      });
      setAttendanceMessage("تم حفظ الحضور وتحديث القائمة.");
    } catch (requestError) {
      setAttendanceError(requestError.message || "تعذر حفظ الحضور.");
    } finally {
      setAttendanceUpdatingId(null);
    }
  }

  async function saveAttendanceStatus(attendanceId, status) {
    setAttendanceUpdatingId(attendanceId);
    setAttendanceError("");
    setAttendanceMessage("");
    try {
      await updateAttendanceStatus(attendanceId, status);
      setAttendanceMessage("تم تحديث حالة الحضور.");
    } catch (requestError) {
      setAttendanceError(requestError.message || "تعذر تحديث حالة الحضور.");
    } finally {
      setAttendanceUpdatingId(null);
    }
  }

  return (
    <div
      className="page section"
      dir="rtl"
    >
      <section className="courts-hero admin-hero">
        <div>
          <p className="eyebrow">
            Admin Dashboard
          </p>

          <h1>لوحة تحكم K-HUB</h1>

          <p>
            راجع طلبات التدريب وإثباتات
            الدفع، واقبل أو ارفض الطلبات
            من مكان واحد.
          </p>
        </div>

        <span className="admin-badge-big">
          ADMIN
        </span>
      </section>

      <section className="admin-stats-grid">
        <article className="admin-stat-card">
          <span>📅</span>

          <strong>
            {todayRegistrations.length}
          </strong>

          <p>طلبات اليوم</p>
        </article>

        <article className="admin-stat-card">
          <span>⏳</span>

          <strong>
            {pendingRegistrations.length}
          </strong>

          <p>طلبات قيد المراجعة</p>
        </article>

        <article className="admin-stat-card">
          <span>✅</span>

          <strong>
            {approvedRegistrations.length}
          </strong>

          <p>طلبات مقبولة</p>
        </article>

        <article className="admin-stat-card">
          <span>💰</span>

          <strong>{revenue}</strong>

          <p>إجمالي المقبول ج.م</p>
        </article>

        <article className="admin-stat-card">
          <span>👤</span>

          <strong>
            {knownUsers.length}
          </strong>

          <p>عدد المستخدمين</p>
        </article>
      </section>

      <section className="admin-actions-grid">
        <a
          className="admin-action-card"
          href="#pending-training-requests"
        >
          <span>📋</span>

          <div>
            <h3>طلبات التدريب</h3>

            <p>
              مراجعة الطلبات المعلقة
              وصور إثبات الدفع.
            </p>
          </div>
        </a>

        <Link
          className="admin-action-card"
          to="/courts"
        >
          <span>🏟️</span>

          <div>
            <h3>الملاعب</h3>

            <p>
              عرض الملاعب وأنواع التدريب
              المتاحة للعملاء.
            </p>
          </div>
        </Link>

        <Link
          className="admin-action-card"
          to="/admin/users"
        >
          <span>👤</span>

          <div>
            <h3>ملفات المستخدمين</h3>

            <p>
              عرض بيانات المستخدمين
              وطلبات التدريب وإدارة النقاط.
            </p>
          </div>
        </Link>
      </section>

      <section
        id="pending-training-requests"
        className="section compact-section"
      >
        <div className="section-heading">
          <div>
            <p className="eyebrow">
              Payment Review
            </p>

            <h2>
              طلبات التدريب المنتظرة
            </h2>
          </div>

          <span className="chip warning">
            {pendingRegistrations.length}
            {" "}
            طلب
          </span>
        </div>

        {error && (
          <p className="profile-error">
            {error}
          </p>
        )}

        {actionError && (
          <p className="profile-error">
            {actionError}
          </p>
        )}

        {actionMessage && (
          <p className="profile-success">
            {actionMessage}
          </p>
        )}

        {isLoading ? (
          <div className="empty-state">
            <h2>
              جاري تحميل الطلبات...
            </h2>
          </div>
        ) : pendingRegistrations.length ===
          0 ? (
          <div className="empty-state">
            <h2>
              لا توجد طلبات قيد المراجعة
            </h2>

            <p>
              ستظهر هنا طلبات التدريب
              الجديدة بعد رفع إثبات الدفع.
            </p>
          </div>
        ) : (
          <div className="admin-pending-grid">
            {pendingRegistrations.map(
              (registration) => (
                <article
                  className="pending-payment-card"
                  key={registration.id}
                >
                  <div>
                    <span className="chip warning">
                      قيد المراجعة
                    </span>

                    <h3>
                      {registration.courtName ??
                        registration.sportName ??
                        registration.sportType}
                    </h3>

                    <p>
                      المتدرب:{" "}
                      {
                        registration.participantName
                      }
                    </p>

                    <p>
                      الهاتف:{" "}
                      {registration.phone ||
                        "--"}
                    </p>

                    <p>
                      العمر:{" "}
                      {registration.age} سنة
                    </p>

                    <p>
                      طريقة الدفع:{" "}
                      {
                        registration.paymentMethod
                      }
                    </p>

                    <p>
                      القيمة:{" "}
                      {
                        registration.trainingPrice
                      }{" "}
                      ج.م
                    </p>

                    <p>
                      رقم العملية:{" "}
                      {
                        registration.transactionReference
                      }
                    </p>

                    <small>
                      {formatDate(
                        registration.createdAt
                      )}
                    </small>
                  </div>

                  {registration.paymentProofImageUrl ? (
                    <ProtectedImage
                      src={
                        registration.paymentProofImageUrl
                      }
                      alt={`إثبات دفع ${registration.participantName}`}
                      className="profile-proof-image"
                    />
                  ) : (
                    <div className="proof-placeholder">
                      لا توجد صورة إثبات دفع
                    </div>
                  )}

                  <div className="profile-edit-grid">
                    <label>
                      الكابتن (اختياري)
                      <select
                        value={reviewAssignments[registration.id]?.coachId ?? ""}
                        disabled={isCoachesLoading}
                        onChange={(event) => setReviewAssignments((current) => ({
                          ...current,
                          [registration.id]: {
                            ...current[registration.id],
                            coachId: event.target.value,
                          },
                        }))}
                      >
                        <option value="">بدون تعيين كابتن</option>
                        {coaches
                          .filter((coach) =>
                            String(coach.sportType).toLowerCase() ===
                            String(registration.sportType).toLowerCase()
                          )
                          .map((coach) => (
                            <option key={coach.id} value={coach.id}>
                              {coach.name}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label>
                      تاريخ التدريب (اختياري)
                      <input
                        type="date"
                        value={reviewAssignments[registration.id]?.assignedDate ?? ""}
                        onChange={(event) => setReviewAssignments((current) => ({
                          ...current,
                          [registration.id]: {
                            ...current[registration.id],
                            assignedDate: event.target.value,
                          },
                        }))}
                      />
                    </label>
                    <label>
                      وقت التدريب (اختياري)
                      <input
                        type="time"
                        value={reviewAssignments[registration.id]?.assignedTime ?? ""}
                        onChange={(event) => setReviewAssignments((current) => ({
                          ...current,
                          [registration.id]: {
                            ...current[registration.id],
                            assignedTime: event.target.value,
                          },
                        }))}
                      />
                    </label>
                  </div>
                  {coachesError && (
                    <p className="profile-error">
                      تعذر تحميل قائمة الكباتن: {coachesError}
                      <button type="button" className="btn btn-light" onClick={refreshCoaches}>
                        إعادة المحاولة
                      </button>
                    </p>
                  )}
                  {!isCoachesLoading &&
                    !coachesError &&
                    !coaches.some((coach) =>
                      String(coach.sportType).toLowerCase() ===
                      String(registration.sportType).toLowerCase()
                    ) && (
                      <p className="muted-paragraph">
                        لا يوجد كابتن نشط لهذه اللعبة حاليًا.
                      </p>
                    )}

                  <div className="admin-review-actions">
                    <button
                      className="btn btn-primary"
                      type="button"
                      disabled={
                        reviewingId ===
                        registration.id
                      }
                      onClick={() =>
                        reviewRegistration(
                          registration.id,
                          "approved"
                        )
                      }
                    >
                      {reviewingId ===
                      registration.id
                        ? "جاري المراجعة..."
                        : "قبول"}
                    </button>

                    <button
                      className="btn btn-danger"
                      type="button"
                      disabled={
                        reviewingId ===
                        registration.id
                      }
                      onClick={() =>
                        reviewRegistration(
                          registration.id,
                          "rejected"
                        )
                      }
                    >
                      رفض
                    </button>
                  </div>
                </article>
              )
            )}
          </div>
        )}
      </section>

      <section className="section compact-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Payment Management</p>
            <h2>إدارة مدفوعات التسجيلات</h2>
          </div>
        </div>

        {paymentError && <p className="profile-error">{paymentError}</p>}
        {paymentMessage && <p className="profile-success">{paymentMessage}</p>}

        {trainingRegistrations.length === 0 ? (
          <div className="empty-state">
            <h2>لا توجد تسجيلات لإدارة مدفوعاتها</h2>
          </div>
        ) : (
          <div className="admin-pending-grid">
            {trainingRegistrations.map((registration) => (
              <PaymentManagementForm
                key={`${registration.id}-${registration.paymentStatus}-${registration.amountPaid ?? ""}-${registration.paymentNote ?? ""}`}
                registration={registration}
                isSaving={paymentUpdatingId === registration.id}
                onSave={savePayment}
              />
            ))}
          </div>
        )}
      </section>

      <section className="section compact-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Training Attendance</p>
            <h2>الحضور</h2>
          </div>
        </div>

        <div className="profile-edit-grid">
          <label>
            تاريخ الجلسة
            <input
              type="date"
              value={attendanceDate}
              onChange={(event) => setAttendanceDate(event.target.value)}
            />
          </label>
          <label>
            الملعب
            <select
              value={attendanceCourtId}
              onChange={(event) => setAttendanceCourtId(event.target.value)}
            >
              <option value="">كل الملاعب</option>
              {[...new Map(
                trainingRegistrations
                  .filter((item) => item.courtId)
                  .map((item) => [item.courtId, item.courtName])
              )].map(([courtId, courtName]) => (
                <option key={courtId} value={courtId}>{courtName ?? courtId}</option>
              ))}
            </select>
          </label>
          <label>
            وقت الجلسة (اختياري)
            <input
              type="time"
              value={attendanceTime}
              onChange={(event) => setAttendanceTime(event.target.value)}
            />
          </label>
        </div>

        {attendanceError && <p className="profile-error">{attendanceError}</p>}
        {attendanceMessage && <p className="profile-success">{attendanceMessage}</p>}

        <h3>تسجيل حضور للطلبات المقبولة</h3>
        {approvedRegistrations.length === 0 ? (
          <p className="muted-paragraph">لا توجد تسجيلات مقبولة.</p>
        ) : (
          <div className="admin-pending-grid">
            {approvedRegistrations
              .filter((registration) =>
                !attendanceCourtId || registration.courtId === attendanceCourtId
              )
              .map((registration) => (
                <article className="pending-payment-card" key={registration.id}>
                  <h3>{registration.participantName}</h3>
                  <p>{registration.courtName ?? registration.sportName}</p>
                  <label>
                    حالة الحضور
                    <select
                      value={attendanceStatuses[registration.id] ?? "Present"}
                      onChange={(event) => setAttendanceStatuses((current) => ({
                        ...current,
                        [registration.id]: event.target.value,
                      }))}
                    >
                      <option value="Present">Present</option>
                      <option value="Absent">Absent</option>
                    </select>
                  </label>
                  <button
                    className="btn btn-primary"
                    type="button"
                    disabled={attendanceUpdatingId === registration.id}
                    onClick={() => saveAttendance(
                      registration,
                      attendanceStatuses[registration.id] ?? "Present"
                    )}
                  >
                    {attendanceUpdatingId === registration.id
                      ? "جاري الحفظ..."
                      : "حفظ الحضور"}
                  </button>
                </article>
              ))}
          </div>
        )}

        <h3>سجل الجلسة</h3>
        {attendanceRecords.length === 0 ? (
          <p className="muted-paragraph">لا توجد سجلات حضور لهذا التاريخ.</p>
        ) : (
          <div className="points-history-list">
            {attendanceRecords.map((attendance) => (
              <article key={attendance.id}>
                <strong>{attendance.status}</strong>
                <div>
                  <p>{attendance.sessionUserName} · {attendance.courtName}</p>
                  <small>{attendance.sessionDate} {attendance.sessionTime ?? ""}</small>
                </div>
                <label>
                  تغيير الحالة
                  <select
                    value={attendance.status}
                    onChange={(event) => saveAttendanceStatus(
                      attendance.id,
                      event.target.value
                    )}
                    disabled={attendanceUpdatingId === attendance.id}
                  >
                    <option value="Present">Present</option>
                    <option value="Absent">Absent</option>
                  </select>
                </label>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function PaymentManagementForm({ registration, isSaving, onSave }) {
  const [paymentStatus, setPaymentStatus] = useState(
    registration.paymentStatus ?? "Pending"
  );
  const [amountPaid, setAmountPaid] = useState(
    registration.amountPaid == null ? "" : String(registration.amountPaid)
  );
  const [reference, setReference] = useState(
    registration.paymentTransactionReference ?? ""
  );
  const [note, setNote] = useState(registration.paymentNote ?? "");

  useEffect(() => {
    setPaymentStatus(registration.paymentStatus ?? "Pending");
    setAmountPaid(registration.amountPaid == null ? "" : String(registration.amountPaid));
    setReference(registration.paymentTransactionReference ?? "");
    setNote(registration.paymentNote ?? "");
  }, [
    registration.amountPaid,
    registration.paymentNote,
    registration.paymentStatus,
    registration.paymentTransactionReference,
  ]);

  function submit(event) {
    event.preventDefault();
    const changes = { paymentStatus };
    const currentAmount = registration.amountPaid == null
      ? ""
      : String(registration.amountPaid);

    if (amountPaid !== currentAmount) {
      if (amountPaid === "") {
        if (registration.amountPaid != null) {
          changes.clearAmountPaid = true;
        }
      } else {
        changes.amountPaid = Number(amountPaid);
      }
    }
    if (reference !== (registration.paymentTransactionReference ?? "")) {
      changes.paymentTransactionReference = reference;
    }
    if (note !== (registration.paymentNote ?? "")) {
      changes.paymentNote = note;
    }

    onSave(registration.id, changes);
  }

  return (
    <form className="pending-payment-card" onSubmit={submit}>
      <h3>{registration.participantName}</h3>
      <p>{registration.courtName ?? registration.sportName}</p>
      <p>حالة التسجيل: {registration.status}</p>
      <label>
        حالة الدفع
        <select
          value={paymentStatus}
          onChange={(event) => setPaymentStatus(event.target.value)}
        >
          {["Pending", "Paid", "Failed", "Refunded", "PartiallyPaid"].map((status) => (
            <option key={status} value={status}>{status}</option>
          ))}
        </select>
      </label>
      <label>
        المبلغ المدفوع
        <input
          type="number"
          min="0"
          step="0.01"
          value={amountPaid}
          onChange={(event) => setAmountPaid(event.target.value)}
          placeholder={registration.amountDue == null ? "غير محدد" : `المستحق ${registration.amountDue}`}
        />
      </label>
      <label>
        مرجع الدفع
        <input
          value={reference}
          onChange={(event) => setReference(event.target.value)}
        />
      </label>
      <label>
        ملاحظة الدفع
        <input
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>
      <button className="btn btn-primary" type="submit" disabled={isSaving}>
        {isSaving ? "جاري الحفظ..." : "حفظ بيانات الدفع"}
      </button>
    </form>
  );
}