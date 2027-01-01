"use client";

import { useEffect, useMemo, useState } from "react";
import SearchableSelect from "@/components/form/SearchableSelect";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, Eye, Pencil, Plus, XCircle } from "lucide-react";
import Button from "@/components/ui/button/Button";
import DatePicker from "@/components/form/date-picker";
import Loading from "@/components/common/Loading";
import { Modal } from "@/components/ui/modal";
import FarmStatusBadge from "@/components/farms/FarmStatusBadge";
import TableActionButton from "@/components/ui/table/TableActionButton";
import { useGetFarmInformationListQuery } from "@/redux/features/setup/FarmInformationApiSlice";
import { useGetSetupAdminsQuery } from "@/redux/features/setup/AdminSetupApiSlice";
import { useGetFarmAnimalsQuery } from "@/redux/features/farms/FarmAnimalViewApiSlice";
import { useGetInventoryBalancesQuery, useGetInventoryItemsQuery } from "@/redux/features/inventory/InventoryFoundationApiSlice";
import {
  FarmOperation, FarmOperationPayload, OperationType,
  useGetFarmOperationsQuery, useLazyGetFarmOperationQuery,
  useCreateFarmOperationMutation, useUpdateFarmOperationMutation,
  useSubmitFarmOperationMutation, useConfirmFarmOperationMutation,
  useRejectFarmOperationMutation, useReverseFarmOperationMutation,
  useCompleteFarmFollowUpMutation,
} from "@/redux/features/farms/FarmManagementApiSlice";

const today = () => new Date().toLocaleDateString("en-CA");
const input = "h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-none focus:border-green-600 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100";
const label = "mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300";
type Form = {
  type: OperationType; farmId: string; animalId: string; quantity: string; date: string; time: string;
  reason: string; healthStatus: string; severity: string; symptoms: string; action: string;
  isolation: boolean; veterinarian: boolean; veterinarianId: string; veterinarianNotes: string; followUp: string; weight: string; weightUom: string;
  medicineBalanceId: string; dosage: string; medicineQuantity: string; route: string; withdrawal: string;
  disposalMethod: string; disposalLocation: string; cause: string;
};
const blank = (): Form => ({
  type: "health", farmId: "", animalId: "", quantity: "1", date: today(), time: "09:00",
  reason: "", healthStatus: "under_observation", severity: "mild", symptoms: "", action: "",
  isolation: false, veterinarian: false, veterinarianId: "", veterinarianNotes: "", followUp: "", weight: "", weightUom: "kg",
  medicineBalanceId: "", dosage: "", medicineQuantity: "", route: "oral", withdrawal: "0",
  disposalMethod: "", disposalLocation: "", cause: "",
});
const show = (value: unknown): string => {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};
const formatActivityDate = (value: string) => {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return year && month && day
    ? new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric" }).format(new Date(year, month - 1, day))
    : value;
};
const detailLabel = (key: string) => key.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const errorText = (error: unknown) => {
  const e = error as { data?: { message?: string; errors?: Record<string, string[]> } };
  return (e.data?.errors && Object.values(e.data.errors).flat()[0]) || e.data?.message || "Request failed";
};

export default function FarmOperationsPage() {
  const [farmId, setFarmId] = useState("");
  const [animalFilter, setAnimalFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [form, setForm] = useState<Form>(blank);
  const [editing, setEditing] = useState<FarmOperation | null>(null);
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<FarmOperation | null>(null);
  const [actionDialog, setActionDialog] = useState<{ action: "reject" | "reverse" | "followup"; item: FarmOperation } | null>(null);
  const [actionText, setActionText] = useState("");
  const [busy, setBusy] = useState(false);
  const { data: farmsResponse } = useGetFarmInformationListQuery({ per_page: 100 });
  const farms = farmsResponse?.data || [];
  const { data: adminsResponse } = useGetSetupAdminsQuery();
  const { data: response, isLoading, isError } = useGetFarmOperationsQuery({ farm_information_id: farmId, animal_balance_id: animalFilter, type: typeFilter, per_page: 100 }, { refetchOnMountOrArgChange: true });
  const { data: filterAnimals } = useGetFarmAnimalsQuery({ farmId: Number(farmId), per_page: 100 }, { skip: !farmId, refetchOnMountOrArgChange: true });
  const { data: animalsResponse } = useGetFarmAnimalsQuery({ farmId: Number(form.farmId), per_page: 100 }, { skip: !form.farmId });
  const { data: medicineItemsResponse } = useGetInventoryItemsQuery({ category: "medicine", status: "active", per_page: 100 }, { skip: form.type !== "medication" });
  const { data: medicineResponse } = useGetInventoryBalancesQuery({ category: "medicine", farm_information_id: form.farmId, per_page: 100 }, { skip: !form.farmId || form.type !== "medication", refetchOnMountOrArgChange: true });
  const [getDetail] = useLazyGetFarmOperationQuery();
  const [create] = useCreateFarmOperationMutation();
  const [update] = useUpdateFarmOperationMutation();
  const [submit] = useSubmitFarmOperationMutation();
  const [confirm] = useConfirmFarmOperationMutation();
  const [reject] = useRejectFarmOperationMutation();
  const [reverse] = useReverseFarmOperationMutation();
  const [complete] = useCompleteFarmFollowUpMutation();
  const operations = response?.data || [];
  const operationFarm = farms.find((farm) => String(farm.id) === form.farmId);
  const eligibleMedicineBalances = useMemo(
    () => (medicineResponse?.data || []).filter((balance) => Number(balance.branch_id) === Number(operationFarm?.branch_id)),
    [medicineResponse?.data, operationFarm?.branch_id],
  );
  const selectedBalance = eligibleMedicineBalances.find((item) => String(item.id) === form.medicineBalanceId);
  const branchVeterinarians = (adminsResponse?.data || []).filter((admin) =>
    admin.account_status === "active" && (admin.branch_ids || admin.branches?.map((branch) => branch.id) || []).includes(Number(operationFarm?.branch_id))
  );
  useEffect(() => {
    if (!editing || editing.type !== "medication" || form.medicineBalanceId || !eligibleMedicineBalances.length) return;
    const line = (editing.payload.lines as Record<string, unknown>[] | undefined)?.[0];
    const match = eligibleMedicineBalances.find((balance) => Number(balance.item_id) === Number(line?.medicine_item_id) && Number(balance.inventory_id) === Number(line?.inventory_id) && Number(balance.stock_lot_id || 0) === Number(line?.stock_lot_id || 0));
    if (match) setForm((old) => ({ ...old, medicineBalanceId: String(match.id) }));
  }, [editing, form.medicineBalanceId, eligibleMedicineBalances]);
  const field = (key: keyof Form, value: string | boolean) => setForm((old) => ({ ...old, [key]: value }));

  const payload = (): FarmOperationPayload => {
    const common = {
      type: form.type, branch_id: Number(farms.find((farm) => String(farm.id) === form.farmId)?.branch_id),
      farm_information_id: Number(form.farmId), activity_date: form.date, activity_time: form.time,
      idempotency_key: editing?.idempotency_key || crypto.randomUUID(),
      targets: [{ animal_balance_id: Number(form.animalId), quantity: Number(form.quantity) }],
    };
    const data: Record<string, unknown> = { reason: form.reason };
    if (form.type === "health") Object.assign(data, { health_status: form.healthStatus, severity: form.severity, symptoms: form.symptoms, action_taken: form.action, isolation_required: form.isolation, veterinarian_required: form.veterinarian, ...(form.veterinarianId ? { veterinarian_id: Number(form.veterinarianId) } : {}), ...(form.veterinarianNotes ? { veterinarian_notes: form.veterinarianNotes } : {}), ...(form.followUp ? { follow_up_date: form.followUp } : {}) });
    if (form.type === "weight") Object.assign(data, { weight: Number(form.weight), weight_uom: form.weightUom });
    if (form.type === "mortality") Object.assign(data, { disposal_method: form.disposalMethod, disposal_location: form.disposalLocation, suspected_cause: form.cause });
    if (form.type === "medication") Object.assign(data, { administration_route: form.route, withdrawal_days: Number(form.withdrawal), ...(form.followUp ? { follow_up_date: form.followUp } : {}), lines: [{ medicine_item_id: Number(selectedBalance?.item_id), inventory_id: Number(selectedBalance?.inventory_id), stock_lot_id: selectedBalance?.stock_lot_id ? Number(selectedBalance.stock_lot_id) : null, ...(selectedBalance?.location ? { source_location: String(selectedBalance.location) } : {}), stock_uom_id: Number(selectedBalance?.stock_uom_id), dosage: Number(form.dosage), dosage_uom_id: Number(selectedBalance?.stock_uom_id), quantity: Number(form.medicineQuantity) }] });
    return { ...common, payload: data };
  };
  const save = async () => {
    if (!form.farmId || !form.animalId || !form.date || !form.reason || Number(form.quantity) <= 0) return toast.error("Farm, animal, date, quantity and reason are required.");
    if (form.type === "medication" && (!selectedBalance || !form.dosage || !form.medicineQuantity)) return toast.error("Select medicine stock and enter dosage and quantity.");
    if (form.type === "health" && form.veterinarian && !form.veterinarianId) return toast.error("Select an active veterinarian assigned to this farm’s branch.");
    if (form.type === "weight" && !form.weight) return toast.error("Enter the measured weight.");
    if (form.type === "mortality" && !form.disposalMethod) return toast.error("Enter the disposal method.");
    setBusy(true);
    try {
      if (editing) await update({ id: editing.id, body: payload() }).unwrap();
      else await create(payload()).unwrap();
      toast.success(editing ? "Draft updated" : "Draft created"); setOpen(false); setEditing(null);
    } catch (error) { toast.error(errorText(error)); } finally { setBusy(false); }
  };
  const run = async (action: "submit" | "confirm" | "reject" | "reverse" | "followup", item: FarmOperation, text?: string) => {
    const reason = action === "reject" || action === "reverse" ? text?.trim() : undefined;
    const notes = action === "followup" ? text?.trim() : undefined;
    if ((action === "reject" || action === "reverse") && !reason?.trim()) return;
    if (action === "followup" && !notes?.trim()) return;
    setBusy(true);
    try {
      let result;
      if (action === "submit") result = await submit(item.id).unwrap();
      else if (action === "confirm") {
        if (item.workflow_state === "draft" || item.workflow_state === "rejected") await submit(item.id).unwrap();
        result = await confirm(item.id).unwrap();
      } else if (action === "reject") result = await reject({ id: item.id, reason: reason!.trim() }).unwrap();
      else if (action === "reverse") result = await reverse({ id: item.id, reason: reason!.trim() }).unwrap();
      else result = await complete({ id: item.id, notes: notes!.trim() }).unwrap();
      if (action === "confirm") setDetail(null);
      else setDetail(action === "reverse" ? (await getDetail(item.id).unwrap()).data : result.data);
      setActionDialog(null);
      setActionText("");
      toast.success(`${action} completed`);
    } catch (error) { toast.error(errorText(error)); } finally { setBusy(false); }
  };
  const inspect = async (item: FarmOperation) => {
    try { setDetail((await getDetail(item.id).unwrap()).data); } catch (error) { toast.error(errorText(error)); }
  };
  const openAction = (action: "reject" | "reverse" | "followup", item: FarmOperation) => {
    setActionText("");
    setActionDialog({ action, item });
  };
  const edit = (item: FarmOperation) => {
    const p = item.payload || {}; const target = item.targets?.[0];
    setForm({ ...blank(), type: item.type === "correction" ? "health" : item.type, farmId: String(item.farm_information_id), animalId: String(target?.animal_balance_id || ""), quantity: String(target?.quantity || 1), date: item.activity_date, time: item.activity_time || "09:00", reason: String(p.reason || ""), healthStatus: String(p.health_status || "under_observation"), severity: String(p.severity || "mild"), symptoms: String(p.symptoms || ""), action: String(p.action_taken || ""), isolation: Boolean(p.isolation_required), veterinarian: Boolean(p.veterinarian_required), veterinarianId: String(p.veterinarian_id || ""), veterinarianNotes: String(p.veterinarian_notes || ""), followUp: String(p.follow_up_date || ""), weight: String(p.weight || ""), weightUom: String(p.weight_uom || "kg"), medicineBalanceId: "", dosage: String((p.lines as Record<string, unknown>[] | undefined)?.[0]?.dosage || ""), medicineQuantity: String((p.lines as Record<string, unknown>[] | undefined)?.[0]?.quantity || ""), route: String(p.administration_route || "oral"), withdrawal: String(p.withdrawal_days ?? 0), disposalMethod: String(p.disposal_method || ""), disposalLocation: String(p.disposal_location || ""), cause: String(p.suspected_cause || "") });
    setDetail(null); setEditing(item); setOpen(true);
  };
  const renderActions = (item: FarmOperation) => <div className="flex flex-wrap gap-2">
    {(item.workflow_state === "draft" || item.workflow_state === "rejected") && <><Button size="sm" variant="outline" disabled={busy} onClick={() => edit(item)}>Edit</Button><Button size="sm" disabled={busy} onClick={() => void run("confirm", item)}>Confirm</Button></>}
    {item.workflow_state === "submitted" && <><Button size="sm" disabled={busy} onClick={() => void run("confirm", item)}>Confirm</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => openAction("reject", item)}>Reject</Button></>}
    {item.workflow_state === "confirmed" && item.type !== "correction" && <><Button size="sm" variant="outline" disabled={busy} onClick={() => openAction("reverse", item)}>Reverse</Button>{["health", "medication"].includes(item.type) && Boolean(item.payload?.follow_up_date) && !item.payload?.follow_up_completed_at && <Button size="sm" variant="outline" disabled={busy} onClick={() => openAction("followup", item)}>Complete follow-up</Button>}</>}
  </div>;

  return <div className="mx-auto max-w-7xl space-y-6 text-gray-800 dark:text-gray-100">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><Link href="/farms" className="inline-flex items-center gap-1 text-sm text-green-700 dark:text-green-400"><ArrowLeft size={15}/> Farms</Link><h1 className="mt-2 text-2xl font-bold">Animal records</h1><p className="text-sm text-gray-500">Track animal health, weight, medication and mortality</p></div><Button onClick={() => { setForm({ ...blank(), farmId }); setEditing(null); setOpen(true); }}><Plus size={16}/> New record</Button></div>
    <div className="grid gap-3 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03] sm:grid-cols-3"><Field title="Farm"><SearchableSelect value={farmId} onChange={(value) => { setFarmId(value); setAnimalFilter(""); }} options={farms.map((farm) => ({ value: String(farm.id), label: farm.name }))} placeholder="All farms" allowEmpty emptyLabel="All farms" /></Field><Field title="Animal / batch"><SearchableSelect value={animalFilter} disabled={!farmId} onChange={setAnimalFilter} options={(filterAnimals?.data || []).map((animal) => ({ value: String(animal.id), label: animal.display_name || animal.name || animal.code || `#${animal.id}` }))} placeholder="All animals" allowEmpty emptyLabel="All animals" /></Field><Field title="Type"><select className={input} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}><option value="">All types</option>{["health", "weight", "medication", "mortality"].map((type) => <option key={type} value={type}>{type}</option>)}</select></Field></div>
    <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-800 dark:bg-white/[0.03]">{isLoading ? <div className="p-12"><Loading/></div> : isError ? <p className="p-6 text-red-600">Unable to load animal records.</p> : <table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-gray-50 text-gray-600 dark:bg-gray-900 dark:text-gray-300"><tr>{["Reference", "Date", "Farm", "Type", "Animals", "Status", "Actions"].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead><tbody>{operations.map((item) => <tr key={item.id} className="border-t border-gray-100 transition-colors hover:bg-gray-50/80 dark:border-gray-800 dark:hover:bg-white/[0.04]"><td className="px-4 py-3 font-medium">{show(item.reference)}</td><td className="px-4 py-3">{show(item.activity_date)}</td><td className="px-4 py-3">{farms.find((farm) => farm.id === item.farm_information_id)?.name || `#${item.farm_information_id}`}</td><td className="px-4 py-3 capitalize">{item.type}</td><td className="px-4 py-3">{item.targets?.map((target) => `#${target.animal_balance_id} × ${target.quantity}`).join(", ") || "—"}</td><td className="px-4 py-3"><FarmStatusBadge status={item.workflow_state}/></td><td className="px-4 py-3"><div className="flex min-w-[240px] flex-wrap gap-1.5"><TableActionButton label="Open" icon={<Eye size={14}/>} onClick={() => void inspect(item)}/>{(item.workflow_state === "draft" || item.workflow_state === "rejected") && <><TableActionButton label="Edit" icon={<Pencil size={14}/>} disabled={busy} onClick={() => edit(item)}/><TableActionButton label="Confirm" tone="green" icon={<CheckCircle2 size={14}/>} disabled={busy} onClick={() => void run("confirm", item)}/></>}{item.workflow_state === "submitted" && <><TableActionButton label="Confirm" tone="green" icon={<CheckCircle2 size={14}/>} disabled={busy} onClick={() => void run("confirm", item)}/><TableActionButton label="Reject" tone="red" icon={<XCircle size={14}/>} disabled={busy} onClick={() => openAction("reject", item)}/></>}{item.workflow_state === "confirmed" && item.type !== "correction" && <><TableActionButton label="Reverse" tone="red" icon={<XCircle size={14}/>} disabled={busy} onClick={() => openAction("reverse", item)}/>{["health", "medication"].includes(item.type) && Boolean(item.payload?.follow_up_date) && !item.payload?.follow_up_completed_at && <TableActionButton label="Complete follow-up" tone="blue" icon={<CheckCircle2 size={14}/>} disabled={busy} onClick={() => openAction("followup", item)}/>}</>}</div></td></tr>)}{!operations.length && <tr><td colSpan={7} className="p-8 text-center text-gray-500">No animal records found.</td></tr>}</tbody></table>}</div>
    {detail && <Modal isOpen={!!detail} onClose={() => setDetail(null)} className="m-4 max-w-4xl"><div className="space-y-5 p-5 sm:p-7">
      <div className="flex items-start justify-between gap-4"><div className="min-w-0"><div className="mb-2 flex flex-wrap items-center gap-2"><span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold capitalize text-green-800 dark:bg-green-500/10 dark:text-green-300">{detail.type}</span><FarmStatusBadge status={detail.workflow_state}/></div><h2 className="break-all text-xl font-bold tracking-tight text-gray-900 dark:text-white sm:text-2xl">{detail.reference || `Record #${detail.id}`}</h2><p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Animal record details</p></div></div>
      <div className="max-h-[65vh] space-y-5 overflow-y-auto pr-1">
        <section className="grid gap-px overflow-hidden rounded-xl border border-gray-200 bg-gray-200 dark:border-gray-800 dark:bg-gray-800 sm:grid-cols-2">
          <DetailItem title="Activity date">{formatActivityDate(detail.activity_date)}</DetailItem>
          <DetailItem title="Farm">{farms.find((farm) => farm.id === detail.farm_information_id)?.name || `Farm #${detail.farm_information_id}`}</DetailItem>
          <DetailItem title="Time">{detail.activity_time || "—"}</DetailItem>
          <DetailItem title="Animals affected">{detail.targets?.map((target) => `#${target.animal_balance_id} · ${target.quantity}`).join(", ") || "—"}</DetailItem>
        </section>
        {detail.type === "medication" && Array.isArray(detail.payload?.lines) && <section className="space-y-3"><div><h3 className="text-sm font-semibold text-gray-900 dark:text-white">Medicine</h3><p className="text-xs text-gray-500">Stock and dosage details</p></div>{(detail.payload.lines as Record<string, unknown>[]).map((line, index) => <div key={index} className="rounded-xl border border-gray-200 p-4 dark:border-gray-800"><div className="mb-3 flex items-center justify-between"><span className="font-semibold text-gray-900 dark:text-white">{show(line.medicine_code || line.item_code || line.code || line.medicine_item_id || `Medicine #${index + 1}`)}</span><span className="rounded-md bg-gray-100 px-2 py-1 text-xs text-gray-600 dark:bg-gray-800 dark:text-gray-300">{show(line.source_location)}</span></div><div className="grid gap-3 sm:grid-cols-3"><DetailValue title="Dosage">{show(line.dosage)} {line.dosage_uom_name ? show(line.dosage_uom_name) : ""}</DetailValue><DetailValue title="Stock used">{show(line.quantity)} {line.stock_uom_name ? show(line.stock_uom_name) : ""}</DetailValue><DetailValue title="Lot">{show(line.lot_number || line.stock_lot_id)}</DetailValue></div></div>)}</section>}
        {detail.type === "medication" && <div className="grid gap-3 sm:grid-cols-2"><DetailValue title="Administration route">{show(detail.payload?.administration_route)}</DetailValue><DetailValue title="Withdrawal period">{detail.payload?.withdrawal_days === undefined ? "—" : `${detail.payload.withdrawal_days} days`}</DetailValue></div>}
        <section className="grid gap-3 sm:grid-cols-2">{Object.entries(detail.payload || {}).filter(([key]) => !["posted_lines", "lines", "administration_route", "withdrawal_days"].includes(key)).map(([key, value]) => <DetailValue key={key} title={detailLabel(key)}>{typeof value === "object" && value !== null ? JSON.stringify(value, null, 2) : show(value)}</DetailValue>)}</section>
      </div>
      <div className="flex justify-end border-t border-gray-100 pt-4 dark:border-white/[0.06]">{renderActions(detail)}</div>
    </div></Modal>}
    <Modal isOpen={open} onClose={() => setOpen(false)} className="m-4 max-w-3xl"><div className="space-y-5 p-6 sm:p-8"><div className="pr-12"><h2 className="text-lg font-bold text-gray-900 dark:text-white">{editing ? "Edit record draft" : "New record draft"}</h2><p className="mt-1 text-sm text-gray-500">Record a farm activity and the animals it affects.</p></div><div className="max-h-[65vh] overflow-y-auto pr-2"><div className="grid gap-4 sm:grid-cols-2"><Field title="Type"><select className={input} value={form.type} onChange={(e) => field("type", e.target.value)}>{["health", "weight", "medication", "mortality"].map((type) => <option key={type} value={type}>{type}</option>)}</select></Field><Field title="Farm"><SearchableSelect value={form.farmId} onChange={(value) => setForm((old) => ({ ...old, farmId: value, animalId: "", medicineBalanceId: "" }))} options={farms.map((farm) => ({ value: String(farm.id), label: farm.name }))} placeholder="Select farm" /></Field><Field title="Animal / batch"><SearchableSelect value={form.animalId} onChange={(value) => field("animalId", value)} options={(animalsResponse?.data || []).map((animal) => ({ value: String(animal.id), label: `${animal.display_name || animal.name || animal.code || `#${animal.id}`} · ${animal.current_quantity ?? "—"} available` }))} placeholder="Select animal" /></Field><Field title="Affected quantity"><input className={input} type="number" min="1" step="1" value={form.quantity} onChange={(e) => field("quantity", e.target.value)}/></Field><DatePicker id="farm-operation-date" label="Activity date" static={false} defaultDate={form.date} onChange={(_, date) => field("date", date)} /><Field title="Time"><input className={input} type="time" value={form.time} onChange={(e) => field("time", e.target.value)}/></Field><Field title="Reason"><input className={input} value={form.reason} onChange={(e) => field("reason", e.target.value)}/></Field>
      {form.type === "health" && <><Field title="Health status"><select className={input} value={form.healthStatus} onChange={(e) => field("healthStatus", e.target.value)}>{["healthy", "under_observation", "sick", "under_treatment", "quarantine", "critical", "recovered"].map((v) => <option key={v} value={v}>{v.replaceAll("_", " ")}</option>)}</select></Field><Field title="Severity"><select className={input} value={form.severity} onChange={(e) => field("severity", e.target.value)}>{["mild", "moderate", "severe", "critical"].map((v) => <option key={v}>{v}</option>)}</select></Field><Field title="Symptoms"><input className={input} value={form.symptoms} onChange={(e) => field("symptoms", e.target.value)}/></Field><Field title="Action taken"><input className={input} value={form.action} onChange={(e) => field("action", e.target.value)}/></Field><label className="text-sm"><input type="checkbox" checked={form.isolation} onChange={(e) => field("isolation", e.target.checked)}/> Isolation required</label><label className="text-sm"><input type="checkbox" checked={form.veterinarian} onChange={(e) => { field("veterinarian", e.target.checked); if (!e.target.checked) { field("veterinarianId", ""); field("veterinarianNotes", ""); } }}/> Veterinarian required</label>{form.veterinarian && <><Field title="Veterinarian"><SearchableSelect value={form.veterinarianId} onChange={(value) => field("veterinarianId", value)} options={branchVeterinarians.map((admin) => ({ value: String(admin.id), label: `${admin.name} · ${admin.email}` }))} placeholder="Select veterinarian" allowEmpty emptyLabel="Select veterinarian" /></Field><Field title="Veterinarian notes"><input className={input} value={form.veterinarianNotes} onChange={(e) => field("veterinarianNotes", e.target.value)} /></Field>{branchVeterinarians.length === 0 && <p className="text-sm text-amber-700 dark:text-amber-400">No active users are assigned to this farm’s branch. Assign a veterinarian in Setup → Admins first.</p>}</>}</>}
      {form.type === "weight" && <><Field title="Weight"><input className={input} type="number" min="0" step="any" value={form.weight} onChange={(e) => field("weight", e.target.value)}/></Field><Field title="Unit"><select className={input} value={form.weightUom} onChange={(e) => field("weightUom", e.target.value)}>{["kg", "g", "lb"].map((v) => <option key={v}>{v}</option>)}</select></Field></>}
      {form.type === "mortality" && <><Field title="Disposal method"><input className={input} value={form.disposalMethod} onChange={(e) => field("disposalMethod", e.target.value)}/></Field><Field title="Disposal location"><input className={input} value={form.disposalLocation} onChange={(e) => field("disposalLocation", e.target.value)}/></Field><Field title="Suspected cause"><input className={input} value={form.cause} onChange={(e) => field("cause", e.target.value)}/></Field></>}
      {form.type === "medication" && <><Field title="Medicine stock"><SearchableSelect value={form.medicineBalanceId} onChange={(value) => field("medicineBalanceId", value)} options={eligibleMedicineBalances.map((balance) => { const item = medicineItemsResponse?.data.find((candidate) => candidate.id === Number(balance.item_id)); return { value: String(balance.id), label: `${show(item?.code || `Medicine #${balance.item_id}`)} · ${show(item?.name || "Medicine")} · ${show(balance.available_quantity)} available` }; })} placeholder="Select stock balance" /></Field><Field title="Dosage"><input className={input} type="number" min="0" step="any" value={form.dosage} onChange={(e) => field("dosage", e.target.value)}/></Field><Field title="Stock quantity"><input className={input} type="number" min="0" step="any" value={form.medicineQuantity} onChange={(e) => field("medicineQuantity", e.target.value)}/></Field><Field title="Administration route"><input className={input} value={form.route} onChange={(e) => field("route", e.target.value)}/></Field><Field title="Withdrawal days"><input className={input} type="number" min="0" value={form.withdrawal} onChange={(e) => field("withdrawal", e.target.value)}/></Field></>}
      {(form.type === "health" || form.type === "medication") && <DatePicker id="farm-operation-followup" label="Follow-up date" static={false} defaultDate={form.followUp || undefined} onChange={(_, date) => field("followUp", date)} />}
    </div></div><div className="flex justify-end gap-2 border-t border-gray-100 pt-4 dark:border-white/[0.06]"><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button disabled={busy || !form.farmId} onClick={() => void save()}>{busy ? "Saving…" : "Save draft"}</Button></div></div></Modal>
    {actionDialog && <Modal isOpen={!!actionDialog} onClose={() => setActionDialog(null)} className="m-4 max-w-lg"><div className="space-y-5 p-6 sm:p-8"><h2 id="farm-action-title" className="text-lg font-semibold capitalize">{actionDialog.action === "followup" ? "Complete follow-up" : `${actionDialog.action} record`}</h2><p className="mt-1 text-sm text-gray-500">{actionDialog.item.reference || `Record #${actionDialog.item.id}`}</p><label className="mt-5 block text-sm font-medium" htmlFor="farm-action-note">{actionDialog.action === "followup" ? "Follow-up notes" : "Reason"} <span className="text-red-600">*</span></label><textarea id="farm-action-note" className={`${input} mt-2 h-28 resize-y py-3`} value={actionText} onChange={(e) => setActionText(e.target.value)} placeholder="Enter a clear explanation"/><div className="mt-5 flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={() => setActionDialog(null)}>Cancel</Button><Button disabled={busy || !actionText.trim()} onClick={() => void run(actionDialog.action, actionDialog.item, actionText)}>{busy ? "Saving…" : "Confirm"}</Button></div></div></Modal>}
  </div>;
}

function Field({ title, children }: { title: string; children: React.ReactNode }) { return <label className="block"><span className={label}>{title}</span>{children}</label>; }
function DetailItem({ title, children }: { title: string; children: React.ReactNode }) { return <div className="bg-white px-4 py-3 dark:bg-gray-900"><span className="block text-xs font-medium text-gray-500 dark:text-gray-400">{title}</span><span className="mt-1 block text-sm font-medium text-gray-900 dark:text-gray-100">{children}</span></div>; }
function DetailValue({ title, children }: { title: string; children: React.ReactNode }) { return <div className="min-w-0 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]"><span className="block text-xs font-medium text-gray-500 dark:text-gray-400">{title}</span><span className="mt-1 block whitespace-pre-wrap break-words text-sm text-gray-900 dark:text-gray-100">{children}</span></div>; }
