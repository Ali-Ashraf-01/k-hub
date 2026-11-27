import { Navigate, useLocation } from "react-router-dom";
import { hasRole, useAuth } from "../context/AuthContext.jsx";

export default function CoachRoute({ children }) {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        state={{ from: `${location.pathname}${location.search}${location.hash}` }}
        replace
      />
    );
  }

  if (!hasRole(user, "Coach")) {
    return <Navigate to="/" replace />;
  }

  return children;
}
