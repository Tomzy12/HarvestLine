import React, { useState } from 'react';
import { Send, Bot, WifiOff, BookOpen } from 'lucide-react';
import {
  MOBILE_MONEY_CHANNELS,
  getStockState,
  type ProduceListing,
  type ProduceOrder,
} from '../types/marketplace';
import { SITE_CONTACT } from '../config/siteContact';
import { useCurrency } from '../context/CurrencyContext';
import { formatMoney, type CurrencyCode } from '../utils/currency';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  source: 'gemini' | 'offline_guide';
  isError?: boolean;
}

interface SupportChatbotProps {
  listings: ProduceListing[];
  orders: ProduceOrder[];
  isOnline: boolean;
  onJumpToView?: (view: 'market' | 'orders' | 'sms' | 'sell') => void;
}

const STARTER_PROMPTS = [
  'What produce is in stock right now?',
  'How do I order using SMS?',
  'How do I pay with M-Pesa or Airtel Money?',
  'How do I generate a delivery receipt?',
];

function answerFromOfflineGuide(
  question: string,
  listings: ProduceListing[],
  orders: ProduceOrder[],
  currency: CurrencyCode
): string {
  const q = question.toLowerCase();

  if (q.includes('receipt') || q.includes('pdf') || q.includes('print') || q.includes('invoice')) {
    const delivered = orders.filter((o) => o.status === 'delivered' || o.status === 'in_transit');
    if (delivered.length > 0) {
      const sample = delivered[0];
      return `Open Orders, select ${sample.orderCode} (${sample.status.replace('_', ' ')}), and tap "Generate Receipt" to view, print/save PDF, download an HTML copy, or copy a text receipt for SMS/WhatsApp.`;
    }
    return 'Once a farmer dispatches an order (In Transit) or delivery is confirmed (Delivered), open the Orders tab, select the order, and tap "Generate Receipt" to print, download, or copy your official HL-RCP receipt.';
  }

  if (q.includes('mpesa') || q.includes('m-pesa') || q.includes('airtel') || q.includes('pay') || q.includes('cod')) {
    return `You can pay at checkout with:\n1. M-Pesa: Paybill ${MOBILE_MONEY_CHANNELS.mpesa.paybill} (Account: your Order Code) or dial ${MOBILE_MONEY_CHANNELS.mpesa.ussd}.\n2. Airtel Money: Merchant ${MOBILE_MONEY_CHANNELS.airtel.merchantCode} or dial ${MOBILE_MONEY_CHANNELS.airtel.ussd}.\n3. Cash on Delivery.\nAfter paying, enter your transaction code inside Orders so the farmer can confirm receipt.`;
  }

  if (q.includes('sms') || q.includes('2g') || q.includes('shortcode') || q.includes('offline')) {
    const codes = listings
      .slice(0, 4)
      .map((l) => `${l.shortcode} (${l.title} ${formatMoney(l.pricePerUnit, currency)}/${l.unit})`)
      .join(', ');
    return `Text ${SITE_CONTACT.smsGateway} (<= 160 chars) or test in SMS Desk:\n- Order: ORD <QTY> <CODE> <LANDMARK> (e.g. ORD 3 TOM1 STAGE)\n- Price check: PRICE TOM1\n- Track order: STATUS HL-1234\n- List harvest: SELL MAIZE 50 SACK 24 NAKURU\nActive codes: ${codes || 'Check Market cards for 4-char codes.'}`;
  }

  if (q.includes('stock') || q.includes('price') || q.includes('available') || q.includes('produce') || q.includes('tomato') || q.includes('maize') || q.includes('buy')) {
    const inStock = listings.filter((l) => {
      const s = getStockState(l.availableQty, l.minOrderQty);
      return s.state !== 'out_of_stock';
    });
    if (inStock.length === 0) {
      return 'No active produce items are currently showing in stock. Check back soon or open Seller Desk to publish harvests.';
    }
    const lines = inStock.slice(0, 5).map((item) => {
      const s = getStockState(item.availableQty, item.minOrderQty);
      return `- ${item.title} [${item.shortcode}]: ${formatMoney(item.pricePerUnit, currency)}/${item.unit} (${item.availableQty} ${item.unit} · ${s.label}) from ${item.district}`;
    });
    return `Currently available in the marketplace:\n${lines.join('\n')}\nTap any item in Market to read its full description and add it to your Order Bag.`;
  }

  if (q.includes('sell') || q.includes('farmer') || q.includes('list') || q.includes('inventory')) {
    return 'Open "Sell Produce" (Seller Desk) to publish harvests with full descriptions, unit pricing, and available stock. You can restock quantities or mark items Out of Stock / Paused anytime.';
  }

  if (q.includes('order') || q.includes('deliver') || q.includes('track') || q.includes('status') || q.includes('rider')) {
    if (orders.length > 0) {
      const steps: Record<string, string> = {
        pending: 'Step 1/5 (Placed)',
        confirmed: 'Step 2/5 (Confirmed)',
        packed: 'Step 3/5 (Packed)',
        in_transit: 'Step 4/5 (In Transit)',
        delivered: 'Step 5/5 (Delivered)',
        disputed: 'Disputed (Under Review)',
        cancelled: 'Cancelled',
      };
      const summary = orders
        .slice(0, 3)
        .map(
          (o) =>
            `- ${o.orderCode}: ${steps[o.status] || o.status} · ${o.deliveryMode} -> ${o.deliveryLandmark}${o.deliveryNote ? ` (${o.deliveryNote})` : ''}`
        )
        .join('\n');
      return `Live status of your recent orders:\n${summary}\nTap "Track Order" or open the Orders tab to see the full 5-step timeline and rider notes, or text TRACK <CODE> in SMS Desk.`;
    }
    return 'Tap "Track Order" to look up any Order Code (HL-...) or Receipt Code, open Orders for the 5-step delivery timeline (Placed -> Confirmed -> Packed -> In Transit -> Delivered), or text TRACK HL-1234 in SMS Desk.';
  }

  return 'I can help with active produce prices & stock, SMS ordering codes (ORD / PRICE / STATUS / SELL), M-Pesa & Airtel Money payments, delivery coordination, and generating online delivery receipts. Try one of the quick questions above or switch to Live AI when online.';
}

export const SupportChatbot: React.FC<SupportChatbotProps> = ({
  listings,
  orders,
  isOnline,
  onJumpToView,
}) => {
  const { currency } = useCurrency();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      source: 'offline_guide',
      text: 'Welcome to the HarvestLine Assistant. Ask about produce stock, SMS ordering commands, M-Pesa or Airtel Money checkout, or generating delivery receipts.',
    },
  ]);
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<'auto' | 'offline'>('auto');
  const [loading, setLoading] = useState(false);

  const effectiveOfflineMode = !isOnline || mode === 'offline';

  const sendMessage = async (rawPrompt?: string, forceOffline = false) => {
    const trimmed = (rawPrompt ?? input).trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
      source: effectiveOfflineMode || forceOffline ? 'offline_guide' : 'gemini',
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!rawPrompt) setInput('');

    if (effectiveOfflineMode || forceOffline) {
      const reply = answerFromOfflineGuide(trimmed, listings, orders, currency);
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          source: 'offline_guide',
          text: reply,
        },
      ]);
      return;
    }

    setLoading(true);
    try {
      const catalogSummary = listings.slice(0, 15).map((item) => ({
        shortcode: item.shortcode,
        title: item.title,
        unit: item.unit,
        pricePerUnit: item.pricePerUnit,
        stockLabel: getStockState(item.availableQty, item.minOrderQty).label,
        district: item.district,
      }));
      const orderSummary = orders.slice(0, 5).map((o) => ({
        orderCode: o.orderCode,
        status: o.status,
        paymentMethod: o.paymentMethod,
        paymentStatus: o.paymentStatus,
        deliveryMode: o.deliveryMode,
      }));

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          currency,
          history: nextHistory
            .filter((m) => !m.isError)
            .slice(-6)
            .map((m) => ({ role: m.role, text: m.text })),
          catalog: catalogSummary,
          orders: orderSummary,
        }),
      });

      const data = (await res.json()) as { reply?: string; error?: string };
      const replyText = data.reply?.trim();
      if (!res.ok || !replyText) {
        const errText =
          data.error ||
          `Live AI request failed (HTTP ${res.status}). You can switch to Offline Quick Guide below.`;
        setMessages((prev) => [
          ...prev,
          {
            id: `err_${Date.now()}`,
            role: 'assistant',
            source: 'gemini',
            isError: true,
            text: errText,
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `ai_${Date.now()}`,
          role: 'assistant',
          source: 'gemini',
          text: replyText,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'assistant',
          source: 'gemini',
          isError: true,
          text: 'Could not reach the live assistant endpoint. Switch to Offline Quick Guide for instant zero-data answers.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white border border-[#DCE3DA] rounded-2xl overflow-hidden">
      <div className="px-5 py-4 border-b border-[#E4EAE2] bg-[#F8FAF7] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Bot className="w-4 h-4 text-[#1B6B3A]" />
          <div>
            <h3 className="text-sm font-semibold text-[#14281D]">
              HarvestLine Support Assistant
            </h3>
            <p className="text-xs text-[#526058]">
              {effectiveOfflineMode
                ? 'Offline Quick Guide active (0 KB external data)'
                : 'Live AI Assistant connected (English & Swahili)'}
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#EDF2EC] rounded-xl">
          <button
            type="button"
            onClick={() => setMode('auto')}
            disabled={!isOnline}
            className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              !effectiveOfflineMode
                ? 'bg-white text-[#14281D] shadow-xs'
                : 'text-[#4B5B51] disabled:opacity-50'
            }`}
          >
            Live AI
          </button>
          <button
            type="button"
            onClick={() => setMode('offline')}
            className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              effectiveOfflineMode
                ? 'bg-white text-[#14281D] shadow-xs'
                : 'text-[#4B5B51]'
            }`}
          >
            Offline Guide
          </button>
        </div>
      </div>

      {!isOnline && (
        <div className="px-5 py-2.5 bg-[#FEF7EC] border-b border-[#F5D0A9] text-xs text-[#7A4100] flex items-center gap-2">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>
            You are offline. The built-in Offline Quick Guide will answer immediately from your cached catalog and orders.
          </span>
        </div>
      )}

      {/* Message Thread */}
      <div className="p-5 space-y-3 max-h-[360px] overflow-y-auto bg-[#F8FAF7]">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`p-3.5 rounded-xl border text-xs sm:text-sm whitespace-pre-line leading-relaxed ${
              msg.role === 'user'
                ? 'bg-[#EDF5F0] border-[#C7DEC9] text-[#14281D] ml-8'
                : msg.isError
                  ? 'bg-[#FEF3F2] border-[#FECDCA] text-[#B42318] mr-8'
                  : 'bg-white border-[#DCE3DA] text-[#14281D] mr-8'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-[11px] text-[#526058] mb-1">
              <span className="font-semibold text-[#14281D]">
                {msg.role === 'user'
                  ? 'You'
                  : msg.source === 'gemini'
                    ? 'HarvestLine AI'
                    : 'Offline Quick Guide'}
              </span>
            </div>
            <p>{msg.text}</p>
            {msg.isError && (
              <button
                type="button"
                onClick={() => {
                  const lastUser = [...messages].reverse().find((m) => m.role === 'user');
                  setMode('offline');
                  if (lastUser) {
                    void sendMessage(lastUser.text, true);
                  }
                }}
                className="mt-2 min-h-[36px] px-3 py-1 rounded-lg bg-white border border-[#DCE3DA] text-xs font-semibold text-[#14281D] hover:bg-[#F8FAF7] inline-flex items-center gap-1.5"
              >
                <BookOpen className="w-3.5 h-3.5 text-[#1B6B3A]" />
                <span>Answer via Offline Quick Guide</span>
              </button>
            )}
          </div>
        ))}
        {loading && (
          <div className="p-3.5 rounded-xl border border-[#DCE3DA] bg-white text-xs text-[#526058] mr-8">
            Checking HarvestLine assistant...
          </div>
        )}
      </div>

      {/* Starter Prompts & Input */}
      <div className="p-4 border-t border-[#E4EAE2] bg-white space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {STARTER_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={loading}
              onClick={() => void sendMessage(prompt)}
              className="min-h-[36px] px-3 py-1 rounded-lg border border-[#DCE3DA] bg-[#F8FAF7] hover:bg-[#EDF5F0] text-xs font-medium text-[#35473D] transition-colors"
            >
              {prompt}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={600}
            placeholder={
              effectiveOfflineMode
                ? 'Ask offline guide (SMS codes, M-Pesa, stock, receipts)...'
                : 'Ask anything in English or Swahili...'
            }
            className="flex-1 min-h-[44px] px-3.5 py-2 text-sm bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D] focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Ask</span>
          </button>
        </form>

        {onJumpToView && (
          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-[#526058]">
            <span>Quick shortcuts:</span>
            <button
              type="button"
              onClick={() => onJumpToView('market')}
              className="font-semibold text-[#1B6B3A] hover:underline"
            >
              Market
            </button>
            <button
              type="button"
              onClick={() => onJumpToView('sms')}
              className="font-semibold text-[#1B6B3A] hover:underline"
            >
              SMS Desk
            </button>
            <button
              type="button"
              onClick={() => onJumpToView('orders')}
              className="font-semibold text-[#1B6B3A] hover:underline"
            >
              Orders &amp; Receipts
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
