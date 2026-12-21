/**
 * Shared helpers for store-scoped product/inventory loading used by Billing & GST.
 * Prefer StoreContext selected store; never invent cross-store catalog rows.
 */
import productService from '../services/product';
import { inventoryService, listInventory } from '../services/inventoryService';
import { getSelectedStoreId } from '../context/StoreContext';

const extractArray = (payload, extraKeys = []) => {
    if (Array.isArray(payload)) return payload;
    const body = payload?.data ?? payload;
    if (Array.isArray(body)) return body;
    const keys = ['items', 'data', 'products', 'inventory', 'records', 'stocks', ...extraKeys];
    for (const key of keys) {
        if (Array.isArray(body?.[key])) return body[key];
        if (Array.isArray(payload?.[key])) return payload[key];
    }
    return [];
};

const getInventoryRowQty = (row) => {
    const candidates = [
        row?.available_quantity,
        row?.available_qty,
        row?.available_stock,
        row?.quantity_available,
        row?.qty_available,
        row?.stock_available,
        row?.available,
        row?.quantity,
        row?.qty,
        row?.stock,
        row?.stock_quantity,
        row?.current_stock,
    ];
    for (const c of candidates) {
        if (c !== null && c !== undefined && c !== '') {
            const n = Number(c);
            if (Number.isFinite(n)) return n;
        }
    }
    return 0;
};

/**
 * Resolve active store ID from explicit arg or global StoreContext.
 * Returns null when no valid store is selected (never hardcodes store 1).
 */
export const resolveStoreId = (explicitStoreId = null) => {
    if (explicitStoreId !== null && explicitStoreId !== undefined && String(explicitStoreId).trim() !== '') {
        const n = Number(explicitStoreId);
        if (Number.isInteger(n) && n > 0) return n;
    }
    const fromContext = getSelectedStoreId();
    if (fromContext) {
        const n = Number(fromContext);
        if (Number.isInteger(n) && n > 0) return n;
    }
    return null;
};

/**
 * Build inventory map for a store: product_id -> { qty, hasRecord }.
 * Only rows belonging to the given store are included.
 */
export const buildStoreInventoryMap = async (storeId) => {
    const activeStoreId = resolveStoreId(storeId);
    if (!activeStoreId) {
        return { storeId: null, inventoryMap: {}, invLoaded: false };
    }

    const inventoryMap = {};
    const populate = (rows) => {
        (rows || []).forEach((row) => {
            const pid = row?.product_id ?? row?.productId ?? row?.product?.id;
            const sid = row?.store_id ?? row?.storeId ?? row?.store?.id;
            if (pid == null || sid == null || Number(sid) !== Number(activeStoreId)) return;
            const qty = getInventoryRowQty(row);
            const key = String(pid);
            inventoryMap[key] = (inventoryMap[key] ?? 0) + qty;
        });
    };

    let invLoaded = false;
    try {
        const invRes = await inventoryService.getAllByStore(activeStoreId, { bypassCache: true });
        populate(extractArray(invRes, ['inventory', 'records', 'stocks']));
        invLoaded = true;
    } catch (_) {
        try {
            const invRes = await listInventory(activeStoreId);
            populate(extractArray(invRes, ['inventory', 'records', 'stocks']));
            invLoaded = true;
        } catch (__) {
            // fall through to full inventory list filtered strictly by store
        }
    }

    if (!invLoaded) {
        try {
            const allInv = await inventoryService.getAll();
            const allRows = extractArray(allInv, ['inventory', 'records', 'stocks']).filter((row) => {
                const sid = row?.store_id ?? row?.storeId ?? row?.store?.id;
                return sid != null && Number(sid) === Number(activeStoreId);
            });
            if (allRows.length > 0) {
                Object.keys(inventoryMap).forEach((k) => delete inventoryMap[k]);
                populate(allRows);
                invLoaded = true;
            }
        } catch (_) {
            // leave empty
        }
    }

    return { storeId: activeStoreId, inventoryMap, invLoaded };
};

/**
 * Load catalog products that have an inventory record for the selected store.
 * Does not invent availability — stock qty is taken from inventory rows / store-scoped available_stock as-is.
 *
 * @returns {Promise<{ storeId: number|null, products: Array, inventoryMap: Object, invLoaded: boolean }>}
 */
export const fetchStoreScopedProducts = async (storeId = null) => {
    const { storeId: activeStoreId, inventoryMap, invLoaded } = await buildStoreInventoryMap(storeId);
    if (!activeStoreId) {
        return { storeId: null, products: [], inventoryMap: {}, invLoaded: false };
    }

    const storeProductIds = Object.keys(inventoryMap);
    if (!invLoaded || storeProductIds.length === 0) {
        return { storeId: activeStoreId, products: [], inventoryMap, invLoaded };
    }

    let rawList = [];
    try {
        // Active products stocked in the selected store
        const prodRes = await productService.getAllPages(false, {
            storeId: activeStoreId,
            inStoreOnly: true,
            bypassCache: true,
        });
        const body = prodRes?.data ?? prodRes;
        if (Array.isArray(body?.items)) rawList = body.items.map((item) => ({ ...item, _fromStoreScopedQuery: true }));
        else if (Array.isArray(body)) rawList = body.map((item) => ({ ...item, _fromStoreScopedQuery: true }));
        else if (Array.isArray(body?.data)) rawList = body.data.map((item) => ({ ...item, _fromStoreScopedQuery: true }));
        else if (Array.isArray(body?.products)) rawList = body.products.map((item) => ({ ...item, _fromStoreScopedQuery: true }));
        else if (Array.isArray(prodRes?.items)) rawList = prodRes.items.map((item) => ({ ...item, _fromStoreScopedQuery: true }));
    } catch (_) {
        rawList = [];
    }

    const rawIdSet = new Set(rawList.map((p) => String(p?.id ?? p?.product_id)));
    const missingIds = storeProductIds
        .filter((pid) => !rawIdSet.has(String(pid)))
        .map((pid) => Number(pid))
        .filter((pid) => Number.isFinite(pid) && pid > 0);

    if (missingIds.length > 0) {
        const fetched = await Promise.allSettled(missingIds.map((pid) => productService.getById(pid)));
        fetched.forEach((res) => {
            if (res.status !== 'fulfilled' || !res.value) return;
            const prod = res.value?.data ?? res.value;
            if (prod?.id != null && !rawIdSet.has(String(prod.id))) {
                rawIdSet.add(String(prod.id));
                rawList = [...rawList, { ...prod, _fromStoreScopedQuery: false }];
            }
        });
    }

    const isProductActive = (p) => {
        if (!p) return false;
        if (p.is_active === false || p.active === false) return false;
        const status = String(p.status || '').trim().toLowerCase();
        if (status === 'inactive' || status === 'disabled' || status === 'archived') return false;
        return true;
    };

    // Keep only active products that have an inventory record in this store
    const products = rawList
        .filter((p) => {
            if (!isProductActive(p)) return false;
            if (p.store_id != null && Number(p.store_id) !== Number(activeStoreId)) return false;
            const key = String(p?.id ?? p?.product_id ?? '');
            return key !== '' && Object.prototype.hasOwnProperty.call(inventoryMap, key);
        })
        .map((p) => {
            const key = String(p.id ?? p.product_id);
            const invQty = inventoryMap[key] ?? 0;
            const backendAvail =
                p._fromStoreScopedQuery && p.available_stock != null && p.available_stock !== '' && Number.isFinite(Number(p.available_stock))
                    ? Math.max(0, Number(p.available_stock))
                    : null;
            const isOutStatus = String(p.stock_status || '').trim().toLowerCase() === 'out_of_stock';
            const stockVal = isOutStatus ? 0 : (backendAvail != null ? Math.min(invQty, backendAvail) : invQty);
            return {
                ...p,
                id: p.id ?? p.product_id,
                store_id: activeStoreId,
                stock: stockVal,
                available_stock: stockVal,
                has_store_inventory: true,
                is_active: true,
            };
        });

    return { storeId: activeStoreId, products, inventoryMap, invLoaded };
};
