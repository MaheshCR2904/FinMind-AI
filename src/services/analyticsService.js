import apiClient, { USE_LIVE_BACKEND } from './apiClient';
import { downloadTextFile } from '../utils/formatters';

function buildParams(obj = {}) {
  const params = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      params[k] = v;
    }
  });
  return params;
}

export const analyticsService = {
  async fetchOverview(filters = {}) {
    if (!USE_LIVE_BACKEND) return null;
    const { data } = await apiClient.get('/analytics/overview', { params: buildParams(filters) });
    return data.overview;
  },

  async fetchIncomeExpenses(filters = {}) {
    if (!USE_LIVE_BACKEND) return null;
    const { data } = await apiClient.get('/analytics/income-expenses', { params: buildParams(filters) });
    return data;
  },

  async fetchCategories(filters = {}) {
    if (!USE_LIVE_BACKEND) return null;
    const { data } = await apiClient.get('/analytics/categories', { params: buildParams(filters) });
    return data;
  },

  async fetchTrends(filters = {}) {
    if (!USE_LIVE_BACKEND) return null;
    const { data } = await apiClient.get('/analytics/trends', { params: buildParams(filters) });
    return data;
  },

  async fetchSpendingPatterns(filters = {}) {
    if (!USE_LIVE_BACKEND) return null;
    const { data } = await apiClient.get('/analytics/spending-patterns', { params: buildParams(filters) });
    return data.patterns;
  },

  async simulate(payload = {}) {
    if (!USE_LIVE_BACKEND) return null;
    const { data } = await apiClient.post('/analytics/simulate', payload);
    return data.simulation;
  },

  async fetchComparisons(options = {}) {
    if (!USE_LIVE_BACKEND) return null;
    const { data } = await apiClient.get('/analytics/comparisons', { params: buildParams(options) });
    return data.comparison;
  },

  async fetchRecurring() {
    if (!USE_LIVE_BACKEND) return null;
    const { data } = await apiClient.get('/analytics/recurring-expenses');
    return data.recurring;
  },

  async setRecurringStatus(patternKey, status) {
    if (!USE_LIVE_BACKEND) return null;
    const { data } = await apiClient.put(`/analytics/recurring-expenses/${patternKey}/status`, { status });
    return data.pattern;
  },

  async explainReport(payload = {}) {
    if (!USE_LIVE_BACKEND) return null;
    const { data } = await apiClient.post('/analytics/ai-explanation', payload);
    return data.ai_explanation;
  },

  async fetchReports() {
    if (!USE_LIVE_BACKEND) return [];
    const { data } = await apiClient.get('/reports');
    return data.reports || [];
  },

  async generateReport(payload = {}) {
    if (!USE_LIVE_BACKEND) return null;
    const { data } = await apiClient.post('/reports/generate', payload);
    return data.report;
  },

  async downloadReport(reportId, format = 'pdf', fallbackFilename = 'finmind-report') {
    if (!USE_LIVE_BACKEND) return;
    const response = await apiClient.get(`/reports/${reportId}/download`, {
      params: { format },
      responseType: 'blob',
    });
    const ext = format === 'csv' ? 'csv' : 'pdf';
    const mime = format === 'csv' ? 'text/csv;charset=utf-8;' : 'application/pdf';
    const blob = new Blob([response.data], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${fallbackFilename}.${ext}`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  },

  exportFallbackCsv(transactions) {
    const headers = ['Date', 'Title', 'Category', 'Type', 'Amount'];
    const rows = (transactions || []).map((t) =>
      [t.date, `"${String(t.title || '').replace(/"/g, '""')}"`, t.category, t.type, t.amount].join(',')
    );
    downloadTextFile('finmind-report.csv', [headers.join(','), ...rows].join('\n'));
  },
};
