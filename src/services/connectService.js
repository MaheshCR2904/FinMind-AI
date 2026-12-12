import apiClient, { USE_LIVE_BACKEND } from './apiClient';

export const connectService = {
  async fetchConnections() {
    if (!USE_LIVE_BACKEND) {
      return {
        accounts: [],
        readiness: {
          active_provider: {
            provider_id: 'aa_sandbox',
            provider_name: 'FinMind AA Sandbox Simulator',
            mode: 'sandbox',
            is_simulated: true,
            supported_institutions: [
              { id: 'fip_hdfc_sandbox', name: 'HDFC Bank (AA Sandbox)', code: 'HDFC' },
              { id: 'fip_icici_sandbox', name: 'ICICI Bank (AA Sandbox)', code: 'ICICI' },
              { id: 'fip_sbi_sandbox', name: 'State Bank of India (AA Sandbox)', code: 'SBI' },
              { id: 'fip_axis_sandbox', name: 'Axis Bank (AA Sandbox)', code: 'AXIS' },
            ],
            supported_data_categories: ['PROFILE', 'SUMMARY', 'TRANSACTIONS'],
            supported_frequencies: ['DAILY', 'WEEKLY', 'MONTHLY', 'ONETIME'],
          },
          production_readiness: {
            ready: false,
            enabled: false,
            fiu_eligibility_verified: false,
            missing_env_vars: ['AA_PARTNER_NAME', 'AA_FIU_ID', 'AA_CLIENT_ID', 'AA_CLIENT_SECRET', 'AA_API_BASE_URL', 'AA_WEBHOOK_SECRET'],
          },
        },
      };
    }
    const { data } = await apiClient.get('/connections');
    return { accounts: data.accounts || [], readiness: data.readiness };
  },

  async initializeConnection(payload) {
    const { data } = await apiClient.post('/connections/initialize', payload);
    return data;
  },

  async completeCallback(payload) {
    const { data } = await apiClient.post('/connections/callback', payload);
    return data;
  },

  async disconnectAccount(accountId, purgeTransactions = false) {
    const { data } = await apiClient.delete(`/connections/${accountId}`, {
      params: purgeTransactions ? { purge_transactions: 'true' } : {},
    });
    return data;
  },

  async fetchConsents() {
    if (!USE_LIVE_BACKEND) return [];
    const { data } = await apiClient.get('/connections/consents');
    return data.consents || [];
  },

  async revokeConsent(consentId) {
    const { data } = await apiClient.post(`/connections/consents/${consentId}/revoke`, {});
    return data.consent;
  },

  async syncAccounts(payload = {}) {
    const { data } = await apiClient.post('/connections/sync', payload);
    return data;
  },

  async fetchSyncHistory() {
    if (!USE_LIVE_BACKEND) return [];
    const { data } = await apiClient.get('/connections/sync-history');
    return data.history || [];
  },

  async fetchSyncStatus() {
    if (!USE_LIVE_BACKEND) {
      return {
        total_accounts: 0,
        active_accounts: 0,
        total_imported_transactions: 0,
        last_synced_at: null,
      };
    }
    const { data } = await apiClient.get('/connections/sync-status');
    return data.sync_status;
  },

  async uploadStatement(file, bankFormat = 'auto') {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('bank_format', bankFormat);
    const { data } = await apiClient.post('/imports/statements', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data.batch;
  },

  async fetchImports() {
    if (!USE_LIVE_BACKEND) return [];
    const { data } = await apiClient.get('/imports');
    return data.batches || [];
  },

  async fetchImportBatch(importId) {
    const { data } = await apiClient.get(`/imports/${importId}`);
    return data.batch;
  },

  async confirmImport(importId, rows) {
    const { data } = await apiClient.post(`/imports/${importId}/confirm`, { rows });
    return data;
  },

  async deleteImportBatch(importId, purgeTransactions = false) {
    const { data } = await apiClient.delete(`/imports/${importId}`, {
      params: purgeTransactions ? { purge_transactions: 'true' } : {},
    });
    return data;
  },
};
