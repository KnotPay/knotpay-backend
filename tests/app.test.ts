import { describe, it, expect } from 'vitest';
import request from 'supertest';

import { createApp } from '../src/app.js';

describe('KnotPay backend API', () => {
  it('returns health and version metadata', async () => {
    const app = createApp();

    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      status: 'ok',
      service: 'knotpay-backend',
    });
  });

  it('registers a merchant', async () => {
    const app = createApp();

    const response = await request(app)
      .post('/merchants')
      .send({
        merchantId: 'merchant-001',
        wallet: 'GBU...',
        businessName: 'Blue Horizon Coffee',
        active: true,
      });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      success: true,
      merchant: {
        merchantId: 'merchant-001',
        wallet: 'GBU...',
        businessName: 'Blue Horizon Coffee',
        active: true,
      },
    });
  });

  it('creates a payment request and reads it back', async () => {
    const app = createApp();

    const requestResponse = await request(app)
      .post('/payment-requests')
      .send({
        requestId: 'req-001',
        merchant: 'merchant-001',
        amount: '25.50',
        asset: 'USDC',
        description: 'Weekly supply order',
        expiry: '2026-06-30T00:00:00.000Z',
      });

    expect(requestResponse.status).toBe(201);
    expect(requestResponse.body.success).toBe(true);

    const fetchResponse = await request(app).get('/payment-requests/req-001');

    expect(fetchResponse.status).toBe(200);
    expect(fetchResponse.body).toMatchObject({
      requestId: 'req-001',
      merchant: 'merchant-001',
      status: 'pending',
    });
  });

  it('updates merchant status and cancels a payment request', async () => {
    const app = createApp();

    await request(app)
      .post('/merchants')
      .send({
        merchantId: 'merchant-002',
        wallet: 'GABC...',
        businessName: 'Northwind Cafe',
        active: true,
      });

    const statusResponse = await request(app)
      .put('/merchants/merchant-002/status')
      .send({ active: false });

    expect(statusResponse.status).toBe(200);
    expect(statusResponse.body).toMatchObject({
      success: true,
      merchant: { merchantId: 'merchant-002', active: false },
    });

    await request(app)
      .post('/payment-requests')
      .send({
        requestId: 'req-002',
        merchant: 'merchant-002',
        amount: '12.00',
        asset: 'XLM',
        description: 'Lunch payment',
      });

    const cancelResponse = await request(app).post('/payment-requests/req-002/cancel');

    expect(cancelResponse.status).toBe(200);
    expect(cancelResponse.body).toMatchObject({
      success: true,
      paymentRequest: { requestId: 'req-002', status: 'cancelled' },
    });
  });

  it('updates the fee rate and returns a QR payload summary', async () => {
    const app = createApp();

    const feeResponse = await request(app)
      .put('/fees')
      .send({ feeRateBps: 150 });

    expect(feeResponse.status).toBe(200);
    expect(feeResponse.body).toMatchObject({ success: true, feeRateBps: 150 });

    const requestResponse = await request(app)
      .post('/payment-requests')
      .send({
        requestId: 'req-003',
        merchant: 'merchant-003',
        amount: '5.00',
        asset: 'USDC',
        description: 'Coffee',
      });

    const qrResponse = await request(app).get('/payment-requests/req-003/qr');

    expect(qrResponse.status).toBe(200);
    expect(qrResponse.body).toMatchObject({
      success: true,
      qr: {
        requestId: 'req-003',
        amount: '5.00',
        asset: 'USDC',
      },
    });
  });
});
