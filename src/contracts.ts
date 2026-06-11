import {
  BASE_FEE,
  Contract,
  Keypair,
  Networks,
  TransactionBuilder,
  rpc,
} from '@stellar/stellar-sdk';

export type MerchantRecord = {
  merchantId: string;
  wallet: string;
  businessName: string;
  active: boolean;
};

export type PaymentRequestRecord = {
  requestId: string;
  merchant: string;
  amount: string;
  asset: string;
  description?: string;
  expiry?: string | null;
  status: 'pending' | 'paid' | 'cancelled';
  createdAt?: string;
  txHash?: string;
  cancelledAt?: string;
  verifiedAt?: string;
};

export interface KnotPayBackend {
  registerMerchant(input: MerchantRecord): Promise<MerchantRecord>;
  getMerchant(merchantId: string): Promise<MerchantRecord | null>;
  updateMerchantStatus(merchantId: string, active: boolean): Promise<MerchantRecord | null>;
  createPaymentRequest(input: PaymentRequestRecord): Promise<PaymentRequestRecord>;
  getPaymentRequest(requestId: string): Promise<PaymentRequestRecord | null>;
  cancelPaymentRequest(requestId: string): Promise<PaymentRequestRecord | null>;
  verifyPayment(requestId: string, txHash: string): Promise<PaymentRequestRecord | null>;
  getFees(): Promise<{ feeRateBps: number }>;
  setFees(feeRateBps: number): Promise<{ feeRateBps: number }>;
  getQrPayload(requestId: string): Promise<any>;
}

class InMemoryBackend implements KnotPayBackend {
  private merchants = new Map<string, MerchantRecord>();
  private paymentRequests = new Map<string, PaymentRequestRecord>();
  private feeState = { feeRateBps: 100 };

  async registerMerchant(input: MerchantRecord) {
    this.merchants.set(input.merchantId, input);
    return input;
  }

  async getMerchant(merchantId: string) {
    return this.merchants.get(merchantId) ?? null;
  }

  async updateMerchantStatus(merchantId: string, active: boolean) {
    const merchant = this.merchants.get(merchantId);
    if (!merchant) return null;
    merchant.active = active;
    this.merchants.set(merchantId, merchant);
    return merchant;
  }

  async createPaymentRequest(input: PaymentRequestRecord) {
    const paymentRequest = {
      ...input,
      status: 'pending' as const,
      createdAt: new Date().toISOString(),
    };
    this.paymentRequests.set(input.requestId, paymentRequest);
    return paymentRequest;
  }

  async getPaymentRequest(requestId: string) {
    return this.paymentRequests.get(requestId) ?? null;
  }

  async cancelPaymentRequest(requestId: string) {
    const paymentRequest = this.paymentRequests.get(requestId);
    if (!paymentRequest) return null;
    paymentRequest.status = 'cancelled';
    paymentRequest.cancelledAt = new Date().toISOString();
    this.paymentRequests.set(requestId, paymentRequest);
    return paymentRequest;
  }

  async verifyPayment(requestId: string, txHash: string) {
    const paymentRequest = this.paymentRequests.get(requestId);
    if (!paymentRequest) return null;
    paymentRequest.status = 'paid';
    paymentRequest.txHash = txHash;
    paymentRequest.verifiedAt = new Date().toISOString();
    this.paymentRequests.set(requestId, paymentRequest);
    return paymentRequest;
  }

  async getFees() {
    return { feeRateBps: this.feeState.feeRateBps };
  }

  async setFees(feeRateBps: number) {
    this.feeState.feeRateBps = feeRateBps;
    return { feeRateBps };
  }

  async getQrPayload(requestId: string) {
    const paymentRequest = this.paymentRequests.get(requestId);
    if (!paymentRequest) return null;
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

class SorobanBackend implements KnotPayBackend {
  private readonly rpcUrl: string;
  private readonly ownerSecret: string;
  private readonly merchantRegistryContractId: string;
  private readonly paymentRequestContractId: string;
  private readonly feeManagerContractId: string;
  private readonly networkPassphrase: string;

  constructor() {
    this.rpcUrl = process.env.SOROBAN_RPC_URL || process.env.SOROBAN_NETWORK_URL || '';
    this.ownerSecret = process.env.CONTRACT_OWNER_SECRET || '';
    this.merchantRegistryContractId = process.env.MERCHANT_REGISTRY_CONTRACT_ID || '';
    this.paymentRequestContractId = process.env.PAYMENT_REQUEST_CONTRACT_ID || '';
    this.feeManagerContractId = process.env.FEE_MANAGER_CONTRACT_ID || '';
    this.networkPassphrase = this.rpcUrl.includes('testnet') ? Networks.TESTNET : Networks.PUBLIC;
  }

  private canInvoke() {
    return Boolean(this.rpcUrl && this.ownerSecret && (this.merchantRegistryContractId || this.paymentRequestContractId || this.feeManagerContractId));
  }

  private async invokeContract(contractId: string, functionName: string, args: any[]) {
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
      .addOperation(contract.call(functionName, ...(args as any[])))
      .setTimeout(30)
      .build();

    transaction.sign(source);

    return server.sendTransaction(transaction);
  }

  async registerMerchant(input: MerchantRecord) {
    const response = await this.invokeContract(this.merchantRegistryContractId, 'register_merchant', [input.merchantId, input.wallet, input.businessName, input.active]);
    return { ...input, _sorobanResponse: response };
  }

  async getMerchant(merchantId: string) {
    const response = await this.invokeContract(this.merchantRegistryContractId, 'get_merchant_by_id', [merchantId]);
    return response as unknown as MerchantRecord;
  }

  async updateMerchantStatus(merchantId: string, active: boolean) {
    const response = await this.invokeContract(this.merchantRegistryContractId, 'set_active', [merchantId, active]);
    return { merchantId, active, _sorobanResponse: response } as unknown as MerchantRecord;
  }

  async createPaymentRequest(input: PaymentRequestRecord) {
    const response = await this.invokeContract(this.paymentRequestContractId, 'create_request', [input.requestId, input.merchant, input.amount, input.asset, input.description ?? '', input.expiry ?? 0]);
    return { ...input, _sorobanResponse: response };
  }

  async getPaymentRequest(requestId: string) {
    const response = await this.invokeContract(this.paymentRequestContractId, 'get_request', [requestId]);
    return response as unknown as PaymentRequestRecord;
  }

  async cancelPaymentRequest(requestId: string) {
    const response = await this.invokeContract(this.paymentRequestContractId, 'cancel_request', [requestId]);
    return { requestId, status: 'cancelled', _sorobanResponse: response } as unknown as PaymentRequestRecord;
  }

  async verifyPayment(requestId: string, txHash: string) {
    const response = await this.invokeContract(this.paymentRequestContractId, 'verify_payment', [requestId, txHash, 0, 'XLM']);
    return { requestId, status: 'paid', txHash, _sorobanResponse: response } as unknown as PaymentRequestRecord;
  }

  async getFees() {
    const response = await this.invokeContract(this.feeManagerContractId, 'get_fee_rate', []);
    return response as unknown as { feeRateBps: number };
  }

  async setFees(feeRateBps: number) {
    const response = await this.invokeContract(this.feeManagerContractId, 'set_fee_rate', [feeRateBps]);
    return { feeRateBps, _sorobanResponse: response };
  }

  async getQrPayload(requestId: string) {
    const paymentRequest = await this.getPaymentRequest(requestId);
    if (!paymentRequest) return null;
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

export function createBackend(): KnotPayBackend {
  const hasSorobanConfig = Boolean(
    process.env.SOROBAN_RPC_URL ||
    process.env.SOROBAN_NETWORK_URL ||
    process.env.CONTRACT_OWNER_SECRET ||
    process.env.MERCHANT_REGISTRY_CONTRACT_ID ||
    process.env.PAYMENT_REQUEST_CONTRACT_ID ||
    process.env.FEE_MANAGER_CONTRACT_ID
  );

  if (hasSorobanConfig) {
    return new SorobanBackend();
  }

  return new InMemoryBackend();
}
