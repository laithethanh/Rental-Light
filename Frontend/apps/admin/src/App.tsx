import { PERMISSION_CODES } from "@repo/types";
import { Route, Routes } from "react-router-dom";
import { AdminShell } from "./components/admin-shell";
import { RequirePermission } from "./components/require-permission";
import { ActivityLogsPage } from "./pages/activity-logs-page";
import { AdminOperationsPage } from "./pages/admin-operations-page";
import { AdminOrdersPage } from "./pages/admin-orders-page";
import { AdminPackagesPage } from "./pages/admin-packages-page";
import { AdminSubscriptionInvoicesPage } from "./pages/admin-subscription-invoices-page";
import { AdminSubscriptionsPage } from "./pages/admin-subscriptions-page";
import { DashboardPage } from "./pages/dashboard-page";
import {
  PaymentRefundsPage,
  PayoutRecoveriesPage,
  PayoutsPage,
} from "./pages/finance-pages";
import { HouseDetailPage } from "./pages/house-detail-page";
import { HousesPage } from "./pages/houses-page";
import { LandlordApplicationDetailPage } from "./pages/landlord-application-detail-page";
import { LandlordApplicationsPage } from "./pages/landlord-applications-page";
import { ListingDetailPage } from "./pages/listing-detail-page";
import { ListingsPage } from "./pages/listings-page";
import { LoginPage } from "./pages/login-page";
import { NotFoundPage } from "./pages/not-found-page";
import { ReportDetailPage } from "./pages/report-detail-page";
import { ReportsPage } from "./pages/reports-page";
import { AdminReviewsPage } from "./pages/reviews-page";
import { RolesPage } from "./pages/roles-page";
import { SettingsPage } from "./pages/settings-page";
import { UserDetailPage } from "./pages/user-detail-page";
import { UsersPage } from "./pages/users-page";

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<AdminShell />}>
        <Route
          index
          element={
            <RequirePermission code={PERMISSION_CODES.SYSTEM_REPORT_VIEW}>
              <DashboardPage />
            </RequirePermission>
          }
        />
        <Route
          path="users"
          element={
            <RequirePermission code={PERMISSION_CODES.ACCOUNTS_VIEW}>
              <UsersPage />
            </RequirePermission>
          }
        />
        <Route
          path="users/:userId"
          element={
            <RequirePermission code={PERMISSION_CODES.ACCOUNTS_VIEW}>
              <UserDetailPage />
            </RequirePermission>
          }
        />
        <Route
          path="roles"
          element={
            <RequirePermission code={PERMISSION_CODES.ROLE_VIEW}>
              <RolesPage />
            </RequirePermission>
          }
        />
        <Route
          path="landlord-applications"
          element={
            <RequirePermission code={PERMISSION_CODES.ACCOUNTS_KYC_APPROVE}>
              <LandlordApplicationsPage />
            </RequirePermission>
          }
        />
        <Route
          path="landlord-applications/:userId"
          element={
            <RequirePermission code={PERMISSION_CODES.ACCOUNTS_KYC_APPROVE}>
              <LandlordApplicationDetailPage />
            </RequirePermission>
          }
        />
        <Route
          path="houses"
          element={
            <RequirePermission code={PERMISSION_CODES.HOUSE_REVIEW}>
              <HousesPage />
            </RequirePermission>
          }
        />
        <Route
          path="houses/:houseId"
          element={
            <RequirePermission code={PERMISSION_CODES.HOUSE_REVIEW}>
              <HouseDetailPage />
            </RequirePermission>
          }
        />
        <Route
          path="listings"
          element={
            <RequirePermission code={PERMISSION_CODES.LISTING_MODERATE}>
              <ListingsPage />
            </RequirePermission>
          }
        />
        <Route
          path="listings/:listingId"
          element={
            <RequirePermission code={PERMISSION_CODES.LISTING_MODERATE}>
              <ListingDetailPage />
            </RequirePermission>
          }
        />
        <Route
          path="orders"
          element={
            <RequirePermission code={PERMISSION_CODES.LISTING_MODERATE}>
              <AdminOrdersPage />
            </RequirePermission>
          }
        />
        <Route
          path="packages"
          element={
            <RequirePermission code={PERMISSION_CODES.LISTING_PRICE_MANAGE}>
              <AdminPackagesPage />
            </RequirePermission>
          }
        />
        <Route
          path="subscriptions"
          element={
            <RequirePermission code={PERMISSION_CODES.SUBSCRIPTION_MANAGE}>
              <AdminSubscriptionsPage />
            </RequirePermission>
          }
        />
        <Route
          path="subscription-invoices"
          element={
            <RequirePermission code={PERMISSION_CODES.SUBSCRIPTION_MANAGE}>
              <AdminSubscriptionInvoicesPage />
            </RequirePermission>
          }
        />
        <Route
          path="payment-refunds"
          element={
            <RequirePermission code={PERMISSION_CODES.PAYMENT_REFUND}>
              <PaymentRefundsPage />
            </RequirePermission>
          }
        />
        <Route
          path="payouts"
          element={
            <RequirePermission code={PERMISSION_CODES.PAYOUT_VIEW}>
              <PayoutsPage />
            </RequirePermission>
          }
        />
        <Route
          path="payout-recoveries"
          element={
            <RequirePermission code={PERMISSION_CODES.PAYOUT_VIEW}>
              <PayoutRecoveriesPage />
            </RequirePermission>
          }
        />
        <Route
          path="payments"
          element={
            <RequirePermission code={PERMISSION_CODES.PAYMENT_VIEW}>
              <AdminOperationsPage resource="payments" />
            </RequirePermission>
          }
        />
        <Route
          path="contracts"
          element={
            <RequirePermission code={PERMISSION_CODES.CONTRACT_VIEW}>
              <AdminOperationsPage resource="contracts" />
            </RequirePermission>
          }
        />
        <Route
          path="deposits"
          element={
            <RequirePermission code={PERMISSION_CODES.DEPOSIT_VIEW}>
              <AdminOperationsPage resource="deposits" />
            </RequirePermission>
          }
        />
        <Route
          path="settlements"
          element={
            <RequirePermission code={PERMISSION_CODES.CONTRACT_VIEW}>
              <AdminOperationsPage resource="settlements" />
            </RequirePermission>
          }
        />
        <Route
          path="maintenance"
          element={
            <RequirePermission code={PERMISSION_CODES.MAINTENANCE_VIEW}>
              <AdminOperationsPage resource="maintenance" />
            </RequirePermission>
          }
        />
        <Route
          path="bills"
          element={
            <RequirePermission code={PERMISSION_CODES.BILL_VIEW}>
              <AdminOperationsPage resource="bills" />
            </RequirePermission>
          }
        />
        <Route
          path="reports"
          element={
            <RequirePermission code={PERMISSION_CODES.REPORT_MODERATE}>
              <ReportsPage />
            </RequirePermission>
          }
        />
        <Route
          path="reports/:reportId"
          element={
            <RequirePermission code={PERMISSION_CODES.REPORT_MODERATE}>
              <ReportDetailPage />
            </RequirePermission>
          }
        />
        <Route
          path="reviews"
          element={
            <RequirePermission code={PERMISSION_CODES.REVIEW_MODERATE}>
              <AdminReviewsPage />
            </RequirePermission>
          }
        />
        <Route
          path="activity-logs"
          element={
            <RequirePermission code={PERMISSION_CODES.SYSTEM_LOG_VIEW}>
              <ActivityLogsPage />
            </RequirePermission>
          }
        />
        <Route
          path="settings"
          element={
            <RequirePermission code={PERMISSION_CODES.SYSTEM_SETTINGS}>
              <SettingsPage />
            </RequirePermission>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
