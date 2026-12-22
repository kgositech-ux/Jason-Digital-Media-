import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';
import express from 'express';
import {
  getPayFastProcessUrl,
  getPayFastValidateUrl,
  signPayFastFields,
  verifyPayFastItnSignature,
} from './src/server/payfastCrypto.ts';
import {
  type CheckoutLineInput,
  buildPayFastParamString,
  calculateOrderSummary,
} from './src/utils/payfast.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface ServerOrderRecord {
  orderId: string;
  buyerName: string;
  buyerEmail: string;
  itemTitles: string[];
  itemSummary: string;
  subtotalUsd: number;
  discountUsd: number;
  totalUsd: number;
  totalZar: number;
  appliedPromo: string | null;
  status: 'Pending' | 'Completed' | 'Cancelled' | 'Failed';
  pfPaymentId?: string;
  createdAt: string;
}

const ordersStore = new Map<string, ServerOrderRecord>();

function pruneOrdersIfNeeded() {
  if (ordersStore.size > 1000) {
    const firstKey = ordersStore.keys().next().value;
    if (firstKey) ordersStore.delete(firstKey);
  }
}

function resolveAppUrl(req: express.Request): string {
  const envUrl = (process.env.APP_URL || '').trim();
  if (envUrl && envUrl !== 'MY_APP_URL' && /^https?:\/\//i.test(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }
  const host = req.get('host') || 'localhost:3000';
  const proto = req.protocol === 'https' ? 'https' : 'http';
  return `${proto}://${host}`;
}

function getPayFastConfig() {
  const merchantId = (process.env.PAYFAST_MERCHANT_ID || '').trim();
  const merchantKey = (process.env.PAYFAST_MERCHANT_KEY || '').trim();
  const passphrase = (process.env.PAYFAST_PASSPHRASE || '').trim();
  const mode = process.env.PAYFAST_MODE === 'live' ? 'live' : 'sandbox';
  return {
    configured: merchantId.length > 0 && merchantKey.length > 0,
    merchantId,
    merchantKey,
    passphrase,
    mode,
  } as const;
}

async function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use('/api/payfast/notify', express.urlencoded({ extended: false, limit: '32kb' }));
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    const pf = getPayFastConfig();
    res.json({ ok: true, payfastConfigured: pf.configured, mode: pf.mode });
  });

  app.post('/api/contact', (req, res) => {
    const body = req.body as {
      name?: unknown;
      email?: unknown;
      phone?: unknown;
      socialPlatform?: unknown;
      message?: unknown;
    };

    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
    const email = typeof body.email === 'string' ? body.email.trim().slice(0, 160) : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim().slice(0, 40) : '';
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 800) : '';

    if (name.length < 2) {
      res.status(400).json({ error: 'Please provide your name (at least 2 characters).' });
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (phone.length < 5) {
      res.status(400).json({ error: 'Please provide a valid phone number.' });
      return;
    }
    if (message.length < 5) {
      res.status(400).json({ error: 'Please include a short note about your inquiry.' });
      return;
    }

    const referenceId = `INQ-${Date.now().toString(36).toUpperCase()}`;
    res.status(201).json({
      ok: true,
      referenceId,
      receivedAt: new Date().toISOString(),
    });
  });

  // Create signed PayFast checkout payload
  app.post('/api/payfast/checkout', (req, res) => {
    const body = req.body as {
      items?: unknown;
      buyerName?: unknown;
      buyerEmail?: unknown;
      promoCode?: unknown;
    };

    if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 20) {
      res.status(400).json({ error: 'Cart must include between 1 and 20 items.' });
      return;
    }

    const buyerName = typeof body.buyerName === 'string' ? body.buyerName.trim().slice(0, 100) : '';
    const buyerEmail = typeof body.buyerEmail === 'string' ? body.buyerEmail.trim().slice(0, 160) : '';
    const promoCode = typeof body.promoCode === 'string' ? body.promoCode.trim().slice(0, 32) : '';

    if (buyerName.length < 1) {
      res.status(400).json({ error: 'Buyer name is required for digital receipt delivery.' });
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(buyerEmail)) {
      res.status(400).json({ error: 'A valid buyer email address is required.' });
      return;
    }

    const normalizedItems: CheckoutLineInput[] = [];
    for (const raw of body.items) {
      if (!raw || typeof raw !== 'object') {
        res.status(400).json({ error: 'Invalid cart item format.' });
        return;
      }
      const itemObj = raw as Record<string, unknown>;
      const id = typeof itemObj.id === 'string' ? itemObj.id.trim().slice(0, 128) : '';
      const quantity = Number(itemObj.quantity);
      const licenseTier = itemObj.licenseTier === 'commercial' ? 'commercial' : 'personal';
      const title = typeof itemObj.title === 'string' ? itemObj.title.trim().slice(0, 140) : undefined;
      const fallbackPrice =
        typeof itemObj.fallbackPrice === 'number' &&
        Number.isFinite(itemObj.fallbackPrice) &&
        itemObj.fallbackPrice >= 0 &&
        itemObj.fallbackPrice <= 100000
          ? itemObj.fallbackPrice
          : undefined;

      if (!id || !Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
        res.status(400).json({ error: 'Invalid item identifier or quantity.' });
        return;
      }

      normalizedItems.push({ id, title, quantity, licenseTier, fallbackPrice });
    }

    const summary = calculateOrderSummary({
      items: normalizedItems,
      promoCode,
    });

    if (summary.totalZar <= 0) {
      res.status(400).json({ error: 'Order total must be greater than zero for PayFast.' });
      return;
    }

    const orderId = `JDM-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const orderRecord: ServerOrderRecord = {
      orderId,
      buyerName,
      buyerEmail,
      itemTitles: summary.itemTitles,
      itemSummary: summary.itemSummary,
      subtotalUsd: summary.subtotalUsd,
      discountUsd: summary.discountUsd,
      totalUsd: summary.totalUsd,
      totalZar: summary.totalZar,
      appliedPromo: summary.appliedPromo,
      status: 'Pending',
      createdAt: new Date().toISOString(),
    };
    ordersStore.set(orderId, orderRecord);
    pruneOrdersIfNeeded();

    const appUrl = resolveAppUrl(req);
    const pf = getPayFastConfig();

    const firstName = buyerName.split(/\s+/)[0] || buyerName;
    const baseFields: Record<string, string> = {
      merchant_id: pf.configured ? pf.merchantId : 'PREVIEW_SANDBOX',
      merchant_key: pf.configured ? pf.merchantKey : 'PREVIEW_KEY',
      return_url: `${appUrl}/?payfast=success&m_payment_id=${encodeURIComponent(orderId)}`,
      cancel_url: `${appUrl}/?payfast=cancelled&m_payment_id=${encodeURIComponent(orderId)}`,
      notify_url: `${appUrl}/api/payfast/notify`,
      name_first: firstName,
      email_address: buyerEmail,
      m_payment_id: orderId,
      amount: summary.totalZar.toFixed(2),
      item_name: summary.itemSummary,
      item_description: summary.itemTitles.join(', ').slice(0, 255),
    };

    if (pf.configured) {
      const signature = signPayFastFields(baseFields, pf.passphrase);
      res.json({
        configured: true,
        mode: pf.mode,
        actionUrl: getPayFastProcessUrl(pf.mode),
        orderId,
        fields: { ...baseFields, signature },
        summary: {
          subtotalUsd: summary.subtotalUsd,
          discountUsd: summary.discountUsd,
          totalUsd: summary.totalUsd,
          totalZar: summary.totalZar,
          appliedPromo: summary.appliedPromo,
          itemSummary: summary.itemSummary,
        },
      });
      return;
    }

    // Preview mode when merchant credentials are not configured in server Secrets yet
    const previewFields: Record<string, string> = {
      return_url: baseFields.return_url,
      cancel_url: baseFields.cancel_url,
      notify_url: baseFields.notify_url,
      name_first: baseFields.name_first,
      email_address: baseFields.email_address,
      m_payment_id: baseFields.m_payment_id,
      amount: baseFields.amount,
      item_name: baseFields.item_name,
    };

    res.json({
      configured: false,
      mode: 'sandbox-preview',
      actionUrl: null,
      orderId,
      fields: previewFields,
      summary: {
        subtotalUsd: summary.subtotalUsd,
        discountUsd: summary.discountUsd,
        totalUsd: summary.totalUsd,
        totalZar: summary.totalZar,
        appliedPromo: summary.appliedPromo,
        itemSummary: summary.itemSummary,
      },
      message:
        'Configure PAYFAST_MERCHANT_ID and PAYFAST_MERCHANT_KEY in server Secrets to redirect live to PayFast.',
    });
  });

  // PayFast Instant Transaction Notification (ITN) webhook
  app.post('/api/payfast/notify', async (req, res) => {
    const pf = getPayFastConfig();
    if (!pf.configured) {
      res.status(403).send('PayFast merchant credentials not configured');
      return;
    }

    const payload = (req.body || {}) as Record<string, string | undefined>;
    const orderId = (payload.m_payment_id || '').trim();
    const order = ordersStore.get(orderId);

    if (!order) {
      res.status(404).send('Order not found');
      return;
    }

    // 1. Verify MD5 signature
    if (!verifyPayFastItnSignature(payload, pf.passphrase)) {
      res.status(400).send('Invalid signature');
      return;
    }

    // 2. Verify merchant_id matches
    const incomingMerchant = Buffer.from((payload.merchant_id || '').trim(), 'utf8');
    const expectedMerchant = Buffer.from(pf.merchantId, 'utf8');
    if (
      incomingMerchant.length !== expectedMerchant.length ||
      !crypto.timingSafeEqual(incomingMerchant, expectedMerchant)
    ) {
      res.status(400).send('Merchant ID mismatch');
      return;
    }

    // 3. Verify gross amount matches expected ZAR total
    const amountGross = Number(payload.amount_gross ?? payload.amount ?? 0);
    if (!Number.isFinite(amountGross) || Math.abs(amountGross - order.totalZar) > 0.01) {
      res.status(400).send('Amount mismatch');
      return;
    }

    // 4. Server-to-server validation check with PayFast
    try {
      const validateBody = buildPayFastParamString(payload);
      const validateRes = await fetch(getPayFastValidateUrl(pf.mode), {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: validateBody,
      });
      const text = (await validateRes.text()).trim();
      if (text !== 'VALID') {
        res.status(400).send('PayFast validation rejected');
        return;
      }
    } catch (err) {
      console.error('PayFast ITN validation request error:', err);
      res.status(502).send('Validation network error');
      return;
    }

    const pfStatus = (payload.payment_status || '').toUpperCase();
    order.pfPaymentId = (payload.pf_payment_id || '').trim();
    if (pfStatus === 'COMPLETE') {
      order.status = 'Completed';
    } else if (pfStatus === 'CANCELLED') {
      order.status = 'Cancelled';
    } else {
      order.status = 'Failed';
    }
    ordersStore.set(orderId, order);

    res.status(200).send('OK');
  });

  // Preview sandbox completion endpoint (disabled when live/sandbox merchant credentials are configured)
  app.post('/api/payfast/sandbox-complete', (req, res) => {
    const pf = getPayFastConfig();
    if (pf.configured) {
      res.status(403).json({ error: 'Sandbox simulation is disabled when merchant credentials are configured.' });
      return;
    }

    const body = req.body as { orderId?: unknown; outcome?: unknown };
    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
    const outcome = body.outcome === 'cancelled' ? 'Cancelled' : 'Completed';

    const order = ordersStore.get(orderId);
    if (!order) {
      res.status(404).json({ error: 'Pending PayFast order not found.' });
      return;
    }

    order.status = outcome;
    order.pfPaymentId = `PF-SANDBOX-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    ordersStore.set(orderId, order);

    res.json({ order });
  });

  app.get('/api/payfast/status/:orderId', (req, res) => {
    const orderId = String(req.params.orderId || '').trim();
    const order = ordersStore.get(orderId);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    res.json({
      orderId: order.orderId,
      status: order.status,
      totalUsd: order.totalUsd,
      totalZar: order.totalZar,
      itemTitles: order.itemTitles,
      pfPaymentId: order.pfPaymentId ?? null,
    });
  });

  app.get('/api/payfast/orders', (_req, res) => {
    const orders = Array.from(ordersStore.values())
      .slice(-50)
      .reverse()
      .map((o) => ({
        orderId: o.orderId,
        buyerFirstName: o.buyerName.split(/\s+/)[0] || 'Customer',
        itemTitles: o.itemTitles,
        itemSummary: o.itemSummary,
        totalUsd: o.totalUsd,
        totalZar: o.totalZar,
        appliedPromo: o.appliedPromo,
        status: o.status,
        pfPaymentId: o.pfPaymentId ?? null,
        createdAt: o.createdAt,
      }));
    res.json({ orders });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const port = 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Jason Digital Media server listening on port ${port}`);
  });
}

void createApp();
