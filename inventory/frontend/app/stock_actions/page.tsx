"use client";

import Select, { StylesConfig } from "react-select";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  ClipboardList,
} from "lucide-react";
import DashboardLayout from "@/components/dashboardlayout";
import { apiFetch } from "@/lib/api";
import {
  Field,
  FormError,
  Modal,
  StateMessage,
  Toast,
  btnPrimary,
  btnSecondary,
  inputCls,
  useToast,
} from "@/components/erp-ui";

type StockAction = "stock-in" | "stock-out" | "adjustment" | "transfer";

type Item = {
  IM_ID: number;
  SKU: string;
  Item_Name: string;
  ItemType: string | null;
  status: string | null;
  unit_of_measure: string | null;
};

type Warehouse = {
  WH_ID: number;
  Warehouse_Name: string;
  Location: string | null;
  status?: string | null;
};

// Reusable dropdown styles (44px high, 16px text so phones do not zoom in)
const selectStyles: StylesConfig<any, false> = {
  control: (base, state) => ({
    ...base,
    minHeight: "44px",
    borderColor: state.isFocused ? "#365f68" : "#B9CDD2",
    borderRadius: "8px",
    boxShadow: state.isFocused ? "0 0 0 2px rgba(54,95,104,0.2)" : "none",
    backgroundColor: "#FFFFFF",
    "&:hover": {
      borderColor: "#365f68",
    },
  }),

  // The menu is drawn on top of the pop-up so it is never clipped or scrolled inside it
  menuPortal: (base) => ({
    ...base,
    zIndex: 9999,
  }),

  menu: (base) => ({
    ...base,
    backgroundColor: "#FFFFFF",
  }),

  menuList: (base) => ({
    ...base,
    backgroundColor: "#FFFFFF",
    maxHeight: "240px",
  }),

  option: (base, state) => ({
    ...base,
    fontSize: "15px",
    padding: "10px 12px",
    color: state.isSelected ? "#FFFFFF" : "#1F3338",
    backgroundColor: state.isSelected
      ? "#365f68"
      : state.isFocused
      ? "#E5F0F1"
      : "#FFFFFF",
    cursor: "pointer",
  }),

  singleValue: (base) => ({
    ...base,
    color: "#1F3338",
    fontSize: "16px",
  }),

  input: (base) => ({
    ...base,
    color: "#1F3338",
    fontSize: "16px",
  }),

  placeholder: (base) => ({
    ...base,
    color: "#4A656B",
    fontSize: "16px",
  }),

  dropdownIndicator: (base) => ({
    ...base,
    color: "#4A656B",
  }),

  clearIndicator: (base) => ({
    ...base,
    color: "#4A656B",
  }),
};

/** Same text the page always showed for backend errors (validation lists, plain text, or a message). */
function apiErrorMessage(data: any, fallback: string): string {
  const detail = data?.detail;

  return Array.isArray(detail)
    ? detail
        .map((item: { msg?: string }) => item.msg)
        .filter(Boolean)
        .join(", ")
    : typeof detail === "string"
    ? detail
    : data?.message || fallback;
}

const warehouseLabel = (warehouse: Warehouse) =>
  warehouse.Location
    ? `${warehouse.Warehouse_Name} - ${warehouse.Location}`
    : warehouse.Warehouse_Name;

/* ---------- Small pieces shared by the four forms ---------- */
function ItemSelect({
  items,
  value,
  onChange,
}: {
  items: Item[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Select
      options={items}
      getOptionLabel={(item) =>
        `${item.SKU} - ${item.Item_Name}${item.ItemType ? ` (${item.ItemType})` : ""}`
      }
      getOptionValue={(item) => String(item.IM_ID)}
      value={items.find((item) => String(item.IM_ID) === value) ?? null}
      onChange={(selectedOption) =>
        onChange(selectedOption ? String(selectedOption.IM_ID) : "")
      }
      isClearable
      placeholder="Search or choose an item..."
      noOptionsMessage={() => "No item found"}
      styles={selectStyles}
      menuPortalTarget={typeof document !== "undefined" ? document.body : null}
      menuPosition="fixed"
    />
  );
}

function WarehouseSelect({
  warehouses,
  value,
  onChange,
  placeholder = "Search or choose a warehouse...",
}: {
  warehouses: Warehouse[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <Select
      options={warehouses}
      getOptionLabel={warehouseLabel}
      getOptionValue={(warehouse) => String(warehouse.WH_ID)}
      value={warehouses.find((warehouse) => String(warehouse.WH_ID) === value) ?? null}
      onChange={(selectedOption) =>
        onChange(selectedOption ? String(selectedOption.WH_ID) : "")
      }
      isClearable
      placeholder={placeholder}
      noOptionsMessage={() => "No warehouse found"}
      styles={selectStyles}
      menuPortalTarget={typeof document !== "undefined" ? document.body : null}
      menuPosition="fixed"
    />
  );
}

/** One form pop-up: one column on phones, two on larger screens. The Save button sits in the footer. */
function ActionModal({
  title,
  subtitle,
  formId,
  submitting,
  error,
  onSubmit,
  onClose,
  children,
}: {
  title: string;
  subtitle: string;
  formId: string;
  submitting: boolean;
  error: string;
  onSubmit: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Modal
      size="md"
      title={title}
      subtitle={subtitle}
      onClose={() => {
        if (!submitting) onClose();
      }}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className={btnSecondary}
          >
            Cancel
          </button>
          <button
            type="submit"
            form={formId}
            disabled={submitting}
            className={btnPrimary}
          >
            {submitting ? "Processing..." : "Save Transaction"}
          </button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
        {error && <FormError>{error}</FormError>}
      </form>
    </Modal>
  );
}

const actionTiles: {
  id: StockAction;
  label: string;
  description: string;
  Icon: typeof ArrowDownToLine;
  iconCls: string;
}[] = [
  {
    id: "stock-in",
    label: "Stock In",
    description: "Record items received from Procurement or Production.",
    Icon: ArrowDownToLine,
    iconCls: "bg-green-100 text-green-800",
  },
  {
    id: "stock-out",
    label: "Stock Out",
    description: "Release items for Sales, Production or other use.",
    Icon: ArrowUpFromLine,
    iconCls: "bg-red-100 text-red-800",
  },
  {
    id: "adjustment",
    label: "Adjustment",
    description: "Correct the stock to match a physical count.",
    Icon: ClipboardList,
    iconCls: "bg-yellow-100 text-yellow-800",
  },
  {
    id: "transfer",
    label: "Transfer",
    description: "Move items from one warehouse to another.",
    Icon: ArrowLeftRight,
    iconCls: "bg-blue-100 text-blue-800",
  },
];

export default function StockActionsPage() {
  const { toast, notify } = useToast();

  const [activeAction, setActiveAction] =
    useState<StockAction | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);

  const [items, setItems] = useState<Item[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Stock In form states
  const [selectedItem, setSelectedItem] = useState("");
  const [selectedWarehouse, setSelectedWarehouse] = useState("");
  const [quantity, setQuantity] = useState("");
  const [reorderLevel, setReorderLevel] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [remarks, setRemarks] = useState("");

  // Stock Out form states
  const [stockOutItem, setStockOutItem] = useState("");
  const [stockOutWarehouse, setStockOutWarehouse] = useState("");
  const [stockOutQuantity, setStockOutQuantity] = useState("");
  const [releasePurpose, setReleasePurpose] = useState("");
  const [stockOutReferenceNo, setStockOutReferenceNo] = useState("");
  const [stockOutRemarks, setStockOutRemarks] = useState("");

  // Adjustment form states
  const [adjustmentItem, setAdjustmentItem] = useState("");
  const [adjustmentWarehouse, setAdjustmentWarehouse] = useState("");
  const [physicalCount, setPhysicalCount] = useState("");
  const [adjustmentReason, setAdjustmentReason] = useState("");
  const [adjustmentReferenceNo, setAdjustmentReferenceNo] = useState("");
  const [adjustmentRemarks, setAdjustmentRemarks] = useState("");

  // Transfer form states
  const [transferItem, setTransferItem] = useState("");
  const [sourceWarehouse, setSourceWarehouse] = useState("");
  const [destinationWarehouse, setDestinationWarehouse] = useState("");
  const [transferQuantity, setTransferQuantity] = useState("");
  const [transferReferenceNo, setTransferReferenceNo] = useState("");
  const [transferRemarks, setTransferRemarks] = useState("");

  // Submission states
  const [stockOutSubmitting, setStockOutSubmitting] = useState(false);
  const [stockInSubmitting, setStockInSubmitting] = useState(false);
  const [adjustmentSubmitting, setAdjustmentSubmitting] = useState(false);
  const [transferSubmitting, setTransferSubmitting] = useState(false);

  // Shown inside the pop-up (it used to appear behind it, where nobody could see it)
  const [transactionError, setTransactionError] = useState("");

  // Load items and warehouses
  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        setError("");

        const [itemResponse, warehouseResponse] = await Promise.all([
          apiFetch("/item_master/"),
          apiFetch("/warehouses/"),
        ]);

        if (!itemResponse.ok || !warehouseResponse.ok) {
          throw new Error("Unable to load inventory data.");
        }

        const itemData: Item[] = await itemResponse.json();
        const warehouseData: Warehouse[] =
          await warehouseResponse.json();

        setItems(
          itemData.filter(
            (item) => item.status?.toLowerCase() === "active"
          )
        );

        // Archived warehouses cannot be chosen for new stock work
        setWarehouses(
          warehouseData.filter(
            (warehouse) => (warehouse.status ?? "Active") === "Active"
          )
        );
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Something went wrong while loading data."
        );
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, []);

  const closeModal = () => {
    setIsModalOpen(false);
    setActiveAction(null);
  };

  // Handle Stock In transaction
  const handleStockInSubmit = async () => {
    setTransactionError("");

    if (!selectedItem || !selectedWarehouse || !quantity) {
      setTransactionError("Please complete all required fields.");
      return;
    }

    const parsedQuantity = Number(quantity);

    if (!Number.isInteger(parsedQuantity) || parsedQuantity <= 0) {
      setTransactionError("Quantity must be a positive whole number.");
      return;
    }

    let parsedReorderLevel: number | null = null;

    if (reorderLevel.trim() !== "") {
      parsedReorderLevel = Number(reorderLevel);

      if (
        !Number.isInteger(parsedReorderLevel) ||
        parsedReorderLevel < 0
      ) {
        setTransactionError(
          "Reorder level must be a non-negative whole number."
        );
        return;
      }
    }

    try {
      setStockInSubmitting(true);

      const response = await apiFetch("/stock_actions/stock-in", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          im_id: Number(selectedItem),
          wh_id: Number(selectedWarehouse),
          actual_quantity: parsedQuantity,
          reorder_level: parsedReorderLevel,
          reference_no: referenceNo.trim() || null,
          remarks: remarks.trim() || null,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          apiErrorMessage(data, "Unable to process stock-in transaction.")
        );
      }

      notify(data.message || "Stock-in transaction completed successfully.");

      // Clear Stock In form
      setSelectedItem("");
      setSelectedWarehouse("");
      setQuantity("");
      setReorderLevel("");
      setReferenceNo("");
      setRemarks("");

      closeModal();
    } catch (err) {
      setTransactionError(
        err instanceof Error
          ? err.message
          : "Something went wrong while processing the transaction."
      );
    } finally {
      setStockInSubmitting(false);
    }
  };

  // Handle Stock Out transaction
  const handleStockOutSubmit = async () => {
    setTransactionError("");

    if (
      !stockOutItem ||
      !stockOutWarehouse ||
      !stockOutQuantity ||
      !releasePurpose
    ) {
      setTransactionError("Please complete all required fields.");
      return;
    }

    const parsedQuantity = Number(stockOutQuantity);

    if (!Number.isInteger(parsedQuantity) || parsedQuantity <= 0) {
      setTransactionError("Quantity must be a positive whole number.");
      return;
    }

    try {
      setStockOutSubmitting(true);

      const response = await apiFetch("/stock_actions/stock-out", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          im_id: Number(stockOutItem),
          wh_id: Number(stockOutWarehouse),
          actual_quantity: parsedQuantity,
          release_purpose: releasePurpose,
          reference_no: stockOutReferenceNo.trim() || null,
          remarks: stockOutRemarks.trim() || null,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          apiErrorMessage(data, "Unable to process stock-out transaction.")
        );
      }

      notify(data.message || "Stock-out transaction completed successfully.");

      // Clear Stock Out form
      setStockOutItem("");
      setStockOutWarehouse("");
      setStockOutQuantity("");
      setReleasePurpose("");
      setStockOutReferenceNo("");
      setStockOutRemarks("");

      closeModal();
    } catch (err) {
      setTransactionError(
        err instanceof Error
          ? err.message
          : "Something went wrong while processing the transaction."
      );
    } finally {
      setStockOutSubmitting(false);
    }
  };

  // Handle Stock Adjustment transaction
  const handleAdjustmentSubmit = async () => {
    setTransactionError("");

    if (
      !adjustmentItem ||
      !adjustmentWarehouse ||
      physicalCount.trim() === "" ||
      !adjustmentReason
    ) {
      setTransactionError("Please complete all required fields.");
      return;
    }

    const parsedPhysicalCount = Number(physicalCount);

    if (
      !Number.isInteger(parsedPhysicalCount) ||
      parsedPhysicalCount < 0
    ) {
      setTransactionError(
        "Physical count must be a non-negative whole number."
      );
      return;
    }

    try {
      setAdjustmentSubmitting(true);

      const response = await apiFetch("/stock_actions/adjustment", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          im_id: Number(adjustmentItem),
          wh_id: Number(adjustmentWarehouse),
          physical_count: parsedPhysicalCount,
          reason: adjustmentReason,
          reference_no: adjustmentReferenceNo.trim() || null,
          remarks: adjustmentRemarks.trim() || null,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          apiErrorMessage(data, "Unable to process stock adjustment.")
        );
      }

      notify(data.message || "Stock adjustment completed successfully.");

      // Clear Adjustment form
      setAdjustmentItem("");
      setAdjustmentWarehouse("");
      setPhysicalCount("");
      setAdjustmentReason("");
      setAdjustmentReferenceNo("");
      setAdjustmentRemarks("");

      closeModal();
    } catch (err) {
      setTransactionError(
        err instanceof Error
          ? err.message
          : "Something went wrong while processing the adjustment."
      );
    } finally {
      setAdjustmentSubmitting(false);
    }
  };

  // Handle Stock Transfer transaction
  const handleTransferSubmit = async () => {
    setTransactionError("");

    if (
      !transferItem ||
      !sourceWarehouse ||
      !destinationWarehouse ||
      !transferQuantity
    ) {
      setTransactionError("Please complete all required fields.");
      return;
    }

    if (sourceWarehouse === destinationWarehouse) {
      setTransactionError(
        "Source and destination warehouses must be different."
      );
      return;
    }

    const parsedQuantity = Number(transferQuantity);

    if (!Number.isInteger(parsedQuantity) || parsedQuantity <= 0) {
      setTransactionError(
        "Transfer quantity must be a positive whole number."
      );
      return;
    }

    try {
      setTransferSubmitting(true);

      const response = await apiFetch("/stock_actions/transfer", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          im_id: Number(transferItem),
          source_wh_id: Number(sourceWarehouse),
          destination_wh_id: Number(destinationWarehouse),
          transfer_quantity: parsedQuantity,
          reference_no: transferReferenceNo.trim() || null,
          remarks: transferRemarks.trim() || null,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          apiErrorMessage(data, "Unable to process stock transfer.")
        );
      }

      notify(data.message || "Stock transfer completed successfully.");

      // Clear Transfer form
      setTransferItem("");
      setSourceWarehouse("");
      setDestinationWarehouse("");
      setTransferQuantity("");
      setTransferReferenceNo("");
      setTransferRemarks("");

      closeModal();
    } catch (err) {
      setTransactionError(
        err instanceof Error
          ? err.message
          : "Something went wrong while processing the transfer."
      );
    } finally {
      setTransferSubmitting(false);
    }
  };

  const ready = !loading && !error;
  const showModal = ready && isModalOpen;

  return (
    <DashboardLayout title="Stock Actions">
      <div className="flex h-full min-h-[360px] flex-col items-center justify-center gap-4">
        {/* Loading and error messages */}
        {loading && <StateMessage>Loading items and warehouses...</StateMessage>}
        {error && <StateMessage tone="error">{error}</StateMessage>}

        {/* The four actions */}
        <section
          aria-label="Stock actions"
          className="grid w-full max-w-2xl grid-cols-2 gap-3 sm:gap-4"
        >
          {actionTiles.map(({ id, label, description, Icon, iconCls }) => (
            <button
              key={id}
              type="button"
              disabled={!ready}
              onClick={() => {
                setTransactionError("");
                setActiveAction(id);
                setIsModalOpen(true);
              }}
              className="flex min-h-[150px] flex-col items-center justify-start gap-3 rounded-2xl pt-6 sm:pt-8 border border-[#DCE7EA] bg-white px-4 pb-4 text-center shadow-sm transition-colors hover:border-[#365f68] hover:bg-[#F2F7F8] disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-[190px]"
            >
              <span
                className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${iconCls}`}
              >
                <Icon className="h-7 w-7" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-lg font-bold text-[#1F3338]">
                  {label}
                </span>
                <span className="mt-0.5 block text-sm text-[#4A656B]">
                  {description}
                </span>
              </span>
            </button>
          ))}
        </section>

        {/* Stock In */}
        {showModal && activeAction === "stock-in" && (
          <ActionModal
            title="Stock In"
            subtitle="Record items physically received from Procurement or Production."
            formId="stock-in-form"
            submitting={stockInSubmitting}
            error={transactionError}
            onSubmit={handleStockInSubmit}
            onClose={closeModal}
          >
            <div className="sm:col-span-2">
              <Field label="Item *">
                <ItemSelect items={items} value={selectedItem} onChange={setSelectedItem} />
              </Field>
            </div>

            <Field label="Warehouse *">
              <WarehouseSelect
                warehouses={warehouses}
                value={selectedWarehouse}
                onChange={setSelectedWarehouse}
              />
            </Field>

            <Field label="Quantity received *">
              <input
                type="number"
                min="1"
                inputMode="numeric"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="Enter quantity received"
                className={inputCls}
              />
            </Field>

            <Field label="Reorder level" hint="Required when creating a new stock record.">
              <input
                type="number"
                min="0"
                inputMode="numeric"
                value={reorderLevel}
                onChange={(e) => setReorderLevel(e.target.value)}
                placeholder="Enter reorder level if needed"
                className={inputCls}
              />
            </Field>

            <Field label="Reference number">
              <input
                type="text"
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                placeholder="Enter PO or production reference"
                className={inputCls}
              />
            </Field>

            <div className="sm:col-span-2">
              <Field label="Remarks">
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Enter additional notes"
                  className={inputCls}
                />
              </Field>
            </div>
          </ActionModal>
        )}

        {/* Stock Out */}
        {showModal && activeAction === "stock-out" && (
          <ActionModal
            title="Stock Out"
            subtitle="Record items released from the warehouse for Sales, Production, or other purposes."
            formId="stock-out-form"
            submitting={stockOutSubmitting}
            error={transactionError}
            onSubmit={handleStockOutSubmit}
            onClose={closeModal}
          >
            <div className="sm:col-span-2">
              <Field label="Item *">
                <ItemSelect items={items} value={stockOutItem} onChange={setStockOutItem} />
              </Field>
            </div>

            <Field label="Warehouse *">
              <WarehouseSelect
                warehouses={warehouses}
                value={stockOutWarehouse}
                onChange={setStockOutWarehouse}
              />
            </Field>

            <Field label="Quantity to release *">
              <input
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                value={stockOutQuantity}
                onChange={(e) => setStockOutQuantity(e.target.value)}
                placeholder="Enter quantity to release"
                className={inputCls}
              />
            </Field>

            <Field label="Release purpose *">
              <select
                value={releasePurpose}
                onChange={(e) => setReleasePurpose(e.target.value)}
                className={inputCls}
              >
                <option value="">Select purpose</option>
                <option value="Sales">Sales</option>
                <option value="Production">Production</option>
                <option value="Other">Other</option>
              </select>
            </Field>

            <Field label="Reference number">
              <input
                type="text"
                value={stockOutReferenceNo}
                onChange={(e) => setStockOutReferenceNo(e.target.value)}
                placeholder="Enter sales or production reference"
                className={inputCls}
              />
            </Field>

            <div className="sm:col-span-2">
              <Field label="Remarks">
                <input
                  type="text"
                  value={stockOutRemarks}
                  onChange={(e) => setStockOutRemarks(e.target.value)}
                  placeholder="Enter additional notes"
                  className={inputCls}
                />
              </Field>
            </div>
          </ActionModal>
        )}

        {/* Stock Adjustment */}
        {showModal && activeAction === "adjustment" && (
          <ActionModal
            title="Stock Adjustment"
            subtitle="Update inventory records based on the actual physical stock count."
            formId="adjustment-form"
            submitting={adjustmentSubmitting}
            error={transactionError}
            onSubmit={handleAdjustmentSubmit}
            onClose={closeModal}
          >
            <div className="sm:col-span-2">
              <Field label="Item *">
                <ItemSelect items={items} value={adjustmentItem} onChange={setAdjustmentItem} />
              </Field>
            </div>

            <Field label="Warehouse *">
              <WarehouseSelect
                warehouses={warehouses}
                value={adjustmentWarehouse}
                onChange={setAdjustmentWarehouse}
              />
            </Field>

            <Field label="Actual physical count *">
              <input
                type="number"
                min="0"
                inputMode="numeric"
                value={physicalCount}
                onChange={(e) => setPhysicalCount(e.target.value)}
                placeholder="Enter actual quantity counted"
                className={inputCls}
              />
            </Field>

            <Field label="Adjustment reason *">
              <select
                value={adjustmentReason}
                onChange={(e) => setAdjustmentReason(e.target.value)}
                className={inputCls}
              >
                <option value="">Select reason</option>
                <option value="Damaged">Damaged</option>
                <option value="Lost">Lost</option>
                <option value="Found">Found</option>
                <option value="Counting Error">Counting Error</option>
                <option value="Other">Other</option>
              </select>
            </Field>

            <Field label="Reference number">
              <input
                type="text"
                value={adjustmentReferenceNo}
                onChange={(e) => setAdjustmentReferenceNo(e.target.value)}
                placeholder="Enter adjustment reference"
                className={inputCls}
              />
            </Field>

            <div className="sm:col-span-2">
              <Field label="Remarks">
                <input
                  type="text"
                  value={adjustmentRemarks}
                  onChange={(e) => setAdjustmentRemarks(e.target.value)}
                  placeholder="Enter additional notes"
                  className={inputCls}
                />
              </Field>
            </div>
          </ActionModal>
        )}

        {/* Stock Transfer */}
        {showModal && activeAction === "transfer" && (
          <ActionModal
            title="Stock Transfer"
            subtitle="Transfer items from one warehouse to another."
            formId="transfer-form"
            submitting={transferSubmitting}
            error={transactionError}
            onSubmit={handleTransferSubmit}
            onClose={closeModal}
          >
            <div className="sm:col-span-2">
              <Field label="Item *">
                <ItemSelect items={items} value={transferItem} onChange={setTransferItem} />
              </Field>
            </div>

            <Field label="Source warehouse *">
              <WarehouseSelect
                warehouses={warehouses}
                value={sourceWarehouse}
                onChange={setSourceWarehouse}
                placeholder="Search source warehouse..."
              />
            </Field>

            <Field label="Destination warehouse *">
              <WarehouseSelect
                warehouses={warehouses.filter(
                  (warehouse) => String(warehouse.WH_ID) !== sourceWarehouse
                )}
                value={destinationWarehouse}
                onChange={setDestinationWarehouse}
                placeholder="Search destination warehouse..."
              />
            </Field>

            <Field label="Quantity to transfer *">
              <input
                type="number"
                min="1"
                inputMode="numeric"
                value={transferQuantity}
                onChange={(e) => setTransferQuantity(e.target.value)}
                placeholder="Enter quantity to transfer"
                className={inputCls}
              />
            </Field>

            <Field label="Reference number">
              <input
                type="text"
                value={transferReferenceNo}
                onChange={(e) => setTransferReferenceNo(e.target.value)}
                placeholder="Enter reference number"
                className={inputCls}
              />
            </Field>

            <div className="sm:col-span-2">
              <Field label="Remarks">
                <input
                  type="text"
                  value={transferRemarks}
                  onChange={(e) => setTransferRemarks(e.target.value)}
                  placeholder="Enter additional notes"
                  className={inputCls}
                />
              </Field>
            </div>
          </ActionModal>
        )}
      </div>

      <Toast toast={toast} />
    </DashboardLayout>
  );
}
