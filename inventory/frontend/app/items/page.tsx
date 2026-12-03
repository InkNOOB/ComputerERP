"use client";

import { useEffect, useState, type FormEvent } from "react";
import DashboardLayout from "@/components/dashboardlayout";
import { apiFetch } from "@/lib/api";
import {
  Badge,
  ConfirmDialog,
  DataList,
  Field,
  FormError,
  ItemCell,
  Modal,
  Toast,
  btnPrimary,
  btnSecondary,
  errorDetail,
  inputCls,
  peso,
  useApiList,
  useToast,
  type Column,
} from "@/components/erp-ui";

interface Item {
  IM_ID: number;
  SKU: string;
  Item_Name: string;
  Description: string | null;
  Category: string | null;
  Brand: string | null;
  ItemType: string | null;
  unit_of_measure: string | null;
  Price: number | null;
  status: string | null;
}

const initialFormData = {
  sku: "",
  item_name: "",
  description: "",
  category: "",
  brand: "",
  item_type: "",
  unit_of_measure: "",
  price: "",
  status: "Active",
};

type StatusView = "Active" | "Archived" | "All";
type SortKey = "newest" | "name_asc" | "name_desc" | "price_desc" | "price_asc" | "sku_asc";
const sortLabels: Record<SortKey, string> = {
  newest: "Newest first",
  name_asc: "Name: A to Z",
  name_desc: "Name: Z to A",
  price_desc: "Price: highest to lowest",
  price_asc: "Price: lowest to highest",
  sku_asc: "SKU: A to Z",
};

type TypeFilter = "All" | "Raw" | "Finished";
const typeLabels: Record<TypeFilter, string> = {
  All: "All Items",
  Raw: "Raw Materials",
  Finished: "Finished Goods",
};

type ConfirmState = {
  title: string;
  message: string;
  label: string;
  onConfirm: () => Promise<void>;
} | null;

export default function ItemsPage() {
  const items = useApiList<Item>(
    "/item_master/",
    "Unable to load items. Please check your backend."
  );
  const { toast, notify } = useToast();

  // Search + type filter (the Dashboard links here with ?type=Raw or ?type=Finished)
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedType, setSelectedType] = useState<TypeFilter>("All");
  // Archived items are kept (they have history) but live in their own list.
  // Stored as status "Archived". Older items saved as "Inactive" are treated as archived too.
  const [statusView, setStatusView] = useState<StatusView>("Active");
  const [category, setCategory] = useState("All");
  const [sortBy, setSortBy] = useState<SortKey>("newest");

  useEffect(() => {
    const type = new URLSearchParams(window.location.search).get("type");
    setSelectedType(type === "Raw" || type === "Finished" ? type : "All");
  }, []);

  // Add / edit pop-up
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formData, setFormData] = useState(initialFormData);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [confirm, setConfirm] = useState<ConfirmState>(null);

  const isArchived = (item: Item) => (item.status ?? "Active") !== "Active";
  const archivedCount = items.data.filter(isArchived).length;

  // Items without a price always go to the bottom of a price sort
  const byPrice = (dir: 1 | -1) => (a: Item, b: Item) => {
    if (a.Price == null && b.Price == null) return 0;
    if (a.Price == null) return 1;
    if (b.Price == null) return -1;
    return (Number(a.Price) - Number(b.Price)) * dir;
  };
  const sorters: Record<SortKey, (a: Item, b: Item) => number> = {
    // Active first when both are shown, newest inside each group
    newest: (a, b) => Number(isArchived(a)) - Number(isArchived(b)) || b.IM_ID - a.IM_ID,
    name_asc: (a, b) => a.Item_Name.localeCompare(b.Item_Name),
    name_desc: (a, b) => b.Item_Name.localeCompare(a.Item_Name),
    price_desc: byPrice(-1),
    price_asc: byPrice(1),
    sku_asc: (a, b) => a.SKU.localeCompare(b.SKU),
  };

  // Status and category narrow the list first, so the type counts match what you see
  const inView = items.data.filter(
    (item) =>
      (statusView === "All" || (statusView === "Archived") === isArchived(item)) &&
      (category === "All" || item.Category === category)
  );

  const search = searchTerm.trim().toLowerCase();
  const filtered = inView
    .filter((item) => {
      const matchesSearch = [item.SKU, item.Item_Name, item.Category, item.Brand]
        .join(" ")
        .toLowerCase()
        .includes(search);
      return matchesSearch && (selectedType === "All" || item.ItemType === selectedType);
    })
    .sort(sorters[sortBy]);

  const counts: Record<TypeFilter, number> = {
    All: inView.length,
    Raw: inView.filter((i) => i.ItemType === "Raw").length,
    Finished: inView.filter((i) => i.ItemType === "Finished").length,
  };

  // Suggestions so category / brand are typed the same way every time
  const categories = [...new Set(items.data.map((i) => i.Category).filter(Boolean))] as string[];
  const brands = [...new Set(items.data.map((i) => i.Brand).filter(Boolean))] as string[];

  function openAdd() {
    setEditingId(null);
    setFormData({ ...initialFormData, item_type: selectedType === "All" ? "" : selectedType });
    setFormError("");
    setShowForm(true);
  }

  function openEdit(item: Item) {
    setEditingId(item.IM_ID);
    setFormData({
      sku: item.SKU,
      item_name: item.Item_Name,
      description: item.Description ?? "",
      category: item.Category ?? "",
      brand: item.Brand ?? "",
      item_type: item.ItemType ?? "",
      unit_of_measure: item.unit_of_measure ?? "",
      price: item.Price === null ? "" : String(item.Price),
      status: item.status ?? "Active",
    });
    setFormError("");
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setFormData(initialFormData);
    setFormError("");
  }

  async function saveItem(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setFormError("");
    const isEditing = editingId !== null;

    try {
      const response = await apiFetch(isEditing ? `/item_master/${editingId}` : "/item_master/", {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          price: formData.price === "" ? null : Number(formData.price),
          item_type: formData.item_type || null,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(errorDetail(data, "Unable to save item."));

      notify(isEditing ? "Item updated." : "Item added.");
      closeForm();
      await items.reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Unable to save item.");
    } finally {
      setSaving(false);
    }
  }

  // Items are never deleted: they are archived, or restored from the archive
  function askArchive(item: Item) {
    const archiving = !isArchived(item);
    setConfirm({
      title: archiving ? `Archive ${item.Item_Name}?` : `Restore ${item.Item_Name}?`,
      message: archiving
        ? "The item and its history are kept and moved to the Archived list. You can restore it at any time."
        : "The item moves back to the active list.",
      label: archiving ? "Archive" : "Restore",
      onConfirm: async () => {
        const response = await apiFetch(`/item_master/${item.IM_ID}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: archiving ? "Archived" : "Active" }),
        });
        if (!response.ok) {
          const data = await response.json().catch(() => null);
          throw new Error(errorDetail(data, "Failed to update the item."));
        }
        notify(archiving ? "Item archived." : "Item restored.");
        setConfirm(null);
        await items.reload();
      },
    });
  }

  const columns: Column<Item>[] = [
    { header: "Item", primary: true, cell: (r) => <ItemCell name={r.Item_Name} sku={r.SKU} /> },
    {
      header: "Actions",
      action: true,
      cell: (r) => (
        <div className="flex gap-2 [&>button]:flex-1 md:[&>button]:flex-none">
          <button type="button" className={btnSecondary} onClick={() => openEdit(r)}>
            Edit
          </button>
          <button type="button" className={btnSecondary} onClick={() => askArchive(r)}>
            {isArchived(r) ? "Restore" : "Archive"}
          </button>
        </div>
      ),
    },
    {
      header: "Type",
      cell: (r) =>
        r.ItemType ? (
          <Badge tone={r.ItemType === "Raw" ? "blue" : "green"}>
            {r.ItemType === "Raw" ? "Raw Material" : r.ItemType === "Finished" ? "Finished Good" : r.ItemType}
          </Badge>
        ) : (
          "-"
        ),
    },
    { header: "Category", cell: (r) => r.Category || "-" },
    { header: "Brand", cell: (r) => r.Brand || "-" },
    { header: "Unit", cell: (r) => r.unit_of_measure || "-" },
    { header: "Price", cell: (r) => (r.Price == null ? "-" : peso(r.Price)) },
    {
      header: "Status",
      cell: (r) => <Badge tone={isArchived(r) ? "gray" : "green"}>{isArchived(r) ? "Archived" : "Active"}</Badge>,
    },
  ];

  const set = (field: keyof typeof initialFormData) => (value: string) =>
    setFormData((previous) => ({ ...previous, [field]: value }));

  return (
    <DashboardLayout title="Item Master" description="">
      <div className="flex h-full min-h-0 flex-col gap-3">
        {/* Toolbar: search + add on one row, filters under it */}
        <div className="shrink-0 space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="search"
              aria-label="Search items"
              placeholder="Search by SKU, item name, category or brand..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className={`${inputCls} sm:flex-1`}
            />
            <button type="button" className={btnPrimary} onClick={openAdd}>
              + Add Item
            </button>
          </div>

          {/* Filter and sort */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <select aria-label="Item type" value={selectedType} onChange={(e) => setSelectedType(e.target.value as TypeFilter)} className={inputCls}>
              {(Object.keys(typeLabels) as TypeFilter[]).map((t) => (
                <option key={t} value={t}>
                  {typeLabels[t]} ({counts[t]})
                </option>
              ))}
            </select>
            <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>
              <option value="All">All categories</option>
              {[...categories].sort((a, b) => a.localeCompare(b)).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select aria-label="Status" value={statusView} onChange={(e) => setStatusView(e.target.value as StatusView)} className={inputCls}>
              <option value="Active">Active</option>
              <option value="Archived">Archived ({archivedCount})</option>
              <option value="All">Active and archived</option>
            </select>
            <select aria-label="Sort by" value={sortBy} onChange={(e) => setSortBy(e.target.value as SortKey)} className={inputCls}>
              {(Object.keys(sortLabels) as SortKey[]).map((k) => (
                <option key={k} value={k}>
                  Sort: {sortLabels[k]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* List (paging resets whenever the search or filter changes) */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          <DataList
            key={`${selectedType}|${search}|${statusView}|${category}|${sortBy}`}
            rows={filtered}
            columns={columns}
            rowKey={(r) => r.IM_ID}
            loading={items.loading}
            error={items.error}
            emptyText={statusView === "Archived" ? "No archived items." : "No items found."}
          />
        </div>
      </div>

      {/* Add / edit pop-up */}
      {showForm && (
        <Modal
          title={editingId !== null ? "Edit Item" : "Add New Item"}
          subtitle={editingId !== null ? `Item ID #${editingId}` : "Enter the item information below."}
          onClose={closeForm}
          footer={
            <>
              <button type="button" className={btnSecondary} onClick={closeForm}>
                Cancel
              </button>
              {/* Submits the form below, so the browser's required-field checks still run */}
              <button type="submit" form="item-form" className={btnPrimary} disabled={saving}>
                {saving ? "Saving..." : editingId !== null ? "Update Item" : "Save Item"}
              </button>
            </>
          }
        >
          <form id="item-form" onSubmit={saveItem} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="SKU *">
              <input type="text" required placeholder="Enter SKU" value={formData.sku} onChange={(e) => set("sku")(e.target.value)} className={inputCls} />
            </Field>

            <Field label="Item name *">
              <input type="text" required placeholder="Enter item name" value={formData.item_name} onChange={(e) => set("item_name")(e.target.value)} className={inputCls} />
            </Field>

            <div className="sm:col-span-2">
              <Field label="Description">
                <input type="text" placeholder="Enter description" value={formData.description} onChange={(e) => set("description")(e.target.value)} className={inputCls} />
              </Field>
            </div>

            <Field label="Category">
              <input type="text" list="item-categories" placeholder="Enter category" value={formData.category} onChange={(e) => set("category")(e.target.value)} className={inputCls} />
              <datalist id="item-categories">
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </Field>

            <Field label="Brand">
              <input type="text" list="item-brands" placeholder="Enter brand" value={formData.brand} onChange={(e) => set("brand")(e.target.value)} className={inputCls} />
              <datalist id="item-brands">
                {brands.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
            </Field>

            <Field label="Item type">
              <select value={formData.item_type} onChange={(e) => set("item_type")(e.target.value)} className={inputCls}>
                <option value="">Select item type</option>
                <option value="Raw">Raw</option>
                <option value="Finished">Finished</option>
              </select>
            </Field>

            <Field label="Unit of measure">
              <input type="text" placeholder="e.g. pcs, box, unit" value={formData.unit_of_measure} onChange={(e) => set("unit_of_measure")(e.target.value)} className={inputCls} />
            </Field>

            <Field label="Price">
              <input type="number" inputMode="decimal" min="0" step="0.01" placeholder="Enter price" value={formData.price} onChange={(e) => set("price")(e.target.value)} className={inputCls} />
            </Field>

            <Field label="Status">
              <select value={formData.status} onChange={(e) => set("status")(e.target.value)} className={inputCls}>
                <option value="Active">Active</option>
                <option value="Archived">Archived</option>
              </select>
            </Field>

            {formError && (
              <div className="sm:col-span-2">
                <FormError>{formError}</FormError>
              </div>
            )}
          </form>
        </Modal>
      )}

      {confirm && (
        <ConfirmDialog
          title={confirm.title}
          message={confirm.message}
          confirmLabel={confirm.label}
          onConfirm={confirm.onConfirm}
          onCancel={() => setConfirm(null)}
        />
      )}

      <Toast toast={toast} />
    </DashboardLayout>
  );
}
