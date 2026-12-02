
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  customerAPI,
  invoiceAPI,
  salesOrderAPI,
  salesReturnAPI,
} from "../../lib/api";

import type { Customer } from "../../types/customer";
import type { SalesInvoice } from "../../types/invoice";
import type { SalesOrder, SalesOrderItem } from "../../types/order";
import type {
  SalesReturn,
  SalesReturnCreate,
  SalesReturnRefundMethod,
} from "../../types/return";

const money = (amount: string | number) =>
  `₱${Number(amount).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const getTodayDate = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const formatReturnDate = (value: string) => {
  const datePart = String(value).split("T")[0];
  const [year, month, day] = datePart.split("-");
  return year && month && day
    ? `${month}/${day}/${year}`
    : datePart;
};

const formatDateTime = (value: string | null | undefined) => {
  if (!value) return "—";

  return new Date(value).toLocaleString("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
  });
};

const statusStyle = (status: string) => {
  switch (status) {
    case "Completed":
      return "bg-green-100 text-green-800";
    case "Inspection Completed":
      return "bg-blue-100 text-blue-800";
    case "Rejected":
      return "bg-red-100 text-red-800";
    default:
      return "bg-gray-100 text-gray-700";
  }
};

export default function ReturnsPage() {
  const [returns, setReturns] = useState<SalesReturn[]>([]);
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [invoices, setInvoices] = useState<SalesInvoice[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [items, setItems] = useState<SalesOrderItem[]>([]);

  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [selectedReturn, setSelectedReturn] = useState<SalesReturn | null>(
    null
  );

  const [orderDetailId, setOrderDetailId] = useState("");
  const [returnDate, setReturnDate] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [reason, setReason] = useState("");
  const [returnAmount, setReturnAmount] = useState("");

  const [refundMethod, setRefundMethod] =
    useState<SalesReturnRefundMethod>("Cash");
  const [refundReference, setRefundReference] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [
        returnData,
        orderData,
        invoiceData,
        customerData,
        itemData,
      ] = await Promise.all([
        salesReturnAPI.getAll(),
        salesOrderAPI.getAll(),
        invoiceAPI.getAll(),
        customerAPI.getAll(),
        salesOrderAPI.getItems(),
      ]);

      setReturns(returnData);
      setOrders(orderData);
      setInvoices(invoiceData);
      setCustomers(customerData);
      setItems(itemData);

      setSelectedReturn((current) =>
        current
          ? returnData.find(
              (record) => record.return_id === current.return_id
            ) ?? null
          : null
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load sales returns."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setReturnDate(getTodayDate());
    void loadData();
  }, [loadData]);

  const customerMap = useMemo(
    () => new Map(customers.map((customer) => [customer.customer_id, customer])),
    [customers]
  );

  const itemMap = useMemo(
    () => new Map(items.map((item) => [item.IM_ID, item])),
    [items]
  );

  const invoiceMap = useMemo(
    () => new Map(invoices.map((invoice) => [invoice.order_id, invoice])),
    [invoices]
  );

  const orderForReturn = (record: SalesReturn) =>
    orders.find((order) =>
      order.details.some(
        (detail) => detail.order_detail_id === record.Order_Detail_ID
      )
    );

  const detailForReturn = (record: SalesReturn) =>
    orderForReturn(record)?.details.find(
      (detail) => detail.order_detail_id === record.Order_Detail_ID
    );

  const returnedQuantities = useMemo(() => {
    const totals = new Map<number, number>();

    returns
      .filter((record) => record.status !== "Rejected")
      .forEach((record) => {
        totals.set(
          record.Order_Detail_ID,
          (totals.get(record.Order_Detail_ID) ?? 0) + record.quantity
        );
      });

    return totals;
  }, [returns]);

  const availableDetails = useMemo(
    () =>
      orders
        .filter((order) => invoiceMap.has(order.order_id))
        .filter((order) => order.status !== "Cancelled")
        .flatMap((order) =>
          order.details
            .filter((detail) => {
              const returned =
                returnedQuantities.get(detail.order_detail_id) ?? 0;
              return returned < detail.quantity;
            })
            .map((detail) => ({
              ...detail,
              order,
              remaining:
                detail.quantity -
                (returnedQuantities.get(detail.order_detail_id) ?? 0),
            }))
        ),
    [orders, invoiceMap, returnedQuantities]
  );

  const selectedDetail = availableDetails.find(
    (detail) => detail.order_detail_id === Number(orderDetailId)
  );

  const selectedInvoice = selectedDetail
    ? invoiceMap.get(selectedDetail.order_id)
    : undefined;

  const calculatedAmount =
    selectedDetail && Number(quantity) > 0
      ? (Number(selectedDetail.line_total) / selectedDetail.quantity) *
        Number(quantity)
      : 0;

  const totalReturnedAmount = returns.reduce(
    (sum, record) => sum + Number(record.return_amount ?? 0),
    0
  );

  const totalReturnedItems = returns.reduce(
    (sum, record) => sum + record.quantity,
    0
  );

  const filteredReturns = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return returns;

    return returns.filter((record) => {
      const order = orders.find((item) =>
        item.details.some(
          (detail) => detail.order_detail_id === record.Order_Detail_ID
        )
      );

      const customerName = order
        ? customerMap.get(order.customer_id)?.name ?? ""
        : "";

      const detail = order?.details.find(
        (item) => item.order_detail_id === record.Order_Detail_ID
      );

      const itemName = detail
        ? itemMap.get(detail.IM_ID)?.Item_Name ?? ""
        : "";

      return [
        record.return_id,
        record.invoice_id,
        order?.order_id ?? "",
        customerName,
        itemName,
        record.status,
      ]
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
  }, [returns, orders, customerMap, itemMap]);

  function resetForm() {
    setOrderDetailId("");
    setReturnDate(getTodayDate());
    setQuantity("1");
    setReason("");
    setReturnAmount("");
    setShowForm(false);
  }

  async function handleCreateReturn() {
    setError("");
    setSuccess("");

    if (!selectedDetail || !selectedInvoice) {
      setError("Please select an available sales order item.");
      return;
    }

    const returnQuantity = Number(quantity);

    if (!Number.isInteger(returnQuantity) || returnQuantity <= 0) {
      setError("Return quantity must be a positive whole number.");
      return;
    }

    if (returnQuantity > selectedDetail.remaining) {
      setError(
        `Only ${selectedDetail.remaining} item(s) remain eligible for return.`
      );
      return;
    }

    if (!returnDate) {
      setError("Please select a return date.");
      return;
    }

    if (
      returnAmount.trim() &&
      (!Number.isFinite(Number(returnAmount)) ||
        Number(returnAmount) <= 0)
    ) {
      setError("Return amount must be greater than zero.");
      return;
    }

    const data: SalesReturnCreate = {
      Order_Detail_ID: selectedDetail.order_detail_id,
      invoice_id: selectedInvoice.invoice_id,
      return_date: returnDate,
      quantity: returnQuantity,
      reason: reason.trim() || null,
      return_amount: returnAmount.trim()
        ? Number(returnAmount)
        : null,
    };

    setSaving(true);

    try {
      await salesReturnAPI.create(data);
      resetForm();
      setSuccess("Sales return created successfully.");
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create sales return."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleProcessRefund() {
    if (!selectedReturn) return;

    setError("");
    setSuccess("");

    const refundAmount = Number(
      selectedReturn.return_amount ?? 0
    );

    if (refundAmount <= 0) {
      setError("This return does not have a valid refund amount.");
      return;
    }

    if (
      refundMethod === "E-Wallet" &&
      !refundReference.trim()
    ) {
      setError("Enter the E-Wallet transaction reference.");
      return;
    }

    setSaving(true);

    try {
      const response = await salesReturnAPI.processRefund(
        selectedReturn.return_id,
        {
          refund_method: refundMethod,
          refund_reference:
            refundMethod === "E-Wallet"
              ? refundReference.trim()
              : null,
          refunded_at: new Date().toISOString(),
        }
      );

      setSuccess(response.message);
      setSelectedReturn(null);
      setRefundReference("");
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to process refund."
      );
    } finally {
      setSaving(false);
    }
  }

  function openDetails(record: SalesReturn) {
    setError("");
    setSuccess("");
    setRefundMethod("Cash");
    setRefundReference("");
    setSelectedReturn(record);
  }

  const selectedOrder = selectedReturn
    ? orderForReturn(selectedReturn)
    : undefined;

  const selectedReturnDetail = selectedReturn
    ? detailForReturn(selectedReturn)
    : undefined;

  const selectedCustomer = selectedOrder
    ? customerMap.get(selectedOrder.customer_id)
    : undefined;

  const selectedItem = selectedReturnDetail
    ? itemMap.get(selectedReturnDetail.IM_ID)
    : undefined;

  const selectedAdjustment = selectedReturn?.adjustment ?? null;

  return (
    <main className="min-h-screen bg-gray-50 p-6 text-gray-900 md:p-10">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-semibold">Sales Returns</h1>
            <p className="mt-1 text-sm text-gray-500">
              Manage returned items, inspection status, and customer refunds.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setError("");
              setSuccess("");
              setShowForm(true);
            }}
            disabled={availableDetails.length === 0}
            className="rounded-lg bg-[#3F7657] px-5 py-3 text-sm font-medium text-white hover:bg-[#315F46] disabled:cursor-not-allowed disabled:opacity-50"
          >
            + Create Sales Return
          </button>
        </header>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {success && (
          <div
            role="status"
            className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800"
          >
            {success}
          </div>
        )}

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-xl border border-gray-200 bg-white p-5">
            <p className="text-sm text-gray-500">Total Returns</p>
            <p className="mt-2 text-2xl font-semibold">{returns.length}</p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5">
            <p className="text-sm text-gray-500">Total Returned Amount</p>
            <p className="mt-2 text-2xl font-semibold">
              {money(totalReturnedAmount)}
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5">
            <p className="text-sm text-gray-500">Total Returned Items</p>
            <p className="mt-2 text-2xl font-semibold">
              {totalReturnedItems}
            </p>
          </div>
        </section>

        <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <div className="flex flex-col justify-between gap-4 border-b border-gray-200 p-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-semibold">Sales Return History</h2>
              <p className="mt-1 text-sm text-gray-500">
                Select a return to view its details and processing status.
              </p>
            </div>

            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search return, order, item, or customer..."
              className="w-full rounded-lg border border-gray-300 px-4 py-2 text-sm outline-none focus:border-[#3F7657] sm:max-w-sm"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-gray-500">
                <tr>
                  <th className="whitespace-nowrap px-5 py-4 font-medium">
                    Return No.
                  </th>
                  <th className="whitespace-nowrap px-5 py-4 font-medium">
                    Order No.
                  </th>
                  <th className="whitespace-nowrap px-5 py-4 font-medium">
                    Customer
                  </th>
                  <th className="whitespace-nowrap px-5 py-4 font-medium">
                    Returned Item
                  </th>
                  <th className="whitespace-nowrap px-5 py-4 font-medium">
                    Return Date
                  </th>
                  <th className="whitespace-nowrap px-5 py-4 font-medium">
                    Quantity
                  </th>
                  <th className="whitespace-nowrap px-5 py-4 font-medium">
                    Return Amount
                  </th>
                  <th className="whitespace-nowrap px-5 py-4 font-medium">
                    Status
                  </th>
                  <th className="px-5 py-4 font-medium">Action</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {loading ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="px-5 py-10 text-center text-gray-500"
                    >
                      Loading sales returns...
                    </td>
                  </tr>
                ) : filteredReturns.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="px-5 py-10 text-center text-gray-500"
                    >
                      No sales returns found.
                    </td>
                  </tr>
                ) : (
                  filteredReturns.map((record) => {
                    const order = orderForReturn(record);
                    const detail = detailForReturn(record);
                    const customer = order
                      ? customerMap.get(order.customer_id)
                      : undefined;
                    const item = detail
                      ? itemMap.get(detail.IM_ID)
                      : undefined;

                    return (
                      <tr
                        key={record.return_id}
                        className="hover:bg-gray-50"
                      >
                        <td className="whitespace-nowrap px-5 py-4 font-medium">
                          RET-{String(record.return_id).padStart(4, "0")}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4">
                          {order
                            ? `SO-${String(order.order_id).padStart(4, "0")}`
                            : "—"}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4">
                          {customer?.name ?? "Unknown customer"}
                        </td>
                        <td className="px-5 py-4">
                          {item?.Item_Name ?? `Item #${detail?.IM_ID ?? "—"}`}
                          {item?.SKU && (
                            <p className="mt-1 text-xs text-gray-500">
                              {item.SKU}
                            </p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4">
                          {formatReturnDate(record.return_date)}
                        </td>
                        <td className="px-5 py-4">{record.quantity}</td>
                        <td className="whitespace-nowrap px-5 py-4 font-medium">
                          {money(record.return_amount ?? 0)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4">
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-medium ${statusStyle(
                              record.status
                            )}`}
                          >
                            {record.status}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4">
                          <button
                            type="button"
                            onClick={() => openDetails(record)}
                            className="font-medium text-[#3F7657] hover:text-[#315F46]"
                          >
                            View Details
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4">
          <div className="my-auto w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold">Create Sales Return</h2>
                <p className="mt-1 text-sm text-gray-500">
                  Record an item returned by a customer.
                </p>
              </div>

              <button
                type="button"
                onClick={resetForm}
                disabled={saving}
                className="text-xl text-gray-500 hover:text-gray-900"
                aria-label="Close form"
              >
                ×
              </button>
            </div>

            <div className="space-y-5">
              <div>
                <label className="mb-2 block text-sm font-medium">
                  Sales Order Item
                </label>
                <select
                  value={orderDetailId}
                  onChange={(event) => {
                    setOrderDetailId(event.target.value);
                    setQuantity("1");
                    setReturnAmount("");
                  }}
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-[#3F7657]"
                >
                  <option value="">Select order item</option>
                  {availableDetails.map((detail) => {
                    const item = itemMap.get(detail.IM_ID);

                    return (
                      <option
                        key={detail.order_detail_id}
                        value={detail.order_detail_id}
                      >
                        SO-{String(detail.order_id).padStart(4, "0")}
                        {" — "}
                        {item?.Item_Name ?? `Item #${detail.IM_ID}`}
                        {" — "}
                        {detail.remaining} remaining
                      </option>
                    );
                  })}
                </select>
              </div>

              {selectedDetail && (
                <div className="rounded-lg bg-gray-50 p-4">
                  <p className="text-sm text-gray-500">Selected Item</p>
                  <p className="mt-1 font-semibold">
                    {itemMap.get(selectedDetail.IM_ID)?.Item_Name ??
                      `Item #${selectedDetail.IM_ID}`}
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="text-gray-500">Ordered Quantity</p>
                      <p className="font-medium">
                        {selectedDetail.quantity}
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-500">Remaining Quantity</p>
                      <p className="font-medium">
                        {selectedDetail.remaining}
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 text-sm text-gray-500">
                    Invoice: SI-
                    {String(selectedInvoice?.invoice_id ?? "").padStart(
                      4,
                      "0"
                    )}
                  </p>
                </div>
              )}

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Return Quantity
                </label>
                <input
                  type="number"
                  min="1"
                  max={selectedDetail?.remaining ?? 1}
                  value={quantity}
                  onChange={(event) => setQuantity(event.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-[#3F7657]"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Return Date
                </label>
                <input
                  type="date"
                  value={returnDate}
                  onChange={(event) => setReturnDate(event.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-[#3F7657]"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Reason for Return
                </label>
                <textarea
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  rows={3}
                  placeholder="Enter the reason for returning the item..."
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-[#3F7657]"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Return Amount (Optional)
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={returnAmount}
                  onChange={(event) => setReturnAmount(event.target.value)}
                  placeholder="Leave blank for automatic calculation"
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-[#3F7657]"
                />
                <p className="mt-2 text-xs text-gray-500">
                  Estimated amount: {money(calculatedAmount)}. Leave blank to
                  let the backend calculate it.
                </p>
              </div>

              <div className="flex flex-col-reverse justify-end gap-3 border-t border-gray-200 pt-5 sm:flex-row">
                <button
                  type="button"
                  onClick={resetForm}
                  disabled={saving}
                  className="rounded-lg border border-gray-300 px-5 py-3 text-sm font-medium hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleCreateReturn()}
                  disabled={saving || availableDetails.length === 0}
                  className="rounded-lg bg-[#3F7657] px-5 py-3 text-sm font-medium text-white hover:bg-[#315F46] disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Create Return"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {selectedReturn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4">
          <div className="my-auto w-full max-w-2xl rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold">
                  Return Details — RET-
                  {String(selectedReturn.return_id).padStart(4, "0")}
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  Review return information and process an eligible refund.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReturn(null)}
                disabled={saving}
                className="text-xl text-gray-500 hover:text-gray-900"
                aria-label="Close details"
              >
                ×
              </button>
            </div>

            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm text-gray-500">Current Status</span>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${statusStyle(
                    selectedReturn.status
                  )}`}
                >
                  {selectedReturn.status}
                </span>
              </div>

              <div className="grid gap-4 rounded-lg border border-gray-200 p-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-gray-500">Sales Order</p>
                  <p className="mt-1 text-sm font-medium">
                    {selectedOrder
                      ? `SO-${String(selectedOrder.order_id).padStart(4, "0")}`
                      : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Invoice</p>
                  <p className="mt-1 text-sm font-medium">
                    SI-{String(selectedReturn.invoice_id).padStart(4, "0")}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Customer</p>
                  <p className="mt-1 text-sm font-medium">
                    {selectedCustomer?.name ?? "Unknown customer"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Returned Item</p>
                  <p className="mt-1 text-sm font-medium">
                    {selectedItem?.Item_Name ?? "Unknown item"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Return Date</p>
                  <p className="mt-1 text-sm font-medium">
                    {formatReturnDate(selectedReturn.return_date)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Quantity</p>
                  <p className="mt-1 text-sm font-medium">
                    {selectedReturn.quantity}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Return Amount</p>
                  <p className="mt-1 text-sm font-medium">
                    {money(selectedReturn.return_amount ?? 0)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Reason</p>
                  <p className="mt-1 text-sm font-medium">
                    {selectedReturn.reason || "Not specified"}
                  </p>
                </div>
              </div>

              {selectedAdjustment && (
                <div className="space-y-3 rounded-lg border border-gray-200 p-4">
                  <h3 className="font-semibold">Financial Adjustment</h3>
                  <div className="grid gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <p className="text-gray-500">Adjusted Amount</p>
                      <p className="font-medium">
                        {money(selectedAdjustment.adjusted_amount)}
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-500">Refund Amount</p>
                      <p className="font-medium">
                        {money(selectedAdjustment.refund_amount)}
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-500">AR Reduction</p>
                      <p className="font-medium">
                        {money(selectedAdjustment.ar_reduction_amount)}
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-500">Refund Status</p>
                      <p className="font-medium">
                        {selectedAdjustment.refund_status}
                      </p>
                    </div>
                    {selectedAdjustment.refund_method && (
                      <div>
                        <p className="text-gray-500">Refund Method</p>
                        <p className="font-medium">
                          {selectedAdjustment.refund_method}
                        </p>
                      </div>
                    )}
                    {selectedAdjustment.refund_reference && (
                      <div>
                        <p className="text-gray-500">Transaction Reference</p>
                        <p className="break-all font-medium">
                          {selectedAdjustment.refund_reference}
                        </p>
                      </div>
                    )}
                    {selectedAdjustment.refunded_at && (
                      <div>
                        <p className="text-gray-500">Refunded At</p>
                        <p className="font-medium">
                          {formatDateTime(selectedAdjustment.refunded_at)}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {selectedReturn.status === "Accepted" && (
                <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm text-gray-600">
                  Waiting for Inventory to complete the inspection. Refund
                  processing will become available when the return status
                  changes to Inspection Completed.
                </div>
              )}

              {selectedReturn.status === "Inspection Completed" && (
                <div className="space-y-4 rounded-lg border border-[#D1D5DB] p-4">
                  <div>
                    <h3 className="font-semibold">Process Customer Refund</h3>
                    <p className="mt-1 text-sm text-gray-500">
                      The backend will calculate the paid refund portion and
                      the unpaid AR reduction when you submit.
                    </p>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium">
                      Refund Method
                    </label>
                    <select
                      value={refundMethod}
                      onChange={(event) =>
                        setRefundMethod(
                          event.target.value as SalesReturnRefundMethod
                        )
                      }
                      className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-[#3F7657]"
                    >
                      <option value="Cash">Cash</option>
                      <option value="E-Wallet">E-Wallet</option>
                    </select>
                  </div>

                  {refundMethod === "E-Wallet" && (
                    <div>
                      <label className="mb-2 block text-sm font-medium">
                        E-Wallet Transaction Reference
                      </label>
                      <input
                        type="text"
                        value={refundReference}
                        onChange={(event) =>
                          setRefundReference(event.target.value)
                        }
                        placeholder="Enter transaction reference"
                        className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-[#3F7657]"
                      />
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleProcessRefund()}
                    disabled={saving}
                    className="w-full rounded-lg bg-[#3F7657] px-5 py-3 text-sm font-medium text-white hover:bg-[#315F46] disabled:opacity-50"
                  >
                    {saving ? "Processing..." : "Confirm Refund and Complete"}
                  </button>
                </div>
              )}

              {selectedReturn.status === "Rejected" && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                  This return was rejected during Inventory inspection. No
                  refund can be processed.
                </div>
              )}

              {selectedReturn.status === "Completed" && (
                <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">
                  This return has been completed.
                </div>
              )}

              <div className="flex justify-end border-t border-gray-200 pt-4">
                <button
                  type="button"
                  onClick={() => setSelectedReturn(null)}
                  disabled={saving}
                  className="rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-medium hover:bg-gray-50"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
