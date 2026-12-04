"use client";

import { useEffect, useRef, useState } from "react";
import DashboardLayout from "@/components/dashboardlayout";
import { apiFetch } from "@/lib/api";
import {
  Badge,
  DataList,
  Field,
  Info,
  ItemCell,
  Modal,
  StateMessage,
  Sub,
  Toast,
  inputCls,
  useToast,
  type Column,
} from "@/components/erp-ui";

interface StockLedger {
  log_id: number;
  im_id: number;
  sku: string;
  item_name: string;
  wh_id: number;
  warehouse_name: string;
  target_wh_id: number | null;
  target_warehouse_name: string | null;
  transaction_type: string;
  quantity: number;
  actual_quantity: number | null;
  stock_in: number;
  stock_out: number;
  balance: number;
  reference_no: string | null;
  logged_by: string;
  approved_by: string | null;
  log_date: string;
  remarks: string | null;
}

interface StockLedgerDetails extends StockLedger {
  damaged_quantity: number | null;
  item_condition: string | null;
  logged_by_id: string | null;
}

interface LedgerSummary {
  total_transactions: number;
  total_stock_in: number;
  total_stock_out: number;
  total_adjustments: number;
  total_transfers: number;
}

const typeTone = (
  type: string
): "green" | "red" | "yellow" | "blue" | "gray" => {
  if (type === "STOCK_IN") return "green";
  if (type === "STOCK_OUT") return "red";
  if (type === "STOCK_ADJUSTMENT") return "yellow";
  if (type === "TRANSFER_IN" || type === "TRANSFER_OUT") return "blue";
  return "gray";
};

const typeLabel = (type: string) =>
  ({
    STOCK_IN: "Stock In",
    STOCK_OUT: "Stock Out",
    STOCK_ADJUSTMENT: "Adjustment",
    TRANSFER_IN: "Transfer In",
    TRANSFER_OUT: "Transfer Out",
  })[type] ?? type.replaceAll("_", " ");

const fmtDate = (value: string) =>
  new Date(value).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
const fmtTime = (value: string) =>
  new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** One signed number for the phone card: +50 (green) or -10 (red). */
function SignedQty({ t, className = "" }: { t: StockLedger; className?: string }) {
  if (t.stock_in > 0)
    return <span className={`font-bold tabular-nums text-green-700 ${className}`}>+{t.stock_in}</span>;
  if (t.stock_out > 0)
    return <span className={`font-bold tabular-nums text-red-600 ${className}`}>-{t.stock_out}</span>;
  return <span className={`font-bold tabular-nums text-[#4A656B] ${className}`}>0</span>;
}

const summaryItems: {
  key: keyof LedgerSummary;
  label: string;
  color: string;
}[] = [
  { key: "total_transactions", label: "Transactions", color: "text-[#1F3338]" },
  { key: "total_stock_in", label: "Stock In", color: "text-green-700" },
  { key: "total_stock_out", label: "Stock Out", color: "text-red-600" },
  { key: "total_adjustments", label: "Adjustments", color: "text-amber-700" },
  { key: "total_transfers", label: "Transfers", color: "text-[#365f68]" },
];

export default function StockLedgerPage() {
  const { toast, notify } = useToast();

  const [transactions, setTransactions] = useState<StockLedger[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [selectedTransaction, setSelectedTransaction] =
    useState<StockLedger | null>(null);
  const [transactionDetails, setTransactionDetails] =
    useState<StockLedgerDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  const [summary, setSummary] = useState<LedgerSummary>({
    total_transactions: 0,
    total_stock_in: 0,
    total_stock_out: 0,
    total_adjustments: 0,
    total_transfers: 0,
  });

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedType, setSelectedType] = useState("All");
  const [selectedDate, setSelectedDate] = useState("Last 7 Days");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  // Only the newest request may update the list (fast typing in the search box)
  const requestId = useRef(0);

  const getDateRange = () => {
    const today = new Date();
    const start = new Date(today);
    const end = new Date(today);

    if (selectedDate === "All Time") {
      return { start: "", end: "" };
    } else if (selectedDate === "Today") {
      // Current day
    } else if (selectedDate === "Last 7 Days") {
      start.setDate(today.getDate() - 6);
    } else if (selectedDate === "This Week") {
      const day = today.getDay();
      const difference = day === 0 ? 6 : day - 1;
      start.setDate(today.getDate() - difference);
    } else if (selectedDate === "This Month") {
      start.setDate(1);
    } else if (selectedDate === "Last Month") {
      start.setDate(1);
      start.setMonth(today.getMonth() - 1);
      end.setDate(0);
    } else if (selectedDate === "Custom Range") {
      return {
        start: startDate,
        end: endDate,
      };
    }

    const formatDate = (date: Date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");

      return `${year}-${month}-${day}`;
    };

    return {
      start: formatDate(start),
      end: formatDate(end),
    };
  };

  useEffect(() => {
    fetchTransactions();
    fetchSummary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate, startDate, endDate, selectedType, searchTerm]);

  const fetchTransactions = async () => {
    const thisRequest = ++requestId.current;
    try {
      const params = new URLSearchParams();
      const range = getDateRange();

      if (range.start) params.append("start_date", range.start);
      if (range.end) params.append("end_date", range.end);

      if (selectedType !== "All") {
        params.append("transaction_type", selectedType);
      }

      if (searchTerm.trim()) {
        params.append("search", searchTerm.trim());
      }

      const response = await apiFetch(
        `/stock_ledger/?${params.toString()}`
      );

      if (!response.ok) {
        throw new Error("Failed to fetch stock transactions");
      }

      const data = await response.json();
      if (thisRequest !== requestId.current) return;
      setTransactions(data);
      setLoadError("");
    } catch (error) {
      console.error("Error fetching stock transactions:", error);
      if (thisRequest !== requestId.current) return;
      setLoadError("Unable to load stock transactions. Please try again.");
    } finally {
      if (thisRequest === requestId.current) setLoading(false);
    }
  };

  const fetchSummary = async () => {
    try {
      const params = new URLSearchParams();
      const range = getDateRange();

      if (range.start) params.append("start_date", range.start);
      if (range.end) params.append("end_date", range.end);

      const response = await apiFetch(
        `/stock_ledger/summary?${params.toString()}`
      );

      if (!response.ok) {
        throw new Error("Failed to fetch stock summary");
      }

      const data = await response.json();
      setSummary(data);
    } catch (error) {
      console.error("Error fetching stock summary:", error);
    }
  };

  const fetchTransactionDetails = async (transaction: StockLedger) => {
    setDetailsLoading(true);
    setTransactionDetails(null);

    try {
      const response = await apiFetch(
        `/stock_ledger/${transaction.log_id}`
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Failed to fetch transaction details"
        );
      }

      // Preserve fields from the table that are not returned by the details endpoint.
      setTransactionDetails({
        ...transaction,
        ...data,
      });
    } catch (error) {
      console.error("Error fetching transaction details:", error);
      notify("Unable to load transaction details.", "error");
      setSelectedTransaction(null);
    } finally {
      setDetailsLoading(false);
    }
  };

  const closeDetailsModal = () => {
    setSelectedTransaction(null);
    setTransactionDetails(null);
    setDetailsLoading(false);
  };

  const openDetails = (transaction: StockLedger) => {
    setSelectedTransaction(transaction);
    fetchTransactionDetails(transaction);
  };

  /* ---------- Table columns (desktop) ---------- */
  const columns: Column<StockLedger>[] = [
    {
      header: "Date",
      cell: (t) => (
        <span className="whitespace-nowrap font-medium">
          {fmtDate(t.log_date)}
          <Sub>{fmtTime(t.log_date)}</Sub>
        </span>
      ),
    },
    {
      header: "Item",
      primary: true,
      cell: (t) => <ItemCell name={t.item_name} sku={t.sku} />,
    },
    {
      header: "Type",
      cell: (t) => <Badge tone={typeTone(t.transaction_type)}>{typeLabel(t.transaction_type)}</Badge>,
    },
    {
      header: "Warehouse",
      cell: (t) => (
        <>
          {t.warehouse_name}
          {t.target_warehouse_name && <Sub>To: {t.target_warehouse_name}</Sub>}
        </>
      ),
    },
    {
      header: "In",
      cell: (t) => (
        <span className="block text-right font-semibold tabular-nums text-green-700">
          {t.stock_in || 0}
        </span>
      ),
    },
    {
      header: "Out",
      cell: (t) => (
        <span className="block text-right font-semibold tabular-nums text-red-600">
          {t.stock_out || 0}
        </span>
      ),
    },
    {
      header: "Balance",
      cell: (t) => <span className="block text-right font-bold tabular-nums">{t.balance}</span>,
    },
    { header: "Reference", cell: (t) => <span className="text-[13px]">{t.reference_no || "—"}</span> },
    {
      header: "Logged / Approved",
      cell: (t) => (
        <span className="text-[13px]">
          {t.logged_by}
          <Sub>Approved: {t.approved_by || "—"}</Sub>
        </span>
      ),
    },
  ];

  /* ---------- Compact phone card ---------- */
  const renderCard = (t: StockLedger) => (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 text-base text-[#1F3338]">
          <ItemCell name={t.item_name} sku={t.sku} />
        </div>
        <Badge tone={typeTone(t.transaction_type)}>{typeLabel(t.transaction_type)}</Badge>
      </div>

      <div className="mt-2 flex items-end justify-between gap-3">
        <SignedQty t={t} className="text-2xl" />
        <p className="text-right text-sm text-[#4A656B]">
          Balance <span className="text-base font-bold tabular-nums text-[#1F3338]">{t.balance}</span>
        </p>
      </div>

      <p className="mt-2 text-[13px] text-[#4A656B]">
        {fmtDate(t.log_date)} {fmtTime(t.log_date)} · {t.warehouse_name}
        {t.target_warehouse_name ? ` → ${t.target_warehouse_name}` : ""}
        {t.reference_no ? ` · ${t.reference_no}` : ""}
      </p>
    </>
  );

  const listKey = `${selectedDate}|${startDate}|${endDate}|${selectedType}|${searchTerm}`;
  const isGoodsReceived = (t: StockLedgerDetails) => t.reference_no?.startsWith("GR-");

  return (
    <DashboardLayout title="Stock Ledger">
      <div className="flex h-full min-h-0 flex-col gap-3">
        <div className="shrink-0 space-y-3">
          {/* Summary: one compact strip */}
          <section
            aria-label="Summary"
            className="grid grid-cols-3 divide-x divide-y divide-[#DCE7EA] overflow-hidden rounded-xl border border-[#DCE7EA] bg-white sm:grid-cols-5 sm:divide-y-0"
          >
            {summaryItems.map((item) => (
              <div key={item.key} className="px-3 py-2.5 sm:px-4">
                <p className="text-[13px] font-medium text-[#4A656B]">{item.label}</p>
                <p className={`text-xl font-bold tabular-nums sm:text-2xl ${item.color}`}>
                  {summary[item.key]}
                </p>
              </div>
            ))}
          </section>

          {/* Search and filters on one row */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-[1fr_12rem_12rem]">
            <input
              type="search"
              aria-label="Search transactions"
              placeholder="Search item, SKU, warehouse, reference..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className={`${inputCls} col-span-2 lg:col-span-1`}
            />

            <select
              aria-label="Transaction type"
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className={inputCls}
            >
              <option value="All">All Transactions</option>
              <option value="STOCK_IN">Stock In</option>
              <option value="STOCK_OUT">Stock Out</option>
              <option value="STOCK_ADJUSTMENT">Adjustment</option>
              <option value="TRANSFER_IN">Transfer In</option>
              <option value="TRANSFER_OUT">Transfer Out</option>
            </select>

            <select
              aria-label="Date range"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className={inputCls}
            >
              <option value="Today">Today</option>
              <option value="Last 7 Days">Last 7 Days</option>
              <option value="This Week">This Week</option>
              <option value="This Month">This Month</option>
              <option value="Last Month">Last Month</option>
              <option value="Custom Range">Custom Range</option>
              <option value="All Time">All Time</option>
            </select>
          </div>

          {selectedDate === "Custom Range" && (
            <div className="grid grid-cols-2 gap-3 sm:max-w-md">
              <Field label="Start date">
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className={inputCls}
                />
              </Field>

              <Field label="End date">
                <input
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(e) => setEndDate(e.target.value)}
                  className={inputCls}
                />
              </Field>
            </div>
          )}
        </div>

        {/* Transactions: click a row or card to open its details (10 per page, as before) */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          <DataList
            key={listKey}
            rows={transactions}
            columns={columns}
            rowKey={(t) => t.log_id}
            loading={loading}
            error={loadError}
            emptyText="No stock transactions found."
            pageSize={10}
            actionPosition="end"
            breakpoint="lg"
            onRowClick={openDetails}
            renderCard={renderCard}
          />
        </div>
      </div>

      {/* Transaction details pop-up */}
      {selectedTransaction && (
        <Modal
          title="Transaction Details"
          subtitle={`Transaction ID: #${selectedTransaction.log_id}`}
          onClose={closeDetailsModal}
        >
          {detailsLoading ? (
            <StateMessage>Loading transaction details...</StateMessage>
          ) : transactionDetails ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 text-base text-[#1F3338]">
                  <ItemCell name={transactionDetails.item_name} sku={transactionDetails.sku} />
                </div>
                <Badge tone={typeTone(transactionDetails.transaction_type)}>
                  {typeLabel(transactionDetails.transaction_type)}
                </Badge>
              </div>

              {/* Stock movement */}
              <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#F2F7F8] p-3 text-center">
                <div>
                  <p className="text-[13px] font-medium text-[#4A656B]">Stock In</p>
                  <p className="mt-0.5 text-xl font-bold tabular-nums text-green-700">
                    {transactionDetails.stock_in || 0}
                  </p>
                </div>
                <div>
                  <p className="text-[13px] font-medium text-[#4A656B]">Stock Out</p>
                  <p className="mt-0.5 text-xl font-bold tabular-nums text-red-600">
                    {transactionDetails.stock_out || 0}
                  </p>
                </div>
                <div>
                  <p className="text-[13px] font-medium text-[#4A656B]">Balance</p>
                  <p className="mt-0.5 text-xl font-bold tabular-nums text-[#1F3338]">
                    {transactionDetails.balance}
                  </p>
                </div>
              </div>

              {/* Goods received inspection */}
              {isGoodsReceived(transactionDetails) && (
                <div className="rounded-xl border border-[#DCE7EA] p-4">
                  <h3 className="mb-3 text-sm font-bold text-[#1F3338]">Goods Received Inspection</h3>
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                    <Info label="Delivered">{transactionDetails.quantity}</Info>
                    <Info label="Accepted">
                      <span className="text-green-700">{transactionDetails.actual_quantity ?? 0}</span>
                    </Info>
                    <Info label="Damaged">
                      <span className="text-red-600">{transactionDetails.damaged_quantity ?? 0}</span>
                    </Info>
                    <Info label="Condition">{transactionDetails.item_condition || "—"}</Info>
                  </div>
                </div>
              )}

              {/* Details */}
              <dl className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3">
                <Info label="Date and time">
                  {fmtDate(transactionDetails.log_date)} {fmtTime(transactionDetails.log_date)}
                </Info>
                <Info label={transactionDetails.target_warehouse_name ? "From warehouse" : "Warehouse"}>
                  {transactionDetails.warehouse_name}
                </Info>
                {transactionDetails.target_warehouse_name && (
                  <Info label="To warehouse">{transactionDetails.target_warehouse_name}</Info>
                )}
                <Info label="Reference no.">{transactionDetails.reference_no || "—"}</Info>
                {!isGoodsReceived(transactionDetails) && (
                  <Info label="Actual quantity">{transactionDetails.actual_quantity ?? "—"}</Info>
                )}
                <Info label="Logged by">{transactionDetails.logged_by}</Info>
                <Info label="Approved by">{transactionDetails.approved_by || "—"}</Info>
              </dl>

              {/* Remarks */}
              <div>
                <h3 className="text-sm font-bold text-[#1F3338]">Remarks</h3>
                <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-[#4A656B]">
                  {transactionDetails.remarks || "No remarks provided."}
                </p>
              </div>
            </div>
          ) : (
            <StateMessage>Transaction details are unavailable.</StateMessage>
          )}
        </Modal>
      )}

      <Toast toast={toast} />
    </DashboardLayout>
  );
}
