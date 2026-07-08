export type SubscriptionPlan = 'FREE' | 'PREMIUM' | 'ENTERPRISE';
export type UserRole = 'admin' | 'client';
export type OrderStatus = 'draft' | 'pending_support' | 'approved_supported' | 'paid' | 'reimbursement_pending';

export interface User {
  id: string;
  email: string;
  role: UserRole;
  subscription: SubscriptionPlan;
  apiToken: string | null;
  createdAt?: string;
}

export interface Company {
  id: string;
  code: string;
  ruc: string;
  razon: string;
  userId: string;
  defaultCurrency?: 'PEN' | 'USD';
}

export interface BankAccount {
  id: string;
  companyCode: string;
  bank: string;
  bankCode: string;
  nro: number;
  currency: 'PEN' | 'USD';
  accountNumber: string;
  correlative: number;
}

export interface Provider {
  id: string;
  docType: string;
  docNum: string;
  name: string;
  accountNumber: string;
  cci: string;
  bank: string;
  laborStatus: 'RH' | 'PLANILLA';
}

export interface Evidence {
  type: string; // Factura, Guia, Voucher, Ticket, Recibo, etc.
  docNum: string;
  fileName: string;
  uploadedAt: string;
  fileData?: string; // base64 representation if uploaded
}

export interface PurchaseOrder {
  id: string;
  date: string;
  bankCode: string;
  providerName: string;
  providerDocType: string;
  providerDocNum: string;
  glosa: string;
  category: string;
  costCenter: string;
  amount: number;
  companyCode: string;
  observation: string;
  laborStatus: 'RH' | 'PLANILLA';
  status: OrderStatus;
  approvedBy: string | null;
  paidBy: string | null;
  paymentMethod: 'transfer' | 'reimbursement';
  evidence: Evidence | null;
  currency?: 'PEN' | 'USD';
  exchangeRate?: number;
}

export interface SubscriptionRequest {
  id: string;
  userId: string;
  email: string;
  currentPlan: SubscriptionPlan;
  requestedPlan: SubscriptionPlan;
  screenshot: string; // base64 or mock filename
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}
