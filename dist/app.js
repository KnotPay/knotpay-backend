import express from 'express';
import dotenv from 'dotenv';
import { createBackend } from './contracts.js';
dotenv.config();
export function createApp() {
    const app = express();
    const backend = createBackend();
    app.use(express.json());
    app.get('/health', (_req, res) => {
        res.json({
            status: 'ok',
            service: 'knotpay-backend',
            version: '0.1.0',
        });
    });
    app.post('/merchants', async (req, res) => {
        const { merchantId, wallet, businessName, active = true } = req.body;
        if (!merchantId || !wallet || !businessName) {
            return res.status(400).json({ success: false, error: 'merchantId, wallet, and businessName are required' });
        }
        try {
            const merchant = await backend.registerMerchant({ merchantId, wallet, businessName, active });
            return res.status(201).json({ success: true, merchant });
        }
        catch (error) {
            return res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Merchant registration failed' });
        }
    });
    app.get('/merchants/:merchantId', async (req, res) => {
        try {
            const merchant = await backend.getMerchant(req.params.merchantId);
            if (!merchant) {
                return res.status(404).json({ success: false, error: 'Merchant not found' });
            }
            return res.json({ success: true, merchant });
        }
        catch (error) {
            return res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Merchant lookup failed' });
        }
    });
    app.put('/merchants/:merchantId/status', async (req, res) => {
        const { active } = req.body;
        if (typeof active !== 'boolean') {
            return res.status(400).json({ success: false, error: 'active must be a boolean' });
        }
        try {
            const merchant = await backend.updateMerchantStatus(req.params.merchantId, active);
            if (!merchant) {
                return res.status(404).json({ success: false, error: 'Merchant not found' });
            }
            return res.json({ success: true, merchant });
        }
        catch (error) {
            return res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Merchant update failed' });
        }
    });
    app.post('/payment-requests', async (req, res) => {
        const { requestId, merchant, amount, asset, description, expiry } = req.body;
        if (!requestId || !merchant || !amount || !asset) {
            return res.status(400).json({ success: false, error: 'requestId, merchant, amount, and asset are required' });
        }
        try {
            const paymentRequest = await backend.createPaymentRequest({
                requestId,
                merchant,
                amount,
                asset,
                description,
                expiry,
                status: 'pending',
            });
            return res.status(201).json({ success: true, paymentRequest });
        }
        catch (error) {
            return res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Payment request creation failed' });
        }
    });
    app.get('/payment-requests/:requestId', async (req, res) => {
        try {
            const paymentRequest = await backend.getPaymentRequest(req.params.requestId);
            if (!paymentRequest) {
                return res.status(404).json({ success: false, error: 'Payment request not found' });
            }
            return res.json(paymentRequest);
        }
        catch (error) {
            return res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Payment request lookup failed' });
        }
    });
    app.post('/payment-requests/:requestId/cancel', async (req, res) => {
        try {
            const paymentRequest = await backend.cancelPaymentRequest(req.params.requestId);
            if (!paymentRequest) {
                return res.status(404).json({ success: false, error: 'Payment request not found' });
            }
            return res.json({ success: true, paymentRequest });
        }
        catch (error) {
            return res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Payment request cancellation failed' });
        }
    });
    app.get('/payment-requests/:requestId/qr', async (req, res) => {
        try {
            const qrPayload = await backend.getQrPayload(req.params.requestId);
            if (!qrPayload) {
                return res.status(404).json({ success: false, error: 'Payment request not found' });
            }
            return res.json(qrPayload);
        }
        catch (error) {
            return res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'QR generation failed' });
        }
    });
    app.post('/payment-requests/:requestId/verify', async (req, res) => {
        const { txHash } = req.body;
        if (!txHash) {
            return res.status(400).json({ success: false, error: 'txHash is required' });
        }
        try {
            const paymentRequest = await backend.verifyPayment(req.params.requestId, txHash);
            if (!paymentRequest) {
                return res.status(404).json({ success: false, error: 'Payment request not found' });
            }
            return res.json({ success: true, paymentRequest });
        }
        catch (error) {
            return res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Payment verification failed' });
        }
    });
    app.get('/fees', async (_req, res) => {
        try {
            const fees = await backend.getFees();
            return res.json({ success: true, feeRateBps: fees.feeRateBps });
        }
        catch (error) {
            return res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Fee lookup failed' });
        }
    });
    app.put('/fees', async (req, res) => {
        const { feeRateBps } = req.body;
        if (typeof feeRateBps !== 'number' || feeRateBps < 0) {
            return res.status(400).json({ success: false, error: 'feeRateBps must be a non-negative number' });
        }
        try {
            const fees = await backend.setFees(feeRateBps);
            return res.json({ success: true, feeRateBps: fees.feeRateBps });
        }
        catch (error) {
            return res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Fee update failed' });
        }
    });
    return app;
}
export function startServer(port = Number(process.env.PORT) || 3000) {
    const app = createApp();
    app.listen(port, () => {
        console.log(`KnotPay backend listening on port ${port}`);
    });
}
