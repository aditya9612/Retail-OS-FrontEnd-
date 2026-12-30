import axiosInstance from "./axios";
import productService from "../services/product";
import { getItemStock, getItemMinStock, calculateStockStatus } from "../utils/stockStatus";

const inFlightRequests = new Map();

/**
 * Fetch Warehouses
 * GET /api/v1/warehouses
 * Supported query params: search, is_active, store_id, page, page_size
 */
export const getWarehouses = async (params = {}) => {
  const cleanParams = {};
  if (params && typeof params === "object") {
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== "") {
        cleanParams[key] = val;
      }
    });
  }

  const cacheKey = JSON.stringify(cleanParams);
  if (inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey);
  }

  const hasParams = Object.keys(cleanParams).length > 0;
  const promise = axiosInstance
    .get("/warehouses", hasParams ? { params: cleanParams } : {})
    .then((response) => response.data)
    .finally(() => {
      inFlightRequests.delete(cacheKey);
    });

  inFlightRequests.set(cacheKey, promise);
  return promise;
};

export const listWarehouses = getWarehouses;

let inFlightDashboardPromise = null;

/**
 * Fetch Warehouse Dashboard Counts
 * GET /api/v1/warehouses/dashboard
 */
export const getWarehouseDashboard = async () => {
  if (inFlightDashboardPromise) {
    return inFlightDashboardPromise;
  }

  inFlightDashboardPromise = axiosInstance
    .get("/warehouses/dashboard")
    .then((response) => response.data)
    .finally(() => {
      inFlightDashboardPromise = null;
    });

  return inFlightDashboardPromise;
};

/**
 * Fetch Single Warehouse by ID
 * GET /api/v1/warehouses/{warehouse_id}
 */
export const getWarehouseById = async (warehouseId) => {
  if (!warehouseId) {
    throw new Error("warehouseId is required");
  }

  const response = await axiosInstance.get(`/warehouses/${warehouseId}`);
  return response.data;
};

/**
 * Update Warehouse
 * PATCH /api/v1/warehouses/{warehouse_id}
 */
export const updateWarehouse = async (warehouseId, data) => {
  if (!warehouseId) {
    throw new Error("warehouseId is required");
  }

  const response = await axiosInstance.patch(`/warehouses/${warehouseId}`, data);
  return response.data;
};

/**
 * Fetch Warehouse Status
 * GET /api/v1/warehouses/{warehouse_id} (status endpoint only supports PATCH)
 */
export const getWarehouseStatus = async (warehouseId) => {
  const wId = parseInt(warehouseId, 10);
  if (!wId || wId <= 0) {
    throw new Error("Valid warehouse ID greater than zero is required");
  }

  const response = await axiosInstance.get(`/warehouses/${wId}`);
  return response.data;
};

/**
 * Update Warehouse Status
 * PATCH /api/v1/warehouses/{warehouse_id}/status
 */
export const updateWarehouseStatus = async (warehouseId, isActive) => {
  const wId = parseInt(warehouseId, 10);
  if (!wId || wId <= 0) {
    throw new Error("Valid warehouse ID greater than zero is required");
  }

  const response = await axiosInstance.patch(`/warehouses/${wId}/status`, {
    is_active: Boolean(isActive),
  });
  return response.data;
};

/**
 * Delete Warehouse by ID
 * DELETE /api/v1/warehouses/{warehouse_id}
 */
/**
 * Create Warehouse
 * POST /api/v1/warehouses
 */
export const createWarehouse = async (warehouseData) => {
  if (!warehouseData || typeof warehouseData !== "object") {
    throw new Error("warehouseData is required");
  }

  const response = await axiosInstance.post("/warehouses", warehouseData);
  return response.data;
};

export const deleteWarehouse = async (warehouseId) => {
  if (!warehouseId) {
    throw new Error("warehouseId is required");
  }

  const response = await axiosInstance.delete(`/warehouses/${warehouseId}`);
  return response.data;
};

/**
 * Fetch Warehouse Transfers
 * GET /api/v1/warehouses/{warehouse_id}/transfers?limit=50
 */
export const getWarehouseTransfers = async (warehouseId, params = {}) => {
  if (!warehouseId) {
    throw new Error("warehouseId is required");
  }

  const queryParams = { limit: 50, ...params };
  const response = await axiosInstance.get(`/warehouses/${warehouseId}/transfers`, {
    params: queryParams,
  });
  return response.data;
};

/**
 * Fetch Warehouse Stock Details
 * GET /api/v1/warehouses/{warehouse_id}/stock?page=1&page_size=50
 */
export const getWarehouseStock = async (warehouseId, params = {}) => {
  const wId = parseInt(warehouseId, 10);
  if (!wId || wId <= 0) {
    throw new Error("Valid warehouse ID greater than zero is required");
  }

  const queryParams = {
    page: Number(params.page) >= 1 ? Number(params.page) : 1,
    page_size: Number(params.page_size) >= 1 ? Math.min(100, Number(params.page_size)) : 50,
  };
  if (params.search && String(params.search).trim()) {
    queryParams.search = String(params.search).trim();
  }

  const response = await axiosInstance.get(`/warehouses/${wId}/stock`, {
    params: queryParams,
  });
  return response.data;
};

/**
 * Fetch all products with active stock blocking deletion of a warehouse
 */
export const getWarehouseBlockingProducts = async (warehouse) => {
  const whObj = typeof warehouse === "object" && warehouse !== null ? warehouse : { id: warehouse };
  const whId = Number(whObj?.id);
  if (!Number.isFinite(whId) || whId <= 0) {
    throw new Error("Valid warehouse ID is required");
  }

  const whStoreId = whObj?.store_id ?? whObj?.storeId ?? null;
  const whName = String(whObj?.name || whObj?.warehouse_name || "").trim().toLowerCase();

  const extractList = (res) => {
    if (Array.isArray(res)) return res;
    if (Array.isArray(res?.items)) return res.items;
    if (Array.isArray(res?.data?.items)) return res.data.items;
    if (Array.isArray(res?.data)) return res.data;
    if (Array.isArray(res?.inventory)) return res.inventory;
    if (Array.isArray(res?.products)) return res.products;
    return [];
  };

  // Fetch actual stock for this specific warehouse via GET /api/v1/warehouses/{warehouse_id}/stock
  const stockPayload = await getWarehouseStock(whId);
  const stockItems = extractList(stockPayload);
  const blocking = stockItems.filter((item) => Number(item?.quantity ?? item?.available_quantity ?? item?.stock ?? 0) > 0);
  return {
    warehouse_id: whId,
    products: blocking,
  };
};

export default {
  getWarehouses,
  listWarehouses,
  getWarehouseDashboard,
  getWarehouseById,
  createWarehouse,
  updateWarehouse,
  getWarehouseStatus,
  updateWarehouseStatus,
  deleteWarehouse,
  getWarehouseTransfers,
  getWarehouseStock,
  getWarehouseBlockingProducts,
};

