"use client";

import React, { useState } from "react";
import {
  useGetCustomersQuery,
  useGetCustomerReceivableAccountsQuery,
  Customer,
} from "@/redux/features/setup/CustomerApiSlice";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import TableActionButton from "@/components/ui/table/TableActionButton";
import Input from "@/components/form/input/InputField";
import Loading from "@/components/common/Loading";
import LedgerAdjustmentModal from "@/components/financial/LedgerAdjustmentModal";
import CustomerReceivablesModal from "@/components/financial/CustomerReceivablesModal";
import { Plus, SlidersHorizontal, BookOpen, ReceiptText } from "lucide-react";
import { useCheckPermission } from "@/hooks/useCheckPermissions";
import Button from "@/components/ui/button/Button";

export default function CustomerARPage() {
  const canView = useCheckPermission("financial.receivables.view");
  const canSettle = useCheckPermission("financial.receivables.settle");
  const canAdjust = useCheckPermission("financial.receivables.adjust");
  const [receivablesCustomer, setReceivablesCustomer] = useState<Customer | null>(null);
  const [openForPayment, setOpenForPayment] = useState(false);
  const [adjustmentCustomer, setAdjustmentCustomer] = useState<Customer | null>(null);
  const [search, setSearch] = useState("");
  const { data, isLoading } = useGetCustomersQuery(
    { search: search || undefined, per_page: 100 },
    { skip: !canView, refetchOnMountOrArgChange: true }
  );
  const { data: receivableAccountsData, isLoading: receivablesLoading } = useGetCustomerReceivableAccountsQuery(
    { search: search || undefined, per_page: 100 },
    { skip: !canView, refetchOnMountOrArgChange: true }
  );
  const { data: allCustomersData } = useGetCustomersQuery(
    { per_page: 100 },
    { skip: !canSettle, refetchOnMountOrArgChange: true }
  );
  const customers = data?.data || [];
  const receivableAccounts = receivableAccountsData?.data || [];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <BookOpen className="text-[#15803d] dark:text-emerald-400" size={26} />
            <h1 className="text-2xl font-extrabold text-[#1E293B] dark:text-white tracking-tight">
              Customer AR
            </h1>
          </div>
          <p className="text-sm text-[#64748B] dark:text-gray-400 mt-1">
            Manage customer accounts and accounts receivable.
          </p>
        </div>

        {canSettle && <Button onClick={() => { setReceivablesCustomer(null); setOpenForPayment(true); }}><Plus size={16} /> Add payment</Button>}
      </div>

      {/* Filter */}
      <div className="w-full sm:w-80">
        <Input
          type="text"
          placeholder="Search customers..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-white/[0.05] dark:bg-white/[0.03]">
        <div className="flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-5 py-3 dark:border-gray-800">
          <h2 className="font-semibold text-gray-900 dark:text-white">Customer AR balances</h2>
        </div>
        {isLoading || receivablesLoading ? (
          <div className="flex items-center justify-center h-64">
            <Loading />
          </div>
        ) : receivableAccounts.length === 0 ? (
          <div className="flex items-center justify-center h-64 text-gray-500">
            No customers found.
          </div>
        ) : (
          <div className="max-w-full overflow-x-auto">
            <Table>
              <TableHeader className="border-b border-gray-100 dark:border-white/[0.05]">
                <TableRow>
                  <TableCell isHeader className="px-5 py-3 text-start text-gray-500 font-medium text-xs">No.</TableCell>
                  <TableCell isHeader className="px-5 py-3 text-start text-gray-500 font-medium text-xs">Code</TableCell>
                  <TableCell isHeader className="px-5 py-3 text-start text-gray-500 font-medium text-xs">Name</TableCell>
                  <TableCell isHeader className="px-5 py-3 text-right text-gray-500 font-medium text-xs">Total Invoiced (Debit)</TableCell>
                  <TableCell isHeader className="px-5 py-3 text-right text-gray-500 font-medium text-xs">Total Paid (Credit)</TableCell>
                  <TableCell isHeader className="px-5 py-3 text-right text-gray-500 font-medium text-xs">AR Balance</TableCell>
                  <TableCell isHeader className="px-5 py-3 text-start text-gray-500 font-medium text-xs">Actions</TableCell>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-gray-100 dark:divide-white/[0.05]">
                {receivableAccounts.map((account, index) => {
                  const customer = customers.find((item) => item.id === account.id);
                  return (
                  <TableRow key={account.id}>
                    <TableCell className="px-5 py-3.5 text-gray-500 text-sm">{index + 1}</TableCell>
                    <TableCell className="px-5 py-3.5 font-semibold text-gray-900 dark:text-white text-sm">{account.code}</TableCell>
                    <TableCell className="px-5 py-3.5 text-gray-900 dark:text-white text-sm">{account.name}</TableCell>
                    <TableCell className="px-5 py-3.5 text-right tabular-nums text-gray-600 dark:text-gray-300 text-sm">{Number(account.total_invoiced || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                    <TableCell className="px-5 py-3.5 text-right tabular-nums text-gray-600 dark:text-gray-300 text-sm">{Number(account.total_paid || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                    <TableCell className="px-5 py-3.5 text-right tabular-nums text-gray-600 dark:text-gray-300 text-sm">{Number(account.balance || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                    <TableCell className="px-5 py-3.5 text-sm"><div className="flex flex-wrap items-center gap-1.5 min-w-[260px]">
                      {customer && canView && <TableActionButton label="History" tone="green" title="View receivable history and invoices" onClick={() => setReceivablesCustomer(customer)} icon={<BookOpen size={14} />} />}
                      {customer && canSettle && <TableActionButton label="Payment" tone="blue" title="Record a customer payment" onClick={() => { setOpenForPayment(true); setReceivablesCustomer(customer); }} icon={<ReceiptText size={14} />} />}
                      {customer && canAdjust && <TableActionButton label="Adjust AR" tone="amber" title="Post a receivable balance adjustment" onClick={() => setAdjustmentCustomer(customer)} icon={<SlidersHorizontal size={14} />} />}
                    </div></TableCell>
                  </TableRow>
                );})}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {(receivablesCustomer || openForPayment) && (
        <CustomerReceivablesModal
          customer={receivablesCustomer || undefined}
          customers={allCustomersData?.data || customers}
          startWithPayment={openForPayment}
          canAdjust={canAdjust}
          onClose={() => { setReceivablesCustomer(null); setOpenForPayment(false); }}
          onAdjust={() => {
            setAdjustmentCustomer(receivablesCustomer);
            setReceivablesCustomer(null);
          }}
        />
      )}
      {/* Create / Edit Modal */}
      {adjustmentCustomer && (
        <LedgerAdjustmentModal kind="customer" party={adjustmentCustomer} onClose={() => setAdjustmentCustomer(null)} />
      )}


    </div>
  );
}
