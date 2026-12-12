import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_USER,
  INITIAL_AI_THREADS,
  MONTHS_TIMELINE,
  SAMPLE_DOCUMENTS,
  UPCOMING_PAYMENTS,
} from '../data/mockData';
import {
  authService,
  createInitialAiThreadsForUser,
  digitalTwinService,
  profileService,
  savingsGoalsService,
  settingsService,
  simulatorService,
  transactionService,
} from '../services/financeService';
import { aiService } from '../services/aiService';
import { setAuthExpiredHandler, tokenStorage, USE_LIVE_BACKEND } from '../services/apiClient';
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
  const [theme, setThemeState] = useState(() => localStorage.getItem('finmind_theme') || 'light');

  // Auth state verified via /api/auth/me on mount when live backend is active
  const [user, setUser] = useState(() => authService.getStoredUser() || DEFAULT_USER);
  const [isAuthenticated, setIsAuthenticated] = useState(() => Boolean(tokenStorage.getAccessToken()));
  const [authLoading, setAuthLoading] = useState(() =>
    Boolean(USE_LIVE_BACKEND && tokenStorage.getAccessToken())
  );

  // Core Financial State
  const [transactions, setTransactions] = useState([]);
  const [loadingTransactions, setLoadingTransactions] = useState(true);
  const loadedUserIdRef = useRef(null);

  const [savingsGoalsList, setSavingsGoalsList] = useState([]);
  const [savingsGoalsSummary, setSavingsGoalsSummary] = useState({
    total_target: 0,
    total_saved: 0,
    remaining_amount: 0,
    overall_progress_pct: 0,
    active_count: 0,
    completed_count: 0,
  });

  const [financialProfile, setFinancialProfile] = useState({
    monthly_income: 0,
    monthly_budget: 0,
    available_budget: 0,
    currency: 'INR',
  });

  const [twinProfile, setTwinProfile] = useState(() => digitalTwinService.getInitialProfile(user?.id));
  const [savingsGoal, setSavingsGoal] = useState(() => settingsService.getSavingsGoal(user?.id));
  const [savedScenarios, setSavedScenarios] = useState(() => simulatorService.getSavedScenarios(user?.id));
  const [settings, setSettings] = useState(() => settingsService.getSettings(user?.id));
  const [documents, setDocuments] = useState(() => settingsService.getDocuments(user?.id));
  const [aiThreads, setAiThreads] = useState(() => settingsService.getAiThreads(user?.id, user?.name));
  const [activeThreadId, setActiveThreadId] = useState(() => aiThreads[0]?.id || 'thread_1');
  const [upcomingPayments, setUpcomingPayments] = useState(() => settingsService.getUpcomingPayments(user?.id));

  const [assistantDrawerOpen, setAssistantDrawerOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');

  // Phase 4 AI Intelligence state
  const [aiInsights, setAiInsights] = useState([]);
  const [aiExecutiveSummary, setAiExecutiveSummary] = useState('');
  const [aiHealth, setAiHealth] = useState(null);
  const [aiAlerts, setAiAlerts] = useState([]);
  const [unreadAlertCount, setUnreadAlertCount] = useState(0);
  const [aiForecast, setAiForecast] = useState(null);
  const [aiProviderStatus, setAiProviderStatus] = useState({ configured: false, provider: 'openai', model: 'gpt-4o-mini' });
  const [loadingAi, setLoadingAi] = useState(false);

  // Verify JWT session on initial mount / page refresh
  useEffect(() => {
    setAuthExpiredHandler(() => {
      setIsAuthenticated(false);
      setUser(DEFAULT_USER);
    });

    if (!USE_LIVE_BACKEND) {
      setAuthLoading(false);
      return;
    }

    const token = tokenStorage.getAccessToken();
    if (!token) {
      setIsAuthenticated(false);
      setAuthLoading(false);
      return;
    }

    let active = true;
    setAuthLoading(true);
    authService
      .fetchMe()
      .then((verifiedUser) => {
        if (active && verifiedUser) {
          setUser(verifiedUser);
          setIsAuthenticated(true);
        }
      })
      .catch(() => {
        if (active) {
          tokenStorage.clearTokens();
          setIsAuthenticated(false);
          setUser(DEFAULT_USER);
        }
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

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

  // Load user-scoped financial data (MongoDB in live mode, scoped localStorage in prototype mode)
  useEffect(() => {
    if (authLoading) return;
    if (USE_LIVE_BACKEND && !isAuthenticated) {
      loadedUserIdRef.current = null;
      setTransactions([]);
      setSavingsGoalsList([]);
      setLoadingTransactions(false);
      return;
    }

    let active = true;
    const uid = user?.id;
    setLoadingTransactions(true);
    setSavedScenarios(simulatorService.getSavedScenarios(uid));
    setDocuments(settingsService.getDocuments(uid));
    const threads = settingsService.getAiThreads(uid, user?.name);
    setAiThreads(threads);
    setActiveThreadId(threads[0]?.id || 'thread_1');
    setUpcomingPayments(settingsService.getUpcomingPayments(uid));

    if (USE_LIVE_BACKEND) {
      Promise.all([
        transactionService.list(uid),
        savingsGoalsService.list(uid),
        profileService.fetch(uid),
        settingsService.fetch(uid),
      ])
        .then(([txList, goalsRes, prof, remoteSettings]) => {
          if (!active) return;
          loadedUserIdRef.current = uid;
          setTransactions(txList);
          setSavingsGoalsList(goalsRes.goals || []);
          setSavingsGoalsSummary(goalsRes.summary || {});
          setFinancialProfile(prof || { monthly_income: 0, monthly_budget: 0, available_budget: 0, currency: 'INR' });
          setTwinProfile({
            monthlyIncome: prof?.monthly_income ?? 0,
            monthlyBudget: prof?.monthly_budget ?? 0,
            essentialExpenses: prof?.essential_expenses ?? 0,
            discretionaryExpenses: prof?.discretionary_expenses ?? 0,
            financialCommitments: prof?.financial_commitments ?? 0,
            monthlySavingsAllocation: prof?.monthly_savings_allocation ?? 0,
            savingsGoalTarget: goalsRes.summary?.total_target ?? 0,
            existingSavings: prof?.existing_savings ?? 0,
          });
          setSavingsGoal({
            monthlyTarget: goalsRes.summary?.total_target || 0,
            monthlyAllocated: goalsRes.summary?.total_saved || 0,
            existingSavings: prof?.existing_savings || goalsRes.summary?.total_saved || 0,
            goalName: goalsRes.goals?.[0]?.name || 'Personal Savings Goal',
            targetCorpus: goalsRes.summary?.total_target || 100000,
          });
          if (remoteSettings) {
            setSettings((prev) => ({
              ...prev,
              ...remoteSettings,
              emailAlerts: remoteSettings.notifications ?? prev.emailAlerts,
            }));
            if (remoteSettings.theme === 'light' || remoteSettings.theme === 'dark') {
              setThemeState(remoteSettings.theme);
            }
          }
          setLoadingTransactions(false);
        })
        .catch(() => {
          if (active) setLoadingTransactions(false);
        });

      // Load Phase 4 AI modules (insights, health score, alerts, forecasts, chat history)
      setLoadingAi(true);
      Promise.allSettled([
        aiService.fetchInsights(),
        aiService.fetchFinancialHealth(),
        aiService.fetchAlerts(),
        aiService.fetchForecasts(),
        aiService.fetchChatHistory(),
      ])
        .then(([insRes, healthRes, alertsRes, forecastRes, chatRes]) => {
          if (!active) return;
          if (insRes.status === 'fulfilled' && insRes.value) {
            setAiInsights(insRes.value.insights || []);
            setAiExecutiveSummary(insRes.value.executive_summary || '');
            if (insRes.value.provider) setAiProviderStatus(insRes.value.provider);
          }
          if (healthRes.status === 'fulfilled' && healthRes.value) {
            setAiHealth(healthRes.value);
          }
          if (alertsRes.status === 'fulfilled' && alertsRes.value) {
            setAiAlerts(alertsRes.value.alerts || []);
            setUnreadAlertCount(alertsRes.value.unread_count || 0);
          }
          if (forecastRes.status === 'fulfilled' && forecastRes.value) {
            setAiForecast(forecastRes.value);
          }
          if (chatRes.status === 'fulfilled' && chatRes.value?.sessions?.length > 0) {
            const sessions = chatRes.value.sessions;
            const activeSid = chatRes.value.active_session_id || sessions[0].id;
            const activeMsgs = (chatRes.value.messages || []).map((m) => ({
              id: m.id,
              role: m.role,
              content: m.content,
              timestamp: m.created_at
                ? new Date(m.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
                : 'Recent',
            }));
            setAiThreads(
              sessions.map((s) => ({
                id: s.id,
                isBackendSession: true,
                title: s.title,
                updatedAt: s.updated_at ? new Date(s.updated_at).toLocaleDateString('en-IN') : 'Recent',
                messages:
                  s.id === activeSid && activeMsgs.length > 0
                    ? activeMsgs
                    : createInitialAiThreadsForUser(user?.name)[0].messages,
              }))
            );
            setActiveThreadId(activeSid);
          }
        })
        .finally(() => {
          if (active) setLoadingAi(false);
        });
    } else {
      setTwinProfile(digitalTwinService.getInitialProfile(uid));
      setSavingsGoal(settingsService.getSavingsGoal(uid));
      setSettings(settingsService.getSettings(uid));

      Promise.all([transactionService.list(uid), savingsGoalsService.list(uid)]).then(
        ([list, goalsRes]) => {
          if (active) {
            loadedUserIdRef.current = uid;
            setTransactions(list);
            setSavingsGoalsList(goalsRes.goals || []);
            setSavingsGoalsSummary(goalsRes.summary || {});
            setLoadingTransactions(false);
          }
        }
      );
    }

    return () => {
      active = false;
    };
  }, [user?.id, user?.name, isAuthenticated, authLoading]);

  // Persist user-scoped prototype caches only in offline mode
  useEffect(() => {
    if (!USE_LIVE_BACKEND && !loadingTransactions && loadedUserIdRef.current === user?.id) {
      transactionService.saveAll(transactions, user?.id);
    }
  }, [transactions, loadingTransactions, user?.id]);

  useEffect(() => {
    if (!loadingTransactions && loadedUserIdRef.current === user?.id) {
      settingsService.saveDocuments(documents, user?.id);
    }
  }, [documents, loadingTransactions, user?.id]);

  useEffect(() => {
    if (!loadingTransactions && loadedUserIdRef.current === user?.id) {
      settingsService.saveAiThreads(aiThreads, user?.id);
    }
  }, [aiThreads, loadingTransactions, user?.id]);

  // Derived deterministic metrics
  const currentMonthKey = USE_LIVE_BACKEND ? new Date().toISOString().slice(0, 7) : '2026-12';
  const prevMonthKey = useMemo(() => {
    const [y, m] = currentMonthKey.split('-').map(Number);
    const prevDate = new Date(y, m - 2, 1);
    return `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
  }, [currentMonthKey]);

  const currentSummary = useMemo(
    () => calculateMonthlySummary(transactions, currentMonthKey),
    [transactions, currentMonthKey]
  );

  const prevSummary = useMemo(
    () => calculateMonthlySummary(transactions, prevMonthKey),
    [transactions, prevMonthKey]
  );

  const overallTotals = useMemo(() => {
    const totalIncome = transactions
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + Number(t.amount || 0), 0);
    const totalExpenses = transactions
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + Number(t.amount || 0), 0);
    return {
      totalIncome,
      totalExpenses,
      availableBalance: totalIncome - totalExpenses,
    };
  }, [transactions]);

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

  const formatMoney = (amountInInr, options) =>
    formatCurrency(amountInInr, settings.currency || 'INR', options);

  // Actions
  const setTheme = (nextTheme) => {
    setThemeState(nextTheme);
    setSettings((prev) => {
      const merged = { ...prev, theme: nextTheme };
      if (!USE_LIVE_BACKEND || isAuthenticated) {
        settingsService.saveSettings(merged, user?.id).catch(() => {});
      }
      return merged;
    });
  };

  const toggleTheme = () => setTheme(theme === 'light' ? 'dark' : 'light');

  const login = async (credentials) => {
    const res = await authService.login(credentials);
    setUser(res.user);
    setIsAuthenticated(true);
    return res;
  };

  const register = async (payload) => {
    const res = await authService.register(payload);
    if (!USE_LIVE_BACKEND && res?.user) {
      setUser(res.user);
      setIsAuthenticated(true);
    }
    return res;
  };

  const verifyEmail = async (payload) => {
    const res = await authService.verifyEmail(payload);
    if (res?.user) {
      setUser(res.user);
      setIsAuthenticated(true);
    }
    return res;
  };

  const resendVerification = async (email) => {
    return authService.resendVerification(email);
  };

  const loginDemo = async () => {
    return login({ email: DEFAULT_USER.email, password: 'demo-password' });
  };

  const logout = async () => {
    await authService.logout();
    setIsAuthenticated(false);
    setUser(DEFAULT_USER);
  };

  const changePassword = async (payload) => {
    return authService.changePassword(payload);
  };

  const refreshAiIntelligence = async ({ analyze = false } = {}) => {
    if (!USE_LIVE_BACKEND || !isAuthenticated) return;
    setLoadingAi(true);
    try {
      const [insRes, healthRes, alertsRes, forecastRes] = await Promise.all([
        analyze ? aiService.analyzeFinances() : aiService.fetchInsights({ refresh: true }),
        aiService.fetchFinancialHealth(),
        aiService.fetchAlerts(),
        aiService.fetchForecasts(),
      ]);
      if (insRes) {
        setAiInsights(insRes.insights || []);
        setAiExecutiveSummary(insRes.executive_summary || '');
        if (insRes.provider) setAiProviderStatus(insRes.provider);
      }
      if (healthRes) setAiHealth(healthRes);
      if (alertsRes) {
        setAiAlerts(alertsRes.alerts || []);
        setUnreadAlertCount(alertsRes.unread_count || 0);
      }
      if (forecastRes) setAiForecast(forecastRes);
    } finally {
      setLoadingAi(false);
    }
  };

  const reloadTransactionsAndAi = async () => {
    if (!USE_LIVE_BACKEND || !isAuthenticated) return;
    const txList = await transactionService.list(user?.id);
    setTransactions(txList);
    refreshAiIntelligence().catch(() => {});
  };

  const markAiAlertRead = async (alertId) => {
    if (!USE_LIVE_BACKEND || !isAuthenticated) return;
    const updated = await aiService.markAlertRead(alertId);
    if (updated) {
      setAiAlerts((prev) => prev.map((a) => (a.id === alertId ? updated : a)));
      setUnreadAlertCount((prev) => Math.max(0, prev - 1));
    }
  };

  const loadChatSessionMessages = async (sessionId) => {
    if (!USE_LIVE_BACKEND || !isAuthenticated || !sessionId) return;
    try {
      const data = await aiService.fetchChatHistory(sessionId);
      if (data?.messages) {
        const mapped = data.messages.map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          timestamp: m.created_at
            ? new Date(m.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
            : 'Recent',
        }));
        if (mapped.length > 0) {
          setAiThreads((prev) => prev.map((t) => (t.id === sessionId ? { ...t, messages: mapped } : t)));
        }
      }
    } catch {
      // Ignore transient history fetch errors for local unsaved threads
    }
  };

  const addTransaction = async (tx) => {
    const created = await transactionService.create(tx);
    setTransactions((prev) => [created, ...prev]);
    refreshAiIntelligence().catch(() => {});
    return created;
  };

  const addTransactionsBulk = async (txList) => {
    const createdList = await Promise.all(txList.map((tx) => transactionService.create(tx)));
    setTransactions((prev) => [...createdList, ...prev]);
    refreshAiIntelligence().catch(() => {});
    return createdList;
  };

  const updateTransaction = async (id, patch) => {
    const updated = await transactionService.update(id, patch);
    setTransactions((prev) => prev.map((t) => (t.id === id ? { ...t, ...updated } : t)));
    refreshAiIntelligence().catch(() => {});
    return updated;
  };

  const deleteTransaction = async (id) => {
    await transactionService.remove(id);
    setTransactions((prev) => prev.filter((t) => t.id !== id));
    refreshAiIntelligence().catch(() => {});
  };

  const refreshSavingsGoals = async () => {
    const res = await savingsGoalsService.list(user?.id);
    setSavingsGoalsList(res.goals || []);
    setSavingsGoalsSummary(res.summary || {});
    setSavingsGoal((prev) => ({
      ...prev,
      monthlyTarget: res.summary?.total_target || 0,
      monthlyAllocated: res.summary?.total_saved || 0,
      existingSavings: res.summary?.total_saved || prev.existingSavings || 0,
      goalName: res.goals?.[0]?.name || prev.goalName,
      targetCorpus: res.summary?.total_target || prev.targetCorpus,
    }));
    return res;
  };

  const createSavingsGoalItem = async (payload) => {
    const goal = await savingsGoalsService.create(payload, user?.id);
    await refreshSavingsGoals();
    refreshAiIntelligence().catch(() => {});
    return goal;
  };

  const updateSavingsGoalItem = async (id, patch) => {
    const goal = await savingsGoalsService.update(id, patch, user?.id);
    await refreshSavingsGoals();
    refreshAiIntelligence().catch(() => {});
    return goal;
  };

  const deleteSavingsGoalItem = async (id) => {
    await savingsGoalsService.remove(id, user?.id);
    await refreshSavingsGoals();
    refreshAiIntelligence().catch(() => {});
  };

  const updateFinancialProfile = async (payload) => {
    const updated = await profileService.update(payload, user?.id);
    setFinancialProfile((prev) => ({ ...prev, ...updated }));
    if (updated) {
      setTwinProfile((prev) => ({
        ...prev,
        monthlyIncome: updated.monthly_income ?? prev.monthlyIncome,
        monthlyBudget: updated.monthly_budget ?? prev.monthlyBudget,
        essentialExpenses: updated.essential_expenses ?? prev.essentialExpenses,
        discretionaryExpenses: updated.discretionary_expenses ?? prev.discretionaryExpenses,
        financialCommitments: updated.financial_commitments ?? prev.financialCommitments,
        monthlySavingsAllocation: updated.monthly_savings_allocation ?? prev.monthlySavingsAllocation,
        existingSavings: updated.existing_savings ?? prev.existingSavings,
      }));
    }
    refreshAiIntelligence().catch(() => {});
    return updated;
  };

  const updateTwinProfile = async (nextProfile) => {
    setTwinProfile(nextProfile);
    const saved = await digitalTwinService.saveProfile(nextProfile, user?.id);
    if (USE_LIVE_BACKEND && saved) {
      setFinancialProfile((prev) => ({ ...prev, ...saved }));
    }
  };

  const updateSavingsGoal = (nextGoal) => {
    setSavingsGoal(nextGoal);
    settingsService.saveSavingsGoal(nextGoal, user?.id);
  };

  const addSavedScenario = async (scenario) => {
    const next = [scenario, ...savedScenarios];
    setSavedScenarios(next);
    await simulatorService.saveScenarios(next, user?.id);
  };

  const deleteSavedScenario = async (id) => {
    const next = savedScenarios.filter((s) => s.id !== id);
    setSavedScenarios(next);
    await simulatorService.saveScenarios(next, user?.id);
  };

  const updateSettings = async (patch) => {
    const next = { ...settings, ...patch, theme: patch.theme || theme };
    setSettings(next);
    if (patch.theme === 'light' || patch.theme === 'dark') {
      setThemeState(patch.theme);
    }
    const saved = await settingsService.saveSettings(next, user?.id);
    return saved;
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
    authLoading,
    login,
    register,
    verifyEmail,
    resendVerification,
    loginDemo,
    logout,
    changePassword,
    transactions,
    loadingTransactions,
    addTransaction,
    addTransactionsBulk,
    updateTransaction,
    deleteTransaction,
    currentSummary,
    prevSummary,
    overallTotals,
    shoppingDeltaPct,
    trendSeries,
    financialProfile,
    updateFinancialProfile,
    twinProfile,
    updateTwinProfile,
    digitalTwinState,
    savingsGoal,
    updateSavingsGoal,
    savingsGoalsList,
    savingsGoalsSummary,
    createSavingsGoalItem,
    updateSavingsGoalItem,
    deleteSavingsGoalItem,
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
    loadChatSessionMessages,
    aiInsights,
    aiExecutiveSummary,
    aiHealth,
    aiAlerts,
    unreadAlertCount,
    aiForecast,
    aiProviderStatus,
    loadingAi,
    refreshAiIntelligence,
    reloadTransactionsAndAi,
    markAiAlertRead,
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
