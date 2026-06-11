import { BASE_FEE, Contract, Keypair, Networks, TransactionBuilder, rpc, } from '@stellar/stellar-sdk';
class InMemoryBackend {
    merchants = new Map();
    paymentRequests = new Map();
    feeState = { feeRateBps: 100 };
    async registerMerchant(input) {
        this.merchants.set(input.merchantId, input);
        return input;
    }
    async getMerchant(merchantId) {
        return this.merchants.get(merchantId) ?? null;
    }
    async updateMerchantStatus(merchantId, active) {
        const merchant = this.merchants.get(merchantId);
        if (!merchant)
            return null;
        merchant.active = active;
        this.merchants.set(merchantId, merchant);
        return merchant;
    }
    async createPaymentRequest(input) {
        const paymentRequest = {
            ...input,
            status: 'pending',
            createdAt: new Date().toISOString(),
        };
        this.paymentRequests.set(input.requestId, paymentRequest);
        return paymentRequest;
    }
    async getPaymentRequest(requestId) {
        return this.paymentRequests.get(requestId) ?? null;
    }
    async cancelPaymentRequest(requestId) {
        const paymentRequest = this.paymentRequests.get(requestId);
        if (!paymentRequest)
            return null;
        paymentRequest.status = 'cancelled';
        paymentRequest.cancelledAt = new Date().toISOString();
        this.paymentRequests.set(requestId, paymentRequest);
        return paymentRequest;
    }
    async verifyPayment(requestId, txHash) {
        const paymentRequest = this.paymentRequests.get(requestId);
        if (!paymentRequest)
            return null;
        paymentRequest.status = 'paid';
        paymentRequest.txHash = txHash;
        paymentRequest.verifiedAt = new Date().toISOString();
        this.paymentRequests.set(requestId, paymentRequest);
        return paymentRequest;
    }
    async getFees() {
        return { feeRateBps: this.feeState.feeRateBps };
    }
    async setFees(feeRateBps) {
        this.feeState.feeRateBps = feeRateBps;
        return { feeRateBps };
    }
    async getQrPayload(requestId) {
        const paymentRequest = this.paymentRequests.get(requestId);
        if (!paymentRequest)
            return null;
        return {
            success: true,
            qr: {
                requestId: paymentRequest.requestId,
                merchant: paymentRequest.merchant,
                amount: paymentRequest.amount,
                asset: paymentRequest.asset,
                description: paymentRequest.description,
                status: paymentRequest.status,
                paymentUri: `knotpay://pay/${paymentRequest.requestId}`,
            },
        };
    }
}
class SorobanBackend {
    rpcUrl;
    ownerSecret;
    merchantRegistryContractId;
    paymentRequestContractId;
    feeManagerContractId;
    networkPassphrase;
    constructor() {
        this.rpcUrl = process.env.SOROBAN_RPC_URL || process.env.SOROBAN_NETWORK_URL || '';
        this.ownerSecret = process.env.CONTRACT_OWNER_SECRET || '';
        this.merchantRegistryContractId = process.env.MERCHANT_REGISTRY_CONTRACT_ID || '';
        this.paymentRequestContractId = process.env.PAYMENT_REQUEST_CONTRACT_ID || '';
        this.feeManagerContractId = process.env.FEE_MANAGER_CONTRACT_ID || '';
        this.networkPassphrase = this.rpcUrl.includes('testnet') ? Networks.TESTNET : Networks.PUBLIC;
    }
    canInvoke() {
        return Boolean(this.rpcUrl && this.ownerSecret && (this.merchantRegistryContractId || this.paymentRequestContractId || this.feeManagerContractId));
    }
    async invokeContract(contractId, functionName, args) {
        if (!this.canInvoke()) {
            throw new Error('Soroban contract configuration is incomplete');
        }
        const server = new rpc.Server(this.rpcUrl, { allowHttp: true });
        const source = Keypair.fromSecret(this.ownerSecret);
        const account = await server.getAccount(source.publicKey());
        const contract = new Contract(contractId);
        const transaction = new TransactionBuilder(account, {
            fee: BASE_FEE,
            networkPassphrase: this.networkPassphrase,
        })
            .addOperation(contract.call(functionName, ...args))
            .setTimeout(30)
            .build();
        transaction.sign(source);
        return server.sendTransaction(transaction);
    }
    async registerMerchant(input) {
        const response = await this.invokeContract(this.merchantRegistryContractId, 'register_merchant', [input.merchantId, input.wallet, input.businessName, input.active]);
        return { ...input, _sorobanResponse: response };
    }
    async getMerchant(merchantId) {
        const response = await this.invokeContract(this.merchantRegistryContractId, 'get_merchant_by_id', [merchantId]);
        return response;
    }
    async updateMerchantStatus(merchantId, active) {
        const response = await this.invokeContract(this.merchantRegistryContractId, 'set_active', [merchantId, active]);
        return { merchantId, active, _sorobanResponse: response };
    }
    async createPaymentRequest(input) {
        const response = await this.invokeContract(this.paymentRequestContractId, 'create_request', [input.requestId, input.merchant, input.amount, input.asset, input.description ?? '', input.expiry ?? 0]);
        return { ...input, _sorobanResponse: response };
    }
    async getPaymentRequest(requestId) {
        const response = await this.invokeContract(this.paymentRequestContractId, 'get_request', [requestId]);
        return response;
    }
    async cancelPaymentRequest(requestId) {
        const response = await this.invokeContract(this.paymentRequestContractId, 'cancel_request', [requestId]);
        return { requestId, status: 'cancelled', _sorobanResponse: response };
    }
    async verifyPayment(requestId, txHash) {
        const response = await this.invokeContract(this.paymentRequestContractId, 'verify_payment', [requestId, txHash, 0, 'XLM']);
        return { requestId, status: 'paid', txHash, _sorobanResponse: response };
    }
    async getFees() {
        const response = await this.invokeContract(this.feeManagerContractId, 'get_fee_rate', []);
        return response;
    }
    async setFees(feeRateBps) {
        const response = await this.invokeContract(this.feeManagerContractId, 'set_fee_rate', [feeRateBps]);
        return { feeRateBps, _sorobanResponse: response };
    }
    async getQrPayload(requestId) {
        const paymentRequest = await this.getPaymentRequest(requestId);
        if (!paymentRequest)
            return null;
        return {
            success: true,
            qr: {
                requestId: paymentRequest.requestId,
                merchant: paymentRequest.merchant,
                amount: paymentRequest.amount,
                asset: paymentRequest.asset,
                description: paymentRequest.description,
                status: paymentRequest.status,
                paymentUri: `knotpay://pay/${paymentRequest.requestId}`,
            },
        };
    }
}
export function createBackend() {
    const hasSorobanConfig = Boolean(process.env.SOROBAN_RPC_URL ||
        process.env.SOROBAN_NETWORK_URL ||
        process.env.CONTRACT_OWNER_SECRET ||
        process.env.MERCHANT_REGISTRY_CONTRACT_ID ||
        process.env.PAYMENT_REQUEST_CONTRACT_ID ||
        process.env.FEE_MANAGER_CONTRACT_ID);
    if (hasSorobanConfig) {
        return new SorobanBackend();
    }
    return new InMemoryBackend();
}
