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
 * GET /api/v1/warehouses/{warehouse_id}/status
 */
export const getWarehouseStatus = async (warehouseId) => {
  const wId = parseInt(warehouseId, 10);
  if (!wId || wId <= 0) {
    throw new Error("Valid warehouse ID greater than zero is required");
  }

  try {
    const response = await axiosInstance.get(`/warehouses/${wId}/status`);
    return response.data;
  } catch (err) {
    if (err?.response?.status === 405) {
      const fallbackRes = await axiosInstance.get(`/warehouses/${wId}`);
      return fallbackRes.data;
    }
    throw err;
  }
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

  // 1. Fetch all inventory pages so no blocking products are missed
  const allInventory = [];
  const pageSize = 100;
  for (let page = 1; page <= 20; page += 1) {
    const invRes = await axiosInstance.get("/inventory", {
      params: { page, page_size: pageSize },
    });
    const payload = invRes?.data;
    const pageItems = extractList(payload);
    allInventory.push(...pageItems);
    const total = Number(payload?.total ?? payload?.data?.total ?? 0);
    if (pageItems.length < pageSize || (total > 0 && allInventory.length >= total)) {
      break;
    }
  }

  // 2. Fetch product catalog (including inactive) to enrich name, SKU, and status
  const allProducts = [];
  for (let page = 1; page <= 20; page += 1) {
    const prodPayload = await productService.getAll(page, pageSize, true).catch(() => null);
    if (!prodPayload) break;
    const prodItems = extractList(prodPayload);
    allProducts.push(...prodItems);
    const total = Number(prodPayload?.total ?? prodPayload?.data?.total ?? 0);
    if (prodItems.length < pageSize || (total > 0 && allProducts.length >= total)) {
      break;
    }
  }

  const productMap = new Map();
  allProducts.forEach((p) => {
    const pid = Number(p?.id ?? p?.product_id);
    if (Number.isFinite(pid) && pid > 0) {
      productMap.set(pid, p);
    }
  });

  // 3. Filter inventory items belonging to this warehouse with available stock > 0
  const aggregatedByProduct = new Map();
  allInventory.forEach((item) => {
    const hasValidItemWhId =
      item?.warehouse_id != null &&
      String(item.warehouse_id).trim() !== "" &&
      Number(item.warehouse_id) > 0;

    const matchesWarehouse =
      (hasValidItemWhId && Number(item.warehouse_id) === whId) ||
      (!hasValidItemWhId &&
        whStoreId != null &&
        Number(item?.store_id ?? item?.storeId) === Number(whStoreId)) ||
      (whName &&
        String(item?.warehouse_name ?? "").trim().toLowerCase() === whName);

    if (!matchesWarehouse) return;

    const stockQty = getItemStock(item);
    if (stockQty <= 0) return;

    const pid = Number(item?.product_id ?? item?.productId ?? item?.product?.id ?? item?.id);
    if (!Number.isFinite(pid) || pid <= 0) return;

    const minStock = getItemMinStock(item);
    const existing = aggregatedByProduct.get(pid);
    if (existing) {
      existing.availableStock += stockQty;
      if (minStock > existing.minStock) existing.minStock = minStock;
    } else {
      aggregatedByProduct.set(pid, {
        productId: pid,
        item,
        availableStock: stockQty,
        minStock,
      });
    }
  });

  const blockingProducts = Array.from(aggregatedByProduct.values()).map(
    ({ productId, item, availableStock, minStock }) => {
      const catalogProd = productMap.get(productId) || item?.product || {};
      const resolvedMinStock =
        minStock > 0 ? minStock : getItemMinStock(catalogProd);
      const isInactive =
        catalogProd?.is_active === false ||
        String(catalogProd?.status || "").toLowerCase() === "inactive" ||
        item?.is_active === false;

      const stockStatusInfo = calculateStockStatus(availableStock, resolvedMinStock);

      return {
        productId,
        productName:
          catalogProd?.name ||
          catalogProd?.product_name ||
          item?.product_name ||
          item?.productName ||
          item?.name ||
          `Product #${productId}`,
        sku:
          catalogProd?.sku ||
          item?.product_sku ||
          item?.sku ||
          "—",
        productStatus: isInactive ? "Inactive" : "Active",
        availableStock,
        stockStatus: stockStatusInfo?.label || "In Stock",
      };
    }
  );

  blockingProducts.sort((a, b) => b.availableStock - a.availableStock);

  return {
    warehouseId: whId,
    totalCount: blockingProducts.length,
    products: blockingProducts,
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

