import { Navigate, Route, Routes } from "react-router-dom";
import { AdminLayout } from "./components/admin-layout";
import { ListingsPage } from "./pages/listings-page";
import { LoginPage } from "./pages/login-page";
import { OrdersPage } from "./pages/orders-page";
import { PackagesPage } from "./pages/packages-page";
import { SettingsPage } from "./pages/settings-page";
import { SubscriptionInvoicesPage } from "./pages/subscription-invoices-page";
import { SubscriptionsPage } from "./pages/subscriptions-page";

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<AdminLayout />}>
        <Route index element={<Navigate to="/listings" replace />} />
        <Route path="/listings" element={<ListingsPage />} />
        <Route path="/orders" element={<OrdersPage />} />
        <Route path="/packages" element={<PackagesPage />} />
        <Route path="/subscriptions" element={<SubscriptionsPage />} />
        <Route
          path="/subscription-invoices"
          element={<SubscriptionInvoicesPage />}
        />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/listings" replace />} />
    </Routes>
  );
}
