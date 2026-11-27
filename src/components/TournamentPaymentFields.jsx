import { useLanguage } from "../context/LanguageContext.jsx";
import TournamentImageField from "./TournamentImageField.jsx";

const PAYMENT_METHODS = [{ value: "InstaPay" }, { value: "VodafoneCash" }];

/**
 * Shared paid-registration block. Every tournament is paid: method, reference
 * and proof are always visible and always required.
 */
export default function TournamentPaymentFields({
  paymentMethod,
  transactionReference,
  onFieldChange,
  proofImage,
  onProofChange,
  step = "02",
}) {
  const { t } = useLanguage();

  return (
    <section className="registration-form-section">
      <div className="registration-section-title">
        <span>{step}</span>
        <div>
          <small>PAYMENT DETAILS</small>
          <h2>{t("tournamentRegistration.paymentTitle")}</h2>
        </div>
      </div>
      <p className="tournament-section-note">
        {t("tournamentRegistration.paymentSubtitle")}
      </p>

      <div className="registration-field">
        <span>{t("tournamentRegistration.paymentMethod")}</span>
        <div className="registration-payment-grid">
          {PAYMENT_METHODS.map((method) => (
            <label
              className={`registration-payment-card ${
                paymentMethod === method.value ? "selected" : ""
              }`}
              key={method.value}
            >
              <input
                type="radio"
                name="paymentMethod"
                value={method.value}
                checked={paymentMethod === method.value}
                onChange={(event) => onFieldChange("paymentMethod", event.target.value)}
              />
              <strong>
                {method.value === "InstaPay" ? "InstaPay" : "Vodafone Cash"}
              </strong>
              <span>{t("tournamentRegistration.paymentHint")}</span>
            </label>
          ))}
        </div>
      </div>

      <label className="registration-field">
        <span>{t("tournamentRegistration.transactionReference")}</span>
        <input
          type="text"
          name="transactionReference"
          value={transactionReference}
          onChange={(event) =>
            onFieldChange("transactionReference", event.target.value)
          }
          placeholder={t("tournamentRegistration.transactionPlaceholder")}
          maxLength={150}
          autoComplete="off"
        />
      </label>

      <TournamentImageField
        id="tournament-payment-proof"
        label={t("tournamentRegistration.proof")}
        hint={t("tournamentRegistration.proofHint")}
        value={proofImage}
        onChange={onProofChange}
        variant="payment"
        required
      />
    </section>
  );
}
