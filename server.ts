import 'dotenv/config';
import express from 'express';
import http from 'http';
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

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '32kb' }));

  const chatRateLimiter = createChatRateLimiter();

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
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
