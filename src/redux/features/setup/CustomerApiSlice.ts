import { farmApi } from "@/redux/services/farmApi";
import { LedgerAdjustmentEntry, LedgerAdjustmentPayload } from "@/types/ledgerAdjustment";

export interface Customer {
  id: number;
  code: string;
  name: string;
  type: "retail" | "wholesale" | string;
  phone_number: string;
  state_region?: string | null;
  township?: string | null;
  price_level?: "standard" | "wholesale" | "vip" | string;
  opening_balance?: string | number;
  opening_balance_date?: string;
  delivery_address?: string | null;
  credit_limit?: string | number;
  total_credit?: string | number;
  available_credit?: string | number;
  preferred_branch_id?: number | null;
  status: "active" | "inactive" | string;
  version?: number;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
  preferred_branch?: {
    id: number;
    code: string;
    name: string;
  } | null;
}

export interface CustomerListResponse {
  data: Customer[];
  links?: Record<string, unknown>;
  meta?: {
    current_page?: number;
    last_page?: number;
    per_page?: number;
    total?: number;
    [key: string]: unknown;
  };
}

export interface CustomerReceivableAccount {
  id: number;
  code: string;
  name: string;
  status: string;
  currency_code: string | null;
  total_invoiced: string | null;
  total_paid: string | null;
  balance: string | null;
  total_credit: string | null;
  available_credit: string | null;
  balances: { currency_code: string; total_invoiced: string; total_paid: string; opening_balance: string; balance: string }[];
}

export interface CustomerReceivableAccountsResponse extends Omit<CustomerListResponse, "data"> {
  data: CustomerReceivableAccount[];
}

export interface SingleCustomerResponse {
  data: Customer;
  message?: string;
}

export interface CustomerReceivablesResponse {
  data: {
    customer_id: number;
    entries: {
      id: number;
      sale_id: number | null;
      branch_id: number;
      cashbook_transaction_id: number | null;
      entry_type: string;
      amount: string | number;
      business_date: string;
      reference: string | null;
    }[];
    settlements?: CustomerReceivableSettlement[];
    outstanding_balance: string | number;
    balances?: {
      currency_code: string | null;
      opening_balance: string | number;
      invoice_amount: string | number;
      paid_amount: string | number;
      outstanding_amount: string | number;
    }[];
  };
}

export interface CustomerReceivableInvoice {
  id: number;
  sale_id: number;
  invoice_number: string;
  customer_id: number;
  branch_id: number;
  branch?: { id: number; code: string; name: string } | null;
  invoice_date: string;
  status: string;
  currency_code: string;
  total_amount: string | number;
  paid_amount: string | number;
  outstanding_amount: string | number;
}

export interface CustomerReceivableInvoiceListResponse {
  data: CustomerReceivableInvoice[];
  links?: Record<string, unknown>;
  meta?: CustomerListResponse["meta"];
}

export interface CustomerReceivableSettlement {
  id: number;
  branch_id: number;
  cashbook_id: number;
  cashbook_transaction_id: number | null;
  currency_code: string;
  amount: string | number;
  business_date: string;
  state: "confirmed" | "reversed" | string;
  reversal_reason: string | null;
  allocations: { target_type: string; target_id: number | null; amount: string | number }[];
}

export interface CreateCustomerPayload {
  code?: string;
  name: string;
  type: "retail" | "wholesale" | string;
  phone_number: string;
  state_region?: string;
  township?: string;
  price_level?: string;
  opening_balance?: number;
  delivery_address?: string;
  credit_limit?: number;
  preferred_branch_id?: number | null;
  status?: "active" | "inactive" | string;
}

export type CustomerPayload = CreateCustomerPayload;

export interface UpdateCustomerPayload {
  code?: string;
  name?: string;
  type?: string;
  phone_number?: string;
  state_region?: string;
  township?: string;
  price_level?: string;
  opening_balance?: number;
  delivery_address?: string;
  credit_limit?: number;
  preferred_branch_id?: number | null;
  status?: string;
}

export interface MyanmarDivision {
  id: number;
  name: string;
}
export interface MyanmarTownship {
  id: number;
  division_id: number;
  name: string;
}

export const customerApiSlice = farmApi.injectEndpoints({
  endpoints: (builder) => ({
    getMyanmarDivisions: builder.query<{ data: MyanmarDivision[] }, void>({
      query: () => "setup/divisions",
      providesTags: ["myanmarDivisions"],
    }),
    getMyanmarTownships: builder.query<{ data: MyanmarTownship[] }, number | string>({
      query: (divisionId) => `setup/divisions/${divisionId}/townships`,
      providesTags: ["myanmarTownships"],
    }),
    getCustomerReceivables: builder.query<CustomerReceivablesResponse, number>({
      query: (id) => `financial/customer-receivables/${id}`,
      providesTags: ["customers", "sales", "financialFinal"],
    }),
    getCustomerReceivableAccounts: builder.query<CustomerReceivableAccountsResponse, { page?: number; per_page?: number; search?: string } | void>({
      query: (params) => {
        const query = new URLSearchParams();
        if (params?.page) query.set("page", String(params.page));
        if (params?.per_page) query.set("per_page", String(params.per_page));
        if (params?.search) query.set("search", params.search);
        return `financial/customer-receivables${query.size ? `?${query.toString()}` : ""}`;
      },
      providesTags: ["customers", "sales", "financialFinal"],
    }),
    getCustomerReceivableInvoices: builder.query<CustomerReceivableInvoiceListResponse, { id: number; search?: string; per_page?: number }>({
      query: ({ id, ...params }) => {
        const query = new URLSearchParams();
        if (params.search) query.set("search", params.search);
        if (params.per_page) query.set("per_page", String(params.per_page));
        return `financial/customer-receivables/${id}/open-invoices${query.size ? `?${query.toString()}` : ""}`;
      },
      providesTags: ["customers", "sales"],
    }),
    settleCustomerReceivableInvoice: builder.mutation<
      { data: CustomerReceivableSettlement },
      { id: number; body: { cashbook_id: number; cash_category_id: number; amount: number; settlement_date: string; remark?: string; idempotency_key: string } }
    >({
      query: ({ id, body }) => ({ url: `financial/customer-receivables/${id}/settlements`, method: "POST", body }),
      invalidatesTags: ["customers", "sales", "cashbooks", "cashbookTransactions", "cashbookLedger", "cashbookReports"],
    }),
    reverseCustomerReceivableSettlement: builder.mutation<
      { data: unknown },
      { id: number; settlementId: number; reason: string }
    >({
      query: ({ id, settlementId, reason }) => ({
        url: `financial/customer-receivables/${id}/settlements/${settlementId}/reverse`,
        method: "POST",
        body: { reason },
      }),
      invalidatesTags: ["customers", "sales", "cashbooks", "cashbookTransactions", "cashbookLedger", "cashbookReports"],
    }),
    createCustomerReceivableAdjustment: builder.mutation<
      { data: LedgerAdjustmentEntry },
      { id: number; body: LedgerAdjustmentPayload }
    >({
      query: ({ id, body }) => ({
        url: `financial/customer-receivables/${id}/adjustments`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["customers", "sales"],
    }),
    getCustomers: builder.query<
      CustomerListResponse,
      { page?: number; per_page?: number; search?: string } | void
    >({
      query: (params) => {
        const queryParams = new URLSearchParams();
        if (params?.page) queryParams.append("page", params.page.toString());
        if (params?.per_page) queryParams.append("per_page", params.per_page.toString());
        if (params?.search) queryParams.append("search", params.search);
        const str = queryParams.toString();
        return `setup/customers${str ? `?${str}` : ""}`;
      },
      providesTags: ["customers"],
    }),

    getCustomer: builder.query<SingleCustomerResponse, number | string>({
      query: (id) => `setup/customers/${id}`,
      providesTags: ["customers"],
    }),

    createCustomer: builder.mutation<SingleCustomerResponse, CreateCustomerPayload>({
      query: (payload) => ({
        url: "setup/customers",
        method: "POST",
        body: payload,
      }),
      invalidatesTags: ["customers"],
    }),

    updateCustomer: builder.mutation<
      SingleCustomerResponse,
      {
        id: number | string;
        body?: Partial<UpdateCustomerPayload>;
      } & Partial<UpdateCustomerPayload>
    >({
      query: ({ id, body, ...rest }) => ({
        url: `setup/customers/${id}`,
        method: "POST",
        body: body || rest,
      }),
      invalidatesTags: ["customers"],
    }),

    toggleCustomerStatus: builder.mutation<SingleCustomerResponse, number | string>({
      query: (id) => ({
        url: `setup/customers/${id}/toggle-status`,
        method: "POST",
      }),
      invalidatesTags: ["customers"],
    }),

    deleteCustomer: builder.mutation<{ message: string }, number | string>({
      query: (id) => ({
        url: `setup/customers/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["customers"],
    }),
  }),
});

export const {
  useGetMyanmarDivisionsQuery,
  useGetMyanmarTownshipsQuery,
  useGetCustomerReceivablesQuery,
  useGetCustomerReceivableAccountsQuery,
  useGetCustomerReceivableInvoicesQuery,
  useSettleCustomerReceivableInvoiceMutation,
  useReverseCustomerReceivableSettlementMutation,
  useCreateCustomerReceivableAdjustmentMutation,
  useGetCustomersQuery,
  useGetCustomerQuery,
  useCreateCustomerMutation,
  useUpdateCustomerMutation,
  useToggleCustomerStatusMutation,
  useDeleteCustomerMutation,
} = customerApiSlice;
