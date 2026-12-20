import apiClient from "../api/axios";

const inFlightProductRequests = new Map();
const productResponseCache = new Map();
const PRODUCT_CACHE_TTL_MS = 30000;

export const clearProductCache = () => {
    inFlightProductRequests.clear();
    productResponseCache.clear();
};

const deduplicateProductGet = (key, fetcher) => {
    const cached = productResponseCache.get(key);
    if (cached && Date.now() - cached.timestamp < PRODUCT_CACHE_TTL_MS) {
        return Promise.resolve(cached.data);
    }
    if (inFlightProductRequests.has(key)) {
        return inFlightProductRequests.get(key);
    }
    const promise = fetcher()
        .then((res) => {
            productResponseCache.set(key, { data: res, timestamp: Date.now() });
            return res;
        })
        .finally(() => {
            inFlightProductRequests.delete(key);
        });
    inFlightProductRequests.set(key, promise);
    return promise;
};

export const normalizeProductListResponse = (res, fallbackPage = 1, fallbackPageSize = 100) => {
    const body = res?.data ?? res;
    const rawItems = Array.isArray(body)
        ? body
        : Array.isArray(body?.items)
            ? body.items
            : Array.isArray(body?.data)
                ? body.data
                : Array.isArray(body?.products)
                    ? body.products
                    : [];

    const seenIds = new Set();
    const items = [];
    for (const item of rawItems) {
        if (item?.id != null) {
            if (seenIds.has(item.id)) continue;
            seenIds.add(item.id);
        }
        items.push(item);
    }

    const hasTotal = typeof body?.total === "number";
    const total = hasTotal
        ? body.total
        : (typeof body?.counts?.total === "number" ? body.counts.total : items.length);
    const pageSize = typeof body?.page_size === "number" && body.page_size > 0
        ? body.page_size
        : fallbackPageSize;
    const page = typeof body?.page === "number" && body.page > 0
        ? body.page
        : fallbackPage;
    const totalPages = typeof body?.total_pages === "number"
        ? Math.max(1, body.total_pages)
        : Math.max(1, Math.ceil(total / pageSize));
    const counts = body?.counts && typeof body.counts === "object" ? body.counts : null;
    const isPaginatedEnvelope = Boolean(body && !Array.isArray(body) && (hasTotal || Array.isArray(body?.items)));

    return { items, total, page, pageSize, totalPages, counts, isPaginatedEnvelope, raw: body };
};

const productService = {
    getAll: (page = 1, pageSize = 100, includeInactive = false, search = "", config = {}, storeId = null, stockStatus = null, inStoreOnly = null, inStockOnly = null) => {
        const safePage = Math.max(1, Number(page) || 1);
        const safePageSize = Math.min(Math.max(1, Number(pageSize) || 100), 100);
        const trimmed = (search || "").trim();
        const searchParam = trimmed ? `&search=${encodeURIComponent(trimmed)}` : "";
        let url = `/api/v1/products?page=${safePage}&page_size=${safePageSize}&include_inactive=${Boolean(includeInactive)}${searchParam}`;
        if (storeId != null && Number(storeId) > 0) {
            url += `&store_id=${Number(storeId)}`;
        }
        if (stockStatus) {
            url += `&stock_status=${encodeURIComponent(stockStatus)}`;
        }
        if (inStoreOnly != null) {
            url += `&in_store_only=${Boolean(inStoreOnly)}`;
        }
        if (inStockOnly != null) {
            url += `&in_stock_only=${Boolean(inStockOnly)}`;
        }
        const { bypassCache = false, ...axiosConfig } = config || {};
        if (bypassCache) {
            return apiClient.get(url, axiosConfig);
        }
        if (Object.keys(axiosConfig).length > 0) {
            return apiClient.get(url, axiosConfig);
        }
        return deduplicateProductGet(url, () => apiClient.get(url));
    },

    getAllPages: async (includeInactive = true, options = {}) => {
        const {
            storeId = null,
            stockStatus = null,
            inStoreOnly = null,
            inStockOnly = null,
            search = "",
            bypassCache = false,
        } = (options && typeof options === "object" ? options : {});
        const pageSize = 100;
        const maxPages = 50;
        const allItems = [];
        const seenIds = new Set();

        for (let page = 1; page <= maxPages; page++) {
            const res = await productService.getAll(
                page,
                pageSize,
                includeInactive,
                search,
                bypassCache ? { bypassCache: true } : {},
                storeId,
                stockStatus,
                inStoreOnly,
                inStockOnly
            );
            const body = res?.data ?? res;
            const list = Array.isArray(body?.items)
                ? body.items
                : Array.isArray(body)
                    ? body
                    : Array.isArray(body?.data)
                        ? body.data
                        : Array.isArray(body?.products)
                            ? body.products
                            : Array.isArray(res?.items)
                                ? res.items
                                : [];

            let addedCount = 0;
            for (const item of list) {
                if (item?.id != null) {
                    if (!seenIds.has(item.id)) {
                        seenIds.add(item.id);
                        allItems.push(item);
                        addedCount++;
                    }
                } else {
                    allItems.push(item);
                    addedCount++;
                }
            }

            const total = body?.total ?? res?.total;
            if (list.length < pageSize || addedCount === 0 || (total != null && allItems.length >= Number(total))) {
                break;
            }
        }

        return { data: allItems };
    },

    search: (query, page = 1, pageSize = 100, includeInactive = true, config = {}) => {
        const trimmed = (query || "").trim();
        if (trimmed.length < 1) {
            return productService.getAll(page, pageSize, includeInactive, "", config);
        }
        return productService.getAll(page, pageSize, includeInactive, trimmed, config);
    },

    getById: (productId) => {
        return apiClient.get(`/api/v1/products/${productId}`);
    },

    getByBarcode: (barcode) => {
        return apiClient
            .get(`/api/v1/products/barcode/${encodeURIComponent(barcode)}`)
            .catch((err) => {
                if (err?.response?.status === 404) {
                    return { data: null };
                }
                throw err;
            });
    },

    create: (data) => {
        clearProductCache();
        return apiClient.post("/api/v1/products", data);
    },

    bulkCreate: (products) => {
        clearProductCache();
        const payload = Array.isArray(products) ? { products } : products;
        return apiClient.post("/api/v1/products/bulk", payload);
    },

    update: (productId, data) => {
        clearProductCache();
        return apiClient.put(`/api/v1/products/${productId}`, data);
    },

    delete: (productId) => {
        clearProductCache();
        return apiClient.delete(`/api/v1/products/${productId}`);
    },

    toggleStatus: (productId) => {
        clearProductCache();
        return apiClient.patch(`/api/v1/products/${productId}/toggle-status`);
    },

    getSummary: (storeId = null) => {
        const params = storeId ? { store_id: storeId } : {};
        return apiClient.get("/api/v1/products/summary", { params });
    },

    getLowStock: (storeId, threshold = 10) => {
        return apiClient.get(
            `/api/v1/products/low-stock?store_id=${storeId}&threshold=${threshold}`
        );
    },

    getExpiringSoon: (storeId, days = 30) => {
        return apiClient.get(
            `/api/v1/products/expiring-soon?store_id=${storeId}&days=${days}`
        );
    },

    downloadBarcodePng: (productId) => {
        return apiClient.get(`/api/v1/products/${productId}/barcode/download`, {
            responseType: "blob",
        });
    },

    getBarcodeImage: (productId, mode = "download") => {
        return apiClient.get(`/api/v1/products/${productId}/barcode-label?mode=${mode}`, {
            responseType: "blob",
        }).catch(() => {
            return apiClient.get(`/api/v1/products/${productId}/barcode/download`, {
                responseType: "blob",
            });
        });
    },

    generateBarcode: (productId, overwrite = false) => {
        return apiClient.post(`/api/v1/products/${productId}/generate-barcode?overwrite=${overwrite}`);
    },

    getBarcodeLabel: (productId, mode = "json", storeId = null) => {
        const storeParam = storeId ? `&store_id=${storeId}` : "";
        return apiClient.get(`/api/v1/products/${productId}/barcode-label?mode=${mode}${storeParam}`, {
            responseType: mode === "download" || mode === "preview" ? "blob" : "json",
        });
    },

    generateMissingBarcodes: () => {
        return apiClient.post("/api/v1/products/generate-missing-barcodes");
    },

    getImages: (productId) => {
        return apiClient.get(`/api/v1/products/${productId}/images`);
    },

    addImage: (productId, data, isPrimary = false) => {
        if (typeof FormData !== "undefined" && data instanceof FormData) {
            return apiClient.post(`/api/v1/products/${productId}/images`, data, {
                headers: { "Content-Type": "multipart/form-data" }
            });
        }
        const payload = typeof data === "string"
            ? { image_url: data, is_primary: isPrimary }
            : (data || {});
        return apiClient.post(`/api/v1/products/${productId}/images`, payload);
    },

    uploadImages: (productId, files, isPrimary = false) => {
        if (!files) return Promise.resolve({ data: [] });
        const fileList = Array.isArray(files) ? files : [files];
        if (fileList.length === 0) return Promise.resolve({ data: [] });

        if (typeof FormData !== "undefined" && fileList.some(f => (typeof File !== "undefined" && f instanceof File) || (typeof Blob !== "undefined" && f instanceof Blob))) {
            const formData = new FormData();
            fileList.forEach(file => {
                if ((typeof File !== "undefined" && file instanceof File) || (typeof Blob !== "undefined" && file instanceof Blob)) {
                    formData.append("images", file);
                }
            });
            formData.append("is_primary", Boolean(isPrimary));
            return apiClient.post(`/api/v1/products/${productId}/images`, formData, {
                headers: { "Content-Type": "multipart/form-data" }
            });
        }

        const urls = fileList.filter(f => typeof f === "string");
        if (urls.length > 0) {
            return apiClient.post(`/api/v1/products/${productId}/images`, {
                image_urls: urls,
                is_primary: Boolean(isPrimary)
            });
        }

        return Promise.resolve({ data: [] });
    },

    deleteImage: (productId, imageId) => {
        return apiClient.delete(`/api/v1/products/${productId}/images/${imageId}`);
    },

    createCategory: (data) => {
        return apiClient.post("/api/v1/categories", data).catch(() => {
            return apiClient.post("/api/v1/products/categories", data);
        });
    },

    getCategories: (storeId = null, isActive = null) => {
        let url = "/api/v1/categories";
        const params = [];
        if (storeId != null && Number(storeId) > 0) {
            params.push(`store_id=${Number(storeId)}`);
        }
        if (isActive != null) {
            params.push(`is_active=${Boolean(isActive)}`);
        }
        if (params.length > 0) {
            url += "?" + params.join("&");
        }
        return apiClient.get(url).catch(() => {
            return apiClient.get("/api/v1/products/categories/list");
        });
    },

    getVariants: (params = {}) => {
        return apiClient.get("/api/v1/variants", { params });
    },

    getProductVariants: (productId, params = {}) => {
        // Live backend does not expose GET /products/{id}/variants (404), while
        // GET /variants?product_id= exists on both live and snapshot contracts.
        // Prefer the list route and fall back to the sub-resource on 404.
        return apiClient.get("/api/v1/variants", { params: { product_id: productId, ...params } }).catch((err) => {
            if (err?.response?.status === 404) {
                return apiClient.get(`/api/v1/products/${productId}/variants`, { params });
            }
            throw err;
        });
    },

    getVariantById: (variantId) => {
        return apiClient.get(`/api/v1/variants/${variantId}`);
    },

    createVariant: (data, productId = null) => {
        const pid = productId || data?.product_id;
        if (pid) {
            return apiClient.post("/api/v1/variants", data).catch((err) => {
                if (err?.response?.status === 404) {
                    return apiClient.post(`/api/v1/products/${pid}/variants`, data);
                }
                throw err;
            });
        }
        return apiClient.post("/api/v1/variants", data);
    },

    updateVariant: (variantId, data, productId = null) => {
        if (productId) {
            return apiClient.put(`/api/v1/products/${productId}/variants/${variantId}`, data).catch((err) => {
                if (err?.response?.status === 404 || err?.response?.status === 405) {
                    return apiClient.put(`/api/v1/variants/${variantId}`, data);
                }
                throw err;
            });
        }
        return apiClient.put(`/api/v1/variants/${variantId}`, data);
    },

    patchVariant: (variantId, data, productId = null) => {
        if (productId) {
            return apiClient.patch(`/api/v1/products/${productId}/variants/${variantId}`, data).catch((err) => {
                if (err?.response?.status === 404 || err?.response?.status === 405) {
                    return apiClient.patch(`/api/v1/variants/${variantId}`, data);
                }
                throw err;
            });
        }
        return apiClient.patch(`/api/v1/variants/${variantId}`, data);
    },

    deleteVariant: (variantId) => {
        return apiClient.delete(`/api/v1/variants/${variantId}`);
    },

    activateVariant: (variantId) => {
        return apiClient.patch(`/api/v1/variants/${variantId}/activate`);
    },

    deactivateVariant: (variantId) => {
        return apiClient.patch(`/api/v1/variants/${variantId}/deactivate`);
    },

    toggleVariantStatus: (variantId, makeActive) => {
        return makeActive
            ? productService.activateVariant(variantId)
            : productService.deactivateVariant(variantId);
    },

    generateVariantMatrix: (data) => {
        return apiClient.post("/api/v1/variants/matrix-generate", data);
    },

    generateMissingVariantBarcodes: () => {
        return apiClient.post("/api/v1/variants/generate-missing-barcodes");
    },

    generateVariantBarcode: (variantId, overwrite = false) => {
        return apiClient.post(`/api/v1/variants/${variantId}/generate-barcode?overwrite=${overwrite}`);
    },

    getVariantByBarcode: (barcode) => {
        return apiClient.get(`/api/v1/variants/by-barcode/${encodeURIComponent(barcode)}`);
    },

    getVariantBySku: (sku) => {
        return apiClient.get(`/api/v1/variants/by-sku/${encodeURIComponent(sku)}`);
    },

    exportProducts: async (params = {}) => {
        const cleanParams = {
            format: (params.format || "csv").toLowerCase(),
            ...params,
        };
        // Clean out empty/null/undefined params so we don't send "?category_id=&brand="
        Object.keys(cleanParams).forEach((key) => {
            if (cleanParams[key] === null || cleanParams[key] === undefined || cleanParams[key] === '') {
                delete cleanParams[key];
            }
        });

        try {
            return await apiClient.get('/api/v1/products/export', {
                params: cleanParams,
                responseType: 'blob',
            });
        } catch (err) {
            const status = err?.response?.status;
            // When target server has not deployed /export, /products/export is interpreted as /products/{product_id}
            // causing HTTP 422 ("product_id: Input should be a valid integer"), or 404/405.
            // Provide a graceful fallback to query actual backend products and generate CSV stream.
            if (status === 422 || status === 404 || status === 405) {
                console.warn(`Export endpoint returned HTTP ${status}. Using fallback product catalog export generator with actual backend records.`);
                return await productService.generateClientExport(cleanParams);
            }
            throw err;
        }
    },

    generateClientExport: async (params = {}) => {
        // Fetch all pages of actual backend product records
        let allItems = [];
        try {
            const pageSize = 100;
            let page = 1;
            let totalPages = 1;

            do {
                const res = params.search
                    ? await productService.search(params.search, page, pageSize, true)
                    : await productService.getAll(page, pageSize, true);

                const body = res?.data ?? res;
                const pageItems = Array.isArray(body?.items)
                    ? body.items
                    : (Array.isArray(body) ? body : []);

                allItems = allItems.concat(pageItems);

                if (typeof body?.total_pages === 'number' && body.total_pages > 0) {
                    totalPages = body.total_pages;
                } else if (typeof body?.total === 'number') {
                    totalPages = Math.max(1, Math.ceil(body.total / pageSize));
                } else if (pageItems.length === pageSize) {
                    totalPages = page + 1;
                } else {
                    totalPages = page;
                }

                page += 1;
            } while (page <= totalPages && page <= 100);
        } catch (fetchErr) {
            console.error("Failed to fetch product records for fallback export:", fetchErr);
            throw fetchErr;
        }

        // Exclude locally archived/soft-deleted records
        try {
            const rawMeta = localStorage.getItem('retail_os_products_meta');
            const metaMap = rawMeta ? JSON.parse(rawMeta) : {};
            allItems = allItems.filter(p => {
                const byId = p?.id ? metaMap[`id_${p.id}`] : null;
                const bySku = p?.sku ? metaMap[`sku_${String(p.sku).trim().toUpperCase()}`] : null;
                const meta = { ...(bySku || {}), ...(byId || {}) };
                return !meta.soft_deleted && !p?.variants?.soft_deleted;
            });
        } catch {
            // Ignore localStorage parse failures
        }

        // Apply filters
        if (params.category_id) {
            allItems = allItems.filter(p => String(p.category_id || p.category?.id) === String(params.category_id));
        }
        if (params.brand) {
            const bQuery = String(params.brand).toLowerCase();
            allItems = allItems.filter(p => (p.brand || '').toLowerCase().includes(bQuery));
        }
        if (params.is_active !== undefined) {
            const actStr = String(params.is_active).toLowerCase();
            if (actStr === 'true' || actStr === 'active') {
                allItems = allItems.filter(p => p.is_active === true || p.status === true);
            } else if (actStr === 'false' || actStr === 'inactive') {
                allItems = allItems.filter(p => p.is_active === false || p.status === false);
            }
        }

        const headers = [
            'Product ID',
            'Product Name',
            'SKU',
            'Barcode',
            'Category',
            'Brand',
            'HSN Code',
            'Cost Price',
            'Selling Price',
            'MRP',
            'Current Stock',
            'GST Rate (%)',
            'Expiry Date',
            'Status',
            'Created Date'
        ];

        const rows = allItems.map(p => {
            const catName = p.category_name || (typeof p.category === 'object' ? p.category?.name : p.category) || '';
            const statusStr = (p.is_active === false || p.status === false) ? 'Inactive' : 'Active';
            const costPrice = p.cost_price ?? p.costPrice ?? 0;
            const sellingPrice = p.selling_price ?? p.price ?? p.sellingPrice ?? 0;
            const mrp = p.mrp ?? p.mrp_price ?? sellingPrice;
            const stock = p.quantity ?? p.current_stock ?? p.stock ?? 0;
            const gst = p.tax_rate != null ? `${p.tax_rate}%` : (p.gst_rate != null ? `${p.gst_rate}%` : (p.gst || '0%'));
            const expiry = p.expiry_date || p.expiryDate || '';
            const created = p.created_at || '';
            return [
                p.id,
                p.name || '',
                p.sku || '',
                p.barcode || '',
                catName,
                p.brand || '',
                p.hsn_code || p.hsnCode || '',
                costPrice,
                sellingPrice,
                mrp,
                stock,
                gst,
                expiry,
                statusStr,
                created
            ];
        });

        const csvContent = [headers, ...rows]
            .map(row => row.map(x => `"${String(x ?? '').replace(/"/g, '""')}"`).join(','))
            .join('\n');

        const now = new Date();
        const yyyy = now.getFullYear();
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const dd = String(now.getDate()).padStart(2, '0');
        const hh = String(now.getHours()).padStart(2, '0');
        const min = String(now.getMinutes()).padStart(2, '0');
        const ss = String(now.getSeconds()).padStart(2, '0');
        const filename = `products_${yyyy}${mm}${dd}_${hh}${min}${ss}.csv`;

        return {
            data: new Blob([csvContent], { type: 'text/csv;charset=utf-8;' }),
            headers: {
                'content-disposition': `attachment; filename="${filename}"`,
                'content-type': 'text/csv',
            },
            status: 200,
        };
    },

    // Aliases for Barcode, Product & Variant operations
    getProductById: (productId) => productService.getById(productId),
    generateProductBarcode: (productId, overwrite = false) => productService.generateBarcode(productId, overwrite),
    getProductBarcodeLabel: (productId, mode = "json", storeId = null) => productService.getBarcodeLabel(productId, mode, storeId),
    getProducts: (page = 1, pageSize = 100, includeInactive = false) => productService.getAll(page, Math.min(Math.max(1, Number(pageSize) || 20), 100), includeInactive),
    listVariants: (params = {}) => productService.getVariants(params),
    matrixGenerate: (data) => productService.generateVariantMatrix(data),
};

export const product = productService;
export { productService };
export default productService;
