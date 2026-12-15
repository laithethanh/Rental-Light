import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import { RegisterFlowProvider } from "./components/auth/register-flow-context";
import { LandlordLayout } from "./components/landlord-layout";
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
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RegisterFlowLayout />}>
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/register/verify" element={<RegisterVerifyPage />} />
      </Route>
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route element={<LandlordLayout />}>
        <Route index element={<SubscriptionBillingPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
