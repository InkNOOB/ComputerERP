"use client";

import { useCallback, useEffect, useState } from "react";
import DashboardLayout from "../../components/dashboardlayout";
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
  btnDanger,
  btnPrimary,
  btnSecondary,
  errorDetail,
  inputCls,
  useToast,
  type Column,
} from "@/components/erp-ui";

interface Warehouse {
  WH_ID: number;
  Warehouse_Name: string;
  Location: string | null;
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

/* Rounded tab style (segmented control) */
const tabCls = (active: boolean) =>
  `inline-flex min-h-[44px] flex-1 items-center justify-center rounded-lg px-5 text-sm font-semibold transition-colors sm:flex-none ${
    active
      ? "bg-[#365f68] text-white shadow-sm"
      : "text-[#2B4D55] hover:bg-white"
  }`;

export default function WarehousesPage() {
  const { toast, notify } = useToast();

  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  // Warehouse Management views
  const [activeView, setActiveView] = useState<"list" | "stock">("list");

  // Warehouse Stock states
  const [warehouseStock, setWarehouseStock] = useState<WarehouseStock[]>([]);
  const [stockLoading, setStockLoading] = useState(false);
  const [stockError, setStockError] = useState("");

  // Warehouse Stock Search and Filters
  const [stockSearchTerm, setStockSearchTerm] = useState("");
  const [selectedStockWarehouse, setSelectedStockWarehouse] = useState("All");
  const [selectedItemType, setSelectedItemType] = useState("All");
  const [selectedStockStatus, setSelectedStockStatus] = useState("All");
  const [showFilters, setShowFilters] = useState(false); // phones only: collapse filters to save space

  // Edit Reorder Level states
  const [editingStockId, setEditingStockId] = useState<number | null>(null);
  const [editReorderLevel, setEditReorderLevel] = useState("");
  const [savingReorderLevel, setSavingReorderLevel] = useState(false);
  const [reorderError, setReorderError] = useState("");

  // Add Warehouse states
  const [showForm, setShowForm] = useState(false);
  const [warehouseName, setWarehouseName] = useState("");
  const [location, setLocation] = useState("");
  const [saving, setSaving] = useState(false);

  // Edit Warehouse states
  const [showEditForm, setShowEditForm] = useState(false);
  const [selectedWarehouse, setSelectedWarehouse] =
    useState<Warehouse | null>(null);
  const [editWarehouseName, setEditWarehouseName] = useState("");
  const [editLocation, setEditLocation] = useState("");

  // Pop-up form errors + delete confirmation
  const [formError, setFormError] = useState("");
  const [warehouseToDelete, setWarehouseToDelete] =
    useState<Warehouse | null>(null);

  // Fetch warehouse records
const fetchWarehouses = useCallback(async () => {
  try {
    setError("");

    const response = await apiFetch("/warehouses/");

    if (!response.ok) {
      throw new Error("Failed to load warehouse records.");
    }

    const data: Warehouse[] = await response.json();
    setWarehouses(data);
  } catch (err) {
    setError(err instanceof Error ? err.message : "Something went wrong.");
  } finally {
    setLoading(false);
  }
}, []);

useEffect(() => {
  fetchWarehouses();
}, [fetchWarehouses]);

  // Fetch Warehouse Stock records
  async function fetchWarehouseStock() {
    try {
      setStockLoading(true);
      setStockError("");

      const response = await apiFetch("/warehouses/stock");

      if (!response.ok) {
        throw new Error("Failed to load warehouse stock.");
      }

      const data: WarehouseStock[] = await response.json();
      setWarehouseStock(data);
    } catch (err) {
      setStockError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setStockLoading(false);
    }
  }

  useEffect(() => {
    fetchWarehouses();
  }, []);

  // Open / close the Reorder Level pop-up
  function handleOpenReorder(stock: WarehouseStock) {
    setEditingStockId(stock.stock_id);
    setEditReorderLevel(String(stock.reorder_level));
    setReorderError("");
    setStockError("");
  }

  function handleCancelReorder() {
    setEditingStockId(null);
    setEditReorderLevel("");
    setReorderError("");
    setStockError("");
  }

  // Update Reorder Level
  async function handleUpdateReorderLevel(stockId: number) {
    const reorderLevel = Number(editReorderLevel);

    if (
      editReorderLevel.trim() === "" ||
      !Number.isSafeInteger(reorderLevel) ||
      reorderLevel < 0
    ) {
      setReorderError("Please enter a valid non-negative whole number.");
      return;
    }

    try {
      setSavingReorderLevel(true);
      setReorderError("");

      const response = await apiFetch(
        `/orders/stock/${stockId}/reorder-level`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            reorder_level: reorderLevel,
          }),
        }
      );

      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(errorDetail(result, "Failed to update reorder level."));
      }

      await fetchWarehouseStock();

      setEditingStockId(null);
      setEditReorderLevel("");
      notify("Reorder level updated.");
    } catch (err) {
      setReorderError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setSavingReorderLevel(false);
    }
  }

  // Add Warehouse
  async function handleAddWarehouse(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!warehouseName.trim()) {
      setFormError("Warehouse name is required.");
      return;
    }

    try {
      setSaving(true);
      setFormError("");

      const response = await apiFetch("/warehouses/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          warehouse_name: warehouseName.trim(),
          location: location.trim() || null,
        }),
      });

      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(errorDetail(result, "Failed to add warehouse."));
      }

      const newWarehouse: Warehouse = await response.json();

      setWarehouses((previous) => [...previous, newWarehouse]);
      setWarehouseName("");
      setLocation("");
      setShowForm(false);
      notify("Warehouse added.");
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  }

  // Open Edit Warehouse pop-up
  function handleEditClick(warehouse: Warehouse) {
    setShowForm(false);
    setSelectedWarehouse(warehouse);
    setEditWarehouseName(warehouse.Warehouse_Name);
    setEditLocation(warehouse.Location || "");
    setShowEditForm(true);
    setError("");
    setFormError("");
  }

  // Save Edit Warehouse
  async function handleUpdateWarehouse(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!selectedWarehouse || !editWarehouseName.trim()) {
      return;
    }

    try {
      setSaving(true);
      setFormError("");

      const response = await apiFetch(
        `/warehouses/${selectedWarehouse.WH_ID}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            warehouse_name: editWarehouseName.trim(),
            location: editLocation.trim() || null,
          }),
        }
      );

      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(errorDetail(result, "Failed to update warehouse."));
      }

      const updatedWarehouse: Warehouse = await response.json();

      setWarehouses((previous) =>
        previous.map((warehouse) =>
          warehouse.WH_ID === updatedWarehouse.WH_ID
            ? updatedWarehouse
            : warehouse
        )
      );

      handleCancelEdit();
      notify("Warehouse updated.");
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  }

  // Delete Warehouse (called after the user confirms in the ConfirmDialog).
  // Throws on failure so the dialog can show the error.
  async function handleDeleteWarehouse(warehouse: Warehouse) {
    const response = await apiFetch(`/warehouses/${warehouse.WH_ID}`, {
      method: "DELETE",
    });

    if (!response.ok) {
      const result = await response.json().catch(() => null);
      throw new Error(errorDetail(result, "Failed to delete warehouse."));
    }

    setWarehouses((previous) =>
      previous.filter((item) => item.WH_ID !== warehouse.WH_ID)
    );
    notify(`"${warehouse.Warehouse_Name}" deleted.`);
  }

  // Cancel Edit Warehouse
  function handleCancelEdit() {
    setShowEditForm(false);
    setSelectedWarehouse(null);
    setEditWarehouseName("");
    setEditLocation("");
    setFormError("");
  }

  // Close Add Warehouse form
  function handleCancelAdd() {
    setShowForm(false);
    setWarehouseName("");
    setLocation("");
    setError("");
    setFormError("");
  }

  // Filter Warehouse records
  const filteredWarehouses = warehouses.filter((warehouse) => {
    const search = searchTerm.toLowerCase().replace(/\s/g, "");

    const name = warehouse.Warehouse_Name.toLowerCase().replace(/\s/g, "");

    const warehouseLocation = (warehouse.Location || "")
      .toLowerCase()
      .replace(/\s/g, "");

    return name.includes(search) || warehouseLocation.includes(search);
  });

  // Filter Warehouse Stock records
  const filteredWarehouseStock = warehouseStock.filter((stock) => {
    const search = stockSearchTerm.toLowerCase().trim();

    const matchesSearch =
      stock.item_name.toLowerCase().includes(search) ||
      stock.sku.toLowerCase().includes(search);

    const matchesWarehouse =
      selectedStockWarehouse === "All" ||
      String(stock.wh_id) === selectedStockWarehouse;

    const matchesItemType =
      selectedItemType === "All" || stock.item_type === selectedItemType;

    const matchesStockStatus =
      selectedStockStatus === "All" ||
      stock.stock_status === selectedStockStatus;

    return (
      matchesSearch &&
      matchesWarehouse &&
      matchesItemType &&
      matchesStockStatus
    );
  });

  const activeFilterCount = [
    selectedStockWarehouse,
    selectedItemType,
    selectedStockStatus,
  ].filter((value) => value !== "All").length;

  const editingStock =
    editingStockId === null
      ? undefined
      : warehouseStock.find((s) => s.stock_id === editingStockId);

  /* ---------- Table / card columns ---------- */
  const warehouseColumns: Column<Warehouse>[] = [
    {
      header: "Warehouse",
      primary: true,
      cell: (w) => (
        <span className="font-semibold">
          {w.Warehouse_Name}
          <Sub>ID {w.WH_ID}</Sub>
        </span>
      ),
    },
    {
      header: "Actions",
      action: true,
      cell: (w) => (
        <div className="flex gap-2 [&>button]:flex-1 md:[&>button]:flex-none">
          <button
            type="button"
            onClick={() => handleEditClick(w)}
            className={btnSecondary}
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => setWarehouseToDelete(w)}
            className={btnDanger}
          >
            Delete
          </button>
        </div>
      ),
    },
    {
      header: "Location",
      wide: true,
      cell: (w) => w.Location || "—",
    },
  ];

  const stockColumns: Column<WarehouseStock>[] = [
    {
      header: "Item",
      primary: true,
      cell: (s) => <ItemCell name={s.item_name} sku={s.sku} />,
    },
    {
      header: "Actions",
      action: true,
      cell: (s) => (
        <button
          type="button"
          onClick={() => handleOpenReorder(s)}
          className={btnSecondary}
        >
          Edit
        </button>
      ),
    },
    { header: "Item Type", cell: (s) => s.item_type || "—" },
    { header: "Warehouse", cell: (s) => s.warehouse_name },
    {
      header: "Quantity",
      cell: (s) => <span className="font-semibold">{s.quantity_on_hand}</span>,
    },
    { header: "Reorder Level", cell: (s) => s.reorder_level },
    {
      header: "Status",
      cell: (s) => (
        <Badge tone={s.stock_status === "Low Stock" ? "red" : "green"}>
          {s.stock_status}
        </Badge>
      ),
    },
  ];

  return (
    <DashboardLayout
      title="Warehouses"
      description="Manage your warehouse locations and storage areas."
    >
      <div className="rounded-2xl border border-[#DCE7EA] bg-white p-4 sm:p-6">
        {/* Warehouse View Navigation */}
        <div
          role="tablist"
          className="mb-4 flex w-full gap-1 rounded-xl bg-[#F2F7F8] p-1 sm:inline-flex sm:w-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeView === "list"}
            onClick={() => {
              setActiveView("list");
              setError("");
            }}
            className={tabCls(activeView === "list")}
          >
            Warehouse List
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeView === "stock"}
            onClick={() => {
              setActiveView("stock");
              fetchWarehouseStock();
              setShowForm(false);
              setShowEditForm(false);
              setError("");
            }}
            className={tabCls(activeView === "stock")}
          >
            Warehouse Stock
          </button>
        </div>

        {/* ================= WAREHOUSE LIST ================= */}
        {activeView === "list" && (
          <>
            {/* Search + Add on one row */}
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by warehouse name or location..."
                aria-label="Search warehouses"
                className={`${inputCls} sm:max-w-md`}
              />

              <button
                type="button"
                onClick={() => {
                  setShowEditForm(false);
                  setSelectedWarehouse(null);
                  setShowForm(true);
                  setError("");
                  setFormError("");
                }}
                className={btnPrimary}
              >
                + Add Warehouse
              </button>
            </div>

            <DataList
              rows={filteredWarehouses}
              columns={warehouseColumns}
              rowKey={(w) => w.WH_ID}
              loading={loading}
              error={error}
              emptyText={
                searchTerm.trim()
                  ? "No matching warehouses found."
                  : "No warehouse records found."
              }
              actionPosition="start"
            />
          </>
        )}

        {/* ================= WAREHOUSE STOCK ================= */}
        {activeView === "stock" && (
          <div>
            {/* Search (+ Filters toggle on phones) */}
            <div className="mb-3 flex gap-2">
              <input
                type="text"
                value={stockSearchTerm}
                onChange={(e) => setStockSearchTerm(e.target.value)}
                placeholder="Search by item name or SKU..."
                aria-label="Search stock by item name or SKU"
                className={`${inputCls} flex-1`}
              />
              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                aria-expanded={showFilters}
                className={`${btnSecondary} md:hidden`}
              >
                Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
              </button>
            </div>

            {/* Filters: always visible on desktop, collapsible on phones */}
            <div
              className={`${
                showFilters ? "grid" : "hidden"
              } mb-4 gap-3 sm:grid-cols-3 md:grid md:grid-cols-[1fr_1fr_1fr_auto] md:items-end`}
            >
              <Field label="Warehouse">
                <select
                  value={selectedStockWarehouse}
                  onChange={(e) => setSelectedStockWarehouse(e.target.value)}
                  className={inputCls}
                >
                  <option value="All">All Warehouses</option>
                  {warehouses.map((warehouse) => (
                    <option
                      key={warehouse.WH_ID}
                      value={String(warehouse.WH_ID)}
                    >
                      {warehouse.Warehouse_Name}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Item Type">
                <select
                  value={selectedItemType}
                  onChange={(e) => setSelectedItemType(e.target.value)}
                  className={inputCls}
                >
                  <option value="All">All Types</option>
                  <option value="Raw">Raw Materials</option>
                  <option value="Finished">Finished Goods</option>
                </select>
              </Field>

              <Field label="Stock Status">
                <select
                  value={selectedStockStatus}
                  onChange={(e) => setSelectedStockStatus(e.target.value)}
                  className={inputCls}
                >
                  <option value="All">All Status</option>
                  <option value="Normal">Normal</option>
                  <option value="Low Stock">Low Stock</option>
                </select>
              </Field>

              <button
                type="button"
                onClick={() => {
                  setStockSearchTerm("");
                  setSelectedStockWarehouse("All");
                  setSelectedItemType("All");
                  setSelectedStockStatus("All");
                }}
                className={`${btnSecondary} w-full md:w-auto`}
              >
                Reset Filters
              </button>
            </div>

            <DataList
              rows={filteredWarehouseStock}
              columns={stockColumns}
              rowKey={(s) => s.stock_id}
              loading={stockLoading}
              error={stockError}
              emptyText={
                warehouseStock.length === 0
                  ? "No warehouse stock records found."
                  : "No matching stock records found. Try changing your search or filters."
              }
              actionPosition="start"
            />
          </div>
        )}
      </div>

      {/* ================= POP-UPS ================= */}

      {/* Add Warehouse */}
      {showForm && (
        <Modal
          title="Add Warehouse"
          subtitle="Register a new warehouse location."
          onClose={() => {
            if (!saving) handleCancelAdd();
          }}
          footer={
            <>
              <button
                type="button"
                onClick={handleCancelAdd}
                disabled={saving}
                className={btnSecondary}
              >
                Cancel
              </button>
              <button
                type="submit"
                form="add-warehouse-form"
                disabled={saving || !warehouseName.trim()}
                className={btnPrimary}
              >
                {saving ? "Saving..." : "Save Warehouse"}
              </button>
            </>
          }
        >
          <form
            id="add-warehouse-form"
            onSubmit={handleAddWarehouse}
            className="space-y-4"
          >
            <Field label="Warehouse Name *">
              <input
                type="text"
                value={warehouseName}
                onChange={(e) => setWarehouseName(e.target.value)}
                placeholder="Enter warehouse name"
                required
                maxLength={255}
                className={inputCls}
              />
            </Field>

            <Field label="Location">
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Enter warehouse location"
                className={inputCls}
              />
            </Field>

            {formError && <FormError>{formError}</FormError>}
          </form>
        </Modal>
      )}

      {/* Edit Warehouse */}
      {showEditForm && selectedWarehouse && (
        <Modal
          title="Edit Warehouse"
          subtitle={`Warehouse ID: ${selectedWarehouse.WH_ID}`}
          onClose={() => {
            if (!saving) handleCancelEdit();
          }}
          footer={
            <>
              <button
                type="button"
                onClick={handleCancelEdit}
                disabled={saving}
                className={btnSecondary}
              >
                Cancel
              </button>
              <button
                type="submit"
                form="edit-warehouse-form"
                disabled={saving || !editWarehouseName.trim()}
                className={btnPrimary}
              >
                {saving ? "Updating..." : "Save Changes"}
              </button>
            </>
          }
        >
          <form
            id="edit-warehouse-form"
            onSubmit={handleUpdateWarehouse}
            className="space-y-4"
          >
            <Field label="Warehouse Name *">
              <input
                type="text"
                value={editWarehouseName}
                onChange={(e) => setEditWarehouseName(e.target.value)}
                placeholder="Enter warehouse name"
                required
                maxLength={255}
                className={inputCls}
              />
            </Field>

            <Field label="Location">
              <input
                type="text"
                value={editLocation}
                onChange={(e) => setEditLocation(e.target.value)}
                placeholder="Enter warehouse location"
                className={inputCls}
              />
            </Field>

            {formError && <FormError>{formError}</FormError>}
          </form>
        </Modal>
      )}

      {/* Edit Reorder Level */}
      {editingStockId !== null && editingStock && (
        <Modal
          size="sm"
          title="Edit Reorder Level"
          subtitle={`${editingStock.item_name} (${editingStock.sku})`}
          onClose={() => {
            if (!savingReorderLevel) handleCancelReorder();
          }}
          footer={
            <>
              <button
                type="button"
                onClick={handleCancelReorder}
                disabled={savingReorderLevel}
                className={btnSecondary}
              >
                Cancel
              </button>
              <button
                type="submit"
                form="reorder-level-form"
                disabled={savingReorderLevel}
                className={btnPrimary}
              >
                {savingReorderLevel ? "Saving..." : "Save"}
              </button>
            </>
          }
        >
          <form
            id="reorder-level-form"
            onSubmit={(e) => {
              e.preventDefault();
              handleUpdateReorderLevel(editingStock.stock_id);
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-2 gap-4 rounded-xl bg-[#F2F7F8] p-4">
              <Info label="Warehouse">{editingStock.warehouse_name}</Info>
              <Info label="Quantity on hand">
                {editingStock.quantity_on_hand}
              </Info>
            </div>

            <Field label="Reorder Level" hint="Enter a whole number (0 or higher).">
              <input
                type="number"
                min="0"
                step="1"
                value={editReorderLevel}
                onChange={(e) => setEditReorderLevel(e.target.value)}
                className={inputCls}
              />
            </Field>

            {reorderError && <FormError>{reorderError}</FormError>}
          </form>
        </Modal>
      )}

      {/* Delete confirmation */}
      {warehouseToDelete && (
        <ConfirmDialog
          title="Delete Warehouse"
          message={`Are you sure you want to delete "${warehouseToDelete.Warehouse_Name}"?`}
          confirmLabel="Delete"
          onCancel={() => setWarehouseToDelete(null)}
          onConfirm={async () => {
            await handleDeleteWarehouse(warehouseToDelete);
            setWarehouseToDelete(null);
          }}
        />
      )}

      <Toast toast={toast} />
    </DashboardLayout>
  );
}
