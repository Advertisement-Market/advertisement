import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import { ROUTES } from '@/lib/routes';
import { Landing } from '@/pages/Landing/Landing';
import { AdvertiserHome } from '@/pages/AdvertiserHome/AdvertiserHome';
import { AdvertiserRegister } from '@/pages/AdvertiserRegister/AdvertiserRegister';
import { OwnerHome } from '@/pages/OwnerHome/OwnerHome';
import { OwnerRegister } from '@/pages/OwnerRegister/OwnerRegister';
import { AgencyHome } from '@/pages/AgencyHome/AgencyHome';
import { AgencyRegister } from '@/pages/AgencyRegister/AgencyRegister';
import { Browse } from '@/pages/Browse/Browse';
import { BrowseAgencies } from '@/pages/BrowseAgencies/BrowseAgencies';
import { AdvertiserDashboard } from '@/pages/AdvertiserDashboard/AdvertiserDashboard';
import { NewCampaignBrief } from '@/pages/NewCampaignBrief/NewCampaignBrief';
import { OwnerDashboard } from '@/pages/OwnerDashboard/OwnerDashboard';
import { NewBillboardListing } from '@/pages/NewBillboardListing/NewBillboardListing';
import { AgencyDashboard } from '@/pages/AgencyDashboard/AgencyDashboard';
import { ComingSoon } from '@/pages/_stubs/ComingSoon';
import { ProtectedRoute } from './ProtectedRoute';

// TEMPORARY: dev-team review shortcut while no Admin Panel exists. Remove when Admin Panel ships.
const DevReviewPage =
  import.meta.env.DEV || import.meta.env.VITE_DEV_REVIEW_ENABLED === 'true'
    ? lazy(() => import('@/pages/DevReview/DevReviewPage'))
    : null;

/**
 * Application route table (clean paths).
 * Only the landing page is fully built in Phase 1; the remaining routes render a
 * ComingSoon placeholder so navigation and links resolve end-to-end.
 */
export function AppRoutes() {
  return (
    <Routes>
      <Route path={ROUTES.home} element={<Landing />} />

      <Route path={ROUTES.advertisers} element={<AdvertiserHome />} />
      <Route path={ROUTES.owners} element={<OwnerHome />} />
      <Route path={ROUTES.agencies} element={<AgencyHome />} />

      <Route path={ROUTES.advertiserRegister} element={<AdvertiserRegister />} />
      <Route path={ROUTES.ownerRegister} element={<OwnerRegister />} />
      <Route path={ROUTES.agencyRegister} element={<AgencyRegister />} />

      <Route
        path={ROUTES.advertiserDashboard}
        element={
          <ProtectedRoute role="ADVERTISER" redirectTo={ROUTES.advertisers}>
            <AdvertiserDashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path={ROUTES.newCampaignBrief}
        element={
          <ProtectedRoute role="ADVERTISER" redirectTo={ROUTES.advertisers}>
            <NewCampaignBrief />
          </ProtectedRoute>
        }
      />
      <Route
        path={ROUTES.editCampaignBriefPath}
        element={
          <ProtectedRoute role="ADVERTISER" redirectTo={ROUTES.advertisers}>
            <NewCampaignBrief />
          </ProtectedRoute>
        }
      />
      <Route
        path={ROUTES.ownerDashboard}
        element={
          <ProtectedRoute role="OWNER" redirectTo={ROUTES.owners}>
            <OwnerDashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path={ROUTES.newBillboardListing}
        element={
          <ProtectedRoute role="OWNER" redirectTo={ROUTES.owners}>
            <NewBillboardListing />
          </ProtectedRoute>
        }
      />
      <Route
        path={ROUTES.editBillboardListingPath}
        element={
          <ProtectedRoute role="OWNER" redirectTo={ROUTES.owners}>
            <NewBillboardListing />
          </ProtectedRoute>
        }
      />
      <Route path={ROUTES.agencyDashboard} element={<AgencyDashboard />} />

      <Route path={ROUTES.browse} element={<Browse />} />
      <Route path={ROUTES.browseAgencies} element={<BrowseAgencies />} />

      {(import.meta.env.DEV || import.meta.env.VITE_DEV_REVIEW_ENABLED === 'true') && (
        <Route
          path="/dev/review"
          element={
            <Suspense fallback={<div style={{ padding: 24 }}>Loading Dev Review…</div>}>
              <DevReviewPage />
            </Suspense>
          }
        />
      )}

      <Route path="*" element={<ComingSoon title="Page not found" />} />
    </Routes>
  );
}
