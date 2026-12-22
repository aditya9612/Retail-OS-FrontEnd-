import React, { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
    BsSearch, BsPlus, BsDownload, BsPencilFill, BsTrashFill,
    BsChevronLeft, BsChevronRight, BsToggleOn, BsToggleOff, BsImage,
    BsStarFill, BsGrid3X3Gap, BsArrowCounterclockwise, BsEye, BsPrinter,
    BsBoxSeam, BsTagFill, BsClockHistory, BsFileEarmarkPdf, BsShieldLockFill
} from 'react-icons/bs';
import productService, { normalizeProductListResponse } from "../../services/product";
import categoryService from "../../services/categoryService";
import apiClient from "../../api/axios";
import ProductVariantModal from "./ProductVariantModal";
import "../../components/Categories/CategoryCards.css";
import "../../components/Common/PageComponents.css";
import { PageContainer, PageHeader, KpiGrid, KpiCard, Pagination } from "../../components/Common/PageComponents";
import { resolveProductImage } from "../../utils/productImages";
import notificationService from "../../utils/notificationService";
import { resolveProductPermissions } from "../../utils/userHelpers";
import { generateBarcodeDataUrl, generateBarcodeLabelsPDF } from "../RetailModules/barcodeUtils";

export const fetchDatabaseCategories = async () => {
    const mapCategoryRecord = (c) => ({
        id: Number(c.id ?? c.category_id),
        name: String(c.name ?? c.category_name ?? '').trim(),
        parent_id: c.parent_id != null && c.parent_id !== '' ? Number(c.parent_id) : null,
        parent_name: c.parent_name ? String(c.parent_name).trim() : null,
        is_active: c.is_active !== false,
    });

    try {
        const res = await categoryService.getAll();
        const body = res?.data ?? res;
        const list = Array.isArray(body)
            ? body
            : Array.isArray(body?.data)
                ? body.data
                : Array.isArray(body?.items)
                    ? body.items
                    : [];
        if (list.length > 0) {
            return list
                .map(mapCategoryRecord)
                .filter(c => Number.isInteger(c.id) && c.id > 0 && c.name);
        }
    } catch {
        // Fallback to product categories endpoint
    }

    try {
        const res = await productService.getCategories();
        const body = res?.data ?? res;
        const list = Array.isArray(body)
            ? body
            : Array.isArray(body?.data)
                ? body.data
                : Array.isArray(body?.items)
                    ? body.items
                    : [];
        return list
            .map(mapCategoryRecord)
            .filter(c => Number.isInteger(c.id) && c.id > 0 && c.name);
    } catch {
        return [];
    }
};

const GST_RATES = ['0%', '5%', '12%', '18%', '28%'];
const UNITS = ['Pcs', 'Kg', 'Ltr', 'Box', 'Set', 'Pair', 'Bag', 'Dozen'];

const PAGE_SIZE = 10;

const fmt = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');

// Validate whether a string is a valid image URL, data URI, or backend image path
const isValidImageUrl = (url) => {
    if (!url || typeof url !== 'string') return false;
    const trimmed = url.trim().replace(/^["']+|["']+$/g, '');
    if (!trimmed) return false;

    const lower = trimmed.toLowerCase();
    if (
        lower === 'null' ||
        lower === 'undefined' ||
        lower === '[object object]' ||
        lower === 'none' ||
        lower === 'n/a' ||
        lower === 'false' ||
        lower === 'true'
    ) {
        return false;
    }

    return true;
};

// Normalize image URL to an absolute, browser-loadable URL
const normalizeImageUrl = (url) => {
    if (!isValidImageUrl(url)) return null;
    let trimmed = url.trim().replace(/^["']+|["']+$/g, '');

    if (trimmed.startsWith('data:image/') || trimmed.startsWith('blob:')) {
        return trimmed;
    }

    if (trimmed.startsWith('//')) {
        return `https:${trimmed}`;
    }

    if (/^https?:\/\//i.test(trimmed)) {
        return trimmed;
    }

    if (trimmed.startsWith('/') || trimmed.startsWith('uploads/') || trimmed.startsWith('media/') || trimmed.startsWith('static/') || trimmed.startsWith('images/')) {
        const cleanPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
        return `https://api-testing.myretailos.com${cleanPath}`;
    }

    if (/^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+/i.test(trimmed)) {
        return `https://${trimmed}`;
    }

    return trimmed;
};

// Safe date parser supporting ISO strings, YYYY-MM-DD, DD-MM-YYYY, DD/MM/YYYY, timestamps
export const parseDateSafe = (val) => {
    if (!val) return null;
    if (val instanceof Date) {
        return isNaN(val.getTime()) ? null : new Date(val.getFullYear(), val.getMonth(), val.getDate(), 0, 0, 0, 0);
    }
    if (typeof val === 'number') {
        const d = new Date(val);
        return isNaN(d.getTime()) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
    }
    if (typeof val !== 'string') return null;
    const s = val.trim();
    if (!s) return null;

    // ISO strings with time or UTC timezone indicators (T or Z)
    if (s.includes('T') || s.includes('Z')) {
        const d = new Date(s);
        if (!isNaN(d.getTime())) {
            return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
        }
    }

    // YYYY-MM-DD or YYYY/MM/DD
    const ymd = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (ymd) {
        const year = parseInt(ymd[1], 10);
        const month = parseInt(ymd[2], 10) - 1;
        const day = parseInt(ymd[3], 10);
        return new Date(year, month, day, 0, 0, 0, 0);
    }

    // DD-MM-YYYY or DD/MM/YYYY
    const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (dmy) {
        const day = parseInt(dmy[1], 10);
        const month = parseInt(dmy[2], 10) - 1;
        const year = parseInt(dmy[3], 10);
        return new Date(year, month, day, 0, 0, 0, 0);
    }

    const standard = new Date(s);
    if (!isNaN(standard.getTime())) {
        return new Date(standard.getFullYear(), standard.getMonth(), standard.getDate(), 0, 0, 0, 0);
    }

    return null;
};

// Formats a date or date-string into local YYYY-MM-DD without UTC timezone offset shift
export const formatLocalDate = (dOrVal) => {
    if (!dOrVal) return '—';
    const d = parseDateSafe(dOrVal);
    if (!d || isNaN(d.getTime())) return '—';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
};

// Formats input value for HTML <input type="date"> (YYYY-MM-DD)
export const formatDateForInput = (val) => {
    if (!val) return '';
    if (typeof val === 'string') {
        const trimmed = val.trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
        const d = parseDateSafe(trimmed);
        if (d && !isNaN(d.getTime())) {
            const y = d.getFullYear();
            const m = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            return `${y}-${m}-${day}`;
        }
    }
    if (val instanceof Date && !isNaN(val.getTime())) {
        const y = val.getFullYear();
        const m = String(val.getMonth() + 1).padStart(2, '0');
        const day = String(val.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    }
    return '';
};

// Brand validation: accepts letters and numbers, allows spaces between words, forbids only special chars
const validateBrandField = (value) => {
    const trimmed = (value || '').trim();
    if (!trimmed) {
        return 'Brand is required';
    }
    if (trimmed.length < 2) {
        return 'Brand must be at least 2 characters';
    }
    if (trimmed.length > 100) {
        return 'Brand cannot exceed 100 characters';
    }
    if (!/[a-zA-Z0-9]/.test(trimmed)) {
        return 'Brand cannot consist of only special characters';
    }
    if (/^\d+$/.test(trimmed)) {
        return 'Brand cannot consist of only numbers';
    }
    if (!/^[a-zA-Z0-9\s&'.-]+$/.test(trimmed)) {
        return 'Brand contains invalid characters';
    }
    return '';
};

// Manufacturing and Expiry cross-validation
const validateDates = (mfgDateStr, expDateStr) => {
    let mfgError = '';
    let expError = '';

    const today = new Date();
    const todayZero = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0, 0);

    let mfgDateObj = null;
    let expDateObj = null;

    if (mfgDateStr) {
        mfgDateObj = parseDateSafe(mfgDateStr);
        if (!mfgDateObj) {
            mfgError = 'Please enter a valid manufacturing date';
        } else {
            const mfgZero = new Date(mfgDateObj.getFullYear(), mfgDateObj.getMonth(), mfgDateObj.getDate(), 0, 0, 0, 0);
            if (mfgZero > todayZero) {
                mfgError = 'Manufacturing date cannot be a future date.';
            }
        }
    }

    if (expDateStr) {
        expDateObj = parseDateSafe(expDateStr);
        if (!expDateObj) {
            expError = 'Please enter a valid expiry date';
        }
    }

    // Cross-date validation
    if (mfgDateObj && expDateObj) {
        const mfgZero = new Date(mfgDateObj.getFullYear(), mfgDateObj.getMonth(), mfgDateObj.getDate(), 0, 0, 0, 0);
        const expZero = new Date(expDateObj.getFullYear(), expDateObj.getMonth(), expDateObj.getDate(), 0, 0, 0, 0);

        if (mfgZero > expZero) {
            mfgError = 'Manufacturing date cannot be later than expiry date.';
            expError = 'Expiry date must be after manufacturing date.';
        } else if (mfgZero.getTime() === expZero.getTime()) {
            mfgError = 'Manufacturing date cannot be equal to expiry date.';
            expError = 'Expiry date must be after manufacturing date.';
        }
    }

    return { mfgError, expError };
};

// Calculates day difference between product expiry and today using calendar date-only comparison.
// Returns:
//   > 0  : Product expiry is in future (no expiry status displayed)
//   === 0: Product expiry is today ("Expiring Today")
//   < 0  : Product expiry is earlier than today ("Expired")
export const getExpiryDiffDays = (pOrDate) => {
    if (!pOrDate) return null;
    let expDateVal = pOrDate;
    if (typeof pOrDate === 'object' && !(pOrDate instanceof Date)) {
        expDateVal = (
            pOrDate.expiry_date ||
            pOrDate.expiryDate ||
            pOrDate.expiry ||
            pOrDate.expire_date ||
            pOrDate.exp_date ||
            pOrDate.expiration_date ||
            pOrDate.expirationDate ||
            pOrDate.variants?.expiry_date ||
            pOrDate.variants?.expiryDate
        );
    }
    const exp = parseDateSafe(expDateVal);
    if (!exp) return null;
    const today = new Date();
    const todayZero = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0, 0);
    return Math.round((exp.getTime() - todayZero.getTime()) / (1000 * 60 * 60 * 24));
};

export const isProductExpired = (pOrDate) => {
    const diff = getExpiryDiffDays(pOrDate);
    if (diff === null) return false;
    return diff < 0;
};

export const isExpiringToday = (pOrDate) => {
    const diff = getExpiryDiffDays(pOrDate);
    if (diff === null) return false;
    return diff === 0;
};

export const generateSuggestedSKU = (existingProducts = [], currentSku = '') => {
    const existingSkus = new Set(
        (Array.isArray(existingProducts) ? existingProducts : [])
            .map(p => String(p?.sku || '').trim().toUpperCase())
            .filter(Boolean)
    );
    if (currentSku && String(currentSku).trim()) {
        existingSkus.add(String(currentSku).trim().toUpperCase());
    }

    let maxNum = 0;
    if (Array.isArray(existingProducts)) {
        for (const p of existingProducts) {
            const sku = String(p?.sku || '').trim().toUpperCase();
            const match = sku.match(/^SKU-(\d+)$/);
            if (match) {
                const num = parseInt(match[1], 10);
                if (num > maxNum) maxNum = num;
            }
        }
    }

    if (currentSku) {
        const match = String(currentSku).trim().toUpperCase().match(/^SKU-(\d+)$/);
        if (match) {
            const num = parseInt(match[1], 10);
            if (num > maxNum) maxNum = num;
        }
    }

    let nextNum = maxNum + 1;
    let candidate = `SKU-${String(nextNum).padStart(3, '0')}`;
    while (existingSkus.has(candidate)) {
        nextNum++;
        candidate = `SKU-${String(nextNum).padStart(3, '0')}`;
    }
    return candidate;
};

export const generateEAN13 = () => {
    let code = '890' + Array.from({ length: 9 }, () => Math.floor(Math.random() * 10)).join('');
    let sum = 0;
    for (let i = 0; i < 12; i++) {
        sum += parseInt(code[i], 10) * (i % 2 === 0 ? 1 : 3);
    }
    let checkDigit = (10 - (sum % 10)) % 10;
    return code + checkDigit;
};

export const validateEAN13 = (barcode) => {
    if (!barcode || !String(barcode).trim()) {
        return 'Barcode Number is required';
    }
    const b = String(barcode).trim();
    if (!/^\d+$/.test(b)) {
        return 'Barcode must contain numeric digits only';
    }
    if (b.length !== 13) {
        return `Barcode must contain exactly 13 numeric digits (got ${b.length})`;
    }
    if (!b.startsWith('890')) {
        return 'Barcode must start with 890 (India country code)';
    }
    let sum = 0;
    for (let i = 0; i < 12; i++) {
        sum += parseInt(b[i], 10) * (i % 2 === 0 ? 1 : 3);
    }
    const expectedCheck = (10 - (sum % 10)) % 10;
    if (parseInt(b[12], 10) !== expectedCheck) {
        return `Invalid EAN-13 check digit: expected ${expectedCheck}, got ${b[12]}`;
    }
    if (new Set(b).size === 1) {
        return 'Barcode cannot consist of a single repeated digit';
    }
    return null;
};

const EMPTY_FORM = {
    name: '',
    sku: '',
    category: '',
    category_id: null,
    subcategory: '',
    subcategory_id: null,
    brand: '',
    barcode: '',
    unit: '',
    mrp: '',
    sellingPrice: '',
    gst: '',
    hsnCode: '',
    status: true,
    featured: false,
    description: '',
    imageUrl: '',
    imagePreview: '',
    selectedFile: null,
    hasNewFile: false,
    imageRemoved: false,
    manufacturingDate: '',
    expiryDate: '',
};

const STORAGE_KEY_META = 'retail_os_products_meta';

const getLocalMetaMap = () => {
    try {
        const raw = localStorage.getItem(STORAGE_KEY_META);
        return raw ? JSON.parse(raw) : {};
    } catch {
        return {};
    }
};

const saveLocalProductMeta = (id, sku, meta) => {
    try {
        const map = getLocalMetaMap();
        if (id) {
            map[`id_${id}`] = { ...(map[`id_${id}`] || {}), ...meta };
        }
        if (sku) {
            map[`sku_${String(sku).trim().toUpperCase()}`] = {
                ...(map[`sku_${String(sku).trim().toUpperCase()}`] || {}),
                ...meta
            };
        }
        localStorage.setItem(STORAGE_KEY_META, JSON.stringify(map));
    } catch (e) {
        console.warn('Could not save local product meta', e);
    }
};

const getLocalProductMeta = (id, sku) => {
    try {
        const map = getLocalMetaMap();
        const byId = id ? map[`id_${id}`] : null;
        const bySku = sku ? map[`sku_${String(sku).trim().toUpperCase()}`] : null;
        return { ...(bySku || {}), ...(byId || {}) };
    } catch {
        return {};
    }
};

const removeLocalProductMeta = (id, sku) => {
    try {
        const map = getLocalMetaMap();
        if (id) delete map[`id_${id}`];
        if (sku) delete map[`sku_${String(sku).trim().toUpperCase()}`];
        localStorage.setItem(STORAGE_KEY_META, JSON.stringify(map));
    } catch (e) {
        console.warn('Could not remove local product meta', e);
    }
};

// Safe extractor for product image URL from API fields, variants, or local storage
const getProductImageUrl = (p) => {
    if (!p) return null;
    const localMeta = getLocalProductMeta(p.id, p.sku);
    const variants = (typeof p.variants === 'object' && p.variants !== null) ? p.variants : {};

    let raw = (
        p.imageUrl ||
        p.image_url ||
        p.image ||
        p.product_image ||
        p.product_image_url ||
        p.thumbnail ||
        variants.image_url ||
        variants.image ||
        variants.imageUrl ||
        localMeta.imageUrl ||
        localMeta.image_url ||
        null
    );

    if (!raw && Array.isArray(p.images) && p.images.length > 0) {
        const first = p.images[0];
        raw = typeof first === 'string' ? first : (first?.image_url || first?.url || first?.src);
    }

    if (!raw || typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed || trimmed === 'null' || trimmed === 'undefined' || trimmed === '[object Object]') return null;

    return normalizeImageUrl(trimmed) || trimmed;
};

// Validate whether a string is a valid remote/server image URL (<= 500 chars)
// Base64 data URLs and Blob URLs must NEVER be sent to the backend API as image_url
const getValidRemoteImageUrl = (url) => {
    if (!url || typeof url !== 'string') return null;
    const trimmed = url.trim().replace(/^["']+|["']+$/g, '');
    if (!trimmed) return null;
    if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
        return null;
    }
    if (trimmed.length > 500) {
        return null;
    }
    const lower = trimmed.toLowerCase();
    if (
        lower === 'null' ||
        lower === 'undefined' ||
        lower === '[object object]' ||
        lower === 'none' ||
        lower === 'n/a' ||
        lower === 'false' ||
        lower === 'true'
    ) {
        return null;
    }
    return trimmed;
};

export const filterSubcategoriesForCategory = (list = [], categoryId, { requireExplicitParent = false } = {}) => {
    const parentId = Number(categoryId);
    if (!Number.isInteger(parentId) || parentId <= 0 || !Array.isArray(list)) {
        return [];
    }
    return list
        .map(sub => {
            const hasExplicitParent = sub?.parent_id !== undefined;
            const parsedParent = sub?.parent_id != null && sub?.parent_id !== '' ? Number(sub.parent_id) : null;
            return {
                ...sub,
                id: Number(sub?.id ?? sub?.category_id),
                name: String(sub?.name ?? sub?.category_name ?? '').trim(),
                parent_id: hasExplicitParent ? parsedParent : (requireExplicitParent ? null : parentId),
            };
        })
        .filter(sub => (
            Number.isInteger(sub.id) &&
            sub.id > 0 &&
            sub.name &&
            sub.id !== parentId &&
            sub.parent_id != null &&
            Number(sub.parent_id) === parentId &&
            sub.is_active !== false
        ));
};

export const resolveCategoryAndSubcategorySelection = (product, allCategories = []) => {
    if (!product) {
        return { category: '', category_id: null, subcategory: '', subcategory_id: null };
    }

    const cats = Array.isArray(allCategories) ? allCategories : [];
    const prodCatName = (product.category_name || (typeof product.category === 'object' ? product.category?.name : product.category) || '').trim();
    const rawCatId = product.category_id ?? (product.category && typeof product.category === 'object' ? product.category.id : null);
    const prodCatId = rawCatId != null && Number.isInteger(Number(rawCatId)) && Number(rawCatId) > 0 ? Number(rawCatId) : null;

    const matchedCat = (prodCatId != null ? cats.find(c => Number(c.id) === prodCatId) : null) ||
        (prodCatName ? cats.find(c => (c.name || '').trim().toLowerCase() === prodCatName.toLowerCase()) : null);

    if (matchedCat && matchedCat.parent_id != null && Number(matchedCat.parent_id) > 0) {
        const parentId = Number(matchedCat.parent_id);
        const parentObj = cats.find(c => Number(c.id) === parentId);
        return {
            category: parentObj?.name || matchedCat.parent_name || '',
            category_id: parentId,
            subcategory: matchedCat.name || prodCatName || '',
            subcategory_id: Number(matchedCat.id),
        };
    }

    const variants = (typeof product.variants === 'object' && product.variants !== null && !Array.isArray(product.variants))
        ? product.variants
        : {};
    const explicitSubIdRaw = product.subcategory_id ?? variants.subcategory_id ?? null;
    const explicitSubId = explicitSubIdRaw != null && Number.isInteger(Number(explicitSubIdRaw)) && Number(explicitSubIdRaw) > 0
        ? Number(explicitSubIdRaw)
        : null;
    const explicitSubObj = explicitSubId != null ? cats.find(c => Number(c.id) === explicitSubId) : null;

    return {
        category: matchedCat?.name || prodCatName || '',
        category_id: prodCatId ?? matchedCat?.id ?? null,
        subcategory: explicitSubObj?.name || String(product.subcategory ?? variants.subcategory ?? '').trim(),
        subcategory_id: explicitSubId,
    };
};

export const resolveEffectiveCategoryId = (form, categories = []) => {
    const subId = form?.subcategory_id != null && Number.isInteger(Number(form.subcategory_id)) && Number(form.subcategory_id) > 0
        ? Number(form.subcategory_id)
        : null;
    if (subId != null) {
        return subId;
    }
    if (form?.subcategory && Array.isArray(categories)) {
        const matchedSub = categories.find(c =>
            c.parent_id != null &&
            (!form.category_id || Number(c.parent_id) === Number(form.category_id)) &&
            c.name &&
            String(c.name).trim().toLowerCase() === String(form.subcategory).trim().toLowerCase()
        );
        if (matchedSub && Number.isInteger(Number(matchedSub.id)) && Number(matchedSub.id) > 0) {
            return Number(matchedSub.id);
        }
    }
    if (form?.category_id != null && Number.isInteger(Number(form.category_id)) && Number(form.category_id) > 0) {
        return Number(form.category_id);
    }
    if (form?.category && Array.isArray(categories)) {
        const matched = categories.find(c =>
            String(c.id) === String(form.category) ||
            (c.name && String(c.name).trim().toLowerCase() === String(form.category).trim().toLowerCase())
        );
        if (matched && Number.isInteger(Number(matched.id)) && Number(matched.id) > 0) {
            return Number(matched.id);
        }
    }
    return null;
};

// Payload builder for POST /api/v1/products (ProductCreate schema)
export const toCreatePayload = (form, categories = []) => {
    const resolvedCategoryId = resolveEffectiveCategoryId(form, categories);

    const validImageUrl = getValidRemoteImageUrl(form.imageUrl);
    const sellingPriceNum = Number(form.sellingPrice) || 0;
    const mrpNum = Number(form.mrp) || sellingPriceNum;
    const gstNum = Number(String(form.gst || '0').replace('%', '')) || 0;
    const expDateStr = formatDateForInput(form.expiryDate) || null;
    const mfgDateStr = formatDateForInput(form.manufacturingDate) || null;

    const metaVariants = {
        ...((typeof form.variants === 'object' && form.variants !== null) ? form.variants : {}),
        featured: Boolean(form.featured),
        brand: form.brand?.trim() || '',
        unit: form.unit || 'Pcs',
        mrp: mrpNum,
        selling_price: sellingPriceNum,
        manufacturing_date: mfgDateStr,
        expiry_date: expDateStr,
    };

    return {
        name: form.name?.trim() || '',
        sku: form.sku?.trim().toUpperCase() || '',
        barcode: form.barcode?.trim() || null,
        description: form.description?.trim() || null,
        category_id: resolvedCategoryId,
        brand: form.brand?.trim() || null,
        hsn_code: form.hsnCode?.trim() || null,
        gst_rate: gstNum,
        tax_rate: gstNum,
        price: sellingPriceNum,
        selling_price: sellingPriceNum,
        mrp: mrpNum,
        cost_price: mrpNum,
        unit: form.unit?.trim() || 'Pcs',
        variants: metaVariants,
        track_batch: false,
        track_expiry: Boolean(expDateStr),
        expiry_date: expDateStr,
        image_url: validImageUrl,
        is_active: isProductExpired(expDateStr) ? false : Boolean(form.status),
    };
};

// Payload builder for PATCH /api/v1/products/{product_id} (ProductUpdate schema)
// Sends only modified fields according to industry-standard RESTful PATCH specifications
export const toUpdatePayload = (form, categories = [], existingProduct = null) => {
    const resolvedCategoryId = resolveEffectiveCategoryId(form, categories);

    let finalImageUrl = null;
    if (form.imageRemoved) {
        finalImageUrl = null;
    } else if (form.imageUrl && getValidRemoteImageUrl(form.imageUrl)) {
        finalImageUrl = getValidRemoteImageUrl(form.imageUrl);
    } else if (!form.hasNewFile && existingProduct) {
        finalImageUrl = getValidRemoteImageUrl(existingProduct.image_url || existingProduct.imageUrl);
    }

    const sellingPriceNum = Number(form.sellingPrice) || 0;
    const mrpNum = Number(form.mrp) || sellingPriceNum;
    const gstNum = Number(String(form.gst || '0').replace('%', '')) || 0;
    const expDateStr = formatDateForInput(form.expiryDate) || null;
    const mfgDateStr = formatDateForInput(form.manufacturingDate) || null;

    const metaVariants = {
        ...((typeof form.variants === 'object' && form.variants !== null) ? form.variants : {}),
        featured: Boolean(form.featured),
        brand: form.brand?.trim() || '',
        unit: form.unit || 'Pcs',
        mrp: mrpNum,
        selling_price: sellingPriceNum,
        manufacturing_date: mfgDateStr,
        expiry_date: expDateStr,
    };

    // If existingProduct is omitted, return full object
    if (!existingProduct) {
        return {
            name: form.name?.trim() || null,
            sku: form.sku?.trim().toUpperCase() || null,
            barcode: form.barcode?.trim() || null,
            description: form.description?.trim() || null,
            category_id: resolvedCategoryId,
            brand: form.brand?.trim() || null,
            hsn_code: form.hsnCode?.trim() || null,
            gst_rate: gstNum,
            tax_rate: gstNum,
            price: sellingPriceNum,
            selling_price: sellingPriceNum,
            mrp: mrpNum,
            cost_price: mrpNum,
            unit: form.unit?.trim() || 'Pcs',
            variants: metaVariants,
            track_batch: false,
            track_expiry: Boolean(expDateStr),
            expiry_date: expDateStr,
            image_url: finalImageUrl,
            is_active: isProductExpired(expDateStr) ? false : Boolean(form.status),
        };
    }

    // Build diff/delta payload: only modified fields are sent to backend PATCH
    const payload = {};

    const newName = form.name?.trim();
    if (newName && newName !== (existingProduct.name || '').trim()) {
        payload.name = newName;
    }

    const newSku = form.sku?.trim().toUpperCase();
    if (newSku && newSku !== (existingProduct.sku || '').trim().toUpperCase()) {
        payload.sku = newSku;
    }

    const newBarcode = form.barcode?.trim();
    if (newBarcode && newBarcode !== (existingProduct.barcode || '').trim()) {
        payload.barcode = newBarcode;
    }

    const newDesc = form.description?.trim() || null;
    const oldDesc = existingProduct.description?.trim() || null;
    if (newDesc !== oldDesc) {
        payload.description = newDesc;
    }

    const oldCatId = existingProduct.category_id != null ? Number(existingProduct.category_id) : null;
    if (resolvedCategoryId != null && resolvedCategoryId !== oldCatId) {
        payload.category_id = resolvedCategoryId;
    }

    const newBrand = form.brand?.trim() || null;
    const oldBrand = (existingProduct.brand || '').trim() || null;
    if (newBrand !== oldBrand) {
        payload.brand = newBrand;
    }

    const newHsn = form.hsnCode?.trim() || null;
    const oldHsn = (existingProduct.hsn_code || existingProduct.hsnCode || '').trim() || null;
    if (newHsn !== oldHsn) {
        payload.hsn_code = newHsn;
    }

    const oldSellingPrice = Number(existingProduct.selling_price ?? existingProduct.price ?? existingProduct.sellingPrice ?? 0);
    if (sellingPriceNum > 0 && Math.abs(sellingPriceNum - oldSellingPrice) > 0.001) {
        payload.selling_price = sellingPriceNum;
        payload.price = sellingPriceNum;
    }

    const oldMrp = Number(existingProduct.mrp ?? existingProduct.cost_price ?? existingProduct.mrp_price ?? 0);
    if (mrpNum > 0 && Math.abs(mrpNum - oldMrp) > 0.001) {
        payload.mrp = mrpNum;
        payload.cost_price = mrpNum;
    }

    const oldGst = Number(existingProduct.gst_rate ?? existingProduct.tax_rate ?? 0);
    if (Math.abs(gstNum - oldGst) > 0.001) {
        payload.gst_rate = gstNum;
        payload.tax_rate = gstNum;
    }

    const newUnit = form.unit?.trim() || 'Pcs';
    const oldUnit = (existingProduct.unit || 'Pcs').trim();
    if (newUnit !== oldUnit) {
        payload.unit = newUnit;
    }

    const oldExp = formatDateForInput(existingProduct.expiry_date || existingProduct.expiryDate || null) || null;
    if (expDateStr !== oldExp) {
        payload.expiry_date = expDateStr;
        payload.track_expiry = Boolean(expDateStr);
    }

    if (form.imageRemoved) {
        payload.image_url = null;
    } else if (finalImageUrl && finalImageUrl !== getValidRemoteImageUrl(existingProduct.image_url || existingProduct.imageUrl)) {
        payload.image_url = finalImageUrl;
    }

    const newActive = isProductExpired(expDateStr || existingProduct.expiry_date) ? false : Boolean(form.status);
    const oldActive = Boolean(existingProduct.is_active ?? existingProduct.status ?? true);
    if (newActive !== oldActive) {
        payload.is_active = newActive;
    }

    const oldFeatured = Boolean(existingProduct.featured === true || existingProduct.featured === 1 || existingProduct.variants?.featured === true);
    if (Boolean(form.featured) !== oldFeatured) {
        payload.variants = metaVariants;
    }

    return payload;
};

export const toPayload = (form, categories = [], existingProduct = null) => {
    return existingProduct
        ? toUpdatePayload(form, categories, existingProduct)
        : toCreatePayload(form, categories);
};

export const mapProductRecord = (p, activeCatMap = {}, inventoryExpiryMap = {}) => {
    if (!p) return null;
    const variantList = Array.isArray(p.variant_list)
        ? p.variant_list
        : (Array.isArray(p.variants) ? p.variants : []);
    const variants = (!Array.isArray(p.variants) && typeof p.variants === 'object' && p.variants !== null)
        ? p.variants
        : {};
    const localMeta = getLocalProductMeta(p.id, p.sku);

    const mrpCandidate = (
        (Number(p.mrp) > 0 ? Number(p.mrp) : null) ??
        (Number(variants.mrp) > 0 ? Number(variants.mrp) : null) ??
        (Number(variants.mrp_price) > 0 ? Number(variants.mrp_price) : null) ??
        (Number(p.mrp_price) > 0 ? Number(p.mrp_price) : null) ??
        (Number(localMeta.mrp) > 0 ? Number(localMeta.mrp) : null) ??
        (p.cost_price != null ? Number(p.cost_price) : null) ??
        null
    );
    const mrpVal = mrpCandidate;
    const priceVal = p.selling_price ?? p.price ?? p.sellingPrice ?? null;
    const costVal = p.cost_price ?? null;

    const isFeatured = Boolean(
        p.featured === true ||
        p.featured === 1 ||
        p.featured === 'true' ||
        variants.featured === true ||
        variants.featured === 1 ||
        variants.featured === 'true' ||
        localMeta.featured === true
    );

    let batchExpiry = null;
    if (Array.isArray(p.batches) && p.batches.length > 0) {
        const batchExps = p.batches
            .map(b => b.expiry_date || b.expiry || b.expire_date)
            .filter(Boolean);
        if (batchExps.length > 0) {
            batchExpiry = batchExps[0];
        }
    }

    const expiryDate = (
        p.expiry_date ||
        p.expiryDate ||
        p.expiry ||
        p.expire_date ||
        p.exp_date ||
        variants.expiry_date ||
        variants.expiryDate ||
        variants.expiry ||
        variants.expire_date ||
        batchExpiry ||
        inventoryExpiryMap[p.id] ||
        null
    );

    const manufacturingDate = (
        p.manufacturing_date ||
        p.manufacturingDate ||
        p.mfg_date ||
        p.mfgDate ||
        variants.manufacturing_date ||
        variants.manufacturingDate ||
        variants.mfg_date ||
        null
    );

    const brandVal = (
        p.brand ??
        p.brand_name ??
        variants.brand ??
        ''
    );

    const rawImg = (
        p.image_url ||
        p.imageUrl ||
        (Array.isArray(p.images) && p.images.length > 0 ? (p.images[0].image_url || p.images[0].url) : null) ||
        p.image ||
        variants.image_url ||
        null
    );
    const imageUrl = normalizeImageUrl(rawImg);

    // Resolve category name safely, ensuring raw ID is never displayed when category name is available
    const resolvedCatId = p.category_id != null
        ? p.category_id
        : (typeof p.category === 'object' && p.category?.id != null
            ? p.category.id
            : (typeof p.category === 'number' || (typeof p.category === 'string' && /^\d+$/.test(p.category.trim()))
                ? Number(p.category)
                : null));

    let catName = '';
    if (p.category_name && typeof p.category_name === 'string' && p.category_name.trim()) {
        catName = p.category_name.trim();
    } else if (resolvedCatId != null && activeCatMap[resolvedCatId]) {
        catName = activeCatMap[resolvedCatId];
    } else if (typeof p.category === 'object' && p.category?.name) {
        catName = String(p.category.name).trim();
    } else if (typeof p.category === 'string' && !/^\d+$/.test(p.category.trim()) && p.category.trim()) {
        catName = p.category.trim();
    } else if (resolvedCatId != null && activeCatMap[String(resolvedCatId)]) {
        catName = activeCatMap[String(resolvedCatId)];
    }

    if (!catName || /^\d+$/.test(catName)) {
        catName = '—';
    }

    const barcodeVal = (
        p.barcode ||
        p.barcode_number ||
        p.barcodeNumber ||
        variants.barcode ||
        (variantList.length > 0 ? variantList[0]?.barcode : null) ||
        null
    );

    const hsnVal = (
        p.hsn_code ||
        p.hsnCode ||
        p.hsn ||
        variants.hsn_code ||
        variants.hsnCode ||
        variants.hsn ||
        null
    );

    const isExpired = isProductExpired(expiryDate);
    const rawActive = p.is_active !== undefined ? Boolean(p.is_active) : (p.status !== undefined ? Boolean(p.status) : true);
    const effectiveStatus = isExpired ? false : rawActive;
    const statusLabel = isExpired ? 'Expired' : (effectiveStatus ? 'Active' : 'Inactive');

    const isSoftDeleted = Boolean(
        variants.soft_deleted ||
        (!effectiveStatus && localMeta?.soft_deleted)
    );

    const gstRateVal = p.gst_rate ?? p.tax_rate ?? p.effective_gst_rate ?? null;

    return {
        ...p,
        sku: p.sku || variants.sku || '',
        category: catName,
        category_name: catName,
        barcode: barcodeVal,
        hsn_code: hsnVal,
        hsnCode: hsnVal,
        gst_rate: gstRateVal,
        tax_rate: p.tax_rate ?? gstRateVal,
        gst: gstRateVal != null ? `${Number(gstRateVal)}%` : (p.gst || '—'),
        is_active: effectiveStatus,
        status: effectiveStatus,
        is_expired: isExpired,
        is_soft_deleted: isSoftDeleted,
        status_label: statusLabel,
        sellingPrice: priceVal,
        selling_price: priceVal,
        price: priceVal,
        mrp: mrpVal,
        cost_price: costVal ?? mrpVal,
        brand: brandVal,
        featured: isFeatured,
        expiry_date: expiryDate,
        manufacturing_date: manufacturingDate,
        imageUrl: imageUrl,
        image_url: imageUrl,
        variants: Array.isArray(p.variants) ? variants : variants,
        variant_list: variantList,
    };
};

export const validateSKUFormat = (sku) => {
    if (!sku || !String(sku).trim()) {
        return 'SKU is required';
    }
    const value = String(sku).trim().toUpperCase();

    if (value.length < 2) {
        return 'SKU must be at least 2 characters long';
    }
    if (value.length > 50) {
        return 'SKU cannot exceed 50 characters';
    }
    if (value.startsWith('-') || value.startsWith(' ')) {
        return 'SKU cannot start with a hyphen (-) or space';
    }
    if (value.endsWith('-') || value.endsWith(' ')) {
        return 'SKU cannot end with a hyphen (-) or space';
    }
    if (/[ -]{2,}/.test(value)) {
        return 'SKU cannot contain consecutive spaces or hyphens';
    }
    if (!/^[A-Z0-9 -]+$/.test(value)) {
        return 'SKU can only contain uppercase letters (A-Z), numbers (0-9), spaces, and hyphens (-)';
    }

    return '';
};

export const createAddProductInitialState = () => ({
    ...EMPTY_FORM,
    name: '',
    sku: '',
    barcode: '',
    category: '',
    category_id: null,
    subcategory: '',
    subcategory_id: null,
    brand: '',
    unit: '',
    hsnCode: '',
    mrp: '',
    sellingPrice: '',
    gst: '',
    manufacturingDate: '',
    expiryDate: '',
    description: '',
    status: true,
    featured: false,
    imageUrl: '',
    imagePreview: '',
    selectedFile: null,
    hasNewFile: false,
    imageRemoved: false,
});

const buildEditProductInitialState = (product, availableCategories = []) => {
    if (!product) {
        return createAddProductInitialState();
    }

    const localMeta = getLocalProductMeta(product.id, product.sku);
    const variants = (typeof product.variants === 'object' && product.variants !== null && !Array.isArray(product.variants))
        ? product.variants
        : {};

    const resolvedCats = resolveCategoryAndSubcategorySelection(product, availableCategories);
    const initialCategoryId = resolvedCats.category_id;
    const initialCategoryName = resolvedCats.category;
    const initialSubcategoryId = resolvedCats.subcategory_id;
    const initialSubcategoryName = resolvedCats.subcategory;

    const existingServerImage = getValidRemoteImageUrl(
        product.image_url ||
        product.imageUrl ||
        (Array.isArray(product.images) && product.images[0]?.image_url) ||
        variants.image_url ||
        localMeta.imageUrl
    );
    const initialPreview = normalizeImageUrl(
        product.imageUrl ??
        product.image_url ??
        (Array.isArray(product.images) && product.images[0]?.image_url) ??
        variants.image_url ??
        localMeta.imageUrl ??
        ''
    ) || '';

    return {
        ...EMPTY_FORM,
        name: String(product.name ?? ''),
        sku: String(product.sku ?? variants.sku ?? ''),
        hsnCode: String(product.hsn_code ?? product.hsnCode ?? variants.hsn_code ?? variants.hsnCode ?? localMeta.hsnCode ?? ''),
        sellingPrice: product.sellingPrice ?? product.price ?? product.selling_price ?? '',
        mrp: product.mrp ?? product.cost_price ?? product.mrp_price ?? '',
        brand: String(product.brand ?? product.brand_name ?? variants.brand ?? localMeta.brand ?? ''),
        barcode: String(product.barcode ?? ''),
        description: String(product.description ?? ''),
        category: initialCategoryName,
        category_id: initialCategoryId,
        subcategory: initialSubcategoryName,
        subcategory_id: initialSubcategoryId,
        gst: product.gst_rate != null
            ? `${Number(product.gst_rate)}%`
            : (product.gst || '18%'),
        unit: product.unit || 'Pcs',
        status: isProductExpired(product) ? false : Boolean(product.is_active ?? product.status ?? true),
        featured: Boolean(
            product.featured === true ||
            product.featured === 1 ||
            product.featured === 'true' ||
            variants.featured === true ||
            variants.featured === 1 ||
            variants.featured === 'true' ||
            localMeta.featured === true
        ),
        imageUrl: existingServerImage || '',
        imagePreview: initialPreview,
        selectedFile: null,
        hasNewFile: false,
        imageRemoved: false,
        manufacturingDate: formatDateForInput(product.manufacturing_date ?? product.manufacturingDate ?? variants.manufacturing_date ?? localMeta.manufacturingDate ?? ''),
        expiryDate: formatDateForInput(product.expiry_date ?? product.expiryDate ?? product.expiration_date ?? product.expirationDate ?? variants.expiry_date ?? localMeta.expiryDate ?? ''),
        variants: variants,
    };
};

export const ProductFormModal = ({ mode, product, onClose, onSave, existingProducts = [], categories = [] }) => {
    const isNew = mode ? mode === 'add' : !product;
    const effectiveProduct = isNew ? null : product;

    const allCategoryRecords = useMemo(() => {
        const list = Array.isArray(categories) ? [...categories] : [];
        const existingIds = new Set(list.map(c => Number(c.id)).filter(Boolean));
        const existingNames = new Set(list.map(c => (c.name || '').trim().toLowerCase()).filter(Boolean));

        let fallbackId = 1000;
        if (Array.isArray(existingProducts)) {
            existingProducts.forEach(p => {
                const catName = (p.category_name || (typeof p.category === 'object' ? p.category?.name : p.category) || '').trim();
                const catId = p.category_id || (p.category && typeof p.category === 'object' ? p.category.id : null) || fallbackId++;
                if (catName && catName !== '—' && !existingIds.has(Number(catId)) && !existingNames.has(catName.toLowerCase())) {
                    existingIds.add(Number(catId));
                    existingNames.add(catName.toLowerCase());
                    list.push({ id: Number(catId), name: catName, parent_id: null, is_active: true });
                }
            });
        }

        if (effectiveProduct) {
            const pCatName = (effectiveProduct.category_name || (typeof effectiveProduct.category === 'object' ? effectiveProduct.category?.name : effectiveProduct.category) || '').trim();
            const pCatId = effectiveProduct.category_id || (effectiveProduct.category && typeof effectiveProduct.category === 'object' ? effectiveProduct.category.id : null);
            if (pCatName && pCatName !== '—' && pCatId && Number.isInteger(Number(pCatId)) && Number(pCatId) > 0) {
                if (!existingIds.has(Number(pCatId))) {
                    existingIds.add(Number(pCatId));
                    list.push({ id: Number(pCatId), name: pCatName, parent_id: null, is_active: true });
                }
            }
        }
        return list;
    }, [categories, existingProducts, effectiveProduct]);

    const [form, setForm] = useState(() => (
        isNew
            ? createAddProductInitialState()
            : buildEditProductInitialState(effectiveProduct, allCategoryRecords)
    ));

    const availableCategories = useMemo(() => {
        const roots = allCategoryRecords.filter(c => (c.parent_id == null || Number(c.parent_id) <= 0) && c.is_active !== false);
        if (form.category_id != null && !roots.some(c => Number(c.id) === Number(form.category_id))) {
            const activeMatch = allCategoryRecords.find(c => Number(c.id) === Number(form.category_id) && (c.parent_id == null || Number(c.parent_id) <= 0));
            if (activeMatch) {
                return [...roots, activeMatch];
            }
        }
        return roots;
    }, [allCategoryRecords, form.category_id]);
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);
    const [featuredConfirm, setFeaturedConfirm] = useState(false);

    // Dynamic Subcategories fetched from backend based on selected category
    const [subcategories, setSubcategories] = useState([]);
    const [loadingSubcategories, setLoadingSubcategories] = useState(false);

    // Multiple Images Management State
    const [existingImages, setExistingImages] = useState([]);
    const [selectedNewFiles, setSelectedNewFiles] = useState([]); // [{ id, file, preview, name, size }]
    const [deletedImageIds, setDeletedImageIds] = useState([]);
    const [loadingImages, setLoadingImages] = useState(false);
    const [imageValidationMsg, setImageValidationMsg] = useState('');
    const [generatingBarcode, setGeneratingBarcode] = useState(false);

    const dirtyFieldsRef = useRef(new Set());
    const prevProductKeyRef = useRef(null);

    const resetModalState = useCallback(() => {
        dirtyFieldsRef.current = new Set();
        setForm(createAddProductInitialState());
        setErrors({});
        setFeaturedConfirm(false);
        setSaving(false);
        setGeneratingBarcode(false);
        setSubcategories([]);
        setExistingImages([]);
        setSelectedNewFiles(prev => {
            prev.forEach(item => {
                if (item?.preview && item.preview.startsWith('blob:')) {
                    URL.revokeObjectURL(item.preview);
                }
            });
            return [];
        });
        setDeletedImageIds([]);
        setImageValidationMsg('');
    }, []);

    const handleClose = useCallback(() => {
        prevProductKeyRef.current = null;
        resetModalState();
        onClose();
    }, [resetModalState, onClose]);

    // Synchronize form cleanly when switching products without erasing edited values or leaking prior product fields
    useEffect(() => {
        const nextKey = isNew || !effectiveProduct ? 'add' : `edit:${effectiveProduct.id ?? ''}`;
        if (isNew || !effectiveProduct) {
            if (prevProductKeyRef.current !== 'add') {
                prevProductKeyRef.current = 'add';
                resetModalState();
            }
            return;
        }

        const editInitial = buildEditProductInitialState(effectiveProduct, allCategoryRecords);
        if (prevProductKeyRef.current !== nextKey) {
            prevProductKeyRef.current = nextKey;
            dirtyFieldsRef.current = new Set();
            setForm(editInitial);
        } else {
            setForm(prev => {
                const merged = { ...prev };
                const hydrateKeys = ['name', 'sku', 'brand', 'hsnCode', 'description', 'barcode', 'sellingPrice', 'mrp', 'category', 'category_id', 'subcategory', 'subcategory_id', 'unit', 'gst', 'manufacturingDate', 'expiryDate'];
                hydrateKeys.forEach((k) => {
                    if (!dirtyFieldsRef.current.has(k) && (merged[k] === '' || merged[k] === null || merged[k] === undefined) && editInitial[k] !== '' && editInitial[k] !== null && editInitial[k] !== undefined) {
                        merged[k] = editInitial[k];
                    }
                });
                return merged;
            });
        }
    }, [isNew, effectiveProduct, allCategoryRecords, resetModalState]);

    useEffect(() => {
        let active = true;
        const selectedCatId = form.category_id != null ? Number(form.category_id) : null;

        const fetchSubcats = async () => {
            if (!selectedCatId || !Number.isInteger(selectedCatId) || selectedCatId <= 0) {
                setSubcategories([]);
                setLoadingSubcategories(false);
                return;
            }
            setLoadingSubcategories(true);
            let filtered = [];
            try {
                const res = await categoryService.getSubcategories(selectedCatId);
                const body = res?.data ?? res;
                const list = Array.isArray(body?.data) ? body.data : (Array.isArray(body) ? body : (Array.isArray(body?.items) ? body.items : []));
                filtered = filterSubcategoriesForCategory(list, selectedCatId);
            } catch {
                filtered = filterSubcategoriesForCategory(allCategoryRecords, selectedCatId, { requireExplicitParent: true });
            }

            if (active) {
                setSubcategories(filtered);
                setLoadingSubcategories(false);
                setForm(prev => {
                    if (Number(prev.category_id) !== selectedCatId) return prev;
                    if (prev.subcategory_id == null && !prev.subcategory) return prev;
                    const stillValid = filtered.some(s =>
                        (prev.subcategory_id != null && Number(s.id) === Number(prev.subcategory_id)) ||
                        (prev.subcategory && s.name.toLowerCase() === String(prev.subcategory).trim().toLowerCase())
                    );
                    if (stillValid) return prev;
                    return { ...prev, subcategory: '', subcategory_id: null };
                });
            }
        };
        fetchSubcats();
        return () => { active = false; };
    }, [form.category_id, allCategoryRecords]);

    useEffect(() => {
        let active = true;
        if (!isNew && effectiveProduct?.id) {
            setLoadingImages(true);
            productService.getImages(effectiveProduct.id)
                .then(res => {
                    if (!active) return;
                    const imgs = res?.data ?? res;
                    if (Array.isArray(imgs) && imgs.length > 0) {
                        setExistingImages(imgs);
                    } else if (Array.isArray(effectiveProduct?.images) && effectiveProduct.images.length > 0) {
                        setExistingImages(effectiveProduct.images);
                    } else if (effectiveProduct.image_url || effectiveProduct.imageUrl) {
                        setExistingImages([{
                            id: null,
                            image_url: effectiveProduct.image_url || effectiveProduct.imageUrl,
                            is_primary: true
                        }]);
                    }
                })
                .catch(() => {
                    if (!active) return;
                    if (Array.isArray(effectiveProduct?.images) && effectiveProduct.images.length > 0) {
                        setExistingImages(effectiveProduct.images);
                    } else if (effectiveProduct.image_url || effectiveProduct.imageUrl) {
                        setExistingImages([{
                            id: null,
                            image_url: effectiveProduct.image_url || effectiveProduct.imageUrl,
                            is_primary: true
                        }]);
                    }
                })
                .finally(() => {
                    if (active) setLoadingImages(false);
                });
        } else {
            setExistingImages([]);
            setSelectedNewFiles([]);
            setDeletedImageIds([]);
            setLoadingImages(false);
        }
        return () => { active = false; };
    }, [isNew, effectiveProduct]);

    const handleFileSelect = async (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length === 0) return;
        setImageValidationMsg('');

        const allowedExts = ['jpg', 'jpeg', 'png', 'webp', 'gif'];
        const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
        const newValidEntries = [];
        const errs = [];

        // Track existing hashes in this session to prevent duplicate uploads
        const existingHashes = new Set(selectedNewFiles.map(f => f.hash).filter(Boolean));

        for (const file of files) {
            const ext = (file.name.split('.').pop() || '').toLowerCase();

            // 1. Strict MIME type and extension validation
            if (!file.type.startsWith('image/') || !allowedExts.includes(ext) || (file.type && !allowedMimes.includes(file.type.toLowerCase()))) {
                errs.push(`"${file.name}" is not a supported image file (JPG, PNG, WEBP, GIF allowed).`);
                continue;
            }

            // 2. Reject empty or corrupted files
            if (file.size <= 0) {
                errs.push(`"${file.name}" is empty or corrupted (0 bytes).`);
                continue;
            }

            // 3. File size limit (10MB)
            if (file.size > 10 * 1024 * 1024) {
                errs.push(`"${file.name}" exceeds the 10MB size limit (${(file.size / (1024 * 1024)).toFixed(1)}MB).`);
                continue;
            }

            // 4. SHA-256 hash deduplication via Web Crypto API
            let hash = null;
            try {
                const arrayBuffer = await file.arrayBuffer();
                const hashBuffer = await window.crypto.subtle.digest('SHA-256', arrayBuffer);
                const hashArray = Array.from(new Uint8Array(hashBuffer));
                hash = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
            } catch (hashErr) {
                console.warn('Could not compute file hash:', hashErr);
            }

            if (hash && existingHashes.has(hash)) {
                errs.push(`"${file.name}" is a duplicate of an image already selected.`);
                continue;
            }

            if (hash) {
                existingHashes.add(hash);
            }

            newValidEntries.push({
                id: `new_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
                file,
                hash,
                preview: URL.createObjectURL(file),
                name: file.name,
                size: file.size
            });
        }

        if (errs.length > 0) {
            setImageValidationMsg(errs.join(' '));
        }

        if (newValidEntries.length > 0) {
            setSelectedNewFiles(prev => [...prev, ...newValidEntries]);
            setForm(f => ({ ...f, imageRemoved: false }));
        }

        e.target.value = '';
    };

    const handleRemoveExistingImage = (img, index) => {
        if (img && img.id) {
            setDeletedImageIds(prev => [...prev, img.id]);
        }
        setExistingImages(prev => prev.filter((_, idx) => idx !== index));
        if (existingImages.length === 1 && selectedNewFiles.length === 0) {
            setForm(f => ({ ...f, imageRemoved: true, imageUrl: '' }));
        }
    };

    const handleRemoveNewFile = (index) => {
        setSelectedNewFiles(prev => {
            const target = prev[index];
            if (target?.preview && target.preview.startsWith('blob:')) {
                URL.revokeObjectURL(target.preview);
            }
            return prev.filter((_, idx) => idx !== index);
        });
    };

    const set = (k, v) => {
        dirtyFieldsRef.current.add(k);
        setForm(f => {
            const nextForm = { ...f, [k]: v };
            if (k === 'expiryDate' && isProductExpired(v)) {
                nextForm.status = false;
            }
            return nextForm;
        });

        // Real-time validation for brand, manufacturing date, and expiry date
        setErrors(prev => {
            const next = { ...prev };

            if (k === 'brand') {
                next.brand = validateBrandField(v);
            } else if (k === 'category') {
                next.category = '';
                const isGroceries = String(v || '').trim().toLowerCase() === 'groceries';
                if (isGroceries && !String(form.expiryDate || '').trim()) {
                    next.expiryDate = 'Expiry date is required for food/grocery products.';
                } else if (!isGroceries && next.expiryDate === 'Expiry date is required for food/grocery products.') {
                    next.expiryDate = '';
                }
            } else if (k === 'manufacturingDate') {
                const { mfgError, expError } = validateDates(v, form.expiryDate);
                next.manufacturingDate = mfgError;
                const isGroceries = String(form.category || '').trim().toLowerCase() === 'groceries';
                next.expiryDate = (isGroceries && !String(form.expiryDate || '').trim())
                    ? 'Expiry date is required for food/grocery products.'
                    : expError;
            } else if (k === 'expiryDate') {
                const isGroceries = String(form.category || '').trim().toLowerCase() === 'groceries';
                if (isGroceries && !String(v || '').trim()) {
                    next.expiryDate = 'Expiry date is required for food/grocery products.';
                } else {
                    const { mfgError, expError } = validateDates(form.manufacturingDate, v);
                    next.manufacturingDate = mfgError;
                    next.expiryDate = expError;
                }
            } else {
                next[k] = '';
            }

            return next;
        });
    };

    const validateForm = () => {
        const newErrors = {};

        if (!form.name.trim()) {
            newErrors.name = 'Product name is required';
        }
        const normalizedSKU = form.sku.trim().toUpperCase();

        const skuError = validateSKUFormat(normalizedSKU);

        if (skuError) {
            newErrors.sku = skuError;
        } else {
            const duplicateSKU = existingProducts.some(p => {
                const existingSKU = (p.sku || '').trim().toUpperCase();

                return (
                    existingSKU === normalizedSKU &&
                    String(p.id) !== String(effectiveProduct?.id)
                );
            });

            if (duplicateSKU) {
                newErrors.sku = 'SKU already exists. Please use a unique SKU.';
            }
        }

        if (!form.category && form.category_id == null) {
            newErrors.category = 'Category is required';
        }

        const brandErr = validateBrandField(form.brand);
        if (brandErr) {
            newErrors.brand = brandErr;
        }

        if (!form.unit) {
            newErrors.unit = 'Unit is required';
        }

        if (form.barcode && form.barcode.trim()) {
            const bcErr = validateEAN13(form.barcode);
            if (bcErr) {
                newErrors.barcode = bcErr;
            } else {
                const trimmedBc = form.barcode.trim();
                const dupProduct = existingProducts.find(p =>
                    p && String(p.id) !== String(effectiveProduct?.id) && String(p.barcode || '').trim() === trimmedBc
                );
                if (dupProduct) {
                    newErrors.barcode = `Barcode '${trimmedBc}' is already assigned to "${dupProduct.name || dupProduct.sku}".`;
                }
            }
        }

        if (!form.hsnCode || !String(form.hsnCode).trim()) {
            newErrors.hsnCode = 'HSN Code is required (4 to 8 numeric digits)';
        } else if (!/^\d{4,8}$/.test(String(form.hsnCode).trim())) {
            newErrors.hsnCode = 'HSN Code must be between 4 and 8 numeric digits';
        }

        const mrpRaw = form.mrp !== null && form.mrp !== undefined ? String(form.mrp).trim() : '';
        const spRaw = form.sellingPrice !== null && form.sellingPrice !== undefined ? String(form.sellingPrice).trim() : '';

        if (!mrpRaw) {
            newErrors.mrp = 'MRP is required';
        } else {
            const mrp = Number(mrpRaw);
            if (isNaN(mrp) || mrp <= 0) {
                newErrors.mrp = 'MRP must be a valid positive number greater than 0';
            }
        }

        if (!spRaw) {
            newErrors.sellingPrice = 'Selling price is required';
        } else {
            const sellingPrice = Number(spRaw);
            if (isNaN(sellingPrice) || sellingPrice <= 0) {
                newErrors.sellingPrice = 'Selling price must be a valid positive number greater than 0';
            } else if (sellingPrice > 999999.99) {
                newErrors.sellingPrice = 'Selling price cannot exceed ₹9,99,999.99';
            }
        }

        if (
            mrpRaw &&
            spRaw &&
            !newErrors.mrp &&
            !newErrors.sellingPrice
        ) {
            const mrp = Number(mrpRaw);
            const sellingPrice = Number(spRaw);
            if (mrp < sellingPrice) {
                newErrors.mrp = 'MRP must be greater than or equal to selling price';
            }
        }

        const gstStr = form.gst !== null && form.gst !== undefined ? String(form.gst).trim() : '';
        if (!gstStr) {
            newErrors.gst = 'GST rate is required';
        } else {
            const cleanGst = gstStr.replace('%', '').trim();
            const gstNum = Number(cleanGst);
            if (isNaN(gstNum) || gstNum < 0 || gstNum > 100) {
                newErrors.gst = 'GST rate must be a valid percentage between 0% and 100%';
            }
        }

        // Food / Grocery expiry validation
        if (
            String(form.category || '').trim().toLowerCase() === 'groceries' &&
            !String(form.expiryDate || '').trim()
        ) {
            newErrors.expiryDate = 'Expiry date is required for food/grocery products.';
        }

        // Manufacturing Date & Expiry Date validation
        const { mfgError, expError } = validateDates(form.manufacturingDate, form.expiryDate);
        if (mfgError) {
            newErrors.manufacturingDate = mfgError;
        }
        if (expError && !newErrors.expiryDate) {
            newErrors.expiryDate = expError;
        }

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const doSave = async () => {
        setSaving(true);
        try {
            const effectiveBarcode = form.barcode?.trim() || generateEAN13();
            const formForPayload = {
                ...form,
                barcode: effectiveBarcode,
            };
            const payload = isNew
                ? toCreatePayload(formForPayload, allCategoryRecords)
                : toUpdatePayload(formForPayload, allCategoryRecords, effectiveProduct);
            const enrichedForm = {
                ...formForPayload,
                selectedFiles: selectedNewFiles.map(x => x.file),
                deletedImageIds
            };
            await onSave(payload, effectiveProduct?.id, enrichedForm, effectiveProduct);
            handleClose();
        } catch (err) {
            console.error('Save product error:', err);
            const detail = err?.response?.data?.detail;
            let errMsg;
            if (typeof detail === 'string') {
                errMsg = detail;
            } else if (Array.isArray(detail)) {
                errMsg = detail.map(d => {
                    const loc = Array.isArray(d.loc) ? d.loc.slice(1).join(' -> ') : '';
                    return loc ? `${loc}: ${d.msg}` : d.msg;
                }).join('\n');
            } else if (detail && typeof detail === 'object') {
                errMsg = detail.message || JSON.stringify(detail);
            } else {
                errMsg = err?.message || 'Failed to save product. Please check your inputs.';
            }
            notificationService.error('Could not save product: ' + errMsg);
        } finally {
            setSaving(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!validateForm()) {
            return;
        }

        // If featured is being turned ON, show confirmation dialog first
        const existingFeatured = effectiveProduct ? Boolean(effectiveProduct.featured) : false;
        if (form.featured && !existingFeatured) {
            setFeaturedConfirm(true);
            return;
        }

        await doSave();
    };

    return (
        <>
            {featuredConfirm && (
                <div className="ec-modal-overlay" style={{ zIndex: 2000 }}>
                    <div className="ec-modal" style={{ maxWidth: 420, width: '90%', padding: 28 }} onClick={e => e.stopPropagation()}>
                        <div style={{ fontSize: 32, textAlign: 'center', marginBottom: 12 }}>⭐</div>
                        <h3 style={{ fontWeight: 700, fontSize: 16, color: '#111827', textAlign: 'center', margin: '0 0 8px' }}>
                            Mark as Featured Product?
                        </h3>
                        <p style={{ fontSize: 13, color: '#6b7280', textAlign: 'center', lineHeight: 1.6, margin: '0 0 24px' }}>
                            Do you want to mark this product as a featured product? It will be displayed in the Featured Products section and included in the Featured Products KPI count.
                        </p>
                        <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
                            <button
                                className="adm-btn-secondary"
                                style={{ padding: '9px 20px', borderRadius: 8, border: '1px solid #e5e7eb', background: '#fff', fontSize: 13, fontWeight: 500, cursor: 'pointer', color: '#374151' }}
                                onClick={() => { set('featured', false); setFeaturedConfirm(false); }}
                            >
                                Cancel
                            </button>
                            <button
                                className="adm-btn-primary"
                                style={{ padding: '9px 20px', borderRadius: 8, background: '#eab308', border: 'none', fontSize: 13, fontWeight: 600, cursor: 'pointer', color: '#fff', display: 'flex', alignItems: 'center', gap: 6 }}
                                onClick={() => { setFeaturedConfirm(false); doSave(); }}
                            >
                                ⭐ Mark as Featured
                            </button>
                        </div>
                    </div>
                </div>
            )}
            <div className="ec-modal-overlay" onClick={handleClose}>
                <style>{`
                    .pm-modal-shell {
                        max-width: 780px !important;
                        width: 92% !important;
                        padding: 0 !important;
                        display: flex !important;
                        flex-direction: column !important;
                        max-height: 90vh !important;
                        overflow: hidden !important;
                    }
                    .pm-modal-header {
                        flex-shrink: 0;
                        margin-bottom: 0 !important;
                        padding: 18px 24px 14px !important;
                        border-bottom: 1px solid #e5e7eb !important;
                        background: #ffffff;
                    }
                    .pm-modal-body {
                        flex: 1;
                        min-height: 0;
                        overflow-y: auto;
                        padding: 20px 24px 24px;
                    }
                    .pm-form-grid {
                        display: grid;
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                        gap: 16px 18px;
                        align-items: start;
                    }
                    .pm-form-col-full {
                        grid-column: 1 / -1;
                    }
                    .pm-field-wrap {
                        display: flex;
                        flex-direction: column;
                        min-width: 0;
                    }
                    .pm-field-label-row {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        min-height: 20px;
                        margin-bottom: 6px;
                        gap: 8px;
                    }
                    .pm-field-label {
                        font-size: 12px;
                        font-weight: 600;
                        color: #374151;
                        line-height: 1.3;
                    }
                    .pm-field-control {
                        width: 100%;
                        height: 40px;
                        padding: 0 12px;
                        border-radius: 8px;
                        border: 1px solid #e5e7eb;
                        font-size: 13px;
                        color: #111827;
                        background: #ffffff;
                        box-sizing: border-box;
                        outline: none;
                        transition: border-color 0.15s ease, box-shadow 0.15s ease;
                    }
                    .pm-field-control:focus {
                        border-color: #6366f1;
                        box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.12);
                    }
                    .pm-field-error {
                        color: #dc2626;
                        font-size: 11px;
                        margin-top: 4px;
                        line-height: 1.35;
                    }
                    @media (max-width: 640px) {
                        .pm-modal-shell {
                            width: 96% !important;
                        }
                        .pm-form-grid {
                            grid-template-columns: 1fr;
                            gap: 14px;
                        }
                        .pm-modal-header {
                            padding: 14px 16px 12px !important;
                        }
                        .pm-modal-body {
                            padding: 16px !important;
                        }
                    }
                `}</style>
                <div
                    className="ec-modal pm-modal-shell"
                    onClick={e => e.stopPropagation()}
                >
                    <div className="ec-modal-header pm-modal-header">
                        <div>
                            <h3 style={{ fontWeight: 700, fontSize: 16, color: '#111827', margin: 0 }}>
                                {isNew ? 'Add New Product' : `Edit: ${effectiveProduct?.name || ''}`}
                            </h3>
                            <p style={{ fontSize: 12, color: '#6b7280', marginTop: 3, marginBottom: 0 }}>
                                Fill in all required product details
                            </p>
                        </div>
                        <button type="button" className="ec-modal-close" onClick={handleClose} aria-label="Close modal">✕</button>
                    </div>

                    <form onSubmit={handleSubmit} autoComplete="off" className="pm-modal-body custom-scrollbar">
                        <div className="pm-form-grid">
                            {/* Row 1 Left: Product Name * */}
                            <div className="pm-field-wrap">
                                <div className="pm-field-label-row">
                                    <label htmlFor="product-name-input" className="pm-field-label">
                                        Product Name <span style={{ color: '#ef4444' }}>*</span>
                                    </label>
                                </div>
                                <input
                                    id="product-name-input"
                                    className="pm-field-control"
                                    name="product_name"
                                    autoComplete="off"
                                    value={form.name}
                                    onChange={e => set('name', e.target.value)}
                                    placeholder="e.g. Wireless Earbuds Pro"
                                    style={{ borderColor: errors.name ? '#dc2626' : '#e5e7eb' }}
                                />
                                {errors.name && (
                                    <div className="pm-field-error">{errors.name}</div>
                                )}
                            </div>

                            {/* Row 1 Right: SKU * */}
                            <div className="pm-field-wrap">
                                <div className="pm-field-label-row">
                                    <label htmlFor="product-sku-input" className="pm-field-label">
                                        SKU <span style={{ color: '#ef4444' }}>*</span>
                                    </label>
                                    {isNew && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const newSku = generateSuggestedSKU(existingProducts, form.sku);
                                                set('sku', newSku);
                                                setErrors(prev => ({ ...prev, sku: undefined }));
                                            }}
                                            style={{
                                                background: 'none',
                                                border: 'none',
                                                color: '#6366f1',
                                                fontSize: 11,
                                                fontWeight: 600,
                                                cursor: 'pointer',
                                                padding: 0,
                                                whiteSpace: 'nowrap'
                                            }}
                                        >
                                            Auto Generate
                                        </button>
                                    )}
                                </div>
                                <input
                                    id="product-sku-input"
                                    className="pm-field-control"
                                    name="product_sku"
                                    autoComplete="off"
                                    value={form.sku}
                                    onChange={e => {
                                        const upper = e.target.value.toUpperCase();
                                        set('sku', upper);
                                        if (errors.sku) {
                                            setErrors(prev => ({ ...prev, sku: undefined }));
                                        }
                                    }}
                                    placeholder="e.g. SURF EXCEL 001, NIKE123, ABC 250"
                                    style={{ borderColor: errors.sku ? '#dc2626' : '#e5e7eb' }}
                                />
                                {errors.sku && (
                                    <div className="pm-field-error">{errors.sku}</div>
                                )}
                            </div>

                            {/* Row 2 Left: Category Name * */}
                            <div className="pm-field-wrap">
                                <div className="pm-field-label-row">
                                    <label htmlFor="product-category-select" className="pm-field-label">
                                        Category Name <span style={{ color: '#ef4444' }}>*</span>
                                    </label>
                                    {form.category && (
                                        <span style={{
                                            fontSize: 11,
                                            fontWeight: 600,
                                            color: '#4f46e5',
                                            background: '#eef2ff',
                                            padding: '1px 8px',
                                            borderRadius: 12,
                                            border: '1px solid #c7d2fe',
                                            whiteSpace: 'nowrap',
                                            maxWidth: '55%',
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis'
                                        }}>
                                            Selected: {form.category}
                                        </span>
                                    )}
                                </div>
                                <select
                                    id="product-category-select"
                                    className="pm-field-control"
                                    value={form.category_id != null ? String(form.category_id) : (form.category && availableCategories.find(c => (c.name || '').trim().toLowerCase() === (form.category || '').trim().toLowerCase())?.id != null ? String(availableCategories.find(c => (c.name || '').trim().toLowerCase() === (form.category || '').trim().toLowerCase()).id) : '')}
                                    onChange={e => {
                                        const val = e.target.value;
                                        const selId = val ? Number(val) : null;
                                        const selCat = availableCategories.find(c => String(c.id) === String(val));
                                        const catName = selCat ? selCat.name : val;
                                        setSubcategories([]);
                                        setForm(f => ({ ...f, category: catName, category_id: selId, subcategory: '', subcategory_id: null }));
                                        set('category', catName);
                                    }}
                                    style={{
                                        border: errors.category ? '1px solid #dc2626' : (form.category ? '1.5px solid #6366f1' : '1px solid #e5e7eb'),
                                        background: form.category ? '#f8faff' : '#ffffff',
                                        fontWeight: form.category ? 600 : 400
                                    }}
                                >
                                    <option value="">Select Category</option>
                                    {availableCategories.map(c => (
                                        <option key={c.id} value={c.id}>{c.name}</option>
                                    ))}
                                </select>
                                {errors.category && (
                                    <div className="pm-field-error">{errors.category}</div>
                                )}
                            </div>

                            {/* Row 2 Right: Brand * */}
                            <div className="pm-field-wrap">
                                <div className="pm-field-label-row">
                                    <label htmlFor="product-brand-input" className="pm-field-label">
                                        Brand <span style={{ color: '#ef4444' }}>*</span>
                                    </label>
                                </div>
                                <input
                                    id="product-brand-input"
                                    name="brand"
                                    autoComplete="off"
                                    className="pm-field-control"
                                    value={form.brand}
                                    onChange={e => set('brand', e.target.value)}
                                    onBlur={() => {
                                        setErrors(prev => ({
                                            ...prev,
                                            brand: validateBrandField(form.brand)
                                        }));
                                    }}
                                    placeholder="e.g. Nike, Nike123, ABC 123"
                                    style={{ borderColor: errors.brand ? '#dc2626' : '#e5e7eb' }}
                                />
                                {errors.brand && (
                                    <div className="pm-field-error">{errors.brand}</div>
                                )}
                            </div>

                            {/* Row 3 Left: Subcategory */}
                            <div className="pm-field-wrap">
                                <div className="pm-field-label-row">
                                    <label htmlFor="product-subcategory-select" className="pm-field-label">
                                        Subcategory <span style={{ color: '#9ca3af', fontWeight: 400 }}>(Optional)</span>
                                    </label>
                                    {form.subcategory && (
                                        <span style={{
                                            fontSize: 11,
                                            color: '#4f46e5',
                                            fontWeight: 600,
                                            whiteSpace: 'nowrap',
                                            maxWidth: '50%',
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis'
                                        }}>
                                            Selected: {form.subcategory}
                                        </span>
                                    )}
                                </div>
                                <select
                                    id="product-subcategory-select"
                                    className="pm-field-control"
                                    value={form.subcategory_id != null ? String(form.subcategory_id) : (form.subcategory || '')}
                                    disabled={!form.category_id || loadingSubcategories || subcategories.length === 0}
                                    onChange={e => {
                                        const val = e.target.value;
                                        const selSubId = val ? Number(val) : null;
                                        const selSub = subcategories.find(s => String(s.id) === String(val));
                                        const subName = selSub ? selSub.name : '';
                                        setForm(f => ({ ...f, subcategory: subName, subcategory_id: selSubId }));
                                    }}
                                    style={{
                                        border: form.subcategory ? '1.5px solid #6366f1' : '1px solid #e5e7eb',
                                        background: (!form.category_id || loadingSubcategories || subcategories.length === 0)
                                            ? '#f9fafb'
                                            : (form.subcategory ? '#f8faff' : '#ffffff'),
                                        fontWeight: form.subcategory ? 600 : 400,
                                        color: (!form.category_id || loadingSubcategories || subcategories.length === 0) ? '#6b7280' : '#111827',
                                        cursor: (!form.category_id || loadingSubcategories || subcategories.length === 0) ? 'not-allowed' : 'pointer'
                                    }}
                                >
                                    {!form.category_id ? (
                                        <option value="">Select Category First</option>
                                    ) : loadingSubcategories ? (
                                        <option value="">Loading subcategories...</option>
                                    ) : subcategories.length === 0 ? (
                                        <option value="">No Subcategories Available</option>
                                    ) : (
                                        <>
                                            <option value="">-- Select Subcategory (Optional) --</option>
                                            {subcategories.map(sub => (
                                                <option key={sub.id} value={sub.id}>{sub.name}</option>
                                            ))}
                                        </>
                                    )}
                                </select>
                            </div>

                            {/* Row 3 Right: Unit * */}
                            <div className="pm-field-wrap">
                                <div className="pm-field-label-row">
                                    <label htmlFor="product-unit-select" className="pm-field-label">
                                        Unit <span style={{ color: '#ef4444' }}>*</span>
                                    </label>
                                </div>
                                <select
                                    id="product-unit-select"
                                    className="pm-field-control"
                                    value={form.unit}
                                    onChange={e => {
                                        set('unit', e.target.value);
                                        if (errors.unit) setErrors(prev => ({ ...prev, unit: undefined }));
                                    }}
                                    style={{ borderColor: errors.unit ? '#dc2626' : '#e5e7eb' }}
                                >
                                    <option value="">Select Unit</option>
                                    {UNITS.map(u => (
                                        <option key={u} value={u}>{u}</option>
                                    ))}
                                </select>
                                {errors.unit && (
                                    <div className="pm-field-error">{errors.unit}</div>
                                )}
                            </div>

                            {/* Row 4 Left: Barcode Number * */}
                            <div className="pm-field-wrap">
                                <div className="pm-field-label-row">
                                    <label htmlFor="product-barcode-input" className="pm-field-label">
                                        Barcode Number <span style={{ color: '#ef4444' }}>*</span>
                                    </label>
                                    <button
                                        type="button"
                                        disabled={generatingBarcode}
                                        onClick={async () => {
                                            if (generatingBarcode) return;
                                            if (effectiveProduct?.id) {
                                                setGeneratingBarcode(true);
                                                try {
                                                    const res = await productService.generateBarcode(effectiveProduct.id, true);
                                                    const candidateBarcode = (
                                                        res?.data?.barcode ||
                                                        res?.data?.data?.barcode ||
                                                        res?.data?.product?.barcode ||
                                                        res?.barcode ||
                                                        (typeof res?.data === 'string' ? res.data : null)
                                                    );
                                                    if (candidateBarcode) {
                                                        set('barcode', candidateBarcode);
                                                        setErrors(prev => ({ ...prev, barcode: undefined }));
                                                    }
                                                } catch (err) {
                                                    const msg = err?.response?.data?.message || err?.response?.data?.detail || err?.message || 'Failed to generate barcode';
                                                    notificationService.error(`Failed to generate barcode: ${msg}`);
                                                } finally {
                                                    setGeneratingBarcode(false);
                                                }
                                            } else {
                                                const existingBarcodes = new Set(
                                                    (existingProducts || []).map(p => String(p.barcode || '').trim()).filter(Boolean)
                                                );
                                                let nextBarcode = generateEAN13();
                                                let attempts = 0;
                                                while (existingBarcodes.has(nextBarcode) && attempts < 20) {
                                                    nextBarcode = generateEAN13();
                                                    attempts++;
                                                }
                                                set('barcode', nextBarcode);
                                                setErrors(prev => ({ ...prev, barcode: undefined }));
                                            }
                                        }}
                                        style={{
                                            background: 'none',
                                            border: 'none',
                                            color: '#6366f1',
                                            fontSize: 11,
                                            fontWeight: 600,
                                            cursor: generatingBarcode ? 'wait' : 'pointer',
                                            padding: 0,
                                            opacity: generatingBarcode ? 0.7 : 1,
                                            whiteSpace: 'nowrap'
                                        }}
                                    >
                                        {generatingBarcode ? 'Generating...' : 'Auto Generate'}
                                    </button>
                                </div>
                                <input
                                    id="product-barcode-input"
                                    className="pm-field-control"
                                    name="product_barcode"
                                    autoComplete="off"
                                    value={form.barcode}
                                    onChange={e => set('barcode', e.target.value)}
                                    placeholder="EAN/UPC Barcode"
                                    inputMode="numeric"
                                    maxLength={13}
                                    style={{ borderColor: errors.barcode ? '#dc2626' : '#e5e7eb' }}
                                />
                                {errors.barcode && (
                                    <div className="pm-field-error">{errors.barcode}</div>
                                )}
                            </div>

                            {/* Row 4 Right: HSN Code * */}
                            <div className="pm-field-wrap">
                                <div className="pm-field-label-row">
                                    <label htmlFor="product-hsn-input" className="pm-field-label">
                                        HSN Code <span style={{ color: '#ef4444' }}>*</span>
                                    </label>
                                </div>
                                <input
                                    id="product-hsn-input"
                                    className="pm-field-control"
                                    name="product_hsn"
                                    autoComplete="off"
                                    value={form.hsnCode}
                                    onChange={e => set('hsnCode', e.target.value)}
                                    placeholder="HSN/SAC Code"
                                    inputMode="numeric"
                                    maxLength={8}
                                    style={{ borderColor: errors.hsnCode ? '#dc2626' : '#e5e7eb' }}
                                />
                                {errors.hsnCode && (
                                    <div className="pm-field-error">{errors.hsnCode}</div>
                                )}
                            </div>

                            {/* Row 5 Left: MRP (GST Inclusive) * */}
                            <div className="pm-field-wrap">
                                <div className="pm-field-label-row">
                                    <label htmlFor="product-mrp-input" className="pm-field-label">
                                        MRP (₹) <span style={{ color: '#ef4444' }}>*</span>{' '}
                                        <span style={{ fontSize: 11, fontWeight: 500, color: '#6b7280' }}>(GST Inclusive)</span>
                                    </label>
                                </div>
                                <input
                                    id="product-mrp-input"
                                    className="pm-field-control"
                                    type="number"
                                    name="product_mrp"
                                    autoComplete="off"
                                    min="0"
                                    step="any"
                                    value={form.mrp}
                                    onChange={e => {
                                        set('mrp', e.target.value);
                                        if (errors.mrp) setErrors(prev => ({ ...prev, mrp: undefined }));
                                    }}
                                    placeholder="0.00"
                                    style={{ borderColor: errors.mrp ? '#dc2626' : '#e5e7eb' }}
                                />
                                {errors.mrp && (
                                    <div className="pm-field-error">{errors.mrp}</div>
                                )}
                            </div>

                            {/* Row 5 Right: Selling Price (GST Exclusive) * */}
                            <div className="pm-field-wrap">
                                <div className="pm-field-label-row">
                                    <label htmlFor="product-selling-price-input" className="pm-field-label">
                                        Selling Price (₹) <span style={{ color: '#ef4444' }}>*</span>{' '}
                                        <span style={{ fontSize: 11, fontWeight: 500, color: '#6b7280' }}>(GST Exclusive)</span>
                                    </label>
                                </div>
                                <input
                                    id="product-selling-price-input"
                                    className="pm-field-control"
                                    name="product_selling_price"
                                    autoComplete="off"
                                    type="number"
                                    step="any"
                                    value={form.sellingPrice}
                                    onChange={e => {
                                        set('sellingPrice', e.target.value);
                                        if (errors.sellingPrice) setErrors(prev => ({ ...prev, sellingPrice: undefined }));
                                    }}
                                    placeholder="0.00"
                                    style={{ borderColor: errors.sellingPrice ? '#dc2626' : '#e5e7eb' }}
                                />
                                {errors.sellingPrice && (
                                    <div className="pm-field-error">{errors.sellingPrice}</div>
                                )}
                            </div>

                            {/* Row 6 Left: GST Rate * */}
                            <div className="pm-field-wrap">
                                <div className="pm-field-label-row">
                                    <label htmlFor="product-gst-select" className="pm-field-label">
                                        GST Rate <span style={{ color: '#ef4444' }}>*</span>
                                    </label>
                                </div>
                                <select
                                    id="product-gst-select"
                                    className="pm-field-control"
                                    value={form.gst}
                                    onChange={e => set('gst', e.target.value)}
                                    style={{ borderColor: errors.gst ? '#dc2626' : '#e5e7eb' }}
                                >
                                    <option value="">Select GST Rate</option>
                                    {GST_RATES.map(g => (
                                        <option key={g} value={g}>{g}</option>
                                    ))}
                                </select>
                                {errors.gst && (
                                    <div className="pm-field-error">{errors.gst}</div>
                                )}
                            </div>

                            {/* Row 6 Right: Manufacturing Date */}
                            <div className="pm-field-wrap">
                                <div className="pm-field-label-row">
                                    <label htmlFor="product-mfg-date-input" className="pm-field-label">
                                        Manufacturing Date
                                    </label>
                                </div>
                                <input
                                    id="product-mfg-date-input"
                                    className="pm-field-control"
                                    type="date"
                                    value={form.manufacturingDate}
                                    onChange={e => set('manufacturingDate', e.target.value)}
                                    style={{ borderColor: errors.manufacturingDate ? '#dc2626' : '#e5e7eb' }}
                                />
                                {errors.manufacturingDate && (
                                    <div className="pm-field-error">{errors.manufacturingDate}</div>
                                )}
                            </div>

                            {/* Row 7 Left: Expiry Date */}
                            <div className="pm-field-wrap">
                                <div className="pm-field-label-row">
                                    <label htmlFor="product-expiry-date-input" className="pm-field-label">
                                        Expiry Date
                                        {form.category === 'Groceries' && (
                                            <span style={{ color: '#ef4444' }}> *</span>
                                        )}
                                    </label>
                                </div>
                                <input
                                    id="product-expiry-date-input"
                                    className="pm-field-control"
                                    type="date"
                                    value={form.expiryDate}
                                    onChange={e => set('expiryDate', e.target.value)}
                                    style={{ borderColor: errors.expiryDate ? '#dc2626' : '#e5e7eb' }}
                                />
                                {form.category === 'Groceries' && (
                                    <div style={{ fontSize: 11, color: '#6b7280', marginTop: 4 }}>
                                        Expiry date is mandatory for food/grocery products.
                                    </div>
                                )}
                                {errors.expiryDate && (
                                    <div className="pm-field-error">{errors.expiryDate}</div>
                                )}
                            </div>

                            {/* Row 7 Right: Product Images */}
                            <div className="pm-field-wrap">
                                <div className="pm-field-label-row">
                                    <label htmlFor="product-image-url-input" className="pm-field-label">
                                        Product Images
                                    </label>
                                    {(existingImages.length > 0 || selectedNewFiles.length > 0) && (
                                        <span style={{ fontSize: 11, color: '#6366f1', fontWeight: 600, whiteSpace: 'nowrap' }}>
                                            {existingImages.length + selectedNewFiles.length} image{existingImages.length + selectedNewFiles.length === 1 ? '' : 's'}
                                        </span>
                                    )}
                                </div>
                                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                    <input
                                        id="product-image-url-input"
                                        className="pm-field-control"
                                        name="product_image_url"
                                        autoComplete="off"
                                        value={form.imageUrl || ''}
                                        onChange={e => {
                                            const val = e.target.value;
                                            setForm(f => ({
                                                ...f,
                                                imageUrl: val,
                                                imagePreview: val,
                                                imageRemoved: false
                                            }));
                                        }}
                                        placeholder="Paste image URL (https://...)"
                                        style={{ flex: 1, minWidth: 0 }}
                                    />
                                    <label
                                        style={{
                                            height: 40,
                                            padding: '0 12px',
                                            background: '#f9fafb',
                                            border: '1px solid #d1d5db',
                                            borderRadius: 8,
                                            cursor: 'pointer',
                                            fontSize: 12,
                                            fontWeight: 600,
                                            color: '#374151',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 6,
                                            whiteSpace: 'nowrap',
                                            userSelect: 'none',
                                            boxSizing: 'border-box',
                                            flexShrink: 0
                                        }}
                                        title="Upload multiple images from computer (JPG/PNG/WEBP up to 10MB)"
                                    >
                                        📁 Choose Images
                                        <input
                                            type="file"
                                            multiple
                                            accept="image/*"
                                            style={{ display: 'none' }}
                                            onChange={handleFileSelect}
                                        />
                                    </label>
                                </div>
                                {imageValidationMsg && (
                                    <div className="pm-field-error" style={{ fontWeight: 500 }}>
                                        ⚠️ {imageValidationMsg}
                                    </div>
                                )}
                            </div>

                            {/* Full-Width Image Gallery Thumbnails Grid (Existing + Newly Selected) */}
                            {(existingImages.length > 0 || selectedNewFiles.length > 0 || Boolean(form.imageUrl && getValidRemoteImageUrl(form.imageUrl))) && (
                                <div className="pm-form-col-full" style={{
                                    padding: 10,
                                    background: '#f9fafb',
                                    borderRadius: 8,
                                    border: '1px solid #e5e7eb',
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    gap: 10
                                }}>
                                    {existingImages.map((img, idx) => (
                                        <div
                                            key={img.id || `exist_${idx}`}
                                            style={{
                                                position: 'relative',
                                                width: 64,
                                                height: 64,
                                                borderRadius: 6,
                                                overflow: 'hidden',
                                                border: '1px solid #d1d5db',
                                                background: '#ffffff'
                                            }}
                                        >
                                            <img
                                                src={normalizeImageUrl(img.image_url || img.imageUrl || img.url) || (img.image_url || img.imageUrl || img.url)}
                                                alt={`Product image ${idx + 1}`}
                                                onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                            />
                                            <span style={{
                                                position: 'absolute',
                                                bottom: 2,
                                                left: 2,
                                                fontSize: 9,
                                                padding: '1px 3px',
                                                borderRadius: 3,
                                                background: idx === 0 ? '#4f46e5' : 'rgba(0,0,0,0.6)',
                                                color: '#ffffff',
                                                fontWeight: 700
                                            }}>
                                                {idx === 0 ? 'Primary' : 'Saved'}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveExistingImage(img, idx)}
                                                title="Remove image"
                                                style={{
                                                    position: 'absolute',
                                                    top: 2,
                                                    right: 2,
                                                    width: 18,
                                                    height: 18,
                                                    borderRadius: '50%',
                                                    background: '#ef4444',
                                                    color: '#ffffff',
                                                    border: 'none',
                                                    display: 'grid',
                                                    placeItems: 'center',
                                                    cursor: 'pointer',
                                                    fontSize: 10,
                                                    fontWeight: 700,
                                                    lineHeight: 1
                                                }}
                                            >
                                                ✕
                                            </button>
                                        </div>
                                    ))}

                                    {selectedNewFiles.map((item, idx) => (
                                        <div
                                            key={item.id}
                                            style={{
                                                position: 'relative',
                                                width: 64,
                                                height: 64,
                                                borderRadius: 6,
                                                overflow: 'hidden',
                                                border: '1px solid #a7f3d0',
                                                background: '#ffffff'
                                            }}
                                        >
                                            <img
                                                src={item.preview}
                                                alt={item.name}
                                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                            />
                                            <span style={{
                                                position: 'absolute',
                                                bottom: 2,
                                                left: 2,
                                                fontSize: 9,
                                                padding: '1px 3px',
                                                borderRadius: 3,
                                                background: '#059669',
                                                color: '#ffffff',
                                                fontWeight: 700
                                            }}>
                                                New
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveNewFile(idx)}
                                                title="Remove image"
                                                style={{
                                                    position: 'absolute',
                                                    top: 2,
                                                    right: 2,
                                                    width: 18,
                                                    height: 18,
                                                    borderRadius: '50%',
                                                    background: '#ef4444',
                                                    color: '#ffffff',
                                                    border: 'none',
                                                    display: 'grid',
                                                    placeItems: 'center',
                                                    cursor: 'pointer',
                                                    fontSize: 10,
                                                    fontWeight: 700,
                                                    lineHeight: 1
                                                }}
                                            >
                                                ✕
                                            </button>
                                        </div>
                                    ))}

                                    {existingImages.length === 0 && selectedNewFiles.length === 0 && Boolean(form.imageUrl && getValidRemoteImageUrl(form.imageUrl)) && (
                                        <div style={{
                                            position: 'relative',
                                            width: 64,
                                            height: 64,
                                            borderRadius: 6,
                                            overflow: 'hidden',
                                            border: '1px solid #d1d5db',
                                            background: '#ffffff'
                                        }}>
                                            <img
                                                src={normalizeImageUrl(form.imageUrl) || form.imageUrl}
                                                alt="URL Preview"
                                                onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setForm(f => ({ ...f, imageUrl: '', imagePreview: '', imageRemoved: true }))}
                                                title="Remove image"
                                                style={{
                                                    position: 'absolute',
                                                    top: 2,
                                                    right: 2,
                                                    width: 18,
                                                    height: 18,
                                                    borderRadius: '50%',
                                                    background: '#ef4444',
                                                    color: '#ffffff',
                                                    border: 'none',
                                                    display: 'grid',
                                                    placeItems: 'center',
                                                    cursor: 'pointer',
                                                    fontSize: 10,
                                                    fontWeight: 700,
                                                    lineHeight: 1
                                                }}
                                            >
                                                ✕
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Full-Width Description */}
                            <div className="pm-form-col-full pm-field-wrap">
                                <div className="pm-field-label-row" style={{ justifyContent: 'flex-start' }}>
                                    <label htmlFor="product-description-input" className="pm-field-label">
                                        Description
                                    </label>
                                    <span style={{ fontSize: 11, fontWeight: 600, color: '#2563eb' }}>
                                        {(form.description || '').length}/200
                                    </span>
                                </div>
                                <textarea
                                    id="product-description-input"
                                    name="product_description"
                                    autoComplete="off"
                                    maxLength={200}
                                    value={form.description}
                                    onChange={e => set('description', e.target.value.slice(0, 200))}
                                    rows={3}
                                    style={{
                                        width: '100%',
                                        padding: '9px 12px',
                                        borderRadius: 8,
                                        border: '1px solid #e5e7eb',
                                        boxSizing: 'border-box',
                                        fontSize: 13,
                                        fontFamily: 'inherit',
                                        color: '#111827',
                                        resize: 'vertical',
                                        outline: 'none'
                                    }}
                                />
                            </div>

                            {/* Full-Width Active + Featured */}
                            <div className="pm-form-col-full" style={{ display: 'flex', gap: 24, alignItems: 'center', paddingTop: 2 }}>
                                {(() => {
                                    const isExpired = isProductExpired(form.expiryDate);
                                    return (
                                        <label style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 8,
                                            fontSize: 13,
                                            color: isExpired ? '#9ca3af' : '#374151',
                                            cursor: isExpired ? 'not-allowed' : 'pointer'
                                        }}
                                            title={isExpired ? "Expired products cannot be set to Active" : ""}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={isExpired ? false : Boolean(form.status)}
                                                disabled={isExpired}
                                                onChange={e => set('status', e.target.checked)}
                                            />
                                            <span>Active</span>
                                            {isExpired && (
                                                <span style={{ color: '#ef4444', fontSize: 11, fontWeight: 600 }}>
                                                    (Expired — Inactive)
                                                </span>
                                            )}
                                        </label>
                                    );
                                })()}

                                <label style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 8,
                                    fontSize: 13,
                                    color: '#374151',
                                    cursor: 'pointer'
                                }}>
                                    <input
                                        type="checkbox"
                                        checked={form.featured}
                                        onChange={e => set('featured', e.target.checked)}
                                    />
                                    Featured
                                </label>
                            </div>

                            {/* Footer */}
                            <div className="pm-form-col-full" style={{
                                display: 'flex',
                                justifyContent: 'flex-end',
                                gap: 10,
                                marginTop: 6,
                                paddingTop: 14,
                                borderTop: '1px solid #f3f4f6'
                            }}>
                                <button
                                    type="button"
                                    className="adm-btn-secondary"
                                    onClick={handleClose}
                                    style={{ padding: '8px 18px' }}
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    className="adm-btn-primary"
                                    disabled={saving}
                                    onClick={handleSubmit}
                                    style={{ padding: '8px 18px' }}
                                >
                                    {saving ? 'Saving…' : (isNew ? 'Create Product' : 'Update Product')}
                                </button>
                            </div>
                        </div>
                    </form>
                </div>
            </div>
        </>
    );
};

export const ProductDetailsModal = ({ product, onClose, onEdit, categories = [] }) => {
    const [downloadingBarcode, setDownloadingBarcode] = useState(false);
    const [printingBarcode, setPrintingBarcode] = useState(false);
    if (!product) return null;

    const handleDownloadModalBarcode = async () => {
        if (!product || !product.id || !product.barcode) return;
        setDownloadingBarcode(true);
        try {
            const res = await productService.getBarcodeImage(product.id, 'download');
            const blob = res.data;
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `barcode-${product.barcode}.png`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            notificationService.success(`Barcode for "${product.name}" downloaded successfully.`);
        } catch (err) {
            console.warn('Barcode download failed', err);
            notificationService.error('Failed to download barcode image.');
        } finally {
            setDownloadingBarcode(false);
        }
    };

    const handlePrintModalBarcode = () => {
        if (!product?.id || !product?.barcode || printingBarcode) {
            if (!product?.barcode) notificationService.error('Generate a barcode before printing this product label.');
            return;
        }
        setPrintingBarcode(true);
        try {
            generateBarcodeLabelsPDF({
                product: {
                    id: product.id,
                    name: product.name || 'Product',
                    sku: product.sku || '',
                    barcode: String(product.barcode),
                    mrp: product.mrp ?? product.selling_price ?? product.price ?? 0,
                    sellingPrice: product.selling_price ?? product.price ?? product.mrp ?? 0,
                },
                barcodeStandard: 'EAN-13',
                labelSize: '50mm x 25mm',
                copies: 1,
                action: 'print',
            });
            notificationService.success(`Print dialog opened for "${product.name || 'product'}" barcode.`);
        } catch (err) {
            notificationService.error(err?.message || 'Failed to prepare the product barcode for printing.');
        } finally {
            setPrintingBarcode(false);
        }
    };

    const variants = (typeof product?.variants === 'object' && product?.variants !== null && !Array.isArray(product?.variants)) ? product.variants : {};
    let barcodePreview = null;
    if (product.barcode) {
        try {
            barcodePreview = generateBarcodeDataUrl(String(product.barcode), 'EAN-13');
        } catch {
            barcodePreview = null;
        }
    }
    const localMeta = getLocalProductMeta(product.id, product.sku);

    const categoryName = product.category_name ||
        (typeof product.category === 'object' ? product.category?.name : product.category) ||
        categories.find(c => String(c.id) === String(product.category_id))?.name ||
        '—';

    const brandName = product.brand || product.brand_name || variants.brand || localMeta.brand || '—';
    const mrpVal = product.mrp ?? product.cost_price ?? product.mrp_price ?? '—';
    const sellingPriceVal = product.sellingPrice ?? product.price ?? product.selling_price ?? '—';
    const gstRateVal = product.gst_rate != null ? `${product.gst_rate}%` : (product.gst || '—');
    const hsnVal = product.hsn_code ?? product.hsnCode ?? '—';
    const unitVal = product.unit || 'Pcs';
    const mfgDateVal = formatLocalDate(product.manufacturing_date ?? product.manufacturingDate ?? variants.manufacturing_date ?? localMeta.manufacturingDate ?? null);
    const expDateVal = formatLocalDate(product.expiry_date ?? product.expiryDate ?? product.expiration_date ?? product.expirationDate ?? variants.expiry_date ?? localMeta.expiryDate ?? null);
    const descVal = product.description || 'No description provided.';
    const isExpired = isProductExpired(product);
    const isExpiring = isExpiringToday(product);
    const isActive = isExpired ? false : Boolean(product.is_active ?? product.status ?? true);
    const isFeatured = Boolean(
        product.featured === true || product.featured === 1 || product.featured === 'true' ||
        variants.featured === true || variants.featured === 1 || variants.featured === 'true' ||
        localMeta.featured === true
    );

    const imgUrl = getValidRemoteImageUrl(
        product?.imageUrl || product?.image_url ||
        (Array.isArray(product?.images) && product.images[0]?.image_url) ||
        variants.image_url || localMeta.imageUrl
    );

    return (
        <div className="ec-modal-overlay" onClick={onClose} style={{ zIndex: 1200 }}>
            <div
                className="ec-modal"
                style={{ maxWidth: 680, width: '92%', maxHeight: '90vh', overflowY: 'auto', padding: 0 }}
                onClick={e => e.stopPropagation()}
            >
                {/* Header */}
                <div style={{
                    padding: '18px 24px',
                    borderBottom: '1px solid #e5e7eb',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    background: '#f9fafb'
                }}>
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <h3 style={{ fontSize: 17, fontWeight: 700, color: '#111827', margin: 0 }}>
                                {product.name || 'Product Details'}
                            </h3>
                            {isExpired ? (
                                <span style={{
                                    fontSize: 10, background: '#fef2f2', color: '#dc2626',
                                    border: '1px solid #fecaca', padding: '2px 8px', borderRadius: 12, fontWeight: 700
                                }}>
                                    EXPIRED
                                </span>
                            ) : isExpiring ? (
                                <span style={{
                                    fontSize: 10, background: '#fffbeb', color: '#d97706',
                                    border: '1px solid #fde68a', padding: '2px 8px', borderRadius: 12, fontWeight: 700
                                }}>
                                    ⏳ EXPIRING TODAY
                                </span>
                            ) : isActive ? (
                                <span style={{
                                    fontSize: 10, background: '#ecfdf5', color: '#059669',
                                    border: '1px solid #a7f3d0', padding: '2px 8px', borderRadius: 12, fontWeight: 700
                                }}>
                                    ACTIVE
                                </span>
                            ) : (
                                <span style={{
                                    fontSize: 10, background: '#f3f4f6', color: '#6b7280',
                                    border: '1px solid #e5e7eb', padding: '2px 8px', borderRadius: 12, fontWeight: 700
                                }}>
                                    INACTIVE
                                </span>
                            )}
                            {isFeatured && (
                                <span style={{
                                    fontSize: 10, background: '#fef3c7', color: '#b45309',
                                    border: '1px solid #fde68a', padding: '2px 8px', borderRadius: 12, fontWeight: 700
                                }}>
                                    ⭐ FEATURED
                                </span>
                            )}
                        </div>
                        <p style={{ fontSize: 12, color: '#6b7280', margin: '4px 0 0 0' }}>
                            Product ID #{product.id}
                        </p>
                    </div>
                    <button className="ec-modal-close" onClick={onClose}>✕</button>
                </div>

                {/* Body Content */}
                <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 20 }}>
                    {/* Top Row: Image & Key Identifiers */}
                    <div style={{ display: 'flex', gap: 20, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                        <div style={{
                            width: 110,
                            height: 110,
                            borderRadius: 10,
                            overflow: 'hidden',
                            border: '1px solid #e5e7eb',
                            background: '#f9fafb',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0
                        }}>
                            {imgUrl ? (
                                <img
                                    src={imgUrl}
                                    alt={product.name || 'Product'}
                                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                />
                            ) : (
                                <BsImage size={36} color="#9ca3af" />
                            )}
                        </div>

                        <div style={{ flex: 1, minWidth: 220, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12 }}>
                            <div>
                                <span style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.04em' }}>SKU Code</span>
                                <div style={{ fontSize: 13, fontWeight: 600, color: '#111827', marginTop: 2 }}>{product.sku || '—'}</div>
                            </div>
                            <div>
                                <span style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Barcode Number</span>
                                <div style={{ fontSize: 13, fontWeight: 600, color: '#111827', marginTop: 2 }}>{product.barcode || '—'}</div>
                                {barcodePreview && (
                                    <img
                                        src={barcodePreview}
                                        alt={`Barcode preview for ${product.name || 'product'}`}
                                        style={{ display: 'block', width: 180, maxWidth: '100%', height: 48, objectFit: 'contain', objectPosition: 'left center', marginTop: 8, background: '#fff' }}
                                    />
                                )}
                            </div>
                            <div>
                                <span style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Category</span>
                                <div style={{ fontSize: 13, fontWeight: 600, color: '#4f46e5', marginTop: 2 }}>{categoryName}</div>
                            </div>
                            <div>
                                <span style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Brand</span>
                                <div style={{ fontSize: 13, fontWeight: 600, color: '#111827', marginTop: 2 }}>{brandName}</div>
                            </div>
                            <div>
                                <span style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Unit of Measure</span>
                                <div style={{ fontSize: 13, fontWeight: 600, color: '#111827', marginTop: 2 }}>{unitVal}</div>
                            </div>
                            <div>
                                <span style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.04em' }}>HSN / SAC Code</span>
                                <div style={{ fontSize: 13, fontWeight: 600, color: '#111827', marginTop: 2 }}>{hsnVal}</div>
                            </div>
                        </div>
                    </div>

                    {/* Section: Pricing & Tax Breakdown */}
                    <div style={{ background: '#f8fafc', padding: 16, borderRadius: 10, border: '1px solid #e2e8f0' }}>
                        <h4 style={{ fontSize: 12, fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em', margin: '0 0 12px 0' }}>
                            Pricing & Taxation Details
                        </h4>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
                            <div style={{ background: '#fff', padding: 12, borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>MRP (₹)</span>
                                <div style={{ fontSize: 16, fontWeight: 700, color: '#0f172a', marginTop: 2 }}>
                                    {mrpVal !== '—' && !isNaN(Number(mrpVal)) ? `₹${Number(mrpVal).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : (mrpVal || '—')}
                                </div>
                                <span style={{ fontSize: 10, color: '#059669', fontWeight: 600 }}>Inclusive of all taxes (GST)</span>
                            </div>

                            <div style={{ background: '#fff', padding: 12, borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Selling Price (₹)</span>
                                <div style={{ fontSize: 16, fontWeight: 700, color: '#4f46e5', marginTop: 2 }}>
                                    {sellingPriceVal !== '—' && !isNaN(Number(sellingPriceVal)) ? `₹${Number(sellingPriceVal).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : (sellingPriceVal || '—')}
                                </div>
                                <span style={{ fontSize: 10, color: '#64748b', fontWeight: 500 }}>Exclusive of GST (tax added at billing)</span>
                            </div>

                            <div style={{ background: '#fff', padding: 12, borderRadius: 8, border: '1px solid #e2e8f0' }}>
                                <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>GST Rate</span>
                                <div style={{ fontSize: 16, fontWeight: 700, color: '#0f172a', marginTop: 2 }}>
                                    {gstRateVal}
                                </div>
                                <span style={{ fontSize: 10, color: '#64748b', fontWeight: 500 }}>Standard statutory rate</span>
                            </div>
                        </div>
                    </div>

                    {/* Section: Dates & Expiry */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                        <div style={{ background: '#fff', padding: 12, borderRadius: 8, border: '1px solid #e5e7eb' }}>
                            <span style={{ fontSize: 11, color: '#6b7280', fontWeight: 600, textTransform: 'uppercase' }}>Manufacturing Date</span>
                            <div style={{ fontSize: 13, fontWeight: 600, color: '#111827', marginTop: 4 }}>
                                {mfgDateVal}
                            </div>
                        </div>
                        <div style={{ background: isExpired ? '#fef2f2' : (isExpiring ? '#fffbeb' : '#fff'), padding: 12, borderRadius: 8, border: isExpired ? '1px solid #fecaca' : (isExpiring ? '1px solid #fde68a' : '1px solid #e5e7eb') }}>
                            <span style={{ fontSize: 11, color: isExpired ? '#dc2626' : (isExpiring ? '#d97706' : '#6b7280'), fontWeight: 600, textTransform: 'uppercase' }}>
                                Expiry Date {isExpired ? '(Expired)' : (isExpiring ? '(Expiring Today)' : '')}
                            </span>
                            <div style={{ fontSize: 13, fontWeight: 600, color: isExpired ? '#dc2626' : (isExpiring ? '#d97706' : '#111827'), marginTop: 4 }}>
                                {expDateVal}
                            </div>
                        </div>
                    </div>

                    {/* Section: Description */}
                    <div style={{ background: '#fff', padding: 14, borderRadius: 8, border: '1px solid #e5e7eb' }}>
                        <span style={{ fontSize: 11, color: '#6b7280', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Description</span>
                        <p style={{ fontSize: 13, color: '#374151', margin: '6px 0 0 0', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                            {descVal}
                        </p>
                    </div>
                </div>

                {/* Footer Actions */}
                <div style={{
                    padding: '14px 24px',
                    borderTop: '1px solid #e5e7eb',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    background: '#f9fafb'
                }}>
                    <div>
                        {product.barcode && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                                <button
                                    type="button"
                                    disabled={downloadingBarcode}
                                    onClick={handleDownloadModalBarcode}
                                    style={{
                                        padding: '8px 16px',
                                        borderRadius: 8,
                                        border: '1px solid #c7d2fe',
                                        background: '#eef2ff',
                                        fontSize: 13,
                                        fontWeight: 600,
                                        cursor: downloadingBarcode ? 'wait' : 'pointer',
                                        color: '#4f46e5',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 6
                                    }}
                                    title="Download Barcode Image"
                                >
                                    <BsDownload size={13} />
                                    {downloadingBarcode ? 'Downloading...' : 'Download Barcode'}
                                </button>
                                <button
                                    type="button"
                                    disabled={printingBarcode || !barcodePreview}
                                    onClick={handlePrintModalBarcode}
                                    className="adm-btn-primary"
                                    style={{ padding: '8px 16px', display: 'inline-flex', alignItems: 'center', gap: 6, cursor: printingBarcode ? 'wait' : 'pointer' }}
                                    title="Print or reprint this barcode label"
                                >
                                    <BsPrinter size={13} />
                                    {printingBarcode ? 'Preparing...' : 'Print / Reprint Barcode'}
                                </button>
                            </div>
                        )}
                    </div>
                    <div style={{ display: 'flex', gap: 10 }}>
                        <button
                            type="button"
                            className="adm-btn-secondary"
                            onClick={onClose}
                            style={{ padding: '8px 18px', borderRadius: 8, border: '1px solid #e5e7eb', background: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer', color: '#374151' }}
                        >
                            Close
                        </button>
                        {onEdit && (
                            <button
                                type="button"
                                className="adm-btn-primary"
                                onClick={() => { onClose(); onEdit(product); }}
                                style={{ padding: '8px 18px', borderRadius: 8, background: '#4f46e5', border: 'none', fontSize: 13, fontWeight: 600, cursor: 'pointer', color: '#fff', display: 'flex', alignItems: 'center', gap: 6 }}
                            >
                                <BsPencilFill size={12} /> Edit Product
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};


const NEARLY_EXPIRY_DAYS = 30;

export const isNearlyExpiry = (p) => {
    const diff = getExpiryDiffDays(p);
    if (diff === null) return false;
    // Must be >= 0 (exclude already expired products) AND <= 30 (within 30 days, including expiring today)
    return diff >= 0 && diff <= NEARLY_EXPIRY_DAYS;
};

export const getExpiryBadge = (p) => {
    const diffDays = getExpiryDiffDays(p);
    if (diffDays === null) {
        return { text: '—', badge: null, color: '#9ca3af', bg: 'transparent', border: 'transparent', isExpired: false, isSoon: false, isExpiringToday: false };
    }

    const expDateStr = p.expiry_date || p.expiry || p.expire_date || p.variants?.expiry_date;
    const formattedDate = formatLocalDate(expDateStr);

    if (diffDays < 0) {
        return {
            text: formattedDate,
            badge: 'Expired',
            color: '#ef4444',
            bg: '#fef2f2',
            border: '#fecaca',
            isExpired: true,
            isSoon: false,
            isExpiringToday: false,
        };
    } else if (diffDays === 0) {
        return {
            text: formattedDate,
            badge: 'Expiring Today',
            color: '#d97706',
            bg: '#fffbeb',
            border: '#fde68a',
            isExpired: false,
            isSoon: true,
            isExpiringToday: true,
        };
    }

    // If expiry date is greater than today's date, do not display any expiry status
    return {
        text: formattedDate,
        badge: null,
        color: '#4b5563',
        bg: 'transparent',
        border: 'transparent',
        isExpired: false,
        isSoon: false,
        isExpiringToday: false,
    };
};

const Products = () => {
    const [productPermissions, setProductPermissions] = useState(() => resolveProductPermissions());
    useEffect(() => {
        const syncPerms = () => setProductPermissions(resolveProductPermissions());
        window.addEventListener('storage', syncPerms);
        window.addEventListener('retail-os:auth-change', syncPerms);
        return () => {
            window.removeEventListener('storage', syncPerms);
            window.removeEventListener('retail-os:auth-change', syncPerms);
        };
    }, []);

    const [products, setProducts] = useState([]);
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [search, setSearch] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('All');
    const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'inactive'
    const [downloadingBarcodeId, setDownloadingBarcodeId] = useState(null);
    const [kpiFilter, setKpiFilter] = useState('all'); // 'all' | 'featured' | 'categories' | 'expirySoon'
    const [showSoftDeleted, setShowSoftDeleted] = useState(false);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(100);
    const [backendPagination, setBackendPagination] = useState({
        total: 0,
        page: 1,
        pageSize: 100,
        totalPages: 1,
        counts: null,
        isPaginatedEnvelope: false,
    });
    const [refreshTick, setRefreshTick] = useState(0);
    const [modalMode, setModalMode] = useState(null); // null | 'add' | 'edit'
    const [selectedProduct, setSelectedProduct] = useState(null);
    const [selectedProductId, setSelectedProductId] = useState(null);
    const [addModalKey, setAddModalKey] = useState(0);
    const editFetchSeqRef = React.useRef(0);
    const [viewProduct, setViewProduct] = useState(null);
    const [showVariantModal, setShowVariantModal] = useState(false);
    const [editLoadingId, setEditLoadingId] = useState(null);
    const [togglingId, setTogglingId] = useState(null);
    const [deletingId, setDeletingId] = useState(null);
    const [generatingBarcodeId, setGeneratingBarcodeId] = useState(null);
    const [previewImage, setPreviewImage] = useState(null);
    const [previewError, setPreviewError] = useState(false);
    const [brokenImages, setBrokenImages] = useState(new Set());
    const [backendExpiringIds, setBackendExpiringIds] = useState(new Set());
    const [isExporting, setIsExporting] = useState(false);
    const [showExportMenu, setShowExportMenu] = useState(false);
    const fetchSeqRef = React.useRef(0);
    const searchAbortRef = React.useRef(null);

    // Product Image Gallery Modal State
    const [galleryModalOpen, setGalleryModalOpen] = useState(false);
    const [galleryProduct, setGalleryProduct] = useState(null);
    const [galleryImages, setGalleryImages] = useState([]);
    const [galleryActiveIndex, setGalleryActiveIndex] = useState(0);
    const [galleryLoading, setGalleryLoading] = useState(false);

    const openProductGallery = async (product) => {
        if (!product) return;
        setGalleryProduct(product);
        setGalleryModalOpen(true);
        setGalleryActiveIndex(0);
        setGalleryLoading(true);
        setGalleryImages([]);

        try {
            const res = await productService.getImages(product.id);
            const data = res?.data ?? res;
            let list = Array.isArray(data) ? data : (Array.isArray(data?.items) ? data.items : (Array.isArray(data?.data) ? data.data : []));

            let imgs = list.map(item => ({
                id: item.id,
                url: normalizeImageUrl(item.image_url || item.url),
                isPrimary: Boolean(item.is_primary),
                displayOrder: item.display_order ?? 0
            })).filter(x => Boolean(x.url));

            // Also check if product has a direct image_url not yet in the gallery list
            const directUrl = normalizeImageUrl(product.image_url || product.imageUrl);
            if (directUrl && !imgs.some(x => x.url === directUrl)) {
                imgs.unshift({
                    id: 'direct_primary',
                    url: directUrl,
                    isPrimary: true,
                    displayOrder: -1
                });
            }

            setGalleryImages(imgs);
        } catch (err) {
            console.warn('Failed to load gallery images for product', product.id, err);
            const directUrl = normalizeImageUrl(product.image_url || product.imageUrl);
            if (directUrl) {
                setGalleryImages([{ id: 'fallback', url: directUrl, isPrimary: true }]);
            } else {
                setGalleryImages([]);
            }
        } finally {
            setGalleryLoading(false);
        }
    };

    const closeProductGallery = () => {
        setGalleryModalOpen(false);
        setGalleryProduct(null);
        setGalleryImages([]);
        setGalleryActiveIndex(0);
    };

    const handleGalleryPrev = () => {
        if (galleryImages.length <= 1) return;
        setGalleryActiveIndex(prev => (prev > 0 ? prev - 1 : galleryImages.length - 1));
    };

    const handleGalleryNext = () => {
        if (galleryImages.length <= 1) return;
        setGalleryActiveIndex(prev => (prev < galleryImages.length - 1 ? prev + 1 : 0));
    };

    // Keyboard navigation for gallery modal
    useEffect(() => {
        if (!galleryModalOpen) return;
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                closeProductGallery();
            } else if (e.key === 'ArrowLeft') {
                handleGalleryPrev();
            } else if (e.key === 'ArrowRight') {
                handleGalleryNext();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [galleryModalOpen, galleryImages.length]);

    const openImagePreview = (imgData, productId = null) => {
        const prod = products.find(p => p.id === productId);
        if (prod) {
            openProductGallery(prod);
        } else {
            setPreviewError(false);
            setPreviewImage(imgData);
        }
    };

    const closeImagePreview = () => {
        setPreviewImage(null);
        setPreviewError(false);
    };

    const categoryMap = useMemo(() => {
        const map = {};
        categories.forEach(c => {
            if (c.id != null) {
                map[c.id] = c.name;
            }
        });
        return map;
    }, [categories]);

    const categoryIdByName = useMemo(() => {
        const map = {};
        categories.forEach(c => {
            if (c.id != null && c.name) {
                map[c.name.trim().toLowerCase()] = c.id;
            }
        });
        return map;
    }, [categories]);

    const isServerPaginatedMode = statusFilter !== 'inactive' && kpiFilter === 'all' && !showSoftDeleted;

    const fetchProducts = useCallback(async ({
        reqPage = page,
        reqPageSize = pageSize,
        searchQuery = debouncedSearch,
        catMap = categoryMap,
        catIdByName = categoryIdByName,
        statusVal = statusFilter,
        categoryVal = selectedCategory,
        kpiVal = kpiFilter,
        softDelVal = showSoftDeleted,
    } = {}) => {
        if (!productPermissions.canView) {
            setProducts([]);
            setLoading(false);
            return;
        }
        if (searchAbortRef.current) {
            searchAbortRef.current.abort();
        }
        const controller = new AbortController();
        searchAbortRef.current = controller;
        const reqId = ++fetchSeqRef.current;

        setLoading(true);
        setError(null);

        try {
            const trimmedQuery = (searchQuery || '').trim();
            const includeInactive = statusVal !== 'active';
            const serverPaged = statusVal !== 'inactive' && kpiVal === 'all' && !softDelVal;
            const resolvedCategoryId = categoryVal && categoryVal !== 'All'
                ? (catIdByName[categoryVal.trim().toLowerCase()] || null)
                : null;
            const extraParams = resolvedCategoryId ? { category_id: resolvedCategoryId } : undefined;

            let list = [];
            let paginationMeta = {
                total: 0,
                page: reqPage,
                pageSize: reqPageSize,
                totalPages: 1,
                counts: null,
                isPaginatedEnvelope: false,
            };

            if (serverPaged) {
                const res = await productService.getAll(
                    reqPage,
                    reqPageSize,
                    includeInactive,
                    trimmedQuery,
                    {
                        signal: controller.signal,
                        ...(extraParams ? { params: extraParams } : {}),
                    }
                );

                if (reqId !== fetchSeqRef.current) return;

                const parsed = normalizeProductListResponse(res, reqPage, reqPageSize);
                list = parsed.items;
                paginationMeta = {
                    total: parsed.total,
                    page: parsed.page,
                    pageSize: parsed.pageSize,
                    totalPages: parsed.totalPages,
                    counts: parsed.counts,
                    isPaginatedEnvelope: parsed.isPaginatedEnvelope,
                };
            } else {
                const pageSizeLimit = 100;
                let pageNum = 1;
                let maxPages = 1;
                const seenIds = new Set();

                do {
                    const res = await productService.getAll(
                        pageNum,
                        pageSizeLimit,
                        true,
                        trimmedQuery,
                        {
                            signal: controller.signal,
                            ...(extraParams ? { params: extraParams } : {}),
                        }
                    );

                    if (reqId !== fetchSeqRef.current) return;

                    const parsed = normalizeProductListResponse(res, pageNum, pageSizeLimit);
                    for (const item of parsed.items) {
                        if (item?.id != null) {
                            if (seenIds.has(item.id)) continue;
                            seenIds.add(item.id);
                        }
                        list.push(item);
                    }

                    maxPages = parsed.isPaginatedEnvelope
                        ? parsed.totalPages
                        : (parsed.items.length === pageSizeLimit ? pageNum + 1 : pageNum);
                    if (parsed.counts) {
                        paginationMeta.counts = parsed.counts;
                    }
                    pageNum += 1;
                } while (pageNum <= maxPages && pageNum <= 50);

                paginationMeta.total = list.length;
                paginationMeta.page = reqPage;
                paginationMeta.pageSize = reqPageSize;
                paginationMeta.totalPages = Math.max(1, Math.ceil(list.length / reqPageSize));
                paginationMeta.isPaginatedEnvelope = false;
            }

            if (reqId !== fetchSeqRef.current) return;

            const seenMapped = new Set();
            const mapped = [];
            for (const raw of list) {
                const rec = mapProductRecord(raw, catMap);
                if (!rec) continue;
                if (rec.id != null) {
                    if (seenMapped.has(rec.id)) continue;
                    seenMapped.add(rec.id);
                }
                mapped.push(rec);
            }

            setBackendPagination(paginationMeta);
            setProducts(mapped);
        } catch (err) {
            if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED' || reqId !== fetchSeqRef.current) {
                return;
            }
            console.error('Failed to load products', err);
            const detail = err?.response?.data?.detail;
            const msg = typeof detail === 'string'
                ? detail
                : (detail?.message || err?.response?.data?.message || err?.message || 'Failed to load products from server.');
            setError(msg);
        } finally {
            if (reqId === fetchSeqRef.current) {
                setLoading(false);
            }
        }
    }, [page, pageSize, debouncedSearch, categoryMap, categoryIdByName, statusFilter, selectedCategory, kpiFilter, showSoftDeleted]);

    // Load categories once on mount without triggering duplicate product fetches
    useEffect(() => {
        let active = true;
        fetchDatabaseCategories().then((loadedCats) => {
            if (active && Array.isArray(loadedCats) && loadedCats.length > 0) {
                setCategories(loadedCats);
            }
        });
        return () => { active = false; };
    }, []);

    // Enrich already-loaded product category labels cleanly when categories resolve
    useEffect(() => {
        if (!categories.length) return;
        setProducts(prev => {
            let changed = false;
            const next = prev.map(p => {
                if ((p.category === '—' || !p.category) && p.category_id != null && categoryMap[p.category_id]) {
                    changed = true;
                    return { ...p, category: categoryMap[p.category_id], category_name: categoryMap[p.category_id] };
                }
                return p;
            });
            return changed ? next : prev;
        });
    }, [categories, categoryMap]);

    // Single reactive product fetch effect (StrictMode-safe via AbortController cleanup)
    useEffect(() => {
        fetchProducts();
        return () => {
            if (searchAbortRef.current) {
                searchAbortRef.current.abort();
            }
        };
    }, [page, pageSize, debouncedSearch, statusFilter, selectedCategory, kpiFilter, showSoftDeleted, refreshTick]);

    useEffect(() => {
        const trimmed = search.trim();
        const timer = setTimeout(() => {
            setDebouncedSearch(prev => (prev === trimmed ? prev : trimmed));
        }, 300);
        return () => clearTimeout(timer);
    }, [search]);

    useEffect(() => {
        const fetchBackendExpiring = async () => {
            try {
                const u = JSON.parse(localStorage.getItem('user') || '{}');
                const storeId = u.store_id || u.storeId;
                if (!storeId) return;
                const res = await productService.getExpiringSoon(storeId, 30);
                const body = res?.data ?? res;
                const list = Array.isArray(body) ? body : (Array.isArray(body?.items) ? body.items : []);
                if (list.length > 0) {
                    setBackendExpiringIds(new Set(list.map(x => x.id)));
                }
            } catch {
                // Fall back to client-side date inspection on expiry_date
            }
        };
        fetchBackendExpiring();
    }, []);

    useEffect(() => {
        setPage(1);
    }, [debouncedSearch, selectedCategory, statusFilter, kpiFilter, showSoftDeleted]);

    // KPI Metrics calculation
    const kpiStats = useMemo(() => {
        const activeList = products.filter(p => !p.is_soft_deleted);
        const canUseBackendTotal =
            backendPagination.isPaginatedEnvelope &&
            !debouncedSearch &&
            selectedCategory === 'All' &&
            statusFilter === 'all' &&
            kpiFilter === 'all' &&
            !showSoftDeleted;
        const total = canUseBackendTotal
            ? (backendPagination.counts?.total ?? backendPagination.total ?? activeList.length)
            : activeList.length;
        const featured = activeList.filter(p => Boolean(p.featured)).length;
        const categorySet = new Set(
            activeList.map(p => p.category).filter(c => c && c !== '—')
        );
        const categoriesCount = categories.length > 0 ? categories.length : categorySet.size;

        // Expiry Soon: products expiring within the next 30 days, excluding already expired
        const expirySoon = activeList.filter(p => !p.is_expired && (backendExpiringIds.has(p.id) || isNearlyExpiry(p))).length;

        return { total, featured, categories: categoriesCount, expirySoon };
    }, [products, categories, backendExpiringIds, backendPagination, debouncedSearch, selectedCategory, statusFilter, kpiFilter, showSoftDeleted]);

    const softDeletedCount = useMemo(() => {
        return products.filter(p => Boolean(p.is_soft_deleted)).length;
    }, [products]);

    const categoryFilterList = useMemo(() => {
        const set = new Set();
        if (Array.isArray(categories)) {
            categories.forEach(c => {
                if (c.name && c.name.trim()) set.add(c.name.trim());
            });
        }
        if (Array.isArray(products)) {
            products.forEach(p => {
                if (p.category && p.category !== '—' && p.category.trim()) {
                    set.add(p.category.trim());
                }
            });
        }
        return Array.from(set);
    }, [categories, products]);

    // Filter by Soft-Delete view, KPI filter, Category, and Search query
    const filtered = useMemo(() => {
        let list = products;

        // 0. Soft-delete segregation
        if (showSoftDeleted) {
            list = list.filter(p => Boolean(p.is_soft_deleted));
        } else {
            list = list.filter(p => !p.is_soft_deleted);
        }

        // 1. KPI Card Filter
        if (kpiFilter === 'featured') {
            list = list.filter(p => Boolean(p.featured));
        } else if (kpiFilter === 'expirySoon') {
            list = list.filter(p => !p.is_expired && (backendExpiringIds.has(p.id) || isNearlyExpiry(p)));
        } else if (kpiFilter === 'categories') {
            if (selectedCategory && selectedCategory !== 'All') {
                list = list.filter(p => (p.category || '').toLowerCase() === selectedCategory.toLowerCase());
            } else {
                list = list.filter(p => Boolean(p.category && p.category !== '—'));
            }
        }

        // 1b. Status Filter
        if (statusFilter === 'active') {
            list = list.filter(p => Boolean(p.status && !p.is_expired && p.is_active !== false));
        } else if (statusFilter === 'inactive') {
            list = list.filter(p => !p.status || p.is_expired || p.is_active === false);
        }

        // 2. Category Pill Filter (when not already filtering category mode)
        if (kpiFilter !== 'categories' && selectedCategory && selectedCategory !== 'All') {
            list = list.filter(p => {
                const cat = (p.category || '').toLowerCase();
                return cat === selectedCategory.toLowerCase();
            });
        }

        // 3. Search query (client-side fallback/refinement)
        const q = search.trim().toLowerCase();
        if (q) {
            list = list.filter(p => {
                const isMatchStatus =
                    (q === 'expired' && p.is_expired) ||
                    (q === 'inactive' && (!p.status || p.is_expired)) ||
                    (q === 'active' && p.status && !p.is_expired);

                const variantList = Array.isArray(p.variant_list)
                    ? p.variant_list
                    : (Array.isArray(p.variants) ? p.variants : []);

                const matchVariants = variantList.some(v =>
                    (v?.barcode || '').toLowerCase().includes(q) ||
                    (v?.sku || '').toLowerCase().includes(q) ||
                    (v?.variant_name || '').toLowerCase().includes(q)
                ) || (
                        !Array.isArray(p.variants) &&
                        typeof p.variants === 'object' &&
                        p.variants !== null &&
                        (
                            (p.variants.barcode || '').toLowerCase().includes(q) ||
                            (p.variants.brand || '').toLowerCase().includes(q) ||
                            (p.variants.sku || '').toLowerCase().includes(q)
                        )
                    );

                return (
                    (p.name || '').toLowerCase().includes(q) ||
                    (p.sku || '').toLowerCase().includes(q) ||
                    (p.barcode || '').toLowerCase().includes(q) ||
                    (p.hsn_code || p.hsnCode || '').toLowerCase().includes(q) ||
                    (p.brand || '').toLowerCase().includes(q) ||
                    (p.category || '').toLowerCase().includes(q) ||
                    matchVariants ||
                    isMatchStatus
                );
            });
        }

        return list;
    }, [products, search, selectedCategory, statusFilter, kpiFilter, showSoftDeleted]);

    const useBackendPaginationMeta = isServerPaginatedMode && backendPagination.isPaginatedEnvelope;
    const totalCount = useBackendPaginationMeta ? backendPagination.total : filtered.length;
    const totalPages = useBackendPaginationMeta
        ? Math.max(1, backendPagination.totalPages)
        : Math.max(1, Math.ceil(filtered.length / pageSize));
    const start = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
    const end = useBackendPaginationMeta
        ? Math.min((page - 1) * pageSize + filtered.length, totalCount)
        : Math.min(page * pageSize, filtered.length);
    const paginated = useBackendPaginationMeta
        ? filtered
        : filtered.slice(Math.max(0, start - 1), end);

    const handleSave = async (payload, id, originalForm, originalProduct) => {
        if (id && !productPermissions.canEdit) {
            notificationService.error('Access denied: You do not have permission to edit products.');
            throw new Error('Forbidden');
        }
        if (!id && !productPermissions.canCreate) {
            notificationService.error('Access denied: You do not have permission to create products.');
            throw new Error('Forbidden');
        }
        let savedProduct;
        if (id) {
            const res = await productService.update(id, payload);
            savedProduct = (res?.data?.data || res?.data?.product || res?.data) ?? res;
            // If images were deleted during edit:
            if (Array.isArray(originalForm?.deletedImageIds) && originalForm.deletedImageIds.length > 0) {
                for (const imgId of originalForm.deletedImageIds) {
                    try {
                        await productService.deleteImage(id, imgId);
                    } catch (e) {
                        console.warn('Failed to delete image', imgId, e);
                    }
                }
            } else if (originalForm?.imageRemoved && Array.isArray(originalProduct?.images) && originalProduct.images.length > 0) {
                for (const img of originalProduct.images) {
                    if (img?.id) {
                        try {
                            await productService.deleteImage(id, img.id);
                        } catch (e) {
                            console.warn('Failed to delete image', img.id, e);
                        }
                    }
                }
            }

            // Upload new image files on update (supports multiple files):
            const updateFiles = Array.isArray(originalForm?.selectedFiles) && originalForm.selectedFiles.length > 0
                ? originalForm.selectedFiles
                : (originalForm?.selectedFile ? [originalForm.selectedFile] : []);

            if (updateFiles.length > 0 && id) {
                try {
                    await productService.uploadImages(id, updateFiles, false);
                } catch (imgErr) {
                    console.warn('Failed to upload product images on update:', imgErr);
                }
            }
        } else {
            const res = await productService.create(payload);
            savedProduct = (res?.data?.data || res?.data?.product || res?.data) ?? res;
            const targetId = savedProduct?.id;

            // Upload multiple selected images on create:
            const createFiles = Array.isArray(originalForm?.selectedFiles) && originalForm.selectedFiles.length > 0
                ? originalForm.selectedFiles
                : (originalForm?.selectedFile ? [originalForm.selectedFile] : []);

            if (createFiles.length > 0 && targetId) {
                try {
                    await productService.uploadImages(targetId, createFiles, true);
                } catch (imgErr) {
                    console.warn('Failed to upload product images on create:', imgErr);
                }
            }
        }

        const targetId = savedProduct?.id || id;
        const targetSku = payload.sku || originalForm?.sku;

        if (originalForm) {
            saveLocalProductMeta(targetId, targetSku, {
                featured: Boolean(originalForm.featured),
                brand: originalForm.brand?.trim() || null,
                hsnCode: originalForm.hsnCode?.trim() || null,
                mrp: Number(originalForm.mrp) || 0,
                manufacturingDate: originalForm.manufacturingDate || null,
                expiryDate: originalForm.expiryDate || null,
                imageUrl: originalForm.imagePreview || originalForm.imageUrl || null,
            });
        }

        // Optimistically insert newly created product or update existing product in state
        if (!id && savedProduct) {
            const mappedNew = mapProductRecord(savedProduct, categoryMap);
            if (mappedNew) {
                setProducts(prev => [mappedNew, ...prev.filter(p => p.id !== mappedNew.id)]);
            }
            setPage(1);
            setSearch('');
            setDebouncedSearch('');
            setKpiFilter('all');
        } else if (id && savedProduct) {
            const mappedUpdated = mapProductRecord(savedProduct, categoryMap);
            if (mappedUpdated) {
                setProducts(prev => prev.map(p => String(p.id) === String(id) ? { ...p, ...mappedUpdated } : p));
            }
        }

        if (id) {
            notificationService.success(`Product "${payload.name || originalForm?.name || 'Item'}" updated successfully.`);
        } else {
            notificationService.success(`Product "${payload.name || originalForm?.name || 'Item'}" created successfully.`);
        }

        setRefreshTick(t => t + 1);
    };

    const handleOpenViewModal = async (p) => {
        if (!p) return;
        setViewProduct(p);
        try {
            const res = await productService.getById(p.id);
            const detailed = res?.data ?? res;
            if (detailed) {
                setViewProduct(prev => (prev && String(prev.id) === String(p.id) ? { ...p, ...detailed } : prev));
            }
        } catch (err) {
            console.warn('Could not fetch detailed product in background, continuing with row data:', err);
        }
    };

    const handleCloseModal = () => {
        editFetchSeqRef.current += 1;
        setModalMode(null);
        setSelectedProduct(null);
        setSelectedProductId(null);
    };

    const handleOpenEditModal = async (p) => {
        if (!p) return;
        if (!productPermissions.canEdit) {
            notificationService.error('Access denied: You do not have permission to edit products.');
            return;
        }
        const reqSeq = ++editFetchSeqRef.current;
        setViewProduct(null);
        // Open edit modal immediately with full product details from table record
        setSelectedProduct(p);
        setSelectedProductId(p.id ?? null);
        setModalMode('edit');

        // Fetch fresh detailed product in background to enrich if necessary
        try {
            const res = await productService.getById(p.id);
            const detailed = res?.data ?? res;
            if (detailed && editFetchSeqRef.current === reqSeq) {
                setSelectedProduct(prev => (prev && String(prev.id) === String(p.id) ? { ...p, ...detailed } : prev));
            }
        } catch (err) {
            console.warn('Could not fetch detailed product in background, continuing with row data:', err);
        }
    };

    const handleOpenAddModal = () => {
        if (!productPermissions.canCreate) {
            notificationService.error('Access denied: You do not have permission to add products.');
            return;
        }
        editFetchSeqRef.current += 1;
        setViewProduct(null);
        setSelectedProduct(null);
        setSelectedProductId(null);
        setAddModalKey((k) => k + 1);
        setModalMode('add');
    };

    const handleSoftDelete = async (product) => {
        if (!product) return;
        if (!productPermissions.canDelete) {
            notificationService.error('Access denied: You do not have permission to delete products.');
            return;
        }
        const confirmMsg = `Soft-delete expired product "${product.name}"?\nIt will be safely archived without deleting database records and excluded from the active listing.`;
        if (!window.confirm(confirmMsg)) return;

        setDeletingId(product.id);
        try {
            if (product.id) {
                try {
                    await productService.delete(product.id);
                } catch (delErr) {
                    const status = delErr?.response?.status;
                    if (status === 401 || status === 403 || status === 404) {
                        throw delErr;
                    }
                    if (product.is_active !== false) {
                        try {
                            await productService.update(product.id, { is_active: false });
                        } catch (putErr) {
                            await productService.toggleStatus(product.id);
                        }
                    }
                }
            }
            saveLocalProductMeta(product.id, product.sku, {
                soft_deleted: true,
                soft_deleted_at: new Date().toISOString()
            });

            setProducts(prev => prev.filter(p => p.id !== product.id));
            notificationService.success(`Expired product "${product.name}" soft-deleted.`);
            setRefreshTick(t => t + 1);
        } catch (err) {
            console.error('Error soft-deleting product:', err);
            const detail = err?.response?.data?.detail || err?.response?.data?.message;
            const errMsg = typeof detail === 'string' ? detail : (err?.message || 'Permission denied or server error.');
            notificationService.error('Could not soft-delete product: ' + errMsg);
        } finally {
            setDeletingId(null);
        }
    };

    const handleDownloadBarcode = async (prod) => {
        if (!prod || !prod.id) return;
        if (!prod.barcode) {
            notificationService.warning('Product does not have a barcode assigned.');
            return;
        }
        if (downloadingBarcodeId === prod.id) return;

        setDownloadingBarcodeId(prod.id);
        try {
            const res = await productService.getBarcodeImage(prod.id, 'download');
            const blob = res.data;
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `barcode-${prod.barcode}.png`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            notificationService.success(`Barcode for "${prod.name}" downloaded successfully.`);
        } catch (err) {
            console.warn('Barcode download failed', err);
            notificationService.error('Failed to download barcode image.');
        } finally {
            setDownloadingBarcodeId(null);
        }
    };

    const handleRestoreProduct = async (product) => {
        if (!product) return;
        if (!productPermissions.canDelete && !productPermissions.canEdit) {
            notificationService.error('Access denied: You do not have permission to restore products.');
            return;
        }
        const confirmMsg = `Restore expired product "${product.name}" back to the active products list?`;
        if (!window.confirm(confirmMsg)) return;

        setDeletingId(product.id);
        try {
            saveLocalProductMeta(product.id, product.sku, {
                soft_deleted: false,
                restored_at: new Date().toISOString()
            });

            setProducts(prev => prev.map(p =>
                p.id === product.id ? { ...p, is_soft_deleted: false } : p
            ));
            notificationService.success(`Product "${product.name}" restored successfully.`);
        } catch (err) {
            console.error('Error restoring product:', err);
            notificationService.error('Could not restore product: ' + (err?.message || err));
        } finally {
            setDeletingId(null);
        }
    };

    const handleDelete = async (id) => {
        if (deletingId === id) return;
        if (!productPermissions.canDelete) {
            notificationService.error('Access denied: You do not have permission to delete products.');
            return;
        }
        const prod = products.find(p => p.id === id);
        const prodName = prod?.name || `Product #${id}`;

        if (!window.confirm(`Are you sure you want to delete "${prodName}"?`)) {
            return;
        }

        setDeletingId(id);
        try {
            await productService.delete(id);
            saveLocalProductMeta(id, prod?.sku, {
                soft_deleted: true,
                soft_deleted_at: new Date().toISOString()
            });
            // Immediately remove from active displayed list
            setProducts(prev => prev.filter(p => p.id !== id));
            notificationService.success(`Product "${prodName}" deleted successfully.`);
            setRefreshTick(t => t + 1);
        } catch (err) {
            const detail = err?.response?.data?.detail || err?.response?.data?.message;
            const errMsg = typeof detail === 'string'
                ? detail
                : (detail?.message || err?.message || 'Could not delete product.');
            notificationService.error('Could not delete product: ' + errMsg);
        } finally {
            setDeletingId(null);
        }
    };

    const toggleStatus = async (p) => {
        if (togglingId === p.id) return;
        if (!productPermissions.canEdit) {
            notificationService.error('Access denied: You do not have permission to change product status.');
            return;
        }
        if (p.is_expired || isProductExpired(p)) {
            notificationService.warning('Cannot activate an expired product. Please update the expiry date first.');
            return;
        }
        setTogglingId(p.id);

        try {
            await productService.toggleStatus(p.id);
            notificationService.success(`Product "${p.name}" status updated to ${!p.status ? 'Active' : 'Inactive'}.`);
            setRefreshTick(t => t + 1);
        } catch (err) {
            const detail = err?.response?.data?.detail;
            notificationService.error(
                'Status update failed: ' +
                (typeof detail === 'string'
                    ? detail
                    : JSON.stringify(detail || err?.message || err))
            );
        } finally {
            setTogglingId(null);
        }
    };

    const exportCSV = async (format = 'csv') => {
        if (isExporting) return;
        setIsExporting(true);
        try {
            const params = {
                format: format || 'csv',
            };
            if (debouncedSearch && debouncedSearch.trim()) {
                params.search = debouncedSearch.trim();
            }
            if (selectedCategory && selectedCategory !== 'All') {
                const matchedCat = categories.find(c => c.name === selectedCategory || String(c.id) === String(selectedCategory));
                if (matchedCat) {
                    params.category_id = matchedCat.id;
                }
            }
            if (statusFilter && statusFilter !== 'all') {
                params.is_active = statusFilter; // 'active' or 'inactive'
            }

            const response = await productService.exportProducts(params);

            // Extract filename from Content-Disposition header if available
            let filename = '';
            const disposition = response?.headers?.['content-disposition'];
            if (disposition && disposition.includes('filename=')) {
                const match = disposition.match(/filename=(?:["']?)([^"';]+)(?:["']?)/);
                if (match && match[1]) {
                    filename = match[1];
                }
            }
            if (!filename) {
                const now = new Date();
                const yyyy = now.getFullYear();
                const mm = String(now.getMonth() + 1).padStart(2, '0');
                const dd = String(now.getDate()).padStart(2, '0');
                const hh = String(now.getHours()).padStart(2, '0');
                const min = String(now.getMinutes()).padStart(2, '0');
                const ss = String(now.getSeconds()).padStart(2, '0');
                const ext = format === 'excel' ? 'xlsx' : 'csv';
                filename = `products_${yyyy}${mm}${dd}_${hh}${min}${ss}.${ext}`;
            }

            const blob = response?.data instanceof Blob
                ? response.data
                : new Blob([response.data], {
                    type: format === 'excel'
                        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                        : 'text/csv;charset=utf-8;'
                });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
        } catch (err) {
            console.error('Export error:', err);
            let errorMessage = err?.message || 'Server error';
            if (err?.response?.data instanceof Blob) {
                try {
                    const text = await err.response.data.text();
                    const parsed = JSON.parse(text);
                    errorMessage = parsed?.detail || parsed?.message || text;
                } catch (_) {
                    // Blob was not JSON
                }
            } else if (err?.response?.data?.detail) {
                errorMessage = err.response.data.detail;
            } else if (err?.response?.data?.message) {
                errorMessage = err.response.data.message;
            }
            notificationService.error('Failed to export products: ' + errorMessage);
        } finally {
            setIsExporting(false);
        }
    };

    const exportPDF = async () => {
        if (isExporting) return;
        setIsExporting(true);
        try {
            const exportRows = Array.isArray(filtered) ? filtered : [];
            if (exportRows.length === 0) {
                notificationService.warning('No products available to export.');
                return;
            }

            const now = new Date();
            const yyyy = now.getFullYear();
            const mm = String(now.getMonth() + 1).padStart(2, '0');
            const dd = String(now.getDate()).padStart(2, '0');
            const filename = `Products_Export_${yyyy}-${mm}-${dd}.pdf`;

            const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
            const pageWidth = doc.internal.pageSize.getWidth();
            const pageHeight = doc.internal.pageSize.getHeight();

            doc.setFillColor(79, 70, 229);
            doc.rect(0, 0, pageWidth, 18, 'F');
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(14);
            doc.setTextColor(255, 255, 255);
            doc.text('Retail OS — Product Master Export', 14, 12);

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(9);
            doc.setTextColor(71, 85, 105);
            const metaParts = [`Total Products: ${exportRows.length}`, `Exported On: ${yyyy}-${mm}-${dd}`];
            if (debouncedSearch.trim()) metaParts.push(`Search: "${debouncedSearch.trim()}"`);
            if (selectedCategory !== 'All') metaParts.push(`Category: ${selectedCategory}`);
            if (statusFilter !== 'all') metaParts.push(`Status: ${statusFilter}`);
            doc.text(metaParts.join('   |   '), 14, 25);

            autoTable(doc, {
                startY: 29,
                head: [['#', 'Product Name', 'SKU', 'Category', 'Brand', 'HSN Code', 'MRP (₹)', 'Selling Price (₹)', 'GST', 'Status']],
                body: exportRows.map((p, idx) => [
                    idx + 1,
                    p.name || '—',
                    p.sku || '—',
                    p.category || '—',
                    p.brand || '—',
                    p.hsn_code || p.hsnCode || '—',
                    p.mrp != null ? Number(p.mrp).toFixed(2) : '—',
                    p.selling_price != null ? Number(p.selling_price).toFixed(2) : '—',
                    p.gst || '—',
                    p.status_label || (p.status ? 'Active' : 'Inactive'),
                ]),
                theme: 'grid',
                headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8.5, fontStyle: 'bold' },
                bodyStyles: { fontSize: 8, textColor: [30, 41, 59] },
                alternateRowStyles: { fillColor: [248, 250, 252] },
                didDrawPage: () => {
                    const pageCount = doc.internal.getNumberOfPages();
                    const currPage = doc.internal.getCurrentPageInfo().pageNumber;
                    doc.setFontSize(8);
                    doc.setTextColor(148, 163, 184);
                    doc.text(`Page ${currPage} of ${pageCount}`, pageWidth - 14, pageHeight - 8, { align: 'right' });
                },
            });

            doc.save(filename);
        } catch (pdfErr) {
            console.error('Product PDF export error:', pdfErr);
            notificationService.error('Failed to export products PDF: ' + (pdfErr?.message || 'Export error'));
        } finally {
            setIsExporting(false);
        }
    };

    if (!productPermissions.canView) {
        return (
            <PageContainer>
                <PageHeader
                    title="Product Master"
                    subtitle="Role-based access control enforced"
                    icon={<BsBoxSeam />}
                />
                <div className="dashboard-card" style={{ padding: '48px 24px', textAlign: 'center' }}>
                    <BsShieldLockFill size={38} color="#dc2626" style={{ marginBottom: 12 }} />
                    <h3 style={{ margin: '0 0 8px', color: '#0f172a', fontWeight: 700 }}>Access Denied</h3>
                    <p style={{ margin: 0, color: '#64748b', fontSize: 13.5 }}>
                        Your current role does not have permission to view or manage Product Master.
                    </p>
                </div>
            </PageContainer>
        );
    }

    return (
        <PageContainer>
            <style>
                {`
                input[type="number"]::-webkit-inner-spin-button,
                input[type="number"]::-webkit-outer-spin-button {
                    -webkit-appearance: none;
                    margin: 0;
                }

                input[type="number"] {
                    -moz-appearance: textfield;
                }

                .table-scroll {
                    width: 100%;
                    overflow-x: auto;
                    overflow-y: hidden;
                    box-sizing: border-box;
                    scrollbar-width: thin;
                    scrollbar-color: #cbd5e1 #f1f5f9;
                }

                .table-scroll table {
                    width: 100%;
                    min-width: 900px;
                    border-collapse: collapse;
                }

                .table-scroll::-webkit-scrollbar {
                    height: 8px;
                    width: 8px;
                }

                .table-scroll::-webkit-scrollbar-track {
                    background: #f1f5f9;
                    border-radius: 8px;
                }

                .table-scroll::-webkit-scrollbar-thumb {
                    background: #cbd5e1;
                    border-radius: 8px;
                    transition: background 0.2s ease;
                }

                .table-scroll::-webkit-scrollbar-thumb:hover {
                    background: #94a3b8;
                }

                .cat-pill {
                    display: inline-flex;
                    align-items: center;
                    gap: 6px;
                    padding: 7px 18px;
                    border-radius: 20px;
                    font-size: 13px;
                    font-weight: 500;
                    cursor: pointer;
                    white-space: nowrap;
                    border: 1px solid #d1d5db;
                    background: #ffffff;
                    color: #4b5563;
                    transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
                    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
                    user-select: none;
                }

                .cat-pill:hover {
                    background: #f8fafc;
                    color: #1e293b;
                    border-color: #94a3b8;
                    transform: translateY(-1px);
                    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.06);
                }

                .cat-pill.active {
                    background: #4f46e5;
                    color: #ffffff;
                    border-color: #4f46e5;
                    font-weight: 600;
                    box-shadow: 0 2px 8px rgba(79, 70, 229, 0.35);
                    transform: translateY(-1px);
                }

                .cat-pill.active:hover {
                    background: #4338ca;
                    border-color: #4338ca;
                    color: #ffffff;
                    box-shadow: 0 4px 10px rgba(79, 70, 229, 0.45);
                }

                .cat-pill-dot {
                    width: 7px;
                    height: 7px;
                    border-radius: 50%;
                    background: #ffffff;
                    display: inline-block;
                    box-shadow: 0 0 4px rgba(255, 255, 255, 0.8);
                }

                .prod-thumb-clickable {
                    cursor: pointer !important;
                    pointer-events: auto !important;
                    transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease;
                }

                .prod-thumb-clickable:hover {
                    transform: scale(1.08);
                    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
                    border-color: #6366f1 !important;
                }
                .prod-thumb-clickable * {
                    cursor: pointer !important;
                }
                `}
            </style>

            {/* 1. TOP HEADER - Dashboard Standard PageHeader */}
            <PageHeader
                title="Product Master"
                subtitle="Manage your POS product catalog, pricing and tax settings"
                icon={<BsBoxSeam />}
                actions={
                    <>
                        <div style={{ position: 'relative', display: 'inline-block' }}>
                            <button
                                type="button"
                                className="adm-btn-secondary"
                                onClick={() => setShowExportMenu(prev => !prev)}
                                disabled={isExporting}
                                title="Export products"
                                style={isExporting ? { opacity: 0.7, cursor: 'not-allowed' } : {}}
                            >
                                <BsDownload size={14} />
                                {isExporting ? 'Exporting...' : 'Export'}
                            </button>
                            {showExportMenu && (
                                <div
                                    style={{
                                        position: 'absolute',
                                        top: '100%',
                                        right: 0,
                                        marginTop: 4,
                                        background: '#ffffff',
                                        border: '1px solid #e5e7eb',
                                        borderRadius: 8,
                                        boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)',
                                        zIndex: 60,
                                        minWidth: 170,
                                        padding: '4px',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: 2,
                                    }}
                                >
                                    <button
                                        type="button"
                                        onClick={() => { setShowExportMenu(false); exportCSV('excel'); }}
                                        style={{ textAlign: 'left', padding: '8px 12px', fontSize: 13, background: 'none', border: 'none', borderRadius: 6, cursor: 'pointer', color: '#111827' }}
                                    >
                                        Export Excel (.xlsx)
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => { setShowExportMenu(false); exportCSV('csv'); }}
                                        style={{ textAlign: 'left', padding: '8px 12px', fontSize: 13, background: 'none', border: 'none', borderRadius: 6, cursor: 'pointer', color: '#111827' }}
                                    >
                                        Export CSV (.csv)
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => { setShowExportMenu(false); exportPDF(); }}
                                        style={{ textAlign: 'left', padding: '8px 12px', fontSize: 13, background: 'none', border: 'none', borderRadius: 6, cursor: 'pointer', color: '#111827' }}
                                    >
                                        Export PDF (.pdf)
                                    </button>
                                </div>
                            )}
                        </div>

                        {(productPermissions.canCreate || productPermissions.canEdit || productPermissions.canDelete) && (
                            <button
                                type="button"
                                className="adm-btn-primary"
                                onClick={() => setShowVariantModal(true)}
                                title="Manage product variants"
                            >
                                <BsGrid3X3Gap size={14} />
                                Product Variant
                            </button>
                        )}

                        {productPermissions.canCreate && (
                            <button
                                type="button"
                                className="adm-btn-primary"
                                onClick={handleOpenAddModal}
                                title="Create a new product"
                            >
                                <BsPlus size={18} />
                                Add Product
                            </button>
                        )}
                    </>
                }
            />

            {/* 2. KPI METRIC CARDS - Standard Dashboard KpiGrid & KpiCard */}
            <KpiGrid columns={4}>
                <KpiCard
                    variant="revenue"
                    icon={<BsBoxSeam />}
                    title="Total Products"
                    value={kpiStats.total}
                    active={kpiFilter === 'all'}
                    onClick={() => setKpiFilter('all')}
                />
                <KpiCard
                    variant="profit"
                    icon={<BsStarFill />}
                    title="Featured"
                    value={kpiStats.featured}
                    active={kpiFilter === 'featured'}
                    onClick={() => setKpiFilter(prev => prev === 'featured' ? 'all' : 'featured')}
                />
                <KpiCard
                    variant="margin"
                    icon={<BsTagFill />}
                    title="Categories"
                    value={kpiStats.categories}
                    active={kpiFilter === 'categories'}
                    onClick={() => setKpiFilter(prev => prev === 'categories' ? 'all' : 'categories')}
                />
                <KpiCard
                    variant="cost"
                    icon={<BsClockHistory />}
                    title="Expiry Soon"
                    value={kpiStats.expirySoon}
                    active={kpiFilter === 'expirySoon'}
                    onClick={() => setKpiFilter(prev => prev === 'expirySoon' ? 'all' : 'expirySoon')}
                />
            </KpiGrid>

            {/* 3. SEARCH BAR + TABLE CONTAINER (Payment Page Standard) */}
            <div style={{
                background: '#ffffff',
                borderRadius: 12,
                boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                overflow: 'hidden',
                border: '1px solid #e5e7eb',
                width: '100%'
            }}>
                <div style={{
                    display: 'flex',
                    gap: 12,
                    alignItems: 'center',
                    padding: '10px 16px',
                    borderBottom: '1px solid #f3f4f6',
                    flexWrap: 'wrap',
                    width: '100%',
                    boxSizing: 'border-box'
                }}>
                {/* Search Bar (expands cleanly with filter controls) */}
                <div style={{
                    flex: '1 1 300px',
                    minWidth: 220,
                    display: 'flex',
                    alignItems: 'center',
                    background: '#ffffff',
                    border: '1px solid #e5e7eb',
                    borderRadius: 10,
                    padding: '0 14px',
                    height: 42,
                    boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                    boxSizing: 'border-box'
                }}>
                    <BsSearch style={{ color: '#9ca3af', marginRight: 10, flexShrink: 0 }} size={15} />
                    <input
                        value={search}
                        onChange={e => {
                            setSearch(e.target.value);
                            setPage(1);
                        }}
                        placeholder="Search products, barcode or brand..."
                        style={{
                            border: 'none',
                            outline: 'none',
                            width: '100%',
                            fontSize: 13,
                            color: '#111827',
                            background: 'transparent'
                        }}
                    />
                    {search && (
                        <button
                            type="button"
                            onClick={() => {
                                setSearch('');
                                setDebouncedSearch('');
                                setPage(1);
                            }}
                            style={{
                                background: 'none',
                                border: 'none',
                                color: '#9ca3af',
                                cursor: 'pointer',
                                fontSize: 14,
                                padding: '0 4px',
                                display: 'flex',
                                alignItems: 'center'
                            }}
                            title="Clear search"
                        >
                            ✕
                        </button>
                    )}
                </div>

                {/* Status Filter Dropdown (immediately to the RIGHT of Search Bar) */}
                <div style={{
                    flex: '0 0 175px',
                    width: 175,
                    display: 'flex',
                    alignItems: 'center',
                    background: '#ffffff',
                    border: '1px solid #e5e7eb',
                    borderRadius: 10,
                    padding: '0 10px',
                    height: 42,
                    boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                    boxSizing: 'border-box'
                }}>
                    <select
                        value={statusFilter}
                        onChange={e => {
                            setStatusFilter(e.target.value);
                            setPage(1);
                        }}
                        style={{
                            border: 'none',
                            outline: 'none',
                            width: '100%',
                            fontSize: 13,
                            lineHeight: '20px',
                            color: statusFilter === 'all' ? '#4b5563' : '#111827',
                            background: 'transparent',
                            cursor: 'pointer',
                            fontWeight: 500
                        }}
                    >
                        <option value="all">All Statuses</option>
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                    </select>
                </div>

                {/* Category Filter Dropdown */}
                <div style={{
                    flex: '0 0 175px',
                    width: 175,
                    display: 'flex',
                    alignItems: 'center',
                    background: '#ffffff',
                    border: '1px solid #e5e7eb',
                    borderRadius: 10,
                    padding: '0 10px',
                    height: 42,
                    boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                    boxSizing: 'border-box'
                }}>
                    <select
                        value={selectedCategory}
                        onChange={e => {
                            setSelectedCategory(e.target.value);
                            setPage(1);
                        }}
                        style={{
                            border: 'none',
                            outline: 'none',
                            width: '100%',
                            fontSize: 13,
                            lineHeight: '20px',
                            color: selectedCategory === 'All' ? '#6b7280' : '#111827',
                            background: 'transparent',
                            cursor: 'pointer',
                            fontWeight: 500
                        }}
                    >
                        <option value="All">All Categories</option>
                        {categoryFilterList.map(cat => (
                            <option key={cat} value={cat}>
                                {cat}
                            </option>
                        ))}
                    </select>
                </div>

                {/* Soft Deleted Products Option */}
                <button
                    type="button"
                    onClick={() => { setShowSoftDeleted(prev => !prev); setPage(1); }}
                    style={{
                        padding: '0 16px',
                        height: 42,
                        borderRadius: 10,
                        fontSize: 12,
                        fontWeight: 600,
                        border: showSoftDeleted ? '1px solid #ef4444' : '1px solid #e5e7eb',
                        background: showSoftDeleted ? '#fef2f2' : '#ffffff',
                        color: showSoftDeleted ? '#dc2626' : '#6b7280',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        whiteSpace: 'nowrap',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                        boxSizing: 'border-box',
                        flexShrink: 0
                    }}
                    title="Toggle view of soft-deleted products"
                >
                    Soft Deleted Products
                </button>
            </div>

            {/* Soft-Deleted Expired Products Banner */}
            {showSoftDeleted && (
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 16px',
                    marginBottom: 16,
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    borderRadius: 10,
                    fontSize: 13,
                    color: '#991b1b'
                }}>
                    <span>
                        <strong>Soft-Deleted Expired Archive:</strong> These expired products are hidden from the active listing, stock operations, and POS billing. Click "Restore" on any product to return it to the active product list.
                    </span>
                    <button
                        type="button"
                        onClick={() => { setShowSoftDeleted(false); setPage(1); }}
                        style={{
                            background: '#ffffff',
                            border: '1px solid #fca5a5',
                            borderRadius: 6,
                            padding: '4px 10px',
                            fontSize: 12,
                            color: '#b91c1c',
                            cursor: 'pointer',
                            fontWeight: 600
                        }}
                    >
                        Back to Active Products
                    </button>
                </div>
            )}

            {/* Active KPI Filter Banner */}
            {kpiFilter !== 'all' && (
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 16px',
                    marginBottom: 16,
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: 10,
                    fontSize: 13,
                    color: '#334155'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ color: '#64748b' }}>Active KPI Filter:</span>
                        <span style={{
                            fontWeight: 600,
                            padding: '3px 10px',
                            borderRadius: 6,
                            background:
                                kpiFilter === 'featured' ? '#eef2ff' :
                                    kpiFilter === 'categories' ? '#ecfeff' :
                                        '#fffbeb',
                            color:
                                kpiFilter === 'featured' ? '#4f46e5' :
                                    kpiFilter === 'categories' ? '#0e7490' :
                                        '#b45309',
                            border:
                                kpiFilter === 'featured' ? '1px solid #c7d2fe' :
                                    kpiFilter === 'categories' ? '1px solid #a5f3fc' :
                                        '1px solid #fde68a'
                        }}>
                            {kpiFilter === 'featured' && `⭐ Featured Products (${filtered.length})`}
                            {kpiFilter === 'categories' && `🏷️ Categorized Products (${filtered.length})`}
                            {kpiFilter === 'expirySoon' && `⏳ Expiring Soon (Next 30 Days) (${filtered.length})`}
                        </span>
                    </div>
                    <button
                        onClick={() => { setKpiFilter('all'); setPage(1); }}
                        style={{
                            background: '#ffffff',
                            border: '1px solid #cbd5e1',
                            borderRadius: 6,
                            padding: '4px 10px',
                            color: '#475569',
                            cursor: 'pointer',
                            fontSize: 12,
                            fontWeight: 600,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 4
                        }}
                    >
                        ✕ Show All Products
                    </button>
                </div>
            )}

                <div className="table-scroll custom-scrollbar" style={{ width: '100%', overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                    <table style={{
                        width: '100%',
                        minWidth: 1100,
                        borderCollapse: 'collapse',
                        fontSize: 13
                    }}>
                        <thead>
                            <tr style={{
                                background: '#f9fafb',
                                borderBottom: '1px solid #e5e7eb'
                            }}>
                                <th style={{ padding: '14px 16px', textAlign: 'left', color: '#6b7280', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Product Name</th>
                                <th style={{ padding: '14px 16px', textAlign: 'left', color: '#6b7280', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>SKU</th>
                                <th style={{ padding: '14px 16px', textAlign: 'left', color: '#6b7280', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Category Name</th>
                                <th style={{ padding: '14px 16px', textAlign: 'left', color: '#6b7280', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>HSN Code</th>
                                <th style={{ padding: '14px 16px', textAlign: 'left', color: '#6b7280', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Barcode Number</th>
                                <th style={{ padding: '14px 16px', textAlign: 'left', color: '#6b7280', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>MRP</th>
                                <th style={{ padding: '14px 16px', textAlign: 'left', color: '#6b7280', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>SELLING PRICE</th>
                                <th style={{ padding: '14px 16px', textAlign: 'left', color: '#6b7280', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>GST</th>
                                <th style={{ padding: '14px 16px', textAlign: 'left', color: '#6b7280', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>EXPIRY DATE</th>
                                <th style={{ padding: '14px 16px', textAlign: 'center', color: '#6b7280', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>ACTIONS</th>
                            </tr>
                        </thead>

                        <tbody>
                            {loading && (
                                <tr>
                                    <td
                                        colSpan={10}
                                        style={{
                                            padding: 48,
                                            textAlign: 'center',
                                            color: '#9ca3af'
                                        }}
                                    >
                                        Loading products…
                                    </td>
                                </tr>
                            )}

                            {error && !loading && (
                                <tr>
                                    <td
                                        colSpan={10}
                                        style={{
                                            padding: 48,
                                            textAlign: 'center',
                                            color: '#ef4444'
                                        }}
                                    >
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                                            <span>⚠️ {error}</span>
                                            <button
                                                onClick={() => setRefreshTick(t => t + 1)}
                                                style={{
                                                    padding: '6px 14px',
                                                    background: '#6366f1',
                                                    color: '#fff',
                                                    border: 'none',
                                                    borderRadius: 6,
                                                    cursor: 'pointer',
                                                    fontSize: 12
                                                }}
                                            >
                                                Retry
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            )}

                            {!loading && !error && paginated.map(p => (
                                <tr
                                    key={p.id}
                                    style={{
                                        borderBottom: '1px solid #f3f4f6'
                                    }}
                                >
                                    <td style={{ padding: '12px 16px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                            {(() => {
                                                const rawImg = getProductImageUrl(p);
                                                const isBroken = Boolean(brokenImages.has(rawImg) || brokenImages.has(String(p.id)));
                                                const imgUrl = (!rawImg || isBroken) ? null : rawImg;

                                                return (
                                                    <div
                                                        role="button"
                                                        tabIndex={0}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            openImagePreview({
                                                                url: imgUrl,
                                                                name: p.name || 'Product Image',
                                                                sku: p.sku || ''
                                                            }, p.id);
                                                        }}
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Enter' || e.key === ' ') {
                                                                e.stopPropagation();
                                                                openImagePreview({
                                                                    url: imgUrl,
                                                                    name: p.name || 'Product Image',
                                                                    sku: p.sku || ''
                                                                }, p.id);
                                                            }
                                                        }}
                                                        className="prod-thumb-clickable"
                                                        title="Click to open product image gallery"
                                                        style={{
                                                            width: 50,
                                                            height: 50,
                                                            borderRadius: 10,
                                                            overflow: 'hidden',
                                                            cursor: 'pointer',
                                                            flexShrink: 0,
                                                            border: '1.5px solid #edf2f7',
                                                            background: '#ffffff',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            pointerEvents: 'auto',
                                                            position: 'relative',
                                                            userSelect: 'none',
                                                            padding: 2,
                                                            boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
                                                        }}
                                                    >
                                                        {imgUrl ? (
                                                            <img
                                                                src={imgUrl}
                                                                alt={p.name || 'Product'}
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    openImagePreview({ url: imgUrl, name: p.name || 'Product Image', sku: p.sku || '' }, p.id);
                                                                }}
                                                                onError={() => {
                                                                    setBrokenImages(prev => {
                                                                        const next = new Set(prev);
                                                                        next.add(imgUrl);
                                                                        if (p.id) next.add(String(p.id));
                                                                        return next;
                                                                    });
                                                                }}
                                                                style={{
                                                                    width: '100%', height: '100%', objectFit: 'contain',
                                                                    display: 'block', cursor: 'pointer', pointerEvents: 'auto'
                                                                }}
                                                            />
                                                        ) : (
                                                            <BsImage size={19} color="#cbd5e1" aria-label="No product image" />
                                                        )}
                                                    </div>
                                                );
                                            })()}
                                            <div>
                                                <div style={{ fontWeight: 600, color: '#111827', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                                    <span>{p.name}</span>
                                                    {p.featured && (
                                                        <span style={{
                                                            fontSize: 10,
                                                            background: '#fef3c7',
                                                            color: '#b45309',
                                                            padding: '1px 6px',
                                                            borderRadius: 12,
                                                            fontWeight: 700,
                                                            letterSpacing: '0.03em',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: 2
                                                        }}>
                                                            ⭐ FEATURED
                                                        </span>
                                                    )}
                                                </div>
                                                {p.brand ? (
                                                    <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 2 }}>
                                                        {p.brand}
                                                    </div>
                                                ) : null}
                                            </div>
                                        </div>
                                    </td>

                                    <td style={{
                                        padding: '12px 16px',
                                        color: '#111827',
                                        fontWeight: 600,
                                        whiteSpace: 'nowrap'
                                    }}>
                                        {p.sku && String(p.sku).trim() ? String(p.sku).trim() : '—'}
                                    </td>

                                    <td style={{ padding: '12px 16px' }}>
                                        <span
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                if (p.category && p.category !== '—') {
                                                    setSelectedCategory(p.category);
                                                    setPage(1);
                                                }
                                            }}
                                            title="Click to filter by this category"
                                            style={{
                                                padding: '4px 10px',
                                                borderRadius: 20,
                                                background:
                                                    String(selectedCategory || '').trim().toLowerCase() === String(p.category || '').trim().toLowerCase()
                                                        ? '#4f46e5'
                                                        : '#eef2ff',
                                                color:
                                                    String(selectedCategory || '').trim().toLowerCase() === String(p.category || '').trim().toLowerCase()
                                                        ? '#ffffff'
                                                        : '#6366f1',
                                                border:
                                                    String(selectedCategory || '').trim().toLowerCase() === String(p.category || '').trim().toLowerCase()
                                                        ? '1px solid #4f46e5'
                                                        : '1px solid transparent',
                                                fontSize: 11,
                                                fontWeight: 600,
                                                cursor: 'pointer',
                                                transition: 'all 0.15s ease',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: 4
                                            }}
                                        >
                                            {p.category && !/^\d+$/.test(String(p.category).trim()) && p.category !== '—'
                                                ? p.category
                                                : (categoryMap[p.category_id] || categoryMap[p.category] || (p.category && !/^\d+$/.test(String(p.category).trim()) ? p.category : '—'))}
                                        </span>
                                    </td>

                                    <td style={{
                                        padding: '12px 16px',
                                        color: '#4b5563',
                                        fontWeight: 500,
                                        whiteSpace: 'nowrap'
                                    }}>
                                        {(p.hsn_code || p.hsnCode || p.hsn) && String(p.hsn_code || p.hsnCode || p.hsn).trim()
                                            ? String(p.hsn_code || p.hsnCode || p.hsn).trim()
                                            : '—'}
                                    </td>

                                    <td style={{
                                        padding: '12px 16px',
                                        color: '#111827',
                                        fontWeight: 500,
                                        whiteSpace: 'nowrap'
                                    }}>
                                        {p.barcode ? (
                                            <span style={{ fontFamily: 'monospace', fontWeight: 600, color: '#111827' }}>
                                                {p.barcode}
                                            </span>
                                        ) : (
                                            <button
                                                type="button"
                                                disabled={generatingBarcodeId === p.id}
                                                onClick={async (e) => {
                                                    e.stopPropagation();
                                                    if (generatingBarcodeId === p.id) return;
                                                    setGeneratingBarcodeId(p.id);
                                                    try {
                                                        const res = await productService.generateBarcode(p.id, false);
                                                        const candidateBarcode = (
                                                            res?.data?.barcode ||
                                                            res?.data?.data?.barcode ||
                                                            res?.data?.product?.barcode ||
                                                            res?.barcode ||
                                                            (typeof res?.data === 'string' ? res.data : null)
                                                        );
                                                        if (candidateBarcode) {
                                                            setProducts(prev => prev.map(prod => prod.id === p.id ? { ...prod, barcode: candidateBarcode } : prod));
                                                            notificationService.success(`Barcode generated successfully: ${candidateBarcode}`);
                                                        }
                                                    } catch (err) {
                                                        console.error('Failed to generate barcode:', err);
                                                        const msg = err?.response?.data?.message ||
                                                            (typeof err?.response?.data?.detail === 'string' ? err?.response?.data?.detail : err?.response?.data?.detail?.message) ||
                                                            err?.message || 'Failed to generate barcode';
                                                        notificationService.error(`Failed to generate barcode: ${msg}`);
                                                    } finally {
                                                        setGeneratingBarcodeId(null);
                                                    }
                                                }}
                                                title="Generate barcode for this product"
                                                style={{
                                                    background: 'none',
                                                    border: 'none',
                                                    color: '#6366f1',
                                                    fontSize: 11,
                                                    fontWeight: 600,
                                                    cursor: generatingBarcodeId === p.id ? 'wait' : 'pointer',
                                                    textDecoration: 'underline',
                                                    padding: 0
                                                }}
                                            >
                                                {generatingBarcodeId === p.id ? 'Generating...' : '+ Generate'}
                                            </button>
                                        )}
                                    </td>

                                    <td style={{
                                        padding: '12px 16px',
                                        color: '#111827',
                                        fontWeight: 600,
                                        whiteSpace: 'nowrap'
                                    }}>
                                        {(p.mrp && Number(p.mrp) > 0) ? fmt(p.mrp) : (p.cost_price && Number(p.cost_price) > 0 ? fmt(p.cost_price) : '—')}
                                    </td>

                                    <td style={{
                                        padding: '12px 16px',
                                        color: '#111827',
                                        fontWeight: 600,
                                        whiteSpace: 'nowrap'
                                    }}>
                                        {fmt(p.sellingPrice ?? p.price ?? p.selling_price)}
                                    </td>

                                    <td style={{
                                        padding: '12px 16px',
                                        color: '#4b5563',
                                        fontWeight: 500,
                                        whiteSpace: 'nowrap'
                                    }}>
                                        {p.gst_rate !== null && p.gst_rate !== undefined
                                            ? `${Number(p.gst_rate)}%`
                                            : (p.tax_rate !== null && p.tax_rate !== undefined
                                                ? `${Number(p.tax_rate)}%`
                                                : (p.gst ? (String(p.gst).includes('%') ? p.gst : `${p.gst}%`) : '—'))}
                                    </td>

                                    <td style={{
                                        padding: '12px 16px',
                                        whiteSpace: 'nowrap'
                                    }}>
                                        {(() => {
                                            const badge = getExpiryBadge(p);
                                            if (!badge.text || badge.text === '—') {
                                                return <span style={{ color: '#9ca3af' }}>—</span>;
                                            }
                                            return (
                                                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                                    <span style={{ fontSize: 13, color: badge.isExpired ? '#dc2626' : '#374151', fontWeight: 500 }}>
                                                        {badge.text}
                                                    </span>
                                                    {badge.badge && (
                                                        <span style={{
                                                            fontSize: 10,
                                                            fontWeight: 600,
                                                            color: badge.color,
                                                            background: badge.bg,
                                                            border: `1px solid ${badge.border}`,
                                                            borderRadius: 4,
                                                            padding: '1px 5px',
                                                            display: 'inline-block',
                                                            width: 'fit-content'
                                                        }}>
                                                            {badge.isExpired ? '⚠️ ' : '⏳ '}
                                                            {badge.badge}
                                                        </span>
                                                    )}
                                                </div>
                                            );
                                        })()}
                                    </td>

                                    <td style={{
                                        padding: '12px 16px',
                                        textAlign: 'center'
                                    }}>
                                        <div style={{
                                            display: 'inline-flex',
                                            gap: 6,
                                            justifyContent: 'center',
                                            alignItems: 'center'
                                        }}>
                                            {showSoftDeleted ? (
                                                <>
                                                    <button
                                                        className="adm-btn-secondary"
                                                        style={{
                                                            width: 28,
                                                            height: 28,
                                                            padding: 0,
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            borderRadius: 6,
                                                            border: '1px solid #e5e7eb',
                                                            background: '#fff',
                                                            cursor: 'pointer'
                                                        }}
                                                        onClick={() => handleOpenViewModal(p)}
                                                        title="View Product Details"
                                                    >
                                                        <BsEye size={14} color="#4f46e5" />
                                                    </button>

                                                    {p.barcode && (
                                                        <button
                                                            className="adm-btn-secondary"
                                                            style={{
                                                                width: 28,
                                                                height: 28,
                                                                padding: 0,
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                borderRadius: 6,
                                                                border: '1px solid #e5e7eb',
                                                                background: '#fff',
                                                                cursor: downloadingBarcodeId === p.id ? 'wait' : 'pointer'
                                                            }}
                                                            disabled={downloadingBarcodeId === p.id}
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                handleDownloadBarcode(p);
                                                            }}
                                                            title="Download Barcode"
                                                        >
                                                            <BsDownload size={13} color="#4f46e5" />
                                                        </button>
                                                    )}
                                                    {(productPermissions.canDelete || productPermissions.canEdit) && (
                                                        <button
                                                            className="adm-btn-secondary"
                                                            style={{
                                                                padding: '0 10px',
                                                                height: 28,
                                                                borderRadius: 6,
                                                                border: '1px solid #10b981',
                                                                background: '#ecfdf5',
                                                                color: '#059669',
                                                                fontSize: 12,
                                                                fontWeight: 600,
                                                                cursor: deletingId === p.id ? 'wait' : 'pointer',
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: 4
                                                            }}
                                                            onClick={() => handleRestoreProduct(p)}
                                                            disabled={deletingId === p.id}
                                                            title="Restore expired product to active list"
                                                        >
                                                            <BsArrowCounterclockwise size={13} />
                                                            Restore
                                                        </button>
                                                    )}
                                                </>
                                            ) : (
                                                <>
                                                    <button
                                                        className="adm-btn-secondary"
                                                        style={{
                                                            width: 28,
                                                            height: 28,
                                                            padding: 0,
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            borderRadius: 6,
                                                            border: '1px solid #e5e7eb',
                                                            background: '#fff',
                                                            cursor: 'pointer'
                                                        }}
                                                        onClick={() => handleOpenViewModal(p)}
                                                        title="View Product Details"
                                                    >
                                                        <BsEye size={14} color="#4f46e5" />
                                                    </button>

                                                    {productPermissions.canEdit && (
                                                        <button
                                                            className="adm-btn-secondary"
                                                            style={{
                                                                width: 28,
                                                                height: 28,
                                                                padding: 0,
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                borderRadius: 6,
                                                                border: '1px solid #e5e7eb',
                                                                background: '#fff',
                                                                cursor: p.is_expired ? 'not-allowed' : (togglingId === p.id ? 'wait' : 'pointer'),
                                                                opacity: p.is_expired ? 0.7 : 1
                                                            }}
                                                            onClick={() => toggleStatus(p)}
                                                            disabled={togglingId === p.id || p.is_expired}
                                                            title={
                                                                p.is_expired
                                                                    ? "Expired (Product has expired — Inactive)"
                                                                    : (p.status ? "Active (Click to deactivate)" : "Inactive (Click to activate)")
                                                            }
                                                        >
                                                            {p.is_expired ? (
                                                                <BsToggleOff size={16} color="#ef4444" />
                                                            ) : p.status ? (
                                                                <BsToggleOn size={16} color="#10b981" />
                                                            ) : (
                                                                <BsToggleOff size={16} color="#9ca3af" />
                                                            )}
                                                        </button>
                                                    )}

                                                    {productPermissions.canEdit && (
                                                        <button
                                                            className="adm-btn-secondary"
                                                            style={{
                                                                width: 28,
                                                                height: 28,
                                                                padding: 0,
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                borderRadius: 6,
                                                                border: '1px solid #e5e7eb',
                                                                background: '#fff',
                                                                cursor: 'pointer'
                                                            }}
                                                            onClick={() => handleOpenEditModal(p)}
                                                            title="Edit"
                                                        >
                                                            <BsPencilFill size={13} color="#6366f1" />
                                                        </button>
                                                    )}

                                                    {productPermissions.canDelete && (
                                                        <button
                                                            className="adm-btn-secondary"
                                                            style={{
                                                                width: 28,
                                                                height: 28,
                                                                padding: 0,
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                borderRadius: 6,
                                                                border: p.is_expired ? '1px solid #fca5a5' : '1px solid #e5e7eb',
                                                                background: p.is_expired ? '#fef2f2' : '#fff',
                                                                cursor: deletingId === p.id ? 'wait' : 'pointer'
                                                            }}
                                                            onClick={() => p.is_expired ? handleSoftDelete(p) : handleDelete(p.id)}
                                                            disabled={deletingId === p.id}
                                                            title={p.is_expired ? "Soft Delete Expired Product (Archive safely)" : "Delete"}
                                                        >
                                                            <BsTrashFill size={13} color="#ef4444" />
                                                        </button>
                                                    )}
                                                </>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}

                            {!loading && !error && paginated.length === 0 && (
                                <tr>
                                    <td
                                        colSpan={10}
                                        style={{
                                            padding: 48,
                                            textAlign: 'center',
                                            color: '#9ca3af',
                                            fontSize: 14
                                        }}
                                    >
                                        {showSoftDeleted
                                            ? 'No soft-deleted expired products found'
                                            : search.trim()
                                                ? `No products found matching "${search.trim()}"`
                                                : 'No products found'}
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* 6. PAGINATION */}
                {totalCount > 0 && (
                    <Pagination
                        page={page}
                        totalPages={totalPages}
                        totalItems={totalCount}
                        pageSize={pageSize}
                        onPageChange={setPage}
                        onPageSizeChange={(sz) => {
                            setPageSize(sz);
                            setPage(1);
                        }}
                        pageSizeOptions={[10, 20, 50, 100]}
                        itemLabel="records"
                    />
                )}
            </div>
            {modalMode && (
                <ProductFormModal
                    key={modalMode === 'add' ? `add-product-${addModalKey}` : `edit-product-${selectedProductId ?? selectedProduct?.id ?? ''}`}
                    mode={modalMode}
                    product={modalMode === 'edit' ? selectedProduct : null}
                    existingProducts={products}
                    categories={categories}
                    onClose={handleCloseModal}
                    onSave={handleSave}
                />
            )}

            {viewProduct && (
                <ProductDetailsModal
                    product={viewProduct}
                    categories={categories}
                    onClose={() => setViewProduct(null)}
                    onEdit={productPermissions.canEdit ? ((prod) => {
                        setViewProduct(null);
                        handleOpenEditModal(prod);
                    }) : undefined}
                />
            )}

            {showVariantModal && (
                <ProductVariantModal
                    isOpen={showVariantModal}
                    onClose={() => setShowVariantModal(false)}
                    products={products}
                    onRefresh={() => setRefreshTick(t => t + 1)}
                    canCreate={productPermissions.canCreate}
                    canEdit={productPermissions.canEdit}
                    canDelete={productPermissions.canDelete}
                />
            )}

            {/* 6. PROFESSIONAL PRODUCT IMAGE GALLERY MODAL */}
            {galleryModalOpen && galleryProduct && (
                <div
                    className="ec-modal-overlay"
                    style={{
                        zIndex: 3500,
                        background: 'rgba(15, 23, 42, 0.82)',
                        backdropFilter: 'blur(6px)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 20
                    }}
                    onClick={closeProductGallery}
                >
                    <div
                        style={{
                            position: 'relative',
                            maxWidth: 840,
                            width: '100%',
                            maxHeight: '92vh',
                            background: '#ffffff',
                            borderRadius: 16,
                            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.4)',
                            display: 'flex',
                            flexDirection: 'column',
                            overflow: 'hidden'
                        }}
                        onClick={e => e.stopPropagation()}
                    >
                        {/* Gallery Header */}
                        <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '16px 20px',
                            borderBottom: '1px solid #e2e8f0',
                            background: '#f8fafc'
                        }}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
                                    {galleryProduct.name}
                                </h3>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 3, fontSize: 12, color: '#64748b' }}>
                                    {galleryProduct.sku && (
                                        <span style={{ fontFamily: 'monospace', fontWeight: 600, color: '#334155' }}>
                                            SKU: {galleryProduct.sku}
                                        </span>
                                    )}
                                    {galleryProduct.category_name && (
                                        <span>• {galleryProduct.category_name}</span>
                                    )}
                                </div>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                {galleryImages.length > 0 && (
                                    <div style={{
                                        fontSize: 12,
                                        fontWeight: 600,
                                        color: '#334155',
                                        background: '#e2e8f0',
                                        padding: '4px 10px',
                                        borderRadius: 12
                                    }}>
                                        Image {galleryActiveIndex + 1} of {galleryImages.length}
                                    </div>
                                )}
                                <button
                                    onClick={closeProductGallery}
                                    style={{
                                        background: '#e2e8f0',
                                        border: 'none',
                                        borderRadius: '50%',
                                        width: 32,
                                        height: 32,
                                        display: 'grid',
                                        placeItems: 'center',
                                        cursor: 'pointer',
                                        color: '#334155',
                                        fontSize: 14,
                                        fontWeight: 700
                                    }}
                                    title="Close Gallery (Esc)"
                                >
                                    ✕
                                </button>
                            </div>
                        </div>

                        {/* Large Preview Display Area */}
                        <div style={{
                            position: 'relative',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            minHeight: 380,
                            maxHeight: '62vh',
                            background: '#0f172a',
                            overflow: 'hidden'
                        }}>
                            {galleryLoading ? (
                                <div style={{ textAlign: 'center', color: '#94a3b8' }}>
                                    <div style={{ fontSize: 13, fontWeight: 500 }}>Loading product gallery...</div>
                                </div>
                            ) : galleryImages.length === 0 ? (
                                <div style={{ textAlign: 'center', color: '#94a3b8', padding: 40 }}>
                                    <BsImage size={56} color="#64748b" style={{ marginBottom: 14 }} />
                                    <h4 style={{ margin: 0, fontSize: 16, color: '#f1f5f9', fontWeight: 600 }}>
                                        No Images Available
                                    </h4>
                                    <p style={{ margin: '6px 0 0', fontSize: 13, color: '#94a3b8', maxWidth: 320 }}>
                                        No images have been uploaded for this product yet.
                                    </p>
                                </div>
                            ) : (
                                <>
                                    {/* Primary Badge */}
                                    {galleryImages[galleryActiveIndex]?.isPrimary && (
                                        <div style={{
                                            position: 'absolute',
                                            top: 16,
                                            left: 16,
                                            background: '#6366f1',
                                            color: '#ffffff',
                                            fontSize: 11,
                                            fontWeight: 700,
                                            padding: '4px 10px',
                                            borderRadius: 6,
                                            zIndex: 10,
                                            boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
                                            letterSpacing: '0.04em',
                                            textTransform: 'uppercase'
                                        }}>
                                            Primary Image
                                        </div>
                                    )}

                                    {/* Large Image Preview */}
                                    <img
                                        src={galleryImages[galleryActiveIndex]?.url}
                                        alt={`${galleryProduct.name} - ${galleryActiveIndex + 1}`}
                                        style={{
                                            maxWidth: '100%',
                                            maxHeight: '62vh',
                                            objectFit: 'contain',
                                            display: 'block'
                                        }}
                                    />

                                    {/* Prev / Next Navigation Controls */}
                                    {galleryImages.length > 1 && (
                                        <>
                                            <button
                                                type="button"
                                                onClick={handleGalleryPrev}
                                                style={{
                                                    position: 'absolute',
                                                    left: 14,
                                                    top: '50%',
                                                    transform: 'translateY(-50%)',
                                                    background: 'rgba(15, 23, 42, 0.7)',
                                                    border: '1px solid rgba(255, 255, 255, 0.25)',
                                                    color: '#ffffff',
                                                    width: 42,
                                                    height: 42,
                                                    borderRadius: '50%',
                                                    display: 'grid',
                                                    placeItems: 'center',
                                                    cursor: 'pointer',
                                                    zIndex: 10,
                                                    transition: 'all 0.15s ease'
                                                }}
                                                title="Previous Image (Left Arrow)"
                                            >
                                                <BsChevronLeft size={18} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handleGalleryNext}
                                                style={{
                                                    position: 'absolute',
                                                    right: 14,
                                                    top: '50%',
                                                    transform: 'translateY(-50%)',
                                                    background: 'rgba(15, 23, 42, 0.7)',
                                                    border: '1px solid rgba(255, 255, 255, 0.25)',
                                                    color: '#ffffff',
                                                    width: 42,
                                                    height: 42,
                                                    borderRadius: '50%',
                                                    display: 'grid',
                                                    placeItems: 'center',
                                                    cursor: 'pointer',
                                                    zIndex: 10,
                                                    transition: 'all 0.15s ease'
                                                }}
                                                title="Next Image (Right Arrow)"
                                            >
                                                <BsChevronRight size={18} />
                                            </button>
                                        </>
                                    )}
                                </>
                            )}
                        </div>

                        {/* Bottom Thumbnail Strip */}
                        {galleryImages.length > 1 && (
                            <div style={{
                                padding: '12px 16px',
                                background: '#f8fafc',
                                borderTop: '1px solid #e2e8f0',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 10,
                                overflowX: 'auto',
                                WebkitOverflowScrolling: 'touch'
                            }}>
                                {galleryImages.map((img, idx) => (
                                    <div
                                        key={img.id || idx}
                                        onClick={() => setGalleryActiveIndex(idx)}
                                        style={{
                                            width: 56,
                                            height: 56,
                                            borderRadius: 8,
                                            overflow: 'hidden',
                                            cursor: 'pointer',
                                            flexShrink: 0,
                                            border: galleryActiveIndex === idx ? '2.5px solid #6366f1' : '1px solid #cbd5e1',
                                            opacity: galleryActiveIndex === idx ? 1 : 0.65,
                                            transform: galleryActiveIndex === idx ? 'scale(1.05)' : 'scale(1)',
                                            transition: 'all 0.15s ease',
                                            background: '#ffffff',
                                            display: 'grid',
                                            placeItems: 'center'
                                        }}
                                        title={`View image ${idx + 1}`}
                                    >
                                        <img
                                            src={img.url}
                                            alt={`Thumbnail ${idx + 1}`}
                                            style={{
                                                width: '100%',
                                                height: '100%',
                                                objectFit: 'cover'
                                            }}
                                        />
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </PageContainer>
    );
};
export default Products;
