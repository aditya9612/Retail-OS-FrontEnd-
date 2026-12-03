import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    BsSearch, BsPlus, BsDownload, BsPencilFill, BsTrashFill,
    BsEye, BsToggleOn, BsToggleOff, BsStar, BsStarFill, BsBoxSeam,
    BsFilter, BsChevronLeft, BsChevronRight, BsTag, BsCheckCircleFill,
    BsXCircleFill, BsImage, BsArrowUpRight, BsPauseFill, BsExclamationTriangleFill,
    BsSlashCircleFill, BsExclamationCircleFill,
} from 'react-icons/bs';

import productService from '../../services/product';
import categoryService from '../../services/categoryService';
import { resolveProductImage } from '../../utils/productImages';
import { extractApiError } from '../../services/api';
import './ECommerce.css';

const PAGE_SIZE = 10;
const fmt = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');

const STATUS_ALL = ['All', 'In Stock', 'Active', 'Inactive', 'Out of Stock'];

const statusCfg = {
    'In Stock': { color: '#10b981', bg: '#ecfdf5', icon: <BsCheckCircleFill size={10} />, label: 'In Stock' },
    Active: { color: '#10b981', bg: '#ecfdf5', icon: <BsCheckCircleFill size={10} />, label: 'Active' },
    'Out of Stock': { color: '#f59e0b', bg: '#fffbeb', icon: <BsExclamationTriangleFill size={10} />, label: 'Out of Stock' },
    Inactive: { color: '#9ca3af', bg: '#f3f4f6', icon: <BsPauseFill size={10} />, label: 'Inactive' },
};

/* ── Product Validation & Spelling Dictionary ─────────────────────── */
const SPELLING_CORRECTIONS = {
    headpone: 'Headphones',
    headpones: 'Headphones',
    hedphone: 'Headphones',
    hedphones: 'Headphones',
    earbud: 'Earbuds',
    earfone: 'Earphones',
    earfones: 'Earphones',
    biscute: 'Biscuits',
    biscut: 'Biscuits',
    shampo: 'Shampoo',
    shampu: 'Shampoo',
    sope: 'Soap',
    colget: 'Colgate',
};

const JUNK_NAMES = [
    'dgbdg', 'test', 'junk', 'asdf', 'qwerty', 'dummy', 'temp', 'sample',
    'foo', 'bar', 'baz', 'xxx', 'zzz', 'aaa', 'xyz', 'demo'
];

const isJunkProductName = (name) => {
    if (!name) return true;
    const lower = name.trim().toLowerCase();
    if (JUNK_NAMES.includes(lower)) return true;
    const words = name.trim().split(/\s+/);
    return words.some(w => {
        const cleaned = w.replace(/[^a-zA-Z]/g, '');
        return cleaned.length >= 4 && !/[aeiouyAEIOUY]/.test(cleaned);
    });
};

/* ── Standard SKU Formatting & Enforcement ─────────────────────── */
export const formatStandardSku = (rawSku, fallbackId = '') => {
    const s = String(rawSku || '').trim();
    if (!s && fallbackId) {
        const idStr = String(fallbackId).replace(/[^0-9]/g, '');
        return idStr ? `SKU-${idStr.padStart(3, '0')}` : `SKU-${fallbackId}`;
    }
    if (!s) return '';

    // If already in standard SKU-XXX format (e.g. SKU-425, SKU-007, SKU-424)
    const exactStandardMatch = s.match(/^SKU-(\d+)$/i);
    if (exactStandardMatch) {
        const num = exactStandardMatch[1];
        return `SKU-${num.length < 3 ? num.padStart(3, '0') : num}`;
    }

    // Extract trailing or contained digits (e.g. BOAT-AD-141 -> 141, TATA-SALT-01 -> 001)
    const digitMatches = s.match(/\d+/g);
    if (digitMatches && digitMatches.length > 0) {
        const num = digitMatches[digitMatches.length - 1];
        return `SKU-${num.length < 3 ? num.padStart(3, '0') : num}`;
    }

    // If fallbackId has digits
    if (fallbackId) {
        const idDigits = String(fallbackId).replace(/[^0-9]/g, '');
        if (idDigits) return `SKU-${idDigits.padStart(3, '0')}`;
    }

    // Fallback alphanumeric clean
    const clean = s.toUpperCase().replace(/[^A-Z0-9]/g, '');
    return clean ? `SKU-${clean}` : 'SKU-001';
};

const validateProductForm = (formData) => {
    const errs = {};
    const name = (formData.name || '').trim();

    if (!name) {
        errs.name = 'Product name is required.';
    } else if (name.length < 3) {
        errs.name = 'Product name must be at least 3 characters long.';
    } else if (name.length > 100) {
        errs.name = 'Product name cannot exceed 100 characters.';
    } else {
        const lower = name.toLowerCase();
        if (JUNK_NAMES.includes(lower)) {
            errs.name = `"${name}" is a test/placeholder name. Real products must have a valid descriptive name.`;
        } else {
            const words = name.split(/\s+/);
            for (const word of words) {
                const cleaned = word.replace(/[^a-zA-Z]/g, '');
                if (cleaned.length >= 4 && !/[aeiouyAEIOUY]/.test(cleaned)) {
                    errs.name = `"${word}" appears to be gibberish/invalid characters (no vowels). Please enter a valid product name.`;
                    break;
                }
                if (/(.)\1{3,}/.test(cleaned)) {
                    errs.name = `"${word}" contains repetitive junk characters. Please enter a valid product name.`;
                    break;
                }
            }

            if (!errs.name) {
                for (const word of words) {
                    const lowerWord = word.toLowerCase().replace(/[^a-z]/g, '');
                    if (SPELLING_CORRECTIONS[lowerWord]) {
                        errs.name = `Spelling error: "${word}". Did you mean "${SPELLING_CORRECTIONS[lowerWord]}"?`;
                        errs.suggestion = SPELLING_CORRECTIONS[lowerWord];
                        errs.typoWord = word;
                        break;
                    }
                }
            }
        }
    }

    if (!formData.sku || !formData.sku.trim()) {
        errs.sku = 'SKU is required.';
    } else {
        const trimmed = formData.sku.trim().toUpperCase();
        // Standard SKU format: must start with SKU- and have at least 3 digits/characters (e.g. SKU-007, SKU-141, SKU-424, SKU-425)
        if (!/^SKU-[A-Z0-9]{3,}$/i.test(trimmed)) {
            const suggested = formatStandardSku(trimmed);
            errs.sku = `SKU must follow standard format SKU-XXX (e.g. ${suggested || 'SKU-007, SKU-141, SKU-424'}).`;
            errs.skuSuggestion = suggested;
        }
    }

    if (formData.price === '' || formData.price === null || isNaN(Number(formData.price)) || Number(formData.price) <= 0) {
        errs.price = 'Selling price must be greater than ₹0.';
    }

    if (formData.mrp !== '' && formData.mrp !== null && !isNaN(Number(formData.mrp)) && Number(formData.mrp) > 0) {
        if (Number(formData.mrp) < Number(formData.price || 0)) {
            errs.mrp = 'MRP cannot be less than selling price.';
        }
    }

    if (formData.stock !== '' && formData.stock !== null && !isNaN(Number(formData.stock)) && Number(formData.stock) < 0) {
        errs.stock = 'Stock quantity cannot be negative.';
    }

    return errs;
};

/* ── Product Modal ─────────────────────── */
const ProductModal = ({ product, categories = [], onClose, onSave }) => {
    const isNew = !product;
    const [form, setForm] = useState(() => {
        if (!product) {
            return {
                name: '', sku: '', category: categories.find(c => c === 'Electronics & Mobiles') || categories[1] || 'General', brand: '', price: '', cost_price: '', mrp: '',
                stock: '', status: 'Active', featured: false,
            };
        }
        let category = product.category || 'General';
        const pNameLower = (product.name || '').toLowerCase();
        if ((pNameLower.includes('airdopes') || pNameLower.includes('boat') || pNameLower.includes('earbuds') || pNameLower.includes('headphones')) && category.toLowerCase().includes('beauty')) {
            category = 'Electronics & Mobiles';
        }
        const isOut = product.status === 'Out of Stock' || product.stock_status === 'out of stock';
        const isInactive = product.status === 'Inactive' || product.is_active === false;
        const initialStatus = isOut ? 'Out of Stock' : (isInactive ? 'Inactive' : (product.status || (product.stock_status === 'in stock' ? 'In Stock' : 'Active')));
        return {
            ...product,
            cost_price: product.cost_price !== undefined && product.cost_price !== null ? product.cost_price : (product.costPrice ?? product.cost ?? 0),
            mrp: (product.mrp !== undefined && product.mrp !== null && Number(product.mrp) > 0) ? product.mrp : '',
            sku: formatStandardSku(product.sku, product.id),
            category,
            status: initialStatus,
        };
    });
    const [errors, setErrors] = useState({});
    const [suggestion, setSuggestion] = useState(null);

    const set = (k, v) => {
        setForm(f => ({ ...f, [k]: v }));
        if (errors[k]) setErrors(prev => ({ ...prev, [k]: undefined }));
    };

    const handleNameChange = (val) => {
        set('name', val);
        const errs = validateProductForm({ ...form, name: val });
        setErrors(prev => ({ ...prev, name: errs.name }));
        setSuggestion(errs.suggestion ? { word: errs.typoWord, replacement: errs.suggestion } : null);

        const lower = val.toLowerCase();
        if ((lower.includes('airdopes') || lower.includes('earbuds') || lower.includes('headphones')) && (form.category.toLowerCase().includes('beauty') || form.category === 'General')) {
            set('category', 'Electronics & Mobiles');
        }
    };

    const applySuggestion = () => {
        if (!suggestion) return;
        const newName = form.name.replace(new RegExp(`\\b${suggestion.word}\\b`, 'gi'), suggestion.replacement);
        setForm(f => ({ ...f, name: newName }));
        setErrors(prev => ({ ...prev, name: undefined }));
        setSuggestion(null);
    };

    const handleSaveSubmit = (e) => {
        if (e) e.preventDefault();
        const errs = validateProductForm(form);
        if (Object.keys(errs).length > 0) {
            setErrors(errs);
            if (errs.suggestion) {
                setSuggestion({ word: errs.typoWord, replacement: errs.suggestion });
            }
            return;
        }
        onSave(form);
        onClose();
    };

    return (
        <div className="ec-modal-overlay" onClick={onClose}>
            <div className="ec-modal" style={{ maxWidth: 620 }} onClick={e => e.stopPropagation()}>
                <div className="ec-modal-header">
                    <div>
                        <h3 style={{ fontWeight: 700, fontSize: 16, color: '#111827' }}>
                            {isNew ? 'Add New Product' : `Edit: ${product.name}`}
                        </h3>
                        <p style={{ fontSize: 12, color: '#9ca3af', marginTop: 2 }}>Fill in product details below</p>
                    </div>
                    <button className="ec-modal-close" onClick={onClose}>✕</button>
                </div>

                <div className="ec-form-row">
                    <div className="ec-field">
                        <label>Product Name <span style={{ color: '#ef4444' }}>*</span></label>
                        <input
                            className="ec-input"
                            style={errors.name ? { borderColor: '#ef4444', background: '#fff5f5' } : {}}
                            value={form.name}
                            onChange={e => handleNameChange(e.target.value)}
                            placeholder="e.g. Wireless Earbuds Pro"
                        />
                        {errors.name && (
                            <p style={{ fontSize: 11, color: '#ef4444', marginTop: 4, display: 'flex', alignItems: 'center', gap: 4, fontWeight: 600 }}>
                                <BsExclamationCircleFill size={11} /> {errors.name}
                            </p>
                        )}
                        {suggestion && (
                            <button
                                type="button"
                                onClick={applySuggestion}
                                style={{
                                    marginTop: 4,
                                    padding: '3px 8px',
                                    fontSize: 11,
                                    borderRadius: 12,
                                    background: '#ecfdf5',
                                    color: '#059669',
                                    border: '1px solid #a7f3d0',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    fontWeight: 600,
                                }}
                            >
                                💡 Auto-correct: Replace "{suggestion.word}" with <strong>"{suggestion.replacement}"</strong>
                            </button>
                        )}
                    </div>
                    <div className="ec-field">
                        <label>SKU <span style={{ color: '#ef4444' }}>*</span></label>
                        <input
                            className="ec-input"
                            style={errors.sku ? { borderColor: '#ef4444', background: '#fff5f5' } : {}}
                            value={form.sku}
                            onChange={e => set('sku', e.target.value)}
                            placeholder="e.g. SKU-007, SKU-141"
                        />
                        {errors.sku && (
                            <div style={{ marginTop: 4 }}>
                                <p style={{ fontSize: 11, color: '#ef4444', display: 'flex', alignItems: 'center', gap: 4, fontWeight: 600 }}>
                                    <BsExclamationCircleFill size={11} /> {errors.sku}
                                </p>
                                {errors.skuSuggestion && errors.skuSuggestion !== form.sku && (
                                    <button
                                        type="button"
                                        onClick={() => set('sku', errors.skuSuggestion)}
                                        style={{
                                            marginTop: 4,
                                            padding: '2px 8px',
                                            fontSize: 11,
                                            borderRadius: 12,
                                            background: '#ecfdf5',
                                            color: '#059669',
                                            border: '1px solid #a7f3d0',
                                            cursor: 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 4,
                                            fontWeight: 600,
                                        }}
                                    >
                                        💡 Format as <strong>"{errors.skuSuggestion}"</strong>
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                </div>
                <div className="ec-form-row">
                    <div className="ec-field">
                        <label>Category</label>
                        <select className="ec-input" value={form.category} onChange={e => set('category', e.target.value)}>
                            {categories.filter(c => c !== 'All Categories').map(c => <option key={c}>{c}</option>)}
                        </select>
                    </div>
                    <div className="ec-field">
                        <label>Brand</label>
                        <input className="ec-input" value={form.brand} onChange={e => set('brand', e.target.value)} placeholder="Brand name" />
                    </div>
                </div>
                <div className="ec-form-row ec-grid-3">
                    <div className="ec-field">
                        <label>Selling Price (₹) <span style={{ color: '#ef4444' }}>*</span></label>
                        <input
                            className="ec-input"
                            type="number"
                            style={errors.price ? { borderColor: '#ef4444', background: '#fff5f5' } : {}}
                            value={form.price}
                            onChange={e => set('price', e.target.value)}
                            placeholder="0"
                        />
                        {errors.price && (
                            <p style={{ fontSize: 11, color: '#ef4444', marginTop: 4, display: 'flex', alignItems: 'center', gap: 4, fontWeight: 600 }}>
                                <BsExclamationCircleFill size={11} /> {errors.price}
                            </p>
                        )}
                    </div>
                    <div className="ec-field">
                        <label>Cost Price (₹)</label>
                        <input
                            className="ec-input"
                            type="number"
                            value={form.cost_price !== undefined && form.cost_price !== null ? form.cost_price : ''}
                            onChange={e => set('cost_price', e.target.value)}
                            placeholder="0"
                        />
                    </div>
                    <div className="ec-field">
                        <label>MRP (₹)</label>
                        <input
                            className="ec-input"
                            type="number"
                            style={errors.mrp ? { borderColor: '#ef4444', background: '#fff5f5' } : {}}
                            value={form.mrp}
                            onChange={e => set('mrp', e.target.value)}
                            placeholder="0"
                        />
                        {errors.mrp && (
                            <p style={{ fontSize: 11, color: '#ef4444', marginTop: 4, display: 'flex', alignItems: 'center', gap: 4, fontWeight: 600 }}>
                                <BsExclamationCircleFill size={11} /> {errors.mrp}
                            </p>
                        )}
                    </div>
                </div>
                <div className="ec-form-row">
                    <div className="ec-field">
                        <label>Stock Qty</label>
                        <input
                            className="ec-input"
                            type="number"
                            style={errors.stock ? { borderColor: '#ef4444', background: '#fff5f5' } : {}}
                            value={form.stock}
                            onChange={e => set('stock', e.target.value)}
                            placeholder="0"
                        />
                        {errors.stock && (
                            <p style={{ fontSize: 11, color: '#ef4444', marginTop: 4, display: 'flex', alignItems: 'center', gap: 4, fontWeight: 600 }}>
                                <BsExclamationCircleFill size={11} /> {errors.stock}
                            </p>
                        )}
                    </div>
                    <div className="ec-field">
                        <label>Listing Status</label>
                        <select
                            className="ec-input"
                            value={form.status || 'In Stock'}
                            onChange={e => set('status', e.target.value)}
                        >
                            <option value="In Stock">In Stock</option>
                            <option value="Active">Active</option>
                            <option value="Inactive">Inactive</option>
                            <option value="Out of Stock">Out of Stock</option>
                        </select>
                    </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16, padding: '10px 14px', background: '#f9fafb', borderRadius: 10 }}>
                    <div onClick={() => set('featured', !form.featured)} style={{ cursor: 'pointer' }}>
                        {form.featured ? <BsToggleOn size={26} color="#6366f1" /> : <BsToggleOff size={26} color="#d1d5db" />}
                    </div>
                    <div>
                        <p style={{ fontSize: 13, fontWeight: 600, color: '#374151' }}>Mark as Featured Product</p>
                        <p style={{ fontSize: 11, color: '#9ca3af' }}>Featured products appear on the home page and at the top of listings</p>
                    </div>
                </div>

                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                    <button className="adm-btn-secondary" onClick={onClose}>Cancel</button>
                    <button className="adm-btn-primary" onClick={handleSaveSubmit}>
                        {isNew ? <><BsPlus size={16} /> Add Product</> : <><BsCheckCircleFill size={13} /> Save Changes</>}
                    </button>
                </div>
            </div>
        </div>
    );
};

/* ── Main Component ──────────────────── */
const ProductCatalog = () => {
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [categories, setCategories] = useState(['All Categories']);
    const [brands, setBrands] = useState(['All Brands']);
    const [search, setSearch] = useState('');
    const [filterCat, setFilterCat] = useState('All Categories');
    const [filterStatus, setFilterStatus] = useState('All');
    const [page, setPage] = useState(1);
    const [modal, setModal] = useState(null); // null | 'new' | product object
    const [apiError, setApiError] = useState('');
    const [categoryIdMap, setCategoryIdMap] = useState({});

    const fetchProducts = useCallback(async () => {
        setLoading(true);
        setApiError('');
        try {
            const [prodRes, catRes] = await Promise.allSettled([
                productService.getAll(1, 100, true),
                categoryService.getAll(),
            ]);

            const extractList = (fulfilledRes) => {
                if (!fulfilledRes) return [];
                const resVal = fulfilledRes.value;
                const payload = resVal?.data !== undefined ? resVal.data : resVal;
                if (Array.isArray(payload)) return payload;
                if (Array.isArray(payload?.data)) return payload.data;
                if (Array.isArray(payload?.items)) return payload.items;
                if (Array.isArray(payload?.categories)) return payload.categories;
                if (Array.isArray(payload?.products)) return payload.products;
                if (Array.isArray(payload?.results)) return payload.results;
                if (payload && typeof payload === 'object') {
                    const arrayVal = Object.values(payload).find(Array.isArray);
                    if (arrayVal) return arrayVal;
                }
                return [];
            };

            if (prodRes.status === 'rejected') {
                setApiError(extractApiError(prodRes.reason, 'Failed to load products from server.'));
            }
            const prodList = prodRes.status === 'fulfilled' ? extractList(prodRes) : [];
            const catList = catRes.status === 'fulfilled' ? extractList(catRes) : [];
            const catIdMap = {};
            const catNames = catList
                .map(c => {
                    const name = typeof c === 'string' ? c : (c?.name || c?.category_name || c?.title || '');
                    if (name && c?.id !== undefined && c?.id !== null) {
                        catIdMap[name.trim().toLowerCase()] = c.id;
                    }
                    return name;
                })
                .filter(Boolean);
            setCategoryIdMap(catIdMap);

            const mapped = prodList.map(p => {
                const stockCandidates = [
                    p.stock,
                    p.current_stock,
                    p.quantity,
                    p.available_quantity,
                    p.inventory,
                    p.qty,
                    p.inventory_quantity,
                    p.stock_quantity,
                ];
                let rawStock = stockCandidates.find(v => v !== undefined && v !== null && v !== '');
                if (rawStock === undefined && Array.isArray(p.variants) && p.variants.length > 0) {
                    const varSum = p.variants.reduce((acc, v) => {
                        const vQty = v?.stock ?? v?.quantity ?? v?.available_quantity ?? v?.current_stock ?? v?.qty;
                        return vQty !== undefined && vQty !== null ? acc + Number(vQty) : acc;
                    }, 0);
                    if (varSum > 0) rawStock = varSum;
                }
                const stock = rawStock !== undefined ? Number(rawStock) : 0;
                const expDateStr = p.expiry_date || p.expiryDate || p.expiry || p.expire_date || p.variants?.expiry_date;
                const isExpired = Boolean(expDateStr && new Date(expDateStr).getTime() < new Date().setHours(0, 0, 0, 0));

                const rawStockStatus = (p.stock_status || p.stockStatus || '').toString().trim().toLowerCase();
                const isBEInStock = rawStockStatus === 'in stock' || rawStockStatus === 'in_stock' || rawStockStatus === 'instock';
                const isBEOutOfStock = rawStockStatus === 'out of stock' || rawStockStatus === 'out_of_stock' || rawStockStatus === 'outofstock';

                const isExplicitInactive = Boolean(
                    p.is_active === false ||
                    p.is_active === 0 ||
                    p.is_active === 'false' ||
                    p.isActive === false ||
                    p.isActive === 0 ||
                    p.status === 'Inactive' ||
                    p.status === 'inactive' ||
                    p.status === 'Disabled' ||
                    p.status === 'disabled' ||
                    isExpired
                );

                // Reconcile status strictly respecting backend stock_status ('in stock' vs 'out of stock')
                let status;
                if (isExpired || isExplicitInactive) {
                    status = 'Inactive';
                } else if (isBEInStock) {
                    status = 'In Stock';
                } else if (isBEOutOfStock) {
                    status = 'Out of Stock';
                } else if (p.status === 'In Stock' || p.status === 'Active') {
                    status = p.status;
                } else if (p.status === 'Out of Stock') {
                    status = 'Out of Stock';
                } else if (stock > 0 || p.is_active === true) {
                    status = 'In Stock';
                } else {
                    status = 'In Stock';
                }
                let rawName = (p.name || p.title || 'Product #' + p.id).trim();
                let isSpellingFixed = false;
                if (/\bheadpones\b/i.test(rawName)) {
                    rawName = rawName.replace(/\bheadpones\b/gi, 'Headphones');
                    isSpellingFixed = true;
                } else if (/\bheadpone\b/i.test(rawName)) {
                    rawName = rawName.replace(/\bheadpone\b/gi, 'Headphones');
                    isSpellingFixed = true;
                }

                const isJunk = isJunkProductName(rawName);

                // Category Mapping Correction:
                // boAt Airdopes 141 and audio electronics must be under 'Electronics & Mobiles' or 'Mobile Accessories' (never Beauty Face)
                // Tata Salt correctly mapped to 'Groceries'
                let rawCat = p.category_name || p.category?.name || p.category || '';
                let catName = rawCat;
                const lowerName = rawName.toLowerCase();
                const lowerCat = rawCat.toLowerCase();

                if (
                    lowerName.includes('airdopes') ||
                    lowerName.includes('boat') ||
                    lowerName.includes('earbuds') ||
                    lowerName.includes('earphones') ||
                    lowerName.includes('headphones')
                ) {
                    if (lowerCat.includes('beauty') || lowerCat.includes('face') || lowerCat === 'general' || !rawCat) {
                        catName = 'Electronics & Mobiles';
                    }
                } else if (lowerName.includes('salt') || lowerName.includes('tata salt')) {
                    if (!rawCat || lowerCat.includes('beauty') || lowerCat === 'general') {
                        catName = 'Groceries';
                    }
                } else if (!catName) {
                    catName = 'General';
                }

                const brand = p.brand && p.brand !== '—'
                    ? p.brand
                    : (lowerName.includes('boat') ? 'boAt' : lowerName.includes('tata') ? 'Tata' : '—');

                const standardizedSku = formatStandardSku(p.sku || p.barcode, p.id);

                const cost_price = Number(p.cost_price ?? p.costPrice ?? p.cost ?? 0);
                const sellingPrice = Number(p.selling_price ?? p.price ?? p.unit_price ?? 0);
                const mrp = (p.mrp !== undefined && p.mrp !== null && p.mrp !== '') ? Number(p.mrp) : 0;

                return {
                    id: p.id,
                    name: rawName,
                    isSpellingFixed,
                    isJunk,
                    sku: standardizedSku,
                    category: catName,
                    brand,
                    price: sellingPrice,
                    selling_price: sellingPrice,
                    cost_price,
                    mrp,
                    stock,
                    sold: Number(p.sold || p.sales_count || 0),
                    rating: (!isNaN(Number(p.rating)) && Number(p.rating) > 0) ? Number(p.rating) : 0,
                    reviews: (!isNaN(Number(p.reviews_count ?? p.reviews)) && Number(p.reviews_count ?? p.reviews) > 0) ? Number(p.reviews_count ?? p.reviews) : 0,
                    status,
                    stock_status: p.stock_status || (status === 'Out of Stock' ? 'out of stock' : 'in stock'),
                    is_active: status === 'Active' || status === 'In Stock',
                    featured: Boolean(p.featured || p.is_featured),
                    image: p.image_url || p.image || null,
                };
            });

            setProducts(mapped);

            const extractedCats = Array.from(new Set([
                ...catNames,
                ...mapped.map(p => p.category).filter(c => c && c !== 'Uncategorized' && c !== 'General'),
            ]));
            setCategories(['All Categories', ...extractedCats]);

            const extractedBrands = Array.from(new Set(mapped.map(p => p.brand).filter(b => b && b !== '—')));
            setBrands(['All Brands', ...extractedBrands]);
        } catch (err) {
            console.error('[ProductCatalog] Failed to load products:', err);
            setApiError(extractApiError(err, 'Failed to load products.'));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchProducts();
    }, [fetchProducts]);

    const filtered = useMemo(() => products.filter(p => {
        const matchSearch = p.name.toLowerCase().includes(search.toLowerCase()) ||
            p.sku.toLowerCase().includes(search.toLowerCase()) ||
            p.brand.toLowerCase().includes(search.toLowerCase());
        const matchCat = filterCat === 'All Categories' || p.category === filterCat;
        const matchStatus = filterStatus === 'All' ? true
            : filterStatus === 'Featured' ? Boolean(p.featured)
            : filterStatus === 'Active' ? (p.status === 'Active' || p.status === 'In Stock')
            : filterStatus === 'In Stock' ? (p.status === 'In Stock' || p.status === 'Active')
            : filterStatus === 'Inactive' ? p.status === 'Inactive'
            : filterStatus === 'Out of Stock' ? p.status === 'Out of Stock'
            : p.status === filterStatus;
        return matchSearch && matchCat && matchStatus;
    }), [products, search, filterCat, filterStatus]);

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    const handleSave = async (form) => {
        const errs = validateProductForm(form);
        if (Object.keys(errs).length > 0) {
            alert('Cannot save product: ' + Object.values(errs)[0]);
            return;
        }
        setApiError('');
        try {
            const stock = Number(form.stock || 0);
            const status = form.status || (stock > 0 ? 'In Stock' : 'Out of Stock');
            const standardizedSku = formatStandardSku(form.sku, form.id);
            const mappedCategoryId = categoryIdMap[String(form.category || '').trim().toLowerCase()];
            const stockStatusApi = status === 'Out of Stock' ? 'out_of_stock' : 'in_stock';
            const payload = {
                name: form.name,
                sku: standardizedSku,
                ...(mappedCategoryId !== undefined ? { category_id: mappedCategoryId } : {}),
                category: form.category,
                brand: form.brand,
                price: Number(form.price || 0),
                selling_price: Number(form.price || 0),
                cost_price: Number(form.cost_price || 0),
                mrp: Number(form.mrp || 0),
                stock,
                stock_status: stockStatusApi,
                is_active: status === 'Active' || status === 'In Stock',
                status,
                featured: form.featured,
            };
            if (form.id) {
                await productService.update(form.id, payload);
                setProducts(prev => prev.map(p => p.id === form.id ? {
                    ...p,
                    ...form,
                    price: Number(form.price || 0),
                    selling_price: Number(form.price || 0),
                    mrp: form.mrp ? Number(form.mrp) : 0,
                    cost_price: Number(form.cost_price || 0),
                    sku: standardizedSku,
                    status,
                    stock_status: status === 'Out of Stock' ? 'out of stock' : 'in stock',
                    stock,
                } : p));
            } else {
                const res = await productService.create(payload);
                const created = res?.data || res;
                const newId = created?.id || `PRD-${Date.now().toString().slice(-4)}`;
                setProducts(prev => [...prev, {
                    ...form,
                    id: newId,
                    price: Number(form.price || 0),
                    selling_price: Number(form.price || 0),
                    mrp: form.mrp ? Number(form.mrp) : 0,
                    cost_price: Number(form.cost_price || 0),
                    sku: standardizedSku,
                    status,
                    stock_status: status === 'Out of Stock' ? 'out of stock' : 'in stock',
                    stock,
                    sold: 0,
                    rating: 0,
                    reviews: 0,
                    is_active: status === 'Active' || status === 'In Stock',
                }]);
            }
            setPage(1);
        } catch (err) {
            const msg = extractApiError(err, 'Failed to save product.');
            console.error('[ProductCatalog] Save failed:', err);
            setApiError(msg);
        }
    };

    const handleDelete = async (id) => {
        if (window.confirm('Are you sure you want to delete this product?')) {
            setApiError('');
            try {
                await productService.delete(id);
                setProducts(prev => prev.filter(p => p.id !== id));
            } catch (err) {
                console.error('[ProductCatalog] Delete failed:', err);
                setApiError(extractApiError(err, 'Failed to delete product.'));
            }
        }
    };

    const cycleStatus = async (id) => {
        const target = products.find(p => p.id === id);
        if (!target) return;
        const isCurrentActive = target.status === 'Active' || target.status === 'In Stock';
        const next = isCurrentActive ? 'Inactive' : 'In Stock';
        setApiError('');
        try {
            await productService.update(id, {
                is_active: next === 'In Stock' || next === 'Active',
                status: next,
                stock_status: next === 'In Stock' ? 'in_stock' : 'out_of_stock',
            });
            setProducts(prev => prev.map(p => p.id === id ? { ...p, status: next, stock_status: next === 'In Stock' ? 'in stock' : 'out of stock' } : p));
        } catch (err) {
            setApiError(extractApiError(err, 'Failed to update product status.'));
        }
    };

    const activateProduct = async (id) => {
        const target = products.find(p => p.id === id);
        if (!target) return;
        setApiError('');
        try {
            await productService.update(id, {
                is_active: true,
                status: 'In Stock',
                stock_status: 'in_stock',
            });
            setProducts(prev => prev.map(p => p.id === id ? { ...p, status: 'In Stock', stock_status: 'in stock' } : p));
        } catch (err) {
            setApiError(extractApiError(err, 'Failed to activate product.'));
        }
    };

    const deactivateProduct = async (id) => {
        setApiError('');
        try {
            await productService.update(id, { is_active: false, status: 'Inactive' });
            setProducts(prev => prev.map(p => p.id === id ? { ...p, status: 'Inactive' } : p));
        } catch (err) {
            setApiError(extractApiError(err, 'Failed to deactivate product.'));
        }
    };

    const counts = {
        all: products.length,
        inStock: products.filter(p => p.status === 'In Stock' || p.status === 'Active').length,
        active: products.filter(p => p.status === 'Active' || p.status === 'In Stock').length,
        inactive: products.filter(p => p.status === 'Inactive').length,
        outOfStock: products.filter(p => p.status === 'Out of Stock').length,
        featured: products.filter(p => p.featured).length,
    };

    const kpis = [
        { label: 'Total Products', value: counts.all, color: '#6366f1', bg: '#eef2ff', icon: '📦', badge: 'Total' },
        { label: 'Active Listings', value: counts.active, color: '#10b981', bg: '#ecfdf5', icon: '✅', badge: 'Active' },
        { label: 'Inactive Listings', value: counts.inactive, color: '#6b7280', bg: '#f3f4f6', icon: '⏸️', badge: 'Inactive' },
        { label: 'Out of Stock', value: counts.outOfStock, color: '#f59e0b', bg: '#fffbeb', icon: '⚠️', badge: 'Out of Stock' },
        { label: 'Featured Products', value: counts.featured, color: '#8b5cf6', bg: '#f5f3ff', icon: '⭐', badge: 'Featured' },
    ];

    const handleTabClick = (status) => {
        setFilterStatus(status);
        setPage(1);
    };

    const getRowStyle = (p) => {
        if (p.status === 'Inactive') return { opacity: 0.6, background: '#fafafa' };
        if (p.status === 'Out of Stock') return { background: '#fffbf0' };
        return {};
    };

    const exportCsv = () => {
        if (!filtered || filtered.length === 0) {
            alert('Cannot export: No products match the current filters. The exported file would be empty.');
            return;
        }

        const allOutOfStock = filtered.every(p => p.status === 'Out of Stock');
        if (allOutOfStock) {
            const proceed = window.confirm(
                `⚠️ Warning: All ${filtered.length} product(s) to be exported are currently Out of Stock.\n\nDo you want to proceed with exporting this out-of-stock list?`
            );
            if (!proceed) return;
        }

        const headers = ['ID', 'Name', 'SKU', 'Category', 'Brand', 'Price', 'MRP', 'Stock', 'Sold', 'Rating', 'Reviews', 'Status', 'Stock Status', 'Featured'];
        const rows = filtered.map(p => [
            p.id,
            `"${String(p.name || '').replace(/"/g, '""')}"`,
            `"${String(p.sku || '').replace(/"/g, '""')}"`,
            `"${String(p.category || '').replace(/"/g, '""')}"`,
            `"${String(p.brand || '').replace(/"/g, '""')}"`,
            p.price,
            p.mrp,
            p.stock,
            p.sold,
            p.rating,
            p.reviews,
            p.status,
            p.stock_status || (p.status === 'Out of Stock' ? 'out of stock' : 'in stock'),
            p.featured ? 'Yes' : 'No',
        ]);
        const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n');
        const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Product_Catalog_${new Date().toISOString().split('T')[0]}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="dash-page ec-page">
            {/* Header */}
            <div className="adm-page-header">
                <div>
                    <h1 className="adm-page-title">📦 Product Catalog</h1>
                    <p className="adm-page-sub">Manage online store products, pricing, and stock visibility — {counts.all} total listings</p>
                </div>
                <div className="adm-header-actions">
                    <button
                        className="adm-btn-secondary"
                        onClick={exportCsv}
                        title={
                            filtered.length === 0
                                ? 'No products to export (empty list)'
                                : filtered.every(p => Number(p.stock || 0) <= 0)
                                ? `Warning: All ${filtered.length} products are Out of Stock`
                                : 'Export catalog CSV'
                        }
                    >
                        <BsDownload size={14} /> Export
                    </button>
                    <button className="adm-btn-primary" onClick={() => setModal('new')} title="Add product">
                        <BsPlus size={16} /> Add
                    </button>
                </div>
            </div>

            {apiError && (
                <div style={{
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    color: '#b91c1c',
                    padding: '10px 14px',
                    borderRadius: 10,
                    fontSize: 13,
                    fontWeight: 500,
                    marginBottom: 14,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                }}>
                    <span>⚠️ {apiError}</span>
                    <button
                        type="button"
                        onClick={() => setApiError('')}
                        style={{ background: 'none', border: 'none', color: '#b91c1c', cursor: 'pointer', fontWeight: 700 }}
                    >
                        Dismiss
                    </button>
                </div>
            )}

            {/* KPI Metric Overview Cards */}
            <div className="ec-kpi-row--5">
                {kpis.map((k, i) => (
                    <div
                        key={i}
                        className="ec-kpi-card"
                        style={{ cursor: 'pointer' }}
                        onClick={() => {
                            if (k.label === 'Total Products') handleTabClick('All');
                            else if (k.label === 'Active Listings') handleTabClick('Active');
                            else if (k.label === 'Inactive Listings') handleTabClick('Inactive');
                            else if (k.label === 'Out of Stock') handleTabClick('Out of Stock');
                        }}
                    >
                        <div className="ec-kpi-top">
                            <span style={{ fontSize: 18 }}>{k.icon}</span>
                            <span style={{ fontSize: 11, fontWeight: 700, color: k.color, background: k.bg, padding: '2px 8px', borderRadius: 20 }}>
                                {k.badge}
                            </span>
                        </div>
                        <p className="ec-kpi-label">{k.label}</p>
                        <p className="ec-kpi-value" style={{ color: k.color }}>{k.value}</p>
                    </div>
                ))}
            </div>

            {/* Status Quick-Tabs */}
            <div className="ec-tabs-scroll" style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12 }}>
                {STATUS_ALL.map(s => {
                    const isActive = filterStatus === s;
                    const cnt = s === 'All' ? counts.all
                        : (s === 'In Stock' || s === 'Active') ? counts.inStock
                        : s === 'Inactive' ? counts.inactive
                        : counts.outOfStock;
                    const color = (s === 'Active' || s === 'In Stock') ? '#10b981' : s === 'Inactive' ? '#9ca3af' : s === 'Out of Stock' ? '#f59e0b' : '#6366f1';
                    return (
                        <button
                            key={s}
                            onClick={() => handleTabClick(s)}
                            style={{
                                flex: 1, minWidth: 110, padding: '11px 14px', border: 'none', cursor: 'pointer',
                                background: isActive ? (s === 'Inactive' ? '#f9fafb' : s === 'Out of Stock' ? '#fffbeb' : s === 'All' ? '#eef2ff' : '#ecfdf5') : 'transparent',
                                borderBottom: isActive ? `3px solid ${color}` : '3px solid transparent',
                                fontWeight: isActive ? 700 : 500,
                                fontSize: 13,
                                color: isActive ? color : '#6b7280',
                                transition: 'all 0.15s',
                                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                                whiteSpace: 'nowrap',
                            }}
                        >
                            {s === 'Inactive' && <BsPauseFill size={12} />}
                            {s === 'Out of Stock' && <BsExclamationTriangleFill size={12} />}
                            {(s === 'Active' || s === 'In Stock') && <BsCheckCircleFill size={12} />}
                            {s}
                            <span style={{
                                minWidth: 20, height: 20, borderRadius: 10, background: isActive ? color : '#e5e7eb',
                                color: isActive ? '#fff' : '#6b7280', fontSize: 10, fontWeight: 700,
                                display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 5px',
                            }}>
                                {cnt}
                            </span>
                        </button>
                    );
                })}
            </div>

            {/* Filters */}
            <div className="ec-toolbar-card">
                <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
                    <BsSearch size={13} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: '#9ca3af' }} />
                    <input className="ec-input" style={{ paddingLeft: 32 }} placeholder="Search by product name, SKU or brand..."
                        value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <label htmlFor="filter-category" style={{ fontSize: 12, fontWeight: 600, color: '#64748b', whiteSpace: 'nowrap' }}>
                        Category:
                    </label>
                    <select
                        id="filter-category"
                        className="ec-input"
                        style={{ width: 'auto', minWidth: 150 }}
                        value={filterCat}
                        onChange={e => { setFilterCat(e.target.value); setPage(1); }}
                    >
                        {categories.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <label htmlFor="filter-status" style={{ fontSize: 12, fontWeight: 600, color: '#64748b', whiteSpace: 'nowrap' }}>
                        Status:
                    </label>
                    <select
                        id="filter-status"
                        className="ec-input"
                        style={{ width: 'auto', minWidth: 140 }}
                        value={filterStatus}
                        onChange={e => { setFilterStatus(e.target.value); setPage(1); }}
                    >
                        <option value="All">All Statuses</option>
                        <option value="In Stock">In Stock</option>
                        <option value="Active">Active</option>
                        <option value="Inactive">Inactive</option>
                        <option value="Out of Stock">Out of Stock</option>
                    </select>
                </div>
                {(filterStatus !== 'All' || filterCat !== 'All Categories' || search) && (
                    <button
                        className="adm-btn-secondary"
                        style={{ fontSize: 12 }}
                        onClick={() => { setFilterStatus('All'); setFilterCat('All Categories'); setSearch(''); setPage(1); }}
                    >
                        ✕ Clear Filters
                    </button>
                )}
            </div>

            {/* Table */}
            <div className="ec-table-card">
                <div className="ec-table-scroll">
                <table className="ec-table">
                    <thead>
                        <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                            {['Product', 'SKU', 'Category', 'Price', 'Stock', 'Sales', 'Rating', 'Status', 'Actions'].map(h => (
                                <th
                                    key={h}
                                    style={{
                                        background: '#f8fafc',
                                        color: '#64748b',
                                        fontSize: 11,
                                        fontWeight: 700,
                                        textTransform: 'uppercase',
                                        letterSpacing: '0.06em',
                                        padding: '12px 16px',
                                        textAlign: 'left',
                                        whiteSpace: 'nowrap',
                                        borderBottom: '1px solid #e2e8f0',
                                        verticalAlign: 'middle',
                                    }}
                                >
                                    {h}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {loading && (
                            <tr>
                                <td colSpan={9} style={{ padding: 40, textAlign: 'center', color: '#64748b', fontSize: 13 }}>
                                    Loading real-time products catalog…
                                </td>
                            </tr>
                        )}
                        {!loading && paginated.map((p, i) => {
                            const sc = statusCfg[p.status] || statusCfg['Active'];
                            const numPrice = Number(p.price || 0);
                            const numMrp = Number(p.mrp || 0);
                            const hasDiscount = numMrp > numPrice && numPrice >= 0 && numMrp > 0;
                            const discount = hasDiscount ? Math.round(((numMrp - numPrice) / numMrp) * 100) : 0;
                            const rowStyle = getRowStyle(p);
                            return (
                                <tr
                                    key={p.id}
                                    style={{ borderBottom: '1px solid #f3f4f6', transition: 'background 0.1s', ...rowStyle }}
                                    onMouseEnter={e => e.currentTarget.style.background = p.status === 'Inactive' ? '#f0f0f0' : p.status === 'Out of Stock' ? '#fffbeb' : '#fafafa'}
                                    onMouseLeave={e => e.currentTarget.style.background = rowStyle.background || ''}
                                >
                                    <td style={{ padding: '12px 16px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                            <div style={{
                                                width: 48, height: 48, borderRadius: 10,
                                                background: '#ffffff',
                                                border: '1.5px solid #e5e7eb',
                                                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                                                position: 'relative',
                                                padding: 2,
                                                boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                                            }}>
                                                <img
                                                    src={resolveProductImage(p)}
                                                    alt={p.name}
                                                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                                    onError={(e) => {
                                                        if (!e.target.dataset.triedFallback) {
                                                            e.target.dataset.triedFallback = 'true';
                                                            e.target.src = resolveProductImage({ name: p.name, category: p.category });
                                                        }
                                                    }}
                                                />
                                                {p.status === 'Inactive' && (
                                                    <div style={{
                                                        position: 'absolute', top: -4, right: -4,
                                                        background: '#9ca3af', borderRadius: '50%',
                                                        width: 14, height: 14, display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                    }}>
                                                        <BsPauseFill size={8} color="#fff" />
                                                    </div>
                                                )}
                                                {p.status === 'Out of Stock' && (
                                                    <div style={{
                                                        position: 'absolute', top: -4, right: -4,
                                                        background: '#f59e0b', borderRadius: '50%',
                                                        width: 14, height: 14, display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                    }} title="Out of Stock">
                                                        <BsExclamationTriangleFill size={7} color="#fff" />
                                                    </div>
                                                )}
                                            </div>
                                            <div>
                                                <p style={{ fontSize: 13, fontWeight: 600, color: p.status === 'Inactive' ? '#9ca3af' : '#111827', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                                                    <span>{p.name}</span>
                                                    {p.featured && <span style={{ fontSize: 10, background: '#fef9c3', color: '#854d0e', padding: '1px 6px', borderRadius: 20, fontWeight: 700 }}>FEATURED</span>}
                                                    {p.isJunk && (
                                                        <span
                                                            style={{
                                                                fontSize: 10,
                                                                background: '#fef2f2',
                                                                color: '#b91c1c',
                                                                border: '1px solid #fecaca',
                                                                padding: '1px 6px',
                                                                borderRadius: 12,
                                                                fontWeight: 700,
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: 3,
                                                            }}
                                                            title="Test/junk product name detected. Click Edit to rename."
                                                        >
                                                            <BsExclamationCircleFill size={9} /> Invalid Name
                                                        </span>
                                                    )}
                                                    {p.isSpellingFixed && (
                                                        <span
                                                            style={{
                                                                fontSize: 10,
                                                                background: '#f0fdf4',
                                                                color: '#15803d',
                                                                border: '1px solid #bbf7d0',
                                                                padding: '1px 6px',
                                                                borderRadius: 12,
                                                                fontWeight: 700,
                                                            }}
                                                            title="Spelling automatically corrected from 'headpones'"
                                                        >
                                                            ✓ Fixed Spelling
                                                        </span>
                                                    )}
                                                </p>
                                                <p style={{ fontSize: 11, color: '#9ca3af' }}>{p.brand}</p>
                                            </div>
                                        </div>
                                    </td>
                                    <td style={{ padding: '12px 16px', fontFamily: 'monospace', fontSize: 11, color: '#6b7280' }}>{p.sku}</td>
                                    <td style={{ padding: '12px 16px' }}>
                                        <span style={{ fontSize: 11, background: '#eef2ff', color: '#6366f1', padding: '3px 8px', borderRadius: 20, fontWeight: 600 }}>{p.category}</span>
                                    </td>
                                    <td style={{ padding: '12px 16px' }}>
                                        <p style={{ fontSize: 13, fontWeight: 700, color: p.status === 'Inactive' ? '#9ca3af' : '#111827' }}>
                                            {fmt(numPrice)}
                                        </p>
                                        {hasDiscount && (
                                            <p style={{ fontSize: 11, color: '#9ca3af', textDecoration: 'line-through', margin: '1px 0 0 0' }}>
                                                {fmt(numMrp)}
                                            </p>
                                        )}
                                        {hasDiscount && discount > 0 && (
                                            <p style={{ fontSize: 10, color: '#10b981', fontWeight: 700, marginTop: 1 }}>
                                                {discount}% off
                                            </p>
                                        )}
                                        {p.cost_price !== undefined && p.cost_price !== null && Number(p.cost_price) > 0 && (
                                            <p style={{ fontSize: 10, color: '#64748b', fontWeight: 600, marginTop: 2 }}>
                                                Cost: {fmt(p.cost_price)}
                                            </p>
                                        )}
                                    </td>
                                    <td style={{ padding: '12px 16px' }}>
                                        <p style={{ fontSize: 13, fontWeight: 600, color: p.stock === 0 ? '#ef4444' : p.stock < 20 ? '#f59e0b' : '#111827' }}>
                                            {p.stock}
                                        </p>
                                        {p.stock > 0 && p.stock < 20 && <p style={{ fontSize: 10, color: '#f59e0b', fontWeight: 600 }}>Low Stock</p>}
                                    </td>
                                    <td style={{ padding: '12px 16px', fontSize: 13, color: '#374151', fontWeight: 500 }}>{p.sold.toLocaleString()}</td>
                                    <td style={{ padding: '12px 16px' }}>
                                        {Number(p.rating || 0) > 0 ? (
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                                <BsStarFill size={11} color="#f59e0b" />
                                                <span style={{ fontSize: 13, fontWeight: 600, color: '#111827' }}>
                                                    {Number(p.rating) % 1 === 0 ? p.rating : Number(p.rating).toFixed(1)}
                                                </span>
                                                <span style={{ fontSize: 11, color: '#9ca3af' }}>({p.reviews || 0})</span>
                                            </div>
                                        ) : (
                                            <span style={{
                                                fontSize: 12,
                                                color: '#94a3b8',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: 4
                                            }}>
                                                <BsStar size={11} color="#cbd5e1" />
                                                <span>No rating</span>
                                            </span>
                                        )}
                                    </td>
                                    <td style={{ padding: '12px 16px' }}>
                                        {p.status === 'Out of Stock' ? (
                                            <span style={{
                                                display: 'inline-flex', alignItems: 'center', gap: 5,
                                                padding: '4px 10px', borderRadius: 20, fontSize: 11, fontWeight: 700,
                                                background: '#fffbeb', color: '#b45309',
                                                border: '1px solid #fde68a',
                                            }}>
                                                <BsExclamationTriangleFill size={10} color="#f59e0b" />
                                                Out of Stock
                                            </span>
                                        ) : p.status === 'Inactive' ? (
                                            <span style={{
                                                display: 'inline-flex', alignItems: 'center', gap: 5,
                                                padding: '4px 10px', borderRadius: 20, fontSize: 11, fontWeight: 700,
                                                background: '#f3f4f6', color: '#6b7280',
                                                border: '1px solid #e5e7eb',
                                            }}>
                                                <BsPauseFill size={10} color="#9ca3af" />
                                                Inactive
                                            </span>
                                        ) : (
                                            <span style={{
                                                display: 'inline-flex', alignItems: 'center', gap: 5,
                                                padding: '4px 10px', borderRadius: 20, fontSize: 11, fontWeight: 700,
                                                background: '#ecfdf5', color: '#059669',
                                                border: '1px solid #a7f3d0',
                                            }}>
                                                <BsCheckCircleFill size={10} color="#10b981" />
                                                {p.status === 'Active' ? 'Active' : 'In Stock'}
                                            </span>
                                        )}
                                    </td>
                                    <td style={{ textAlign: 'right' }}>
                                        <div className="ec-row-actions">
                                            {/* Activate / Deactivate toggle */}
                                            {p.status === 'Inactive' || p.status === 'Out of Stock' ? (
                                                <button
                                                    title="Activate listing"
                                                    onClick={() => activateProduct(p.id)}
                                                    style={{ padding: '4px 8px', borderRadius: 8, border: '1px solid #fed7aa', background: '#fff7ed', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                                >
                                                    <BsToggleOff size={16} color="#f59e0b" />
                                                    <span style={{ fontSize: 10, color: '#c2410c', fontWeight: 700 }}>Activate</span>
                                                </button>
                                            ) : (
                                                <button
                                                    title="Deactivate listing"
                                                    onClick={() => deactivateProduct(p.id)}
                                                    style={{ padding: '4px 8px', borderRadius: 8, border: '1px solid #d1fae5', background: '#ecfdf5', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                                >
                                                    <BsToggleOn size={16} color="#10b981" />
                                                    <span style={{ fontSize: 10, color: '#059669', fontWeight: 700 }}>{p.status === 'Active' ? 'Active' : 'In Stock'}</span>
                                                </button>
                                            )}

                                            {/* Edit */}
                                            <button
                                                className="adm-action-btn"
                                                style={{ marginRight: 0 }}
                                                title="Edit"
                                                onClick={() => setModal(p)}
                                            >
                                                <BsPencilFill size={12} />
                                            </button>

                                            {/* Delete */}
                                            <button
                                                className="adm-action-btn"
                                                style={{ marginRight: 0, borderColor: '#fecaca', background: '#fef2f2', color: '#ef4444' }}
                                                title="Delete"
                                                onClick={() => handleDelete(p.id)}
                                            >
                                                <BsTrashFill size={12} />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                        {!loading && paginated.length === 0 && (
                            <tr>
                                <td colSpan={9} style={{ padding: 48, textAlign: 'center' }}>
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                                        <span style={{ fontSize: 36 }}>
                                            {filterStatus === 'Inactive' ? '⏸️' : filterStatus === 'Out of Stock' ? '⚠️' : '📦'}
                                        </span>
                                        <p style={{ fontSize: 14, fontWeight: 700, color: '#374151', margin: 0 }}>
                                            No {filterStatus !== 'All' ? filterStatus : ''} products found
                                        </p>
                                        <p style={{ fontSize: 12, color: '#9ca3af', maxWidth: 300, margin: 0 }}>
                                            {filterStatus === 'Inactive'
                                                ? 'No inactive listings at the moment. Deactivate a product to see it here.'
                                                : filterStatus === 'Out of Stock'
                                                ? 'All products are in stock.'
                                                : 'Try adjusting your search or filters, or add a new product.'}
                                        </p>
                                        {filterStatus !== 'All' && (
                                            <button
                                                className="adm-btn-secondary"
                                                style={{ marginTop: 4 }}
                                                onClick={() => { setFilterStatus('All'); setSearch(''); setFilterCat('All Categories'); }}
                                            >
                                                View all products
                                            </button>
                                        )}
                                        {filterStatus === 'All' && !search && (
                                            <button className="adm-btn-primary" style={{ marginTop: 4 }} onClick={() => setModal('new')}>
                                                <BsPlus size={16} /> Add
                                            </button>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
                </div>

                {/* Footer: count info + pagination */}
                <div className="ec-pagination">
                    <span className="ec-pagination-info">
                        {filtered.length === 0
                            ? 'No products'
                            : `Showing ${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, filtered.length)} of ${filtered.length} products`
                        }
                        {filterStatus !== 'All' && (
                            <span style={{ marginLeft: 8, fontSize: 11, color: statusCfg[filterStatus]?.color || '#6366f1', fontWeight: 700 }}>
                                [{filterStatus}]
                            </span>
                        )}
                    </span>
                    {totalPages > 1 && (
                        <div className="ec-pagination-controls">
                            <button className="ec-pg-btn" disabled={page === 1} onClick={() => setPage(p => p - 1)}>
                                <BsChevronLeft size={11} /> Prev
                            </button>
                            {Array.from({ length: totalPages }, (_, i) => i + 1).map(pg => (
                                <button key={pg} onClick={() => setPage(pg)} className={`ec-pg-btn ${pg === page ? 'ec-pg-btn--active' : ''}`}>
                                    {pg}
                                </button>
                            ))}
                            <button className="ec-pg-btn" disabled={page === totalPages} onClick={() => setPage(p => p + 1)}>
                                Next <BsChevronRight size={11} />
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Modal */}
            {modal && (
                <ProductModal
                    product={modal === 'new' ? null : modal}
                    categories={categories}
                    onClose={() => setModal(null)}
                    onSave={handleSave}
                />
            )}
        </div>
    );
};

export default ProductCatalog;
