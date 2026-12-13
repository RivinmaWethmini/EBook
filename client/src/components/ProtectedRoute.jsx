import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children }) {
  const { isAuthenticated, authLoading } = useAuth();
  const location = useLocation();

  if (authLoading) {
    return <div className="loading-state">Checking your session...</div>;
  }

  if (!isAuthenticated) {
    const nextPath = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/login?next=${nextPath}`} replace />;
  }

  return children;
}
