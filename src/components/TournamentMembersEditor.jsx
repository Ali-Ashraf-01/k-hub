import { useLanguage } from "../context/LanguageContext.jsx";
import TournamentImageField from "./TournamentImageField.jsx";

/**
 * Indexed team-member editor. The parent maps rows to `Members[i].*` fields in
 * buildTeamRegistrationForm; this component only owns the visual rows.
 */
export default function TournamentMembersEditor({
  members,
  onChange,
  min = 1,
  max = 50,
}) {
  const { t, language } = useLanguage();
  const rows = Array.isArray(members) ? members : [];
  const canRemove = rows.length > min;
  const canAdd = rows.length < max;

  function updateMember(index, patch) {
    onChange(rows.map((member, rowIndex) =>
      rowIndex === index ? { ...member, ...patch } : member
    ));
  }

  function removeMember(index) {
    if (!canRemove) return;
    onChange(rows.filter((_, rowIndex) => rowIndex !== index));
  }

  function addMember() {
    if (!canAdd) return;
    onChange([...rows, { fullName: "", phone: "", photo: null }]);
  }

  return (
    <section className="registration-form-section">
      <div className="registration-section-title">
        <span>02</span>
        <div>
          <small>TEAM ROSTER</small>
          <h2>{t("tournamentRegistration.membersTitle")}</h2>
        </div>
      </div>
      <p className="tournament-section-note">
        {t("tournamentRegistration.teamSizeHint")
          .replace("{min}", String(min))
          .replace("{max}", String(max))}
      </p>

      <div className="tournament-members-list">
        {rows.map((member, index) => (
          <article className="tournament-member-row" key={`member-${index}`}>
            <header>
              <strong>
                {t("tournamentRegistration.member")} {index + 1}
              </strong>
              <button
                type="button"
                className="tournament-member-remove"
                onClick={() => removeMember(index)}
                disabled={!canRemove}
              >
                {t("tournamentRegistration.removeMember")}
              </button>
            </header>

            <div className="registration-form-grid">
              <label className="registration-field">
                <span>{t("tournamentRegistration.memberName")}</span>
                <input
                  type="text"
                  value={member.fullName}
                  onChange={(event) =>
                    updateMember(index, { fullName: event.target.value })
                  }
                  maxLength={150}
                  autoComplete="off"
                />
              </label>
              <label className="registration-field">
                <span>{t("tournamentRegistration.memberPhone")}</span>
                <input
                  type="text"
                  value={member.phone}
                  onChange={(event) =>
                    updateMember(index, { phone: event.target.value })
                  }
                  maxLength={30}
                  inputMode="tel"
                  autoComplete="off"
                />
              </label>
            </div>

            <TournamentImageField
              id={`team-member-photo-${index}`}
              label={t("tournamentRegistration.memberPhoto")}
              hint={t("tournamentRegistration.proofHint")}
              value={member.photo}
              onChange={(file) => updateMember(index, { photo: file })}
              variant="member"
            />
            <span className="tournament-member-index" aria-hidden="true">
              {String(index + 1).padStart(2, "0")}
            </span>
          </article>
        ))}
      </div>

      <button
        type="button"
        className="btn btn-light"
        onClick={addMember}
        disabled={!canAdd}
      >
        ＋ {t("tournamentRegistration.addMember")}
      </button>
      {!canAdd && (
        <small className="tournament-section-note" dir={language === "ar" ? "rtl" : "ltr"}>
          {t("tournamentRegistration.teamSizeHint")
            .replace("{min}", String(min))
            .replace("{max}", String(max))}
        </small>
      )}
    </section>
  );
}
