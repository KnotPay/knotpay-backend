# Frontend Integration Guide

This document tells the frontend team what the backend currently implements and what is ready to consume from the API. It is written as a practical handoff note for the KnotPay payment flow.

## What is implemented on the backend

The current backend provides the following working pieces:

1. Health and service status
   - GET /health
   - Useful for startup checks and deployment monitoring.

2. Merchant management
   - POST /merchants
   - GET /merchants/:merchantId
   - PUT /merchants/:merchantId/status
   - Lets the frontend register merchants and toggle merchant availability.

3. Payment request lifecycle
   - POST /payment-requests
   - GET /payment-requests/:requestId
   - POST /payment-requests/:requestId/cancel
   - POST /payment-requests/:requestId/verify
   - Supports the full merchant checkout and payment flow.

4. QR/payment summary
   - GET /payment-requests/:requestId/qr
   - Returns information that can be shown in a QR checkout or payment summary view.

5. Fee management
   - GET /fees
   - PUT /fees
   - Lets the platform manage the fee rate used by the payment flow.

## Current backend behavior

The backend currently supports:

- merchant registration and status updates
- payment request creation and retrieval
- payment cancellation and verification
- fee-rate read/update operations
- QR payload summary generation

The implementation is already verified with tests and builds successfully.

## What the frontend can rely on

The frontend can already integrate with these API capabilities:

- show merchant onboarding and activation state
- create a payment request from the merchant dashboard
- display a payment request or QR summary page
- allow a merchant to cancel or verify a request
- read the fee configuration used by the platform

## API contract summary

### Health

GET /health

Example response:

```json
{
  "status": "ok",
  "service": "knotpay-backend",
  "version": "0.1.0"
}
```

### Merchant

POST /merchants

Example request:

```json
{
  "merchantId": "merchant-001",
  "wallet": "GBU...",
  "businessName": "Blue Horizon Coffee",
  "active": true
}
```

### Payment request

POST /payment-requests

Example request:

```json
{
  "requestId": "req-001",
  "merchant": "merchant-001",
  "amount": "25.50",
  "asset": "USDC",
  "description": "Weekly supply order"
}
```

GET /payment-requests/:requestId/qr

Example response:

```json
{
  "success": true,
  "qr": {
    "requestId": "req-001",
    "merchant": "merchant-001",
    "amount": "25.50",
    "asset": "USDC",
    "description": "Weekly supply order",
    "status": "pending",
    "paymentUri": "knotpay://pay/req-001"
  }
}
```

### Fees

GET /fees

Example response:

```json
{
  "success": true,
  "feeRateBps": 100
}
```

## Important note

The backend is currently functional in local mode and also prepared for Soroban contract integration. The frontend should treat the current API as the working contract for merchant and payment flows, while the contract wiring can be completed in the next stage of production integration.

## What still needs attention from the next phase

The frontend should be aware that the following areas are still intended for future hardening:

- live Soroban contract execution on deployed networks
- persistent database storage instead of in-memory behavior
- authentication and authorization for merchant actions
- transaction-monitoring and webhook support

This document is meant to make it clear what is already done on the backend and what the frontend can build against today.
