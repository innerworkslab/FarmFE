"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import Button from "@/components/ui/button/Button";
import SearchableSelect from "@/components/form/SearchableSelect";
import DatePicker from "@/components/form/date-picker";
import { useCheckPermission } from "@/hooks/useCheckPermissions";
import { Supplier, SupplierAccountSettlement, useGetSuppliersQuery, useGetSupplierPayablesQuery, useReverseSupplierPayableSettlementMutation, useSettleSupplierPayableMutation } from "@/redux/features/setup/SupplierApiSlice";
import { useGetCashbooksQuery } from "@/redux/features/financial/CashbookApiSlice";

const input = "h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm outline-none focus:border-green-600 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100";
const today = () => new Date().toLocaleDateString("en-CA");
const money = (value: string | number) => Number(value || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function SupplierPaymentModal({ supplier, onClose, onComplete }: { supplier?: Supplier; onClose: () => void; onComplete?: () => void }) {
  const canReverse = useCheckPermission("financial.payables.reverse");
  const [selectedSupplierId, setSelectedSupplierId] = useState(supplier ? String(supplier.id) : "");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [settlementDate, setSettlementDate] = useState(today);
  const [remark, setRemark] = useState("");
  const [cashbookId, setCashbookId] = useState("");
  const [postedSettlements, setPostedSettlements] = useState<SupplierAccountSettlement[]>([]);
  const [reverseDraft, setReverseDraft] = useState<{ id: number; reason: string } | null>(null);
  const [settling, setSettling] = useState(false);
  const [reversing, setReversing] = useState(false);
  const didPrefillAmount = useRef(false);
  const { currentData: suppliersResponse } = useGetSuppliersQuery({ per_page: 100 }, { skip: !!supplier });
  const selectedSupplier = (suppliersResponse?.data || []).find((item) => String(item.id) === selectedSupplierId);
  const activeSupplier = supplier || selectedSupplier;
  const { currentData: payableData, isFetching: payablesFetching } = useGetSupplierPayablesQuery(activeSupplier?.id ?? 0, { skip: !activeSupplier, refetchOnMountOrArgChange: true });
  const { data: cashbookData } = useGetCashbooksQuery({ per_page: 100, status: "active" });
  const [settle] = useSettleSupplierPayableMutation();
  const [reverse] = useReverseSupplierPayableSettlementMutation();
  const mmkOutstanding = (payableData?.data.balances || []).filter((balance) => balance.currency_code === "MMK").reduce((total, balance) => total + Number(balance.outstanding_amount || 0), 0);
  const cashbooks = (cashbookData?.data || []).filter((book) => book.status === "active" && book.currency_code === "MMK");

  useEffect(() => {
    if (activeSupplier && payableData && !didPrefillAmount.current) {
      setPaymentAmount(Math.max(mmkOutstanding, 0).toFixed(2));
      didPrefillAmount.current = true;
    }
  }, [activeSupplier, payableData, mmkOutstanding]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeSupplier) return toast.error("Select a supplier.");
    const amount = Number(paymentAmount);
    if (!settlementDate || !cashbookId || !Number.isFinite(amount) || amount <= 0) return toast.error("Choose a settlement date, enter a positive amount, and select an MMK cashbook.");
    setSettling(true);
    try {
      const response = await settle({ id: activeSupplier.id, body: { cashbook_id: Number(cashbookId), amount, settlement_date: settlementDate, remark: remark.trim() || undefined, idempotency_key: crypto.randomUUID() } }).unwrap();
      setPostedSettlements((current) => [response.data, ...current.filter((item) => item.id !== response.data.id)]);
      toast.success("Supplier payment recorded and allocated to payable balances.");
      setPaymentAmount("");
      didPrefillAmount.current = true;
      onComplete?.();
      onClose();
    } catch (error) {
      const failure = error as { data?: { message?: string; errors?: Record<string, string[]> } };
      toast.error(failure.data?.message || Object.values(failure.data?.errors || {}).flat()[0] || "Unable to record supplier payment.");
    } finally {
      setSettling(false);
    }
  };

  const submitReversal = async () => {
    if (!activeSupplier || !reverseDraft?.reason.trim()) return toast.error("Enter a reason for reversing this settlement.");
    setReversing(true);
    try {
      const response = await reverse({ id: activeSupplier.id, settlementId: reverseDraft.id, reason: reverseDraft.reason.trim() }).unwrap();
      setPostedSettlements((current) => current.map((item) => item.id === reverseDraft.id ? response.data : item));
      setReverseDraft(null);
      toast.success("Supplier settlement reversed.");
      onComplete?.();
      onClose();
    } catch (error) {
      const failure = error as { data?: { message?: string; errors?: Record<string, string[]> } };
      toast.error(failure.data?.message || Object.values(failure.data?.errors || {}).flat()[0] || "Unable to reverse supplier settlement.");
    } finally {
      setReversing(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} className="m-4 max-w-2xl">
      <div className="p-6 sm:p-8">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Supplier payment</h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{activeSupplier ? `${activeSupplier.name} · ${activeSupplier.code}` : "Apply a payment to a supplier’s outstanding MMK payables."}</p>
        <form id="supplier-payment-form" onSubmit={submit} className="mt-5 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1 text-xs font-medium text-gray-600 dark:text-gray-300"><span>Settlement date</span><DatePicker id="supplier-ap-settlement-date" value={settlementDate} onChange={(_, value) => setSettlementDate(value)} static={false} required/></label>
            {!supplier && <label className="block space-y-1 text-xs font-medium text-gray-600 dark:text-gray-300"><span>Supplier</span><SearchableSelect value={selectedSupplierId} onChange={(value) => { setSelectedSupplierId(value); setPaymentAmount(""); didPrefillAmount.current = false; setPostedSettlements([]); }} portalMenu options={(suppliersResponse?.data || []).filter((item) => item.status === "active").map((item) => ({ value: String(item.id), label: `${item.name} · ${item.code}` }))} placeholder="Select supplier" searchPlaceholder="Search suppliers"/></label>}
            <label className="block space-y-1 text-xs font-medium text-gray-600 dark:text-gray-300"><span>Amount (MMK)</span><input className={input} type="number" min="0.01" step="0.01" value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)}/></label>
            <label className="block space-y-1 text-xs font-medium text-gray-600 dark:text-gray-300"><span>Cashbook (MMK)</span><SearchableSelect value={cashbookId} onChange={setCashbookId} portalMenu options={cashbooks.map((book) => ({ value: String(book.id), label: `${book.name} · ${book.branch?.name || `Branch #${book.branch_id}`}` }))} placeholder="Select cashbook" searchPlaceholder="Search cashbooks"/></label>
            <label className="block space-y-1 text-xs font-medium text-gray-600 dark:text-gray-300 sm:col-span-2"><span>Remark (optional)</span><textarea className={`${input} h-20 py-2`} maxLength={1000} value={remark} onChange={(event) => setRemark(event.target.value)}/></label>
          </div>
          {activeSupplier && <p className="text-xs text-gray-500">Outstanding payable in MMK: {payablesFetching ? "Loading…" : money(mmkOutstanding)}</p>}
          {!cashbooks.length && <p className="text-xs text-red-600">No active MMK cashbooks are available.</p>}
          <div className="flex justify-end gap-2 border-t border-gray-100 pt-4 dark:border-gray-800"><Button type="button" size="sm" variant="outline" onClick={onClose} disabled={settling}>Close</Button><Button type="submit" form="supplier-payment-form" size="sm" disabled={settling || !activeSupplier || !cashbooks.length}>{settling ? "Posting…" : "Post payment"}</Button></div>
        </form>
        {!!postedSettlements.length && <section className="mt-5 space-y-3"><h3 className="text-sm font-semibold text-gray-800 dark:text-gray-200">Settlements from this session</h3>{postedSettlements.map((item) => <div key={item.id} className="rounded-xl border border-gray-200 p-4 dark:border-gray-800"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-semibold">Settlement #{item.id} · {item.currency_code} {money(item.amount)}</p><p className="mt-1 text-xs text-gray-500">{item.allocations.length} allocation(s) · {item.state}</p></div>{canReverse && item.state === "confirmed" && <Button type="button" size="sm" variant="outline" disabled={reversing} onClick={() => setReverseDraft({ id: item.id, reason: "" })}>Reverse</Button>}</div>{item.state === "reversed" && item.reversal_reason && <p className="mt-2 text-xs text-gray-500">Reversal reason: {item.reversal_reason}</p>}{canReverse && reverseDraft?.id === item.id && <div className="mt-3 space-y-2"><label className="block text-xs font-medium text-gray-600 dark:text-gray-300">Reversal reason<textarea className={`${input} mt-1 min-h-20 py-2`} value={reverseDraft.reason} onChange={(event) => setReverseDraft({ ...reverseDraft, reason: event.target.value })}/></label><div className="flex justify-end gap-2"><Button type="button" size="sm" variant="outline" disabled={reversing} onClick={() => setReverseDraft(null)}>Cancel</Button><Button type="button" size="sm" disabled={reversing || reverseDraft.reason.trim().length < 3} onClick={() => void submitReversal()}>{reversing ? "Reversing…" : "Confirm reversal"}</Button></div></div>}</div>)}</section>}
      </div>
    </Modal>
  );
}
