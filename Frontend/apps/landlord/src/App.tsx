import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import { RegisterFlowProvider } from "./components/auth/register-flow-context";
import { LandlordLayout } from "./components/landlord-layout";
import { BankAccountsPage } from "./pages/bank-accounts-page";
import { BillDetailPage } from "./pages/bill-detail-page";
import { BillsPage } from "./pages/bills-page";
import { ListingPackagesPage } from "./pages/listing-packages-page";
import { ListingPaymentResultPage } from "./pages/listing-payment-result-page";
import { ListingsPage } from "./pages/listings-page";
import { ListingWizardPage } from "./pages/listing-wizard-page";
import { ContractDetailPage } from "./pages/contract-detail-page";
import { ContractEditPage } from "./pages/contract-edit-page";
import { ContractWizardPage } from "./pages/contract-wizard-page";
import { ContractSettlementPage } from "./pages/contract-settlement-page";
import { ContractsPage } from "./pages/contracts-page";
import { MaintenancePage } from "./pages/maintenance-page";
import { MoveOutsPage } from "./pages/move-outs-page";
import { SettlementsPage } from "./pages/settlements-page";
import { DashboardPage } from "./pages/dashboard-page";
import { DepositsPage } from "./pages/deposits-page";
import { HouseWorkspacePage } from "./pages/house-workspace-page";
import { HousesPage } from "./pages/houses-page";
import { NotificationsPage } from "./pages/notifications-page";
import { PaymentReceiptPage } from "./pages/payment-receipt-page";
import { PaymentsPage } from "./pages/payments-page";
import { PayoutsPage } from "./pages/payouts-page";
import { ProfilePage } from "./pages/profile-page";
import { ReviewsPage } from "./pages/reviews-page";
import { ReceivablesPage } from "./pages/receivables-page";
import { RequestsPage } from "./pages/requests-page";
import { SettingsPage } from "./pages/settings-page";
import { ForgotPasswordPage } from "./pages/forgot-password-page";
import { LoginPage } from "./pages/login-page";
import { MeterReadingsPage } from "./pages/meter-readings-page";
import { RegisterPage } from "./pages/register-page";
import { RegisterVerifyPage } from "./pages/register-verify-page";
import { ResetPasswordPage } from "./pages/reset-password-page";
import { SubscriptionBillingPage } from "./pages/subscription-billing-page";
import { SubscriptionPaymentResultPage } from "./pages/subscription-payment-result-page";

function RegisterFlowLayout() {
  return (
    <RegisterFlowProvider>
      <Outlet />
    </RegisterFlowProvider>
  );
}

export default function App() {
  return (
    <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<RegisterFlowLayout />}>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/register/verify" element={<RegisterVerifyPage />} />
        </Route>
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route
          path="/subscription/payment-result"
          element={<SubscriptionPaymentResultPage />}
        />
        <Route
          path="/listings/payment-result"
          element={<ListingPaymentResultPage />}
        />

        <Route element={<LandlordLayout />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />

          <Route path="requests" element={<RequestsPage />} />
          <Route path="deposits" element={<DepositsPage />} />
          <Route path="contracts" element={<ContractsPage />} />
          <Route path="contracts/new" element={<ContractWizardPage />} />
          <Route path="contracts/:contractId" element={<ContractDetailPage />} />
          <Route
            path="contracts/:contractId/edit"
            element={<ContractEditPage />}
          />
          <Route
            path="contracts/:contractId/settlement"
            element={<ContractSettlementPage />}
          />
          <Route path="bills" element={<BillsPage />} />
          <Route path="bills/:billId" element={<BillDetailPage />} />
          <Route path="meter-readings" element={<MeterReadingsPage />} />
          <Route path="receivables" element={<ReceivablesPage />} />
          <Route path="payments" element={<PaymentsPage />} />
          <Route
            path="payments/:paymentId/receipt"
            element={<PaymentReceiptPage />}
          />
          <Route path="maintenance" element={<MaintenancePage />} />
          <Route path="move-outs" element={<MoveOutsPage />} />
          <Route path="settlements" element={<SettlementsPage />} />
          <Route path="reviews" element={<ReviewsPage />} />

          <Route path="houses" element={<HousesPage />} />
          <Route path="houses/:houseId/requests" element={<RequestsPage />} />
          <Route path="houses/:houseId/deposits" element={<DepositsPage />} />
          <Route path="houses/:houseId/contracts" element={<ContractsPage />} />
          <Route
            path="houses/:houseId/contracts/new"
            element={<ContractWizardPage />}
          />
          <Route
            path="houses/:houseId/contracts/:contractId"
            element={<ContractDetailPage />}
          />
          <Route
            path="houses/:houseId/contracts/:contractId/edit"
            element={<ContractEditPage />}
          />
          <Route
            path="houses/:houseId/contracts/:contractId/settlement"
            element={<ContractSettlementPage />}
          />
          <Route path="houses/:houseId/bills" element={<BillsPage />} />
          <Route
            path="houses/:houseId/bills/:billId"
            element={<BillDetailPage />}
          />
          <Route
            path="houses/:houseId/meter-readings"
            element={<MeterReadingsPage />}
          />
          <Route
            path="houses/:houseId/receivables"
            element={<ReceivablesPage />}
          />
          <Route
            path="houses/:houseId/payments"
            element={<PaymentsPage />}
          />
          <Route
            path="houses/:houseId/maintenance"
            element={<MaintenancePage />}
          />
          <Route
            path="houses/:houseId/move-outs"
            element={<MoveOutsPage />}
          />
          <Route
            path="houses/:houseId/settlements"
            element={<SettlementsPage />}
          />
          <Route
            path="houses/:houseId/reviews"
            element={<ReviewsPage />}
          />
          <Route path="houses/:houseId" element={<HouseWorkspacePage />} />
          <Route
            path="houses/:houseId/:section"
            element={<HouseWorkspacePage />}
          />

          <Route path="listings" element={<ListingsPage />} />
          <Route path="listings/new" element={<ListingWizardPage />} />
          <Route
            path="listings/:listingId/edit"
            element={<ListingWizardPage />}
          />
          <Route
            path="listings/:listingId"
            element={<ListingWizardPage />}
          />
          <Route
            path="listing-orders"
            element={<Navigate to="/listings" replace />}
          />
          <Route path="listing-packages" element={<ListingPackagesPage />} />

          <Route path="subscription" element={<SubscriptionBillingPage />} />
          <Route path="payouts" element={<PayoutsPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="bank-accounts" element={<BankAccountsPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
  );
}
