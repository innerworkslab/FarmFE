"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Pencil, Plus, Power, Tags, Trash2 } from "lucide-react";
import Button from "@/components/ui/button/Button";
import Input from "@/components/form/input/InputField";
import Loading from "@/components/common/Loading";
import { Modal } from "@/components/ui/modal";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import TableActionButton from "@/components/ui/table/TableActionButton";
import {
  FoodCategory,
  useCreateFoodCategoryMutation,
  useDeleteFoodCategoryMutation,
  useGetFoodCategoriesQuery,
  useToggleFoodCategoryStatusMutation,
  useUpdateFoodCategoryMutation,
} from "@/redux/features/setup/FoodApiSlice";

export default function FoodCategoriesPage() {
  const { data, isLoading } = useGetFoodCategoriesQuery({ per_page: 100 });
  const [createCategory, { isLoading: creating }] = useCreateFoodCategoryMutation();
  const [updateCategory, { isLoading: updating }] = useUpdateFoodCategoryMutation();
  const [toggleCategory] = useToggleFoodCategoryStatusMutation();
  const [deleteCategory] = useDeleteFoodCategoryMutation();
  const [editing, setEditing] = useState<FoodCategory | null>(null);
  const [name, setName] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const rows = data?.data || [];

  const openCreate = () => { setEditing(null); setName(""); setModalOpen(true); };
  const openEdit = (category: FoodCategory) => { setEditing(category); setName(category.name); setModalOpen(true); };
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      if (editing) await updateCategory({ id: editing.id, name: name.trim() }).unwrap();
      else await createCategory({ name: name.trim() }).unwrap();
      toast.success(`Food category ${editing ? "updated" : "created"}.`);
      setModalOpen(false);
    } catch (error) {
      const e = error as { data?: { message?: string; errors?: Record<string, string[]> } };
      toast.error(e.data?.message || Object.values(e.data?.errors || {}).flat()[0] || "Unable to save food category.");
    }
  };
  const toggle = async (category: FoodCategory) => {
    try {
      await toggleCategory(category.id).unwrap();
      toast.success(`${category.name} ${category.status === "active" ? "deactivated" : "activated"}.`);
    } catch { toast.error("Unable to change category status."); }
  };
  const remove = async (category: FoodCategory) => {
    if (!window.confirm(`Delete ${category.name}?`)) return;
    try {
      await deleteCategory(category.id).unwrap();
      toast.success("Food category deleted.");
    } catch (error) {
      const e = error as { data?: { message?: string } };
      toast.error(e.data?.message || "Unable to delete category. It may be used by a food item; deactivate it instead.");
    }
  };

  return <div className="mx-auto max-w-7xl space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-2"><Tags className="text-green-700" size={25} /><div><h1 className="text-2xl font-bold text-gray-900 dark:text-white">Food Categories</h1><p className="text-sm text-gray-500">Manage categories used when creating foods and feed.</p></div></div>
      <Button onClick={openCreate}><Plus size={16} className="mr-1 inline" /> Add Category</Button>
    </div>
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
      {isLoading ? <div className="flex h-52 items-center justify-center"><Loading /></div> : <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableCell isHeader className="px-5 py-3 text-left text-xs text-gray-500">Name</TableCell><TableCell isHeader className="px-5 py-3 text-left text-xs text-gray-500">Status</TableCell><TableCell isHeader className="px-5 py-3 text-left text-xs text-gray-500">Actions</TableCell></TableRow></TableHeader><TableBody>{rows.map((category) => <TableRow key={category.id}><TableCell className="px-5 py-3 text-sm font-medium text-gray-900 dark:text-white">{category.name}</TableCell><TableCell className="px-5 py-3 text-sm"><span className={category.status === "active" ? "text-green-700" : "text-gray-500"}>{category.status}</span></TableCell><TableCell className="px-5 py-3"><div className="flex gap-2"><TableActionButton label="Edit" tone="neutral" icon={<Pencil size={14} />} onClick={() => openEdit(category)} /><TableActionButton label={category.status === "active" ? "Deactivate" : "Activate"} tone="amber" icon={<Power size={14} />} onClick={() => void toggle(category)} /><TableActionButton label="Delete" tone="red" icon={<Trash2 size={14} />} onClick={() => void remove(category)} /></div></TableCell></TableRow>)}{rows.length === 0 && <TableRow><TableCell colSpan={3} className="px-5 py-10 text-center text-sm text-gray-500">No food categories found.</TableCell></TableRow>}</TableBody></Table></div>}
    </div>
    <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} className="max-w-lg m-4"><form onSubmit={save} className="space-y-4 p-6"><h2 className="text-lg font-bold text-gray-900 dark:text-white">{editing ? "Edit" : "Add"} Food Category</h2><label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Name<Input required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} placeholder="Enter category name" /></label><div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button><Button type="submit" disabled={creating || updating || !name.trim()}>{creating || updating ? "Saving…" : editing ? "Save Changes" : "Create"}</Button></div></form></Modal>
  </div>;
}
