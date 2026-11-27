export function formatAttendanceTimestamp(value, language) {
  if (!value) {
    return "";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  const locale = {
    ar: "ar-EG",
    en: "en-US",
    fr: "fr-FR",
  }[language] ?? "en-US";

  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function getAttendanceRecorder(record, t) {
  return record?.recordedByUserName
    || record?.recordedByUserId
    || t("common.noData");
}

export function getAttendanceOverwriteMessage(record, language, t) {
  if (!record?.overwrote) {
    return "";
  }

  return t("coachArea.attendanceOverwrite")
    .replace("{status}", record.previousStatus || t("common.noData"))
    .replace(
      "{name}",
      record.previousRecordedByUserName
        || record.previousRecordedByUserId
        || t("common.noData")
    )
    .replace(
      "{time}",
      formatAttendanceTimestamp(record.previousUpdatedAt, language)
        || t("common.noData")
    );
}
