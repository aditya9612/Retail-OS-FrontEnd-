import axiosInstance from "./axios";
import { getPurchaseOrderGRNs } from "./grnApi";
import { getPurchaseOrderPdf, receivePurchaseOrder, updatePurchaseOrderStatus, approvePurchaseOrder, cancelPurchaseOrder } from "./purchaseOrdersApi";

/**
 * Get Purchase Order Details by ID
 * GET /api/v1/purchase-orders/{id}
 */
export const getPurchaseOrderById = async (id) => {
  if (id === undefined || id === null || String(id).trim() === "") {
    throw new Error("Purchase Order ID is required");
  }

  const numericId = Number(id);
  if (!Number.isSafeInteger(numericId) || numericId <= 0) {
    throw new Error("Invalid Purchase Order ID");
  }

  const response = await axiosInstance.get(`/purchase-orders/${numericId}`);
  return response.data;
};

/**
 * Create Purchase Order
 * POST /api/v1/purchase-orders
 */
export const createPurchaseOrder = async (payload) => {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("Purchase order payload is required");
  }

  const response = await axiosInstance.post("/purchase-orders", payload);
  return response.data;
};

export { getPurchaseOrderGRNs, getPurchaseOrderPdf, receivePurchaseOrder, updatePurchaseOrderStatus, approvePurchaseOrder, cancelPurchaseOrder };

export default {
  getPurchaseOrderById,
  createPurchaseOrder,
  getPurchaseOrderGRNs,
  getPurchaseOrderPdf,
  receivePurchaseOrder,
  updatePurchaseOrderStatus,
  approvePurchaseOrder,
  cancelPurchaseOrder,
};
