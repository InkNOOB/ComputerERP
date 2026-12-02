
"use client";

import { useEffect, useState } from "react";
import DashboardLayout from "@/components/dashboardlayout";
import { apiFetch } from "@/lib/api";
import {
  Badge,
  Field,
  Info,
  ItemCell,
  Modal,
  StateMessage,
  Sub,
  btnSecondary,
  inputCls,
} from "@/components/erp-ui";
import {
  Pagination,
  usePagination,
} from "@/components/pagination";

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

export default function StockLedgerPage() {
  const [transactions, setTransactions] = useState<StockLedger[]>([]);

  const [selectedTransaction, setSelectedTransaction] =
    useState<StockLedger | null>(null);

  const [transactionDetails, setTransactionDetails] =
    useState<StockLedgerDetails | null>(null);

  const [detailsLoading, setDetailsLoading] = useState(false);

  // Keep the existing 10 transactions per page.
  const pagination = usePagination(transactions, 10);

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
    pagination.setPage(1);
    fetchTransactions();
    fetchSummary();
  }, [selectedDate, startDate, endDate, selectedType, searchTerm]);

  const fetchTransactions = async () => {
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
      setTransactions(data);
    } catch (error) {
      console.error("Error fetching stock transactions:", error);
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
      alert("Unable to load transaction details.");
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

  const summaryCards = [
    {
      label: "Total Transactions",
      value: summary.total_transactions,
      color: "text-[#1F3338]",
      accent: "bg-[#365f68]",
    },
    {
      label: "Total Stock In",
      value: summary.total_stock_in,
      color: "text-green-700",
      accent: "bg-green-600",
    },
    {
      label: "Total Stock Out",
      value: summary.total_stock_out,
      color: "text-red-600",
      accent: "bg-red-500",
    },
    {
      label: "Total Adjustments",
      value: summary.total_adjustments,
      color: "text-amber-700",
      accent: "bg-amber-500",
    },
    {
      label: "Total Transfers",
      value: summary.total_transfers,
      color: "text-[#365f68]",
      accent: "bg-[#6D929A]",
    },
  ];

  return (
    <DashboardLayout title="Stock Ledger">
      <div className="w-full space-y-5">

        {/* Summary Cards */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          {summaryCards.map((card) => (
            <div
              key={card.label}
              className="relative overflow-hidden rounded-xl border border-[#DCE7EA] bg-white p-4 shadow-sm"
            >
              <div
                className={`absolute left-0 top-0 h-full w-1 ${card.accent}`}
              />
              <p className="text-xs font-semibold text-[#587176] sm:text-sm">
                {card.label}
              </p>
              <p
                className={`mt-2 text-2xl font-bold tabular-nums sm:text-3xl ${card.color}`}
              >
                {card.value}
              </p>
            </div>
          ))}
        </section>

        {/* Transaction History */}
        <section className="overflow-hidden rounded-xl border border-[#DCE7EA] bg-white shadow-sm">

          {/* Header and Filters */}
          <div className="space-y-4 border-b border-[#DCE7EA] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-[#1F3338]">
                  Transaction History
                </h2>
                <p className="mt-0.5 text-xs text-[#587176]">
                  View and monitor recorded stock movements.
                </p>
              </div>

              <span className="rounded-lg bg-[#F2F7F8] px-3 py-1.5 text-xs font-semibold text-[#365f68]">
                {transactions.length} transaction
                {transactions.length === 1 ? "" : "s"}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1fr)_200px_200px]">
              <div>
                <Field label="Search Transactions">
                  <input
                    type="text"
                    placeholder="Search item, SKU, warehouse..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className={inputCls}
                  />
                </Field>
              </div>

              <Field label="Transaction Type">
                <select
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
              </Field>

              <Field label="Date Range">
                <select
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
              </Field>
            </div>

            {/* Custom Date Range */}
            {selectedDate === "Custom Range" && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:max-w-xl">
                <Field label="Start Date">
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className={inputCls}
                  />
                </Field>

                <Field label="End Date">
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

          {/* Transaction List */}
          {transactions.length === 0 ? (
            <div className="p-6">
              <StateMessage>No stock transactions found.</StateMessage>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#F2F7F8] text-xs uppercase tracking-wide text-[#365f68]">
                    <tr>
                      <th className="whitespace-nowrap px-3 py-3 font-bold">Date</th>
                      <th className="px-3 py-3 font-bold">Item</th>
                      <th className="px-3 py-3 font-bold">Type</th>
                      <th className="px-3 py-3 font-bold">Warehouse</th>
                      <th className="px-3 py-3 text-right font-bold">IN</th>
                      <th className="px-3 py-3 text-right font-bold">OUT</th>
                      <th className="px-3 py-3 text-right font-bold">Balance</th>
                      <th className="px-3 py-3 font-bold">Reference</th>
                      <th className="px-3 py-3 font-bold">Logged / Approved By</th>
                      <th className="px-3 py-3 text-right font-bold">Action</th>
                    </tr>
                  </thead>

                  <tbody>
                    {pagination.pageItems.map((transaction) => (
                      <tr
                        key={transaction.log_id}
                        className="border-t border-[#E7EEF0] text-[#1F3338] transition-colors hover:bg-[#F8FAFA]"
                      >
                        <td className="whitespace-nowrap px-3 py-3 align-middle">
                          <span className="text-xs font-medium">
                            {new Date(transaction.log_date).toLocaleString()}
                          </span>
                          <Sub>ID #{transaction.log_id}</Sub>
                        </td>

                        <td className="px-3 py-3 align-middle">
                          <ItemCell
                            name={transaction.item_name}
                            sku={transaction.sku}
                          />
                        </td>

                        <td className="px-3 py-3 align-middle">
                          <Badge tone={typeTone(transaction.transaction_type)}>
                            {transaction.transaction_type.replaceAll("_", " ")}
                          </Badge>
                        </td>

                        <td className="px-3 py-3 align-middle">
                          {transaction.warehouse_name}
                          {transaction.target_warehouse_name && (
                            <Sub>To: {transaction.target_warehouse_name}</Sub>
                          )}
                        </td>

                        <td className="px-3 py-3 text-right align-middle font-semibold tabular-nums text-green-700">
                          {transaction.stock_in || 0}
                        </td>

                        <td className="px-3 py-3 text-right align-middle font-semibold tabular-nums text-red-600">
                          {transaction.stock_out || 0}
                        </td>

                        <td className="px-3 py-3 text-right align-middle font-bold tabular-nums">
                          {transaction.balance}
                        </td>

                        <td className="px-3 py-3 align-middle text-xs">
                          {transaction.reference_no || "—"}
                        </td>

                        <td className="px-3 py-3 align-middle text-xs">
                          {transaction.logged_by}
                          <Sub>Approved: {transaction.approved_by || "—"}</Sub>
                        </td>

                        <td className="px-3 py-3 text-right align-middle">
                          <button
                            type="button"
                            onClick={() => openDetails(transaction)}
                            className={btnSecondary}
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile and Tablet Cards */}
              <ul className="grid grid-cols-1 gap-3 p-3 sm:p-4 lg:hidden">
                {pagination.pageItems.map((transaction) => (
                  <li
                    key={transaction.log_id}
                    className="rounded-xl border border-[#DCE7EA] bg-white p-3 sm:p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <ItemCell
                          name={transaction.item_name}
                          sku={transaction.sku}
                        />
                      </div>

                      <Badge tone={typeTone(transaction.transaction_type)}>
                        {transaction.transaction_type.replaceAll("_", " ")}
                      </Badge>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-[#F2F7F8] p-3 text-center">
                      <div>
                        <p className="text-xs font-medium text-[#587176]">IN</p>
                        <p className="mt-1 text-base font-bold tabular-nums text-green-700">
                          {transaction.stock_in || 0}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-medium text-[#587176]">OUT</p>
                        <p className="mt-1 text-base font-bold tabular-nums text-red-600">
                          {transaction.stock_out || 0}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-medium text-[#587176]">Balance</p>
                        <p className="mt-1 text-base font-bold tabular-nums text-[#1F3338]">
                          {transaction.balance}
                        </p>
                      </div>
                    </div>

                    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
                      <Info label="Date">
                        {new Date(transaction.log_date).toLocaleString()}
                      </Info>

                      <Info label="Transaction ID">
                        #{transaction.log_id}
                      </Info>

                      <Info label="Warehouse">
                        {transaction.warehouse_name}
                        {transaction.target_warehouse_name && (
                          <Sub>To: {transaction.target_warehouse_name}</Sub>
                        )}
                      </Info>

                      <Info label="Reference No.">
                        {transaction.reference_no || "—"}
                      </Info>

                      <Info label="Logged By">
                        {transaction.logged_by}
                      </Info>

                      <Info label="Approved By">
                        {transaction.approved_by || "—"}
                      </Info>
                    </dl>

                    <button
                      type="button"
                      onClick={() => openDetails(transaction)}
                      className={`${btnSecondary} mt-4 w-full`}
                    >
                      View Details
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}

          {/* Shared Pagination Component */}
          {transactions.length > 0 && (
            <div className="border-t border-[#DCE7EA] px-4 py-3">
              <Pagination pg={pagination} />
            </div>
          )}
        </section>

        {/* Transaction Details Modal */}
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

                {/* Item Information */}
                <div className="rounded-xl border border-[#DCE7EA] p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#1F3338]">
                      Item Information
                    </h3>
                    <Badge tone={typeTone(transactionDetails.transaction_type)}>
                      {transactionDetails.transaction_type.replaceAll("_", " ")}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3">
                    <Info label="Item Name">
                      {transactionDetails.item_name}
                    </Info>

                    <Info label="SKU">
                      {transactionDetails.sku}
                    </Info>

                    <Info label="Date and Time">
                      {new Date(transactionDetails.log_date).toLocaleString()}
                    </Info>

                    <Info label="Source Warehouse">
                      {transactionDetails.warehouse_name}
                    </Info>

                    <Info label="Destination Warehouse">
                      {transactionDetails.target_warehouse_name || "—"}
                    </Info>
                  </div>
                </div>

                {/* Quantity Summary */}
                <div>
                  <h3 className="mb-2 text-sm font-bold text-[#1F3338]">
                    Stock Movement
                  </h3>

                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#F2F7F8] p-3 text-center">
                    <div>
                      <p className="text-xs font-medium text-[#587176]">Stock In</p>
                      <p className="mt-1 text-lg font-bold tabular-nums text-green-700">
                        {transactionDetails.stock_in || 0}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs font-medium text-[#587176]">Stock Out</p>
                      <p className="mt-1 text-lg font-bold tabular-nums text-red-600">
                        {transactionDetails.stock_out || 0}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs font-medium text-[#587176]">Balance</p>
                      <p className="mt-1 text-lg font-bold tabular-nums text-[#1F3338]">
                        {transactionDetails.balance}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Goods Received Inspection Details */}
                {transactionDetails.reference_no?.startsWith("GR-") && (
                  <div className="rounded-xl border border-[#DCE7EA] p-4">
                    <h3 className="mb-3 text-sm font-bold text-[#1F3338]">
                      Goods Received Inspection
                    </h3>

                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                      <Info label="Original Delivered Quantity">
                        {transactionDetails.quantity}
                      </Info>

                      <Info label="Accepted Quantity">
                        <span className="font-semibold text-green-700">
                          {transactionDetails.actual_quantity ?? 0}
                        </span>
                      </Info>

                      <Info label="Damaged Quantity">
                        <span className="font-semibold text-red-600">
                          {transactionDetails.damaged_quantity ?? 0}
                        </span>
                      </Info>

                      <Info label="Item Condition">
                        {transactionDetails.item_condition || "—"}
                      </Info>
                    </div>
                  </div>
                )}

                {/* Reference and Users */}
                <div className="rounded-xl border border-[#DCE7EA] p-4">
                  <h3 className="mb-3 text-sm font-bold text-[#1F3338]">
                    Transaction Information
                  </h3>

                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                    {!transactionDetails.reference_no?.startsWith("GR-") && (
                      <Info label="Actual Quantity">
                        {transactionDetails.actual_quantity ?? "—"}
                      </Info>
                    )}

                    <Info label="Reference Number">
                      {transactionDetails.reference_no || "—"}
                    </Info>

                    <Info label="Logged By">
                      {transactionDetails.logged_by}
                    </Info>

                    <Info label="Approved By">
                      {transactionDetails.approved_by || "—"}
                    </Info>
                  </div>
                </div>

                {/* Remarks */}
                <div className="rounded-xl border border-[#DCE7EA] p-4">
                  <h3 className="text-sm font-bold text-[#1F3338]">
                    Remarks
                  </h3>

                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#4A656B]">
                    {transactionDetails.remarks || "No remarks provided."}
                  </p>
                </div>
              </div>
            ) : (
              <StateMessage>
                Transaction details are unavailable.
              </StateMessage>
            )}
          </Modal>
        )}
      </div>
    </DashboardLayout>
  );
}
