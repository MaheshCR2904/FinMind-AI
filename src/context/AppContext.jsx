import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_USER,
  INITIAL_AI_THREADS,
  MONTHS_TIMELINE,
  SAMPLE_DOCUMENTS,
  UPCOMING_PAYMENTS,
} from '../data/mockData';
import {
  authService,
  digitalTwinService,
  settingsService,
  simulatorService,
  transactionService,
} from '../services/financeService';
import {
  buildMonthlyTrendSeries,
  calculateDigitalTwinState,
  calculateExpenseForecast,
  calculateMonthlySummary,
} from '../utils/financialCalculations';
import { formatCurrency } from '../utils/formatters';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  // Theme state (Light primary, optional Dark)
  const [theme, setTheme] = useState(() => localStorage.getItem('finmind_theme') || 'light');

  // Auth state (auto-provision demo user if already logged in, or allow 1-click demo login)
  const [user, setUser] = useState(() => authService.getStoredUser() || DEFAULT_USER);
  const [isAuthenticated, setIsAuthenticated] = useState(() => Boolean(localStorage.getItem('finmind_auth_token')));

  // Core Financial State
  const [transactions, setTransactions] = useState([]);
  const [loadingTransactions, setLoadingTransactions] = useState(true);
  const [twinProfile, setTwinProfile] = useState(() => digitalTwinService.getInitialProfile());
  const [savingsGoal, setSavingsGoal] = useState(() => settingsService.getSavingsGoal());
  const [savedScenarios, setSavedScenarios] = useState(() => simulatorService.getSavedScenarios());
  const [settings, setSettings] = useState(() => settingsService.getSettings());
  const [documents, setDocuments] = useState(SAMPLE_DOCUMENTS);
  const [aiThreads, setAiThreads] = useState(INITIAL_AI_THREADS);
  const [activeThreadId, setActiveThreadId] = useState(INITIAL_AI_THREADS[0].id);
  const [upcomingPayments, setUpcomingPayments] = useState(UPCOMING_PAYMENTS);

  // Quick Floating Assistant drawer state
  const [assistantDrawerOpen, setAssistantDrawerOpen] = useState(false);

  // Global search query for top navbar
  const [globalSearch, setGlobalSearch] = useState('');

  // Apply theme class on root <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('finmind_theme', theme);
  }, [theme]);

  // Initial data load via service layer
  useEffect(() => {
    let active = true;
    setLoadingTransactions(true);
    transactionService.list().then((list) => {
      if (active) {
        setTransactions(list);
        setLoadingTransactions(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist transactions whenever changed (after initial load)
  useEffect(() => {
    if (!loadingTransactions) {
      transactionService.saveAll(transactions);
    }
  }, [transactions, loadingTransactions]);

  // Derived deterministic metrics for current month (2026-12)
  const currentMonthKey = '2026-12';
  const currentSummary = useMemo(
    () => calculateMonthlySummary(transactions, currentMonthKey),
    [transactions]
  );

  const prevSummary = useMemo(
    () => calculateMonthlySummary(transactions, '2026-11'),
    [transactions]
  );

  const trendSeries = useMemo(
    () => buildMonthlyTrendSeries(transactions, MONTHS_TIMELINE),
    [transactions]
  );

  const digitalTwinState = useMemo(
    () => calculateDigitalTwinState(twinProfile),
    [twinProfile]
  );

  const forecastData = useMemo(
    () => calculateExpenseForecast(trendSeries),
    [trendSeries]
  );

  const shoppingDeltaPct = useMemo(() => {
    const curr = currentSummary.categoryTotals?.Shopping || 0;
    const prev = prevSummary.categoryTotals?.Shopping || 0;
    if (prev === 0) return 0;
    return Math.round(((curr - prev) / prev) * 100);
  }, [currentSummary, prevSummary]);

  // Currency formatter bound to user's selected currency
  const formatMoney = (amountInInr, options) =>
    formatCurrency(amountInInr, settings.currency || 'INR', options);

  // Actions
  const toggleTheme = () => setTheme((t) => (t === 'light' ? 'dark' : 'light'));

  const login = async (credentials) => {
    const res = await authService.login(credentials);
    setUser(res.user);
    setIsAuthenticated(true);
    return res;
  };

  const register = async (payload) => {
    const res = await authService.register(payload);
    setUser(res.user);
    setIsAuthenticated(true);
    return res;
  };

  const loginDemo = async () => {
    return login({ email: DEFAULT_USER.email, password: 'demo-password' });
  };

  const logout = () => {
    authService.logout();
    setIsAuthenticated(false);
  };

  const addTransaction = async (tx) => {
    const created = await transactionService.create(tx);
    setTransactions((prev) => [created, ...prev]);
    return created;
  };

  const addTransactionsBulk = async (txList) => {
    const createdList = await Promise.all(txList.map((tx) => transactionService.create(tx)));
    setTransactions((prev) => [...createdList, ...prev]);
    return createdList;
  };

  const updateTransaction = async (id, patch) => {
    await transactionService.update(id, patch);
    setTransactions((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  };

  const deleteTransaction = async (id) => {
    await transactionService.remove(id);
    setTransactions((prev) => prev.filter((t) => t.id !== id));
  };

  const updateTwinProfile = async (nextProfile) => {
    setTwinProfile(nextProfile);
    await digitalTwinService.saveProfile(nextProfile);
  };

  const updateSavingsGoal = (nextGoal) => {
    setSavingsGoal(nextGoal);
    settingsService.saveSavingsGoal(nextGoal);
  };

  const addSavedScenario = async (scenario) => {
    const next = [scenario, ...savedScenarios];
    setSavedScenarios(next);
    await simulatorService.saveScenarios(next);
  };

  const deleteSavedScenario = async (id) => {
    const next = savedScenarios.filter((s) => s.id !== id);
    setSavedScenarios(next);
    await simulatorService.saveScenarios(next);
  };

  const updateSettings = async (patch) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    await settingsService.saveSettings(next);
  };

  const updateUserProfile = (patch) => {
    const next = { ...user, ...patch };
    setUser(next);
    localStorage.setItem('finmind_user_v1', JSON.stringify(next));
  };

  const value = {
    theme,
    setTheme,
    toggleTheme,
    user,
    updateUserProfile,
    isAuthenticated,
    login,
    register,
    loginDemo,
    logout,
    transactions,
    loadingTransactions,
    addTransaction,
    addTransactionsBulk,
    updateTransaction,
    deleteTransaction,
    currentSummary,
    prevSummary,
    shoppingDeltaPct,
    trendSeries,
    twinProfile,
    updateTwinProfile,
    digitalTwinState,
    savingsGoal,
    updateSavingsGoal,
    savedScenarios,
    addSavedScenario,
    deleteSavedScenario,
    forecastData,
    documents,
    setDocuments,
    aiThreads,
    setAiThreads,
    activeThreadId,
    setActiveThreadId,
    upcomingPayments,
    setUpcomingPayments,
    settings,
    updateSettings,
    formatMoney,
    assistantDrawerOpen,
    setAssistantDrawerOpen,
    globalSearch,
    setGlobalSearch,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
