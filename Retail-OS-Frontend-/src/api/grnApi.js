import axiosInstance from "./axios";

const inFlightGrnRequests = new Map();

const deduplicateGet = (key, fetcher) => {
  if (inFlightGrnRequests.has(key)) {
    return inFlightGrnRequests.get(key);
  }
  const promise = fetcher().finally(() => {
    inFlightGrnRequests.delete(key);
  });
  inFlightGrnRequests.set(key, promise);
  return promise;
};

/**
 * Create Goods Receipt Note (GRN)
 * POST /api/v1/grn
 */
export const createGRN = async (payload) => {
  if (!payload || typeof payload !== "object") {
    throw new Error("Payload is required for creating a GRN");
  }

  const response = await axiosInstance.post("/api/v1/grn", payload);
  return response.data;
};

/**
 * Fetch Goods Receipt Notes (GRN) list
 * STRICT ENDPOINT: GET /api/v1/grn
 * Supported query parameters: purchase_order_id, warehouse_id, store_id, supplier_id, status, search, from_date, to_date, page, page_size, skip, limit
 */
export const getGRNs = async (params = {}) => {
  const cleanParams = {};
  if (params && typeof params === "object") {
    const supportedKeys = [
      "purchase_order_id",
      "warehouse_id",
      "store_id",
      "supplier_id",
      "status",
      "search",
      "from_date",
      "to_date",
      "page",
      "page_size",
      "skip",
      "limit",
    ];

    supportedKeys.forEach((key) => {
      const val = params[key];
      if (val !== undefined && val !== null && val !== "" && val !== "all") {
        if (typeof val === "string") {
          const trimmed = val.trim();
          if (trimmed !== "") {
            cleanParams[key] = trimmed;
          }
        } else {
          cleanParams[key] = val;
        }
      }
    });
  }

  const sortedParams = Object.keys(cleanParams)
    .sort()
    .reduce((acc, k) => {
      acc[k] = cleanParams[k];
      return acc;
    }, {});
  const cacheKey = `/api/v1/grn?${JSON.stringify(sortedParams)}`;

  return deduplicateGet(cacheKey, async () => {
    const response = await axiosInstance.get("/api/v1/grn", {
      params: Object.keys(cleanParams).length > 0 ? cleanParams : undefined,
    });
    return response.data;
  });
};

export const getGRNList = getGRNs;

/**
 * Fetch Goods Receipt Note by ID
 * STRICT ENDPOINT: GET /api/v1/grn/{grn_id}
 */
export const getGRNById = async (grnId) => {
  if (
    grnId === undefined ||
    grnId === null ||
    String(grnId).trim() === ""
  ) {
    throw new Error("GRN ID is required");
  }

  const id = Number(grnId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error("Invalid GRN ID");
  }

  const response = await axiosInstance.get(`/api/v1/grn/${id}`);
  return response.data;
};

export const getGRNDetails = getGRNById;

/**
 * Fetch GRN dashboard statistics and recent GRN records
 * STRICT ENDPOINT: GET /api/v1/grn/stats?store_id=1
 */
export const getGRNStats = async (storeId = 1) => {
  const rawId =
    storeId && typeof storeId === "object"
      ? storeId.store_id ?? storeId.storeId
      : storeId;
  const cleanParams = {};
  if (rawId !== undefined && rawId !== null && rawId !== "") {
    cleanParams.store_id = Number(rawId) || rawId;
  }
  const cacheKey = `/api/v1/grn/stats?store_id=${cleanParams.store_id ?? ""}`;
  return deduplicateGet(cacheKey, async () => {
    const response = await axiosInstance.get("/api/v1/grn/stats", {
      params: Object.keys(cleanParams).length > 0 ? cleanParams : undefined,
    });
    return response.data;
  });
};

/**
 * Fetch Goods Receipt Note by Number
 * STRICT ENDPOINT: GET /api/v1/grn/by-number/{grn_number}
 */
export const getGRNByNumber = async (grnNumber) => {
  if (grnNumber === undefined || grnNumber === null || String(grnNumber).trim() === "") {
    throw new Error("grnNumber is required");
  }

  const encodedNumber = encodeURIComponent(String(grnNumber).trim());
  const response = await axiosInstance.get(`/api/v1/grn/by-number/${encodedNumber}`);
  return response.data;
};

/**
 * Export Goods Receipt Notes (GRN) as CSV file
 * STRICT ENDPOINT: GET /api/v1/grn/export
 * Supported query parameters: from_date, to_date, status
 */
export const exportGRNs = async (params = {}) => {
  const cleanParams = {};
  if (params && typeof params === "object") {
    const supportedKeys = ["from_date", "to_date", "status"];
    supportedKeys.forEach((key) => {
      const val = params[key];
      if (val !== undefined && val !== null && val !== "" && val !== "all") {
        if (typeof val === "string") {
          const trimmed = val.trim();
          if (trimmed !== "") cleanParams[key] = trimmed;
        } else {
          cleanParams[key] = val;
        }
      }
    });
  }

  const response = await axiosInstance.get("/api/v1/grn/export", {
    params: Object.keys(cleanParams).length > 0 ? cleanParams : undefined,
    responseType: "blob",
  });
  return response;
};

export const exportGRN = exportGRNs;

/**
 * Delete Goods Receipt Note (GRN)
 * STRICT ENDPOINT: DELETE /api/v1/grn/{grn_id}
 */
export const deleteGRN = async (grnId) => {
  if (grnId === undefined || grnId === null || String(grnId).trim() === "") {
    throw new Error("GRN ID is required");
  }

  const id = Number(grnId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error("Invalid GRN ID");
  }

  const response = await axiosInstance.delete(`/api/v1/grn/${id}`);
  return response.data;
};

/**
 * Update Goods Receipt Note (GRN)
 * STRICT ENDPOINT: PUT /api/v1/grn/{grn_id}
 */
export const updateGRN = async (grnId, payload) => {
  if (grnId === undefined || grnId === null || String(grnId).trim() === "") {
    throw new Error("GRN ID is required");
  }

  const id = Number(grnId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error("Invalid GRN ID");
  }

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("Update payload is required");
  }

  const response = await axiosInstance.put(`/api/v1/grn/${id}`, payload);
  return response.data;
};

/**
 * Perform Quality Check on Goods Receipt Note (GRN)
 * STRICT ENDPOINT: POST /api/v1/grn/{grn_id}/quality-check
 */
export const submitGRNQualityCheck = async (grnId, payload) => {
  if (grnId === undefined || grnId === null || String(grnId).trim() === "") {
    throw new Error("GRN ID is required");
  }

  const id = Number(grnId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error("Invalid GRN ID");
  }

  if (!payload || typeof payload !== "object") {
    throw new Error("Quality check payload is required");
  }

  const response = await axiosInstance.post(`/api/v1/grn/${id}/quality-check`, payload);
  return response.data;
};

export const qualityCheckGRN = submitGRNQualityCheck;
export const performGRNQualityCheck = submitGRNQualityCheck;

/**
 * Receive Goods Receipt Note (GRN) into Inventory
 * STRICT ENDPOINT: POST /api/v1/grn/{grn_id}/receive
 */
export const receiveGRN = async (grnId) => {
  if (grnId === undefined || grnId === null || String(grnId).trim() === "") {
    throw new Error("GRN ID is required");
  }

  const id = Number(grnId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error("Invalid GRN ID");
  }

  const response = await axiosInstance.post(`/api/v1/grn/${id}/receive`);
  return response.data;
};

/**
 * Reject Goods Receipt Note (GRN)
 * STRICT ENDPOINT: POST /api/v1/grn/{grn_id}/reject?reason=...
 * Query Parameter: reason
 */
export const rejectGRN = async (grnId, reason) => {
  if (grnId === undefined || grnId === null || String(grnId).trim() === "") {
    throw new Error("GRN ID is required");
  }

  const id = Number(grnId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error("Invalid GRN ID");
  }

  const cleanReason = String(reason || "").trim();
  if (!cleanReason || cleanReason.length < 3) {
    throw new Error("Rejection reason must be at least 3 characters");
  }

  const response = await axiosInstance.post(
    `/api/v1/grn/${id}/reject`,
    null,
    {
      params: { reason: cleanReason },
    }
  );
  return response.data;
};

/**
 * Print or download Goods Receipt Note (GRN) PDF
 * STRICT ENDPOINT: GET /api/v1/grn/{grn_id}/print?mode=download
 */
export const printGRN = async (grnId, mode = "download") => {
  if (grnId === undefined || grnId === null || String(grnId).trim() === "") {
    throw new Error("GRN ID is required");
  }

  const id = Number(grnId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error("Invalid GRN ID");
  }

  const cleanMode = mode === "preview" ? "preview" : "download";
  const response = await axiosInstance.get(`/api/v1/grn/${id}/print`, {
    params: {
      mode: cleanMode,
    },
    responseType: "blob",
    headers: {
      Accept: "application/pdf",
    },
  });
  return response;
};

/**
 * Fetch linked Goods Receipt Notes (GRN) for a Purchase Order
 * STRICT ENDPOINT: GET /api/v1/purchase-orders/{purchase_order_id}/grns
 */
export const getPurchaseOrderGRNs = async (purchaseOrderId) => {
  if (
    purchaseOrderId === undefined ||
    purchaseOrderId === null ||
    String(purchaseOrderId).trim() === ""
  ) {
    throw new Error("Purchase Order ID is required");
  }

  const id = Number(purchaseOrderId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error("Invalid Purchase Order ID");
  }

  const response = await axiosInstance.get(
    `/api/v1/purchase-orders/${id}/grns`
  );
  return response.data;
};

/**
 * Fetch Goods Receipt Note (GRN) history and event timeline
 * STRICT ENDPOINT: GET /api/v1/grn/{grn_id}/history
 */
export const getGRNHistory = async (grnId) => {
  if (grnId === undefined || grnId === null || String(grnId).trim() === "") {
    throw new Error("GRN ID is required");
  }

  const id = Number(grnId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error("Invalid GRN ID");
  }

  const response = await axiosInstance.get(`/api/v1/grn/${id}/history`);
  return response.data;
};

/**
 * Download Goods Receipt Note (GRN) as PDF
 * STRICT ENDPOINT: GET /api/v1/grn/{grn_id}/download-pdf?format=pdf&mode=download
 */
export const downloadGRNPdf = async (grnId) => {
  if (grnId === undefined || grnId === null || String(grnId).trim() === "") {
    throw new Error("GRN ID is required");
  }

  const id = Number(grnId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error("Invalid GRN ID");
  }

  const response = await axiosInstance.get(`/api/v1/grn/${id}/download-pdf`, {
    params: {
      format: "pdf",
      mode: "download",
    },
    responseType: "blob",
    headers: {
      Accept: "application/pdf",
    },
  });
  return response;
};

/**
 * Preview Goods Receipt Note (GRN) as PDF (inline display)
 * STRICT ENDPOINT: GET /api/v1/grn/{grn_id}/download-pdf?format=pdf&mode=preview
 */
export const previewGRNPdf = async (grnId) => {
  if (grnId === undefined || grnId === null || String(grnId).trim() === "") {
    throw new Error("GRN ID is required");
  }

  const id = Number(grnId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error("Invalid GRN ID");
  }

  const response = await axiosInstance.get(`/api/v1/grn/${id}/download-pdf`, {
    params: {
      format: "pdf",
      mode: "preview",
    },
    responseType: "blob",
    headers: {
      Accept: "application/pdf",
    },
  });
  return response;
};

/**
 * Download / Export Goods Receipt Note (GRN) as CSV
 * STRICT ENDPOINT: GET /api/v1/grn/{grn_id}/download-pdf?format=csv&mode=download
 */
export const downloadGRNCsv = async (grnId) => {
  if (grnId === undefined || grnId === null || String(grnId).trim() === "") {
    throw new Error("GRN ID is required");
  }

  const id = Number(grnId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error("Invalid GRN ID");
  }

  const response = await axiosInstance.get(`/api/v1/grn/${id}/download-pdf`, {
    params: {
      format: "csv",
      mode: "download",
    },
    responseType: "blob",
    headers: {
      Accept: "text/csv, application/json, */*",
    },
  });
  return response;
};

/**
 * Fetch Goods Receipt Note (GRN) printable HTML slip
 * STRICT ENDPOINT: GET /api/v1/grn/{grn_id}/print-slip
 */
export const getGRNPrintSlip = async (grnId) => {
  if (grnId === undefined || grnId === null || String(grnId).trim() === "") {
    throw new Error("GRN ID is required");
  }

  const id = Number(grnId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error("Invalid GRN ID");
  }

  const response = await axiosInstance.get(`/api/v1/grn/${id}/print-slip`, {
    responseType: "text",
    headers: {
      Accept: "text/html",
    },
  });

  return response.data;
};

export default {
  createGRN,
  getGRNs,
  getGRNList,
  getGRNById,
  getGRNDetails,
  getGRNByNumber,
  getGRNStats,
  exportGRNs,
  exportGRN,
  updateGRN,
  deleteGRN,
  qualityCheckGRN,
  submitGRNQualityCheck,
  performGRNQualityCheck,
  receiveGRN,
  rejectGRN,
  printGRN,
  getPurchaseOrderGRNs,
  getGRNHistory,
  downloadGRNPdf,
  previewGRNPdf,
  downloadGRNCsv,
  getGRNPrintSlip,
};


