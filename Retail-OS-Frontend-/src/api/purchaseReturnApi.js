import axiosInstance from "./axios";

/**
 * Fetch Purchase Order Returns List
 * GET /api/v1/purchase-order-returns?page=1&page_size=20
 */
export const getPurchaseReturnsList = async (params = {}) => {
  const cleanParams = {
    page: Math.max(1, parseInt(params?.page, 10) || 1),
    page_size: Math.min(100, Math.max(1, parseInt(params?.page_size ?? params?.pageSize, 10) || 20)),
  };

  const allowedKeys = [
    "search",
    "status",
    "purchase_order_id",
    "supplier_id",
    "store_id",
    "warehouse_id",
    "from_date",
    "to_date",
  ];

  allowedKeys.forEach((key) => {
    const val = params?.[key];
    if (val !== undefined && val !== null && val !== "" && val !== "all") {
      if (typeof val === "string") {
        const trimmed = val.trim();
        if (trimmed !== "" && trimmed !== "all") {
          cleanParams[key] = trimmed;
        }
      } else {
        cleanParams[key] = val;
      }
    }
  });

  const response = await axiosInstance.get("/purchase-order-returns", {
    params: cleanParams,
  });
  return response.data;
};

/**
 * Fetch Purchase Order Returns Statistics
 * GET /api/v1/purchase-order-returns/stats?store_id=1
 */
export const getPurchaseReturnStats = async (storeId = 1) => {
  const params = {};
  if (
    storeId !== undefined &&
    storeId !== null &&
    storeId !== "" &&
    storeId !== "all"
  ) {
    const rawId =
      typeof storeId === "object"
        ? storeId.store_id ?? storeId.storeId
        : storeId;
    const parsed = parseInt(rawId, 10);
    if (Number.isSafeInteger(parsed) && parsed > 0) {
      params.store_id = parsed;
    }
  }

  const response = await axiosInstance.get("/purchase-order-returns/stats", {
    params: Object.keys(params).length > 0 ? params : undefined,
  });
  return response.data;
};

/**
 * Create a new Purchase Order Return
 * POST /api/v1/purchase-order-returns
 */
export const createPurchaseReturn = async (payload) => {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("Purchase return payload is required");
  }

  const response = await axiosInstance.post("/purchase-order-returns", payload);
  return response.data;
};

export default {
  getPurchaseReturnsList,
  getPurchaseReturnStats,
  createPurchaseReturn,
};
