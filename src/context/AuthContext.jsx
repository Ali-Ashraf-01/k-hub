import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { apiRequest } from "../services/api.js";

const AuthContext = createContext(null);

const ACCESS_TOKEN_KEY = "accessToken";
const SESSION_USER_KEY = "khub-user";
const TOKEN_EXPIRES_AT_KEY = "khub-token-expires-at";

const NAME_CLAIM =
  "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name";
const EMAIL_CLAIM =
  "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress";
const ROLE_CLAIM =
  "http://schemas.microsoft.com/ws/2008/06/identity/claims/role";
const ID_CLAIM =
  "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier";

function normalizeEmail(email) {
  return String(email ?? "").trim().toLowerCase();
}

export function hasRole(user, role) {
  const requestedRole = String(role ?? "").toLowerCase();
  if (!requestedRole || !user) {
    return false;
  }

  const roles = Array.isArray(user.roles) ? user.roles : [];
  return [user.role, ...roles].some(
    (userRole) => String(userRole ?? "").toLowerCase() === requestedRole
  );
}

function decodeJwtPayload(token) {
  try {
    const payloadPart = token.split(".")[1];
    if (!payloadPart) {
      return null;
    }

    const normalizedPayload = payloadPart
      .replace(/-/g, "+")
      .replace(/_/g, "/");
    const padding = "=".repeat((4 - (normalizedPayload.length % 4)) % 4);
    const binaryValue = window.atob(normalizedPayload + padding);
    const bytes = Uint8Array.from(
      binaryValue,
      (character) => character.charCodeAt(0)
    );
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

function isTokenExpired(token, expiresAt) {
  if (expiresAt && Date.now() >= new Date(expiresAt).getTime()) {
    return true;
  }

  const expiration = decodeJwtPayload(token)?.exp;
  return !expiration || Date.now() >= expiration * 1000;
}

function createSessionUser(data, token) {
  const claims = decodeJwtPayload(token) ?? {};
  const role = data.role ?? claims[ROLE_CLAIM] ?? claims.role ?? "User";

  return {
    id: data.userId ?? claims[ID_CLAIM] ?? claims.sub ?? null,
    name: data.fullName ?? claims[NAME_CLAIM] ?? claims.name ?? "K-HUB User",
    email: data.email ?? claims[EMAIL_CLAIM] ?? claims.email ?? "",
    phone: data.phoneNumber ?? "",
    role,
    roles: Array.isArray(data.roles) ? data.roles : [],
  };
}

function readInitialSession() {
  const token = localStorage.getItem(ACCESS_TOKEN_KEY);
  const expiresAt = localStorage.getItem(TOKEN_EXPIRES_AT_KEY);

  try {
    const user = JSON.parse(localStorage.getItem(SESSION_USER_KEY) ?? "null");
    if (!token || !user || isTokenExpired(token, expiresAt)) {
      return { accessToken: null, user: null };
    }
    return { accessToken: token, user };
  } catch {
    return { accessToken: null, user: null };
  }
}

export function AuthProvider({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [initialSession] = useState(readInitialSession);
  const [user, setUser] = useState(initialSession.user);
  const [accessToken, setAccessToken] = useState(initialSession.accessToken);
  const [isLoading, setIsLoading] = useState(false);

  const clearSession = useCallback(() => {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(SESSION_USER_KEY);
    localStorage.removeItem(TOKEN_EXPIRES_AT_KEY);
    setAccessToken(null);
    setUser(null);
  }, []);

  const saveSession = useCallback((data) => {
    const token = data?.accessToken;
    if (!token) {
      throw new Error("السيرفر لم يرجع Access Token.");
    }

    const sessionUser = createSessionUser(data, token);
    if (!sessionUser.id) {
      throw new Error("تعذر قراءة معرّف المستخدم من استجابة تسجيل الدخول.");
    }

    localStorage.setItem(ACCESS_TOKEN_KEY, token);
    localStorage.setItem(SESSION_USER_KEY, JSON.stringify(sessionUser));
    if (data.expiresAt) {
      localStorage.setItem(TOKEN_EXPIRES_AT_KEY, data.expiresAt);
    } else {
      localStorage.removeItem(TOKEN_EXPIRES_AT_KEY);
    }
    setAccessToken(token);
    setUser(sessionUser);
    return sessionUser;
  }, []);

  useEffect(() => {
    function handleUnauthorized() {
      clearSession();
      if (location.pathname !== "/login") {
        navigate("/login", {
          replace: true,
          state: { from: location.pathname },
        });
      }
    }

    window.addEventListener("khub:unauthorized", handleUnauthorized);
    return () =>
      window.removeEventListener("khub:unauthorized", handleUnauthorized);
  }, [clearSession, location.pathname, navigate]);

  const login = useCallback(async ({ email, password }) => {
    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail || !password) {
      throw new Error("اكتب الإيميل والباسورد.");
    }

    setIsLoading(true);
    try {
      const data = await apiRequest("/api/auth/login", {
        method: "POST",
        body: { email: normalizedEmail, password },
      });
      return saveSession(data);
    } finally {
      setIsLoading(false);
    }
  }, [saveSession]);

  const register = useCallback(async (userData) => {
    const fullName = String(userData.fullName ?? userData.name ?? "").trim();
    const email = normalizeEmail(userData.email);
    const password = String(userData.password ?? "");
    const phoneNumber = String(userData.phoneNumber ?? userData.phone ?? "").trim();

    if (!fullName || !email || !password || !phoneNumber) {
      throw new Error("كمّل الاسم والإيميل ورقم الموبايل والباسورد.");
    }

    setIsLoading(true);
    try {
      const data = await apiRequest("/api/auth/register", {
        method: "POST",
        body: { fullName, email, password, phoneNumber },
      });
      return saveSession(data);
    } finally {
      setIsLoading(false);
    }
  }, [saveSession]);

  const logout = useCallback(() => {
    clearSession();
  }, [clearSession]);

  const isAuthenticated = Boolean(user && accessToken);
  const isAdmin = hasRole(user, "Admin");

  const value = useMemo(() => ({
    user,
    accessToken,
    login,
    register,
    logout,
    isAdmin,
    isAuthenticated,
    isLoading,
    isDemoMode: false,
  }), [accessToken, isAdmin, isAuthenticated, isLoading, login, logout, register, user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}
