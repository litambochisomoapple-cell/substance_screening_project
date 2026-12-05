// router.jsx - builds the routes from config/navigation.js.
import { lazy } from 'react';
import { createBrowserRouter, Navigate, useLocation, useRouteError } from 'react-router';
import { HIDDEN_ROUTES, NAV_ITEMS } from './config/navigation';
import { useAuth } from './context/AuthContext';
import AppLayout from './components/layout/AppLayout';
import LoginPage from './pages/LoginPage';
import { EmptyState, ErrorState } from './components/ui';

// Only signed-in users get past this point.
function RequireAuth({ children }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

// Hides a page from roles that may not use it (the API enforces the same rule).
function RequireRole({ roles, children }) {
  const { hasRole } = useAuth();
  if (roles && !hasRole(...roles)) {
    return <EmptyState title="You do not have access to this page" hint="Ask an administrator if you need it." />;
  }
  return children;
}

// Shown if a page crashes or its code file cannot be downloaded (e.g. after a redeploy).
function RouteError() {
  const error = useRouteError();
  return (
    <div className="mx-auto max-w-lg p-10">
      <ErrorState error={{ message: error?.message || 'This page failed to load.' }} onRetry={() => window.location.reload()} />
    </div>
  );
}

function toRoute({ path, load, roles }) {
  const Page = lazy(load);
  return {
    path,
    element: <RequireRole roles={roles}><Page /></RequireRole>,
  };
}

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  {
    element: <RequireAuth><AppLayout /></RequireAuth>,
    errorElement: <RouteError />,
    children: [
      ...[...NAV_ITEMS, ...HIDDEN_ROUTES].map(toRoute),
      { path: '*', element: <EmptyState title="Page not found" hint="Use the menu on the left." /> },
    ],
  },
]);
