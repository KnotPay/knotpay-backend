# KnotPay Backend

![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue)
![Express](https://img.shields.io/badge/Express-4.x-000000)
![Stellar](https://img.shields.io/badge/Stellar-Soroban-7D4CDB)
![Tests](https://img.shields.io/badge/Tests-Vitest%20%2B%20Supertest-green)

KnotPay Backend is the REST service layer for the KnotPay payment platform. It exposes merchant, payment-request, fee, and QR-related APIs that sit in front of the Stellar/Soroban contract layer described in the project docs.

This repository is the backend foundation for the QR payment flow: merchants register, payment requests are created, customers scan or receive a payment summary, and the platform verifies completed payments and fee configuration.

## What this backend does

This service is designed to:

- register and manage merchants
- create and track payment requests
- verify completed payments
- manage platform fee configuration
- generate QR/payment payload summaries for customer flows
- connect to Soroban contract functions when deployment configuration is provided

The current implementation includes:

- an Express + TypeScript REST API
- a Soroban-aware contract service layer for real network integration
- an in-memory fallback for local development and tests

## How the backend works

The main flow is:

1. A merchant is registered and can be enabled or disabled.
2. A payment request is created for a merchant and amount.
3. The backend returns a QR/payment summary payload for the checkout experience.
4. A payment is verified and marked as paid.
5. Fees can be reviewed or updated through the fee endpoint.

This gives the frontend and merchant dashboard a clear API contract for the payment lifecycle.

## Project structure

- src/app.ts — HTTP endpoints and request handling
- src/contracts.ts — backend service abstraction and Soroban integration hook
- src/server.ts — app startup entry point
- tests/app.test.ts — API behavior tests
- package.json — scripts and dependencies

## Tech stack

- Node.js + TypeScript
- Express
- Stellar SDK for Soroban integration
- Vitest + Supertest for tests

## Quick start

### 1. Install dependencies

```bash
npm install
```

### 2. Start the dev server

```bash
npm run dev
```

The service listens on port 3000 by default.

### 3. Verify the API

```bash
curl http://localhost:3000/health
```

### 4. Run tests

```bash
npm test
```

### 5. Build for production

```bash
npm run build
```

## Example API calls

### Register a merchant

```bash
curl -X POST http://localhost:3000/merchants \
  -H "Content-Type: application/json" \
  -d '{
    "merchantId": "merchant-001",
    "wallet": "GBU...",
    "businessName": "Blue Horizon Coffee",
    "active": true
  }'
```

### Create a payment request

```bash
curl -X POST http://localhost:3000/payment-requests \
  -H "Content-Type: application/json" \
  -d '{
    "requestId": "req-001",
    "merchant": "merchant-001",
    "amount": "25.50",
    "asset": "USDC",
    "description": "Weekly supply order"
  }'
```

### Get QR payload info

```bash
curl http://localhost:3000/payment-requests/req-001/qr
```

### Update fee rate

```bash
curl -X PUT http://localhost:3000/fees \
  -H "Content-Type: application/json" \
  -d '{"feeRateBps": 150}'
```

## Deployment notes

For real network deployment, configure the Soroban variables listed below and start the service in the target environment. The application can run in local development mode without contract IDs, but production use should provide real Stellar contract addresses and a funded owner secret.

## Environment variables

The backend can run in local mode without any contract configuration, but for real Soroban integration set the following variables:

- SOROBAN_RPC_URL or SOROBAN_NETWORK_URL
- CONTRACT_OWNER_SECRET
- MERCHANT_REGISTRY_CONTRACT_ID
- PAYMENT_REQUEST_CONTRACT_ID
- FEE_MANAGER_CONTRACT_ID

Example:

```bash
SOROBAN_RPC_URL=https://soroban-testnet.stellar.org
CONTRACT_OWNER_SECRET=SC...
MERCHANT_REGISTRY_CONTRACT_ID=CA...
PAYMENT_REQUEST_CONTRACT_ID=CA...
FEE_MANAGER_CONTRACT_ID=CA...
```

## API overview

### Response shape

All endpoints return JSON in the following general format:

```json
{
  "success": true,
  "merchant": {
    "merchantId": "merchant-001",
    "wallet": "GBU...",
    "businessName": "Blue Horizon Coffee",
    "active": true
  }
}
```

For error cases, the response uses:

```json
{
  "success": false,
  "error": "Merchant not found"
}
```

### Health

- GET /health
  Returns service status and version information.

### Merchants

- POST /merchants
  Register a merchant.

- GET /merchants/:merchantId
  Fetch merchant details.

- PUT /merchants/:merchantId/status
  Enable or disable a merchant.

### Payment requests

- POST /payment-requests
  Create a payment request.

- GET /payment-requests/:requestId
  Fetch request details.

- POST /payment-requests/:requestId/cancel
  Cancel a pending request.

- POST /payment-requests/:requestId/verify
  Mark a request as paid after transaction verification.

- GET /payment-requests/:requestId/qr
  Generate a QR/payment payload summary for the request.

### Fees

- GET /fees
  Return the current fee rate.

  Example response:

  ```json
  {
    "success": true,
    "feeRateBps": 100
  }
  ```

- PUT /fees
  Update the platform fee rate.

  Example request:

  ```json
  {
    "feeRateBps": 150
  }
  ```

### QR payload summary

- GET /payment-requests/:requestId/qr
  Returns the QR/payment summary object used by the checkout flow.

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

## Development notes

- The current backend is ready for local development and test-driven iteration.
- The contract integration layer is isolated in src/contracts.ts so the real Soroban path can be enabled when deployment configuration is available.
- The in-memory fallback makes it easy to prototype the API before live network wiring.
- The existing tests cover the main request/response behavior for merchants, payment requests, fees, and QR payloads.

## Contributor checklist

Before opening a pull request, make sure you can:

1. run npm install
2. run npm test
3. run npm run build
4. confirm any new API behavior is documented in this README or frontend.md

- The current REST API is fully functional in local mode and ready for integration with deployed contracts.
- The contract layer is wired as a service abstraction, which makes it easier to swap the in-memory fallback for live Soroban calls in production.
- Tests cover the main backend flows so changes can be validated quickly during development.

## Next steps

Recommended next improvements:

1. connect the service to real deployed Soroban contracts
2. add webhook and transaction-monitoring support
3. add authentication and merchant authorization
4. persist data in a real database instead of in-memory storage

## Verification

The backend is currently verified with:

- npm test
- npm run build
