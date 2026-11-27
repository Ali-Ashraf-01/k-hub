import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { ApiError, apiRequest } from "../services/api.js";
import { fileToOptimizedFile, validateImageFile } from "../utils/imageUtils.js";
import { useAuth } from "./AuthContext.jsx";

const UserProfileContext = createContext(null);
const PAYMENT_STATUSES = new Set([
  "Pending",
  "Paid",
  "Failed",
  "Refunded",
  "PartiallyPaid",
]);
const ATTENDANCE_STATUSES = new Set(["Present", "Absent"]);

function normalizeProfile(profile = {}) {
  return {
    ...profile,
    userId: profile.userId ?? profile.id ?? "",
    name: profile.name ?? profile.fullName ?? "K-HUB User",
    email: profile.email ?? "",
    phone: profile.phone ?? profile.phoneNumber ?? "",
    age: profile.age ?? "",
    profileImage: profile.profileImage ?? profile.profileImageUrl ?? "",
    preferredSport: profile.preferredSport ?? "",
    role: profile.role ?? "User",
    points: Number(profile.points ?? 0),
    pointsHistory: Array.isArray(profile.pointsHistory)
      ? profile.pointsHistory
      : [],
  };
}

function normalizeRegistration(registration = {}) {
  return {
    ...registration,
    userId: registration.userId ?? "",
    status: registration.status ?? "Pending",
    profileImageUrl: registration.profileImageUrl,
    paymentProofImageUrl: registration.paymentProofImageUrl,
    assignedCoachName: registration.assignedCoachName,
  };
}

function requireArray(response, endpoint) {
  if (!Array.isArray(response)) {
    throw new Error(`Unexpected response from ${endpoint}.`);
  }
  return response;
}

function replaceById(items, updated) {
  return [updated, ...items.filter((item) => item.id !== updated.id)];
}

function isFile(value) {
  return typeof File !== "undefined" && value instanceof File;
}

export function UserProfileProvider({ children }) {
  const {
    user,
    accessToken,
    isAdmin,
    isAuthenticated,
  } = useAuth();

  const [profiles, setProfiles] = useState({});
  const [trainingRegistrations, setTrainingRegistrations] = useState([]);
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const loadProfile = useCallback(async (userId) => {
    if (!userId || !accessToken) {
      return null;
    }

    const isCurrentUser = String(userId) === String(user?.id);
    const path = isCurrentUser
      ? "/api/profiles/me"
      : `/api/profiles/${encodeURIComponent(userId)}`;
    const data = await apiRequest(path, { token: accessToken });
    const profile = normalizeProfile({ ...data, userId: data?.userId ?? userId });

    setProfiles((current) => ({
      ...current,
      [profile.userId]: profile,
    }));
    return profile;
  }, [accessToken, user?.id]);

  const loadAllProfiles = useCallback(async () => {
    if (!accessToken || !isAdmin) {
      return [];
    }

    const response = await apiRequest("/api/profiles", { token: accessToken });
    const profilesList = requireArray(response, "/api/profiles");
    const nextProfiles = {};
    profilesList.forEach((item) => {
      const profile = normalizeProfile(item);
      if (profile.userId) {
        nextProfiles[profile.userId] = profile;
      }
    });
    setProfiles(nextProfiles);
    return Object.values(nextProfiles);
  }, [accessToken, isAdmin]);

  const refreshTrainingRegistrations = useCallback(async (filters = {}) => {
    if (!accessToken) {
      setTrainingRegistrations([]);
      return [];
    }

    const query = new URLSearchParams();
    if (isAdmin && filters.status) {
      query.set("status", filters.status);
    }
    if (isAdmin && filters.userId) {
      query.set("userId", filters.userId);
    }
    const suffix = query.size > 0 ? `?${query.toString()}` : "";
    const path = isAdmin
      ? `/api/training-registrations${suffix}`
      : "/api/training-registrations/mine";
    const response = await apiRequest(path, { token: accessToken });
    const items = requireArray(response, path).map(normalizeRegistration);
    setTrainingRegistrations(items);
    return items;
  }, [accessToken, isAdmin]);

  const refreshAttendance = useCallback(async ({
    sessionDate,
    courtId,
    userId,
  } = {}) => {
    if (!accessToken) {
      setAttendanceRecords([]);
      return [];
    }

    let path;
    if (userId && isAdmin) {
      path = `/api/training-attendance/user/${encodeURIComponent(userId)}`;
    } else if (!isAdmin) {
      path = "/api/training-attendance/mine";
    } else {
      const query = new URLSearchParams();
      if (sessionDate) query.set("sessionDate", sessionDate);
      if (courtId) query.set("courtId", courtId);
      const suffix = query.size > 0 ? `?${query.toString()}` : "";
      path = `/api/training-attendance${suffix}`;
    }

    const response = await apiRequest(path, { token: accessToken });
    const records = requireArray(response, path);
    setAttendanceRecords(records);
    return records;
  }, [accessToken, isAdmin]);

  const refreshAll = useCallback(async () => {
    if (!isAuthenticated || !accessToken || !user?.id) {
      setProfiles({});
      setTrainingRegistrations([]);
      setAttendanceRecords([]);
      return;
    }

    setIsLoading(true);
    setError("");
    try {
      if (isAdmin) {
        await Promise.all([
          loadAllProfiles(),
          refreshTrainingRegistrations(),
        ]);
      } else {
        await Promise.all([
          loadProfile(user.id),
          refreshTrainingRegistrations(),
        ]);
      }
    } catch (requestError) {
      setError(requestError instanceof Error
        ? requestError.message
        : "تعذر تحميل بيانات الحساب.");
    } finally {
      setIsLoading(false);
    }
  }, [
    accessToken,
    isAdmin,
    isAuthenticated,
    loadAllProfiles,
    loadProfile,
    refreshTrainingRegistrations,
    user?.id,
  ]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const getProfile = useCallback((userId) => {
    if (!userId) {
      return null;
    }
    if (profiles[userId]) {
      return normalizeProfile(profiles[userId]);
    }
    if (String(user?.id) === String(userId)) {
      return normalizeProfile({ ...user, userId: user.id });
    }

    const registration = trainingRegistrations.find(
      (item) => String(item.userId) === String(userId)
    );
    if (!registration) {
      return null;
    }
    return normalizeProfile({
      userId,
      name: registration.participantName,
      email: registration.userEmail,
      phone: registration.phone,
      age: registration.age,
      profileImage: registration.profileImageUrl,
      preferredSport: registration.sportType,
    });
  }, [profiles, trainingRegistrations, user]);

  const upsertProfile = useCallback(async (userId, patch) => {
    if (!userId || !accessToken) {
      throw new Error("يجب تسجيل الدخول وتحديد المستخدم أولًا.");
    }

    const formData = new FormData();
    formData.append("Name", String(patch.name ?? "").trim());
    if (patch.phone !== undefined) {
      formData.append("Phone", String(patch.phone));
    }
    if (patch.age !== undefined && patch.age !== "") {
      formData.append("Age", String(Number(patch.age)));
    }
    if (patch.preferredSport !== undefined) {
      formData.append("PreferredSport", String(patch.preferredSport));
    }
    if (isFile(patch.profileImage)) {
      const sourceImageError = validateImageFile(
        patch.profileImage,
        "الصورة الشخصية"
      );
      if (sourceImageError) {
        throw new Error(sourceImageError);
      }
      const profileImage = await fileToOptimizedFile(patch.profileImage);
      const imageError = validateImageFile(profileImage, "الصورة الشخصية");
      if (imageError) {
        throw new Error(imageError);
      }
      formData.append("ProfileImage", profileImage, profileImage.name);
    }

    const data = await apiRequest(`/api/profiles/${encodeURIComponent(userId)}`, {
      token: accessToken,
      method: "PUT",
      body: formData,
    });
    const profile = normalizeProfile(data ?? await loadProfile(userId));
    setProfiles((current) => ({ ...current, [userId]: profile }));
    return profile;
  }, [accessToken, loadProfile]);

  const submitTrainingRegistration = useCallback(async (registration) => {
    if (!accessToken) {
      throw new Error("يجب تسجيل الدخول أولًا.");
    }

    const sourceFormData = registration instanceof FormData
      ? registration
      : new FormData();
    if (!(registration instanceof FormData)) {
      for (const field of [
        "courtId",
        "participantName",
        "age",
        "phone",
        "paymentMethod",
        "transactionReference",
        "profileImage",
        "paymentProofImage",
      ]) {
        const value = registration?.[field];
        if (isFile(value)) {
          sourceFormData.append(field, value, value.name);
        } else if (field === "profileImage" || field === "paymentProofImage") {
          continue;
        } else if (value !== undefined && value !== null) {
          sourceFormData.append(field, String(value));
        }
      }
    }

    const formData = new FormData();
    for (const [field, value] of sourceFormData.entries()) {
      if (
        (field === "profileImage" || field === "paymentProofImage") &&
        isFile(value)
      ) {
        const label = field === "profileImage"
          ? "الصورة الشخصية"
          : "صورة إثبات الدفع";
        const sourceImageError = validateImageFile(value, label);
        if (sourceImageError) {
          throw new Error(sourceImageError);
        }
        const optimizedFile = await fileToOptimizedFile(value);
        const imageError = validateImageFile(optimizedFile, label);
        if (imageError) {
          throw new Error(imageError);
        }
        formData.append(field, optimizedFile, optimizedFile.name);
      } else {
        formData.append(field, value);
      }
    }

    const requiredFields = [
      "courtId",
      "participantName",
      "age",
      "paymentMethod",
      "transactionReference",
      "paymentProofImage",
    ];
    for (const field of requiredFields) {
      const value = formData.get(field);
      if (!value || (field === "paymentProofImage" && !isFile(value))) {
        throw new Error(`${field} is required for a training registration.`);
      }
    }
    const totalImageSize = ["profileImage", "paymentProofImage"]
      .map((field) => formData.get(field))
      .filter(isFile)
      .reduce((total, file) => total + file.size, 0);
    if (totalImageSize > 12 * 1024 * 1024) {
      throw new Error("إجمالي حجم الصور لا يمكن أن يتجاوز 12 ميجابايت.");
    }

    const response = await apiRequest("/api/training-registrations", {
      token: accessToken,
      method: "POST",
      body: formData,
    });
    const registrationResponse = normalizeRegistration(response);
    setTrainingRegistrations((current) => replaceById(current, registrationResponse));
    return registrationResponse;
  }, [accessToken]);

  const updateTrainingStatus = useCallback(async (
    registrationId,
    review,
    legacyReviewNote = ""
  ) => {
    if (!accessToken || !isAdmin) {
      throw new Error("هذه العملية متاحة للإدارة فقط.");
    }
    const reviewDetails = typeof review === "string"
      ? {
        status: review.toLowerCase() === "approved" ? "Approved" : "Rejected",
        reviewNote: legacyReviewNote,
      }
      : review;
    const status = reviewDetails?.status;
    if (status !== "Approved" && status !== "Rejected") {
      throw new Error("حالة المراجعة يجب أن تكون Approved أو Rejected.");
    }
    if (
      reviewDetails.assignedDate &&
      !/^\d{4}-\d{2}-\d{2}$/.test(reviewDetails.assignedDate)
    ) {
      throw new Error("تاريخ التدريب يجب أن يكون YYYY-MM-DD.");
    }
    if (
      reviewDetails.assignedTime &&
      !/^\d{2}:\d{2}:\d{2}$/.test(reviewDetails.assignedTime)
    ) {
      throw new Error("وقت التدريب يجب أن يكون HH:mm:ss.");
    }

    const body = { status };
    for (const field of ["assignedCoachId", "assignedDate", "assignedTime", "reviewNote"]) {
      if (reviewDetails[field] !== undefined && reviewDetails[field] !== null && reviewDetails[field] !== "") {
        body[field] = reviewDetails[field];
      }
    }
    const response = await apiRequest(
      `/api/training-registrations/${encodeURIComponent(registrationId)}/review`,
      { token: accessToken, method: "PATCH", body }
    );
    const updated = normalizeRegistration(response);
    setTrainingRegistrations((current) => current.map((item) =>
      item.id === updated.id ? updated : item
    ));
    return updated;
  }, [accessToken, isAdmin]);

  const updateTrainingPayment = useCallback(async (registrationId, changes) => {
    if (!accessToken || !isAdmin) {
      throw new Error("هذه العملية متاحة للإدارة فقط.");
    }
    if (!PAYMENT_STATUSES.has(changes.paymentStatus)) {
      throw new Error("حالة الدفع غير صحيحة.");
    }
    if (
      changes.amountPaid !== undefined &&
      changes.amountPaid !== null &&
      (!Number.isFinite(Number(changes.amountPaid)) || Number(changes.amountPaid) < 0)
    ) {
      throw new Error("المبلغ المدفوع لا يمكن أن يكون سالبًا.");
    }
    if (changes.clearAmountPaid && changes.amountPaid != null) {
      throw new Error("لا يمكن إرسال مبلغ مع طلب مسح المبلغ المدفوع.");
    }
    if (changes.clearAmountPaid && changes.paymentStatus === "Paid") {
      throw new Error("لا يمكن مسح المبلغ بينما حالة الدفع Paid.");
    }

    const body = { paymentStatus: changes.paymentStatus };
    for (const field of ["amountPaid", "paymentTransactionReference", "paymentNote"]) {
      if (changes[field] !== undefined && changes[field] !== null) {
        body[field] = field === "amountPaid" ? Number(changes[field]) : changes[field];
      }
    }
    if (changes.clearAmountPaid) {
      body.clearAmountPaid = true;
    }

    const response = await apiRequest(
      `/api/training-registrations/${encodeURIComponent(registrationId)}/payment`,
      { token: accessToken, method: "PATCH", body }
    );
    const updated = normalizeRegistration(response);
    setTrainingRegistrations((current) => current.map((item) =>
      item.id === updated.id ? updated : item
    ));
    return updated;
  }, [accessToken, isAdmin]);

  const recordAttendance = useCallback(async ({
    trainingRegistrationId,
    sessionDate,
    sessionTime,
    status,
    courtId,
  }) => {
    if (!accessToken || !isAdmin) {
      throw new Error("تسجيل الحضور متاح للإدارة فقط.");
    }
    const registration = trainingRegistrations.find(
      (item) => item.id === trainingRegistrationId
    );
    if (!registration || String(registration.status).toLowerCase() !== "approved") {
      throw new Error("يمكن تسجيل الحضور للتسجيلات المقبولة فقط.");
    }
    if (!ATTENDANCE_STATUSES.has(status)) {
      throw new Error("حالة الحضور يجب أن تكون Present أو Absent.");
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(sessionDate ?? "")) {
      throw new Error("تاريخ الجلسة يجب أن يكون YYYY-MM-DD.");
    }
    if (sessionTime && !/^\d{2}:\d{2}:\d{2}$/.test(sessionTime)) {
      throw new Error("وقت الجلسة يجب أن يكون HH:mm:ss.");
    }

    const body = { trainingRegistrationId, sessionDate, status };
    if (sessionTime) body.sessionTime = sessionTime;
    let response;
    try {
      response = await apiRequest("/api/training-attendance", {
        token: accessToken,
        method: "POST",
        body,
      });
    } catch (requestError) {
      if (!(requestError instanceof ApiError) || requestError.status !== 409) {
        throw requestError;
      }
      try {
        await refreshAttendance({ sessionDate, courtId });
      } catch (refreshError) {
        throw new Error(
          `${requestError.message} ${refreshError.message}`
        );
      }
      throw requestError;
    }
    setAttendanceRecords((current) => replaceById(current, response));
    try {
      await refreshAttendance({ sessionDate, courtId });
    } catch (refreshError) {
      throw new Error(
        `Attendance was recorded, but the list could not be refreshed: ${refreshError.message}`
      );
    }
    return response;
  }, [accessToken, isAdmin, refreshAttendance, trainingRegistrations]);

  const updateAttendanceStatus = useCallback(async (attendanceId, status) => {
    if (!accessToken || !isAdmin) {
      throw new Error("تحديث الحضور متاح للإدارة فقط.");
    }
    if (!ATTENDANCE_STATUSES.has(status)) {
      throw new Error("حالة الحضور يجب أن تكون Present أو Absent.");
    }
    const response = await apiRequest(
      `/api/training-attendance/${encodeURIComponent(attendanceId)}`,
      { token: accessToken, method: "PATCH", body: { status } }
    );
    setAttendanceRecords((current) => current.map((item) =>
      item.id === response.id ? response : item
    ));
    return response;
  }, [accessToken, isAdmin]);

  const adjustPoints = useCallback(async ({ userId, amount, note }) => {
    if (!accessToken || !isAdmin) {
      throw new Error("إدارة النقاط متاحة للإدارة فقط.");
    }
    const numericAmount = Number(amount);
    if (!Number.isInteger(numericAmount) || numericAmount === 0) {
      throw new Error("Points amount must be a non-zero integer.");
    }
    const data = await apiRequest(
      `/api/profiles/${encodeURIComponent(userId)}/points`,
      {
        token: accessToken,
        method: "POST",
        body: { amount: numericAmount, note: String(note ?? "").trim() },
      }
    );
    const profile = normalizeProfile(data);
    setProfiles((current) => ({ ...current, [userId]: profile }));
    return profile;
  }, [accessToken, isAdmin]);

  const knownUsers = useMemo(() => {
    const usersMap = new Map();
    Object.values(profiles).forEach((profile) => {
      const normalized = normalizeProfile(profile);
      if (normalized.userId) usersMap.set(normalized.userId, normalized);
    });
    trainingRegistrations.forEach((registration) => {
      if (!registration.userId) return;
      const current = usersMap.get(registration.userId) ?? {
        userId: registration.userId,
      };
      usersMap.set(registration.userId, normalizeProfile({
        ...current,
        name: current.name || registration.participantName,
        email: current.email || registration.userEmail,
        phone: current.phone || registration.phone,
        age: current.age || registration.age,
        profileImage: current.profileImage || registration.profileImageUrl,
        preferredSport: current.preferredSport || registration.sportType,
      }));
    });
    return Array.from(usersMap.values()).sort((a, b) =>
      a.name.localeCompare(b.name, "ar")
    );
  }, [profiles, trainingRegistrations]);

  const value = useMemo(() => ({
    profiles,
    trainingRegistrations,
    attendanceRecords,
    knownUsers,
    isLoading,
    error,
    getProfile,
    loadProfile,
    loadAllProfiles,
    refreshTrainingRegistrations,
    refreshAttendance,
    refreshAll,
    upsertProfile,
    submitTrainingRegistration,
    updateTrainingStatus,
    updateTrainingPayment,
    recordAttendance,
    updateAttendanceStatus,
    adjustPoints,
  }), [
    adjustPoints,
    attendanceRecords,
    error,
    getProfile,
    isLoading,
    knownUsers,
    loadAllProfiles,
    loadProfile,
    profiles,
    recordAttendance,
    refreshAll,
    refreshAttendance,
    refreshTrainingRegistrations,
    submitTrainingRegistration,
    trainingRegistrations,
    updateAttendanceStatus,
    updateTrainingPayment,
    updateTrainingStatus,
    upsertProfile,
  ]);

  return (
    <UserProfileContext.Provider value={value}>
      {children}
    </UserProfileContext.Provider>
  );
}

export function useUserProfiles() {
  const context = useContext(UserProfileContext);
  if (!context) {
    throw new Error("useUserProfiles must be used inside UserProfileProvider");
  }
  return context;
}
