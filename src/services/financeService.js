import apiClient, { USE_LIVE_BACKEND } from './apiClient';
import {
  DEFAULT_USER,
  INITIAL_DIGITAL_TWIN_PROFILE,
  INITIAL_SAVED_SCENARIOS,
  INITIAL_SAVINGS_GOAL,
  INITIAL_SETTINGS,
  INITIAL_TRANSACTIONS,
} from '../data/mockData';

const STORAGE_KEYS = {
  USER: 'finmind_user_v1',
  TRANSACTIONS: 'finmind_transactions_v1',
  TWIN_PROFILE: 'finmind_twin_v1',
  SAVINGS_GOAL: 'finmind_savings_goal_v1',
  SCENARIOS: 'finmind_scenarios_v1',
  SETTINGS: 'finmind_settings_v1',
};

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

export const authService = {
  async login({ email, password }) {
    if (USE_LIVE_BACKEND) {
      const { data } = await apiClient.post('/auth/login', { email, password });
      return data;
    }
    if (!email || !password) throw new Error('Email and password are required.');
    const user = { ...DEFAULT_USER, email };
    localStorage.setItem('finmind_auth_token', 'demo_jwt_token_finmind');
    writeLocal(STORAGE_KEYS.USER, user);
    return { user, token: 'demo_jwt_token_finmind' };
  },

  async register({ fullName, email, password }) {
    if (USE_LIVE_BACKEND) {
      const { data } = await apiClient.post('/auth/register', { fullName, email, password });
      return data;
    }
    const firstName = fullName.trim().split(' ')[0] || 'Mahesh';
    const user = {
      ...DEFAULT_USER,
      name: firstName,
      fullName: fullName.trim(),
      email,
      avatarInitials: fullName
        .trim()
        .split(' ')
        .map((p) => p[0]?.toUpperCase())
        .slice(0, 2)
        .join(''),
    };
    localStorage.setItem('finmind_auth_token', 'demo_jwt_token_finmind');
    writeLocal(STORAGE_KEYS.USER, user);
    return { user, token: 'demo_jwt_token_finmind' };
  },

  async requestPasswordReset(email) {
    if (USE_LIVE_BACKEND) {
      const { data } = await apiClient.post('/auth/forgot-password', { email });
      return data;
    }
    return { ok: true, message: `Password reset instructions prepared for ${email}.` };
  },

  logout() {
    localStorage.removeItem('finmind_auth_token');
  },

  getStoredUser() {
    const token = localStorage.getItem('finmind_auth_token');
    if (!token) return null;
    return readLocal(STORAGE_KEYS.USER, DEFAULT_USER);
  },
};

export const transactionService = {
  async list() {
    if (USE_LIVE_BACKEND) {
      const { data } = await apiClient.get('/transactions');
      return data.transactions;
    }
    return readLocal(STORAGE_KEYS.TRANSACTIONS, INITIAL_TRANSACTIONS);
  },

  async saveAll(transactions) {
    if (USE_LIVE_BACKEND) {
      return transactions;
    }
    writeLocal(STORAGE_KEYS.TRANSACTIONS, transactions);
    return transactions;
  },

  async create(tx) {
    if (USE_LIVE_BACKEND) {
      const { data } = await apiClient.post('/transactions', tx);
      return data.transaction;
    }
    return { ...tx, id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` };
  },

  async update(id, patch) {
    if (USE_LIVE_BACKEND) {
      const { data } = await apiClient.put(`/transactions/${id}`, patch);
      return data.transaction;
    }
    return { id, ...patch };
  },

  async remove(id) {
    if (USE_LIVE_BACKEND) {
      await apiClient.delete(`/transactions/${id}`);
    }
    return { deleted: id };
  },
};

export const digitalTwinService = {
  getInitialProfile() {
    return readLocal(STORAGE_KEYS.TWIN_PROFILE, INITIAL_DIGITAL_TWIN_PROFILE);
  },
  async saveProfile(profile) {
    if (USE_LIVE_BACKEND) {
      const { data } = await apiClient.put('/digital-twin', profile);
      return data;
    }
    writeLocal(STORAGE_KEYS.TWIN_PROFILE, profile);
    return profile;
  },
};

export const simulatorService = {
  getSavedScenarios() {
    return readLocal(STORAGE_KEYS.SCENARIOS, INITIAL_SAVED_SCENARIOS);
  },
  async saveScenarios(scenarios) {
    if (USE_LIVE_BACKEND) {
      const { data } = await apiClient.post('/simulator/scenarios', { scenarios });
      return data;
    }
    writeLocal(STORAGE_KEYS.SCENARIOS, scenarios);
    return scenarios;
  },
};

export const settingsService = {
  getSettings() {
    return readLocal(STORAGE_KEYS.SETTINGS, INITIAL_SETTINGS);
  },
  async saveSettings(settings) {
    if (USE_LIVE_BACKEND) {
      const { data } = await apiClient.put('/settings', settings);
      return data;
    }
    writeLocal(STORAGE_KEYS.SETTINGS, settings);
    return settings;
  },
  getSavingsGoal() {
    return readLocal(STORAGE_KEYS.SAVINGS_GOAL, INITIAL_SAVINGS_GOAL);
  },
  saveSavingsGoal(goal) {
    writeLocal(STORAGE_KEYS.SAVINGS_GOAL, goal);
    return goal;
  },
};
