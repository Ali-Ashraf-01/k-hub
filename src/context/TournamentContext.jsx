import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useAuth } from "./AuthContext.jsx";
import {
  cancelMyRegistration as cancelMyRegistrationApi,
  getMyRegistrations,
  getTournaments,
} from "../services/tournamentService.js";

/**
 * Tournament state: the public catalog (shared by list + detail pages) and the
 * signed-in user's own registrations (shared by the detail-page CTA gating and
 * the my-registrations page). Tournament notifications arriving through the
 * existing SignalR pipeline (forwarded as `khub-notification-created` window
 * events by NotificationContext) trigger a debounced refresh of own
 * registrations — no separate connection is opened here.
 */

const TournamentContext = createContext(null);

const REFRESH_DEBOUNCE_MS = 500;

export function TournamentProvider({ children }) {
  const { accessToken } = useAuth();
  const [tournaments, setTournaments] = useState([]);
  const [tournamentsError, setTournamentsError] = useState("");
  const [isTournamentsLoading, setIsTournamentsLoading] = useState(false);

  const [myRegistrations, setMyRegistrations] = useState([]);
  const [myRegistrationsError, setMyRegistrationsError] = useState("");
  const [isMyRegistrationsLoading, setIsMyRegistrationsLoading] = useState(false);

  const refreshTimerRef = useRef(null);

  const refreshTournaments = useCallback(async () => {
    setIsTournamentsLoading(true);
    setTournamentsError("");
    try {
      setTournaments(await getTournaments());
      return [];
    } catch (requestError) {
      setTournamentsError(
        requestError instanceof Error && requestError.message
          ? requestError.message
          : "تعذر تحميل البطولات."
      );
      return [];
    } finally {
      setIsTournamentsLoading(false);
    }
  }, []);

  const refreshMyRegistrations = useCallback(async () => {
    if (!accessToken) {
      setMyRegistrations([]);
      setMyRegistrationsError("");
      return [];
    }

    setIsMyRegistrationsLoading(true);
    setMyRegistrationsError("");
    try {
      const items = await getMyRegistrations();
      setMyRegistrations(items);
      return items;
    } catch (requestError) {
      setMyRegistrationsError(
        requestError instanceof Error && requestError.message
          ? requestError.message
          : "تعذر تحميل تسجيلاتك."
      );
      return [];
    } finally {
      setIsMyRegistrationsLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    refreshTournaments();
  }, [refreshTournaments]);

  useEffect(() => {
    refreshMyRegistrations();
  }, [refreshMyRegistrations]);

  useEffect(() => {
    function handleTournamentNotification(event) {
      const sourceType = String(event?.detail?.sourceType ?? "");
      if (!sourceType.startsWith("tournament-")) {
        return;
      }

      window.clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = window.setTimeout(() => {
        refreshMyRegistrations().catch(() => undefined);
      }, REFRESH_DEBOUNCE_MS);
    }

    window.addEventListener("khub-notification-created", handleTournamentNotification);
    return () => {
      window.clearTimeout(refreshTimerRef.current);
      window.removeEventListener("khub-notification-created", handleTournamentNotification);
    };
  }, [refreshMyRegistrations]);

  const upsertRegistration = useCallback((updated) => {
    if (!updated?.id) {
      return;
    }

    setMyRegistrations((current) => {
      const remaining = current.filter((item) => item.id !== updated.id);
      return [updated, ...remaining];
    });
  }, []);

  const cancelRegistration = useCallback(
    async (registrationId) => {
      const updated = await cancelMyRegistrationApi(registrationId);
      upsertRegistration(updated);
      return updated;
    },
    [upsertRegistration]
  );

  const value = useMemo(
    () => ({
      tournaments,
      tournamentsError,
      isTournamentsLoading,
      refreshTournaments,
      myRegistrations,
      myRegistrationsError,
      isMyRegistrationsLoading,
      refreshMyRegistrations,
      upsertRegistration,
      cancelRegistration,
    }),
    [
      cancelRegistration,
      isMyRegistrationsLoading,
      isTournamentsLoading,
      myRegistrations,
      myRegistrationsError,
      refreshMyRegistrations,
      refreshTournaments,
      tournaments,
      tournamentsError,
      upsertRegistration,
    ]
  );

  return (
    <TournamentContext.Provider value={value}>
      {children}
    </TournamentContext.Provider>
  );
}

export function useTournaments() {
  const context = useContext(TournamentContext);
  if (!context) {
    throw new Error("useTournaments must be used inside TournamentProvider");
  }
  return context;
}
