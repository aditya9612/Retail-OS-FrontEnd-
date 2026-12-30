import React, { useCallback, useEffect, useState } from "react";
const formatINR = (n) => "₹" + Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
import { useStore } from "../../context/StoreContext";
import { formatCompactCurrency } from "../../utils/currencyFormat";
import { useSearchParams } from "react-router-dom";
import "./purchase.css";
import {
  PageContainer,
  PageHeader,
  KpiGrid,
  KpiCard,
  SectionCard,
  SearchInput,
  StatusBadge,
  Pagination,
} from "../../components/Common";
import { BsDownload } from "react-icons/bs";

import {
  getPurchaseOrders,
  getAllPurchaseOrders,
  getPurchaseOrder,
  updatePurchaseOrder,
  updatePurchaseOrderStatus,
  approvePurchaseOrder,
  cancelPurchaseOrder,
  getPurchaseOrderStats,
  getPurchaseOrderPdf,
  deletePurchaseOrder,
  extractPurchaseOrdersList,
} from "../../api/purchaseOrdersApi";
import {
  createPurchaseOrder,
  getPurchaseOrderById,
  getPurchaseOrderGRNs,
  receivePurchaseOrder,
} from "../../api/purchaseApi";
import notificationService from "../../utils/notificationService";


import { getSuppliers, createSupplier } from "../../api/supplierApi";
import { listStores } from "../../services/inventoryService";
import storeService from "../../services/storeService";
import { getWarehouses } from "../../api/warehouseApi";
import productService from "../../services/product";
import axiosInstance from "../../api/axios";

/* =====================================================
   EXTRACT SUPPLIERS HELPER
===================================================== */
const extractSuppliers = (data) => {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.suppliers)) return data.suppliers;
  if (Array.isArray(data?.data?.items)) return data.data.items;
  if (Array.isArray(data?.data?.suppliers)) return data.data.suppliers;
  if (Array.isArray(data?.results)) return data.results;
  return [];
};


import {
  BsPlus,
  BsSearch,
  BsX,
  BsEye,
  BsPencilFill,
  BsChevronLeft,
  BsChevronRight,
  BsChevronDown,
  BsCheckCircleFill,
  BsClockHistory,
  BsXCircleFill,
  BsCart3,
  BsTrash,
  BsArrowRepeat,
  BsCheckLg,
  BsSlashCircle,
  BsFileEarmarkPdf,
  BsBoxSeam,
  BsCashStack,
  BsFunnel,
  BsBuildings,
  BsActivity,
} from "react-icons/bs";

/* =====================================================
   STATUS CONFIG
===================================================== */

const STATUS_CONFIG = {
  Pending: {
    color: "#f59e0b",
    bg: "#fffbeb",
    icon: <BsClockHistory size={11} />,
  },

  Draft: {
    color: "#6b7280",
    bg: "#f3f4f6",
    icon: <BsClockHistory size={11} />,
  },

  Approved: {
    color: "#2563eb",
    bg: "#eff6ff",
    icon: <BsCheckCircleFill size={11} />,
  },

  Received: {
    color: "#10b981",
    bg: "#ecfdf5",
    icon: <BsCheckCircleFill size={11} />,
  },

  Cancelled: {
    color: "#ef4444",
    bg: "#fef2f2",
    icon: <BsXCircleFill size={11} />,
  },
};

const PAGE_SIZE = 8;
const PURCHASE_FETCH_SIZE = 100;

// Keep backend status values lowercase internally, but always show
// consistent title-case labels in the UI.
const getDisplayStatus = (status) => {
  const value = String(status || "").trim().toLowerCase();

  if (value === "received") return "Received";
  if (value === "cancelled" || value === "canceled") return "Cancelled";
  if (value === "approved") return "Approved";
  if (value === "draft") return "Draft";
  if (value === "pending") return "Pending";

  if (!value) return "Pending";

  return value.charAt(0).toUpperCase() + value.slice(1);
};

/* =====================================================
   ERROR MESSAGE EXTRACTOR
===================================================== */
const extractErrorMessage = (err, fallback = "An error occurred.") => {
  if (!err) return fallback;
  const data = err?.response?.data;

  // 1. Direct message (e.g. 409 Conflict: { success: false, message: "..." })
  if (typeof data?.message === "string" && data.message.trim()) {
    return data.message.trim();
  }

  // 2. Detail string or object (FastAPI / standard backend)
  if (typeof data?.detail === "string" && data.detail.trim()) {
    return data.detail.trim();
  }
  if (data?.detail && typeof data.detail.message === "string") {
    return data.detail.message.trim();
  }

  // 3. 422 Validation Error array format (FastAPI: detail = [{ loc, msg, type }])
  if (Array.isArray(data?.detail)) {
    const formatted = data.detail
      .map((item) => {
        if (typeof item === "string") return item;
        if (item?.msg) {
          const loc = Array.isArray(item.loc)
            ? item.loc.filter((part) => part !== "body").join(".")
            : "";
          return loc ? `${loc}: ${item.msg}` : item.msg;
        }
        return JSON.stringify(item);
      })
      .filter(Boolean)
      .join(" | ");
    if (formatted) return formatted;
  }

  // 4. Array of errors
  if (Array.isArray(data?.errors) && data.errors.length > 0) {
    return data.errors
      .map((e) =>
        typeof e === "string" ? e : e?.message || e?.msg || JSON.stringify(e)
      )
      .join(" | ");
  }

  // 5. Generic error key
  if (typeof data?.error === "string" && data.error.trim()) {
    return data.error.trim();
  }

  // 6. Network / Axios error message
  if (err?.message) {
    return err.message;
  }

  return fallback;
};

/* =====================================================
   EMPTY ITEM
===================================================== */

const EMPTY_ITEM = {
  product_id: "",
  quantity: "",
  unit_price: "",
};

/* =====================================================
   EMPTY FORM
===================================================== */

const EMPTY_FORM = {
  supplier: "",
  storeId: "",
  invoiceNumber: "",
  purchaseDate: "",
  items: "",
  subtotal: "",
  gst: "",
  discount: "",
  total: "",
  paymentStatus: "",
  status: "Pending",
  remarks: "",
};

const fmt = (n) =>
  "₹" + Number(n || 0).toLocaleString("en-IN");

// Purchase APIs can expose line items directly or inside a nested object.
// Normalize those shapes once so the View modal always receives the real
// purchase item details returned by the backend.
const getPurchaseItems = (source) => {
  const candidates = [
    source?.items,
    source?.purchase_items,
    source?.purchaseItems,
    source?.data?.items,
    source?.purchase_order?.items,
    source?.purchaseOrder?.items,
    source?.purchase?.items,
  ];

  const items = candidates.find((value) => Array.isArray(value));
  return items || [];
};

/* =====================================================
   DATE HELPER
===================================================== */

const formatDateForInput = (date) => {
  if (!date) return "";

  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return date;
  }

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) {
    return "";
  }

  return parsed.toISOString().split("T")[0];
};

const formatDisplayDate = (date) => {
  if (!date) return "-";

  const value = String(date).trim();

  // Handle YYYY-MM-DD and ISO dates without timezone shifting.
  // Examples:
  // 2026-08-13
  // 2026-08-13T10:30:00
  // 2026-08-13T10:30:00.000Z
  const match = value.match(
    /^(\d{4})-(\d{2})-(\d{2})/
  );

  if (match) {
    const [, year, month, day] = match;

    const monthNames = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];

    const monthIndex = Number(month) - 1;

    if (
      monthIndex >= 0 &&
      monthIndex < 12
    ) {
      return `${day} ${monthNames[monthIndex]} ${year}`;
    }
  }

  // Fallback for other valid date formats.
  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

/* =====================================================
   PURCHASE FORM MODAL
===================================================== */

const PurchaseFormModal = ({
  purchase,
  suppliers,
  products,
  stores,
  warehouses = [],
  onClose,
  onSave,
  onSupplierAdded,
}) => {
  const isNew = !purchase;

  const [form, setForm] = useState(() => {
    const defaultSupplierId =
      suppliers && suppliers.length > 0 ? String(suppliers[0].id) : "1";
    const defaultStoreId =
      stores && stores.length > 0 ? String(stores[0].id) : "1";
    const defaultProductId =
      products && products.length > 0 ? String(products[0].id) : "1";

    if (!purchase) {
      return {
        ...EMPTY_FORM,
        supplier: defaultSupplierId,
        storeId: defaultStoreId,
        productId: defaultProductId,
        purchaseDate: "",
        items: "",
        subtotal: "",
        total: "",
      };
    }

    return {
      ...EMPTY_FORM,
      ...purchase,

      supplier:
        purchase.supplierId ??
        (typeof purchase.supplier === "number" ? String(purchase.supplier) : "") ??
        defaultSupplierId,

      storeId:
        purchase.storeId ||
        "1",

      invoiceNumber:
        purchase.invoiceNumber &&
        purchase.invoiceNumber !== "-"
          ? purchase.invoiceNumber
          : "",

      purchaseDate: formatDateForInput(
        purchase.purchaseDate
      ),
    };
  });

  const set = (key, value) => {
    setForm((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const handleSubmit = () => {
    let supId = form.supplier;
    if (!supId) {
      if (suppliers && suppliers.length > 0 && suppliers[0]?.id) {
        supId = String(suppliers[0].id);
      } else {
        supId = "1";
      }
    }

    const stId = form.storeId || "1";

    if (!form.items || Number(form.items) <= 0) {
      alert("Please enter valid total items.");
      return;
    }

    onSave({
      ...form,
      supplier: supId,
      storeId: stId,
    });
  };

  return (
    <div
      className="ec-modal-overlay"
      onClick={onClose}
    >
      <div
        className="ec-modal"
        style={{
          maxWidth: 720,
          maxHeight: "90vh",
          overflowY: "auto",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* HEADER */}

        <div className="ec-modal-header">
          <div>
            <h3
              style={{
                fontWeight: 700,
                fontSize: 16,
                color: "#111827",
              }}
            >
              {isNew
                ? "Create New Purchase"
                : `Edit: ${purchase.id}`}
            </h3>

            <p
              style={{
                fontSize: 12,
                color: "#9ca3af",
                marginTop: 2,
              }}
            >
              {isNew
                ? "Create a new purchase order"
                : "Update purchase order details"}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              background: "none",
              border: "none",
              fontSize: 18,
              color: "#64748b",
              cursor: "pointer",
              lineHeight: 1,
            }}
            aria-label="Close"
          >
            ×
          </button>
        </div>

        {/* Supplier + Store ID */}

        <div className="ec-form-row">
          <div className="ec-field">
            <label>Supplier <span style={{ color: "#ef4444" }}>*</span></label>

            <select
              className="ec-input"
              value={form.supplier}
              onChange={(e) =>
                set("supplier", e.target.value)
              }
            >
              <option value="">
                {suppliers && suppliers.length > 0
                  ? "Select Supplier"
                  : "-- No suppliers found --"}
              </option>

              {suppliers?.map((supplier) => (
                <option
                  key={supplier.id}
                  value={supplier.id}
                >
                  {supplier.name}
                </option>
              ))}
            </select>
          </div>

          <div className="ec-field">
            <label>Store / Destination <span style={{ color: "#ef4444" }}>*</span></label>

            {stores && stores.length > 0 ? (
              <select
                className="ec-input"
                value={form.storeId}
                onChange={(e) => set("storeId", e.target.value)}
              >
                <option value="">-- Select Store --</option>
                {stores.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.name || s.store_name || `Store #${s.id}`}
                  </option>
                ))}
              </select>
            ) : (
              <input
                className="ec-input"
                type="number"
                value={form.storeId}
                onChange={(e) =>
                  set("storeId", e.target.value)
                }
                placeholder="Enter Store"
              />
            )}
          </div>
        </div>

        {/* Invoice Number */}

        <div className="ec-form-row">
          <div className="ec-field">
            <label>Invoice Number</label>

            <input
              className="ec-input"
              value={form.invoiceNumber}
              onChange={(e) =>
                set(
                  "invoiceNumber",
                  e.target.value
                )
              }
              placeholder="e.g. INV-1001"
            />
          </div>

          <div className="ec-field">
            <label>Expected Delivery Date</label>

            <input
              className="ec-input"
              type="date"
              value={form.purchaseDate}
              onChange={(e) =>
                set(
                  "purchaseDate",
                  e.target.value
                )
              }
            />
          </div>
        </div>

        {/* Main Body: Warehouse & Shipping Charges */}
        <div className="ec-form-row">
            <div className="ec-field">
              <label>Warehouse</label>
              <select
                className="ec-input"
                value={form.warehouseId || ""}
                onChange={(e) => set("warehouseId", e.target.value)}
              >
                <option value="">-- Select Warehouse --</option>
                {(Array.isArray(warehouses) ? warehouses : []).map((w) => (
                  <option key={w.id} value={String(w.id)}>
                    {w.name || w.warehouse_name || `Warehouse #${w.id}`}
                  </option>
                ))}
              </select>
            </div>

            <div className="ec-field">
              <label>Shipping Charges (₹)</label>
              <input
                className="ec-input"
                type="number"
                min="0"
                step="0.01"
                value={form.shippingCharges ?? ""}
                onChange={(e) => set("shippingCharges", e.target.value)}
                placeholder="0"
              />
            </div>
          </div>

        {/* Discount & Notes (above Item Details) */}
        <div className="ec-form-row">
          <div className="ec-field">
            <label>Discount (₹)</label>
            <input
              className="ec-input"
              type="number"
              min="0"
              value={form.discount}
              onChange={(e) => set("discount", e.target.value)}
              placeholder="0"
            />
          </div>

          <div className="ec-field">
            <label>Notes</label>
            <input
              className="ec-input"
              value={form.remarks}
              onChange={(e) => set("remarks", e.target.value)}
              placeholder="Optional notes"
            />
          </div>
        </div>

        {/* Sub-body: Product & Item Details */}
        <div style={{ border: "1px solid #e2e8f0", borderRadius: 10, padding: "12px 14px", background: "#f8fafc", marginBottom: 14 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#475569", marginBottom: 10, textTransform: "uppercase" }}>
              Item Details
            </div>
            <div className="ec-form-row">
              <div className="ec-field">
                <label>Product <span style={{ color: "#ef4444" }}>*</span></label>
                <select
                  className="ec-input"
                  value={form.productId || (Array.isArray(products) && products[0]?.id ? String(products[0].id) : "")}
                  onChange={(e) => {
                    const pid = e.target.value;
                    set("productId", pid);
                    const selProd = (Array.isArray(products) ? products : []).find((p) => String(p.id) === String(pid));
                    if (selProd) {
                      const price = Number(selProd.cost_price || selProd.purchase_price || selProd.price || 100);
                      const qty = Number(form.items) || 1;
                      set("subtotal", String(price * qty));
                      set("total", String(price * qty));
                    }
                  }}
                >
                  <option value="">-- Select Product --</option>
                  {(Array.isArray(products) ? products : []).map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      {p.name || p.product_name || `Product #${p.id}`} {p.sku ? `(${p.sku})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="ec-field">
                <label>Quantity <span style={{ color: "#ef4444" }}>*</span></label>
                <input
                  className="ec-input"
                  type="number"
                  min="1"
                  value={form.items}
                  onChange={(e) => set("items", e.target.value)}
                  placeholder="Enter quantity"
                />
              </div>
            </div>

            <div className="ec-form-row">
              <div className="ec-field">
                <label>Unit Cost (₹) <span style={{ color: "#ef4444" }}>*</span></label>
                <input
                  className="ec-input"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={form.unitCost ?? ""}
                  onChange={(e) => set("unitCost", e.target.value)}
                  placeholder="0"
                />
              </div>

              <div className="ec-field">
                <label>Unit Price (₹) <span style={{ color: "#ef4444" }}>*</span></label>
                <input
                  className="ec-input"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={form.unitPrice ?? ""}
                  onChange={(e) => set("unitPrice", e.target.value)}
                  placeholder="0"
                />
              </div>
            </div>

            <div className="ec-form-row">
              <div className="ec-field">
                <label>Tax Rate (%)</label>
                <input
                  className="ec-input"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={form.taxRate ?? ""}
                  onChange={(e) => set("taxRate", e.target.value)}
                  placeholder="0"
                />
              </div>

              <div className="ec-field">
                <label>HSN Code</label>
                <input
                  className="ec-input"
                  type="text"
                  value={form.hsnCode ?? ""}
                  onChange={(e) => set("hsnCode", e.target.value)}
                  placeholder="e.g. 1234"
                />
              </div>
            </div>

            <div className="ec-form-row">
              <div className="ec-field">
                <label>Unit of Measure</label>
                <select
                  className="ec-input"
                  value={form.unitOfMeasure || "pcs"}
                  onChange={(e) => set("unitOfMeasure", e.target.value)}
                >
                  <option value="pcs">pcs</option>
                  <option value="kg">kg</option>
                  <option value="box">box</option>
                  <option value="ltr">ltr</option>
                  <option value="set">set</option>
                </select>
              </div>
            </div>
          </div>

        {/* Footer Buttons */}

        {/* Buttons */}

        <div
          style={{
            display: "flex",
            gap: 10,
            justifyContent: "flex-end",
            marginTop: 20,
          }}
        >
          <button
            type="button"
            className="adm-btn-secondary"
            onClick={onClose}
          >
            Cancel
          </button>

          <button
            type="button"
            className="adm-btn-primary"
            onClick={handleSubmit}
          >
            {isNew ? (
              "Save Purchase"
            ) : (
              <>
                <BsCheckCircleFill
                  size={13}
                />
                Save Changes
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

/* =====================================================
   PURCHASE DETAILS MODAL
===================================================== */

const PurchaseDetailsModal = ({
  purchase,
  onClose,
  onDownloadPdf,
  onPreviewPdf,
}) => {
  if (!purchase) return null;

  const displayStatus = getDisplayStatus(
    purchase.status ||
      purchase.backendStatus ||
      purchase?.rawData?.status
  );

  const sc =
    STATUS_CONFIG[displayStatus] ||
    STATUS_CONFIG.Pending;

  const rawItems =
    getPurchaseItems({
      items: purchase?.itemDetails,
    }).length > 0
      ? getPurchaseItems({
          items: purchase?.itemDetails,
        })
      : getPurchaseItems(
          purchase?.rawData || purchase
        );

  return (
    <div
      className="ec-modal-overlay"
      onClick={onClose}
    >
      <div
        className="ec-modal"
        style={{
          maxWidth: 650,
          maxHeight: "90vh",
          overflowY: "auto",
        }}
        onClick={(e) =>
          e.stopPropagation()
        }
      >
        {/* HEADER */}

        <div className="ec-modal-header">
          <div>
            <h3
              style={{
                fontWeight: 700,
                fontSize: 16,
                color: "#111827",
              }}
            >
              Purchase Order
            </h3>

            <p
              style={{
                fontSize: 12,
                color: "#9ca3af",
                marginTop: 2,
              }}
            >
              Purchase order details
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              background: "none",
              border: "none",
              fontSize: 18,
              color: "#64748b",
              cursor: "pointer",
              lineHeight: 1,
            }}
            aria-label="Close"
          >
            ×
          </button>
        </div>

        {/* DETAILS */}
        {purchase.loading && (
          <div style={{ padding: "10px 12px", background: "#eff6ff", color: "#1d4ed8", borderRadius: 8, fontSize: 12, marginBottom: 12 }}>
            Loading purchase order details...
          </div>
        )}
        {purchase.error && (
          <div style={{ padding: "10px 12px", background: "#fef2f2", color: "#dc2626", borderRadius: 8, fontSize: 12, marginBottom: 12 }}>
            {purchase.error}
          </div>
        )}

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 12,
          }}
        >
          {[
            ["Order ID", purchase?.rawData?.id ?? purchase.backendId ?? "-"],
            ["Order Number", purchase?.rawData?.order_number ?? purchase.order_number ?? purchase.id ?? "-"],
            ["PO Number", purchase?.rawData?.po_number ?? purchase.po_number ?? purchase.id ?? "-"],
            ["Invoice Number", purchase?.rawData?.invoice_number ?? purchase.invoiceNumber ?? "-"],
            ["Status", purchase?.rawData?.status ?? purchase.status ?? "-"],
            ["Supplier Name", purchase?.rawData?.supplier_name ?? purchase.supplier ?? "-"],
            ["Supplier Email", purchase?.rawData?.supplier_email ?? purchase.supplier_email ?? "-"],
            ["Supplier Phone", purchase?.rawData?.supplier_phone ?? purchase.supplier_phone ?? "-"],
            ["Supplier GSTIN", purchase?.rawData?.supplier_gstin ?? purchase.supplier_gstin ?? "-"],
            ["Store Name", purchase?.rawData?.store_name ?? purchase.storeName ?? (purchase.storeId ? `Store #${purchase.storeId}` : "-")],
            ["Warehouse Name", purchase?.rawData?.warehouse_name ?? purchase.warehouse_name ?? (purchase.warehouseId ? `Warehouse #${purchase.warehouseId}` : "-")],
            ["Subtotal", formatINR(purchase?.rawData?.subtotal ?? purchase.subtotal ?? 0)],
            ["Tax Amount", formatINR(purchase?.rawData?.tax_amount ?? purchase.tax_amount ?? 0)],
            ["Discount Amount", formatINR(purchase?.rawData?.discount_amount ?? purchase.discount_amount ?? 0)],
            ["Shipping Charges", formatINR(purchase?.rawData?.shipping_charges ?? purchase.shipping_charges ?? 0)],
            ["Total Amount", formatINR(purchase?.rawData?.total_amount ?? purchase.total_amount ?? purchase.total ?? 0)],
            ["Expected Delivery", (purchase?.rawData?.expected_delivery_date ?? purchase.expected_delivery_date) ? formatDisplayDate(purchase?.rawData?.expected_delivery_date ?? purchase.expected_delivery_date) : "-"],
            ["Created By", purchase?.rawData?.created_by_name ?? purchase.created_by_name ?? "-"],
            ["Created Date", formatDisplayDate(purchase?.rawData?.created_at ?? purchase.purchaseDate)],
            ["Approved By", purchase?.rawData?.approved_by_name ?? purchase.approved_by_name ?? "-"],
            ["Approved Date", (purchase?.rawData?.approved_at ?? purchase.approved_at) ? formatDisplayDate(purchase?.rawData?.approved_at ?? purchase.approved_at) : "-"],
            ...((purchase?.rawData?.cancelled_at ?? purchase.cancelled_at) ? [["Cancellation Date", formatDisplayDate(purchase?.rawData?.cancelled_at ?? purchase.cancelled_at)]] : []),
            ...((purchase?.rawData?.cancellation_reason ?? purchase.cancellation_reason) ? [["Cancellation Reason", purchase?.rawData?.cancellation_reason ?? purchase.cancellation_reason]] : []),
            ["Total Quantity", purchase?.rawData?.total_quantity ?? purchase.total_quantity ?? purchase.items ?? 0],
            ["Total Received Quantity", purchase?.rawData?.total_received_quantity ?? purchase.total_received_quantity ?? 0],
            ["Remaining Quantity", purchase?.rawData?.remaining_quantity ?? purchase?.rawData?.remaining ?? purchase.remaining_quantity ?? purchase.remaining ?? 0],
            ["Notes", purchase?.rawData?.notes ?? purchase.notes ?? "-"],
          ].map(([label, value]) => (
            <div
              key={label}
              style={{
                background: "#f9fafb",
                borderRadius: 8,
                padding: "10px 12px",
              }}
            >
              <p
                style={{
                  fontSize: 10,
                  color: "#9ca3af",
                  fontWeight: 600,
                  textTransform:
                    "uppercase",
                }}
              >
                {label}
              </p>

              <p
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: "#111827",
                  marginTop: 3,
                }}
              >
                {value ?? "-"}
              </p>
            </div>
          ))}
        </div>

        {/* STATUS */}

        <div
          style={{
            marginTop: 14,
          }}
        >
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              padding: "5px 10px",
              borderRadius: 20,
              fontSize: 11,
              fontWeight: 700,
              background: sc.bg,
              color: sc.color,
            }}
          >
            {sc.icon}
            {displayStatus}
          </span>
        </div>

        {/* ITEMS */}

        {rawItems.length > 0 && (
          <div style={{ marginTop: 16 }}>
            <p
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: "#374151",
                marginBottom: 8,
              }}
            >
              Purchase Items
            </p>

            <div
              style={{
                border: "1px solid #e5e7eb",
                borderRadius: 8,
                overflowX: "auto",
              }}
            >
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                }}
              >
                <thead>
                  <tr style={{ background: "#f9fafb" }}>
                    {[
                      "Product ID",
                      "Product Name",
                      "SKU",
                      "Quantity",
                      "Unit Price",
                      "Total",
                    ].map((heading) => (
                      <th
                        key={heading}
                        style={{
                          padding: "8px 10px",
                          textAlign:
                            heading === "Unit Price" || heading === "Total"
                              ? "right"
                              : "left",
                          fontSize: 10,
                          color: "#6b7280",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {rawItems.map((item, index) => {
                    const product =
                      item?.product ||
                      item?.product_details ||
                      item?.productDetail ||
                      {};

                    const productName =
                      item?.product_name ||
                      item?.productName ||
                      product?.name ||
                      "-";

                    const sku =
                      item?.sku ||
                      item?.product_sku ||
                      product?.sku ||
                      "-";

                    const quantity = Number(item?.quantity || 0);

                    const unitPrice = Number(
                      item?.unit_price ??
                        item?.unitPrice ??
                        0
                    );

                    const lineTotal = Number(
                      item?.total ??
                        item?.total_amount ??
                        quantity * unitPrice
                    );

                    return (
                      <tr
                        key={item?.id ?? index}
                        style={{
                          borderTop:
                            "1px solid #f3f4f6",
                        }}
                      >
                        <td
                          style={{
                            padding: "8px 10px",
                            fontSize: 11,
                            color: "#374151",
                          }}
                        >
                          {item?.product_id ??
                            product?.id ??
                            "-"}
                        </td>

                        <td
                          style={{
                            padding: "8px 10px",
                            fontSize: 11,
                            color: "#374151",
                          }}
                        >
                          {productName}
                        </td>

                        <td
                          style={{
                            padding: "8px 10px",
                            fontSize: 11,
                            color: "#374151",
                          }}
                        >
                          {sku}
                        </td>

                        <td
                          style={{
                            padding: "8px 10px",
                            fontSize: 11,
                            color: "#374151",
                          }}
                        >
                          {quantity}
                        </td>

                        <td
                          style={{
                            padding: "8px 10px",
                            textAlign: "right",
                            fontSize: 11,
                            color: "#374151",
                          }}
                        >
                          {fmt(unitPrice)}
                        </td>

                        <td
                          style={{
                            padding: "8px 10px",
                            textAlign: "right",
                            fontSize: 11,
                            fontWeight: 600,
                            color: "#111827",
                          }}
                        >
                          {fmt(lineTotal)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* LINKED GRNs (GET /api/v1/purchase-orders/{id}/grns) */}
        <div style={{ marginTop: 16 }}>
          <p
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: "#374151",
              marginBottom: 8,
            }}
          >
            Goods Receipt Notes (GRNs)
          </p>
          {purchase.grnsLoading ? (
            <div style={{ padding: "10px 12px", background: "#eff6ff", color: "#1d4ed8", borderRadius: 8, fontSize: 12 }}>
              Loading GRNs...
            </div>
          ) : purchase.grnsError ? (
            <div style={{ padding: "10px 12px", background: "#fef2f2", color: "#dc2626", borderRadius: 8, fontSize: 12 }}>
              {purchase.grnsError}
            </div>
          ) : !Array.isArray(purchase.poGrns) || purchase.poGrns.length === 0 ? (
            <div style={{ padding: "10px 12px", background: "#f9fafb", color: "#6b7280", borderRadius: 8, fontSize: 12 }}>
              No GRNs recorded for this purchase order.
            </div>
          ) : (
            <div style={{ border: "1px solid #f3f4f6", borderRadius: 8, overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ background: "#f9fafb" }}>
                    {["GRN #", "Warehouse", "Status", "Received At", "Items", "Received", "Accepted", "Rejected", "Total Cost"].map((h) => (
                      <th
                        key={h}
                        style={{
                          padding: "8px 10px",
                          textAlign: ["Items", "Received", "Accepted", "Rejected", "Total Cost"].includes(h) ? "right" : "left",
                          fontSize: 10,
                          color: "#6b7280",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {purchase.poGrns.map((grn, idx) => (
                    <tr key={grn.id ?? idx} style={{ borderTop: "1px solid #f3f4f6" }}>
                      <td style={{ padding: "8px 10px", fontSize: 11, fontWeight: 600, color: "#4f46e5" }}>
                        {grn.grn_number || (grn.id ? `GRN-${grn.id}` : "-")}
                      </td>
                      <td style={{ padding: "8px 10px", fontSize: 11, color: "#374151" }}>
                        {grn.warehouse_name || (grn.warehouse_id ? `Warehouse #${grn.warehouse_id}` : "-")}
                      </td>
                      <td style={{ padding: "8px 10px", fontSize: 11, color: "#374151", textTransform: "capitalize" }}>
                        {grn.status || "-"}
                      </td>
                      <td style={{ padding: "8px 10px", fontSize: 11, color: "#6b7280" }}>
                        {grn.received_at ? formatDisplayDate(grn.received_at) : "-"}
                      </td>
                      <td style={{ padding: "8px 10px", textAlign: "right", fontSize: 11, color: "#374151" }}>
                        {grn.total_items_count ?? (Array.isArray(grn.items) ? grn.items.length : 0)}
                      </td>
                      <td style={{ padding: "8px 10px", textAlign: "right", fontSize: 11, color: "#059669", fontWeight: 600 }}>
                        {grn.total_received_quantity ?? 0}
                      </td>
                      <td style={{ padding: "8px 10px", textAlign: "right", fontSize: 11, color: "#374151" }}>
                        {grn.total_accepted_quantity ?? 0}
                      </td>
                      <td style={{ padding: "8px 10px", textAlign: "right", fontSize: 11, color: Number(grn.total_rejected_quantity) > 0 ? "#dc2626" : "#374151" }}>
                        {grn.total_rejected_quantity ?? 0}
                      </td>
                      <td style={{ padding: "8px 10px", textAlign: "right", fontSize: 11, fontWeight: 600, color: "#111827" }}>
                        {fmt(Number(grn.total_cost_value ?? 0))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* REMARKS */}

        {purchase.remarks && (
          <div
            style={{
              marginTop: 14,
              background: "#f9fafb",
              borderRadius: 8,
              padding: "10px 12px",
            }}
          >
            <p
              style={{
                fontSize: 10,
                color: "#9ca3af",
                fontWeight: 600,
                textTransform:
                  "uppercase",
              }}
            >
              Remarks
            </p>

            <p
              style={{
                fontSize: 12,
                color: "#374151",
                marginTop: 4,
              }}
            >
              {purchase.remarks}
            </p>
          </div>
        )}

        {/* TOTAL */}

        <div
          style={{
            marginTop: 16,
            background: "#eef2ff",
            borderRadius: 8,
            padding: "12px 14px",
            display: "flex",
            justifyContent:
              "space-between",
          }}
        >
          <span
            style={{
              fontWeight: 700,
              color: "#374151",
            }}
          >
            Total Amount
          </span>

          <span
            style={{
              fontWeight: 800,
              color: "#6366f1",
              fontSize: 16,
            }}
          >
            {fmt(purchase.total)}
          </span>
        </div>

        {(typeof onPreviewPdf === "function" || typeof onDownloadPdf === "function") && (
          <div style={{ marginTop: 16, display: "flex", justifyContent: "flex-end", gap: 10 }}>
            {typeof onPreviewPdf === "function" && (
              <button
                type="button"
                className="adm-btn-secondary"
                onClick={() => onPreviewPdf(purchase)}
                style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
              >
                <BsEye size={14} />
                Preview PDF
              </button>
            )}
            {typeof onDownloadPdf === "function" && (
              <button
                type="button"
                className="ec-btn-primary"
                onClick={() => onDownloadPdf(purchase)}
                style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
              >
                <BsDownload size={14} />
                Download PDF
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

/* =====================================================
   PURCHASES PAGE
===================================================== */

const getPurchaseStatus = (purchase) => {
  return String(
    purchase?.backendStatus ||
      purchase?.rawData?.status ||
      purchase?.status ||
      ""
  ).trim().toLowerCase();
};

const isDraftPurchase = (purchase) => {
  const st = getPurchaseStatus(purchase);
  return st === "draft" || st === "pending";
};

const isApprovedPurchase = (purchase) => {
  const st = getPurchaseStatus(purchase);
  return st === "approved";
};

const isReceivedPurchase = (purchase) => {
  const st = getPurchaseStatus(purchase);
  return st === "received";
};

const isCancelledPurchase = (purchase) => {
  const st = getPurchaseStatus(purchase);
  return st === "cancelled" || st === "canceled";
};

const isReceivablePurchase = (purchase) => {
  const st = getPurchaseStatus(purchase);
  return st === "approved" || st === "draft" || st === "pending";
};

const Purchases = () => {
  const [searchParams] = useSearchParams();
  const [purchases, setPurchases] =
    useState([]);

  const [suppliers, setSuppliers] =
    useState([]);

  const [stores, setStores] =
    useState([]);

  const [warehouses, setWarehouses] =
    useState([]);

  const [products, setProducts] =
    useState([]);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  const [success, setSuccess] =
    useState("");

  const [search, setSearch] =
    useState("");

  const [filterStatus, setFilterStatus] = useState(() => {
    const st = searchParams.get("status");
    return st ? String(st) : "All";
  });

  const [supplierFilter, setSupplierFilter] =
    useState("All");

  const [page, setPage] =
    useState(1);
  const [pageSize, setPageSize] =
    useState(PAGE_SIZE);

  const [modal, setModal] =
    useState(null);

  const [purchaseToDelete, setPurchaseToDelete] =
    useState(null);

  const [deletingId, setDeletingId] =
    useState(null);

  const [deleteError, setDeleteError] =
    useState("");

  // APPROVE STATE
  const [purchaseToApprove, setPurchaseToApprove] =
    useState(null);
  const [approvingId, setApprovingId] =
    useState(null);
  const [approveError, setApproveError] =
    useState("");

  // RECEIVE STATE
  const [purchaseToReceive, setPurchaseToReceive] =
    useState(null);
  const [receivingId, setReceivingId] =
    useState(null);
  const [receiveInvoiceNo, setReceiveInvoiceNo] =
    useState("");
  const [receiveNotes, setReceiveNotes] =
    useState("");
  const [receiveItems, setReceiveItems] =
    useState([]);
  const [receiveLoadingItems, setReceiveLoadingItems] =
    useState(false);
  const [receiveError, setReceiveError] =
    useState("");

  // CANCEL STATE
  const [purchaseToCancel, setPurchaseToCancel] =
    useState(null);
  const [cancellingId, setCancellingId] =
    useState(null);
  const [cancelReason, setCancelReason] =
    useState("");
  const [cancelError, setCancelError] =
    useState("");

  // DOWNLOAD & PREVIEW PDF STATE
  const [downloadingId, setDownloadingId] =
    useState(null);
  const [previewingId, setPreviewingId] =
    useState(null);
  const [pdfPreview, setPdfPreview] =
    useState(null);

  useEffect(() => {
    return () => {
      if (pdfPreview?.url) {
        window.URL.revokeObjectURL(pdfPreview.url);
      }
    };
  }, [pdfPreview?.url]);

  /* =====================================================
     NORMALIZE SINGLE PURCHASE RESPONSE
  ===================================================== */

  const normalizePurchaseDetails = (
    response
  ) => {
    const root =
      response?.data ?? response;

    return (
      root?.data ??
      root?.purchase_order ??
      root?.purchaseOrder ??
      root?.purchase ??
      root ??
      {}
    );
  };

  /* =====================================================
     VIEW PURCHASE
  ===================================================== */

  const handleViewPurchase = async (
    purchase
  ) => {
    const poId = Number(
      purchase?.backendId ||
        purchase?.id ||
        purchase?.purchase_order_id ||
        purchase?.rawData?.id ||
        purchase?.rawData?.purchase_order_id
    );

    if (!Number.isSafeInteger(poId) || poId <= 0) {
      alert("Valid Purchase Order ID not found.");
      return;
    }

    console.log(
      "VIEW PURCHASE CLICKED:",
      purchase
    );

    setModal({
      type: "view",
      purchase: {
        ...purchase,
        loading: true,
        error: "",
        grnsLoading: true,
        grnsError: "",
        poGrns: [],
        rawData:
          purchase.rawData || {},
      },
    });

    try {
      const [poRes, grnsRes] = await Promise.allSettled([
        getPurchaseOrderById(poId),
        getPurchaseOrderGRNs(poId),
      ]);

      if (poRes.status === "rejected") {
        throw poRes.reason;
      }

      const response = poRes.value;
      const grnPayload = grnsRes.status === "fulfilled" ? grnsRes.value : null;
      const grnList = Array.isArray(grnPayload)
        ? grnPayload
        : Array.isArray(grnPayload?.data)
          ? grnPayload.data
          : Array.isArray(grnPayload?.items)
            ? grnPayload.items
            : [];
      const grnsErrMsg =
        grnsRes.status === "rejected"
          ? extractErrorMessage(grnsRes.reason, "Failed to load GRNs for this purchase order.")
          : "";

      console.log(
        "SINGLE PURCHASE API:",
        response
      );

      const details =
        normalizePurchaseDetails(
          response
        );

      console.log(
        "NORMALIZED PURCHASE DETAILS:",
        details
      );

      setModal((currentModal) => {
        if (
          currentModal?.type !==
            "view" ||
          currentModal?.purchase
            ?.backendId !==
            purchase.backendId
        ) {
          return currentModal;
        }

        const backendStatus =
          String(
            details?.status ||
              purchase.backendStatus ||
              ""
          ).toLowerCase();

        return {
          type: "view",

          purchase: {
            ...currentModal.purchase,
            ...(details || {}),
            loading: false,
            error: "",
            grnsLoading: false,
            grnsError: grnsErrMsg,
            poGrns: grnList,

            backendId:
              details?.id ??
              currentModal.purchase
                .backendId,

            id:
              details?.po_number ??
              currentModal.purchase.id,

            supplierId:
              details?.supplier_id ??
              details?.supplierId ??
              currentModal.purchase
                .supplierId,

            supplier:
              details?.supplier_name ||
              details?.supplierName ||
              details?.supplier?.name ||
              details?.vendor_name ||
              currentModal.purchase
                .supplier,

            storeId:
              details?.store_id ??
              details?.storeId ??
              currentModal.purchase
                .storeId,

            warehouseId:
              details?.warehouse_id ??
              details?.warehouseId ??
              currentModal.purchase
                .warehouseId,

            storeName:
              details?.store_name ||
              details?.storeName ||
              details?.store?.name ||
              details?.store?.store_name ||
              details?.warehouse_name ||
              details?.warehouseName ||
              details?.warehouse?.name ||
              currentModal.purchase
                .storeName,

            invoiceNumber:
              details?.invoice_number ??
              details?.invoice_no ??
              currentModal.purchase
                .invoiceNumber ??
              "-",

            purchaseDate:
              details?.created_at ??
              currentModal.purchase
                .purchaseDate,

            paymentStatus:
              details?.payment_status ??
              details?.paymentStatus ??
              currentModal.purchase
                .paymentStatus,

            status:
              backendStatus ===
              "received"
                ? "Received"
                : backendStatus ===
                  "cancelled"
                ? "Cancelled"
                : backendStatus ===
                  "draft"
                ? "Pending"
                : currentModal.purchase
                    .status,

            backendStatus,

            itemDetails:
              getPurchaseItems(details).length > 0
                ? getPurchaseItems(details)
                : currentModal.purchase
                    .itemDetails || [],

            rawData: {
              ...(currentModal
                .purchase.rawData ||
                {}),
              ...(details || {}),
              items:
                getPurchaseItems(details).length > 0
                  ? getPurchaseItems(details)
                  : getPurchaseItems(
                      currentModal.purchase
                        .rawData || {}
                    ),
            },

            remarks:
              details?.remarks ??
              currentModal.purchase
                .remarks,

            total: Number(
              details?.total_amount ??
                currentModal.purchase
                  .total ??
                0
            ),

            items:
              getPurchaseItems(details).reduce(
                (sum, item) =>
                  sum +
                  Number(
                    item?.quantity || 0
                  ),
                0
              ) ||
              currentModal.purchase
                .items ||
              0,
          },
        };
      });
    } catch (err) {
      console.error(
        "Get Single Purchase Error:",
        err
      );

      console.error(
        "Response:",
        err?.response?.data
      );

      const errMsg =
        err?.response?.data?.detail ||
        err?.response?.data?.message ||
        err?.message ||
        "Failed to load purchase order details.";

      setModal((currentModal) => {
        if (
          currentModal?.type !== "view" ||
          currentModal?.purchase?.backendId !== purchase.backendId
        ) {
          return currentModal;
        }
        return {
          ...currentModal,
          purchase: {
            ...currentModal.purchase,
            loading: false,
            grnsLoading: false,
            error: typeof errMsg === "string" ? errMsg : JSON.stringify(errMsg),
          },
        };
      });
    }
  };

  /* =====================================================
     RECEIVE PURCHASE
  ===================================================== */

  /* =====================================================
     APPROVE PURCHASE ORDER
  ===================================================== */
  const handleApproveClick = (purchase) => {
    const currentStatus = String(
      purchase?.backendStatus ||
        purchase?.rawData?.status ||
        purchase?.status ||
        ""
    )
      .trim()
      .toLowerCase();
    const poLabel = purchase?.poNumber || purchase?.id || `#${purchase?.backendId || ""}`;

    if (currentStatus !== "draft") {
      const msg = `Cannot approve purchase order '${poLabel}': current status is '${currentStatus || "unknown"}' (must be 'draft').`;
      setError(msg);
      notificationService.error(msg);
      return;
    }

    setApproveError("");
    setPurchaseToApprove(purchase);
  };

  const handleCancelApprove = () => {
    if (approvingId !== null) return;
    setPurchaseToApprove(null);
    setApproveError("");
  };

  const handleConfirmApprove = async () => {
    if (!purchaseToApprove || approvingId !== null) return;
    const actualId =
      purchaseToApprove.backendId ??
      purchaseToApprove?.rawData?.id ??
      purchaseToApprove.id;

    if (!actualId) {
      setApproveError("Purchase order ID is required for approval.");
      return;
    }

    const currentStatus = String(
      purchaseToApprove?.backendStatus ||
        purchaseToApprove?.rawData?.status ||
        purchaseToApprove?.status ||
        ""
    )
      .trim()
      .toLowerCase();
    const poLabel = purchaseToApprove?.poNumber || purchaseToApprove?.id || `#${actualId}`;

    if (currentStatus !== "draft") {
      const msg = `Cannot approve purchase order '${poLabel}': current status is '${currentStatus || "unknown"}' (must be 'draft').`;
      setApproveError(msg);
      notificationService.error(msg);
      return;
    }

    try {
      setApprovingId(actualId);
      setApproveError("");
      const response = await approvePurchaseOrder(actualId);
      const approvedObj = response?.data ?? response;
      const successMsg =
        response?.message ||
        response?.data?.message ||
        `Purchase order ${poLabel} approved successfully.`;
      setSuccess(successMsg);
      notificationService.success(successMsg);
      setError("");
      setPurchaseToApprove(null);

      if (modal?.type === "view" && modal?.purchase?.backendId === actualId) {
        setModal((curr) =>
          curr?.type === "view"
            ? {
                ...curr,
                purchase: {
                  ...curr.purchase,
                  ...(approvedObj && typeof approvedObj === "object" ? approvedObj : {}),
                  backendStatus: approvedObj?.status || "approved",
                  status: approvedObj?.status || "approved",
                  rawData: {
                    ...(curr.purchase.rawData || {}),
                    ...(approvedObj && typeof approvedObj === "object" ? approvedObj : {}),
                    status: approvedObj?.status || "approved",
                  },
                },
              }
            : curr
        );
      }

      await fetchPurchases();
    } catch (err) {
      console.error("Approve Purchase Error:", err);
      let errMsg = extractErrorMessage(err, "Failed to approve purchase order.");
      if (err?.response?.status === 401) {
        errMsg =
          err?.response?.data?.message ||
          err?.response?.data?.detail?.message ||
          "Invalid or expired token (401). Please log in again.";
      }
      setApproveError(errMsg);
      notificationService.error(errMsg);
    } finally {
      setApprovingId(null);
    }
  };

  /* =====================================================
     RECEIVE PURCHASE ORDER
  ===================================================== */
  const handleReceiveClick = async (purchase) => {
    setReceiveError("");
    setReceiveInvoiceNo(
      purchase.invoiceNumber && purchase.invoiceNumber !== "-"
        ? purchase.invoiceNumber
        : ""
    );
    setReceiveNotes("");
    setPurchaseToReceive(purchase);

    const mapItems = (raw) =>
      getPurchaseItems(raw).map((it) => ({
        product_id: Number(it?.product_id ?? it?.productId ?? it?.product?.id ?? 0),
        product_name: it?.product_name || it?.productName || it?.product?.name || `Product #${it?.product_id ?? it?.id ?? ""}`,
        quantity: Number(it?.remaining_quantity ?? it?.quantity ?? 1) || 1,
        batch_number: it?.batch_number || "",
        expiry_date: it?.expiry_date ? String(it.expiry_date).split("T")[0] : "",
      })).filter((it) => it.product_id > 0);

    let initialItems = mapItems({ items: purchase?.itemDetails?.length ? purchase.itemDetails : getPurchaseItems(purchase?.rawData || purchase) });
    setReceiveItems(initialItems);

    const actualId = purchase?.backendId ?? purchase?.rawData?.id ?? purchase?.id;
    if (initialItems.length === 0 && actualId) {
      setReceiveLoadingItems(true);
      try {
        const res = await getPurchaseOrderById(actualId);
        const details = normalizePurchaseDetails(res);
        if (details) {
          setReceiveItems(mapItems(details));
        }
      } catch (err) {
        console.warn("Could not pre-load PO items for receive:", err);
      } finally {
        setReceiveLoadingItems(false);
      }
    }
  };

  const handleCancelReceive = () => {
    if (receivingId !== null) return;
    setPurchaseToReceive(null);
    setReceiveError("");
    setReceiveNotes("");
    setReceiveItems([]);
  };

  const handleReceiveItemChange = (index, field, value) => {
    setReceiveItems((prev) =>
      prev.map((it, idx) => (idx === index ? { ...it, [field]: value } : it))
    );
  };

  const handleConfirmReceive = async () => {
    if (!purchaseToReceive || receivingId !== null) return;
    const actualId =
      purchaseToReceive.backendId ??
      purchaseToReceive?.rawData?.id ??
      purchaseToReceive.id;

    if (!actualId) {
      setReceiveError("Purchase order ID is required to receive.");
      return;
    }

    const todayStr = new Date().toISOString().split("T")[0];
    for (const it of receiveItems) {
      if (!Number.isFinite(Number(it.quantity)) || Number(it.quantity) <= 0) {
        setReceiveError(`Quantity for "${it.product_name}" must be greater than 0.`);
        return;
      }
      if (it.expiry_date && String(it.expiry_date).trim() !== "" && String(it.expiry_date).trim() < todayStr) {
        setReceiveError(`Expiry date for "${it.product_name}" cannot be in the past.`);
        return;
      }
    }

    try {
      setReceivingId(actualId);
      setReceiveError("");
      const payload = {
        invoice_number: receiveInvoiceNo.trim() ? receiveInvoiceNo.trim() : null,
        notes: receiveNotes.trim() ? receiveNotes.trim() : null,
        ...(receiveItems.length > 0
          ? {
              items: receiveItems.map((it) => ({
                product_id: Number(it.product_id),
                quantity: Number(it.quantity),
                batch_number: it.batch_number && it.batch_number.trim() ? it.batch_number.trim() : null,
                expiry_date: it.expiry_date && it.expiry_date.trim() ? it.expiry_date.trim() : null,
              })),
            }
          : {}),
      };
      const response = await receivePurchaseOrder(actualId, payload);
      const successMsg =
        response?.message ||
        response?.data?.message ||
        `Purchase order ${purchaseToReceive.id || actualId} received successfully.`;
      setSuccess(successMsg);
      notificationService.success(successMsg);
      setError("");
      setPurchaseToReceive(null);
      setReceiveNotes("");
      setReceiveItems([]);
      await fetchPurchases();
    } catch (err) {
      console.error("Receive Purchase Error:", err);
      let errMsg = extractErrorMessage(err, "Failed to receive purchase order.");
      if (err?.response?.status === 401) {
        errMsg =
          err?.response?.data?.message ||
          err?.response?.data?.detail?.message ||
          "Invalid or expired token (401). Please log in again.";
      }
      setReceiveError(errMsg);
      notificationService.error(errMsg);
    } finally {
      setReceivingId(null);
    }
  };

  const handleReceivePurchase = async (purchase) => {
    handleReceiveClick(purchase);
  };

  /* =====================================================
     CANCEL PURCHASE ORDER
  ===================================================== */
  const handleCancelClick = (purchase) => {
    const currentStatus = String(
      purchase?.backendStatus ||
        purchase?.rawData?.status ||
        purchase?.status ||
        ""
    )
      .trim()
      .toLowerCase();
    const poLabel =
      purchase?.poNumber || purchase?.id || `#${purchase?.backendId || ""}`;

    if (currentStatus === "received") {
      const msg =
        "Cannot cancel purchase order in 'received' status because stock has already been inwarded.";
      setError(msg);
      notificationService.error(msg);
      return;
    }

    if (currentStatus === "cancelled") {
      const msg = `Purchase order '${poLabel}' is already cancelled.`;
      setError(msg);
      notificationService.error(msg);
      return;
    }

    if (currentStatus !== "draft" && currentStatus !== "approved") {
      const msg = `Cannot cancel purchase order '${poLabel}': current status is '${currentStatus || "unknown"}' (must be 'draft' or 'approved').`;
      setError(msg);
      notificationService.error(msg);
      return;
    }

    setCancelError("");
    setCancelReason("");
    setPurchaseToCancel(purchase);
  };

  const handleCloseCancelModal = () => {
    if (cancellingId !== null) return;
    setPurchaseToCancel(null);
    setCancelError("");
    setCancelReason("");
  };

  const handleConfirmCancel = async () => {
    if (!purchaseToCancel || cancellingId !== null) return;
    const actualId =
      purchaseToCancel.backendId ??
      purchaseToCancel?.rawData?.id ??
      purchaseToCancel.id;

    if (!actualId) {
      setCancelError("Purchase order ID is required for cancellation.");
      return;
    }

    const currentStatus = String(
      purchaseToCancel?.backendStatus ||
        purchaseToCancel?.rawData?.status ||
        purchaseToCancel?.status ||
        ""
    )
      .trim()
      .toLowerCase();
    const poLabel =
      purchaseToCancel?.poNumber || purchaseToCancel?.id || `#${actualId}`;

    if (currentStatus === "received") {
      const msg =
        "Cannot cancel purchase order in 'received' status because stock has already been inwarded.";
      setCancelError(msg);
      notificationService.error(msg);
      return;
    }

    if (currentStatus === "cancelled") {
      const msg = `Purchase order '${poLabel}' is already cancelled.`;
      setCancelError(msg);
      notificationService.error(msg);
      return;
    }

    if (currentStatus !== "draft" && currentStatus !== "approved") {
      const msg = `Cannot cancel purchase order '${poLabel}': current status is '${currentStatus || "unknown"}' (must be 'draft' or 'approved').`;
      setCancelError(msg);
      notificationService.error(msg);
      return;
    }

    const trimmedReason = cancelReason.trim();
    if (trimmedReason.length > 0 && trimmedReason.length < 3) {
      setCancelError("Cancellation reason must be at least 3 characters.");
      return;
    }
    if (trimmedReason.length > 500) {
      setCancelError("Cancellation reason must not exceed 500 characters.");
      return;
    }

    const reason = trimmedReason || "Cancelled by procurement manager";

    try {
      setCancellingId(actualId);
      setCancelError("");
      const response = await cancelPurchaseOrder(actualId, { reason });
      const cancelledObj = response?.data ?? response;
      const successMsg =
        response?.message ||
        response?.data?.message ||
        `Purchase order ${poLabel} cancelled successfully.`;
      setSuccess(successMsg);
      notificationService.success(successMsg);
      setError("");
      setPurchaseToCancel(null);
      setCancelReason("");

      if (modal?.type === "view" && modal?.purchase?.backendId === actualId) {
        setModal((curr) =>
          curr?.type === "view"
            ? {
                ...curr,
                purchase: {
                  ...curr.purchase,
                  ...(cancelledObj && typeof cancelledObj === "object"
                    ? cancelledObj
                    : {}),
                  backendStatus: cancelledObj?.status || "cancelled",
                  status: cancelledObj?.status || "cancelled",
                  rawData: {
                    ...(curr.purchase.rawData || {}),
                    ...(cancelledObj && typeof cancelledObj === "object"
                      ? cancelledObj
                      : {}),
                    status: cancelledObj?.status || "cancelled",
                  },
                },
              }
            : curr
        );
      }

      await fetchPurchases();
    } catch (err) {
      console.error("Cancel Purchase Error:", err);
      let errMsg = extractErrorMessage(err, "Failed to cancel purchase order.");
      if (err?.response?.status === 401) {
        errMsg =
          err?.response?.data?.message ||
          err?.response?.data?.detail?.message ||
          "Invalid or expired token (401). Please log in again.";
      }
      setCancelError(errMsg);
      notificationService.error(errMsg);
    } finally {
      setCancellingId(null);
    }
  };

  /* =====================================================
     PREVIEW PURCHASE ORDER PDF
  ===================================================== */
  const handleClosePdfPreview = () => {
    if (pdfPreview?.url) {
      window.URL.revokeObjectURL(pdfPreview.url);
    }
    setPdfPreview(null);
  };

  const handlePreviewPdf = async (purchase) => {
    const actualId =
      purchase?.backendId ??
      purchase?.rawData?.id ??
      purchase?.id;

    if (!actualId) {
      notificationService.error("Purchase order ID not found.");
      return;
    }

    if (previewingId === actualId) return;

    if (pdfPreview?.url) {
      window.URL.revokeObjectURL(pdfPreview.url);
    }

    setPreviewingId(actualId);
    setPdfPreview({
      purchase,
      url: "",
      loading: true,
      error: "",
    });

    try {
      // GET /api/v1/purchase-orders/{id}/pdf?format=pdf&mode=preview
      const response = await getPurchaseOrderPdf(actualId, "pdf", "preview");

      const contentType =
        response.headers?.["content-type"] ||
        response.headers?.get?.("content-type") ||
        "";
      const blobData = response.data;

      if (
        blobData instanceof Blob &&
        (contentType.includes("application/json") ||
          blobData.type === "application/json")
      ) {
        const text = await blobData.text();
        let errMsg = "Failed to load purchase order PDF preview.";
        try {
          const json = JSON.parse(text);
          errMsg = json.detail || json.message || errMsg;
        } catch (_) {
          errMsg = text || errMsg;
        }
        throw new Error(errMsg);
      }

      const blob =
        blobData instanceof Blob
          ? (blobData.type === "application/pdf"
              ? blobData
              : new Blob([blobData], { type: "application/pdf" }))
          : new Blob([blobData], { type: "application/pdf" });

      if (blob.size === 0) {
        throw new Error("Received empty PDF response from server.");
      }

      const blobUrl = window.URL.createObjectURL(blob);
      setPdfPreview({
        purchase,
        url: blobUrl,
        loading: false,
        error: "",
      });
    } catch (err) {
      console.error("Preview PDF Error:", err);
      let errorMsg = "Failed to load purchase order PDF preview.";
      if (err?.response) {
        const status = err.response.status;
        if (err.response.data instanceof Blob) {
          try {
            const text = await err.response.data.text();
            const json = JSON.parse(text);
            errorMsg = json.detail || json.message || errorMsg;
          } catch {
            // fallback
          }
        }
        if (status === 401) {
          errorMsg = "Session expired or unauthorized. Please log in again.";
        } else if (status === 403) {
          errorMsg = "Forbidden (403): You do not have permission to preview this PDF.";
        } else if (status === 404) {
          errorMsg = `Purchase order #${actualId} PDF was not found (404).`;
        } else if (status >= 500) {
          errorMsg = `Server error (${status}): Failed to generate PDF preview.`;
        }
      } else if (err?.message) {
        errorMsg = err.message;
      }
      setPdfPreview({
        purchase,
        url: "",
        loading: false,
        error: errorMsg,
      });
      notificationService.error(errorMsg);
    } finally {
      setPreviewingId(null);
    }
  };

  /* =====================================================
     DOWNLOAD PURCHASE ORDER PDF
  ===================================================== */
  const [openDownloadMenuId, setOpenDownloadMenuId] = useState(null);
  const [openPreviewMenuId, setOpenPreviewMenuId] = useState(null);
  const [docActionModal, setDocActionModal] = useState(null);
  const [showInlinePreview, setShowInlinePreview] = useState(false);

  const handleDownloadPurchaseCsv = (purchase) => {
    const rows = [
      ["PO Number", "Supplier", "Invoice Number", "Date", "Items", "Total Amount", "Payment Status", "Status"],
      [
        purchase.id || "",
        purchase.supplier || "",
        purchase.invoiceNumber || "",
        purchase.purchaseDate || "",
        purchase.items ?? "",
        purchase.total ?? 0,
        purchase.paymentStatus || "",
        purchase.status || "",
      ],
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Purchase_Order_${purchase.id || purchase.backendId || "export"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setOpenDownloadMenuId(null);
  };

  const handleDownloadPurchaseExcel = (purchase) => {
    const html = `<table><tr><th>PO Number</th><th>Supplier</th><th>Invoice Number</th><th>Date</th><th>Items</th><th>Total Amount</th><th>Payment Status</th><th>Status</th></tr><tr><td>${purchase.id || ""}</td><td>${purchase.supplier || ""}</td><td>${purchase.invoiceNumber || ""}</td><td>${purchase.purchaseDate || ""}</td><td>${purchase.items ?? ""}</td><td>${purchase.total ?? 0}</td><td>${purchase.paymentStatus || ""}</td><td>${purchase.status || ""}</td></tr></table>`;
    const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Purchase_Order_${purchase.id || purchase.backendId || "export"}.xls`;
    a.click();
    URL.revokeObjectURL(url);
    setOpenDownloadMenuId(null);
  };

  const handleDownloadPdf = async (purchase) => {
    const actualId =
      purchase?.backendId ??
      purchase?.rawData?.id ??
      purchase?.id;

    if (!actualId) {
      alert("Purchase order ID not found.");
      return;
    }

    try {
      setDownloadingId(actualId);

      // Call backend PDF API via Axios
      // GET /api/v1/purchase-orders/{id}/pdf?format=pdf&mode=download
      const response = await getPurchaseOrderPdf(actualId, "pdf", "download");

      // Verify response content
      const contentType =
        response.headers?.["content-type"] ||
        response.headers?.get?.("content-type") ||
        "";

      let blobData = response.data;

      // If backend returned JSON error inside blob
      if (
        blobData instanceof Blob &&
        (contentType.includes("application/json") ||
          blobData.type === "application/json")
      ) {
        const text = await blobData.text();
        let errMsg = "Failed to download purchase order PDF.";
        try {
          const json = JSON.parse(text);
          errMsg = json.detail || json.message || errMsg;
        } catch (_) {
          errMsg = text || errMsg;
        }
        throw new Error(errMsg);
      } else if (typeof blobData === "object" && !(blobData instanceof Blob)) {
        throw new Error(
          blobData.detail ||
            blobData.message ||
            "Failed to download purchase order PDF."
        );
      }

      // Extract filename from Content-Disposition header if available
      const disposition =
        response.headers?.["content-disposition"] ||
        response.headers?.get?.("content-disposition") ||
        "";
      let filename = `Purchase_Order_${purchase.id || actualId}.pdf`;
      if (disposition) {
        const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
        if (utf8Match && utf8Match[1]) {
          filename = decodeURIComponent(utf8Match[1].trim());
        } else {
          const match = disposition.match(
            /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/i
          );
          if (match && match[1]) {
            filename = match[1].replace(/['"]/g, "").trim();
          }
        }
      }

      // Ensure .pdf extension
      if (!filename.toLowerCase().endsWith(".pdf")) {
        filename += ".pdf";
      }

      // Trigger browser download with binary Blob
      const blob =
        blobData instanceof Blob
          ? blobData
          : new Blob([blobData], { type: "application/pdf" });
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);

      setSuccess(
        `Purchase order ${purchase.id || actualId} PDF downloaded successfully.`
      );
    } catch (err) {
      console.error("Download PDF Error:", err);

      let errorMsg = "Failed to download purchase order PDF.";

      if (err.response) {
        const status = err.response.status;
        let serverDetail = "";

        // Axios with responseType: "blob" delivers error response body as a Blob
        if (err.response.data instanceof Blob) {
          try {
            const text = await err.response.data.text();
            const json = JSON.parse(text);
            serverDetail =
              (typeof json.detail === "object" && json.detail?.message) ||
              (typeof json.detail === "string" && json.detail) ||
              json.message ||
              json.error ||
              "";
          } catch (_) {
            // Not JSON text
          }
        } else if (
          typeof err.response.data === "object" &&
          err.response.data !== null
        ) {
          serverDetail =
            (typeof err.response.data.detail === "object" &&
              err.response.data.detail?.message) ||
            (typeof err.response.data.detail === "string" &&
              err.response.data.detail) ||
            err.response.data.message ||
            err.response.data.error ||
            "";
        }

        if (status === 401) {
          errorMsg =
            "Your session has expired or is invalid. Please log in again to download the purchase order PDF.";
        } else if (status === 403) {
          errorMsg =
            serverDetail ||
            "Forbidden (403): You do not have permission to download this purchase order PDF.";
        } else if (serverDetail) {
          errorMsg =
            typeof serverDetail === "string"
              ? serverDetail
              : JSON.stringify(serverDetail);
        } else if (status === 404) {
          errorMsg = `Purchase order #${actualId} PDF was not found (404).`;
        } else {
          errorMsg = `Server error (${status}): Failed to download purchase order PDF.`;
        }
      } else if (err.message) {
        errorMsg = err.message;
      }

      alert(errorMsg);
    } finally {
      setDownloadingId(null);
    }
  };

  /* =====================================================
     EDIT PURCHASE
  ===================================================== */

  const handleEditPurchase = (
    purchase
  ) => {
    if (!purchase?.backendId) {
      alert("Purchase ID not found.");
      return;
    }

    if (
      String(
        purchase?.backendStatus ||
          purchase?.rawData?.status ||
          ""
      ).toLowerCase() === "received"
    ) {
      console.log(
        "EDIT BLOCKED - PURCHASE IS ALREADY RECEIVED:",
        purchase
      );

      setError("This purchase is already received and can't be edited.");

      return;
    }

    if (!isDraftPurchase(purchase)) {
      console.log(
        "EDIT BLOCKED - ONLY DRAFT PURCHASES CAN BE UPDATED:",
        purchase
      );

      setError("Only draft purchase orders can be updated.");

      return;
    }

    console.log(
      "EDIT PURCHASE CLICKED:",
      purchase
    );

    setModal({
      type: "edit",
      purchase: {
        ...purchase,
        rawData:
          purchase.rawData || {},
      },
    });
  };

  /* =====================================================
     UPDATE PURCHASE STATUS
  ===================================================== */

  const handleUpdatePurchaseStatus =
    async (
      purchase,
      newStatus
    ) => {
      const actualId =
        purchase?.backendId ??
        purchase?.rawData?.id ??
        purchase?.id;
      if (!actualId) {
        notificationService.error("Purchase order ID is required.");
        return;
      }

      const normalizedStatus = String(newStatus || "").trim().toLowerCase();

      try {
        let updatedStatus;
        if (normalizedStatus === "draft") {
          updatedStatus = await updatePurchaseOrderStatus(actualId, {
            status: "draft",
          });
        } else if (normalizedStatus === "approved") {
          updatedStatus = await approvePurchaseOrder(actualId);
        } else if (normalizedStatus === "received") {
          updatedStatus = await receivePurchaseOrder(actualId, {});
        } else if (normalizedStatus === "cancelled" || normalizedStatus === "canceled") {
          updatedStatus = await cancelPurchaseOrder(actualId, {
            cancellation_reason: "Cancelled by procurement manager",
          });
        } else {
          throw new Error(
            "Status must be 'draft'. Use /approve, /receive, or /cancel for other transitions."
          );
        }

        console.log(
          "UPDATE PURCHASE STATUS API:",
          updatedStatus
        );

        const successMsg =
          updatedStatus?.message ||
          `Purchase order ${purchase.id || actualId} status updated to ${normalizedStatus}.`;
        setSuccess(successMsg);
        notificationService.success(successMsg);
        await fetchPurchases();
      } catch (err) {
        console.error(
          "Update Purchase Status Error:",
          err
        );
        const errMsg = extractErrorMessage(
          err,
          "Failed to update purchase order status."
        );
        setError(errMsg);
        notificationService.error(errMsg);
      }
    };
  /* =====================================================
     FETCH
  ===================================================== */

  const fetchPurchases = async () => {
    try {
      setLoading(true);
      setError("");

      const [suppliersData, purchasesData, storesData, warehousesData, productsData] = await Promise.allSettled([
        getSuppliers({ page_size: 100 }).catch(() => getSuppliers()),
        getAllPurchaseOrders(selectedStoreId ? { store_id: selectedStoreId } : {}),
        storeService.listStores({ include_inactive: true }).catch(() => listStores().catch(() => [])),
        getWarehouses({ page_size: 100 }).catch(() => getWarehouses().catch(() => [])),
        productService.getAll(1, 100).catch(() => ({ data: [] })),
      ]);

      // Extract suppliers safely
      const rawSuppliers = suppliersData.status === "fulfilled" ? suppliersData.value : null;
      const supplierList = extractSuppliers(rawSuppliers);
      setSuppliers(supplierList);

      // Extract stores safely
      const rawStores = storesData.status === "fulfilled" ? storesData.value : [];
      const storeList = Array.isArray(rawStores)
        ? rawStores
        : (Array.isArray(rawStores?.data)
            ? rawStores.data
            : (Array.isArray(rawStores?.items)
                ? rawStores.items
                : (Array.isArray(rawStores?.stores) ? rawStores.stores : [])));
      setStores(storeList);

      // Extract warehouses safely
      const rawWarehouses = warehousesData.status === "fulfilled" ? warehousesData.value : [];
      const warehouseList = Array.isArray(rawWarehouses)
        ? rawWarehouses
        : (Array.isArray(rawWarehouses?.data)
            ? rawWarehouses.data
            : (Array.isArray(rawWarehouses?.items)
                ? rawWarehouses.items
                : (Array.isArray(rawWarehouses?.warehouses) ? rawWarehouses.warehouses : [])));
      setWarehouses(warehouseList);

      // Extract products
      const rawProducts = productsData.status === "fulfilled" ? productsData.value : [];
      const productList = Array.isArray(rawProducts?.data?.data)
        ? rawProducts.data.data
        : Array.isArray(rawProducts?.data?.items)
        ? rawProducts.data.items
        : Array.isArray(rawProducts?.data?.products)
        ? rawProducts.data.products
        : Array.isArray(rawProducts?.data)
        ? rawProducts.data
        : Array.isArray(rawProducts?.items)
        ? rawProducts.items
        : Array.isArray(rawProducts)
        ? rawProducts
        : [];
      setProducts(productList);

      // Extract purchase orders
      if (purchasesData.status === "rejected") {
        throw purchasesData.reason;
      }

      const rawPurchases = purchasesData.value;
      const purchaseList = extractPurchaseOrdersList(rawPurchases);

      console.log("Purchase Orders API fetched all records:", purchaseList.length, purchaseList);

      const mappedPurchases = purchaseList.map((po) => {
        // Dynamic supplier mapping strictly from database / API response data
        const supId = po.supplier_id ?? po.supplierId ?? po.supplier?.id ?? "";
        const matchedSupplier = supId
          ? supplierList.find(
              (supplier) => Number(supplier.id) === Number(supId)
            )
          : null;

        const dynamicSupplierName =
          po.supplier_name ||
          po.supplierName ||
          po.supplier?.name ||
          po.vendor_name ||
          matchedSupplier?.name ||
          "";

        // Dynamic store / destination mapping strictly from database / API response data
        const stId = po.store_id ?? po.storeId ?? "";
        const whId = po.warehouse_id ?? po.warehouseId ?? "";

        const matchedStore = stId
          ? storeList.find((store) => Number(store.id) === Number(stId))
          : null;
        const matchedWarehouse = whId
          ? warehouseList.find((wh) => Number(wh.id) === Number(whId))
          : (!matchedStore && stId ? warehouseList.find((wh) => Number(wh.id) === Number(stId)) : null);

        const dynamicStoreName =
          po.store_name ||
          po.storeName ||
          po.store?.name ||
          po.store?.store_name ||
          matchedStore?.name ||
          matchedStore?.store_name ||
          po.warehouse_name ||
          po.warehouseName ||
          po.warehouse?.name ||
          matchedWarehouse?.name ||
          matchedWarehouse?.warehouse_name ||
          "";

        const itemsList = getPurchaseItems(po);
        const totalItemsCount =
          Number(po.total_quantity) > 0
            ? Number(po.total_quantity)
            : itemsList.length > 0
            ? itemsList.reduce((sum, item) => sum + Number(item.quantity || 0), 0)
            : Number(po.items_count || po.total_items || 0);

        return {
          backendId: po.id,

          id: po.po_number || po.order_number || `PO-${po.id}`,

          supplierId: supId || null,

          supplier:
            dynamicSupplierName ||
            (supId ? `Supplier #${supId}` : "-"),

          storeId: stId || null,
          warehouseId: whId || null,

          storeName:
            dynamicStoreName ||
            (stId ? `Store #${stId}` : (whId ? `Warehouse #${whId}` : "-")),

          invoiceNumber: po.invoice_number || po.invoice_no || "-",

          purchaseDate: po.created_at || "",

          items: totalItemsCount,

          subtotal: Number(po.subtotal ?? po.total_amount ?? 0),

          gst: Number(po.tax_amount || 0),
          discount: Number(po.discount_amount || 0),

          total: Number(po.total_amount || 0),

          paymentStatus:
            po.payment_status ||
            po.paymentStatus ||
            (po.status === "received" ? "Paid" : "Pending"),

          status: getDisplayStatus(po.status),

          backendStatus: String(po.status || "").toLowerCase(),

          itemDetails: itemsList,

          rawData: po,

          remarks: po.notes || po.remarks || "",
        };
      });

      setPurchases(mappedPurchases);
    } catch (err) {
      console.error("Purchase Orders API Error:", err);
      console.error("Response:", err?.response?.data);
      const errorMsg = extractErrorMessage(err, "Failed to load purchase orders.");
      setError(errorMsg);
      setPurchases([]);
    } finally {
      setLoading(false);
    }
  };

  const [poStats, setPoStats] = useState(null);

  const { selectedStoreId } = useStore();

  const loadPurchaseStats = useCallback(() => {
    const storeId = Number(selectedStoreId || localStorage.getItem("selectedStoreId")) || undefined;
    getPurchaseOrderStats(storeId ? { store_id: storeId } : {})
      .then((res) => {
        const data = res?.data ?? res;
        if (data && typeof data === "object") {
          setPoStats(data);
        }
      })
      .catch(() => null);
  }, [selectedStoreId]);

  useEffect(() => {
    fetchPurchases();
    loadPurchaseStats();

    const handleStoreChange = () => {
      fetchPurchases();
      loadPurchaseStats();
    };
    window.addEventListener("storeChanged", handleStoreChange);
    window.addEventListener("storage", handleStoreChange);
    return () => {
      window.removeEventListener("storeChanged", handleStoreChange);
      window.removeEventListener("storage", handleStoreChange);
    };
  }, [loadPurchaseStats, selectedStoreId]);

  /* =====================================================
     DELETE PURCHASE ORDER
  ===================================================== */

  const handleDeleteClick = (purchase) => {
    setDeleteError("");
    setPurchaseToDelete(purchase);
  };

  const handleCancelDelete = () => {
    if (deletingId !== null) return;
    setPurchaseToDelete(null);
    setDeleteError("");
  };

  const handleConfirmDelete = async () => {
    if (!purchaseToDelete) return;

    const actualId =
      purchaseToDelete.backendId ??
      purchaseToDelete?.rawData?.id ??
      purchaseToDelete.id;

    if (!actualId) {
      setDeleteError("Purchase order ID is required for deletion.");
      return;
    }

    try {
      setDeletingId(actualId);
      setDeleteError("");

      const response = await deletePurchaseOrder(actualId);

      const successMsg =
        response?.message ||
        response?.data?.message ||
        "Purchase order deleted successfully";

      setSuccess(successMsg);
      notificationService.success(successMsg);
      setError("");

      // Remove the deleted order from the UI only after successful API confirmation
      setPurchases((prev) =>
        prev.filter(
          (p) =>
            p.backendId !== purchaseToDelete.backendId &&
            p.id !== purchaseToDelete.id
        )
      );

      // Close the confirmation modal
      setPurchaseToDelete(null);

      // Refresh purchase orders list and related statistics
      await fetchPurchases();
    } catch (err) {
      console.error("Delete Purchase Order Error:", err);

      const errorMsg = extractErrorMessage(
        err,
        "Failed to delete purchase order."
      );

      // 409 Conflict / 422 / other API errors:
      // - Display exact backend error message in Delete modal & toast
      // - Do not treat as a GET API failure
      // - Do not remove purchase order from table
      // - Do not show success notification
      setDeleteError(errorMsg);
      notificationService.error(errorMsg);
      setSuccess("");
    } finally {
      setDeletingId(null);
    }
  };

  /* =====================================================
     SAVE
  ===================================================== */

  const handleSave = async (
    form
  ) => {
    try {
      setError("");

      /* =================================================
         CREATE
      ================================================= */

      if (modal === "new") {
        const quantity = Math.max(1, Number(form.items) || 1);
        const totalAmount = Math.max(0, Number(form.total) || 0);
        const unitPrice =
          quantity > 0 && totalAmount > 0
            ? Number((totalAmount / quantity).toFixed(2))
            : 1;

        let supplierId = Number(form.supplier);
        if (!supplierId || isNaN(supplierId)) {
          if (suppliers && suppliers.length > 0 && suppliers[0]?.id) {
            supplierId = Number(suppliers[0].id);
          } else {
            supplierId = 1;
          }
        }

        const storeId = Number(form.storeId) || undefined;
        const warehouseId = Number(form.warehouseId) || undefined;
        const productId =
          Number(form.productId) ||
          (products && products[0]?.id ? Number(products[0].id) : 1);

        const payload = {
          supplier_id: supplierId,
          ...(storeId ? { store_id: storeId } : {}),
          ...(warehouseId ? { warehouse_id: warehouseId } : {}),
          notes: form.remarks || form.notes || "Purchase created from RetailOS",
          ...(form.invoiceNumber && form.invoiceNumber !== "-"
            ? { invoice_number: form.invoiceNumber.trim() }
            : {}),
          ...(form.purchaseDate
            ? { expected_delivery_date: `${form.purchaseDate}T00:00:00` }
            : {}),
          discount_amount: Number(form.discount) || 0,
          shipping_charges: Number(form.shippingCharges ?? form.shipping_charges) || 0,
          items: [
            {
              product_id: productId,
              quantity: quantity,
              unit_cost: Number(form.unitCost) > 0 ? Number(form.unitCost) : unitPrice,
              unit_price: Number(form.unitPrice) > 0 ? Number(form.unitPrice) : unitPrice,
              tax_rate: Number(form.taxRate ?? form.gstRate ?? 0) || 0,
              ...(form.hsnCode ? { hsn_code: String(form.hsnCode).trim() } : {}),
              unit_of_measure: form.unitOfMeasure || "pcs",
            },
          ],
        };

        console.log("CREATE PAYLOAD:", payload);

        const createdResponse = await createPurchaseOrder(payload);
        console.log("CREATE SUCCESS:", createdResponse);

        setError("");
        setModal(null);
        notificationService.success("Purchase order created successfully!");
        // Purchase created successfully
        await fetchPurchases();
        return;
      }

      /* =================================================
         EDIT
      ================================================= */

      if (
        modal?.type === "edit" &&
        modal?.purchase
      ) {
        const currentPurchase =
          modal.purchase;

        const purchaseOrderId =
          currentPurchase.backendId;

        if (!purchaseOrderId) {
          alert(
            "Purchase Order ID not found."
          );
          return;
        }

        if (
          String(
            currentPurchase?.backendStatus ||
              currentPurchase?.rawData?.status ||
              ""
          ).toLowerCase() === "received"
        ) {
          alert(
            "This purchase is already received and can't be edited."
          );
          return;
        }

        if (
          !isDraftPurchase(
            currentPurchase
          )
        ) {
          console.log(
            "UPDATE BLOCKED - PURCHASE IS NOT DRAFT:",
            currentPurchase
          );

          alert(
            "Only draft purchase orders can be updated."
          );

          return;
        }

        const totalAmount =
          Number(form.total) || 0;

        const payload = {};
        const supId = Number(form.supplier);
        if (supId > 0) {
          payload.supplier_id = supId;
        }
        const stId = Number(form.storeId);
        if (stId > 0) {
          payload.store_id = stId;
        }
        if (form.invoiceNumber !== undefined) {
          payload.invoice_number =
            form.invoiceNumber && form.invoiceNumber !== "-"
              ? form.invoiceNumber.trim()
              : null;
        }
        if (form.remarks !== undefined || form.notes !== undefined) {
          const notesVal = form.remarks || form.notes || "Updated purchase order";
          payload.remarks = notesVal;
          payload.notes = notesVal;
        }

        console.log("========== UPDATE PURCHASE ==========");
        console.log("Purchase Order ID:", purchaseOrderId);
        console.log("UPDATE PAYLOAD:", payload);

        let updated;

        const updatedResponse =
          await updatePurchaseOrder(
            purchaseOrderId,
            payload
          );

        updated =
          updatedResponse?.data ??
          updatedResponse;

        console.log(
          "UPDATE PURCHASE RESPONSE:",
          updatedResponse
        );

        let updatedStatus;

        if (form.status) {
          const backendStatus =
            form.status === "Pending"
              ? "draft"
              : form.status ===
                "Received"
              ? "received"
              : form.status ===
                "Cancelled"
              ? "cancelled"
              : form.status;

          const currentStatusLower = String(
            currentPurchase.backendStatus ||
              currentPurchase.rawData?.status ||
              ""
          ).toLowerCase();

          // Only invoke status transition API if status actually changed
          if (backendStatus && backendStatus !== currentStatusLower) {
            let updatedStatusResponse;
            if (backendStatus === "draft") {
              updatedStatusResponse = await updatePurchaseOrderStatus(
                purchaseOrderId,
                { status: "draft" }
              );
            } else if (backendStatus === "approved") {
              updatedStatusResponse = await approvePurchaseOrder(purchaseOrderId);
            } else if (backendStatus === "received") {
              updatedStatusResponse = await receivePurchaseOrder(purchaseOrderId, {});
            } else if (backendStatus === "cancelled" || backendStatus === "canceled") {
              updatedStatusResponse = await cancelPurchaseOrder(purchaseOrderId, {
                cancellation_reason: "Cancelled by procurement manager",
              });
            }

            updatedStatus =
              updatedStatusResponse?.data ??
              updatedStatusResponse;

            console.log(
              "UPDATE PURCHASE STATUS RESPONSE:",
              updatedStatusResponse
            );
          }
        }

        const finalBackendStatus =
          String(
            updatedStatus?.status ||
              updated?.status ||
              currentPurchase.backendStatus ||
              ""
          ).toLowerCase();

        const updatedPurchase = {
          ...currentPurchase,

          backendId:
            updated?.id ??
            currentPurchase.backendId,

          id:
            updated?.po_number ??
            currentPurchase.id,

          supplierId:
            updated?.supplier_id ??
            Number(form.supplier),

          supplier:
            suppliers.find(
              (supplier) =>
                Number(
                  supplier.id
                ) ===
                Number(
                  updated?.supplier_id ??
                    form.supplier
                )
            )?.name ||
            `Supplier #${
              updated?.supplier_id ??
              form.supplier
            }`,

          storeId:
            updated?.store_id ??
            Number(form.storeId) ??
            currentPurchase.storeId,

          invoiceNumber:
            form.invoiceNumber ||
            updated?.invoice_number ||
            updated?.invoice_no ||
            currentPurchase.invoiceNumber,

          purchaseDate:
            updated?.created_at ??
            form.purchaseDate ??
            currentPurchase.purchaseDate,

          items:
            updated?.items?.reduce(
              (sum, item) =>
                sum + Number(item.quantity || 0),
              0
            ) ||
            Number(form.items) ||
            currentPurchase.items ||
            0,

          subtotal: Number(
            updated?.total_amount ??
              totalAmount
          ),

          gst:
            Number(form.gst) || 0,

          discount:
            Number(form.discount) ||
            0,

          total: Number(
            updated?.total_amount ??
              totalAmount
          ),

          paymentStatus:
            form.status ===
            "Received"
              ? "Paid"
              : form.paymentStatus ||
                currentPurchase.paymentStatus ||
                "Pending",

          status:
            finalBackendStatus ===
            "received"
              ? "Received"
              : finalBackendStatus ===
                "cancelled"
              ? "Cancelled"
              : finalBackendStatus ===
                "draft"
              ? "Draft"
              : form.status ||
                "Pending",

          backendStatus:
            finalBackendStatus,

          rawData: {
            ...(currentPurchase.rawData ||
              {}),
            ...(updated || {}),
          },

          remarks:
            updated?.remarks ??
            form.remarks ??
            currentPurchase.remarks ??
            "",
        };

        setPurchases((prev) =>
          prev.map((p) =>
            p.backendId ===
              purchaseOrderId ||
            p.id ===
              currentPurchase.id
              ? updatedPurchase
              : p
          )
        );

        // Also update local storage if present
        try {
          const existing = JSON.parse(localStorage.getItem("local_purchase_orders") || "[]");
          const updatedLocals = existing.map((p) => (p.id === modal.id ? updatedPurchase : p));
          localStorage.setItem("local_purchase_orders", JSON.stringify(updatedLocals));
        } catch (e) {
          console.warn("Failed to update localStorage:", e);
        }

        setModal(null);

        // Purchase updated successfully
      }
    } catch (err) {
      console.error(
        "========== PURCHASE SAVE ERROR =========="
      );

      console.error(
        "FULL ERROR:",
        err
      );

      console.error(
        "STATUS:",
        err?.response?.status
      );

      console.error(
        "RESPONSE DATA:",
        err?.response?.data
      );

      console.error(
        "REQUEST DATA:",
        err?.config?.data
      );

      const apiError =
        err?.response?.data;

      const detail =
        apiError?.detail;

      const message =
        apiError?.message ||
        detail?.message ||
        (typeof detail === "string" ? detail : null) ||
        (Array.isArray(detail)
          ? detail.map((d) => d.msg || d.message).join(", ")
          : null) ||
        err?.message ||
        "Failed to save purchase";

      setError(
        typeof message === "string"
          ? message
          : "Failed to save purchase"
      );
    }
  };

  /* =====================================================
     FILTER
  ===================================================== */

  const filtered =
    purchases.filter((purchase) => {
      const q = search.toLowerCase().trim();
      const matchSearch =
        !q ||
        purchase.id?.toLowerCase().includes(q) ||
        String(purchase.backendId || "").includes(q) ||
        purchase.supplier?.toLowerCase().includes(q) ||
        purchase.invoiceNumber?.toLowerCase().includes(q) ||
        purchase.storeName?.toLowerCase().includes(q) ||
        String(purchase.storeId || "").includes(q);

      const matchStatus =
        filterStatus === "All" ||
        purchase.status ===
          filterStatus;

      const matchSupplier =
        supplierFilter === "All" ||
        String(purchase.supplierId) === String(supplierFilter) ||
        purchase.supplier === supplierFilter;

      return (
        matchSearch &&
        matchStatus &&
        matchSupplier
      );
    });

  const isFilterActive =
    Boolean(search.trim()) ||
    filterStatus !== "All" ||
    supplierFilter !== "All";

  const handleResetFilters = () => {
    setSearch("");
    setFilterStatus("All");
    setSupplierFilter("All");
    setPage(1);
  };

  const totalPages =
    Math.max(
      1,
      Math.ceil(
        filtered.length /
          pageSize
      )
    );

  const paginated =
    filtered.slice(
      (page - 1) *
        pageSize,
      page *
        pageSize
    );

  const getPageNumbers = () => {
    const pages = [];
    if (totalPages <= 5) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      if (page <= 3) {
        pages.push(1, 2, 3, 4, "...", totalPages);
      } else if (page >= totalPages - 2) {
        pages.push(1, "...", totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
      } else {
        pages.push(1, "...", page - 1, page, page + 1, "...", totalPages);
      }
    }
    return pages;
  };

  /* =====================================================
     KPI
  ===================================================== */

  const totalPurchaseAmount =
    purchases.reduce(
      (sum, purchase) =>
        sum +
        Number(
          purchase.total || 0
        ),
      0
    );

  const pendingCount =
    purchases.filter((p) => {
      const st = getPurchaseStatus(p);
      return st === "pending" || st === "draft" || st === "approved" || st === "partially_received";
    }).length;

  const receivedCount =
    purchases.filter(
      (p) =>
        p.status === "Received"
    ).length;

  // Keep every purchase status visible in the KPI summary.
  // Previously Total included Cancelled purchases, but only
  // Received and Pending counts were shown, which made the
  // totals look mismatched.
  const cancelledCount =
    purchases.filter(
      (p) =>
        p.status === "Cancelled"
    ).length;

  const approvedCount = purchases.filter(
    (p) => p.status === "Approved"
  ).length;

  const kpis = [
    {
      label: "Total Purchases",
      value: poStats?.total_orders ?? 0,
      color: "#4f46e5",
      icon: <BsCart3 size={17} />,
      iconBg: "#eef2ff",
      iconColor: "#4f46e5",
      sub: "Recorded purchase orders",
      filterStatus: "All",
    },
    {
      label: "Draft Orders",
      value: poStats?.draft_orders ?? 0,
      color: "#64748b",
      icon: <BsClockHistory size={17} />,
      iconBg: "#f1f5f9",
      iconColor: "#64748b",
      sub: "Draft purchase orders",
      filterStatus: "Draft",
    },
    {
      label: "Approved Orders",
      value: poStats?.approved_orders ?? 0,
      color: "#2563eb",
      icon: <BsBoxSeam size={17} />,
      iconBg: "#eff6ff",
      iconColor: "#2563eb",
      sub: "Approved for delivery",
      filterStatus: "Approved",
    },
    {
      label: "Partially Received",
      value: poStats?.partially_received_orders ?? 0,
      color: "#d97706",
      icon: <BsClockHistory size={17} />,
      iconBg: "#fffbeb",
      iconColor: "#d97706",
      sub: "Partial stock inwarded",
      filterStatus: "Partially Received",
    },
    {
      label: "Received Orders",
      value: poStats?.received_orders ?? 0,
      color: "#059669",
      icon: <BsBoxSeam size={17} />,
      iconBg: "#ecfdf5",
      iconColor: "#059669",
      sub: "Inwarded to inventory",
      filterStatus: "Received",
    },
    {
      label: "Cancelled Orders",
      value: poStats?.cancelled_orders ?? 0,
      color: "#e11d48",
      icon: <BsXCircleFill size={17} />,
      iconBg: "#fff1f2",
      iconColor: "#e11d48",
      sub: "Voided or rejected",
      filterStatus: "Cancelled",
    },
    {
      label: "Purchase Value",
      value: formatCompactCurrency(Number(poStats?.total_order_value ?? 0)),
      color: "#7c3aed",
      icon: <BsCashStack size={17} />,
      iconBg: "#f5f3ff",
      iconColor: "#7c3aed",
      sub: "Cumulative order value",
      filterStatus: null,
    },
    {
      label: "Received Value",
      value: formatCompactCurrency(Number(poStats?.total_received_value ?? 0)),
      color: "#0d9488",
      icon: <BsCashStack size={17} />,
      iconBg: "#f0fdfa",
      iconColor: "#0d9488",
      sub: "Total received value",
      filterStatus: null,
    },
    {
      label: "Expected Deliveries This Week",
      value: poStats?.expected_deliveries_this_week ?? 0,
      color: "#0284c7",
      icon: <BsClockHistory size={17} />,
      iconBg: "#f0f9ff",
      iconColor: "#0284c7",
      sub: "Scheduled this week",
      filterStatus: null,
    },
  ];

  /* =====================================================
     UI
  ===================================================== */

  return (
    <PageContainer className="purchase-page-wrapper purchase-page-content">
      {/* HEADER */}
      <PageHeader
        title="Purchases"
        subtitle="Manage purchase orders, suppliers, inwarding, and incoming stock"
        icon={<BsCart3 />}
        actions={
          <>
            <button
              type="button"
              className="adm-btn-secondary"
              onClick={() => {
                const rows = (filteredPurchases || purchases || []).map((p) => [
                  p.po_number || p.order_number || `PO-${p.id}`,
                  p.supplier_name || p.supplier?.name || "",
                  p.invoice_number || "",
                  p.order_date || p.created_at || "",
                  p.total_amount ?? 0,
                  p.payment_status || "",
                  p.status || "",
                ]);
                const csv = [
                  ["PO Number", "Supplier", "Invoice", "Date", "Total", "Payment", "Status"],
                  ...rows,
                ]
                  .map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(","))
                  .join("\n");
                const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `purchases_export_${new Date().toISOString().slice(0, 10)}.csv`;
                a.click();
                URL.revokeObjectURL(url);
              }}
              title="Export purchases"
              aria-label="Export purchases"
            >
              <span>Export</span>
            </button>
            <button
              type="button"
              className="adm-btn-primary"
              onClick={() => setModal("new")}
              title="Add new purchase order"
              aria-label="Add new purchase order"
            >
              <BsPlus size={18} />
              <span>Add Purchase</span>
            </button>
          </>
        }
      />

      {/* ERROR */}
      {error && (
        <div
          className="dashboard-error-banner"
          style={{
            position: "fixed",
            top: 20,
            right: 20,
            zIndex: 1200,
            maxWidth: 420,
            boxShadow: "0 10px 25px rgba(15, 23, 42, 0.14)",
          }}
        >
          <div className="dashboard-error-text">
            <BsXCircleFill size={16} />
            <span>{error}</span>
          </div>
          <button
            type="button"
            className="dashboard-retry-btn"
            onClick={fetchPurchases}
          >
            Retry
          </button>
        </div>
      )}

      {/* KPI SUMMARY CARDS */}
      <div className="purchases-kpi-grid-wrap">
      <KpiGrid columns={5} ariaLabel="Purchase Summary Indicators">
        {kpis.map((k, i) => {
          const isClickable = Boolean(k.filterStatus);
          const isSelected = Boolean(k.filterStatus && filterStatus === k.filterStatus);

          return (
            <KpiCard
              key={i}
              title={k.label}
              value={k.value}
              subtitle={k.sub}
              subtitleColor="#64748b"
              icon={k.icon}
              accentColor={k.color}
              valueColor={k.color}
              active={isSelected && k.filterStatus !== "All"}
              loading={loading && purchases.length === 0}
              tooltip={isClickable ? `Filter by ${k.label}` : k.label}
              onClick={
                isClickable
                  ? () => {
                      setFilterStatus(k.filterStatus);
                      setPage(1);
                    }
                  : undefined
              }
            />
          );
        })}
      </KpiGrid>
      </div>

      {/* UNIFIED PURCHASE ORDERS & FILTERS */}
      <SectionCard
        title="Purchase Orders"
        subtitle={`Showing ${filtered.length} ${filtered.length === 1 ? "purchase order" : "purchase orders"}`}
        icon={<BsCart3 />}
        iconVariant="blue"
        className="purchase-table-container"
      >
        <div className="purchase-toolbar-row" style={{ marginBottom: 16 }}>
          {/* 1. Search Box */}
          <div className="purchase-search-input-container">
            <SearchInput
              id="purchase-search-input"
              className="purchase-search-input-wrap"
              placeholder="Search PO number, supplier, or invoice..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              icon={<BsSearch size={14} />}
              aria-label="Search purchases"
            />
            {search && (
              <button
                type="button"
                className="purchase-search-clear-btn"
                onClick={() => {
                  setSearch("");
                  setPage(1);
                }}
                title="Clear search"
                aria-label="Clear search"
              >
                <BsX size={14} />
              </button>
            )}
          </div>

          {/* 2. Status Filter Dropdown */}
          <div className="purchase-filter-wrapper purchase-status-wrapper">
            <BsActivity className="purchase-filter-prefix-icon" size={13} style={{ color: "#6366f1" }} />
            <select
              id="purchase-status-select"
              className={`purchase-filter-select ${filterStatus !== "All" ? "is-active" : ""}`}
              value={filterStatus}
              onChange={(e) => {
                setFilterStatus(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by status"
            >
              <option value="All">All Purchases</option>
              <option value="Pending">Pending</option>
              <option value="Approved">Approved</option>
              <option value="Received">Received</option>
              <option value="Cancelled">Cancelled</option>
            </select>
            <BsChevronDown size={11} className="purchase-select-icon" />
          </div>

          {/* 3. Supplier Filter Dropdown */}
          <div className="purchase-filter-wrapper purchase-supplier-wrapper">
            <BsBuildings className="purchase-filter-prefix-icon" size={13} style={{ color: "#0ea5e9" }} />
            <select
              id="purchase-supplier-select"
              className={`purchase-filter-select ${supplierFilter !== "All" ? "is-active" : ""}`}
              value={supplierFilter}
              onChange={(e) => {
                setSupplierFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by supplier"
            >
              <option value="All">All Suppliers</option>
              {suppliers?.map((supplier) => (
                <option key={supplier.id} value={String(supplier.id)}>
                  {supplier.name}
                </option>
              ))}
            </select>
            <BsChevronDown size={11} className="purchase-select-icon" />
          </div>

          {/* 4. Active Filters Indicator & Reset */}
          {isFilterActive && (
            <div className="purchase-filter-actions">
              <div className="purchase-active-badge">
                <BsFunnel size={11} />
                <span>Filters Active</span>
              </div>
              <button
                type="button"
                className="adm-btn-secondary purchase-reset-btn"
                onClick={handleResetFilters}
                title="Reset all filters to default"
              >
                <BsArrowRepeat size={13} />
                <span>Reset</span>
              </button>
            </div>
          )}
        </div>

        <div className="dashboard-table-wrap purchase-table-wrap">
          <table
            className="dashboard-table purchase-table"
            style={{
              width: "100%",
              minWidth: "1100px",
              borderCollapse: "collapse",
              textAlign: "left",
            }}
          >
            <thead>
              <tr>
                {[
                  { label: "Purchase Order", align: "left", minWidth: "180px" },
                  { label: "Supplier", align: "left", minWidth: "170px" },
                  { label: "Invoice", align: "left", minWidth: "110px" },
                  { label: "Date", align: "left", minWidth: "110px" },
                  { label: "Items", align: "left", minWidth: "90px" },
                  { label: "Total", align: "left", minWidth: "110px" },
                  { label: "Payment", align: "left", minWidth: "100px" },
                  { label: "Status", align: "left", minWidth: "110px" },
                  { label: "Actions", align: "right", minWidth: "240px" },
                ].map((col) => (
                  <th
                    key={col.label}
                    style={{
                      textAlign: col.align,
                      minWidth: col.minWidth,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
              <tbody>
                {paginated.map((purchase) => {
                  const displayStatus = getDisplayStatus(
                    purchase.status ||
                      purchase.backendStatus ||
                      purchase?.rawData?.status
                  );

                  const sc =
                    STATUS_CONFIG[displayStatus] ||
                    STATUS_CONFIG.Pending;

                  return (
                    <tr
                      key={purchase.backendId || purchase.id}
                      style={{
                        borderBottom: "1px solid #f1f5f9",
                        transition: "background-color 0.15s ease",
                      }}
                      className="purchase-table-row"
                    >
                      {/* PURCHASE ORDER NUMBER */}
                      <td style={{ padding: "14px 16px", verticalAlign: "middle" }}>
                        <span
                          style={{
                            display: "inline-block",
                            fontFamily: "'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace",
                            fontSize: 12.5,
                            fontWeight: 700,
                            color: "#4338ca",
                            background: "#eef2ff",
                            padding: "3px 8px",
                            borderRadius: 6,
                            border: "1px solid #c7d2fe",
                            letterSpacing: "0.02em",
                          }}
                        >
                          {purchase.id}
                        </span>
                      </td>

                      {/* SUPPLIER */}
                      <td style={{ padding: "14px 16px", verticalAlign: "middle" }}>
                        <div
                          style={{
                            fontSize: 13,
                            fontWeight: 600,
                            color: "#0f172a",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {purchase.supplier}
                        </div>
                      </td>

                      {/* INVOICE */}
                      <td
                        style={{
                          padding: "14px 16px",
                          fontSize: 12.5,
                          color: "#475569",
                          fontWeight: 500,
                          fontFamily: purchase.invoiceNumber ? "monospace" : "inherit",
                          whiteSpace: "nowrap",
                          verticalAlign: "middle",
                        }}
                      >
                        {purchase.invoiceNumber || "—"}
                      </td>

                      {/* DATE */}
                      <td
                        style={{
                          padding: "14px 16px",
                          fontSize: 12.5,
                          color: "#475569",
                          whiteSpace: "nowrap",
                          verticalAlign: "middle",
                        }}
                      >
                        {formatDisplayDate(purchase.purchaseDate)}
                      </td>

                      {/* ITEMS */}
                      <td style={{ padding: "14px 16px", verticalAlign: "middle" }}>
                        <span
                          style={{
                            display: "inline-block",
                            fontSize: 12,
                            fontWeight: 600,
                            color: "#334155",
                            background: "#f1f5f9",
                            padding: "3px 8px",
                            borderRadius: 6,
                            whiteSpace: "nowrap",
                          }}
                        >
                          {purchase.items} {purchase.items === 1 ? "item" : "items"}
                        </span>
                      </td>

                      {/* TOTAL */}
                      <td
                        style={{
                          padding: "14px 16px",
                          fontSize: 13.5,
                          fontWeight: 700,
                          color: "#0f172a",
                          whiteSpace: "nowrap",
                          verticalAlign: "middle",
                        }}
                      >
                        {fmt(purchase.total)}
                      </td>

                      {/* PAYMENT */}
                      <td style={{ verticalAlign: "middle" }}>
                        <StatusBadge
                          label={purchase.paymentStatus || "Unpaid"}
                          variant={
                            purchase.paymentStatus?.toLowerCase() === "paid"
                              ? "success"
                              : purchase.paymentStatus?.toLowerCase() === "partial"
                              ? "warning"
                              : "danger"
                          }
                        />
                      </td>

                      {/* STATUS */}
                      <td style={{ verticalAlign: "middle" }}>
                        <StatusBadge
                          label={
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                              {sc.icon}
                              <span>{purchase.status}</span>
                            </span>
                          }
                          variant={
                            displayStatus === "Received"
                              ? "success"
                              : displayStatus === "Approved"
                              ? "info"
                              : displayStatus === "Pending"
                              ? "warning"
                              : displayStatus === "Cancelled"
                              ? "danger"
                              : "neutral"
                          }
                        />
                      </td>

                      {/* ACTIONS */}
                      <td
                        style={{
                          padding: "14px 16px",
                          minWidth: "290px",
                          textAlign: "right",
                          verticalAlign: "middle",
                        }}
                      >
                        {(() => {
                          // Keep primary action buttons visible on every row
                          // (click handlers enforce status validation and show clear feedback)
                          const showEdit = true;
                          const showApprove = true;
                          const showReceive = true;
                          const showCancel = true;
                          const showDownload = true;
                          const showDelete = true;

                          const pKey =
                            purchase.backendId ??
                            purchase?.rawData?.id ??
                            purchase.id;

                          return (
                            <div
                              style={{
                                display: "flex",
                                gap: 6,
                                alignItems: "center",
                                justifyContent: "flex-end",
                                flexWrap: "nowrap",
                              }}
                            >
                              {/* VIEW PURCHASE ORDER (GET /api/v1/purchase-orders/{id}) */}
                              {showDownload && (
                                <button
                                  type="button"
                                  className="adm-btn-action adm-btn-view"
                                  data-tooltip="View Purchase Order"
                                  aria-label="View Purchase Order"
                                  onClick={() => handleViewPurchase(purchase)}
                                >
                                  <BsEye size={14} />
                                </button>
                              )}

                              {/* EDIT */}
                              {showEdit && (
                                <button
                                  type="button"
                                  className="adm-btn-action adm-btn-edit"
                                  data-tooltip="Edit Purchase Order"
                                  aria-label="Edit Purchase Order"
                                  onClick={() =>
                                    handleEditPurchase(purchase)
                                  }
                                >
                                  <BsPencilFill size={13} />
                                </button>
                              )}

                              {/* APPROVE */}
                              {showApprove && (
                                <button
                                  type="button"
                                  className="adm-btn-action adm-btn-approve"
                                  data-tooltip="Approve Purchase Order"
                                  aria-label="Approve Purchase Order"
                                  disabled={approvingId === pKey}
                                  onClick={() =>
                                    handleApproveClick(purchase)
                                  }
                                >
                                  {approvingId === pKey ? (
                                    <BsArrowRepeat
                                      className="animate-spin"
                                      size={14}
                                    />
                                  ) : (
                                    <BsCheckLg size={14} />
                                  )}
                                </button>
                              )}

                              {/* RECEIVE */}
                              {showReceive && (
                                <button
                                  type="button"
                                  className="adm-btn-action adm-btn-receive"
                                  data-tooltip="Receive Purchase Order"
                                  aria-label="Receive Purchase Order"
                                  disabled={receivingId === pKey}
                                  onClick={() =>
                                    handleReceiveClick(purchase)
                                  }
                                >
                                  {receivingId === pKey ? (
                                    <BsArrowRepeat
                                      className="animate-spin"
                                      size={14}
                                    />
                                  ) : (
                                    <BsBoxSeam size={13} />
                                  )}
                                </button>
                              )}

                              {/* CANCEL */}
                              {showCancel && (
                                <button
                                  type="button"
                                  className="adm-btn-action adm-btn-cancel"
                                  data-tooltip="Cancel Purchase Order"
                                  aria-label="Cancel Purchase Order"
                                  disabled={cancellingId === pKey}
                                  onClick={() =>
                                    handleCancelClick(purchase)
                                  }
                                >
                                  {cancellingId === pKey ? (
                                    <BsArrowRepeat
                                      className="animate-spin"
                                      size={14}
                                    />
                                  ) : (
                                    <BsSlashCircle size={13} />
                                  )}
                                </button>
                              )}

                              {/* VIEW PO & GRNs */}
                              <button
                                type="button"
                                className="adm-btn-action adm-btn-view"
                                data-tooltip="View Purchase Order & GRNs"
                                aria-label="View Purchase Order & GRNs"
                                onClick={() =>
                                  handleViewPurchase(purchase)
                                }
                              >
                                <BsBoxSeam size={14} />
                              </button>

                              {/* DOWNLOAD / PDF / CSV / EXCEL */}
                              {showDownload && (
                                <div style={{ position: "relative", display: "inline-block" }}>
                                  <button
                                    type="button"
                                    className="adm-btn-action adm-btn-pdf"
                                    data-tooltip="Download (PDF / CSV / Excel)"
                                    aria-label="Download Purchase Order"
                                    disabled={downloadingId === pKey}
                                    onClick={() =>
                                      setOpenDownloadMenuId((prev) => (prev === pKey ? null : pKey))
                                    }
                                  >
                                    {downloadingId === pKey ? (
                                      <BsArrowRepeat
                                        className="animate-spin"
                                        size={14}
                                      />
                                    ) : (
                                      <BsFileEarmarkPdf size={14} />
                                    )}
                                  </button>
                                  {openDownloadMenuId === pKey && (
                                    <div
                                      style={{
                                        position: "absolute",
                                        right: 0,
                                        bottom: "100%",
                                        marginBottom: 4,
                                        background: "#ffffff",
                                        border: "1px solid #e2e8f0",
                                        borderRadius: 8,
                                        boxShadow: "0 8px 20px rgba(15,23,42,0.12)",
                                        zIndex: 50,
                                        minWidth: 110,
                                        padding: 4,
                                        display: "flex",
                                        flexDirection: "column",
                                        gap: 2,
                                      }}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOpenDownloadMenuId(null);
                                          setShowInlinePreview(false);
                                          setDocActionModal({ purchase, format: "PDF" });
                                        }}
                                        style={{ textAlign: "left", padding: "6px 10px", fontSize: 12, fontWeight: 600, background: "transparent", border: "none", borderRadius: 6, cursor: "pointer", color: "#0f172a" }}
                                      >
                                        PDF
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOpenDownloadMenuId(null);
                                          setShowInlinePreview(false);
                                          setDocActionModal({ purchase, format: "CSV" });
                                        }}
                                        style={{ textAlign: "left", padding: "6px 10px", fontSize: 12, fontWeight: 600, background: "transparent", border: "none", borderRadius: 6, cursor: "pointer", color: "#0f172a" }}
                                      >
                                        CSV
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOpenDownloadMenuId(null);
                                          setShowInlinePreview(false);
                                          setDocActionModal({ purchase, format: "Excel" });
                                        }}
                                        style={{ textAlign: "left", padding: "6px 10px", fontSize: 12, fontWeight: 600, background: "transparent", border: "none", borderRadius: 6, cursor: "pointer", color: "#0f172a" }}
                                      >
                                        Excel
                                      </button>
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* DELETE */}
                              {showDelete && (
                                <button
                                  type="button"
                                  className="adm-btn-action adm-btn-delete"
                                  data-tooltip="Delete Purchase Order"
                                  aria-label="Delete Purchase Order"
                                  disabled={deletingId === pKey}
                                  onClick={() =>
                                    handleDeleteClick(purchase)
                                  }
                                >
                                  {deletingId === pKey ? (
                                    <BsArrowRepeat
                                      className="animate-spin"
                                      size={14}
                                    />
                                  ) : (
                                    <BsTrash size={13} />
                                  )}
                                </button>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                    </tr>
                  );
                })}

                {!loading && paginated.length === 0 && (
                  <tr>
                    <td
                      colSpan={10}
                      style={{
                        padding: "48px 20px",
                        textAlign: "center",
                        color: "#6b7280",
                        fontSize: 13,
                      }}
                    >
                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          width: 48,
                          height: 48,
                          borderRadius: 24,
                          background: "#f1f5f9",
                          color: "#64748b",
                          marginBottom: 12,
                        }}
                      >
                        <BsCart3 size={22} />
                      </div>
                      <p
                        style={{
                          margin: "0 0 6px",
                          fontWeight: 700,
                          color: "#1e293b",
                          fontSize: 15,
                        }}
                      >
                        No purchase orders found
                      </p>
                      <p
                        style={{
                          margin: 0,
                          fontSize: 13,
                          color: "#64748b",
                        }}
                      >
                        {isFilterActive
                          ? "Try adjusting your search query, status, or supplier filters."
                          : "No purchase orders recorded yet in Retail OS."}
                      </p>
                      {isFilterActive && (
                        <button
                          type="button"
                          className="purchase-reset-btn"
                          onClick={handleResetFilters}
                          style={{
                            margin: "14px auto 0",
                            display: "inline-flex",
                          }}
                        >
                          <BsArrowRepeat size={13} />
                          <span>Clear Filters</span>
                        </button>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* PAGINATION */}
          {!loading && filtered.length > 0 && (
            <Pagination
              page={page}
              totalPages={totalPages}
              totalItems={filtered.length}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={(newSize) => {
                setPageSize(newSize);
                setPage(1);
              }}
              pageSizeOptions={[10, 20, 50, 100]}
              itemLabel={filtered.length === 1 ? "purchase" : "purchases"}
            />
          )}
        </SectionCard>

        {/* ADD / EDIT MODAL */}

        {(modal === "new" ||
          modal?.type === "edit") && (
          <PurchaseFormModal
            purchase={
              modal === "new"
                ? null
                : modal.purchase
            }
            onClose={() =>
              setModal(null)
            }
            onSave={handleSave}
            suppliers={suppliers}
            stores={stores}
            products={products}
            warehouses={warehouses}
            onSupplierAdded={(newSup) => {
              setSuppliers((prev) => [newSup, ...prev]);
            }}
          />
        )}

        {/* SMALL DOCUMENT ACTION MODAL (PDF / CSV / EXCEL) */}
      {docActionModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: 16,
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: 12,
              width: "100%",
              maxWidth: showInlinePreview ? 620 : 380,
              padding: 20,
              boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.15)",
              border: "1px solid #e2e8f0",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div>
                <h4 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "#0f172a" }}>
                  {docActionModal.format} Options
                </h4>
                <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
                  PO: {docActionModal.purchase?.id || docActionModal.purchase?.backendId}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDocActionModal(null)}
                style={{ background: "transparent", border: "none", fontSize: 18, cursor: "pointer", color: "#64748b" }}
              >
                &times;
              </button>
            </div>

            {showInlinePreview && (
              <div style={{ overflowX: "auto", marginBottom: 14, border: "1px solid #e2e8f0", borderRadius: 8 }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                  <thead>
                    <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0" }}>
                      <th style={{ padding: "8px 10px", textAlign: "left" }}>PO Number</th>
                      <th style={{ padding: "8px 10px", textAlign: "left" }}>Supplier</th>
                      <th style={{ padding: "8px 10px", textAlign: "left" }}>Date</th>
                      <th style={{ padding: "8px 10px", textAlign: "right" }}>Total</th>
                      <th style={{ padding: "8px 10px", textAlign: "left" }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td style={{ padding: "8px 10px" }}>{docActionModal.purchase?.id || "—"}</td>
                      <td style={{ padding: "8px 10px" }}>{docActionModal.purchase?.supplier || "—"}</td>
                      <td style={{ padding: "8px 10px" }}>{docActionModal.purchase?.purchaseDate || "—"}</td>
                      <td style={{ padding: "8px 10px", textAlign: "right" }}>{formatINR(docActionModal.purchase?.total || 0)}</td>
                      <td style={{ padding: "8px 10px" }}>{docActionModal.purchase?.status || "—"}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                onClick={() => {
                  if (docActionModal.format === "PDF") {
                    const p = docActionModal.purchase;
                    setDocActionModal(null);
                    handlePreviewPdf(p);
                  } else {
                    setShowInlinePreview(true);
                  }
                }}
                style={{
                  padding: "8px 14px",
                  borderRadius: 8,
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  color: "#0f172a",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Preview
              </button>
              <button
                type="button"
                onClick={() => {
                  const { purchase: p, format } = docActionModal;
                  setDocActionModal(null);
                  if (format === "PDF") handleDownloadPdf(p);
                  else if (format === "CSV") handleDownloadPurchaseCsv(p);
                  else handleDownloadPurchaseExcel(p);
                }}
                style={{
                  padding: "8px 14px",
                  borderRadius: 8,
                  border: "none",
                  background: "#4f46e5",
                  color: "#ffffff",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Download
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW MODAL */}

        {modal?.type === "view" && (
          <PurchaseDetailsModal
            purchase={
              modal.purchase
            }
            onClose={() =>
              setModal(null)
            }
            onDownloadPdf={handleDownloadPdf}
            onPreviewPdf={handlePreviewPdf}
          />
        )}

        {/* PDF PREVIEW MODAL */}
        {pdfPreview && (
          <div
            className="ec-modal-overlay"
            onClick={handleClosePdfPreview}
            style={{ zIndex: 1300 }}
          >
            <div
              className="ec-modal"
              style={{
                width: "96vw",
                maxWidth: 960,
                height: "90vh",
                maxHeight: "90vh",
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="ec-modal-header" style={{ flexShrink: 0 }}>
                <div>
                  <h3 style={{ fontWeight: 700, fontSize: 16, color: "#111827", margin: 0 }}>
                    Purchase Order PDF Preview
                  </h3>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <button
                    type="button"
                    className="adm-btn-secondary"
                    disabled={downloadingId === (pdfPreview.purchase?.backendId ?? pdfPreview.purchase?.id)}
                    onClick={() => handleDownloadPdf(pdfPreview.purchase)}
                  >
                    <BsFileEarmarkPdf size={14} />
                    <span>
                      {downloadingId === (pdfPreview.purchase?.backendId ?? pdfPreview.purchase?.id)
                        ? "Downloading..."
                        : "Download PDF"}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="ec-modal-close"
                    onClick={handleClosePdfPreview}
                    aria-label="Close PDF preview"
                  >
                    <BsXCircleFill size={16} />
                  </button>
                </div>
              </div>

              <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", background: "#f8fafc" }}>
                {pdfPreview.loading ? (
                  <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: "#475569", fontSize: 14, gap: 8 }}>
                    <BsArrowRepeat className="animate-spin" size={18} />
                    <span>Loading PDF preview...</span>
                  </div>
                ) : pdfPreview.error ? (
                  <div style={{ padding: 24, textAlign: "center" }}>
                    <div style={{ padding: "12px 16px", background: "#fef2f2", color: "#dc2626", borderRadius: 8, fontSize: 13, marginBottom: 12 }}>
                      {pdfPreview.error}
                    </div>
                    <button
                      type="button"
                      className="adm-btn-primary"
                      onClick={() => handlePreviewPdf(pdfPreview.purchase)}
                    >
                      Retry Preview
                    </button>
                  </div>
                ) : pdfPreview.url ? (
                  <iframe
                    src={pdfPreview.url}
                    title={`Purchase Order PDF ${pdfPreview.purchase?.poNumber || pdfPreview.purchase?.id || ""}`}
                    style={{ width: "100%", height: "100%", border: "none", flex: 1 }}
                  />
                ) : null}
              </div>
            </div>
          </div>
        )}

        {/* APPROVE CONFIRMATION MODAL */}
        {purchaseToApprove && (
          <div
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(15, 23, 42, 0.55)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 9999,
              padding: 20,
              backdropFilter: "blur(3px)",
            }}
          >
            <div
              style={{
                background: "#ffffff",
                borderRadius: 12,
                maxWidth: 680,
                width: "100%",
                maxHeight: "90vh",
                overflowY: "auto",
                padding: "24px",
                boxShadow:
                  "0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)",
                border: "1px solid #e5e7eb",
              }}
            >
              <h3
                style={{
                  margin: "0 0 10px 0",
                  fontSize: 17,
                  fontWeight: 700,
                  color: "#111827",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <BsCheckLg style={{ color: "#059669" }} size={18} />
                Approve Purchase Order
              </h3>
              <p
                style={{
                  margin: "0 0 16px 0",
                  fontSize: 13.5,
                  color: "#4b5563",
                  lineHeight: 1.5,
                }}
              >
                Are you sure you want to approve purchase order{" "}
                <strong>
                  {purchaseToApprove.poNumber ||
                    purchaseToApprove.id ||
                    `#${purchaseToApprove.backendId}`}
                </strong>
                ? Once approved, it can be received into inventory.
              </p>
              {approveError && (
                <div
                  style={{
                    background: "#fef2f2",
                    border: "1px solid #fee2e2",
                    color: "#dc2626",
                    padding: "10px 14px",
                    borderRadius: 8,
                    fontSize: 13,
                    marginBottom: 16,
                  }}
                >
                  {approveError}
                </div>
              )}
              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: 10,
                }}
              >
                <button
                  type="button"
                  className="adm-btn-secondary"
                  disabled={approvingId !== null}
                  onClick={handleCancelApprove}
                  style={{
                    padding: "8px 16px",
                    borderRadius: 8,
                    fontWeight: 600,
                    cursor: approvingId !== null ? "not-allowed" : "pointer",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="adm-btn-secondary adm-btn-approve"
                  disabled={approvingId !== null}
                  onClick={handleConfirmApprove}
                  style={{
                    padding: "8px 16px",
                    borderRadius: 8,
                    fontWeight: 600,
                    cursor: approvingId !== null ? "not-allowed" : "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  {approvingId !== null ? (
                    <BsArrowRepeat className="animate-spin" size={14} />
                  ) : (
                    <BsCheckLg size={14} />
                  )}
                  {approvingId !== null ? "Approving..." : "Confirm Approval"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* RECEIVE CONFIRMATION MODAL */}
        {purchaseToReceive && (
          <div
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(15, 23, 42, 0.55)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 9999,
              padding: 20,
              backdropFilter: "blur(3px)",
            }}
          >
            <div
              style={{
                background: "#ffffff",
                borderRadius: 12,
                maxWidth: 680,
                width: "100%",
                maxHeight: "90vh",
                overflowY: "auto",
                padding: "24px",
                boxShadow:
                  "0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)",
                border: "1px solid #e5e7eb",
              }}
            >
              <h3
                style={{
                  margin: "0 0 10px 0",
                  fontSize: 17,
                  fontWeight: 700,
                  color: "#111827",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <BsBoxSeam style={{ color: "#0284c7" }} size={18} />
                Receive Purchase Order
              </h3>
              <p
                style={{
                  margin: "0 0 14px 0",
                  fontSize: 13.5,
                  color: "#4b5563",
                  lineHeight: 1.5,
                }}
              >
                Receive order{" "}
                <strong>
                  {purchaseToReceive.poNumber ||
                    purchaseToReceive.id ||
                    `#${purchaseToReceive.backendId}`}
                </strong>{" "}
                into inventory stock.
              </p>

              <div style={{ marginBottom: 16 }}>
                <label
                  style={{
                    display: "block",
                    fontSize: 12.5,
                    fontWeight: 600,
                    color: "#374151",
                    marginBottom: 6,
                  }}
                >
                  Invoice / DC Number (Optional)
                </label>
                <input
                  type="text"
                  value={receiveInvoiceNo}
                  onChange={(e) => setReceiveInvoiceNo(e.target.value)}
                  placeholder="e.g. INV-2026-001"
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: 8,
                    border: "1px solid #d1d5db",
                    fontSize: 13,
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              <div style={{ marginBottom: 14 }}>
                <label
                  style={{
                    display: "block",
                    fontSize: 12.5,
                    fontWeight: 600,
                    color: "#374151",
                    marginBottom: 6,
                  }}
                >
                  Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={receiveNotes}
                  onChange={(e) => setReceiveNotes(e.target.value)}
                  placeholder="e.g. Goods received in good condition. All items verified."
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: 8,
                    border: "1px solid #d1d5db",
                    fontSize: 13,
                    outline: "none",
                    boxSizing: "border-box",
                    resize: "vertical",
                  }}
                />
              </div>

              {receiveLoadingItems ? (
                <div style={{ fontSize: 12.5, color: "#64748b", marginBottom: 14 }}>
                  Loading purchase order items...
                </div>
              ) : receiveItems.length > 0 && (
                <div style={{ marginBottom: 16, border: "1px solid #e5e7eb", borderRadius: 8, overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                    <thead>
                      <tr style={{ background: "#f9fafb", borderBottom: "1px solid #e5e7eb", textAlign: "left", color: "#4b5563" }}>
                        <th style={{ padding: "8px 10px" }}>Product</th>
                        <th style={{ padding: "8px 10px" }}>Qty</th>
                        <th style={{ padding: "8px 10px" }}>Batch #</th>
                        <th style={{ padding: "8px 10px" }}>Expiry Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {receiveItems.map((it, idx) => (
                        <tr key={it.product_id || idx} style={{ borderBottom: "1px solid #f3f4f6" }}>
                          <td style={{ padding: "8px 10px", fontWeight: 600, color: "#111827" }}>{it.product_name}</td>
                          <td style={{ padding: "8px 10px" }}>
                            <input
                              type="number"
                              min={1}
                              value={it.quantity}
                              onChange={(e) => handleReceiveItemChange(idx, "quantity", e.target.value)}
                              style={{ width: 64, padding: "4px 6px", border: "1px solid #d1d5db", borderRadius: 6 }}
                            />
                          </td>
                          <td style={{ padding: "8px 10px" }}>
                            <input
                              type="text"
                              value={it.batch_number}
                              placeholder="BATCH-..."
                              onChange={(e) => handleReceiveItemChange(idx, "batch_number", e.target.value)}
                              style={{ width: 120, padding: "4px 6px", border: "1px solid #d1d5db", borderRadius: 6 }}
                            />
                          </td>
                          <td style={{ padding: "8px 10px" }}>
                            <input
                              type="date"
                              value={it.expiry_date}
                              onChange={(e) => handleReceiveItemChange(idx, "expiry_date", e.target.value)}
                              style={{ width: 125, padding: "4px 6px", border: "1px solid #d1d5db", borderRadius: 6 }}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {receiveError && (
                <div
                  style={{
                    background: "#fef2f2",
                    border: "1px solid #fee2e2",
                    color: "#dc2626",
                    padding: "10px 14px",
                    borderRadius: 8,
                    fontSize: 13,
                    marginBottom: 16,
                  }}
                >
                  {receiveError}
                </div>
              )}
              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: 10,
                }}
              >
                <button
                  type="button"
                  className="adm-btn-secondary"
                  disabled={receivingId !== null}
                  onClick={handleCancelReceive}
                  style={{
                    padding: "8px 16px",
                    borderRadius: 8,
                    fontWeight: 600,
                    cursor: receivingId !== null ? "not-allowed" : "pointer",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="adm-btn-secondary adm-btn-receive"
                  disabled={receivingId !== null}
                  onClick={handleConfirmReceive}
                  style={{
                    padding: "8px 16px",
                    borderRadius: 8,
                    fontWeight: 600,
                    cursor: receivingId !== null ? "not-allowed" : "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  {receivingId !== null ? (
                    <BsArrowRepeat className="animate-spin" size={14} />
                  ) : (
                    <BsBoxSeam size={14} />
                  )}
                  {receivingId !== null ? "Receiving..." : "Confirm Receipt"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* CANCEL CONFIRMATION MODAL */}
        {purchaseToCancel && (
          <div
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(15, 23, 42, 0.55)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 9999,
              padding: 20,
              backdropFilter: "blur(3px)",
            }}
          >
            <div
              style={{
                background: "#ffffff",
                borderRadius: 12,
                maxWidth: 680,
                width: "100%",
                maxHeight: "90vh",
                overflowY: "auto",
                padding: "24px",
                boxShadow:
                  "0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)",
                border: "1px solid #e5e7eb",
              }}
            >
              <h3
                style={{
                  margin: "0 0 10px 0",
                  fontSize: 17,
                  fontWeight: 700,
                  color: "#111827",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <BsSlashCircle style={{ color: "#d97706" }} size={18} />
                Cancel Purchase Order
              </h3>
              <p
                style={{
                  margin: "0 0 14px 0",
                  fontSize: 13.5,
                  color: "#4b5563",
                  lineHeight: 1.5,
                }}
              >
                Are you sure you want to cancel purchase order{" "}
                <strong>
                  {purchaseToCancel.poNumber ||
                    purchaseToCancel.id ||
                    `#${purchaseToCancel.backendId}`}
                </strong>
                ?
              </p>

              <div style={{ marginBottom: 16 }}>
                <label
                  style={{
                    display: "block",
                    fontSize: 12.5,
                    fontWeight: 600,
                    color: "#374151",
                    marginBottom: 6,
                  }}
                >
                  Cancellation Reason
                </label>
                <textarea
                  rows={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="e.g. Supplier out of stock, duplicate order..."
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: 8,
                    border: "1px solid #d1d5db",
                    fontSize: 13,
                    outline: "none",
                    resize: "vertical",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              {cancelError && (
                <div
                  style={{
                    background: "#fef2f2",
                    border: "1px solid #fee2e2",
                    color: "#dc2626",
                    padding: "10px 14px",
                    borderRadius: 8,
                    fontSize: 13,
                    marginBottom: 16,
                  }}
                >
                  {cancelError}
                </div>
              )}
              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: 10,
                }}
              >
                <button
                  type="button"
                  className="adm-btn-secondary"
                  disabled={cancellingId !== null}
                  onClick={handleCloseCancelModal}
                  style={{
                    padding: "8px 16px",
                    borderRadius: 8,
                    fontWeight: 600,
                    cursor: cancellingId !== null ? "not-allowed" : "pointer",
                  }}
                >
                  Keep Order
                </button>
                <button
                  type="button"
                  className="adm-btn-secondary adm-btn-cancel"
                  disabled={cancellingId !== null}
                  onClick={handleConfirmCancel}
                  style={{
                    padding: "8px 16px",
                    borderRadius: 8,
                    fontWeight: 600,
                    cursor: cancellingId !== null ? "not-allowed" : "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  {cancellingId !== null ? (
                    <BsArrowRepeat className="animate-spin" size={14} />
                  ) : (
                    <BsSlashCircle size={14} />
                  )}
                  {cancellingId !== null ? "Cancelling..." : "Confirm Cancel"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* DELETE CONFIRMATION MODAL */}

        {purchaseToDelete && (
          <div
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(15, 23, 42, 0.55)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 9999,
              padding: 20,
              backdropFilter: "blur(3px)",
            }}
          >
            <div
              style={{
                background: "#ffffff",
                borderRadius: 12,
                maxWidth: 440,
                width: "100%",
                padding: "24px",
                boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)",
                border: "1px solid #e5e7eb",
              }}
            >
              <h3
                style={{
                  margin: "0 0 10px 0",
                  fontSize: 17,
                  fontWeight: 700,
                  color: "#111827",
                }}
              >
                Delete Purchase Order
              </h3>
              <p
                style={{
                  margin: "0 0 16px 0",
                  fontSize: 13.5,
                  color: "#4b5563",
                  lineHeight: 1.5,
                }}
              >
                Are you sure you want to delete purchase order{" "}
                <strong>
                  {purchaseToDelete.poNumber ||
                    purchaseToDelete.invoiceNumber ||
                    `#${purchaseToDelete.id}`}
                </strong>
                ? This action cannot be undone.
              </p>
              {deleteError && (
                <div
                  style={{
                    background: "#fef2f2",
                    border: "1px solid #fee2e2",
                    color: "#dc2626",
                    padding: "10px 14px",
                    borderRadius: 8,
                    fontSize: 13,
                    marginBottom: 16,
                  }}
                >
                  {deleteError}
                </div>
              )}
              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: 10,
                }}
              >
                <button
                  type="button"
                  className="adm-btn-secondary"
                  disabled={deletingId !== null}
                  onClick={handleCancelDelete}
                  style={{
                    padding: "8px 16px",
                    borderRadius: 8,
                    fontWeight: 600,
                    cursor: deletingId !== null ? "not-allowed" : "pointer",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="adm-btn-delete"
                  disabled={deletingId !== null}
                  onClick={handleConfirmDelete}
                  style={{
                    padding: "8px 16px",
                    borderRadius: 8,
                    fontWeight: 600,
                    cursor: deletingId !== null ? "not-allowed" : "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <BsTrash size={14} />
                  {deletingId !== null ? "Deleting..." : "Confirm Delete"}
                </button>
              </div>
            </div>
          </div>
        )}
      </PageContainer>
  );
};

export default Purchases;