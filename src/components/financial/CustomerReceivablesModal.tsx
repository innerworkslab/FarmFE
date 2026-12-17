"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { BookOpen, ChevronRight, FileText, Loader2 } from "lucide-react";
import Button from "@/components/ui/button/Button";
import { Modal } from "@/components/ui/modal";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import SearchableSelect from "@/components/form/SearchableSelect";
import DatePicker from "@/components/form/date-picker";
import { useCheckPermission } from "@/hooks/useCheckPermissions";
import { Customer, CustomerReceivableSettlement, useGetCustomerReceivablesQuery, useGetCustomerReceivableInvoicesQuery, useSettleCustomerReceivableInvoiceMutation, useReverseCustomerReceivableSettlementMutation } from "@/redux/features/setup/CustomerApiSlice";
import { useGetCashbooksQuery, useGetCashLedgerCategoriesQuery } from "@/redux/features/financial/CashbookApiSlice";
import { formatReadableDate } from "@/lib/dateFormat";

const input = "h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm outline-none focus:border-green-600 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100";
const today = () => new Date().toLocaleDateString("en-CA");

const amount = (value: string | number) =>
  Number(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export default function CustomerReceivablesModal({
  customer,
  customers = [],
  startWithPayment = false,
  onClose,
  onAdjust,
  canAdjust = true,
}: {
  customer?: Customer;
  customers?: Customer[];
  startWithPayment?: boolean;
  onClose: () => void;
  onAdjust: () => void;
  canAdjust?: boolean;
}) {
  const canReverse = useCheckPermission("financial.receivables.reverse");
  const [selectedCustomerId, setSelectedCustomerId] = useState(customer ? String(customer.id) : "");
  const activeCustomer = customers.find((item) => String(item.id) === selectedCustomerId) || customer;
  const [paymentMode] = useState(startWithPayment);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [settlementDate, setSettlementDate] = useState(today);
  const [remark, setRemark] = useState("");
  const [cashbookId, setCashbookId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [postedSettlements, setPostedSettlements] = useState<CustomerReceivableSettlement[]>([]);
  const [reverseDraft, setReverseDraft] = useState<{ id: number; reason: string } | null>(null);
  const [settling, setSettling] = useState(false);
  const [reversing, setReversing] = useState(false);
  const didPrefillAmount = useRef(false);
  const { currentData, isFetching, isError, refetch } = useGetCustomerReceivablesQuery(
    activeCustomer?.id ?? 0,
    { skip: !activeCustomer, refetchOnMountOrArgChange: true }
  );
  const { currentData: invoiceData, isFetching: invoicesFetching, isError: invoicesError, refetch: refetchInvoices } = useGetCustomerReceivableInvoicesQuery(
    { id: activeCustomer?.id ?? 0, per_page: 100 },
    { skip: !activeCustomer, refetchOnMountOrArgChange: true }
  );
  const { data: cashbookData } = useGetCashbooksQuery({ per_page: 100, status: "active" });
  const { data: categoryData } = useGetCashLedgerCategoriesQuery({ per_page: 100, status: "active", direction: "in" });
  const [settleInvoice] = useSettleCustomerReceivableInvoiceMutation();
  const [reverseSettlement] = useReverseCustomerReceivableSettlementMutation();
  const entries = currentData?.data.entries || [];
  const invoices = invoiceData?.data || [];
  const matchingCashbooks = (cashbookData?.data || []).filter((book) => book.status === "active");
  const categories = (categoryData?.data || []).filter((category) => category.direction === "in");
  useEffect(() => {
    if (paymentMode && activeCustomer && currentData && !didPrefillAmount.current) {
      setPaymentAmount(Number(currentData.data.outstanding_balance || 0).toFixed(2));
      didPrefillAmount.current = true;
    }
  }, [paymentMode, activeCustomer, currentData]);

  const submitSettlement = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeCustomer) {
      toast.error("Select a customer to record the payment.");
      return;
    }
    const amountValue = Number(paymentAmount);
    if (!settlementDate || !cashbookId || !categoryId || !Number.isFinite(amountValue) || amountValue <= 0) {
      toast.error("Choose a settlement date, enter a positive amount, and select a cashbook and cash-in category.");
      return;
    }
    setSettling(true);
    try {
      const response = await settleInvoice({ id: activeCustomer.id, body: { cashbook_id: Number(cashbookId), cash_category_id: Number(categoryId), amount: amountValue, settlement_date: settlementDate, remark: remark.trim() || undefined, idempotency_key: crypto.randomUUID() } }).unwrap();
      setPostedSettlements((current) => [response.data, ...current.filter((item) => item.id !== response.data.id)]);
      toast.success("Customer payment recorded and allocated to outstanding balances.");
      setPaymentAmount("");
      await Promise.all([refetch(), refetchInvoices()]);
      onClose();
    } catch (error) {
      const failure = error as { data?: { message?: string; errors?: Record<string, string[]> } };
      toast.error(failure.data?.message || Object.values(failure.data?.errors || {}).flat()[0] || "Unable to record payment.");
    } finally {
      setSettling(false);
    }
  };

  const submitReversal = async () => {
    if (!reverseDraft?.reason.trim()) return toast.error("Enter a reason for reversing this settlement.");
    setReversing(true);
    try {
      if (!activeCustomer) return;
      await reverseSettlement({ id: activeCustomer.id, settlementId: reverseDraft.id, reason: reverseDraft.reason.trim() }).unwrap();
      setPostedSettlements((current) => current.map((settlement) => settlement.id === reverseDraft.id ? { ...settlement, state: "reversed", reversal_reason: reverseDraft.reason.trim() } : settlement));
      setReverseDraft(null);
      toast.success("Settlement reversed.");
      await Promise.all([refetch(), refetchInvoices()]);
    } catch (error) {
      const failure = error as { data?: { message?: string; errors?: Record<string, string[]> } };
      toast.error(failure.data?.message || Object.values(failure.data?.errors || {}).flat()[0] || "Unable to reverse settlement.");
    } finally {
      setReversing(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} className="m-4 max-w-4xl">
      <div className="p-6 sm:p-8">
        <div className="mb-6 flex items-start gap-3 pr-10">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
            <BookOpen size={21} />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              Accounts receivable
            </h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {activeCustomer ? <>{activeCustomer.name} <span className="mx-1 text-gray-300">/</span> {activeCustomer.code}</> : "Record a payment"}
            </p>
          </div>
        </div>
        <div className="max-h-[65vh] space-y-6 overflow-y-auto pr-1">
          {paymentMode && <form id="customer-ar-payment-form" onSubmit={submitSettlement} className="space-y-4"><div><h4 className="text-sm font-semibold text-gray-900 dark:text-white">Customer payment</h4></div><div className="grid gap-3 sm:grid-cols-2"><label className="block space-y-1 text-xs font-medium text-gray-600 dark:text-gray-300"><span>Settlement date</span><DatePicker id="customer-ar-settlement-date" value={settlementDate} onChange={(_, value) => setSettlementDate(value)} static={false} required/></label>{!customer && <label className="block space-y-1 text-xs font-medium text-gray-600 dark:text-gray-300"><span>Customer</span><SearchableSelect value={selectedCustomerId} onChange={(value) => { setSelectedCustomerId(value); setPaymentAmount(""); didPrefillAmount.current = false; }} portalMenu options={customers.filter((item) => item.status === "active").map((item) => ({ value: String(item.id), label: `${item.name} · ${item.code}` }))} placeholder="Select customer" searchPlaceholder="Search customers"/></label>}<label className="block space-y-1 text-xs font-medium text-gray-600 dark:text-gray-300"><span>Amount</span><input className={input} type="number" min="0.01" step="0.01" value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)}/></label><label className="block space-y-1 text-xs font-medium text-gray-600 dark:text-gray-300"><span>Cashbook</span><SearchableSelect value={cashbookId} onChange={setCashbookId} portalMenu options={matchingCashbooks.map((book) => ({ value: String(book.id), label: `${book.name} · ${book.currency_code} · ${book.branch?.name || `Branch #${book.branch_id}`}` }))} placeholder="Select cashbook" searchPlaceholder="Search cashbooks"/></label><label className="block space-y-1 text-xs font-medium text-gray-600 dark:text-gray-300"><span>Cash-in category</span><SearchableSelect value={categoryId} onChange={setCategoryId} portalMenu options={categories.map((category) => ({ value: String(category.id), label: category.name }))} placeholder="Select category" searchPlaceholder="Search categories"/></label><label className="block space-y-1 text-xs font-medium text-gray-600 dark:text-gray-300 sm:col-span-2"><span>Remark (optional)</span><textarea className={`${input} h-20 py-2`} maxLength={1000} value={remark} onChange={(event) => setRemark(event.target.value)}/></label></div>{!matchingCashbooks.length && <p className="text-xs text-red-600">No active cashbooks are available.</p>}</form>}
          {isFetching ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-gray-500" role="status">
              <Loader2 className="animate-spin" size={18} />
              Loading receivables…
            </div>
          ) : isError ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300"
            >
              Unable to load receivable balances.
              <button type="button" className="ml-2 font-semibold underline" onClick={() => refetch()}>
                Try again
              </button>
            </div>
          ) : currentData ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-100 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
                <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                  Outstanding balance
                </span>
                <span className="text-xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {amount(currentData.data.outstanding_balance)}
                </span>
              </div>
              <section>
                {!paymentMode && <div className="mb-3 flex items-center justify-between gap-3"><h3 className="text-sm font-semibold text-gray-800 dark:text-gray-200">Outstanding invoices</h3><span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-500 dark:bg-gray-800">{invoices.length}</span></div>}
                {!paymentMode && (invoicesFetching ? <p className="py-6 text-center text-sm text-gray-500">Loading outstanding invoices…</p> : invoicesError ? <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">Unable to load outstanding invoices. <button type="button" className="font-semibold underline" onClick={() => refetchInvoices()}>Try again</button></p> : invoices.length ? <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-800"><Table><TableHeader className="bg-gray-50 dark:bg-gray-800/50"><TableRow>{["Invoice", "Date", "Branch", "Currency", "Total", "Paid", "Outstanding"].map((label, index) => <TableCell key={index} isHeader className={`whitespace-nowrap px-3 py-3 text-xs font-medium text-gray-500 ${index >= 4 ? "text-right" : "text-start"}`}>{label}</TableCell>)}</TableRow></TableHeader><TableBody className="divide-y divide-gray-100 dark:divide-gray-800">{invoices.map((invoice) => <TableRow key={invoice.id}><TableCell className="whitespace-nowrap px-3 py-3 text-sm font-medium">{invoice.invoice_number}</TableCell><TableCell className="whitespace-nowrap px-3 py-3 text-sm text-gray-500">{formatReadableDate(invoice.invoice_date)}</TableCell><TableCell className="px-3 py-3 text-sm">{invoice.branch?.name || `#${invoice.branch_id}`}</TableCell><TableCell className="px-3 py-3 text-sm">{invoice.currency_code}</TableCell><TableCell className="px-3 py-3 text-right text-sm tabular-nums">{amount(invoice.total_amount)}</TableCell><TableCell className="px-3 py-3 text-right text-sm tabular-nums">{amount(invoice.paid_amount)}</TableCell><TableCell className="px-3 py-3 text-right text-sm font-semibold tabular-nums">{amount(invoice.outstanding_amount)}</TableCell></TableRow>)}</TableBody></Table></div> : <p className="rounded-xl border border-dashed border-gray-200 py-8 text-center text-sm text-gray-500 dark:border-gray-800">No outstanding invoices.</p>)}
              </section>
              {!!postedSettlements.length && <section>
                <div className="mb-3 flex items-center gap-2"><h3 className="text-sm font-semibold text-gray-800 dark:text-gray-200">Settlements from this session</h3><span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-500 dark:bg-gray-800">{postedSettlements.length}</span></div>
                <div className="space-y-3">{postedSettlements.map((settlement) => <div key={settlement.id} className="rounded-xl border border-gray-200 p-4 dark:border-gray-800"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-semibold">Settlement #{settlement.id} · {settlement.currency_code} {amount(settlement.amount)}</p><p className="mt-1 text-xs text-gray-500">{formatReadableDate(settlement.business_date)} · {settlement.allocations.length} allocation(s) · {settlement.state}</p></div>{canReverse && settlement.state === "confirmed" && <Button type="button" size="sm" variant="outline" disabled={reversing} onClick={() => setReverseDraft({ id: settlement.id, reason: "" })}>Reverse</Button>}</div>{settlement.state === "reversed" && settlement.reversal_reason && <p className="mt-2 text-xs text-gray-500">Reversal reason: {settlement.reversal_reason}</p>}{canReverse && reverseDraft?.id === settlement.id && <div className="mt-3 space-y-2"><label className="block text-xs font-medium text-gray-600 dark:text-gray-300">Reversal reason<textarea className={`${input} mt-1 min-h-20 py-2`} value={reverseDraft.reason} onChange={(event) => setReverseDraft({ ...reverseDraft, reason: event.target.value })}/></label><div className="flex justify-end gap-2"><Button type="button" size="sm" variant="outline" disabled={reversing} onClick={() => setReverseDraft(null)}>Keep settlement</Button><Button type="button" size="sm" disabled={reversing || reverseDraft.reason.trim().length < 3} onClick={() => void submitReversal()}>{reversing ? "Reversing…" : "Confirm reversal"}</Button></div></div>}</div>)}</div>
              </section>}
              {!paymentMode && <section>
                <div className="mb-3 flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                    Ledger entries
                  </h3>
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-500 dark:bg-gray-800">
                    {entries.length}
                  </span>
                </div>
                {entries.length ? (
                  <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-800">
                    <Table>
                      <TableHeader className="bg-gray-50 dark:bg-gray-800/50">
                        <TableRow>
                          {["Date", "Type", "Reference", "Amount"].map((label) => (
                            <TableCell
                              key={label}
                              isHeader
                              className={`px-4 py-3 text-xs font-medium text-gray-500 ${label === "Amount" ? "text-right" : "text-start"}`}
                            >
                              {label}
                            </TableCell>
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody className="divide-y divide-gray-100 dark:divide-gray-800">
                        {entries.map((entry) => (
                          <TableRow key={entry.id}>
                            <TableCell className="whitespace-nowrap px-4 py-3 text-sm text-gray-500">
                              {formatReadableDate(entry.business_date)}
                            </TableCell>
                            <TableCell className="px-4 py-3">
                              <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs capitalize ${Number(entry.amount) > 0 ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400" : Number(entry.amount) < 0 ? "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400" : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300"}`}>
                                {entry.entry_type.replace(/_/g, " ")}
                              </span>
                            </TableCell>
                            <TableCell className="min-w-[160px] break-words px-4 py-3 text-sm text-gray-700 dark:text-gray-300">
                              {entry.reference || "—"}
                            </TableCell>
                            <TableCell className="whitespace-nowrap px-4 py-3 text-right text-sm font-medium tabular-nums">
                              <span className={`inline-flex min-w-[112px] justify-end rounded-full px-2.5 py-1 ${Number(entry.amount) > 0 ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400" : Number(entry.amount) < 0 ? "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400" : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300"}`}>
                                {Number(entry.amount) > 0 ? "+" : ""}{amount(entry.amount)}
                              </span>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-gray-200 py-10 text-center dark:border-gray-800">
                    <FileText size={26} className="mx-auto mb-3 text-gray-400" />
                    <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
                      No receivable entries yet
                    </p>
                    <p className="mt-1 text-xs text-gray-500">
                      Opening balances, sales, payments and adjustments will appear here.
                    </p>
                  </div>
                )}
              </section>}
            </>
          ) : null}
        </div>
        <div className={`mt-6 flex items-center gap-3 border-t border-gray-100 pt-5 dark:border-gray-800 ${paymentMode ? "justify-end" : "justify-between"}`}>
          {paymentMode ? (
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="outline" onClick={onClose} disabled={settling}>Close</Button>
              <Button type="submit" form="customer-ar-payment-form" size="sm" disabled={settling || !activeCustomer || !matchingCashbooks.length || !categories.length}>
                {settling ? "Posting…" : "Post payment"}
              </Button>
            </div>
          ) : (
            <>
              <Button type="button" size="sm" variant="outline" onClick={onClose}>Close</Button>
              {canAdjust && <Button type="button" size="sm" onClick={onAdjust}>Adjust AR <ChevronRight size={15} /></Button>}
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
