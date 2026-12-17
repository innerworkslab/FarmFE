import { farmApi } from "@/redux/services/farmApi";
import { LedgerAdjustmentEntry, LedgerAdjustmentPayload } from "@/types/ledgerAdjustment";

export interface Supplier {
  id: number;
  code: string;
  name: string;
  type: string;
  types?: string[];
  opening_balance_date?: string;
  opening_balance_currency_code?: string;
  phone_number: string;
  preferred_branch_id?: number | null;
  opening_balance_type: string;
  supplied_categories: string[];
  opening_balance?: string | number;
  minimum_order_amount?: string | number | null;
  lead_time_days?: number | null;
  credit_limit?: string | number | null;
  total_credit?: string | number | null;
  available_credit?: string | number | null;
  status: "active" | "inactive" | string;
  version?: number;
  created_at: string;
  updated_at: string;
  preferred_branch?: {
    id: number;
    code: string;
    name: string;
  } | null;
}

export interface SupplierListResponse {
  data: Supplier[];
  links?: Record<string, unknown>;
  meta?: {
    current_page?: number;
    last_page?: number;
    per_page?: number;
    total?: number;
    [key: string]: unknown;
  };
}

export interface SingleSupplierResponse {
  data: Supplier;
}

export interface SupplierAccountSettlement {
  id: number;
  account_type: "supplier" | string;
  account_id: number;
  branch_id: number;
  cashbook_id: number;
  currency_code: string;
  amount: string;
  business_date: string;
  state: "confirmed" | "reversed" | string;
  reversal_reason?: string | null;
  allocations: { id: number; target_type: "invoice" | "account" | string; target_id: number | null; amount: string }[];
}

export interface CreateSupplierPayload {
  code?: string;
  name: string;
  types: string[];
  phone_number: string;
  preferred_branch_id?: number | null;
  supplied_categories?: string[];
  opening_balance?: number;
  opening_balance_currency_code?: string;
  lead_time_days?: number;
  credit_limit?: number;
  status?: string;
}

export type SupplierPayload = CreateSupplierPayload;

export interface UpdateSupplierPayload {
  code?: string;
  name?: string;
  types?: string[];
  phone_number?: string;
  status?: string;
  preferred_branch_id?: number | null;
  supplied_categories?: string[];
  opening_balance?: number;
  opening_balance_currency_code?: string;
  lead_time_days?: number;
  credit_limit?: number;
}

export const supplierApiSlice = farmApi.injectEndpoints({
  endpoints: (builder) => ({
    createSupplierPayableAdjustment: builder.mutation<
      { data: LedgerAdjustmentEntry },
      { id: number; body: LedgerAdjustmentPayload }
    >({
      query: ({ id, body }) => ({
        url: `financial/supplier-payables/${id}/adjustments`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["suppliers", "financialFinal"],
    }),
    getSupplierPayables: builder.query<{ data: { supplier_id: number; entries: { id: number; branch_id: number; entry_type: string; amount: string; currency_code: string; business_date: string; reference: string }[]; balances: { currency_code: string; opening_balance: string; invoice_amount: string; paid_amount: string; outstanding_amount: string }[] } }, number>({
      query: (id) => `financial/supplier-payables/${id}`,
      providesTags: ["suppliers", "purchaseInvoices", "financialFinal"],
    }),
    getSupplierPayableAccounts: builder.query<{ data: { id: number; code: string; name: string; status: string; currency_code: string | null; total_invoiced: string | null; total_paid: string | null; balance: string | null; total_credit: string | null; available_credit: string | null; balances: { currency_code: string; total_invoiced: string; total_paid: string; opening_balance: string; balance: string }[] }[]; meta?: SupplierListResponse["meta"] }, { page?: number; per_page?: number; search?: string } | void>({
      query: (params) => {
        const query = new URLSearchParams();
        if (params?.page) query.set("page", String(params.page));
        if (params?.per_page) query.set("per_page", String(params.per_page));
        if (params?.search) query.set("search", params.search);
        return `financial/supplier-payables${query.size ? `?${query.toString()}` : ""}`;
      },
      providesTags: ["suppliers", "purchaseInvoices", "financialFinal"],
    }),
    settleSupplierPayable: builder.mutation<{ data: SupplierAccountSettlement }, { id: number; body: { cashbook_id: number; amount: number; settlement_date: string; remark?: string; idempotency_key: string } }>({
      query: ({ id, body }) => ({ url: `financial/supplier-payables/${id}/settlements`, method: "POST", body }),
      invalidatesTags: ["suppliers", "purchaseInvoices", "financialFinal", "cashbooks", "cashbookTransactions", "cashbookLedger", "cashbookReports"],
    }),
    reverseSupplierPayableSettlement: builder.mutation<{ data: SupplierAccountSettlement }, { id: number; settlementId: number; reason: string }>({
      query: ({ id, settlementId, reason }) => ({ url: `financial/supplier-payables/${id}/settlements/${settlementId}/reverse`, method: "POST", body: { reason } }),
      invalidatesTags: ["suppliers", "purchaseInvoices", "financialFinal", "cashbooks", "cashbookTransactions", "cashbookLedger", "cashbookReports"],
    }),
    getSuppliers: builder.query<
      SupplierListResponse,
      { page?: number; per_page?: number; search?: string } | void
    >({
      query: (params) => {
        const queryParams = new URLSearchParams();
        if (params?.page) queryParams.append("page", params.page.toString());
        if (params?.per_page) queryParams.append("per_page", params.per_page.toString());
        if (params?.search) queryParams.append("search", params.search);
        const str = queryParams.toString();
        return `setup/suppliers${str ? `?${str}` : ""}`;
      },
      providesTags: ["suppliers"],
    }),

    getSupplier: builder.query<SingleSupplierResponse, number | string>({
      query: (id) => `setup/suppliers/${id}`,
      providesTags: ["suppliers"],
    }),

    createSupplier: builder.mutation<SingleSupplierResponse, CreateSupplierPayload>({
      query: (payload) => ({
        url: "setup/suppliers",
        method: "POST",
        body: payload,
      }),
      invalidatesTags: ["suppliers"],
    }),

    updateSupplier: builder.mutation<
      SingleSupplierResponse,
      { id: number | string; body?: Partial<UpdateSupplierPayload> } & Partial<UpdateSupplierPayload>
    >({
      query: ({ id, body, ...rest }) => ({
        url: `setup/suppliers/${id}`,
        method: "POST",
        body: body || rest,
      }),
      invalidatesTags: ["suppliers"],
    }),

    toggleSupplierStatus: builder.mutation<SingleSupplierResponse, number | string>({
      query: (id) => ({
        url: `setup/suppliers/${id}/toggle-status`,
        method: "POST",
      }),
      invalidatesTags: ["suppliers"],
    }),

    deleteSupplier: builder.mutation<{ message: string }, number | string>({
      query: (id) => ({
        url: `setup/suppliers/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["suppliers"],
    }),
  }),
});

export const {
  useCreateSupplierPayableAdjustmentMutation,
  useGetSupplierPayablesQuery,
  useGetSupplierPayableAccountsQuery,
  useSettleSupplierPayableMutation,
  useReverseSupplierPayableSettlementMutation,
  useGetSuppliersQuery,
  useGetSupplierQuery,
  useCreateSupplierMutation,
  useUpdateSupplierMutation,
  useToggleSupplierStatusMutation,
  useDeleteSupplierMutation,
} = supplierApiSlice;
