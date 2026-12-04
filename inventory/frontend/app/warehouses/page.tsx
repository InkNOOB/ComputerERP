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
type ListSort = "id" | "name_asc" | "name_desc";
type StockSort = "low_first" | "name_asc" | "qty_desc" | "qty_asc";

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
  const warehouses = useApiList<Warehouse>("/warehouses/", "Failed to load warehouse records.");
  const stock = useApiList<WarehouseStock>("/warehouses/stock", "Failed to load warehouse stock.");
  const { toast, notify } = useToast();

  const [view, setView] = useState<View>("warehouses");

  /* ---------- Warehouse list state ---------- */
  const [searchTerm, setSearchTerm] = useState("");
  const [listSort, setListSort] = useState<ListSort>("id");
  const [listStatus, setListStatus] = useState<ListStatus>("Active");
  const [detailsId, setDetailsId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Warehouse | null>(null);
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [confirm, setConfirm] = useState<ConfirmState>(null);

  /* ---------- Warehouse stock state ---------- */
  const [stockSearch, setStockSearch] = useState("");
  const [stockSort, setStockSort] = useState<StockSort>("low_first");
  const [whFilter, setWhFilter] = useState("All");
  const [typeFilter, setTypeFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("All");
  const [stockRow, setStockRow] = useState<WarehouseStock | null>(null);
  const [reorderValue, setReorderValue] = useState("");
  const [reorderError, setReorderError] = useState("");
  const [savingReorder, setSavingReorder] = useState(false);

  /* ---------- Totals (from the lists already loaded, no extra requests) ---------- */
  const stockReady = !stock.loading && !stock.error;
  const lowCount = stock.data.filter((s) => s.stock_status === "Low Stock").length;
  const totalUnits = stock.data.reduce((sum, s) => sum + s.quantity_on_hand, 0);
  const itemsStocked = new Set(stock.data.map((s) => s.im_id)).size;
  const activeWarehouses = warehouses.data.filter(isActive).length;

  const summaryItems = [
    { label: "Warehouses", value: warehouses.loading ? "-" : activeWarehouses, color: "text-[#1F3338]" },
    { label: "Items", value: stockReady ? itemsStocked.toLocaleString() : "-", color: "text-[#1F3338]" },
    { label: "Units", value: stockReady ? totalUnits.toLocaleString() : "-", color: "text-[#365f68]" },
    { label: "Low stock", value: stockReady ? lowCount : "-", color: lowCount > 0 ? "text-red-600" : "text-green-700" },
  ];

  // What is stored in each warehouse
  const summary = (whId: number) => {
    const rows = stock.data.filter((s) => s.wh_id === whId);
    return {
      items: rows.length,
      units: rows.reduce((sum, s) => sum + s.quantity_on_hand, 0),
      low: rows.filter((s) => s.stock_status === "Low Stock").length,
    };
  };

  /* ---------- Warehouse list ---------- */
  const search = searchTerm.trim().toLowerCase();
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
    Active: activeWarehouses,
    Archived: warehouses.data.length - activeWarehouses,
  };
  const detailsWh = warehouses.data.find((w) => w.WH_ID === detailsId) ?? null;

  function openAdd() {
    setEditing(null);
    setName("");
    setLocation("");
    setFormError("");
    setShowForm(true);
  }

  function openEdit(w: Warehouse) {
    setDetailsId(null);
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
      const response = await apiFetch(editing ? `/warehouses/${editing.WH_ID}` : "/warehouses/", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          warehouse_name: name.trim(),
          location: location.trim() || null,
        }),
      });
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
        setDetailsId(null);
        await warehouses.reload();
      },
    });
  }

  const alertsBadge = (whId: number) => {
    if (!stockReady) return "-";
    const { low } = summary(whId);
    return low > 0 ? <Badge tone="red">{low} low</Badge> : <Badge tone="green">All normal</Badge>;
  };
  const storedItems = (whId: number) => {
    if (!stockReady) return "-";
    const s = summary(whId);
    return s.items === 0 ? "Empty" : `${s.items} item${s.items === 1 ? "" : "s"}`;
  };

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
    { header: "Location", cell: (w) => w.Location || "-" },
    {
      header: "Status",
      cell: (w) => <Badge tone={isActive(w) ? "green" : "gray"}>{isActive(w) ? "Active" : "Archived"}</Badge>,
    },
    { header: "Stored items", cell: (w) => storedItems(w.WH_ID) },
    { header: "Total units", cell: (w) => (stockReady ? summary(w.WH_ID).units.toLocaleString() : "-") },
    { header: "Stock alerts", cell: (w) => alertsBadge(w.WH_ID) },
  ];

  const renderWarehouseCard = (w: Warehouse) => (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 text-base text-[#1F3338]">
          <span className="font-semibold">
            {w.Warehouse_Name}
            <Sub>{w.Location || "No location"}</Sub>
          </span>
        </div>
        <Badge tone={isActive(w) ? "green" : "gray"}>{isActive(w) ? "Active" : "Archived"}</Badge>
      </div>
      <div className="mt-2 flex items-center justify-between gap-3 text-sm text-[#4A656B]">
        <span>
          {storedItems(w.WH_ID)}
          {stockReady && ` · ${summary(w.WH_ID).units.toLocaleString()} units`}
        </span>
        {alertsBadge(w.WH_ID)}
      </div>
    </>
  );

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

  const statusCounts: Record<StatusFilter, number> = {
    All: stock.data.length,
    "Low Stock": lowCount,
    Normal: stock.data.length - lowCount,
  };
  const stockFiltersActive =
    sq !== "" || whFilter !== "All" || typeFilter !== "All" || statusFilter !== "All";

  function resetStockFilters() {
    setStockSearch("");
    setWhFilter("All");
    setTypeFilter("All");
    setStatusFilter("All");
  }

  function openStock(row: WarehouseStock) {
    setStockRow(row);
    setReorderValue(String(row.reorder_level));
    setReorderError("");
  }

  async function saveReorder(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!stockRow) return;
    const level = Number(reorderValue);
    if (reorderValue.trim() === "" || !Number.isSafeInteger(level) || level < 0) {
      setReorderError("Please enter a valid non-negative whole number.");
      return;
    }
    setSavingReorder(true);
    setReorderError("");
    try {
      const response = await apiFetch(`/orders/stock/${stockRow.stock_id}/reorder-level`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reorder_level: level }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(errorDetail(data, "Failed to update reorder level."));

      notify("Reorder level updated.");
      setStockRow(null);
      await stock.reload();
    } catch (err) {
      setReorderError(err instanceof Error ? err.message : "Failed to update reorder level.");
    } finally {
      setSavingReorder(false);
    }
  }

  const statusBadge = (s: WarehouseStock) => (
    <Badge tone={s.stock_status === "Low Stock" ? "red" : "green"}>{s.stock_status}</Badge>
  );

  const stockColumns: Column<WarehouseStock>[] = [
    { header: "Item", primary: true, cell: (s) => <ItemCell name={s.item_name} sku={s.sku} /> },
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
    { header: "Status", cell: statusBadge },
  ];

  const renderStockCard = (s: WarehouseStock) => (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 text-base text-[#1F3338]">
          <ItemCell name={s.item_name} sku={s.sku} />
        </div>
        {statusBadge(s)}
      </div>
      <div className="mt-2 flex items-end justify-between gap-3">
        <span
          className={`text-2xl font-bold tabular-nums ${
            s.stock_status === "Low Stock" ? "text-red-600" : "text-[#1F3338]"
          }`}
        >
          {s.quantity_on_hand.toLocaleString()}
          <span className="ml-1 text-sm font-medium text-[#4A656B]">on hand</span>
        </span>
        <span className="text-sm text-[#4A656B]">Reorder at {s.reorder_level.toLocaleString()}</span>
      </div>
      <p className="mt-2 text-[13px] text-[#4A656B]">
        {s.warehouse_name} · {typeLabel(s.item_type)}
      </p>
    </>
  );

  const tab = (active: boolean) =>
    `inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors sm:flex-none sm:px-5 ${
      active ? "bg-[#365f68] text-white shadow-sm" : "text-[#2B4D55] hover:bg-white"
    }`;

  return (
    <DashboardLayout title="Warehouses" description="">
      <div className="flex h-full min-h-0 flex-col gap-3">
        <div className="shrink-0 space-y-3">
          {/* Summary: one compact strip */}
          <section
            aria-label="Summary"
            className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[#DCE7EA] bg-[#DCE7EA] sm:grid-cols-4"
          >
            {summaryItems.map((item) => (
              <div key={item.label} className="bg-white px-3 py-2.5 sm:px-4">
                <p className="text-[13px] font-medium text-[#4A656B]">{item.label}</p>
                <p className={`text-xl font-bold tabular-nums sm:text-2xl ${item.color}`}>{item.value}</p>
              </div>
            ))}
          </section>

          {/* View switch + main action */}
          <div className="flex items-center justify-between gap-3">
            <div
              role="tablist"
              className="flex min-w-0 flex-1 gap-1 rounded-xl bg-[#F2F7F8] p-1 sm:flex-none"
            >
              <button
                type="button"
                role="tab"
                aria-selected={view === "warehouses"}
                className={tab(view === "warehouses")}
                onClick={() => setView("warehouses")}
              >
                Warehouses
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === "stock"}
                className={tab(view === "stock")}
                onClick={() => setView("stock")}
              >
                Stock
                {lowCount > 0 && (
                  <span className="whitespace-nowrap rounded-full bg-red-600 px-2 py-0.5 text-xs text-white">{lowCount} low</span>
                )}
              </button>
            </div>

            {view === "warehouses" && (
              <button type="button" className={btnPrimary} onClick={openAdd}>
                <span className="sm:hidden">+ Add</span>
                <span className="hidden sm:inline">+ Add Warehouse</span>
              </button>
            )}
          </div>

          {/* Search, filters and sort on one row */}
          {view === "warehouses" ? (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-[1fr_11rem_13rem]">
              <input
                type="search"
                aria-label="Search warehouses"
                placeholder="Search by warehouse name or location..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className={`${inputCls} col-span-2 lg:col-span-1`}
              />
              <select
                aria-label="Status"
                value={listStatus}
                onChange={(e) => setListStatus(e.target.value as ListStatus)}
                className={inputCls}
              >
                <option value="Active">Active ({listCounts.Active})</option>
                <option value="Archived">Archived ({listCounts.Archived})</option>
                <option value="All">Active and archived</option>
              </select>
              <select
                aria-label="Sort warehouses"
                value={listSort}
                onChange={(e) => setListSort(e.target.value as ListSort)}
                className={inputCls}
              >
                <option value="id">Sort: Oldest first</option>
                <option value="name_asc">Sort: Name A to Z</option>
                <option value="name_desc">Sort: Name Z to A</option>
              </select>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-[1fr_11rem_10rem_10rem_13rem]">
                <input
                  type="search"
                  aria-label="Search stock"
                  placeholder="Search by item name or SKU..."
                  value={stockSearch}
                  onChange={(e) => setStockSearch(e.target.value)}
                  className={`${inputCls} col-span-2 lg:col-span-1`}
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
                      {w.Warehouse_Name}
                      {isActive(w) ? "" : " (Archived)"}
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
                  aria-label="Stock status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                  className={inputCls}
                >
                  <option value="All">All Status ({statusCounts.All})</option>
                  <option value="Low Stock">Low Stock ({statusCounts["Low Stock"]})</option>
                  <option value="Normal">Normal ({statusCounts.Normal})</option>
                </select>
                <select
                  aria-label="Sort stock"
                  value={stockSort}
                  onChange={(e) => setStockSort(e.target.value as StockSort)}
                  className={inputCls}
                >
                  <option value="low_first">Sort: Low stock first</option>
                  <option value="name_asc">Sort: Item name A to Z</option>
                  <option value="qty_desc">Sort: Quantity, high to low</option>
                  <option value="qty_asc">Sort: Quantity, low to high</option>
                </select>
              </div>
              {stockFiltersActive && (
                <button
                  type="button"
                  className="text-sm font-semibold text-[#365f68] underline"
                  onClick={resetStockFilters}
                >
                  Reset filters
                </button>
              )}
            </>
          )}
        </div>

        {/* Lists: click a row or card to open it (paging resets whenever the search or filters change) */}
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
              actionPosition="end"
              onRowClick={(w) => setDetailsId(w.WH_ID)}
              renderCard={renderWarehouseCard}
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
              actionPosition="end"
              onRowClick={openStock}
              renderCard={renderStockCard}
            />
          )}
        </div>
      </div>

      {/* Warehouse details pop-up */}
      {detailsWh && (
        <Modal
          size="sm"
          title={detailsWh.Warehouse_Name}
          subtitle={`Warehouse ID #${detailsWh.WH_ID}`}
          onClose={() => setDetailsId(null)}
          footer={
            <>
              <button
                type="button"
                className={isActive(detailsWh) ? btnSecondary : btnPrimary}
                onClick={() => askToggle(detailsWh)}
              >
                {isActive(detailsWh) ? "Archive" : "Restore"}
              </button>
              <button type="button" className={btnPrimary} onClick={() => openEdit(detailsWh)}>
                Edit
              </button>
            </>
          }
        >
          <div className="space-y-4">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
              <Info label="Location">{detailsWh.Location || "-"}</Info>
              <Info label="Status">
                <Badge tone={isActive(detailsWh) ? "green" : "gray"}>
                  {isActive(detailsWh) ? "Active" : "Archived"}
                </Badge>
              </Info>
            </dl>
            <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#F2F7F8] p-3 text-center">
              <div>
                <p className="text-[13px] font-medium text-[#4A656B]">Items</p>
                <p className="mt-0.5 text-xl font-bold tabular-nums text-[#1F3338]">
                  {stockReady ? summary(detailsWh.WH_ID).items : "-"}
                </p>
              </div>
              <div>
                <p className="text-[13px] font-medium text-[#4A656B]">Units</p>
                <p className="mt-0.5 text-xl font-bold tabular-nums text-[#365f68]">
                  {stockReady ? summary(detailsWh.WH_ID).units.toLocaleString() : "-"}
                </p>
              </div>
              <div>
                <p className="text-[13px] font-medium text-[#4A656B]">Low stock</p>
                <p
                  className={`mt-0.5 text-xl font-bold tabular-nums ${
                    stockReady && summary(detailsWh.WH_ID).low > 0 ? "text-red-600" : "text-green-700"
                  }`}
                >
                  {stockReady ? summary(detailsWh.WH_ID).low : "-"}
                </p>
              </div>
            </div>
          </div>
        </Modal>
      )}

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

      {/* Stock details pop-up (the reorder level is edited right here) */}
      {stockRow && (
        <Modal
          size="sm"
          title="Stock Details"
          subtitle={`${stockRow.item_name} · ${stockRow.sku}`}
          onClose={() => setStockRow(null)}
          footer={
            <>
              <button type="button" className={btnSecondary} onClick={() => setStockRow(null)}>
                Cancel
              </button>
              <button type="submit" form="reorder-form" className={btnPrimary} disabled={savingReorder}>
                {savingReorder ? "Saving..." : "Save reorder level"}
              </button>
            </>
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-x-4 gap-y-4 rounded-xl bg-[#F2F7F8] p-4">
              <Info label="Warehouse">{stockRow.warehouse_name}</Info>
              <Info label="Type">{typeLabel(stockRow.item_type)}</Info>
              <Info label="On hand now">{stockRow.quantity_on_hand.toLocaleString()}</Info>
              <Info label="Status">{statusBadge(stockRow)}</Info>
            </div>
            <form id="reorder-form" onSubmit={saveReorder}>
              <Field label="Reorder level" hint="The item is flagged as Low Stock based on this number.">
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  required
                  value={reorderValue}
                  onChange={(e) => setReorderValue(e.target.value)}
                  className={inputCls}
                />
              </Field>
              {reorderError && <FormError>{reorderError}</FormError>}
            </form>
          </div>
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
