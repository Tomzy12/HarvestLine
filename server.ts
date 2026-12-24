import 'dotenv/config';
import express from 'express';
import http from 'http';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface ChatHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

interface CatalogSummaryItem {
  shortcode: string;
  title: string;
  unit: string;
  pricePerUnit: number;
  stockLabel: string;
  district: string;
}

interface OrderSummaryItem {
  orderCode: string;
  status: string;
  paymentMethod: string;
  paymentStatus?: string;
  deliveryMode: string;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const HARVESTLINE_SYSTEM_INSTRUCTION = `You are the HarvestLine Support Assistant, helping rural smallholder farmers and produce buyers use the HarvestLine marketplace.
Keep answers concise, practical, and easy to read on small mobile screens (short paragraphs or crisp bullet points, no markdown tables).
You can reply in English or Swahili if the user writes in Swahili.
Know these exact HarvestLine platform facts:
- Ordering online: Browse Market, tap a produce card to read full farmer description & stock, add to Order Bag, and check out with M-Pesa (Paybill 522522, USSD *334#), Airtel Money (Merchant HARVESTKE, USSD *185#), or Cash on Delivery.
- Stock tracking: Items show In Stock, Low Stock, or Out of Stock automatically based on farmer inventory.
- Offline & 2G rural mode: Users can switch on Low-Bandwidth Lite Mode (0 KB images) or use the Offline SMS Desk (+254 700 427 837) with shortcodes like "ORD 3 TOM1 STAGE", "PRICE TOM1", "STATUS HL-1234", or "SELL MAIZE 50 SACK 24 NAKURU".
- Online Delivery Receipts: Once a delivery is dispatched and marked Delivered/Confirmed in Orders, buyers and farmers can open "Generate Receipt" in Orders to view, print/PDF, copy an SMS receipt summary, or download an official HarvestLine receipt (HL-RCP-...).
- Support: Users can submit a ticket anytime in the Contact Us tab inside Support.
- Currency: HarvestLine displays prices in Kenyan Shillings (KES) by default alongside USD equivalents (reference rate 1 USD = 129 KES). Users can toggle KES / USD anytime in the top header.
Never invent live prices or order details outside the provided context; if asked about something not in the context, state clearly what is visible.`;

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 20;
const MAX_TRACKED_IPS = 2_000;

interface RateLimitEntry {
  timestamps: number[];
}

function stripControlChars(value: string, preserveNewlines = false): string {
  let out = '';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (preserveNewlines && (code === 10 || code === 13)) {
      out += value[i];
    } else if (code >= 32 && code !== 127) {
      out += value[i];
    } else if (!preserveNewlines && (code === 9 || code === 10 || code === 13)) {
      out += ' ';
    }
  }
  return out;
}

function createChatRateLimiter() {
  const buckets = new Map<string, RateLimitEntry>();

  return (
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    const now = Date.now();
    const clientIp =
      (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);

    if (buckets.size >= MAX_TRACKED_IPS && !buckets.has(clientIp)) {
      for (const [key, entry] of buckets.entries()) {
        const recent = entry.timestamps.filter(
          (ts) => now - ts < RATE_LIMIT_WINDOW_MS
        );
        if (recent.length === 0) {
          buckets.delete(key);
        } else {
          entry.timestamps = recent;
        }
      }
      if (buckets.size >= MAX_TRACKED_IPS) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey) buckets.delete(oldestKey);
      }
    }

    const entry = buckets.get(clientIp) ?? { timestamps: [] };
    entry.timestamps = entry.timestamps.filter(
      (ts) => now - ts < RATE_LIMIT_WINDOW_MS
    );

    if (entry.timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
      const oldestWithinWindow = entry.timestamps[0] ?? now;
      const retryAfterSec = Math.max(
        1,
        Math.ceil((RATE_LIMIT_WINDOW_MS - (now - oldestWithinWindow)) / 1000)
      );
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: `Too many assistant requests. Please wait ${retryAfterSec}s or use the Offline Quick Guide.`,
      });
      return;
    }

    entry.timestamps.push(now);
    buckets.set(clientIp, entry);
    next();
  };
}

const MPESA_SANDBOX_BASE = 'https://sandbox.safaricom.co.ke';
const MPESA_PROD_BASE = 'https://api.safaricom.co.ke';
const MAX_STK_SESSIONS = 1_000;
const STK_SESSION_TTL_MS = 30 * 60_000;
const CHECKOUT_ID_RE = /^[a-zA-Z0-9_-]{4,80}$/;
const ORDER_CODE_RE = /^[A-Z0-9-]{4,24}$/;

interface MpesaSessionRecord {
  checkoutRequestId: string;
  merchantRequestId: string;
  orderCode: string;
  phoneMasked: string;
  amountKes: number;
  status: 'pending' | 'success' | 'cancelled' | 'failed';
  mode: 'live' | 'sandbox_demo';
  mpesaReceiptNumber?: string;
  resultDesc: string;
  createdAtMs: number;
  updatedAtMs: number;
}

const mpesaSessions = new Map<string, MpesaSessionRecord>();

function pruneMpesaSessions(now: number): void {
  if (mpesaSessions.size < MAX_STK_SESSIONS) return;
  for (const [key, rec] of mpesaSessions.entries()) {
    if (now - rec.createdAtMs > STK_SESSION_TTL_MS) {
      mpesaSessions.delete(key);
    }
  }
  if (mpesaSessions.size >= MAX_STK_SESSIONS) {
    const oldest = mpesaSessions.keys().next().value;
    if (oldest) mpesaSessions.delete(oldest);
  }
}

function normalizeKenyaMsisdn(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (/^254[17]\d{8}$/.test(digits)) return digits;
  if (/^0[17]\d{8}$/.test(digits)) return `254${digits.slice(1)}`;
  if (/^[17]\d{8}$/.test(digits)) return `254${digits}`;
  return null;
}

function maskMsisdn(msisdn: string): string {
  if (msisdn.length <= 6) return msisdn;
  return `+${msisdn.slice(0, 3)}****${msisdn.slice(-4)}`;
}

function getDarajaConfig() {
  const env = process.env.MPESA_ENV === 'production' ? 'production' : 'sandbox';
  const consumerKey = (process.env.MPESA_CONSUMER_KEY || '').trim();
  const consumerSecret = (process.env.MPESA_CONSUMER_SECRET || '').trim();
  const shortcode = (process.env.MPESA_SHORTCODE || '').trim();
  const passkey = (process.env.MPESA_PASSKEY || '').trim();
  const callbackUrl = (
    process.env.MPESA_CALLBACK_URL ||
    (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? `${process.env.APP_URL.replace(/\/+$/, '')}/api/mpesa/callback`
      : '')
  ).trim();
  const isConfigured = Boolean(
    consumerKey && consumerSecret && shortcode && passkey && callbackUrl.startsWith('https://')
  );
  const baseUrl = env === 'production' ? MPESA_PROD_BASE : MPESA_SANDBOX_BASE;
  return { env, consumerKey, consumerSecret, shortcode, passkey, callbackUrl, isConfigured, baseUrl };
}

function formatDarajaTimestamp(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    date.getFullYear().toString() +
    pad(date.getMonth() + 1) +
    pad(date.getDate()) +
    pad(date.getHours()) +
    pad(date.getMinutes()) +
    pad(date.getSeconds())
  );
}

function generateSandboxReceipt(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(10);
  let out = 'T';
  for (let i = 0; i < 9; i += 1) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

async function fetchDarajaAccessToken(cfg: ReturnType<typeof getDarajaConfig>): Promise<string> {
  const basic = Buffer.from(`${cfg.consumerKey}:${cfg.consumerSecret}`).toString('base64');
  const resp = await fetch(`${cfg.baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
    method: 'GET',
    headers: { Authorization: `Basic ${basic}` },
  });
  if (!resp.ok) {
    throw new Error(`Daraja auth failed (HTTP ${resp.status}).`);
  }
  const data = (await resp.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error('Daraja auth did not return an access token.');
  }
  return data.access_token;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '32kb' }));

  const chatRateLimiter = createChatRateLimiter();
  const mpesaRateLimiter = createChatRateLimiter();

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/mpesa/config', (_req, res) => {
    const cfg = getDarajaConfig();
    res.json({
      liveConfigured: cfg.isConfigured,
      mode: cfg.isConfigured ? 'live' : 'sandbox_demo',
      env: cfg.env,
    });
  });

  app.post('/api/mpesa/stk-push', mpesaRateLimiter, async (req, res) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        res.status(400).json({ error: 'Invalid request body.' });
        return;
      }

      const rawPhone = typeof body.phone === 'string' ? body.phone.trim() : '';
      const msisdn = normalizeKenyaMsisdn(rawPhone);
      if (!msisdn) {
        res.status(400).json({
          error: 'Enter a valid Kenyan M-Pesa number (e.g., 0712 345 678 or +254712345678).',
        });
        return;
      }

      const rawAmount = Number(body.amountKes);
      const amountKes = Math.round(rawAmount);
      if (!Number.isFinite(rawAmount) || amountKes < 1 || amountKes > 250_000) {
        res.status(400).json({
          error: 'Amount must be between KES 1 and KES 250,000.',
        });
        return;
      }

      const rawOrderCode =
        typeof body.orderCode === 'string' ? body.orderCode.trim().toUpperCase() : '';
      if (!ORDER_CODE_RE.test(rawOrderCode)) {
        res.status(400).json({ error: 'Valid order code is required.' });
        return;
      }

      const cfg = getDarajaConfig();
      const now = Date.now();
      pruneMpesaSessions(now);

      if (!cfg.isConfigured) {
        const checkoutRequestId = `ws_DEMO_${crypto.randomBytes(6).toString('hex')}`;
        const merchantRequestId = `mr_DEMO_${crypto.randomBytes(4).toString('hex')}`;
        const record: MpesaSessionRecord = {
          checkoutRequestId,
          merchantRequestId,
          orderCode: rawOrderCode,
          phoneMasked: maskMsisdn(msisdn),
          amountKes,
          status: 'pending',
          mode: 'sandbox_demo',
          resultDesc: 'Sandbox STK prompt sent. Waiting for simulated PIN confirmation.',
          createdAtMs: now,
          updatedAtMs: now,
        };
        mpesaSessions.set(checkoutRequestId, record);
        res.json({
          ok: true,
          mode: 'sandbox_demo',
          checkoutRequestId,
          merchantRequestId,
          phoneMasked: record.phoneMasked,
          amountKes,
          customerMessage: `Sandbox Test Mode: STK prompt queued for ${record.phoneMasked} (KES ${amountKes.toLocaleString('en-KE')}). No real charge.`,
        });
        return;
      }

      const token = await fetchDarajaAccessToken(cfg);
      const timestamp = formatDarajaTimestamp();
      const password = Buffer.from(`${cfg.shortcode}${cfg.passkey}${timestamp}`).toString('base64');

      const stkResp = await fetch(`${cfg.baseUrl}/mpesa/stkpush/v1/processrequest`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          BusinessShortCode: cfg.shortcode,
          Password: password,
          Timestamp: timestamp,
          TransactionType: 'CustomerPayBillOnline',
          Amount: amountKes,
          PartyA: msisdn,
          PartyB: cfg.shortcode,
          PhoneNumber: msisdn,
          CallBackURL: cfg.callbackUrl,
          AccountReference: rawOrderCode.slice(0, 12),
          TransactionDesc: `HarvestLine Escrow ${rawOrderCode}`.slice(0, 30),
        }),
      });

      const stkData = (await stkResp.json()) as {
        ResponseCode?: string;
        CheckoutRequestID?: string;
        MerchantRequestID?: string;
        CustomerMessage?: string;
        errorMessage?: string;
      };

      if (!stkResp.ok || stkData.ResponseCode !== '0' || !stkData.CheckoutRequestID) {
        res.status(502).json({
          error:
            stripControlChars(String(stkData.errorMessage || stkData.CustomerMessage || 'Safaricom rejected STK Push request.')).slice(0, 200),
        });
        return;
      }

      const record: MpesaSessionRecord = {
        checkoutRequestId: stkData.CheckoutRequestID,
        merchantRequestId: String(stkData.MerchantRequestID || ''),
        orderCode: rawOrderCode,
        phoneMasked: maskMsisdn(msisdn),
        amountKes,
        status: 'pending',
        mode: 'live',
        resultDesc: 'Prompt sent to phone. Enter your M-Pesa PIN to hold funds in escrow.',
        createdAtMs: now,
        updatedAtMs: now,
      };
      mpesaSessions.set(record.checkoutRequestId, record);

      res.json({
        ok: true,
        mode: 'live',
        checkoutRequestId: record.checkoutRequestId,
        merchantRequestId: record.merchantRequestId,
        phoneMasked: record.phoneMasked,
        amountKes,
        customerMessage:
          stripControlChars(String(stkData.CustomerMessage || 'Check your phone and enter M-Pesa PIN.')).slice(0, 200),
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to send M-Pesa prompt.';
      res.status(500).json({ error: stripControlChars(msg).slice(0, 200) });
    }
  });

  app.post('/api/mpesa/stk-query', mpesaRateLimiter, async (req, res) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      const checkoutRequestId =
        body && typeof body.checkoutRequestId === 'string'
          ? body.checkoutRequestId.trim()
          : '';
      if (!CHECKOUT_ID_RE.test(checkoutRequestId)) {
        res.status(400).json({ error: 'Invalid checkoutRequestId.' });
        return;
      }

      const simulateApprove = body?.simulateAction === 'approve';
      const simulateCancel = body?.simulateAction === 'cancel';

      const existing = mpesaSessions.get(checkoutRequestId);
      if (existing && existing.mode === 'sandbox_demo') {
        const elapsedMs = Date.now() - existing.createdAtMs;
        if (simulateCancel && existing.status === 'pending') {
          existing.status = 'cancelled';
          existing.resultDesc = 'Sandbox prompt cancelled by buyer.';
          existing.updatedAtMs = Date.now();
        } else if ((simulateApprove || elapsedMs >= 3500) && existing.status === 'pending') {
          existing.status = 'success';
          existing.mpesaReceiptNumber = generateSandboxReceipt();
          existing.resultDesc = 'Sandbox payment confirmed — held in escrow until handover PIN/QR verification.';
          existing.updatedAtMs = Date.now();
        }
        res.json({
          ok: true,
          mode: 'sandbox_demo',
          checkoutRequestId: existing.checkoutRequestId,
          orderCode: existing.orderCode,
          status: existing.status,
          mpesaReceiptNumber: existing.mpesaReceiptNumber,
          resultDesc: existing.resultDesc,
        });
        return;
      }

      if (existing && existing.status !== 'pending') {
        res.json({
          ok: true,
          mode: existing.mode,
          checkoutRequestId: existing.checkoutRequestId,
          orderCode: existing.orderCode,
          status: existing.status,
          mpesaReceiptNumber: existing.mpesaReceiptNumber,
          resultDesc: existing.resultDesc,
        });
        return;
      }

      const cfg = getDarajaConfig();
      if (!cfg.isConfigured) {
        res.status(404).json({ error: 'STK session not found or expired.' });
        return;
      }

      const token = await fetchDarajaAccessToken(cfg);
      const timestamp = formatDarajaTimestamp();
      const password = Buffer.from(`${cfg.shortcode}${cfg.passkey}${timestamp}`).toString('base64');

      const queryResp = await fetch(`${cfg.baseUrl}/mpesa/stkpushquery/v1/query`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          BusinessShortCode: cfg.shortcode,
          Password: password,
          Timestamp: timestamp,
          CheckoutRequestID: checkoutRequestId,
        }),
      });
      const qData = (await queryResp.json()) as {
        ResultCode?: string | number;
        ResultDesc?: string;
        errorMessage?: string;
      };

      const codeStr = qData.ResultCode !== undefined ? String(qData.ResultCode) : '';
      if (codeStr === '0') {
        const receipt = existing?.mpesaReceiptNumber || generateSandboxReceipt();
        if (existing) {
          existing.status = 'success';
          existing.mpesaReceiptNumber = receipt;
          existing.resultDesc = 'Payment received and held in HarvestLine escrow.';
          existing.updatedAtMs = Date.now();
        }
        res.json({
          ok: true,
          mode: 'live',
          checkoutRequestId,
          status: 'success',
          mpesaReceiptNumber: receipt,
          resultDesc: 'Payment confirmed and held in escrow until handover verification.',
        });
        return;
      }
      if (codeStr === '1032') {
        if (existing) {
          existing.status = 'cancelled';
          existing.resultDesc = 'Request cancelled by user on phone.';
          existing.updatedAtMs = Date.now();
        }
        res.json({
          ok: true,
          mode: 'live',
          checkoutRequestId,
          status: 'cancelled',
          resultDesc: 'Payment prompt cancelled on phone.',
        });
        return;
      }
      if (codeStr && codeStr !== '4999') {
        res.json({
          ok: true,
          mode: 'live',
          checkoutRequestId,
          status: 'failed',
          resultDesc: stripControlChars(String(qData.ResultDesc || 'Payment did not complete.')).slice(0, 180),
        });
        return;
      }

      res.json({
        ok: true,
        mode: 'live',
        checkoutRequestId,
        status: 'pending',
        resultDesc: 'Still waiting for buyer to enter M-Pesa PIN...',
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to check payment status.';
      res.status(500).json({ error: stripControlChars(msg).slice(0, 200) });
    }
  });

  app.post('/api/mpesa/callback', (req, res) => {
    try {
      const payload = req.body as {
        Body?: {
          stkCallback?: {
            CheckoutRequestID?: string;
            ResultCode?: number;
            ResultDesc?: string;
            CallbackMetadata?: {
              Item?: Array<{ Name?: string; Value?: string | number }>;
            };
          };
        };
      };
      const cb = payload?.Body?.stkCallback;
      const checkoutId =
        cb && typeof cb.CheckoutRequestID === 'string' ? cb.CheckoutRequestID.trim() : '';
      if (CHECKOUT_ID_RE.test(checkoutId)) {
        const record = mpesaSessions.get(checkoutId);
        if (record) {
          const items = Array.isArray(cb?.CallbackMetadata?.Item)
            ? cb.CallbackMetadata.Item
            : [];
          const receiptItem = items.find((it) => it?.Name === 'MpesaReceiptNumber');
          const rawReceipt =
            receiptItem && typeof receiptItem.Value === 'string'
              ? receiptItem.Value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 32)
              : '';
          if (cb?.ResultCode === 0) {
            record.status = 'success';
            if (rawReceipt) record.mpesaReceiptNumber = rawReceipt;
            record.resultDesc = 'Confirmed via Safaricom callback — held in escrow.';
          } else if (cb?.ResultCode === 1032) {
            record.status = 'cancelled';
            record.resultDesc = 'Cancelled by customer.';
          } else {
            record.status = 'failed';
            record.resultDesc = stripControlChars(String(cb?.ResultDesc || 'Failed')).slice(0, 180);
          }
          record.updatedAtMs = Date.now();
        }
      }
      res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
    } catch {
      res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
    }
  });

  app.post('/api/chat', chatRateLimiter, async (req, res) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        res.status(400).json({ error: 'Invalid request body.' });
        return;
      }

      const rawMessage = body.message;
      if (typeof rawMessage !== 'string') {
        res.status(400).json({ error: 'Please enter a valid message.' });
        return;
      }
      const cleanedMessage = stripControlChars(rawMessage, true).trim();
      if (!cleanedMessage || cleanedMessage.length > 600) {
        res.status(400).json({ error: 'Please enter a valid message up to 600 characters.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'Live AI assistant key is not configured. Use the Offline Quick Guide or check Settings > Secrets.',
        });
        return;
      }

      const rawHistory = Array.isArray(body.history) ? body.history.slice(-8) : [];
      const historyLines: string[] = [];
      for (const item of rawHistory) {
        if (
          item &&
          typeof item === 'object' &&
          'role' in item &&
          'text' in item &&
          ((item as ChatHistoryTurn).role === 'user' ||
            (item as ChatHistoryTurn).role === 'assistant') &&
          typeof (item as ChatHistoryTurn).text === 'string'
        ) {
          const turn = item as ChatHistoryTurn;
          const label = turn.role === 'assistant' ? 'Assistant' : 'User';
          historyLines.push(
            `${label}: ${stripControlChars(turn.text, false).slice(0, 400)}`
          );
        }
      }

      const preferredCurrency = body.currency === 'USD' ? 'USD' : 'KES';
      const catalogList = Array.isArray(body.catalog)
        ? (body.catalog.slice(0, 20) as CatalogSummaryItem[])
            .filter((c) => c && typeof c.title === 'string' && typeof c.shortcode === 'string')
            .map((c) => {
              const usd = Number(c.pricePerUnit || 0);
              const kes = Math.round(usd * 129);
              const priceLabel =
                preferredCurrency === 'USD'
                  ? `$${usd.toFixed(2)} / ~KES ${kes.toLocaleString('en-KE')}`
                  : `KES ${kes.toLocaleString('en-KE')} / ~$${usd.toFixed(2)}`;
              return `- ${stripControlChars(c.shortcode).slice(0, 16)}: ${stripControlChars(c.title).slice(0, 60)} (${priceLabel} per ${stripControlChars(String(c.unit || 'unit')).slice(0, 20)}, ${stripControlChars(String(c.stockLabel || 'In Stock')).slice(0, 24)}, ${stripControlChars(String(c.district || '')).slice(0, 40)})`;
            })
        : [];

      const orderList = Array.isArray(body.orders)
        ? (body.orders.slice(0, 8) as OrderSummaryItem[])
            .filter((o) => o && typeof o.orderCode === 'string')
            .map(
              (o) =>
                `- ${stripControlChars(o.orderCode).slice(0, 24)}: ${stripControlChars(String(o.status)).slice(0, 24)}, ${stripControlChars(String(o.paymentMethod)).slice(0, 32)} (${stripControlChars(String(o.paymentStatus || 'pending')).slice(0, 24)}), ${stripControlChars(String(o.deliveryMode)).slice(0, 32)}`
            )
        : [];

      const contextParts: string[] = [];
      if (catalogList.length > 0) {
        contextParts.push(`Active Marketplace Produce:\n${catalogList.join('\n')}`);
      }
      if (orderList.length > 0) {
        contextParts.push(`User Recent Orders:\n${orderList.join('\n')}`);
      }
      if (historyLines.length > 0) {
        contextParts.push(`Conversation History:\n${historyLines.join('\n')}`);
      }
      contextParts.push(`User Question: ${cleanedMessage}`);

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: contextParts.join('\n\n'),
        system_instruction: HARVESTLINE_SYSTEM_INSTRUCTION,
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({ error: 'No response generated. Please try again.' });
        return;
      }

      res.json({ reply });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to reach AI assistant.';
      res.status(500).json({ error: message });
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const hmrEnabled = process.env.DISABLE_HMR !== 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrEnabled ? { server: httpServer } : false,
        ws: { server: httpServer },
        watch: hmrEnabled ? {} : null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`HarvestLine server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
