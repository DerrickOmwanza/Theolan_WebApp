import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext.jsx';

/**
 * 403 page.
 *
 * Deliberately offers a way FORWARD, not just "Back to Home". A signed-in user
 * who lands here has almost always followed a link meant for the other role,
 * and sending them to the public homepage strands them — pressing the browser
 * back button just returns them to the page that refused them, which is exactly
 * how this read as an inescapable loop during testing.
 *
 * The destination is role-aware, so the button always leads somewhere the
 * current user can actually open.
 */
export default function ForbiddenPage() {
  const { user, isAuthenticated } = useAuth();
  const dashboard = user?.role === 'admin' ? '/admin' : '/orders';

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] px-4">
      <h1 className="text-8xl font-heading font-bold text-charcoal-600 mb-4">403</h1>
      <h2 className="text-2xl font-heading font-semibold text-warmwhite mb-2">Access Denied</h2>
      <p className="text-silver-400 mb-8 text-center max-w-md">
        {isAuthenticated
          ? 'This page belongs to a different kind of account. Your own dashboard is below.'
          : "You don't have permission to access this page."}
      </p>

      <div className="flex flex-col sm:flex-row gap-3">
        {isAuthenticated && (
          <Link to={dashboard} className="btn-primary">
            Go to my dashboard
          </Link>
        )}
        <Link to="/" className={isAuthenticated ? 'btn-ghost' : 'btn-primary'}>
          Back to Home
        </Link>
      </div>
    </div>
  );
}
