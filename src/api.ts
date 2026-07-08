import type { User, Company, BankAccount, Provider, PurchaseOrder, SubscriptionRequest } from './types';

let currentUser: User | null = null;

// Read initial session from localStorage
const storedUser = localStorage.getItem('renwin_current_user');
if (storedUser) {
  try {
    currentUser = JSON.parse(storedUser);
  } catch (e) {
    localStorage.removeItem('renwin_current_user');
  }
}

// Wrapper for fetch calls
async function fetchApi(url: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers || {});
  
  if (currentUser) {
    headers.set('X-User-Id', currentUser.id);
  }
  
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {
    ...options,
    headers
  });

  if (!response.ok) {
    let errMsg = 'Ha ocurrido un error en la solicitud';
    try {
      const data = await response.json();
      errMsg = data.error || errMsg;
    } catch (e) {
      // ignore
    }
    throw new Error(errMsg);
  }

  return response.json();
}

export const api = {
  // Session management
  getCurrentUser(): User | null {
    return currentUser;
  },
  
  setSession(user: User | null) {
    currentUser = user;
    if (user) {
      localStorage.setItem('renwin_current_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('renwin_current_user');
    }
  },

  // Auth endpoints
  async login(email: string, password: string): Promise<User> {
    const user = await fetchApi('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    this.setSession(user);
    return user;
  },

  async register(email: string, password: string): Promise<User> {
    const user = await fetchApi('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    this.setSession(user);
    return user;
  },

  logout() {
    this.setSession(null);
  },

  // Subscription management
  async getSubscription(): Promise<{
    plan: string;
    apiToken: string | null;
    usage: { companies: number; accounts: number; providers: number };
    limits: { companies: number; accounts: number; providers: number };
    pendingUpgrade: { id: string; requested: string } | null;
  }> {
    return fetchApi('/api/subscription');
  },

  async requestUpgrade(requestedPlan: string, screenshot: string): Promise<{ success: boolean; message: string }> {
    return fetchApi('/api/subscription/request-upgrade', {
      method: 'POST',
      body: JSON.stringify({ requestedPlan, screenshot })
    });
  },

  async getUpgradeRequests(): Promise<SubscriptionRequest[]> {
    return fetchApi('/api/subscription/requests');
  },

  async approveUpgrade(requestId: string): Promise<{ success: boolean; message: string }> {
    return fetchApi('/api/subscription/approve-upgrade', {
      method: 'POST',
      body: JSON.stringify({ requestId })
    });
  },

  async rejectUpgrade(requestId: string): Promise<{ success: boolean; message: string }> {
    return fetchApi('/api/subscription/reject-upgrade', {
      method: 'POST',
      body: JSON.stringify({ requestId })
    });
  },

  // Companies
  async getCompanies(): Promise<Company[]> {
    return fetchApi('/api/companies');
  },

  async createCompany(code: string, ruc: string, razon: string): Promise<Company> {
    return fetchApi('/api/companies', {
      method: 'POST',
      body: JSON.stringify({ code, ruc, razon })
    });
  },

  // Bank Accounts
  async getBankAccounts(): Promise<BankAccount[]> {
    return fetchApi('/api/accounts');
  },

  async createBankAccount(data: {
    companyCode: string;
    bank: string;
    bankCode: string;
    nro: number;
    currency: 'PEN' | 'USD';
    accountNumber: string;
  }): Promise<BankAccount> {
    return fetchApi('/api/accounts', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  async updateInitialBalance(id: string, initialBalance: number): Promise<{ success: boolean; newBalance: number }> {
    return fetchApi(`/api/accounts/${id}/initial-balance`, {
      method: 'PUT',
      body: JSON.stringify({ initialBalance })
    });
  },

  async getBalanceLogs(companyCode: string): Promise<Array<any>> {
    return fetchApi(`/api/accounts/balance-logs?companyCode=${companyCode}`);
  },

  // Providers
  async getProviders(): Promise<Provider[]> {
    return fetchApi('/api/providers');
  },

  async createProvider(data: {
    docType: string;
    docNum: string;
    name: string;
    accountNumber: string;
    cci: string;
    bank: string;
    laborStatus: 'RH' | 'PLANILLA';
  }): Promise<Provider> {
    return fetchApi('/api/providers', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  // Payments / Purchase Orders
  async getPayments(companyCode?: string): Promise<PurchaseOrder[]> {
    const url = companyCode ? `/api/payments?companyCode=${encodeURIComponent(companyCode)}` : '/api/payments';
    return fetchApi(url);
  },

  async createPurchaseOrder(data: {
    date?: string;
    providerName: string;
    providerDocType: string;
    providerDocNum: string;
    glosa?: string;
    category?: string;
    costCenter?: string;
    amount: number;
    companyCode: string;
    observation?: string;
    laborStatus: 'RH' | 'PLANILLA';
    paymentMethod: 'transfer' | 'reimbursement';
    approveNow: boolean;
    currency?: string;
    useInternalReceipt?: boolean;
  }): Promise<{ id: string; status: string; approvedBy: string | null }> {
    return fetchApi('/api/payments', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  async uploadEvidence(
    poId: string,
    data: {
      type: string;
      docNum: string;
      fileName: string;
      fileData?: string;
    }
  ): Promise<{ success: boolean; status: string }> {
    return fetchApi(`/api/payments/${poId}/evidence`, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  async exportPayments(
    companyCode: string,
    accountId: string,
    paymentIds: string[],
    tempPayments?: any[]
  ): Promise<{
    success: boolean;
    txtContent: string;
    fileName: string;
    totalAmount: number;
    count: number;
    nextCorrelative: number;
  }> {
    return fetchApi('/api/payments/export', {
      method: 'POST',
      body: JSON.stringify({ companyCode, accountId, paymentIds, tempPayments })
    });
  },

  async getBanks(): Promise<Array<{ id: string; name: string; code: string }>> {
    return fetchApi('/api/banks');
  },

  async addBank(name: string, code: string): Promise<{ id: string; name: string; code: string }> {
    return fetchApi('/api/banks', {
      method: 'POST',
      body: JSON.stringify({ name, code })
    });
  },

  async deleteBank(id: string): Promise<{ success: boolean; message: string }> {
    return fetchApi(`/api/banks/${id}`, {
      method: 'DELETE'
    });
  },

  async uploadProvidersBulk(providers: any[]): Promise<{
    success: boolean;
    imported: number;
    total: number;
    skipped: Array<{ row: number; docNum: string; reason: string }>;
  }> {
    return fetchApi('/api/providers/bulk', {
      method: 'POST',
      body: JSON.stringify({ providers })
    });
  },

  async uploadPaymentsBulk(payments: any[]): Promise<{
    success: boolean;
    imported: number;
    total: number;
    skipped: Array<{ row: number; providerDocNum: string; reason: string }>;
  }> {
    return fetchApi('/api/payments/bulk', {
      method: 'POST',
      body: JSON.stringify({ payments })
    });
  },

  async updatePayment(
    id: string,
    data: {
      amount?: number;
      glosa?: string;
      category?: string;
      costCenter?: string;
      paymentMethod?: string;
      status?: string;
      currency?: string;
    }
  ): Promise<{ success: boolean; message: string }> {
    return fetchApi(`/api/payments/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  async deletePayment(id: string): Promise<{ success: boolean; message: string }> {
    return fetchApi(`/api/payments/${id}`, {
      method: 'DELETE'
    });
  },

  async approveWithoutSupport(id: string): Promise<{ success: boolean; status: string }> {
    return fetchApi(`/api/payments/${id}/approve-without-support`, {
      method: 'POST'
    });
  },

  async deleteEvidence(id: string): Promise<{ success: boolean; status: string; message: string }> {
    return fetchApi(`/api/payments/${id}/evidence`, {
      method: 'DELETE'
    });
  },

  async clearData(data: { modules: string[] }): Promise<{ success: boolean; message: string }> {
    return fetchApi('/api/settings/clear-data', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  // ====================================================
  // CLIENTS API WRAPPERS
  // ====================================================
  async getClients(): Promise<Array<{ id: string; docType: string; docNum: string; name: string; email: string; phone: string }>> {
    return fetchApi('/api/clients');
  },

  async addClient(data: { docType: string; docNum: string; name: string; email?: string; phone?: string }): Promise<any> {
    return fetchApi('/api/clients', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  async updateClient(id: string, data: { docType?: string; docNum?: string; name?: string; email?: string; phone?: string }): Promise<any> {
    return fetchApi(`/api/clients/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  async deleteClient(id: string): Promise<any> {
    return fetchApi(`/api/clients/${id}`, {
      method: 'DELETE'
    });
  },

  async bulkAddClients(clients: Array<{ docType: string; docNum: string; name: string; email?: string; phone?: string }>): Promise<any> {
    return fetchApi('/api/clients/bulk', {
      method: 'POST',
      body: JSON.stringify({ clients })
    });
  },

  // ====================================================
  // SALES PIPELINE API WRAPPERS
  // ====================================================
  async getSales(companyCode?: string): Promise<any[]> {
    const url = companyCode ? `/api/sales?companyCode=${companyCode}` : '/api/sales';
    return fetchApi(url);
  },

  async addSalesOrder(data: {
    date: string;
    customerName: string;
    customerDocType: string;
    customerDocNum: string;
    glosa: string;
    category?: string;
    costCenter?: string;
    amount: number;
    companyCode: string;
    currency?: string;
    itemsJson?: any[];
    exchangeRate?: number;
  }): Promise<any> {
    return fetchApi('/api/sales', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  async updateSalesOrder(id: string, data: {
    customerName?: string;
    customerDocType?: string;
    customerDocNum?: string;
    amount?: number;
    glosa?: string;
    category?: string;
    costCenter?: string;
    status?: string;
    currency?: string;
    itemsJson?: any[];
    invoiceType?: string | null;
    invoiceDocNum?: string | null;
    exchangeRate?: number;
  }): Promise<any> {
    return fetchApi(`/api/sales/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  async updateCompanyDefaultCurrency(code: string, defaultCurrency: 'PEN' | 'USD'): Promise<any> {
    return fetchApi(`/api/companies/${code}/default-currency`, {
      method: 'PUT',
      body: JSON.stringify({ defaultCurrency })
    });
  },

  async deleteSalesOrder(id: string): Promise<any> {
    return fetchApi(`/api/sales/${id}`, {
      method: 'DELETE'
    });
  },

  async uploadSalesInvoice(id: string, data: {
    type: string;
    docNum: string;
    fileName?: string;
    fileData?: string;
  }): Promise<any> {
    return fetchApi(`/api/sales/${id}/invoice`, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  async getReceivedPOs(companyCode: string): Promise<any[]> {
    return fetchApi(`/api/sales/received-pos?companyCode=${companyCode}`);
  },

  async redeemPO(poId: string, companyCode: string): Promise<any> {
    return fetchApi('/api/sales/redeem-po', {
      method: 'POST',
      body: JSON.stringify({ poId, companyCode })
    });
  },

  async reconcileStatement(companyCode: string, statementRows: any[][]): Promise<any> {
    return fetchApi('/api/sales/reconcile-statement', {
      method: 'POST',
      body: JSON.stringify({ companyCode, statementRows })
    });
  },

  async confirmReconciliation(id: string, opNum?: string): Promise<any> {
    return fetchApi(`/api/sales/${id}/reconcile-confirm`, {
      method: 'POST',
      body: JSON.stringify({ opNum })
    });
  },

  async publishSalesInvoice(id: string, data: {
    type: string;
    docNum?: string;
    fileName?: string;
    fileData?: string;
  }): Promise<any> {
    return fetchApi(`/api/sales/${id}/publish`, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  async collectSalesInvoice(id: string, data: {
    opNum?: string;
    receivedDate?: string;
    bankAccountId?: string;
    amount?: number;
    currency?: string;
    fileName?: string;
    fileData?: string;
  }): Promise<any> {
    return fetchApi(`/api/sales/${id}/collect`, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  async reconcileTreasuryStatement(companyCode: string, statementRows: any[][]): Promise<any> {
    return fetchApi('/api/treasury/reconcile-statement', {
      method: 'POST',
      body: JSON.stringify({ companyCode, statementRows })
    });
  },

  async confirmTreasuryReconciliation(matches: any[]): Promise<any> {
    return fetchApi('/api/treasury/reconcile-confirm', {
      method: 'POST',
      body: JSON.stringify({ matches })
    });
  },

  async getTreasuryHistory(companyCode: string): Promise<Array<any>> {
    return fetchApi(`/api/treasury/history?companyCode=${companyCode}`);
  },

  async getTodayExchangeRate(): Promise<any> {
    return fetchApi('/api/exchange-rates/today');
  },

  async updateExchangeRate(buyRate: number, sellRate: number): Promise<any> {
    return fetchApi('/api/exchange-rates', {
      method: 'POST',
      body: JSON.stringify({ buyRate, sellRate })
    });
  },

  async getDocumentTypes(): Promise<any[]> {
    return fetchApi('/api/document-types');
  },

  async addDocumentType(data: { code: string; description: string }): Promise<any> {
    return fetchApi('/api/document-types', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  async deleteDocumentType(code: string): Promise<any> {
    return fetchApi(`/api/document-types/${code}`, {
      method: 'DELETE'
    });
  },

  async getCorrelatives(companyCode: string): Promise<any[]> {
    return fetchApi(`/api/correlatives?companyCode=${companyCode}`);
  },

  async updateCorrelative(data: { companyCode: string; documentTypeCode: string; series: string; correlative: number }): Promise<any> {
    return fetchApi('/api/correlatives', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  async getLoans(companyCode: string): Promise<any[]> {
    return fetchApi(`/api/loans?companyCode=${companyCode}`);
  },

  async addLoan(data: any): Promise<any> {
    return fetchApi('/api/loans', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  async deleteLoan(id: string): Promise<any> {
    return fetchApi(`/api/loans/${id}`, {
      method: 'DELETE'
    });
  },

  async getCashFlowProjection(companyCode: string): Promise<any> {
    return fetchApi(`/api/treasury/cash-flow?companyCode=${companyCode}`);
  },

  async getPaymentBatches(companyCode: string): Promise<any[]> {
    return fetchApi(`/api/payments/batches?companyCode=${companyCode}`);
  },

  async getCollections(companyCode: string): Promise<any[]> {
    return fetchApi(`/api/sales/collections?companyCode=${companyCode}`);
  },

  async downloadPaymentBatch(id: string): Promise<any> {
    return fetchApi(`/api/payments/batches/${id}/download`);
  }
};
