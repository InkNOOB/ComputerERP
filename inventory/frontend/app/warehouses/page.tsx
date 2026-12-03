"use client";

import { useState, type FormEvent } from "react";
import DashboardLayout from "@/components/dashboardlayout";
import { apiFetch } from "@/lib/api";
import {
  Badge,
  ConfirmDialog,
  DataList,
  Field,
  FormError,
  Info,
  ItemCell,
  Modal,
  Sub,
  Toast,
  btnPrimary,
  btnSecondary,
  errorDetail,
  inputCls,
  useApiList,
  useToast,
  type Column,
} from "@/components/erp-ui";

interface Warehouse {
  WH_ID: number;
  Warehouse_Name: string;
  Location: string | null;
  status: string | null;
}

interface WarehouseStock {
  stock_id: number;
  im_id: number;
  sku: string;
  item_name: string;
  item_type: string;
  wh_id: number;
  warehouse_name: string;
  quantity_on_hand: number;
  reorder_level: number;
  stock_status: "Low Stock" | "Normal";
}

type View = "warehouses" | "stock";
type StatusFilter = "All" | "Low Stock" | "Normal";
type ListStatus = "All" | "Active" | "Archived";
const isActive = (w: Warehouse) => (w.status ?? "Active") === "Active";

type ConfirmState = {
  title: string;
  message: string;
  label: string;
  onConfirm: () => Promise<void>;
} | null;

const typeLabel = (t: string | null) =>
  t === "Raw" ? "Raw Material" : t === "Finished" ? "Finished Good" : t || "-";

export default function WarehousesPage() {
  const warehouses = useApiList<Warehouse>(
    "/warehouses/",
    "Failed to load warehouse records."
  );
  const stock = useApiList<WarehouseStock>(
    "/warehouses/stock",
    "Failed to load warehouse stock."
  );
  const { toast, notify } = useToast();

  const [view, setView] = useState<View>("warehouses");

  /* ---------- Warehouse list state ---------- */
  const [searchTerm, setSearchTerm] = useState("");
  const [listSort, setListSort] = useState<"id" | "name_asc" | "name_desc">("id");
  const [stockSort, setStockSort] = useState<"low_first" | "name_asc" | "qty_desc" | "qty_asc">("low_first");
  const [listStatus, setListStatus] = useState<ListStatus>("Active");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Warehouse | null>(null);
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [confirm, setConfirm] = useState<ConfirmState>(null);

  /* ---------- Warehouse stock state ---------- */
  const [stockSearch, setStockSearch] = useState("");
  const [whFilter, setWhFilter] = useState("All");
  const [typeFilter, setTypeFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("All");
  const [reorderRow, setReorderRow] = useState<WarehouseStock | null>(null);
  const [reorderValue, setReorderValue] = useState("");
  const [reorderError, setReorderError] = useState("");
  const [savingReorder, setSavingReorder] = useState(false);

  /* ---------- Warehouse list ---------- */
  const search = searchTerm.trim().toLowerCase();
  // Active warehouses first, inactive ones go down
  const filteredWarehouses = [...warehouses.data]
    .sort(
      (a, b) =>
        Number(!isActive(a)) - Number(!isActive(b)) ||
        (listSort === "name_asc"
          ? a.Warehouse_Name.localeCompare(b.Warehouse_Name)
          : listSort === "name_desc"
            ? b.Warehouse_Name.localeCompare(a.Warehouse_Name)
            : a.WH_ID - b.WH_ID)
    )
    .filter(
      (w) =>
        `${w.Warehouse_Name} ${w.Location ?? ""}`.toLowerCase().includes(search) &&
        (listStatus === "All" || (listStatus === "Active") === isActive(w))
    );
  const listCounts: Record<ListStatus, number> = {
    All: warehouses.data.length,
    Active: warehouses.data.filter(isActive).length,
    Archived: warehouses.data.filter((w) => !isActive(w)).length,
  };

  // What is stored in each warehouse (taken from the stock list, no extra request)
  const summary = (whId: number) => {
    const rows = stock.data.filter((s) => s.wh_id === whId);
    return {
      items: rows.length,
      units: rows.reduce((sum, s) => sum + s.quantity_on_hand, 0),
      low: rows.filter((s) => s.stock_status === "Low Stock").length,
    };
  };

  function openAdd() {
    setEditing(null);
    setName("");
    setLocation("");
    setFormError("");
    setShowForm(true);
  }

  function openEdit(w: Warehouse) {
    setEditing(w);
    setName(w.Warehouse_Name);
    setLocation(w.Location ?? "");
    setFormError("");
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditing(null);
    setFormError("");
  }

  async function saveWarehouse(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!name.trim()) {
      setFormError("Warehouse name is required.");
      return;
    }
    setSaving(true);
    setFormError("");
    try {
      const response = await apiFetch(
        editing ? `/warehouses/${editing.WH_ID}` : "/warehouses/",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            warehouse_name: name.trim(),
            location: location.trim() || null,
          }),
        }
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(errorDetail(data, "Failed to save warehouse."));

      notify(editing ? "Warehouse updated." : "Warehouse added.");
      closeForm();
      await Promise.all([warehouses.reload(), stock.reload()]);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save warehouse.");
    } finally {
      setSaving(false);
    }
  }

  // Warehouses are never deleted: they are archived (kept, but out of the way) or restored
  function askToggle(w: Warehouse) {
    const next = isActive(w) ? "Archived" : "Active";
    setConfirm({
      title: next === "Archived" ? `Archive ${w.Warehouse_Name}?` : `Restore ${w.Warehouse_Name}?`,
      message:
        next === "Archived"
          ? "The warehouse and its history are kept and moved to the Archived list. A warehouse that still has stock on hand cannot be archived."
          : "The warehouse moves back to the Active list and can be used for stock work again.",
      label: next === "Archived" ? "Archive" : "Restore",
      onConfirm: async () => {
        const response = await apiFetch(`/warehouses/${w.WH_ID}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: next }),
        });
        if (!response.ok) {
          const data = await response.json().catch(() => null);
          throw new Error(errorDetail(data, "Failed to update warehouse status."));
        }
        notify(next === "Archived" ? "Warehouse archived." : "Warehouse restored.");
        setConfirm(null);
        await warehouses.reload();
      },
    });
  }

  const warehouseColumns: Column<Warehouse>[] = [
    {
      header: "Warehouse",
      primary: true,
      cell: (w) => (
        <span className="font-semibold">
          {w.Warehouse_Name}
          <Sub>ID #{w.WH_ID}</Sub>
        </span>
      ),
    },
    {
      header: "Actions",
      action: true,
      cell: (w) => (
        <div className="flex gap-2 [&>button]:flex-1 md:[&>button]:flex-none">
          <button type="button" className={btnSecondary} onClick={() => openEdit(w)}>
            Edit
          </button>
          <button
            type="button"
            className={isActive(w) ? btnSecondary : btnPrimary}
            onClick={() => askToggle(w)}
          >
            {isActive(w) ? "Archive" : "Restore"}
          </button>
        </div>
      ),
    },
    { header: "Location", wide: true, cell: (w) => w.Location || "-" },
    {
      header: "Status",
      cell: (w) => <Badge tone={isActive(w) ? "green" : "gray"}>{isActive(w) ? "Active" : "Archived"}</Badge>,
    },
    {
      header: "Stored items",
      cell: (w) => {
        if (stock.loading || stock.error) return "-";
        const s = summary(w.WH_ID);
        return s.items === 0 ? "Empty" : `${s.items} item${s.items === 1 ? "" : "s"}`;
      },
    },
    {
      header: "Total units",
      cell: (w) => {
        if (stock.loading || stock.error) return "-";
        return summary(w.WH_ID).units.toLocaleString();
      },
    },
    {
      header: "Stock alerts",
      cell: (w) => {
        if (stock.loading || stock.error) return "-";
        const { low } = summary(w.WH_ID);
        return low > 0 ? <Badge tone="red">{low} low</Badge> : <Badge tone="green">All normal</Badge>;
      },
    },
  ];

  /* ---------- Warehouse stock ---------- */
  const sq = stockSearch.trim().toLowerCase();
  const filteredStock = [...stock.data]
    .sort((a, b) => {
      const byName = a.item_name.localeCompare(b.item_name);
      if (stockSort === "name_asc") return byName;
      if (stockSort === "qty_desc") return b.quantity_on_hand - a.quantity_on_hand || byName;
      if (stockSort === "qty_asc") return a.quantity_on_hand - b.quantity_on_hand || byName;
      // low_first: problems on page 1, then A-Z
      return Number(b.stock_status === "Low Stock") - Number(a.stock_status === "Low Stock") || byName;
    })
    .filter(
      (s) =>
        `${s.item_name} ${s.sku}`.toLowerCase().includes(sq) &&
        (whFilter === "All" || String(s.wh_id) === whFilter) &&
        (typeFilter === "All" || s.item_type === typeFilter) &&
        (statusFilter === "All" || s.stock_status === statusFilter)
    );

  const lowCount = stock.data.filter((s) => s.stock_status === "Low Stock").length;
  const statusCounts: Record<StatusFilter, number> = {
    All: stock.data.length,
    "Low Stock": lowCount,
    Normal: stock.data.length - lowCount,
  };
  const filtersActive =
    sq !== "" || whFilter !== "All" || typeFilter !== "All" || statusFilter !== "All";

  function resetFilters() {
    setStockSearch("");
    setWhFilter("All");
    setTypeFilter("All");
    setStatusFilter("All");
  }

  function openReorder(row: WarehouseStock) {
    setReorderRow(row);
    setReorderValue(String(row.reorder_level));
    setReorderError("");
  }

  async function saveReorder(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!reorderRow) return;
    const level = Number(reorderValue);
    if (reorderValue.trim() === "" || !Number.isSafeInteger(level) || level < 0) {
      setReorderError("Please enter a valid non-negative whole number.");
      return;
    }
    setSavingReorder(true);
    setReorderError("");
    try {
      const response = await apiFetch(`/orders/stock/${reorderRow.stock_id}/reorder-level`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reorder_level: level }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(errorDetail(data, "Failed to update reorder level."));

      notify("Reorder level updated.");
      setReorderRow(null);
      await stock.reload();
    } catch (err) {
      setReorderError(err instanceof Error ? err.message : "Failed to update reorder level.");
    } finally {
      setSavingReorder(false);
    }
  }

  const stockColumns: Column<WarehouseStock>[] = [
    { header: "Item", primary: true, cell: (s) => <ItemCell name={s.item_name} sku={s.sku} /> },
    {
      header: "Actions",
      action: true,
      cell: (s) => (
        <button type="button" className={btnSecondary} onClick={() => openReorder(s)}>
          Edit reorder level
        </button>
      ),
    },
    { header: "Warehouse", cell: (s) => s.warehouse_name },
    {
      header: "Type",
      cell: (s) =>
        s.item_type ? (
          <Badge tone={s.item_type === "Raw" ? "blue" : "green"}>{typeLabel(s.item_type)}</Badge>
        ) : (
          "-"
        ),
    },
    {
      header: "On hand",
      cell: (s) => (
        <span className={s.stock_status === "Low Stock" ? "font-bold text-red-700" : "font-semibold"}>
          {s.quantity_on_hand.toLocaleString()}
        </span>
      ),
    },
    { header: "Reorder level", cell: (s) => s.reorder_level.toLocaleString() },
    {
      header: "Status",
      cell: (s) => (
        <Badge tone={s.stock_status === "Low Stock" ? "red" : "green"}>{s.stock_status}</Badge>
      ),
    },
  ];

  const chip = (active: boolean) =>
    `min-h-[44px] shrink-0 whitespace-nowrap rounded-full border px-4 text-sm sm:px-5 font-semibold transition-colors ${
      active
        ? "border-[#365f68] bg-[#365f68] text-white"
        : "border-[#B9CDD2] bg-white text-[#2B4D55] hover:bg-[#F2F7F8]"
    }`;

  return (
    <DashboardLayout title="Warehouses" description="">
      <div className="flex h-full min-h-0 flex-col gap-3">
        <div className="shrink-0 space-y-3">
          {/* View switch */}
          <div className="grid grid-cols-2 gap-2 sm:flex" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={view === "warehouses"}
              className={chip(view === "warehouses")}
              onClick={() => setView("warehouses")}
            >
              Warehouses <span className="ml-1 opacity-80">{warehouses.data.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "stock"}
              className={chip(view === "stock")}
              onClick={() => setView("stock")}
            >
              Stock <span className="ml-1 opacity-80">{stock.data.length}</span>
              {lowCount > 0 && (
                <span className="ml-2 rounded-full bg-red-600 px-2 py-0.5 text-xs text-white">
                  {lowCount} low
                </span>
              )}
            </button>
          </div>

          {view === "warehouses" ? (
            <>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                type="search"
                aria-label="Search warehouses"
                placeholder="Search by warehouse name or location..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className={`${inputCls} sm:flex-1`}
              />
              <button type="button" className={btnPrimary} onClick={openAdd}>
                + Add Warehouse
              </button>
            </div>
            <select
              aria-label="Sort warehouses"
              value={listSort}
              onChange={(e) => setListSort(e.target.value as typeof listSort)}
              className={`${inputCls} sm:w-64`}
            >
              <option value="id">Sort: Oldest first</option>
              <option value="name_asc">Sort: Name A to Z</option>
              <option value="name_desc">Sort: Name Z to A</option>
            </select>
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              {(["Active", "Archived", "All"] as ListStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  aria-pressed={listStatus === st}
                  className={chip(listStatus === st)}
                  onClick={() => setListStatus(st)}
                >
                  {st} <span className="ml-1 opacity-80">{listCounts[st]}</span>
                </button>
              ))}
            </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_12rem_12rem]">
                <input
                  type="search"
                  aria-label="Search stock"
                  placeholder="Search by item name or SKU..."
                  value={stockSearch}
                  onChange={(e) => setStockSearch(e.target.value)}
                  className={`${inputCls} col-span-2 sm:col-span-1`}
                />
                <select
                  aria-label="Warehouse"
                  value={whFilter}
                  onChange={(e) => setWhFilter(e.target.value)}
                  className={inputCls}
                >
                  <option value="All">All Warehouses</option>
                  {warehouses.data.map((w) => (
                    <option key={w.WH_ID} value={String(w.WH_ID)}>
                      {w.Warehouse_Name}{isActive(w) ? "" : " (Archived)"}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Item type"
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className={inputCls}
                >
                  <option value="All">All Types</option>
                  <option value="Raw">Raw Materials</option>
                  <option value="Finished">Finished Goods</option>
                </select>
                <select
                  aria-label="Sort stock"
                  value={stockSort}
                  onChange={(e) => setStockSort(e.target.value as typeof stockSort)}
                  className={`${inputCls} col-span-2 sm:col-span-3 sm:w-64`}
                >
                  <option value="low_first">Sort: Low stock first</option>
                  <option value="name_asc">Sort: Item name A to Z</option>
                  <option value="qty_desc">Sort: Quantity, highest to lowest</option>
                  <option value="qty_asc">Sort: Quantity, lowest to highest</option>
                </select>
              </div>

              <div className="-mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-1">
                {(["All", "Low Stock", "Normal"] as StatusFilter[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={statusFilter === s}
                    className={chip(statusFilter === s)}
                    onClick={() => setStatusFilter(s)}
                  >
                    {s}{" "}
                    <span className="ml-1 opacity-80">{statusCounts[s]}</span>
                  </button>
                ))}
                {filtersActive && (
                  <button
                    type="button"
                    className="min-h-[44px] shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-semibold text-[#365f68] underline"
                    onClick={resetFilters}
                  >
                    Reset filters
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {/* Lists (paging resets whenever the search or filters change) */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {view === "warehouses" ? (
            <DataList
              key={`wh|${search}|${listStatus}|${listSort}`}
              rows={filteredWarehouses}
              columns={warehouseColumns}
              rowKey={(w) => w.WH_ID}
              loading={warehouses.loading}
              error={warehouses.error}
              emptyText={search ? "No matching warehouses found." : "No warehouse records found."}
            />
          ) : (
            <DataList
              key={`st|${sq}|${whFilter}|${typeFilter}|${statusFilter}|${stockSort}`}
              rows={filteredStock}
              columns={stockColumns}
              rowKey={(s) => s.stock_id}
              loading={stock.loading}
              error={stock.error}
              emptyText={
                stock.data.length === 0
                  ? "No warehouse stock records found."
                  : "No matching stock records. Try changing your search or filters."
              }
            />
          )}
        </div>
      </div>

      {/* Add / edit warehouse pop-up */}
      {showForm && (
        <Modal
          size="sm"
          title={editing ? "Edit Warehouse" : "Add New Warehouse"}
          subtitle={editing ? `Warehouse ID #${editing.WH_ID}` : "Enter the warehouse information below."}
          onClose={closeForm}
          footer={
            <>
              <button type="button" className={btnSecondary} onClick={closeForm}>
                Cancel
              </button>
              <button
                type="submit"
                form="warehouse-form"
                className={btnPrimary}
                disabled={saving || !name.trim()}
              >
                {saving ? "Saving..." : editing ? "Save Changes" : "Save Warehouse"}
              </button>
            </>
          }
        >
          <form id="warehouse-form" onSubmit={saveWarehouse} className="grid gap-4">
            <Field label="Warehouse name *">
              <input
                type="text"
                required
                maxLength={255}
                placeholder="Enter warehouse name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label="Location">
              <input
                type="text"
                placeholder="Enter warehouse location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className={inputCls}
              />
            </Field>
            {formError && <FormError>{formError}</FormError>}
          </form>
        </Modal>
      )}

      {/* Edit reorder level pop-up */}
      {reorderRow && (
        <Modal
          size="sm"
          title="Edit Reorder Level"
          subtitle={`${reorderRow.item_name} · ${reorderRow.sku}`}
          onClose={() => setReorderRow(null)}
          footer={
            <>
              <button type="button" className={btnSecondary} onClick={() => setReorderRow(null)}>
                Cancel
              </button>
              <button type="submit" form="reorder-form" className={btnPrimary} disabled={savingReorder}>
                {savingReorder ? "Saving..." : "Save"}
              </button>
            </>
          }
        >
          <div className="mb-4 grid grid-cols-2 gap-4 rounded-xl bg-[#F2F7F8] p-4">
            <Info label="Warehouse">{reorderRow.warehouse_name}</Info>
            <Info label="On hand now">{reorderRow.quantity_on_hand.toLocaleString()}</Info>
          </div>
          <form id="reorder-form" onSubmit={saveReorder}>
            <Field
              label="Reorder level"
              hint="The item is flagged as Low Stock based on this number."
            >
              <input
                type="number"
                inputMode="numeric"
                min="0"
                step="1"
                required
                value={reorderValue}
                onChange={(e) => setReorderValue(e.target.value)}
                className={inputCls}
                autoFocus
              />
            </Field>
            {reorderError && <FormError>{reorderError}</FormError>}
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
