import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  FileSpreadsheet,
  Link2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { connectService } from '../../services/connectService';
import { USE_LIVE_BACKEND } from '../../services/apiClient';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  TRANSFER_CATEGORIES,
} from '../../utils/financialCalculations';
import TransactionTable from '../../components/transactions/TransactionTable';
import LoadingSkeleton from '../../components/common/LoadingSkeleton';

const ALL_CATEGORIES = Array.from(
  new Set([...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES, ...TRANSFER_CATEGORIES])
);

export default function ConnectedAccountsPage() {
  const {
    transactions,
    currentSummary,
    aiInsights,
    reloadTransactionsAndAi,
    formatMoney,
    theme,
  } = useApp();

  const [activeTab, setActiveTab] = useState('connections');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Account Aggregator State
  const [accounts, setAccounts] = useState([]);
  const [readiness, setReadiness] = useState(null);
  const [syncStatus, setSyncStatus] = useState(null);
  const [syncHistory, setSyncHistory] = useState([]);
  const [pendingConsent, setPendingConsent] = useState(null);
  const [syncing, setSyncing] = useState(false);

  // Statement Import State
  const [bankFormat, setBankFormat] = useState('auto');
  const [uploading, setUploading] = useState(false);
  const [activeBatch, setActiveBatch] = useState(null);
  const [reviewedRows, setReviewedRows] = useState([]);
  const [importBatches, setImportBatches] = useState([]);
  const [confirming, setConfirming] = useState(false);

  // Ledger Filter State
  const [accountFilter, setAccountFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const flashSuccess = (msg) => {
    setErrorMsg('');
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(''), 3500);
  };

  const loadConnectData = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [connRes, statusRes, histRes, impRes] = await Promise.all([
        connectService.fetchConnections(),
        connectService.fetchSyncStatus(),
        connectService.fetchSyncHistory(),
        connectService.fetchImports(),
      ]);
      setAccounts(connRes.accounts || []);
      setReadiness(connRes.readiness || null);
      setSyncStatus(statusRes || null);
      setSyncHistory(histRes || []);
      setImportBatches(impRes || []);
    } catch (err) {
      setErrorMsg(err.message || 'Could not load FinMind Connect status.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConnectData();
  }, []);

  const handleStartConnection = async (institution) => {
    if (!USE_LIVE_BACKEND) return;
    setErrorMsg('');
    try {
      const res = await connectService.initializeConnection({
        institution_id: institution.id,
        purpose: 'Personal expense tracking, budgeting, and AI financial insights',
        data_categories: ['PROFILE', 'SUMMARY', 'TRANSACTIONS'],
        frequency: 'DAILY',
      });
      setPendingConsent(res.consent);
    } catch (err) {
      setErrorMsg(err.message || 'Could not initialize consent.');
    }
  };

  const handleConsentDecision = async (decision) => {
    if (!pendingConsent) return;
    setErrorMsg('');
    try {
      const res = await connectService.completeCallback({
        provider_consent_id: pendingConsent.provider_consent_id,
        decision,
      });
      setPendingConsent(null);
      if (res.connected) {
        flashSuccess(`Connected ${res.account?.institution_name} under active consent.`);
      } else {
        flashSuccess('Consent request declined. No account was linked.');
      }
      await loadConnectData();
    } catch (err) {
      setErrorMsg(err.message || 'Could not complete consent callback.');
    }
  };

  const handleSync = async (accountId = undefined) => {
    if (!USE_LIVE_BACKEND) return;
    setSyncing(true);
    setErrorMsg('');
    try {
      const res = await connectService.syncAccounts(accountId ? { account_id: accountId } : {});
      flashSuccess(
        `Synchronization completed: ${res.total_imported} new transaction(s) imported.`
      );
      await Promise.all([loadConnectData(), reloadTransactionsAndAi()]);
    } catch (err) {
      setErrorMsg(err.message || 'Synchronization failed.');
    } finally {
      setSyncing(false);
    }
  };

  const handleRevokeConsent = async (consentId) => {
    try {
      await connectService.revokeConsent(consentId);
      flashSuccess('Consent revoked. Account synchronization is now blocked.');
      await loadConnectData();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to revoke consent.');
    }
  };

  const handleDisconnect = async (accountId, purge = false) => {
    try {
      const res = await connectService.disconnectAccount(accountId, purge);
      flashSuccess(
        purge
          ? `Account disconnected and ${res.purged_transactions} imported transaction(s) purged.`
          : 'Account disconnected and consent revoked.'
      );
      await Promise.all([loadConnectData(), reloadTransactionsAndAi()]);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to disconnect account.');
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !USE_LIVE_BACKEND) return;

    setUploading(true);
    setErrorMsg('');
    try {
      const batch = await connectService.uploadStatement(file, bankFormat);
      setActiveBatch(batch);
      setReviewedRows(batch.rows || []);
      flashSuccess(`Parsed ${batch.summary?.total_detected || 0} row(s) from ${batch.filename}. Review and confirm below.`);
      await loadConnectData();
    } catch (err) {
      setErrorMsg(err.message || 'Could not parse statement file.');
    } finally {
      setUploading(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!activeBatch) return;
    setConfirming(true);
    setErrorMsg('');
    try {
      const res = await connectService.confirmImport(activeBatch.id, reviewedRows);
      flashSuccess(
        `Imported ${res.imported_count} transaction(s) (${res.skipped_duplicates} duplicate(s) skipped).`
      );
      setActiveBatch(null);
      setReviewedRows([]);
      await Promise.all([loadConnectData(), reloadTransactionsAndAi()]);
    } catch (err) {
      setErrorMsg(err.message || 'Could not confirm statement import.');
    } finally {
      setConfirming(false);
    }
  };

  const handleDeleteImportBatch = async (batchId, purge = false) => {
    try {
      await connectService.deleteImportBatch(batchId, purge);
      if (activeBatch?.id === batchId) {
        setActiveBatch(null);
        setReviewedRows([]);
      }
      flashSuccess(purge ? 'Import batch and its transactions removed.' : 'Import batch deleted.');
      await Promise.all([loadConnectData(), reloadTransactionsAndAi()]);
    } catch (err) {
      setErrorMsg(err.message || 'Could not delete import batch.');
    }
  };

  const importedLedger = useMemo(() => {
    return transactions.filter((tx) => {
      if (accountFilter !== 'all' && tx.source_account_id !== accountFilter) return false;
      if (sourceFilter !== 'all' && (tx.source || 'manual') !== sourceFilter) return false;
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (categoryFilter !== 'All' && tx.category !== categoryFilter) return false;
      if (dateFrom && tx.date < dateFrom) return false;
      if (dateTo && tx.date > dateTo) return false;
      return true;
    });
  }, [transactions, accountFilter, sourceFilter, typeFilter, categoryFilter, dateFrom, dateTo]);

  const topCategoriesChart = useMemo(() => {
    const map = {};
    transactions
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        map[t.category] = (map[t.category] || 0) + Number(t.amount || 0);
      });
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([category, amount]) => ({ category, amount }));
  }, [transactions]);

  const activeProvider = readiness?.active_provider;
  const prodReady = readiness?.production_readiness;
  const institutions = activeProvider?.supported_institutions || [];
  const gridStroke = theme === 'dark' ? '#1E293B' : '#EEF2F0';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="font-display font-bold text-xl text-[#172B25] dark:text-white">
              FinMind Connect
            </h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-[#E4F4EB] dark:bg-emerald-950/70 text-[#167D5A] dark:text-emerald-300 border border-[#167D5A]/20">
              <ShieldCheck className="w-3 h-3" />
              {activeProvider?.is_simulated ? 'AA Sandbox Mode (Simulated)' : 'Production AA Connected'}
            </span>
          </div>
          <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
            Consent-driven Account Aggregator architecture &amp; PDF/CSV bank statement intelligence.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {accounts.some((a) => a.status === 'CONNECTED') && USE_LIVE_BACKEND && (
            <button
              type="button"
              onClick={() => handleSync()}
              disabled={syncing}
              className="px-4 py-2 rounded-xl bg-[#167D5A] hover:bg-[#126649] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Syncing...' : 'Sync All Accounts'}
            </button>
          )}
        </div>
      </div>

      {/* Regulatory & Privacy Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#E4F4EB]/70 via-white to-[#F7F9FC] dark:from-emerald-950/40 dark:via-slate-900 dark:to-slate-900 border border-[#167D5A]/20 p-4 flex items-start gap-3 text-xs">
        <ShieldCheck className="w-4 h-4 text-[#167D5A] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold text-[#172B25] dark:text-slate-100">
            RBI Account Aggregator Compliance &amp; Zero-Credential Architecture
          </p>
          <p className="text-[#64748B] dark:text-slate-300">
            {activeProvider?.disclaimer ||
              'FinMind AI never scrapes UPI apps or stores banking passwords, UPI PINs, or OTPs. Production AA access requires FIU eligibility and TSP partner authorization.'}{' '}
            {!prodReady?.ready && (
              <span className="font-medium text-amber-700 dark:text-amber-400">
                Production AA gate: Disabled until FIU &amp; partner onboarding is configured.
              </span>
            )}
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl bg-[#E4F4EB] dark:bg-emerald-950/60 border border-[#167D5A]/30 px-4 py-2.5 text-xs font-semibold text-[#167D5A] dark:text-emerald-300">
          {successMsg}
        </div>
      )}

      {/* Overview KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3.5">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4">
          <p className="text-[11px] text-[#64748B]">Connected Accounts</p>
          <p className="font-display font-bold text-lg text-[#172B25] dark:text-white mt-0.5">
            {syncStatus?.active_accounts ?? 0}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4">
          <p className="text-[11px] text-[#64748B]">Imported / Synced Tx</p>
          <p className="font-display font-bold text-lg text-[#167D5A] mt-0.5">
            {syncStatus?.total_imported_transactions ?? 0}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4">
          <p className="text-[11px] text-[#64748B]">Last Sync</p>
          <p className="font-semibold text-xs text-[#172B25] dark:text-white mt-1 truncate">
            {syncStatus?.last_synced_at
              ? new Date(syncStatus.last_synced_at).toLocaleString('en-IN')
              : 'Not synced yet'}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4">
          <p className="text-[11px] text-[#64748B]">Monthly Income</p>
          <p className="font-display font-bold text-lg text-[#167D5A] mt-0.5">
            {formatMoney(currentSummary.income)}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4">
          <p className="text-[11px] text-[#64748B]">Monthly Expenses</p>
          <p className="font-display font-bold text-lg text-[#172B25] dark:text-white mt-0.5">
            {formatMoney(currentSummary.totalExpenses)}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4">
          <p className="text-[11px] text-[#64748B]">Monthly Savings</p>
          <p className="font-display font-bold text-lg text-[#167D5A] mt-0.5">
            {formatMoney(currentSummary.availableBalance)}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E5EAE7] dark:border-slate-800 pb-2">
        {[
          { id: 'connections', label: 'Account Connections & Consent', icon: Link2 },
          { id: 'imports', label: 'Import Bank Statement (PDF / CSV)', icon: FileSpreadsheet },
          { id: 'ledger', label: 'Synced Ledger & Spending Insights', icon: Sparkles },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                active
                  ? 'bg-[#167D5A] text-white'
                  : 'bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 text-[#64748B] hover:text-[#172B25]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading && !readiness ? (
        <LoadingSkeleton rows={4} />
      ) : activeTab === 'connections' ? (
        <div className="space-y-6">
          {/* Supported Institutions */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 space-y-4">
            <div>
              <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
                Connect Financial Institution
              </h3>
              <p className="text-xs text-[#64748B]">
                Start an explicit Account Aggregator consent flow. Accounts link only after consent approval.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {institutions.map((inst) => (
                <div
                  key={inst.id}
                  className="rounded-xl border border-[#E5EAE7] dark:border-slate-800 bg-[#F7F9FC]/60 dark:bg-slate-800/40 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="h-9 w-9 rounded-xl bg-[#E4F4EB] dark:bg-emerald-950/70 text-[#167D5A] flex items-center justify-center">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#172B25] dark:text-white">{inst.name}</p>
                      <p className="text-[10px] text-[#64748B]">Simulated AA Feed</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!USE_LIVE_BACKEND}
                    onClick={() => handleStartConnection(inst)}
                    className="w-full py-2 rounded-lg bg-[#167D5A] hover:bg-[#126649] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                  >
                    Connect via Consent
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Connected Accounts List */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 space-y-4">
            <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
              Linked Accounts &amp; Consent Details ({accounts.length})
            </h3>
            {accounts.length === 0 ? (
              <p className="text-xs text-[#64748B] py-4">
                No accounts connected yet. Initialize a sandbox bank connection above or import a CSV/PDF statement.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {accounts.map((acct) => {
                  const isConnected = acct.status === 'CONNECTED';
                  return (
                    <div
                      key={acct.id}
                      className="rounded-xl border border-[#E5EAE7] dark:border-slate-800 p-4 space-y-3 bg-[#F7F9FC]/50 dark:bg-slate-800/30"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-sm font-bold text-[#172B25] dark:text-white">
                              {acct.institution_name}
                            </p>
                            {acct.is_simulated && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800">
                                Sandbox
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#64748B]">
                            {acct.account_type} · {acct.masked_account_number}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                            isConnected
                              ? 'bg-[#E4F4EB] text-[#167D5A]'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {acct.status}
                        </span>
                      </div>

                      {acct.consent && (
                        <div className="rounded-lg bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-3 text-[11px] space-y-1 text-[#64748B]">
                          <p>
                            <strong className="text-[#172B25] dark:text-slate-200">Purpose:</strong> {acct.consent.purpose}
                          </p>
                          <p>
                            <strong className="text-[#172B25] dark:text-slate-200">Categories:</strong>{' '}
                            {(acct.consent.data_categories || []).join(', ')} · Frequency: {acct.consent.frequency}
                          </p>
                          <p>
                            <strong className="text-[#172B25] dark:text-slate-200">Validity:</strong>{' '}
                            {acct.consent.consent_start} to {acct.consent.consent_expiry}
                          </p>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                        <span className="text-[11px] text-[#64748B]">
                          Synced tx: <strong>{acct.total_synced_transactions}</strong>
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isConnected ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleSync(acct.id)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#167D5A] text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Sync Now
                              </button>
                              {acct.consent && (
                                <button
                                  type="button"
                                  onClick={() => handleRevokeConsent(acct.consent.id)}
                                  className="px-2.5 py-1.5 rounded-lg border border-amber-300 text-amber-700 text-[11px] font-semibold cursor-pointer"
                                >
                                  Revoke Consent
                                </button>
                              )}
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleStartConnection({ id: acct.institution_id })}
                              className="px-2.5 py-1.5 rounded-lg bg-[#E4F4EB] text-[#167D5A] text-[11px] font-semibold cursor-pointer"
                            >
                              Reconnect
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDisconnect(acct.id, true)}
                            className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-600 text-[11px] font-semibold cursor-pointer"
                          >
                            Disconnect &amp; Purge
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Sync History */}
          {syncHistory.length > 0 && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E5EAE7] dark:border-slate-800">
                <h3 className="font-display font-bold text-sm text-[#172B25] dark:text-white">
                  Recent Synchronization Audit Logs
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E5EAE7] dark:border-slate-800 text-[11px] uppercase text-[#64748B]">
                      <th className="py-2.5 px-4">Institution</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Fetched</th>
                      <th className="py-2.5 px-4 text-right">Imported</th>
                      <th className="py-2.5 px-4 text-right">Duplicates Skipped</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5EAE7]/70 dark:divide-slate-800">
                    {syncHistory.slice(0, 8).map((log) => (
                      <tr key={log.id}>
                        <td className="py-2.5 px-4 font-semibold">{log.institution_name}</td>
                        <td className="py-2.5 px-4">{log.status}</td>
                        <td className="py-2.5 px-4 text-right">{log.fetched_count}</td>
                        <td className="py-2.5 px-4 text-right font-semibold text-[#167D5A]">{log.imported_count}</td>
                        <td className="py-2.5 px-4 text-right text-[#64748B]">{log.skipped_duplicates}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : activeTab === 'imports' ? (
        <div className="space-y-6">
          {/* Upload Panel */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
                  Upload PDF or CSV Bank Statement
                </h3>
                <p className="text-xs text-[#64748B]">
                  Statements are parsed securely in memory (max 5 MB). Raw statement files are not retained after extraction.
                </p>
              </div>
              <select
                value={bankFormat}
                onChange={(e) => setBankFormat(e.target.value)}
                aria-label="Select bank format"
                className="h-9 px-3 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 text-xs font-semibold"
              >
                <option value="auto">Auto-Detect Bank Format</option>
                <option value="hdfc">HDFC Bank CSV / PDF</option>
                <option value="icici">ICICI Bank CSV / PDF</option>
                <option value="sbi">SBI CSV / PDF</option>
                <option value="axis">Axis Bank CSV / PDF</option>
                <option value="generic">Generic Date/Description/Amount</option>
              </select>
            </div>

            <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#167D5A]/30 bg-[#F7F9FC] dark:bg-slate-800/40 p-8 cursor-pointer hover:border-[#167D5A] transition-colors">
              <Upload className="w-7 h-7 text-[#167D5A] mb-2" />
              <span className="text-sm font-semibold text-[#172B25] dark:text-white">
                {uploading ? 'Extracting & Categorizing Transactions...' : 'Click to upload .CSV or .PDF statement'}
              </span>
              <span className="text-xs text-[#64748B] mt-1">
                Automatic duplicate detection · Internal transfer filtering · AI category prediction
              </span>
              <input
                type="file"
                accept=".csv,.pdf"
                onChange={handleFileUpload}
                disabled={uploading || !USE_LIVE_BACKEND}
                className="hidden"
              />
            </label>
          </div>

          {/* Preview & Confirmation */}
          {activeBatch && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
                    Statement Preview: {activeBatch.filename}
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Detected: <strong>{activeBatch.summary?.total_detected}</strong> · Ready:{' '}
                    <strong className="text-[#167D5A]">{activeBatch.summary?.ready_count}</strong> · Duplicates:{' '}
                    <strong className="text-amber-600">{activeBatch.summary?.duplicate_count}</strong> · Needs Review:{' '}
                    <strong>{activeBatch.summary?.needs_review_count}</strong> · Failed Rows:{' '}
                    <strong className="text-rose-600">{activeBatch.summary?.failed_rows_count}</strong>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleConfirmImport}
                  disabled={confirming || reviewedRows.filter((r) => r.selected).length === 0}
                  className="px-4 py-2 rounded-xl bg-[#167D5A] hover:bg-[#126649] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {confirming
                    ? 'Importing...'
                    : `Confirm & Import (${reviewedRows.filter((r) => r.selected).length})`}
                </button>
              </div>

              {activeBatch.error_report?.length > 0 && (
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 p-3 text-xs space-y-1">
                  <p className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Failed Row Error Report ({activeBatch.error_report.length})
                  </p>
                  <ul className="space-y-0.5 text-[11px] text-amber-900 dark:text-amber-200 max-h-24 overflow-y-auto">
                    {activeBatch.error_report.slice(0, 8).map((err, i) => (
                      <li key={i}>
                        Row {err.row_number}: {err.error}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E5EAE7] dark:border-slate-800 text-[11px] uppercase text-[#64748B]">
                      <th className="py-2.5 px-3">Import</th>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Description</th>
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-3">Category</th>
                      <th className="py-2.5 px-3 text-right">Amount</th>
                      <th className="py-2.5 px-3 text-right">Confidence</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5EAE7]/70 dark:divide-slate-800">
                    {reviewedRows.map((row, idx) => (
                      <tr key={row.row_id} className={row.is_duplicate ? 'bg-amber-50/40 dark:bg-amber-950/10' : ''}>
                        <td className="py-2.5 px-3">
                          <input
                            type="checkbox"
                            checked={Boolean(row.selected)}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setReviewedRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, selected: checked } : r))
                              );
                            }}
                          />
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">{row.date}</td>
                        <td className="py-2.5 px-3">
                          <p className="font-medium text-[#172B25] dark:text-white">{row.title}</p>
                          {row.is_duplicate && (
                            <p className="text-[10px] text-amber-700 font-semibold">Duplicate: {row.duplicate_reason}</p>
                          )}
                          {row.requires_review && !row.is_duplicate && (
                            <p className="text-[10px] text-amber-600">Low confidence — please verify</p>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <select
                            value={row.type}
                            onChange={(e) => {
                              const val = e.target.value;
                              setReviewedRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, type: val } : r))
                              );
                            }}
                            className="h-7 px-2 rounded-lg border border-[#E5EAE7] dark:border-slate-700 bg-white dark:bg-slate-800"
                          >
                            <option value="expense">expense</option>
                            <option value="income">income</option>
                            <option value="transfer">transfer</option>
                          </select>
                        </td>
                        <td className="py-2.5 px-3">
                          <select
                            value={row.category}
                            onChange={(e) => {
                              const val = e.target.value;
                              setReviewedRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, category: val } : r))
                              );
                            }}
                            className="h-7 px-2 rounded-lg border border-[#E5EAE7] dark:border-slate-700 bg-white dark:bg-slate-800"
                          >
                            {ALL_CATEGORIES.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold">{formatMoney(row.amount)}</td>
                        <td className="py-2.5 px-3 text-right text-[#64748B]">
                          {Math.round((row.confidence_score || 0) * 100)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Import History */}
          {importBatches.length > 0 && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 space-y-3">
              <h3 className="font-display font-bold text-sm text-[#172B25] dark:text-white">
                Statement Import History
              </h3>
              <div className="divide-y divide-[#E5EAE7]/70 dark:divide-slate-800 text-xs">
                {importBatches.map((b) => (
                  <div key={b.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#172B25] dark:text-white">
                        {b.filename} ({b.file_type})
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        Status: {b.status} · Imported: {b.imported_count}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteImportBatch(b.id, true)}
                      className="p-1.5 rounded-lg text-[#64748B] hover:text-rose-600 cursor-pointer"
                      title="Delete batch & imported transactions"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Filters */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
            <select
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
              className="h-9 px-3 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800"
            >
              <option value="all">All Accounts</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.institution_name} ({a.masked_account_number})
                </option>
              ))}
            </select>
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="h-9 px-3 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800"
            >
              <option value="all">All Sources</option>
              <option value="account_aggregator">Account Aggregator</option>
              <option value="statement_import">Statement Import</option>
              <option value="manual">Manual Entry</option>
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="h-9 px-3 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800"
            >
              <option value="all">All Types</option>
              <option value="expense">Expense</option>
              <option value="income">Income</option>
              <option value="transfer">Transfer</option>
            </select>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-9 px-3 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800"
            >
              <option value="All">All Categories</option>
              {ALL_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-9 px-3 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-9 px-3 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5">
              <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white mb-3">
                Top Spending Categories
              </h3>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topCategoriesChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis dataKey="category" tick={{ fontSize: 10, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} tickFormatter={(v) => formatMoney(v, { compact: true })} />
                    <Tooltip formatter={(v) => formatMoney(v)} />
                    <Bar dataKey="amount" fill="#167D5A" radius={[6, 6, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 space-y-2.5">
              <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
                AI Observations
              </h3>
              {aiInsights?.length > 0 ? (
                aiInsights.slice(0, 3).map((ins) => (
                  <div key={ins.id} className="rounded-xl bg-[#F7F9FC] dark:bg-slate-800/50 p-3 text-xs space-y-1">
                    <p className="font-semibold text-[#172B25] dark:text-white">{ins.title}</p>
                    <p className="text-[#64748B]">{ins.description}</p>
                  </div>
                ))
              ) : (
                <p className="text-xs text-[#64748B]">
                  Sync an account or import a statement to automatically generate AI observations.
                </p>
              )}
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 overflow-hidden">
            <TransactionTable transactions={importedLedger} />
          </div>
        </div>
      )}

      {/* Explicit AA Consent Authorization Modal */}
      {pendingConsent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#172B25]/45 backdrop-blur-[2px]">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-[#167D5A]" />
              <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
                Review Account Aggregator Consent
              </h3>
            </div>
            <p className="text-xs text-[#64748B]">
              Approve or reject this explicit sandbox consent request for{' '}
              <strong className="text-[#172B25] dark:text-white">{pendingConsent.institution_name}</strong>.
            </p>
            <div className="rounded-xl bg-[#F7F9FC] dark:bg-slate-800/60 border border-[#E5EAE7] dark:border-slate-700 p-3.5 text-xs space-y-1.5">
              <p><strong>Purpose:</strong> {pendingConsent.purpose}</p>
              <p><strong>Data Requested:</strong> {(pendingConsent.data_categories || []).join(', ')}</p>
              <p><strong>Frequency:</strong> {pendingConsent.frequency}</p>
              <p><strong>Validity Window:</strong> {pendingConsent.consent_start} to {pendingConsent.consent_expiry}</p>
              <p className="text-[11px] text-[#167D5A] font-medium pt-1">
                You can revoke consent or delete imported data at any time. No banking PINs or OTPs are collected.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => handleConsentDecision('reject')}
                className="px-4 py-2 rounded-xl border border-[#E5EAE7] dark:border-slate-700 text-xs font-semibold text-rose-600 inline-flex items-center gap-1 cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" />
                Reject
              </button>
              <button
                type="button"
                onClick={() => handleConsentDecision('approve')}
                className="px-4 py-2 rounded-xl bg-[#167D5A] hover:bg-[#126649] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Approve &amp; Connect
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
