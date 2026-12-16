import { ToastProvider } from "@repo/ui";
import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import { RegisterFlowProvider } from "./components/auth/register-flow-context";
import { LandlordLayout } from "./components/landlord-layout";
import { BankAccountsPage } from "./pages/bank-accounts-page";
import { ConsolePlaceholderPage } from "./pages/console-placeholder-page";
import { DashboardPage } from "./pages/dashboard-page";
import { DepositsPage } from "./pages/deposits-page";
import { HouseWorkspacePage } from "./pages/house-workspace-page";
import { HousesPage } from "./pages/houses-page";
import { NotificationsPage } from "./pages/notifications-page";
import { ProfilePage } from "./pages/profile-page";
import { RequestsPage } from "./pages/requests-page";
import { SettingsPage } from "./pages/settings-page";
import { ForgotPasswordPage } from "./pages/forgot-password-page";
import { LoginPage } from "./pages/login-page";
import { RegisterPage } from "./pages/register-page";
import { RegisterVerifyPage } from "./pages/register-verify-page";
import { ResetPasswordPage } from "./pages/reset-password-page";
import { SubscriptionBillingPage } from "./pages/subscription-billing-page";

function RegisterFlowLayout() {
  return (
    <RegisterFlowProvider>
      <Outlet />
    </RegisterFlowProvider>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<RegisterFlowLayout />}>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/register/verify" element={<RegisterVerifyPage />} />
        </Route>
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        <Route element={<LandlordLayout />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />

          <Route path="requests" element={<RequestsPage />} />
          <Route path="deposits" element={<DepositsPage />} />
          <Route path="contracts" element={<ConsolePlaceholderPage />} />
          <Route path="bills" element={<ConsolePlaceholderPage />} />
          <Route path="receivables" element={<ConsolePlaceholderPage />} />
          <Route path="payments" element={<ConsolePlaceholderPage />} />
          <Route path="maintenance" element={<ConsolePlaceholderPage />} />
          <Route path="move-outs" element={<ConsolePlaceholderPage />} />
          <Route path="settlements" element={<ConsolePlaceholderPage />} />

          <Route path="houses" element={<HousesPage />} />
          <Route path="houses/:houseId/requests" element={<RequestsPage />} />
          <Route path="houses/:houseId/deposits" element={<DepositsPage />} />
          <Route path="houses/:houseId" element={<HouseWorkspacePage />} />
          <Route
            path="houses/:houseId/:section"
            element={<HouseWorkspacePage />}
          />

          <Route path="listings" element={<ConsolePlaceholderPage />} />
          <Route path="listing-orders" element={<ConsolePlaceholderPage />} />
          <Route path="listing-packages" element={<ConsolePlaceholderPage />} />

          <Route path="subscription" element={<SubscriptionBillingPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="bank-accounts" element={<BankAccountsPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </ToastProvider>
  );
}
