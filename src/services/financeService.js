import apiClient, { tokenStorage, USE_LIVE_BACKEND } from './apiClient';
import {
  DEFAULT_USER,
  INITIAL_AI_THREADS,
  INITIAL_DIGITAL_TWIN_PROFILE,
  INITIAL_SAVED_SCENARIOS,
  INITIAL_SAVINGS_GOAL,
  INITIAL_SETTINGS,
  INITIAL_TRANSACTIONS,
  SAMPLE_DOCUMENTS,
  UPCOMING_PAYMENTS,
} from '../data/mockData';

// Phase 3 financial endpoints enabled whenever VITE_API_BASE_URL is configured
const USE_LIVE_FINANCE_MODULES = USE_LIVE_BACKEND;

const STORAGE_KEYS = {
  USER: 'finmind_user_v1',
  TRANSACTIONS: 'finmind_transactions_v1',
  TWIN_PROFILE: 'finmind_twin_v1',
  SAVINGS_GOAL: 'finmind_savings_goal_v1',
  SAVINGS_GOALS_LIST: 'finmind_savings_goals_list_v1',
  SCENARIOS: 'finmind_scenarios_v1',
  SETTINGS: 'finmind_settings_v1',
  DOCUMENTS: 'finmind_documents_v1',
  AI_THREADS: 'finmind_ai_threads_v1',
  UPCOMING: 'finmind_upcoming_v1',
};

const EMPTY_DIGITAL_TWIN_PROFILE = {
  monthlyIncome: 0,
  monthlyBudget: 0,
  essentialExpenses: 0,
  discretionaryExpenses: 0,
  financialCommitments: 0,
  monthlySavingsAllocation: 0,
  savingsGoalTarget: 0,
  existingSavings: 0,
};

const EMPTY_SAVINGS_GOAL = {
  monthlyTarget: 0,
  monthlyAllocated: 0,
  existingSavings: 0,
  goalName: 'Personal Savings Goal',
  targetCorpus: 100000,
};

function isDemoPrototypeUser(userId) {
  return !USE_LIVE_BACKEND && (!userId || userId === DEFAULT_USER.id);
}

function scopedKey(baseKey, userId) {
  if (!userId || userId === DEFAULT_USER.id) return baseKey;
  return `${baseKey}_${userId}`;
}

export function createInitialAiThreadsForUser(userName = 'there') {
  return [
    {
      id: `thread_${Date.now()}`,
      title: 'Financial Onboarding Chat',
      updatedAt: 'Just now',
      messages: [
        {
          id: `msg_welcome_${Date.now()}`,
          role: 'assistant',
          timestamp: new Date().toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
          }),
          content: `Welcome ${userName}! Your FinMind AI workspace is connected to MongoDB. Add income or expenses in Transactions, or create a Savings Goal to start tracking your progress.`,
        },
      ],
    },
  ];
}

function readLocal(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

function normalizeUser(rawUser) {
  if (!rawUser) return null;
  const fullName = (rawUser.fullName || rawUser.name || 'User').trim();
  const firstName = fullName.split(/\s+/)[0] || 'User';
  const initials = fullName
    .split(/\s+/)
    .map((p) => p[0]?.toUpperCase())
    .filter(Boolean)
    .slice(0, 2)
    .join('');

  return {
    ...DEFAULT_USER,
    id: rawUser.id || DEFAULT_USER.id,
    name: firstName,
    fullName,
    email: rawUser.email || DEFAULT_USER.email,
    avatarInitials: initials || 'FM',
  };
}

export const authService = {
  async login({ email, password, rememberMe = true }) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (USE_LIVE_BACKEND) {
      const { data } = await apiClient.post('/auth/login', { email: cleanEmail, password });
      const user = normalizeUser(data.user);
      tokenStorage.setTokens({
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        rememberMe,
      });
      writeLocal(STORAGE_KEYS.USER, user);
      return { user, access_token: data.access_token, refresh_token: data.refresh_token };
    }

    if (!cleanEmail || !password) throw new Error('Email and password are required.');
    const user = { ...DEFAULT_USER, email: cleanEmail };
    tokenStorage.setTokens({
      accessToken: 'demo_jwt_token_finmind',
      refreshToken: 'demo_refresh_token_finmind',
      rememberMe,
    });
    writeLocal(STORAGE_KEYS.USER, user);
    return { user, access_token: 'demo_jwt_token_finmind' };
  },

  async register({ fullName, email, password }) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (USE_LIVE_BACKEND) {
      const { data } = await apiClient.post('/auth/register', {
        name: fullName.trim(),
        email: cleanEmail,
        password,
      });
      return {
        success: data.success,
        message: data.message,
        user: normalizeUser(data.user),
        verification_required: Boolean(data.verification_required),
        email_sent: Boolean(data.email_sent),
      };
    }

    const user = normalizeUser({ fullName, email: cleanEmail });
    tokenStorage.setTokens({
      accessToken: 'demo_jwt_token_finmind',
      refreshToken: 'demo_refresh_token_finmind',
      rememberMe: true,
    });
    writeLocal(STORAGE_KEYS.USER, user);
    return { success: true, message: 'Account created successfully', user, verification_required: false };
  },

  async verifyEmail({ email, code, rememberMe = true }) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (USE_LIVE_BACKEND) {
      const { data } = await apiClient.post('/auth/verify-email', {
        email: cleanEmail,
        code: String(code || '').trim(),
      });
      const user = normalizeUser(data.user);
      tokenStorage.setTokens({
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        rememberMe,
      });
      writeLocal(STORAGE_KEYS.USER, user);
      return { user, message: data.message, access_token: data.access_token, refresh_token: data.refresh_token };
    }
    const stored = this.getStoredUser() || { ...DEFAULT_USER, email: cleanEmail };
    return { user: stored, message: 'Email verified.' };
  },

  async resendVerification(email) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (USE_LIVE_BACKEND) {
      const { data } = await apiClient.post('/auth/resend-verification', { email: cleanEmail });
      return data;
    }
    return { success: true, message: 'Verification code resent.' };
  },

  async fetchMe() {
    if (USE_LIVE_BACKEND) {
      const { data } = await apiClient.get('/auth/me');
      const user = normalizeUser(data.user);
      writeLocal(STORAGE_KEYS.USER, user);
      return user;
    }
    return this.getStoredUser();
  },

  async changePassword({ currentPassword, newPassword }) {
    if (USE_LIVE_BACKEND) {
      const { data } = await apiClient.post('/auth/change-password', {
        current_password: currentPassword,
        new_password: newPassword,
      });
      return data;
    }
    return { success: true, message: 'Password updated.' };
  },

  async requestPasswordReset(email) {
    if (USE_LIVE_BACKEND) {
      const { data } = await apiClient.post('/auth/forgot-password', { email });
      return data;
    }
    return { ok: true, message: `Password reset instructions prepared for ${email}.` };
  },

  async logout() {
    const accessToken = tokenStorage.getAccessToken();
    const refreshToken = tokenStorage.getRefreshToken();
    try {
      if (USE_LIVE_BACKEND && accessToken) {
        await apiClient.post('/auth/logout', { refresh_token: refreshToken });
      }
    } catch {
      // Proceed with local cleanup even if token already expired
    } finally {
      tokenStorage.clearTokens();
      localStorage.removeItem(STORAGE_KEYS.USER);
    }
  },

  getStoredUser() {
    const token = tokenStorage.getAccessToken();
    if (!token) return null;
    return readLocal(STORAGE_KEYS.USER, USE_LIVE_BACKEND ? null : DEFAULT_USER);
  },
};

export const transactionService = {
  async list(userId, params = {}) {
    if (USE_LIVE_FINANCE_MODULES) {
      const { data } = await apiClient.get('/transactions', { params });
      return data.transactions || [];
    }
    const fallback = isDemoPrototypeUser(userId) ? INITIAL_TRANSACTIONS : [];
    return readLocal(scopedKey(STORAGE_KEYS.TRANSACTIONS, userId), fallback);
  },

  async saveAll(transactions, userId) {
    if (USE_LIVE_FINANCE_MODULES) {
      return transactions;
    }
    writeLocal(scopedKey(STORAGE_KEYS.TRANSACTIONS, userId), transactions);
    return transactions;
  },

  async create(tx) {
    if (USE_LIVE_FINANCE_MODULES) {
      const { data } = await apiClient.post('/transactions', {
        type: tx.type,
        title: tx.title,
        amount: Number(tx.amount),
        category: tx.category,
        description: tx.description ?? tx.notes ?? '',
        payment_method: tx.paymentMethod || 'UPI',
        date: tx.date,
      });
      return data.transaction;
    }
    return { ...tx, id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` };
  },

  async update(id, patch) {
    if (USE_LIVE_FINANCE_MODULES) {
      const { data } = await apiClient.put(`/transactions/${id}`, {
        ...patch,
        description: patch.description ?? patch.notes ?? '',
        payment_method: patch.paymentMethod || patch.payment_method,
      });
      return data.transaction;
    }
    return { id, ...patch };
  },

  async remove(id) {
    if (USE_LIVE_FINANCE_MODULES) {
      await apiClient.delete(`/transactions/${id}`);
    }
    return { deleted: id };
  },
};

export const savingsGoalsService = {
  async list(userId) {
    if (USE_LIVE_FINANCE_MODULES) {
      const { data } = await apiClient.get('/savings-goals');
      return { goals: data.goals || [], summary: data.summary || {} };
    }
    const defaultList = isDemoPrototypeUser(userId)
      ? [
          {
            id: 'goal_demo_1',
            name: INITIAL_SAVINGS_GOAL.goalName,
            description: 'Monthly savings goal target',
            target_amount: INITIAL_SAVINGS_GOAL.monthlyTarget,
            saved_amount: INITIAL_SAVINGS_GOAL.monthlyAllocated,
            remaining_amount: INITIAL_SAVINGS_GOAL.monthlyTarget - INITIAL_SAVINGS_GOAL.monthlyAllocated,
            progress_pct: Math.round(
              (INITIAL_SAVINGS_GOAL.monthlyAllocated / INITIAL_SAVINGS_GOAL.monthlyTarget) * 100
            ),
            deadline: '2026-12-31',
            status: 'active',
          },
        ]
      : [];
    const goals = readLocal(scopedKey(STORAGE_KEYS.SAVINGS_GOALS_LIST, userId), defaultList);
    const total_target = goals.reduce((s, g) => s + Number(g.target_amount || 0), 0);
    const total_saved = goals.reduce((s, g) => s + Number(g.saved_amount || 0), 0);
    return {
      goals,
      summary: {
        total_target,
        total_saved,
        remaining_amount: Math.max(0, total_target - total_saved),
        overall_progress_pct: total_target > 0 ? Math.round((total_saved / total_target) * 1000) / 10 : 0,
        active_count: goals.filter((g) => g.status === 'active').length,
        completed_count: goals.filter((g) => g.status === 'completed').length,
      },
    };
  },

  async create(payload, userId) {
    if (USE_LIVE_FINANCE_MODULES) {
      const { data } = await apiClient.post('/savings-goals', payload);
      return data.goal;
    }
    const target = Number(payload.target_amount);
    const saved = Number(payload.saved_amount || 0);
    const goal = {
      id: `goal_${Date.now()}`,
      name: payload.name,
      description: payload.description || '',
      target_amount: target,
      saved_amount: saved,
      remaining_amount: Math.max(0, target - saved),
      progress_pct: target > 0 ? Math.min(100, Math.round((saved / target) * 1000) / 10) : 0,
      deadline: payload.deadline || '',
      status: saved >= target ? 'completed' : 'active',
    };
    const current = (await this.list(userId)).goals;
    writeLocal(scopedKey(STORAGE_KEYS.SAVINGS_GOALS_LIST, userId), [goal, ...current]);
    return goal;
  },

  async update(id, patch, userId) {
    if (USE_LIVE_FINANCE_MODULES) {
      const { data } = await apiClient.put(`/savings-goals/${id}`, patch);
      return data.goal;
    }
    const current = (await this.list(userId)).goals;
    let updatedGoal = null;
    const next = current.map((g) => {
      if (g.id !== id) return g;
      const target = patch.target_amount !== undefined ? Number(patch.target_amount) : g.target_amount;
      const saved =
        patch.add_amount !== undefined
          ? g.saved_amount + Number(patch.add_amount)
          : patch.saved_amount !== undefined
          ? Number(patch.saved_amount)
          : g.saved_amount;
      updatedGoal = {
        ...g,
        ...patch,
        target_amount: target,
        saved_amount: saved,
        remaining_amount: Math.max(0, target - saved),
        progress_pct: target > 0 ? Math.min(100, Math.round((saved / target) * 1000) / 10) : 0,
        status: saved >= target ? 'completed' : 'active',
      };
      return updatedGoal;
    });
    writeLocal(scopedKey(STORAGE_KEYS.SAVINGS_GOALS_LIST, userId), next);
    return updatedGoal;
  },

  async remove(id, userId) {
    if (USE_LIVE_FINANCE_MODULES) {
      await apiClient.delete(`/savings-goals/${id}`);
      return { deleted: id };
    }
    const current = (await this.list(userId)).goals;
    writeLocal(
      scopedKey(STORAGE_KEYS.SAVINGS_GOALS_LIST, userId),
      current.filter((g) => g.id !== id)
    );
    return { deleted: id };
  },
};

export const profileService = {
  async fetch(userId, month) {
    if (USE_LIVE_FINANCE_MODULES) {
      const { data } = await apiClient.get('/profile', { params: month ? { month } : {} });
      return data.profile;
    }
    const twin = digitalTwinService.getInitialProfile(userId);
    return {
      monthly_income: twin.monthlyIncome || 0,
      monthly_budget: twin.monthlyBudget || 0,
      currency: 'INR',
      essential_expenses: twin.essentialExpenses || 0,
      discretionary_expenses: twin.discretionaryExpenses || 0,
      financial_commitments: twin.financialCommitments || 0,
      monthly_savings_allocation: twin.monthlySavingsAllocation || 0,
      existing_savings: twin.existingSavings || 0,
    };
  },

  async update(payload, userId) {
    if (USE_LIVE_FINANCE_MODULES) {
      const { data } = await apiClient.put('/profile', payload);
      return data.profile;
    }
    return payload;
  },
};

export const digitalTwinService = {
  getInitialProfile(userId) {
    const fallback = isDemoPrototypeUser(userId)
      ? INITIAL_DIGITAL_TWIN_PROFILE
      : EMPTY_DIGITAL_TWIN_PROFILE;
    return readLocal(scopedKey(STORAGE_KEYS.TWIN_PROFILE, userId), fallback);
  },
  async saveProfile(profile, userId) {
    if (USE_LIVE_FINANCE_MODULES) {
      const { data } = await apiClient.put('/profile', {
        monthly_income: Number(profile.monthlyIncome || 0),
        monthly_budget: Number(profile.monthlyBudget ?? (Number(profile.essentialExpenses || 0) + Number(profile.discretionaryExpenses || 0) + Number(profile.financialCommitments || 0))),
        essential_expenses: Number(profile.essentialExpenses || 0),
        discretionary_expenses: Number(profile.discretionaryExpenses || 0),
        financial_commitments: Number(profile.financialCommitments || 0),
        monthly_savings_allocation: Number(profile.monthlySavingsAllocation || 0),
        existing_savings: Number(profile.existingSavings || 0),
      });
      return data.profile;
    }
    writeLocal(scopedKey(STORAGE_KEYS.TWIN_PROFILE, userId), profile);
    return profile;
  },
};

export const simulatorService = {
  getSavedScenarios(userId) {
    const fallback = isDemoPrototypeUser(userId) ? INITIAL_SAVED_SCENARIOS : [];
    return readLocal(scopedKey(STORAGE_KEYS.SCENARIOS, userId), fallback);
  },
  async saveScenarios(scenarios, userId) {
    writeLocal(scopedKey(STORAGE_KEYS.SCENARIOS, userId), scenarios);
    return scenarios;
  },
};

export const settingsService = {
  async fetch(userId) {
    if (USE_LIVE_FINANCE_MODULES) {
      const { data } = await apiClient.get('/settings');
      return data.settings;
    }
    return this.getSettings(userId);
  },
  getSettings(userId) {
    return readLocal(scopedKey(STORAGE_KEYS.SETTINGS, userId), INITIAL_SETTINGS);
  },
  async saveSettings(settings, userId) {
    if (USE_LIVE_FINANCE_MODULES) {
      const { data } = await apiClient.put('/settings', {
        theme: settings.theme,
        notifications: settings.notifications ?? settings.emailAlerts ?? true,
        currency: settings.currency,
        language: settings.language,
        aiTone: settings.aiTone,
        aiProactiveInsights: settings.aiProactiveInsights,
        aiVoiceEnabled: settings.aiVoiceEnabled,
        twoFactorEnabled: settings.twoFactorEnabled,
        dataSharingAnalytics: settings.dataSharingAnalytics,
        budgetThresholdAlert: settings.budgetThresholdAlert,
      });
      return data.settings;
    }
    writeLocal(scopedKey(STORAGE_KEYS.SETTINGS, userId), settings);
    return settings;
  },
  getSavingsGoal(userId) {
    const fallback = isDemoPrototypeUser(userId) ? INITIAL_SAVINGS_GOAL : EMPTY_SAVINGS_GOAL;
    return readLocal(scopedKey(STORAGE_KEYS.SAVINGS_GOAL, userId), fallback);
  },
  saveSavingsGoal(goal, userId) {
    writeLocal(scopedKey(STORAGE_KEYS.SAVINGS_GOAL, userId), goal);
    return goal;
  },
  getDocuments(userId) {
    const fallback = isDemoPrototypeUser(userId) ? SAMPLE_DOCUMENTS : [];
    return readLocal(scopedKey(STORAGE_KEYS.DOCUMENTS, userId), fallback);
  },
  saveDocuments(docs, userId) {
    writeLocal(scopedKey(STORAGE_KEYS.DOCUMENTS, userId), docs);
    return docs;
  },
  getAiThreads(userId, userName) {
    const fallback = isDemoPrototypeUser(userId)
      ? INITIAL_AI_THREADS
      : createInitialAiThreadsForUser(userName);
    return readLocal(scopedKey(STORAGE_KEYS.AI_THREADS, userId), fallback);
  },
  saveAiThreads(threads, userId) {
    writeLocal(scopedKey(STORAGE_KEYS.AI_THREADS, userId), threads);
    return threads;
  },
  getUpcomingPayments(userId) {
    const fallback = isDemoPrototypeUser(userId) ? UPCOMING_PAYMENTS : [];
    return readLocal(scopedKey(STORAGE_KEYS.UPCOMING, userId), fallback);
  },
};
