import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { fetchCoaches, fetchCourts } from "../services/catalog.js";

const CatalogContext = createContext(null);

function errorMessage(error, fallback) {
  return error instanceof Error ? error.message : fallback;
}

export function CatalogProvider({ children }) {
  const [courts, setCourts] = useState([]);
  const [coaches, setCoaches] = useState([]);
  const [isCourtsLoading, setIsCourtsLoading] = useState(true);
  const [isCoachesLoading, setIsCoachesLoading] = useState(true);
  const [courtsError, setCourtsError] = useState("");
  const [coachesError, setCoachesError] = useState("");

  const refreshCourts = useCallback(async () => {
    setIsCourtsLoading(true);
    setCourtsError("");
    try {
      setCourts(await fetchCourts());
    } catch (error) {
      setCourts([]);
      setCourtsError(errorMessage(error, "تعذر تحميل الملاعب."));
    } finally {
      setIsCourtsLoading(false);
    }
  }, []);

  const refreshCoaches = useCallback(async () => {
    setIsCoachesLoading(true);
    setCoachesError("");
    try {
      setCoaches(await fetchCoaches());
    } catch (error) {
      setCoaches([]);
      setCoachesError(errorMessage(error, "تعذر تحميل الكباتن."));
    } finally {
      setIsCoachesLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshCourts();
    refreshCoaches();
  }, [refreshCoaches, refreshCourts]);

  const findCourt = useCallback((identifier) => (
    courts.find((court) =>
      String(court.id) === String(identifier) ||
      String(court.slug) === String(identifier)
    ) ?? null
  ), [courts]);

  const value = useMemo(() => ({
    courts,
    coaches,
    isCourtsLoading,
    isCoachesLoading,
    courtsError,
    coachesError,
    refreshCourts,
    refreshCoaches,
    findCourt,
  }), [
    coaches,
    coachesError,
    courts,
    courtsError,
    findCourt,
    isCoachesLoading,
    isCourtsLoading,
    refreshCoaches,
    refreshCourts,
  ]);

  return (
    <CatalogContext.Provider value={value}>
      {children}
    </CatalogContext.Provider>
  );
}

export function useCatalog() {
  const context = useContext(CatalogContext);
  if (!context) {
    throw new Error("useCatalog must be used inside CatalogProvider");
  }
  return context;
}
