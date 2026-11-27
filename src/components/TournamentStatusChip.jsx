import { useLanguage } from "../context/LanguageContext.jsx";
import {
  matchStatusMeta,
  participationStatusMeta,
  paymentStatusMeta,
  registrationStatusMeta,
  tournamentStatusMeta,
} from "../utils/tournamentDisplay.js";

const META_BY_KIND = {
  tournament: tournamentStatusMeta,
  registration: registrationStatusMeta,
  payment: paymentStatusMeta,
  participation: participationStatusMeta,
  match: matchStatusMeta,
};

/**
 * Status chip — one component for every tournament enum (§3):
 * `<TournamentStatusChip kind="payment" status={registration.paymentStatus} />`
 * `kind` defaults to "tournament".
 */
export default function TournamentStatusChip({ kind = "tournament", status }) {
  const { pick } = useLanguage();
  const meta = META_BY_KIND[kind]?.[status];

  if (!meta) {
    return <span className="chip">{String(status ?? "")}</span>;
  }

  return (
    <span className={`chip ${meta.chipClass}`.trim()}>
      {pick(meta.label)}
    </span>
  );
}
