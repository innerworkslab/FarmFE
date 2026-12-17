"use client";

import React, { useState } from "react";
import {
  useGetCustomersQuery,
  Customer,
} from "@/redux/features/setup/CustomerApiSlice";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import TableActionButton from "@/components/ui/table/TableActionButton";
import Input from "@/components/form/input/InputField";
import Loading from "@/components/common/Loading";
import LedgerAdjustmentModal from "@/components/financial/LedgerAdjustmentModal";
import CustomerReceivablesModal from "@/components/financial/CustomerReceivablesModal";
import { Plus, ShoppingCart, SlidersHorizontal, BookOpen, ReceiptText } from "lucide-react";
import { useCheckPermission } from "@/hooks/useCheckPermissions";

export default function CustomerARPage() {
  const canView = useCheckPermission("financial.receivables.view");
  const canSettle = useCheckPermission("financial.receivables.settle");
  const canAdjust = useCheckPermission("financial.receivables.adjust");
  const [receivablesCustomer, setReceivablesCustomer] = useState<Customer | null>(null);
  const [openForPayment, setOpenForPayment] = useState(false);
  const [adjustmentCustomer, setAdjustmentCustomer] = useState<Customer | null>(null);
  const [search, setSearch] = useState("");
  const { data, isLoading } = useGetCustomersQuery({ search: search || undefined }, { skip: !canView });
  const { data: allCustomersData } = useGetCustomersQuery({ per_page: 100 }, { skip: !canSettle });
  const customers = data?.data || [];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShoppingCart className="text-[#15803d] dark:text-emerald-400" size={26} />
            <h1 className="text-2xl font-extrabold text-[#1E293B] dark:text-white tracking-tight">
              Customer AR
            </h1>
          </div>
          <p className="text-sm text-[#64748B] dark:text-gray-400 mt-1">
            Manage customer accounts and accounts receivable.
          </p>
        </div>

        {canSettle && <button
          onClick={() => setOpenForPayment(true)}
          className="inline-flex items-center gap-2 bg-[#15803d] hover:bg-[#14532d] text-white font-medium text-sm px-4 py-2.5 rounded-lg shadow-sm transition-all"
        >
          <Plus size={18} />
          Add Payment
        </button>}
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
        {isLoading ? (
          <div className="flex items-center justify-center h-64">
            <Loading />
          </div>
        ) : customers.length === 0 ? (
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
                {customers.map((item, index) => (
                  <TableRow key={item.id}>
                    <TableCell className="px-5 py-3.5 text-gray-500 text-sm">{index + 1}</TableCell>
                    <TableCell className="px-5 py-3.5 font-semibold text-gray-900 dark:text-white text-sm">{item.code}</TableCell>
                    <TableCell className="px-5 py-3.5 text-gray-900 dark:text-white text-sm">{item.name}</TableCell>
                    <TableCell className="px-5 py-3.5 text-right tabular-nums text-gray-600 dark:text-gray-300 text-sm">{Number(item.total_credit || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                    <TableCell className="px-5 py-3.5 text-right tabular-nums text-gray-600 dark:text-gray-300 text-sm">{Number(item.available_credit || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                    <TableCell className="px-5 py-3.5 text-right tabular-nums text-gray-600 dark:text-gray-300 text-sm">{(Number(item.total_credit || 0) - Number(item.available_credit || 0)).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                    <TableCell className="px-5 py-3.5 text-sm"><div className="flex flex-wrap items-center gap-1.5 min-w-[260px]">
                      {canView && <TableActionButton label="History" tone="green" title="View receivable history and invoices" onClick={() => setReceivablesCustomer(item)} icon={<BookOpen size={14} />} />}
                      {canSettle && <TableActionButton label="Payment" tone="blue" title="Record a customer payment" onClick={() => { setOpenForPayment(true); setReceivablesCustomer(item); }} icon={<ReceiptText size={14} />} />}
                      {canAdjust && <TableActionButton label="Adjust AR" tone="amber" title="Post a receivable balance adjustment" onClick={() => setAdjustmentCustomer(item)} icon={<SlidersHorizontal size={14} />} />}
                    </div></TableCell>
                  </TableRow>
                ))}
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
