import React, { useState } from 'react';
import {
  Send,
  Smartphone,
  RefreshCw,
  Copy,
  Check,
  WifiOff,
  Trash2,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  type ProduceListing,
  type ProduceOrder,
  type QueuedOfflineOrder,
  type SmsLogEntry,
} from '../types/marketplace';
import {
  HARVESTLINE_SMS_GATEWAY_NUMBER,
  buildNativeSmsLink,
} from '../utils/smsParser';
import { useCurrency } from '../context/CurrencyContext';

interface SmsDeskViewProps {
  prefillCommand: string;
  listings: ProduceListing[];
  orders: ProduceOrder[];
  smsLogs: SmsLogEntry[];
  offlineQueue: QueuedOfflineOrder[];
  isOnline: boolean;
  isSignedIn: boolean;
  syncingQueue: boolean;
  onRunSmsCommand: (command: string) => Promise<string>;
  onSyncOfflineQueue: () => Promise<void>;
  onDiscardQueuedOrder: (localId: string) => void;
  onSignInRequest: () => void;
}

const SAMPLE_SMS_COMMANDS = [
  'ORD 3 TOM1 NAKURU STAGE',
  'PRICE MAI2',
  'SELL 40KG KALE 1.80 RONGAI',
  'HELP',
];

export const SmsDeskView: React.FC<SmsDeskViewProps> = ({
  prefillCommand,
  listings,
  orders,
  smsLogs,
  offlineQueue,
  isOnline,
  isSignedIn,
  syncingQueue,
  onRunSmsCommand,
  onSyncOfflineQueue,
  onDiscardQueuedOrder,
  onSignInRequest,
}) => {
  const { formatPrice } = useCurrency();
  const [command, setCommand] = useState(prefillCommand || 'ORD 3 TOM1 NAKURU STAGE');
  const [submitting, setSubmitting] = useState(false);
  const [lastReply, setLastReply] = useState<string>('');
  const [copiedCode, setCopiedCode] = useState<string>('');

  React.useEffect(() => {
    if (prefillCommand) {
      setCommand(prefillCommand);
    }
  }, [prefillCommand]);

  const activeOrderSample = orders[0]?.orderCode;
  const quickTemplates = activeOrderSample
    ? [...SAMPLE_SMS_COMMANDS.slice(0, 2), `STATUS ${activeOrderSample}`, SAMPLE_SMS_COMMANDS[2]]
    : SAMPLE_SMS_COMMANDS;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!command.trim()) return;
    setSubmitting(true);
    try {
      const reply = await onRunSmsCommand(command);
      setLastReply(reply);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopy = (text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedCode(text);
    setTimeout(() => setCopiedCode(''), 1800);
  };

  return (
    <section className="space-y-8">
      <div className="border-b border-[#DCE3DA] pb-6">
        <p className="text-xs font-medium text-[#1B6B3A]">
          Offline SMS &amp; 2G Rural Access
        </p>
        <h1 className="mt-1 font-display text-3xl md:text-4xl font-bold text-[#14281D] tracking-tight text-balance">
          Order and list farm produce without mobile data
        </h1>
        <p className="mt-2.5 max-w-2xl text-sm md:text-base text-[#4B5B51] leading-relaxed">
          Farmers and buyers in low-connectivity areas can send short text commands to{' '}
          <span className="font-mono font-semibold text-[#14281D]">
            {HARVESTLINE_SMS_GATEWAY_NUMBER}
          </span>
          . When your phone has no data signal, orders queue locally on-device and sync automatically once online.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: SMS Composer & Native Launcher */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white border border-[#DCE3DA] rounded-2xl p-5 md:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold text-[#14281D]">
                SMS Gateway Composer
              </h2>
              <span className="font-mono text-xs tabular-nums text-[#526058]">
                {command.length}/{BLUEPRINT_LIMITS.maxSmsLength} chars (1 SMS)
              </span>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="sms-command-input"
                  className="block text-xs font-semibold text-[#35473D] mb-1.5"
                >
                  SMS Message Command
                </label>
                <textarea
                  id="sms-command-input"
                  rows={2}
                  maxLength={BLUEPRINT_LIMITS.maxSmsLength}
                  value={command}
                  onChange={(e) => setCommand(e.target.value)}
                  placeholder="ORD 3 TOM1 NAKURU STAGE"
                  className="w-full px-3.5 py-2.5 font-mono text-sm bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D] focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {quickTemplates.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setCommand(sample)}
                    className="min-h-[40px] px-3 py-1.5 text-xs font-mono font-medium bg-[#F1F5EF] hover:bg-[#E4EAE2] text-[#14281D] rounded-lg transition-colors whitespace-nowrap"
                  >
                    {sample}
                  </button>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[48px] flex-1 px-5 py-2.5 rounded-xl bg-[#1B6B3A] text-white text-sm font-semibold hover:bg-[#14532D] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <Send className="w-4 h-4" />
                  <span>
                    {submitting
                      ? 'Processing SMS...'
                      : isOnline
                        ? 'Process via HarvestLine Gateway'
                        : 'Queue SMS Offline'}
                  </span>
                </button>

                <a
                  href={buildNativeSmsLink(command)}
                  className="min-h-[48px] px-4 py-2.5 rounded-xl border border-[#DCE3DA] bg-white text-[#14281D] text-sm font-semibold hover:bg-[#F8FAF7] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <Smartphone className="w-4 h-4 text-[#1B6B3A]" />
                  <span>Open Phone SMS App</span>
                </a>
              </div>
            </form>

            {lastReply && (
              <div className="mt-4 pt-4 border-t border-[#E4EAE2]">
                <p className="text-xs font-semibold text-[#1B6B3A]">
                  Gateway SMS Confirmation (160-char reply)
                </p>
                <p className="mt-1.5 font-mono text-xs md:text-sm text-[#14281D] bg-[#EDF5F0] border border-[#C7DEC9] rounded-xl p-3.5 leading-relaxed">
                  {lastReply}
                </p>
              </div>
            )}
          </div>

          {/* Offline Order Outbox */}
          <div className="bg-white border border-[#DCE3DA] rounded-2xl p-5 md:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-[#14281D]">
                  Offline Order Outbox
                </h2>
                <p className="text-xs text-[#526058] mt-0.5 tabular-nums">
                  {offlineQueue.length} queued {offlineQueue.length === 1 ? 'order' : 'orders'} stored on this device
                </p>
              </div>
              {offlineQueue.length > 0 && (
                <button
                  type="button"
                  disabled={!isOnline || syncingQueue}
                  onClick={() => {
                    if (!isSignedIn) {
                      onSignInRequest();
                    } else {
                      void onSyncOfflineQueue();
                    }
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#14281D] text-white text-xs font-semibold hover:bg-[#1B6B3A] disabled:opacity-50 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingQueue ? 'animate-spin' : ''}`} />
                  <span>
                    {!isOnline
                      ? 'Waiting for Signal'
                      : !isSignedIn
                        ? 'Sign In to Sync'
                        : syncingQueue
                          ? 'Syncing...'
                          : 'Sync Queued Orders'}
                  </span>
                </button>
              )}
            </div>

            {offlineQueue.length === 0 ? (
              <p className="text-sm text-[#526058] py-2">
                No pending offline orders. Orders created while disconnected or via offline SMS appear here until synced.
              </p>
            ) : (
              <ul className="divide-y divide-[#E4EAE2]">
                {offlineQueue.map((item) => (
                  <li
                    key={item.localId}
                    className="py-3 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-[#7A4100] font-medium">
                        <WifiOff className="w-3.5 h-3.5 shrink-0" />
                        <span>Queued Offline · {item.channel === 'sms' ? 'SMS' : 'Web Draft'}</span>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-[#14281D] truncate">
                        {item.summaryText}
                      </p>
                      <p className="text-xs text-[#526058] mt-0.5 tabular-nums">
                        {item.deliveryMode} · {item.deliveryLandmark} · {formatPrice(item.totalAmount)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDiscardQueuedOrder(item.localId)}
                      aria-label="Discard queued order"
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#6A786E] hover:text-[#B42318]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Right: Shortcode Directory & Recent SMS Log */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-[#DCE3DA] rounded-2xl p-5 md:p-6">
            <h2 className="font-display text-xl font-bold text-[#14281D]">
              Active Farm Shortcodes
            </h2>
            <p className="text-xs text-[#526058] mt-1">
              Tap any code to prefill an SMS order command.
            </p>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E4EAE2] text-xs font-semibold text-[#526058]">
                    <th className="py-2 pr-3">Code</th>
                    <th className="py-2 pr-3">Produce</th>
                    <th className="py-2 pr-3 text-right">Price</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F4EE] text-sm">
                  {listings.map((item) => {
                    const sample = `ORD ${item.minOrderQty} ${item.shortcode} ${item.district.toUpperCase()} STAGE`;
                    return (
                      <tr key={item.id}>
                        <td className="py-2.5 pr-3 font-mono font-semibold text-[#1B6B3A]">
                          {item.shortcode}
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="font-medium text-[#14281D] leading-snug">
                            {item.title}
                          </div>
                          <div className="text-xs text-[#526058]">
                            {item.district} · {item.availableQty} {item.unit}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-[#14281D] whitespace-nowrap">
                          {formatPrice(item.pricePerUnit)}/{item.unit}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setCommand(sample);
                              handleCopy(sample);
                            }}
                            aria-label={`Use SMS shortcode ${item.shortcode}`}
                            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-[#35473D] hover:bg-[#F1F5EF]"
                          >
                            {copiedCode === sample ? (
                              <Check className="w-4 h-4 text-[#1B6B3A]" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-[#DCE3DA] rounded-2xl p-5 md:p-6">
            <h2 className="font-display text-xl font-bold text-[#14281D]">
              Recent SMS Ledger
            </h2>
            {smsLogs.length === 0 ? (
              <p className="mt-2 text-sm text-[#526058]">
                No SMS commands sent yet on this session.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[#E4EAE2]">
                {smsLogs.slice(0, 6).map((log) => (
                  <li key={log.id} className="py-3 first:pt-1 space-y-1">
                    <div className="flex items-center justify-between text-xs text-[#526058]">
                      <span className="font-semibold text-[#14281D]">{log.intent}</span>
                      {log.orderCode && (
                        <span className="font-mono text-[#1B6B3A]">{log.orderCode}</span>
                      )}
                    </div>
                    <p className="font-mono text-xs text-[#35473D]">
                      &gt; {log.rawCommand}
                    </p>
                    <p className="font-mono text-xs text-[#14532D] bg-[#F1F5EF] rounded-lg px-2.5 py-1.5">
                      {log.replyText}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
