import { DASHBOARD_BY_ROLE, ROUTES } from '@/lib/routes';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/context/AuthContext';
import { useAuthModal } from '@/context/AuthModalContext';

export function CtaDark() {
  const { openRegister } = useAuthModal();
  const { isAuthenticated, user } = useAuth();
  const dashboardTo = user ? DASHBOARD_BY_ROLE[user.role] : undefined;

  return (
    <section className="cta-section">
      <span className="cta-eyebrow">Get Started Today</span>
      <h2 className="cta-title">
        India&apos;s billboards.
        <br />
        <em>One platform.</em>
      </h2>
      <p className="cta-sub">
        Free to search, compare, and shortlist. No account needed to browse.
      </p>
      <div className="cta-actions">
        <Button variant="amber" size="lg" to={ROUTES.browse}>
          Browse Billboards
        </Button>
        <Button variant="ghostDark" size="lg" to={ROUTES.browseAgencies}>
          Find an Agency
        </Button>
        {/* Signed-in users already have an account: send them to their dashboard
            instead of offering to create another one. */}
        {dashboardTo ? (
          <Button variant="ghostDark" size="lg" to={dashboardTo}>
            Open Dashboard
          </Button>
        ) : (
          !isAuthenticated && (
            <button className="btn-ghost-dark btn-lg" onClick={openRegister}>
              Create Free Account
            </button>
          )
        )}
      </div>
    </section>
  );
}
