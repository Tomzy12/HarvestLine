import React, { useMemo, useState } from 'react';
import {
  FileText,
  Download,
  Plus,
  Trash2,
  CheckCircle2,
  TrendingUp,
  ArrowDownCircle,
  Scale,
  Sprout,
} from 'lucide-react';
import { formatFriendlyErrorMessage } from '../firebase';
import type {
  FarmLedgerEntry,
  LedgerEntryType,
  ProduceOrder,
} from '../types/marketplace';
import { useCurrency } from '../context/CurrencyContext';
import { useLanguage } from '../context/LanguageContext';
import {
  convertCurrencyToUsd,
  convertUsdToCurrency,
  USD_TO_KES_RATE,
} from '../utils/currency';
import {
  buildSaccoStatementPdfBlob,
  triggerBlobDownload,
  type SaccoStatementLineItem,
} from '../utils/receiptPdf';

interface FarmLedgerPanelProps {
  farmerId: string;
  farmerName: string;
  farmName: string;
  district: string;
  farmerOrders: ProduceOrder[];
  entries: FarmLedgerEntry[];
  isOnline: boolean;
  onAddEntry: (payload: {
    entryType: LedgerEntryType;
    category: string;
    description: string;
    entryDate: string;
    amountUsd: number;
    weightKg?: number;
    cropName?: string;
    orderCode?: string;
  }) => Promise<void>;
  onDeleteEntry: (entryId: string) => Promise<void>;
}

const ENTRY_TYPE_META: Record<
  LedgerEntryType,
  { label: string; isOutflow: boolean; defaultCategory: string; categories: string[] }
> = {
  input_cost: {
    label: 'Input Cost',
    isOutflow: true,
    defaultCategory: 'Seeds & Fertilizer',
    categories: ['Seeds & Fertilizer', 'Agro-Chemicals', 'Labour', 'Transport & Fuel', 'Cold-Chain & Ice', 'Packaging Crates', 'Equipment', 'Other Cost'],
  },
  harvest_log: {
    label: 'Harvest Log',
    isOutflow: false,
    defaultCategory: 'Harvest Yield',
    categories: ['Harvest Yield', 'Fish Landing', 'Milk Collection', 'Graded Crate Lot'],
  },
  payout: {
    label: 'HarvestLine Payout',
    isOutflow: false,
    defaultCategory: 'Order Settlement',
    categories: ['Order Settlement', 'Escrow Release', 'Co-op Bonus', 'Pre-Order Deposit'],
  },
  other_income: {
    label: 'Local / Other Income',
    isOutflow: false,
    defaultCategory: 'Local Market Sale',
    categories: ['Local Market Sale', 'Farm-Gate Cash', 'SACCO Rebate', 'Other Income'],
  },
};

function currentMonthKey(): string {
  return new Date().toISOString().slice(0, 7);
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return new Date(y, m - 1, 1).toLocaleDateString('en-KE', {
    month: 'long',
    year: 'numeric',
  });
}

function escapeCsv(v: string | number): string {
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const FarmLedgerPanel: React.FC<FarmLedgerPanelProps> = ({
  farmerId,
  farmerName,
  farmName,
  district,
  farmerOrders,
  entries,
  isOnline,
  onAddEntry,
  onDeleteEntry,
}) => {
  const { currency, formatPrice } = useCurrency();
  const { t } = useLanguage();

  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey());
  const [entryType, setEntryType] = useState<LedgerEntryType>('input_cost');
  const [category, setCategory] = useState<string>(ENTRY_TYPE_META.input_cost.defaultCategory);
  const [description, setDescription] = useState('');
  const [entryDate, setEntryDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [amountInput, setAmountInput] = useState('');
  const [weightKgInput, setWeightKgInput] = useState('');
  const [cropName, setCropName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');
  const [errMsg, setErrMsg] = useState('');

  // Auto-sync delivered / paid HarvestLine orders for the selected month as verified payout lines
  const monthDeliveredOrders = useMemo(() => {
    return farmerOrders.filter((o) => {
      if (o.farmerId !== farmerId) return false;
      if (o.status !== 'delivered' && o.escrowStatus !== 'released') return false;
      const ms = o.updatedAtMs || o.createdAtMs || Date.now();
      return new Date(ms).toISOString().slice(0, 7) === selectedMonth;
    });
  }, [farmerOrders, farmerId, selectedMonth]);

  const monthEntries = useMemo(
    () =>
      entries
        .filter((e) => e.entryDate.startsWith(selectedMonth))
        .sort((a, b) => b.entryDate.localeCompare(a.entryDate)),
    [entries, selectedMonth]
  );

  const summary = useMemo(() => {
    const orderPayoutsUsd = monthDeliveredOrders.reduce((s, o) => s + o.totalAmount, 0);
    const manualPayoutsUsd = monthEntries
      .filter((e) => e.entryType === 'payout')
      .reduce((s, e) => s + e.amountUsd, 0);
    const otherIncomeUsd = monthEntries
      .filter((e) => e.entryType === 'other_income')
      .reduce((s, e) => s + e.amountUsd, 0);
    const inputCostsUsd = monthEntries
      .filter((e) => e.entryType === 'input_cost')
      .reduce((s, e) => s + e.amountUsd, 0);
    const harvestWeightKg =
      monthEntries.reduce((s, e) => s + (e.weightKg || 0), 0) +
      monthDeliveredOrders.reduce((s, o) => s + (o.deliveryWeightKg || 0), 0);

    const totalPayoutsUsd = orderPayoutsUsd + manualPayoutsUsd;
    const netMarginUsd = totalPayoutsUsd + otherIncomeUsd - inputCostsUsd;

    return {
      orderPayoutsUsd,
      manualPayoutsUsd,
      totalPayoutsUsd,
      otherIncomeUsd,
      inputCostsUsd,
      netMarginUsd,
      harvestWeightKg: Number(harvestWeightKg.toFixed(1)),
    };
  }, [monthDeliveredOrders, monthEntries]);

  const combinedRows = useMemo(() => {
    const syncedRows = monthDeliveredOrders.map((o) => {
      const dateStr = new Date(o.updatedAtMs || o.createdAtMs || Date.now())
        .toISOString()
        .slice(0, 10);
      return {
        key: `order_${o.id}`,
        isAutoOrder: true,
        entryId: '',
        date: dateStr,
        typeLabel: 'HarvestLine Order',
        category: o.paymentMethod,
        description: `${o.orderCode} · ${o.summaryText}`,
        weightKg: o.deliveryWeightKg || 0,
        amountUsd: o.totalAmount,
        isOutflow: false,
      };
    });

    const manualRows = monthEntries.map((e) => ({
      key: `entry_${e.id}`,
      isAutoOrder: false,
      entryId: e.id,
      date: e.entryDate,
      typeLabel: ENTRY_TYPE_META[e.entryType].label,
      category: e.category,
      description: e.cropName ? `${e.cropName}: ${e.description}` : e.description,
      weightKg: e.weightKg || 0,
      amountUsd: e.amountUsd,
      isOutflow: ENTRY_TYPE_META[e.entryType].isOutflow,
    }));

    return [...syncedRows, ...manualRows].sort((a, b) => b.date.localeCompare(a.date));
  }, [monthDeliveredOrders, monthEntries]);

  const handleTypeChange = (next: LedgerEntryType) => {
    setEntryType(next);
    setCategory(ENTRY_TYPE_META[next].defaultCategory);
    if (next === 'harvest_log' && !amountInput) {
      setAmountInput('0');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg('');
    setNotice('');

    const rawAmt = Number(amountInput || 0);
    const rawWeight = weightKgInput ? Number(weightKgInput) : undefined;
    if (description.trim().length < 2) {
      setErrMsg('Please add a brief description for this ledger entry.');
      return;
    }
    if (!Number.isFinite(rawAmt) || rawAmt < 0) {
      setErrMsg('Enter a valid non-negative amount.');
      return;
    }
    if (entryType !== 'harvest_log' && rawAmt <= 0) {
      setErrMsg('Enter an amount greater than 0 for costs, payouts, or income.');
      return;
    }
    if (rawWeight !== undefined && (!Number.isFinite(rawWeight) || rawWeight < 0)) {
      setErrMsg('Harvest weight must be a non-negative number in kg.');
      return;
    }

    setSubmitting(true);
    try {
      await onAddEntry({
        entryType,
        category,
        description: description.trim().slice(0, 180),
        entryDate,
        amountUsd: Number(convertCurrencyToUsd(rawAmt, currency).toFixed(2)),
        ...(rawWeight !== undefined && rawWeight > 0 ? { weightKg: Number(rawWeight.toFixed(1)) } : {}),
        ...(cropName.trim() ? { cropName: cropName.trim().slice(0, 80) } : {}),
      });
      setDescription('');
      setAmountInput(entryType === 'harvest_log' ? '0' : '');
      setWeightKgInput('');
      setNotice('Ledger entry saved to your private account.');
      window.setTimeout(() => setNotice(''), 3500);
    } catch (err) {
      setErrMsg(formatFriendlyErrorMessage(err, 'Unable to save ledger entry.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadPdf = () => {
    try {
      const statementRef = `HL-SACCO-${selectedMonth.replace('-', '')}-${farmerId.slice(0, 5).toUpperCase()}`;
      const lines: SaccoStatementLineItem[] = combinedRows.map((row) => ({
        date: row.date,
        typeLabel: row.typeLabel,
        category: row.category,
        description: row.description,
        weightLabel: row.weightKg > 0 ? `${row.weightKg.toFixed(1)} kg` : '-',
        amountLabel: `${row.isOutflow ? '-' : '+'}${formatPrice(row.amountUsd)}`,
        isOutflow: row.isOutflow,
      }));

      const blob = buildSaccoStatementPdfBlob({
        statementRef,
        monthLabel: formatMonthLabel(selectedMonth),
        farmerName: farmerName || 'Registered Farmer',
        farmOrCoopName: farmName || `${farmerName || 'HarvestLine'} Farm Ledger`,
        district: district || 'Kenya',
        currencyLabel: `${currency} (Ref ${USD_TO_KES_RATE} KES/USD)`,
        generatedAtLabel: new Date().toLocaleDateString('en-KE', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }),
        totalPayoutsLabel: formatPrice(summary.totalPayoutsUsd),
        totalOtherIncomeLabel:
          summary.otherIncomeUsd > 0 ? formatPrice(summary.otherIncomeUsd) : '',
        totalInputCostsLabel: formatPrice(summary.inputCostsUsd),
        netMarginLabel: `${summary.netMarginUsd < 0 ? '-' : ''}${formatPrice(Math.abs(summary.netMarginUsd))}`,
        totalHarvestKgLabel: `${summary.harvestWeightKg.toFixed(1)} kg`,
        deliveredOrdersCount: monthDeliveredOrders.length,
        lines,
      });
      triggerBlobDownload(blob, `harvestline-sacco-statement-${selectedMonth}.pdf`);
      setNotice(`Downloaded ${formatMonthLabel(selectedMonth)} Co-op / SACCO PDF statement.`);
      window.setTimeout(() => setNotice(''), 4000);
    } catch {
      setErrMsg('Could not generate PDF statement. Try CSV export below.');
    }
  };

  const handleDownloadCsv = () => {
    const header = [
      'Date',
      'Type',
      'Category',
      'Description',
      'Weight (kg)',
      `Amount (${currency})`,
      'Direction',
    ];
    const body = combinedRows.map((row) => [
      row.date,
      row.typeLabel,
      row.category,
      row.description,
      row.weightKg > 0 ? row.weightKg.toFixed(1) : '',
      convertUsdToCurrency(row.amountUsd, currency),
      row.isOutflow ? 'Outflow' : 'Inflow',
    ]);
    const csv = [header, ...body].map((r) => r.map(escapeCsv).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    triggerBlobDownload(blob, `harvestline-farm-ledger-${selectedMonth}.csv`);
    setNotice(`Exported CSV ledger for ${formatMonthLabel(selectedMonth)}.`);
    window.setTimeout(() => setNotice(''), 3500);
  };

  return (
    <div className="space-y-6">
      {/* Header & Month Selector */}
      <div className="bg-white border border-[#DCE3DA] rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-[#1B6B3A]">
            Private Farmer Accounting · Ready for Credit &amp; Cooperative Review
          </p>
          <h2 className="font-display text-2xl font-bold text-[#14281D]">
            {t('ledgerTitle')}
          </h2>
          <p className="text-xs text-[#4B5B51]">
            Completed HarvestLine orders sync automatically as payouts. Add input costs, harvest weights, or local sales below.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value || currentMonthKey())}
            aria-label="Statement month"
            className="min-h-[42px] px-3 py-1.5 rounded-xl border border-[#DCE3DA] bg-[#F8FAF7] font-mono text-xs font-semibold text-[#14281D]"
          />
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileText className="w-4 h-4 shrink-0" />
            <span>{t('ledgerDownloadPdf')}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DCE3DA] bg-white text-[#14281D] text-xs font-semibold hover:bg-[#F1F5EF] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#1B6B3A] shrink-0" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* 4 Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#EDF5F0] border border-[#C7DEC9] rounded-xl p-4 space-y-1">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#14532D]">
            <TrendingUp className="w-3.5 h-3.5" />
            <span>HarvestLine Payouts</span>
          </p>
          <p className="font-mono text-xl font-bold tabular-nums text-[#14281D]">
            {formatPrice(summary.totalPayoutsUsd)}
          </p>
          <p className="text-[11px] text-[#35473D]">
            {monthDeliveredOrders.length} delivered orders + {formatPrice(summary.otherIncomeUsd)} local
          </p>
        </div>

        <div className="bg-[#FEF6EC] border border-[#F0D5B2] rounded-xl p-4 space-y-1">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#7A4100]">
            <ArrowDownCircle className="w-3.5 h-3.5" />
            <span>Input Costs</span>
          </p>
          <p className="font-mono text-xl font-bold tabular-nums text-[#7A4100]">
            {formatPrice(summary.inputCostsUsd)}
          </p>
          <p className="text-[11px] text-[#7A4100]">
            Seeds, labour, freight &amp; cold-chain
          </p>
        </div>

        <div className="bg-white border border-[#DCE3DA] rounded-xl p-4 space-y-1">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#35473D]">
            <Scale className="w-3.5 h-3.5 text-[#1B6B3A]" />
            <span>Net Margin</span>
          </p>
          <p
            className={`font-mono text-xl font-bold tabular-nums ${
              summary.netMarginUsd >= 0 ? 'text-[#1B6B3A]' : 'text-[#B42318]'
            }`}
          >
            {summary.netMarginUsd < 0 ? '-' : ''}
            {formatPrice(Math.abs(summary.netMarginUsd))}
          </p>
          <p className="text-[11px] text-[#526058]">
            {formatMonthLabel(selectedMonth)}
          </p>
        </div>

        <div className="bg-white border border-[#DCE3DA] rounded-xl p-4 space-y-1">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#35473D]">
            <Sprout className="w-3.5 h-3.5 text-[#1B6B3A]" />
            <span>Harvest Weight</span>
          </p>
          <p className="font-mono text-xl font-bold tabular-nums text-[#14281D]">
            {summary.harvestWeightKg.toFixed(1)} kg
          </p>
          <p className="text-[11px] text-[#526058]">
            Logged yields + dispatched kg
          </p>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="text-xs font-medium text-[#14532D] bg-[#EDF5F0] border border-[#C7DEC9] rounded-xl px-4 py-2.5 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {errMsg && (
        <div
          role="alert"
          className="text-xs font-medium text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-xl px-4 py-2.5"
        >
          {errMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Quick Entry Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white border border-[#DCE3DA] rounded-2xl p-5 space-y-3.5"
        >
          <h3 className="font-display text-lg font-bold text-[#14281D]">
            Record Farm Entry
          </h3>

          <div className="grid grid-cols-2 gap-1.5 bg-[#EDF2EC] p-1 rounded-xl">
            {(Object.keys(ENTRY_TYPE_META) as LedgerEntryType[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => handleTypeChange(key)}
                className={`min-h-[36px] px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                  entryType === key
                    ? 'bg-white text-[#14281D] shadow-xs'
                    : 'text-[#4B5B51] hover:text-[#14281D]'
                }`}
              >
                {ENTRY_TYPE_META[key].label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#35473D] mb-1">
                Date
              </label>
              <input
                type="date"
                required
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[#DCE3DA] bg-[#F8FAF7] font-mono text-xs text-[#14281D]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#35473D] mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-[#DCE3DA] bg-[#F8FAF7] text-xs text-[#14281D]"
              >
                {ENTRY_TYPE_META[entryType].categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#35473D] mb-1">
              Description
            </label>
            <input
              type="text"
              required
              maxLength={180}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                entryType === 'input_cost'
                  ? 'e.g., DAP fertilizer 50 kg bag + transport'
                  : entryType === 'harvest_log'
                    ? 'e.g., Morning graded Roma tomato picking'
                    : 'e.g., Local kiosk cash sale or M-Pesa payout'
              }
              className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[#DCE3DA] bg-[#F8FAF7] text-xs text-[#14281D]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#35473D] mb-1">
                Amount ({currency})
              </label>
              <input
                type="number"
                step={currency === 'KES' ? '1' : '0.01'}
                min="0"
                required={entryType !== 'harvest_log'}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0"
                className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[#DCE3DA] bg-[#F8FAF7] font-mono text-xs tabular-nums text-[#14281D]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#35473D] mb-1">
                Weight (kg, opt.)
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={weightKgInput}
                onChange={(e) => setWeightKgInput(e.target.value)}
                placeholder="e.g. 220"
                className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[#DCE3DA] bg-[#F8FAF7] font-mono text-xs tabular-nums text-[#14281D]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#35473D] mb-1">
                Crop / Lot (opt.)
              </label>
              <input
                type="text"
                maxLength={80}
                value={cropName}
                onChange={(e) => setCropName(e.target.value)}
                placeholder="Tomatoes"
                className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[#DCE3DA] bg-[#F8FAF7] text-xs text-[#14281D]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !isOnline}
            className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#14281D] text-white text-xs font-semibold hover:bg-[#1B6B3A] disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>{submitting ? 'Saving...' : 'Add to Farm Ledger'}</span>
          </button>
        </form>

        {/* Ledger Table */}
        <div className="lg:col-span-7 bg-white border border-[#DCE3DA] rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E4EAE2] flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#14281D]">
              {formatMonthLabel(selectedMonth)} Entries ({combinedRows.length})
            </h3>
            <span className="text-[11px] text-[#526058]">Private to your account</span>
          </div>

          {combinedRows.length === 0 ? (
            <div className="p-8 text-center space-y-1.5">
              <p className="text-sm font-semibold text-[#14281D]">
                No entries recorded for {formatMonthLabel(selectedMonth)}
              </p>
              <p className="text-xs text-[#526058]">
                Add seeds, labour, harvest yields, or local sales on the left. Completed HarvestLine orders appear here automatically.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[500px]">
                <thead>
                  <tr className="border-b border-[#E4EAE2] text-[11px] font-semibold text-[#526058]">
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-3">Type &amp; Details</th>
                    <th className="py-2.5 px-3 text-right">Weight</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                    <th className="py-2.5 px-3 text-right" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F4EE] text-xs">
                  {combinedRows.map((row) => (
                    <tr key={row.key} className="hover:bg-[#F8FAF7]">
                      <td className="py-3 px-4 font-mono text-[11px] text-[#526058] whitespace-nowrap">
                        {row.date}
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-[#14281D]">{row.description}</p>
                        <p className="text-[11px] text-[#526058]">
                          {row.typeLabel} · {row.category}
                          {row.isAutoOrder ? ' · Auto-synced' : ''}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#4B5B51] whitespace-nowrap">
                        {row.weightKg > 0 ? `${row.weightKg.toFixed(1)} kg` : '—'}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                          row.isOutflow ? 'text-[#7A4100]' : 'text-[#1B6B3A]'
                        }`}
                      >
                        {row.amountUsd > 0
                          ? `${row.isOutflow ? '-' : '+'}${formatPrice(row.amountUsd)}`
                          : '—'}
                      </td>
                      <td className="py-3 px-3 text-right">
                        {!row.isAutoOrder && (
                          <button
                            type="button"
                            onClick={() => void onDeleteEntry(row.entryId)}
                            aria-label="Delete ledger entry"
                            className="p-1.5 rounded-lg text-[#6A786E] hover:text-[#B42318] hover:bg-[#FEF3F2]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
