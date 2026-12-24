import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { useStore } from "../../context/StoreContext";
import { calculateStockStatus, getItemStock, getItemMinStock } from "../../utils/stockStatus";
import { formatCompactCurrency } from "../../utils/currencyFormat";

import InventoryFilters from "../../components/InventoryFilters";
import InventoryTable from "../../components/InventoryTable";
import {
    PageContainer,
    PageHeader,
    KpiGrid,
    KpiCard,
    SectionCard,
    Pagination,
} from "../../components/Common";
import "./Inventory.css";

import category from "../../services/categoryService";
import productService from "../../services/product";
import { getPurchaseOrders } from "../../api/purchaseOrdersApi";
import { getWarehouses } from "../../api/warehouseApi";
import { getSuppliers, getSupplierProducts } from "../../api/supplierApi";
import { supplier as supplierService } from "../../services/supplier";

import {
    BsBoxSeam,
    BsBoxes,
    BsExclamationTriangle,
    BsXCircle,
    BsCurrencyRupee,
    BsCalendarX,
    BsArrowRepeat,
    BsPlusLg,
    BsFunnel,
    BsCheckCircle,
    BsTrash,
    BsSliders,
} from "react-icons/bs";

import {
    listInventory,
    listProducts,
    getProductById,
    listStores,
    stockIn,
    stockOut,
    transferStock,
    getProductMultiStoreStock,
    lowStock,
    inventoryDashboard,
    adjustInventory,
    bulkAdjustInventory,
    getInventoryValuation,
    getInventoryValuationBreakdown,
    getInventoryExpiry,
    getNearExpiryInventory,
    listMovements,
    isStoreActive,
    clearInventoryCache,
} from "../../services/inventoryService";

const PAGE_SIZE = 10;

/* =========================================================
   FORMAT PRICE
========================================================= */

const fmt = (n) =>
    "₹" + Number(n || 0).toLocaleString("en-IN");

/* =========================================================
   RESPONSE HELPER
========================================================= */

const getArrayFromResponse = (response) => {
    const candidates = [
        response?.data?.data,
        response?.data?.items,
        response?.data?.categories,
        response?.data?.warehouses,
        response?.data?.suppliers,
        response?.data?.products,
        response?.data?.results,
        response?.data?.content,
        response?.data?.low_stock_items,
        response?.data?.low_stock,
        response?.data?.alerts,
        response?.categories,
        response?.warehouses,
        response?.suppliers,
        response?.items,
        response?.products,
        response?.results,
        response?.content,
        response?.low_stock_items,
        response?.low_stock,
        response?.alerts,
        response?.data,
        response,
    ];

    return candidates.find(Array.isArray) || [];
};

/* =========================================================
   VARIANTS & MRP HELPERS
========================================================= */

const parseVariants = (v) => {
    if (!v) return null;
    if (typeof v === "object") return v;
    if (typeof v === "string") {
        try {
            const parsed = JSON.parse(v);
            return typeof parsed === "object" ? parsed : null;
        } catch {
            return null;
        }
    }
    return null;
};

const MRP_FIELD_NAMES = [
    "mrp",
    "mrp_price",
    "mrpPrice",
    "MRP",
    "max_retail_price",
    "maxRetailPrice",
    "maximum_retail_price",
    "retail_price",
    "retailPrice",
    "product_mrp",
    "productMrp",
];

const isValidNumericMrp = (val) => {
    if (val === undefined || val === null || val === "" || typeof val === "boolean") {
        return false;
    }
    const num = Number(val);
    return Number.isFinite(num) && num > 0;
};

const extractMrpFromObject = (obj, depth = 0) => {
    if (!obj || depth > 4) return null;

    if (typeof obj === "string") {
        const parsed = parseVariants(obj);
        if (parsed && typeof parsed === "object") {
            return extractMrpFromObject(parsed, depth + 1);
        }
        return null;
    }

    if (typeof obj !== "object") return null;

    // 1. Direct fields on this object
    for (const field of MRP_FIELD_NAMES) {
        if (isValidNumericMrp(obj[field])) {
            return Number(obj[field]);
        }
    }

    // 2. If array, inspect each element
    if (Array.isArray(obj)) {
        for (const item of obj) {
            const val = extractMrpFromObject(item, depth + 1);
            if (val !== null) return val;
        }
        return null;
    }

    // 3. Inspect common nested containers
    const nestedContainers = [
        obj.variants,
        obj.variant,
        obj.items,
        obj.options,
        obj.details,
        obj.product_details,
        obj.productDetail,
        obj.metadata,
        obj.meta,
        obj.custom_fields,
    ];

    for (const container of nestedContainers) {
        if (container) {
            const val = extractMrpFromObject(container, depth + 1);
            if (val !== null) return val;
        }
    }

    // 4. If obj is a dictionary/map of variant objects (e.g. { "default": { mrp: 1500 } })
    const values = Object.values(obj);
    for (const val of values) {
        if (val && typeof val === "object") {
            const result = extractMrpFromObject(val, depth + 1);
            if (result !== null) return result;
        }
    }

    return null;
};

const getVariantsMrp = (v) => extractMrpFromObject(v);

const resolveMrpValue = (...candidates) => {
    for (const val of candidates) {
        if (isValidNumericMrp(val)) {
            return Number(val);
        }
    }
    return null;
};

const extractProductMrp = (prod) => {
    if (!prod) return null;

    // 1. Direct or variant MRP from the product object
    const fromObject = extractMrpFromObject(prod);
    if (fromObject !== null) return fromObject;

    // 2. Check nested containers on product
    const nested =
        prod?.product ||
        prod?.product_details ||
        prod?.productDetail ||
        prod?.details ||
        {};
    const fromNested = extractMrpFromObject(nested);
    if (fromNested !== null) return fromNested;

    // 3. Check localStorage retail_os_products_meta
    try {
        const rawMeta = localStorage.getItem("retail_os_products_meta");
        if (rawMeta) {
            const meta = JSON.parse(rawMeta);
            const prodId = prod?.id ?? prod?.product_id ?? nested?.id;
            const prodSku = prod?.sku ?? prod?.product_sku ?? nested?.sku;
            const idKey = prodId ? `id_${prodId}` : null;
            const skuKey = prodSku ? `sku_${String(prodSku).trim().toUpperCase()}` : null;
            const found = (skuKey && meta[skuKey]) || (idKey && meta[idKey]);
            const fromStorage = extractMrpFromObject(found);
            if (fromStorage !== null) return fromStorage;
        }
    } catch {
        // ignore
    }

    return null;
};

/* =========================================================
   NORMALIZE PRODUCT
========================================================= */

const normalizeProduct = (product) => {
    const nestedProduct =
        product?.product ||
        product?.product_details ||
        product?.productDetail ||
        product?.details ||
        {};

    const id =
        product?.id ??
        product?.product_id ??
        product?.productId ??
        nestedProduct?.id ??
        nestedProduct?.product_id ??
        nestedProduct?.productId;

    const name =
        product?.name ??
        product?.product_name ??
        product?.productName ??
        product?.title ??
        nestedProduct?.name ??
        nestedProduct?.product_name ??
        nestedProduct?.productName ??
        nestedProduct?.title ??
        "";

    const sku =
        product?.sku ??
        product?.SKU ??
        product?.Sku ??
        product?.product_sku ??
        product?.productSku ??
        product?.sku_code ??
        product?.skuCode ??
        product?.code ??
        nestedProduct?.sku ??
        nestedProduct?.SKU ??
        nestedProduct?.Sku ??
        nestedProduct?.product_sku ??
        nestedProduct?.productSku ??
        nestedProduct?.sku_code ??
        nestedProduct?.skuCode ??
        nestedProduct?.code ??
        "";

    return {
        ...product,

        id:
            id !== undefined &&
            id !== null
                ? Number(id)
                : null,

        name: String(name || "").trim(),

        sku: String(sku || "").trim(),

        barcode:
            product?.barcode ??
            product?.bar_code ??
            product?.barCode ??
            nestedProduct?.barcode ??
            nestedProduct?.bar_code ??
            nestedProduct?.barCode ??
            "",

        category:
            (typeof product?.category === "string" && !/^\d+$/.test(product.category.trim()) ? product.category.trim() : null) ||
            product?.category_name ||
            product?.categoryName ||
            (typeof product?.category === "object" ? (product?.category?.name || product?.category?.category_name) : null) ||
            (typeof nestedProduct?.category === "string" && !/^\d+$/.test(nestedProduct.category.trim()) ? nestedProduct.category.trim() : null) ||
            nestedProduct?.category_name ||
            nestedProduct?.categoryName ||
            (typeof nestedProduct?.category === "object" ? (nestedProduct?.category?.name || nestedProduct?.category?.category_name) : null) ||
            "",

        category_id:
            (product?.category_id != null && Number(product.category_id) > 0 ? Number(product.category_id) : null) ??
            (product?.categoryId != null && Number(product.categoryId) > 0 ? Number(product.categoryId) : null) ??
            (nestedProduct?.category_id != null && Number(nestedProduct.category_id) > 0 ? Number(nestedProduct.category_id) : null) ??
            (nestedProduct?.categoryId != null && Number(nestedProduct.categoryId) > 0 ? Number(nestedProduct.categoryId) : null) ??
            (typeof product?.category === "object" && Number(product?.category?.id) > 0 ? Number(product.category.id) : null) ??
            (typeof nestedProduct?.category === "object" && Number(nestedProduct?.category?.id) > 0 ? Number(nestedProduct.category.id) : null) ??
            (typeof product?.category === "number" && product.category > 0 ? product.category : null) ??
            (typeof product?.category === "string" && /^\d+$/.test(product.category.trim()) ? Number(product.category.trim()) : null) ??
            null,

            track_expiry:
    product?.track_expiry === true ||
    nestedProduct?.track_expiry === true,

expiry_date:
    product?.expiry_date ??
    product?.expiryDate ??
    product?.variants?.expiry_date ??
    product?.variants?.expiryDate ??
    nestedProduct?.expiry_date ??
    nestedProduct?.expiryDate ??
    nestedProduct?.variants?.expiry_date ??
    nestedProduct?.variants?.expiryDate ??
    null,

        selling_price:
            product?.selling_price ??
            product?.sellingPrice ??
            product?.price ??
            nestedProduct?.selling_price ??
            nestedProduct?.sellingPrice ??
            nestedProduct?.price ??
            0,

        price:
            product?.selling_price ??
            product?.sellingPrice ??
            product?.price ??
            nestedProduct?.selling_price ??
            nestedProduct?.sellingPrice ??
            nestedProduct?.price ??
            0,

        cost_price:
            product?.cost_price ??
            product?.costPrice ??
            product?.purchase_price ??
            product?.purchasePrice ??
            nestedProduct?.cost_price ??
            nestedProduct?.costPrice ??
            nestedProduct?.purchase_price ??
            nestedProduct?.purchasePrice ??
            0,

        variants: parseVariants(product?.variants ?? nestedProduct?.variants),

        mrp: extractProductMrp(product),

        brand:
            product?.brand ??
            nestedProduct?.brand ??
            "",

        image_url:
            product?.image_url ??
            product?.imageUrl ??
            product?.image ??
            nestedProduct?.image_url ??
            nestedProduct?.imageUrl ??
            nestedProduct?.image ??
            "",

        supplier_id:
            (product?.supplier_id && Number(product.supplier_id) > 0 ? Number(product.supplier_id) : null) ??
            (product?.supplierId && Number(product.supplierId) > 0 ? Number(product.supplierId) : null) ??
            (product?.vendor_id && Number(product.vendor_id) > 0 ? Number(product.vendor_id) : null) ??
            (nestedProduct?.supplier_id && Number(nestedProduct.supplier_id) > 0 ? Number(nestedProduct.supplier_id) : null) ??
            (nestedProduct?.supplierId && Number(nestedProduct.supplierId) > 0 ? Number(nestedProduct.supplierId) : null) ??
            (typeof product?.supplier === "number" && product.supplier > 0 ? product.supplier : null) ??
            (typeof product?.supplier === "object" && Number(product.supplier?.id) > 0 ? Number(product.supplier.id) : null) ??
            (typeof nestedProduct?.supplier === "number" && nestedProduct.supplier > 0 ? nestedProduct.supplier : null) ??
            (typeof nestedProduct?.supplier === "object" && Number(nestedProduct.supplier?.id) > 0 ? Number(nestedProduct.supplier.id) : null) ??
            null,

        supplier_name:
            (typeof product?.supplier === "string" && product.supplier.trim() ? product.supplier.trim() : null) ??
            (typeof nestedProduct?.supplier === "string" && nestedProduct.supplier.trim() ? nestedProduct.supplier.trim() : null) ??
            (typeof product?.supplier_name === "string" && product.supplier_name.trim() ? product.supplier_name.trim() : null) ??
            (typeof product?.supplierName === "string" && product.supplierName.trim() ? product.supplierName.trim() : null) ??
            (typeof product?.supplier?.name === "string" && product.supplier.name.trim() ? product.supplier.name.trim() : null) ??
            (typeof nestedProduct?.supplier_name === "string" && nestedProduct.supplier_name.trim() ? nestedProduct.supplier_name.trim() : null) ??
            (typeof nestedProduct?.supplierName === "string" && nestedProduct.supplierName.trim() ? nestedProduct.supplierName.trim() : null) ??
            (typeof nestedProduct?.supplier?.name === "string" && nestedProduct.supplier.name.trim() ? nestedProduct.supplier.name.trim() : null) ??
            "",
    };
};

// Stock helpers imported from ../../utils/stockStatus

/* =========================================================
   GET SELLING PRICE
========================================================= */

const getItemSellingPrice = (item) => {
    const price =
        item?.price ??
        item?.selling_price ??
        item?.sellingPrice ??
        0;

    const numericPrice = Number(price);

    return Number.isFinite(numericPrice)
        ? numericPrice
        : 0;
};

/* =========================================================
   STOCK STATUS (Standardized via calculateStockStatus)
   Strictly determined by available quantity and minimum stock /
   reorder threshold:
   - Out of Stock: stock <= 0
   - Low Stock: 0 < stock < minStock
   - At Reorder: stock === minStock
   - In Stock: stock > minStock (or minStock is 0)
========================================================= */

const stockStatus = (item) => calculateStockStatus(item);

/* =========================================================
   STOCK UPDATE MODAL
========================================================= */

const StockUpdateModal = ({
    item,
    onClose,
    onSave,
    products,
    stores,
    inventory = [],
}) => {
    const [qty, setQty] = useState("");

    const [action, setAction] = useState(
        item?.action || "add"
    );

    const [reason, setReason] = useState("Purchase");
    const [purchaseOrders, setPurchaseOrders] = useState([]);

    /*
     * Adjustment API requires:
     *
     * adjustment_type:
     * "increase" OR "decrease"
     */
    const [adjustmentType, setAdjustmentType] =
        useState("increase");

    const [notes, setNotes] = useState("");

    const [expiryDate, setExpiryDate] =
    useState("");

    const [modalLoading, setModalLoading] =
        useState(false);
    const savingRef = useRef(false);

    const [modalError, setModalError] =
        useState("");

    const [selectedProduct, setSelectedProduct] =
        useState(0);

    const currentStock = getItemStock(item);

    const [fromStore, setFromStore] =
        useState(0);

    const [toStore, setToStore] =
        useState(0);

    const [productStores, setProductStores] =
        useState([]);

    const [loadingStoreStock, setLoadingStoreStock] =
        useState(false);

    // Compute inventory items for selected product to map store stock
    const productInventoryRecords = useMemo(() => {
        if (!selectedProduct || !Array.isArray(inventory)) return [];
        return inventory.filter(
            (inv) =>
                Number(inv?.product_id ?? inv?.productId ?? inv?.product?.id) === Number(selectedProduct)
        );
    }, [selectedProduct, inventory]);

    // Live multi-store availability when in transfer mode
    useEffect(() => {
        let isMounted = true;
        if (action === "transfer" && selectedProduct > 0) {
            setLoadingStoreStock(true);
            getProductMultiStoreStock(selectedProduct)
                .then((res) => {
                    if (!isMounted) return;
                    const items = Array.isArray(res?.data)
                        ? res.data
                        : Array.isArray(res)
                        ? res
                        : [];
                    setProductStores(items);
                })
                .catch(() => {
                    if (isMounted) setProductStores([]);
                })
                .finally(() => {
                    if (isMounted) setLoadingStoreStock(false);
                });
        } else {
            setProductStores([]);
            setLoadingStoreStock(false);
        }
        return () => {
            isMounted = false;
        };
    }, [action, selectedProduct]);

    const storeStockMap = useMemo(() => {
        const map = new Map();
        // 1. Populate from local inventory array
        productInventoryRecords.forEach((inv) => {
            const sid = Number(
                inv?.store_id ??
                inv?.storeId ??
                inv?.store?.id ??
                inv?.warehouse_id ??
                inv?.warehouseId ??
                inv?.warehouse?.id
            );
            const stock = Number(
                inv?.quantity ??
                inv?.stock ??
                inv?.available_stock ??
                0
            );
            if (Number.isFinite(sid) && sid > 0) {
                map.set(sid, (map.get(sid) || 0) + stock);
            }
        });

        // 2. Include modal item row if applicable
        if (item && Number(item?.product_id ?? item?.productId) === Number(selectedProduct)) {
            const sid = Number(item?.store_id ?? item?.storeId ?? item?.warehouse_id ?? item?.warehouseId);
            const stock = Number(item?.quantity ?? item?.stock ?? item?.available_stock ?? 0);
            if (Number.isFinite(sid) && sid > 0 && !map.has(sid)) {
                map.set(sid, stock);
            }
        }

        // 3. Supplement/override with multi-store API data if available
        if (Array.isArray(productStores) && productStores.length > 0) {
            productStores.forEach((it) => {
                const sid = Number(it?.store_id ?? it?.storeId ?? it?.id);
                const stock = Number(
                    it?.quantity ??
                    it?.stock ??
                    it?.available_stock ??
                    0
                );
                if (Number.isFinite(sid) && sid > 0) {
                    map.set(sid, stock);
                }
            });
        }

        return map;
    }, [productInventoryRecords, productStores, item, selectedProduct]);

    const selectedSourceStock = storeStockMap.get(Number(fromStore)) || 0;

    useEffect(() => {
        if (item?.product_id) {
            setSelectedProduct(
                Number(item.product_id)
            );
        }

        if (item?.store_id) {
            setFromStore(
                Number(item.store_id)
            );
        }

        if (item?.action) {
            setAction(item.action);
            if (item.action === "transfer") {
                setReason("Transfer");
            }
        }
    }, [item]);

    const selectedProductData = products.find(
        (product) =>
            Number(product?.id) === Number(selectedProduct)
    );

    const productCategory = String(
        selectedProductData?.category ||
            selectedProductData?.category_name ||
            ""
    )
        .trim()
        .toLowerCase();

    const FOOD_CATEGORIES = [
        "food",
        "grocery",
        "dairy",
        "snack",
        "beverage",
        "bakery",
        "fruit",
        "vegetable",
        "frozen",
        "meat",
    ];

    const isFoodProduct = FOOD_CATEGORIES.some((category) =>
        productCategory.includes(category)
    );

    const handleSave = async () => {
        if (savingRef.current || modalLoading) return;

        const delta = parseInt(qty, 10) || 0;

        if (delta <= 0) {
            setModalError("Please enter a valid quantity");
            return;
        }

        if (selectedProduct === 0) {
            setModalError("Please select a product");
            return;
        }

        if (action === "remove") {
            if (fromStore === 0) {
                setModalError("Please select a Store");
                return;
            }
            if (selectedSourceStock <= 0) {
                setModalError("Selected store has 0 stock available for this product.");
                return;
            }
            if (Number(qty) > selectedSourceStock) {
                setModalError(`Insufficient stock: only ${selectedSourceStock} available.`);
                return;
            }
        }

        if (action === "transfer") {
            if (fromStore === 0) {
                setModalError("Please select From Store");
                return;
            }

            if (toStore === 0) {
                setModalError("Please select To Store");
                return;
            }

            if (fromStore === toStore) {
                setModalError("From Store and To Store cannot be same");
                return;
            }

            const sourceStock = storeStockMap.get(Number(fromStore));

            if (sourceStock === undefined || !storeStockMap.has(Number(fromStore))) {
                setModalError(
                    "Selected product is unavailable in the source warehouse. Please choose a source warehouse with available stock."
                );
                return;
            }

            if (sourceStock <= 0) {
                setModalError(
                    "Source warehouse has 0 stock available for this product."
                );
                return;
            }

            if (delta > sourceStock) {
                setModalError(
                    `Requested transfer quantity (${delta}) exceeds available stock (${sourceStock}) in source warehouse.`
                );
                return;
            }
        } else if (fromStore === 0) {
            setModalError("Please select Store");
            return;
        }

        if (
            action === "adjustment" &&
            !["increase", "decrease"].includes(adjustmentType)
        ) {
            setModalError("Please select adjustment type");
            return;
        }

        if (action === "add" && isFoodProduct && !expiryDate) {
            setModalError(
                "Expiry date is required for food products."
            );
            return;
        }

        savingRef.current = true;
        setModalLoading(true);
        setModalError("");

        try {
            await onSave(
                item,
                selectedProduct,
                fromStore,
                toStore,
                action,
                delta,
                reason,
                adjustmentType,
                notes,
                expiryDate
            );

            onClose();
        } catch (err) {
            console.error("HANDLE SAVE ERROR =>", err);

            const responseDetail =
                err?.response?.data?.detail ||
                err?.data?.detail;

            const responseMessage =
                err?.response?.data?.message ||
                err?.data?.message;

            let extractedMessage = "";

            if (typeof responseDetail === "string") {
                extractedMessage = responseDetail;
            } else if (responseDetail && typeof responseDetail === "object") {
                if (Array.isArray(responseDetail)) {
                    extractedMessage = responseDetail
                        .map((d) => d?.msg || d?.message || JSON.stringify(d))
                        .join(", ");
                } else if (responseDetail.message) {
                    extractedMessage = responseDetail.message;
                } else if (responseDetail.msg) {
                    extractedMessage = responseDetail.msg;
                }
            }

            if (!extractedMessage && typeof responseMessage === "string") {
                extractedMessage = responseMessage;
            }

            // Distinguish 404: route not found vs source inventory / store record not found
            if (err?.response?.status === 404) {
                if (
                    !extractedMessage ||
                    extractedMessage.toLowerCase() === "not found"
                ) {
                    extractedMessage =
                        "The selected product is unavailable in the source warehouse (source inventory record not found).";
                }
            }

            setModalError(
                extractedMessage ||
                    extractBulkAdjustError(err) ||
                    "Failed to update stock"
            );
        } finally {
            savingRef.current = false;
            setModalLoading(false);
        }
    };

    const enteredQty =
        parseInt(qty, 10) || 0;

    let newStock = currentStock;

    if (action === "add") {
        newStock =
            currentStock + enteredQty;
    } else if (action === "remove") {
        newStock = Math.max(
            0,
            currentStock - enteredQty
        );
    } else if (action === "adjustment") {
        newStock =
            adjustmentType === "increase"
                ? currentStock + enteredQty
                : Math.max(
                      0,
                      currentStock - enteredQty
                  );
    }

    const getModalTitle = () => {
        if (action === "transfer") return "Transfer Stock";
        if (action === "add") {
            return item?.name === "Add Inventory" ? "Add Inventory" : "Stock In";
        }
        if (action === "remove") return "Stock Out";
        if (action === "adjustment") return "Stock Adjustment";
        if (action === "purchase") return "Purchase Stock";
        return item?.name === "Add Inventory" ? "Add Inventory" : "Update Stock";
    };

    const getSubmitButtonLabel = () => {
        if (modalLoading) {
            return action === "transfer" ? "Transferring..." : "Saving...";
        }
        if (action === "transfer") return "Transfer Stock";
        if (action === "add") {
            return item?.name === "Add Inventory" ? "Add Inventory" : "Stock In";
        }
        if (action === "remove") return "Stock Out";
        if (action === "adjustment") return "Save Adjustment";
        if (action === "purchase") return "Confirm Purchase";
        return "Update Stock";
    };

    return (
        <div
            className="ec-modal-overlay"
            onClick={onClose}
        >
            <div
                className="ec-modal"
                onClick={(e) =>
                    e.stopPropagation()
                }
                style={{
                    maxWidth: '540px',
                    width: '100%',
                    maxHeight: '88vh',
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden',
                    padding: '24px 24px 20px',
                    boxSizing: 'border-box',
                }}
            >
                <div
                    className="ec-modal-header"
                    style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        justifyContent: 'space-between',
                        paddingBottom: '14px',
                        marginBottom: 0,
                        borderBottom: '1px solid #f3f4f6',
                        flexShrink: 0,
                    }}
                >
                    <div>
                        <h3
                            className="ec-modal-title"
                            style={{
                                fontSize: '18px',
                                fontWeight: 700,
                                color: '#111827',
                                margin: 0,
                                lineHeight: 1.3,
                            }}
                        >
                            {getModalTitle()}
                        </h3>

                        <div
                            className="ec-modal-subtitle"
                            style={{
                                fontSize: '13px',
                                color: '#6b7280',
                                marginTop: '6px',
                                display: 'flex',
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                gap: '6px',
                            }}
                        >
                            {item?.name === "Add Inventory" && !item?.product_id && !selectedProduct ? (
                                <span>Add new stock item to inventory</span>
                            ) : (
                                <>
                                    <span style={{ fontWeight: 500, color: '#374151' }}>
                                        {selectedProductData?.name ||
                                            item?.name ||
                                            item?.product_name ||
                                            (selectedProduct ? `Product #${selectedProduct}` : `Product #${item?.product_id || item?.id || ''}`)}
                                        {(selectedProductData?.sku || item?.sku) ? ` (${selectedProductData?.sku || item?.sku})` : ""}
                                    </span>
                                </>
                            )}
                        </div>
                    </div>

                    <button
                        className="ec-modal-close"
                        onClick={onClose}
                        disabled={modalLoading}
                        type="button"
                    >
                        ✕
                    </button>
                </div>

                <div
                    className="ec-modal-body"
                    style={{
                        flex: 1,
                        overflowY: 'auto',
                        padding: '16px 0',
                        minHeight: 0,
                    }}
                >
                    {modalError && (
                        <div className="ec-modal-error">
                            {modalError}
                        </div>
                    )}

                    {/* =================================================
                       ACTION
                    ================================================= */}

                    {action !== "transfer" && (
                        <div className="ec-field">
                            <label>
                                Stock Action
                            </label>

                            <select
                                className="ec-input"
                                value={action}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setAction(val);
                                    if (val === "transfer" && (reason === "Purchase" || !reason)) {
                                        setReason("Transfer");
                                    }
                                    setModalError("");
                                }}
                            >
                                {action === "remove" ? (
                                    <option value="remove">
                                        Stock Out
                                    </option>
                                ) : (
                                    <option value="add">
                                        Stock In
                                    </option>
                                )}
                            </select>
                        </div>
                    )}

                    {/* =================================================
                       PRODUCT
                    ================================================= */}

                    <div className="ec-field">
                        <label>
                            Product <span style={{ color: '#ef4444' }}>*</span>
                        </label>

                        <select
                            className="ec-input"
                            value={
                                selectedProduct
                            }
                            onChange={(e) =>
                                setSelectedProduct(
                                    Number(
                                        e.target.value
                                    )
                                )
                            }
                        >
                            <option value={0}>
                                Select Product
                            </option>

                            {(action === "transfer" && item?.product_id
                                ? products.filter((p) => Number(p.id) === Number(item.product_id))
                                : products
                            ).map((product) => (
                                <option
                                    key={product.id}
                                    value={product.id}
                                >
                                    {product.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* =================================================
                       STORE
                    ================================================= */}

                    {(action === "transfer" || stores.length > 1) && (
                        <div className="ec-field">
                            <label>
                                {action ===
                                "transfer"
                                    ? "From Store"
                                    : "Store"} <span style={{ color: '#ef4444' }}>*</span>
                            </label>

                        <select
                            className="ec-input"
                            value={fromStore}
                            onChange={(e) =>
                                setFromStore(
                                    Number(
                                        e.target.value
                                    )
                                )
                            }
                        >
                            <option value={0}>
                                Select Store
                            </option>

                            {stores.map((store) => (
                                <option
                                    key={store.id}
                                    value={store.id}
                                >
                                    {store.name}
                                </option>
                            ))}
                        </select>
                        {action === "transfer" && selectedProduct > 0 && (
                            <div
                                style={{
                                    fontSize: 12,
                                    marginTop: 4,
                                    color: fromStore > 0
                                        ? selectedSourceStock > 0 ? "#059669" : "#dc2626"
                                        : "#6b7280",
                                    fontWeight: 500,
                                }}
                            >
                                {fromStore > 0 ? (
                                    selectedSourceStock > 0 ? (
                                        <>Available stock in source store: <strong>{selectedSourceStock}</strong> units</>
                                    ) : !modalError ? (
                                        <>Selected warehouse has 0 stock available for this product</>
                                    ) : null
                                ) : (
                                    loadingStoreStock
                                        ? <>Checking stock availability across stores...</>
                                        : <>Please select a source store.</>
                                )}
                            </div>
                        )}
                        </div>
                    )}

                    {/* =================================================
                       TO STORE
                    ================================================= */}

                    {action ===
                        "transfer" && (
                        <div className="ec-field">
                            <label>
                                To Store <span style={{ color: '#ef4444' }}>*</span>
                            </label>

                            <select
                                className="ec-input"
                                value={
                                    toStore
                                }
                                onChange={(
                                    e
                                ) =>
                                    setToStore(
                                        Number(
                                            e.target
                                                .value
                                        )
                                    )
                                }
                            >
                                <option value={0}>
                                    Select To Store
                                </option>

                                {stores
                                    .filter(
                                        (
                                            store
                                        ) =>
                                            Number(
                                                store.id
                                            ) !==
                                            Number(
                                                fromStore
                                            )
                                    )
                                    .map(
                                        (
                                            store
                                        ) => (
                                            <option
                                                key={
                                                    store.id
                                                }
                                                value={
                                                    store.id
                                                }
                                            >
                                                {store.name}
                                            </option>
                                        )
                                    )}
                            </select>
                        </div>
                    )}

                    {/* =================================================
                       ADJUSTMENT TYPE
                    ================================================= */}

                    {action ===
                        "adjustment" && (
                        <div className="ec-field">
                            <label>
                                Adjustment Type
                            </label>

                            <select
                                className="ec-input"
                                value={
                                    adjustmentType
                                }
                                onChange={(
                                    e
                                ) =>
                                    setAdjustmentType(
                                        e.target
                                            .value
                                    )
                                }
                            >
                                <option value="increase">
                                    Increase
                                </option>

                                <option value="decrease">
                                    Decrease
                                </option>
                            </select>
                        </div>
                    )}

                    {/* =================================================
                       QUANTITY + REASON
                    ================================================= */}

                    <div className="ec-form-row">
                        <div className="ec-field">
                            <label>
                                Quantity <span style={{ color: '#ef4444' }}>*</span>
                            </label>

                            <input
                                className="ec-input"
                                type="number"
                                min="1"
                                value={qty}
                                onChange={(e) =>
                                    setQty(
                                        e.target
                                            .value
                                    )
                                }
                                placeholder="Enter quantity"
                            />
                        </div>

                        {action !== "transfer" && (
                            <div className="ec-field">
                                <label>
                                    Reason
                                </label>

                                <select
                                    className="ec-input"
                                    value={reason}
                                    onChange={(e) =>
                                        setReason(
                                            e.target
                                                .value
                                        )
                                    }
                                >
                                    {[
                                        "Purchase",
                                        "Return",
                                        "Adjustment",
                                        "Damaged",
                                        "Expired",
                                        "Transfer",
                                        "Stock Correction",
                                    ].map(
                                        (r) => (
                                            <option
                                                key={
                                                    r
                                                }
                                            >
                                                {r}
                                            </option>
                                        )
                                    )}
                                </select>
                            </div>
                        )}
                    </div>
                    {/* =================================================
   EXPIRY DATE
================================================= */}
{action === "add" && (
    <div className="ec-field">
        <label>
            Expiry Date
            {isFoodProduct && (
                <span style={{ color: "#dc2626" }}>
                    {" "}*
                </span>
            )}
        </label>

        <input
            className="ec-input"
            type="date"
            value={expiryDate}
            min={new Date().toISOString().split("T")[0]}
            required={isFoodProduct}
            onChange={(e) => {
                setExpiryDate(e.target.value);
                setModalError("");
            }}
        />

        {isFoodProduct && (
            <small
                style={{
                    color: "#6b7280",
                    marginTop: "4px",
                    display: "block",
                }}
            >
                Expiry date is mandatory for food products.
            </small>
        )}
    </div>
)}



                    {/* =================================================
                       NOTES
                    ================================================= */}

                    <div className="ec-field">
                        <label>
                            Notes (Optional)
                        </label>

                        <input
                            className="ec-input"
                            value={notes}
                            onChange={(e) =>
                                setNotes(
                                    e.target
                                        .value
                                )
                            }
                            placeholder="Additional notes..."
                        />
                    </div>

                </div>

                {/* =================================================
                   ACTION BUTTONS (Pinned Footer)
                ================================================= */}

                <div
                    className="ec-modal-actions"
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'flex-end',
                        gap: '12px',
                        paddingTop: '16px',
                        borderTop: '1px solid #f3f4f6',
                        flexShrink: 0,
                        background: '#fff',
                    }}
                >
                    <button
                        className="adm-btn-secondary ec-cancel-btn"
                        onClick={onClose}
                        disabled={
                            modalLoading
                        }
                        type="button"
                    >
                        Cancel
                    </button>

                    <button
                        className="adm-btn-primary ec-save-btn"
                        onClick={handleSave}
                        disabled={
                            modalLoading
                        }
                        type="button"
                    >
                        {getSubmitButtonLabel()}
                    </button>
                </div>
            </div>
        </div>
    );
};

/* =========================================================
   PRODUCT STORE-WISE STOCK VIEW MODAL
   GET /api/v1/inventory/product/{product_id}/stores
========================================================= */

const ProductStoreStockModal = ({ item, onClose }) => {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [result, setResult] = useState(null);

    const productId = Number(item?.product_id ?? item?.productId ?? item?.id);
    const productName =
        item?.name ||
        item?.product_name ||
        item?.productName ||
        result?.product_name ||
        `Product #${productId}`;
    const productSku =
        item?.sku ||
        item?.product_sku ||
        item?.productSku ||
        result?.product_sku ||
        "";

    const fetchStoreStock = useCallback(async () => {
        if (!productId || productId <= 0) {
            setError("Invalid Product ID for store-wise stock lookup.");
            setLoading(false);
            return;
        }

        try {
            setLoading(true);
            setError("");
            const res = await getProductMultiStoreStock(productId);
            if (!res) {
                setError("No response received from server.");
            } else if (res?.detail || (res?.message && res.success === false)) {
                setError(
                    res?.detail ||
                        res?.message ||
                        "Failed to retrieve store stock details."
                );
            } else {
                setResult(res);
            }
        } catch (err) {
            console.error("ProductStoreStockModal error =>", err);
            const msg =
                err?.response?.data?.detail ||
                err?.response?.data?.message ||
                err?.message ||
                "Failed to load store-wise inventory data.";
            setError(msg);
        } finally {
            setLoading(false);
        }
    }, [productId]);

    useEffect(() => {
        fetchStoreStock();
    }, [fetchStoreStock]);

    const storeItems = Array.isArray(result?.data)
        ? result.data
        : Array.isArray(result?.stores)
        ? result.stores
        : Array.isArray(result)
        ? result
        : [];

    const totalStock =
        result?.total_stock ??
        storeItems.reduce(
            (acc, s) => acc + (Number(s?.quantity ?? s?.stock ?? 0) || 0),
            0
        );
    const storesCount = result?.stores_count ?? storeItems.length;
    const storesWithStock = storeItems.filter(
        (s) => Number(s?.quantity ?? s?.stock ?? 0) > 0
    ).length;

    return (
        <div className="ec-modal-overlay" onClick={onClose}>
            <div
                className="ec-modal"
                onClick={(e) => e.stopPropagation()}
                style={{
                    maxWidth: "720px",
                    width: "100%",
                    maxHeight: "88vh",
                    display: "flex",
                    flexDirection: "column",
                    overflow: "hidden",
                    padding: "24px 24px 20px",
                    boxSizing: "border-box",
                }}
            >
                {/* Header */}
                <div
                    className="ec-modal-header"
                    style={{
                        display: "flex",
                        alignItems: "flex-start",
                        justifyContent: "space-between",
                        paddingBottom: "14px",
                        marginBottom: 0,
                        borderBottom: "1px solid #f3f4f6",
                        flexShrink: 0,
                    }}
                >
                    <div>
                        <div
                            style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "8px",
                            }}
                        >
                            <span style={{ fontSize: "18px" }}>🏬</span>
                            <h3
                                className="ec-modal-title"
                                style={{
                                    fontSize: "18px",
                                    fontWeight: 700,
                                    color: "#111827",
                                    margin: 0,
                                    lineHeight: 1.3,
                                }}
                            >
                                Store-wise Stock Availability
                            </h3>
                        </div>

                        <div
                            className="ec-modal-subtitle"
                            style={{
                                fontSize: "13px",
                                color: "#6b7280",
                                marginTop: "6px",
                                display: "flex",
                                alignItems: "center",
                                flexWrap: "wrap",
                                gap: "6px",
                            }}
                        >
                            <strong
                                style={{
                                    fontWeight: 600,
                                    color: "#374151",
                                }}
                            >
                                {productName}
                            </strong>
                        </div>
                    </div>

                    <button
                        className="ec-modal-close"
                        onClick={onClose}
                        type="button"
                        aria-label="Close modal"
                    >
                        ✕
                    </button>
                </div>

                {/* Body */}
                <div
                    className="ec-modal-body"
                    style={{
                        flex: 1,
                        overflowY: "auto",
                        padding: "16px 0",
                        minHeight: 0,
                    }}
                >
                    {/* Summary Cards */}
                    {!loading && !error && storeItems.length > 0 && (
                        <div
                            style={{
                                display: "grid",
                                gridTemplateColumns: "repeat(3, 1fr)",
                                gap: "12px",
                                marginBottom: "16px",
                            }}
                        >
                            <div
                                style={{
                                    background: "#f8fafc",
                                    border: "1px solid #e2e8f0",
                                    borderRadius: "10px",
                                    padding: "12px 14px",
                                }}
                            >
                                <div
                                    style={{
                                        fontSize: "11px",
                                        fontWeight: 600,
                                        color: "#64748b",
                                        textTransform: "uppercase",
                                        letterSpacing: "0.04em",
                                    }}
                                >
                                    Total Stock
                                </div>
                                <div
                                    style={{
                                        fontSize: "18px",
                                        fontWeight: 700,
                                        color: "#0f172a",
                                        marginTop: "4px",
                                    }}
                                >
                                    {totalStock}{" "}
                                    <span
                                        style={{
                                            fontSize: "12px",
                                            fontWeight: 500,
                                            color: "#64748b",
                                        }}
                                    >
                                        {item?.unit || "Pcs"}
                                    </span>
                                </div>
                            </div>

                            <div
                                style={{
                                    background: "#f8fafc",
                                    border: "1px solid #e2e8f0",
                                    borderRadius: "10px",
                                    padding: "12px 14px",
                                }}
                            >
                                <div
                                    style={{
                                        fontSize: "11px",
                                        fontWeight: 600,
                                        color: "#64748b",
                                        textTransform: "uppercase",
                                        letterSpacing: "0.04em",
                                    }}
                                >
                                    Total Stores
                                </div>
                                <div
                                    style={{
                                        fontSize: "18px",
                                        fontWeight: 700,
                                        color: "#0f172a",
                                        marginTop: "4px",
                                    }}
                                >
                                    {storesCount}
                                </div>
                            </div>

                            <div
                                style={{
                                    background: "#f8fafc",
                                    border: "1px solid #e2e8f0",
                                    borderRadius: "10px",
                                    padding: "12px 14px",
                                }}
                            >
                                <div
                                    style={{
                                        fontSize: "11px",
                                        fontWeight: 600,
                                        color: "#64748b",
                                        textTransform: "uppercase",
                                        letterSpacing: "0.04em",
                                    }}
                                >
                                    Stores With Stock
                                </div>
                                <div
                                    style={{
                                        fontSize: "18px",
                                        fontWeight: 700,
                                        color: "#059669",
                                        marginTop: "4px",
                                    }}
                                >
                                    {storesWithStock}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Loading State */}
                    {loading && (
                        <div
                            style={{
                                textAlign: "center",
                                padding: "40px 20px",
                                color: "#6b7280",
                            }}
                        >
                            <div
                                style={{
                                    display: "inline-block",
                                    width: "32px",
                                    height: "32px",
                                    border: "3px solid #e5e7eb",
                                    borderTopColor: "#6366f1",
                                    borderRadius: "50%",
                                    animation: "spin 0.8s linear infinite",
                                    marginBottom: "12px",
                                }}
                            />
                            <div
                                style={{
                                    fontSize: "14px",
                                    fontWeight: 500,
                                    color: "#374151",
                                }}
                            >
                                Loading store-wise inventory data...
                            </div>
                            <div
                                style={{
                                    fontSize: "12px",
                                    color: "#9ca3af",
                                    marginTop: "4px",
                                }}
                            >
                                Calling GET /api/v1/inventory/product/
                                {productId}/stores
                            </div>
                        </div>
                    )}

                    {/* Error State */}
                    {!loading && error && (
                        <div
                            style={{
                                background: "#fef2f2",
                                border: "1px solid #fecaca",
                                borderRadius: "10px",
                                padding: "16px",
                                color: "#991b1b",
                                marginBottom: "16px",
                            }}
                        >
                            <div
                                style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "8px",
                                    fontWeight: 600,
                                }}
                            >
                                <span>⚠️</span>
                                <span>Error Loading Store Stock</span>
                            </div>
                            <div style={{ fontSize: "13px", marginTop: "6px" }}>
                                {error}
                            </div>
                            <button
                                type="button"
                                onClick={fetchStoreStock}
                                style={{
                                    marginTop: "12px",
                                    background: "#ef4444",
                                    color: "#fff",
                                    border: "none",
                                    borderRadius: "6px",
                                    padding: "6px 14px",
                                    fontSize: "12px",
                                    fontWeight: 600,
                                    cursor: "pointer",
                                }}
                            >
                                Retry
                            </button>
                        </div>
                    )}

                    {/* Empty State */}
                    {!loading && !error && storeItems.length === 0 && (
                        <div
                            style={{
                                textAlign: "center",
                                padding: "40px 20px",
                                background: "#f9fafb",
                                borderRadius: "10px",
                                border: "1px dashed #e5e7eb",
                                color: "#6b7280",
                            }}
                        >
                            <div
                                style={{
                                    fontSize: "32px",
                                    marginBottom: "8px",
                                }}
                            >
                                📦
                            </div>
                            <div
                                style={{
                                    fontSize: "14px",
                                    fontWeight: 600,
                                    color: "#374151",
                                }}
                            >
                                No store records found
                            </div>
                            <div
                                style={{
                                    fontSize: "12px",
                                    color: "#9ca3af",
                                    marginTop: "4px",
                                }}
                            >
                                This product is currently not allocated to any
                                stores.
                            </div>
                        </div>
                    )}

                    {/* Stores Table */}
                    {!loading && !error && storeItems.length > 0 && (
                        <div
                            style={{
                                border: "1px solid #e5e7eb",
                                borderRadius: "10px",
                                overflow: "hidden",
                            }}
                        >
                            <table
                                style={{
                                    width: "100%",
                                    borderCollapse: "collapse",
                                    fontSize: "13px",
                                    textAlign: "left",
                                }}
                            >
                                <thead>
                                    <tr
                                        style={{
                                            background: "#f8fafc",
                                            borderBottom:
                                                "1px solid #e5e7eb",
                                        }}
                                    >
                                        <th
                                            style={{
                                                padding: "10px 14px",
                                                fontWeight: 600,
                                                color: "#475569",
                                            }}
                                        >
                                            Store Name & Code
                                        </th>
                                        <th
                                            style={{
                                                padding: "10px 14px",
                                                fontWeight: 600,
                                                color: "#475569",
                                                textAlign: "right",
                                            }}
                                        >
                                            Available Stock
                                        </th>
                                        <th
                                            style={{
                                                padding: "10px 14px",
                                                fontWeight: 600,
                                                color: "#475569",
                                                textAlign: "center",
                                            }}
                                        >
                                            Reorder / Min
                                        </th>
                                        <th
                                            style={{
                                                padding: "10px 14px",
                                                fontWeight: 600,
                                                color: "#475569",
                                                textAlign: "center",
                                            }}
                                        >
                                            Status
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {storeItems.map((st, idx) => {
                                        const qty = Number(
                                            st?.quantity ?? st?.stock ?? 0
                                        );
                                        const isLow = Boolean(st?.is_low_stock);
                                        const isOutOfStock = qty <= 0;
                                        const minStock = Number(
                                            st?.min_stock_level ?? 0
                                        );
                                        const reorder = Number(
                                            st?.reorder_point ?? 0
                                        );

                                        return (
                                            <tr
                                                key={st?.store_id ?? idx}
                                                style={{
                                                    borderBottom:
                                                        idx ===
                                                        storeItems.length - 1
                                                            ? "none"
                                                            : "1px solid #f1f5f9",
                                                    background:
                                                        idx % 2 === 0
                                                            ? "#ffffff"
                                                            : "#fafafa",
                                                }}
                                            >
                                                <td
                                                    style={{
                                                        padding: "10px 14px",
                                                    }}
                                                >
                                                    <div
                                                        style={{
                                                            fontWeight: 600,
                                                            color: "#1e293b",
                                                        }}
                                                    >
                                                        {st?.store_name ||
                                                            `Store #${st?.store_id}`}
                                                    </div>
                                                    <div
                                                        style={{
                                                            fontSize: "11px",
                                                            color: "#64748b",
                                                            marginTop: "2px",
                                                        }}
                                                    >
                                                        {st?.store_code
                                                            ? `Code: ${st.store_code}`
                                                            : `Store ID: #${st?.store_id}`}
                                                    </div>
                                                </td>
                                                <td
                                                    style={{
                                                        padding: "10px 14px",
                                                        textAlign: "right",
                                                    }}
                                                >
                                                    <span
                                                        style={{
                                                            fontWeight: 700,
                                                            color: isOutOfStock
                                                                ? "#94a3b8"
                                                                : isLow
                                                                ? "#d97706"
                                                                : "#059669",
                                                        }}
                                                    >
                                                        {qty}
                                                    </span>{" "}
                                                    <span
                                                        style={{
                                                            fontSize: "11px",
                                                            color: "#64748b",
                                                        }}
                                                    >
                                                        {item?.unit || "Pcs"}
                                                    </span>
                                                </td>
                                                <td
                                                    style={{
                                                        padding: "10px 14px",
                                                        textAlign: "center",
                                                        color: "#64748b",
                                                        fontSize: "12px",
                                                    }}
                                                >
                                                    {reorder > 0 || minStock > 0 ? (
                                                        <span>
                                                            {minStock} / {reorder}
                                                        </span>
                                                    ) : (
                                                        <span>—</span>
                                                    )}
                                                </td>
                                                <td
                                                    style={{
                                                        padding: "10px 14px",
                                                        textAlign: "center",
                                                    }}
                                                >
                                                    {isOutOfStock ? (
                                                        <span
                                                            style={{
                                                                background:
                                                                    "#f1f5f9",
                                                                color: "#64748b",
                                                                padding:
                                                                    "3px 8px",
                                                                borderRadius:
                                                                    "12px",
                                                                fontSize: "11px",
                                                                fontWeight: 600,
                                                            }}
                                                        >
                                                            Out of Stock
                                                        </span>
                                                    ) : isLow ? (
                                                        <span
                                                            style={{
                                                                background:
                                                                    "#fef3c7",
                                                                color: "#b45309",
                                                                padding:
                                                                    "3px 8px",
                                                                borderRadius:
                                                                    "12px",
                                                                fontSize: "11px",
                                                                fontWeight: 600,
                                                            }}
                                                        >
                                                            Low Stock
                                                        </span>
                                                    ) : (
                                                        <span
                                                            style={{
                                                                background:
                                                                    "#dcfce7",
                                                                color: "#15803d",
                                                                padding:
                                                                    "3px 8px",
                                                                borderRadius:
                                                                    "12px",
                                                                fontSize: "11px",
                                                                fontWeight: 600,
                                                            }}
                                                        >
                                                            In Stock
                                                        </span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div
                    className="ec-modal-actions"
                    style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "flex-end",
                        gap: "12px",
                        paddingTop: "16px",
                        borderTop: "1px solid #f3f4f6",
                        flexShrink: 0,
                        background: "#fff",
                    }}
                >
                    <button
                        className="adm-btn-secondary"
                        onClick={onClose}
                        type="button"
                        style={{
                            padding: "8px 20px",
                            borderRadius: "8px",
                            fontWeight: 500,
                            fontSize: "13px",
                            cursor: "pointer",
                        }}
                    >
                        Close
                    </button>
                </div>
            </div>
        </div>
    );
};

/* =========================================================
   BULK INVENTORY ADJUSTMENT MODAL
========================================================= */

const generateAuditReference = () => {
    const year = new Date().getFullYear();
    const suffix = String(Math.floor(100 + Math.random() * 900));
    return `STOCK-AUDIT-${year}-${suffix}`;
};

const extractBulkAdjustError = (err) => {
    const status = err?.response?.status;
    const data = err?.response?.data ?? err?.data ?? {};
    const detail = data?.detail;
    const message = data?.message;

    if (typeof detail === "string" && detail.trim()) {
        return detail;
    }

    if (Array.isArray(detail) && detail.length > 0) {
        const formatted = detail
            .map((entry) => {
                if (typeof entry === "string") return entry;
                const loc = Array.isArray(entry?.loc)
                    ? entry.loc.filter((part) => part !== "body").join(".")
                    : "";
                const msg = entry?.msg || entry?.message || JSON.stringify(entry);
                return loc ? `${loc}: ${msg}` : msg;
            })
            .filter(Boolean)
            .join(" | ");
        if (formatted) return formatted;
    }

    if (detail && typeof detail === "object") {
        if (detail.message) return detail.message;
        if (detail.msg) return detail.msg;
    }

    if (data?.errors && typeof data.errors === "object") {
        const errList = Object.entries(data.errors)
            .map(([field, val]) => `${field}: ${Array.isArray(val) ? val.join(", ") : val}`)
            .join(" | ");
        if (errList) return errList;
    }

    if (typeof message === "string" && message.trim()) {
        return message;
    }

    if (status === 422) {
        return "Validation error (422): Please check store, counted quantities, reasons, and audit reference.";
    }

    if (status === 401) {
        return "Authentication error (401): Please sign in again.";
    }

    if (status === 403) {
        return "Permission denied (403): You do not have access to adjust inventory.";
    }

    return err?.message || "Failed to perform bulk inventory adjustment.";
};

const extractNearExpiryError = (err) => {
    const status = err?.response?.status;
    const data = err?.response?.data ?? err?.data ?? {};
    const detail = data?.detail;
    const message = data?.message;

    if (typeof detail === "string" && detail.trim()) return detail;
    if (Array.isArray(detail) && detail.length > 0) {
        const formatted = detail
            .map((entry) => {
                if (typeof entry === "string") return entry;
                const loc = Array.isArray(entry?.loc) ? entry.loc.filter((p) => p !== "body").join(".") : "";
                const msg = entry?.msg || entry?.message || JSON.stringify(entry);
                return loc ? `${loc}: ${msg}` : msg;
            })
            .filter(Boolean)
            .join(" | ");
        if (formatted) return formatted;
    }
    if (detail && typeof detail === "object") {
        if (detail.message) return detail.message;
        if (detail.msg) return detail.msg;
    }
    if (typeof message === "string" && message.trim()) return message;

    if (status === 401) return "Authentication error (401): Please sign in again.";
    if (status === 403) return "Permission denied (403): You do not have permission to view near-expiry inventory.";
    if (status === 404) return "Near-expiry endpoint not found (404).";
    if (status === 422) return "Validation error (422): Invalid near-expiry filter parameters.";
    if (status >= 500) return "Server error while loading near-expiry inventory. Please try again.";
    return err?.message || "Failed to load near-expiry inventory.";
};

const BulkAdjustModal = ({
    stores = [],
    products = [],
    inventory = [],
    onClose,
    onSuccess,
}) => {
    const activeStores = useMemo(() => {
        const filtered = (stores || []).filter(isStoreActive);
        return filtered.length > 0 ? filtered : (stores || []);
    }, [stores]);

    const [storeId, setStoreId] = useState(() =>
        activeStores.length === 1 ? String(activeStores[0].id) : ""
    );
    const [auditReference, setAuditReference] = useState(() => generateAuditReference());
    const [rows, setRows] = useState([
        { product_id: "", counted_quantity: "", reason: "Physical stock verification" },
    ]);
    const [submitting, setSubmitting] = useState(false);
    const submittingRef = useRef(false);
    const [modalError, setModalError] = useState("");
    const [result, setResult] = useState(null);

    const storeStockByProduct = useMemo(() => {
        const map = new Map();
        if (!storeId) return map;
        (inventory || []).forEach((inv) => {
            const invStoreId = Number(inv?.store_id ?? inv?.storeId);
            const invProdId = Number(inv?.product_id ?? inv?.productId ?? inv?.product?.id);
            if (invStoreId === Number(storeId) && invProdId > 0) {
                map.set(invProdId, getItemStock(inv));
            }
        });
        return map;
    }, [inventory, storeId]);

    const selectedProductIds = useMemo(
        () => new Set(rows.map((r) => String(r.product_id)).filter(Boolean)),
        [rows]
    );

    const handleRowChange = (index, field, value) => {
        setRows((prev) =>
            prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
        );
    };

    const handleAddRow = () => {
        setRows((prev) => [
            ...prev,
            { product_id: "", counted_quantity: "", reason: "Physical stock verification" },
        ]);
    };

    const handleRemoveRow = (index) => {
        setRows((prev) => (prev.length > 1 ? prev.filter((_, idx) => idx !== index) : prev));
    };

    const handleReset = () => {
        setResult(null);
        setModalError("");
        setAuditReference(generateAuditReference());
        setRows([
            { product_id: "", counted_quantity: "", reason: "Physical stock verification" },
        ]);
    };

    const handleSubmit = async (e) => {
        if (e?.preventDefault) e.preventDefault();
        if (submittingRef.current || submitting) return;
        setModalError("");

        const parsedStoreId = Number(storeId);
        if (!parsedStoreId || parsedStoreId <= 0) {
            setModalError("Please select a store.");
            return;
        }

        const trimmedAuditRef = String(auditReference || "").trim();
        if (!trimmedAuditRef) {
            setModalError("Please enter an audit reference.");
            return;
        }

        if (!rows.length) {
            setModalError("Please add at least one product to adjust.");
            return;
        }

        const seenProducts = new Set();
        const itemsPayload = [];

        for (let i = 0; i < rows.length; i += 1) {
            const row = rows[i];
            const pid = Number(row.product_id);
            if (!pid || pid <= 0) {
                setModalError(`Row ${i + 1}: Please select a product.`);
                return;
            }
            if (seenProducts.has(pid)) {
                setModalError(`Row ${i + 1}: Duplicate product selected. Each product can appear only once.`);
                return;
            }
            seenProducts.add(pid);

            if (row.counted_quantity === "" || row.counted_quantity === null || row.counted_quantity === undefined) {
                setModalError(`Row ${i + 1}: Please enter counted quantity.`);
                return;
            }
            const countedQty = Number(row.counted_quantity);
            if (!Number.isFinite(countedQty) || countedQty < 0) {
                setModalError(`Row ${i + 1}: Counted quantity must be 0 or greater.`);
                return;
            }

            const trimmedReason = String(row.reason || "").trim();
            if (!trimmedReason) {
                setModalError(`Row ${i + 1}: Please provide a reason for adjustment.`);
                return;
            }

            itemsPayload.push({
                product_id: pid,
                counted_quantity: countedQty,
                reason: trimmedReason,
            });
        }

        const payload = {
            store_id: parsedStoreId,
            items: itemsPayload,
            audit_reference: trimmedAuditRef,
        };

        try {
            submittingRef.current = true;
            setSubmitting(true);
            const response = await bulkAdjustInventory(payload);
            const resolved =
                response?.data && typeof response.data === "object" && !Array.isArray(response.data)
                    ? response.data
                    : response;
            setResult({
                raw: response,
                data: resolved || {},
            });
            if (onSuccess) {
                await onSuccess();
            }
        } catch (err) {
            console.error("BULK ADJUST ERROR =>", err);
            setModalError(extractBulkAdjustError(err));
        } finally {
            submittingRef.current = false;
            setSubmitting(false);
        }
    };

    const selectedStoreObj = activeStores.find((s) => String(s.id) === String(storeId));
    const selectedStoreName =
        selectedStoreObj?.name || selectedStoreObj?.store_name || (storeId ? `Store #${storeId}` : "—");

    const resData = result?.data || {};
    const resMessage =
        resData?.message ||
        result?.raw?.message ||
        "Bulk inventory adjustment completed successfully.";
    const resStoreName = resData?.store_name || resData?.storeName || selectedStoreName;
    const totalProcessed =
        resData?.total_items_processed ??
        resData?.total_items ??
        resData?.processed_count ??
        rows.length;
    const adjustedCount =
        resData?.adjusted_items_count ?? resData?.adjusted_count ?? resData?.adjusted_items ?? 0;
    const unchangedCount =
        resData?.unchanged_items_count ?? resData?.unchanged_count ?? resData?.unchanged_items ?? 0;
    const netChange = resData?.net_quantity_change ?? resData?.net_change ?? 0;
    const adjustmentDetails = Array.isArray(resData?.adjustments)
        ? resData.adjustments
        : Array.isArray(resData?.items)
          ? resData.items
          : Array.isArray(resData?.details)
            ? resData.details
            : Array.isArray(resData?.results)
              ? resData.results
              : [];

    const productNameMap = useMemo(() => {
        const map = new Map();
        (products || []).forEach((p) => {
            const id = Number(p?.id ?? p?.product_id);
            if (id > 0) map.set(id, p?.name || p?.product_name || `Product #${id}`);
        });
        return map;
    }, [products]);

    return (
        <div className="bulk-adj-overlay" onClick={onClose}>
            <div
                className="bulk-adj-modal"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="bulk-adj-header">
                    <div>
                        <h3 className="bulk-adj-title">
                            Bulk Inventory Adjustment
                        </h3>
                        <p className="bulk-adj-subtitle">
                            Reconcile physical stock counts for one or multiple products in a store
                        </p>
                    </div>
                    <button
                        type="button"
                        className="bulk-adj-close-btn"
                        onClick={onClose}
                        aria-label="Close modal"
                    >
                        <BsXCircle size={18} />
                    </button>
                </div>

                <div className="bulk-adj-body">
                    {modalError && (
                        <div
                            className="inv-message error"
                            style={{ marginBottom: "16px", fontSize: "13px" }}
                        >
                            {modalError}
                        </div>
                    )}

                    {result ? (
                        <div>
                            <div
                                style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "10px",
                                    background: "#ecfdf5",
                                    border: "1px solid #a7f3d0",
                                    color: "#065f46",
                                    padding: "12px 14px",
                                    borderRadius: "10px",
                                    marginBottom: "16px",
                                    fontSize: "13.5px",
                                    fontWeight: 600,
                                }}
                            >
                                <BsCheckCircle size={18} />
                                <span>{resMessage}</span>
                            </div>

                            <div
                                style={{
                                    display: "grid",
                                    gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
                                    gap: "10px",
                                    marginBottom: "18px",
                                }}
                            >
                                <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "12px" }}>
                                    <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600, textTransform: "uppercase" }}>Store</div>
                                    <div style={{ fontSize: "14px", fontWeight: 700, color: "#0f172a", marginTop: "4px" }}>{resStoreName}</div>
                                </div>
                                <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "12px" }}>
                                    <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600, textTransform: "uppercase" }}>Total Processed</div>
                                    <div style={{ fontSize: "16px", fontWeight: 700, color: "#0f172a", marginTop: "4px" }}>{totalProcessed}</div>
                                </div>
                                <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "12px" }}>
                                    <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600, textTransform: "uppercase" }}>Adjusted Items</div>
                                    <div style={{ fontSize: "16px", fontWeight: 700, color: "#2563eb", marginTop: "4px" }}>{adjustedCount}</div>
                                </div>
                                <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "12px" }}>
                                    <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600, textTransform: "uppercase" }}>Unchanged Items</div>
                                    <div style={{ fontSize: "16px", fontWeight: 700, color: "#475569", marginTop: "4px" }}>{unchangedCount}</div>
                                </div>
                                <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "12px" }}>
                                    <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600, textTransform: "uppercase" }}>Net Qty Change</div>
                                    <div
                                        style={{
                                            fontSize: "16px",
                                            fontWeight: 700,
                                            color: Number(netChange) > 0 ? "#059669" : Number(netChange) < 0 ? "#dc2626" : "#475569",
                                            marginTop: "4px",
                                        }}
                                    >
                                        {Number(netChange) > 0 ? `+${netChange}` : netChange}
                                    </div>
                                </div>
                                {result?.audit_reference && (
                                    <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "12px" }}>
                                        <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600, textTransform: "uppercase" }}>Audit Reference</div>
                                        <div style={{ fontSize: "14px", fontWeight: 700, color: "#0f172a", marginTop: "4px" }}>{result.audit_reference}</div>
                                    </div>
                                )}
                            </div>

                            {adjustmentDetails.length > 0 && (
                                <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "10px", overflowX: "auto" }}>
                                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                                        <thead>
                                            <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0", textAlign: "left" }}>
                                                <th style={{ padding: "10px 12px", fontWeight: 600, color: "#475569" }}>Product</th>
                                                <th style={{ padding: "10px 12px", fontWeight: 600, color: "#475569" }}>SKU</th>
                                                <th style={{ padding: "10px 12px", fontWeight: 600, color: "#475569" }}>Previous</th>
                                                <th style={{ padding: "10px 12px", fontWeight: 600, color: "#475569" }}>Counted</th>
                                                <th style={{ padding: "10px 12px", fontWeight: 600, color: "#475569" }}>Difference</th>
                                                <th style={{ padding: "10px 12px", fontWeight: 600, color: "#475569" }}>Movement Type</th>
                                                <th style={{ padding: "10px 12px", fontWeight: 600, color: "#475569" }}>Movement Ref</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {adjustmentDetails.map((adj, idx) => {
                                                const pid = Number(adj?.product_id ?? adj?.productId);
                                                const prodName =
                                                    adj?.product_name ||
                                                    adj?.productName ||
                                                    productNameMap.get(pid) ||
                                                    (pid ? `Product #${pid}` : "—");
                                                const prevStock =
                                                    adj?.previous_stock ??
                                                    adj?.previous_quantity ??
                                                    adj?.old_quantity ??
                                                    "—";
                                                const counted =
                                                    adj?.counted_stock ??
                                                    adj?.counted_quantity ??
                                                    adj?.new_quantity ??
                                                    "—";
                                                const diff =
                                                    adj?.difference ??
                                                    adj?.quantity_difference ??
                                                    adj?.change ??
                                                    0;
                                                const movType = adj?.movement_type ?? adj?.type ?? "—";
                                                const movRef =
                                                    adj?.movement_reference ??
                                                    adj?.reference ??
                                                    adj?.movement_id ??
                                                    "—";

                                                return (
                                                    <tr key={pid || idx} style={{ borderBottom: "1px solid #f1f5f9" }}>
                                                        <td style={{ padding: "10px 12px", fontWeight: 600, color: "#0f172a" }}>{prodName}</td>
                                                        <td style={{ padding: "10px 12px", color: "#475569", fontFamily: "monospace", fontSize: "12px" }}>{adj?.product_sku || adj?.sku || "—"}</td>
                                                        <td style={{ padding: "10px 12px", color: "#475569" }}>{prevStock}</td>
                                                        <td style={{ padding: "10px 12px", color: "#0f172a", fontWeight: 600 }}>{counted}</td>
                                                        <td
                                                            style={{
                                                                padding: "10px 12px",
                                                                fontWeight: 600,
                                                                color: Number(diff) > 0 ? "#059669" : Number(diff) < 0 ? "#dc2626" : "#64748b",
                                                            }}
                                                        >
                                                            {Number(diff) > 0 ? `+${diff}` : diff}
                                                        </td>
                                                        <td style={{ padding: "10px 12px", color: "#334155" }}>{movType}</td>
                                                        <td style={{ padding: "10px 12px", color: "#475569", fontFamily: "monospace", fontSize: "12px" }}>{movRef}</td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    ) : (
                        <form id="bulk-adjust-form" onSubmit={handleSubmit} noValidate>
                            <div className="bulk-adj-top-grid">
                                <div>
                                    <label className="bulk-adj-field-label">
                                        Store <span className="bulk-adj-req">*</span>
                                    </label>
                                    <select
                                        className="bulk-adj-control"
                                        value={storeId}
                                        onChange={(e) => setStoreId(e.target.value)}
                                        disabled={submitting}
                                        required
                                    >
                                        <option value="">-- Select Store --</option>
                                        {activeStores.map((st) => (
                                            <option key={st.id} value={String(st.id)}>
                                                {st.name || st.store_name || `Store #${st.id}`}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="bulk-adj-field-label">
                                        Audit Reference <span className="bulk-adj-req">*</span>
                                    </label>
                                    <input
                                        type="text"
                                        className="bulk-adj-control"
                                        value={auditReference}
                                        onChange={(e) => setAuditReference(e.target.value)}
                                        placeholder="STOCK-AUDIT-2026-001"
                                        disabled={submitting}
                                        required
                                    />
                                </div>
                            </div>

                            <div className="bulk-adj-section-bar">
                                <span className="bulk-adj-section-title">
                                    Products to Adjust
                                </span>
                                <button
                                    type="button"
                                    className="bulk-adj-add-btn"
                                    onClick={handleAddRow}
                                    disabled={submitting}
                                >
                                    <BsPlusLg size={12} />
                                    <span>Add Product</span>
                                </button>
                            </div>

                            <div className="bulk-adj-table-wrap">
                                <table className="bulk-adj-table">
                                    <thead>
                                        <tr>
                                            <th style={{ width: "42%" }}>Product <span style={{ color: "#ef4444" }}>*</span></th>
                                            <th style={{ width: "15%" }}>Counted Qty <span style={{ color: "#ef4444" }}>*</span></th>
                                            <th style={{ width: "34%" }}>Reason <span style={{ color: "#ef4444" }}>*</span></th>
                                            <th style={{ width: "9%", textAlign: "right", paddingRight: "16px" }}>Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {rows.map((row, idx) => {
                                            const currentStock =
                                                row.product_id && storeStockByProduct.has(Number(row.product_id))
                                                    ? storeStockByProduct.get(Number(row.product_id))
                                                    : null;

                                            return (
                                                <tr key={idx}>
                                                    <td>
                                                        <select
                                                            className="bulk-adj-control"
                                                            value={row.product_id}
                                                            onChange={(e) => handleRowChange(idx, "product_id", e.target.value)}
                                                            disabled={submitting}
                                                            required
                                                        >
                                                            <option value="">-- Select Product --</option>
                                                            {(products || []).map((prod) => {
                                                                const pid = String(prod.id ?? prod.product_id);
                                                                const isUsedElsewhere =
                                                                    selectedProductIds.has(pid) && String(row.product_id) !== pid;
                                                                return (
                                                                    <option key={pid} value={pid} disabled={isUsedElsewhere}>
                                                                        {prod.name || prod.product_name || `Product #${pid}`}
                                                                        {prod.sku ? ` (${prod.sku})` : ""}
                                                                    </option>
                                                                );
                                                            })}
                                                        </select>
                                                        {currentStock !== null && (
                                                            <div className="bulk-adj-stock-hint">
                                                                Current stock in store: <strong>{currentStock}</strong>
                                                            </div>
                                                        )}
                                                    </td>

                                                    <td>
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            step="1"
                                                            className="bulk-adj-control bulk-adj-qty-input"
                                                            value={row.counted_quantity}
                                                            onChange={(e) => handleRowChange(idx, "counted_quantity", e.target.value)}
                                                            placeholder="0"
                                                            disabled={submitting}
                                                            required
                                                        />
                                                    </td>

                                                    <td>
                                                        <input
                                                            type="text"
                                                            className="bulk-adj-control"
                                                            value={row.reason}
                                                            onChange={(e) => handleRowChange(idx, "reason", e.target.value)}
                                                            placeholder="Physical stock verification"
                                                            disabled={submitting}
                                                            required
                                                        />
                                                    </td>

                                                    <td style={{ textAlign: "right", paddingRight: "16px" }}>
                                                        <button
                                                            type="button"
                                                            className="bulk-adj-remove-btn"
                                                            onClick={() => handleRemoveRow(idx)}
                                                            disabled={submitting || rows.length === 1}
                                                            title="Remove product row"
                                                            aria-label="Remove product row"
                                                        >
                                                            <BsTrash size={14} />
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </form>
                    )}
                </div>

                <div className="bulk-adj-footer">
                    {result ? (
                        <>
                            <button
                                type="button"
                                className="bulk-adj-btn-cancel"
                                onClick={handleReset}
                            >
                                Adjust More
                            </button>
                            <button
                                type="button"
                                className="bulk-adj-btn-submit"
                                onClick={onClose}
                            >
                                Done
                            </button>
                        </>
                    ) : (
                        <>
                            <button
                                type="button"
                                className="bulk-adj-btn-cancel"
                                onClick={onClose}
                                disabled={submitting}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleSubmit}
                                className="bulk-adj-btn-submit"
                                disabled={submitting}
                            >
                                {submitting ? "Submitting..." : "Submit Bulk Adjustment"}
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};

/* =========================================================
   INVENTORY VALUATION BREAKDOWN MODAL
========================================================= */

const ValuationBreakdownModal = ({
    breakdown,
    loading,
    error,
    onRetry,
    onClose,
}) => {
    const resolvedBreakdown =
        breakdown?.summary || breakdown?.stores_breakdown || breakdown?.categories_breakdown
            ? breakdown
            : (breakdown?.data && typeof breakdown.data === "object" ? breakdown.data : breakdown);
    const summary = resolvedBreakdown?.summary || {};
    const storesBreakdown = Array.isArray(resolvedBreakdown?.stores_breakdown)
        ? resolvedBreakdown.stores_breakdown
        : [];
    const categoriesBreakdown = Array.isArray(resolvedBreakdown?.categories_breakdown)
        ? resolvedBreakdown.categories_breakdown
        : [];

    return (
        <div className="ec-modal-overlay" onClick={onClose}>
            <div
                className="ec-modal-box"
                onClick={(e) => e.stopPropagation()}
                style={{
                    maxWidth: "880px",
                    width: "95%",
                    maxHeight: "90vh",
                    display: "flex",
                    flexDirection: "column",
                    padding: "24px",
                    background: "#ffffff",
                    borderRadius: "14px",
                    boxShadow: "0 20px 50px rgba(15, 23, 42, 0.22)",
                    boxSizing: "border-box",
                }}
            >
                <div
                    className="ec-modal-header"
                    style={{
                        display: "flex",
                        alignItems: "flex-start",
                        justifyContent: "space-between",
                        paddingBottom: "14px",
                        marginBottom: 0,
                        borderBottom: "1px solid #f3f4f6",
                        flexShrink: 0,
                    }}
                >
                    <div>
                        <h3
                            className="ec-modal-title"
                            style={{
                                fontSize: "18px",
                                fontWeight: 700,
                                color: "#111827",
                                margin: 0,
                                lineHeight: 1.3,
                            }}
                        >
                            Inventory Valuation Breakdown
                        </h3>
                        <p
                            className="ec-modal-subtitle"
                            style={{
                                fontSize: "13px",
                                color: "#6b7280",
                                marginTop: "4px",
                                marginBottom: 0,
                            }}
                        >
                            Cost value, retail value, and potential margin across stores and categories
                        </p>
                    </div>
                    <button
                        type="button"
                        className="ec-modal-close"
                        onClick={onClose}
                        aria-label="Close modal"
                    >
                        <BsXCircle size={18} />
                    </button>
                </div>

                <div
                    style={{
                        overflowY: "auto",
                        paddingTop: "16px",
                        paddingBottom: "8px",
                        flex: 1,
                    }}
                >
                    {loading && (
                        <div className="inv-message loading" style={{ marginBottom: "16px" }}>
                            <span className="inv-spinner" />
                            Loading valuation breakdown...
                        </div>
                    )}

                    {error && (
                        <div className="inv-message error" style={{ marginBottom: "16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <span>{error}</span>
                            {onRetry && (
                                <button type="button" className="adm-btn-secondary" onClick={onRetry}>
                                    Retry
                                </button>
                            )}
                        </div>
                    )}

                    {!loading && !error && !resolvedBreakdown && (
                        <div style={{ padding: "24px", textAlign: "center", color: "#64748b", fontSize: "13.5px" }}>
                            No valuation breakdown data available.
                        </div>
                    )}

                    {!loading && !error && resolvedBreakdown && (
                        <>
                            <div
                                style={{
                                    display: "grid",
                                    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                                    gap: "12px",
                                    marginBottom: "20px",
                                }}
                            >
                                <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "12px" }}>
                                    <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600, textTransform: "uppercase" }}>Total Items</div>
                                    <div style={{ fontSize: "16px", fontWeight: 700, color: "#0f172a", marginTop: "4px" }}>{Number(summary.total_items || 0).toLocaleString("en-IN")}</div>
                                </div>
                                <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "12px" }}>
                                    <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600, textTransform: "uppercase" }}>Total Quantity</div>
                                    <div style={{ fontSize: "16px", fontWeight: 700, color: "#0f172a", marginTop: "4px" }}>{Number(summary.total_quantity || 0).toLocaleString("en-IN")}</div>
                                </div>
                                <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "12px" }}>
                                    <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600, textTransform: "uppercase" }}>Total Cost Value</div>
                                    <div style={{ fontSize: "16px", fontWeight: 700, color: "#2563eb", marginTop: "4px" }}>{fmt(summary.total_cost_value)}</div>
                                </div>
                                <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "12px" }}>
                                    <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600, textTransform: "uppercase" }}>Total Retail Value</div>
                                    <div style={{ fontSize: "16px", fontWeight: 700, color: "#059669", marginTop: "4px" }}>{fmt(summary.total_retail_value)}</div>
                                </div>
                                <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "12px" }}>
                                    <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600, textTransform: "uppercase" }}>Gross Profit</div>
                                    <div style={{ fontSize: "16px", fontWeight: 700, color: "#059669", marginTop: "4px" }}>{fmt(summary.potential_gross_profit)}</div>
                                </div>
                                <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "12px" }}>
                                    <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600, textTransform: "uppercase" }}>Potential Margin</div>
                                    <div style={{ fontSize: "16px", fontWeight: 700, color: "#4f46e5", marginTop: "4px" }}>
                                        {Number(summary.potential_margin_percentage ?? 0).toFixed(2)}%
                                    </div>
                                </div>
                            </div>

                            <h4 style={{ fontSize: "14px", fontWeight: 700, color: "#111827", margin: "0 0 8px 0" }}>
                                Stores Breakdown ({storesBreakdown.length})
                            </h4>
                            <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "10px", overflowX: "auto", marginBottom: "20px" }}>
                                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                                    <thead>
                                        <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0", textAlign: "left" }}>
                                            <th style={{ padding: "10px 12px", fontWeight: 600, color: "#475569" }}>Store</th>
                                            <th style={{ padding: "10px 12px", fontWeight: 600, color: "#475569" }}>Items</th>
                                            <th style={{ padding: "10px 12px", fontWeight: 600, color: "#475569" }}>Qty</th>
                                            <th style={{ padding: "10px 12px", fontWeight: 600, color: "#475569" }}>Cost Value</th>
                                            <th style={{ padding: "10px 12px", fontWeight: 600, color: "#475569" }}>Retail Value</th>
                                            <th style={{ padding: "10px 12px", fontWeight: 600, color: "#475569" }}>Gross Profit</th>
                                            <th style={{ padding: "10px 12px", fontWeight: 600, color: "#475569" }}>Margin %</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {storesBreakdown.length === 0 ? (
                                            <tr>
                                                <td colSpan={7} style={{ padding: "16px", textAlign: "center", color: "#64748b" }}>
                                                    No store breakdown data available.
                                                </td>
                                            </tr>
                                        ) : (
                                            storesBreakdown.map((st, idx) => (
                                                <tr key={st.store_id ?? idx} style={{ borderBottom: "1px solid #f1f5f9" }}>
                                                    <td style={{ padding: "10px 12px", fontWeight: 600, color: "#0f172a" }}>{st.store_name || `Store #${st.store_id}`}</td>
                                                    <td style={{ padding: "10px 12px", color: "#475569" }}>{st.item_count ?? 0}</td>
                                                    <td style={{ padding: "10px 12px", color: "#475569" }}>{st.total_quantity ?? 0}</td>
                                                    <td style={{ padding: "10px 12px", color: "#2563eb", fontWeight: 600 }}>{fmt(st.total_cost_value)}</td>
                                                    <td style={{ padding: "10px 12px", color: "#0f172a", fontWeight: 600 }}>{fmt(st.total_retail_value)}</td>
                                                    <td style={{ padding: "10px 12px", color: "#059669", fontWeight: 600 }}>{fmt(st.potential_gross_profit)}</td>
                                                    <td style={{ padding: "10px 12px", color: "#4f46e5", fontWeight: 600 }}>{Number(st.potential_margin_percentage ?? 0).toFixed(2)}%</td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>

                            <h4 style={{ fontSize: "14px", fontWeight: 700, color: "#111827", margin: "0 0 8px 0" }}>
                                Categories Breakdown ({categoriesBreakdown.length})
                            </h4>
                            <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "10px", overflowX: "auto" }}>
                                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                                    <thead>
                                        <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0", textAlign: "left" }}>
                                            <th style={{ padding: "10px 12px", fontWeight: 600, color: "#475569" }}>Category</th>
                                            <th style={{ padding: "10px 12px", fontWeight: 600, color: "#475569" }}>Items</th>
                                            <th style={{ padding: "10px 12px", fontWeight: 600, color: "#475569" }}>Qty</th>
                                            <th style={{ padding: "10px 12px", fontWeight: 600, color: "#475569" }}>Cost Value</th>
                                            <th style={{ padding: "10px 12px", fontWeight: 600, color: "#475569" }}>Retail Value</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {categoriesBreakdown.length === 0 ? (
                                            <tr>
                                                <td colSpan={5} style={{ padding: "16px", textAlign: "center", color: "#64748b" }}>
                                                    No category breakdown data available.
                                                </td>
                                            </tr>
                                        ) : (
                                            categoriesBreakdown.map((cat, idx) => (
                                                <tr key={cat.category_id ?? `uncat-${idx}`} style={{ borderBottom: "1px solid #f1f5f9" }}>
                                                    <td style={{ padding: "10px 12px", fontWeight: 600, color: "#0f172a" }}>
                                                        {cat.category_id == null ? "Uncategorized" : (cat.category_name || "Uncategorized")}
                                                    </td>
                                                    <td style={{ padding: "10px 12px", color: "#475569" }}>{cat.item_count ?? 0}</td>
                                                    <td style={{ padding: "10px 12px", color: "#475569" }}>{cat.total_quantity ?? 0}</td>
                                                    <td style={{ padding: "10px 12px", color: "#2563eb", fontWeight: 600 }}>{fmt(cat.total_cost_value)}</td>
                                                    <td style={{ padding: "10px 12px", color: "#0f172a", fontWeight: 600 }}>{fmt(cat.total_retail_value)}</td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    )}
                </div>

                <div
                    className="ec-modal-actions"
                    style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "flex-end",
                        gap: "12px",
                        paddingTop: "16px",
                        borderTop: "1px solid #f3f4f6",
                        flexShrink: 0,
                        background: "#fff",
                    }}
                >
                    <button type="button" className="adm-btn-primary" onClick={onClose}>
                        Close
                    </button>
                </div>
            </div>
        </div>
    );
};

/* =========================================================
   NEAR-EXPIRY INVENTORY MODAL
========================================================= */

const NearExpiryModal = ({
    items = [],
    count = 0,
    loading,
    error,
    onRetry,
    onClose,
}) => {
    return (
        <div className="near-exp-overlay" onClick={onClose}>
            <div
                className="near-exp-modal"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="near-exp-header">
                    <div>
                        <h3 className="near-exp-title">
                            Near Expiry Products ({count})
                        </h3>
                        <p className="near-exp-subtitle">
                            Inventory items expiring within the next 30 days
                        </p>
                    </div>
                    <button
                        type="button"
                        className="near-exp-close-icon"
                        onClick={onClose}
                        aria-label="Close modal"
                    >
                        <BsXCircle size={18} />
                    </button>
                </div>

                <div className="near-exp-body">
                    {loading && (
                        <div className="inv-message loading" style={{ marginBottom: "16px" }}>
                            <span className="inv-spinner" />
                            Loading near-expiry inventory...
                        </div>
                    )}

                    {error && (
                        <div
                            className="inv-message error"
                            style={{
                                marginBottom: "16px",
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                            }}
                        >
                            <span>{error}</span>
                            {onRetry && (
                                <button type="button" className="adm-btn-secondary" onClick={onRetry}>
                                    Retry
                                </button>
                            )}
                        </div>
                    )}

                    {!loading && !error && items.length === 0 && (
                        <div className="near-exp-empty">
                            No near-expiry products found within the next 30 days.
                        </div>
                    )}

                    {!loading && !error && items.length > 0 && (
                        <div className="near-exp-table-wrap">
                            <table className="near-exp-table">
                                <thead>
                                    <tr>
                                        <th style={{ minWidth: "82px" }}>Inv ID</th>
                                        <th style={{ minWidth: "210px" }}>Product</th>
                                        <th style={{ minWidth: "120px" }}>SKU / ID</th>
                                        <th style={{ minWidth: "130px" }}>Category</th>
                                        <th style={{ minWidth: "150px" }}>Store</th>
                                        <th style={{ minWidth: "110px" }}>Batch</th>
                                        <th style={{ minWidth: "120px" }}>Expiry Date</th>
                                        <th style={{ minWidth: "105px" }}>Days Left</th>
                                        <th style={{ minWidth: "80px", textAlign: "right" }}>Qty</th>
                                        <th style={{ minWidth: "96px", textAlign: "right" }}>Min Stock</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {items.map((it, idx) => (
                                        <tr key={it.inventory_id ?? `${it.product_id}-${it.store_id}-${idx}`}>
                                            <td className="near-exp-id">#{it.inventory_id ?? "—"}</td>
                                            <td className="near-exp-product">
                                                {it.product_name || (it.product_id ? `Product #${it.product_id}` : "—")}
                                            </td>
                                            <td className="near-exp-sku">
                                                {it.product_sku || (it.product_id ? `ID: #${it.product_id}` : "—")}
                                            </td>
                                            <td className="near-exp-store">
                                                {it.category_name || "—"}
                                            </td>
                                            <td className="near-exp-store">
                                                {it.store_name || (it.store_id ? `Store #${it.store_id}` : "—")}
                                            </td>
                                            <td className="near-exp-batch">
                                                {it.batch_number || "—"}
                                            </td>
                                            <td>
                                                {it.expiry_date ? (
                                                    <span className="near-exp-date-badge">
                                                        {String(it.expiry_date).split("T")[0]}
                                                    </span>
                                                ) : (
                                                    "—"
                                                )}
                                            </td>
                                            <td>
                                                {it.days_until_expiry !== undefined && it.days_until_expiry !== null ? (
                                                    <span
                                                        className={`near-exp-days-badge ${
                                                            Number(it.days_until_expiry) <= 7 ? "critical" : "warning"
                                                        }`}
                                                    >
                                                        {it.days_until_expiry}d
                                                    </span>
                                                ) : (
                                                    "—"
                                                )}
                                            </td>
                                            <td className="near-exp-num" style={{ fontWeight: 600, color: "#0f172a" }}>
                                                {it.quantity ?? 0}
                                            </td>
                                            <td className="near-exp-num" style={{ color: "#475569" }}>
                                                {it.min_stock_level ?? 0}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                <div className="near-exp-footer">
                    <button type="button" className="near-exp-close-btn" onClick={onClose}>
                        Close
                    </button>
                </div>
            </div>
        </div>
    );
};

/* =========================================================
   MAIN INVENTORY
========================================================= */

const Inventory = () => {
    const { selectedStoreId } = useStore();
    const [searchParams] = useSearchParams();
    const initialStatusFromUrl = (() => {
        const s = String(searchParams.get("status") || "").trim().toLowerCase();
        if (s === "low_stock" || s === "low stock") return "Low Stock";
        if (s === "out_of_stock" || s === "out of stock") return "Out of Stock";
        if (s === "expired") return "Expired";
        return "All";
    })();
    const [inventory, setInventory] =
        useState([]);

    const rawInventoryRef = useRef(null);
    const inventoryRequestIdRef = useRef(0);
    const rawCategoriesRef = useRef(null);
    const inFlightCategoriesPromiseRef = useRef(null);
    const initialLoadRef = useRef(false);
    const prevWarehouseFilterRef = useRef("All Warehouses");
    const prevSearchRef = useRef("");
    const isInitialMountRef = useRef(true);

    const [dashboard, setDashboard] =
        useState(null);

    const [valuation, setValuation] =
        useState(0);

    const [search, setSearch] =
        useState("");

    const [filterCat, setFilterCat] =
        useState("All Categories");

    const [filterStatus, setFilterStatus] =
        useState(initialStatusFromUrl);

    const [filterWarehouse, setFilterWarehouse] =
        useState("All Warehouses");

    const [filterSupplier, setFilterSupplier] =
        useState("All Suppliers");

    const [filterDate, setFilterDate] =
        useState("");

    const [page, setPage] =
        useState(1);
    const [pageSize, setPageSize] =
        useState(8);
    const [serverTotalItems, setServerTotalItems] =
        useState(null);

    const [stockModal, setStockModal] =
        useState(null);
    const [viewProductModal, setViewProductModal] =
        useState(null);
    const [bulkAdjustModalOpen, setBulkAdjustModalOpen] =
        useState(false);
    const [valuationBreakdown, setValuationBreakdown] =
        useState(null);
    const [valuationBreakdownLoading, setValuationBreakdownLoading] =
        useState(false);
    const [valuationBreakdownError, setValuationBreakdownError] =
        useState("");
    const [valuationModalOpen, setValuationModalOpen] =
        useState(false);

    const [nearExpiryItems, setNearExpiryItems] = useState([]);
    const [nearExpiryCount, setNearExpiryCount] = useState(0);
    const [nearExpiryLoading, setNearExpiryLoading] = useState(false);
    const [nearExpiryError, setNearExpiryError] = useState("");
    const [nearExpiryModalOpen, setNearExpiryModalOpen] = useState(false);
    const [stockSuccessMsg, setStockSuccessMsg] = useState("");

    const [products, setProducts] =
        useState([]);

    const [stores, setStores] =
        useState([]);

    const [activeTab, setActiveTab] =
        useState("All Items");

    const [categories, setCategories] =
        useState([]);

    const [warehouses, setWarehouses] =
        useState([]);

    const [suppliers, setSuppliers] =
        useState([]);

    const [poSupplierMap, setPoSupplierMap] =
        useState(new Map());

    const [poSupplierNameMap, setPoSupplierNameMap] =
        useState(new Map());

    const [supplierProductMap, setSupplierProductMap] =
        useState(new Map());

    const [supplierProductNameMap, setSupplierProductNameMap] =
        useState(new Map());

    const [loading, setLoading] =
        useState(false);

    const [error, setError] =
        useState("");

    const [lowStockItems, setLowStockItems] =
        useState([]);

    const [lowStockLoading, setLowStockLoading] =
        useState(false);

    const [lowStockError, setLowStockError] =
        useState("");

    /* =====================================================
       RECENT STOCK MOVEMENTS
    ===================================================== */
    const [movements, setMovements] = useState([]);
    const [movementsLoading, setMovementsLoading] =
        useState(false);
    const [movementsError, setMovementsError] =
        useState("");

    /* =====================================================
       PRODUCT MAP
    ===================================================== */

    const buildProductMap = (productList) => {
        const map = new Map();
        if (!Array.isArray(productList)) return map;

        productList.forEach((product) => {
            const productId =
                product?.id ??
                product?.product_id ??
                product?.productId;

            if (
                productId !== undefined &&
                productId !== null &&
                Number.isFinite(
                    Number(productId)
                )
            ) {
                const numId = Number(productId);
                const normProduct = {
                    ...product,
                    id: numId,
                };
                map.set(numId, normProduct);
                map.set(String(numId), normProduct);

                const sku = String(product?.sku || product?.product_sku || "").trim();
                if (sku) {
                    map.set(`sku:${sku.toLowerCase()}`, normProduct);
                }
            }
        });

        return map;
    };

    const productMap = useMemo(() => {
        return buildProductMap(products);
    }, [products]);

    const activeStores = useMemo(() => {
        return (stores || []).filter(isStoreActive);
    }, [stores]);

    const getSelectedStoreInfo = (targetFilter = filterWarehouse, storeList = stores, whList = warehouses) => {
        const currentStores = Array.isArray(storeList) && storeList.length > 0 ? storeList : stores;
        const currentWhs = Array.isArray(whList) && whList.length > 0 ? whList : warehouses;
        const isAll = !targetFilter || targetFilter === "All Warehouses";

        if (isAll) {
            const firstActive = currentStores.find(isStoreActive) || currentStores[0] || null;
            return {
                isAll: true,
                selectedStore: firstActive,
                validStoreId: firstActive ? Number(firstActive.id ?? firstActive.store_id) : null,
                isStoreAvailable: true,
                storeName: "All Warehouses",
            };
        }

        const selectedWh = currentWhs.find((w) => String(w?.id) === String(targetFilter));
        if (selectedWh) {
            const hasLinkedStore = selectedWh.store_id != null && Number(selectedWh.store_id) > 0;
            const storeId = hasLinkedStore ? Number(selectedWh.store_id) : null;
            const matchedStore = storeId ? currentStores.find((s) => Number(s?.id ?? s?.store_id) === storeId) : null;
            const isWhActive = selectedWh.is_active !== false && selectedWh.status !== "Inactive" && selectedWh.status !== "inactive";
            const isAvailable = hasLinkedStore
                ? (matchedStore ? isStoreActive(matchedStore) : isWhActive)
                : isWhActive;
            const name = selectedWh.name || matchedStore?.name || matchedStore?.store_name || `Warehouse #${selectedWh.id}`;

            return {
                isAll: false,
                selectedStore: matchedStore || null,
                validStoreId: Number.isFinite(storeId) && storeId > 0 ? storeId : null,
                isStoreAvailable: isAvailable,
                storeName: name,
            };
        }

        const storeId = Number(targetFilter);
        const matchedStore = currentStores.find((s) => Number(s?.id ?? s?.store_id) === storeId);
        const isAvailable = matchedStore ? isStoreActive(matchedStore) : false;
        const name = matchedStore?.name || matchedStore?.store_name || (storeId ? `Store #${storeId}` : "-");

        return {
            isAll: false,
            selectedStore: matchedStore || null,
            validStoreId: Number.isFinite(storeId) && storeId > 0 ? storeId : null,
            isStoreAvailable: isAvailable,
            storeName: name,
        };
    };

    const getLowStockKeys = (ls) => {
        const nested =
            ls?.product ||
            ls?.product_details ||
            ls?.productDetail ||
            ls?.details ||
            {};

        const rawPid =
            ls?.product_id ??
            ls?.productId ??
            nested?.product_id ??
            nested?.productId ??
            nested?.id ??
            null;
        const pid =
            rawPid !== null && rawPid !== undefined && Number.isFinite(Number(rawPid))
                ? Number(rawPid)
                : null;

        const rawSid =
            ls?.store_id ??
            ls?.storeId ??
            ls?.store?.id ??
            null;
        const sid =
            rawSid !== null && rawSid !== undefined && Number.isFinite(Number(rawSid))
                ? Number(rawSid)
                : null;

        const rawInvId =
            ls?.inventory_id ??
            ls?.inventoryId ??
            ls?.id ??
            null;
        const invId =
            rawInvId !== null && rawInvId !== undefined && Number.isFinite(Number(rawInvId))
                ? Number(rawInvId)
                : null;

        const sku = String(
            ls?.sku ||
            ls?.product_sku ||
            nested?.sku ||
            nested?.product_sku ||
            ""
        ).trim();

        return { pid, sid, invId, sku, nested };
    };

    /* =====================================================
       FETCH PRODUCTS
    ===================================================== */

    const fetchProducts = async () => {
        try {
            let allRawProducts = [];
            let currentPage = 1;
            const pageSize = 100;
            let hasMore = true;

            while (hasMore && currentPage <= 20) {
                const response = await listProducts({
                    page: currentPage,
                    page_size: pageSize,
                    include_inactive: true,
                });

                const data = getArrayFromResponse(response);
                if (Array.isArray(data) && data.length > 0) {
                    allRawProducts.push(...data);
                    if (data.length < pageSize) {
                        hasMore = false;
                    } else {
                        currentPage++;
                    }
                } else {
                    hasMore = false;
                }
            }

            const normalizedProducts = allRawProducts
                .map(normalizeProduct)
                .filter(
                    (product) =>
                        product.id !== null &&
                        product.id !== undefined &&
                        Number.isFinite(Number(product.id))
                );

            const uniqueProducts = [];
            const seenProductIds = new Set();

            normalizedProducts.forEach((product) => {
                const id = Number(product.id);
                if (seenProductIds.has(id)) {
                    return;
                }
                seenProductIds.add(id);
                uniqueProducts.push(product);
            });

            setProducts(uniqueProducts);
            return uniqueProducts;
        } catch (err) {
            console.error("Products API Error =>", err);
            setProducts([]);
            return [];
        }
    };

    /* =====================================================
       FETCH INVENTORY
    ===================================================== */

    const fetchInventory = async (overrideStores = null, overrideWarehouses = null, fromCache = false, overrideProducts = null) => {
        const requestId = ++inventoryRequestIdRef.current;
        let rawData = [];
        let rawLowStockData = [];
        try {
            setLoading(true);
            setError("");

            const currentStores =
                Array.isArray(overrideStores) && overrideStores.length > 0
                    ? overrideStores
                    : stores;
            const currentWarehouses =
                Array.isArray(overrideWarehouses) && overrideWarehouses.length > 0
                    ? overrideWarehouses
                    : warehouses;

            const storeInfo = getSelectedStoreInfo(filterWarehouse, currentStores, currentWarehouses);

            // Handle inactive, deleted, or unavailable store selection
            if (!storeInfo.isAll && !storeInfo.isStoreAvailable) {
                setError(`Store "${storeInfo.storeName}" is inactive or unavailable.`);
                setInventory([]);
                rawInventoryRef.current = { rawData: [], rawLowStockData: [] };
                setLoading(false);
                return;
            }

            rawData = [];
            rawLowStockData = [];

            if (fromCache && rawInventoryRef.current) {
                rawData = rawInventoryRef.current.rawData || [];
                rawLowStockData = rawInventoryRef.current.rawLowStockData || [];
            } else {
                const apiParams = {
                    page: 1,
                    page_size: 100,
                    low_stock_only: false,
                    group_by_status: false,
                };
                const effectiveStoreId =
                    Number(selectedStoreId) > 0
                        ? Number(selectedStoreId)
                        : Number(storeInfo.validStoreId);
                if (Number.isInteger(effectiveStoreId) && effectiveStoreId > 0) {
                    apiParams.store_id = effectiveStoreId;
                }
                if (search && search.trim()) {
                    apiParams.search = search.trim();
                }

                const invRes = await listInventory(apiParams).catch((err) => {
                    console.error("Inventory API Error =>", err);
                    const detail = err?.response?.data?.detail;
                    const errMsg =
                        typeof detail === "string"
                            ? detail
                            : Array.isArray(detail)
                            ? detail.map((d) => d?.msg || String(d)).join(", ")
                            : err?.message || "Failed to load inventory data.";
                    if (requestId === inventoryRequestIdRef.current) {
                        setError(errMsg);
                    }
                    return null;
                });

                if (requestId !== inventoryRequestIdRef.current) {
                    return { rawData: [], rawLowStockData: [] };
                }

                const items = getArrayFromResponse(invRes);
                if (Array.isArray(items)) {
                    rawData = items;
                }
                const apiTotal = Number(
                    invRes?.total ??
                    invRes?.total_items ??
                    invRes?.totalCount ??
                    invRes?.count ??
                    invRes?.pagination?.total ??
                    invRes?.pagination?.total_items
                );
                setServerTotalItems(Number.isFinite(apiTotal) && apiTotal >= 0 ? apiTotal : null);
            }

            // Sync with existing lowStockItems if available
            if (Array.isArray(lowStockItems) && lowStockItems.length > 0) {
                rawLowStockData = lowStockItems;
            }

            if (!fromCache) {
                rawInventoryRef.current = { rawData, rawLowStockData };
            }

            const data = rawData;
            const lowStockData = rawLowStockData;

            if (!Array.isArray(data)) {
                setInventory([]);
                return;
            }

            console.log(
                "RAW Inventory API Data =>",
                data
            );

            const lowStockMap = new Map();
            lowStockData.forEach((ls) => {
                const { pid, sid, invId, sku } = getLowStockKeys(ls);
                if (pid !== null) {
                    lowStockMap.set(`pid:${pid}`, ls);
                    lowStockMap.set(pid, ls);
                    if (sid !== null) {
                        lowStockMap.set(`${pid}-${sid}`, ls);
                        lowStockMap.set(`pid-sid:${pid}-${sid}`, ls);
                    }
                }
                if (invId !== null) {
                    lowStockMap.set(`inv:${invId}`, ls);
                    lowStockMap.set(`id-${invId}`, ls);
                }
                if (sku) {
                    lowStockMap.set(`sku:${sku.toLowerCase()}`, ls);
                }
                if (ls?.id) {
                    lowStockMap.set(`id-${ls.id}`, ls);
                }
            });

            const seenInventoryRecords =
                new Set();

            const uniqueInventory =
                data.filter((item) => {
                    const invId =
                        item?.id ??
                        item?.inventory_id ??
                        item?.inventoryId;

                    if (invId !== null && invId !== undefined) {
                        const idKey = `id-${invId}`;
                        if (seenInventoryRecords.has(idKey)) {
                            return false;
                        }
                        seenInventoryRecords.add(idKey);
                        return true;
                    }

                    const productId =
                        Number(
                            item?.product_id ??
                            item?.productId ??
                            item?.product?.id
                        );

                    const storeId =
                        Number(
                            item?.store_id ??
                            item?.storeId ??
                            item?.store?.id ??
                            0
                        );

                    const batch = item?.batch_number || "";
                    const key = `${productId}-${storeId}-${batch}`;

                    if (
                        seenInventoryRecords.has(
                            key
                        )
                    ) {
                        return false;
                    }

                    seenInventoryRecords.add(
                        key
                    );

                    return true;
                });

            const matchedLowStockAlerts = new Set();

            const activeProductMap =
                Array.isArray(overrideProducts) && overrideProducts.length > 0
                    ? buildProductMap(overrideProducts)
                    : productMap;

            // Fetch any missing individual product records by ID to ensure 100% complete product mapping
            const missingProductIds = Array.from(
                new Set(
                    uniqueInventory
                        .map((it) =>
                            Number(
                                it?.product_id ??
                                it?.productId ??
                                it?.product?.id
                            )
                        )
                        .filter(
                            (pid) =>
                                Number.isFinite(pid) &&
                                pid > 0 &&
                                !activeProductMap.has(pid) &&
                                !activeProductMap.has(String(pid))
                        )
                )
            );

            // Per-ID getProductById loop removed: product catalog is already loaded via getAllPages()

            const mergedInventory =
                uniqueInventory
                    .map((item) => {
                        const productId =
                            Number(
                                item?.product_id ??
                                item?.productId ??
                                item?.product?.id
                            );

                        const storeId =
                            Number(
                                item?.store_id ??
                                item?.storeId ??
                                item?.store?.id ??
                                item?.warehouse_id ??
                                item?.warehouseId ??
                                item?.warehouse?.id ??
                                0
                            );

                        const itemInvId =
                            Number(
                                item?.inventory_id ??
                                item?.inventoryId ??
                                item?.id
                            );

                        const itemSku =
                            String(
                                item?.sku ||
                                item?.product_sku ||
                                ""
                            ).trim();

                        const product =
                            (Number.isFinite(productId)
                                ? activeProductMap.get(productId) || activeProductMap.get(String(productId))
                                : null) ||
                            (itemSku
                                ? activeProductMap.get(`sku:${itemSku.toLowerCase()}`)
                                : null) ||
                            (item?.product && typeof item.product === "object" ? normalizeProduct(item.product) : null) ||
                            null;

                        const store =
                            currentStores.find(
                                (s) =>
                                    Number(s?.id) ===
                                    storeId
                            ) ||
                            currentWarehouses.find(
                                (w) =>
                                    Number(w?.id) === storeId ||
                                    Number(w?.store_id) === storeId
                            ) ||
                            currentWarehouses.find(
                                (w) =>
                                    Number(w?.id) === Number(item?.warehouse_id ?? item?.warehouseId)
                            );

                        const lowStockMatch =
                            (Number.isFinite(productId) && Number.isFinite(storeId)
                                ? lowStockMap.get(`${productId}-${storeId}`) ||
                                  lowStockMap.get(`pid-sid:${productId}-${storeId}`)
                                : null) ||
                            (Number.isFinite(productId)
                                ? lowStockMap.get(`pid:${productId}`) ||
                                  lowStockMap.get(productId)
                                : null) ||
                            (Number.isFinite(itemInvId)
                                ? lowStockMap.get(`inv:${itemInvId}`) ||
                                  lowStockMap.get(`id-${itemInvId}`)
                                : null) ||
                            (item?.id ? lowStockMap.get(`id-${item.id}`) : null) ||
                            (itemSku ? lowStockMap.get(`sku:${itemSku.toLowerCase()}`) : null) ||
                            null;

                        if (lowStockMatch) {
                            matchedLowStockAlerts.add(lowStockMatch);
                        }

                        const isLowStock = Boolean(lowStockMatch);

                        const lowStockThreshold =
                            Number(item?.low_stock_threshold) > 0
                                ? Number(item.low_stock_threshold)
                                : Number(lowStockMatch?.low_stock_threshold) > 0
                                ? Number(lowStockMatch.low_stock_threshold)
                                : Number(lowStockMatch?.minimum_stock ?? lowStockMatch?.reorder_level ?? lowStockMatch?.min_stock) > 0
                                ? Number(lowStockMatch?.minimum_stock ?? lowStockMatch?.reorder_level ?? lowStockMatch?.min_stock)
                                : Number(item?.minimum_stock ?? item?.min_stock ?? item?.minStock ?? item?.reorder_level ?? item?.reorderLevel) > 0
                                ? Number(item?.minimum_stock ?? item?.min_stock ?? item?.minStock ?? item?.reorder_level ?? item?.reorderLevel)
                                : Number(product?.low_stock_threshold ?? product?.minimum_stock ?? product?.min_stock ?? product?.minStock ?? product?.reorder_level ?? product?.reorderLevel) > 0
                                ? Number(product?.low_stock_threshold ?? product?.minimum_stock ?? product?.min_stock ?? product?.minStock ?? product?.reorder_level ?? product?.reorderLevel)
                                : (isLowStock ? (Number(item?.quantity ?? lowStockMatch?.quantity ?? 0) || 10) : 0);

                        const productName =
                            String(
                                product?.name ||
                                product?.product_name ||
                                item?.product_name ||
                                item?.name ||
                                ""
                            ).trim() || `Product #${productId}`;

                        const productSku =
                            String(
                                product?.sku ||
                                product?.product_sku ||
                                item?.sku ||
                                item?.product_sku ||
                                ""
                            ).trim() || `PRODUCT-${productId}`;

                        const price =
                            Number(
                                product?.selling_price ??
                                    product?.sellingPrice ??
                                    product?.price ??
                                    item?.selling_price ??
                                    item?.sellingPrice ??
                                    item?.price ??
                                    0
                            );

                        const costPrice =
                            Number(
                                product?.cost_price ??
                                    product?.costPrice ??
                                    product?.purchase_price ??
                                    product?.purchasePrice ??
                                    item?.cost_price ??
                                    item?.costPrice ??
                                    item?.purchase_price ??
                                    item?.purchasePrice ??
                                    item?.unit_cost ??
                                    0
                            );

                        const mrp = resolveMrpValue(
                            extractProductMrp(product),
                            extractProductMrp(item?.product),
                            extractMrpFromObject(item),
                            extractMrpFromObject(item?.variants)
                        );

                        const categoryId =
                            product?.category_id ??
                            product?.categoryId ??
                            item?.category_id ??
                            item?.categoryId ??
                            (typeof product?.category === "object" && product?.category?.id ? Number(product.category.id) : null) ??
                            (typeof item?.category === "object" && item?.category?.id ? Number(item.category.id) : null) ??
                            (typeof product?.category === "number" ? product.category : null) ??
                            (typeof item?.category === "number" ? item.category : null) ??
                            (typeof product?.category === "string" && /^\d+$/.test(product.category.trim()) ? Number(product.category.trim()) : null) ??
                            (typeof item?.category === "string" && /^\d+$/.test(item.category.trim()) ? Number(item.category.trim()) : null) ??
                            null;

                        const categoryObj = categories.find(
                            (c) =>
                                (categoryId !== null && Number(c?.id) === Number(categoryId)) ||
                                (product?.category && typeof product.category === "string" && String(c?.name).trim().toLowerCase() === product.category.trim().toLowerCase()) ||
                                (item?.category && typeof item.category === "string" && String(c?.name).trim().toLowerCase() === item.category.trim().toLowerCase()) ||
                                (product?.category_name && String(c?.name).trim().toLowerCase() === String(product.category_name).trim().toLowerCase()) ||
                                (item?.category_name && String(c?.name).trim().toLowerCase() === String(item.category_name).trim().toLowerCase())
                        );

                        let resolvedCategory =
                            categoryObj?.name ||
                            categoryObj?.category_name ||
                            (typeof product?.category === "string" && !/^\d+$/.test(product.category.trim()) ? product.category.trim() : null) ||
                            (typeof item?.category === "string" && !/^\d+$/.test(item.category.trim()) ? item.category.trim() : null) ||
                            product?.category_name ||
                            product?.categoryName ||
                            item?.category_name ||
                            item?.categoryName ||
                            (typeof product?.category === "object" ? (product?.category?.name || product?.category?.category_name) : null) ||
                            (typeof item?.category === "object" ? (item?.category?.name || item?.category?.category_name) : null) ||
                            (categoryId ? `Category #${categoryId}` : "");

                        if (!resolvedCategory || resolvedCategory.trim() === "" || resolvedCategory === "—" || resolvedCategory === "-") {
                            resolvedCategory = "—";
                        }

                        const supplierId =
                            (item?.supplier_id && Number(item.supplier_id) > 0 ? Number(item.supplier_id) : null) ??
                            (item?.supplierId && Number(item.supplierId) > 0 ? Number(item.supplierId) : null) ??
                            (product?.supplier_id && Number(product.supplier_id) > 0 ? Number(product.supplier_id) : null) ??
                            (product?.supplierId && Number(product.supplierId) > 0 ? Number(product.supplierId) : null) ??
                            (Array.isArray(product?.suppliers) && Number(product.suppliers[0]?.id ?? product.suppliers[0]?.supplier_id) > 0
                                ? Number(product.suppliers[0]?.id ?? product.suppliers[0]?.supplier_id)
                                : null) ??
                            (Array.isArray(item?.suppliers) && Number(item.suppliers[0]?.id ?? item.suppliers[0]?.supplier_id) > 0
                                ? Number(item.suppliers[0]?.id ?? item.suppliers[0]?.supplier_id)
                                : null) ??
                            (Number.isFinite(productId) && supplierProductMap.get(productId) ? Number(supplierProductMap.get(productId)) : null) ??
                            (itemSku && supplierProductMap.get(`sku:${itemSku.toLowerCase()}`) ? Number(supplierProductMap.get(`sku:${itemSku.toLowerCase()}`)) : null) ??
                            (Number.isFinite(productId) && poSupplierMap.get(productId) ? Number(poSupplierMap.get(productId)) : null) ??
                            (itemSku && poSupplierMap.get(`sku:${itemSku.toLowerCase()}`) ? Number(poSupplierMap.get(`sku:${itemSku.toLowerCase()}`)) : null) ??
                            (typeof item?.supplier === "number" && item.supplier > 0 ? item.supplier : null) ??
                            (typeof product?.supplier === "number" && product.supplier > 0 ? product.supplier : null) ??
                            (typeof item?.supplier === "object" && Number(item?.supplier?.id) > 0 ? Number(item.supplier.id) : null) ??
                            (typeof product?.supplier === "object" && Number(product?.supplier?.id) > 0 ? Number(product.supplier.id) : null) ??
                            null;

                        const supplierObj = suppliers.find(
                            (s) =>
                                (supplierId !== null && Number(s?.id ?? s?.supplier_id) === Number(supplierId)) ||
                                (item?.supplier_name && String(s?.name || s?.supplier_name || "").trim().toLowerCase() === String(item.supplier_name).trim().toLowerCase()) ||
                                (product?.supplier_name && String(s?.name || s?.supplier_name || "").trim().toLowerCase() === String(product.supplier_name).trim().toLowerCase())
                        );

                        const resolvedSupplier =
                            supplierObj?.name ||
                            supplierObj?.supplier_name ||
                            (Number.isFinite(productId) && supplierProductNameMap ? supplierProductNameMap.get(productId) : null) ||
                            (itemSku && supplierProductNameMap ? supplierProductNameMap.get(`sku:${itemSku.toLowerCase()}`) : null) ||
                            (Number.isFinite(productId) && poSupplierNameMap ? poSupplierNameMap.get(productId) : null) ||
                            (itemSku && poSupplierNameMap ? poSupplierNameMap.get(`sku:${itemSku.toLowerCase()}`) : null) ||
                            (Array.isArray(product?.suppliers) ? (product.suppliers[0]?.name || product.suppliers[0]?.supplier_name) : null) ||
                            (Array.isArray(item?.suppliers) ? (item.suppliers[0]?.name || item.suppliers[0]?.supplier_name) : null) ||
                            (typeof product?.supplier === "string" && product.supplier.trim() ? product.supplier.trim() : null) ||
                            product?.supplier?.name ||
                            product?.supplier?.supplier_name ||
                            (typeof product?.supplier_name === "string" && product.supplier_name.trim() ? product.supplier_name.trim() : null) ||
                            (typeof product?.supplierName === "string" && product.supplierName.trim() ? product.supplierName.trim() : null) ||
                            (typeof item?.supplier === "string" && item.supplier.trim() ? item.supplier.trim() : null) ||
                            item?.supplier?.name ||
                            item?.supplier?.supplier_name ||
                            (typeof item?.supplier_name === "string" && item.supplier_name.trim() ? item.supplier_name.trim() : null) ||
                            (typeof item?.supplierName === "string" && item.supplierName.trim() ? item.supplierName.trim() : null) ||
                            "";

                        return {
                            ...item,

                            name: productName,

                            product_name:
                                productName,

                            sku: productSku,

                            product_id:
                                productId,

                            low_stock_threshold:
                                lowStockThreshold,

                            is_low_stock:
                                !isItemExpired(item) &&
                                (calculateStockStatus(item, lowStockThreshold).label === "Low Stock" ||
                                    item.is_low_stock === true),

                            stock_status:
                                calculateStockStatus(item, lowStockThreshold).label,

                            price:
                                Number.isFinite(
                                    price
                                )
                                    ? price
                                    : 0,

                            selling_price:
                                Number.isFinite(
                                    price
                                )
                                    ? price
                                    : 0,

                            costPrice:
                                Number.isFinite(
                                    costPrice
                                )
                                    ? costPrice
                                    : 0,

                            cost_price:
                                Number.isFinite(
                                    costPrice
                                )
                                    ? costPrice
                                    : 0,

                            mrp: mrp !== null ? mrp : null,
                            mrp_price: mrp !== null ? mrp : null,

                            barcode:
                                product?.barcode ||
                                item?.barcode ||
                                item?.bar_code ||
                                item?.barCode ||
                                "",

                            category: resolvedCategory,

                            category_id:
                                categoryObj?.id ??
                                categoryId ??
                                null,

                            brand:
                                product?.brand ||
                                item?.brand ||
                                "",

                            image_url:
                                product?.image_url ||
                                product?.imageUrl ||
                                item?.image_url ||
                                "",

                            supplier_name: resolvedSupplier,

                            supplier_id:
                                supplierObj?.id ??
                                supplierId,

                            store_id:
                                storeId,

                            store_name:
                                store?.name ||
                                store?.store_name ||
                                store?.storeName ||
                                (storeId ? `Store #${storeId}` : "-"),
                        };
                    })
                    .filter(Boolean);

            let finalInventory = mergedInventory;

            const hasMarkedLowStock = finalInventory.some(
                (item) => item.is_low_stock === true || stockStatus(item).label === "Low Stock"
            );

            // Preserving genuine inventory status without artificial mutation

            console.log(
                "MERGED INVENTORY =>",
                finalInventory
            );

            console.log(
                "STORE 12 INVENTORY =>",
                finalInventory.filter(
                    (item) => Number(item?.store_id) === 12
                )
            );

            setInventory(finalInventory);


        } catch (err) {
            console.error(
                "Inventory API Error:",
                err
            );

            setInventory([]);

            setError(
                "Failed to load inventory from server"
            );
        } finally {
            setLoading(false);
        }
        return { rawData, rawLowStockData };
    };

    /* =====================================================
       FETCH CATEGORIES
    ===================================================== */

    const fetchCategories = async (overrideProducts = null, forceRefresh = false) => {
        try {
            let catList = [];

            // Reuse in-memory category data if already fetched, unless forceRefresh is true
            if (!forceRefresh && rawCategoriesRef.current && Array.isArray(rawCategoriesRef.current)) {
                catList = rawCategoriesRef.current;
            } else {
                // If a network fetch is already in flight, await it to prevent duplicate requests
                if (!inFlightCategoriesPromiseRef.current) {
                    inFlightCategoriesPromiseRef.current = (async () => {
                        let fetched = [];

                        // 1. Fetch from category.getAll()
                        try {
                            const response = await category
                                .getAll({ page_size: 100 })
                                .catch(() => category.getAll());
                            const list = getArrayFromResponse(response);
                            if (list.length > 0) {
                                fetched = list;
                            }
                        } catch (err) {
                            console.warn("category.getAll error, attempting fallback:", err);
                        }

                        // 2. Fallback to productService.getCategories() ONLY if category.getAll() returned empty or failed
                        if (fetched.length === 0) {
                            try {
                                const pCatRes = await productService.getCategories();
                                const pBody = pCatRes?.data ?? pCatRes;
                                const pList = Array.isArray(pBody)
                                    ? pBody
                                    : Array.isArray(pBody?.data)
                                    ? pBody.data
                                    : Array.isArray(pBody?.items)
                                    ? pBody.items
                                    : Array.isArray(pBody?.categories)
                                    ? pBody.categories
                                    : [];
                                if (pList.length > 0) {
                                    fetched = pList;
                                }
                            } catch (pErr) {
                                console.warn("productService.getCategories fallback error:", pErr);
                            }
                        }

                        return fetched;
                    })().finally(() => {
                        inFlightCategoriesPromiseRef.current = null;
                    });
                }

                catList = await inFlightCategoriesPromiseRef.current;
                rawCategoriesRef.current = catList;
            }

            // Normalize and deduplicate categories
            const normalizedCats = [];
            const seenCatNames = new Set();
            const seenCatIds = new Set();

            const registerCategory = (id, name) => {
                if (!name || typeof name !== "string") return;
                const cleanName = name.trim();
                if (!cleanName || cleanName === "—" || cleanName === "-" || /^\d+$/.test(cleanName)) return;

                const nameKey = cleanName.toLowerCase();
                const numId = id != null && Number.isFinite(Number(id)) && Number(id) > 0 ? Number(id) : null;

                if (seenCatNames.has(nameKey)) {
                    if (numId) {
                        const existing = normalizedCats.find(c => c.name.toLowerCase() === nameKey);
                        if (existing && (!existing.id || existing.id === existing.name)) {
                            existing.id = numId;
                            seenCatIds.add(numId);
                        }
                    }
                    return;
                }

                seenCatNames.add(nameKey);
                if (numId) seenCatIds.add(numId);

                normalizedCats.push({
                    id: numId ?? cleanName,
                    name: cleanName,
                    category_name: cleanName,
                });
            };

            catList.forEach((c) => {
                const id = Number(c?.id ?? c?.category_id);
                const name = String(c?.name ?? c?.category_name ?? c?.categoryName ?? "").trim();
                registerCategory(id, name);
            });

            // 3. Extract all product categories from the product catalog
            const prods = Array.isArray(overrideProducts) && overrideProducts.length > 0
                ? overrideProducts
                : (Array.isArray(products) && products.length > 0 ? products : []);

            prods.forEach((p) => {
                const id = Number(p?.category_id ?? p?.categoryId ?? p?.category?.id);
                const name = typeof p?.category === "string" && !/^\d+$/.test(p.category.trim())
                    ? p.category.trim()
                    : (p?.category?.name || p?.category_name || p?.categoryName || "");
                if (name) {
                    registerCategory(id, name);
                }
            });

            setCategories(normalizedCats);
            return normalizedCats;
        } catch (err) {
            console.error("Categories API Error:", err);
            setCategories([]);
            return [];
        }
    };

    /* =====================================================
       FETCH WAREHOUSES
    ===================================================== */

    const fetchWarehouses = async () => {
        try {
            const response = await getWarehouses();
            const data = getArrayFromResponse(response);

            if (Array.isArray(data)) {
                setWarehouses(data);
                return data;
            } else {
                setWarehouses([]);
                return [];
            }
        } catch (err) {
            console.error(
                "Warehouses API Error:",
                err
            );

            setWarehouses([]);
            return [];
        }
    };

    /* =====================================================
       FETCH SUPPLIERS
    ===================================================== */

    const fetchSuppliers = async () => {
        try {
            let response = await getSuppliers({ page_size: 100 }).catch(() => getSuppliers().catch(() => null));
            let data = getArrayFromResponse(response);

            if (!Array.isArray(data) || data.length === 0) {
                const altResponse = await supplierService.getAll().catch(() => null);
                const altData = getArrayFromResponse(altResponse);
                if (Array.isArray(altData) && altData.length > 0) {
                    data = altData;
                }
            }

            if (Array.isArray(data)) {
                setSuppliers(data);

                // Resolve product -> supplier relationships from /suppliers/{id}/products (deduplicated by supplier ID)
                const seenSupIds = new Set();
                const activeSuppliers = data.filter((s) => {
                    const sid = Number(s?.id ?? s?.supplier_id);
                    if (!s || s.is_active === false || !Number.isFinite(sid) || sid <= 0) return false;
                    if (seenSupIds.has(sid)) return false;
                    seenSupIds.add(sid);
                    return true;
                });
                if (activeSuppliers.length > 0) {
                    const spIdMap = new Map();
                    const spNameMap = new Map();
                    const spResults = await Promise.allSettled(
                        activeSuppliers.map((s) =>
                            getSupplierProducts(Number(s.id ?? s.supplier_id), { page_size: 100 })
                        )
                    );
                    spResults.forEach((res, idx) => {
                        if (res.status !== "fulfilled" || !res.value) return;
                        const sup = activeSuppliers[idx];
                        const sid = Number(sup?.id ?? sup?.supplier_id);
                        const sName = String(sup?.name || sup?.supplier_name || "").trim();
                        const prodItems = getArrayFromResponse(res.value);
                        if (Array.isArray(prodItems)) {
                            prodItems.forEach((p) => {
                                const pid = Number(p?.product_id ?? p?.productId ?? p?.id ?? p?.product?.id);
                                const pSku = String(p?.sku || p?.product_sku || p?.product?.sku || "").trim().toLowerCase();
                                if (pid > 0) {
                                    if (sid > 0 && !spIdMap.has(pid)) spIdMap.set(pid, sid);
                                    if (sName && !spNameMap.has(pid)) spNameMap.set(pid, sName);
                                }
                                if (pSku) {
                                    const skuKey = `sku:${pSku}`;
                                    if (sid > 0 && !spIdMap.has(skuKey)) spIdMap.set(skuKey, sid);
                                    if (sName && !spNameMap.has(skuKey)) spNameMap.set(skuKey, sName);
                                }
                            });
                        }
                    });
                    setSupplierProductMap(spIdMap);
                    setSupplierProductNameMap(spNameMap);
                }
            } else {
                setSuppliers([]);
            }
        } catch (err) {
            console.error(
                "Suppliers API Error:",
                err
            );

            setSuppliers([]);
        }
    };

    /* =====================================================
       FETCH PURCHASE ORDERS (FOR PRODUCT -> SUPPLIER MAPPING)
    ===================================================== */

    const fetchPurchaseOrders = async () => {
        try {
            const response = await getPurchaseOrders(1, 100);
            const data = getArrayFromResponse(response);

            if (Array.isArray(data)) {
                const idMap = new Map();
                const nameMap = new Map();
                data.forEach((po) => {
                    const sid = Number(po?.supplier_id ?? po?.supplierId ?? po?.supplier?.id ?? po?.supplier);
                    const sName = String(po?.supplier_name || po?.supplierName || po?.supplier?.name || "").trim();
                    const items = po?.items || po?.order_items || po?.purchase_order_items || po?.details || [];
                    if (Array.isArray(items)) {
                        items.forEach((it) => {
                            const pid = Number(it?.product_id ?? it?.productId ?? it?.product?.id);
                            const pSku = String(it?.sku || it?.product_sku || it?.product?.sku || "").trim().toLowerCase();
                            if (pid) {
                                if (sid && !idMap.has(pid)) {
                                    idMap.set(pid, sid);
                                }
                                if (sName && !nameMap.has(pid)) {
                                    nameMap.set(pid, sName);
                                }
                            }
                            if (pSku) {
                                const skuKey = `sku:${pSku}`;
                                if (sid && !idMap.has(skuKey)) idMap.set(skuKey, sid);
                                if (sName && !nameMap.has(skuKey)) nameMap.set(skuKey, sName);
                            }
                        });
                    }
                });
                setPoSupplierMap(idMap);
                setPoSupplierNameMap(nameMap);
            }
        } catch (err) {
            console.error("Purchase Orders API Error:", err);
        }
    };

    /* =====================================================
       FETCH STORES
    ===================================================== */

    const fetchStores = async () => {
        try {
            const response =
                await listStores();

            const data =
                response?.data?.data ??
                response?.data ??
                response?.items ??
                response?.content ??
                response;

            if (Array.isArray(data)) {
                setStores(data);

                console.log(
                    "Stores API Data =>",
                    data
                );
                return data;
            } else {
                setStores([]);
                return [];
            }
        } catch (err) {
            console.error(
                "Stores API Error =>",
                err
            );

            setStores([]);
            return [];
        }
    };

    /* =====================================================
       FETCH INVENTORY DASHBOARD
    ===================================================== */

    const fetchDashboard = async (overrideStoreId = null) => {
        try {
            const targetStoreId = Number(overrideStoreId ?? selectedStoreId);
            const response =
                await inventoryDashboard(Number.isInteger(targetStoreId) && targetStoreId > 0 ? targetStoreId : null);

            const dashboardData =
                response?.data?.data ??
                response?.data ??
                response;

            setDashboard(
                dashboardData
            );
        } catch (err) {
            console.error(
                "Inventory Dashboard API Error =>",
                err
            );

            setDashboard(null);
        }
    };

    /* =====================================================
   FETCH INVENTORY VALUATION
===================================================== */

const fetchValuation = async (overrideStoreId = null) => {
    try {
        const targetStoreId = Number(overrideStoreId ?? selectedStoreId);
        const response = await getInventoryValuation(
            Number.isInteger(targetStoreId) && targetStoreId > 0 ? targetStoreId : null
        );

        console.log(
            "INVENTORY VALUATION RESPONSE =>",
            response
        );

        const valuationData =
            response?.data?.data ??
            response?.data ??
            response;

        const value =
            valuationData?.total_inventory_value ??
            valuationData?.totalInventoryValue ??
            valuationData?.inventory_value ??
            valuationData?.inventoryValue ??
            0;

        const numericValue = Number(value);

        setValuation(
            Number.isFinite(numericValue)
                ? numericValue
                : 0
        );
    } catch (err) {
        console.error(
            "Inventory Valuation API Error =>",
            err
        );

        setValuation(0);
    }
};

const fetchValuationBreakdown = async (overrideStoreId = null) => {
    try {
        setValuationBreakdownLoading(true);
        setValuationBreakdownError("");
        const targetStoreId = Number(overrideStoreId ?? selectedStoreId);
        const response = await getInventoryValuationBreakdown(
            Number.isInteger(targetStoreId) && targetStoreId > 0 ? targetStoreId : null
        );
        const data =
            response?.data && typeof response.data === "object" && !Array.isArray(response.data)
                ? response.data
                : response;
        setValuationBreakdown(data || null);
    } catch (err) {
        console.error("Inventory Valuation Breakdown API Error =>", err);
        setValuationBreakdownError(extractBulkAdjustError(err));
    } finally {
        setValuationBreakdownLoading(false);
    }
};

const fetchNearExpiry = async (days = 30, overrideStoreId = undefined, bypassCache = false) => {
    try {
        setNearExpiryLoading(true);
        setNearExpiryError("");
        const storeInfo = getSelectedStoreInfo(filterWarehouse);
        const resolvedStoreId =
            overrideStoreId !== undefined
                ? overrideStoreId
                : storeInfo.isAll
                  ? null
                  : storeInfo.validStoreId;
        const response = await getNearExpiryInventory(days, resolvedStoreId, bypassCache);
        const body =
            response?.data && typeof response.data === "object" && !Array.isArray(response.data) && !response?.items
                ? response.data
                : response;
        const rawItems = Array.isArray(body?.items)
            ? body.items
            : Array.isArray(body?.near_expiry_items)
              ? body.near_expiry_items
              : Array.isArray(body?.data)
                ? body.data
                : Array.isArray(body)
                  ? body
                  : [];

        const productMap = new Map((products || []).map((p) => [Number(p?.id), p]));
        const normalized = rawItems.map((it) => {
            const matchedProduct = it?.product_id != null ? productMap.get(Number(it.product_id)) : null;
            return {
                inventory_id: it?.inventory_id ?? it?.id ?? null,
                store_id: it?.store_id ?? it?.storeId ?? null,
                store_name: it?.store_name ?? it?.storeName ?? "",
                product_id: it?.product_id ?? it?.productId ?? null,
                product_name: it?.product_name ?? it?.productName ?? it?.name ?? matchedProduct?.name ?? "",
                product_sku: it?.product_sku ?? it?.productSku ?? it?.sku ?? matchedProduct?.sku ?? "",
                category_name:
                    it?.category_name ??
                    it?.categoryName ??
                    (typeof it?.category === "string" ? it.category : it?.category?.name) ??
                    matchedProduct?.category_name ??
                    matchedProduct?.category?.name ??
                    "",
                batch_number: it?.batch_number ?? it?.batchNumber ?? "",
                expiry_date: it?.expiry_date ?? it?.expiryDate ?? null,
                days_until_expiry: it?.days_until_expiry ?? it?.daysUntilExpiry ?? null,
                quantity: it?.quantity ?? it?.available_quantity ?? 0,
                min_stock_level: it?.min_stock_level ?? it?.minStockLevel ?? it?.low_stock_threshold ?? 0,
            };
        });

        const resolvedCount =
            body?.count !== undefined && body?.count !== null && Number.isFinite(Number(body.count))
                ? Number(body.count)
                : normalized.length;

        setNearExpiryItems(normalized);
        setNearExpiryCount(resolvedCount);
    } catch (err) {
        console.error("Near-Expiry Inventory API Error =>", err);
        setNearExpiryError(extractNearExpiryError(err));
        setNearExpiryItems([]);
        setNearExpiryCount(0);
    } finally {
        setNearExpiryLoading(false);
    }
};

    /* =====================================================
       FETCH LOW STOCK
    ===================================================== */

    const fetchLowStock = async (overrideStores = null, overrideWarehouses = null, preloadedData = null) => {
        try {
            setLowStockLoading(true);
            setLowStockError("");

            const currentStores =
                Array.isArray(overrideStores) && overrideStores.length > 0
                    ? overrideStores
                    : stores;
            const currentWarehouses =
                Array.isArray(overrideWarehouses) && overrideWarehouses.length > 0
                    ? overrideWarehouses
                    : warehouses;

            let data = [];

            if (Array.isArray(preloadedData)) {
                data = preloadedData;
            } else {

                const storeInfo = getSelectedStoreInfo(filterWarehouse, currentStores, currentWarehouses);

                if (!storeInfo.isAll && !storeInfo.isStoreAvailable) {
                    setLowStockError(`Store "${storeInfo.storeName}" is inactive or unavailable.`);
                    setLowStockItems([]);
                    setLowStockLoading(false);
                    return;
                }

                if (storeInfo.isAll) {
                    const contextStoreId = Number(selectedStoreId);
                    if (!Number.isFinite(contextStoreId) || contextStoreId <= 0) {
                        setLowStockItems([]);
                        setLowStockLoading(false);
                        return;
                    }
                    const res = await lowStock(contextStoreId);
                    const items = getArrayFromResponse(res);
                    if (Array.isArray(items)) {
                        items.forEach((it) => {
                            data.push({
                                ...it,
                                store_id: it?.store_id ?? contextStoreId,
                            });
                        });
                    }
                } else {
                    const response = await lowStock(storeInfo.validStoreId);
                    data = getArrayFromResponse(response) || [];
                }
            }

            const mergedLowStock =
                data
                    .map((item) => {
                        const productId =
                            Number(
                                item?.product_id
                            );

                        const storeId =
                            Number(
                                item?.store_id
                            );

                        const product =
                            productMap.get(
                                productId
                            );

                        const store =
                            currentStores.find(
                                (s) =>
                                    Number(
                                        s?.id
                                    ) ===
                                    storeId
                            ) ||
                            currentWarehouses.find(
                                (w) =>
                                    Number(w?.id) === storeId ||
                                    Number(w?.store_id) === storeId
                            );

                        const categoryId =
                            product?.category_id ??
                            product?.categoryId ??
                            item?.category_id ??
                            item?.categoryId ??
                            (typeof product?.category === "object" && product?.category?.id ? Number(product.category.id) : null) ??
                            (typeof item?.category === "object" && item?.category?.id ? Number(item.category.id) : null) ??
                            (typeof product?.category === "number" ? product.category : null) ??
                            (typeof item?.category === "number" ? item.category : null) ??
                            (typeof product?.category === "string" && /^\d+$/.test(product.category.trim()) ? Number(product.category.trim()) : null) ??
                            (typeof item?.category === "string" && /^\d+$/.test(item.category.trim()) ? Number(item.category.trim()) : null) ??
                            null;

                        const categoryObj = categories.find(
                            (c) =>
                                (categoryId !== null && Number(c?.id) === Number(categoryId)) ||
                                (product?.category && typeof product.category === "string" && String(c?.name).trim().toLowerCase() === product.category.trim().toLowerCase()) ||
                                (item?.category && typeof item.category === "string" && String(c?.name).trim().toLowerCase() === item.category.trim().toLowerCase()) ||
                                (product?.category_name && String(c?.name).trim().toLowerCase() === String(product.category_name).trim().toLowerCase()) ||
                                (item?.category_name && String(c?.name).trim().toLowerCase() === String(item.category_name).trim().toLowerCase())
                        );

                        let resolvedCategory =
                            categoryObj?.name ||
                            categoryObj?.category_name ||
                            (typeof product?.category === "string" && !/^\d+$/.test(product.category.trim()) ? product.category.trim() : null) ||
                            (typeof item?.category === "string" && !/^\d+$/.test(item.category.trim()) ? item.category.trim() : null) ||
                            product?.category_name ||
                            product?.categoryName ||
                            item?.category_name ||
                            item?.categoryName ||
                            (typeof product?.category === "object" ? (product?.category?.name || product?.category?.category_name) : null) ||
                            (typeof item?.category === "object" ? (item?.category?.name || item?.category?.category_name) : null) ||
                            (categoryId ? `Category #${categoryId}` : "");

                        if (!resolvedCategory || resolvedCategory.trim() === "" || resolvedCategory === "—" || resolvedCategory === "-") {
                            resolvedCategory = "—";
                        }

                        const itemSku = String(item?.sku || item?.product_sku || product?.sku || "").trim();

                        const supplierId =
                            (item?.supplier_id && Number(item.supplier_id) > 0 ? Number(item.supplier_id) : null) ??
                            (item?.supplierId && Number(item.supplierId) > 0 ? Number(item.supplierId) : null) ??
                            (product?.supplier_id && Number(product.supplier_id) > 0 ? Number(product.supplier_id) : null) ??
                            (product?.supplierId && Number(product.supplierId) > 0 ? Number(product.supplierId) : null) ??
                            (Array.isArray(product?.suppliers) && Number(product.suppliers[0]?.id ?? product.suppliers[0]?.supplier_id) > 0
                                ? Number(product.suppliers[0]?.id ?? product.suppliers[0]?.supplier_id)
                                : null) ??
                            (Array.isArray(item?.suppliers) && Number(item.suppliers[0]?.id ?? item.suppliers[0]?.supplier_id) > 0
                                ? Number(item.suppliers[0]?.id ?? item.suppliers[0]?.supplier_id)
                                : null) ??
                            (Number.isFinite(productId) && supplierProductMap.get(productId) ? Number(supplierProductMap.get(productId)) : null) ??
                            (itemSku && supplierProductMap.get(`sku:${itemSku.toLowerCase()}`) ? Number(supplierProductMap.get(`sku:${itemSku.toLowerCase()}`)) : null) ??
                            (Number.isFinite(productId) && poSupplierMap.get(productId) ? Number(poSupplierMap.get(productId)) : null) ??
                            (itemSku && poSupplierMap.get(`sku:${itemSku.toLowerCase()}`) ? Number(poSupplierMap.get(`sku:${itemSku.toLowerCase()}`)) : null) ??
                            (typeof item?.supplier === "number" && item.supplier > 0 ? item.supplier : null) ??
                            (typeof product?.supplier === "number" && product.supplier > 0 ? product.supplier : null) ??
                            (typeof item?.supplier === "object" && Number(item?.supplier?.id) > 0 ? Number(item.supplier.id) : null) ??
                            (typeof product?.supplier === "object" && Number(product?.supplier?.id) > 0 ? Number(product.supplier.id) : null) ??
                            null;

                        const supplierObj = suppliers.find(
                            (s) =>
                                (supplierId !== null && Number(s?.id ?? s?.supplier_id) === Number(supplierId)) ||
                                (item?.supplier_name && String(s?.name || s?.supplier_name || "").trim().toLowerCase() === String(item.supplier_name).trim().toLowerCase()) ||
                                (product?.supplier_name && String(s?.name || s?.supplier_name || "").trim().toLowerCase() === String(product.supplier_name).trim().toLowerCase())
                        );

                        const resolvedSupplier =
                            supplierObj?.name ||
                            supplierObj?.supplier_name ||
                            (Number.isFinite(productId) && supplierProductNameMap ? supplierProductNameMap.get(productId) : null) ||
                            (itemSku && supplierProductNameMap ? supplierProductNameMap.get(`sku:${itemSku.toLowerCase()}`) : null) ||
                            (Number.isFinite(productId) && poSupplierNameMap ? poSupplierNameMap.get(productId) : null) ||
                            (itemSku && poSupplierNameMap ? poSupplierNameMap.get(`sku:${itemSku.toLowerCase()}`) : null) ||
                            (Array.isArray(product?.suppliers) ? (product.suppliers[0]?.name || product.suppliers[0]?.supplier_name) : null) ||
                            (Array.isArray(item?.suppliers) ? (item.suppliers[0]?.name || item.suppliers[0]?.supplier_name) : null) ||
                            (typeof product?.supplier === "string" && product.supplier.trim() ? product.supplier.trim() : null) ||
                            product?.supplier?.name ||
                            product?.supplier?.supplier_name ||
                            (typeof product?.supplier_name === "string" && product.supplier_name.trim() ? product.supplier_name.trim() : null) ||
                            (typeof product?.supplierName === "string" && product.supplierName.trim() ? product.supplierName.trim() : null) ||
                            (typeof item?.supplier === "string" && item.supplier.trim() ? item.supplier.trim() : null) ||
                            item?.supplier?.name ||
                            item?.supplier?.supplier_name ||
                            (typeof item?.supplier_name === "string" && item.supplier_name.trim() ? item.supplier_name.trim() : null) ||
                            (typeof item?.supplierName === "string" && item.supplierName.trim() ? item.supplierName.trim() : null) ||
                            "";

                        if (!product) {
                            return {
                                ...item,

                                name: `Product #${productId}`,
                                product_name: `Product #${productId}`,
                                sku: `PRODUCT-${productId}`,

                                product_id: productId,

                                price: Number(
                                    item?.price ??
                                    item?.selling_price ??
                                    item?.sellingPrice ??
                                    0
                                ),

                                costPrice: Number(
                                    item?.cost_price ??
                                    item?.costPrice ??
                                    item?.unit_cost ??
                                    0
                                ),

                                barcode:
                                    item?.barcode ||
                                    item?.bar_code ||
                                    item?.barCode ||
                                    "",

                                category: resolvedCategory,
                                category_id: categoryObj?.id ?? categoryId,

                                brand:
                                    item?.brand || "",

                                image_url:
                                    item?.image_url || "",

                                supplier_name: resolvedSupplier,
                                supplier_id: supplierObj?.id ?? supplierId,

                                store_id: storeId,

                                store_name:
                                    store?.name ||
                                    store?.store_name ||
                                    store?.storeName ||
                                    (storeId ? `Store #${storeId}` : "-"),
                            };
                        }

                        const productName =
                            String(
                                product?.name ||
                                    ""
                            ).trim();

                        const productSku =
                            String(
                                product?.sku ||
                                    ""
                            ).trim();

                        return {
                            ...item,

                            name:
                                productName ||
                                `Product #${productId}`,

                            product_name:
                                productName ||
                                `Product #${productId}`,

                            sku:
                                productSku ||
                                `PRODUCT-${productId}`,

                            product_id:
                                productId,

                            category: resolvedCategory,
                            category_id: categoryObj?.id ?? categoryId,

                            supplier_name: resolvedSupplier,
                            supplier_id: supplierObj?.id ?? supplierId,

                            store_id:
                                storeId,

                            store_name:
                                store?.name ||
                                store?.store_name ||
                                store?.storeName ||
                                (storeId ? `Store #${storeId}` : "-"),
                        };
                    })
                    .filter(Boolean);

            setLowStockItems(
                mergedLowStock
            );
        } catch (err) {
            console.error(
                "LOW STOCK API ERROR:",
                err
            );

            setLowStockError(
                "Failed to load low stock items"
            );
        } finally {
            setLowStockLoading(false);
        }
    };

    /* =====================================================
       FETCH RECENT STOCK MOVEMENTS
    ===================================================== */
    const fetchMovements = async (overrideStores = null, overrideWarehouses = null) => {
        try {
            setMovementsLoading(true);
            setMovementsError("");

            const currentStores =
                Array.isArray(overrideStores) && overrideStores.length > 0
                    ? overrideStores
                    : stores;
            const currentWarehouses =
                Array.isArray(overrideWarehouses) && overrideWarehouses.length > 0
                    ? overrideWarehouses
                    : warehouses;

            const storeInfo = getSelectedStoreInfo(filterWarehouse, currentStores, currentWarehouses);

            if (!storeInfo.isAll && !storeInfo.isStoreAvailable) {
                setMovementsError(`Store "${storeInfo.storeName}" is inactive or unavailable.`);
                setMovements([]);
                setMovementsLoading(false);
                return;
            }

            const validStoreId = storeInfo.validStoreId;

            if (!validStoreId || Number.isNaN(validStoreId) || validStoreId <= 0) {
                setMovements([]);
                setMovementsLoading(false);
                return;
            }

            const response = await listMovements(validStoreId);

            console.log(
                "INVENTORY MOVEMENTS RESPONSE =>",
                response
            );

            const data = getArrayFromResponse(response);

            if (!Array.isArray(data)) {
                setMovements([]);
                return;
            }

            const recentMovements = data
                .filter((movement) =>
                    Number(movement?.store_id ?? movement?.storeId) === validStoreId
                )
                .slice(0, 10)
                .map((movement) => {
                    const product = productMap.get(
                        Number(movement?.product_id)
                    );

                    const store = currentStores.find(
                        (item) =>
                            Number(item?.id ?? item?.store_id) ===
                            Number(movement?.store_id ?? movement?.storeId)
                    );

                    return {
                        ...movement,
                        product_name:
                            product?.name ||
                            product?.product_name ||
                            `Product #${movement?.product_id}`,
                        sku: product?.sku || "",
                        store_name:
                            store?.name ||
                            store?.store_name ||
                            `Store #${movement?.store_id ?? movement?.storeId}`,
                    };
                });

            setMovements(recentMovements);
        } catch (err) {
            console.error(
                "INVENTORY MOVEMENTS API ERROR =>",
                err
            );

            setMovements([]);
            setMovementsError(
                "Failed to load stock movements"
            );
        } finally {
            setMovementsLoading(false);
        }
    };

    /* =====================================================
       INITIAL LOAD (RUNS ONCE PER STOCK CLICK)
    ===================================================== */

    useEffect(() => {
        if (initialLoadRef.current) return;
        initialLoadRef.current = true;

        const loadInitialData = async () => {
            const [
                storesRes,
                warehousesRes,
                productsRes,
            ] = await Promise.allSettled([
                fetchStores(),
                fetchWarehouses(),
                fetchProducts(),
                fetchSuppliers(),
                fetchPurchaseOrders(),
                fetchDashboard(),
                fetchValuation(),
                fetchValuationBreakdown(),
                getInventoryExpiry(selectedStoreId),
                fetchNearExpiry(30),
            ]);

            const storeData = storesRes.status === "fulfilled" && Array.isArray(storesRes.value) ? storesRes.value : [];
            const warehouseData = warehousesRes.status === "fulfilled" && Array.isArray(warehousesRes.value) ? warehousesRes.value : [];
            const productData = productsRes.status === "fulfilled" && Array.isArray(productsRes.value) ? productsRes.value : [];

            await fetchCategories(productData.length > 0 ? productData : null);

            await Promise.allSettled([
                fetchInventory(storeData, warehouseData, false, productData),
                fetchLowStock(storeData, warehouseData),
                fetchMovements(storeData, warehouseData),
            ]);
        };

        loadInitialData();
        if (searchParams.get("view") === "near_expiry") {
            setNearExpiryModalOpen(true);
            fetchNearExpiry(30, undefined, true);
        }
    }, []);

    const isInitialStoreMountRef = useRef(true);
    useEffect(() => {
        if (isInitialStoreMountRef.current) {
            isInitialStoreMountRef.current = false;
            return;
        }
        if (selectedStoreId) {
            fetchDashboard(selectedStoreId);
            fetchInventory();
            fetchLowStock();
            fetchMovements();
            fetchNearExpiry(30, selectedStoreId);
            getInventoryExpiry(selectedStoreId);
            fetchValuation(selectedStoreId);
            fetchValuationBreakdown(selectedStoreId);
        }
    }, [selectedStoreId]);

    /* =====================================================
       RE-ENRICH INVENTORY IN-MEMORY AFTER METADATA UPDATES
       (ZERO NETWORK CALLS / PREVENTS DUPLICATE API CALLS)
    ===================================================== */
    useEffect(() => {
        if (rawInventoryRef.current) {
            fetchInventory(null, null, true);
        }
    }, [products, stores, warehouses, categories, suppliers, poSupplierMap, poSupplierNameMap, supplierProductMap, supplierProductNameMap, lowStockItems]);

    /* =====================================================
       FILTER CHANGES (WAREHOUSE / CATEGORY / STATUS / SEARCH)
    ===================================================== */
    const prevFiltersKeyRef = useRef(null);

    useEffect(() => {
        const currentKey = `${filterWarehouse}|${filterCat}|${filterStatus}|${search}`;
        if (prevFiltersKeyRef.current === null || prevFiltersKeyRef.current === currentKey) {
            prevFiltersKeyRef.current = currentKey;
            isInitialMountRef.current = false;
            return;
        }
        prevFiltersKeyRef.current = currentKey;

        const timer = setTimeout(() => {
            setPage(1);
            const warehouseChanged = prevWarehouseFilterRef.current !== filterWarehouse;
            const searchChanged = prevSearchRef.current !== search;
            prevSearchRef.current = search;

            if (warehouseChanged) {
                prevWarehouseFilterRef.current = filterWarehouse;
                fetchInventory();
                fetchLowStock();
                fetchMovements();
                fetchNearExpiry(30);
            } else if (!rawInventoryRef.current || searchChanged) {
                fetchInventory();
            }
        }, search ? 250 : 0);

        return () => clearTimeout(timer);
    }, [filterWarehouse, filterCat, filterStatus, search]);

    /* =====================================================
       REFRESH ALL INVENTORY DATA
    ===================================================== */

    const handleRefresh = async () => {
        try {
            setLoading(true);
            await Promise.allSettled([
                fetchStores(),
                fetchWarehouses(),
                fetchProducts(),
                fetchCategories(null, true),
                fetchSuppliers(),
                fetchPurchaseOrders(),
                fetchDashboard(),
                fetchValuation(),
                fetchValuationBreakdown(),
                getInventoryExpiry(selectedStoreId),
                fetchNearExpiry(30),
            ]);
            await Promise.allSettled([
                fetchInventory(null, null, false),
                fetchLowStock(),
                fetchMovements(),
            ]);
        } catch (err) {
            console.error("Refresh error =>", err);
        } finally {
            setLoading(false);
        }
    };

    /* =====================================================
       SEARCH
    ===================================================== */

    const handleSearch = () => {
        setPage(1);
        fetchInventory();
    };

    /* =====================================================
       FILTER
    ===================================================== */

    const baseFiltered = useMemo(() => {
        return inventory.filter((item) => {
            const name = item?.name || "";
            const sku = item?.sku || "";
            const searchValue = search.toLowerCase().trim();

            const matchSearch =
                !searchValue ||
                String(name).toLowerCase().includes(searchValue) ||
                String(sku).toLowerCase().includes(searchValue);

            const selectedWhFromList = warehouses.find(
                (w) =>
                    String(w?.id) === String(filterWarehouse) ||
                    String(w?.name).trim().toLowerCase() === String(filterWarehouse).trim().toLowerCase()
            );
            const selectedStoreFromList = !selectedWhFromList
                ? stores.find(
                      (s) =>
                          String(s?.id ?? s?.store_id) === String(filterWarehouse) ||
                          String(s?.name).trim().toLowerCase() === String(filterWarehouse).trim().toLowerCase()
                  )
                : null;

            const hasValidItemWarehouseId =
                item?.warehouse_id != null &&
                String(item.warehouse_id).trim() !== "" &&
                Number(item.warehouse_id) > 0;

            const matchWarehouse =
                filterWarehouse === "All Warehouses" ||
                (selectedWhFromList
                    ? (hasValidItemWarehouseId && String(item.warehouse_id) === String(selectedWhFromList.id)) ||
                      (!hasValidItemWarehouseId &&
                          selectedWhFromList.store_id != null &&
                          String(item?.store_id ?? "") === String(selectedWhFromList.store_id)) ||
                      (selectedWhFromList.name &&
                          String(item?.warehouse_name ?? "").trim().toLowerCase() ===
                              String(selectedWhFromList.name).trim().toLowerCase()) ||
                      (!hasValidItemWarehouseId &&
                          selectedWhFromList.store_name &&
                          String(item?.store_name ?? "").trim().toLowerCase() ===
                              String(selectedWhFromList.store_name).trim().toLowerCase())
                    : String(item?.store_id ?? "") === String(filterWarehouse) ||
                      (selectedStoreFromList?.id != null &&
                          String(item?.store_id ?? "") === String(selectedStoreFromList.id)) ||
                      (selectedStoreFromList?.name &&
                          String(item?.store_name ?? "").trim().toLowerCase() ===
                              String(selectedStoreFromList.name).trim().toLowerCase()));

            const selectedCatObj = categories.find(
                (c) =>
                    String(c?.id) === String(filterCat) ||
                    String(c?.name).trim().toLowerCase() === String(filterCat).trim().toLowerCase()
            );

            const resolvedItemCatId =
                item?.category_id ??
                item?.categoryId ??
                (typeof item?.category === "object" ? item?.category?.id ?? item?.category?.category_id : null) ??
                item?.product?.category_id ??
                null;
            const itemCatId = resolvedItemCatId != null ? String(resolvedItemCatId).trim() : "";
            const itemCategoryStr = String(
                (typeof item?.category === "object"
                    ? item?.category?.name || item?.category?.category_name
                    : item?.category) ||
                    item?.category_name ||
                    item?.categoryName ||
                    ""
            )
                .trim()
                .toLowerCase();

            const filterCatStr = String(filterCat).trim();
            const filterCatLower = filterCatStr.toLowerCase();

            const matchCat =
                filterCat === "All Categories" ||
                (itemCatId && itemCatId === filterCatStr) ||
                (selectedCatObj && itemCatId && Number.isFinite(Number(selectedCatObj.id)) && Number.isFinite(Number(itemCatId)) && Number(selectedCatObj.id) === Number(itemCatId)) ||
                (selectedCatObj && itemCatId && String(selectedCatObj.id) === itemCatId) ||
                (selectedCatObj && itemCategoryStr && itemCategoryStr === String(selectedCatObj.name).trim().toLowerCase()) ||
                (itemCategoryStr && itemCategoryStr === filterCatLower);

            const selectedSupplierObj = suppliers.find(
                (s) =>
                    String(s?.id) === String(filterSupplier) ||
                    String(s?.name).trim().toLowerCase() === String(filterSupplier).trim().toLowerCase()
            );

            const itemSupplierName = String(
                item?.supplier_name ||
                    item?.supplierName ||
                    (typeof item?.supplier === "string" ? item.supplier : "") ||
                    (typeof item?.supplier === "object" ? item?.supplier?.name || item?.supplier?.supplier_name : "") ||
                    ""
            )
                .trim()
                .toLowerCase();

            const itemSupplierId =
                item?.supplier_id != null
                    ? String(item.supplier_id)
                    : typeof item?.supplier === "number"
                      ? String(item.supplier)
                      : typeof item?.supplier === "object" && item?.supplier?.id != null
                        ? String(item.supplier.id)
                        : "";

            const matchSupplier =
                filterSupplier === "All Suppliers" ||
                (itemSupplierId && itemSupplierId === String(filterSupplier)) ||
                (selectedSupplierObj && itemSupplierId && itemSupplierId === String(selectedSupplierObj.id)) ||
                (selectedSupplierObj && itemSupplierName && itemSupplierName === String(selectedSupplierObj.name).trim().toLowerCase()) ||
                (itemSupplierName && itemSupplierName === String(filterSupplier).trim().toLowerCase());

            const createdDate = item?.created_at ? item.created_at.split("T")[0] : "";
            const matchDate = !filterDate || createdDate === filterDate;

            return matchSearch && matchWarehouse && matchCat && matchSupplier && matchDate;
        });
    }, [inventory, search, filterWarehouse, filterCat, filterSupplier, filterDate, warehouses, stores, categories, suppliers]);

    const isItemExpired = useCallback((item) => {
        const rawDate =
            item?.expiry_date ||
            item?.expiryDate ||
            item?.expiry ||
            null;
        if (!rawDate) return false;
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const dateOnly = String(rawDate).split("T")[0];
        const parts = dateOnly.split("-");
        let expiry;
        if (parts.length === 3 && parts[0].length === 4) {
            expiry = new Date(
                Number(parts[0]),
                Number(parts[1]) - 1,
                Number(parts[2])
            );
        } else {
            expiry = new Date(rawDate);
        }
        if (Number.isNaN(expiry.getTime())) return false;
        expiry.setHours(0, 0, 0, 0);
        return expiry < today;
    }, []);

    const latestMovementTsMap = useMemo(() => {
        const map = new Map();
        (movements || []).forEach((m) => {
            const pid = Number(m?.product_id ?? m?.productId);
            const sid = Number(m?.store_id ?? m?.storeId);
            const rawTs = m?.updated_at || m?.created_at || m?.timestamp || m?.date;
            const ts = rawTs ? Date.parse(rawTs) : NaN;
            if (!Number.isFinite(ts) || !Number.isFinite(pid)) return;
            const key = Number.isFinite(sid) ? `${pid}-${sid}` : `pid-${pid}`;
            const prev = map.get(key) || 0;
            if (ts > prev) map.set(key, ts);
        });
        return map;
    }, [movements]);

    const getItemActivityTimestamp = useCallback(
        (item) => {
            const candidates = [
                item?.updated_at,
                item?.updatedAt,
                item?.last_updated,
                item?.lastUpdated,
                item?.modified_at,
                item?.modifiedAt,
                item?.last_movement_at,
                item?.lastMovementAt,
                item?.created_at,
                item?.createdAt,
                item?.product?.updated_at,
                item?.product?.created_at,
            ];
            let maxTs = 0;
            for (const raw of candidates) {
                if (!raw) continue;
                const parsed = Date.parse(raw);
                if (Number.isFinite(parsed) && parsed > maxTs) {
                    maxTs = parsed;
                }
            }
            const pid = Number(item?.product_id ?? item?.productId);
            const sid = Number(item?.store_id ?? item?.storeId);
            if (Number.isFinite(pid)) {
                const movTs =
                    (Number.isFinite(sid) ? latestMovementTsMap.get(`${pid}-${sid}`) : 0) ||
                    latestMovementTsMap.get(`pid-${pid}`) ||
                    0;
                if (movTs > maxTs) maxTs = movTs;
            }
            return maxTs;
        },
        [latestMovementTsMap]
    );

    const filtered = useMemo(() => {
        const effectiveStatusFilter =
            filterStatus !== "All"
                ? filterStatus
                : activeTab !== "All Items"
                  ? activeTab
                  : "All";

        const result =
            effectiveStatusFilter === "All"
                ? baseFiltered
                : effectiveStatusFilter === "Expired"
                  ? baseFiltered.filter((item) => isItemExpired(item))
                  : effectiveStatusFilter === "Low Stock"
                    ? baseFiltered.filter((item) => {
                        if (isItemExpired(item)) return false;
                        const label = stockStatus(item).label;
                        return label === "Low Stock" || label === "At Reorder";
                      })
                    : effectiveStatusFilter === "In Stock"
                      ? baseFiltered.filter((item) => !isItemExpired(item) && stockStatus(item).label === "In Stock")
                      : baseFiltered.filter((item) => stockStatus(item).label === effectiveStatusFilter);

        return [...result].sort((a, b) => {
            const tsDiff = getItemActivityTimestamp(b) - getItemActivityTimestamp(a);
            if (tsDiff !== 0) return tsDiff;
            const idB = Number(b?.id ?? b?.inventory_id ?? 0) || 0;
            const idA = Number(a?.id ?? a?.inventory_id ?? 0) || 0;
            return idB - idA;
        });
    }, [baseFiltered, filterStatus, activeTab, isItemExpired, getItemActivityTimestamp]);

    const filterCategories = useMemo(() => {
        if (!Array.isArray(inventory) || inventory.length === 0) {
            return categories;
        }
        const usedIds = new Set();
        const usedNames = new Set();
        inventory.forEach((item) => {
            if (item?.category_id != null && String(item.category_id).trim() !== "") {
                usedIds.add(String(item.category_id).trim());
            }
            const catName = String(item?.category || item?.category_name || "").trim();
            if (catName && catName !== "—" && catName !== "-") {
                usedNames.add(catName.toLowerCase());
            }
        });
        const matched = (categories || []).filter((c) => {
            const cid = c?.id != null ? String(c.id).trim() : "";
            const cname = String(c?.name || c?.category_name || "").trim().toLowerCase();
            return (cid && usedIds.has(cid)) || (cname && usedNames.has(cname));
        });
        return matched.length > 0 ? matched : categories;
    }, [inventory, categories]);

    /* =====================================================
       EXPORT INVENTORY DATA (CSV)
    ===================================================== */
    const handleExportInventory = () => {
        const dataToExport = Array.isArray(filtered) && filtered.length > 0 ? filtered : inventory;
        if (!dataToExport || dataToExport.length === 0) {
            setError("No inventory data available to export.");
            return;
        }

        const headers = [
            "Product Name",
            "SKU",
            "Category",
            "Warehouse",
            "Supplier",
            "Stock Status",
            "Available Quantity",
            "Unit",
            "Created Date",
        ];

        const rows = dataToExport.map((item) => [
            `"${String(item?.name || item?.product_name || "").replace(/"/g, '""')}"`,
            `"${String(item?.sku || "").replace(/"/g, '""')}"`,
            `"${String(item?.category_name || item?.category || "").replace(/"/g, '""')}"`,
            `"${String(item?.warehouse_name || item?.store_name || "").replace(/"/g, '""')}"`,
            `"${String(item?.supplier_name || item?.supplierName || "").replace(/"/g, '""')}"`,
            `"${String(item?.stock_status || item?.status || "").replace(/"/g, '""')}"`,
            Number(item?.available_quantity ?? item?.quantity ?? 0),
            `"${String(item?.unit || "Pcs").replace(/"/g, '""')}"`,
            `"${String(item?.created_at || item?.created_date || item?.createdDate || "").slice(0, 10)}"`,
        ]);

        const csvContent =
            "data:text/csv;charset=utf-8," +
            [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");

        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `inventory_export_${new Date().toISOString().slice(0, 10)}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    /* =====================================================
       PAGINATION
    ===================================================== */

    const hasClientOnlyFilters =
        Boolean(search && search.trim()) ||
        (filterCat && filterCat !== "All Categories" && filterCat !== "all") ||
        (filterStatus && filterStatus !== "All Status" && filterStatus !== "all") ||
        (activeTab && activeTab !== "all");

    const effectiveTotalItems =
        filtered.length === 0
            ? 0
            : !hasClientOnlyFilters && serverTotalItems != null && serverTotalItems > filtered.length
              ? serverTotalItems
              : filtered.length;

    const totalPages =
        Math.ceil(
            effectiveTotalItems /
                pageSize
        ) || 1;

    const paginated =
        filtered.slice(
            (page - 1) *
                pageSize,
            page * pageSize
        );

    /* =====================================================
       RESET PAGE
    ===================================================== */

    useEffect(() => {
        setPage(1);
    }, [
        search,
        filterCat,
        filterStatus,
        filterWarehouse,
        filterSupplier,
        filterDate,
        activeTab,
    ]);

    /* =====================================================
       STOCK UPDATE

       SUPPORTS:

       1. stock-in
       2. stock-out
       3. transfer
       4. adjustment
    ===================================================== */

    const handleStockUpdate =
        async (
            item,
            selectedProduct,
            fromStore,
            toStore,
            action,
            delta,
            reason,
            adjustmentType,
            notes,
            expiryDate
        ) => {
            let payload;

            /* =================================================
               TRANSFER
            ================================================= */
if (action === "transfer") {
    payload = {
        from_store_id: Number(fromStore),
        to_store_id: Number(toStore),
        product_id: Number(selectedProduct),
        quantity: Number(delta),
        notes: (typeof notes === "string" && notes.trim()) ? notes.trim() : (reason && reason !== "Purchase" ? reason : "Stock transfer"),
    };
}
            
            /* =================================================
               ADJUSTMENT

               POST
               /api/v1/inventory/adjustment

               Body:

               {
                 "store_id": 8,
                 "product_id": 21,
                 "quantity": 5,
                 "adjustment_type": "increase",
                 "reason": "Stock correction"
               }
            ================================================= */

            else if (
                action ===
                "adjustment"
            ) {
                payload = {
                    store_id:
                        Number(
                            fromStore
                        ),

                    product_id:
                        Number(
                            selectedProduct
                        ),

                    quantity:
                        Number(delta),

                    adjustment_type:
                        adjustmentType ===
                        "decrease"
                            ? "decrease"
                            : "increase",

                    reason:
                        notes ||
                        reason ||
                        "Stock correction",
                };
            }

            /* =================================================
               STOCK IN / STOCK OUT
            ================================================= */

           else {
    payload = {
        store_id: Number(fromStore),

        product_id: Number(selectedProduct),

        quantity: Number(delta),

        notes: notes || reason,

        ...(action === "add" && expiryDate
            ? {
                  expiry_date: expiryDate,
              }
            : {}),
    };
} 

    

            console.log(
                "FINAL STOCK PAYLOAD =>",
                payload
            );

            try {
                /* =================================================
                   STOCK IN
                ================================================= */

                if (
                    action === "add"
                ) {
                    if (!Number.isSafeInteger(payload.store_id) || payload.store_id <= 0) {
                        setModalError("Please select a valid store.");
                        setSubmitting(false);
                        return;
                    }
                    if (!Number.isSafeInteger(payload.product_id) || payload.product_id <= 0) {
                        setModalError("Please select a valid product.");
                        setSubmitting(false);
                        return;
                    }
                    if (!Number.isFinite(payload.quantity) || payload.quantity <= 0) {
                        setModalError("Please enter a valid quantity greater than 0.");
                        setSubmitting(false);
                        return;
                    }
                    await stockIn(
                        payload
                    );
                }

                /* =================================================
                   STOCK OUT
                ================================================= */

                else if (
                    action ===
                    "remove"
                ) {
                    await stockOut(
                        payload
                    );
                }

                /* =================================================
                   ADJUSTMENT
                ================================================= */

                else if (
                    action ===
                    "adjustment"
                ) {
                    console.log(
                        "ADJUSTMENT API PAYLOAD =>",
                        payload
                    );

                    const adjustmentResponse =
                        await adjustInventory(
                            payload
                        );

                    console.log(
                        "ADJUSTMENT API RESPONSE =>",
                        adjustmentResponse
                    );

                    const adjData =
                        adjustmentResponse?.data &&
                        typeof adjustmentResponse.data === "object" &&
                        !Array.isArray(adjustmentResponse.data)
                            ? adjustmentResponse.data
                            : adjustmentResponse;

                    if (adjData && typeof adjData === "object") {
                        const resStoreId = Number(adjData.store_id ?? payload.store_id);
                        const resProductId = Number(adjData.product_id ?? payload.product_id);
                        const resNewStock = Number(adjData.new_stock);
                        const resPrevStock = adjData.previous_stock;
                        const resQty = adjData.quantity ?? payload.quantity;

                        if (Number.isFinite(resNewStock)) {
                            setInventory((prev) =>
                                prev.map((inv) => {
                                    const invStoreId = Number(inv?.store_id ?? inv?.storeId);
                                    const invProdId = Number(inv?.product_id ?? inv?.productId ?? inv?.product?.id);
                                    if (invStoreId === resStoreId && invProdId === resProductId) {
                                        return {
                                            ...inv,
                                            quantity: resNewStock,
                                            stock: resNewStock,
                                            current_stock: resNewStock,
                                            available_stock: resNewStock,
                                        };
                                    }
                                    return inv;
                                })
                            );
                        }

                        const detailsParts = [];
                        if (resPrevStock !== undefined && resPrevStock !== null) {
                            detailsParts.push(`Previous: ${resPrevStock}`);
                        }
                        if (resQty !== undefined && resQty !== null) {
                            detailsParts.push(`Adjusted: ${resQty}`);
                        }
                        if (Number.isFinite(resNewStock)) {
                            detailsParts.push(`New Stock: ${resNewStock}`);
                        }
                        const refText = adjData.reference ? ` (${adjData.reference})` : "";
                        setStockSuccessMsg(
                            `Inventory adjusted successfully${refText}${detailsParts.length ? ` — ${detailsParts.join(" | ")}` : ""}`
                        );
                        setTimeout(() => setStockSuccessMsg(""), 6000);
                    }
                }

                /* =================================================
                   PURCHASE
                ================================================= */

                else if (
                    action ===
                    "purchase"
                ) {
                    alert(
                        "Purchase Order feature is under development"
                    );

                    return;
                }

                /* =================================================
                   TRANSFER
                ================================================= */

                else if (
                    action ===
                    "transfer"
                ) {
                    await transferStock(
                        payload
                    );
                }

                /* =================================================
                   REFRESH AFTER SUCCESS
                ================================================= */

                clearInventoryCache();
                rawInventoryRef.current = null;
                setPage(1);
                await Promise.allSettled([
                    fetchInventory(null, null, false),
                    fetchDashboard(),
                    fetchValuation(),
                    fetchMovements(),
                    fetchLowStock(),
                ]);
            } catch (err) {
                console.error(
                    "FULL STOCK UPDATE ERROR =>",
                    err
                );

                console.error(
                    "ERROR RESPONSE =>",
                    err?.response
                );

                console.error(
                    "ERROR STATUS =>",
                    err?.response?.status
                );

                console.error(
                    "ERROR DATA =>",
                    err?.response?.data
                );

                throw err;
            }
        };

    /* =====================================================
       CALCULATED KPI FALLBACK
    ===================================================== */

    const hasBaseFilter = Boolean(
        search.trim() ||
            filterWarehouse !== "All Warehouses" ||
            filterCat !== "All Categories" ||
            filterSupplier !== "All Suppliers" ||
            filterDate
    );

    const uniqueFilteredProductCount = useMemo(() => {
        const ids = new Set();
        (baseFiltered || []).forEach((item) => {
            const key =
                item?.product_id ??
                item?.productId ??
                (item?.sku ? `sku:${item.sku}` : null) ??
                item?.id;
            if (key != null && String(key).trim() !== "") {
                ids.add(String(key).trim());
            }
        });
        return ids.size;
    }, [baseFiltered]);

    const totalItems = useMemo(
        () =>
            (baseFiltered || []).reduce(
                (sum, item) => sum + getItemStock(item),
                0
            ),
        [baseFiltered]
    );

    const filteredValuation = useMemo(
        () =>
            (baseFiltered || []).reduce((sum, item) => {
                const qty = getItemStock(item);
                const unitCost = Number(
                    item?.cost_price ??
                        item?.costPrice ??
                        item?.purchase_price ??
                        item?.unit_cost ??
                        0
                );
                return sum + (Number.isFinite(unitCost) && unitCost > 0 ? qty * unitCost : 0);
            }, 0),
        [baseFiltered]
    );

    const lowStockCount = useMemo(
        () =>
            (baseFiltered || []).filter(
                (item) => !isItemExpired(item) && stockStatus(item).label === "Low Stock"
            ).length,
        [baseFiltered]
    );

    const atReorderCount = useMemo(
        () =>
            (baseFiltered || []).filter(
                (item) => !isItemExpired(item) && stockStatus(item).label === "At Reorder"
            ).length,
        [baseFiltered]
    );

    const outOfStockCount = useMemo(
        () =>
            (baseFiltered || []).filter(
                (item) => !isItemExpired(item) && stockStatus(item).label === "Out of Stock"
            ).length,
        [baseFiltered]
    );

    /* =====================================================
       DASHBOARD KPI HELPERS
    ===================================================== */

    const getDashboardNumber =
        (...keys) => {
            if (
                !dashboard ||
                typeof dashboard !==
                    "object"
            ) {
                return null;
            }

            for (const key of keys) {
                const value =
                    dashboard?.[key];

                if (
                    value !==
                        undefined &&
                    value !== null &&
                    value !== "" &&
                    Number.isFinite(
                        Number(value)
                    )
                ) {
                    return Number(
                        value
                    );
                }
            }

            return null;
        };

    const dashboardTotalSkus =
        getDashboardNumber(
            "total_skus",
            "totalSku",
            "total_sku",
            "total_products",
            "totalProducts",
            "sku_count",
            "skuCount"
        );

    const dashboardTotalUnits =
        getDashboardNumber(
            "total_stock_units",
            "totalStockUnits",
            "total_stock",
            "totalStock",
            "total_quantity",
            "totalQuantity",
            "stock_units",
            "stockUnits"
        );

    const dashboardLowStock =
        getDashboardNumber(
            "low_stock_alerts",
            "lowStockAlerts",
            "low_stock_count",
            "lowStockCount",
            "low_stock_items",
            "lowStockItems"
        );

    const dashboardOutOfStock =
        getDashboardNumber(
            "out_of_stock",
            "outOfStock",
            "out_of_stock_count",
            "outOfStockCount",
            "out_of_stock_items",
            "outOfStockItems"
        );

    const dashboardExpired =
        getDashboardNumber(
            "expired",
            "expired_products",
            "expiredProducts",
            "expired_count",
            "expiredCount",
            "expired_items",
            "expiredItems"
        );

    const calculatedExpiredCount = useMemo(
        () => (baseFiltered || []).filter((item) => isItemExpired(item)).length,
        [baseFiltered, isItemExpired]
    );

    const expiredProductsCount = hasBaseFilter
        ? calculatedExpiredCount
        : (dashboardExpired ?? calculatedExpiredCount);

    const displayedLowStock = hasBaseFilter
        ? lowStockCount
        : (dashboardLowStock ?? lowStockCount);

    const displayedTotalProducts = hasBaseFilter
        ? uniqueFilteredProductCount
        : (dashboardTotalSkus ?? uniqueFilteredProductCount);

    const displayedAvailableStock = hasBaseFilter
        ? totalItems
        : (dashboardTotalUnits ?? totalItems);

    const displayedValuation = hasBaseFilter
        ? filteredValuation
        : valuation;

    const kpis = [
        {
            label: "Total Products",
            variant: "revenue",
            value: displayedTotalProducts.toLocaleString("en-IN"),
            subtitle: `Unique products across ${baseFiltered.length} stock ${baseFiltered.length === 1 ? "record" : "records"}`,
            subtitleColor: "#64748b",
            icon: <BsBoxSeam />,
            accentColor: "#6366f1",
            valueColor: "#4338ca",
            filterKey: "All",
        },
        {
            label: "Inventory Valuation",
            variant: "profit",
            value: formatCompactCurrency(displayedValuation),
            subtitle: "Click for store & category breakdown",
            subtitleColor: "#059669",
            icon: <BsCurrencyRupee />,
            accentColor: "#10b981",
            valueColor: "#059669",
            isCurrency: true,
            onClick: () => {
                setValuationModalOpen(true);
                if (!valuationBreakdown && !valuationBreakdownLoading) {
                    fetchValuationBreakdown();
                }
            },
        },
        {
            label: "Available Stock",
            variant: "total-sales",
            value: displayedAvailableStock.toLocaleString("en-IN"),
            subtitle: "Units across warehouses",
            subtitleColor: "#64748b",
            icon: <BsBoxes />,
            accentColor: "#2563eb",
            valueColor: "#1d4ed8",
        },
        {
            label: "Low Stock",
            variant: "warning",
            value: displayedLowStock.toLocaleString("en-IN"),
            subtitle: "Click to filter low stock",
            subtitleColor: "#d97706",
            icon: <BsExclamationTriangle />,
            accentColor: "#f59e0b",
            valueColor: "#d97706",
            filterKey: "Low Stock",
        },
        {
            label: "Expired Products",
            variant: "expired",
            value: expiredProductsCount.toLocaleString("en-IN"),
            subtitle: "Click to filter expired products",
            subtitleColor: "#e11d48",
            icon: <BsCalendarX />,
            accentColor: "#e11d48",
            valueColor: "#be123c",
            filterKey: "Expired",
        },
        {
            label: "Catalog Products",
            variant: "revenue",
            value: (getDashboardNumber("total_catalog_products", "totalCatalogProducts") ?? 0).toLocaleString("en-IN"),
            subtitle: "Total catalog items",
            subtitleColor: "#64748b",
            icon: <BsBoxSeam />,
            accentColor: "#6366f1",
            valueColor: "#4338ca",
        },
        {
            label: "Pending Transfers",
            variant: "warning",
            value: (getDashboardNumber("pending_transfers", "pendingTransfers") ?? 0).toLocaleString("en-IN"),
            subtitle: "Awaiting transfer action",
            subtitleColor: "#d97706",
            icon: <BsBoxes />,
            accentColor: "#f59e0b",
            valueColor: "#d97706",
        },
        {
            label: "Pending Purchase Orders",
            variant: "total-sales",
            value: (getDashboardNumber("pending_purchase_orders", "pendingPurchaseOrders") ?? 0).toLocaleString("en-IN"),
            subtitle: "Open purchase orders",
            subtitleColor: "#2563eb",
            icon: <BsBoxes />,
            accentColor: "#2563eb",
            valueColor: "#1d4ed8",
        },
    ];

    /* =====================================================
       UI
    ===================================================== */

    return (
        <PageContainer className="inv-page">
            {/* TOP HEADER */}
            <PageHeader
                title="Stock Management"
                subtitle="Monitor real-time warehouse inventory and oversee stock movements"
                icon={<BsBoxes />}
                actions={
                    <div className="inv-header-actions">
                        <button
                            type="button"
                            className="inv-header-btn inv-btn-bulk"
                            onClick={() => setBulkAdjustModalOpen(true)}
                            title="Bulk adjust inventory stock"
                            aria-label="Bulk adjust inventory stock"
                        >
                            <BsSliders size={14} />
                            <span>Bulk Adjust</span>
                        </button>
                        <button
                            type="button"
                            className="inv-header-btn inv-btn-expiry"
                            onClick={() => {
                                setNearExpiryModalOpen(true);
                                fetchNearExpiry(30, undefined, true);
                            }}
                            title="View near-expiry products (within 30 days)"
                            aria-label="View near-expiry products"
                        >
                            <BsCalendarX size={14} />
                            <span>Near Expiry</span>
                            <span className="inv-expiry-count-badge">{nearExpiryCount}</span>
                        </button>
                        <button
                            type="button"
                            className="adm-btn-primary inv-btn-add"
                            onClick={() =>
                                setStockModal({
                                    name: "Stock In",
                                    quantity: 0,
                                    unit: "Pcs",
                                    action: "add",
                                })
                            }
                            title="Stock In inventory"
                            aria-label="Stock In inventory"
                        >
                            <BsPlusLg size={13} />
                            <span>Stock In</span>
                        </button>
                    </div>
                }
            />

            {/* SUCCESS */}
            {stockSuccessMsg && (
                <div
                    className="inv-message"
                    style={{
                        background: "#ecfdf5",
                        color: "#065f46",
                        border: "1px solid #a7f3d0",
                    }}
                >
                    {stockSuccessMsg}
                </div>
            )}

            {/* LOADING */}
            {loading && (
                <div className="inv-message loading">
                    <span className="inv-spinner" />
                    Loading latest inventory data...
                </div>
            )}

            {/* ERROR */}
            {error && (
                <div className="inv-message error">
                    {error}
                </div>
            )}

            {/* KPI SUMMARY CARDS */}
            <KpiGrid columns={5} ariaLabel="Stock Summary Indicators">
                {kpis.map((item) => {
                    const isClickable = Boolean(item.filterKey);
                    const isActive = isClickable && filterStatus === item.filterKey;
                    return (
                        <KpiCard
                            key={item.label}
                            variant={item.variant}
                            title={item.label}
                            value={item.value}
                            subtitle={item.subtitle}
                            subtitleColor={item.subtitleColor}
                            icon={item.icon}
                            accentColor={item.accentColor}
                            valueColor={item.valueColor}
                            active={isActive}
                            loading={loading && inventory.length === 0}
                            tooltip={item.subtitle || item.label}
                            onClick={
                                item.onClick
                                    ? item.onClick
                                    : isClickable
                                      ? () => {
                                            setFilterStatus(item.filterKey);
                                            setActiveTab(item.filterKey);
                                            setPage(1);
                                        }
                                      : undefined
                            }
                        />
                    );
                })}
            </KpiGrid>

            {/* STOCK TABLE CARD */}
            <SectionCard
                title="Inventory Stock Overview"
                icon={<BsBoxSeam />}
                iconVariant="blue"
                className="inv-table-card"
            >
                <div style={{ marginBottom: 14 }}>
                    <InventoryFilters
                        search={search}
                        setSearch={(val) => {
                            setSearch(val);
                            setPage(1);
                        }}
                        inventory={inventory}
                        stores={stores}
                        categories={filterCategories}
                        warehouses={warehouses}
                        filterWarehouse={filterWarehouse}
                        setFilterWarehouse={(val) => {
                            setFilterWarehouse(val);
                            setPage(1);
                        }}
                        filterCat={filterCat}
                        setFilterCat={(val) => {
                            setFilterCat(val);
                            setPage(1);
                        }}
                        filterStatus={filterStatus}
                        setFilterStatus={(val) => {
                            setFilterStatus(val);
                            setActiveTab(val);
                            setPage(1);
                        }}
                        onSearch={handleSearch}
                        onExport={handleExportInventory}
                    />
                </div>
                <InventoryTable
                    paginated={paginated}
                    stores={stores}
                    warehouses={warehouses}
                    stockStatus={stockStatus}
                    fmt={fmt}
                    setStockModal={setStockModal}
                    suppliers={suppliers}
                    onView={(item) => setViewProductModal(item)}
                />

                <Pagination
                    page={page}
                    totalPages={totalPages}
                    totalItems={effectiveTotalItems}
                    pageSize={pageSize}
                    onPageChange={setPage}
                    onPageSizeChange={(newSize) => {
                        setPageSize(newSize);
                        setPage(1);
                    }}
                    pageSizeOptions={[10, 20, 50, 100]}
                    itemLabel="items"
                />
            </SectionCard>

            {/* STOCK MODAL */}
            {stockModal && (
                <StockUpdateModal
                    item={stockModal}
                    products={products}
                    stores={stores}
                    inventory={inventory}
                    onClose={() => setStockModal(null)}
                    onSave={handleStockUpdate}
                />
            )}

            {/* VIEW PRODUCT STORE-WISE STOCK MODAL */}
            {viewProductModal && (
                <ProductStoreStockModal
                    item={viewProductModal}
                    onClose={() => setViewProductModal(null)}
                />
            )}

            {/* BULK INVENTORY ADJUSTMENT MODAL */}
            {bulkAdjustModalOpen && (
                <BulkAdjustModal
                    stores={stores}
                    products={products}
                    inventory={inventory}
                    onClose={() => setBulkAdjustModalOpen(false)}
                    onSuccess={async () => {
                        clearInventoryCache();
                        rawInventoryRef.current = null;
                        await Promise.allSettled([
                            fetchInventory(null, null, false),
                            fetchDashboard(),
                            fetchValuation(),
                            fetchValuationBreakdown(),
                            fetchMovements(),
                            fetchLowStock(),
                        ]);
                    }}
                />
            )}

            {/* INVENTORY VALUATION BREAKDOWN MODAL */}
            {valuationModalOpen && (
                <ValuationBreakdownModal
                    breakdown={valuationBreakdown}
                    loading={valuationBreakdownLoading}
                    error={valuationBreakdownError}
                    onRetry={fetchValuationBreakdown}
                    onClose={() => setValuationModalOpen(false)}
                />
            )}

            {/* NEAR-EXPIRY INVENTORY MODAL */}
            {nearExpiryModalOpen && (
                <NearExpiryModal
                    items={nearExpiryItems}
                    count={nearExpiryCount}
                    loading={nearExpiryLoading}
                    error={nearExpiryError}
                    onRetry={() => fetchNearExpiry(30, undefined, true)}
                    onClose={() => setNearExpiryModalOpen(false)}
                />
            )}
        </PageContainer>
    );
};

export default Inventory;
