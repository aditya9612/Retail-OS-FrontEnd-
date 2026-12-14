import { validateSKUFormat } from '../../utils/skuValidator';
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
    BsGrid3X3Gap,
    BsPlus,
    BsPencilFill,
    BsTrashFill,
    BsSearch,
    BsChevronLeft,
    BsChevronRight,
    BsCheckCircle,
    BsExclamationCircle,
    BsArrowClockwise,
    BsLayers,
    BsCheck2,
    BsToggleOn,
    BsToggleOff,
    BsEye
} from 'react-icons/bs';
import productService from '../../services/product';
import categoryService from '../../services/categoryService';

// Category-Based Size Charts
export const CATEGORY_SIZE_CHARTS = {
    clothing: {
        key: 'clothing',
        label: 'Clothing / Apparel',
        sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '28', '30', '32', '34', '36', '38', '40'],
        quickPicks: ['S', 'M', 'L', 'XL'],
        matrixPresets: [
            { name: 'Standard (XS-XXL)', sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'] },
            { name: 'Waist Sizes (28-40)', sizes: ['28', '30', '32', '34', '36', '38', '40'] }
        ]
    },
    footwear: {
        key: 'footwear',
        label: 'Footwear / Shoes',
        sizes: ['5', '6', '7', '8', '9', '10', '11', '12', 'UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11'],
        quickPicks: ['7', '8', '9', '10'],
        matrixPresets: [
            { name: 'Standard (6-11)', sizes: ['6', '7', '8', '9', '10', '11'] },
            { name: 'UK Sizes (UK 6-10)', sizes: ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10'] }
        ]
    },
    accessories: {
        key: 'accessories',
        label: 'Accessories / Belts / Watches',
        sizes: ['Free Size', 'One Size', 'Small', 'Medium', 'Large'],
        quickPicks: ['Free Size', 'One Size'],
        matrixPresets: [
            { name: 'Standard', sizes: ['Free Size', 'One Size'] }
        ]
    },
    kids: {
        key: 'kids',
        label: 'Kids / Infant Wear',
        sizes: ['0-3M', '3-6M', '6-12M', '1-2Y', '2-3Y', '3-4Y', '4-5Y', '5-6Y'],
        quickPicks: ['0-3M', '6-12M', '1-2Y'],
        matrixPresets: [
            { name: 'Infant', sizes: ['0-3M', '3-6M', '6-12M'] },
            { name: 'Toddler', sizes: ['1-2Y', '2-3Y', '3-4Y', '4-5Y'] }
        ]
    }
};

export const getCategorySizeChart = (categoryName) => {
    if (!categoryName || typeof categoryName !== 'string') return null;
    const cat = categoryName.trim().toLowerCase();

    // Check non-size categories first
    const noSizeCategories = [
        'electronic', 'mobile', 'grocery', 'groceries', 'food', 'beverage',
        'beauty', 'cosmetic', 'face', 'home', 'kitchen', 'pet', 'furniture',
        'hardware', 'book', 'stationery', 'pharmacy', 'medicine'
    ];
    if (noSizeCategories.some(k => cat.includes(k))) {
        return null;
    }

    // Footwear matching
    if (['footwear', 'shoe', 'shoes', 'sandal', 'sandals', 'boot', 'boots', 'sneaker', 'sneakers', 'slipper', 'slippers', 'crocs', 'spark'].some(k => cat.includes(k))) {
        return CATEGORY_SIZE_CHARTS.footwear;
    }

    // Kids / baby matching
    if (['kid', 'kids', 'baby', 'infant', 'toddler', 'children'].some(k => cat.includes(k))) {
        return CATEGORY_SIZE_CHARTS.kids;
    }

    // Accessories
    if (['accessory', 'accessories', 'belt', 'watch', 'watches', 'hat', 'cap', 'caps', 'bag', 'bags', 'wallet', 'wallets', 'jewel', 'eyewear'].some(k => cat.includes(k))) {
        return CATEGORY_SIZE_CHARTS.accessories;
    }

    // Clothing / Apparel matching
    if (['cloth', 'cloths', 'clothing', 'apparel', 'garment', 'garments', 'fashion', 'wear', 'shirt', 't-shirt', 'pant', 'pants', 'jean', 'jeans', 'trouser', 'dress', 'kurti', 'saree', 'suit', 'jacket', 'hoodie'].some(k => cat.includes(k))) {
        return CATEGORY_SIZE_CHARTS.clothing;
    }

    return null;
};

// Helper: Extract actual server error message from FastAPI responses
export const extractErrorMessage = (err, fallback = 'Operation failed') => {
    if (!err) return fallback;
    const res = err.response?.data;
    if (!res) {
        return err.message || fallback;
    }
    if (typeof res.message === 'string' && res.message.trim()) {
        return res.message.trim();
    }
    if (res.detail && typeof res.detail === 'object' && !Array.isArray(res.detail)) {
        if (typeof res.detail.message === 'string' && res.detail.message.trim()) {
            return res.detail.message.trim();
        }
    }
    if (typeof res.detail === 'string' && res.detail.trim()) {
        return res.detail.trim();
    }
    if (Array.isArray(res.detail) && res.detail.length > 0) {
        return res.detail
            .map(d => {
                const field = Array.isArray(d.loc) ? d.loc.filter(x => x !== 'body').join('.') : '';
                return field ? `${field}: ${d.msg}` : d.msg;
            })
            .join(', ');
    }
    return err.message || fallback;
};

const PRESET_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '28', '30', '32', '34', '36', '38', '40'];

const SKU_REGEX = /^[A-Z0-9][A-Z0-9._/-]{1,99}$/;
const BARCODE_REGEX = /^[0-9]{8,50}$/;

const fmt = (n) => (n !== null && n !== undefined && n !== '') ? '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—';

export const ProductVariantModal = ({
    isOpen,
    onClose,
    products = [],
    onRefresh
}) => {
    const [showColumnMenu, setShowColumnMenu] = useState(false);
    const [viewingVariant, setViewingVariant] = useState(null);
    const [visibleColumns, setVisibleColumns] = useState({
        sku: false,
        sizeColor: false,
        attributes: false,
    });
    const responsiveFilterStyles = `
        @media (max-width: 992px) {
            .variant-horizontal-filter-bar {
                flex-wrap: wrap !important;
            }
            .variant-horizontal-filter-bar > div {
                flex: 1 1 calc(50% - 10px) !important;
                min-width: 140px !important;
            }
        }
        @media (max-width: 576px) {
            .variant-horizontal-filter-bar > div {
                flex: 1 1 100% !important;
            }
        }
    `;

    // Tabs: 'list' | 'create' | 'edit' | 'matrix'
    const [activeTab, setActiveTab] = useState('list');

    // Notification State
    const [notification, setNotification] = useState(null); // { type: 'success' | 'error', message: string }

    const showNotify = (type, message) => {
        setNotification({ type, message });
        setTimeout(() => {
            setNotification(prev => (prev?.message === message ? null : prev));
        }, 5000);
    };

    // Dynamic products and variant counts from backend
    const [backendProducts, setBackendProducts] = useState(Array.isArray(products) && products.length > 0 ? products : []);
    const [backendVariantCounts, setBackendVariantCounts] = useState({});

    const actualProducts = useMemo(() => {
        if (backendProducts.length > 0) return backendProducts;
        return Array.isArray(products) ? products : [];
    }, [backendProducts, products]);

    // Products lookup map
    const productMap = useMemo(() => {
        const map = new Map();
        if (Array.isArray(actualProducts)) {
            actualProducts.forEach(p => {
                if (p && p.id) {
                    map.set(Number(p.id), p);
                }
            });
        }
        return map;
    }, [actualProducts]);

    // ----------------------------------------------------
    // 1. LIST STATE & ACTIONS
    // ----------------------------------------------------
    const [variants, setVariants] = useState([]);
    const [totalVariants, setTotalVariants] = useState(0);
    const [listLoading, setListLoading] = useState(false);
    const [togglingVariantId, setTogglingVariantId] = useState(null);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    // Filters
    const [filterProduct, setFilterProduct] = useState('');
    const [filterSearch, setFilterSearch] = useState('');
    const [filterSize, setFilterSize] = useState('');
    const [filterColor, setFilterColor] = useState('');
    const [filterStatus, setFilterStatus] = useState('all'); // 'all' | 'active' | 'inactive'

    // Barcode operation loading states
    const [autoAssigningBarcodes, setAutoAssigningBarcodes] = useState(false);
    const [generatingVariantBarcodeId, setGeneratingVariantBarcodeId] = useState(null);
    const [generatingFormBarcode, setGeneratingFormBarcode] = useState(false);

    const fetchVariantsList = useCallback(async (targetPage = page) => {
        setListLoading(true);
        try {
            const trimmedSearch = filterSearch.trim();

            // 1. Direct barcode scan / lookup via GET /api/v1/variants/by-barcode/{barcode}
            if (trimmedSearch && /^\d{8,50}$/.test(trimmedSearch)) {
                try {
                    const bcRes = await productService.getVariantByBarcode(trimmedSearch);
                    const item = bcRes?.data || bcRes;
                    if (item && item.id) {
                        setVariants([item]);
                        setTotalVariants(1);
                        setListLoading(false);
                        return;
                    }
                } catch (bcErr) {
                    // Not found by exact barcode (404), fall through to standard search
                }
            }

            // 2. Direct SKU lookup via GET /api/v1/variants/by-sku/{sku}
            if (trimmedSearch && trimmedSearch.length >= 3 && !trimmedSearch.includes(' ')) {
                try {
                    const skuRes = await productService.getVariantBySku(trimmedSearch);
                    const item = skuRes?.data || skuRes;
                    if (item && item.id) {
                        setVariants([item]);
                        setTotalVariants(1);
                        setListLoading(false);
                        return;
                    }
                } catch (skuErr) {
                    // Not found by exact SKU (404), fall through to standard search
                }
            }

            const params = {
                page: targetPage,
                page_size: pageSize
            };
            if (filterProduct) {
                params.product_id = Number(filterProduct);
            }
            if (trimmedSearch) {
                params.search = trimmedSearch;
            }
            if (filterSize.trim()) {
                params.size = filterSize.trim();
            }
            if (filterColor.trim()) {
                params.color = filterColor.trim();
            }
            if (filterStatus === 'active') {
                params.is_active = true;
            } else if (filterStatus === 'inactive') {
                params.is_active = false;
            }

            const res = await productService.getVariants(params);
            const data = res?.data ?? res;
            if (data && Array.isArray(data.items)) {
                setVariants(data.items);
                setTotalVariants(data.total ?? data.items.length);
            } else if (Array.isArray(data)) {
                setVariants(data);
                setTotalVariants(data.length);
            } else {
                setVariants([]);
                setTotalVariants(0);
            }
        } catch (err) {
            console.error('Failed to load variants:', err);
            const msg = extractErrorMessage(err, 'Failed to fetch variants from server');
            showNotify('error', msg);
        } finally {
            setListLoading(false);
        }
    }, [page, pageSize, filterProduct, filterSearch, filterSize, filterColor, filterStatus]);

    useEffect(() => {
        if (activeTab === 'list') {
            fetchVariantsList(page);
        }
    }, [activeTab, page, filterProduct, filterSize, filterColor, filterStatus, fetchVariantsList]);

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        setPage(1);
        fetchVariantsList(1);
    };

    // Quick active/inactive status toggle in table
    const handleToggleVariantStatus = async (variant) => {
        if (!variant || !variant.id || togglingVariantId === variant.id) return;
        setTogglingVariantId(variant.id);
        const targetStatus = !variant.is_active;
        try {
            const res = targetStatus
                ? await productService.activateVariant(variant.id)
                : await productService.deactivateVariant(variant.id);
            const updatedData = res?.data ?? res;
            const finalStatus = (updatedData && typeof updatedData.is_active === 'boolean')
                ? updatedData.is_active
                : targetStatus;
            setVariants(prev => prev.map(v => v.id === variant.id ? { ...v, is_active: finalStatus } : v));
            showNotify('success', `Variant "${variant.variant_name}" ${finalStatus ? 'activated' : 'deactivated'} successfully.`);
            if (typeof onRefresh === 'function') {
                onRefresh();
            }
        } catch (err) {
            console.error('Failed to toggle status:', err);
            const msg = extractErrorMessage(err, `Failed to ${targetStatus ? 'activate' : 'deactivate'} variant`);
            showNotify('error', msg);
        } finally {
            setTogglingVariantId(null);
        }
    };

    // ----------------------------------------------------
    // 2. CREATE / EDIT FORM STATE
    // ----------------------------------------------------
    const [formParentId, setFormParentId] = useState('');
    const [formVariantName, setFormVariantName] = useState('');
    const [formSku, setFormSku] = useState('');
    const [formBarcode, setFormBarcode] = useState('');
    const [formAutoBarcode, setFormAutoBarcode] = useState(false);
    const [formSize, setFormSize] = useState('');
    const [formColor, setFormColor] = useState('');
    const [formSellingPrice, setFormSellingPrice] = useState('');
    const [formCostPrice, setFormCostPrice] = useState('');
    const [formIsActive, setFormIsActive] = useState(true);
    const [formAttributes, setFormAttributes] = useState([{ key: '', value: '' }]); // array of {key, value}
    const [formErrors, setFormErrors] = useState({});
    const [formSubmitting, setFormSubmitting] = useState(false);
    const isSubmittingRef = useRef(false);

    // Editing specific variant state
    const [editingVariantId, setEditingVariantId] = useState(null);

    // Derive selected product and its active size chart for Create/Edit
    const selectedProduct = useMemo(() => {
        return productMap.get(Number(formParentId)) || null;
    }, [productMap, formParentId]);

    const activeCategoryName = useMemo(() => {
        if (!selectedProduct) return '';
        return selectedProduct.category_name ||
            (typeof selectedProduct.category === 'object' ? selectedProduct.category?.name : selectedProduct.category) ||
            '';
    }, [selectedProduct]);

    const activeSizeChart = useMemo(() => {
        return getCategorySizeChart(activeCategoryName);
    }, [activeCategoryName]);

    // Available sizes and colors for dynamic filter and creation
    const availableSizesList = useMemo(() => {
        const set = new Set();
        if (Array.isArray(variants)) {
            variants.forEach(v => {
                if (v?.size && typeof v.size === 'string' && v.size.trim()) {
                    set.add(v.size.trim());
                }
            });
        }
        if (activeSizeChart?.sizes) {
            activeSizeChart.sizes.forEach(s => set.add(s));
        }
        PRESET_SIZES.forEach(s => set.add(s));
        return Array.from(set);
    }, [variants, activeSizeChart]);

    const availableColorsList = useMemo(() => {
        const set = new Set();
        if (Array.isArray(variants)) {
            variants.forEach(v => {
                if (v?.color && typeof v.color === 'string' && v.color.trim()) {
                    set.add(v.color.trim());
                }
            });
        }
        return Array.from(set);
    }, [variants]);

    // Track previous category to clear/validate incompatible sizes when category changes in create mode
    const prevCatRef = useRef(activeCategoryName);
    useEffect(() => {
        if (activeTab === 'create' && prevCatRef.current && prevCatRef.current !== activeCategoryName) {
            if (activeSizeChart) {
                if (formSize && !activeSizeChart.sizes.includes(formSize)) {
                    setFormSize('');
                }
            } else {
                if (formSize) {
                    setFormSize('');
                }
            }
        }
        prevCatRef.current = activeCategoryName;
    }, [activeTab, activeCategoryName, activeSizeChart, formSize]);

    const resetVariantForm = (parentId = '') => {
        setFormParentId(parentId ? String(parentId) : '');
        setFormVariantName('');
        setFormSku('');
        setFormBarcode('');
        setFormAutoBarcode(false);
        setFormSize('');
        setFormColor('');
        setFormSellingPrice('');
        setFormCostPrice('');
        setFormIsActive(true);
        setFormAttributes([{ key: '', value: '' }]);
        setFormErrors({});
        setEditingVariantId(null);
    };

    useEffect(() => {
        let isMounted = true;
        const loadBackendData = async () => {
            try {
                const [prodRes, catRes] = await Promise.allSettled([
                    productService.getAll(1, 100, true),
                    categoryService.getAll().catch(() => null)
                ]);

                let catMap = {};
                if (catRes.status === 'fulfilled' && catRes.value) {
                    const cData = catRes.value?.data ?? catRes.value;
                    const cList = Array.isArray(cData) ? cData : (Array.isArray(cData?.items) ? cData.items : (Array.isArray(cData?.data) ? cData.data : []));
                    cList.forEach(c => {
                        if (c && c.id) catMap[c.id] = c.name;
                    });
                }

                if (prodRes.status === 'fulfilled' && prodRes.value) {
                    const pData = prodRes.value?.data ?? prodRes.value;
                    const pList = Array.isArray(pData) ? pData : (Array.isArray(pData?.items) ? pData.items : (Array.isArray(pData?.data) ? pData.data : []));
                    if (pList.length > 0 && isMounted) {
                        const enriched = pList.map(p => ({
                            ...p,
                            category_name: p.category_name || catMap[p.category_id] || (typeof p.category === 'object' ? p.category?.name : p.category) || ''
                        }));
                        setBackendProducts(enriched);
                    }
                }

                // Fetch total variants count per product
                const varRes = await productService.getVariants({ page: 1, page_size: 100 });
                const vData = varRes?.data ?? varRes;
                const vItems = Array.isArray(vData?.items) ? vData.items : (Array.isArray(vData) ? vData : (Array.isArray(vData?.data) ? vData.data : []));
                if (isMounted && vItems.length > 0) {
                    const counts = {};
                    vItems.forEach(v => {
                        const pid = v.product_id;
                        if (pid) {
                            counts[pid] = (counts[pid] || 0) + 1;
                        }
                    });
                    setBackendVariantCounts(counts);
                }
            } catch (err) {
                console.warn('Failed to load backend product records for variant modal:', err);
            }
        };

        if (isOpen) {
            resetVariantForm();
            loadBackendData();
        }
        return () => { isMounted = false; };
    }, [isOpen]);

    const handleOpenCreate = (preselectedProductId = null) => {
        resetVariantForm(preselectedProductId || '');
        setActiveTab('create');
    };

    const handleOpenEdit = async (variant) => {
        setFormSubmitting(true);
        try {
            // Fetch fresh details via GET /api/v1/variants/{id}
            const res = await productService.getVariantById(variant.id);
            const data = res?.data ?? res ?? variant;

            setEditingVariantId(data.id);
            setFormParentId(String(data.product_id || ''));
            setFormVariantName(data.variant_name || '');
            setFormSku(data.sku || '');
            setFormBarcode(data.barcode || '');
            setFormAutoBarcode(false);
            setFormSize(data.size || '');
            setFormColor(data.color || '');
            setFormSellingPrice(data.selling_price !== null && data.selling_price !== undefined ? String(data.selling_price) : '');
            setFormCostPrice(data.cost_price !== null && data.cost_price !== undefined ? String(data.cost_price) : '');
            setFormIsActive(Boolean(data.is_active));

            if (data.attributes && typeof data.attributes === 'object' && Object.keys(data.attributes).length > 0) {
                setFormAttributes(Object.entries(data.attributes).map(([key, value]) => ({ key, value: String(value) })));
            } else {
                setFormAttributes([{ key: '', value: '' }]);
            }

            setFormErrors({});
            setActiveTab('edit');
        } catch (err) {
            console.error('Failed to load variant details:', err);
            showNotify('error', err?.response?.data?.detail || 'Failed to fetch variant details');
        } finally {
            setFormSubmitting(false);
        }
    };

    const generateSkuSuggestion = () => {
        const parent = productMap.get(Number(formParentId));
        const base = parent?.sku || parent?.name?.substring(0, 4)?.toUpperCase() || 'VAR';
        const cleanBase = base.replace(/[^A-Z0-9]/gi, '').toUpperCase() || 'SKU';
        const parts = [cleanBase];
        if (formSize.trim()) parts.push(formSize.trim().toUpperCase().replace(/[^A-Z0-9]/gi, ''));
        if (formColor.trim()) parts.push(formColor.trim().toUpperCase().replace(/[^A-Z0-9]/gi, ''));
        const suffix = Math.floor(100 + Math.random() * 900);
        parts.push(suffix);
        const generated = parts.filter(Boolean).join('-');
        setFormSku(generated);
        if (formErrors.sku) {
            setFormErrors(prev => ({ ...prev, sku: null }));
        }
    };

    const handleAddAttributeRow = () => {
        setFormAttributes(prev => [...prev, { key: '', value: '' }]);
    };

    const handleRemoveAttributeRow = (idx) => {
        setFormAttributes(prev => prev.filter((_, i) => i !== idx));
        setFormErrors(prev => {
            const next = { ...prev };
            delete next[`attr_${idx}`];
            return next;
        });
    };

    const handleAttributeChange = (idx, field, val) => {
        setFormAttributes(prev => {
            const next = [...prev];
            next[idx] = { ...next[idx], [field]: val };
            return next;
        });
        if (formErrors[`attr_${idx}`]) {
            setFormErrors(prev => ({ ...prev, [`attr_${idx}`]: null }));
        }
    };

    // Form Validation across all fields in Create/Edit
    const validateVariantForm = () => {
        const errors = {};
        if (!formParentId || Number(formParentId) <= 0) {
            errors.product_id = 'Parent Product is required. Please select a product.';
        }

        const trimmedName = formVariantName.trim();
        if (!trimmedName) {
            errors.variant_name = 'Variant Name is required';
        } else if (trimmedName.length > 255) {
            errors.variant_name = 'Variant Name cannot exceed 255 characters';
        } else if (!/[a-zA-Z0-9]/.test(trimmedName)) {
            errors.variant_name = 'Variant Name must contain letters or numbers';
        }

        const skuTrimmed = formSku.trim().toUpperCase();
        const skuError = validateSKUFormat(skuTrimmed);
        if (skuError) {
            errors.sku = skuError;
        } else {
            const parent = productMap.get(Number(formParentId));
            const parentSku = (parent?.sku || '').trim().toUpperCase();
            if (parentSku && skuTrimmed === parentSku) {
                errors.sku = 'Variant SKU cannot be identical to parent product SKU. Every variant must have its own unique SKU.';
            } else if (Array.isArray(variants)) {
                const isDuplicateVariant = variants.some(v =>
                    String(v.id) !== String(editingVariantId) &&
                    (v.sku || '').trim().toUpperCase() === skuTrimmed
                );
                if (isDuplicateVariant) {
                    errors.sku = `SKU '${skuTrimmed}' is already used by another variant.`;
                }
            }
            if (!errors.sku && Array.isArray(products)) {
                const isDuplicateProduct = products.some(p =>
                    (p.sku || '').trim().toUpperCase() === skuTrimmed
                );
                if (isDuplicateProduct) {
                    errors.sku = `SKU '${skuTrimmed}' already exists as a product SKU. Please use a unique SKU.`;
                }
            }
        }

        const barcodeTrimmed = formBarcode.trim();
        if (barcodeTrimmed && !BARCODE_REGEX.test(barcodeTrimmed)) {
            errors.barcode = 'Barcode must contain 8 to 50 numeric digits only (or leave blank)';
        }

        if (formSize.trim() && formSize.trim().length > 50) {
            errors.size = 'Size cannot exceed 50 characters';
        }

        if (formColor.trim() && formColor.trim().length > 50) {
            errors.color = 'Color cannot exceed 50 characters';
        }

        if (formSellingPrice !== '') {
            const sp = Number(formSellingPrice);
            if (isNaN(sp) || sp <= 0) {
                errors.selling_price = 'Selling price must be greater than 0';
            } else if (sp > 999999.99) {
                errors.selling_price = 'Selling price exceeds maximum ₹9,99,999.99';
            }
        }

        if (formCostPrice !== '') {
            const cp = Number(formCostPrice);
            if (editingVariantId) {
                // Backend ProductVariantUpdate requires cost_price > 0 if provided
                if (isNaN(cp) || cp <= 0) {
                    errors.cost_price = 'Cost price must be greater than 0';
                } else if (cp > 999999.99) {
                    errors.cost_price = 'Cost price exceeds maximum ₹9,99,999.99';
                }
            } else {
                if (isNaN(cp) || cp < 0) {
                    errors.cost_price = 'Cost price cannot be negative';
                } else if (cp > 999999.99) {
                    errors.cost_price = 'Cost price exceeds maximum ₹9,99,999.99';
                }
            }
        }

        // Validate attributes key-value pairs
        const seenKeys = new Set();
        formAttributes.forEach((attr, idx) => {
            const k = attr.key.trim();
            const v = attr.value.trim();
            if (k && seenKeys.has(k.toLowerCase())) {
                errors[`attr_${idx}`] = `Duplicate attribute key: "${k}"`;
            }
            if (k) seenKeys.add(k.toLowerCase());
            if (k && !v) {
                errors[`attr_${idx}`] = `Value is required for attribute "${k}"`;
            }
            if (!k && v) {
                errors[`attr_${idx}`] = `Key is required for value "${v}"`;
            }
        });

        setFormErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleSaveVariant = async (e) => {
        e.preventDefault();
        if (isSubmittingRef.current) return;
        if (!validateVariantForm()) return;

        // Client-side pre-validation against existing variants
        const trimmedSku = formSku.trim().toUpperCase();
        const trimmedName = formVariantName.trim();
        const trimmedSize = formSize.trim();
        const trimmedColor = formColor.trim();
        const parentIdNum = Number(formParentId);

        if (!editingVariantId && Array.isArray(variants)) {
            // Check for duplicate SKU
            const duplicateSku = variants.some(v => (v.sku || '').trim().toUpperCase() === trimmedSku);
            if (duplicateSku) {
                setFormErrors(prev => ({ ...prev, sku: `SKU '${trimmedSku}' is already used by an existing variant.` }));
                showNotify('error', `SKU '${trimmedSku}' already exists.`);
                return;
            }

            // Check for duplicate variant name under same product
            const duplicateName = variants.some(v =>
                Number(v.product_id) === parentIdNum &&
                (v.variant_name || '').trim().toLowerCase() === trimmedName.toLowerCase()
            );
            if (duplicateName) {
                setFormErrors(prev => ({ ...prev, variant_name: `Variant with name '${trimmedName}' already exists for this product.` }));
                showNotify('error', `Variant with name '${trimmedName}' already exists for this product.`);
                return;
            }

            // Check for duplicate size and color under same product
            if (trimmedSize && trimmedColor) {
                const duplicateCombo = variants.some(v =>
                    Number(v.product_id) === parentIdNum &&
                    (v.size || '').trim().toLowerCase() === trimmedSize.toLowerCase() &&
                    (v.color || '').trim().toLowerCase() === trimmedColor.toLowerCase()
                );
                if (duplicateCombo) {
                    const comboMsg = `Product variant with size '${trimmedSize}' and color '${trimmedColor}' already exists for this product.`;
                    setFormErrors(prev => ({ ...prev, size: comboMsg, color: comboMsg }));
                    showNotify('error', comboMsg);
                    return;
                }
            }
        }

        isSubmittingRef.current = true;
        setFormSubmitting(true);
        try {
            // Clean attributes
            const cleanedAttrs = {};
            formAttributes.forEach(attr => {
                const k = attr.key.trim();
                const v = attr.value.trim();
                if (k && v) {
                    cleanedAttrs[k] = v;
                }
            });

            if (editingVariantId) {
                // Update variant: PUT /api/v1/variants/{variant_id}
                // Omit size, color, attributes if empty to avoid 422 reject_none validator!
                const updatePayload = {
                    variant_name: trimmedName,
                    sku: trimmedSku,
                    is_active: formIsActive
                };

                if (trimmedSize) {
                    updatePayload.size = trimmedSize;
                }
                if (trimmedColor) {
                    updatePayload.color = trimmedColor;
                }
                if (formBarcode.trim()) {
                    updatePayload.barcode = formBarcode.trim();
                } else {
                    updatePayload.barcode = null;
                }

                if (formSellingPrice !== '') {
                    updatePayload.selling_price = Number(formSellingPrice);
                }
                if (formCostPrice !== '') {
                    updatePayload.cost_price = Number(formCostPrice);
                }
                if (Object.keys(cleanedAttrs).length > 0) {
                    updatePayload.attributes = cleanedAttrs;
                }

                await productService.updateVariant(editingVariantId, updatePayload, parentIdNum);
                showNotify('success', `Variant "${trimmedName}" updated successfully!`);
            } else {
                // Create variant: POST /api/v1/variants
                const createPayload = {
                    product_id: parentIdNum,
                    variant_name: trimmedName,
                    sku: trimmedSku,
                    is_active: formIsActive,
                    auto_generate_barcode: formAutoBarcode
                };

                if (trimmedSize) {
                    createPayload.size = trimmedSize;
                }
                if (trimmedColor) {
                    createPayload.color = trimmedColor;
                }
                if (formBarcode.trim()) {
                    createPayload.barcode = formBarcode.trim();
                }
                if (formSellingPrice !== '') {
                    createPayload.selling_price = Number(formSellingPrice);
                }
                if (formCostPrice !== '') {
                    createPayload.cost_price = Number(formCostPrice);
                }
                if (Object.keys(cleanedAttrs).length > 0) {
                    createPayload.attributes = cleanedAttrs;
                }

                await productService.createVariant(createPayload, parentIdNum);
                showNotify('success', `Variant "${trimmedName}" created successfully!`);
            }

            resetVariantForm();
            // Refresh lists & switch back to list
            fetchVariantsList(1);
            if (typeof onRefresh === 'function') {
                onRefresh();
            }
            setActiveTab('list');
        } catch (err) {
            console.error('Error saving variant:', err);
            const errorMsg = extractErrorMessage(err, 'Failed to save variant');
            showNotify('error', errorMsg);

            // Highlight conflicting form field
            const lower = errorMsg.toLowerCase();
            if (lower.includes('sku')) {
                setFormErrors(prev => ({ ...prev, sku: errorMsg }));
            } else if (lower.includes('name')) {
                setFormErrors(prev => ({ ...prev, variant_name: errorMsg }));
            } else if (lower.includes('size') && lower.includes('color')) {
                setFormErrors(prev => ({ ...prev, size: errorMsg, color: errorMsg }));
            } else if (lower.includes('size')) {
                setFormErrors(prev => ({ ...prev, size: errorMsg }));
            } else if (lower.includes('barcode')) {
                setFormErrors(prev => ({ ...prev, barcode: errorMsg }));
            }
        } finally {
            isSubmittingRef.current = false;
            setFormSubmitting(false);
        }
    };

    // ----------------------------------------------------
    // 3. DELETE / DEACTIVATE CONFIRMATION
    // ----------------------------------------------------
    const [variantToDelete, setVariantToDelete] = useState(null);
    const [deleting, setDeleting] = useState(false);

    const handleConfirmDelete = async () => {
        if (!variantToDelete || !variantToDelete.id || deleting) return;
        setDeleting(true);
        try {
            // Issue 12: Trigger HTTP DELETE /api/v1/variants/{id} on deletion endpoint
            await productService.deleteVariant(variantToDelete.id);
            showNotify('success', `Variant "${variantToDelete.variant_name}" deleted successfully.`);
            setVariantToDelete(null);
            fetchVariantsList(page);
            if (typeof onRefresh === 'function') {
                onRefresh();
            }
        } catch (err) {
            console.error('Failed to delete variant:', err);
            const msg = extractErrorMessage(err, 'Failed to delete variant');
            showNotify('error', msg);
        } finally {
            setDeleting(false);
        }
    };

    // ----------------------------------------------------
    // 4. MATRIX GENERATOR STATE & ACTIONS
    // ----------------------------------------------------
    const [matrixProductId, setMatrixProductId] = useState('');
    const [matrixSizes, setMatrixSizes] = useState(['S', 'M', 'L']);
    const [matrixColors, setMatrixColors] = useState([]);
    const [matrixCustomSizeInput, setMatrixCustomSizeInput] = useState('');
    const [matrixCustomColorInput, setMatrixCustomColorInput] = useState('');
    const [matrixSkuPrefix, setMatrixSkuPrefix] = useState('');
    const [matrixSellingPrice, setMatrixSellingPrice] = useState('');
    const [matrixCostPrice, setMatrixCostPrice] = useState('');
    const [matrixAutoBarcode, setMatrixAutoBarcode] = useState(true);
    const [matrixGenerating, setMatrixGenerating] = useState(false);
    const [matrixErrors, setMatrixErrors] = useState({});

    const matrixProduct = useMemo(() => {
        return productMap.get(Number(matrixProductId)) || null;
    }, [productMap, matrixProductId]);

    const matrixCategoryName = useMemo(() => {
        if (!matrixProduct) return '';
        return matrixProduct.category_name ||
            (typeof matrixProduct.category === 'object' ? matrixProduct.category?.name : matrixProduct.category) ||
            '';
    }, [matrixProduct]);

    const matrixSizeChart = useMemo(() => {
        return getCategorySizeChart(matrixCategoryName);
    }, [matrixCategoryName]);

    const handleMatrixProductChange = (productId) => {
        setMatrixProductId(productId);
        if (matrixErrors.product_id) {
            setMatrixErrors(prev => ({ ...prev, product_id: null }));
        }
        const parent = productMap.get(Number(productId));
        if (parent?.sku) {
            setMatrixSkuPrefix(parent.sku);
        } else {
            setMatrixSkuPrefix('');
        }
        const catName = parent?.category_name || (typeof parent?.category === 'object' ? parent?.category?.name : parent?.category) || '';
        const chart = getCategorySizeChart(catName);
        if (chart) {
            setMatrixSizes(chart.quickPicks.slice(0, 4));
        } else {
            // Category has no size chart: clear sizes so user can generate by color only
            setMatrixSizes([]);
        }
    };

    const handleOpenMatrix = (preselectedProductId = null) => {
        const targetId = preselectedProductId || filterProduct || '';
        setMatrixProductId(targetId);
        const parent = productMap.get(Number(targetId));
        if (parent?.sku) {
            setMatrixSkuPrefix(parent.sku);
        } else {
            setMatrixSkuPrefix('');
        }
        const catName = parent?.category_name || (typeof parent?.category === 'object' ? parent?.category?.name : parent?.category) || '';
        const chart = getCategorySizeChart(catName);
        if (chart) {
            setMatrixSizes(chart.quickPicks.slice(0, 4));
        } else {
            setMatrixSizes([]);
        }
        setMatrixColors([]);
        setMatrixErrors({});
        setActiveTab('matrix');
    };

    const toggleMatrixSize = (sz) => {
        setMatrixSizes(prev => {
            const next = prev.includes(sz) ? prev.filter(x => x !== sz) : [...prev, sz];
            if (next.length > 0 || matrixColors.length > 0) {
                setMatrixErrors(e => ({ ...e, sizes_colors: null }));
            }
            return next;
        });
    };

    const toggleMatrixColor = (col) => {
        setMatrixColors(prev => {
            const next = prev.includes(col) ? prev.filter(x => x !== col) : [...prev, col];
            if (next.length > 0 || matrixSizes.length > 0) {
                setMatrixErrors(e => ({ ...e, sizes_colors: null }));
            }
            return next;
        });
    };

    const addCustomMatrixSize = () => {
        const val = matrixCustomSizeInput.trim();
        if (val && !matrixSizes.includes(val)) {
            setMatrixSizes(prev => [...prev, val]);
            setMatrixCustomSizeInput('');
            setMatrixErrors(e => ({ ...e, sizes_colors: null }));
        }
    };

    const addCustomMatrixColor = () => {
        const val = matrixCustomColorInput.trim();
        if (val && !matrixColors.includes(val)) {
            setMatrixColors(prev => [...prev, val]);
            setMatrixCustomColorInput('');
            setMatrixErrors(e => ({ ...e, sizes_colors: null }));
        }
    };

    const validateMatrixForm = () => {
        const errors = {};
        if (!matrixProductId || Number(matrixProductId) <= 0) {
            errors.product_id = 'Please select a parent product to generate variants for.';
        }

        if (matrixSizes.length === 0 && matrixColors.length === 0) {
            errors.sizes_colors = 'Please select or add at least one Size or Color to generate variants.';
        }

        if (matrixSkuPrefix.trim()) {
            const prefix = matrixSkuPrefix.trim().toUpperCase();
            if (prefix.length > 40) {
                errors.sku_prefix = 'SKU prefix cannot exceed 40 characters';
            } else if (/\s/.test(prefix)) {
                errors.sku_prefix = 'SKU prefix cannot contain spaces';
            } else if (!/^[A-Z0-9-]+$/.test(prefix)) {
                errors.sku_prefix = 'SKU prefix can only contain uppercase letters (A-Z), numbers (0-9), and hyphens (-)';
            } else if (prefix.startsWith('-') || prefix.endsWith('-') || /--/.test(prefix)) {
                errors.sku_prefix = 'SKU prefix cannot start/end with or contain consecutive hyphens (-)';
            }
        }

        if (matrixSellingPrice !== '') {
            const sp = Number(matrixSellingPrice);
            if (isNaN(sp) || sp <= 0) {
                errors.selling_price = 'Selling price must be greater than 0';
            } else if (sp > 999999.99) {
                errors.selling_price = 'Selling price exceeds maximum ₹9,99,999.99';
            }
        }

        if (matrixCostPrice !== '') {
            const cp = Number(matrixCostPrice);
            if (isNaN(cp) || cp < 0) {
                errors.cost_price = 'Cost price cannot be negative';
            } else if (cp > 999999.99) {
                errors.cost_price = 'Cost price exceeds maximum ₹9,99,999.99';
            }
        }

        setMatrixErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleGenerateMatrix = async (e) => {
        e.preventDefault();
        if (!validateMatrixForm()) return;

        setMatrixGenerating(true);
        try {
            const payload = {
                product_id: Number(matrixProductId),
                sizes: matrixSizes,
                colors: matrixColors,
                auto_generate_barcode: matrixAutoBarcode
            };

            if (matrixSkuPrefix.trim()) {
                payload.sku_prefix = matrixSkuPrefix.trim().toUpperCase();
            }

            if (matrixSellingPrice !== '') {
                payload.selling_price = Number(matrixSellingPrice);
            }
            if (matrixCostPrice !== '') {
                payload.cost_price = Number(matrixCostPrice);
            }

            const res = await productService.generateVariantMatrix(payload);
            const data = res?.data ?? res;
            const generatedCount = data.generated_count || (data.variants ? data.variants.length : 0);

            showNotify('success', `Successfully generated ${generatedCount} variants for "${data.product_name || 'product'}"!`);

            // Switch to list filtered by this product
            setFilterProduct(String(matrixProductId));
            setPage(1);
            fetchVariantsList(1);
            if (typeof onRefresh === 'function') {
                onRefresh();
            }
            setActiveTab('list');
        } catch (err) {
            console.error('Matrix generation failed:', err);
            const message = extractErrorMessage(err, 'Failed to generate variant matrix');
            setMatrixErrors(prev => ({ ...prev, submit: message }));
            showNotify('error', message);
        } finally {
            setMatrixGenerating(false);
        }
    };

    const totalPages = Math.max(1, Math.ceil(totalVariants / pageSize));

    if (!isOpen) return null;

    return (
        <div className="ec-modal-overlay" onClick={onClose} style={{ zIndex: 2500, overflowY: 'auto', padding: '20px 10px' }}>
            <div
                className="ec-modal"
                style={{
                    maxWidth: 1040,
                    width: '95%',
                    maxHeight: '92vh',
                    display: 'flex',
                    flexDirection: 'column',
                    borderRadius: 14,
                    overflow: 'hidden',
                    background: '#ffffff',
                    boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)'
                }}
                onClick={e => e.stopPropagation()}
            >
                {/* 1. MODAL HEADER */}
                <div className="ec-modal-header" style={{ padding: '16px 24px', borderBottom: '1px solid #e5e7eb', background: '#f9fafb' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <span style={{ fontSize: 22, display: 'inline-flex', alignItems: 'center' }}>🛒</span>
                        <div>
                            <h3 style={{ margin: 0, fontWeight: 700, fontSize: 17, color: '#111827', display: 'flex', alignItems: 'center', gap: 8 }}>
                                Product Variant Master
                                <span style={{ fontSize: 11, background: '#eef2ff', color: '#4f46e5', padding: '2px 8px', borderRadius: 12, fontWeight: 600 }}>
                                    POS & Catalog
                                </span>
                            </h3>
                            <p style={{ margin: '2px 0 0', fontSize: 12, color: '#6b7280' }}>
                                Manage variant SKUs, barcodes, sizes, colors, attributes, and generate variant matrices
                            </p>
                        </div>
                    </div>

                    <button
                        className="ec-modal-close"
                        onClick={onClose}
                        title="Close"
                        style={{
                            width: 32,
                            height: 32,
                            borderRadius: '50%',
                            display: 'grid',
                            placeItems: 'center',
                            border: 'none',
                            background: '#f3f4f6',
                            color: '#6b7280',
                            cursor: 'pointer',
                            fontSize: 16
                        }}
                    >
                        ✕
                    </button>
                </div>

                {/* 2. TAB NAVIGATION BAR */}
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0 24px',
                    borderBottom: '1px solid #e5e7eb',
                    background: '#ffffff'
                }}>
                    <div style={{ display: 'flex', gap: 24 }}>
                        <button
                            type="button"
                            onClick={() => setActiveTab('list')}
                            style={{
                                background: 'none',
                                border: 'none',
                                borderBottom: activeTab === 'list' ? '2px solid #6366f1' : '2px solid transparent',
                                color: activeTab === 'list' ? '#6366f1' : '#6b7280',
                                fontWeight: activeTab === 'list' ? 600 : 500,
                                fontSize: 13,
                                padding: '14px 4px',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6
                            }}
                        >
                            <BsLayers size={14} />
                            All Variants
                            <span style={{
                                background: activeTab === 'list' ? '#e0e7ff' : '#f3f4f6',
                                color: activeTab === 'list' ? '#4338ca' : '#6b7280',
                                fontSize: 11,
                                padding: '1px 6px',
                                borderRadius: 10
                            }}>
                                {totalVariants}
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={() => handleOpenCreate()}
                            style={{
                                background: 'none',
                                border: 'none',
                                borderBottom: activeTab === 'create' ? '2px solid #6366f1' : '2px solid transparent',
                                color: activeTab === 'create' ? '#6366f1' : '#6b7280',
                                fontWeight: activeTab === 'create' ? 600 : 500,
                                fontSize: 13,
                                padding: '14px 4px',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6
                            }}
                        >
                            <BsPlus size={16} />
                            Create Variant
                        </button>

                        {activeTab === 'edit' && (
                            <button
                                type="button"
                                style={{
                                    background: 'none',
                                    border: 'none',
                                    borderBottom: '2px solid #6366f1',
                                    color: '#6366f1',
                                    fontWeight: 600,
                                    fontSize: 13,
                                    padding: '14px 4px',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 6
                                }}
                            >
                                <BsPencilFill size={12} />
                                Edit Variant #{editingVariantId}
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={() => handleOpenMatrix()}
                            style={{
                                background: 'none',
                                border: 'none',
                                borderBottom: activeTab === 'matrix' ? '2px solid #6366f1' : '2px solid transparent',
                                color: activeTab === 'matrix' ? '#6366f1' : '#6b7280',
                                fontWeight: activeTab === 'matrix' ? 600 : 500,
                                fontSize: 13,
                                padding: '14px 4px',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6
                            }}
                        >
                            <BsGrid3X3Gap size={13} />
                            Matrix Generator
                            <span style={{ fontSize: 10, background: '#fef3c7', color: '#b45309', padding: '1px 5px', borderRadius: 8, fontWeight: 700 }}>
                                Fast
                            </span>
                        </button>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {activeTab === 'list' && (
                            <>
                                <button
                                    type="button"
                                    disabled={autoAssigningBarcodes}
                                    onClick={async () => {
                                        if (autoAssigningBarcodes) return;
                                        setAutoAssigningBarcodes(true);
                                        try {
                                            const res = await productService.generateMissingVariantBarcodes();
                                            const count = res?.data?.updated_count ?? res?.data?.generated_count ?? res?.updated_count ?? res?.generated_count ?? res?.data?.variants?.length ?? 0;
                                            showNotify('success', `Successfully auto-generated ${count} missing variant barcodes.`);
                                            fetchVariantsList(page);
                                            if (typeof onRefresh === 'function') onRefresh();
                                        } catch (err) {
                                            console.error('Failed to generate missing barcodes:', err);
                                            const msg = err?.response?.data?.message ||
                                                (typeof err?.response?.data?.detail === 'string' ? err?.response?.data?.detail : err?.response?.data?.detail?.message) ||
                                                'Failed to auto-generate missing barcodes';
                                            showNotify('error', msg);
                                        } finally {
                                            setAutoAssigningBarcodes(false);
                                        }
                                    }}
                                    className="adm-btn-secondary"
                                    title="Auto-generate barcodes for all variants without a barcode"
                                    style={{
                                        padding: '6px 10px',
                                        fontSize: 12,
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 4,
                                        cursor: autoAssigningBarcodes ? 'wait' : 'pointer',
                                        opacity: autoAssigningBarcodes ? 0.7 : 1
                                    }}
                                >
                                    {autoAssigningBarcodes ? 'Assigning...' : 'Auto-assign Missing Barcodes'}
                                </button>
                            </>
                        )}
                    </div>
                </div>

                {/* 3. NOTIFICATION BANNER */}
                {notification && (
                    <div style={{
                        padding: '10px 24px',
                        background: notification.type === 'success' ? '#ecfdf5' : '#fef2f2',
                        borderBottom: `1px solid ${notification.type === 'success' ? '#a7f3d0' : '#fecaca'}`,
                        color: notification.type === 'success' ? '#065f46' : '#991b1b',
                        fontSize: 13,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            {notification.type === 'success' ? <BsCheckCircle size={15} /> : <BsExclamationCircle size={15} />}
                            <span>{notification.message}</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setNotification(null)}
                            style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontSize: 14, fontWeight: 700 }}
                        >
                            ✕
                        </button>
                    </div>
                )}

                {/* 4. MODAL BODY (TABS) */}
                <div style={{ padding: '20px 24px', overflowY: 'auto', flex: 1 }}>

                    {/* ======================================================== */}
                    {/* TAB 1: ALL VARIANTS LIST VIEW                           */}
                    {/* ======================================================== */}
                    {activeTab === 'list' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                            {/* Filter Bar - Single Horizontal Row on Desktop */}
                            <div
                                className="variant-horizontal-filter-bar"
                                style={{
                                    display: 'flex',
                                    flexDirection: 'row',
                                    alignItems: 'flex-end',
                                    gap: 10,
                                    background: '#f9fafb',
                                    padding: '12px 14px',
                                    borderRadius: 10,
                                    border: '1px solid #e5e7eb',
                                    width: '100%',
                                    boxSizing: 'border-box'
                                }}
                            >
                                {/* 1. Filter by Parent Product */}
                                <div style={{ flex: '1.2 1 180px', minWidth: 150 }}>
                                    <label style={{ fontSize: 11, fontWeight: 600, color: '#4b5563', display: 'block', marginBottom: 4 }}>
                                        Filter by Parent Product
                                    </label>
                                    <select
                                        value={filterProduct}
                                        onChange={e => {
                                            setFilterProduct(e.target.value);
                                            setPage(1);
                                        }}
                                        style={{
                                            width: '100%',
                                            height: 38,
                                            padding: '0 10px',
                                            borderRadius: 6,
                                            border: '1px solid #d1d5db',
                                            fontSize: 12,
                                            background: '#ffffff',
                                            boxSizing: 'border-box'
                                        }}
                                    >
                                        <option value="">All Products ({actualProducts.length})</option>
                                        {actualProducts.map(p => (
                                            <option key={p.id} value={p.id}>
                                                {p.name} {p.sku ? `(${p.sku})` : ''}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                {/* 2. Search Variant / SKU / Barcode (wider than dropdowns) */}
                                <div style={{ flex: '2 1 240px', minWidth: 200 }}>
                                    <label style={{ fontSize: 11, fontWeight: 600, color: '#4b5563', display: 'block', marginBottom: 4 }}>
                                        Search Variant / SKU / Barcode
                                    </label>
                                    <form onSubmit={handleSearchSubmit} style={{ position: 'relative', width: '100%', margin: 0 }}>
                                        <input
                                            type="text"
                                            value={filterSearch}
                                            onChange={e => setFilterSearch(e.target.value)}
                                            placeholder="Search variant name, SKU, or barcode..."
                                            style={{
                                                width: '100%',
                                                height: 38,
                                                padding: '0 32px 0 10px',
                                                borderRadius: 6,
                                                border: '1px solid #d1d5db',
                                                fontSize: 12,
                                                boxSizing: 'border-box',
                                                background: '#ffffff'
                                            }}
                                        />
                                        <button
                                            type="submit"
                                            style={{
                                                position: 'absolute',
                                                right: 8,
                                                top: '50%',
                                                transform: 'translateY(-50%)',
                                                background: 'none',
                                                border: 'none',
                                                cursor: 'pointer',
                                                color: '#6b7280',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                padding: 0
                                            }}
                                            title="Search"
                                        >
                                            <BsSearch size={13} />
                                        </button>
                                    </form>
                                </div>
                                {/* 5. Status */}
                                <div style={{ flex: '1 1 120px', minWidth: 110 }}>
                                    <label style={{ fontSize: 11, fontWeight: 600, color: '#4b5563', display: 'block', marginBottom: 4 }}>
                                        Status
                                    </label>
                                    <select
                                        value={filterStatus}
                                        onChange={e => {
                                            setFilterStatus(e.target.value);
                                            setPage(1);
                                        }}
                                        style={{
                                            width: '100%',
                                            height: 38,
                                            padding: '0 10px',
                                            borderRadius: 6,
                                            border: '1px solid #d1d5db',
                                            fontSize: 12,
                                            background: '#ffffff',
                                            boxSizing: 'border-box'
                                        }}
                                    >
                                        <option value="all">All Statuses</option>
                                        <option value="active">Active Only</option>
                                        <option value="inactive">Inactive Only</option>
                                    </select>
                                </div>
                            </div>

                            {/* Action shortcuts */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <div style={{ fontSize: 12, color: '#6b7280' }}>
                                    Showing <strong style={{ color: '#111827' }}>{variants.length}</strong> of <strong style={{ color: '#111827' }}>{totalVariants}</strong> variants
                                    {filterProduct && productMap.get(Number(filterProduct)) && (
                                        <span> for <em>{productMap.get(Number(filterProduct)).name}</em></span>
                                    )}
                                </div>
                                <div style={{ position: 'relative' }}>
                                    <button
                                        type="button"
                                        onClick={() => setShowColumnMenu(prev => !prev)}
                                        title="Column Visibility"
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 6,
                                            padding: '6px 10px',
                                            borderRadius: 6,
                                            border: '1px solid #d1d5db',
                                            background: '#ffffff',
                                            color: '#374151',
                                            fontSize: 12,
                                            fontWeight: 600,
                                            cursor: 'pointer'
                                        }}
                                    >
                                        <BsEye size={14} />
                                        <span>Columns</span>
                                    </button>
                                    {showColumnMenu && (
                                        <div
                                            style={{
                                                position: 'absolute',
                                                right: 0,
                                                top: '100%',
                                                marginTop: 4,
                                                background: '#ffffff',
                                                border: '1px solid #e5e7eb',
                                                borderRadius: 8,
                                                boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)',
                                                padding: '8px 12px',
                                                zIndex: 50,
                                                minWidth: 160,
                                                display: 'flex',
                                                flexDirection: 'column',
                                                gap: 6
                                            }}
                                        >
                                            {[
                                                { key: 'sku', label: 'SKU' },
                                                { key: 'sizeColor', label: 'Size & Color' },
                                                { key: 'attributes', label: 'Attributes' },
                                            ].map(col => (
                                                <label
                                                    key={col.key}
                                                    style={{
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: 8,
                                                        fontSize: 12,
                                                        color: '#374151',
                                                        cursor: 'pointer'
                                                    }}
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={visibleColumns[col.key]}
                                                        onChange={() => setVisibleColumns(prev => ({ ...prev, [col.key]: !prev[col.key] }))}
                                                    />
                                                    {col.label}
                                                </label>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Variants Table */}
                            <div style={{ border: '1px solid #e5e7eb', borderRadius: 8, overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%' }}>
                                <table style={{ width: '100%', minWidth: 980, borderCollapse: 'collapse', textAlign: 'left', fontSize: 12 }}>
                                    <thead>
                                        <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', color: '#4b5563', fontWeight: 600 }}>
                                            <th style={{ padding: '10px 12px', width: 64, whiteSpace: 'nowrap' }}>Sr. No.</th>
                                            <th style={{ padding: '10px 12px', minWidth: 160 }}>Variant Name</th>
                                            <th style={{ padding: '10px 12px', minWidth: 140 }}>Parent Product</th>
                                            {visibleColumns.sku && <th style={{ padding: '10px 12px', whiteSpace: 'nowrap', minWidth: 120 }}>SKU</th>}
                                            <th style={{ padding: '10px 12px', minWidth: 130 }}>Barcode</th>
                                            {visibleColumns.sizeColor && <th style={{ padding: '10px 12px', minWidth: 110 }}>Size & Color</th>}
                                            {visibleColumns.attributes && <th style={{ padding: '10px 12px', minWidth: 130 }}>Attributes</th>}
                                            <th style={{ padding: '10px 12px', textAlign: 'right', whiteSpace: 'nowrap', width: 110 }}>Selling Price</th>
                                            <th style={{ padding: '10px 12px', textAlign: 'right', whiteSpace: 'nowrap', width: 110 }}>Cost Price</th>
                                            <th style={{ padding: '10px 12px', textAlign: 'right', whiteSpace: 'nowrap', width: 130 }}>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {listLoading ? (
                                            <tr>
                                                <td colSpan="9" style={{ padding: '36px 14px', textAlign: 'center', color: '#6b7280' }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                                                        <BsArrowClockwise size={16} className="spin" />
                                                        Loading variants...
                                                    </div>
                                                </td>
                                            </tr>
                                        ) : variants.length === 0 ? (
                                            <tr>
                                                <td colSpan="9" style={{ padding: '40px 14px', textAlign: 'center', color: '#6b7280' }}>
                                                    <div style={{ maxWidth: 360, margin: '0 auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                                                        <BsGrid3X3Gap size={36} color="#d1d5db" />
                                                        <p style={{ margin: 0, fontWeight: 600, color: '#374151', fontSize: 14 }}>No product variants found</p>
                                                        <p style={{ margin: 0, fontSize: 12, color: '#9ca3af' }}>
                                                            {filterSearch || filterProduct || filterSize || filterColor
                                                                ? 'No variants match the current filters. Try resetting the filters.'
                                                                : 'Create individual variants or automatically generate a Size × Color matrix.'}
                                                        </p>
                                                        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleOpenCreate(filterProduct)}
                                                                className="adm-btn-primary"
                                                                style={{ padding: '6px 12px', fontSize: 12 }}
                                                            >
                                                                + Add Variant
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleOpenMatrix(filterProduct)}
                                                                className="adm-btn-secondary"
                                                                style={{ padding: '6px 12px', fontSize: 12 }}
                                                            >
                                                                ⚡ Generate Matrix
                                                            </button>
                                                        </div>
                                                    </div>
                                                </td>
                                            </tr>
                                        ) : (
                                            variants.map((v, idx) => {
                                                const parent = productMap.get(Number(v.product_id));
                                                const parentName = v.product_name || parent?.name || `Product #${v.product_id}`;
                                                const attrEntries = v.attributes && typeof v.attributes === 'object' ? Object.entries(v.attributes) : [];
                                                const isTogglingThis = togglingVariantId === v.id;
                                                const srNo = (page - 1) * pageSize + idx + 1;

                                                return (
                                                    <tr
                                                        key={v.id}
                                                        style={{
                                                            borderBottom: '1px solid #f3f4f6',
                                                            background: v.is_active ? '#ffffff' : '#fafafa'
                                                        }}
                                                    >
                                                        <td style={{ padding: '10px 12px', color: '#6b7280', fontWeight: 500, verticalAlign: 'middle' }}>
                                                            {srNo}
                                                        </td>
                                                        <td style={{ padding: '10px 14px', fontWeight: 600, color: '#111827' }}>
                                                            {v.variant_name}
                                                        </td>
                                                        <td style={{ padding: '10px 14px', color: '#4b5563' }}>
                                                            <div style={{ fontWeight: 500 }}>{parentName}</div>
                                                            {parent?.category_name && (
                                                                <span style={{ fontSize: 10, color: '#9ca3af' }}>{parent.category_name}</span>
                                                            )}
                                                        </td>
                                                        {visibleColumns.sku && (
                                                        <td style={{ padding: '10px 12px', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>
                                                            <span style={{
                                                                background: '#f3f4f6',
                                                                padding: '2px 6px',
                                                                borderRadius: 4,
                                                                fontFamily: 'monospace',
                                                                fontSize: 11,
                                                                color: '#374151',
                                                                whiteSpace: 'nowrap',
                                                                display: 'inline-block'
                                                            }}>
                                                                {v.sku}
                                                            </span>
                                                        </td>
                                                        )}
                                                        <td style={{ padding: '10px 14px' }}>
                                                            {v.barcode ? (
                                                                <span style={{ fontFamily: 'monospace', fontSize: 11, color: '#059669', fontWeight: 600 }}>
                                                                    {v.barcode}
                                                                </span>
                                                            ) : (
                                                                <button
                                                                    type="button"
                                                                    disabled={generatingVariantBarcodeId === v.id}
                                                                    onClick={async () => {
                                                                        if (generatingVariantBarcodeId === v.id) return;
                                                                        setGeneratingVariantBarcodeId(v.id);
                                                                        try {
                                                                            const res = await productService.generateVariantBarcode(v.id, false);
                                                                            const generated = res?.data?.barcode || res?.barcode;
                                                                            showNotify('success', `Barcode generated for ${v.sku}: ${generated}`);
                                                                            fetchVariantsList(page);
                                                                            if (typeof onRefresh === 'function') onRefresh();
                                                                        } catch (err) {
                                                                            const msg = err?.response?.data?.message ||
                                                                                (typeof err?.response?.data?.detail === 'string' ? err?.response?.data?.detail : err?.response?.data?.detail?.message) ||
                                                                                'Failed to generate barcode';
                                                                            showNotify('error', msg);
                                                                        } finally {
                                                                            setGeneratingVariantBarcodeId(null);
                                                                        }
                                                                    }}
                                                                    style={{
                                                                        background: 'none',
                                                                        border: 'none',
                                                                        color: '#6366f1',
                                                                        fontSize: 11,
                                                                        cursor: generatingVariantBarcodeId === v.id ? 'wait' : 'pointer',
                                                                        textDecoration: 'underline',
                                                                        padding: 0
                                                                    }}
                                                                    title="Generate Barcode for this variant"
                                                                >
                                                                    {generatingVariantBarcodeId === v.id ? 'Generating...' : '+ Generate'}
                                                                </button>
                                                            )}
                                                        </td>
                                                        {visibleColumns.sizeColor && (
                                                        <td style={{ padding: '10px 12px', verticalAlign: 'middle' }}>
                                                            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                                                                {v.size && (
                                                                    <span style={{
                                                                        background: '#ede9fe',
                                                                        color: '#6d28d9',
                                                                        padding: '1px 6px',
                                                                        borderRadius: 4,
                                                                        fontSize: 10,
                                                                        fontWeight: 600
                                                                    }}>
                                                                        {v.size}
                                                                    </span>
                                                                )}
                                                                {v.color && (
                                                                    <span style={{
                                                                        background: '#e0f2fe',
                                                                        color: '#0369a1',
                                                                        padding: '1px 6px',
                                                                        borderRadius: 4,
                                                                        fontSize: 10,
                                                                        fontWeight: 600
                                                                    }}>
                                                                        {v.color}
                                                                    </span>
                                                                )}
                                                                {!v.size && !v.color && <span style={{ color: '#d1d5db' }}>—</span>}
                                                            </div>
                                                        </td>
                                                        )}
                                                        {visibleColumns.attributes && (
                                                        <td style={{ padding: '10px 12px', verticalAlign: 'middle' }}>
                                                            {attrEntries.length > 0 ? (
                                                                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', maxWidth: 160 }}>
                                                                    {attrEntries.slice(0, 2).map(([k, val]) => (
                                                                        <span key={k} style={{
                                                                            background: '#f3f4f6',
                                                                            color: '#4b5563',
                                                                            fontSize: 10,
                                                                            padding: '1px 5px',
                                                                            borderRadius: 3
                                                                        }}>
                                                                            {k}: {String(val)}
                                                                        </span>
                                                                    ))}
                                                                    {attrEntries.length > 2 && (
                                                                        <span style={{ fontSize: 10, color: '#9ca3af' }}>+{attrEntries.length - 2} more</span>
                                                                    )}
                                                                </div>
                                                            ) : (
                                                                <span style={{ color: '#d1d5db' }}>—</span>
                                                            )}
                                                        </td>
                                                        )}
                                                        {(() => {
                                                            const rawSellingPrice = (v.effective_selling_price !== null && v.effective_selling_price !== undefined && Number(v.effective_selling_price) > 0)
                                                                ? v.effective_selling_price
                                                                : (v.selling_price !== null && v.selling_price !== undefined && Number(v.selling_price) > 0)
                                                                    ? v.selling_price
                                                                    : (v.price !== null && v.price !== undefined && Number(v.price) > 0)
                                                                        ? v.price
                                                                        : (parent?.selling_price ?? parent?.price ?? parent?.mrp ?? null);

                                                            const rawCostPrice = (v.effective_cost_price !== null && v.effective_cost_price !== undefined && Number(v.effective_cost_price) > 0)
                                                                ? v.effective_cost_price
                                                                : (v.cost_price !== null && v.cost_price !== undefined && Number(v.cost_price) > 0)
                                                                    ? v.cost_price
                                                                    : (v.cost !== null && v.cost !== undefined && Number(v.cost) > 0)
                                                                        ? v.cost
                                                                        : (parent?.cost_price ?? parent?.cost ?? null);

                                                            return (
                                                                <>
                                                                    <td style={{ padding: '10px 12px', whiteSpace: 'nowrap', textAlign: 'right', verticalAlign: 'middle', fontWeight: 400, color: '#111827' }}>
                                                                        {fmt(rawSellingPrice)}
                                                                    </td>
                                                                    <td style={{ padding: '10px 12px', whiteSpace: 'nowrap', textAlign: 'right', verticalAlign: 'middle', color: '#4b5563' }}>
                                                                        {rawCostPrice !== null && rawCostPrice !== undefined && Number(rawCostPrice) > 0 ? fmt(rawCostPrice) : '—'}
                                                                    </td>
                                                                </>
                                                            );
                                                        })()}
                                                        <td style={{ padding: '10px 12px', textAlign: 'right', verticalAlign: 'middle' }}>
                                                            <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                                                                {/* Status Toggle */}
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleToggleVariantStatus(v)}
                                                                    disabled={isTogglingThis}
                                                                    title={v.is_active ? "Active (Click to deactivate)" : "Inactive (Click to activate)"}
                                                                    style={{
                                                                        display: 'inline-flex',
                                                                        alignItems: 'center',
                                                                        justifyContent: 'center',
                                                                        width: 32,
                                                                        height: 28,
                                                                        borderRadius: 6,
                                                                        border: '1px solid #e5e7eb',
                                                                        background: '#fff',
                                                                        cursor: isTogglingThis ? 'wait' : 'pointer'
                                                                    }}
                                                                >
                                                                    {isTogglingThis ? (
                                                                        <BsArrowClockwise size={12} className="spin" color="#6366f1" />
                                                                    ) : v.is_active ? (
                                                                        <BsToggleOn size={18} color="#10b981" />
                                                                    ) : (
                                                                        <BsToggleOff size={18} color="#9ca3af" />
                                                                    )}
                                                                </button>
                                                                {/* View Variant */}
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setViewingVariant(v)}
                                                                    title="View Variant Details"
                                                                    style={{
                                                                        width: 28,
                                                                        height: 28,
                                                                        padding: 0,
                                                                        display: 'inline-flex',
                                                                        alignItems: 'center',
                                                                        justifyContent: 'center',
                                                                        borderRadius: 6,
                                                                        border: '1px solid #d1d5db',
                                                                        background: '#ffffff',
                                                                        color: '#374151',
                                                                        cursor: 'pointer'
                                                                    }}
                                                                >
                                                                    <BsEye size={13} />
                                                                </button>
                                                                {/* Edit Variant */}
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleOpenEdit(v)}
                                                                    title="Edit Variant"
                                                                    style={{
                                                                        width: 28,
                                                                        height: 28,
                                                                        padding: 0,
                                                                        display: 'inline-flex',
                                                                        alignItems: 'center',
                                                                        justifyContent: 'center',
                                                                        borderRadius: 6,
                                                                        border: '1px solid #d1d5db',
                                                                        background: '#ffffff',
                                                                        color: '#374151',
                                                                        cursor: 'pointer'
                                                                    }}
                                                                >
                                                                    <BsPencilFill size={12} />
                                                                </button>

                                                                {/* Delete / Deactivate Variant */}
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setVariantToDelete(v)}
                                                                    title="Delete Variant"
                                                                    style={{
                                                                        width: 28,
                                                                        height: 28,
                                                                        padding: 0,
                                                                        display: 'inline-flex',
                                                                        alignItems: 'center',
                                                                        justifyContent: 'center',
                                                                        borderRadius: 6,
                                                                        border: '1px solid #fecaca',
                                                                        background: '#fff5f5',
                                                                        color: '#dc2626',
                                                                        cursor: 'pointer'
                                                                    }}
                                                                >
                                                                    <BsTrashFill size={12} />
                                                                </button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })
                                        )}
                                    </tbody>
                                </table>
                            </div>

                            {/* Product Master-Style Pagination */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, flexWrap: 'wrap', gap: 10 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                                    <span style={{ fontSize: 12, color: '#6b7280' }}>
                                        Showing {totalVariants === 0 ? 0 : (page - 1) * pageSize + 1}&ndash;{Math.min(page * pageSize, totalVariants)} of {totalVariants}
                                        &nbsp;|&nbsp; Page {page} of {totalPages}
                                    </span>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                        <span style={{ fontSize: 12, color: '#6b7280' }}>Entries per page:</span>
                                        <select
                                            value={pageSize}
                                            onChange={(e) => {
                                                setPageSize(Number(e.target.value));
                                                setPage(1);
                                            }}
                                            style={{
                                                padding: '3px 8px',
                                                borderRadius: 6,
                                                border: '1px solid #d1d5db',
                                                background: '#fff',
                                                fontSize: 12,
                                                color: '#374151',
                                                cursor: 'pointer',
                                                outline: 'none',
                                                fontWeight: 500
                                            }}
                                        >
                                            <option value={10}>10</option>
                                            <option value={20}>20</option>
                                            <option value={50}>50</option>
                                            <option value={100}>100</option>
                                        </select>
                                    </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                    <button
                                        type="button"
                                        disabled={page <= 1}
                                        onClick={() => setPage(p => Math.max(1, p - 1))}
                                        className="adm-btn-secondary"
                                        style={{ padding: '5px 10px', fontSize: 12, opacity: page <= 1 ? 0.5 : 1, cursor: page <= 1 ? 'not-allowed' : 'pointer' }}
                                    >
                                        <BsChevronLeft size={10} /> Previous
                                    </button>
                                    <span style={{ fontSize: 12, fontWeight: 600, color: '#374151', padding: '0 6px' }}>
                                        {page}
                                    </span>
                                    <button
                                        type="button"
                                        disabled={page >= totalPages}
                                        onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                                        className="adm-btn-secondary"
                                        style={{ padding: '5px 10px', fontSize: 12, opacity: page >= totalPages ? 0.5 : 1, cursor: page >= totalPages ? 'not-allowed' : 'pointer' }}
                                    >
                                        Next <BsChevronRight size={10} />
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ======================================================== */}
                    {/* TAB 2 & 3: CREATE / EDIT VARIANT FORM                   */}
                    {/* ======================================================== */}
                    {(activeTab === 'create' || activeTab === 'edit') && (
                        <form onSubmit={handleSaveVariant} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                            <div style={{
                                background: '#f8fafc',
                                padding: '12px 16px',
                                borderRadius: 8,
                                border: '1px solid #e2e8f0',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between'
                            }}>
                                <div>
                                    <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#1e293b' }}>
                                        {activeTab === 'edit' ? `Edit Variant: ${formVariantName || formSku}` : 'Create New Product Variant'}
                                    </h4>
                                    <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>
                                        {activeTab === 'edit'
                                            ? 'Update variant details, SKU, barcode, size, color, attributes, and pricing overrides.'
                                            : 'Add an individual variant under a parent product catalog item.'}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('list')}
                                    className="adm-btn-secondary"
                                    style={{ padding: '6px 12px', fontSize: 12 }}
                                >
                                    Back to Variants List
                                </button>
                            </div>

                            {/* Parent Product Selector */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 6 }}>
                                <label style={{ fontSize: 12, fontWeight: 600, color: '#374151' }}>
                                    Parent Product <span style={{ color: 'red' }}>*</span>
                                </label>
                                {activeTab === 'edit' ? (
                                    <div style={{
                                        padding: '10px 12px',
                                        background: '#f3f4f6',
                                        borderRadius: 6,
                                        border: '1px solid #e5e7eb',
                                        fontSize: 13,
                                        color: '#374151',
                                        fontWeight: 600
                                    }}>
                                        {productMap.get(Number(formParentId))?.name || `Product ID #${formParentId}`}
                                        <span style={{ fontSize: 11, color: '#6b7280', fontWeight: 400, marginLeft: 8 }}>
                                            (Parent product cannot be changed for an existing variant)
                                        </span>
                                    </div>
                                ) : (
                                    <>
                                        <select
                                            value={formParentId}
                                            onChange={e => {
                                                setFormParentId(e.target.value);
                                                if (formErrors.product_id) {
                                                    setFormErrors(prev => ({ ...prev, product_id: null }));
                                                }
                                            }}
                                            style={{
                                                width: '100%',
                                                padding: '9px 12px',
                                                borderRadius: 6,
                                                border: `1px solid ${formErrors.product_id ? '#ef4444' : '#d1d5db'}`,
                                                fontSize: 13,
                                                background: '#ffffff',
                                                boxSizing: 'border-box'
                                            }}
                                        >
                                            <option value="">-- Select Parent Product --</option>
                                            {actualProducts.map(p => (
                                                <option key={p.id} value={p.id}>
                                                    {p.name} {p.sku ? `(SKU: ${p.sku})` : ''} {p.category_name ? `• ${p.category_name}` : ''} {backendVariantCounts[p.id] !== undefined ? `[${backendVariantCounts[p.id]} variant${backendVariantCounts[p.id] === 1 ? '' : 's'}]` : ''}
                                                </option>
                                            ))}
                                        </select>
                                        {selectedProduct && (
                                            <div style={{
                                                marginTop: 6,
                                                padding: '10px 14px',
                                                background: '#f8fafc',
                                                borderRadius: 8,
                                                border: '1px solid #e2e8f0',
                                                display: 'grid',
                                                gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                                                gap: 10,
                                                fontSize: 12
                                            }}>
                                                <div>
                                                    <span style={{ color: '#64748b', display: 'block', fontSize: 11, fontWeight: 500 }}>Selected Product</span>
                                                    <strong style={{ color: '#0f172a' }}>{selectedProduct.name}</strong>
                                                </div>
                                                <div>
                                                    <span style={{ color: '#64748b', display: 'block', fontSize: 11, fontWeight: 500 }}>Parent SKU</span>
                                                    <span style={{ color: '#0f172a', fontFamily: 'monospace', fontWeight: 600 }}>{selectedProduct.sku || '—'}</span>
                                                </div>
                                                <div>
                                                    <span style={{ color: '#64748b', display: 'block', fontSize: 11, fontWeight: 500 }}>Category</span>
                                                    <span style={{ color: '#4f46e5', fontWeight: 600 }}>{activeCategoryName || 'Unassigned'}</span>
                                                </div>
                                                <div>
                                                    <span style={{ color: '#64748b', display: 'block', fontSize: 11, fontWeight: 500 }}>Variant Count</span>
                                                    <span style={{ color: '#0f172a', fontWeight: 600 }}>{backendVariantCounts[selectedProduct.id] ?? 0}</span>
                                                </div>
                                                <div>
                                                    <span style={{ color: '#64748b', display: 'block', fontSize: 11, fontWeight: 500 }}>Parent Base Price</span>
                                                    <span style={{ color: '#0f172a', fontWeight: 600 }}>
                                                        {fmt(selectedProduct.selling_price || selectedProduct.price)}
                                                    </span>
                                                </div>
                                            </div>
                                        )}
                                    </>
                                )}
                                {formErrors.product_id && (
                                    <span style={{ color: '#ef4444', fontSize: 11, fontWeight: 500 }}>{formErrors.product_id}</span>
                                )}
                            </div>

                            {/* Variant Name & SKU */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                                <div>
                                    <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 }}>
                                        Variant Name <span style={{ color: 'red' }}>*</span>
                                    </label>
                                    <input
                                        type="text"
                                        value={formVariantName}
                                        onChange={e => {
                                            setFormVariantName(e.target.value);
                                            if (formErrors.variant_name) {
                                                setFormErrors(prev => ({ ...prev, variant_name: null }));
                                            }
                                        }}
                                        placeholder="e.g. Classic Cotton T-Shirt - Black / M"
                                        style={{
                                            width: '100%',
                                            padding: '9px 12px',
                                            borderRadius: 6,
                                            border: `1px solid ${formErrors.variant_name ? '#ef4444' : '#d1d5db'}`,
                                            fontSize: 13,
                                            boxSizing: 'border-box'
                                        }}
                                    />
                                    {formErrors.variant_name && (
                                        <span style={{ color: '#ef4444', fontSize: 11, fontWeight: 500 }}>{formErrors.variant_name}</span>
                                    )}
                                </div>

                                <div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                                        <label style={{ fontSize: 12, fontWeight: 600, color: '#374151' }}>
                                            SKU <span style={{ color: 'red' }}>*</span>
                                        </label>
                                        <button
                                            type="button"
                                            onClick={generateSkuSuggestion}
                                            style={{
                                                background: 'none',
                                                border: 'none',
                                                color: '#6366f1',
                                                fontSize: 11,
                                                fontWeight: 600,
                                                cursor: 'pointer',
                                                padding: 0
                                            }}
                                        >
                                            Generate SKU
                                        </button>
                                    </div>
                                    <input
                                        type="text"
                                        value={formSku}
                                        maxLength={50}
                                        onChange={e => {
                                            setFormSku(e.target.value.toUpperCase());
                                            if (formErrors.sku) {
                                                setFormErrors(prev => ({ ...prev, sku: null }));
                                            }
                                        }}
                                        placeholder="e.g. CLO-NIKE-TSHIRT-BLK-M"
                                        style={{
                                            width: '100%',
                                            padding: '9px 12px',
                                            borderRadius: 6,
                                            border: `1px solid ${formErrors.sku ? '#ef4444' : '#d1d5db'}`,
                                            fontSize: 13,
                                            boxSizing: 'border-box',
                                            fontFamily: 'monospace'
                                        }}
                                    />
                                    {formErrors.sku && (
                                        <span style={{ color: '#ef4444', fontSize: 11, fontWeight: 500 }}>{formErrors.sku}</span>
                                    )}
                                </div>
                            </div>

                            {/* Barcode & Auto-barcode */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                                <div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                                        <label style={{ fontSize: 12, fontWeight: 600, color: '#374151' }}>
                                            Barcode (Optional, 8-50 digits)
                                        </label>
                                        {activeTab === 'create' && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const prefix = "20";
                                                    let body = "";
                                                    for (let i = 0; i < 10; i++) {
                                                        body += Math.floor(Math.random() * 10).toString();
                                                    }
                                                    const full12 = prefix + body;
                                                    let sum = 0;
                                                    for (let i = 0; i < 12; i++) {
                                                        const digit = parseInt(full12[i], 10);
                                                        sum += (i % 2 === 0) ? digit : digit * 3;
                                                    }
                                                    const checkDigit = (10 - (sum % 10)) % 10;
                                                    const ean13 = full12 + checkDigit.toString();
                                                    setFormBarcode(ean13);
                                                    if (formErrors.barcode) {
                                                        setFormErrors(prev => ({ ...prev, barcode: null }));
                                                    }
                                                    showNotify('success', `Barcode generated: ${ean13}`);
                                                }}
                                                style={{
                                                    background: 'none',
                                                    border: 'none',
                                                    color: '#6366f1',
                                                    fontSize: 11,
                                                    fontWeight: 600,
                                                    cursor: 'pointer',
                                                    padding: 0
                                                }}
                                            >
                                                Generate Barcode
                                            </button>
                                        )}
                                    </div>
                                    <input
                                        type="text"
                                        value={formBarcode}
                                        onChange={e => {
                                            setFormBarcode(e.target.value);
                                            if (formErrors.barcode) {
                                                setFormErrors(prev => ({ ...prev, barcode: null }));
                                            }
                                        }}
                                        placeholder="e.g. 8901234567890"
                                        style={{
                                            width: '100%',
                                            padding: '9px 12px',
                                            borderRadius: 6,
                                            border: `1px solid ${formErrors.barcode ? '#ef4444' : '#d1d5db'}`,
                                            fontSize: 13,
                                            boxSizing: 'border-box',
                                            fontFamily: 'monospace'
                                        }}
                                    />
                                    {formErrors.barcode && (
                                        <span style={{ color: '#ef4444', fontSize: 11, fontWeight: 500 }}>{formErrors.barcode}</span>
                                    )}
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', paddingTop: 20 }}>
                                    {activeTab === 'create' && (
                                        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#374151', cursor: 'pointer' }}>
                                            <input
                                                type="checkbox"
                                                checked={formAutoBarcode}
                                                onChange={e => setFormAutoBarcode(e.target.checked)}
                                            />
                                            <span>Auto-generate unique EAN-13 Barcode if blank</span>
                                        </label>
                                    )}
                                    {activeTab === 'edit' && editingVariantId && (
                                        <button
                                            type="button"
                                            disabled={generatingFormBarcode}
                                            onClick={async () => {
                                                if (generatingFormBarcode) return;
                                                setGeneratingFormBarcode(true);
                                                try {
                                                    const res = await productService.generateVariantBarcode(editingVariantId, true);
                                                    const generated = res?.data?.barcode || res?.barcode;
                                                    if (generated) {
                                                        setFormBarcode(generated);
                                                        if (formErrors.barcode) {
                                                            setFormErrors(prev => ({ ...prev, barcode: null }));
                                                        }
                                                        showNotify('success', `Barcode generated: ${generated}`);
                                                    }
                                                } catch (err) {
                                                    console.error('Failed to generate variant barcode:', err);
                                                    const msg = err?.response?.data?.message ||
                                                        (typeof err?.response?.data?.detail === 'string' ? err?.response?.data?.detail : err?.response?.data?.detail?.message) ||
                                                        'Failed to generate barcode';
                                                    showNotify('error', msg);
                                                } finally {
                                                    setGeneratingFormBarcode(false);
                                                }
                                            }}
                                            style={{
                                                padding: '7px 12px',
                                                borderRadius: 6,
                                                border: '1px solid #c7d2fe',
                                                background: '#eef2ff',
                                                color: '#4f46e5',
                                                fontSize: 12,
                                                fontWeight: 600,
                                                cursor: generatingFormBarcode ? 'wait' : 'pointer',
                                                opacity: generatingFormBarcode ? 0.7 : 1
                                            }}
                                        >
                                            {generatingFormBarcode ? 'Generating...' : 'Auto-generate EAN-13 Barcode'}
                                        </button>
                                    )}
                                </div>
                            </div>

                            {/* Size & Color */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                                <div>
                                    <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 }}>
                                        Size (Optional, max 50 chars)
                                        {activeCategoryName && (
                                            <span style={{ fontWeight: 500, color: '#6366f1', marginLeft: 6 }}>
                                                [{activeCategoryName}]
                                            </span>
                                        )}
                                    </label>
                                    <input
                                        type="text"
                                        value={formSize}
                                        onChange={e => {
                                            setFormSize(e.target.value);
                                            if (formErrors.size) setFormErrors(prev => ({ ...prev, size: null }));
                                        }}
                                        placeholder={activeSizeChart ? `e.g. ${activeSizeChart.quickPicks.join(', ')}` : "e.g. Custom size or leave blank"}
                                        style={{
                                            width: '100%',
                                            padding: '9px 12px',
                                            borderRadius: 6,
                                            border: `1px solid ${formErrors.size ? '#ef4444' : '#d1d5db'}`,
                                            fontSize: 13,
                                            boxSizing: 'border-box'
                                        }}
                                    />
                                    {formErrors.size && (
                                        <span style={{ color: '#ef4444', fontSize: 11, fontWeight: 500 }}>{formErrors.size}</span>
                                    )}
                                    {activeSizeChart ? (
                                        <div style={{ marginTop: 6 }}>
                                            <div style={{ fontSize: 11, color: '#6b7280', marginBottom: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                <span>Size Chart ({activeSizeChart.label}):</span>
                                                {formSize && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setFormSize('')}
                                                        style={{ background: 'none', border: 'none', color: '#ef4444', fontSize: 10, cursor: 'pointer', padding: 0 }}
                                                    >
                                                        Clear Size
                                                    </button>
                                                )}
                                            </div>
                                            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                                                {activeSizeChart.sizes.map(sz => (
                                                    <button
                                                        key={sz}
                                                        type="button"
                                                        onClick={() => {
                                                            setFormSize(sz);
                                                            if (formErrors.size) setFormErrors(prev => ({ ...prev, size: null }));
                                                        }}
                                                        style={{
                                                            fontSize: 11,
                                                            padding: '2px 8px',
                                                            borderRadius: 4,
                                                            border: '1px solid #e5e7eb',
                                                            background: formSize === sz ? '#ede9fe' : '#ffffff',
                                                            color: formSize === sz ? '#6d28d9' : '#4b5563',
                                                            fontWeight: formSize === sz ? 700 : 400,
                                                            cursor: 'pointer'
                                                        }}
                                                    >
                                                        {sz}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    ) : (
                                        <div style={{ marginTop: 6, fontSize: 11, color: '#6b7280', background: '#f3f4f6', padding: '6px 10px', borderRadius: 4 }}>
                                            ℹ️ No size chart configured for category &ldquo;{activeCategoryName || 'unassigned'}&rdquo;. Sizes are optional or you can enter a custom size above.
                                        </div>
                                    )}
                                </div>

                                <div>
                                    <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 }}>
                                        Color (Optional, max 50 chars)
                                    </label>
                                    <input
                                        type="text"
                                        value={formColor}
                                        onChange={e => {
                                            setFormColor(e.target.value);
                                            if (formErrors.color) setFormErrors(prev => ({ ...prev, color: null }));
                                        }}
                                        placeholder="e.g. Black, White, Navy Blue"
                                        style={{
                                            width: '100%',
                                            padding: '9px 12px',
                                            borderRadius: 6,
                                            border: `1px solid ${formErrors.color ? '#ef4444' : '#d1d5db'}`,
                                            fontSize: 13,
                                            boxSizing: 'border-box'
                                        }}
                                    />
                                    {formErrors.color && (
                                        <span style={{ color: '#ef4444', fontSize: 11, fontWeight: 500 }}>{formErrors.color}</span>
                                    )}
                                    {availableColorsList.length > 0 && (
                                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 6 }}>
                                        {availableColorsList.map(col => (
                                            <button
                                                key={col}
                                                type="button"
                                                onClick={() => {
                                                    setFormColor(col);
                                                    if (formErrors.color) setFormErrors(prev => ({ ...prev, color: null }));
                                                }}
                                                style={{
                                                    fontSize: 10,
                                                    padding: '2px 6px',
                                                    borderRadius: 4,
                                                    border: '1px solid #e5e7eb',
                                                    background: formColor === col ? '#e0f2fe' : '#ffffff',
                                                    color: formColor === col ? '#0369a1' : '#4b5563',
                                                    cursor: 'pointer'
                                                }}
                                            >
                                                {col}
                                            </button>
                                        ))}
                                    </div>
                                    )}
                                </div>
                            </div>

                            {/* Selling Price & Cost Price */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                                <div>
                                    <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 }}>
                                        Selling Price (₹)
                                    </label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        value={formSellingPrice}
                                        onChange={e => {
                                            setFormSellingPrice(e.target.value);
                                            if (formErrors.selling_price) {
                                                setFormErrors(prev => ({ ...prev, selling_price: null }));
                                            }
                                        }}
                                        placeholder="Leave blank to use parent price"
                                        style={{
                                            width: '100%',
                                            padding: '9px 12px',
                                            borderRadius: 6,
                                            border: `1px solid ${formErrors.selling_price ? '#ef4444' : '#d1d5db'}`,
                                            fontSize: 13,
                                            boxSizing: 'border-box'
                                        }}
                                    />
                                    {formErrors.selling_price && (
                                        <span style={{ color: '#ef4444', fontSize: 11, fontWeight: 500 }}>{formErrors.selling_price}</span>
                                    )}
                                </div>

                                <div>
                                    <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 }}>
                                        Cost Price (₹)
                                    </label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        value={formCostPrice}
                                        onChange={e => {
                                            setFormCostPrice(e.target.value);
                                            if (formErrors.cost_price) {
                                                setFormErrors(prev => ({ ...prev, cost_price: null }));
                                            }
                                        }}
                                        placeholder="Leave blank to use parent cost"
                                        style={{
                                            width: '100%',
                                            padding: '9px 12px',
                                            borderRadius: 6,
                                            border: `1px solid ${formErrors.cost_price ? '#ef4444' : '#d1d5db'}`,
                                            fontSize: 13,
                                            boxSizing: 'border-box'
                                        }}
                                    />
                                    {formErrors.cost_price && (
                                        <span style={{ color: '#ef4444', fontSize: 11, fontWeight: 500 }}>{formErrors.cost_price}</span>
                                    )}
                                </div>
                            </div>

                            {/* Attributes Builder */}
                            <div style={{ border: '1px solid #e5e7eb', borderRadius: 8, padding: 14, background: '#fafafa' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                                    <div>
                                        <label style={{ fontSize: 12, fontWeight: 700, color: '#374151' }}>
                                            Custom Key-Value Attributes
                                        </label>
                                        <p style={{ margin: 0, fontSize: 11, color: '#6b7280' }}>
                                            e.g. Material: Cotton, Fit: Slim Fit, Sleeve: Full
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={handleAddAttributeRow}
                                        className="adm-btn-secondary"
                                        style={{ padding: '4px 10px', fontSize: 11, display: 'flex', alignItems: 'center', gap: 4 }}
                                    >
                                        <BsPlus size={14} /> Add Attribute
                                    </button>
                                </div>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                    {formAttributes.map((attr, idx) => (
                                        <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                                                <input
                                                    type="text"
                                                    value={attr.key}
                                                    onChange={e => handleAttributeChange(idx, 'key', e.target.value)}
                                                    placeholder="Attribute Key (e.g. Material)"
                                                    style={{
                                                        flex: 1,
                                                        padding: '7px 10px',
                                                        borderRadius: 6,
                                                        border: `1px solid ${formErrors[`attr_${idx}`] ? '#ef4444' : '#d1d5db'}`,
                                                        fontSize: 12,
                                                        background: '#ffffff'
                                                    }}
                                                />
                                                <input
                                                    type="text"
                                                    value={attr.value}
                                                    onChange={e => handleAttributeChange(idx, 'value', e.target.value)}
                                                    placeholder="Value (e.g. 100% Cotton)"
                                                    style={{
                                                        flex: 1,
                                                        padding: '7px 10px',
                                                        borderRadius: 6,
                                                        border: `1px solid ${formErrors[`attr_${idx}`] ? '#ef4444' : '#d1d5db'}`,
                                                        fontSize: 12,
                                                        background: '#ffffff'
                                                    }}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveAttributeRow(idx)}
                                                    style={{
                                                        background: 'none',
                                                        border: 'none',
                                                        color: '#ef4444',
                                                        cursor: 'pointer',
                                                        padding: '4px 8px',
                                                        fontSize: 14
                                                    }}
                                                    title="Remove attribute"
                                                >
                                                    ✕
                                                </button>
                                            </div>
                                            {formErrors[`attr_${idx}`] && (
                                                <span style={{ color: '#ef4444', fontSize: 11, fontWeight: 500 }}>
                                                    {formErrors[`attr_${idx}`]}
                                                </span>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Active Toggle */}
                            <div>
                                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#374151', cursor: 'pointer' }}>
                                    <input
                                        type="checkbox"
                                        checked={formIsActive}
                                        onChange={e => setFormIsActive(e.target.checked)}
                                    />
                                    <span style={{ fontWeight: 600 }}>Active Variant</span>
                                    <span style={{ fontSize: 11, color: '#6b7280' }}>
                                        (Controls availability in POS scanner & sales)
                                    </span>
                                </label>
                            </div>

                            {/* Footer Submit */}
                            <div style={{
                                display: 'flex',
                                justifyContent: 'flex-end',
                                gap: 10,
                                paddingTop: 14,
                                borderTop: '1px solid #e5e7eb'
                            }}>
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('list')}
                                    className="adm-btn-secondary"
                                    style={{ padding: '8px 16px' }}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={formSubmitting}
                                    className="adm-btn-primary"
                                    style={{ padding: '8px 20px', display: 'flex', alignItems: 'center', gap: 6 }}
                                >
                                    {formSubmitting && <BsArrowClockwise size={14} className="spin" />}
                                    {formSubmitting
                                        ? 'Saving Variant...'
                                        : (activeTab === 'edit' ? 'Update Variant' : 'Create Variant')}
                                </button>
                            </div>
                        </form>
                    )}

                    {/* ======================================================== */}
                    {/* TAB 4: MATRIX GENERATOR                                 */}
                    {/* ======================================================== */}
                    {activeTab === 'matrix' && (
                        <form onSubmit={handleGenerateMatrix} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                            <div style={{
                                background: '#f8fafc',
                                padding: '12px 16px',
                                borderRadius: 8,
                                border: '1px solid #e2e8f0',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between'
                            }}>
                                <div>
                                    <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#1e293b', display: 'flex', alignItems: 'center', gap: 6 }}>
                                        <BsGrid3X3Gap size={15} color="#6366f1" />
                                        Batch Matrix Variant Generator
                                    </h4>
                                    <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>
                                        Select sizes and colors to automatically generate all variant combinations (Sizes × Colors) in one click.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('list')}
                                    className="adm-btn-secondary"
                                    style={{ padding: '6px 12px', fontSize: 12 }}
                                >
                                    Back to Variants List
                                </button>
                            </div>

                            {matrixErrors.submit && (
                                <div style={{
                                    padding: '10px 14px',
                                    borderRadius: 6,
                                    background: '#fef2f2',
                                    border: '1px solid #fecaca',
                                    color: '#b91c1c',
                                    fontSize: 12,
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 8
                                }}>
                                    <BsExclamationCircle size={14} />
                                    <span>{matrixErrors.submit}</span>
                                </div>
                            )}

                            {/* Parent Product */}
                            <div>
                                <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 }}>
                                    Parent Product <span style={{ color: 'red' }}>*</span>
                                </label>
                                <select
                                    value={matrixProductId}
                                    onChange={e => handleMatrixProductChange(e.target.value)}
                                    style={{
                                        width: '100%',
                                        padding: '9px 12px',
                                        borderRadius: 6,
                                        border: `1px solid ${matrixErrors.product_id ? '#ef4444' : '#d1d5db'}`,
                                        fontSize: 13,
                                        background: '#ffffff'
                                    }}
                                >
                                    <option value="">-- Select Parent Product --</option>
                                    {actualProducts.map(p => (
                                        <option key={p.id} value={p.id}>
                                            {p.name} {p.sku ? `(SKU: ${p.sku})` : ''} {p.category_name ? `• ${p.category_name}` : ''} {backendVariantCounts[p.id] !== undefined ? `[${backendVariantCounts[p.id]} variants]` : ''}
                                        </option>
                                    ))}
                                </select>
                                {matrixErrors.product_id && (
                                    <span style={{ color: '#ef4444', fontSize: 11, fontWeight: 500, marginTop: 4, display: 'block' }}>
                                        {matrixErrors.product_id}
                                    </span>
                                )}
                            </div>

                            {/* Sizes Selector */}
                            <div style={{
                                border: `1px solid ${matrixErrors.sizes_colors ? '#ef4444' : '#e5e7eb'}`,
                                borderRadius: 8,
                                padding: 14,
                                background: '#fafafa'
                            }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                    <label style={{ fontSize: 12, fontWeight: 700, color: '#374151' }}>
                                        Select Sizes ({matrixSizes.length} selected)
                                        {matrixCategoryName && (
                                            <span style={{ fontWeight: 500, color: '#6366f1', marginLeft: 6 }}>
                                                [{matrixCategoryName}]
                                            </span>
                                        )}
                                    </label>
                                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                        {matrixSizeChart && matrixSizeChart.matrixPresets && matrixSizeChart.matrixPresets.map((preset, pIdx) => (
                                            <React.Fragment key={preset.name}>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setMatrixSizes(preset.sizes);
                                                        setMatrixErrors(e => ({ ...e, sizes_colors: null }));
                                                    }}
                                                    style={{ fontSize: 11, background: 'none', border: 'none', color: '#6366f1', cursor: 'pointer' }}
                                                >
                                                    {preset.name}
                                                </button>
                                                <span style={{ color: '#d1d5db' }}>|</span>
                                            </React.Fragment>
                                        ))}
                                        <button
                                            type="button"
                                            onClick={() => setMatrixSizes([])}
                                            style={{ fontSize: 11, background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}
                                        >
                                            Clear
                                        </button>
                                    </div>
                                </div>

                                {matrixSizeChart ? (
                                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                                        {matrixSizeChart.sizes.map(sz => {
                                            const selected = matrixSizes.includes(sz);
                                            return (
                                                <button
                                                    key={sz}
                                                    type="button"
                                                    onClick={() => toggleMatrixSize(sz)}
                                                    style={{
                                                        padding: '5px 12px',
                                                        borderRadius: 6,
                                                        fontSize: 12,
                                                        fontWeight: 600,
                                                        border: selected ? '1px solid #6366f1' : '1px solid #d1d5db',
                                                        background: selected ? '#ede9fe' : '#ffffff',
                                                        color: selected ? '#4338ca' : '#374151',
                                                        cursor: 'pointer',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: 4
                                                    }}
                                                >
                                                    {selected && <BsCheck2 size={12} />}
                                                    {sz}
                                                </button>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div style={{ padding: '8px 12px', background: '#f3f4f6', borderRadius: 6, fontSize: 12, color: '#4b5563', marginBottom: 10 }}>
                                        ℹ️ No size chart configured for category &ldquo;{matrixCategoryName || 'unassigned'}&rdquo;. You can generate variants by color only (recommended for non-apparel products), or add custom sizes below.
                                    </div>
                                )}

                                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                    <input
                                        type="text"
                                        value={matrixCustomSizeInput}
                                        onChange={e => setMatrixCustomSizeInput(e.target.value)}
                                        onKeyDown={e => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault();
                                                addCustomMatrixSize();
                                            }
                                        }}
                                        placeholder="Add custom size (e.g. 42 or Free Size)"
                                        style={{
                                            padding: '6px 10px',
                                            borderRadius: 6,
                                            border: '1px solid #d1d5db',
                                            fontSize: 12,
                                            width: 220
                                        }}
                                    />
                                    <button
                                        type="button"
                                        onClick={addCustomMatrixSize}
                                        className="adm-btn-secondary"
                                        style={{ padding: '6px 12px', fontSize: 12 }}
                                    >
                                        + Add Size
                                    </button>
                                </div>
                            </div>

                            {/* Colors Selector */}
                            <div style={{
                                border: `1px solid ${matrixErrors.sizes_colors ? '#ef4444' : '#e5e7eb'}`,
                                borderRadius: 8,
                                padding: 14,
                                background: '#fafafa'
                            }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                    <label style={{ fontSize: 12, fontWeight: 700, color: '#374151' }}>
                                        Select Colors ({matrixColors.length} selected)
                                    </label>
                                    <div style={{ display: 'flex', gap: 6 }}>
                                        <button
                                            type="button"
                                            onClick={() => setMatrixColors([])}
                                            style={{ fontSize: 11, background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}
                                        >
                                            Clear
                                        </button>
                                    </div>
                                </div>

                                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                                    {availableColorsList.map(col => {
                                        const selected = matrixColors.includes(col);
                                        return (
                                            <button
                                                key={col}
                                                type="button"
                                                onClick={() => toggleMatrixColor(col)}
                                                style={{
                                                    padding: '5px 12px',
                                                    borderRadius: 6,
                                                    fontSize: 12,
                                                    fontWeight: 600,
                                                    border: selected ? '1px solid #0284c7' : '1px solid #d1d5db',
                                                    background: selected ? '#e0f2fe' : '#ffffff',
                                                    color: selected ? '#0369a1' : '#374151',
                                                    cursor: 'pointer',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: 4
                                                }}
                                            >
                                                {selected && <BsCheck2 size={12} />}
                                                {col}
                                            </button>
                                        );
                                    })}
                                </div>

                                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                    <input
                                        type="text"
                                        value={matrixCustomColorInput}
                                        onChange={e => setMatrixCustomColorInput(e.target.value)}
                                        onKeyDown={e => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault();
                                                addCustomMatrixColor();
                                            }
                                        }}
                                        placeholder="Add custom color (e.g. Olive Green)"
                                        style={{
                                            padding: '6px 10px',
                                            borderRadius: 6,
                                            border: '1px solid #d1d5db',
                                            fontSize: 12,
                                            width: 220
                                        }}
                                    />
                                    <button
                                        type="button"
                                        onClick={addCustomMatrixColor}
                                        className="adm-btn-secondary"
                                        style={{ padding: '6px 12px', fontSize: 12 }}
                                    >
                                        + Add Color
                                    </button>
                                </div>
                            </div>

                            {matrixErrors.sizes_colors && (
                                <span style={{ color: '#ef4444', fontSize: 11, fontWeight: 500, marginTop: -8, display: 'block' }}>
                                    {matrixErrors.sizes_colors}
                                </span>
                            )}

                            {/* SKU Prefix & Pricing Defaults */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
                                <div>
                                    <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 }}>
                                        SKU Prefix
                                    </label>
                                    <input
                                        type="text"
                                        value={matrixSkuPrefix}
                                        onChange={e => {
                                            setMatrixSkuPrefix(e.target.value.toUpperCase());
                                            if (matrixErrors.sku_prefix) setMatrixErrors(prev => ({ ...prev, sku_prefix: null }));
                                        }}
                                        placeholder="e.g. TSHIRT"
                                        style={{
                                            width: '100%',
                                            padding: '9px 12px',
                                            borderRadius: 6,
                                            border: `1px solid ${matrixErrors.sku_prefix ? '#ef4444' : '#d1d5db'}`,
                                            fontSize: 13,
                                            boxSizing: 'border-box',
                                            fontFamily: 'monospace'
                                        }}
                                    />
                                    {matrixErrors.sku_prefix && (
                                        <span style={{ color: '#ef4444', fontSize: 11, fontWeight: 500 }}>{matrixErrors.sku_prefix}</span>
                                    )}
                                </div>

                                <div>
                                    <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 }}>
                                        Selling Price (₹)
                                    </label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        value={matrixSellingPrice}
                                        onChange={e => {
                                            setMatrixSellingPrice(e.target.value);
                                            if (matrixErrors.selling_price) setMatrixErrors(prev => ({ ...prev, selling_price: null }));
                                        }}
                                        placeholder="Parent product price"
                                        style={{
                                            width: '100%',
                                            padding: '9px 12px',
                                            borderRadius: 6,
                                            border: `1px solid ${matrixErrors.selling_price ? '#ef4444' : '#d1d5db'}`,
                                            fontSize: 13,
                                            boxSizing: 'border-box'
                                        }}
                                    />
                                    {matrixErrors.selling_price && (
                                        <span style={{ color: '#ef4444', fontSize: 11, fontWeight: 500 }}>{matrixErrors.selling_price}</span>
                                    )}
                                </div>

                                <div>
                                    <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 }}>
                                        Cost Price (₹)
                                    </label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        value={matrixCostPrice}
                                        onChange={e => {
                                            setMatrixCostPrice(e.target.value);
                                            if (matrixErrors.cost_price) setMatrixErrors(prev => ({ ...prev, cost_price: null }));
                                        }}
                                        placeholder="Parent product cost"
                                        style={{
                                            width: '100%',
                                            padding: '9px 12px',
                                            borderRadius: 6,
                                            border: `1px solid ${matrixErrors.cost_price ? '#ef4444' : '#d1d5db'}`,
                                            fontSize: 13,
                                            boxSizing: 'border-box'
                                        }}
                                    />
                                    {matrixErrors.cost_price && (
                                        <span style={{ color: '#ef4444', fontSize: 11, fontWeight: 500 }}>{matrixErrors.cost_price}</span>
                                    )}
                                </div>
                            </div>

                            {/* Auto barcode checkbox */}
                            <div>
                                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#374151', cursor: 'pointer' }}>
                                    <input
                                        type="checkbox"
                                        checked={matrixAutoBarcode}
                                        onChange={e => setMatrixAutoBarcode(e.target.checked)}
                                    />
                                    <span style={{ fontWeight: 600 }}>Auto-generate unique EAN-13 barcodes for all matrix variants</span>
                                </label>
                            </div>

                            {/* Matrix Calculation Summary Box */}
                            {(() => {
                                const sizeCount = matrixSizes.length || 1;
                                const colorCount = matrixColors.length || 1;
                                const calculatedCount = (matrixSizes.length > 0 || matrixColors.length > 0)
                                    ? (matrixSizes.length > 0 && matrixColors.length > 0 ? sizeCount * colorCount : (matrixSizes.length || matrixColors.length))
                                    : 0;

                                return (
                                    <div style={{
                                        background: '#ecfdf5',
                                        border: '1px solid #a7f3d0',
                                        borderRadius: 8,
                                        padding: '12px 16px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between'
                                    }}>
                                        <div>
                                            <span style={{ fontSize: 13, fontWeight: 700, color: '#065f46' }}>
                                                Matrix Summary: {calculatedCount} Variants will be generated
                                            </span>
                                            <p style={{ margin: '2px 0 0', fontSize: 12, color: '#047857' }}>
                                                {matrixSizes.length} sizes × {matrixColors.length} colors. Each variant gets a unique SKU and barcode.
                                            </p>
                                        </div>
                                        <button
                                            type="submit"
                                            disabled={matrixGenerating || calculatedCount === 0 || !matrixProductId}
                                            className="adm-btn-primary"
                                            style={{
                                                padding: '8px 20px',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 6,
                                                opacity: (calculatedCount === 0 || !matrixProductId) ? 0.6 : 1
                                            }}
                                        >
                                            {matrixGenerating && <BsArrowClockwise size={14} className="spin" />}
                                            {matrixGenerating ? 'Generating Matrix...' : `Generate ${calculatedCount} Variants`}
                                        </button>
                                    </div>
                                );
                            })()}
                        </form>
                    )}
                </div>

                {/* 5. DELETE CONFIRMATION OVERLAY MODAL */}
                {variantToDelete && (
                    <div style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        background: 'rgba(0, 0, 0, 0.55)',
                        backdropFilter: 'blur(2px)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 20,
                        zIndex: 3000
                    }}>
                        <div style={{
                            background: '#ffffff',
                            borderRadius: 12,
                            padding: 24,
                            maxWidth: 440,
                            width: '90%',
                            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
                                <div style={{
                                    width: 40,
                                    height: 40,
                                    borderRadius: '50%',
                                    background: '#fee2e2',
                                    color: '#dc2626',
                                    display: 'grid',
                                    placeItems: 'center'
                                }}>
                                    <BsTrashFill size={18} />
                                </div>
                                <div>
                                    <h4 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#111827' }}>
                                        Delete Variant?
                                    </h4>
                                    <p style={{ margin: '2px 0 0', fontSize: 12, color: '#6b7280' }}>
                                        SKU: {variantToDelete.sku}
                                    </p>
                                </div>
                            </div>

                            <p style={{ fontSize: 13, color: '#374151', margin: '0 0 20px', lineHeight: 1.5 }}>
                                Are you sure you want to delete variant <strong>"{variantToDelete.variant_name}"</strong>?
                                This will execute the variant deletion endpoint (HTTP DELETE /api/v1/variants/{variantToDelete.id}) and archive it from active catalogs.
                            </p>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                                <button
                                    type="button"
                                    disabled={deleting}
                                    onClick={() => setVariantToDelete(null)}
                                    className="adm-btn-secondary"
                                    style={{ padding: '8px 16px' }}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    disabled={deleting}
                                    onClick={handleConfirmDelete}
                                    style={{
                                        padding: '8px 18px',
                                        borderRadius: 8,
                                        border: 'none',
                                        background: '#dc2626',
                                        color: '#ffffff',
                                        fontWeight: 600,
                                        fontSize: 13,
                                        cursor: deleting ? 'not-allowed' : 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 6
                                    }}
                                >
                                    {deleting && <BsArrowClockwise size={14} className="spin" />}
                                    {deleting ? 'Deleting...' : 'Delete Variant'}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* View Variant Details Modal */}
                {viewingVariant && (
                    <div
                        style={{
                            position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.5)',
                            zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16
                        }}
                    >
                        <div style={{ background: '#fff', borderRadius: 12, maxWidth: 480, width: '100%', padding: 24, boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)', border: '1px solid #e2e8f0' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                                <h4 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
                                    Variant Details
                                </h4>
                                <button type="button" onClick={() => setViewingVariant(null)} style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer', color: '#64748b' }}>
                                    ✕
                                </button>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, fontSize: 13 }}>
                                <div><span style={{ color: '#64748b', fontSize: 11 }}>Variant Name</span><div style={{ fontWeight: 600 }}>{viewingVariant.variant_name}</div></div>
                                <div><span style={{ color: '#64748b', fontSize: 11 }}>SKU</span><div style={{ fontFamily: 'monospace' }}>{viewingVariant.sku}</div></div>
                                <div><span style={{ color: '#64748b', fontSize: 11 }}>Barcode Number</span><div style={{ fontFamily: 'monospace' }}>{viewingVariant.barcode || '—'}</div></div>
                                <div><span style={{ color: '#64748b', fontSize: 11 }}>Status</span><div>{viewingVariant.is_active ? 'Active' : 'Inactive'}</div></div>
                                <div><span style={{ color: '#64748b', fontSize: 11 }}>Size</span><div>{viewingVariant.size || '—'}</div></div>
                                <div><span style={{ color: '#64748b', fontSize: 11 }}>Color</span><div>{viewingVariant.color || '—'}</div></div>
                                <div><span style={{ color: '#64748b', fontSize: 11 }}>Selling Price</span><div>{fmt(viewingVariant.effective_selling_price ?? viewingVariant.selling_price ?? viewingVariant.price)}</div></div>
                                <div><span style={{ color: '#64748b', fontSize: 11 }}>Cost Price</span><div>{fmt(viewingVariant.effective_cost_price ?? viewingVariant.cost_price ?? viewingVariant.cost)}</div></div>
                            </div>
                            <div style={{ marginTop: 18, display: 'flex', justifyContent: 'flex-end' }}>
                                <button type="button" onClick={() => setViewingVariant(null)} className="adm-btn-secondary" style={{ padding: '6px 14px', fontSize: 12 }}>
                                    Close
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default ProductVariantModal;
