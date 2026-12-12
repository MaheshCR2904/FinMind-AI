import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppProvider } from '../context/AppContext';
import { GuestOnlyRoute, ProtectedRoute } from '../components/auth/ProtectedRoute';
import DashboardLayout from '../components/layout/DashboardLayout';
import LandingPage from '../pages/LandingPage';
import LoginPage from '../pages/auth/LoginPage';
import RegisterPage from '../pages/auth/RegisterPage';
import DashboardPage from '../pages/dashboard/DashboardPage';
import TransactionsPage from '../pages/dashboard/TransactionsPage';
import BudgetStudioPage from '../pages/dashboard/BudgetStudioPage';
import DigitalTwinPage from '../pages/dashboard/DigitalTwinPage';
import SimulatorPage from '../pages/dashboard/SimulatorPage';
import AssistantPage from '../pages/dashboard/AssistantPage';
import ForecastPage from '../pages/dashboard/ForecastPage';
import DocumentsPage from '../pages/dashboard/DocumentsPage';
import ReportsPage from '../pages/dashboard/ReportsPage';
import SettingsPage from '../pages/dashboard/SettingsPage';
import AnalyticsPage from '../pages/dashboard/AnalyticsPage';
import SpendingPatternsPage from '../pages/dashboard/SpendingPatternsPage';
import ComparisonsPage from '../pages/dashboard/ComparisonsPage';
import ConnectedAccountsPage from '../pages/dashboard/ConnectedAccountsPage';

function renderAtRoute(initialEntry, { authenticated = true } = {}) {
  if (authenticated) {
    localStorage.setItem('finmind_auth_token', 'test_token');
  } else {
    localStorage.removeItem('finmind_auth_token');
    sessionStorage.clear();
  }

  return render(
    <AppProvider>
      <MemoryRouter initialEntries={[initialEntry]}>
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
        </Routes>
      </MemoryRouter>
    </AppProvider>
  );
}

describe('FinMind AI Screens Integration', () => {
  it('renders Landing Page with hero headline and CTA', () => {
    renderAtRoute('/');
    expect(
      screen.getByRole('heading', { name: /Take Control of Your Financial Future\./i })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Get Started/i })).toBeInTheDocument();
  });

  it('validates Login Page inputs when unauthenticated', async () => {
    renderAtRoute('/login', { authenticated: false });
    expect(screen.getByText(/Welcome back/i)).toBeInTheDocument();
    const emailInput = screen.getByPlaceholderText('you@gmail.com');
    fireEvent.change(emailInput, { target: { value: 'invalid-email' } });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));
    expect(await screen.findByText(/valid.*email address/i)).toBeInTheDocument();
  });

  it('redirects unauthenticated users away from protected dashboard routes to login', async () => {
    renderAtRoute('/dashboard', { authenticated: false });
    expect(await screen.findByText(/Welcome back/i)).toBeInTheDocument();
  });

  it('redirects authenticated users away from /login to /dashboard', async () => {
    renderAtRoute('/login', { authenticated: true });
    expect(await screen.findByRole('heading', { name: /Mahesh!/i })).toBeInTheDocument();
  });

  it('renders Main Dashboard with personalized greeting and ₹30,000 / ₹18,000 / ₹12,000 / ₹8,000 KPIs', async () => {
    renderAtRoute('/dashboard');
    expect(await screen.findByRole('heading', { name: /Mahesh!/i })).toBeInTheDocument();
    expect(screen.getByText('₹30,000')).toBeInTheDocument();
    expect(screen.getByText('₹18,000')).toBeInTheDocument();
    expect(screen.getByText('₹12,000')).toBeInTheDocument();
    expect(screen.getByText('₹8,000')).toBeInTheDocument();
    expect(screen.getByText(/shopping expenses increased by 18%/i)).toBeInTheDocument();
  });

  it('renders Transactions page and supports adding a new transaction via modal', async () => {
    renderAtRoute('/dashboard/transactions');
    expect(await screen.findByText('Transaction Ledger')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Add Expense/i }));
    expect(screen.getByText('New Transaction')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Fresh Basket Groceries/i), {
      target: { value: 'Test Pharmacy Purchase' },
    });
    fireEvent.change(screen.getByPlaceholderText('1500'), { target: { value: '450' } });
    fireEvent.click(screen.getByRole('button', { name: /Add Transaction/i }));

    await waitFor(() => {
      expect(screen.getByText('Test Pharmacy Purchase')).toBeInTheDocument();
    });
  });

  it('renders AI Budget Studio and regenerates budget proposal', async () => {
    renderAtRoute('/dashboard/budget');
    expect(await screen.findByText('Editable Category Allocations')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Generate My AI Budget/i }));
    expect(await screen.findByText(/Budget proposal updated/i)).toBeInTheDocument();
  });

  it('renders Financial Digital Twin with non-double-counted balances and AI explanation', async () => {
    renderAtRoute('/dashboard/digital-twin');
    expect(await screen.findByText('Understand Your Financial Position')).toBeInTheDocument();
    expect(screen.getByText('₹42,000')).toBeInTheDocument();
    expect(screen.getByText('₹7,000')).toBeInTheDocument();
  });

  it('renders What-If Simulator and runs preset scenario calculation', async () => {
    renderAtRoute('/dashboard/simulator');
    expect(await screen.findByText('Simulation Variables')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Rent \+₹2,000/i }));
    const matches = await screen.findAllByText('₹10,000');
    expect(matches.length).toBeGreaterThan(0);
  });

  it('renders AI Assistant, Forecast, Documents, Reports, and Settings screens cleanly', async () => {
    const routes = [
      { path: '/dashboard/assistant', text: /Chat History/i },
      { path: '/dashboard/forecast', text: /Predicted Next-Month Expenses/i },
      { path: '/dashboard/documents', text: /Drop your bank statement here/i },
      { path: '/dashboard/reports', text: /Financial Intelligence Report/i },
      { path: '/dashboard/settings', text: /Settings & Preferences/i },
    ];

    for (const r of routes) {
      const { unmount } = renderAtRoute(r.path);
      expect(await screen.findByText(r.text)).toBeInTheDocument();
      unmount();
    }
  });

  it('creates a new savings goal from the Dashboard SavingsProgressCard modal', async () => {
    renderAtRoute('/dashboard');
    expect(await screen.findByRole('heading', { name: /Mahesh!/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /New Goal/i }));
    expect(screen.getByText('New Savings Goal')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/New Laptop or Emergency Reserve/i), {
      target: { value: 'New Laptop' },
    });
    fireEvent.change(screen.getByPlaceholderText('75000'), { target: { value: '75000' } });
    fireEvent.change(screen.getByPlaceholderText('15000'), { target: { value: '15000' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Goal/i }));

    await waitFor(() => {
      expect(screen.getByText('New Laptop')).toBeInTheDocument();
    });
    expect(screen.getAllByText('Active').length).toBeGreaterThan(0);
    expect(screen.getByText('₹60,000')).toBeInTheDocument();
  });

  it('supports sorting transactions by amount on the Transactions page', async () => {
    renderAtRoute('/dashboard/transactions');
    expect(await screen.findByText('Transaction Ledger')).toBeInTheDocument();

    const sortSelect = screen.getByLabelText('Sort transactions');
    fireEvent.change(sortSelect, { target: { value: 'amount_desc' } });
    expect(sortSelect.value).toBe('amount_desc');

    fireEvent.change(sortSelect, { target: { value: 'amount_asc' } });
    expect(sortSelect.value).toBe('amount_asc');
  });

  it('renders Phase 5 Analytics, Spending Patterns & Recurring, and Comparisons pages cleanly', async () => {
    const phase5Routes = [
      { path: '/dashboard/analytics', text: /Advanced Financial Analytics/i },
      { path: '/dashboard/patterns', text: /Spending Pattern & Recurring Intelligence/i },
      { path: '/dashboard/comparisons', text: /Financial Comparison Engine/i },
      { path: '/dashboard/connected-accounts', text: /RBI Account Aggregator Compliance/i },
    ];

    for (const r of phase5Routes) {
      const { unmount } = renderAtRoute(r.path);
      expect(await screen.findByText(r.text)).toBeInTheDocument();
      unmount();
    }
  });

  it('auto-lowercases uppercase email input on Register Page', () => {
    renderAtRoute('/register', { authenticated: false });
    const emailInput = screen.getByPlaceholderText('you@gmail.com');
    fireEvent.change(emailInput, { target: { value: 'Mahesh@GMAIL.com' } });
    expect(emailInput.value).toBe('mahesh@gmail.com');
  });
});
