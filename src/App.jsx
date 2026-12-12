import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { GuestOnlyRoute, ProtectedRoute } from './components/auth/ProtectedRoute';
import DashboardLayout from './components/layout/DashboardLayout';
import LoadingSkeleton from './components/common/LoadingSkeleton';

const LandingPage = lazy(() => import('./pages/LandingPage'));
const LoginPage = lazy(() => import('./pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('./pages/auth/ForgotPasswordPage'));
const DashboardPage = lazy(() => import('./pages/dashboard/DashboardPage'));
const TransactionsPage = lazy(() => import('./pages/dashboard/TransactionsPage'));
const BudgetStudioPage = lazy(() => import('./pages/dashboard/BudgetStudioPage'));
const DigitalTwinPage = lazy(() => import('./pages/dashboard/DigitalTwinPage'));
const SimulatorPage = lazy(() => import('./pages/dashboard/SimulatorPage'));
const AssistantPage = lazy(() => import('./pages/dashboard/AssistantPage'));
const ForecastPage = lazy(() => import('./pages/dashboard/ForecastPage'));
const DocumentsPage = lazy(() => import('./pages/dashboard/DocumentsPage'));
const ReportsPage = lazy(() => import('./pages/dashboard/ReportsPage'));
const AnalyticsPage = lazy(() => import('./pages/dashboard/AnalyticsPage'));
const SpendingPatternsPage = lazy(() => import('./pages/dashboard/SpendingPatternsPage'));
const ComparisonsPage = lazy(() => import('./pages/dashboard/ComparisonsPage'));
const ConnectedAccountsPage = lazy(() => import('./pages/dashboard/ConnectedAccountsPage'));
const SettingsPage = lazy(() => import('./pages/dashboard/SettingsPage'));

function RouteLoader() {
  return (
    <div className="min-h-screen bg-[#F7F9FC] dark:bg-[#0B1210] p-6 flex items-center justify-center">
      <div className="max-w-lg w-full">
        <LoadingSkeleton rows={5} />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Suspense fallback={<RouteLoader />}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route
              path="/login"
              element={
                <GuestOnlyRoute>
                  <LoginPage />
                </GuestOnlyRoute>
              }
            />
            <Route
              path="/register"
              element={
                <GuestOnlyRoute>
                  <RegisterPage />
                </GuestOnlyRoute>
              }
            />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />

            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardPage />} />
              <Route path="transactions" element={<TransactionsPage />} />
              <Route path="budget" element={<BudgetStudioPage />} />
              <Route path="digital-twin" element={<DigitalTwinPage />} />
              <Route path="simulator" element={<SimulatorPage />} />
              <Route path="assistant" element={<AssistantPage />} />
              <Route path="forecast" element={<ForecastPage />} />
              <Route path="documents" element={<DocumentsPage />} />
              <Route path="reports" element={<ReportsPage />} />
              <Route path="analytics" element={<AnalyticsPage />} />
              <Route path="patterns" element={<SpendingPatternsPage />} />
              <Route path="comparisons" element={<ComparisonsPage />} />
              <Route path="connected-accounts" element={<ConnectedAccountsPage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AppProvider>
  );
}
