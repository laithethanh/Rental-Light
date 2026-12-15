import { Navigate, Route, Routes } from "react-router-dom";
import { LandlordLayout } from "./components/landlord-layout";
import { LoginPage } from "./pages/login-page";
import { RegisterPage } from "./pages/register-page";
import { SubscriptionBillingPage } from "./pages/subscription-billing-page";

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route element={<LandlordLayout />}>
        <Route index element={<SubscriptionBillingPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
