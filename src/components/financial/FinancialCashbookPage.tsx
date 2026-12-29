"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BookOpen, Eye, Plus, RotateCcw, Wallet } from "lucide-react";
import { toast } from "sonner";
import Button from "@/components/ui/button/Button";
import DatePicker from "@/components/form/date-picker";
import SearchableSelect from "@/components/form/SearchableSelect";
import { useCheckPermission } from "@/hooks/useCheckPermissions";
import { Modal } from "@/components/ui/modal";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import TableActionButton from "@/components/ui/table/TableActionButton";
import Loading from "@/components/common/Loading";
import { useCancelManualTransactionMutation } from "@/redux/features/financial/FinancialFinalApiSlice";
import { formatReadableDate, formatReadableDateTime } from "@/lib/dateFormat";
import { useGetBranchesQuery } from "@/redux/features/setup/BranchApiSlice";
import {
  Cashbook,
  CashbookTransaction,
  useCreateCashbookMutation,
  useCreateCashbookTransactionMutation,
  useCreateCashLedgerCategoryMutation,
  useDeactivateCashbookMutation,
  useGetCashbookDailySummaryQuery,
  useGetCashbookLedgerQuery,
  useGetCashbookTransactionsQuery,
  useGetCashbooksQuery,
  useGetCashLedgerCategoriesQuery,
  useGetConsolidatedCashbookBalancesQuery,
  useLazyGetCashbookQuery,
  useReverseCashbookTransactionMutation,
  useUpdateCashbookMutation,
  useUpdateCashbookTransactionMutation,
} from "@/redux/features/financial/CashbookApiSlice";

const EMPTY_DATA: never[] = [];
type Tab = "cashbooks" | "transactions" | "ledger" | "daily-summary" | "consolidated";
type FormKind = "cashbook" | "transaction" | "reverse" | "cancel" | null;
type CashbookForm = {
  branch_id: string;
  type: string;
  name: string;
  currency_code: string;
  opening_balance: string;
  effective_date: string;
  bank_reference: string;
};
type TransactionForm = {
  idempotency_key: string;
  cashbook_id: string;
  category_id: string;
  business_date: string;
  direction: string;
  amount: string;
  description: string;
  external_reference: string;
};

const today = () => new Date().toISOString().slice(0, 10);
const emptyCashbook = (): CashbookForm => ({
  branch_id: "",
  type: "cash",
  name: "",
  currency_code: "MMK",
  opening_balance: "0.00",
  effective_date: today(),
  bank_reference: "",
});
const emptyTransaction = (cashbookId = ""): TransactionForm => ({
  idempotency_key: createIdempotencyKey(),
  cashbook_id: cashbookId,
  category_id: "",
  business_date: today(),
  direction: "in",
  amount: "",
  description: "",
  external_reference: "",
});
function createIdempotencyKey() {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `cashbook-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
const money = (value?: string | number | null, currency = "") =>
  `${currency ? `${currency} ` : ""}${Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const inputClass =
  "h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm text-gray-800 outline-none focus:border-brand-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
const labelClass = "mb-1.5 block text-xs font-semibold text-gray-600 dark:text-gray-300";

export default function FinancialCashbookPage({ section = "cashbooks" }: { section?: Tab }) {
  const canCreateTransactions = useCheckPermission("financial.transactions.create");
  const canConfirmTransactions = useCheckPermission("financial.transactions.confirm");
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab = section;
  const [selectedCashbook, setSelectedCashbook] = useState(searchParams.get("cashbook_id") || "");
  const [asOfDate, setAsOfDate] = useState(today());
  const [fromDate, setFromDate] = useState(today());
  const [toDate, setToDate] = useState(today());
  const [transactionFromDate, setTransactionFromDate] = useState(today());
  const [transactionToDate, setTransactionToDate] = useState(today());
  const [appliedTransactionDates, setAppliedTransactionDates] = useState(() => ({
    from: today(),
    to: today(),
  }));
  const [formKind, setFormKind] = useState<FormKind>(null);
  const [editingCashbook, setEditingCashbook] = useState<Cashbook | null>(null);
  const [editingTransaction, setEditingTransaction] = useState<CashbookTransaction | null>(null);
  const [detail, setDetail] = useState<unknown>(null);
  const [reason, setReason] = useState("");
  const [showCategoryForm, setShowCategoryForm] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [cashbookForm, setCashbookForm] = useState<CashbookForm>(emptyCashbook);
  const [transactionForm, setTransactionForm] = useState<TransactionForm>(emptyTransaction);
  const [createCashLedgerCategory, { isLoading: isCreatingCategory }] = useCreateCashLedgerCategoryMutation();
  const cashbookIdFromUrl = searchParams.get("cashbook_id") || "";

  useEffect(() => {
    if (cashbookIdFromUrl) setSelectedCashbook(cashbookIdFromUrl);
  }, [cashbookIdFromUrl]);

  const { data: branchesResponse } = useGetBranchesQuery({ per_page: 100 });
  const { data: cashbooksResponse, isLoading: cashbooksLoading } = useGetCashbooksQuery({
    per_page: 100,
  }, { refetchOnMountOrArgChange: true });
  const cashbooks = cashbooksResponse?.data ?? EMPTY_DATA;
  const branches = branchesResponse?.data ?? [];
  const activeCashbooks = useMemo(
    () => (cashbooks ?? []).filter((item) => item.status === "active"),
    [cashbooks]
  );
  const { data: categoryResponse } = useGetCashLedgerCategoriesQuery(
    {
      per_page: 100,
    },
    { skip: tab !== "transactions", refetchOnMountOrArgChange: true }
  );
  const activeCategories = (categoryResponse?.data ?? []).filter(
    (category) => category.status === "active" && category.direction === transactionForm.direction
  );
  const effectiveCashbookId = selectedCashbook || String(activeCashbooks[0]?.id || "");
  const transactionCashbookId = effectiveCashbookId;
  const transactionCashbook = cashbooks.find((item) => String(item.id) === transactionCashbookId);
  const { data: transactionsResponse, isLoading: transactionsLoading } =
    useGetCashbookTransactionsQuery(
      {
        cashbook_id: transactionCashbookId || undefined,
        from_date: appliedTransactionDates.from || undefined,
        to_date: appliedTransactionDates.to || undefined,
        per_page: 50,
      },
      { skip: tab !== "transactions", refetchOnMountOrArgChange: true }
    );
  const { data: ledgerResponse, isLoading: ledgerLoading } = useGetCashbookLedgerQuery(
    {
      id: effectiveCashbookId || "0",
      per_page: 50,
      from_date: tab === "transactions" ? appliedTransactionDates.from || undefined : fromDate || undefined,
      to_date: tab === "transactions" ? appliedTransactionDates.to || undefined : toDate || undefined,
    },
    { skip: (tab !== "ledger" && tab !== "transactions") || !effectiveCashbookId, refetchOnMountOrArgChange: true }
  );
  const { data: summaryResponse, isLoading: summaryLoading } = useGetCashbookDailySummaryQuery(
    {
      id: effectiveCashbookId || "0",
      from_date: fromDate,
      to_date: toDate,
    },
    { skip: tab !== "daily-summary" || !effectiveCashbookId, refetchOnMountOrArgChange: true }
  );
  const { data: consolidatedResponse, isLoading: consolidatedLoading } =
    useGetConsolidatedCashbookBalancesQuery(
      { as_of_date: asOfDate },
      { skip: tab !== "consolidated", refetchOnMountOrArgChange: true }
    );

  const [createCashbook, createCashbookState] = useCreateCashbookMutation();
  const [updateCashbook, updateCashbookState] = useUpdateCashbookMutation();
  const [deactivateCashbook] = useDeactivateCashbookMutation();
  const [createTransaction, createTransactionState] = useCreateCashbookTransactionMutation();
  const [updateTransaction, updateTransactionState] = useUpdateCashbookTransactionMutation();
  const [reverseTransaction] = useReverseCashbookTransactionMutation();
  const [cancelTransaction] = useCancelManualTransactionMutation();
  const [fetchCashbook] = useLazyGetCashbookQuery();

  const closeForm = () => {
    setFormKind(null);
    setEditingCashbook(null);
    setEditingTransaction(null);
  };
  const notifyError = (error: unknown) =>
    toast.error(
      (error as { data?: { message?: string } })?.data?.message ||
        "The request could not be completed."
    );
  const openCashbook = (item?: Cashbook) => {
    setEditingCashbook(item || null);
    setCashbookForm(
      item
        ? {
            branch_id: String(item.branch_id),
            type: item.type,
            name: item.name,
            currency_code: item.currency_code,
            opening_balance: String(item.opening_balance),
            effective_date: item.effective_date,
            bank_reference: item.bank_reference || "",
          }
        : emptyCashbook()
    );
    setFormKind("cashbook");
  };
  const openTransaction = (item?: CashbookTransaction) => {
    setEditingTransaction(item || null);
    setTransactionForm(
      item
        ? {
            idempotency_key: "",
            cashbook_id: String(item.cashbook_id),
            category_id: String(item.category_id ?? ""),
            business_date: item.business_date,
            direction: item.direction,
            amount: String(item.amount),
            description: item.description || "",
            external_reference: item.external_reference || "",
          }
        : emptyTransaction(effectiveCashbookId)
    );
    setFormKind("transaction");
  };
  const saveForm = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      if (formKind === "cashbook") {
        if (!cashbookForm.branch_id || !cashbookForm.name.trim())
          return toast.error("Choose a branch and enter a cashbook name.");
        const body = {
          branch_id: Number(cashbookForm.branch_id),
          type: cashbookForm.type,
          name: cashbookForm.name.trim(),
          currency_code: cashbookForm.currency_code.trim().toUpperCase(),
          opening_balance: cashbookForm.opening_balance,
          effective_date: cashbookForm.effective_date,
          ...(cashbookForm.bank_reference ? { bank_reference: cashbookForm.bank_reference } : {}),
        };
        if (editingCashbook)
          await updateCashbook({
            id: editingCashbook.id,
            body: { name: body.name, bank_reference: body.bank_reference },
          }).unwrap();
        else await createCashbook(body).unwrap();
        toast.success(editingCashbook ? "Cashbook updated." : "Cashbook created.");
      } else if (formKind === "transaction") {
        if (
          !transactionForm.cashbook_id ||
          !transactionForm.category_id ||
          !transactionForm.amount ||
          !transactionForm.description.trim()
        )
          return toast.error("Complete the required transaction fields.");
        const body = {
          idempotency_key: transactionForm.idempotency_key,
          cashbook_id: Number(transactionForm.cashbook_id),
          category_id: Number(transactionForm.category_id),
          business_date: transactionForm.business_date,
          direction: transactionForm.direction as "in" | "out",
          amount: transactionForm.amount,
          description: transactionForm.description.trim(),
          ...(transactionForm.external_reference
            ? { external_reference: transactionForm.external_reference }
            : {}),
        };
        if (editingTransaction)
          await updateTransaction({
            id: editingTransaction.id,
            body: {
              business_date: body.business_date,
              direction: body.direction,
              amount: body.amount,
              description: body.description,
              external_reference: body.external_reference,
            },
          }).unwrap();
        else await createTransaction(body).unwrap();
        toast.success(editingTransaction ? "Draft updated." : "Transaction posted and confirmed.");
      }
      closeForm();
    } catch (error) {
      notifyError(error);
    }
  };
  const runAction = async (action: () => Promise<unknown>, success: string) => {
    try {
      await action();
      toast.success(success);
      return true;
    } catch (error) {
      notifyError(error);
      return false;
    }
  };
  const addTransactionCategory = async () => {
    const name = newCategoryName.trim();
    if (!name) {
      toast.error("Enter a category name.");
      return;
    }
    try {
      const response = await createCashLedgerCategory({
        name,
        direction: transactionForm.direction as "in" | "out",
        report_treatment: transactionForm.direction === "in" ? "income" : "expense",
      }).unwrap();
      setTransactionForm((current) => ({ ...current, category_id: String(response.data.id) }));
      setNewCategoryName("");
      setShowCategoryForm(false);
      toast.success("Category added.");
    } catch (error) {
      notifyError(error);
    }
  };
  const currentBranch = (item: Cashbook) =>
    item.branch?.name ||
    branches.find((branch) => branch.id === item.branch_id)?.name ||
    `Branch #${item.branch_id}`;
  const pageTitle: Record<Tab, string> = {
    cashbooks: "Cashbooks",
    transactions: "Cashbook Transactions",
    ledger: "Cashbook Ledger",
    "daily-summary": "Daily Cashbook Summary",
    consolidated: "Consolidated Balances",
  };
  const pageDescription: Record<Tab, string> = {
    cashbooks: "Set up and manage branch cash and bank accounts.",
    transactions: "Post transactions, review activity, and reverse posted entries.",
    ledger: "Review posted entries and running balances for a cashbook.",
    "daily-summary":
      "Review opening balance, money in, money out, and closing balance for a date range.",
    consolidated: "Compare balances across branches and cashbooks, grouped by currency.",
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm text-gray-500">
            <Wallet size={17} className="text-emerald-600" /> Financial management
          </div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{pageTitle[tab]}</h1>
          <p className="mt-1 text-sm text-gray-500">{tab === "transactions" ? `Transactions for ${transactionCashbook?.name || `cashbook #${transactionCashbookId || "—"}`}.` : pageDescription[tab]}</p>
        </div>
        {tab === "cashbooks" && (
          <Button startIcon={<Plus size={16} />} onClick={() => openCashbook()}>
            New cashbook
          </Button>
        )}
      </header>

      {tab === "cashbooks" && (
        <DataPanel
          loading={cashbooksLoading}
          hasData={cashbooks.length > 0}
          empty="No cashbooks found."
        >
          <Table>
            <TableHeader>
              <TableRow>
                {[
                  "Cashbook",
                  "Branch",
                  "Type",
                  "Currency",
                  "Current balance",
                  "Status",
                  "Actions",
                ].map((head) => (
                  <TableCell
                    key={head}
                    isHeader
                    className={`px-4 py-3 text-xs font-semibold text-gray-500 ${head === "Current balance" ? "text-right" : ""}`}
                  >
                    {head}
                  </TableCell>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {cashbooks.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="px-4 py-3 text-sm font-semibold text-gray-900 dark:text-white">
                    {item.name}
                    <div className="mt-0.5 text-xs font-normal text-gray-500">
                      {item.bank_reference || `#${item.id}`}
                    </div>
                  </TableCell>
                  <TableCell className="px-4 py-3 text-sm text-gray-600 dark:text-gray-300">
                    {currentBranch(item)}
                  </TableCell>
                  <TableCell className="px-4 py-3 text-sm capitalize text-gray-600 dark:text-gray-300">
                    {item.type}
                  </TableCell>
                  <TableCell className="px-4 py-3 text-sm text-gray-600 dark:text-gray-300">
                    {item.currency_code}
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right text-sm font-semibold tabular-nums text-gray-900 dark:text-white">
                    {money(item.current_balance ?? item.opening_balance, item.currency_code)}
                  </TableCell>
                  <TableCell className="px-4 py-3">
                    <StatusBadge status={item.status} />
                  </TableCell>
                  <TableCell className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <TableActionButton
                        label="View"
                        tone="neutral"
                        icon={<Eye size={14} />}
                        onClick={() =>
                          void fetchCashbook(item.id).unwrap().then(setDetail).catch(notifyError)
                        }
                      />
                      {item.status === "active" && (
                        <>
                          <TableActionButton
                            label="Edit"
                            tone="neutral"
                            icon={<BookOpen size={14} />}
                            onClick={() => openCashbook(item)}
                          />
                          <TableActionButton
                            label="Deactivate"
                            tone="red"
                            icon={<RotateCcw size={14} />}
                            onClick={() =>
                              runAction(
                                () =>
                                  deactivateCashbook({
                                    id: item.id,
                                    reason: "Deactivated from cashbook management",
                                  }).unwrap(),
                                "Cashbook deactivated."
                              )
                            }
                          />
                        </>
                      )}
                      <TableActionButton
                        label="Ledger"
                        tone="neutral"
                        icon={<BookOpen size={14} />}
                        onClick={() => {
                          setSelectedCashbook(String(item.id));
                          router.push(`/financial/ledger?cashbook_id=${item.id}`);
                        }}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DataPanel>
      )}

      {tab === "transactions" && (
        <section className="space-y-3">
          <div className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
            <div className="flex flex-wrap items-end gap-3 p-4">
              <Field label="From date">
                <DatePicker
                  id="cashbook-transaction-from-date"
                  value={transactionFromDate}
                  static={false}
                  onChange={(_, date) => {
                    setTransactionFromDate(date);
                    setAppliedTransactionDates((current) => ({ ...current, from: date }));
                  }}
                />
              </Field>
              <Field label="To date">
                <DatePicker
                  id="cashbook-transaction-to-date"
                  value={transactionToDate}
                  static={false}
                  onChange={(_, date) => {
                    setTransactionToDate(date);
                    setAppliedTransactionDates((current) => ({ ...current, to: date }));
                  }}
                />
              </Field>
              <Button
                variant="outline"
                onClick={() => {
                  setTransactionFromDate("");
                  setTransactionToDate("");
                  setAppliedTransactionDates({ from: "", to: "" });
                }}
              >
                Clear dates
              </Button>
              <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-2 dark:border-gray-800 dark:bg-white/[0.03]">
                <p className="text-xs text-gray-500">Opening balance</p>
                <p className="font-semibold tabular-nums text-gray-900 dark:text-white">
                  {money(transactionCashbook?.opening_balance, transactionCashbook?.currency_code)}
                </p>
              </div>
              {canCreateTransactions && canConfirmTransactions && <Button className="ml-auto" startIcon={<Plus size={16} />} onClick={() => openTransaction()}>
                Add transaction
              </Button>}
            </div>

            <div className="border-t border-gray-200 dark:border-gray-800">
              <h2 className="border-b border-gray-200 px-5 py-4 font-semibold text-gray-800 dark:border-gray-800 dark:text-white">
                Cashbook transactions
              </h2>
              {transactionsLoading ? (
                <div className="flex h-52 items-center justify-center"><Loading /></div>
              ) : (transactionsResponse?.data.length ?? 0) === 0 ? (
                <div className="flex h-52 items-center justify-center text-sm text-gray-500">
                  No transactions found for this cashbook and date range.
                </div>
              ) : (
                <div className="max-w-full overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {["ID", "Transaction date", "Remark", "Cashbook", "Type", "Amount", "Reference", "Balance after"].map((head) => (
                          <TableCell key={head} isHeader className={`whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500 ${["Amount", "Balance after"].includes(head) ? "text-right" : ""}`}>
                            {head}
                          </TableCell>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(() => {
                        let previousBalance: number | null = null;
                        return (transactionsResponse?.data ?? []).map((item, index) => {
                        const ledgerEntry = ledgerResponse?.data.find((entry) =>
                          (item.ledger_entry_id != null && String(entry.id) === String(item.ledger_entry_id)) ||
                          (entry.cashbook_transaction_id != null && String(entry.cashbook_transaction_id) === String(item.id)) ||
                          (!!item.reference && entry.reference === item.reference)
                        );
                        const apiBalance = ledgerEntry ? Number(ledgerEntry.running_balance) : Number.NaN;
                        if (Number.isFinite(apiBalance)) {
                          previousBalance = apiBalance;
                        } else if (previousBalance !== null) {
                          const value = Number(item.amount);
                          previousBalance += item.direction === "in" ? value : -value;
                        }
                        return (
                          <TableRow key={item.id}>
                            <TableCell className="whitespace-nowrap px-4 py-4 text-sm text-gray-600 dark:text-gray-300">{index + 1}</TableCell>
                            <TableCell className="whitespace-nowrap px-4 py-4 text-sm text-gray-600 dark:text-gray-300">{formatReadableDate(item.business_date)}</TableCell>
                            <TableCell className="min-w-48 px-4 py-4 text-sm text-gray-700 dark:text-gray-200">{item.description || "—"}</TableCell>
                            <TableCell className="whitespace-nowrap px-4 py-4 text-sm text-gray-600 dark:text-gray-300">{item.cashbook?.name || transactionCashbook?.name || `#${item.cashbook_id}`}</TableCell>
                            <TableCell className="px-4 py-4 text-sm">
                              <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${item.direction === "in" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300" : "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300"}`}>
                                {item.direction === "in" ? "Income" : "Expense"}
                              </span>
                            </TableCell>
                            <TableCell className={`whitespace-nowrap px-4 py-4 text-right text-sm tabular-nums ${item.direction === "in" ? "text-emerald-700 dark:text-emerald-400" : "text-gray-800 dark:text-gray-200"}`}>{money(item.amount)}</TableCell>
                            <TableCell className="whitespace-nowrap px-4 py-4 text-sm text-gray-600 dark:text-gray-300">{item.reference || item.external_reference || "—"}</TableCell>
                            <TableCell className="whitespace-nowrap px-4 py-4 text-right text-sm tabular-nums text-gray-700 dark:text-gray-200">{previousBalance !== null ? money(previousBalance) : "—"}</TableCell>
                          </TableRow>
                        );
                      });
                    })()}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {tab === "ledger" && (
        <section className="space-y-4">
          <FilterBar
            cashbooks={cashbooks}
            cashbookId={effectiveCashbookId}
            onCashbook={setSelectedCashbook}
            fromDate={fromDate}
            toDate={toDate}
            onFromDate={setFromDate}
            onToDate={setToDate}
          />
          <DataPanel
            loading={ledgerLoading}
            hasData={(ledgerResponse?.data.length ?? 0) > 0}
            empty="No ledger entries found for this period."
          >
            <Table>
              <TableHeader>
                <TableRow>
                  {["Date", "Entry", "Direction", "Amount", "Running balance", "Created"].map(
                    (head) => (
                      <TableCell
                        key={head}
                        isHeader
                        className={`px-4 py-3 text-xs font-semibold text-gray-500 ${["Amount", "Running balance"].includes(head) ? "text-right" : ""}`}
                      >
                        {head}
                      </TableCell>
                    )
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {(ledgerResponse?.data ?? []).map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell className="px-4 py-3 text-sm text-gray-600 dark:text-gray-300">
                      {formatReadableDate(entry.entry_date)}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-sm text-gray-900 dark:text-white">
                      {entry.description || entry.reference || `Ledger entry #${entry.id}`}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${entry.direction === "in" ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" : "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300"}`}
                      >
                        {entry.direction}
                      </span>
                    </TableCell>
                    <TableCell
                      className={`px-4 py-3 text-right text-sm font-semibold tabular-nums ${entry.direction === "in" ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400"}`}
                    >
                      {money(entry.amount)}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {money(entry.running_balance)}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-sm text-gray-500">
                      {formatReadableDateTime(entry.created_at)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </DataPanel>
        </section>
      )}

      {(tab === "daily-summary" || tab === "consolidated") && (
        <div className="space-y-10">
          {tab === "daily-summary" && (
            <section className="space-y-4">
              <FilterBar
                cashbooks={cashbooks}
                cashbookId={effectiveCashbookId}
                onCashbook={setSelectedCashbook}
                fromDate={fromDate}
                toDate={toDate}
                onFromDate={setFromDate}
                onToDate={setToDate}
              />
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                <Metric
                  title="Opening balance"
                  value={
                    summaryLoading
                      ? "…"
                      : money(
                          summaryResponse?.data.opening_balance,
                          summaryResponse?.data.currency_code
                        )
                  }
                />
                <Metric
                  title="Opening funds introduced"
                  value={summaryLoading ? "…" : summaryResponse?.data.opening_balance_introduced == null ? "—" : money(summaryResponse.data.opening_balance_introduced, summaryResponse.data.currency_code)}
                />
                <Metric
                  title="Money in"
                  value={
                    summaryLoading
                      ? "…"
                      : money(summaryResponse?.data.total_in, summaryResponse?.data.currency_code)
                  }
                  positive
                />
                <Metric
                  title="Money out"
                  value={
                    summaryLoading
                      ? "…"
                      : money(summaryResponse?.data.total_out, summaryResponse?.data.currency_code)
                  }
                />
                <Metric
                  title="Closing balance"
                  value={
                    summaryLoading
                      ? "…"
                      : money(
                          summaryResponse?.data.closing_balance,
                          summaryResponse?.data.currency_code
                        )
                  }
                  positive
                />
              </div>
            </section>
          )}
          {tab === "consolidated" && (
            <section className="space-y-4">
              <div className="flex items-center justify-start gap-3">
                <label
                  htmlFor="cashbook-report-as-of-date"
                  className="shrink-0 text-sm font-medium text-gray-600 dark:text-gray-300"
                >
                  As of
                </label>
                <div className="w-48">
                  <DatePicker
                    id="cashbook-report-as-of-date"
                    defaultDate={asOfDate}
                    placeholder="Select date"
                    onChange={(_, date) => setAsOfDate(date)}
                  />
                </div>
              </div>
              {consolidatedLoading ? (
                <div className="flex h-28 items-center justify-center">
                  <Loading />
                </div>
              ) : (
                <div className="space-y-4">
                  {(consolidatedResponse?.data.currencies ?? []).map((currency) => (
                    <div
                      key={currency.currency_code}
                      className="overflow-x-auto rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]"
                    >
                      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-gray-200 px-4 py-4 text-sm dark:border-gray-800">
                        <strong className="text-gray-900 dark:text-white">
                          {currency.currency_code}
                        </strong>
                        <span className="text-gray-600 tabular-nums dark:text-gray-300">
                          Opening {money(currency.total_opening_balance)}
                        </span>
                        <span className="text-emerald-700 tabular-nums dark:text-emerald-400">
                          In {money(currency.total_in)}
                        </span>
                        <span className="text-orange-700 tabular-nums dark:text-orange-400">
                          Out {money(currency.total_out)}
                        </span>
                      </div>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            {["Cashbook", "Branch", "Type", "Opening", "In", "Out", "Closing"].map(
                              (head) => (
                                <TableCell
                                  key={head}
                                  isHeader
                                  className={`px-4 py-3 text-xs font-semibold text-gray-500 ${["Opening", "In", "Out", "Closing"].includes(head) ? "text-right" : ""}`}
                                >
                                  {head}
                                </TableCell>
                              )
                            )}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {currency.cashbooks.map((book) => (
                            <TableRow key={book.cashbook_id}>
                              <TableCell className="px-4 py-3 text-sm font-medium text-gray-900 dark:text-white">
                                {book.name}
                              </TableCell>
                              <TableCell className="px-4 py-3 text-sm text-gray-600 dark:text-gray-300">
                                {book.branch_name}
                              </TableCell>
                              <TableCell className="px-4 py-3 text-sm capitalize text-gray-600 dark:text-gray-300">
                                {book.type}
                              </TableCell>
                              <TableCell className="px-4 py-3 text-right text-sm tabular-nums">
                                {money(book.opening_balance)}
                              </TableCell>
                              <TableCell className="px-4 py-3 text-right text-sm tabular-nums text-emerald-700">
                                {money(book.total_in)}
                              </TableCell>
                              <TableCell className="px-4 py-3 text-right text-sm tabular-nums text-orange-700">
                                {money(book.total_out)}
                              </TableCell>
                              <TableCell className="px-4 py-3 text-right text-sm font-semibold tabular-nums">
                                {money(book.closing_balance)}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                        <tfoot className="border-t border-gray-200 bg-gray-50/70 dark:border-gray-800 dark:bg-gray-900/30">
                          <TableRow>
                            <TableCell
                              colSpan={6}
                              className="px-4 py-4 text-right text-sm font-semibold text-gray-900 dark:text-white"
                            >
                              Closing
                            </TableCell>
                            <TableCell className="px-4 py-4 text-right text-sm font-bold tabular-nums text-gray-900 dark:text-white">
                              {money(currency.total_closing_balance)}
                            </TableCell>
                          </TableRow>
                        </tfoot>
                      </Table>
                    </div>
                  ))}
                  {!consolidatedResponse?.data.currencies?.length && (
                    <p className="py-10 text-center text-sm text-gray-500">
                      No consolidated balances for this date.
                    </p>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      <Modal
        isOpen={formKind === "cashbook" || formKind === "transaction"}
        onClose={closeForm}
        className="m-4 max-w-2xl"
      >
        <form onSubmit={saveForm} className="space-y-5 p-6">
          <div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">
              {formKind === "cashbook"
                ? editingCashbook
                  ? "Edit cashbook"
                  : "Create cashbook"
                : editingTransaction
                  ? "Edit transaction draft"
                  : "Create transaction"}
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              {formKind === "transaction"
                ? editingTransaction
                  ? "Draft transactions do not affect balances until confirmed."
                  : "Transactions are posted and confirmed immediately. An idempotency key is generated automatically."
                : "Cashbook details and opening balance."}
            </p>
          </div>
          {formKind === "cashbook" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Branch" required>
                <select
                  required
                  className={inputClass}
                  value={cashbookForm.branch_id}
                  onChange={(event) =>
                    setCashbookForm({ ...cashbookForm, branch_id: event.target.value })
                  }
                >
                  <option value="">Select branch</option>
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.code} · {branch.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Type" required>
                <select
                  className={inputClass}
                  value={cashbookForm.type}
                  onChange={(event) =>
                    setCashbookForm({ ...cashbookForm, type: event.target.value })
                  }
                >
                  <option value="cash">Cash</option>
                  <option value="bank">Bank</option>
                </select>
              </Field>
              <Field label="Name" required>
                <input
                  required
                  className={inputClass}
                  value={cashbookForm.name}
                  onChange={(event) =>
                    setCashbookForm({ ...cashbookForm, name: event.target.value })
                  }
                />
              </Field>
              <Field label="Currency code" required>
                <input
                  required
                  maxLength={3}
                  className={inputClass}
                  value={cashbookForm.currency_code}
                  onChange={(event) =>
                    setCashbookForm({ ...cashbookForm, currency_code: event.target.value })
                  }
                />
              </Field>
              {!editingCashbook && (
                <>
                  <Field label="Opening balance" required>
                    <input
                      required
                      type="number"
                      min="0"
                      step="0.01"
                      className={inputClass}
                      value={cashbookForm.opening_balance}
                      onChange={(event) =>
                        setCashbookForm({ ...cashbookForm, opening_balance: event.target.value })
                      }
                    />
                  </Field>
                  <Field label="Effective date" required>
                    <DatePicker
                      id="cashbook-effective-date"
                      defaultDate={cashbookForm.effective_date}
                      placeholder="Select effective date"
                      onChange={(_, date) =>
                        setCashbookForm((current) => ({ ...current, effective_date: date }))
                      }
                    />
                  </Field>
                </>
              )}
              <Field label="Bank reference">
                <input
                  className={inputClass}
                  value={cashbookForm.bank_reference}
                  onChange={(event) =>
                    setCashbookForm({ ...cashbookForm, bank_reference: event.target.value })
                  }
                />
              </Field>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Cashbook" required>
                <SearchableSelect
                  value={transactionForm.cashbook_id}
                  onChange={(value) => setTransactionForm({ ...transactionForm, cashbook_id: value })}
                  options={activeCashbooks.map((book) => ({ value: String(book.id), label: `${book.name} · ${book.currency_code}` }))}
                  placeholder="Select cashbook"
                  searchPlaceholder="Search cashbooks"
                  portalMenu
                  required
                />
              </Field>
              <Field label="Business date" required>
                <DatePicker
                  id="cashbook-transaction-business-date"
                  defaultDate={transactionForm.business_date}
                  placeholder="Select business date"
                  onChange={(_, date) =>
                    setTransactionForm((current) => ({ ...current, business_date: date }))
                  }
                />
              </Field>
              <Field label="Direction" required>
                <select
                  className={inputClass}
                  value={transactionForm.direction}
                  onChange={(event) =>
                    setTransactionForm({
                      ...transactionForm,
                      direction: event.target.value,
                      category_id: "",
                    })
                  }
                >
                  <option value="in">Money in</option>
                  <option value="out">Money out</option>
                </select>
              </Field>
              <div>
                <div className="flex items-end gap-2">
                  <Field label="Category" required className="min-w-0 flex-1">
                    <SearchableSelect
                      value={transactionForm.category_id}
                      onChange={(value) => setTransactionForm({ ...transactionForm, category_id: value })}
                      options={activeCategories.map((category) => ({ value: String(category.id), label: category.name }))}
                      placeholder="Select a category"
                      searchPlaceholder="Search categories"
                      portalMenu
                      required
                    />
                  </Field>
                  <button
                    type="button"
                    aria-label="Add category"
                    title="Add category"
                    onClick={() => setShowCategoryForm((shown) => !shown)}
                    className="mb-px flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
                  >
                    <Plus size={18} />
                  </button>
                </div>
                {showCategoryForm && (
                  <div className="mt-2 flex gap-2">
                    <input
                      autoFocus
                      className={inputClass}
                      value={newCategoryName}
                      onChange={(event) => setNewCategoryName(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          void addTransactionCategory();
                        }
                      }}
                      placeholder="New category name"
                      aria-label="New category name"
                    />
                    <Button
                      type="button"
                      disabled={isCreatingCategory || !newCategoryName.trim()}
                      onClick={() => void addTransactionCategory()}
                    >
                      {isCreatingCategory ? "Adding…" : "Add"}
                    </Button>
                    <Button type="button" variant="outline" onClick={() => { setShowCategoryForm(false); setNewCategoryName(""); }}>
                      Cancel
                    </Button>
                  </div>
                )}
              </div>
              <Field label="Amount" required>
                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  className={inputClass}
                  value={transactionForm.amount}
                  onChange={(event) =>
                    setTransactionForm({ ...transactionForm, amount: event.target.value })
                  }
                />
              </Field>
              <Field label="Description" required>
                <input
                  required
                  className={inputClass}
                  value={transactionForm.description}
                  onChange={(event) =>
                    setTransactionForm({ ...transactionForm, description: event.target.value })
                  }
                />
              </Field>
              <Field label="External reference">
                <input
                  className={inputClass}
                  value={transactionForm.external_reference}
                  onChange={(event) =>
                    setTransactionForm({
                      ...transactionForm,
                      external_reference: event.target.value,
                    })
                  }
                />
              </Field>
            </div>
          )}
          <div className="flex justify-end gap-3 border-t border-gray-100 pt-4 dark:border-gray-800">
            <Button type="button" variant="outline" onClick={closeForm}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                createCashbookState.isLoading ||
                updateCashbookState.isLoading ||
                createTransactionState.isLoading ||
                updateTransactionState.isLoading
              }
            >
              {formKind === "transaction" && !editingTransaction ? "Post transaction" : "Save"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={formKind === "reverse" || formKind === "cancel"} onClose={closeForm} className="m-4 max-w-lg">
        <form
          className="space-y-5 p-6"
          onSubmit={(event) => {
            event.preventDefault();
            if (!editingTransaction || !reason.trim()) return;
            void runAction(
              () =>
                formKind === "cancel" ? cancelTransaction({ id: editingTransaction.id, reason: reason.trim() }).unwrap() : reverseTransaction({ id: editingTransaction.id, reason: reason.trim() }).unwrap(),
              formKind === "cancel" ? "Draft cancelled." : "Transaction reversed."
            ).then((saved) => { if (saved) closeForm(); });
          }}
        >
          <div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">{formKind === "cancel" ? "Cancel draft transaction" : "Reverse transaction"}</h2>
            <p className="mt-1 text-sm text-gray-500">
              {formKind === "cancel" ? "Cancel this unposted manual draft. Enter the reason for the audit trail." : "A reversal creates a compensating transaction. Enter the reason for the audit trail."}
            </p>
          </div>
          <Field label="Reason" required>
            <textarea
              required
              rows={3}
              className={`${inputClass} h-auto py-3`}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={closeForm}>
              Cancel
            </Button>
            <Button type="submit">{formKind === "cancel" ? "Cancel draft" : "Reverse transaction"}</Button>
          </div>
        </form>
      </Modal>
      <Modal isOpen={detail !== null} onClose={() => setDetail(null)} className="m-4 max-w-3xl">
        <div className="space-y-4 p-6">
          <RecordDetails value={detail} />
          <div className="flex justify-end">
            <Button variant="outline" onClick={() => setDetail(null)}>
              Close
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function RecordDetails({ value }: { value: unknown }) {
  const response = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const record =
    response.data && typeof response.data === "object"
      ? (response.data as Record<string, unknown>)
      : response;
  const isCashbook = "currency_code" in record && "opening_balance" in record;
  const isTransaction = "business_date" in record && "amount" in record;
  const fields = isCashbook
    ? [
        "id",
        "branch",
        "branch_id",
        "type",
        "name",
        "currency_code",
        "bank_reference",
        "opening_balance",
        "effective_date",
        "current_balance",
        "status",
        "deactivation_reason",
        "version",
        "created_at",
        "updated_at",
      ]
    : isTransaction
      ? [
          "id",
          "cashbook",
          "cashbook_id",
          "reference",
          "external_reference",
          "business_date",
          "direction",
          "amount",
          "description",
          "source_type",
          "status",
          "ledger_entry_id",
          "reverses_transaction_id",
          "reversed_by_transaction_id",
          "reversal_reason",
          "created_by_id",
          "confirmed_by_id",
          "confirmed_at",
          "reversed_by_id",
          "reversed_at",
          "version",
        ]
      : Object.keys(record);
  const title = isCashbook
    ? "Cashbook details"
    : isTransaction
      ? "Transaction details"
      : "Record details";

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">{title}</h2>
        {typeof record.name === "string" && (
          <p className="mt-1 text-sm text-gray-500">{record.name}</p>
        )}
        {typeof record.reference === "string" && (
          <p className="mt-1 text-sm text-gray-500">{record.reference}</p>
        )}
      </div>
      <div className="grid max-h-[65vh] grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
        {fields
          .filter((key) => key in record)
          .map((key) => {
            const item = record[key];
            const displayValue =
              (isCashbook && ["opening_balance", "current_balance"].includes(key)) ||
              (isTransaction && key === "amount")
                ? money(
                    item as string | number | null,
                    typeof record.currency_code === "string"
                      ? record.currency_code
                      : typeof (record.cashbook as Record<string, unknown> | undefined)
                            ?.currency_code === "string"
                        ? String((record.cashbook as Record<string, unknown>).currency_code)
                        : ""
                  )
                : null;
            return (
              <div key={key} className="min-w-0 space-y-1 py-2">
                <p className="text-xs font-medium capitalize text-gray-500 dark:text-gray-400">
                  {key.replace(/_/g, " ")}
                </p>
                {displayValue ? (
                  <p className="break-words text-sm font-medium text-gray-900 dark:text-white">
                    {displayValue}
                  </p>
                ) : (
                  <DetailValue value={item} />
                )}
              </div>
            );
          })}
      </div>
    </div>
  );
}

function DetailValue({ value }: { value: unknown }) {
  if (value === null || value === undefined || value === "") {
    return <p className="text-sm text-gray-400">—</p>;
  }
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
      return (
        <p className="break-words text-sm font-medium text-gray-900 dark:text-white">
          {formatReadableDateTime(value)}
        </p>
      );
    }
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return (
        <p className="break-words text-sm font-medium text-gray-900 dark:text-white">
          {formatReadableDate(value)}
        </p>
      );
    }
    return (
      <p className="break-words text-sm font-medium text-gray-900 dark:text-white">
        {String(value)}
      </p>
    );
  }
  if (Array.isArray(value)) {
    return (
      <p className="break-words text-sm text-gray-700 dark:text-gray-300">
        {value
          .map((item) =>
            typeof item === "object" && item !== null
              ? Object.values(item).join(" · ")
              : String(item)
          )
          .join(", ") || "—"}
      </p>
    );
  }
  return (
    <dl className="space-y-1.5">
      {Object.entries(value as Record<string, unknown>).map(([key, item]) => (
        <div key={key} className="grid grid-cols-[auto_1fr] gap-x-2 text-sm">
          <dt className="text-gray-500">{key.replace(/_/g, " ")}:</dt>
          <dd className="min-w-0 break-words font-medium text-gray-900 dark:text-white">
            <DetailValue value={item} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Field({
  label,
  required,
  children,
  className = "",
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className={labelClass}>
        {label}
        {required && <span className="text-red-500 dark:text-red-400"> *</span>}
      </span>
      {children}
    </label>
  );
}

function DataPanel({
  loading,
  hasData,
  empty,
  children,
}: {
  loading: boolean;
  hasData: boolean;
  empty: string;
  children: React.ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
      {loading ? (
        <div className="flex h-52 items-center justify-center">
          <Loading />
        </div>
      ) : !hasData ? (
        <div className="flex h-52 items-center justify-center text-sm text-gray-500">{empty}</div>
      ) : (
        <div className="max-w-full overflow-x-auto">{children}</div>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const classes =
    status === "active" || status === "confirmed"
      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
      : status === "reversed" || status === "inactive"
        ? "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300"
        : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300";
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${classes}`}
    >
      {status}
    </span>
  );
}

function FilterBar({
  cashbooks,
  cashbookId,
  onCashbook,
  fromDate,
  toDate,
  onFromDate,
  onToDate,
}: {
  cashbooks: Cashbook[];
  cashbookId: string;
  onCashbook: (value: string) => void;
  fromDate: string;
  toDate: string;
  onFromDate: (value: string) => void;
  onToDate: (value: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-end gap-3 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]">
      <Field label="Cashbook">
        <select
          className={`${inputClass} min-w-56`}
          value={cashbookId}
          onChange={(event) => onCashbook(event.target.value)}
        >
          {cashbooks.map((book) => (
            <option key={book.id} value={book.id}>
              {book.name} · {book.currency_code}
            </option>
          ))}
        </select>
      </Field>
      <Field label="From date">
        <DatePicker
          id="cashbook-period-from-date"
          defaultDate={fromDate}
          placeholder="Select date"
          onChange={(_, date) => onFromDate(date)}
        />
      </Field>
      <Field label="To date">
        <DatePicker
          id="cashbook-period-to-date"
          defaultDate={toDate}
          placeholder="Select date"
          onChange={(_, date) => onToDate(date)}
        />
      </Field>
    </div>
  );
}

function Metric({ title, value, positive }: { title: string; value: string; positive?: boolean }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
      <p className="text-sm text-gray-500">{title}</p>
      <p
        className={`mt-2 text-xl font-bold ${positive ? "text-emerald-700 dark:text-emerald-400" : "text-gray-900 dark:text-white"}`}
      >
        {value}
      </p>
    </div>
  );
}
