import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import apiClient from '../../services/api';
import { getInvoices } from '../../services/billingService';
import productService from '../../services/product';
import { generateBarcodeDataUrl, generateBarcodeLabelsPDF, downloadBarcodeImage, generateBarcodeSVG, generateLabelSVG, downloadBarcodeSVG, downloadLabelSVG, downloadBlob } from './barcodeUtils';
import { getWarehouses, getWarehouseDashboard, getWarehouseById, createWarehouse, updateWarehouse, getWarehouseStatus, updateWarehouseStatus, deleteWarehouse, getWarehouseTransfers, getWarehouseStock, getWarehouseBlockingProducts } from '../../api/warehouseApi';
import { warehouseService } from '../../services/warehouseService';
import userService from '../../services/userService';
import { listStores, transferStock } from '../../services/inventoryService';
import grnService, { createGRN, getGRNs, getGRNList, getGRNById, getGRNDetails, getGRNStats, getGRNByNumber, exportGRNs, exportGRN, updateGRN, deleteGRN, qualityCheckGRN, submitGRNQualityCheck, performGRNQualityCheck, receiveGRN, rejectGRN, getGRNHistory, downloadGRNPdf, previewGRNPdf, downloadGRNCsv, getGRNPrintSlip } from '../../services/grnService';
import { getPurchaseOrders, getPurchaseOrder } from '../../api/purchaseOrdersApi';
import { listSuppliers } from '../../api/supplierApi';
import PurchaseOrderReturns from '../PurchaseOrderReturns';
import TransferStockModal from '../../components/TransferStockModel';
import './Warehouse.css';
import './StoreTransfers.css';
import { getStoreTransfers, getStoreTransfersSummary, getStoreTransferById, approveStoreTransfer, rejectStoreTransfer, dispatchStoreTransfer, receiveStoreTransfer, receiveStoreTransferWithDiscrepancy, checkStoreActiveStatus } from '../../services/storeTransferService';
import notificationService from '../../utils/notificationService';
import { getSelectedStoreId, useStore } from '../../context/StoreContext';
import '../../components/Common/PageComponents.css';
import '../../components/Categories/CategoryCards.css';
import {
    PageContainer,
    PageHeader,
    KpiGrid,
    KpiCard,
    SectionCard,
    SearchInput,
    StatusBadge,
    Pagination,
} from '../../components/Common/PageComponents';
import {
    BsSearch, BsPlus, BsDownload, BsFilter, BsCheckCircleFill, BsClockHistory,
    BsXCircleFill, BsPrinter, BsUpcScan, BsBuildings, BsTruck, BsArrowRepeat,
    BsArrowLeftRight, BsAwardFill, BsShieldLock, BsMegaphone, BsChatDots,
    BsStars, BsPlug, BsDisplay, BsCashStack, BsArrowReturnLeft, BsReceiptCutoff,
    BsCreditCard2Front, BsBoxSeam, BsSend, BsGear, BsTag, BsExclamationTriangle, BsImage,
    BsTrash, BsShop, BsChevronLeft, BsChevronRight, BsX, BsEye, BsCheckCircle, BsXCircle,
    BsChevronDown, BsChevronUp, BsActivity, BsTable, BsPencilFill, BsTrashFill, BsPlusCircle,
    BsFileEarmarkPdf, BsShieldCheck, BsClipboardData, BsCalendarCheck, BsFunnel, BsGeoAlt
} from 'react-icons/bs';


/* Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
   Shared Module Header & Wrapper — Standardized against Dashboard
Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ */


const ModuleContainer = ({ title, subtitle, icon, actionBtn, children }) => (
    <PageContainer>
        <PageHeader
            title={title}
            subtitle={subtitle}
            icon={icon}
            actions={actionBtn}
        />
        {children}
    </PageContainer>
);

const StatCard = ({ label, value, sub, color = '#6366f1' }) => {
    const isValueBox = label === "Total Stock Value" || (typeof value === "string" && value.includes("₹"));
    const dynamicFontSize = isValueBox
        ? (String(value).length >= 14 ? 18 : String(value).length >= 11 ? 20 : 22)
        : undefined;

    return (
        <KpiCard
            title={label}
            value={dynamicFontSize ? <span style={{ fontSize: dynamicFontSize }}>{value}</span> : value}
            subtitle={sub}
            accentColor={color}
            tooltip={typeof value === 'string' || typeof value === 'number' ? String(value) : undefined}
        />
    );
};

/* Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
   1. BILLING & GST: Returns & Refunds
Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ */


/* Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
   1. BILLING & GST: Returns & Refunds
Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ */


export { ReturnsRefundsPage } from '../ReturnsRefunds';

/* Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
   2. BILLING & GST: Credit Notes
Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ */
export { CreditNotesPage } from '../CreditNotes';

/* Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
   3. BILLING & GST: Payments
Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ */
export { BillingPaymentsPage } from '../Payments';

/* Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
   4. PRODUCTS: Barcode
Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ */
export const BarcodePage = () => {
    // Product data & search state
    const [products, setProducts] = useState([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedProduct, setSelectedProduct] = useState(null);
    const [showDropdown, setShowDropdown] = useState(false);
    const [isLoadingProducts, setIsLoadingProducts] = useState(false);

    // Form controls
    const [barcodeStandard, setBarcodeStandard] = useState('EAN-13 (Standard Retail)');
    const [labelSize, setLabelSize] = useState('50mm x 25mm (Thermal)');
    const [copies, setCopies] = useState('20');
    const [barcodeSellingPrice, setBarcodeSellingPrice] = useState('');
    const [barcodeCostPrice, setBarcodeCostPrice] = useState('');
    const [priceErrors, setPriceErrors] = useState({});

    // Generated label data from backend (GET /api/v1/products/{product_id}/barcode-label)
    const [backendLabel, setBackendLabel] = useState(null);

    // Action & status states
    const [isGenerating, setIsGenerating] = useState(false);
    const [isPreviewing, setIsPreviewing] = useState(false);
    const [isDownloading, setIsDownloading] = useState(false);
    const [isDownloadingBarcode, setIsDownloadingBarcode] = useState(false);
    const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
    const [isPrinting, setIsPrinting] = useState(false);
    const [statusMessage, setStatusMessage] = useState(null);

    const searchRef = useRef(null);
    const downloadMenuRef = useRef(null);

    // Close search & download dropdowns on outside click or Escape key
    useEffect(() => {
        const handleClickOutside = (e) => {
            if (searchRef.current && !searchRef.current.contains(e.target)) {
                setShowDropdown(false);
            }
            if (downloadMenuRef.current && !downloadMenuRef.current.contains(e.target)) {
                setDownloadMenuOpen(false);
            }
        };
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                setShowDropdown(false);
                setDownloadMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, []);

    // Helper to fetch latest product details and existing label from backend
    const fetchLatestProductData = async (productId) => {
        try {
            // GET /api/v1/products/{product_id}
            const res = await productService.getById(productId);
            const freshProd = res?.data?.product || res?.data?.data || res?.data || null;
            if (freshProd) {
                setSelectedProduct(freshProd);
                // If product already has a barcode, fetch its printable label
                if (freshProd.barcode) {
                    try {
                        const labelRes = await productService.getBarcodeLabel(freshProd.id, 'json');
                        const labelData = labelRes?.data?.data || labelRes?.data || labelRes;
                        setBackendLabel(labelData);
                    } catch {
                        setBackendLabel(null);
                    }
                } else {
                    setBackendLabel(null);
                }
                return freshProd;
            }
        } catch (err) {
            console.error('Failed to fetch latest product details:', err);
        }
        return null;
    };

    // Load initial products from backend
    useEffect(() => {
        let mounted = true;
        const loadInitialProducts = async () => {
            setIsLoadingProducts(true);
            try {
                const res = await productService.getAll(1, 100, true);
                const list = Array.isArray(res?.data)
                    ? res.data
                    : Array.isArray(res?.data?.items)
                        ? res.data.items
                        : Array.isArray(res?.items)
                            ? res.items
                            : [];
                if (mounted) {
                    setProducts(list);
                    if (list.length > 0) {
                        setSelectedProduct(list[0]);
                        setSearchQuery(list[0].name ? `${list[0].name}${list[0].sku ? ` (${list[0].sku})` : ''}` : '');
                        // Fetch latest product details from backend
                        fetchLatestProductData(list[0].id);
                    }
                }
            } catch (err) {
                console.error('Failed to load products for barcode management:', err);
            } finally {
                if (mounted) setIsLoadingProducts(false);
            }
        };
        loadInitialProducts();
        return () => { mounted = false; };
    }, []);

    // Filter products based on search input
    const searchResults = useMemo(() => {
        const q = (searchQuery || '').trim().toLowerCase();
        if (!q) return products.slice(0, 8);
        return products.filter(p =>
            (p.name || '').toLowerCase().includes(q) ||
            (p.sku || '').toLowerCase().includes(q) ||
            (p.barcode || '').toLowerCase().includes(q)
        ).slice(0, 10);
    }, [products, searchQuery]);

    // Handle product selection
    const handleSelectProduct = async (prod) => {
        setSelectedProduct(prod);
        setBackendLabel(null);
        setSearchQuery(prod.name ? `${prod.name}${prod.sku ? ` (${prod.sku})` : ''}` : '');
        setShowDropdown(false);
        setStatusMessage(null);
        setPriceErrors({});
        setBarcodeSellingPrice(prod.selling_price ?? prod.price ?? '');
        setBarcodeCostPrice(prod.cost_price ?? prod.cost ?? '');
        // Immediately retrieve latest product details via GET /api/v1/products/{product_id}
        const freshProd = await fetchLatestProductData(prod.id);
        if (freshProd) {
            setBarcodeSellingPrice(freshProd.selling_price ?? freshProd.price ?? prod.selling_price ?? prod.price ?? '');
            setBarcodeCostPrice(freshProd.cost_price ?? freshProd.cost ?? prod.cost_price ?? prod.cost ?? '');
        }
    };

    const validateBarcodePrices = () => {
        const nextErrors = {};
        if (barcodeSellingPrice === '' || barcodeSellingPrice === null || barcodeSellingPrice === undefined || isNaN(Number(barcodeSellingPrice)) || Number(barcodeSellingPrice) <= 0) {
            nextErrors.sellingPrice = 'Selling Price is required and must be greater than 0.';
        }
        if (barcodeCostPrice === '' || barcodeCostPrice === null || barcodeCostPrice === undefined || isNaN(Number(barcodeCostPrice)) || Number(barcodeCostPrice) <= 0) {
            nextErrors.costPrice = 'Cost Price is required and must be greater than 0.';
        }
        setPriceErrors(nextErrors);
        if (Object.keys(nextErrors).length > 0) {
            const msg = 'Selling Price and Cost Price are required.';
            setStatusMessage({ type: 'error', text: msg });
            notificationService.error(msg);
            return false;
        }
        return true;
    };

    // 1. Generate Barcode (POST /api/v1/products/{id}/generate-barcode) - Independent (Issue 14)
    const handleGenerateBarcodeOnly = async () => {
        if (!selectedProduct) {
            setStatusMessage({ type: 'error', text: 'Please select a product first.' });
            return;
        }
        if (!validateBarcodePrices()) return;

        setIsGenerating(true);
        setStatusMessage(null);

        try {
            // Step 1: Retrieve latest product details via GET /api/v1/products/{product_id}
            let currentProd = selectedProduct;
            try {
                const freshRes = await productService.getById(selectedProduct.id);
                if (freshRes?.data) {
                    currentProd = freshRes.data?.product || freshRes.data;
                    setSelectedProduct(currentProd);
                }
            } catch (fetchErr) {
                console.warn('Could not refresh product details before generation:', fetchErr);
            }

            // Step 2: Call POST /api/v1/products/{product_id}/generate-barcode
            let generatedBarcode = currentProd.barcode;
            try {
                const genRes = await productService.generateBarcode(currentProd.id, true);
                const candidateBarcode = (
                    genRes?.data?.barcode ||
                    genRes?.data?.data?.barcode ||
                    genRes?.data?.product?.barcode ||
                    genRes?.barcode ||
                    (typeof genRes?.data === 'string' ? genRes.data : null)
                );
                if (candidateBarcode && typeof candidateBarcode === 'string') {
                    generatedBarcode = candidateBarcode;
                }
            } catch (genErr) {
                // If 409 Conflict, barcode already exists; fallback without overwrite
                if (genErr?.response?.status === 409 && currentProd.barcode) {
                    generatedBarcode = currentProd.barcode;
                } else {
                    throw genErr;
                }
            }

            if (generatedBarcode && typeof generatedBarcode === 'string') {
                currentProd = { ...currentProd, barcode: generatedBarcode };
                setSelectedProduct(currentProd);
                setProducts(prev => prev.map(p => p.id === currentProd.id ? { ...p, barcode: generatedBarcode } : p));
            }

            const successText = `Barcode successfully generated: ${generatedBarcode || currentProd.barcode || ''} for ${currentProd.name}!`;
            setStatusMessage({
                type: 'success',
                text: successText
            });
            notificationService.success(successText);
        } catch (err) {
            console.error('Failed to generate barcode on server:', err);
            const msg = err?.response?.data?.message ||
                (typeof err?.response?.data?.detail === 'string' ? err?.response?.data?.detail : err?.response?.data?.detail?.message) ||
                'Failed to generate barcode on server. Please try again.';
            setStatusMessage({ type: 'error', text: msg });
            notificationService.error(msg);
        } finally {
            setIsGenerating(false);
        }
    };

    // 2. Preview Label (GET /api/v1/products/{id}/barcode-label?mode=json) - Independent (Issue 14)
    const handlePreviewBarcodeOnly = async () => {
        if (!selectedProduct) {
            setStatusMessage({ type: 'error', text: 'Please select a product first.' });
            return;
        }

        setIsPreviewing(true);
        setStatusMessage(null);

        try {
            // Retrieve GET /api/v1/products/{product_id}/barcode-label?mode=json without re-generating barcode
            let labelData = null;
            try {
                const labelRes = await productService.getBarcodeLabel(selectedProduct.id, 'json');
                labelData = labelRes?.data?.data || labelRes?.data || labelRes;
            } catch (labelErr) {
                console.warn('Could not retrieve barcode label sticker data:', labelErr);
            }

            if (labelData && typeof labelData === 'object') {
                setBackendLabel(labelData);
                const serverBarcode = labelData?.barcode || labelData?.data?.barcode;
                if (serverBarcode && typeof serverBarcode === 'string' && serverBarcode !== selectedProduct.barcode) {
                    setSelectedProduct(prev => ({ ...prev, barcode: serverBarcode }));
                    setProducts(prev => prev.map(p => p.id === selectedProduct.id ? { ...p, barcode: serverBarcode } : p));
                }
            }

            const previewText = `Preview updated for ${selectedProduct.name} (Barcode: ${labelData?.barcode || selectedProduct.barcode || 'Generated'})`;
            setStatusMessage({
                type: 'success',
                text: previewText
            });
            notificationService.success(previewText);
        } catch (err) {
            console.error('Failed to load barcode preview:', err);
            const infoText = `Preview rendered locally for ${selectedProduct.name}.`;
            setStatusMessage({
                type: 'info',
                text: infoText
            });
            notificationService.info(infoText);
        } finally {
            setIsPreviewing(false);
        }
    };

    // 2. Download Barcode standalone image (PNG via backend endpoint or canvas fallback)
    const handleDownloadBarcode = async () => {
        setDownloadMenuOpen(false);
        if (!selectedProduct) {
            const msg = 'Please select a product first.';
            setStatusMessage({ type: 'error', text: msg });
            notificationService.error(msg);
            return;
        }
        if (!previewBarcodeNumber) {
            const msg = 'No barcode has been generated for this product yet. Click "Generate & Preview Labels" first.';
            setStatusMessage({ type: 'error', text: msg });
            notificationService.error(msg);
            return;
        }

        const fileId = selectedProduct.sku ? String(selectedProduct.sku).replace(/[^a-zA-Z0-9_-]/g, '_') : selectedProduct.id;
        const filename = `barcode-${fileId}-${previewBarcodeNumber}.png`;

        setIsDownloadingBarcode(true);
        try {
            // Use backend standalone barcode PNG endpoint for EAN-13 (GET /api/v1/products/{id}/barcode/download)
            if (!isCode128 && !isQR) {
                try {
                    const blobRes = await productService.downloadBarcodePng(selectedProduct.id);
                    const blobData = blobRes?.data || blobRes;
                    if (blobData instanceof Blob && blobData.size > 0) {
                        downloadBlob(blobData, filename);
                        const okText = `Downloaded barcode PNG: ${filename}`;
                        setStatusMessage({ type: 'success', text: okText });
                        notificationService.success(okText);
                        return;
                    }
                } catch (serverErr) {
                    console.warn('Server barcode PNG download fallback to rendered barcode graphic:', serverErr);
                }
            }

            if (previewBarcodeImg) {
                const success = downloadBarcodeImage(previewBarcodeImg, filename);
                if (success) {
                    const okText = `Downloaded barcode PNG: ${filename}`;
                    setStatusMessage({ type: 'success', text: okText });
                    notificationService.success(okText);
                } else {
                    throw new Error('Failed to trigger PNG download.');
                }
            } else {
                throw new Error('No barcode graphic available to download.');
            }
        } catch (err) {
            const errMsg = err?.message || 'Failed to download barcode PNG.';
            setStatusMessage({ type: 'error', text: errMsg });
            notificationService.error(errMsg);
        } finally {
            setIsDownloadingBarcode(false);
        }
    };

    // Download standalone barcode vector SVG
    const handleDownloadBarcodeSVG = () => {
        setDownloadMenuOpen(false);
        if (!selectedProduct) {
            const msg = 'Please select a product first.';
            setStatusMessage({ type: 'error', text: msg });
            notificationService.error(msg);
            return;
        }
        if (!previewBarcodeNumber) {
            const msg = 'No barcode has been generated for this product yet. Click "Generate & Preview Labels" first.';
            setStatusMessage({ type: 'error', text: msg });
            notificationService.error(msg);
            return;
        }

        setIsDownloadingBarcode(true);
        try {
            const fileId = selectedProduct.sku ? String(selectedProduct.sku).replace(/[^a-zA-Z0-9_-]/g, '_') : selectedProduct.id;
            const filename = `barcode-${fileId}-${previewBarcodeNumber}.svg`;
            const svgString = generateBarcodeSVG(previewBarcodeNumber, barcodeStandard);
            const ok = downloadBarcodeSVG(svgString, filename);
            if (!ok) throw new Error('Failed to download barcode SVG.');
            const okText = `Downloaded vector barcode SVG: ${filename}`;
            setStatusMessage({ type: 'success', text: okText });
            notificationService.success(okText);
        } catch (err) {
            const errMsg = err?.message || 'Failed to generate barcode SVG.';
            setStatusMessage({ type: 'error', text: errMsg });
            notificationService.error(errMsg);
        } finally {
            setIsDownloadingBarcode(false);
        }
    };

    // Download complete label vector SVG
    const handleDownloadLabelSVG = () => {
        setDownloadMenuOpen(false);
        if (!selectedProduct) {
            const msg = 'Please select a product first.';
            setStatusMessage({ type: 'error', text: msg });
            notificationService.error(msg);
            return;
        }
        if (!previewBarcodeNumber) {
            const msg = 'No barcode has been generated for this product yet. Click "Generate & Preview Labels" first.';
            setStatusMessage({ type: 'error', text: msg });
            notificationService.error(msg);
            return;
        }

        setIsDownloadingBarcode(true);
        try {
            const fileId = selectedProduct.sku ? String(selectedProduct.sku).replace(/[^a-zA-Z0-9_-]/g, '_') : selectedProduct.id;
            const filename = `barcode-label-${fileId}-${previewBarcodeNumber}.svg`;
            const svgString = generateLabelSVG({
                product: {
                    ...selectedProduct,
                    name: previewProductName,
                    sku: cleanSku
                },
                barcode: previewBarcodeNumber,
                storeName: previewStore,
                mrp: rawPrice,
                priceLabel,
                barcodeStandard
            });
            const ok = downloadLabelSVG(svgString, filename);
            if (!ok) throw new Error('Failed to download barcode label SVG.');
            const okText = `Downloaded vector barcode label sticker SVG: ${filename}`;
            setStatusMessage({ type: 'success', text: okText });
            notificationService.success(okText);
        } catch (err) {
            const errMsg = err?.message || 'Failed to generate label SVG.';
            setStatusMessage({ type: 'error', text: errMsg });
            notificationService.error(errMsg);
        } finally {
            setIsDownloadingBarcode(false);
        }
    };

    // 3. Download Barcode Labels via Backend API (GET /api/v1/products/{product_id}/barcode-label?mode=download)
    const handleDownloadLabel = async () => {
        if (!selectedProduct) {
            setStatusMessage({ type: 'error', text: 'Please select a product to download barcode labels.' });
            return;
        }
        if (!previewBarcodeNumber) {
            setStatusMessage({ type: 'error', text: 'No barcode has been generated for this product yet. Click "Generate" first.' });
            return;
        }
        if (!validateBarcodePrices()) return;

        const cleanCopies = parseInt(copies, 10);
        if (isNaN(cleanCopies) || cleanCopies <= 0) {
            setStatusMessage({ type: 'error', text: 'Please enter a valid positive number of copies (at least 1).' });
            return;
        }

        setIsDownloading(true);
        setStatusMessage(null);

        try {
            const rawSku = (backendLabel?.sku || selectedProduct?.sku || '').trim();
            let cleanSku = rawSku;
            while (/^SKU[:\s-]+\s*SKU[:\s-]/i.test(cleanSku)) {
                cleanSku = cleanSku.replace(/^SKU[:\s-]+\s*/i, '');
            }

            const res = await productService.getBarcodeLabel(selectedProduct.id, 'download');
            const blobData = res?.data ?? res;
            const contentType = res?.headers?.['content-type'] || blobData?.type || '';
            const disposition = res?.headers?.['content-disposition'] || '';
            const match = disposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
            const defaultExt = contentType.includes('pdf') ? 'pdf' : 'png';
            const filename = match?.[1] || `barcode-label-${cleanSku || selectedProduct.id}.${defaultExt}`;

            if (blobData instanceof Blob && blobData.size > 0) {
                downloadBlob(blobData, filename);
                const okMsg = `Downloaded barcode label (${filename}).`;
                setStatusMessage({ type: 'success', text: okMsg });
                notificationService.success(okMsg);
            } else {
                throw new Error('Empty label file received from server.');
            }
        } catch (err) {
            console.error('Download error:', err);
            const errMsg = err?.response?.data?.detail || err?.response?.data?.message || err?.message || 'Failed to download barcode label from server.';
            setStatusMessage({ type: 'error', text: errMsg });
            notificationService.error(errMsg);
        } finally {
            setIsDownloading(false);
        }
    };

    // 4. Print Barcode Labels (Single or Batch)
    const handlePrintWithCopies = (copiesToPrint = null) => {
        if (isPrinting) return;
        if (!selectedProduct) {
            setStatusMessage({ type: 'error', text: 'Please select a product to print barcode labels.' });
            return;
        }
        if (!previewBarcodeNumber) {
            setStatusMessage({ type: 'error', text: 'No barcode has been generated for this product yet. Click "Generate & Preview Labels" first.' });
            return;
        }

        const requestedCopies = copiesToPrint !== null ? copiesToPrint : parseInt(copies, 10);
        if (isNaN(requestedCopies) || requestedCopies <= 0) {
            setStatusMessage({ type: 'error', text: 'Please enter a valid positive number of copies (at least 1).' });
            return;
        }

        setIsPrinting(true);
        setStatusMessage(null);

        try {
            const hasMrp = (backendLabel?.mrp !== undefined && backendLabel?.mrp !== null && Number(backendLabel.mrp) > 0)
                || (selectedProduct?.mrp !== undefined && selectedProduct?.mrp !== null && Number(selectedProduct.mrp) > 0);
            const priceLabel = hasMrp ? 'MRP' : 'Price';
            const priceVal = hasMrp
                ? (backendLabel?.mrp ?? selectedProduct.mrp)
                : (selectedProduct.selling_price ?? selectedProduct.price ?? backendLabel?.price ?? backendLabel?.mrp ?? selectedProduct.mrp ?? 0);

            const rawSku = (backendLabel?.sku || selectedProduct?.sku || '').trim();
            let cleanSku = rawSku;
            while (/^SKU[:\s-]+\s*SKU[:\s-]/i.test(cleanSku)) {
                cleanSku = cleanSku.replace(/^SKU[:\s-]+\s*/i, '');
            }

            const productForPdf = {
                id: selectedProduct.id,
                name: backendLabel?.product_name || selectedProduct.name,
                sku: cleanSku,
                barcode: previewBarcodeNumber,
                mrp: priceVal,
                priceLabel
            };

            generateBarcodeLabelsPDF({
                product: productForPdf,
                barcodeStandard,
                labelSize,
                copies: requestedCopies,
                storeName: backendLabel?.store_name || 'RetailOS Store',
                customBarcodeImage: (backendLabel?.barcode_image_base64 && !String(barcodeStandard).toLowerCase().includes('128') && !String(barcodeStandard).toLowerCase().includes('qr')) ? backendLabel.barcode_image_base64 : null,
                action: 'print'
            });

            setStatusMessage({
                type: 'success',
                text: `Opened the browser print dialog for ${requestedCopies} barcode ${requestedCopies === 1 ? 'label' : 'labels'}. Select an available printer to continue.`
            });
        } catch (err) {
            console.error('Print error:', err);
            setStatusMessage({ type: 'error', text: err.message || 'Failed to initiate printing.' });
        } finally {
            setIsPrinting(false);
        }
    };

    // Preview fields derived from selected product or backend response
    const previewStore = backendLabel?.store_name || 'RetailOS Store';
    const previewProductName = backendLabel?.product_name || selectedProduct?.name || (products.length === 0 ? 'No Products Available' : 'Select a Product');
    const rawSku = (backendLabel?.sku || selectedProduct?.sku || '').trim();
    let cleanSku = rawSku;
    while (/^SKU[:\s-]+\s*SKU[:\s-]/i.test(cleanSku)) {
        cleanSku = cleanSku.replace(/^SKU[:\s-]+\s*/i, '');
    }
    const formattedSku = cleanSku
        ? (/^SKU\b/i.test(cleanSku) ? cleanSku : `SKU: ${cleanSku}`)
        : '';
    const previewSubtitle = formattedSku
        || (selectedProduct?.category?.name || selectedProduct?.category || (selectedProduct ? 'Standard Item' : ''));
    const previewBarcodeNumber = backendLabel?.barcode || selectedProduct?.barcode || null;

    const hasMrp = (backendLabel?.mrp !== undefined && backendLabel?.mrp !== null && Number(backendLabel.mrp) > 0)
        || (selectedProduct?.mrp !== undefined && selectedProduct?.mrp !== null && Number(selectedProduct.mrp) > 0);
    const priceLabel = hasMrp ? 'MRP' : 'Price';
    const rawPrice = hasMrp
        ? (backendLabel?.mrp ?? selectedProduct?.mrp)
        : (selectedProduct?.selling_price ?? selectedProduct?.price ?? backendLabel?.price ?? backendLabel?.mrp ?? selectedProduct?.mrp ?? 0);
    const previewPriceFormatted = Number(rawPrice || 0).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });

    const isQR = String(barcodeStandard).toLowerCase().includes('qr');
    const isCode128 = String(barcodeStandard).toLowerCase().includes('128');

    // Barcode image for Live Preview
    const previewBarcodeImg = useMemo(() => {
        if (!previewBarcodeNumber) return null;
        // If standard is EAN-13 and backend returned base64 image, use it directly
        if (backendLabel?.barcode_image_base64 && !isCode128 && !isQR) {
            return backendLabel.barcode_image_base64;
        }
        try {
            return generateBarcodeDataUrl(previewBarcodeNumber, barcodeStandard);
        } catch {
            return null;
        }
    }, [backendLabel, previewBarcodeNumber, barcodeStandard, isCode128, isQR]);

    return (
        <ModuleContainer
            title="Barcode Management"
            subtitle="Generate EAN-13 / Code 128 barcodes, customize label sticker layouts, and batch print for products"
            icon={<BsUpcScan />}
            actionBtn={
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    <div ref={downloadMenuRef} style={{ position: 'relative', display: 'inline-block' }}>
                        <button
                            type="button"
                            onClick={() => setDownloadMenuOpen((prev) => !prev)}
                            disabled={isDownloadingBarcode || !previewBarcodeNumber || !selectedProduct}
                            aria-haspopup="menu"
                            aria-expanded={downloadMenuOpen}
                            title="Download Barcode Options (PNG, SVG, Label SVG)"
                            style={{
                                background: '#fff',
                                color: '#374151',
                                border: `1px solid ${downloadMenuOpen ? '#6366f1' : '#d1d5db'}`,
                                padding: '8px 16px',
                                borderRadius: 8,
                                fontWeight: 600,
                                fontSize: 13,
                                lineHeight: 1.4,
                                cursor: isDownloadingBarcode || !previewBarcodeNumber || !selectedProduct ? 'not-allowed' : 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                opacity: isDownloadingBarcode || !previewBarcodeNumber || !selectedProduct ? 0.6 : 1,
                                boxShadow: downloadMenuOpen ? '0 0 0 3px rgba(99, 102, 241, 0.12)' : '0 1px 2px rgba(0, 0, 0, 0.04)',
                                transition: 'all 0.15s ease'
                            }}
                        >
                            <BsDownload size={15} />
                            <span>{isDownloadingBarcode ? 'Downloading...' : 'Download Barcode'}</span>
                            <BsChevronDown
                                size={12}
                                style={{
                                    marginLeft: 2,
                                    transform: downloadMenuOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                                    transition: 'transform 0.15s ease'
                                }}
                            />
                        </button>

                        {downloadMenuOpen && (
                            <div
                                role="menu"
                                aria-label="Barcode Download Options"
                                style={{
                                    position: 'absolute',
                                    top: 'calc(100% + 6px)',
                                    left: 0,
                                    minWidth: 215,
                                    maxWidth: 'calc(100vw - 32px)',
                                    background: '#ffffff',
                                    border: '1px solid #e2e8f0',
                                    borderRadius: 10,
                                    boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.14), 0 4px 10px -4px rgba(15, 23, 42, 0.08)',
                                    padding: 6,
                                    zIndex: 1000,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 2
                                }}
                            >
                                <button
                                    type="button"
                                    role="menuitem"
                                    disabled={isDownloadingBarcode}
                                    onClick={handleDownloadBarcode}
                                    style={{
                                        width: '100%',
                                        textAlign: 'left',
                                        background: 'transparent',
                                        color: '#1e293b',
                                        border: 'none',
                                        padding: '9px 12px',
                                        borderRadius: 7,
                                        fontSize: 13,
                                        fontWeight: 600,
                                        cursor: isDownloadingBarcode ? 'wait' : 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 8,
                                        whiteSpace: 'nowrap'
                                    }}
                                    onMouseEnter={(e) => { e.currentTarget.style.background = '#eef2ff'; e.currentTarget.style.color = '#4f46e5'; }}
                                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#1e293b'; }}
                                >
                                    <BsDownload size={13} />
                                    <span>Download Barcode (PNG)</span>
                                </button>
                                <button
                                    type="button"
                                    role="menuitem"
                                    disabled={isDownloadingBarcode}
                                    onClick={handleDownloadBarcodeSVG}
                                    style={{
                                        width: '100%',
                                        textAlign: 'left',
                                        background: 'transparent',
                                        color: '#1e293b',
                                        border: 'none',
                                        padding: '9px 12px',
                                        borderRadius: 7,
                                        fontSize: 13,
                                        fontWeight: 600,
                                        cursor: isDownloadingBarcode ? 'wait' : 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 8,
                                        whiteSpace: 'nowrap'
                                    }}
                                    onMouseEnter={(e) => { e.currentTarget.style.background = '#eef2ff'; e.currentTarget.style.color = '#4f46e5'; }}
                                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#1e293b'; }}
                                >
                                    <BsDownload size={13} />
                                    <span>Download Barcode (SVG)</span>
                                </button>
                                <button
                                    type="button"
                                    role="menuitem"
                                    disabled={isDownloadingBarcode}
                                    onClick={handleDownloadLabelSVG}
                                    style={{
                                        width: '100%',
                                        textAlign: 'left',
                                        background: 'transparent',
                                        color: '#1e293b',
                                        border: 'none',
                                        padding: '9px 12px',
                                        borderRadius: 7,
                                        fontSize: 13,
                                        fontWeight: 600,
                                        cursor: isDownloadingBarcode ? 'wait' : 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 8,
                                        whiteSpace: 'nowrap'
                                    }}
                                    onMouseEnter={(e) => { e.currentTarget.style.background = '#eef2ff'; e.currentTarget.style.color = '#4f46e5'; }}
                                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#1e293b'; }}
                                >
                                    <BsDownload size={13} />
                                    <span>Download Label (SVG)</span>
                                </button>
                            </div>
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={handleDownloadLabel}
                        disabled={isDownloading || !previewBarcodeNumber || !selectedProduct}
                        title="Download printable PDF of labels"
                        style={{
                            background: '#fff',
                            color: '#374151',
                            border: '1px solid #d1d5db',
                            padding: '8px 16px',
                            borderRadius: 8,
                            fontWeight: 600,
                            fontSize: 13,
                            lineHeight: 1.4,
                            boxShadow: '0 1px 2px rgba(0, 0, 0, 0.04)',
                            cursor: isDownloading || !previewBarcodeNumber || !selectedProduct ? 'not-allowed' : 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            opacity: isDownloading || !previewBarcodeNumber || !selectedProduct ? 0.6 : 1
                        }}
                    >
                        <BsDownload size={15} /> {isDownloading ? 'Downloading...' : 'Download Label'}
                    </button>
                    <button
                        type="button"
                        onClick={() => handlePrintWithCopies()}
                        disabled={isPrinting || !previewBarcodeNumber || !selectedProduct}
                        title="Print configured number of copies"
                        style={{
                            background: '#6366f1',
                            color: '#fff',
                            border: 'none',
                            padding: '8px 16px',
                            borderRadius: 8,
                            fontWeight: 600,
                            fontSize: 13,
                            lineHeight: 1.4,
                            boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
                            cursor: isPrinting || !previewBarcodeNumber || !selectedProduct ? 'not-allowed' : 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            opacity: isPrinting || !previewBarcodeNumber || !selectedProduct ? 0.6 : 1
                        }}
                    >
                        <BsPrinter size={16} /> {isPrinting ? 'Printing...' : 'Print Barcode Batch'}
                    </button>
                </div>
            }
        >
            {/* Status message */}
            {statusMessage && (
                <div style={{
                    marginBottom: 16,
                    padding: '10px 14px',
                    borderRadius: 8,
                    background: statusMessage.type === 'error' ? '#fef2f2' : '#f0fdf4',
                    border: `1px solid ${statusMessage.type === 'error' ? '#fca5a5' : '#86efac'}`,
                    color: statusMessage.type === 'error' ? '#b91c1c' : '#15803d',
                    fontSize: 13,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                }}>
                    <span>{statusMessage.text}</span>
                    <button
                        type="button"
                        onClick={() => setStatusMessage(null)}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', fontWeight: 700 }}
                    >
                        &times;
                    </button>
                </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 24 }}>
                <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #e5e7eb', padding: 24 }}>
                    <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 14 }}>Generate Single / Batch Barcode</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                        {/* Select Product */}
                        <div ref={searchRef} style={{ position: 'relative' }}>
                            <label style={{ fontSize: 12.5, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 5 }}>Select Product</label>
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={e => {
                                    setSearchQuery(e.target.value);
                                    setShowDropdown(true);
                                }}
                                onFocus={() => setShowDropdown(true)}
                                placeholder={isLoadingProducts ? "Loading products..." : (products.length === 0 ? "No products found in catalog" : "Search product name or SKU...")}
                                disabled={isLoadingProducts || products.length === 0}
                                style={{ width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13, boxSizing: 'border-box' }}
                            />
                            {/* Autocomplete Dropdown */}
                            {showDropdown && searchResults.length > 0 && (
                                <div style={{
                                    position: 'absolute',
                                    top: '100%',
                                    left: 0,
                                    right: 0,
                                    background: '#fff',
                                    border: '1px solid #e5e7eb',
                                    borderRadius: 8,
                                    boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)',
                                    maxHeight: 220,
                                    overflowY: 'auto',
                                    zIndex: 50,
                                    marginTop: 4
                                }}>
                                    {searchResults.map(p => (
                                        <div
                                            key={p.id}
                                            onClick={() => handleSelectProduct(p)}
                                            style={{
                                                padding: '9px 12px',
                                                cursor: 'pointer',
                                                borderBottom: '1px solid #f3f4f6',
                                                fontSize: 12.5,
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                alignItems: 'center',
                                                background: selectedProduct?.id === p.id ? '#eef2ff' : '#fff'
                                            }}
                                            onMouseEnter={e => e.currentTarget.style.background = '#f9fafb'}
                                            onMouseLeave={e => e.currentTarget.style.background = selectedProduct?.id === p.id ? '#eef2ff' : '#fff'}
                                        >
                                            <div>
                                                <div style={{ fontWeight: 600, color: '#111827' }}>{p.name}</div>
                                                <div style={{ fontSize: 11, color: '#6b7280' }}>
                                                    SKU: {p.sku || 'N/A'} {p.barcode ? `Ã¢â‚¬Â¢ Barcode: ${p.barcode}` : 'Ã¢â‚¬Â¢ No barcode'}
                                                </div>
                                            </div>
                                            <div style={{ fontWeight: 700, color: '#4f46e5', fontSize: 12 }}>
                                                ₹{Number(p.mrp || p.selling_price || p.price || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                            {showDropdown && searchResults.length === 0 && searchQuery.trim() && (
                                <div style={{
                                    position: 'absolute',
                                    top: '100%',
                                    left: 0,
                                    right: 0,
                                    background: '#fff',
                                    border: '1px solid #e5e7eb',
                                    borderRadius: 8,
                                    boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)',
                                    padding: '12px',
                                    color: '#6b7280',
                                    fontSize: 12.5,
                                    textAlign: 'center',
                                    zIndex: 50,
                                    marginTop: 4
                                }}>
                                    No products found matching "{searchQuery}"
                                </div>
                            )}
                        </div>

                        {/* Barcode Standard & Label Size */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                            <div>
                                <label style={{ fontSize: 12.5, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 5 }}>Barcode Standard</label>
                                <select
                                    value={barcodeStandard}
                                    onChange={e => setBarcodeStandard(e.target.value)}
                                    style={{ width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13, background: '#fff' }}
                                >
                                    <option value="EAN-13 (Standard Retail)">EAN-13 (Standard Retail)</option>
                                    <option value="Code 128">Code 128</option>
                                    <option value="QR Code (GST e-Invoice)">QR Code (GST e-Invoice)</option>
                                </select>
                            </div>
                            <div>
                                <label style={{ fontSize: 12.5, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 5 }}>Label Size</label>
                                <select
                                    value={labelSize}
                                    onChange={e => setLabelSize(e.target.value)}
                                    style={{ width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13, background: '#fff' }}
                                >
                                    <option value="50mm x 25mm (Thermal)">50mm x 25mm (Thermal)</option>
                                    <option value="38mm x 25mm (Standard)">38mm x 25mm (Standard)</option>
                                    <option value="A4 Sheet (24 labels/sheet)">A4 Sheet (24 labels/sheet)</option>
                                </select>
                            </div>
                        </div>

                        {/* Copies to Print */}
                        <div>
                            <label style={{ fontSize: 12.5, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 5 }}>Copies to Print</label>
                            <input
                                type="number"
                                min="1"
                                max="1000"
                                value={copies}
                                onChange={e => setCopies(e.target.value)}
                                style={{ width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13, boxSizing: 'border-box' }}
                            />
                        </div>

                        {/* Selling Price & Cost Price (Required Fields) */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                            <div>
                                <label style={{ fontSize: 12.5, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 5 }}>
                                    Selling Price (₹) <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min="0.01"
                                    required
                                    value={barcodeSellingPrice}
                                    onChange={e => {
                                        setBarcodeSellingPrice(e.target.value);
                                        if (priceErrors.sellingPrice) setPriceErrors(prev => ({ ...prev, sellingPrice: null }));
                                    }}
                                    placeholder="0.00"
                                    style={{
                                        width: '100%',
                                        padding: '9px 12px',
                                        border: `1px solid ${priceErrors.sellingPrice ? '#ef4444' : '#d1d5db'}`,
                                        borderRadius: 8,
                                        fontSize: 13,
                                        boxSizing: 'border-box'
                                    }}
                                />
                                {priceErrors.sellingPrice && (
                                    <span style={{ color: '#ef4444', fontSize: 11, fontWeight: 500, display: 'block', marginTop: 3 }}>
                                        {priceErrors.sellingPrice}
                                    </span>
                                )}
                            </div>
                            <div>
                                <label style={{ fontSize: 12.5, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 5 }}>
                                    Cost Price (₹) <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min="0.01"
                                    required
                                    value={barcodeCostPrice}
                                    onChange={e => {
                                        setBarcodeCostPrice(e.target.value);
                                        if (priceErrors.costPrice) setPriceErrors(prev => ({ ...prev, costPrice: null }));
                                    }}
                                    placeholder="0.00"
                                    style={{
                                        width: '100%',
                                        padding: '9px 12px',
                                        border: `1px solid ${priceErrors.costPrice ? '#ef4444' : '#d1d5db'}`,
                                        borderRadius: 8,
                                        fontSize: 13,
                                        boxSizing: 'border-box'
                                    }}
                                />
                                {priceErrors.costPrice && (
                                    <span style={{ color: '#ef4444', fontSize: 11, fontWeight: 500, display: 'block', marginTop: 3 }}>
                                        {priceErrors.costPrice}
                                    </span>
                                )}
                            </div>
                        </div>

                        {/* Separate Generate and Preview Buttons (Issue 14) */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 10 }}>
                            <button
                                type="button"
                                disabled={isGenerating || !selectedProduct}
                                onClick={handleGenerateBarcodeOnly}
                                title="Generate barcode for product"
                                style={{
                                    background: '#6366f1',
                                    color: '#fff',
                                    border: 'none',
                                    padding: '12px 10px',
                                    borderRadius: 8,
                                    fontWeight: 700,
                                    fontSize: 13.5,
                                    cursor: isGenerating || !selectedProduct ? 'not-allowed' : 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 6,
                                    opacity: isGenerating || !selectedProduct ? 0.65 : 1
                                }}
                            >
                                <BsUpcScan size={16} /> {isGenerating ? 'Generating...' : 'Generate'}
                            </button>
                            <button
                                type="button"
                                disabled={isPreviewing || !selectedProduct}
                                onClick={handlePreviewBarcodeOnly}
                                title="Preview label layout for product"
                                style={{
                                    background: '#ffffff',
                                    color: '#4f46e5',
                                    border: '1.5px solid #6366f1',
                                    padding: '12px 10px',
                                    borderRadius: 8,
                                    fontWeight: 700,
                                    fontSize: 13.5,
                                    cursor: isPreviewing || !selectedProduct ? 'not-allowed' : 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 6,
                                    opacity: isPreviewing || !selectedProduct ? 0.65 : 1
                                }}
                            >
                                <BsEye size={16} /> {isPreviewing ? 'Loading...' : 'Preview'}
                            </button>
                        </div>
                    </div>
                </div>

                {/* Live Label Preview */}
                <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #e5e7eb', padding: 24 }}>
                    <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 14 }}>Live Label Preview</h3>
                    <div style={{
                        border: '2px dashed #cbd5e1', borderRadius: 10, padding: 20, textAlign: 'center',
                        background: '#f8fafc', minHeight: 240, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center'
                    }}>
                        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '16px 24px', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)', maxWidth: 280, width: '100%', boxSizing: 'border-box' }}>
                            <p style={{ fontSize: 11, fontWeight: 700, color: '#6366f1', textTransform: 'uppercase', margin: 0 }}>
                                {previewStore}
                            </p>
                            <p style={{ fontSize: 13, fontWeight: 800, color: '#111827', margin: '4px 0', wordBreak: 'break-word' }}>
                                {previewProductName}
                            </p>
                            <p style={{ fontSize: 11, color: '#64748b', margin: '0 0 8px 0', wordBreak: 'break-word' }}>
                                {previewSubtitle}
                            </p>

                            {/* Barcode Graphic */}
                            <div style={{ minHeight: 46, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '6px 0' }}>
                                {previewBarcodeImg ? (
                                    <img
                                        src={previewBarcodeImg}
                                        alt={`Barcode ${previewBarcodeNumber}`}
                                        style={{ height: isQR ? 64 : 44, width: 'auto', maxWidth: '100%', objectFit: 'contain' }}
                                    />
                                ) : (
                                    <div style={{
                                        padding: '10px 14px',
                                        background: '#f1f5f9',
                                        borderRadius: 6,
                                        color: '#64748b',
                                        fontSize: 12,
                                        fontWeight: 500,
                                        textAlign: 'center',
                                        border: '1px dashed #cbd5e1'
                                    }}>
                                        {selectedProduct ? 'Barcode not generated yet Ã¢â‚¬Â¢ Click "Generate & Preview Labels"' : 'Select a product to view barcode'}
                                    </div>
                                )}
                            </div>

                            <p style={{ fontSize: 11, fontFamily: 'monospace', fontWeight: 600, color: '#334155', margin: '4px 0 0 0' }}>
                                {previewBarcodeNumber || (selectedProduct ? 'Pending Generation' : '—')}
                            </p>
                            <p style={{ fontSize: 15, fontWeight: 900, color: '#111827', margin: '6px 0 0 0' }}>
                                {priceLabel}: ₹{previewPriceFormatted} <span style={{ fontSize: 10, fontWeight: 500, color: '#64748b' }}>(Incl. of GST)</span>
                            </p>
                        </div>

                        {/* Quick actions for Live Label Preview */}
                        {selectedProduct && previewBarcodeNumber && (
                            <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap', justifyContent: 'center' }}>
                                <button
                                    type="button"
                                    onClick={() => handlePrintWithCopies(1)}
                                    disabled={isPrinting}
                                    style={{
                                        background: '#f8fafc',
                                        color: '#334155',
                                        border: '1px solid #cbd5e1',
                                        padding: '6px 12px',
                                        borderRadius: 6,
                                        fontSize: 12,
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 5
                                    }}
                                >
                                    <BsPrinter size={13} /> Print Single Label
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </ModuleContainer>
    );
};

/* Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
   5. INVENTORY: Warehouses
Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ */
const extractWarehouses = (data) => {
    if (!data) return [];
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.data)) return data.data;
    if (Array.isArray(data?.items)) return data.items;
    if (Array.isArray(data?.warehouses)) return data.warehouses;
    if (Array.isArray(data?.data?.items)) return data.data.items;
    if (Array.isArray(data?.results)) return data.results;
    return [];
};

const extractTransfers = (data) => {
    if (!data) return [];
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.data)) return data.data;
    if (Array.isArray(data?.transfers)) return data.transfers;
    if (Array.isArray(data?.items)) return data.items;
    if (Array.isArray(data?.results)) return data.results;
    if (Array.isArray(data?.content)) return data.content;
    if (Array.isArray(data?.data?.transfers)) return data.data.transfers;
    if (Array.isArray(data?.data?.items)) return data.data.items;
    if (Array.isArray(data?.data?.results)) return data.data.results;
    return [];
};

const formatWarehouseCount = (val) => {
    if (val === null || val === undefined || val === "" || isNaN(Number(val))) return 0;
    return Number(val);
};

const formatWarehouseStockUnits = (val) => {
    if (val === null || val === undefined || val === "" || isNaN(Number(val))) return "--";
    return Number(val).toLocaleString("en-IN");
};

const formatWarehouseStockValue = (val) => {
    if (val === null || val === undefined || val === "" || isNaN(Number(val))) return "--";
    return `₹${Number(val).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};


/* Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
   5. INVENTORY: Warehouses
Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ */


export const WarehousesPage = () => {
    const [searchParams] = useSearchParams();
    const [warehouses, setWarehouses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const [dashboard, setDashboard] = useState(null);
    const [dashboardLoading, setDashboardLoading] = useState(true);
    const [dashboardError, setDashboardError] = useState(null);

    const [selectedWarehouseId, setSelectedWarehouseId] = useState(null);
    const [selectedWarehouse, setSelectedWarehouse] = useState(null);
    const [selectedWarehouseLoading, setSelectedWarehouseLoading] = useState(false);
    const [selectedWarehouseError, setSelectedWarehouseError] = useState(null);

    const [warehouseTransfers, setWarehouseTransfers] = useState([]);
    const [warehouseTransfersMeta, setWarehouseTransfersMeta] = useState(null);
    const [transfersLoading, setTransfersLoading] = useState(false);
    const [transfersError, setTransfersError] = useState(null);

    const [warehouseStockData, setWarehouseStockData] = useState(null);
    const [warehouseStockLoading, setWarehouseStockLoading] = useState(false);
    const [warehouseStockError, setWarehouseStockError] = useState(null);

    const [deletingId, setDeletingId] = useState(null);
    const [warehouseToDelete, setWarehouseToDelete] = useState(null);
    const [modalError, setModalError] = useState(null);
    const [deleteFeedback, setDeleteFeedback] = useState(null);
    const [blockingProducts, setBlockingProducts] = useState([]);
    const [blockingLoading, setBlockingLoading] = useState(false);
    const [blockingError, setBlockingError] = useState(null);
    const [transferTargetStoreId, setTransferTargetStoreId] = useState("");
    const [transferringStock, setTransferringStock] = useState(false);
    const [transferStockError, setTransferStockError] = useState(null);
    const [transferStockSuccess, setTransferStockSuccess] = useState(null);

    const [rawWarehouses, setRawWarehouses] = useState([]);
    const allWarehousesRef = useRef([]);

    // Add Warehouse Modal State
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [isSubmittingWarehouse, setIsSubmittingWarehouse] = useState(false);
    const submittingWarehouseRef = useRef(false);
    const [addFormError, setAddFormError] = useState(null);
    const [addFormSuccess, setAddFormSuccess] = useState(null);
    const [availableStores, setAvailableStores] = useState([]);
    const [loadingStores, setLoadingStores] = useState(false);

    const initialAddForm = {
        name: "",
        code: "",
        store_id: "",
        address: "",
    };
    const [addFormData, setAddFormData] = useState(initialAddForm);
    const [validationErrors, setValidationErrors] = useState({});

    // Edit Warehouse Modal State
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [editingWarehouse, setEditingWarehouse] = useState(null);
    const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);
    const [editFormError, setEditFormError] = useState(null);
    const [editFormSuccess, setEditFormSuccess] = useState(null);
    const [editValidationErrors, setEditValidationErrors] = useState({});
    const initialEditForm = {
        name: "",
        code: "",
        store_id: "",
        address: "",
        is_active: true,
    };
    const [editFormData, setEditFormData] = useState(initialEditForm);

    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");
    const [storeFilter, setStoreFilter] = useState("all");
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(50);
    const [warehouseCounts, setWarehouseCounts] = useState(null);
    const [serverTotal, setServerTotal] = useState(null);
    const [serverTotalPages, setServerTotalPages] = useState(null);
    const [viewMode, setViewMode] = useState("table");
    const [togglingStatusId, setTogglingStatusId] = useState(null);
    const [statusToast, setStatusToast] = useState(null);

    useEffect(() => {
        if (!statusToast) return;
        const timer = setTimeout(() => {
            setStatusToast(null);
        }, 4000);
        return () => clearTimeout(timer);
    }, [statusToast]);

    const hasFetchedRef = useRef(false);

    const fetchWarehouses = async (overrideParams = {}) => {
        try {
            setLoading(true);
            setError(null);

            const activeSearch = overrideParams.search !== undefined ? overrideParams.search : search;
            const activeStatus = overrideParams.statusFilter !== undefined ? overrideParams.statusFilter : statusFilter;
            const activeStore = overrideParams.storeFilter !== undefined ? overrideParams.storeFilter : storeFilter;
            const activePage = overrideParams.page !== undefined ? overrideParams.page : page;
            const activePageSize = overrideParams.pageSize !== undefined ? overrideParams.pageSize : pageSize;

            const params = {};

            if (activeSearch && String(activeSearch).trim() !== "") {
                params.search = String(activeSearch).trim();
            }

            if (activeStatus === "active") {
                params.is_active = true;
            } else if (activeStatus === "inactive") {
                params.is_active = false;
            }

            if (activeStore && activeStore !== "all") {
                params.store_id = Number(activeStore);
            }

            params.page = Number(activePage) > 0 ? Number(activePage) : 1;
            params.page_size = Number(activePageSize) > 0 ? Number(activePageSize) : 50;

            const data = await getWarehouses(params);
            const list = extractWarehouses(data);

            const countsObj = data?.counts ?? data?.data?.counts;
            if (countsObj && typeof countsObj === "object") {
                setWarehouseCounts({
                    total: countsObj.total ?? data?.total ?? list.length,
                    active: countsObj.active ?? 0,
                    inactive: countsObj.inactive ?? 0,
                });
            }
            const resTotal = data?.total ?? data?.data?.total;
            const resTotalPages = data?.total_pages ?? data?.data?.total_pages;
            setServerTotal(resTotal !== undefined && resTotal !== null ? Number(resTotal) : null);
            setServerTotalPages(resTotalPages !== undefined && resTotalPages !== null ? Number(resTotalPages) : null);

            if (!activeSearch || String(activeSearch).trim() === "") {
                allWarehousesRef.current = list;
                setRawWarehouses(list);
            } else if (list.length > 0) {
                setRawWarehouses(list);
            } else if (allWarehousesRef.current && allWarehousesRef.current.length > 0) {
                setRawWarehouses(allWarehousesRef.current);
            } else {
                setRawWarehouses(list);
            }
            setWarehouses(list);
        } catch (err) {
            console.error("Failed to fetch warehouses:", err);
            const errorDetail =
                err?.response?.data?.detail?.message ||
                (typeof err?.response?.data?.detail === "string" ? err.response.data.detail : null) ||
                err?.response?.data?.message ||
                err?.message ||
                "Failed to load warehouses";
            setError(errorDetail);
        } finally {
            setLoading(false);
        }
    };

    const filteredWarehouses = useMemo(() => {
        const q = String(search || "").trim().toLowerCase();

        return (rawWarehouses || []).filter((wh) => {
            if (!wh) return false;

            // Status filter
            const isWhActive = wh.is_active === true || wh.status === "Active" || wh.status === "active";
            if (statusFilter === "active" && !isWhActive) return false;
            if (statusFilter === "inactive" && isWhActive) return false;

            // Store filter
            if (storeFilter && storeFilter !== "all") {
                const whStoreId = wh.store_id ?? wh.storeId;
                if (String(whStoreId) !== String(storeFilter)) return false;
            }

            // Search filter: Warehouse Name, Code, Location / City / Address, ID, Store Name
            if (!q) return true;

            const name = String(wh.warehouse_name || wh.name || "").toLowerCase();
            const rawCode = wh.code ?? wh.warehouse_code ?? wh.warehouseCode ?? wh.wh_code ?? "";
            const code = String(rawCode).toLowerCase();
            const address = String(wh.address || "").toLowerCase();
            const location = String(wh.location || "").toLowerCase();
            const city = String(wh.city || "").toLowerCase();
            const state = String(wh.state || "").toLowerCase();
            const id = String(wh.id || "").toLowerCase();
            const storeName = String(wh.store_name || wh.storeName || "").toLowerCase();

            return (
                name.includes(q) ||
                code.includes(q) ||
                address.includes(q) ||
                location.includes(q) ||
                city.includes(q) ||
                state.includes(q) ||
                id.includes(q) ||
                storeName.includes(q)
            );
        });
    }, [rawWarehouses, search, statusFilter, storeFilter]);

    useEffect(() => {
        setPage(1);
    }, [search, statusFilter, storeFilter]);

    useEffect(() => {
        const mainEl = document.querySelector('main');
        if (mainEl) {
            mainEl.classList.add('warehouse-main-scroll');
            return () => {
                mainEl.classList.remove('warehouse-main-scroll');
            };
        }
    }, []);

    const hasLocalSearch = Boolean(search && search.trim() !== "");
    const effectiveTotalItems = !hasLocalSearch && serverTotal !== null ? serverTotal : filteredWarehouses.length;
    const totalPages = Math.max(1, !hasLocalSearch && serverTotalPages !== null ? serverTotalPages : Math.ceil(filteredWarehouses.length / pageSize));
    const paginatedWarehouses = useMemo(() => {
        if (!hasLocalSearch && serverTotalPages !== null && filteredWarehouses.length <= pageSize) {
            return filteredWarehouses;
        }
        const startIndex = (page - 1) * pageSize;
        return filteredWarehouses.slice(startIndex, startIndex + pageSize);
    }, [filteredWarehouses, page, pageSize, hasLocalSearch, serverTotalPages]);

    const hasActiveFilters = Boolean(
        (search && search.trim() !== '') ||
        (statusFilter && statusFilter !== 'all') ||
        (storeFilter && storeFilter !== 'all')
    );

    const getPageNumbers = () => {
        const pages = [];
        if (totalPages <= 5) {
            for (let i = 1; i <= totalPages; i++) pages.push(i);
        } else {
            if (page <= 3) {
                pages.push(1, 2, 3, 4, '...', totalPages);
            } else if (page >= totalPages - 2) {
                pages.push(1, '...', totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
            } else {
                pages.push(1, '...', page - 1, page, page + 1, '...', totalPages);
            }
        }
        return pages;
    };

    const storeOptions = useMemo(() => {
        const map = new Map();
        (availableStores || []).forEach(st => {
            if (st && st.id) {
                map.set(String(st.id), st.name || `Store #${st.id}`);
            }
        });
        (rawWarehouses || []).forEach(wh => {
            const sId = wh.store_id ?? wh.storeId;
            if (sId && !map.has(String(sId))) {
                map.set(String(sId), wh.store_name || wh.storeName || `Store #${sId}`);
            }
        });
        return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
    }, [availableStores, rawWarehouses]);

    const handleSearchSubmit = (e) => {
        if (e) e.preventDefault();
        setPage(1);
        fetchWarehouses({
            page: 1,
            search: search.trim(),
            storeFilter,
            statusFilter,
        });
    };

    const handleResetFilters = () => {
        setSearch("");
        setStatusFilter("all");
        setStoreFilter("all");
        setPage(1);
        if (allWarehousesRef.current && allWarehousesRef.current.length > 0) {
            setRawWarehouses(allWarehousesRef.current);
            setWarehouses(allWarehousesRef.current);
        }
        fetchWarehouses({ search: "", statusFilter: "all", storeFilter: "all", page: 1 });
    };

    const fetchDashboard = async () => {
        try {
            setDashboardLoading(true);
            setDashboardError(null);
            const data = await getWarehouseDashboard();
            setDashboard(data);
        } catch (err) {
            console.error("Failed to fetch warehouse dashboard:", err);
            const errorDetail =
                err?.response?.data?.detail?.message ||
                (typeof err?.response?.data?.detail === "string" ? err.response.data.detail : null) ||
                err?.response?.data?.message ||
                err?.message ||
                "Failed to load dashboard counts";
            setDashboardError(errorDetail);
        } finally {
            setDashboardLoading(false);
        }
    };

    const fetchTransfersForWarehouse = async (whId) => {
        if (!whId) return;
        try {
            setTransfersLoading(true);
            setTransfersError(null);
            const data = await getWarehouseTransfers(whId, { limit: 50 });
            const list = extractTransfers(data);
            setWarehouseTransfers(list);
            setWarehouseTransfersMeta({
                warehouse_name: data?.warehouse_name || data?.data?.warehouse_name || null,
                total_transfers: data?.total_transfers ?? data?.data?.total_transfers ?? list.length,
            });
        } catch (err) {
            console.error(`Failed to fetch transfers for warehouse #${whId}:`, err);
            const errorDetail =
                err?.response?.data?.detail?.message ||
                (typeof err?.response?.data?.detail === "string" ? err.response.data.detail : null) ||
                err?.response?.data?.message ||
                err?.message ||
                "Failed to load warehouse transfers";
            setTransfersError(errorDetail);
            setWarehouseTransfers([]);
            setWarehouseTransfersMeta(null);
        } finally {
            setTransfersLoading(false);
        }
    };

    const fetchStockForWarehouse = async (whId, pageNum = 1) => {
        if (!whId) return;
        try {
            setWarehouseStockLoading(true);
            setWarehouseStockError(null);
            const data = await getWarehouseStock(whId, { page: pageNum, page_size: 50 });
            setWarehouseStockData(data || null);
        } catch (err) {
            console.error(`Failed to fetch stock for warehouse #${whId}:`, err);
            const status = err?.response?.status;
            const resData = err?.response?.data;
            let errMsg =
                resData?.message ||
                (typeof resData?.detail === "string" ? resData.detail : null) ||
                resData?.detail?.message ||
                (Array.isArray(resData?.detail)
                    ? resData.detail.map((d) => d?.msg || JSON.stringify(d)).join(" | ")
                    : null) ||
                err?.message ||
                "Failed to load warehouse stock details.";
            if (status === 404 && !resData?.message && !resData?.detail) {
                errMsg = "Warehouse not found";
            } else if (status === 401) {
                errMsg = resData?.detail || resData?.message || "Authentication required. Please log in again.";
            }
            setWarehouseStockData(null);
            setWarehouseStockError(errMsg);
        } finally {
            setWarehouseStockLoading(false);
        }
    };

    const handleViewWarehouse = async (id) => {
        if (!id) return;
        const normalizedId = Number(id) || id;
        setSelectedWarehouseId(normalizedId);
        setSelectedWarehouseLoading(true);
        setSelectedWarehouseError(null);
        setSelectedWarehouse(null);
        setWarehouseTransfers([]);
        setWarehouseTransfersMeta(null);
        setTransfersError(null);
        setWarehouseStockData(null);
        setWarehouseStockError(null);
        fetchTransfersForWarehouse(normalizedId);
        fetchStockForWarehouse(normalizedId, 1);

        try {
            const [detailRes, statusRes] = await Promise.allSettled([
                getWarehouseById(normalizedId),
                getWarehouseStatus(normalizedId),
            ]);
            const rawDetail =
                detailRes.status === "fulfilled"
                    ? (detailRes.value?.data && typeof detailRes.value.data === "object" && !Array.isArray(detailRes.value.data)
                        ? detailRes.value.data
                        : detailRes.value)
                    : null;
            const rawStatus =
                statusRes.status === "fulfilled"
                    ? (statusRes.value?.data && typeof statusRes.value.data === "object" && !Array.isArray(statusRes.value.data)
                        ? statusRes.value.data
                        : statusRes.value)
                    : null;
            if (!rawDetail && !rawStatus) {
                throw (detailRes.status === "rejected" ? detailRes.reason : statusRes.reason);
            }
            const resolved = {
                ...(rawDetail || {}),
                ...(rawStatus || {}),
            };
            setSelectedWarehouse(resolved || null);
        } catch (err) {
            console.error(`Failed to fetch warehouse #${normalizedId}:`, err);
            const errorDetail =
                err?.response?.data?.detail?.message ||
                (typeof err?.response?.data?.detail === "string" ? err.response.data.detail : null) ||
                err?.response?.data?.message ||
                err?.message ||
                "Failed to load warehouse details.";
            setSelectedWarehouseError(errorDetail);
        } finally {
            setSelectedWarehouseLoading(false);
        }
    };

    const handleCloseModal = () => {
        setSelectedWarehouseId(null);
        setSelectedWarehouse(null);
        setSelectedWarehouseError(null);
        setWarehouseTransfers([]);
        setTransfersError(null);
        setWarehouseStockData(null);
        setWarehouseStockError(null);
        setWarehouseStockLoading(false);
    };

    const loadBlockingProducts = async (wh) => {
        if (!wh || !wh.id) return;
        try {
            setBlockingLoading(true);
            setBlockingError(null);
            const result = await getWarehouseBlockingProducts(wh);
            setBlockingProducts(Array.isArray(result?.products) ? result.products : []);
        } catch (err) {
            console.error(`Failed to check blocking stock for warehouse #${wh.id}:`, err);
            setBlockingProducts([]);
            setBlockingError(
                err?.response?.data?.detail ||
                err?.response?.data?.message ||
                err?.message ||
                "Failed to fetch warehouse stock details."
            );
        } finally {
            setBlockingLoading(false);
        }
    };

    const handleRequestDelete = (wh) => {
        if (!wh || !wh.id) return;
        setModalError(null);
        setBlockingProducts([]);
        setBlockingError(null);
        setTransferTargetStoreId("");
        setTransferStockError(null);
        setTransferStockSuccess(null);
        setWarehouseToDelete(wh);
        loadBlockingProducts(wh);
    };

    const handleCancelDelete = () => {
        if (deletingId || transferringStock) return;
        setWarehouseToDelete(null);
        setModalError(null);
        setBlockingProducts([]);
        setBlockingError(null);
        setBlockingLoading(false);
        setTransferTargetStoreId("");
        setTransferStockError(null);
        setTransferStockSuccess(null);
    };

    const handleTransferBlockingStock = async () => {
        if (!warehouseToDelete || transferringStock || blockingProducts.length === 0) return;
        const fromStoreId = Number(warehouseToDelete.store_id ?? warehouseToDelete.storeId);
        const toStoreId = Number(transferTargetStoreId);
        if (!Number.isFinite(fromStoreId) || fromStoreId <= 0) {
            setTransferStockError("This warehouse is not linked to a source Store ID for stock transfer. Please transfer or clear stock from Inventory.");
            return;
        }
        if (!Number.isFinite(toStoreId) || toStoreId <= 0) {
            setTransferStockError("Please select a destination store to transfer stock to.");
            return;
        }
        if (fromStoreId === toStoreId) {
            setTransferStockError("Destination store must be different from the source warehouse store.");
            return;
        }

        try {
            setTransferringStock(true);
            setTransferStockError(null);
            setTransferStockSuccess(null);

            for (const bp of blockingProducts) {
                await transferStock({
                    from_store_id: fromStoreId,
                    to_store_id: toStoreId,
                    product_id: bp.productId,
                    quantity: bp.availableStock,
                    notes: `Stock transfer prior to deleting Warehouse #${warehouseToDelete.id}`,
                });
            }

            const msg = `Transferred ${blockingProducts.length} product(s) successfully. Re-checking warehouse stock...`;
            setTransferStockSuccess(msg);
            notificationService.success(msg);
            await loadBlockingProducts(warehouseToDelete);
            await fetchDashboard();
        } catch (err) {
            console.error("Failed to transfer blocking warehouse stock:", err);
            const errMsg =
                err?.response?.data?.message ||
                (typeof err?.response?.data?.detail === "string" ? err.response.data.detail : null) ||
                err?.response?.data?.detail?.message ||
                err?.message ||
                "Failed to transfer stock.";
            setTransferStockError(errMsg);
            notificationService.error(errMsg);
        } finally {
            setTransferringStock(false);
        }
    };

    const handleConfirmDelete = async () => {
        if (!warehouseToDelete || !warehouseToDelete.id) return;
        if (blockingLoading || blockingProducts.length > 0) return;
        const targetId = Number(warehouseToDelete.id) || warehouseToDelete.id;

        if (deletingId) return;

        try {
            setDeletingId(targetId);
            setModalError(null);

            const res = await warehouseService.deleteWarehouse(targetId);

            const successMsg = res?.message || `Warehouse #${targetId} deleted successfully.`;
            setDeleteFeedback({
                type: 'success',
                message: successMsg,
                warehouseId: targetId
            });
            notificationService.success(successMsg);

            setWarehouseToDelete(null);
            setModalError(null);

            if (selectedWarehouseId === targetId) {
                handleCloseModal();
            }

            await fetchWarehouses();
            await fetchDashboard();
        } catch (err) {
            console.error(`Failed to delete warehouse #${targetId}:`, err);

            const status = err?.response?.status;
            const resData = err?.response?.data;

            let backendMessage =
                resData?.message ||
                (typeof resData?.detail === 'string' ? resData.detail : null) ||
                resData?.detail?.message ||
                (Array.isArray(resData?.detail) && resData.detail[0]?.msg ? resData.detail[0].msg : null) ||
                err?.message ||
                "Failed to delete warehouse.";

            if (status === 409) {
                const conflictDetail = "Active stock restriction: Products have active stock stored here. All inventory must be transferred or cleared before this warehouse can be deleted.";
                setModalError({
                    isConflict: true,
                    message: backendMessage,
                    detail: conflictDetail
                });
                setDeleteFeedback({
                    type: 'conflict',
                    message: backendMessage,
                    detail: conflictDetail,
                    warehouseId: targetId
                });
                notificationService.error(backendMessage);
                loadBlockingProducts(warehouseToDelete);
            } else if (status === 401) {
                const authMsg = "Authentication expired. Please log in again.";
                setModalError({ isConflict: false, message: authMsg });
                setDeleteFeedback({ type: 'error', message: authMsg, warehouseId: targetId });
            } else if (status === 403) {
                const forbiddenMsg = backendMessage || "You do not have permission to delete this warehouse.";
                setModalError({ isConflict: false, message: forbiddenMsg });
                setDeleteFeedback({ type: 'error', message: forbiddenMsg, warehouseId: targetId });
            } else if (status === 404) {
                const notFoundMsg = backendMessage || `Warehouse #${targetId} was not found on the server.`;
                setModalError({ isConflict: false, message: notFoundMsg });
                setDeleteFeedback({ type: 'error', message: notFoundMsg, warehouseId: targetId });
            } else {
                setModalError({ isConflict: false, message: backendMessage });
                setDeleteFeedback({ type: 'error', message: backendMessage, warehouseId: targetId });
            }
        } finally {
            setDeletingId(null);
        }
    };

    const handleToggleStatus = async (warehouse) => {
        if (!warehouse || !warehouse.id || togglingStatusId) return;
        const currentActive = warehouse.is_active === true || warehouse.status === 'Active' || warehouse.status === 'active';
        const newActive = !currentActive;

        try {
            setTogglingStatusId(warehouse.id);
            setStatusToast(null);

            // Call PATCH /api/v1/warehouses/{warehouse_id}/status
            const res = await updateWarehouseStatus(warehouse.id, newActive);
            const updated =
                res?.data && typeof res.data === "object" && !Array.isArray(res.data)
                    ? res.data
                    : res;
            const resolvedActive =
                updated && typeof updated.is_active === "boolean"
                    ? updated.is_active
                    : newActive;
            const resolvedName =
                updated?.warehouse_name || updated?.name || whName;

            const applyUpdated = (list) =>
                list.map((w) =>
                    w.id === warehouse.id
                        ? {
                              ...w,
                              ...(updated && typeof updated === "object" ? updated : {}),
                              is_active: resolvedActive,
                              status: resolvedActive ? "Active" : "Inactive",
                          }
                        : w
                );

            setRawWarehouses(applyUpdated);
            setWarehouses(applyUpdated);

            const successMsg =
                res?.message ||
                `Warehouse "${resolvedName}" status changed to ${resolvedActive ? "Active" : "Inactive"} successfully.`;
            setStatusToast({
                type: "success",
                message: successMsg,
            });
            notificationService.success(successMsg);

            // Re-fetch to ensure fresh server sync
            await Promise.allSettled([fetchWarehouses(), fetchDashboard()]);
        } catch (err) {
            console.error("Failed to update warehouse status:", err);

            const errMsg =
                err?.response?.data?.detail?.message ||
                (typeof err?.response?.data?.detail === "string" ? err.response.data.detail : null) ||
                err?.response?.data?.message ||
                err?.message ||
                "Failed to update warehouse status.";

            setStatusToast({
                type: "error",
                message: errMsg,
            });
            notificationService.error(errMsg);
        } finally {
            setTogglingStatusId(null);
        }
    };


    const handleRefresh = () => {
        fetchWarehouses();
        fetchDashboard();
    };

    useEffect(() => {
        if (hasFetchedRef.current) return;
        hasFetchedRef.current = true;
        fetchWarehouses();
        fetchDashboard();
        // Load available stores on mount for store filter dropdown
        listStores()
            .then((res) => {
                const list =
                    (Array.isArray(res?.data?.data) && res.data.data) ||
                    (Array.isArray(res?.data?.items) && res.data.items) ||
                    (Array.isArray(res?.data?.stores) && res.data.stores) ||
                    (Array.isArray(res?.data) && res.data) ||
                    (Array.isArray(res?.items) && res.items) ||
                    (Array.isArray(res?.stores) && res.stores) ||
                    (Array.isArray(res) ? res : []);
                setAvailableStores(list);
            })
            .catch((err) => {
                console.error("Failed to load stores for warehouse filters:", err);
            });
    }, []);

    useEffect(() => {
        const queryId = searchParams?.get('id') || searchParams?.get('warehouse_id');
        if (queryId) {
            handleViewWarehouse(queryId);
        }
    }, [searchParams]);

    useEffect(() => {
        if (isAddModalOpen && availableStores.length === 0) {
            setLoadingStores(true);
            listStores()
                .then((res) => {
                    const list = res?.data?.data || res?.data || (Array.isArray(res) ? res : []);
                    setAvailableStores(list);
                })
                .catch((err) => {
                    console.error("Failed to load stores for warehouse modal:", err);
                })
                .finally(() => {
                    setLoadingStores(false);
                });
        }
    }, [isAddModalOpen]);

    const handleOpenAddModal = () => {
        setAddFormData(initialAddForm);
        setValidationErrors({});
        setAddFormError(null);
        setAddFormSuccess(null);
        setIsAddModalOpen(true);
    };

    const handleCloseAddModal = () => {
        if (isSubmittingWarehouse) return;
        setIsAddModalOpen(false);
        setValidationErrors({});
        setAddFormError(null);
        setAddFormSuccess(null);
    };

    const validateAddWarehouseForm = () => {
        const errors = {};
        const trimmedName = String(addFormData.name || "").trim();
        const trimmedCode = String(addFormData.code || "").trim();
        const trimmedAddress = String(addFormData.address || "").trim();

        if (!trimmedName) {
            errors.name = "Warehouse name is required";
        } else if (trimmedName.length < 2) {
            errors.name = "Warehouse name must be at least 2 characters";
        } else if (trimmedName.length > 100) {
            errors.name = "Warehouse name cannot exceed 100 characters";
        }

        if (!trimmedCode) {
            errors.code = "Warehouse code is required";
        } else if (trimmedCode.length < 2) {
            errors.code = "Warehouse code must be at least 2 characters";
        } else if (trimmedCode.length > 50) {
            errors.code = "Warehouse code cannot exceed 50 characters";
        } else if (/^\d+$/.test(trimmedCode)) {
            // Backend validation rule: 'Warehouse code cannot contain only numbers'
            errors.code = "Warehouse code cannot contain only numbers. Please include letters (e.g. WH-001 or WH01).";
        }

        if (trimmedAddress && trimmedAddress.length < 5) {
            errors.address = "Address must be at least 5 characters if provided";
        } else if (trimmedAddress && trimmedAddress.length > 500) {
            errors.address = "Address cannot exceed 500 characters";
        }

        setValidationErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleCreateWarehouse = async (e) => {
        if (e && e.preventDefault) e.preventDefault();
        if (submittingWarehouseRef.current || isSubmittingWarehouse) return;

        if (!validateAddWarehouseForm()) {
            return;
        }

        try {
            submittingWarehouseRef.current = true;
            setIsSubmittingWarehouse(true);
            setAddFormError(null);
            setAddFormSuccess(null);

            const payload = {
                warehouse_name: addFormData.name.trim(),
                code: addFormData.code.trim().toUpperCase(),
            };

            if (addFormData.store_id && Number(addFormData.store_id) > 0) {
                payload.store_id = Number(addFormData.store_id);
            }

            if (addFormData.address && addFormData.address.trim()) {
                payload.address = addFormData.address.trim();
            }

            console.log("Submitting new warehouse:", payload);
            const createdRes = await createWarehouse(payload);
            const createdName =
                createdRes?.warehouse_name ||
                createdRes?.data?.warehouse_name ||
                payload.warehouse_name;

            setAddFormSuccess("Warehouse created successfully!");
            notificationService.success(`Warehouse "${createdName}" created successfully!`);

            // Refresh warehouse list and dashboard statistics
            await fetchWarehouses();
            await fetchDashboard();

            setTimeout(() => {
                setIsAddModalOpen(false);
                setAddFormData(initialAddForm);
                setAddFormSuccess(null);
            }, 800);
        } catch (err) {
            console.error("Create Warehouse Error:", err);
            const data = err?.response?.data;
            const backendErrors = {};

            // 1. Extract field-level errors (FastAPI 422: detail = [{ loc, msg, type }] or errors = [{ field, message }])
            if (Array.isArray(data?.errors)) {
                data.errors.forEach((e) => {
                    if (e.field) {
                        const mappedField = e.field === "warehouse_name" ? "name" : e.field;
                        backendErrors[mappedField] = e.message;
                    }
                });
            }

            if (Array.isArray(data?.detail)) {
                data.detail.forEach((d) => {
                    const field = Array.isArray(d.loc)
                        ? d.loc[d.loc.length - 1]
                        : null;
                    if (field && typeof field === "string") {
                        const mappedField = field === "warehouse_name" ? "name" : field;
                        const cleanMsg = (d.msg || "").replace(/^Value error,\s*/i, "");
                        backendErrors[mappedField] = cleanMsg;
                    }
                });
            }

            if (Object.keys(backendErrors).length > 0) {
                setValidationErrors((prev) => ({ ...prev, ...backendErrors }));
            }

            // 2. Banner error message
            const errorMsg =
                data?.message ||
                (typeof data?.detail === "string" ? data.detail : null) ||
                (Array.isArray(data?.detail)
                    ? data.detail
                        .map((d) => {
                            const loc = Array.isArray(d.loc)
                                ? d.loc.filter((p) => p !== "body").join(".")
                                : "";
                            const cleanMsg = (d.msg || "").replace(/^Value error,\s*/i, "");
                            return loc ? `${loc}: ${cleanMsg}` : cleanMsg;
                        })
                        .join(" | ")
                    : null) ||
                err?.message ||
                "Failed to create warehouse. Please check the entered data.";

            setAddFormError(errorMsg);
        } finally {
            submittingWarehouseRef.current = false;
            setIsSubmittingWarehouse(false);
        }
    };

    const handleOpenEditModal = (wh) => {
        if (!wh) return;
        setEditingWarehouse(wh);
        const rawCode = wh.code ?? wh.warehouse_code ?? wh.warehouseCode ?? wh.wh_code ?? "";
        setEditFormData({
            name: wh.name || wh.warehouse_name || "",
            code: (rawCode !== undefined && rawCode !== null && String(rawCode).trim() !== "—") ? String(rawCode).trim() : "",
            store_id: wh.store_id ?? wh.storeId ?? "",
            address: wh.address || wh.location || "",
            is_active: wh.is_active !== false && wh.status !== 'Inactive' && wh.status !== 'inactive',
        });
        setEditValidationErrors({});
        setEditFormError(null);
        setEditFormSuccess(null);
        setIsEditModalOpen(true);

        if (availableStores.length === 0) {
            setLoadingStores(true);
            listStores()
                .then((res) => {
                    const list = res?.data?.data || res?.data || (Array.isArray(res) ? res : []);
                    setAvailableStores(list);
                })
                .catch((err) => {
                    console.error("Failed to load stores for warehouse modal:", err);
                })
                .finally(() => {
                    setLoadingStores(false);
                });
        }
    };

    const handleCloseEditModal = () => {
        if (isSubmittingEdit) return;
        setIsEditModalOpen(false);
        setEditingWarehouse(null);
        setEditValidationErrors({});
        setEditFormError(null);
        setEditFormSuccess(null);
    };

    const validateEditWarehouseForm = () => {
        const errors = {};
        const trimmedName = String(editFormData.name || "").trim();
        const trimmedCode = String(editFormData.code || "").trim();
        const trimmedAddress = String(editFormData.address || "").trim();

        if (!trimmedName) {
            errors.name = "Warehouse name is required";
        } else if (trimmedName.length < 2) {
            errors.name = "Warehouse name must be at least 2 characters";
        } else if (trimmedName.length > 100) {
            errors.name = "Warehouse name cannot exceed 100 characters";
        }

        if (!trimmedCode) {
            errors.code = "Warehouse code is required";
        } else if (trimmedCode.length < 2) {
            errors.code = "Warehouse code must be at least 2 characters";
        } else if (trimmedCode.length > 50) {
            errors.code = "Warehouse code cannot exceed 50 characters";
        } else if (/^\d+$/.test(trimmedCode)) {
            errors.code = "Warehouse code cannot contain only numbers. Please include letters (e.g. WH-001 or WH01).";
        }

        if (trimmedAddress && trimmedAddress.length < 5) {
            errors.address = "Address must be at least 5 characters if provided";
        } else if (trimmedAddress && trimmedAddress.length > 500) {
            errors.address = "Address cannot exceed 500 characters";
        }

        setEditValidationErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleUpdateWarehouse = async (e) => {
        if (e && e.preventDefault) e.preventDefault();
        if (isSubmittingEdit || !editingWarehouse?.id) return;

        if (!validateEditWarehouseForm()) {
            return;
        }

        try {
            setIsSubmittingEdit(true);
            setEditFormError(null);
            setEditFormSuccess(null);

            const targetId = Number(editingWarehouse.id) || editingWarehouse.id;
            const payload = {
                name: editFormData.name.trim(),
                code: editFormData.code.trim().toUpperCase(),
                is_active: Boolean(editFormData.is_active),
            };

            if (editFormData.store_id && Number(editFormData.store_id) > 0) {
                payload.store_id = Number(editFormData.store_id);
            } else {
                payload.store_id = null;
            }

            if (editFormData.address && editFormData.address.trim()) {
                payload.address = editFormData.address.trim();
            } else {
                payload.address = null;
            }

            console.log(`Submitting update for warehouse #${targetId}:`, payload);
            const res = await updateWarehouse(targetId, payload);

            const successMsg = res?.message || `Warehouse #${targetId} updated successfully!`;
            setEditFormSuccess(successMsg);

            await fetchWarehouses();
            await fetchDashboard();

            if (selectedWarehouseId === targetId) {
                handleViewWarehouse(targetId);
            }

            setTimeout(() => {
                setIsEditModalOpen(false);
                setEditingWarehouse(null);
                setEditFormSuccess(null);
            }, 800);
        } catch (err) {
            console.error("Update Warehouse Error:", err);
            const data = err?.response?.data;
            const backendErrors = {};

            if (Array.isArray(data?.errors)) {
                data.errors.forEach((e) => {
                    if (e.field) {
                        backendErrors[e.field] = e.message;
                    }
                });
            }

            if (Array.isArray(data?.detail)) {
                data.detail.forEach((d) => {
                    const field = Array.isArray(d.loc)
                        ? d.loc[d.loc.length - 1]
                        : null;
                    if (field && typeof field === "string") {
                        const cleanMsg = (d.msg || "").replace(/^Value error,\s*/i, "");
                        backendErrors[field] = cleanMsg;
                    }
                });
            }

            if (Object.keys(backendErrors).length > 0) {
                setEditValidationErrors((prev) => ({ ...prev, ...backendErrors }));
            }

            const errorMsg =
                data?.message ||
                (typeof data?.detail === "string" ? data.detail : null) ||
                data?.detail?.message ||
                (Array.isArray(data?.detail)
                    ? data.detail
                        .map((d) => {
                            const loc = Array.isArray(d.loc)
                                ? d.loc.filter((p) => p !== "body").join(".")
                                : "";
                            const cleanMsg = (d.msg || "").replace(/^Value error,\s*/i, "");
                            return loc ? `${loc}: ${cleanMsg}` : cleanMsg;
                        })
                        .join(" | ")
                    : null) ||
                err?.message ||
                "Failed to update warehouse. Please check the entered data.";

            setEditFormError(errorMsg);
        } finally {
            setIsSubmittingEdit(false);
        }
    };

    const dashboardData = dashboard?.data ?? dashboard;

    const totalWarehouses = dashboardLoading
        ? "..."
        : (dashboardData?.total_warehouses !== undefined && dashboardData?.total_warehouses !== null)
            ? formatWarehouseCount(dashboardData.total_warehouses)
            : (warehouseCounts?.total !== undefined && warehouseCounts?.total !== null)
                ? formatWarehouseCount(warehouseCounts.total)
                : "--";

    const activeWarehouses = dashboardLoading
        ? "..."
        : (dashboardData?.active_warehouses !== undefined && dashboardData?.active_warehouses !== null)
            ? formatWarehouseCount(dashboardData.active_warehouses)
            : (warehouseCounts?.active !== undefined && warehouseCounts?.active !== null)
                ? formatWarehouseCount(warehouseCounts.active)
                : "--";

    const inactiveWarehouses = dashboardLoading
        ? "..."
        : (dashboardData?.inactive_warehouses !== undefined && dashboardData?.inactive_warehouses !== null)
            ? formatWarehouseCount(dashboardData.inactive_warehouses)
            : (warehouseCounts?.inactive !== undefined && warehouseCounts?.inactive !== null)
                ? formatWarehouseCount(warehouseCounts.inactive)
                : "--";

    const totalStockUnits = dashboardLoading
        ? "..."
        : (dashboardData?.total_stock_units !== undefined && dashboardData?.total_stock_units !== null)
            ? formatWarehouseStockUnits(dashboardData.total_stock_units)
            : "--";

    const totalStockValue = dashboardLoading
        ? "..."
        : (dashboardData?.total_stock_value !== undefined && dashboardData?.total_stock_value !== null)
            ? formatWarehouseStockValue(dashboardData.total_stock_value)
            : "--";

    const WarehouseStatCard = ({ label, value, sub, icon, iconBg, iconColor, accentColor, trendType }) => (
        <div className={`wh-stat-card wh-stat-card-${accentColor || 'indigo'}`}>
            <div className="wh-stat-card-header">
                <span className="wh-stat-label">{label}</span>
                <div className="wh-stat-icon-wrapper" style={{ background: iconBg, color: iconColor }}>
                    {icon}
                </div>
            </div>
            <div className="wh-stat-value" title={String(value)}>
                {value}
            </div>
            {sub && (
                <div className="wh-stat-sub">
                    <span className={`wh-stat-dot wh-stat-dot-${trendType || 'neutral'}`} />
                    <span>{sub}</span>
                </div>
            )}
        </div>
    );

    return (
        <PageContainer className="warehouse-page-root">
            {/* 1. Page Header */}
            <PageHeader
                title="Warehouses"
                                icon={<BsBuildings />}
                actions={
                    <>
                        <button
                            type="button"
                            onClick={handleOpenAddModal}
                            title="Add New Warehouse"
                            aria-label="Add New Warehouse"
                            className="adm-btn-primary"
                        >
                            <BsPlus size={18} />
                            <span>Add Warehouse</span>
                        </button>
                    </>
                }
            />

            {/* 2. Dashboard-Aligned KPI Summary Cards */}
            <KpiGrid columns={5} ariaLabel="Warehouse Summary Indicators">
                <KpiCard
                    title="Total Warehouses"
                    value={dashboardLoading ? '...' : totalWarehouses}
                    subtitle="Registered stock locations"
                    subtitleColor="#64748b"
                    icon={<BsBuildings />}
                    accentColor="#6366f1"
                    valueColor="#4338ca"
                    loading={dashboardLoading}
                    active={statusFilter === 'all'}
                    tooltip="Show all warehouses"
                    onClick={() => {
                        setStatusFilter('all');
                        fetchWarehouses({ statusFilter: 'all', page: 1 });
                    }}
                />
                <KpiCard
                    title="Active Warehouses"
                    value={dashboardLoading ? '...' : activeWarehouses}
                    subtitle="Operational & ready"
                    subtitleColor="#059669"
                    icon={<BsCheckCircleFill />}
                    accentColor="#10b981"
                    valueColor="#059669"
                    loading={dashboardLoading}
                    active={statusFilter === 'active'}
                    tooltip="Click to filter active warehouses"
                    onClick={() => {
                        setStatusFilter('active');
                        fetchWarehouses({ statusFilter: 'active', page: 1 });
                    }}
                />
                <KpiCard
                    title="Inactive Warehouses"
                    value={dashboardLoading ? '...' : inactiveWarehouses}
                    subtitle={Number(inactiveWarehouses) > 0 ? "Requires attention" : "All operational"}
                    subtitleColor={Number(inactiveWarehouses) > 0 ? "#dc2626" : "#64748b"}
                    icon={<BsExclamationTriangle />}
                    accentColor={Number(inactiveWarehouses) > 0 ? "#ef4444" : "#64748b"}
                    valueColor={Number(inactiveWarehouses) > 0 ? "#dc2626" : "#334155"}
                    loading={dashboardLoading}
                    active={statusFilter === 'inactive'}
                    tooltip="Click to filter inactive warehouses"
                    onClick={() => {
                        setStatusFilter('inactive');
                        fetchWarehouses({ statusFilter: 'inactive', page: 1 });
                    }}
                />
                <KpiCard
                    title="Total Stock Units"
                    value={dashboardLoading ? '...' : totalStockUnits}
                    subtitle="Units in warehouses"
                    subtitleColor="#64748b"
                    icon={<BsBoxSeam />}
                    accentColor="#0284c7"
                    valueColor="#0369a1"
                    loading={dashboardLoading}
                    tooltip="Total stock units across warehouses"
                />
                <KpiCard
                    title="Total Stock Value"
                    value={dashboardLoading ? '...' : totalStockValue}
                    subtitle="Inventory valuation"
                    subtitleColor="#64748b"
                    icon={<BsCashStack />}
                    accentColor="#7c3aed"
                    valueColor="#6d28d9"
                    loading={dashboardLoading}
                    tooltip="Total inventory valuation"
                />
            </KpiGrid>

            {dashboardError && (
                <div style={{
                    fontSize: 12.5,
                    color: '#b91c1c',
                    background: '#fef2f2',
                    padding: '8px 14px',
                    borderRadius: 8,
                    border: '1px solid #fee2e2',
                    marginBottom: 20
                }}>
                    Note: Could not refresh dashboard counts ({dashboardError}).
                </div>
            )}

            {/* Warehouse Delete Feedback Banner */}
            {deleteFeedback && (
                <div style={{
                    borderRadius: 10,
                    padding: '14px 18px',
                    marginBottom: 20,
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: 12,
                    background: deleteFeedback.type === 'success'
                        ? '#ecfdf5'
                        : (deleteFeedback.type === 'conflict' ? '#fffbeb' : '#fef2f2'),
                    border: `1px solid ${
                        deleteFeedback.type === 'success'
                            ? '#a7f3d0'
                            : (deleteFeedback.type === 'conflict' ? '#fde68a' : '#fecaca')
                    }`,
                    color: deleteFeedback.type === 'success'
                        ? '#065f46'
                        : (deleteFeedback.type === 'conflict' ? '#92400e' : '#991b1b')
                }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                        {deleteFeedback.type === 'success' ? (
                            <BsCheckCircleFill size={18} style={{ color: '#059669', marginTop: 2, flexShrink: 0 }} />
                        ) : (
                            <BsExclamationTriangle size={18} style={{
                                color: deleteFeedback.type === 'conflict' ? '#d97706' : '#dc2626',
                                marginTop: 2,
                                flexShrink: 0
                            }} />
                        )}
                        <div>
                            <strong style={{ display: 'block', fontSize: 13.5, fontWeight: 700, marginBottom: 2 }}>
                                {deleteFeedback.type === 'success'
                                    ? 'Warehouse Deleted'
                                    : (deleteFeedback.type === 'conflict' ? 'Cannot Delete Warehouse (Active Stock Conflict)' : 'Failed to Delete Warehouse')}
                            </strong>
                            <p style={{ margin: 0, fontSize: 13, lineHeight: 1.4 }}>
                                {deleteFeedback.message}
                            </p>
                            {deleteFeedback.detail && (
                                <p style={{ margin: '6px 0 0 0', fontSize: 12, opacity: 0.9, lineHeight: 1.4 }}>
                                    {deleteFeedback.detail}
                                </p>
                            )}
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => setDeleteFeedback(null)}
                        style={{
                            background: 'transparent',
                            border: 'none',
                            color: 'currentColor',
                            opacity: 0.7,
                            fontSize: 16,
                            lineHeight: 1,
                            cursor: 'pointer',
                            padding: '2px 6px'
                        }}
                        title="Dismiss"
                    >
                        &times;
                    </button>
                </div>
            )}

            {/* Status Update Toast Notification */}
            {statusToast && (
                <div style={{
                    borderRadius: 10,
                    padding: '12px 18px',
                    marginBottom: 18,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    background: statusToast.type === 'success' ? '#ecfdf5' : '#fef2f2',
                    border: `1px solid ${statusToast.type === 'success' ? '#a7f3d0' : '#fecaca'}`,
                    color: statusToast.type === 'success' ? '#065f46' : '#991b1b',
                    boxShadow: '0 2px 4px rgba(0,0,0,0.04)'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        {statusToast.type === 'success' ? (
                            <BsCheckCircleFill size={18} style={{ color: '#059669', flexShrink: 0 }} />
                        ) : (
                            <BsExclamationTriangle size={18} style={{ color: '#dc2626', flexShrink: 0 }} />
                        )}
                        <span style={{ fontSize: 13.5, fontWeight: 600 }}>
                            {statusToast.message}
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setStatusToast(null)}
                        style={{
                            background: 'transparent',
                            border: 'none',
                            color: 'currentColor',
                            opacity: 0.7,
                            fontSize: 16,
                            lineHeight: 1,
                            cursor: 'pointer',
                            padding: '2px 6px'
                        }}
                        title="Dismiss"
                    >
                        &times;
                    </button>
                </div>
            )}



            {/* Search and Filters Toolbar Container */}
            <SectionCard
                title="Search & Filter Warehouses"
                subtitle="Filter stock locations by name, code, location or operational status"
                icon={<BsFunnel />}
                iconVariant="blue"
            >
                <div className="wh-toolbar-row">
                    {/* 1. Search Input */}
                    <form onSubmit={handleSearchSubmit} className="wh-search-form">
                        <div className="wh-search-input-container">
                            <SearchInput
                                className="wh-search-input-wrap"
                                placeholder="Search by name, code, location, ID..."
                                value={search}
                                onChange={(e) => {
                                    setSearch(e.target.value);
                                    setPage(1);
                                }}
                                icon={<BsSearch size={14} />}
                            />
                            {search && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSearch("");
                                        setPage(1);
                                        if (allWarehousesRef.current && allWarehousesRef.current.length > 0) {
                                            setRawWarehouses(allWarehousesRef.current);
                                        }
                                    }}
                                    title="Clear search"
                                    aria-label="Clear search"
                                    className="wh-search-clear-btn"
                                >
                                    <BsX size={14} />
                                </button>
                            )}
                        </div>
                    </form>

                    {/* 2. Status Filter Dropdown */}
                    <div className="wh-filter-wrapper wh-status-filter-wrapper">
                        <BsActivity className="wh-filter-prefix-icon" size={13} />
                        <select
                            className={`wh-filter-select ${statusFilter !== 'all' ? 'is-active' : ''}`}
                            value={statusFilter}
                            onChange={(e) => {
                                const val = e.target.value;
                                setStatusFilter(val);
                                fetchWarehouses({ statusFilter: val, page: 1 });
                            }}
                            aria-label="Filter by status"
                        >
                            <option value="all">All Status</option>
                            <option value="active">Active Only</option>
                            <option value="inactive">Inactive Only</option>
                        </select>
                        <BsChevronDown size={11} className="wh-filter-select-icon" />
                    </div>
                </div>
            </SectionCard>

            {loading ? (
                <div style={{ textAlign: 'center', padding: '48px 20px', color: '#6b7280' }}>
                    <div style={{
                        display: 'inline-block',
                        width: 32,
                        height: 32,
                        border: '3px solid #e5e7eb',
                        borderTopColor: '#6366f1',
                        borderRadius: '50%',
                        animation: 'spin 1s linear infinite',
                        marginBottom: 12
                    }} />
                    <p style={{ margin: 0, fontSize: 14, fontWeight: 500 }}>Loading warehouses...</p>
                </div>
            ) : error ? (
                <div style={{
                    background: '#fef2f2',
                    border: '1px solid #fee2e2',
                    borderRadius: 12,
                    padding: '20px 24px',
                    color: '#dc2626',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 14
                }}>
                    <BsExclamationTriangle size={22} style={{ marginTop: 2, flexShrink: 0 }} />
                    <div style={{ flex: 1 }}>
                        <strong style={{ display: 'block', fontSize: 15, fontWeight: 700, marginBottom: 4 }}>
                            Unable to load warehouses
                        </strong>
                        <p style={{ fontSize: 13, color: '#b91c1c', margin: '0 0 12px 0' }}>{error}</p>
                        <button
                            onClick={() => fetchWarehouses()}
                            style={{
                                background: '#dc2626',
                                color: '#ffffff',
                                border: 'none',
                                padding: '6px 14px',
                                borderRadius: 6,
                                fontSize: 12.5,
                                fontWeight: 600,
                                cursor: 'pointer'
                            }}
                        >
                            Try Again
                        </button>
                    </div>
                </div>
            ) : filteredWarehouses.length === 0 ? (
                <div style={{
                    textAlign: 'center',
                    padding: '48px 20px',
                    background: '#fff',
                    borderRadius: 12,
                    border: '1px solid #e5e7eb',
                    color: '#6b7280'
                }}>
                    {search.trim() || statusFilter !== 'all' || storeFilter !== 'all' ? (
                        <>
                            <BsSearch size={34} style={{ color: '#9ca3af', marginBottom: 12 }} />
                            <h3 style={{ fontSize: 16, fontWeight: 700, color: '#111827', margin: '0 0 6px 0' }}>
                                No Matching Warehouses Found
                            </h3>
                            <p style={{ margin: '0 0 16px 0', fontSize: 13, color: '#6b7280' }}>
                                No active or registered warehouses matched your search criteria {search.trim() ? `for "${search.trim()}"` : ''} {storeFilter !== 'all' ? `(Store #${storeFilter})` : ''}.
                            </p>
                            <button
                                type="button"
                                onClick={handleResetFilters}
                                style={{
                                    background: '#f3f4f6',
                                    color: '#374151',
                                    border: '1px solid #d1d5db',
                                    padding: '7px 16px',
                                    borderRadius: 8,
                                    fontSize: 13,
                                    fontWeight: 600,
                                    cursor: 'pointer'
                                }}
                            >
                                Clear Search & Filters
                            </button>
                        </>
                    ) : (
                        <>
                            <BsBuildings size={36} style={{ color: '#9ca3af', marginBottom: 12 }} />
                            <h3 style={{ fontSize: 16, fontWeight: 700, color: '#111827', margin: '0 0 6px 0' }}>
                                No Warehouses Found
                            </h3>
                            <p style={{ margin: 0, fontSize: 13 }}>There are currently no warehouses registered in this tenant.</p>
                        </>
                    )}
                </div>
            ) : (
                <>
                    {viewMode === "table" ? (
                    <SectionCard
                        title="Warehouses Directory"
                        subtitle={`Showing ${filteredWarehouses.length} ${filteredWarehouses.length === 1 ? 'warehouse' : 'warehouses'}${search.trim() ? ` matching "${search.trim()}"` : ''}`}
                        icon={<BsBuildings />}
                        iconVariant="blue"
                        className="wh-table-section-card"
                    >
                        <div className="warehouse-table-scroll dashboard-table-wrap custom-scrollbar">
                            <table className="warehouse-table dashboard-table">
                                <colgroup>
                                    <col className="wh-col-code" style={{ width: '14%' }} />
                                    <col className="wh-col-name" style={{ width: '23%' }} />
                                    <col className="wh-col-location" style={{ width: '30%' }} />
                                    <col className="wh-col-date" style={{ width: '13%' }} />
                                    <col className="wh-col-status" style={{ width: '10%' }} />
                                    <col className="wh-col-action" style={{ width: '10%' }} />
                                </colgroup>
                                <thead className="wh-thead">
                                    <tr className="wh-thead-row">
                                        <th className="wh-th wh-col-code" style={{ textAlign: 'left' }}>Warehouse Code</th>
                                        <th className="wh-th wh-col-name" style={{ textAlign: 'left' }}>Warehouse Name</th>
                                        <th className="wh-th wh-col-location" style={{ textAlign: 'left' }}>Address / Location</th>
                                        <th className="wh-th wh-col-date" style={{ textAlign: 'center' }}>Created Date</th>
                                        <th className="wh-th wh-col-status" style={{ textAlign: 'center' }}>Status</th>
                                        <th className="wh-th wh-col-action" style={{ textAlign: 'center' }}>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {paginatedWarehouses.map((wh, i) => {
                                        const rawCode = wh.code ?? wh.warehouse_code ?? wh.warehouseCode ?? wh.wh_code;
                                        const code = (rawCode !== undefined && rawCode !== null && String(rawCode).trim() !== "")
                                            ? String(rawCode).trim()
                                            : "—";
                                        const name = wh.warehouse_name || wh.name || `Warehouse #${wh.id || (i + 1)}`;
                                        const address = wh.address || wh.location || "Address not provided";
                                        const storeId = wh.store_id ?? wh.storeId;
                                        const storeName = wh.store_name || wh.storeName;
                                        const tenantId = wh.tenant_id ?? wh.tenantId;
                                        const isActive = wh.is_active === true || wh.status === "Active" || wh.status === "active";

                                        return (
                                            <tr key={wh.id || i} className="wh-tbody-row">
                                                <td className="wh-col-code" style={{ textAlign: 'left' }}>
                                                    {code !== "—" ? (
                                                        <span className="wh-code-badge">{code}</span>
                                                    ) : (
                                                        <span className="wh-empty-dash">—</span>
                                                    )}
                                                </td>
                                                <td className="wh-col-name" style={{ textAlign: 'left' }}>
                                                    <div className="wh-name-wrap">
                                                        <span className="wh-name-text" title={name}>{name}</span>
                                                    </div>
                                                </td>
                                                <td className="wh-col-location" style={{ textAlign: 'left' }}>
                                                    <div className="wh-location-wrap">
                                                        <div className="wh-location-row">
                                                            <BsGeoAlt className="wh-location-icon" size={12} />
                                                            <span className="wh-address-text" title={address}>{address}</span>
                                                        </div>
                                                        {wh.city && <span className="wh-city-sub">{wh.city}{wh.state ? `, ${wh.state}` : ''}</span>}
                                                    </div>
                                                </td>
                                                {false && (<td className="wh-col-tenant" style={{ textAlign: 'center' }}>
                                                    {tenantId !== undefined && tenantId !== null ? (
                                                        <span className="wh-tenant-badge">#{tenantId}</span>
                                                    ) : (
                                                        <span className="wh-empty-dash">—</span>
                                                    )}
                                                </td>)}
                                                <td className="wh-col-date wh-td-date" style={{ textAlign: 'center' }}>
                                                    {wh.created_at ? new Date(wh.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—'}
                                                </td>
                                                <td className="wh-col-status" style={{ textAlign: 'center' }}>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleToggleStatus(wh)}
                                                        disabled={togglingStatusId === wh.id}
                                                        title={togglingStatusId === wh.id ? "Updating status..." : `Click to change status to ${isActive ? 'Inactive' : 'Active'}`}
                                                        className={`status-pill wh-status-pill ${isActive ? 'status-badge-success is-active' : 'status-badge-danger is-inactive'}`}
                                                    >
                                                        {togglingStatusId === wh.id ? (
                                                            <>
                                                                <span className="wh-spinner" />
                                                                <span>Updating...</span>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <span className={`wh-status-dot ${isActive ? 'is-active' : 'is-inactive'}`} />
                                                                <span>{isActive ? 'Active' : 'Inactive'}</span>
                                                            </>
                                                        )}
                                                    </button>
                                                </td>
                                                <td className="wh-col-action wh-td-action" style={{ textAlign: 'center' }}>
                                                    <div className="wh-actions">
                                                        {/* VIEW */}
                                                        <button
                                                            type="button"
                                                            className="adm-btn-action"
                                                            onClick={() => handleToggleStatus(wh)}
                                                            disabled={togglingStatusId === wh.id}
                                                            data-tooltip={wh.is_active ? "Deactivate Warehouse" : "Activate Warehouse"}
                                                            title={wh.is_active ? "Deactivate Warehouse" : "Activate Warehouse"}
                                                            aria-label={wh.is_active ? "Deactivate Warehouse" : "Activate Warehouse"}
                                                            style={{
                                                                background: wh.is_active ? '#fef3c7' : '#dcfce7',
                                                                color: wh.is_active ? '#d97706' : '#15803d',
                                                                border: 'none',
                                                                borderRadius: 6,
                                                                padding: '6px 8px',
                                                                cursor: togglingStatusId === wh.id ? 'not-allowed' : 'pointer',
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center'
                                                            }}
                                                        >
                                                            <BsArrowRepeat size={14} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="adm-btn-action"
                                                            onClick={() => handleViewWarehouse(wh.id)}
                                                            data-tooltip="View Transfers"
                                                            title="View Transfers"
                                                            aria-label="View Transfers"
                                                            style={{
                                                                background: '#eef2ff',
                                                                color: '#4f46e5',
                                                                border: 'none',
                                                                borderRadius: 6,
                                                                padding: '6px 8px',
                                                                cursor: 'pointer',
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center'
                                                            }}
                                                        >
                                                            <BsArrowLeftRight size={14} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="wh-action-btn wh-btn-view"
                                                            data-tooltip="View Warehouse"
                                                            title="View Warehouse"
                                                            aria-label="View Warehouse"
                                                            onClick={() => handleViewWarehouse(wh.id)}
                                                        >
                                                            <BsEye size={14} />
                                                        </button>

                                                        {/* EDIT */}
                                                        <button
                                                            type="button"
                                                            className="wh-action-btn wh-btn-edit"
                                                            data-tooltip="Edit Warehouse"
                                                            title="Edit Warehouse"
                                                            aria-label="Edit Warehouse"
                                                            onClick={() => handleOpenEditModal(wh)}
                                                        >
                                                            <BsPencilFill size={13} />
                                                        </button>

                                                        {/* DELETE */}
                                                        <button
                                                            type="button"
                                                            className="wh-action-btn wh-btn-delete"
                                                            data-tooltip="Delete Warehouse"
                                                            title="Delete Warehouse"
                                                            aria-label="Delete Warehouse"
                                                            disabled={deletingId !== null}
                                                            onClick={() => handleRequestDelete(wh)}
                                                        >
                                                            <BsTrashFill size={13} />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                        {/* Warehouse Table Pagination Controls */}
                        {!loading && filteredWarehouses.length > 0 && (
                            <Pagination
                                page={page}
                                totalPages={totalPages}
                                totalItems={effectiveTotalItems}
                                pageSize={pageSize}
                                onPageChange={(newPage) => {
                                    setPage(newPage);
                                    fetchWarehouses({ page: newPage });
                                }}
                                onPageSizeChange={(newSize) => {
                                    setPageSize(newSize);
                                    setPage(1);
                                    fetchWarehouses({ page: 1, pageSize: newSize });
                                }}
                                pageSizeOptions={[10, 20, 50, 100]}
                                itemLabel={effectiveTotalItems === 1 ? 'warehouse' : 'warehouses'}
                            />
                        )}
                    </SectionCard>) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20 }}>
                        {paginatedWarehouses.map((wh, i) => {
                            const rawCode = wh.code ?? wh.warehouse_code ?? wh.warehouseCode ?? wh.wh_code;
                            const code = (rawCode !== undefined && rawCode !== null && String(rawCode).trim() !== "")
                                ? String(rawCode).trim()
                                : "—";
                            const isActive = wh.is_active === true || wh.status === "Active" || wh.status === "active";
                            const name = wh.warehouse_name || wh.name || `Warehouse #${wh.id || (i + 1)}`;
                            const address = wh.address || wh.location || "Address not provided";
                            const storeId = wh.store_id ?? wh.storeId;
                            const storeName = wh.store_name || wh.storeName;
                            const tenantId = wh.tenant_id ?? wh.tenantId;

                            return (
                                <div
                                    key={wh.id || i}
                                    style={{
                                        background: '#fff',
                                        borderRadius: 12,
                                        border: '1px solid #e5e7eb',
                                        padding: 22,
                                        boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
                                    }}
                                >
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                                        <div>
                                            <span style={{
                                                fontSize: 11,
                                                fontWeight: 700,
                                                color: code !== "—" ? '#6366f1' : '#9ca3af',
                                                background: code !== "—" ? '#eef2ff' : '#f3f4f6',
                                                padding: '2px 8px',
                                                borderRadius: 4
                                            }}>
                                                {code}
                                            </span>
                                            <h3 style={{ fontSize: 16, fontWeight: 700, color: '#111827', margin: '6px 0 2px 0' }}>
                                                {name}
                                            </h3>
                                            <p style={{ fontSize: 12, color: '#6b7280', margin: 0 }}>
                                                {address}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => handleToggleStatus(wh)}
                                            disabled={togglingStatusId === wh.id}
                                            title={togglingStatusId === wh.id ? "Updating status..." : `Click to change status to ${isActive ? 'Inactive' : 'Active'}`}
                                            style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: 5,
                                                background: isActive ? '#ecfdf5' : '#fef2f2',
                                                color: isActive ? '#059669' : '#dc2626',
                                                border: '1px solid ' + (isActive ? '#a7f3d0' : '#fecaca'),
                                                fontSize: 11,
                                                fontWeight: 700,
                                                padding: '3px 10px',
                                                borderRadius: 12,
                                                cursor: togglingStatusId === wh.id ? 'wait' : 'pointer',
                                                transition: 'all 0.15s ease'
                                            }}
                                        >
                                            {togglingStatusId === wh.id ? (
                                                <>
                                                    <span style={{
                                                        display: 'inline-block',
                                                        width: 9,
                                                        height: 9,
                                                        border: '2px solid currentColor',
                                                        borderTopColor: 'transparent',
                                                        borderRadius: '50%',
                                                        animation: 'spin 0.8s linear infinite'
                                                    }} />
                                                    <span>Updating...</span>
                                                </>
                                            ) : (
                                                <>
                                                    <span style={{
                                                        width: 6,
                                                        height: 6,
                                                        borderRadius: '50%',
                                                        background: isActive ? '#10b981' : '#ef4444'
                                                    }} />
                                                    <span>{isActive ? 'Active' : 'Inactive'}</span>
                                                </>
                                            )}
                                        </button>
                                    </div>
                                    <div style={{ borderTop: '1px solid #f3f4f6', paddingTop: 14, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                                        <div>
                                            <span style={{ fontSize: 11, color: '#9ca3af', display: 'block' }}>Warehouse Code</span>
                                            <strong style={{ fontSize: 13, color: '#4f46e5', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                {code}
                                            </strong>
                                        </div>
                                        <div>
                                            <span style={{ fontSize: 11, color: '#9ca3af', display: 'block' }}>Store</span>
                                            <strong style={{ fontSize: 13, color: '#111827', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={storeName || (storeId != null ? `Store #${storeId}` : '-')}>
                                                {storeName ? `${storeName}${storeId != null ? ` (#${storeId})` : ''}` : (storeId != null ? `Store #${storeId}` : (wh.items || '-'))}
                                            </strong>
                                        </div>
                                        <div>
                                            <span style={{ fontSize: 11, color: '#9ca3af', display: 'block' }}>Tenant ID</span>
                                            <strong style={{ fontSize: 14, color: '#10b981' }}>
                                                {tenantId !== undefined && tenantId !== null ? `#${tenantId}` : (wh.value || '-')}
                                            </strong>
                                        </div>
                                        <div>
                                            <span style={{ fontSize: 11, color: '#9ca3af', display: 'block' }}>Created At</span>
                                            <span style={{ fontSize: 12, color: '#374151', fontWeight: 600 }}>
                                                {wh.created_at ? new Date(wh.created_at).toLocaleDateString() : '-'}
                                            </span>
                                        </div>
                                        <div>
                                            <span style={{ fontSize: 11, color: '#9ca3af', display: 'block' }}>Updated At</span>
                                            <span style={{ fontSize: 12, color: '#374151', fontWeight: 600 }}>
                                                {wh.updated_at ? new Date(wh.updated_at).toLocaleDateString() : (wh.created_at ? new Date(wh.created_at).toLocaleDateString() : '-')}
                                            </span>
                                        </div>
                                    </div>
                                    <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #f3f4f6', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8 }}>
                                        <button
                                            type="button"
                                            className="wh-action-btn wh-btn-view"
                                            data-tooltip="View Warehouse"
                                            title="View Warehouse"
                                            aria-label="View Warehouse"
                                            onClick={() => handleViewWarehouse(wh.id)}
                                        >
                                            <BsEye size={14} />
                                        </button>
                                        <button
                                            type="button"
                                            className="wh-action-btn wh-btn-edit"
                                            data-tooltip="Edit Warehouse"
                                            title="Edit Warehouse"
                                            aria-label="Edit Warehouse"
                                            onClick={() => handleOpenEditModal(wh)}
                                        >
                                            <BsPencilFill size={13} />
                                        </button>
                                        <button
                                            type="button"
                                            className="wh-action-btn wh-btn-delete"
                                            data-tooltip="Delete Warehouse"
                                            title="Delete Warehouse"
                                            aria-label="Delete Warehouse"
                                            disabled={deletingId !== null}
                                            onClick={() => handleRequestDelete(wh)}
                                        >
                                            <BsTrashFill size={13} />
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
                
                {/* Pagination for grid view */}
                {viewMode !== "table" && !loading && filteredWarehouses.length > 0 && (
                    <Pagination
                        page={page}
                        totalPages={totalPages}
                        totalItems={effectiveTotalItems}
                        pageSize={pageSize}
                        onPageChange={(newPage) => {
                            setPage(newPage);
                            fetchWarehouses({ page: newPage });
                        }}
                        onPageSizeChange={(newSize) => {
                            setPageSize(newSize);
                            setPage(1);
                            fetchWarehouses({ page: 1, pageSize: newSize });
                        }}
                        pageSizeOptions={[10, 20, 50, 100]}
                        itemLabel={effectiveTotalItems === 1 ? 'warehouse' : 'warehouses'}
                    />
                )}
            </>
        )}

            {/* Warehouse Details Modal (GET /api/v1/warehouses/{id}) */}
            {selectedWarehouseId && (
                <div style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    backgroundColor: 'rgba(15, 23, 42, 0.55)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 9999,
                    padding: 20,
                    backdropFilter: 'blur(3px)'
                }}>
                    <div style={{
                        background: '#ffffff',
                        borderRadius: 14,
                        width: '100%',
                        maxHeight: '90vh',
                        overflowY: 'auto',
                        maxWidth: 780,
                        maxHeight: '90vh',
                        display: 'flex',
                        flexDirection: 'column',
                        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
                        border: '1px solid #e5e7eb',
                        overflow: 'hidden'
                    }}>
                        <div style={{
                            padding: '18px 24px',
                            borderBottom: '1px solid #e5e7eb',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: '#fafafa'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{
                                    width: 34,
                                    height: 34,
                                    borderRadius: 8,
                                    background: '#eef2ff',
                                    color: '#6366f1',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center'
                                }}>
                                    <BsBuildings size={18} />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#111827' }}>
                                        Warehouse Details
                                    </h3>
                                </div>
                            </div>
                            <button
                                onClick={handleCloseModal}
                                style={{
                                    background: 'transparent',
                                    border: 'none',
                                    fontSize: 20,
                                    lineHeight: 1,
                                    cursor: 'pointer',
                                    color: '#9ca3af',
                                    padding: '4px 8px'
                                }}
                            >
                                <BsX size={20} />
                            </button>
                        </div>

                        <div style={{ padding: '24px' }}>
                            {selectedWarehouseLoading ? (
                                <div style={{ textAlign: 'center', padding: '36px 0', color: '#6b7280' }}>
                                    <div style={{
                                        display: 'inline-block',
                                        width: 32,
                                        height: 32,
                                        border: '3px solid #e5e7eb',
                                        borderTopColor: '#6366f1',
                                        borderRadius: '50%',
                                        animation: 'spin 1s linear infinite',
                                        marginBottom: 12
                                    }} />
                                    <p style={{ margin: 0, fontSize: 13.5, fontWeight: 500 }}>Fetching warehouse details...</p>
                                </div>
                            ) : selectedWarehouseError ? (
                                <div style={{
                                    background: '#fef2f2',
                                    border: '1px solid #fee2e2',
                                    borderRadius: 10,
                                    padding: 16,
                                    color: '#dc2626'
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                                        <BsExclamationTriangle size={20} style={{ marginTop: 2, flexShrink: 0 }} />
                                        <div>
                                            <strong style={{ display: 'block', fontSize: 14, fontWeight: 700, marginBottom: 4 }}>
                                                Error Fetching Warehouse Details
                                            </strong>
                                            <p style={{ fontSize: 12.5, margin: '0 0 12px 0', color: '#b91c1c' }}>
                                                {selectedWarehouseError}
                                            </p>
                                            <button
                                                onClick={() => handleViewWarehouse(selectedWarehouseId)}
                                                style={{
                                                    background: '#dc2626',
                                                    color: '#ffffff',
                                                    border: 'none',
                                                    padding: '6px 12px',
                                                    borderRadius: 6,
                                                    fontSize: 12,
                                                    fontWeight: 600,
                                                    cursor: 'pointer'
                                                }}
                                            >
                                                Try Again
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ) : selectedWarehouse ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        {(() => {
                                            const rawModalCode = selectedWarehouse.code ?? selectedWarehouse.warehouse_code ?? selectedWarehouse.warehouseCode;
                                            const modalCode = (rawModalCode && String(rawModalCode).trim() !== "") ? String(rawModalCode).trim() : "—";
                                            return (
                                                <span style={{
                                                    fontSize: 12,
                                                    fontWeight: 700,
                                                    color: modalCode !== "—" ? '#6366f1' : '#9ca3af',
                                                    background: modalCode !== "—" ? '#eef2ff' : '#f3f4f6',
                                                    padding: '3px 10px',
                                                    borderRadius: 6
                                                }}>
                                                    {modalCode}
                                                </span>
                                            );
                                        })()}
                                        <span style={{
                                            fontSize: 11.5,
                                            fontWeight: 700,
                                            padding: '3px 10px',
                                            borderRadius: 10,
                                            background: selectedWarehouse.is_active ? '#ecfdf5' : '#fef2f2',
                                            color: selectedWarehouse.is_active ? '#059669' : '#dc2626'
                                        }}>
                                            {selectedWarehouse.is_active ? 'Active' : 'Inactive'}
                                        </span>
                                    </div>

                                    <div style={{ background: '#f8fafc', padding: '14px 16px', borderRadius: 10, border: '1px solid #f1f5f9' }}>
                                        <h4 style={{ margin: '0 0 4px 0', fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
                                            {selectedWarehouse.warehouse_name || selectedWarehouse.name || `Warehouse #${selectedWarehouse.id}`}
                                        </h4>
                                        <p style={{ margin: 0, fontSize: 13, color: '#64748b' }}>
                                            {selectedWarehouse.address || 'Address not specified'}
                                        </p>
                                    </div>

                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                                        <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: '10px 14px' }}>
                                            <span style={{ fontSize: 11, color: '#94a3b8', display: 'block' }}>Warehouse Code</span>
                                            <strong style={{ fontSize: 14, color: '#4f46e5' }}>
                                                {(() => {
                                                    const rawModalCode = selectedWarehouse.code ?? selectedWarehouse.warehouse_code ?? selectedWarehouse.warehouseCode;
                                                    return (rawModalCode && String(rawModalCode).trim() !== "") ? String(rawModalCode).trim() : "—";
                                                })()}
                                            </strong>
                                        </div>
                                        <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: '10px 14px' }}>
                                            <span style={{ fontSize: 11, color: '#94a3b8', display: 'block' }}>Tenant ID</span>
                                            <strong style={{ fontSize: 14, color: '#10b981' }}>{selectedWarehouse.tenant_id}</strong>
                                        </div>
                                        <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: '10px 14px' }}>
                                            <span style={{ fontSize: 11, color: '#94a3b8', display: 'block' }}>Store Name</span>
                                            <strong style={{ fontSize: 13.5, color: '#0f172a' }}>
                                                {selectedWarehouse.store_name || '-'}
                                            </strong>
                                        </div>
                                        <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: '10px 14px' }}>
                                            <span style={{ fontSize: 11, color: '#94a3b8', display: 'block' }}>Store ID</span>
                                            <strong style={{ fontSize: 14, color: '#0f172a' }}>
                                                {selectedWarehouse.store_id != null ? `${selectedWarehouse.store_id}` : 'None (Unassigned)'}
                                            </strong>
                                        </div>
                                        <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: '10px 14px' }}>
                                            <span style={{ fontSize: 11, color: '#94a3b8', display: 'block' }}>Created At</span>
                                            <span style={{ fontSize: 12, color: '#334155', fontWeight: 600 }}>
                                                {selectedWarehouse.created_at ? new Date(selectedWarehouse.created_at).toLocaleString() : '-'}
                                            </span>
                                        </div>
                                        <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: '10px 14px' }}>
                                            <span style={{ fontSize: 11, color: '#94a3b8', display: 'block' }}>Updated At</span>
                                            <span style={{ fontSize: 12, color: '#334155', fontWeight: 600 }}>
                                                {selectedWarehouse.updated_at ? new Date(selectedWarehouse.updated_at).toLocaleString() : (selectedWarehouse.created_at ? new Date(selectedWarehouse.created_at).toLocaleString() : '-')}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Warehouse Stock Section */}
                                    <div style={{ marginTop: 22, borderTop: '1px solid #e5e7eb', paddingTop: 18 }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                                            <div>
                                                <h5 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#111827', display: 'flex', alignItems: 'center', gap: 6 }}>
                                                    <BsBoxSeam size={15} color="#0284c7" /> Warehouse Stock
                                                </h5>
                                            </div>
                                        </div>

                                        {warehouseStockLoading ? (
                                            <div style={{ padding: '18px 14px', textAlign: 'center', background: '#f8fafc', borderRadius: 8, color: '#64748b', fontSize: 13 }}>
                                                Loading warehouse stock...
                                            </div>
                                        ) : warehouseStockError ? (
                                            <div style={{ padding: '12px 14px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, color: '#b91c1c', fontSize: 12.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                                                <span>{warehouseStockError}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => fetchStockForWarehouse(selectedWarehouseId, 1)}
                                                    style={{ background: '#fff', border: '1px solid #fca5a5', color: '#b91c1c', borderRadius: 6, padding: '4px 10px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                                                >
                                                    Retry
                                                </button>
                                            </div>
                                        ) : warehouseStockData ? (
                                            <>
                                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10, marginBottom: 12 }}>
                                                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 10px' }}>
                                                        <span style={{ fontSize: 10.5, color: '#64748b', display: 'block' }}>Warehouse</span>
                                                        <strong style={{ fontSize: 12.5, color: '#0f172a' }}>{warehouseStockData.warehouse_name || selectedWarehouse.warehouse_name || '—'}</strong>
                                                    </div>
                                                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 10px' }}>
                                                        <span style={{ fontSize: 10.5, color: '#64748b', display: 'block' }}>Store</span>
                                                        <strong style={{ fontSize: 12.5, color: '#0f172a' }}>{warehouseStockData.store_name || selectedWarehouse.store_name || '—'}</strong>
                                                    </div>
                                                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 10px' }}>
                                                        <span style={{ fontSize: 10.5, color: '#64748b', display: 'block' }}>Total Items</span>
                                                        <strong style={{ fontSize: 13, color: '#2563eb' }}>{warehouseStockData.total_items ?? 0}</strong>
                                                    </div>
                                                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 10px' }}>
                                                        <span style={{ fontSize: 10.5, color: '#64748b', display: 'block' }}>Total Qty</span>
                                                        <strong style={{ fontSize: 13, color: '#0f172a' }}>{formatWarehouseStockUnits(warehouseStockData.total_quantity ?? 0)}</strong>
                                                    </div>
                                                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 10px' }}>
                                                        <span style={{ fontSize: 10.5, color: '#64748b', display: 'block' }}>Total Stock Value</span>
                                                        <strong style={{ fontSize: 13, color: '#059669' }}>{formatWarehouseStockValue(warehouseStockData.total_stock_value ?? 0)}</strong>
                                                    </div>
                                                </div>

                                                {(!Array.isArray(warehouseStockData.data) || warehouseStockData.data.length === 0) ? (
                                                    <div style={{ padding: '18px 14px', textAlign: 'center', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, color: '#64748b', fontSize: 13 }}>
                                                        No stock items found in this warehouse.
                                                    </div>
                                                ) : (
                                                    <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, overflowX: 'auto', maxHeight: 260, overflowY: 'auto' }}>
                                                        <table style={{ width: '100%', minWidth: 820, borderCollapse: 'collapse', fontSize: 12, textAlign: 'left' }}>
                                                            <thead>
                                                                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                                                                    <th style={{ padding: '8px 10px', fontWeight: 700, color: '#475569' }}>Product</th>
                                                                    <th style={{ padding: '8px 10px', fontWeight: 700, color: '#475569' }}>SKU</th>
                                                                    <th style={{ padding: '8px 10px', fontWeight: 700, color: '#475569' }}>Category</th>
                                                                    <th style={{ padding: '8px 10px', fontWeight: 700, color: '#475569', textAlign: 'right' }}>Qty</th>
                                                                    <th style={{ padding: '8px 10px', fontWeight: 700, color: '#475569', textAlign: 'right' }}>Cost Price</th>
                                                                    <th style={{ padding: '8px 10px', fontWeight: 700, color: '#475569', textAlign: 'right' }}>Unit Cost</th>
                                                                    <th style={{ padding: '8px 10px', fontWeight: 700, color: '#475569', textAlign: 'right' }}>Selling Price</th>
                                                                    <th style={{ padding: '8px 10px', fontWeight: 700, color: '#475569', textAlign: 'right' }}>Total Value</th>
                                                                    <th style={{ padding: '8px 10px', fontWeight: 700, color: '#475569', textAlign: 'right' }}>Stock Value</th>
                                                                    <th style={{ padding: '8px 10px', fontWeight: 700, color: '#475569', textAlign: 'right' }}>Min Stock</th>
                                                                    <th style={{ padding: '8px 10px', fontWeight: 700, color: '#475569' }}>Status</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody>
                                                                {warehouseStockData.data.map((stItem, sIdx) => (
                                                                    <tr key={stItem.product_id ?? sIdx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                                                        <td style={{ padding: '8px 10px', fontWeight: 600, color: '#0f172a' }}>{stItem.product_name || '—'}</td>
                                                                        <td style={{ padding: '8px 10px', color: '#475569', fontFamily: 'monospace' }}>{stItem.sku || '—'}</td>
                                                                        <td style={{ padding: '8px 10px', color: '#475569' }}>{stItem.category_name || '—'}</td>
                                                                        <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 600, color: '#0f172a' }}>{stItem.quantity ?? 0}</td>
                                                                        <td style={{ padding: '8px 10px', textAlign: 'right', color: '#475569' }}>{formatWarehouseStockValue(stItem.cost_price ?? 0)}</td>
                                                                        <td style={{ padding: '8px 10px', textAlign: 'right', color: '#475569' }}>{formatWarehouseStockValue(stItem.unit_cost ?? 0)}</td>
                                                                        <td style={{ padding: '8px 10px', textAlign: 'right', color: '#0f172a' }}>{formatWarehouseStockValue(stItem.selling_price ?? 0)}</td>
                                                                        <td style={{ padding: '8px 10px', textAlign: 'right', color: '#2563eb', fontWeight: 600 }}>{formatWarehouseStockValue(stItem.total_value ?? 0)}</td>
                                                                        <td style={{ padding: '8px 10px', textAlign: 'right', color: '#059669', fontWeight: 600 }}>{formatWarehouseStockValue(stItem.stock_value ?? 0)}</td>
                                                                        <td style={{ padding: '8px 10px', textAlign: 'right', color: '#64748b' }}>{stItem.min_stock_level ?? 0}</td>
                                                                        <td style={{ padding: '8px 10px' }}>
                                                                            <span style={{
                                                                                display: 'inline-block',
                                                                                padding: '2px 7px',
                                                                                borderRadius: 9999,
                                                                                fontSize: 11,
                                                                                fontWeight: 600,
                                                                                background: stItem.is_low_stock ? '#fffbeb' : '#ecfdf5',
                                                                                color: stItem.is_low_stock ? '#b45309' : '#047857',
                                                                                border: stItem.is_low_stock ? '1px solid #fde68a' : '1px solid #a7f3d0'
                                                                            }}>
                                                                                {stItem.is_low_stock ? 'Low Stock' : 'Normal'}
                                                                            </span>
                                                                        </td>
                                                                    </tr>
                                                                ))}
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                )}
                                            </>
                                        ) : null}
                                    </div>

                                    {/* Warehouse Transfers Section */}
                                    <div style={{ marginTop: 22, borderTop: '1px solid #e5e7eb', paddingTop: 18 }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                                            <div>
                                                <h5 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#111827', display: 'flex', alignItems: 'center', gap: 6 }}>
                                                    <BsArrowLeftRight size={15} color="#6366f1" /> Warehouse Transfers
                                                </h5>
                                                {warehouseTransfersMeta && (
                                                    <span style={{ fontSize: 11.5, color: '#6b7280' }}>
                                                        {warehouseTransfersMeta.warehouse_name || selectedWarehouse.warehouse_name || selectedWarehouse.name || ''} (Total: {warehouseTransfersMeta.total_transfers ?? warehouseTransfers.length})
                                                    </span>
                                                )}
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => fetchTransfersForWarehouse(selectedWarehouseId)}
                                                disabled={transfersLoading}
                                                style={{
                                                    background: '#f3f4f6',
                                                    border: '1px solid #d1d5db',
                                                    borderRadius: 6,
                                                    padding: '5px 12px',
                                                    fontSize: 12,
                                                    fontWeight: 600,
                                                    color: '#374151',
                                                    cursor: transfersLoading ? 'not-allowed' : 'pointer',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: 5
                                                }}
                                            >
                                                <BsArrowRepeat size={13} /> {transfersLoading ? 'Refreshing...' : 'Refresh'}
                                            </button>
                                        </div>

                                        {transfersLoading ? (
                                            <div style={{ textAlign: 'center', padding: '24px 0', color: '#6b7280' }}>
                                                <div style={{
                                                    display: 'inline-block',
                                                    width: 24,
                                                    height: 24,
                                                    border: '2px solid #e5e7eb',
                                                    borderTopColor: '#6366f1',
                                                    borderRadius: '50%',
                                                    animation: 'spin 1s linear infinite',
                                                    marginBottom: 8
                                                }} />
                                                <div style={{ fontSize: 13 }}>Loading transfers...</div>
                                            </div>
                                        ) : transfersError ? (
                                            <div style={{
                                                background: '#fef2f2',
                                                border: '1px solid #fee2e2',
                                                borderRadius: 8,
                                                padding: '12px 14px',
                                                color: '#dc2626',
                                                fontSize: 12.5,
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                alignItems: 'center',
                                                gap: 10
                                            }}>
                                                <span>{transfersError}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => fetchTransfersForWarehouse(selectedWarehouseId)}
                                                    style={{
                                                        background: '#dc2626',
                                                        color: '#fff',
                                                        border: 'none',
                                                        borderRadius: 4,
                                                        padding: '4px 10px',
                                                        fontSize: 12,
                                                        fontWeight: 600,
                                                        cursor: 'pointer'
                                                    }}
                                                >
                                                    Retry
                                                </button>
                                            </div>
                                        ) : warehouseTransfers.length === 0 ? (
                                            <div style={{
                                                textAlign: 'center',
                                                padding: '24px 12px',
                                                background: '#f9fafb',
                                                borderRadius: 8,
                                                border: '1px dashed #d1d5db',
                                                color: '#6b7280',
                                                fontSize: 13
                                            }}>
                                                No transfers found.
                                            </div>
                                        ) : (
                                            <div style={{ overflowX: 'auto', border: '1px solid #e5e7eb', borderRadius: 8 }}>
                                                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12.5 }}>
                                                    <thead style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', color: '#4b5563', fontWeight: 600 }}>
                                                        <tr>
                                                            <th style={{ padding: '8px 12px' }}>Transfer Number</th>
                                                            <th style={{ padding: '8px 12px' }}>Transfer Type</th>
                                                            <th style={{ padding: '8px 12px' }}>Source Store</th>
                                                            <th style={{ padding: '8px 12px' }}>Destination Store</th>
                                                            <th style={{ padding: '8px 12px' }}>Status</th>
                                                            <th style={{ padding: '8px 12px' }}>Item Count</th>
                                                            <th style={{ padding: '8px 12px' }}>Created Date</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {warehouseTransfers.map((tr, idx) => {
                                                            const trNum = tr.transfer_number || tr.transferNumber || tr.code || tr.reference || (tr.transfer_id || tr.id ? `#${tr.transfer_id ?? tr.id}` : '—');
                                                            const rawType = String(tr.transfer_type || tr.transferType || tr.type || '').toLowerCase();
                                                            const trTypeLabel = rawType === 'inbound'
                                                                ? 'Inbound (Stock received)'
                                                                : rawType === 'outbound'
                                                                    ? 'Outbound (Stock sent)'
                                                                    : (tr.transfer_type || tr.transferType || tr.type || 'Warehouse Transfer');
                                                            const srcStore = tr.source_store_name || tr.sourceStoreName || tr.source_store?.name || (tr.source_store_id != null ? `Store #${tr.source_store_id}` : (tr.from_location_name || tr.from || '—'));
                                                            const dstStore = tr.destination_store_name || tr.destinationStoreName || tr.destination_store?.name || (tr.destination_store_id != null ? `Store #${tr.destination_store_id}` : (tr.to_location_name || tr.to || '—'));
                                                            const status = tr.status || 'Pending';
                                                            const statusLower = status.toLowerCase();
                                                            const statusBg = statusLower.includes('received') || statusLower.includes('complete')
                                                                ? '#ecfdf5'
                                                                : statusLower.includes('dispatched') || statusLower.includes('transit')
                                                                    ? '#eff6ff'
                                                                    : statusLower.includes('reject') || statusLower.includes('cancel')
                                                                        ? '#fef2f2'
                                                                        : '#fffbeb';
                                                            const statusColor = statusLower.includes('received') || statusLower.includes('complete')
                                                                ? '#059669'
                                                                : statusLower.includes('dispatched') || statusLower.includes('transit')
                                                                    ? '#2563eb'
                                                                    : statusLower.includes('reject') || statusLower.includes('cancel')
                                                                        ? '#dc2626'
                                                                        : '#d97706';
                                                            const itemCount = tr.item_count ?? tr.items_count ?? tr.total_items ?? tr.items?.length ?? tr.quantity ?? 0;
                                                            const createdDate = tr.created_at ? new Date(tr.created_at).toLocaleString() : (tr.date || '—');

                                                            return (
                                                                <tr key={tr.transfer_id || tr.id || idx} style={{ borderBottom: '1px solid #f3f4f6' }}>
                                                                    <td style={{ padding: '8px 12px', fontWeight: 700, color: '#6366f1' }}>{trNum}</td>
                                                                    <td style={{ padding: '8px 12px', color: '#374151', fontWeight: 500 }} title={rawType === 'inbound' ? 'Stock received into the warehouse' : rawType === 'outbound' ? 'Stock sent from the warehouse' : ''}>{trTypeLabel}</td>
                                                                    <td style={{ padding: '8px 12px', color: '#374151' }}>{srcStore}</td>
                                                                    <td style={{ padding: '8px 12px', color: '#374151' }}>{dstStore}</td>
                                                                    <td style={{ padding: '8px 12px' }}>
                                                                        <span style={{
                                                                            padding: '2px 8px', borderRadius: 10, fontSize: 11, fontWeight: 700,
                                                                            background: statusBg,
                                                                            color: statusColor
                                                                        }}>
                                                                            {status}
                                                                        </span>
                                                                    </td>
                                                                    <td style={{ padding: '8px 12px', fontWeight: 600 }}>{itemCount}</td>
                                                                    <td style={{ padding: '8px 12px', color: '#6b7280', whiteSpace: 'nowrap' }}>{createdDate}</td>
                                                                </tr>
                                                            );
                                                        })}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ) : null}
                        </div>

                        <div style={{
                            padding: '14px 24px',
                            borderTop: '1px solid #e5e7eb',
                            background: '#fafafa',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 12
                        }}>
                            {selectedWarehouse && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                    <button
                                        type="button"
                                        onClick={() => handleOpenEditModal(selectedWarehouse)}
                                        style={{
                                            background: '#f8fafc',
                                            color: '#334155',
                                            border: '1px solid #cbd5e1',
                                            padding: '8px 16px',
                                            borderRadius: 8,
                                            fontSize: 13,
                                            fontWeight: 600,
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 6
                                        }}
                                    >
                                        <BsPencilFill size={13} /> Edit Warehouse
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleRequestDelete(selectedWarehouse)}
                                        disabled={deletingId !== null}
                                        style={{
                                            background: '#fef2f2',
                                            color: '#dc2626',
                                            border: '1px solid #fee2e2',
                                            padding: '8px 16px',
                                            borderRadius: 8,
                                            fontSize: 13,
                                            fontWeight: 600,
                                            cursor: deletingId !== null ? 'not-allowed' : 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 6,
                                            opacity: deletingId === selectedWarehouse.id ? 0.6 : (deletingId !== null ? 0.4 : 1)
                                        }}
                                    >
                                        <BsTrashFill size={13} />
                                        {deletingId === selectedWarehouse.id ? 'Deleting...' : 'Delete Warehouse'}
                                    </button>
                                </div>
                            )}
                            <button
                                onClick={handleCloseModal}
                                style={{
                                    background: '#f3f4f6',
                                    color: '#374151',
                                    border: '1px solid #d1d5db',
                                    padding: '8px 18px',
                                    borderRadius: 8,
                                    fontSize: 13,
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    marginLeft: 'auto'
                                }}
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Warehouse Delete Confirmation Modal */}
            {warehouseToDelete && (
                <div style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    backgroundColor: 'rgba(15, 23, 42, 0.65)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 10000,
                    padding: 20,
                    backdropFilter: 'blur(3px)'
                }}>
                    <div style={{
                        background: '#ffffff',
                        borderRadius: 14,
                        width: '100%',
                        maxWidth: blockingProducts.length > 0 || blockingLoading ? 820 : 520,
                        maxHeight: '90vh',
                        display: 'flex',
                        flexDirection: 'column',
                        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.15), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
                        border: '1px solid #e5e7eb',
                        overflow: 'hidden'
                    }}>
                        <div style={{
                            padding: '18px 24px',
                            borderBottom: '1px solid #fee2e2',
                            background: '#fef2f2',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{
                                    width: 36,
                                    height: 36,
                                    borderRadius: 8,
                                    background: '#fee2e2',
                                    color: '#dc2626',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center'
                                }}>
                                    <BsTrash size={18} />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#991b1b' }}>
                                        Confirm Warehouse Deletion
                                    </h3>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={handleCancelDelete}
                                disabled={deletingId !== null}
                                style={{
                                    background: 'transparent',
                                    border: 'none',
                                    fontSize: 18,
                                    lineHeight: 1,
                                    cursor: deletingId !== null ? 'not-allowed' : 'pointer',
                                    color: '#9ca3af',
                                    padding: '4px 6px'
                                }}
                            >
                                &times;
                            </button>
                        </div>

                        <div style={{ padding: '22px 24px', overflowY: 'auto', flex: 1 }}>
                            <p style={{ margin: '0 0 14px 0', fontSize: 14, color: '#1f2937', lineHeight: 1.5 }}>
                                Are you sure you want to delete warehouse <strong>{warehouseToDelete.name || 'this warehouse'}</strong>?
                            </p>

                            {blockingLoading && (
                                <div style={{
                                    background: '#f8fafc',
                                    border: '1px solid #e2e8f0',
                                    borderRadius: 8,
                                    padding: '14px 16px',
                                    fontSize: 13,
                                    color: '#475569',
                                    marginBottom: 14
                                }}>
                                    Checking warehouse inventory for active stock...
                                </div>
                            )}

                            {!blockingLoading && blockingError && (
                                <div style={{
                                    background: '#fef2f2',
                                    border: '1px solid #fecaca',
                                    borderRadius: 8,
                                    padding: '12px 14px',
                                    fontSize: 12.5,
                                    color: '#b91c1c',
                                    marginBottom: 14,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: 10
                                }}>
                                    <span>{blockingError}</span>
                                    <button
                                        type="button"
                                        onClick={() => loadBlockingProducts(warehouseToDelete)}
                                        style={{
                                            background: '#ffffff',
                                            border: '1px solid #fca5a5',
                                            color: '#b91c1c',
                                            borderRadius: 6,
                                            padding: '4px 10px',
                                            fontSize: 12,
                                            fontWeight: 600,
                                            cursor: 'pointer'
                                        }}
                                    >
                                        Retry
                                    </button>
                                </div>
                            )}

                            {!blockingLoading && !blockingError && blockingProducts.length > 0 && (
                                <div style={{ marginTop: 4 }}>
                                    <div style={{
                                        background: '#fef2f2',
                                        border: '1px solid #fecaca',
                                        borderRadius: 8,
                                        padding: '12px 14px',
                                        fontSize: 13,
                                        color: '#991b1b',
                                        lineHeight: 1.45,
                                        marginBottom: 12
                                    }}>
                                        <strong>
                                            Deletion Blocked: {blockingProducts.length} product{blockingProducts.length === 1 ? '' : 's'} have active stock stored in this warehouse.
                                        </strong>
                                        <div style={{ fontSize: 12, color: '#b91c1c', marginTop: 4 }}>
                                            All inventory items listed below must be transferred or cleared before this warehouse can be deleted.
                                        </div>
                                    </div>

                                    <div style={{
                                        border: '1px solid #e2e8f0',
                                        borderRadius: 10,
                                        overflowX: 'auto',
                                        overflowY: 'auto',
                                        maxHeight: 300
                                    }}>
                                        <table style={{ width: '100%', minWidth: 660, borderCollapse: 'collapse', fontSize: 12.5, textAlign: 'left' }}>
                                            <thead>
                                                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                                                    <th style={{ padding: '10px 12px', fontWeight: 700, color: '#475569' }}>Product Name</th>
                                                    <th style={{ padding: '10px 12px', fontWeight: 700, color: '#475569', whiteSpace: 'nowrap' }}>SKU</th>
                                                    <th style={{ padding: '10px 12px', fontWeight: 700, color: '#475569', whiteSpace: 'nowrap' }}>Product Status</th>
                                                    <th style={{ padding: '10px 12px', fontWeight: 700, color: '#475569', textAlign: 'right', whiteSpace: 'nowrap' }}>Available Stock Qty</th>
                                                    <th style={{ padding: '10px 12px', fontWeight: 700, color: '#475569', whiteSpace: 'nowrap' }}>Stock Status</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {blockingProducts.map((bp) => (
                                                    <tr key={bp.productId} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                                        <td style={{ padding: '10px 12px', color: '#0f172a', fontWeight: 600 }}>{bp.productName}</td>
                                                        <td style={{ padding: '10px 12px', color: '#475569', fontFamily: 'monospace' }}>{bp.sku}</td>
                                                        <td style={{ padding: '10px 12px' }}>
                                                            <span style={{
                                                                display: 'inline-block',
                                                                padding: '2px 8px',
                                                                borderRadius: 9999,
                                                                fontSize: 11.5,
                                                                fontWeight: 600,
                                                                background: bp.productStatus === 'Active' ? '#ecfdf5' : '#f1f5f9',
                                                                color: bp.productStatus === 'Active' ? '#047857' : '#64748b',
                                                                border: bp.productStatus === 'Active' ? '1px solid #a7f3d0' : '1px solid #cbd5e1'
                                                            }}>
                                                                {bp.productStatus}
                                                            </span>
                                                        </td>
                                                        <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>
                                                            {bp.availableStock}
                                                        </td>
                                                        <td style={{ padding: '10px 12px' }}>
                                                            <span style={{
                                                                display: 'inline-block',
                                                                padding: '2px 8px',
                                                                borderRadius: 9999,
                                                                fontSize: 11.5,
                                                                fontWeight: 600,
                                                                background: bp.stockStatus === 'In Stock' ? '#eff6ff' : '#fffbeb',
                                                                color: bp.stockStatus === 'In Stock' ? '#1d4ed8' : '#b45309',
                                                                border: bp.stockStatus === 'In Stock' ? '1px solid #bfdbfe' : '1px solid #fde68a'
                                                            }}>
                                                                {bp.stockStatus}
                                                            </span>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>

                                    <div style={{ marginTop: 14, padding: '12px 14px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10 }}>
                                        <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a', marginBottom: 8 }}>
                                            Transfer Stock to Another Store / Warehouse
                                        </div>
                                        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                                            <select
                                                value={transferTargetStoreId}
                                                onChange={(e) => {
                                                    setTransferTargetStoreId(e.target.value);
                                                    setTransferStockError(null);
                                                }}
                                                disabled={transferringStock}
                                                style={{ flex: 1, minWidth: 220, height: 36, padding: '0 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, background: '#fff' }}
                                            >
                                                <option value="">-- Select Destination Store --</option>
                                                {(() => {
                                                    const sourceStoreId = Number(warehouseToDelete?.store_id ?? warehouseToDelete?.storeId);
                                                    const storeList = (availableStores && availableStores.length > 0)
                                                        ? availableStores
                                                        : Array.from(
                                                            new Map(
                                                                (rawWarehouses || [])
                                                                    .map((w) => {
                                                                        const sid = Number(w?.store_id ?? w?.storeId);
                                                                        return sid > 0 ? [sid, { id: sid, name: w?.store_name || w?.storeName || `Store #${sid}` }] : null;
                                                                    })
                                                                    .filter(Boolean)
                                                            ).values()
                                                        );
                                                    return storeList
                                                        .filter((st) => Number(st?.id) !== sourceStoreId)
                                                        .map((st) => (
                                                            <option key={st.id} value={String(st.id)}>
                                                                {st.name || st.store_name || `Store #${st.id}`} (ID: {st.id})
                                                            </option>
                                                        ));
                                                })()}
                                            </select>
                                            <button
                                                type="button"
                                                onClick={handleTransferBlockingStock}
                                                disabled={transferringStock || !transferTargetStoreId}
                                                style={{ height: 36, padding: '0 14px', borderRadius: 8, border: 'none', background: transferringStock || !transferTargetStoreId ? '#93c5fd' : '#2563eb', color: '#fff', fontSize: 12.5, fontWeight: 600, cursor: transferringStock || !transferTargetStoreId ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                                            >
                                                <BsArrowLeftRight size={13} />
                                                {transferringStock ? 'Transferring...' : 'Transfer All Stock'}
                                            </button>
                                        </div>
                                        {transferStockError && (
                                            <div style={{ marginTop: 8, fontSize: 12, color: '#b91c1c', fontWeight: 500 }}>{transferStockError}</div>
                                        )}
                                        {transferStockSuccess && (
                                            <div style={{ marginTop: 8, fontSize: 12, color: '#047857', fontWeight: 500 }}>{transferStockSuccess}</div>
                                        )}
                                    </div>
                                </div>
                            )}

                            {!blockingLoading && !blockingError && blockingProducts.length === 0 && (
                                <div style={{
                                    background: '#ecfdf5',
                                    border: '1px solid #a7f3d0',
                                    borderRadius: 8,
                                    padding: '12px 14px',
                                    fontSize: 12.5,
                                    color: '#065f46',
                                    lineHeight: 1.45
                                }}>
                                    <strong>Ready to Delete:</strong> No products with active stock were found in this warehouse. You can proceed with deletion.
                                </div>
                            )}

                            {modalError && (
                                <div style={{
                                    marginTop: 14,
                                    background: '#fef2f2',
                                    border: '1px solid #fee2e2',
                                    borderRadius: 8,
                                    padding: '12px 14px',
                                    fontSize: 12.5,
                                    color: '#b91c1c',
                                    lineHeight: 1.45
                                }}>
                                    <strong style={{ display: 'block', fontSize: 13, marginBottom: 4 }}>
                                        {modalError.isConflict ? 'Cannot Delete Warehouse (HTTP 409 Conflict):' : 'Error Deleting Warehouse:'}
                                    </strong>
                                    <div>{modalError.message}</div>
                                    {modalError.detail && (
                                        <div style={{ marginTop: 6, fontSize: 12, opacity: 0.9 }}>
                                            {modalError.detail}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        <div style={{
                            padding: '14px 24px',
                            borderTop: '1px solid #e5e7eb',
                            background: '#fafafa',
                            display: 'flex',
                            justifyContent: 'flex-end',
                            gap: 10
                        }}>
                            <button
                                type="button"
                                onClick={handleCancelDelete}
                                disabled={deletingId !== null}
                                style={{
                                    background: '#f3f4f6',
                                    color: '#374151',
                                    border: '1px solid #d1d5db',
                                    padding: '8px 16px',
                                    borderRadius: 8,
                                    fontSize: 13,
                                    fontWeight: 600,
                                    cursor: deletingId !== null ? 'not-allowed' : 'pointer'
                                }}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirmDelete}
                                disabled={deletingId !== null || blockingLoading || blockingProducts.length > 0}
                                title={blockingProducts.length > 0 ? 'Transfer or clear active stock before deleting' : 'Confirm warehouse deletion'}
                                style={{
                                    background: '#dc2626',
                                    color: '#ffffff',
                                    border: 'none',
                                    padding: '8px 18px',
                                    borderRadius: 8,
                                    fontSize: 13,
                                    fontWeight: 600,
                                    cursor: (deletingId !== null || blockingLoading || blockingProducts.length > 0) ? 'not-allowed' : 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    opacity: (deletingId !== null || blockingLoading || blockingProducts.length > 0) ? 0.5 : 1
                                }}
                            >
                                <BsTrash size={14} />
                                {deletingId !== null ? 'Deleting...' : 'Confirm Delete'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ADD WAREHOUSE MODAL */}
            {isAddModalOpen && (
                <div
                    style={{
                        position: 'fixed',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        backgroundColor: 'rgba(15, 23, 42, 0.65)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 10000,
                        padding: 20,
                        backdropFilter: 'blur(3px)'
                    }}
                    onClick={(e) => {
                        if (e.target === e.currentTarget && !isSubmittingWarehouse) {
                            handleCloseAddModal();
                        }
                    }}
                >
                    <div
                        style={{
                            background: '#ffffff',
                            borderRadius: 14,
                            width: '100%',
                            maxWidth: 540,
                            maxHeight: '90vh',
                            display: 'flex',
                            flexDirection: 'column',
                            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.15), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
                            border: '1px solid #e5e7eb',
                            overflow: 'hidden'
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Modal Header */}
                        <div style={{
                            padding: '18px 24px',
                            borderBottom: '1px solid #e5e7eb',
                            background: '#fafafa',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{
                                    width: 36,
                                    height: 36,
                                    borderRadius: 8,
                                    background: '#eef2ff',
                                    color: '#6366f1',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center'
                                }}>
                                    <BsBuildings size={18} />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#111827' }}>
                                        Add New Warehouse
                                    </h3>
                                    <span style={{ fontSize: 12, color: '#6b7280' }}>
                                        Register a new stock location or central depot
                                    </span>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={handleCloseAddModal}
                                disabled={isSubmittingWarehouse}
                                style={{
                                    background: 'transparent',
                                    border: 'none',
                                    fontSize: 20,
                                    lineHeight: 1,
                                    cursor: isSubmittingWarehouse ? 'not-allowed' : 'pointer',
                                    color: '#9ca3af',
                                    padding: '4px 8px'
                                }}
                                title="Close"
                            >
                                &times;
                            </button>
                        </div>

                        {/* Modal Body / Form */}
                        <form onSubmit={handleCreateWarehouse} style={{ display: 'flex', flexDirection: 'column' }}>
                            <div style={{ padding: '24px', overflowY: 'auto', maxHeight: 'calc(90vh - 140px)' }}>
                                {/* Error Alert */}
                                {addFormError && (
                                    <div style={{
                                        marginBottom: 18,
                                        background: '#fef2f2',
                                        border: '1px solid #fee2e2',
                                        borderRadius: 8,
                                        padding: '12px 14px',
                                        color: '#b91c1c',
                                        fontSize: 12.5,
                                        display: 'flex',
                                        alignItems: 'flex-start',
                                        gap: 8
                                    }}>
                                        <BsExclamationTriangle size={16} style={{ marginTop: 2, flexShrink: 0 }} />
                                        <div style={{ flex: 1 }}>{addFormError}</div>
                                    </div>
                                )}

                                {/* Success Alert */}
                                {addFormSuccess && (
                                    <div style={{
                                        marginBottom: 18,
                                        background: '#ecfdf5',
                                        border: '1px solid #a7f3d0',
                                        borderRadius: 8,
                                        padding: '12px 14px',
                                        color: '#065f46',
                                        fontSize: 12.5,
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 8
                                    }}>
                                        <BsCheckCircle size={16} style={{ flexShrink: 0 }} />
                                        <div>{addFormSuccess}</div>
                                    </div>
                                )}

                                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                                    {/* Warehouse Name */}
                                    <div>
                                        <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                                            Warehouse Name <span style={{ color: '#ef4444' }}>*</span>
                                        </label>
                                        <input
                                            type="text"
                                            placeholder="e.g. Central Distribution Depot"
                                            value={addFormData.name}
                                            onChange={(e) => {
                                                setAddFormData(prev => ({ ...prev, name: e.target.value }));
                                                if (validationErrors.name) {
                                                    setValidationErrors(prev => ({ ...prev, name: null }));
                                                }
                                            }}
                                            style={{
                                                width: '100%',
                                                padding: '9px 12px',
                                                border: `1px solid ${validationErrors.name ? '#ef4444' : '#d1d5db'}`,
                                                borderRadius: 8,
                                                fontSize: 13.5,
                                                outline: 'none',
                                                boxSizing: 'border-box'
                                            }}
                                            disabled={isSubmittingWarehouse}
                                            required
                                        />
                                        {validationErrors.name && (
                                            <span style={{ display: 'block', fontSize: 12, color: '#ef4444', marginTop: 4 }}>
                                                {validationErrors.name}
                                            </span>
                                        )}
                                    </div>

                                    {/* Warehouse Code */}
                                    <div>
                                        <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                                            Warehouse Code <span style={{ color: '#ef4444' }}>*</span>
                                        </label>
                                        <input
                                            type="text"
                                            placeholder="e.g. WH-MUM-01"
                                            value={addFormData.code}
                                            onChange={(e) => {
                                                setAddFormData(prev => ({ ...prev, code: e.target.value.toUpperCase() }));
                                                if (validationErrors.code) {
                                                    setValidationErrors(prev => ({ ...prev, code: null }));
                                                }
                                            }}
                                            style={{
                                                width: '100%',
                                                padding: '9px 12px',
                                                border: `1px solid ${validationErrors.code ? '#ef4444' : '#d1d5db'}`,
                                                borderRadius: 8,
                                                fontSize: 13.5,
                                                fontFamily: 'monospace',
                                                outline: 'none',
                                                boxSizing: 'border-box'
                                            }}
                                            disabled={isSubmittingWarehouse}
                                            required
                                        />
                                        {validationErrors.code && (
                                            <span style={{ display: 'block', fontSize: 12, color: '#ef4444', marginTop: 4 }}>
                                                {validationErrors.code}
                                            </span>
                                        )}
                                        <span style={{ display: 'block', fontSize: 11.5, color: '#6b7280', marginTop: 3 }}>
                                            Unique identifier (2-50 characters). Must include letters (e.g. WH-001 or WH01; cannot contain only numbers)
                                        </span>
                                    </div>

                                    {/* Associated Store */}
                                    <div>
                                        <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                                            Associated Store <span style={{ fontSize: 11, fontWeight: 400, color: '#6b7280' }}>(Optional)</span>
                                        </label>
                                        <select
                                            value={addFormData.store_id}
                                            onChange={(e) => setAddFormData(prev => ({ ...prev, store_id: e.target.value }))}
                                            style={{
                                                width: '100%',
                                                padding: '9px 12px',
                                                border: '1px solid #d1d5db',
                                                borderRadius: 8,
                                                fontSize: 13.5,
                                                outline: 'none',
                                                background: '#fff',
                                                cursor: 'pointer',
                                                boxSizing: 'border-box'
                                            }}
                                            disabled={isSubmittingWarehouse || loadingStores}
                                        >
                                            <option value="">-- None (Central / Independent Depot) --</option>
                                            {availableStores.map(st => (
                                                <option key={st.id} value={st.id}>
                                                    {st.name || st.store_name || "Store"}
                                                </option>
                                            ))}
                                        </select>
                                        <span style={{ display: 'block', fontSize: 11.5, color: '#6b7280', marginTop: 3 }}>
                                            Link to a specific retail branch store or keep unlinked for central warehouse
                                        </span>
                                    </div>

                                    {/* Location / Address */}
                                    <div>
                                        <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                                            Address / Location Details <span style={{ fontSize: 11, fontWeight: 400, color: '#6b7280' }}>(Optional)</span>
                                        </label>
                                        <textarea
                                            rows={3}
                                            placeholder="Enter warehouse physical address, city, or location details..."
                                            value={addFormData.address}
                                            onChange={(e) => {
                                                setAddFormData(prev => ({ ...prev, address: e.target.value }));
                                                if (validationErrors.address) {
                                                    setValidationErrors(prev => ({ ...prev, address: null }));
                                                }
                                            }}
                                            style={{
                                                width: '100%',
                                                padding: '9px 12px',
                                                border: `1px solid ${validationErrors.address ? '#ef4444' : '#d1d5db'}`,
                                                borderRadius: 8,
                                                fontSize: 13.5,
                                                outline: 'none',
                                                resize: 'vertical',
                                                fontFamily: 'inherit',
                                                boxSizing: 'border-box'
                                            }}
                                            disabled={isSubmittingWarehouse}
                                        />
                                        {validationErrors.address && (
                                            <span style={{ display: 'block', fontSize: 12, color: '#ef4444', marginTop: 4 }}>
                                                {validationErrors.address}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Modal Footer */}
                            <div style={{
                                padding: '16px 24px',
                                borderTop: '1px solid #e5e7eb',
                                background: '#fafafa',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'flex-end',
                                gap: 10
                            }}>
                                <button
                                    type="button"
                                    onClick={handleCloseAddModal}
                                    disabled={isSubmittingWarehouse}
                                    style={{
                                        background: '#f3f4f6',
                                        color: '#374151',
                                        border: '1px solid #d1d5db',
                                        padding: '9px 18px',
                                        borderRadius: 8,
                                        fontSize: 13,
                                        fontWeight: 600,
                                        cursor: isSubmittingWarehouse ? 'not-allowed' : 'pointer'
                                    }}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSubmittingWarehouse}
                                    style={{
                                        background: isSubmittingWarehouse ? '#818cf8' : '#6366f1',
                                        color: '#ffffff',
                                        border: 'none',
                                        padding: '9px 20px',
                                        borderRadius: 8,
                                        fontSize: 13,
                                        fontWeight: 600,
                                        cursor: isSubmittingWarehouse ? 'not-allowed' : 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 6,
                                        boxShadow: '0 1px 2px rgba(99, 102, 241, 0.2)'
                                    }}
                                >
                                    {isSubmittingWarehouse ? (
                                        <>
                                            <span style={{
                                                display: 'inline-block',
                                                width: 14,
                                                height: 14,
                                                border: '2px solid #ffffff',
                                                borderTopColor: 'transparent',
                                                borderRadius: '50%',
                                                animation: 'spin 1s linear infinite'
                                            }} />
                                            <span>Saving...</span>
                                        </>
                                    ) : (
                                        <span>Save Warehouse</span>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* EDIT WAREHOUSE MODAL (PATCH /api/v1/warehouses/{id}) */}
            {isEditModalOpen && editingWarehouse && (
                <div
                    style={{
                        position: 'fixed',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        backgroundColor: 'rgba(15, 23, 42, 0.65)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 10000,
                        padding: 20,
                        backdropFilter: 'blur(3px)'
                    }}
                    onClick={(e) => {
                        if (e.target === e.currentTarget && !isSubmittingEdit) {
                            handleCloseEditModal();
                        }
                    }}
                >
                    <div
                        style={{
                            background: '#ffffff',
                            borderRadius: 14,
                            width: '100%',
                            maxWidth: 540,
                            maxHeight: '90vh',
                            display: 'flex',
                            flexDirection: 'column',
                            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.15), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
                            border: '1px solid #e5e7eb',
                            overflow: 'hidden'
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Modal Header */}
                        <div style={{
                            padding: '18px 24px',
                            borderBottom: '1px solid #e5e7eb',
                            background: '#fafafa',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{
                                    width: 36,
                                    height: 36,
                                    borderRadius: 8,
                                    background: '#eef2ff',
                                    color: '#6366f1',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center'
                                }}>
                                    <BsPencilFill size={16} />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#111827' }}>
                                        Edit Warehouse
                                    </h3>
                                </div>
                            
                            <button
                                type="button"
                                onClick={handleCloseEditModal}
                                style={{
                                    background: 'transparent',
                                    border: 'none',
                                    fontSize: 22,
                                    lineHeight: 1,
                                    cursor: 'pointer',
                                    color: '#111827',
                                    padding: '4px 8px',
                                    flexShrink: 0,
                                    marginLeft: 'auto'
                                }}
                                title="Close"
                            >
                                &times;
                            </button>
                        </div>
                        </div>

                        {/* Modal Body / Form */}
                        <form onSubmit={handleUpdateWarehouse} style={{ display: 'flex', flexDirection: 'column' }}>
                            <div style={{ padding: '24px', overflowY: 'auto', maxHeight: 'calc(90vh - 140px)' }}>
                                {/* Error Alert */}
                                {editFormError && (
                                    <div style={{
                                        marginBottom: 18,
                                        background: '#fef2f2',
                                        border: '1px solid #fee2e2',
                                        borderRadius: 8,
                                        padding: '12px 14px',
                                        color: '#b91c1c',
                                        fontSize: 12.5,
                                        display: 'flex',
                                        alignItems: 'flex-start',
                                        gap: 8
                                    }}>
                                        <BsExclamationTriangle size={16} style={{ marginTop: 2, flexShrink: 0 }} />
                                        <div style={{ flex: 1 }}>{editFormError}</div>
                                    </div>
                                )}

                                {/* Success Alert */}
                                {editFormSuccess && (
                                    <div style={{
                                        marginBottom: 18,
                                        background: '#ecfdf5',
                                        border: '1px solid #a7f3d0',
                                        borderRadius: 8,
                                        padding: '12px 14px',
                                        color: '#065f46',
                                        fontSize: 12.5,
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 8
                                    }}>
                                        <BsCheckCircle size={16} style={{ flexShrink: 0 }} />
                                        <div>{editFormSuccess}</div>
                                    </div>
                                )}

                                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                                    {/* Warehouse Name */}
                                    <div>
                                        <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                                            Warehouse Name <span style={{ color: '#ef4444' }}>*</span>
                                        </label>
                                        <input
                                            type="text"
                                            placeholder="e.g. Central Distribution Depot"
                                            value={editFormData.name}
                                            onChange={(e) => {
                                                setEditFormData(prev => ({ ...prev, name: e.target.value }));
                                                if (editValidationErrors.name) {
                                                    setEditValidationErrors(prev => ({ ...prev, name: null }));
                                                }
                                            }}
                                            style={{
                                                width: '100%',
                                                padding: '9px 12px',
                                                border: `1px solid ${editValidationErrors.name ? '#ef4444' : '#d1d5db'}`,
                                                borderRadius: 8,
                                                fontSize: 13.5,
                                                outline: 'none',
                                                boxSizing: 'border-box'
                                            }}
                                            disabled={isSubmittingEdit}
                                            required
                                        />
                                        {editValidationErrors.name && (
                                            <span style={{ display: 'block', fontSize: 12, color: '#ef4444', marginTop: 4 }}>
                                                {editValidationErrors.name}
                                            </span>
                                        )}
                                    </div>

                                    {/* Warehouse Code */}
                                    <div>
                                        <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                                            Warehouse Code <span style={{ color: '#ef4444' }}>*</span>
                                        </label>
                                        <input
                                            type="text"
                                            placeholder="e.g. WH-MUM-01"
                                            value={editFormData.code}
                                            onChange={(e) => {
                                                setEditFormData(prev => ({ ...prev, code: e.target.value.toUpperCase() }));
                                                if (editValidationErrors.code) {
                                                    setEditValidationErrors(prev => ({ ...prev, code: null }));
                                                }
                                            }}
                                            style={{
                                                width: '100%',
                                                padding: '9px 12px',
                                                border: `1px solid ${editValidationErrors.code ? '#ef4444' : '#d1d5db'}`,
                                                borderRadius: 8,
                                                fontSize: 13.5,
                                                fontFamily: 'monospace',
                                                outline: 'none',
                                                boxSizing: 'border-box'
                                            }}
                                            disabled={isSubmittingEdit}
                                            required
                                        />
                                        {editValidationErrors.code && (
                                            <span style={{ display: 'block', fontSize: 12, color: '#ef4444', marginTop: 4 }}>
                                                {editValidationErrors.code}
                                            </span>
                                        )}
                                        <span style={{ display: 'block', fontSize: 11.5, color: '#6b7280', marginTop: 3 }}>
                                            Unique identifier (2-50 characters). Must include letters (e.g. WH-001 or WH01; cannot contain only numbers)
                                        </span>
                                    </div>

                                    {/* Associated Store */}
                                    <div>
                                        <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                                            Associated Store <span style={{ fontSize: 11, fontWeight: 400, color: '#6b7280' }}>(Optional)</span>
                                        </label>
                                        <select
                                            value={editFormData.store_id || ""}
                                            onChange={(e) => setEditFormData(prev => ({ ...prev, store_id: e.target.value }))}
                                            style={{
                                                width: '100%',
                                                padding: '9px 12px',
                                                border: '1px solid #d1d5db',
                                                borderRadius: 8,
                                                fontSize: 13.5,
                                                outline: 'none',
                                                background: '#fff',
                                                cursor: 'pointer',
                                                boxSizing: 'border-box'
                                            }}
                                            disabled={isSubmittingEdit || loadingStores}
                                        >
                                            <option value="">-- None (Central / Independent Depot) --</option>
                                            {availableStores.map(st => (
                                                <option key={st.id} value={st.id}>
                                                    {st.name || st.store_name || "Store"}
                                                </option>
                                            ))}
                                        </select>
                                        <span style={{ display: 'block', fontSize: 11.5, color: '#6b7280', marginTop: 3 }}>
                                            Link to a specific retail branch store or keep unlinked for central warehouse
                                        </span>
                                    </div>

                                    {/* Operational Status */}
                                    <div>
                                        <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                                            Operational Status
                                        </label>
                                        <select
                                            value={editFormData.is_active ? "active" : "inactive"}
                                            onChange={(e) => setEditFormData(prev => ({ ...prev, is_active: e.target.value === "active" }))}
                                            style={{
                                                width: '100%',
                                                padding: '9px 12px',
                                                border: '1px solid #d1d5db',
                                                borderRadius: 8,
                                                fontSize: 13.5,
                                                outline: 'none',
                                                background: '#fff',
                                                cursor: 'pointer',
                                                boxSizing: 'border-box'
                                            }}
                                            disabled={isSubmittingEdit}
                                        >
                                            <option value="active">Active</option>
                                            <option value="inactive">Inactive</option>
                                        </select>
                                    </div>

                                    {/* Location / Address */}
                                    <div>
                                        <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                                            Address / Location Details <span style={{ fontSize: 11, fontWeight: 400, color: '#6b7280' }}>(Optional)</span>
                                        </label>
                                        <textarea
                                            rows={3}
                                            placeholder="Enter warehouse physical address, city, or location details..."
                                            value={editFormData.address}
                                            onChange={(e) => {
                                                setEditFormData(prev => ({ ...prev, address: e.target.value }));
                                                if (editValidationErrors.address) {
                                                    setEditValidationErrors(prev => ({ ...prev, address: null }));
                                                }
                                            }}
                                            style={{
                                                width: '100%',
                                                padding: '9px 12px',
                                                border: `1px solid ${editValidationErrors.address ? '#ef4444' : '#d1d5db'}`,
                                                borderRadius: 8,
                                                fontSize: 13.5,
                                                outline: 'none',
                                                resize: 'vertical',
                                                fontFamily: 'inherit',
                                                boxSizing: 'border-box'
                                            }}
                                            disabled={isSubmittingEdit}
                                        />
                                        {editValidationErrors.address && (
                                            <span style={{ display: 'block', fontSize: 12, color: '#ef4444', marginTop: 4 }}>
                                                {editValidationErrors.address}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Modal Footer */}
                            <div style={{
                                padding: '16px 24px',
                                borderTop: '1px solid #e5e7eb',
                                background: '#fafafa',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'flex-end',
                                gap: 10
                            }}>
                                <button
                                    type="button"
                                    onClick={handleCloseEditModal}
                                    disabled={isSubmittingEdit}
                                    style={{
                                        background: '#f3f4f6',
                                        color: '#374151',
                                        border: '1px solid #d1d5db',
                                        padding: '9px 18px',
                                        borderRadius: 8,
                                        fontSize: 13,
                                        fontWeight: 600,
                                        cursor: isSubmittingEdit ? 'not-allowed' : 'pointer'
                                    }}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSubmittingEdit}
                                    style={{
                                        background: isSubmittingEdit ? '#818cf8' : '#4f46e5',
                                        color: '#ffffff',
                                        border: 'none',
                                        padding: '9px 20px',
                                        borderRadius: 8,
                                        fontSize: 13,
                                        fontWeight: 600,
                                        cursor: isSubmittingEdit ? 'not-allowed' : 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 6,
                                        boxShadow: '0 1px 2px rgba(79, 70, 229, 0.2)'
                                    }}
                                >
                                    {isSubmittingEdit ? (
                                        <>
                                            <span style={{
                                                display: 'inline-block',
                                                width: 14,
                                                height: 14,
                                                border: '2px solid #ffffff',
                                                borderTopColor: 'transparent',
                                                borderRadius: '50%',
                                                animation: 'spin 1s linear infinite'
                                            }} />
                                            <span>Saving...</span>
                                        </>
                                    ) : (
                                        <>
                                            <BsPencilFill size={13} />
                                            <span>Save Changes</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </PageContainer>
    );
};

/* Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
   6. INVENTORY: GRN (Goods Received Note)
Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ */
export const GRNPage = () => {
    const [grns, setGrns] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    // Filters corresponding strictly to GET /api/v1/grn query parameters
    const [filterPoId, setFilterPoId] = useState('');
    const [filterWarehouseId, setFilterWarehouseId] = useState('');
    const [filterStoreId, setFilterStoreId] = useState('');
    const [filterSupplierId, setFilterSupplierId] = useState('');
    const [filterStatus, setFilterStatus] = useState('');
    const [search, setSearch] = useState('');

    // Pagination State
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    // GRN Dashboard Statistics (strictly from GET /api/v1/grn/stats)
    const [stats, setStats] = useState(null);
    const [statsLoading, setStatsLoading] = useState(true);
    const [statsError, setStatsError] = useState(null);
    const statsRequestIdRef = useRef(0);

    // Metadata for creating GRN and filtering
    const [purchaseOrders, setPurchaseOrders] = useState([]);
    const [warehouses, setWarehouses] = useState([]);
    const { stores: contextStores, selectedStoreId: globalStoreId } = useStore();
    const [stores, setStores] = useState([]);
    const effectiveStores = stores.length > 0 ? stores : (Array.isArray(contextStores) ? contextStores : []);
    const [suppliers, setSuppliers] = useState([]);

    // Create Modal State
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [formError, setFormError] = useState(null);
    const [formSuccess, setFormSuccess] = useState(null);

    // Form fields
    const [selectedPoId, setSelectedPoId] = useState('');
    const [selectedWarehouseId, setSelectedWarehouseId] = useState('');
    const [selectedStoreId, setSelectedStoreId] = useState(() => { const id = getSelectedStoreId(); return id ? String(id) : ''; });
    const [invoiceNumber, setInvoiceNumber] = useState('');
    const [invoiceDate, setInvoiceDate] = useState(() => new Date().toISOString().split('T')[0]);
    const [vehicleNumber, setVehicleNumber] = useState('');
    const [transporterName, setTransporterName] = useState('');
    const [remarks, setRemarks] = useState('');
    const [items, setItems] = useState([]);
    const [isPoFullyReceived, setIsPoFullyReceived] = useState(false);
    const [poWarning, setPoWarning] = useState(null);
    const [loadingPoDetails, setLoadingPoDetails] = useState(false);

    // View Modal State (backed by GET /api/v1/grn/by-number/{grn_number})
    const [selectedGrn, setSelectedGrn] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [detailError, setDetailError] = useState(null);
    const detailRequestIdRef = useRef(0);

    // GRN History State (strictly GET /api/v1/grn/{grn_id}/history)
    const [detailTab, setDetailTab] = useState('details'); // 'details' | 'history'
    const [historyData, setHistoryData] = useState(null);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [historyError, setHistoryError] = useState(null);
    const [historyGrnId, setHistoryGrnId] = useState(null);
    const historyRequestIdRef = useRef(0);

    // GRN Print & Download PDF State (strictly GET /api/v1/grn/{grn_id}/print?mode=download)
    const [downloadingPdfGrnId, setDownloadingPdfGrnId] = useState(null);
    const [pdfDownloadError, setPdfDownloadError] = useState(null);
    const [pdfDownloadSuccess, setPdfDownloadSuccess] = useState(null);

    // GRN Print Slip State (strictly GET /api/v1/grn/{grn_id}/print-slip)
    const [fetchingSlipGrnId, setFetchingSlipGrnId] = useState(null);
    const [printSlipError, setPrintSlipError] = useState(null);
    const [isPrintSlipModalOpen, setIsPrintSlipModalOpen] = useState(false);
    const [printSlipHtml, setPrintSlipHtml] = useState('');
    const [printSlipGrn, setPrintSlipGrn] = useState(null);
    const [previewingPdfGrnId, setPreviewingPdfGrnId] = useState(null);
    const [downloadingCsvSlipGrnId, setDownloadingCsvSlipGrnId] = useState(null);
    const printSlipIframeRef = useRef(null);

    // Delete GRN State (strictly DELETE /api/v1/grn/{grn_id})
    const [grnToDelete, setGrnToDelete] = useState(null);
    const [deletingGrnId, setDeletingGrnId] = useState(null);
    const [deleteGrnError, setDeleteGrnError] = useState(null);
    const [deleteGrnSuccess, setDeleteGrnSuccess] = useState(null);

    // Quality Check State (strictly POST /api/v1/grn/{grn_id}/quality-check)
    const [isQcModalOpen, setIsQcModalOpen] = useState(false);
    const [qcGrn, setQcGrn] = useState(null);
    const [qcItems, setQcItems] = useState([]);
    const [qcRemarks, setQcRemarks] = useState('');
    const [qcLoadingItems, setQcLoadingItems] = useState(false);
    const [qcSubmitting, setQcSubmitting] = useState(false);
    const [qcError, setQcError] = useState(null);
    const [qcSuccess, setQcSuccess] = useState(null);

    // Edit GRN Modal State (strictly PUT /api/v1/grn/{grn_id})
    const [isEditGrnModalOpen, setIsEditGrnModalOpen] = useState(false);
    const [editingGrn, setEditingGrn] = useState(null);
    const [editGrnLoadingItems, setEditGrnLoadingItems] = useState(false);
    const [editGrnSubmitting, setEditGrnSubmitting] = useState(false);
    const [editGrnError, setEditGrnError] = useState(null);
    const [editGrnSuccess, setEditGrnSuccess] = useState(null);
    const [editGrnForm, setEditGrnForm] = useState({
        invoice_number: '',
        invoice_date: '',
        vehicle_number: '',
        transporter_name: '',
        warehouse_id: '',
        store_id: '',
        remarks: ''
    });
    const [editGrnItems, setEditGrnItems] = useState([]);

    // Receive GRN State (strictly POST /api/v1/grn/{grn_id}/receive)
    const [receivingGrnId, setReceivingGrnId] = useState(null);
    const [receiveGrnError, setReceiveGrnError] = useState(null);
    const [receiveGrnSuccess, setReceiveGrnSuccess] = useState(null);
    const [receiveGrnModalRecord, setReceiveGrnModalRecord] = useState(null);

    // Reject GRN State (strictly POST /api/v1/grn/{grn_id}/reject?reason=...)
    const [grnToReject, setGrnToReject] = useState(null);
    const [rejectReason, setRejectReason] = useState('');
    const [rejectingGrnId, setRejectingGrnId] = useState(null);
    const [rejectGrnError, setRejectGrnError] = useState(null);
    const [rejectGrnSuccess, setRejectGrnSuccess] = useState(null);

    const formatGrnDate = (val, withTime = false) => {
        if (!val) return '—';
        try {
            const raw = String(val).trim();
            if (!withTime && /^\d{4}-\d{2}-\d{2}/.test(raw)) {
                const [y, m, day] = raw.slice(0, 10).split('-');
                return `${day}/${m}/${y}`;
            }
            const d = new Date(val);
            if (isNaN(d.getTime())) return raw;
            return withTime
                ? d.toLocaleString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
                : d.toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' });
        } catch {
            return String(val);
        }
    };

    /**
     * Fetch complete GRN details dynamically:
     * - Primary: GET /api/v1/grn/{grn_id} using getGRNById(record.id) when record.id is present
     * - Fallback: GET /api/v1/grn/by-number/{grn_number} using getGRNByNumber(record.grn_number) when record.id is missing but record.grn_number exists
     */
    const handleViewGrn = async (record) => {
        if (!record) return;

        // Pre-populate modal with current summary record so modal opens immediately
        setDetailTab('details');
        setSelectedGrn(record);
        setDetailLoading(true);
        setDetailError(null);

        const rawId = record.id ?? record.grn_id;
        const numericId = rawId !== undefined && rawId !== null ? Number(rawId) : NaN;
        const hasValidNumericId = Number.isSafeInteger(numericId) && numericId > 0;
        const grnNum = record.grn_number ? String(record.grn_number).trim() : '';
        const hasGrnNumber = Boolean(grnNum);

        if (!hasValidNumericId && !hasGrnNumber) {
            setDetailLoading(false);
            setDetailError('Missing GRN ID or GRN Number for this record.');
            return;
        }

        const requestId = ++detailRequestIdRef.current;

        try {
            let data;
            if (hasValidNumericId) {
                // Preferred: Use numericId to call getGRNById(grn.id)
                data = await getGRNDetails(numericId);
            } else {
                // Fallback: When record.id is missing but record.grn_number exists
                data = await getGRNByNumber(grnNum);
            }

            // Stale check: ensure user has not selected another record or closed the modal
            if (requestId === detailRequestIdRef.current) {
                const resolvedData = data?.data && typeof data.data === 'object' && !Array.isArray(data.data) ? data.data : (data || record);
                setSelectedGrn({ ...record, ...resolvedData });
                setDetailError(null);
            }
        } catch (err) {
            if (requestId === detailRequestIdRef.current) {
                console.error('Fetch GRN detail error:', err);
                let message = 'Failed to load complete GRN details.';
                if (err?.response?.status === 404) {
                    message = 'GRN record not found.';
                } else if (err?.response?.status === 422) {
                    const detail = err?.response?.data?.detail;
                    if (Array.isArray(detail)) {
                        message = `Validation Error: ${detail.map(d => `${d.loc ? d.loc.slice(-1)[0] : 'field'}: ${d.msg}`).join(', ')}`;
                    } else {
                        message = typeof detail === 'string' ? detail : 'Validation error from server.';
                    }
                } else if (err?.response?.status === 500) {
                    message = 'Internal server error while loading GRN details.';
                } else if (err?.response?.data?.message) {
                    message = err.response.data.message;
                } else if (err?.message) {
                    message = err.message;
                }
                setDetailError(message);
            }
        } finally {
            if (requestId === detailRequestIdRef.current) {
                setDetailLoading(false);
            }
        }
    };

    /**
     * Fetch GRN history and event timeline:
     * Strictly calls GET /api/v1/grn/{grn_id}/history
     */
    const fetchGrnHistory = useCallback(async (grnId, record = null) => {
        const rawId = grnId ?? record?.id ?? record?.grn_id;
        const numericId = Number(rawId);
        if (!Number.isSafeInteger(numericId) || numericId <= 0) {
            setHistoryError('Invalid GRN ID. Cannot load history.');
            return;
        }

        const requestId = ++historyRequestIdRef.current;
        setHistoryLoading(true);
        setHistoryError(null);
        setHistoryGrnId(numericId);

        try {
            const data = await grnService.getGRNHistory(numericId);
            if (requestId === historyRequestIdRef.current) {
                const resolved = data?.data && typeof data.data === 'object' && !Array.isArray(data.data) ? data.data : data;
                setHistoryData(resolved);
                setHistoryError(null);
            }
        } catch (err) {
            if (requestId === historyRequestIdRef.current) {
                console.error('Fetch GRN history error:', err);
                let message = 'Failed to load GRN history.';
                if (err?.response?.status === 404) {
                    message = 'GRN history not found.';
                } else if (err?.response?.status === 422) {
                    const detail = err?.response?.data?.detail;
                    if (Array.isArray(detail)) {
                        message = `Validation Error: ${detail.map(d => `${d.loc ? d.loc.slice(-1)[0] : 'field'}: ${d.msg}`).join(', ')}`;
                    } else if (typeof detail === 'object' && detail?.message) {
                        message = detail.message;
                    } else {
                        message = typeof detail === 'string' ? detail : 'Validation error from server.';
                    }
                } else if (err?.response?.status === 401) {
                    message = 'Session expired or unauthorized. Please re-login.';
                } else if (err?.response?.status === 403) {
                    message = 'You do not have permission to view history for this GRN.';
                } else if (err?.response?.status === 500) {
                    message = 'Internal server error while loading GRN history. Please try again.';
                } else if (err?.response?.data?.message) {
                    message = err.response.data.message;
                } else if (err?.response?.data?.detail?.message) {
                    message = err.response.data.detail.message;
                } else if (err?.message) {
                    message = err.message;
                }
                setHistoryError(message);
                setHistoryData(null);
                notificationService.error(message);
            }
        } finally {
            if (requestId === historyRequestIdRef.current) {
                setHistoryLoading(false);
            }
        }
    }, []);

    const handleViewHistory = (record) => {
        if (!record) return;
        const rawId = record.id ?? record.grn_id;
        setHistoryData(null);
        setHistoryError(null);
        setDetailTab('history');
        setSelectedGrn(record);
        fetchGrnHistory(rawId, record);
    };

    const handleCloseDetailModal = () => {
        detailRequestIdRef.current++;
        historyRequestIdRef.current++;
        setSelectedGrn(null);
        setDetailLoading(false);
        setDetailError(null);
        setDetailTab('details');
        setHistoryData(null);
        setHistoryError(null);
        setHistoryLoading(false);
        setHistoryGrnId(null);
    };

    const handleRetryDetail = () => {
        if (selectedGrn) {
            handleViewGrn(selectedGrn);
        }
    };

    // Export CSV State
    const [exportLoading, setExportLoading] = useState(false);
    const [exportError, setExportError] = useState(null);

    /**
     * Parse Content-Disposition header and extract safe filename
     */
    const extractFilename = (contentDisposition, fallback = 'grn_export.csv') => {
        if (!contentDisposition || typeof contentDisposition !== 'string') {
            return fallback;
        }

        // Try RFC 5987 filename*=UTF-8''...
        const utf8Match = contentDisposition.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
        if (utf8Match && utf8Match[1]) {
            try {
                const decoded = decodeURIComponent(utf8Match[1].trim());
                return sanitizeFilename(decoded, fallback);
            } catch {
                // fallback
            }
        }

        // Try standard filename="..." or filename=...
        const match = contentDisposition.match(/filename\s*=\s*(?:"([^"]+)"|([^;\s]+))/i);
        if (match) {
            const raw = (match[1] || match[2] || '').trim();
            return sanitizeFilename(raw, fallback);
        }

        return fallback;
    };

    const sanitizeFilename = (filename, fallback = 'grn_export.csv') => {
        if (!filename) return fallback;
        let clean = filename.replace(/["']/g, '').replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').trim();
        if (!clean) return fallback;
        if (!clean.toLowerCase().endsWith('.csv')) {
            clean += '.csv';
        }
        return clean;
    };

    /**
     * Download backend-returned CSV Blob directly to client browser
     */
    const downloadCsvBlob = (blob, filename) => {
        const csvBlob = blob instanceof Blob && blob.type === 'text/csv'
            ? blob
            : new Blob([blob], { type: 'text/csv;charset=utf-8;' });

        const url = window.URL.createObjectURL(csvBlob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', filename);
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        setTimeout(() => {
            window.URL.revokeObjectURL(url);
        }, 1000);
    };

    /**
     * Parse error response that might have arrived as a Blob
     */
    const parseExportError = async (err) => {
        if (err?.response?.data instanceof Blob) {
            try {
                const text = await err.response.data.text();
                try {
                    const json = JSON.parse(text);
                    if (json.detail) {
                        if (Array.isArray(json.detail)) {
                            return json.detail.map(d => `${d.loc ? d.loc.slice(-1)[0] : 'field'}: ${d.msg}`).join(', ');
                        }
                        return typeof json.detail === 'string' ? json.detail : JSON.stringify(json.detail);
                    }
                    if (json.message) return json.message;
                } catch {
                    if (text && text.length < 200) return text;
                }
            } catch {
                // fallback
            }
        }
        if (err?.response?.status === 401) return 'Session expired or unauthorized. Please re-login.';
        if (err?.response?.status === 422) return 'Validation error while generating CSV export.';
        if (err?.response?.status === 500) return 'Internal server error while generating CSV export.';
        return err?.message || 'Failed to download GRN CSV export.';
    };

    /**
     * Export GRN CSV handler:
     * Strictly calls GET /api/v1/grn/export using exportGRNs()
     */
    const handleExportCsv = async () => {
        if (exportLoading) return;

        setExportLoading(true);
        setExportError(null);

        try {
            // Include officially supported query parameters only if active
            const params = {};
            if (filterStatus && filterStatus !== 'all') {
                params.status = filterStatus;
            }

            const response = await exportGRN(params);

            // Extract filename from response headers
            const contentDisposition = response.headers?.['content-disposition'] || response.headers?.['Content-Disposition'];
            const filename = extractFilename(contentDisposition, 'grn_export.csv');

            // Trigger direct browser download
            downloadCsvBlob(response.data, filename);
            notificationService.success(`Exported ${filename} successfully.`);
        } catch (err) {
            console.error('GRN CSV Export Error:', err);
            const errorMsg = await parseExportError(err);
            setExportError(errorMsg);
            notificationService.error(errorMsg);
        } finally {
            setExportLoading(false);
        }
    };

    /**
     * PDF Filename extraction and sanitization
     */
    const sanitizePdfFilename = (filename, fallback = 'GRN.pdf') => {
        if (!filename) return fallback;
        let clean = filename.replace(/["']/g, '').replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').trim();
        if (!clean) return fallback;
        if (!clean.toLowerCase().endsWith('.pdf')) {
            clean += '.pdf';
        }
        return clean;
    };

    const extractPdfFilename = (contentDisposition, fallback = 'GRN.pdf') => {
        if (!contentDisposition) return fallback;

        // Try RFC 5987 filename*=UTF-8''...
        const utf8Match = contentDisposition.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
        if (utf8Match && utf8Match[1]) {
            try {
                const decoded = decodeURIComponent(utf8Match[1].trim());
                return sanitizePdfFilename(decoded, fallback);
            } catch {
                // fallback
            }
        }

        // Try standard filename="..." or filename=...
        const match = contentDisposition.match(/filename\s*=\s*(?:"([^"]+)"|([^;\s]+))/i);
        if (match) {
            const raw = (match[1] || match[2] || '').trim();
            return sanitizePdfFilename(raw, fallback);
        }

        return fallback;
    };

    /**
     * Download backend-returned PDF Blob directly to client browser
     */
    const downloadPdfBlob = (blob, filename) => {
        const pdfBlob = blob instanceof Blob
            ? (blob.type === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' }))
            : new Blob([blob], { type: 'application/pdf' });

        const url = window.URL.createObjectURL(pdfBlob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', filename);
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        setTimeout(() => {
            window.URL.revokeObjectURL(url);
        }, 1000);
    };

    /**
     * Parse PDF download error response that might have arrived as a Blob containing JSON
     */
    const parsePdfDownloadError = async (err) => {
        if (err?.response?.data instanceof Blob) {
            try {
                const text = await err.response.data.text();
                try {
                    const json = JSON.parse(text);
                    if (json.detail) {
                        if (Array.isArray(json.detail)) {
                            return `Validation error: ${json.detail.map(d => `${d.loc ? d.loc.slice(-1)[0] : 'field'}: ${d.msg}`).join(', ')}`;
                        }
                        if (typeof json.detail === 'object' && json.detail.message) {
                            return json.detail.message;
                        }
                        return typeof json.detail === 'string' ? json.detail : JSON.stringify(json.detail);
                    }
                    if (json.message) return json.message;
                } catch {
                    if (text && text.length < 200) return text;
                }
            } catch {
                // fallback
            }
        }

        if (err?.response?.status === 401) return 'Session expired or unauthorized. Please re-login.';
        if (err?.response?.status === 403) return 'You do not have permission to download this GRN PDF.';
        if (err?.response?.status === 404) return 'GRN PDF not found.';
        if (err?.response?.status === 422) {
            const backendDetail = err?.response?.data?.detail;
            if (typeof backendDetail === 'string') return backendDetail;
            if (Array.isArray(backendDetail)) {
                return `Validation error: ${backendDetail.map(d => `${d.loc ? d.loc.slice(-1)[0] : 'field'}: ${d.msg}`).join(', ')}`;
            }
            return 'Validation error while generating GRN PDF.';
        }
        if (err?.response?.status === 500) return 'Internal server error while generating GRN PDF. Please try again later.';
        if (!err?.response && (err?.code === 'ERR_NETWORK' || err?.message?.toLowerCase().includes('network'))) {
            return 'Unable to download GRN PDF. Please try again.';
        }
        return err?.message || 'Unable to download GRN PDF. Please try again.';
    };

    /**
     * Download GRN PDF handler:
     * Calls GET /api/v1/grn/{grn_id}/download-pdf?format=pdf&mode=download via downloadGRNPdf(grnId)
     */
    const handleDownloadPdf = async (record) => {
        if (!record) return;

        const grnId = record.id ?? record.grn_id;
        if (grnId === undefined || grnId === null || String(grnId).trim() === '') {
            setPdfDownloadError('Invalid GRN ID. Cannot download PDF.');
            return;
        }

        const numericId = Number(grnId);
        if (!Number.isSafeInteger(numericId) || numericId <= 0) {
            setPdfDownloadError('Invalid GRN ID. Cannot download PDF.');
            return;
        }

        if (downloadingPdfGrnId === numericId) return;

        setDownloadingPdfGrnId(numericId);
        setPdfDownloadError(null);
        setPdfDownloadSuccess(null);

        try {
            const response = await downloadGRNPdf(numericId);

            // Verify that response is a valid non-empty blob
            if (!response?.data || (response.data instanceof Blob && response.data.size === 0)) {
                throw new Error('Received empty PDF response from server.');
            }

            // Derive fallback filename: GRN-{number}.pdf or GRN-{id}.pdf
            const grnNumber = record.grn_number || record.grnNumber;
            const fallbackFilename = grnNumber ? `${grnNumber}.pdf` : `GRN-${numericId}.pdf`;

            // Extract filename from Content-Disposition header if available
            const contentDisposition = response.headers?.['content-disposition'] || response.headers?.['Content-Disposition'];
            const filename = extractPdfFilename(contentDisposition, fallbackFilename);

            // Trigger browser download
            downloadPdfBlob(response.data, filename);

            setPdfDownloadSuccess(`Downloaded ${filename} successfully.`);
            setTimeout(() => {
                setPdfDownloadSuccess(null);
            }, 5000);
        } catch (err) {
            console.error('GRN PDF Download Error:', err);
            const errorMsg = await parsePdfDownloadError(err);
            setPdfDownloadError(errorMsg);
        } finally {
            setDownloadingPdfGrnId(null);
        }
    };

    /**
     * Parse error response from GET /api/v1/grn/{grn_id}/print-slip
     */
    const parsePrintSlipError = (err) => {
        if (err?.response?.data) {
            let parsed = null;
            if (typeof err.response.data === 'string') {
                try {
                    parsed = JSON.parse(err.response.data);
                } catch {
                    if (err.response.data.length < 200) parsed = { message: err.response.data };
                }
            } else if (typeof err.response.data === 'object') {
                parsed = err.response.data;
            }

            if (parsed) {
                if (parsed.detail) {
                    if (Array.isArray(parsed.detail)) {
                        return `Validation error: ${parsed.detail.map(d => `${d.loc ? d.loc.slice(-1)[0] : 'field'}: ${d.msg}`).join(', ')}`;
                    }
                    if (typeof parsed.detail === 'object' && parsed.detail.message) {
                        return parsed.detail.message;
                    }
                    return typeof parsed.detail === 'string' ? parsed.detail : JSON.stringify(parsed.detail);
                }
                if (parsed.message) return parsed.message;
            }
        }

        if (err?.response?.status === 401) return 'Session expired or unauthorized. Please re-login.';
        if (err?.response?.status === 403) return 'You do not have permission to view or print this GRN slip.';
        if (err?.response?.status === 404) return 'GRN print slip not found.';
        if (err?.response?.status === 422) return 'Validation error while generating GRN print slip.';
        if (err?.response?.status === 500) return 'Internal server error while generating GRN print slip. Please try again later.';
        if (!err?.response && (err?.code === 'ERR_NETWORK' || err?.message?.toLowerCase().includes('network'))) {
            return 'Unable to load GRN print slip. Please try again.';
        }
        return err?.message || 'Unable to load GRN print slip. Please try again.';
    };

    /**
     * Safely prepare backend HTML for sandboxed preview:
     * - Preserves original printable content and layout
     * - Prevents navigation via unauthenticated relative API links inside the sandbox
     * - Ensures print media query prints cleanly without navigation bars
     */
    const preparePrintSlipHtml = (rawHtml) => {
        if (!rawHtml || typeof rawHtml !== 'string') return '';
        const helperCss = `
            <style id="retailos-print-helper">
                @media screen {
                    body {
                        margin: 0;
                        padding: 16px;
                        background: #f1f5f9;
                        font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                    }
                    /* Remove / hide internal preview action bar in preview since actions are in the modal header */
                    .action-bar, .action-buttons, .action-title, .no-print {
                        display: none !important;
                    }
                    /* Prevent unintended navigation via unauthenticated relative links */
                    a[href^="/api/"], a[href^="http://"], a[href^="https://"], .action-bar a:not([onclick*="print"]) {
                        pointer-events: none !important;
                        cursor: default !important;
                        opacity: 0.55 !important;
                        text-decoration: none !important;
                    }
                }
                @media print {
                    .action-bar, .actions, .action-buttons, .action-title, .no-print {
                        display: none !important;
                    }
                    body {
                        margin: 0;
                        padding: 0;
                        background: #fff;
                    }
                }
            </style>
        `;

        // Strip internal action bar element if present in rawHtml
        let cleanedHtml = rawHtml.replace(/<div[^>]*class=["'][^"']*action-bar[^"']*["'][\s\S]*?<\/div>\s*<\/div>/i, '');

        if (cleanedHtml.includes('</head>')) {
            return cleanedHtml.replace('</head>', `${helperCss}</head>`);
        }
        return `${helperCss}${cleanedHtml}`;
    };

    /**
     * Fetch & Print GRN Slip in a new browser tab/window
     * Calls GET /api/v1/grn/{grn_id}/print-slip via getGRNPrintSlip(grnId)
     */
    const handleOpenPrintSlip = async (record) => {
        if (!record) return;

        const grnId = record.id ?? record.grn_id;
        if (grnId === undefined || grnId === null || String(grnId).trim() === '') {
            const msg = 'Invalid GRN ID. Cannot load print slip.';
            setPrintSlipError(msg);
            notificationService.error(msg);
            return;
        }

        const numericId = Number(grnId);
        if (!Number.isSafeInteger(numericId) || numericId <= 0) {
            const msg = 'Invalid GRN ID. Cannot load print slip.';
            setPrintSlipError(msg);
            notificationService.error(msg);
            return;
        }

        if (fetchingSlipGrnId === numericId) return;

        // Open the new browser window synchronously in the click handler to avoid popup blockers
        const printWindow = window.open('', '_blank');
        if (!printWindow) {
            const popupMsg = 'Popup blocked by browser. Please allow popups to view and print the GRN slip.';
            setPrintSlipError(popupMsg);
            notificationService.error(popupMsg);
            return;
        }

        try {
            printWindow.document.open();
            printWindow.document.write('<p style="font-family:system-ui,-apple-system,sans-serif;padding:24px;color:#334155;">Loading GRN print slip...</p>');
            printWindow.document.close();
        } catch {
            // Ignore if browser restricts writing placeholder before response
        }

        setFetchingSlipGrnId(numericId);
        setPrintSlipError(null);

        try {
            const html = await getGRNPrintSlip(numericId);
            if (!html || typeof html !== 'string' || html.trim() === '') {
                throw new Error('Received empty print slip document from server.');
            }

            printWindow.document.open();
            printWindow.document.write(html);
            printWindow.document.close();

            const triggerPrint = () => {
                try {
                    if (!printWindow.closed) {
                        printWindow.focus();
                        printWindow.print();
                    }
                } catch (printErr) {
                    console.warn('Unable to trigger print dialog automatically:', printErr);
                }
            };

            if (printWindow.document.readyState === 'complete') {
                setTimeout(triggerPrint, 250);
            } else {
                printWindow.addEventListener('load', () => setTimeout(triggerPrint, 150), { once: true });
            }
        } catch (err) {
            console.error('GRN Print Slip Error:', err);
            try {
                if (!printWindow.closed) {
                    printWindow.close();
                }
            } catch {
                // Ignore window close errors
            }
            const errorMsg = parsePrintSlipError(err);
            setPrintSlipError(errorMsg);
            notificationService.error(errorMsg);
        } finally {
            setFetchingSlipGrnId(null);
        }
    };

    /**
     * Trigger browser print dialog safely on the sandboxed preview iframe
     */
    const handleTriggerPrintSlipIframe = () => {
        try {
            if (printSlipIframeRef.current?.contentWindow) {
                printSlipIframeRef.current.contentWindow.focus();
                printSlipIframeRef.current.contentWindow.print();
            }
        } catch (err) {
            console.warn('Could not trigger iframe print directly, falling back:', err);
            handleOpenSlipInNewTab();
        }
    };

    /**
     * Open preview in a new browser tab using safe isolated Blob URL
     */
    const handleOpenSlipInNewTab = () => {
        try {
            if (!printSlipHtml) return;
            const preparedHtml = preparePrintSlipHtml(printSlipHtml);
            const blob = new Blob([preparedHtml], { type: 'text/html;charset=utf-8' });
            const url = window.URL.createObjectURL(blob);
            const newWindow = window.open(url, '_blank', 'noopener,noreferrer');
            if (!newWindow) {
                setPrintSlipError('Popup blocked by browser. Please allow popups or use the Print Slip button in the preview window.');
            }
            setTimeout(() => {
                window.URL.revokeObjectURL(url);
            }, 60000);
        } catch (err) {
            console.error('Open new tab error:', err);
            setPrintSlipError('Unable to open preview in a new window.');
        }
    };

    /**
     * Preview GRN PDF in a new window/tab:
     * Calls GET /api/v1/grn/{grn_id}/download-pdf?format=pdf&mode=preview via previewGRNPdf(numericId)
     */
    const handlePreviewPdf = async (record) => {
        if (!record) return;

        const grnId = record.id ?? record.grn_id;
        if (grnId === undefined || grnId === null || String(grnId).trim() === '') {
            setPrintSlipError('Invalid GRN ID. Cannot preview PDF.');
            return;
        }

        const numericId = Number(grnId);
        if (!Number.isSafeInteger(numericId) || numericId <= 0) {
            setPrintSlipError('Invalid GRN ID. Cannot preview PDF.');
            return;
        }

        if (previewingPdfGrnId === numericId) return;

        setPreviewingPdfGrnId(numericId);
        setPrintSlipError(null);

        try {
            const response = await previewGRNPdf(numericId);

            if (!response?.data || (response.data instanceof Blob && response.data.size === 0)) {
                throw new Error('Received empty PDF response from server.');
            }

            const blob = response.data instanceof Blob
                ? response.data
                : new Blob([response.data], { type: 'application/pdf' });

            const blobUrl = window.URL.createObjectURL(blob);
            const newWindow = window.open(blobUrl, '_blank', 'noopener,noreferrer');
            if (!newWindow) {
                setPrintSlipError('Popup blocked by browser. Please allow popups to preview PDF.');
            }
            setTimeout(() => {
                window.URL.revokeObjectURL(blobUrl);
            }, 60000);
        } catch (err) {
            console.error('GRN PDF Preview Error:', err);
            const errorMsg = await parsePdfDownloadError(err);
            setPrintSlipError(errorMsg || 'Unable to preview GRN PDF.');
        } finally {
            setPreviewingPdfGrnId(null);
        }
    };

    /**
     * Export / Download GRN CSV:
     * Calls GET /api/v1/grn/{grn_id}/download-pdf?format=csv&mode=download via downloadGRNCsv(numericId)
     */
    const handleSlipDownloadCsv = async (record) => {
        if (!record) return;

        const grnId = record.id ?? record.grn_id;
        if (grnId === undefined || grnId === null || String(grnId).trim() === '') {
            setPrintSlipError('Invalid GRN ID. Cannot export CSV.');
            return;
        }

        const numericId = Number(grnId);
        if (!Number.isSafeInteger(numericId) || numericId <= 0) {
            setPrintSlipError('Invalid GRN ID. Cannot export CSV.');
            return;
        }

        if (downloadingCsvSlipGrnId === numericId) return;

        setDownloadingCsvSlipGrnId(numericId);
        setPrintSlipError(null);

        try {
            const response = await downloadGRNCsv(numericId);

            if (!response?.data || (response.data instanceof Blob && response.data.size === 0)) {
                throw new Error('Received empty CSV response from server.');
            }

            const grnNumber = record.grn_number || record.grnNumber;
            const fallbackFilename = grnNumber ? `${grnNumber}.csv` : `GRN-${numericId}.csv`;

            const contentDisposition = response.headers?.['content-disposition'] || response.headers?.['Content-Disposition'];
            const filename = extractFilename(contentDisposition, fallbackFilename);

            downloadCsvBlob(response.data, filename);
        } catch (err) {
            console.error('GRN CSV Download Error:', err);
            const errorMsg = await parseExportError(err);
            setPrintSlipError(errorMsg || 'Unable to export GRN CSV.');
        } finally {
            setDownloadingCsvSlipGrnId(null);
        }
    };

    const isGrnReceived = (statusStr) => {
        const s = String(statusStr || '').toLowerCase().trim();
        return s === 'received';
    };

    const isGrnReceiveEligible = (statusStr) => {
        const s = String(statusStr || '').toLowerCase().trim();
        if (s === 'received' || s === 'rejected') {
            return false;
        }
        return true;
    };

    const isGrnRejectEligible = (statusStr) => {
        const s = String(statusStr || '').toLowerCase().trim();
        if (s === 'received' || s === 'rejected') {
            return false;
        }
        return true;
    };

    const isGrnQcEligible = (statusStr) => {
        const s = String(statusStr || '').toLowerCase().trim();
        return s === 'pending';
    };

    const handleOpenQcModal = async (record) => {
        if (!record) return;
        const currentStatus = String(record.status ?? record.grn_status ?? '').trim().toLowerCase();
        if (currentStatus !== 'pending') {
            const msg = "Quality inspection can only be performed on pending GRNs.";
            setQcError(msg);
            notificationService.error(msg);
            return;
        }
        setQcError(null);
        setQcRemarks('');
        setQcGrn(record);
        setIsQcModalOpen(true);

        const grnId = record.id ?? record.grn_id;
        let itemsList = Array.isArray(record.items) ? record.items : [];
        if (itemsList.length === 0 && grnId) {
            setQcLoadingItems(true);
            try {
                const fullGrn = await getGRNById(Number(grnId));
                const resolvedGrn = fullGrn?.data && typeof fullGrn.data === 'object' && !Array.isArray(fullGrn.data) ? fullGrn.data : fullGrn;
                if (resolvedGrn && Array.isArray(resolvedGrn.items)) {
                    itemsList = resolvedGrn.items;
                    setQcGrn({ ...record, ...resolvedGrn });
                }
            } catch (err) {
                console.warn('Failed to load full GRN items for QC:', err);
            } finally {
                setQcLoadingItems(false);
            }
        }

        const mapped = itemsList.map(item => {
            const itemId = item.grn_item_id ?? item.id;
            const ordQty = Number(item.ordered_quantity ?? item.quantity ?? 0);
            const recQty = Number(item.received_quantity ?? ordQty);
            const accQty = item.accepted_quantity != null ? Number(item.accepted_quantity) : recQty;
            const rejQty = item.rejected_quantity != null ? Number(item.rejected_quantity) : Math.max(0, recQty - accQty);

            return {
                item_id: itemId,
                product_id: item.product_id,
                product_name: item.product_name || `Product #${item.product_id || itemId}`,
                product_sku: item.product_sku || '',
                ordered_quantity: ordQty,
                received_quantity: recQty,
                accepted_quantity: accQty,
                rejected_quantity: rejQty,
                damage_reason: item.damage_reason || '',
                batch_number: item.batch_number || '',
                expiry_date: item.expiry_date ? String(item.expiry_date).split('T')[0] : '',
                remarks: item.remarks || ''
            };
        });

        setQcItems(mapped);
    };

    const handleCloseQcModal = () => {
        if (qcSubmitting) return;
        setIsQcModalOpen(false);
        setQcGrn(null);
        setQcItems([]);
        setQcRemarks('');
        setQcError(null);
    };

    const handleQcItemChange = (index, field, value) => {
        setQcItems(prev => {
            const updated = [...prev];
            const current = { ...updated[index] };

            if (field === 'accepted_quantity') {
                const num = Math.max(0, parseInt(value, 10) || 0);
                current.accepted_quantity = num;
                const recQty = Number(current.received_quantity) || 0;
                if (recQty > 0) {
                    current.rejected_quantity = Math.max(0, recQty - num);
                }
            } else if (field === 'rejected_quantity') {
                const num = Math.max(0, parseInt(value, 10) || 0);
                current.rejected_quantity = num;
                const recQty = Number(current.received_quantity) || 0;
                if (recQty > 0 && num <= recQty) {
                    current.accepted_quantity = Math.max(0, recQty - num);
                }
            } else {
                current[field] = value;
            }

            updated[index] = current;
            return updated;
        });
    };

    const handleSubmitQc = async (e) => {
        if (e && e.preventDefault) e.preventDefault();
        setQcError(null);

        if (!qcGrn) return;
        if (qcSubmitting) return;

        const grnId = Number(qcGrn.id ?? qcGrn.grn_id);
        if (!Number.isSafeInteger(grnId) || grnId <= 0) {
            setQcError("Invalid GRN ID.");
            return;
        }

        const currentStatus = qcGrn.status ?? qcGrn.grn_status;
        if (!isGrnQcEligible(currentStatus)) {
            setQcError("Quality inspection can only be performed on pending GRNs.");
            return;
        }

        if (!qcItems || qcItems.length === 0) {
            setQcError("This GRN has no line items available for Quality Check.");
            return;
        }

        for (let i = 0; i < qcItems.length; i++) {
            const it = qcItems[i];
            const pLabel = it.product_name || `Item #${i + 1}`;

            if (!it.item_id || !Number.isSafeInteger(Number(it.item_id)) || Number(it.item_id) <= 0) {
                setQcError(`Line item "${pLabel}" has an invalid item_id.`);
                return;
            }

            const acc = Number(it.accepted_quantity);
            const rej = Number(it.rejected_quantity ?? 0);
            const rec = Number(it.received_quantity ?? 0);

            if (!Number.isInteger(acc) || acc < 0) {
                setQcError(`Accepted quantity for "${pLabel}" must be a non-negative integer.`);
                return;
            }

            if (!Number.isInteger(rej) || rej < 0) {
                setQcError(`Rejected quantity for "${pLabel}" must be a non-negative integer.`);
                return;
            }

            if (rec > 0 && (acc + rej) !== rec) {
                setQcError(`For "${pLabel}", accepted (${acc}) + rejected (${rej}) must equal received quantity (${rec}).`);
                return;
            }

            if (rej > 0 && (!it.damage_reason || !it.damage_reason.trim())) {
                setQcError(`Damage / rejection reason is required for "${pLabel}" when rejected quantity is greater than 0.`);
                return;
            }

            if (it.batch_number && /^(string|test|sample|placeholder|n\/a|na)$/i.test(String(it.batch_number).trim())) {
                setQcError(`Batch number for "${pLabel}" cannot be a generic placeholder value.`);
                return;
            }

            // Expiry date validation: cannot be in the past
            if (it.expiry_date && String(it.expiry_date).trim()) {
                const expVal = String(it.expiry_date).trim().split('T')[0];
                const todayStr = new Date().toISOString().split('T')[0];
                if (expVal < todayStr) {
                    setQcError(`Expiry date for "${pLabel}" cannot be in the past (${expVal}). Please select today or a future date, or leave it blank.`);
                    return;
                }
            }
        }

        const payload = {
            items: qcItems.map(it => ({
                grn_item_id: Number(it.item_id),
                accepted_quantity: Number(it.accepted_quantity) || 0,
                rejected_quantity: Number(it.rejected_quantity) || 0,
                damage_reason: it.damage_reason && it.damage_reason.trim() ? it.damage_reason.trim().slice(0, 255) : null,
                batch_number: it.batch_number && it.batch_number.trim() ? it.batch_number.trim().slice(0, 100) : null,
                expiry_date: it.expiry_date && it.expiry_date.trim() ? it.expiry_date.trim() : null,
                remarks: it.remarks && it.remarks.trim() ? it.remarks.trim().slice(0, 500) : null,
            })),
        };

        setQcSubmitting(true);

        try {
            const updatedGrn = await performGRNQualityCheck(grnId, payload);
            const grnNum = updatedGrn?.grn_number || qcGrn.grn_number || `GRN-${grnId}`;
            const successMsg = `Quality Check submitted successfully for ${grnNum}!`;
            setQcSuccess(successMsg);
            notificationService.success(successMsg);

            setIsQcModalOpen(false);
            setQcGrn(null);
            setQcItems([]);
            setQcRemarks('');

            if (selectedGrn && String(selectedGrn.id) === String(grnId)) {
                setSelectedGrn(updatedGrn);
            }

            await Promise.allSettled([
                fetchGrnData(),
                fetchGrnStats()
            ]);

            setTimeout(() => {
                setQcSuccess(prev => prev === successMsg ? null : prev);
            }, 5000);
        } catch (err) {
            console.error('Quality Check error:', err);

            let errMsg = "Failed to submit Quality Check.";
            if (err?.response?.status === 422) {
                const detail = err?.response?.data?.detail;
                if (Array.isArray(detail)) {
                    const validationMessages = detail.map(d => {
                        const field = d.loc ? d.loc.slice(-2).join(' -> ') : 'field';
                        return `${field}: ${d.msg}`;
                    }).join(', ');
                    errMsg = `Validation Error: ${validationMessages}`;
                } else if (typeof detail === 'object' && detail?.message) {
                    errMsg = detail.message;
                } else {
                    errMsg = typeof detail === 'string' ? detail : "Validation error from server.";
                }
            } else if (err?.response?.status === 409) {
                const conflictMsg = err?.response?.data?.message || err?.response?.data?.detail?.message || err?.response?.data?.detail || "Quality inspection can only be performed on pending GRNs";
                errMsg = typeof conflictMsg === 'string' ? conflictMsg : JSON.stringify(conflictMsg);
            } else if (err?.response?.status === 400) {
                const badMsg = err?.response?.data?.message || err?.response?.data?.detail?.message || err?.response?.data?.detail || "Bad Request during Quality Check submission.";
                errMsg = typeof badMsg === 'string' ? badMsg : JSON.stringify(badMsg);
            } else if (err?.response?.status === 401) {
                errMsg = "Session expired or unauthorized. Please re-login.";
            } else if (err?.response?.status === 403) {
                errMsg = "You do not have permission to perform Quality Check on this GRN.";
            } else if (err?.response?.status === 404) {
                errMsg = "GRN record or item not found.";
            } else if (err?.response?.status === 500) {
                errMsg = "Internal server error while processing Quality Check. Please try again.";
            } else if (err?.response?.data?.message) {
                errMsg = err.response.data.message;
            } else if (err?.response?.data?.detail?.message) {
                errMsg = err.response.data.detail.message;
            } else if (err?.message) {
                errMsg = err.message;
            }
            setQcError(errMsg);
            notificationService.error(errMsg);
        } finally {
            setQcSubmitting(false);
        }
    };

    /**
     * Open Edit GRN Modal (only for non-received GRNs)
     */
    const handleOpenEditGrnModal = async (record) => {
        if (!record) return;
        const currentStatus = record.status ?? record.grn_status;
        if (isGrnReceived(currentStatus)) {
            const msg = "Cannot update a GRN that has already been received";
            setEditGrnError(msg);
            notificationService.error(msg);
            return;
        }

        const rawId = record.id ?? record.grn_id;
        const numericId = Number(rawId);
        if (!Number.isSafeInteger(numericId) || numericId <= 0) {
            notificationService.error("Invalid GRN ID.");
            return;
        }

        setEditGrnError(null);
        setEditingGrn(record);
        setEditGrnForm({
            invoice_number: record.invoice_number || '',
            invoice_date: record.invoice_date ? String(record.invoice_date).split('T')[0] : '',
            vehicle_number: record.vehicle_number || '',
            transporter_name: record.transporter_name || '',
            warehouse_id: record.warehouse_id != null ? String(record.warehouse_id) : '',
            store_id: record.store_id != null ? String(record.store_id) : '',
            remarks: record.remarks || ''
        });
        setIsEditGrnModalOpen(true);

        let resolvedRecord = record;
        let itemsList = Array.isArray(record.items) ? record.items : [];
        if (itemsList.length === 0) {
            setEditGrnLoadingItems(true);
            try {
                const fullGrn = await getGRNById(numericId);
                const fullData = fullGrn?.data && typeof fullGrn.data === 'object' && !Array.isArray(fullGrn.data) ? fullGrn.data : fullGrn;
                if (fullData) {
                    resolvedRecord = { ...record, ...fullData };
                    setEditingGrn(resolvedRecord);
                    setEditGrnForm({
                        invoice_number: resolvedRecord.invoice_number || '',
                        invoice_date: resolvedRecord.invoice_date ? String(resolvedRecord.invoice_date).split('T')[0] : '',
                        vehicle_number: resolvedRecord.vehicle_number || '',
                        transporter_name: resolvedRecord.transporter_name || '',
                        warehouse_id: resolvedRecord.warehouse_id != null ? String(resolvedRecord.warehouse_id) : '',
                        store_id: resolvedRecord.store_id != null ? String(resolvedRecord.store_id) : '',
                        remarks: resolvedRecord.remarks || ''
                    });
                    itemsList = Array.isArray(resolvedRecord.items) ? resolvedRecord.items : [];
                }
            } catch (err) {
                console.warn('Failed to load full GRN details for edit:', err);
            } finally {
                setEditGrnLoadingItems(false);
            }
        }

        setEditGrnItems(itemsList.map(item => ({
            grn_item_id: item.grn_item_id ?? item.id,
            product_name: item.product_name || `Product #${item.product_id || item.id}`,
            product_sku: item.product_sku || '',
            ordered_quantity: Number(item.ordered_quantity ?? item.quantity ?? 0),
            received_quantity: item.received_quantity != null ? Number(item.received_quantity) : 0,
            accepted_quantity: item.accepted_quantity != null ? Number(item.accepted_quantity) : 0,
            rejected_quantity: item.rejected_quantity != null ? Number(item.rejected_quantity) : 0,
            damage_reason: item.damage_reason || '',
            unit_cost: item.unit_cost != null ? String(item.unit_cost) : '',
            batch_number: item.batch_number || '',
            expiry_date: item.expiry_date ? String(item.expiry_date).split('T')[0] : '',
            remarks: item.remarks || ''
        })));
    };

    const handleCloseEditGrnModal = () => {
        if (editGrnSubmitting) return;
        setIsEditGrnModalOpen(false);
        setEditingGrn(null);
        setEditGrnError(null);
        setEditGrnItems([]);
    };

    const handleEditGrnItemChange = (index, field, value) => {
        setEditGrnItems(prev => prev.map((it, idx) => idx === index ? { ...it, [field]: value } : it));
    };

    /**
     * Submit GRN Update
     * Strictly calls PUT /api/v1/grn/{grn_id} via updateGRN(grnId, payload)
     */
    const handleSubmitEditGrn = async (e) => {
        if (e && typeof e.preventDefault === 'function') e.preventDefault();
        if (!editingGrn || editGrnSubmitting) return;

        const grnId = Number(editingGrn.id ?? editingGrn.grn_id);
        if (!Number.isSafeInteger(grnId) || grnId <= 0) {
            setEditGrnError("Invalid GRN ID.");
            return;
        }

        if (isGrnReceived(editingGrn.status ?? editingGrn.grn_status)) {
            const msg = "Cannot update a GRN that has already been received";
            setEditGrnError(msg);
            notificationService.error(msg);
            return;
        }

        const todayStr = new Date().toISOString().split('T')[0];

        // Validate warehouse_id & store_id if entered
        if (editGrnForm.warehouse_id !== '' && (!Number.isSafeInteger(Number(editGrnForm.warehouse_id)) || Number(editGrnForm.warehouse_id) <= 0)) {
            setEditGrnError("Warehouse ID must be a positive integer.");
            return;
        }
        if (editGrnForm.store_id !== '' && (!Number.isSafeInteger(Number(editGrnForm.store_id)) || Number(editGrnForm.store_id) <= 0)) {
            setEditGrnError("Store ID must be a positive integer.");
            return;
        }

        // Validate items against GRNItemUpdate schema
        for (const it of editGrnItems) {
            const pLabel = it.product_name || `Item #${it.grn_item_id}`;
            if (!Number.isSafeInteger(Number(it.grn_item_id)) || Number(it.grn_item_id) <= 0) {
                setEditGrnError(`Line item "${pLabel}" has an invalid grn_item_id.`);
                return;
            }
            const rec = Number(it.received_quantity);
            const acc = Number(it.accepted_quantity);
            const rej = Number(it.rejected_quantity);
            if (!Number.isInteger(rec) || rec < 0) {
                setEditGrnError(`Received quantity for "${pLabel}" must be a non-negative integer.`);
                return;
            }
            if (!Number.isInteger(acc) || acc < 0) {
                setEditGrnError(`Accepted quantity for "${pLabel}" must be a non-negative integer.`);
                return;
            }
            if (!Number.isInteger(rej) || rej < 0) {
                setEditGrnError(`Rejected quantity for "${pLabel}" must be a non-negative integer.`);
                return;
            }
            if (acc + rej > rec) {
                setEditGrnError(`For "${pLabel}", accepted (${acc}) + rejected (${rej}) cannot exceed received (${rec}).`);
                return;
            }
            if (it.unit_cost !== '' && (isNaN(Number(it.unit_cost)) || Number(it.unit_cost) < 0)) {
                setEditGrnError(`Unit cost for "${pLabel}" must be a non-negative number.`);
                return;
            }
            if (it.expiry_date && String(it.expiry_date).trim() !== '' && String(it.expiry_date).trim() < todayStr) {
                setEditGrnError(`Expiry date for "${pLabel}" cannot be in the past.`);
                return;
            }
        }

        const payload = {
            invoice_number: editGrnForm.invoice_number.trim() ? editGrnForm.invoice_number.trim().slice(0, 100) : null,
            invoice_date: editGrnForm.invoice_date.trim() ? editGrnForm.invoice_date.trim() : null,
            vehicle_number: editGrnForm.vehicle_number.trim() ? editGrnForm.vehicle_number.trim().slice(0, 50) : null,
            transporter_name: editGrnForm.transporter_name.trim() ? editGrnForm.transporter_name.trim().slice(0, 100) : null,
            warehouse_id: editGrnForm.warehouse_id !== '' ? Number(editGrnForm.warehouse_id) : null,
            store_id: editGrnForm.store_id !== '' ? Number(editGrnForm.store_id) : null,
            remarks: editGrnForm.remarks.trim() ? editGrnForm.remarks.trim().slice(0, 1000) : null,
            items: editGrnItems.length > 0 ? editGrnItems.map(it => ({
                grn_item_id: Number(it.grn_item_id),
                received_quantity: Number(it.received_quantity),
                accepted_quantity: Number(it.accepted_quantity),
                rejected_quantity: Number(it.rejected_quantity),
                damage_reason: it.damage_reason.trim() ? it.damage_reason.trim().slice(0, 255) : null,
                unit_cost: it.unit_cost !== '' ? Number(it.unit_cost) : null,
                batch_number: it.batch_number.trim() ? it.batch_number.trim().slice(0, 100) : null,
                expiry_date: it.expiry_date.trim() ? it.expiry_date.trim() : null,
                remarks: it.remarks.trim() ? it.remarks.trim().slice(0, 500) : null
            })) : null
        };

        setEditGrnSubmitting(true);
        setEditGrnError(null);

        try {
            const updatedGrn = await updateGRN(grnId, payload);
            const resolvedGrn = updatedGrn?.data && typeof updatedGrn.data === 'object' && !Array.isArray(updatedGrn.data) ? updatedGrn.data : updatedGrn;
            const grnNum = resolvedGrn?.grn_number || editingGrn.grn_number || `GRN-${grnId}`;
            const successMsg = `GRN ${grnNum} updated successfully.`;
            setEditGrnSuccess(successMsg);
            notificationService.success(successMsg);

            setIsEditGrnModalOpen(false);
            setEditingGrn(null);
            setEditGrnItems([]);

            if (selectedGrn && String(selectedGrn.id ?? selectedGrn.grn_id) === String(grnId)) {
                setSelectedGrn(prev => ({ ...prev, ...(resolvedGrn && typeof resolvedGrn === 'object' ? resolvedGrn : {}) }));
            }

            await Promise.allSettled([
                fetchGrnData(),
                fetchGrnStats()
            ]);

            setTimeout(() => {
                setEditGrnSuccess(prev => prev === successMsg ? null : prev);
            }, 5000);
        } catch (err) {
            console.error('Update GRN error:', err);
            let errMsg = "Failed to update GRN.";
            if (err?.response?.status === 409) {
                const backendMsg = err?.response?.data?.message || err?.response?.data?.detail?.message || err?.response?.data?.detail;
                errMsg = (typeof backendMsg === 'string' && backendMsg.trim())
                    ? backendMsg
                    : "Cannot update a GRN that has already been received";
            } else if (err?.response?.status === 422) {
                const detail = err?.response?.data?.detail;
                if (Array.isArray(detail)) {
                    errMsg = `Validation Error: ${detail.map(d => `${d.loc ? d.loc.slice(-2).join(' -> ') : 'field'}: ${d.msg}`).join(', ')}`;
                } else if (typeof detail === 'object' && detail?.message) {
                    errMsg = detail.message;
                } else if (typeof detail === 'string' && detail.trim()) {
                    errMsg = detail;
                } else {
                    errMsg = "Validation error from server.";
                }
            } else if (err?.response?.status === 401) {
                errMsg = "Session expired or unauthorized. Please re-login.";
            } else if (err?.response?.status === 403) {
                errMsg = "You do not have permission to update this GRN.";
            } else if (err?.response?.status === 404) {
                errMsg = "GRN record not found.";
            } else if (err?.response?.status === 500) {
                errMsg = "Internal server error while updating GRN. Please try again.";
            } else if (err?.response?.data?.message) {
                errMsg = err.response.data.message;
            } else if (err?.response?.data?.detail?.message) {
                errMsg = err.response.data.detail.message;
            } else if (err?.message) {
                errMsg = err.message;
            }
            setEditGrnError(errMsg);
            notificationService.error(errMsg);
        } finally {
            setEditGrnSubmitting(false);
        }
    };

    /**
     * Receive Goods Receipt Note (GRN) into inventory:
     * Strictly calls POST /api/v1/grn/{grn_id}/receive via grnService.receive(grnId)
     */
    const handleReceiveGrn = async (record) => {
        console.log('[GRN Receive Button] handleReceiveGrn initiated with record:', record);
        if (!record) {
            console.warn('[GRN Receive Button] No record passed to handleReceiveGrn');
            return;
        }

        const rawId = record.id ?? record.grn_id;
        const grnId = Number(rawId);
        console.log('[GRN Receive Button] Extracted grnId:', grnId, 'status:', record.status, 'isGrnReceived:', isGrnReceived(record.status), 'isGrnReceiveEligible:', isGrnReceiveEligible(record.status));

        if (!Number.isSafeInteger(grnId) || grnId <= 0) {
            console.error('[GRN Receive Button] Invalid GRN ID:', rawId);
            setReceiveGrnError("Invalid GRN ID.");
            return;
        }

        // If grn.status is not eligible (received or rejected), do not call the API
        if (!isGrnReceiveEligible(record.status)) {
            console.warn('[GRN Receive Button] Record is not eligible for receive:', record);
            if (isGrnReceived(record.status)) {
                const msg = "This GRN has already been received and inventory has been updated.";
                setReceiveGrnError(msg);
                notificationService.info(msg);
            } else {
                const msg = "Cannot receive a rejected GRN into inventory.";
                setReceiveGrnError(msg);
                notificationService.error(msg);
            }
            return;
        }

        // Prevent duplicate API requests while receiving
        if (receivingGrnId) {
            console.warn('[GRN Receive Button] Receive API request already in progress for ID:', receivingGrnId);
            return;
        }

        setReceiveGrnError(null);
        setReceiveGrnSuccess(null);
        setReceiveGrnModalRecord(record);
    };

    const executeReceiveGrn = async (record) => {
        if (!record) return;
        const rawId = record.id ?? record.grn_id;
        const grnId = Number(rawId);
        if (!Number.isSafeInteger(grnId) || grnId <= 0) {
            setReceiveGrnError("Invalid GRN ID.");
            return;
        }
        if (receivingGrnId) {
            return;
        }
        const grnLabel = record.grn_number || `GRN-${grnId}`;

        setReceivingGrnId(grnId);
        setReceiveGrnError(null);
        setReceiveGrnSuccess(null);
        setReceiveGrnModalRecord(null);

        // Pre-receive validation: validate expiry dates for all items
        const todayStr = new Date().toISOString().split('T')[0];
        let itemsToCheck = Array.isArray(record.items) ? record.items : null;

        if (!itemsToCheck && selectedGrn && String(selectedGrn.id ?? selectedGrn.grn_id) === String(grnId) && Array.isArray(selectedGrn.items)) {
            itemsToCheck = selectedGrn.items;
        }

        if (!itemsToCheck) {
            try {
                const freshRes = await getGRNById(grnId);
                const freshData = freshRes?.data && typeof freshRes.data === 'object' && !Array.isArray(freshRes.data)
                    ? freshRes.data
                    : freshRes;
                if (freshData && Array.isArray(freshData.items)) {
                    itemsToCheck = freshData.items;
                }
            } catch (fetchErr) {
                console.warn('[GRN Receive Button] Could not pre-fetch GRN detail for expiry validation:', fetchErr);
            }
        }

        if (Array.isArray(itemsToCheck)) {
            for (const it of itemsToCheck) {
                const expDateStr = it.expiry_date ? String(it.expiry_date).split('T')[0] : null;
                if (expDateStr && expDateStr < todayStr) {
                    const prodName = it.product_name || (it.product_id != null ? `Product #${it.product_id}` : 'Item');
                    const expMsg = `Cannot receive GRN: Product "${prodName}" has an expired date (${expDateStr}). Expiry date cannot be in the past.`;
                    console.warn('[GRN Receive Button] Pre-receive expiry validation failed:', expMsg);
                    setReceiveGrnError(expMsg);
                    setReceivingGrnId(null);
                    return;
                }
            }
        }

        try {
            console.log('[GRN Receive Button] Dispatching grnService.receive for grnId:', grnId);
            const responseData = await grnService.receive(grnId);
            console.log('[GRN Receive Button] API call succeeded. Backend response:', responseData);

            const resolvedGrn = responseData?.data && typeof responseData.data === 'object' && !Array.isArray(responseData.data)
                ? responseData.data
                : responseData;

            // Display "GRN received successfully."
            const successMsg = "GRN received successfully.";
            setReceiveGrnSuccess(successMsg);
            notificationService.success(successMsg);

            // Optimistically update the GRN status to received in main list
            setGrns(prev => prev.map(item => {
                if (String(item.id ?? item.grn_id) === String(grnId)) {
                    return {
                        ...item,
                        ...(resolvedGrn && typeof resolvedGrn === 'object' ? resolvedGrn : {}),
                        status: 'received',
                    };
                }
                return item;
            }));

            // Optimistically update recent GRNs
            setStats(prev => {
                if (!prev || !Array.isArray(prev.recent_grns)) return prev;
                return {
                    ...prev,
                    recent_grns: prev.recent_grns.map(item => {
                        if (String(item.id ?? item.grn_id) === String(grnId)) {
                            return {
                                ...item,
                                ...(resolvedGrn && typeof resolvedGrn === 'object' ? resolvedGrn : {}),
                                status: 'received',
                            };
                        }
                        return item;
                    })
                };
            });

            // Update selectedGrn if open
            if (selectedGrn && String(selectedGrn.id ?? selectedGrn.grn_id) === String(grnId)) {
                setSelectedGrn(prev => ({
                    ...prev,
                    ...(resolvedGrn && typeof resolvedGrn === 'object' ? resolvedGrn : {}),
                    status: 'received',
                }));
                try {
                    const fresh = await getGRNById(grnId);
                    const freshData = fresh?.data && typeof fresh.data === 'object' && !Array.isArray(fresh.data)
                        ? fresh.data
                        : fresh;
                    if (freshData) {
                        setSelectedGrn(prev => ({
                            ...prev,
                            ...freshData,
                            status: 'received',
                        }));
                    }
                } catch (freshErr) {
                    console.warn('Could not refresh full GRN details after receive:', freshErr);
                }
                // Refresh history timeline to show the latest backend events
                fetchGrnHistory(grnId);
            }

            // Refresh main GRN table and Recent GRNs table
            await Promise.allSettled([
                fetchGrnData(),
                fetchGrnStats(),
            ]);

            // Auto-clear success message after 5 seconds
            setTimeout(() => {
                setReceiveGrnSuccess(prev => prev === successMsg ? null : prev);
            }, 5000);
        } catch (err) {
            console.error('[GRN Receive Button] Backend error received:', err, 'status:', err?.response?.status, 'data:', err?.response?.data);
            setReceiveGrnSuccess(null);

            // 409 Conflict: GRN already received or another business conflict
            if (err?.response?.status === 409) {
                const backendMsg =
                    err?.response?.data?.message ||
                    err?.response?.data?.detail?.message ||
                    (typeof err?.response?.data?.detail === 'string' ? err?.response?.data?.detail : null) ||
                    "GRN has already been received and inventory updated";
                setReceiveGrnError(backendMsg);
                notificationService.error(backendMsg);

                // Refresh GRN listing, stats, and detail to reflect current backend status
                await Promise.allSettled([
                    fetchGrnData(),
                    fetchGrnStats(),
                    (selectedGrn && String(selectedGrn.id ?? selectedGrn.grn_id) === String(grnId))
                        ? getGRNById(grnId).then(res => {
                            const resData = res?.data && typeof res.data === 'object' && !Array.isArray(res.data) ? res.data : res;
                            setSelectedGrn(prev => prev ? { ...prev, ...resData, status: 'received' } : resData);
                          }).catch(() => {})
                        : Promise.resolve()
                ]);
            } else if (err?.response?.status === 422) {
                // 422: Show validation errors returned by the backend clearly
                const resData = err?.response?.data;
                const backendMsg =
                    (typeof resData?.message === 'string' && resData.message.trim()) ||
                    (typeof resData?.detail?.message === 'string' && resData.detail.message.trim()) ||
                    (typeof resData?.detail === 'string' && resData.detail.trim()) ||
                    (Array.isArray(resData?.detail)
                        ? `Validation Error: ${resData.detail.map(d => `${d.loc ? d.loc.slice(-1)[0] : 'field'}: ${d.msg}`).join(', ')}`
                        : null) ||
                    (typeof resData?.error === 'string' && resData.error.trim()) ||
                    "Validation error: Expiry date cannot be in the past or invalid item data.";
                setReceiveGrnError(backendMsg);
                notificationService.error(backendMsg);
            } else {
                let errMsg = "Network error or failed to receive GRN.";
                if (err?.response?.status === 401) {
                    errMsg = "Session expired or unauthorized. Please re-login.";
                } else if (err?.response?.status === 403) {
                    errMsg = "You do not have permission to receive this GRN into inventory.";
                } else if (err?.response?.status === 404) {
                    errMsg = "GRN record not found.";
                } else if (err?.response?.status === 500) {
                    errMsg = "Internal server error while receiving GRN. Please try again later.";
                } else if (err?.response?.data?.message) {
                    errMsg = err.response.data.message;
                } else if (err?.response?.data?.detail?.message) {
                    errMsg = err.response.data.detail.message;
                } else if (err?.message) {
                    errMsg = err.message;
                }
                setReceiveGrnError(errMsg);
                notificationService.error(errMsg);
            }
        } finally {
            setReceivingGrnId(null);
        }
    };

    const handleRequestReceiveGrn = handleReceiveGrn;

    const handleRequestDeleteGrn = (record) => {
        if (!record) return;
        setDeleteGrnError(null);
        setGrnToDelete(record);
    };

    const handleCancelDeleteGrn = () => {
        if (deletingGrnId) return;
        setGrnToDelete(null);
        setDeleteGrnError(null);
    };

    const handleConfirmDeleteGrn = async () => {
        if (!grnToDelete) return;

        const rawId = grnToDelete.id ?? grnToDelete.grn_id;
        const id = Number(rawId);
        if (!Number.isSafeInteger(id) || id <= 0) {
            setDeleteGrnError("Invalid GRN ID. Cannot delete this record.");
            return;
        }

        if (deletingGrnId) return; // Prevent duplicate requests

        setDeletingGrnId(id);
        setDeleteGrnError(null);

        try {
            const response = await deleteGRN(id);
            const successMsg = response?.message || `GRN #${grnToDelete.grn_number || id} deleted successfully.`;
            setDeleteGrnSuccess(successMsg);
            notificationService.success(successMsg);
            setGrns((prev) => prev.filter((g) => String(g.id ?? g.grn_id) !== String(id)));
            setGrnToDelete(null);

            // If the deleted record was open in detail modal, close it
            if (selectedGrn && String(selectedGrn.id) === String(id)) {
                setSelectedGrn(null);
            }

            // Refresh GRN listing and statistics, preserving current search & filters
            await Promise.allSettled([
                fetchGrnData(),
                fetchGrnStats(),
            ]);

            // Auto-clear success message after 5 seconds
            setTimeout(() => {
                setDeleteGrnSuccess(prev => prev === successMsg ? null : prev);
            }, 5000);
        } catch (err) {
            console.error('Delete GRN error:', err);

            // 409 Conflict: backend returns "Cannot delete a GRN that has already been received into inventory"
            if (err?.response?.status === 409) {
                const backendMsg = err?.response?.data?.message || err?.response?.data?.detail?.message || err?.response?.data?.detail;
                const conflictMsg = (typeof backendMsg === 'string' && backendMsg.trim())
                    ? backendMsg
                    : "Cannot delete a GRN that has already been received into inventory";
                setDeleteGrnError(conflictMsg);
                notificationService.error(conflictMsg);
            } else {
                let errMsg = "Network error or failed to delete GRN record.";
                if (err?.response?.status === 400) {
                    const backendMsg = err?.response?.data?.message || err?.response?.data?.detail?.message || err?.response?.data?.detail;
                    errMsg = typeof backendMsg === 'string' ? backendMsg : 'Bad Request: unable to delete GRN.';
                } else if (err?.response?.status === 401) {
                    errMsg = "Session expired or unauthorized. Please re-login.";
                } else if (err?.response?.status === 403) {
                    const backendMsg = err?.response?.data?.message || err?.response?.data?.detail?.message || err?.response?.data?.detail;
                    errMsg = typeof backendMsg === 'string' ? backendMsg : "You do not have permission to delete this GRN.";
                } else if (err?.response?.status === 404) {
                    errMsg = "GRN record not found.";
                } else if (err?.response?.status === 422) {
                    const detail = err?.response?.data?.detail;
                    if (Array.isArray(detail)) {
                        errMsg = `Validation error: ${detail.map(d => `${d.loc ? d.loc.slice(-1)[0] : 'field'}: ${d.msg}`).join(', ')}`;
                    } else if (typeof detail === 'object' && detail?.message) {
                        errMsg = detail.message;
                    } else {
                        errMsg = typeof detail === 'string' ? detail : "Validation error from server.";
                    }
                } else if (err?.response?.status === 500) {
                    errMsg = "Internal server error while deleting GRN. Please try again later.";
                } else if (err?.response?.data?.message) {
                    errMsg = err.response.data.message;
                } else if (err?.response?.data?.detail?.message) {
                    errMsg = err.response.data.detail.message;
                } else if (err?.message) {
                    errMsg = err.message;
                }
                setDeleteGrnError(errMsg);
                notificationService.error(errMsg);
            }
        } finally {
            setDeletingGrnId(null);
        }
    };

    /**
     * Reject Goods Receipt Note (GRN):
     * Strictly calls POST /api/v1/grn/{grn_id}/reject?reason=... via grnService.reject(id, reason)
     */
    const handleRequestRejectGrn = (record) => {
        if (!record) return;
        setRejectGrnError(null);
        setRejectReason('');
        setGrnToReject(record);
    };

    const handleCancelRejectGrn = () => {
        if (rejectingGrnId) return;
        setGrnToReject(null);
        setRejectReason('');
        setRejectGrnError(null);
    };

    const handleConfirmRejectGrn = async () => {
        if (!grnToReject) return;

        const rawId = grnToReject.id ?? grnToReject.grn_id;
        const id = Number(rawId);
        if (!Number.isSafeInteger(id) || id <= 0) {
            setRejectGrnError("Invalid GRN ID. Cannot reject this record.");
            return;
        }

        const trimmedReason = String(rejectReason || '').trim();
        if (!trimmedReason || trimmedReason.length < 3) {
            setRejectGrnError("Rejection reason is required (minimum 3 characters).");
            return;
        }

        if (rejectingGrnId) return; // Prevent duplicate requests

        setRejectingGrnId(id);
        setRejectGrnError(null);

        try {
            const response = await grnService.reject(id, trimmedReason);
            const successMsg = response?.message || "GRN rejected successfully.";
            setRejectGrnSuccess(successMsg);
            notificationService.success(successMsg);
            setGrnToReject(null);
            setRejectReason('');

            // Optimistically update status in main GRN list
            setGrns(prev => prev.map(item => {
                if (String(item.id ?? item.grn_id) === String(id)) {
                    return {
                        ...item,
                        status: 'rejected',
                        rejection_reason: trimmedReason
                    };
                }
                return item;
            }));

            // Optimistically update status in recent GRNs
            setStats(prev => {
                if (!prev || !Array.isArray(prev.recent_grns)) return prev;
                return {
                    ...prev,
                    recent_grns: prev.recent_grns.map(item => {
                        if (String(item.id ?? item.grn_id) === String(id)) {
                            return {
                                ...item,
                                status: 'rejected',
                                rejection_reason: trimmedReason
                            };
                        }
                        return item;
                    })
                };
            });

            // If the rejected record was open in detail modal, refresh it
            if (selectedGrn && String(selectedGrn.id ?? selectedGrn.grn_id) === String(id)) {
                setSelectedGrn(prev => ({
                    ...prev,
                    status: 'rejected',
                    rejection_reason: trimmedReason
                }));
                try {
                    const fresh = await getGRNById(id);
                    const freshData = fresh?.data && typeof fresh.data === 'object' && !Array.isArray(fresh.data)
                        ? fresh.data
                        : fresh;
                    if (freshData) {
                        setSelectedGrn(prev => ({
                            ...prev,
                            ...freshData,
                            status: 'rejected',
                            rejection_reason: freshData.rejection_reason || trimmedReason
                        }));
                    }
                } catch (freshErr) {
                    console.warn('Could not refresh full GRN details after reject:', freshErr);
                }
                // Refresh history timeline to show the latest backend events
                fetchGrnHistory(id);
            }

            // Refresh GRN listing and statistics, preserving current search & filters
            await Promise.allSettled([
                fetchGrnData(),
                fetchGrnStats(),
            ]);

            // Auto-clear success message after 5 seconds
            setTimeout(() => {
                setRejectGrnSuccess(prev => prev === successMsg ? null : prev);
            }, 5000);
        } catch (err) {
            console.error('Reject GRN error:', err);

            // 409 Conflict: backend returns "Cannot reject a GRN that has already been received into inventory"
            if (err?.response?.status === 409) {
                const backendMsg = err?.response?.data?.message || err?.response?.data?.detail?.message || err?.response?.data?.detail;
                const conflictMsg = (typeof backendMsg === 'string' && backendMsg.trim())
                    ? backendMsg
                    : "Cannot reject a GRN that has already been received into inventory";
                setRejectGrnError(conflictMsg);
                notificationService.error(conflictMsg);

                // Refresh GRN listing to synchronize status
                await Promise.allSettled([
                    fetchGrnData(),
                    fetchGrnStats(),
                    (selectedGrn && String(selectedGrn.id ?? selectedGrn.grn_id) === String(id))
                        ? getGRNById(id).then(res => {
                            const resData = res?.data && typeof res.data === 'object' && !Array.isArray(res.data) ? res.data : res;
                            setSelectedGrn(prev => prev ? { ...prev, ...resData } : resData);
                          }).catch(() => {})
                        : Promise.resolve()
                ]);
            } else if (err?.response?.status === 422) {
                const resData = err?.response?.data;
                const detail = resData?.detail;
                let validationMsg = '';
                if (typeof resData?.message === 'string' && resData.message.trim()) {
                    validationMsg = resData.message.trim();
                } else if (Array.isArray(detail)) {
                    validationMsg = `Validation Error: ${detail.map(d => `${d.loc ? d.loc.slice(-1)[0] : 'field'}: ${d.msg}`).join(', ')}`;
                } else if (typeof detail === 'object' && detail?.message) {
                    validationMsg = detail.message;
                } else if (typeof detail === 'string' && detail.trim()) {
                    validationMsg = detail.trim();
                } else if (typeof resData?.error === 'string' && resData.error.trim()) {
                    validationMsg = resData.error.trim();
                } else {
                    validationMsg = "Validation error: Rejection reason is missing or invalid.";
                }
                setRejectGrnError(validationMsg);
                notificationService.error(validationMsg);
            } else {
                let errMsg = "Network error or failed to reject GRN record.";
                if (err?.response?.status === 400) {
                    const backendMsg = err?.response?.data?.message || err?.response?.data?.detail?.message || err?.response?.data?.detail;
                    errMsg = typeof backendMsg === 'string' ? backendMsg : 'Bad Request: unable to reject GRN.';
                } else if (err?.response?.status === 401) {
                    errMsg = "Session expired or unauthorized. Please re-login.";
                } else if (err?.response?.status === 403) {
                    const backendMsg = err?.response?.data?.message || err?.response?.data?.detail?.message || err?.response?.data?.detail;
                    errMsg = typeof backendMsg === 'string' ? backendMsg : "You do not have permission to reject this GRN.";
                } else if (err?.response?.status === 404) {
                    errMsg = "GRN record not found.";
                } else if (err?.response?.status === 500) {
                    errMsg = "Internal server error while rejecting GRN. Please try again later.";
                } else if (err?.response?.data?.message) {
                    errMsg = err.response.data.message;
                } else if (err?.response?.data?.detail?.message) {
                    errMsg = err.response.data.detail.message;
                } else if (err?.message) {
                    errMsg = err.message;
                }
                setRejectGrnError(errMsg);
                notificationService.error(errMsg);
            }
        } finally {
            setRejectingGrnId(null);
        }
    };

    const isPoCompletedOrReceived = (po) => {
        if (!po) return false;
        const status = String(po.status || po.backendStatus || '').toLowerCase();
        return status === 'received' || status === 'completed' || status === 'closed' || po.is_fully_received === true;
    };

    /**
     * Fetch GRN records strictly using GET /api/v1/grn
     * Sends ONLY query parameters with actual selected values
     */
    const fetchGrnData = useCallback(async (overrides = {}) => {
        setLoading(true);
        setError(null);
        try {
            const currentPo = overrides.purchase_order_id !== undefined ? overrides.purchase_order_id : filterPoId;
            const currentWh = overrides.warehouse_id !== undefined ? overrides.warehouse_id : filterWarehouseId;
            const currentStore = overrides.store_id !== undefined ? overrides.store_id : filterStoreId;
            const currentSup = overrides.supplier_id !== undefined ? overrides.supplier_id : filterSupplierId;
            const currentStatus = overrides.status !== undefined ? overrides.status : filterStatus;
            const currentSearch = overrides.search !== undefined ? overrides.search : search;

            const queryParams = {
                page: overrides.page !== undefined ? overrides.page : 1,
                page_size: overrides.page_size !== undefined ? overrides.page_size : 100,
            };
            if (currentPo && currentPo !== 'all') {
                queryParams.purchase_order_id = Number(currentPo) || currentPo;
            }
            if (currentWh && currentWh !== 'all') {
                queryParams.warehouse_id = Number(currentWh) || currentWh;
            }
            if (currentStore && currentStore !== 'all') {
                queryParams.store_id = Number(currentStore) || currentStore;
            }
            if (currentSup && currentSup !== 'all') {
                queryParams.supplier_id = Number(currentSup) || currentSup;
            }
            if (currentStatus && currentStatus !== 'all') {
                queryParams.status = String(currentStatus).trim();
            }
            if (currentSearch && String(currentSearch).trim()) {
                queryParams.search = String(currentSearch).trim();
            }

            const res = await getGRNList(queryParams);
            console.log("GET /api/v1/grn Raw Response:", res);
            const list = Array.isArray(res)
                ? res
                : (Array.isArray(res?.data) ? res.data : (Array.isArray(res?.items) ? res.items : (Array.isArray(res?.data?.items) ? res.data.items : [])));
            console.log("Parsed GRN list from GET /api/v1/grn:", list.map(g => ({
                id: g.id ?? g.grn_id,
                grn_number: g.grn_number,
                status: g.status ?? g.grn_status,
                eligible: isGrnReceiveEligible(g.status ?? g.grn_status)
            })));
            setGrns(list);
        } catch (err) {
            console.error('Failed to load GRNs from GET /api/v1/grn:', err);
            const msg = err?.response?.data?.detail || err?.response?.data?.message || err?.message || 'Failed to load GRN records from backend';
            setError(typeof msg === 'string' ? msg : JSON.stringify(msg));
            setGrns([]);
        } finally {
            setLoading(false);
        }
    }, [filterPoId, filterWarehouseId, filterStoreId, filterSupplierId, filterStatus, search]);

    /**
     * Fetch GRN dashboard statistics and recent GRN data
     * STRICT ENDPOINT: GET /api/v1/grn/stats
     */
    const fetchGrnStats = useCallback(async () => {
        const requestId = ++statsRequestIdRef.current;
        setStatsLoading(true);
        setStatsError(null);
        try {
            const data = await getGRNStats(1);
            console.log("GET /api/v1/grn/stats?store_id=1 Raw Response:", data);
            const resolvedStats =
                data?.data && typeof data.data === 'object' && !Array.isArray(data.data) && data.total_grns === undefined
                    ? data.data
                    : data;
            if (requestId === statsRequestIdRef.current) {
                setStats(resolvedStats && typeof resolvedStats === 'object' ? resolvedStats : {});
            }
        } catch (err) {
            console.error('Failed to load GRN stats from GET /api/v1/grn/stats:', err);
            if (requestId === statsRequestIdRef.current) {
                const msg = err?.response?.data?.detail || err?.response?.data?.message || err?.message || 'Failed to load GRN statistics';
                setStatsError(typeof msg === 'string' ? msg : JSON.stringify(msg));
            }
        } finally {
            if (requestId === statsRequestIdRef.current) {
                setStatsLoading(false);
            }
        }
    }, []);

    const fetchMetadata = useCallback(async () => {
        try {
            const [poRes, whRes, storeRes, supRes] = await Promise.allSettled([
                getPurchaseOrders(1, 100),
                getWarehouses(),
                listStores(),
                listSuppliers()
            ]);

            if (poRes.status === 'fulfilled') {
                const poData = poRes.value;
                const poList = Array.isArray(poData)
                    ? poData
                    : (Array.isArray(poData?.data) ? poData.data : (Array.isArray(poData?.items) ? poData.items : []));
                setPurchaseOrders(poList);
            }

            if (whRes.status === 'fulfilled') {
                const whData = whRes.value;
                const whList = Array.isArray(whData)
                    ? whData
                    : (Array.isArray(whData?.data) ? whData.data : (Array.isArray(whData?.items) ? whData.items : []));
                setWarehouses(whList);
            }

            if (storeRes.status === 'fulfilled') {
                const storeData = storeRes.value;
                const stList = Array.isArray(storeData)
                    ? storeData
                    : (Array.isArray(storeData?.data?.data) ? storeData.data.data : (Array.isArray(storeData?.data) ? storeData.data : []));
                setStores(stList);
            }

            if (supRes.status === 'fulfilled') {
                const supData = supRes.value;
                const supList = Array.isArray(supData)
                    ? supData
                    : (Array.isArray(supData?.data) ? supData.data : (Array.isArray(supData?.items) ? supData.items : []));
                setSuppliers(supList);
            }
        } catch (err) {
            console.warn('Error fetching metadata for GRN:', err);
        }
    }, []);

    const hasFetchedInitialRef = useRef(false);

    useEffect(() => {
        if (hasFetchedInitialRef.current) return;
        hasFetchedInitialRef.current = true;
        fetchGrnData();
        fetchGrnStats();
        fetchMetadata();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleCloseCreateModal = () => {
        if (isSubmitting) return;
        setIsCreateModalOpen(false);
        setFormError(null);
        setFormSuccess(null);
        setSelectedPoId('');
        setInvoiceNumber('');
        setInvoiceDate(new Date().toISOString().split('T')[0]);
        setVehicleNumber('');
        setTransporterName('');
        setRemarks('');
        setItems([]);
        setIsPoFullyReceived(false);
        setPoWarning(null);
    };

    const handleOpenCreateModal = () => {
        setFormError(null);
        setFormSuccess(null);
        setSelectedPoId('');
        setSelectedWarehouseId(warehouses[0]?.id ? String(warehouses[0].id) : '');
        const activeId = getSelectedStoreId() || globalStoreId;
        setSelectedStoreId(activeId ? String(activeId) : (effectiveStores[0]?.id ? String(effectiveStores[0].id) : ''));
        setInvoiceNumber('');
        setInvoiceDate(new Date().toISOString().split('T')[0]);
        setVehicleNumber('');
        setTransporterName('');
        setRemarks('');
        setItems([]);
        setIsPoFullyReceived(false);
        setPoWarning(null);
        setIsCreateModalOpen(true);
        fetchMetadata();
    };

    const handleSelectPo = async (poId) => {
        setSelectedPoId(poId);
        setFormError(null);
        setFormSuccess(null);
        setPoWarning(null);
        setIsPoFullyReceived(false);

        if (!poId) {
            setItems([]);
            setInvoiceNumber('');
            return;
        }

        const po = purchaseOrders.find(p => String(p.id) === String(poId));
        if (!po) return;

        // Auto-fill warehouse and store if available on the PO
        if (po.warehouse_id) setSelectedWarehouseId(String(po.warehouse_id));
        if (po.store_id) setSelectedStoreId(String(po.store_id));

        // When switching PO, do not silently reuse an old invoice number or auto-fill a known duplicate:
        if (po.invoice_number) {
            const trimmedPoInv = String(po.invoice_number).trim().toLowerCase();
            const existingGrnList = [
                ...(Array.isArray(grns) ? grns : []),
                ...((stats && Array.isArray(stats.recent_grns)) ? stats.recent_grns : [])
            ];
            const isAlreadyUsed = existingGrnList.some(g => String(g.invoice_number || '').trim().toLowerCase() === trimmedPoInv);
            if (!isAlreadyUsed) {
                setInvoiceNumber(String(po.invoice_number));
            } else {
                setInvoiceNumber('');
            }
        } else {
            // New PO does not have an invoice number, reset field so prior PO's invoice isn't silently reused
            setInvoiceNumber('');
        }

        // Check 409 Conflict eligibility: Is PO already fully received?
        if (isPoCompletedOrReceived(po)) {
            setIsPoFullyReceived(true);
            const poLabel = po.po_number || `PO-${po.id}`;
            setPoWarning(`Purchase Order #${poLabel} has already been fully received. Cannot create another GRN.`);
        }

        // Load items from PO or fetch full PO details
        let poItems = po.items || po.purchase_items || po.purchase_order_items || [];
        if (!poItems.length) {
            setLoadingPoDetails(true);
            try {
                const fullRes = await getPurchaseOrder(po.id);
                const fullPo = fullRes?.data || fullRes;
                poItems = fullPo?.items || fullPo?.purchase_items || fullPo?.purchase_order_items || [];
            } catch (err) {
                console.warn('Could not fetch single PO items:', err);
            } finally {
                setLoadingPoDetails(false);
            }
        }

        const mappedItems = poItems.map(item => {
            const pid = Number(item.product_id ?? item.productId ?? item.id);
            const ordQty = Number(item.ordered_quantity ?? item.quantity ?? 0);
            const cost = Number(item.unit_cost ?? item.cost_price ?? item.price ?? item.unit_price ?? 0);
            const pName = item.product_name || item.name || item.product?.name || `Product #${pid}`;
            return {
                product_id: pid,
                product_name: pName,
                ordered_quantity: ordQty,
                received_quantity: ordQty,
                accepted_quantity: ordQty,
                rejected_quantity: 0,
                damage_reason: '',
                unit_cost: cost,
                batch_number: '',
                expiry_date: '',
                remarks: ''
            };
        });

        setItems(mappedItems);
    };

    const handleItemChange = (index, field, value) => {
        setItems(prev => {
            const updated = [...prev];
            const current = { ...updated[index] };

            if (field === 'received_quantity') {
                const num = Math.max(0, Number(value) || 0);
                current.received_quantity = num;
                // Auto-adjust accepted = received - rejected
                current.accepted_quantity = Math.max(0, num - (Number(current.rejected_quantity) || 0));
            } else if (field === 'accepted_quantity') {
                const num = Math.max(0, Number(value) || 0);
                current.accepted_quantity = num;
                // Auto-adjust rejected = received - accepted
                current.rejected_quantity = Math.max(0, (Number(current.received_quantity) || 0) - num);
            } else if (field === 'rejected_quantity') {
                const num = Math.max(0, Number(value) || 0);
                current.rejected_quantity = num;
                // Auto-adjust accepted = received - rejected
                current.accepted_quantity = Math.max(0, (Number(current.received_quantity) || 0) - num);
            } else if (field === 'unit_cost') {
                current.unit_cost = Math.max(0, Number(value) || 0);
            } else {
                current[field] = value;
            }

            updated[index] = current;
            return updated;
        });
    };

    const handleSubmitGrn = async (e) => {
        if (e && e.preventDefault) e.preventDefault();
        setFormError(null);
        setFormSuccess(null);

        if (isSubmitting) return;

        // 1. PO Validation
        if (!selectedPoId) {
            setFormError('Please select a Purchase Order.');
            return;
        }

        const po = purchaseOrders.find(p => String(p.id) === String(selectedPoId));
        if (isPoCompletedOrReceived(po) || isPoFullyReceived) {
            const poLabel = po?.po_number || `PO-${selectedPoId}`;
            setFormError(`Purchase Order #${poLabel} has already been fully received. Cannot create another GRN.`);
            return;
        }

        // 2. Warehouse and Store Validation
        if (!selectedWarehouseId) {
            setFormError('Receiving Warehouse is required.');
            return;
        }
        if (!selectedStoreId) {
            setFormError('Store is required.');
            return;
        }

        // 3. Invoice Validation
        const trimmedInvoice = invoiceNumber.trim();
        if (!trimmedInvoice) {
            setFormError('Invoice Number is required.');
            return;
        }
        if (!invoiceDate) {
            setFormError('Invoice Date is required.');
            return;
        }

        // Duplicate Invoice Validation: Compare entered invoice number against existing GRN records (case-insensitive)
        const existingGrnList = [
            ...(Array.isArray(grns) ? grns : []),
            ...((stats && Array.isArray(stats.recent_grns)) ? stats.recent_grns : [])
        ];
        const duplicateGrn = existingGrnList.find(g =>
            String(g.invoice_number || '').trim().toLowerCase() === trimmedInvoice.toLowerCase()
        );

        if (duplicateGrn) {
            const grnLabel = duplicateGrn.grn_number || (duplicateGrn.id ? `GRN-${duplicateGrn.id}` : null);
            const statusLabel = duplicateGrn.status ? ` with status '${duplicateGrn.status}'` : '';
            const msg = grnLabel
                ? `This invoice number is already used by an existing GRN (${grnLabel}${statusLabel}). Please enter a different invoice number.`
                : `This invoice number is already used by an existing GRN. Please enter a different invoice number.`;
            setFormError(msg);
            return;
        }

        // 4. Line Items Validation
        if (!items || items.length === 0) {
            setFormError('The selected Purchase Order has no product line items to inward.');
            return;
        }

        for (let i = 0; i < items.length; i++) {
            const it = items[i];
            const recv = Number(it.received_quantity);
            const acc = Number(it.accepted_quantity);
            const rej = Number(it.rejected_quantity || 0);

            if (recv < 0 || acc < 0 || rej < 0) {
                setFormError(`Quantities must be non-negative for ${it.product_name}.`);
                return;
            }

            if (acc + rej !== recv) {
                setFormError(`For ${it.product_name}: Accepted Quantity (${acc}) + Rejected Quantity (${rej}) must equal Received Quantity (${recv}).`);
                return;
            }

            if (rej > 0 && !String(it.damage_reason || '').trim()) {
                setFormError(`Please provide a damage/rejection reason for ${it.product_name} because rejected quantity is ${rej}.`);
                return;
            }

            // Expiry date validation: if provided, cannot be in the past
            if (it.expiry_date && String(it.expiry_date).trim()) {
                const expVal = String(it.expiry_date).trim().split('T')[0];
                const todayStr = new Date().toISOString().split('T')[0];
                if (expVal < todayStr) {
                    setFormError(`Expiry date for "${it.product_name || `Item ${i + 1}`}" cannot be in the past (${expVal}). Please select today or a future date, or leave it blank if expiry is not tracked.`);
                    return;
                }
            }
        }

        const totalReceived = items.reduce((sum, it) => sum + Number(it.received_quantity || 0), 0);
        if (totalReceived <= 0) {
            setFormError('Total received quantity must be greater than 0.');
            return;
        }

        // Construct exact backend schema payload
        const payload = {
            purchase_order_id: Number(selectedPoId),
            warehouse_id: Number(selectedWarehouseId),
            store_id: Number(selectedStoreId),
            invoice_number: invoiceNumber.trim(),
            invoice_date: invoiceDate,
            vehicle_number: vehicleNumber.trim() || undefined,
            transporter_name: transporterName.trim() || undefined,
            remarks: remarks.trim() || undefined,
            items: items.map(it => {
                const itemData = {
                    product_id: Number(it.product_id),
                    ordered_quantity: Number(it.ordered_quantity),
                    received_quantity: Number(it.received_quantity),
                    accepted_quantity: Number(it.accepted_quantity),
                    rejected_quantity: Number(it.rejected_quantity || 0),
                    damage_reason: it.damage_reason ? it.damage_reason.trim() : '',
                    unit_cost: Number(it.unit_cost || 0)
                };
                if (it.batch_number && it.batch_number.trim()) {
                    itemData.batch_number = it.batch_number.trim();
                }
                if (it.expiry_date && it.expiry_date.trim()) {
                    itemData.expiry_date = it.expiry_date.trim();
                } else {
                    itemData.expiry_date = null;
                }
                if (it.remarks && it.remarks.trim()) {
                    itemData.remarks = it.remarks.trim();
                }
                return itemData;
            })
        };

        setIsSubmitting(true);

        try {
            const response = await createGRN(payload);
            const createdData = response?.data || response;
            const grnNum = createdData?.grn_number || createdData?.id || response?.grn_number || 'New Note';
            setFormSuccess(`GRN #${grnNum} created successfully!`);

            // Refresh GRN records, stats, and POs
            await fetchGrnData();
            await fetchGrnStats();
            await fetchMetadata();

            // Close modal after brief success presentation and reset form
            setTimeout(() => {
                handleCloseCreateModal();
            }, 1800);
        } catch (err) {
            console.error('Create GRN Error:', err);
            if (err?.response?.status === 409) {
                // Exact 409 Conflict handling without auto-retry
                const resData = err?.response?.data;
                const conflictMsg =
                    (typeof resData?.message === 'string' && resData.message.trim()) ||
                    (typeof resData?.detail?.message === 'string' && resData.detail.message.trim()) ||
                    (typeof resData?.detail === 'string' && resData.detail.trim()) ||
                    (typeof resData?.error === 'string' && resData.error.trim()) ||
                    'A conflict occurred: A GRN with this invoice number or purchase order already exists.';
                setFormError(conflictMsg);

                // Only mark PO as fully received if the conflict message explicitly indicates PO receipt conflict
                const lowerMsg = String(conflictMsg).toLowerCase();
                if (lowerMsg.includes('purchase order') && (lowerMsg.includes('received') || lowerMsg.includes('completed'))) {
                    setIsPoFullyReceived(true);
                }

                // Refresh GRN data in background to ensure local list is synchronized
                fetchGrnData();
            } else if (err?.response?.status === 422) {
                const detail = err?.response?.data?.detail;
                if (Array.isArray(detail)) {
                    const validationMessages = detail.map(d => `${d.loc ? d.loc.slice(-1)[0] : 'field'}: ${d.msg}`).join(', ');
                    setFormError(`Validation error: ${validationMessages}`);
                } else {
                    setFormError(typeof detail === 'string' ? detail : 'Invalid data format submitted to GRN API.');
                }
            } else {
                const message = err?.response?.data?.detail || err?.response?.data?.message || err?.message || 'Failed to create GRN.';
                setFormError(typeof message === 'string' ? message : JSON.stringify(message));
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    // Filter handlers
    const handleFilterChange = (key, value) => {
        if (key === 'purchase_order_id') setFilterPoId(value);
        else if (key === 'warehouse_id') setFilterWarehouseId(value);
        else if (key === 'store_id') setFilterStoreId(value);
        else if (key === 'supplier_id') setFilterSupplierId(value);
        else if (key === 'status') setFilterStatus(value);

        setCurrentPage(1);
        fetchGrnData({ [key]: value });
    };

    const handleSearchSubmit = (e) => {
        if (e && e.preventDefault) e.preventDefault();
        setCurrentPage(1);
        fetchGrnData({ search });
    };

    const handleRefreshAll = () => {
        fetchGrnData();
        fetchGrnStats();
    };

    const handleResetFilters = () => {
        setFilterPoId('');
        setFilterWarehouseId('');
        setFilterStoreId('');
        setFilterSupplierId('');
        setFilterStatus('');
        setSearch('');
        setCurrentPage(1);
        fetchGrnData({
            purchase_order_id: '',
            warehouse_id: '',
            store_id: '',
            supplier_id: '',
            status: '',
            search: ''
        });
        fetchGrnStats();
    };

    // Pagination calculations
    const totalPages = Math.max(1, Math.ceil(grns.length / pageSize));

    useEffect(() => {
        if (currentPage > totalPages && totalPages > 0) {
            setCurrentPage(totalPages);
        }
    }, [currentPage, totalPages]);

    const filteredGrns = useMemo(() => {
        if (!Array.isArray(grns)) return [];
        const q = (search || '').trim().toLowerCase();
        if (!q) return grns;
        return grns.filter((row) => {
            const fields = [
                row.grn_number,
                row.purchase_order_number,
                row.invoice_number,
                row.supplier_name,
                row.supplier?.name,
                row.warehouse_name,
                row.warehouse?.name,
                row.store_name,
                row.store?.name,
                row.supplier_phone,
                row.supplier?.phone,
                row.supplier?.contact_number,
                row.contact_number,
                row.phone,
                row.supplier_email,
                row.supplier?.email,
                row.email,
                row.status,
                row.grn_status,
            ];
            return fields.some((f) => f != null && String(f).toLowerCase().includes(q));
        });
    }, [grns, search]);

    const paginatedGrns = useMemo(() => {
        const startIndex = (currentPage - 1) * pageSize;
        return filteredGrns.slice(startIndex, startIndex + pageSize);
    }, [filteredGrns, currentPage, pageSize]);

    const getPageNumbers = () => {
        const total = totalPages;
        if (total <= 7) {
            return Array.from({ length: total }, (_, i) => i + 1);
        }
        if (currentPage <= 4) {
            return [1, 2, 3, 4, 5, '...', total];
        }
        if (currentPage >= total - 3) {
            return [1, '...', total - 4, total - 3, total - 2, total - 1, total];
        }
        return [1, '...', currentPage - 1, currentPage, currentPage + 1, '...', total];
    };

    const hasActiveFilters = Boolean(
        (filterPoId && filterPoId !== 'all') ||
        (filterWarehouseId && filterWarehouseId !== 'all') ||
        (filterStoreId && filterStoreId !== 'all') ||
        (filterSupplierId && filterSupplierId !== 'all') ||
        (filterStatus && filterStatus !== 'all') ||
        (search && search.trim())
    );

    // Available suppliers derived from suppliers API or extracted from POs
    const availableSuppliers = suppliers.length > 0 ? suppliers : (() => {
        const map = new Map();
        purchaseOrders.forEach(po => {
            const sid = po.supplier_id || po.supplier?.id;
            const sname = po.supplier_name || po.supplier?.name;
            if (sid && !map.has(sid)) {
                map.set(sid, { id: sid, name: sname || `Supplier #${sid}` });
            }
        });
        return Array.from(map.values());
    })();

    const renderStatusBadge = (statusStr) => {
        const s = String(statusStr || '').toLowerCase();
        let variant = 'success';
        let dot = '#10b981';
        let label = statusStr || 'Pending';

        if (s === 'received') {
            variant = 'success';
            dot = '#10b981';
            label = 'Received';
        } else if (s === 'rejected' || s.includes('damage') || s.includes('discrepancy')) {
            variant = 'danger';
            dot = '#ef4444';
            label = 'Rejected';
        } else if (s === 'pending' || s === 'draft') {
            variant = 'warning';
            dot = '#f59e0b';
            label = 'Pending';
        }

        return (
            <StatusBadge
                variant={variant}
                label={
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ width: 6, height: 6, borderRadius: '50%', background: dot }} />
                        <span>{label}</span>
                    </span>
                }
            />
        );
    };

    const GrnStatCard = ({ label, value, sub, icon, iconBg, iconColor }) => (
        <div className="grn-stat-card" style={{
            background: '#ffffff',
            borderRadius: 12,
            padding: '18px 20px',
            border: '1px solid #e2e8f0',
            boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04), 0 1px 2px rgba(15, 23, 42, 0.02)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            boxSizing: 'border-box'
        }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <span style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: '#64748b',
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em'
                }}>
                    {label}
                </span>
                <div style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    background: iconBg,
                    color: iconColor,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                }}>
                    {icon}
                </div>
            </div>
            <div>
                <div style={{
                    fontSize: 26,
                    fontWeight: 800,
                    color: '#0f172a',
                    lineHeight: 1.15,
                    letterSpacing: '-0.02em',
                    marginBottom: 5,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                }}>
                    {value}
                </div>
                {sub && (
                    <div style={{
                        fontSize: 11.5,
                        fontWeight: 500,
                        color: '#64748b',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                    }}>
                        {sub}
                    </div>
                )}
            </div>
        </div>
    );

    return (
        <div className="grn-page-root" style={{ width: '100%', minHeight: '100%' }}>
            <style>{`
                /* GRN Page Full-Width & Dashboard Layout Alignment */
                .grn-page-root {
                    width: 100%;
                    max-width: 100%;
                    margin: 0;
                    padding: 0;
                    box-sizing: border-box;
                }
                .grn-page-root .grn-search-input-container {
                    position: relative;
                    display: flex;
                    align-items: center;
                    width: 320px;
                    max-width: 100%;
                }
                .grn-page-root .grn-search-input-wrap {
                    width: 100%;
                }
                .grn-page-root .grn-search-input-wrap .search-input-field {
                    height: 38px;
                    padding-right: 32px;
                    font-size: 13px;
                }
                .grn-page-root .grn-table-container {
                    max-height: 600px;
                    overflow-x: auto;
                    overflow-y: auto;
                    border-radius: 10px;
                    border: 1px solid #e2e8f0;
                }
                .grn-page-root .grn-table thead th {
                    position: sticky;
                    top: 0;
                    background: #fafafa;
                    z-index: 2;
                    font-size: 11px;
                    font-weight: 700;
                    padding: 12px 16px;
                    color: #64748b;
                    text-transform: uppercase;
                    letter-spacing: 0.04em;
                }
                .grn-page-root .grn-table tbody td {
                    font-size: 13px;
                    padding: 12px 16px;
                    color: #334155;
                }

                /* Page-level and table custom scrollbars */
                main:has(.grn-page-root)::-webkit-scrollbar,
                .grn-page-root .grn-table-container::-webkit-scrollbar {
                    width: 8px !important;
                    height: 8px !important;
                }
                main:has(.grn-page-root)::-webkit-scrollbar-track,
                .grn-page-root .grn-table-container::-webkit-scrollbar-track {
                    background: #f1f5f9 !important;
                    border-radius: 4px;
                }
                main:has(.grn-page-root)::-webkit-scrollbar-thumb,
                .grn-page-root .grn-table-container::-webkit-scrollbar-thumb {
                    background: #cbd5e1 !important;
                    border-radius: 4px;
                }
                main:has(.grn-page-root)::-webkit-scrollbar-thumb:hover,
                .grn-page-root .grn-table-container::-webkit-scrollbar-thumb:hover {
                    background: #94a3b8 !important;
                }

                /* Responsive stat cards grid */
                .grn-page-root .grn-stat-cards {
                    display: grid !important;
                    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)) !important;
                    gap: 16px !important;
                    margin-bottom: 24px !important;
                }
                @media (max-width: 640px) {
                    .grn-page-root .grn-stat-cards {
                        grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)) !important;
                        gap: 12px !important;
                    }
                }

                /* Modern Stat Card Hover Micro-interactions */
                .grn-page-root .grn-stat-card {
                    transition: transform 0.2s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.2s cubic-bezier(0.4, 0, 0.2, 1), border-color 0.2s ease !important;
                }
                .grn-page-root .grn-stat-card:hover {
                    transform: translateY(-2px) !important;
                    box-shadow: 0 8px 24px -4px rgba(15, 23, 42, 0.08) !important;
                    border-color: #cbd5e1 !important;
                }

                /* Professional SaaS Search Bar & Filters Styling */
                .grn-page-root .grn-toolbar-container {
                    padding: 14px 18px !important;
                    border-bottom: 1px solid #e2e8f0 !important;
                    background: #ffffff !important;
                    display: flex !important;
                    flex-direction: column !important;
                    gap: 13px !important;
                }

                .grn-page-root .grn-search-input {
                    width: 100% !important;
                    height: 36px !important;
                    padding: 0 30px 0 34px !important;
                    border: 1.5px solid #cbd5e1 !important;
                    border-radius: 8px !important;
                    font-size: 13px !important;
                    font-weight: 500 !important;
                    background: #f8fafc !important;
                    color: #0f172a !important;
                    outline: none !important;
                    transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1) !important;
                    box-sizing: border-box !important;
                }
                .grn-page-root .grn-search-input::placeholder {
                    color: #64748b !important;
                    opacity: 1 !important;
                    font-weight: 400 !important;
                }
                .grn-page-root .grn-search-input:hover {
                    border-color: #94a3b8 !important;
                    background: #ffffff !important;
                }
                .grn-page-root .grn-search-input:focus {
                    background: #ffffff !important;
                    border-color: #6366f1 !important;
                    box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.16) !important;
                }

                /* Filters Grid */
                .grn-page-root .grn-filters-grid {
                    display: grid !important;
                    grid-template-columns: repeat(5, minmax(0, 1fr)) !important;
                    gap: 12px !important;
                    padding-top: 13px !important;
                    border-top: 1px solid #f1f5f9 !important;
                }
                @media (max-width: 1100px) {
                    .grn-page-root .grn-filters-grid {
                        grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
                    }
                }
                @media (max-width: 680px) {
                    .grn-page-root .grn-filters-grid {
                        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
                    }
                }
                @media (max-width: 480px) {
                    .grn-page-root .grn-filters-grid {
                        grid-template-columns: 1fr !important;
                    }
                }

                .grn-page-root .grn-filter-item {
                    display: flex !important;
                    flex-direction: column !important;
                    gap: 4px !important;
                    min-width: 0 !important;
                }
                .grn-page-root .grn-filter-label {
                    display: inline-flex !important;
                    align-items: center !important;
                    gap: 5px !important;
                    font-size: 11px !important;
                    font-weight: 700 !important;
                    color: #475569 !important;
                    letter-spacing: 0.05em !important;
                    text-transform: uppercase !important;
                    margin-bottom: 2px !important;
                    white-space: nowrap !important;
                    overflow: hidden !important;
                    text-overflow: ellipsis !important;
                }
                .grn-page-root .grn-filter-select-wrapper {
                    position: relative !important;
                    width: 100% !important;
                }
                .grn-page-root .grn-filter-select {
                    width: 100% !important;
                    height: 36px !important;
                    padding: 0 28px 0 10px !important;
                    border: 1.5px solid #cbd5e1 !important;
                    border-radius: 8px !important;
                    font-size: 12.5px !important;
                    font-weight: 500 !important;
                    background: #ffffff !important;
                    color: #0f172a !important;
                    outline: none !important;
                    cursor: pointer !important;
                    appearance: none !important;
                    -webkit-appearance: none !important;
                    -moz-appearance: none !important;
                    transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1) !important;
                    box-sizing: border-box !important;
                    text-overflow: ellipsis !important;
                    white-space: nowrap !important;
                }
                .grn-page-root .grn-filter-select:hover {
                    border-color: #94a3b8 !important;
                    background: #f8fafc !important;
                }
                .grn-page-root .grn-filter-select:focus {
                    background: #ffffff !important;
                    border-color: #6366f1 !important;
                    box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.16) !important;
                }
                .grn-page-root .grn-filter-select.is-active {
                    background: #eef2ff !important;
                    border-color: #6366f1 !important;
                    color: #3730a3 !important;
                    font-weight: 600 !important;
                }
                .grn-page-root .grn-filter-select-icon {
                    position: absolute !important;
                    right: 10px !important;
                    top: 50% !important;
                    transform: translateY(-50%) !important;
                    pointer-events: none !important;
                    color: #64748b !important;
                    transition: transform 0.2s ease, color 0.2s ease !important;
                }
                .grn-page-root .grn-filter-select-wrapper:hover .grn-filter-select-icon {
                    color: #0f172a !important;
                }

                .grn-page-root .grn-clear-btn {
                    display: inline-flex !important;
                    align-items: center !important;
                    gap: 5px !important;
                    padding: 6px 12px !important;
                    height: 36px !important;
                    background: #fee2e2 !important;
                    color: #b91c1c !important;
                    border: 1.5px solid #fca5a5 !important;
                    border-radius: 8px !important;
                    font-size: 12px !important;
                    font-weight: 600 !important;
                    cursor: pointer !important;
                    transition: all 0.18s cubic-bezier(0.4, 0, 0.2, 1) !important;
                    box-sizing: border-box !important;
                }
                .grn-page-root .grn-clear-btn:hover {
                    background: #dc2626 !important;
                    color: #ffffff !important;
                    border-color: #b91c1c !important;
                    box-shadow: 0 4px 10px rgba(220, 38, 38, 0.25) !important;
                    transform: translateY(-1px) !important;
                }

                /* Modern Table Row Hover */
                .grn-page-root .grn-table tbody tr {
                    transition: background-color 0.15s ease;
                }
                .grn-page-root .grn-table tbody tr:hover {
                    background-color: #f8fafc !important;
                }
                /* GRN Action Buttons & Rich Tooltips */
                .grn-page-root .grn-actions-row {
                    display: inline-flex !important;
                    align-items: center !important;
                    justify-content: center !important;
                    gap: 6px !important;
                    flex-wrap: nowrap !important;
                    position: relative !important;
                    z-index: 2 !important;
                }
                .grn-page-root .grn-action-btn {
                    position: relative !important;
                    width: 32px !important;
                    height: 32px !important;
                    min-width: 32px !important;
                    padding: 0 !important;
                    border-radius: 8px !important;
                    display: inline-flex !important;
                    align-items: center !important;
                    justify-content: center !important;
                    cursor: pointer !important;
                    transition: all 0.18s cubic-bezier(0.4, 0, 0.2, 1) !important;
                    box-sizing: border-box !important;
                    flex-shrink: 0 !important;
                    border: 1.5px solid transparent !important;
                }
                .grn-page-root .grn-action-btn svg {
                    width: 15px !important;
                    height: 15px !important;
                    flex-shrink: 0 !important;
                    stroke: currentColor !important;
                    stroke-width: 0.3px !important;
                    transition: transform 0.18s cubic-bezier(0.4, 0, 0.2, 1) !important;
                }
                .grn-page-root .grn-action-btn:hover:not(:disabled) svg {
                    transform: scale(1.15) !important;
                }
                .grn-page-root .grn-action-btn:active:not(:disabled) {
                    transform: translateY(0) scale(0.95) !important;
                }
                .grn-page-root .grn-action-btn:disabled {
                    cursor: not-allowed !important;
                    opacity: 0.9 !important;
                    box-shadow: none !important;
                    transform: none !important;
                    pointer-events: auto !important;
                }
                .grn-page-root .grn-action-btn:disabled:hover {
                    box-shadow: none !important;
                    transform: none !important;
                }
                .grn-page-root .grn-action-btn:disabled svg {
                    transform: none !important;
                }

                /* Delicate visual divider between document and workflow actions */
                .grn-page-root .grn-action-divider {
                    width: 1.5px !important;
                    height: 18px !important;
                    background: #cbd5e1 !important;
                    margin: 0 2px !important;
                    flex-shrink: 0 !important;
                }

                /* Individual Color Themes & High-Contrast Visual Balance */
                /* 1. View Note: Royal Blue */
                .grn-page-root .grn-btn-view {
                    background: #dbeafe !important;
                    color: #1d4ed8 !important;
                    border-color: #93c5fd !important;
                }
                .grn-page-root .grn-btn-view:hover:not(:disabled) {
                    background: #1d4ed8 !important;
                    color: #ffffff !important;
                    border-color: #1e40af !important;
                    box-shadow: 0 4px 12px rgba(29, 78, 216, 0.35) !important;
                    transform: translateY(-2px) !important;
                }
                .grn-page-root .grn-btn-view:disabled {
                    background: #eff6ff !important;
                    color: #2563eb !important;
                    border-color: #93c5fd !important;
                }

                /* 2. History: Slate / Charcoal */
                .grn-page-root .grn-btn-history {
                    background: #f1f5f9 !important;
                    color: #1e293b !important;
                    border-color: #cbd5e1 !important;
                }
                .grn-page-root .grn-btn-history:hover:not(:disabled) {
                    background: #1e293b !important;
                    color: #ffffff !important;
                    border-color: #0f172a !important;
                    box-shadow: 0 4px 12px rgba(30, 41, 59, 0.35) !important;
                    transform: translateY(-2px) !important;
                }
                .grn-page-root .grn-btn-history:disabled {
                    background: #f8fafc !important;
                    color: #475569 !important;
                    border-color: #cbd5e1 !important;
                }

                /* 3. PDF: Red / Rose */
                .grn-page-root .grn-btn-pdf {
                    background: #fee2e2 !important;
                    color: #b91c1c !important;
                    border-color: #fca5a5 !important;
                }
                .grn-page-root .grn-btn-pdf:hover:not(:disabled) {
                    background: #dc2626 !important;
                    color: #ffffff !important;
                    border-color: #b91c1c !important;
                    box-shadow: 0 4px 12px rgba(220, 38, 38, 0.35) !important;
                    transform: translateY(-2px) !important;
                }
                .grn-page-root .grn-btn-pdf:disabled {
                    background: #fef2f2 !important;
                    color: #dc2626 !important;
                    border-color: #fca5a5 !important;
                }

                /* 4. Print Slip: Teal */
                .grn-page-root .grn-btn-slip {
                    background: #ccfbf1 !important;
                    color: #0f766e !important;
                    border-color: #5eead4 !important;
                }
                .grn-page-root .grn-btn-slip:hover:not(:disabled) {
                    background: #0f766e !important;
                    color: #ffffff !important;
                    border-color: #115e59 !important;
                    box-shadow: 0 4px 12px rgba(15, 118, 110, 0.35) !important;
                    transform: translateY(-2px) !important;
                }
                .grn-page-root .grn-btn-slip:disabled {
                    background: #f0fdfa !important;
                    color: #0d9488 !important;
                    border-color: #5eead4 !important;
                }

                /* 5. Quality Check: Professional Blue */
                .grn-page-root .grn-btn-qc {
                    background: #dbeafe !important;
                    color: #1d4ed8 !important;
                    border-color: #93c5fd !important;
                }
                .grn-page-root .grn-btn-qc:hover:not(:disabled) {
                    background: #1d4ed8 !important;
                    color: #ffffff !important;
                    border-color: #1e40af !important;
                    box-shadow: 0 4px 12px rgba(29, 78, 216, 0.35) !important;
                    transform: translateY(-2px) !important;
                }
                .grn-page-root .grn-btn-qc:disabled {
                    background: #eff6ff !important;
                    color: #2563eb !important;
                    border-color: #93c5fd !important;
                }

                /* 6. Result: Professional Purple */
                .grn-page-root .grn-btn-result {
                    background: #f3e8ff !important;
                    color: #7c3aed !important;
                    border-color: #c4b5fd !important;
                }
                .grn-page-root .grn-btn-result:hover:not(:disabled) {
                    background: #7c3aed !important;
                    color: #ffffff !important;
                    border-color: #6d28d9 !important;
                    box-shadow: 0 4px 12px rgba(124, 58, 237, 0.35) !important;
                    transform: translateY(-2px) !important;
                }
                .grn-page-root .grn-btn-result:disabled {
                    background: #faf5ff !important;
                    color: #7c3aed !important;
                    border-color: #c4b5fd !important;
                }

                /* 7. Received: Professional Green */
                .grn-page-root .grn-btn-receive {
                    background: #dcfce7 !important;
                    color: #15803d !important;
                    border-color: #86efac !important;
                }
                .grn-page-root .grn-btn-receive:hover:not(:disabled) {
                    background: #16a34a !important;
                    color: #ffffff !important;
                    border-color: #15803d !important;
                    box-shadow: 0 4px 12px rgba(22, 163, 74, 0.35) !important;
                    transform: translateY(-2px) !important;
                }
                .grn-page-root .grn-btn-receive:disabled {
                    background: #f0fdf4 !important;
                    color: #16a34a !important;
                    border-color: #86efac !important;
                }

                /* 8. Delete: Professional Red */
                .grn-page-root .grn-btn-delete {
                    background: #fee2e2 !important;
                    color: #b91c1c !important;
                    border-color: #fca5a5 !important;
                }
                .grn-page-root .grn-btn-delete:hover:not(:disabled) {
                    background: #dc2626 !important;
                    color: #ffffff !important;
                    border-color: #b91c1c !important;
                    box-shadow: 0 4px 12px rgba(220, 38, 38, 0.35) !important;
                    transform: translateY(-2px) !important;
                }
                .grn-page-root .grn-btn-delete:disabled {
                    background: #fef2f2 !important;
                    color: #dc2626 !important;
                    border-color: #fca5a5 !important;
                }

                /* Row hover highlighting & Tooltip Stacking */
                .grn-page-root table tbody tr:hover {
                    position: relative;
                    z-index: 10;
                }
                .grn-page-root table tbody tr:hover td {
                    position: relative;
                    z-index: 10;
                }
                .grn-page-root .grn-action-btn:hover,
                .grn-page-root .grn-action-btn:focus-visible {
                    z-index: 99999 !important;
                }

                /* Custom Rich Tooltip [data-tooltip] */
                .grn-page-root .grn-action-btn[data-tooltip]::after {
                    content: attr(data-tooltip);
                    position: absolute;
                    bottom: calc(100% + 7px);
                    left: 50%;
                    transform: translateX(-50%) translateY(3px);
                    padding: 6px 10px;
                    background: #0f172a;
                    color: #ffffff;
                    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                    font-size: 11px;
                    font-weight: 600;
                    line-height: 1.25;
                    white-space: nowrap;
                    border-radius: 6px;
                    box-shadow: 0 4px 14px rgba(15, 23, 42, 0.32);
                    pointer-events: none;
                    opacity: 0;
                    visibility: hidden;
                    z-index: 999999;
                    transition: opacity 0.15s ease, visibility 0.15s ease, transform 0.15s ease;
                }

                .grn-page-root .grn-action-btn[data-tooltip]::before {
                    content: "";
                    position: absolute;
                    bottom: calc(100% + 2px);
                    left: 50%;
                    transform: translateX(-50%);
                    border-width: 5px 5px 0 5px;
                    border-style: solid;
                    border-color: #0f172a transparent transparent transparent;
                    pointer-events: none;
                    opacity: 0;
                    visibility: hidden;
                    z-index: 999999;
                    transition: opacity 0.15s ease, visibility 0.15s ease;
                }

                .grn-page-root .grn-action-btn[data-tooltip]:hover::after,
                .grn-page-root .grn-action-btn[data-tooltip]:hover::before,
                .grn-page-root .grn-action-btn[data-tooltip]:focus-visible::after,
                .grn-page-root .grn-action-btn[data-tooltip]:focus-visible::before {
                    opacity: 1;
                    visibility: visible;
                }

                .grn-page-root .grn-action-btn[data-tooltip]:hover::after,
                .grn-page-root .grn-action-btn[data-tooltip]:focus-visible::after {
                    transform: translateX(-50%) translateY(0);
                }

                /* First 2 rows: tooltip opens downward so sticky headers or table top won't clip it */
                .grn-page-root table tbody tr:nth-child(-n+2) .grn-action-btn[data-tooltip]::after {
                    bottom: auto;
                    top: calc(100% + 7px);
                    transform: translateX(-50%) translateY(-3px);
                }
                .grn-page-root table tbody tr:nth-child(-n+2) .grn-action-btn[data-tooltip]:hover::after,
                .grn-page-root table tbody tr:nth-child(-n+2) .grn-action-btn[data-tooltip]:focus-visible::after {
                    transform: translateX(-50%) translateY(0);
                }
                .grn-page-root table tbody tr:nth-child(-n+2) .grn-action-btn[data-tooltip]::before {
                    bottom: auto;
                    top: calc(100% + 2px);
                    border-width: 0 5px 5px 5px;
                    border-color: transparent transparent #0f172a transparent;
                }

                /* Rightmost buttons alignment (prevent right screen clipping) */
                .grn-page-root .grn-actions-row .grn-action-btn:last-child[data-tooltip]::after,
                .grn-page-root .grn-actions-row .grn-action-btn:nth-last-child(2)[data-tooltip]::after {
                    left: auto;
                    right: 0;
                    transform: translateY(3px);
                }
                .grn-page-root .grn-actions-row .grn-action-btn:last-child[data-tooltip]:hover::after,
                .grn-page-root .grn-actions-row .grn-action-btn:last-child[data-tooltip]:focus-visible::after,
                .grn-page-root .grn-actions-row .grn-action-btn:nth-last-child(2)[data-tooltip]:hover::after,
                .grn-page-root .grn-actions-row .grn-action-btn:nth-last-child(2)[data-tooltip]:focus-visible::after {
                    transform: translateY(0);
                }
                .grn-page-root .grn-actions-row .grn-action-btn:last-child[data-tooltip]::before,
                .grn-page-root .grn-actions-row .grn-action-btn:nth-last-child(2)[data-tooltip]::before {
                    left: auto;
                    right: 11px;
                    transform: none;
                }

                .grn-page-root table tbody tr:nth-child(-n+2) .grn-actions-row .grn-action-btn:last-child[data-tooltip]::after,
                .grn-page-root table tbody tr:nth-child(-n+2) .grn-actions-row .grn-action-btn:nth-last-child(2)[data-tooltip]::after {
                    left: auto;
                    right: 0;
                    transform: translateY(-3px);
                }
                .grn-page-root table tbody tr:nth-child(-n+2) .grn-actions-row .grn-action-btn:last-child[data-tooltip]:hover::after,
                .grn-page-root table tbody tr:nth-child(-n+2) .grn-actions-row .grn-action-btn:last-child[data-tooltip]:focus-visible::after,
                .grn-page-root table tbody tr:nth-child(-n+2) .grn-actions-row .grn-action-btn:nth-last-child(2)[data-tooltip]:hover::after,
                .grn-page-root table tbody tr:nth-child(-n+2) .grn-actions-row .grn-action-btn:nth-last-child(2)[data-tooltip]:focus-visible::after {
                    transform: translateY(0);
                }
            `}</style>
            <ModuleContainer
                title="Goods Received Notes (GRN)"
                subtitle="Inspect, inward physical shipments against purchase orders, and verify batch/expiry dates"
                icon={<BsTruck />}
            actionBtn={
                <>
                    <button
                        type="button"
                        className="adm-btn-secondary"
                        onClick={handleExportCsv}
                        disabled={exportLoading}
                        title="Export GRN records to CSV"
                        aria-label="Export GRN records to CSV"
                    >
                        <BsDownload size={15} />
                        <span>{exportLoading ? 'Exporting...' : 'Export CSV'}</span>
                    </button>
                    <button
                        type="button"
                        className="adm-btn-primary"
                        onClick={handleOpenCreateModal}
                        title="Create Inward GRN"
                        aria-label="Create Inward GRN"
                    >
                        <BsPlus size={18} />
                        <span>Create Inward GRN</span>
                    </button>
                </>
            }
        >
            {/* Success Banners */}
            {deleteGrnSuccess && (
                <div style={{
                    marginBottom: 16, padding: '12px 16px', background: '#ecfdf5', border: '1px solid #a7f3d0',
                    borderRadius: 8, color: '#065f46', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <BsCheckCircle size={16} style={{ color: '#059669' }} />
                        <span><strong>Success:</strong> {deleteGrnSuccess}</span>
                    </div>
                    <button
                        onClick={() => setDeleteGrnSuccess(null)}
                        style={{ background: 'transparent', color: '#065f46', border: 'none', cursor: 'pointer', padding: 4 }}
                    >
                        <BsX size={18} />
                    </button>
                </div>
            )}

            {qcSuccess && (
                <div style={{
                    marginBottom: 16, padding: '12px 16px', background: '#ecfdf5', border: '1px solid #a7f3d0',
                    borderRadius: 8, color: '#065f46', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <BsCheckCircle size={16} style={{ color: '#059669' }} />
                        <span><strong>QC Completed:</strong> {qcSuccess}</span>
                    </div>
                    <button
                        onClick={() => setQcSuccess(null)}
                        style={{ background: 'transparent', color: '#065f46', border: 'none', cursor: 'pointer', padding: 4 }}
                    >
                        <BsX size={18} />
                    </button>
                </div>
            )}

            {editGrnSuccess && (
                <div style={{
                    marginBottom: 16, padding: '12px 16px', background: '#ecfdf5', border: '1px solid #a7f3d0',
                    borderRadius: 8, color: '#065f46', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <BsCheckCircle size={16} style={{ color: '#059669' }} />
                        <span><strong>Updated:</strong> {editGrnSuccess}</span>
                    </div>
                    <button
                        onClick={() => setEditGrnSuccess(null)}
                        style={{ background: 'transparent', color: '#065f46', border: 'none', cursor: 'pointer', padding: 4 }}
                    >
                        <BsX size={18} />
                    </button>
                </div>
            )}

            {receiveGrnSuccess && (
                <div style={{
                    marginBottom: 16, padding: '12px 16px', background: '#ecfdf5', border: '1px solid #a7f3d0',
                    borderRadius: 8, color: '#065f46', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <BsCheckCircle size={16} style={{ color: '#059669' }} />
                        <span><strong>Received:</strong> {receiveGrnSuccess}</span>
                    </div>
                    <button
                        onClick={() => setReceiveGrnSuccess(null)}
                        style={{ background: 'transparent', color: '#065f46', border: 'none', cursor: 'pointer', padding: 4 }}
                    >
                        <BsX size={18} />
                    </button>
                </div>
            )}

            {receiveGrnError && (
                <div style={{
                    marginBottom: 16, padding: '12px 16px', background: '#fef2f2', border: '1px solid #fecaca',
                    borderRadius: 8, color: '#dc2626', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <BsExclamationTriangle size={16} style={{ color: '#dc2626' }} />
                        <span><strong>Error:</strong> {receiveGrnError}</span>
                    </div>
                    <button
                        onClick={() => setReceiveGrnError(null)}
                        style={{ background: 'transparent', color: '#dc2626', border: 'none', cursor: 'pointer', padding: 4 }}
                    >
                        <BsX size={18} />
                    </button>
                </div>
            )}

            {rejectGrnSuccess && (
                <div style={{
                    marginBottom: 16, padding: '12px 16px', background: '#ecfdf5', border: '1px solid #a7f3d0',
                    borderRadius: 8, color: '#065f46', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <BsCheckCircle size={16} style={{ color: '#059669' }} />
                        <span><strong>Rejected:</strong> {rejectGrnSuccess}</span>
                    </div>
                    <button
                        onClick={() => setRejectGrnSuccess(null)}
                        style={{ background: 'transparent', color: '#065f46', border: 'none', cursor: 'pointer', padding: 4 }}
                    >
                        <BsX size={18} />
                    </button>
                </div>
            )}

            {rejectGrnError && (
                <div style={{
                    marginBottom: 16, padding: '12px 16px', background: '#fef2f2', border: '1px solid #fecaca',
                    borderRadius: 8, color: '#dc2626', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <BsExclamationTriangle size={16} style={{ color: '#dc2626' }} />
                        <span><strong>Error:</strong> {rejectGrnError}</span>
                    </div>
                    <button
                        onClick={() => setRejectGrnError(null)}
                        style={{ background: 'transparent', color: '#dc2626', border: 'none', cursor: 'pointer', padding: 4 }}
                    >
                        <BsX size={18} />
                    </button>
                </div>
            )}

            {pdfDownloadSuccess && (
                <div style={{
                    marginBottom: 16, padding: '12px 16px', background: '#ecfdf5', border: '1px solid #a7f3d0',
                    borderRadius: 8, color: '#065f46', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <BsCheckCircle size={16} style={{ color: '#059669' }} />
                        <span><strong>Downloaded:</strong> {pdfDownloadSuccess}</span>
                    </div>
                    <button
                        onClick={() => setPdfDownloadSuccess(null)}
                        style={{ background: 'transparent', color: '#065f46', border: 'none', cursor: 'pointer', padding: 4 }}
                    >
                        <BsX size={18} />
                    </button>
                </div>
            )}

            {pdfDownloadError && (
                <div style={{
                    marginBottom: 16, padding: '12px 16px', background: '#fef2f2', border: '1px solid #fecaca',
                    borderRadius: 8, color: '#dc2626', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <BsExclamationTriangle size={16} style={{ color: '#dc2626' }} />
                        <span><strong>PDF Download Error:</strong> {pdfDownloadError}</span>
                    </div>
                    <button
                        onClick={() => setPdfDownloadError(null)}
                        style={{ background: 'transparent', color: '#dc2626', border: 'none', cursor: 'pointer', padding: 4 }}
                    >
                        <BsX size={18} />
                    </button>
                </div>
            )}

            {printSlipError && (
                <div style={{
                    marginBottom: 16, padding: '12px 16px', background: '#fef2f2', border: '1px solid #fecaca',
                    borderRadius: 8, color: '#dc2626', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <BsExclamationTriangle size={16} style={{ color: '#dc2626' }} />
                        <span><strong>Print Slip Error:</strong> {printSlipError}</span>
                    </div>
                    <button
                        onClick={() => setPrintSlipError(null)}
                        style={{ background: 'transparent', color: '#dc2626', border: 'none', cursor: 'pointer', padding: 4 }}
                    >
                        <BsX size={18} />
                    </button>
                </div>
            )}

            {/* Stat Cards strictly mapped from GET /api/v1/grn/stats */}
            <KpiGrid columns={3} ariaLabel="GRN Summary Indicators">
                <KpiCard
                    title="Total GRNs"
                    value={statsLoading ? '...' : String(stats?.total_grns ?? 0)}
                    subtitle="Recorded in Retail OS"
                    subtitleColor="#64748b"
                    icon={<BsTruck />}
                    accentColor="#6366f1"
                    valueColor="#4338ca"
                    loading={statsLoading}
                    active={!filterStatus || filterStatus === 'all'}
                    tooltip="Show all GRNs"
                    onClick={() => handleFilterChange('status', '')}
                />
                <KpiCard
                    title="Pending GRNs"
                    value={statsLoading ? '...' : String(stats?.pending_grns ?? 0)}
                    subtitle="Awaiting inspection"
                    subtitleColor="#d97706"
                    icon={<BsClockHistory />}
                    accentColor="#f59e0b"
                    valueColor="#d97706"
                    loading={statsLoading}
                    active={filterStatus === 'pending'}
                    tooltip="Click to filter pending GRNs"
                    onClick={() => handleFilterChange('status', 'pending')}
                />
                <KpiCard
                    title="Received GRNs"
                    value={statsLoading ? '...' : String(stats?.received_grns ?? 0)}
                    subtitle="Inwarded to stock"
                    subtitleColor="#059669"
                    icon={<BsCheckCircle />}
                    accentColor="#10b981"
                    valueColor="#059669"
                    loading={statsLoading}
                    active={filterStatus === 'received'}
                    tooltip="Click to filter received GRNs"
                    onClick={() => handleFilterChange('status', 'received')}
                />
                <KpiCard
                    title="Rejected GRNs"
                    value={statsLoading ? '...' : String(stats?.rejected_grns ?? 0)}
                    subtitle="Discrepancies / damages"
                    subtitleColor="#e11d48"
                    icon={<BsXCircle />}
                    accentColor="#ef4444"
                    valueColor="#dc2626"
                    loading={statsLoading}
                    active={filterStatus === 'rejected'}
                    tooltip="Click to filter rejected GRNs"
                    onClick={() => handleFilterChange('status', 'rejected')}
                />
                <KpiCard
                    title="Received Today"
                    value={statsLoading ? '...' : String(stats?.received_today ?? 0)}
                    subtitle="Shipments arrived today"
                    subtitleColor="#0284c7"
                    icon={<BsCalendarCheck />}
                    accentColor="#0284c7"
                    valueColor="#0369a1"
                    loading={statsLoading}
                    tooltip="Shipments arrived today"
                />
                <KpiCard
                    title="Total Inward Value"
                    value={statsLoading ? '...' : (
                        stats?.total_inward_value != null
                            ? `₹${Number(stats.total_inward_value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                            : '₹0.00'
                    )}
                    subtitle="Cumulative inventory cost"
                    subtitleColor="#64748b"
                    icon={<BsCashStack />}
                    accentColor="#7c3aed"
                    valueColor="#6d28d9"
                    loading={statsLoading}
                    tooltip="Total inward inventory value"
                />
            </KpiGrid>

            {/* Error Banners */}
            {error && (
                <div style={{
                    marginBottom: 16, padding: '12px 16px', background: '#fef2f2', border: '1px solid #fecaca',
                    borderRadius: 8, color: '#dc2626', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}>
                    <span>{error}</span>
                    <button
                        onClick={handleRefreshAll}
                        style={{ background: '#dc2626', color: '#fff', border: 'none', padding: '6px 12px', borderRadius: 6, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}
                    >
                        Retry Listing
                    </button>
                </div>
            )}

            {statsError && (
                <div style={{
                    marginBottom: 16, padding: '12px 16px', background: '#fffbeb', border: '1px solid #fde68a',
                    borderRadius: 8, color: '#b45309', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}>
                    <span><strong>Stats Note:</strong> {statsError}</span>
                    <button
                        onClick={fetchGrnStats}
                        style={{ background: '#b45309', color: '#fff', border: 'none', padding: '6px 12px', borderRadius: 6, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}
                    >
                        Retry Stats
                    </button>
                </div>
            )}

            {exportError && (
                <div style={{
                    marginBottom: 16, padding: '12px 16px', background: '#fef2f2', border: '1px solid #fecaca',
                    borderRadius: 8, color: '#dc2626', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}>
                    <span><strong>Export Error:</strong> {exportError}</span>
                    <div style={{ display: 'flex', gap: 8 }}>
                        <button
                            onClick={handleExportCsv}
                            style={{ background: '#dc2626', color: '#fff', border: 'none', padding: '6px 12px', borderRadius: 6, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}
                        >
                            Retry Export
                        </button>
                        <button
                            onClick={() => setExportError(null)}
                            style={{ background: 'transparent', color: '#991b1b', border: '1px solid #fecaca', padding: '6px 10px', borderRadius: 6, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}
                        >
                            Dismiss
                        </button>
                    </div>
                </div>
            )}

            {/* Recent GRNs Section (from GET /api/v1/grn/stats?store_id=1) */}
            <SectionCard
                title="Recent GRNs"
                subtitle="Latest goods receipt notes returned by GRN stats"
                icon={<BsClockHistory />}
                iconVariant="blue"
            >
                {statsLoading ? (
                    <div style={{ padding: '16px', textAlign: 'center', color: '#64748b', fontSize: 13 }}>
                        Loading recent GRNs...
                    </div>
                ) : statsError ? (
                    <div style={{ padding: '12px 14px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, color: '#dc2626', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span>{statsError}</span>
                        <button type="button" onClick={fetchGrnStats} style={{ background: '#dc2626', color: '#fff', border: 'none', padding: '5px 10px', borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                            Retry
                        </button>
                    </div>
                ) : !Array.isArray(stats?.recent_grns) || stats.recent_grns.length === 0 ? (
                    <div style={{ padding: '16px', textAlign: 'center', color: '#64748b', fontSize: 13 }}>
                        No recent GRNs found.
                    </div>
                ) : (
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, textAlign: 'left' }}>
                            <thead>
                                <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0', color: '#475569', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                    <th style={{ padding: '11px 12px', fontWeight: 700, whiteSpace: 'nowrap' }}>GRN</th>
                                    <th style={{ padding: '11px 12px', fontWeight: 700, whiteSpace: 'nowrap' }}>PO</th>
                                    <th style={{ padding: '11px 12px', fontWeight: 700, whiteSpace: 'nowrap' }}>Supplier</th>
                                    <th style={{ padding: '11px 12px', fontWeight: 700, whiteSpace: 'nowrap' }}>Warehouse</th>
                                    <th style={{ padding: '11px 12px', fontWeight: 700, whiteSpace: 'nowrap' }}>Status</th>
                                    <th style={{ padding: '11px 12px', fontWeight: 700, textAlign: 'right', whiteSpace: 'nowrap' }}>Items</th>
                                    <th style={{ padding: '11px 12px', fontWeight: 700, textAlign: 'right', whiteSpace: 'nowrap' }}>Received</th>
                                    <th style={{ padding: '11px 12px', fontWeight: 700, textAlign: 'right', whiteSpace: 'nowrap' }}>Accepted</th>
                                    <th style={{ padding: '11px 12px', fontWeight: 700, textAlign: 'right', whiteSpace: 'nowrap' }}>Rejected</th>
                                    <th style={{ padding: '11px 12px', fontWeight: 700, textAlign: 'right', whiteSpace: 'nowrap' }}>Total Cost</th>
                                    <th style={{ padding: '11px 12px', fontWeight: 700, whiteSpace: 'nowrap' }}>Received Date</th>
                                    <th style={{ padding: '11px 12px', fontWeight: 700, textAlign: 'center', whiteSpace: 'nowrap' }}>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {stats.recent_grns.map((rg, rIdx) => (
                                    <tr key={rg.id ?? rg.grn_id ?? rIdx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                        <td style={{ padding: '11px 12px', fontWeight: 700, color: '#4f46e5', whiteSpace: 'nowrap' }}>{rg.grn_number || (rg.id ? `GRN-${rg.id}` : '-')}</td>
                                        <td style={{ padding: '11px 12px', color: '#334155', fontWeight: 600, whiteSpace: 'nowrap' }}>{rg.purchase_order_number || (rg.purchase_order_id ? `PO-${rg.purchase_order_id}` : '-')}</td>
                                        <td style={{ padding: '11px 12px', color: '#0f172a', fontWeight: 500, whiteSpace: 'nowrap' }}>{rg.supplier_name || '-'}</td>
                                        <td style={{ padding: '11px 12px', color: '#334155', whiteSpace: 'nowrap' }}>{rg.warehouse_name || '-'}</td>
                                        <td style={{ padding: '9px 12px' }}>{rg.status ? renderStatusBadge(rg.status) : '-'}</td>
                                        <td style={{ padding: '9px 12px', textAlign: 'right', color: '#334155' }}>{rg.total_items_count != null ? rg.total_items_count : '-'}</td>
                                        <td style={{ padding: '9px 12px', textAlign: 'right', color: '#059669', fontWeight: 600 }}>{rg.total_received_quantity != null ? rg.total_received_quantity : '-'}</td>
                                        <td style={{ padding: '9px 12px', textAlign: 'right', color: '#059669' }}>{rg.total_accepted_quantity != null ? rg.total_accepted_quantity : '-'}</td>
                                        <td style={{ padding: '9px 12px', textAlign: 'right', color: Number(rg.total_rejected_quantity) > 0 ? '#dc2626' : '#64748b' }}>{rg.total_rejected_quantity != null ? rg.total_rejected_quantity : '-'}</td>
                                        <td style={{ padding: '9px 12px', textAlign: 'right', fontWeight: 600, color: '#059669' }}>
                                            {rg.total_cost_value != null ? `₹${Number(rg.total_cost_value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '-'}
                                        </td>
                                        <td style={{ padding: '9px 12px', color: '#64748b' }}>
                                            {rg.received_at || rg.received_date || rg.created_at ? formatGrnDate(rg.received_at || rg.received_date || rg.created_at) : '-'}
                                        </td>
                                        <td style={{ padding: '9px 12px', textAlign: 'center' }}>
                                            <button
                                                type="button"
                                                className="grn-action-btn grn-btn-view"
                                                onClick={() => handleViewGrn(rg)}
                                                title="View Details"
                                                aria-label="View Details"
                                            >
                                                <BsEye size={14} />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </SectionCard>

            {/* Search & Filter Section */}
            <SectionCard
                title="Search & Filter GRNs"
                subtitle="Filter receipts by GRN #, PO reference, warehouse, supplier or status"
                icon={<BsFunnel />}
                iconVariant="blue"
            >
                <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'flex-end', flexWrap: 'nowrap', gap: 12, overflowX: 'auto' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'nowrap', gap: 12, flex: '1 1 240px', minWidth: 220 }}>
                        {/* Search Input: query param `search` */}
                        <form onSubmit={handleSearchSubmit} className="grn-search-input-container" style={{ margin: 0, width: '100%' }}>
                            <SearchInput
                                className="grn-search-input-wrap"
                                placeholder="Search by name, contact, email, status, GRN..."
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                                icon={<BsSearch size={14} />}
                                aria-label="Search GRNs"
                            />
                            {search && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSearch('');
                                        fetchGrnData({ search: '' });
                                    }}
                                    title="Clear search"
                                    aria-label="Clear search"
                                    style={{
                                        position: 'absolute',
                                        right: 8,
                                        top: '50%',
                                        transform: 'translateY(-50%)',
                                        background: '#e2e8f0',
                                        border: 'none',
                                        borderRadius: '50%',
                                        width: 18,
                                        height: 18,
                                        cursor: 'pointer',
                                        color: '#475569',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        padding: 0,
                                        transition: 'all 0.15s ease'
                                    }}
                                >
                                    <BsX size={14} />
                                </button>
                            )}
                        </form>

                        {/* Active Filters Summary & Clear Filters */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            {hasActiveFilters && (
                                <>
                                    <div style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 6,
                                        padding: '5px 12px',
                                        background: '#eef2ff',
                                        color: '#4338ca',
                                        border: '1px solid #c7d2fe',
                                        borderRadius: 20,
                                        fontSize: 12,
                                        fontWeight: 600
                                    }}>
                                        <BsFunnel size={12} />
                                        <span>Filters Active</span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={handleResetFilters}
                                        className="adm-btn-secondary"
                                        title="Reset all filters to default"
                                    >
                                        <BsX size={16} /> Reset Filters
                                    </button>
                                </>
                            )}
                        </div>
                    </div>

                    {/* Dropdown Filters corresponding to backend query parameters */}
                    <div className="grn-filters-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
                        {/* 1. purchase_order_id */}
                        <div className="grn-filter-item">
                            <label className="grn-filter-label">
                                <BsReceiptCutoff size={11} style={{ color: '#6366f1' }} />
                                <span>Purchase Order</span>
                            </label>
                            <div className="grn-filter-select-wrapper">
                                <select
                                    className={`grn-filter-select ${filterPoId && filterPoId !== 'all' ? 'is-active' : ''}`}
                                    value={filterPoId}
                                    onChange={e => handleFilterChange('purchase_order_id', e.target.value)}
                                >
                                    <option value="">All Purchase Orders</option>
                                    {purchaseOrders.map(po => (
                                        <option key={po.id} value={po.id}>
                                            #{po.po_number || po.id} {po.supplier_name ? `(${po.supplier_name})` : ''}
                                        </option>
                                    ))}
                                </select>
                                <BsChevronDown size={11} className="grn-filter-select-icon" />
                            </div>
                        </div>

                        {/* 2. warehouse_id */}
                        <div className="grn-filter-item">
                            <label className="grn-filter-label">
                                <BsBuildings size={11} style={{ color: '#0ea5e9' }} />
                                <span>Warehouse</span>
                            </label>
                            <div className="grn-filter-select-wrapper">
                                <select
                                    className={`grn-filter-select ${filterWarehouseId && filterWarehouseId !== 'all' ? 'is-active' : ''}`}
                                    value={filterWarehouseId}
                                    onChange={e => handleFilterChange('warehouse_id', e.target.value)}
                                >
                                    <option value="">All Warehouses</option>
                                    {warehouses.map(wh => (
                                        <option key={wh.id} value={wh.id}>{wh.name || `Warehouse ${wh.id}`}</option>
                                    ))}
                                </select>
                                <BsChevronDown size={11} className="grn-filter-select-icon" />
                            </div>
                        </div>

                        {/* 4. supplier_id */}
                        <div className="grn-filter-item">
                            <label className="grn-filter-label">
                                <BsTruck size={11} style={{ color: '#f59e0b' }} />
                                <span>Supplier</span>
                            </label>
                            <div className="grn-filter-select-wrapper">
                                <select
                                    className={`grn-filter-select ${filterSupplierId && filterSupplierId !== 'all' ? 'is-active' : ''}`}
                                    value={filterSupplierId}
                                    onChange={e => handleFilterChange('supplier_id', e.target.value)}
                                >
                                    <option value="">All Suppliers</option>
                                    {availableSuppliers.map(sup => (
                                        <option key={sup.id} value={sup.id}>{sup.name || `Supplier #${sup.id}`}</option>
                                    ))}
                                </select>
                                <BsChevronDown size={11} className="grn-filter-select-icon" />
                            </div>
                        </div>

                        {/* 5. status */}
                        <div className="grn-filter-item">
                            <label className="grn-filter-label">
                                <BsTag size={11} style={{ color: '#8b5cf6' }} />
                                <span>Status</span>
                            </label>
                            <div className="grn-filter-select-wrapper">
                                <select
                                    className={`grn-filter-select ${filterStatus && filterStatus !== 'all' ? 'is-active' : ''}`}
                                    value={filterStatus}
                                    onChange={e => handleFilterChange('status', e.target.value)}
                                >
                                    <option value="">All Statuses</option>
                                    <option value="pending">Pending</option>
                                    <option value="received">Received</option>
                                    <option value="rejected">Rejected</option>
                                </select>
                                <BsChevronDown size={11} className="grn-filter-select-icon" />
                            </div>
                        </div>
                    </div>
                </div>
            </SectionCard>

            {/* Main GRN Table Card */}
            <SectionCard
                title="Goods Received Notes"
                subtitle={`Showing ${grns.length} ${grns.length === 1 ? 'GRN record' : 'GRN records'}`}
                icon={<BsTruck />}
                iconVariant="blue"
            >

                {loading ? (
                    <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}>
                        <BsClockHistory size={28} style={{ animation: 'spin 1.2s linear infinite', marginBottom: 12, color: '#6366f1' }} />
                        <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: '#334155' }}>Loading Goods Received Notes...</p>
                        <p style={{ margin: '4px 0 0 0', fontSize: 12, color: '#94a3b8' }}>Fetching real-time inventory records</p>
                    </div>
                ) : grns.length === 0 ? (
                    <div style={{ padding: '56px 20px', textAlign: 'center', color: '#64748b' }}>
                        <div style={{ width: 56, height: 56, borderRadius: '50%', background: '#f1f5f9', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 14, color: '#94a3b8' }}>
                            <BsTruck size={28} />
                        </div>
                        <p style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#1e293b' }}>No GRN records found</p>
                        <p style={{ margin: '6px 0 16px 0', fontSize: 13, color: '#64748b', maxWidth: 420, marginLeft: 'auto', marginRight: 'auto' }}>
                            {hasActiveFilters
                                ? 'No GRN records match your selected filter criteria. Try adjusting or clearing your filters.'
                                : 'No Goods Received Notes have been recorded yet.'}
                        </p>
                        {hasActiveFilters ? (
                            <button
                                onClick={handleResetFilters}
                                style={{
                                    background: '#f8fafc', color: '#334155', border: '1px solid #d1d5db', padding: '8px 18px',
                                    borderRadius: 8, fontWeight: 600, fontSize: 13, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6,
                                    boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
                                }}
                            >
                                <BsX size={16} /> Clear Filters
                            </button>
                        ) : (
                            <button
                                onClick={handleOpenCreateModal}
                                style={{
                                    background: '#6366f1', color: '#fff', border: 'none', padding: '9px 18px',
                                    borderRadius: 8, fontWeight: 600, fontSize: 13, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6,
                                    boxShadow: '0 2px 5px rgba(99, 102, 241, 0.25)'
                                }}
                            >
                                <BsPlus size={16} /> Create Inward GRN
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="grn-table-container dashboard-table-wrap">
                        <table className="grn-table dashboard-table" style={{ width: '100%', minWidth: '1120px' }}>
                            <thead>
                                <tr>
                                    <th>GRN Number</th>
                                    <th>PO Reference</th>
                                    <th>Supplier</th>
                                    <th>Warehouse</th>
                                    <th>Invoice</th>
                                    <th style={{ textAlign: 'right' }}>Items / Quantities</th>
                                    <th style={{ textAlign: 'right' }}>Total Value</th>
                                    <th style={{ textAlign: 'center' }}>Status</th>
                                    <th>Date</th>
                                    <th style={{ textAlign: 'center', minWidth: 335, whiteSpace: 'nowrap' }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {paginatedGrns.map((row, i) => {
                                    const grnId = row.id ?? row.grn_id;
                                    const grnLabel = row.grn_number || (grnId ? `GRN-${grnId}` : '-');
                                    const grnStatus = row.status ?? row.grn_status ?? '';
                                    const eligible = isGrnReceiveEligible(grnStatus);
                                    const isReceiveDisabled = !eligible || Boolean(receivingGrnId);

                                    console.log("GRN Receive Debug:", {
                                        id: grnId,
                                        status: grnStatus,
                                        eligible: eligible,
                                        receivingGrnId,
                                        disabled: isReceiveDisabled
                                    });

                                    const poLabel = row.purchase_order_number || (row.purchase_order_id ? `PO-${row.purchase_order_id}` : '-');
                                    const supplierName = row.supplier_name || row.supplier?.name || '-';
                                    const warehouseName = row.warehouse_name || row.warehouse?.name || (row.warehouse_id ? `WH #${row.warehouse_id}` : '-');
                                    const storeName = row.store_name || row.store?.name || (row.store_id ? `Store #${row.store_id}` : '');
                                    const invoiceNo = row.invoice_number || '-';
                                    const invoiceDate = row.invoice_date || '';
                                    const itemsCount = row.total_items_count ?? (Array.isArray(row.items) ? row.items.length : 0);
                                    const receivedQty = row.total_received_quantity ?? 0;
                                    const acceptedQty = row.total_accepted_quantity ?? 0;
                                    const rejectedQty = row.total_rejected_quantity ?? 0;
                                    const totalCostValue = row.total_cost_value;
                                    const receivedAt = row.received_at;
                                    const createdAt = row.created_at;

                                    return (
                                        <tr key={grnId || i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                            <td style={{ padding: '14px 16px', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                                                <div style={{ fontWeight: 700, color: '#4f46e5', fontSize: 13 }}>{grnLabel}</div>
                                            </td>
                                            <td style={{ padding: '14px 16px', color: '#1e293b', fontWeight: 600, fontSize: 13, verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                                                {poLabel}
                                            </td>
                                            <td style={{ padding: '14px 16px', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                                                <div style={{ fontWeight: 600, color: '#0f172a', fontSize: 13 }}>{supplierName}</div>
                                            </td>
                                            <td style={{ padding: '14px 16px', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                                                <div style={{ fontWeight: 600, color: '#1e293b', fontSize: 13 }}>{warehouseName}</div>
                                            </td>
                                            <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                                                <div style={{ fontWeight: 600, color: '#1e293b', fontSize: 13 }}>{invoiceNo}</div>
                                                {invoiceDate && <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>{invoiceDate}</div>}
                                            </td>
                                            <td style={{ padding: '14px 16px', textAlign: 'right', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                                                <div style={{ fontWeight: 700, color: '#0f172a', fontSize: 13, whiteSpace: 'nowrap' }}>
                                                    {itemsCount} {itemsCount === 1 ? 'item' : 'items'} <span style={{ fontSize: 11.5, color: '#64748b', fontWeight: 500 }}>({receivedQty} pcs)</span>
                                                </div>
                                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 4, whiteSpace: 'nowrap' }}>
                                                    <span style={{ fontSize: 11, color: '#15803d', fontWeight: 700, background: '#ecfdf5', padding: '1px 6px', borderRadius: 4 }}>
                                                        Acc: {acceptedQty}
                                                    </span>
                                                    {Number(rejectedQty) > 0 && (
                                                        <span style={{ fontSize: 11, color: '#b91c1c', fontWeight: 700, background: '#fef2f2', padding: '1px 6px', borderRadius: 4 }}>
                                                            Rej: {rejectedQty}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td style={{ padding: '14px 16px', textAlign: 'right', fontWeight: 700, color: '#0f172a', fontSize: 13.5, verticalAlign: 'middle' }}>
                                                {totalCostValue ? `₹${Number(totalCostValue).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '₹0.00'}
                                            </td>
                                            <td style={{ padding: '14px 16px', textAlign: 'center', verticalAlign: 'middle' }}>
                                                <div style={{ display: 'flex', justifyContent: 'center' }}>
                                                    {renderStatusBadge(grnStatus)}
                                                </div>
                                            </td>
                                            <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                                                <div style={{ color: '#1e293b', fontWeight: 600, fontSize: 12.5 }}>
                                                    {receivedAt ? formatGrnDate(receivedAt) : (createdAt ? formatGrnDate(createdAt) : '-')}
                                                </div>
                                                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
                                                    {receivedAt ? 'Received' : (createdAt ? 'Created' : '')}
                                                </div>
                                            </td>
                                            <td style={{ padding: '10px 16px', textAlign: 'center', verticalAlign: 'middle', whiteSpace: 'nowrap', minWidth: 335, pointerEvents: 'auto', position: 'relative', zIndex: 1 }}>
                                                <div className="grn-actions-row" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, flexWrap: 'nowrap', pointerEvents: 'auto', position: 'relative', zIndex: 2 }}>
                                                    {/* 1. View Note */}
                                                    <button
                                                        type="button"
                                                        className="grn-action-btn grn-btn-view"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleViewGrn(row);
                                                        }}
                                                        data-tooltip="View Note"
                                                        title="View Note"
                                                        aria-label="View Note"
                                                    >
                                                        <BsEye size={15} />
                                                    </button>

                                                    {/* 2. History */}
                                                    <button
                                                        type="button"
                                                        className="grn-action-btn grn-btn-history"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleViewHistory(row);
                                                        }}
                                                        data-tooltip="History"
                                                        title="History"
                                                        aria-label="History"
                                                    >
                                                        <BsClockHistory size={15} />
                                                    </button>

                                                    {/* 3. PDF */}
                                                    <button
                                                        type="button"
                                                        className="grn-action-btn grn-btn-pdf"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleDownloadPdf(row);
                                                        }}
                                                        disabled={downloadingPdfGrnId === grnId}
                                                        data-tooltip={downloadingPdfGrnId === grnId ? "Downloading PDF..." : "PDF"}
                                                        title={downloadingPdfGrnId === grnId ? "Downloading PDF..." : "PDF"}
                                                        aria-label="PDF"
                                                    >
                                                        {downloadingPdfGrnId === grnId ? (
                                                            <div style={{ width: 12, height: 12, border: '2px solid currentColor', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
                                                        ) : (
                                                            <BsFileEarmarkPdf size={15} />
                                                        )}
                                                    </button>

                                                    {/* 4. Print Slip */}
                                                    <button
                                                        type="button"
                                                        className="grn-action-btn grn-btn-slip"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleOpenPrintSlip(row);
                                                        }}
                                                        disabled={fetchingSlipGrnId === grnId}
                                                        data-tooltip={fetchingSlipGrnId === grnId ? "Loading Print Slip..." : "Print Slip"}
                                                        title={fetchingSlipGrnId === grnId ? "Loading Print Slip..." : "Print Slip"}
                                                        aria-label="Print Slip"
                                                    >
                                                        {fetchingSlipGrnId === grnId ? (
                                                            <div style={{ width: 12, height: 12, border: '2px solid currentColor', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
                                                        ) : (
                                                            <BsPrinter size={15} />
                                                        )}
                                                    </button>

                                                    {/* Delicate visual divider between document and workflow actions */}
                                                    <span className="grn-action-divider" style={{ width: 1.5, height: 18, background: '#cbd5e1', margin: '0 2px', flexShrink: 0 }} />

                                                    {/* 5. Quality Check */}
                                                    <button
                                                        type="button"
                                                        className="grn-action-btn grn-btn-qc"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleOpenQcModal(row);
                                                        }}
                                                        disabled={!isGrnQcEligible(grnStatus)}
                                                        data-tooltip="Quality Check"
                                                        title="Quality Check"
                                                        aria-label="Quality Check"
                                                    >
                                                        <BsShieldCheck size={15} />
                                                    </button>

                                                    {/* 6. Result */}
                                                    <button
                                                        type="button"
                                                        className="grn-action-btn grn-btn-result"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleRequestRejectGrn(row);
                                                        }}
                                                        disabled={!isGrnRejectEligible(grnStatus) || Boolean(rejectingGrnId)}
                                                        data-tooltip={rejectingGrnId === grnId ? "Rejecting..." : "Result"}
                                                        title={rejectingGrnId === grnId ? "Rejecting..." : "Result"}
                                                        aria-label="Result"
                                                    >
                                                        {rejectingGrnId === grnId ? (
                                                            <div style={{ width: 12, height: 12, border: '2px solid currentColor', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
                                                        ) : (
                                                            <BsClipboardData size={15} />
                                                        )}
                                                    </button>

                                                    {/* 7. Received */}
                                                    <button
                                                        type="button"
                                                        className="grn-action-btn grn-btn-receive"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            console.log('[GRN Receive Button Click] Clicked Receive on Main GRN table row:', row);
                                                            handleReceiveGrn(row);
                                                        }}
                                                        disabled={isReceiveDisabled}
                                                        data-tooltip={receivingGrnId === grnId ? "Receiving..." : "Received"}
                                                        title={receivingGrnId === grnId ? "Receiving..." : "Received"}
                                                        aria-label="Received"
                                                    >
                                                        {receivingGrnId === grnId ? (
                                                            <div style={{ width: 12, height: 12, border: '2px solid currentColor', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
                                                        ) : (
                                                            <BsBoxSeam size={15} />
                                                        )}
                                                    </button>

                                                    {/* Edit GRN */}
                                                    <button
                                                        type="button"
                                                        className="grn-action-btn"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleOpenEditGrnModal(row);
                                                        }}
                                                        disabled={isGrnReceived(grnStatus) || editGrnSubmitting}
                                                        data-tooltip={isGrnReceived(grnStatus) ? "Cannot edit received GRN" : "Edit GRN"}
                                                        title={isGrnReceived(grnStatus) ? "Cannot edit received GRN" : "Edit GRN"}
                                                        aria-label="Edit GRN"
                                                    >
                                                        <BsPencilFill size={13} />
                                                    </button>

                                                    {/* 8. Delete */}
                                                    <button
                                                        type="button"
                                                        className="grn-action-btn grn-btn-delete"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleRequestDeleteGrn(row);
                                                        }}
                                                        disabled={isGrnReceived(row.status) || deletingGrnId === row.id}
                                                        data-tooltip={deletingGrnId === row.id ? "Deleting..." : "Delete"}
                                                        title={deletingGrnId === row.id ? "Deleting..." : "Delete"}
                                                        aria-label="Delete"
                                                    >
                                                        {deletingGrnId === row.id ? (
                                                            <div style={{ width: 12, height: 12, border: '2px solid currentColor', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
                                                        ) : (
                                                            <BsTrash size={15} />
                                                        )}
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}

                {/* GRN List Pagination Controls */}
                {!loading && grns.length > 0 && (
                    <Pagination
                        className="grn-pagination"
                        page={currentPage}
                        totalPages={totalPages}
                        totalItems={grns.length}
                        pageSize={pageSize}
                        onPageChange={setCurrentPage}
                        onPageSizeChange={(newSize) => {
                            setPageSize(newSize);
                            setCurrentPage(1);
                        }}
                        pageSizeOptions={[10, 20, 50, 100]}
                        itemLabel={grns.length === 1 ? 'GRN' : 'GRNs'}
                    />
                )}
            </SectionCard>

            {/* CREATE INWARD GRN MODAL */}
            {isCreateModalOpen && (
                <div style={{
                    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                    backgroundColor: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(3px)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1200, padding: 16
                }}>
                    <div style={{
                        background: '#ffffff', borderRadius: 14, width: '100%', maxWidth: 840,
                        maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                        border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column'
                    }}>
                        {/* Header */}
                        <div style={{ padding: '18px 24px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'sticky', top: 0, background: '#fff', zIndex: 10 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{ width: 36, height: 36, borderRadius: 8, background: '#e0e7ff', color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <BsTruck size={18} />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#1e293b' }}>Create Inward GRN</h3>
                                    <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>Post physical receipt against purchase order into warehouse inventory</p>
                                </div>
                            </div>
                            <button
                                onClick={handleCloseCreateModal}
                                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', padding: 4 }}
                            >
                                <BsX size={24} />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <form onSubmit={handleSubmitGrn} style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 18 }}>
                            {/* Alert Messages */}
                            {formError && (
                                <div style={{ padding: '12px 16px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, color: '#dc2626', fontSize: 13, display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                                    <BsExclamationTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                                    <div>{formError}</div>
                                </div>
                            )}

                            {formSuccess && (
                                <div style={{ padding: '12px 16px', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 8, color: '#059669', fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <BsCheckCircle size={18} style={{ flexShrink: 0 }} />
                                    <div>{formSuccess}</div>
                                </div>
                            )}

                            {poWarning && (
                                <div style={{ padding: '12px 16px', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, color: '#b45309', fontSize: 13, display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                                    <BsExclamationTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                                    <div>
                                        <strong>409 Conflict Prevention:</strong> {poWarning}
                                    </div>
                                </div>
                            )}

                            {/* Section 1: Order & Destination Selection */}
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 6 }}>
                                        Purchase Order <span style={{ color: '#ef4444' }}>*</span>
                                    </label>
                                    <select
                                        value={selectedPoId}
                                        onChange={e => handleSelectPo(e.target.value)}
                                        style={{ width: '100%', padding: '9px 12px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 13, outline: 'none', background: '#fff' }}
                                        required
                                    >
                                        <option value="">-- Select Real Purchase Order --</option>
                                        {purchaseOrders.map(po => {
                                            const poNum = po.po_number || `PO-${po.id}`;
                                            const supplier = po.supplier_name || po.supplier?.name || `Supplier #${po.supplier_id || ''}`;
                                            const isRecv = isPoCompletedOrReceived(po);
                                            return (
                                                <option key={po.id} value={po.id}>
                                                    #{poNum} - {supplier} {isRecv ? '(Fully Received)' : '(Pending)'}
                                                </option>
                                            );
                                        })}
                                    </select>
                                </div>

                                <div>
                                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 6 }}>
                                        Receiving Warehouse <span style={{ color: '#ef4444' }}>*</span>
                                    </label>
                                    <select
                                        value={selectedWarehouseId}
                                        onChange={e => setSelectedWarehouseId(e.target.value)}
                                        style={{ width: '100%', padding: '9px 12px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 13, outline: 'none', background: '#fff' }}
                                        required
                                    >
                                        <option value="">-- Select Warehouse --</option>
                                        {warehouses.map(wh => (
                                            <option key={wh.id} value={wh.id}>
                                                {wh.warehouse_name || wh.name || (wh.code ? `${wh.code} - Warehouse` : `Warehouse #${wh.id}`)}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 6 }}>
                                        Store <span style={{ color: '#ef4444' }}>*</span>
                                    </label>
                                    <select
                                        value={selectedStoreId}
                                        onChange={e => setSelectedStoreId(e.target.value)}
                                        style={{ width: '100%', padding: '9px 12px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 13, outline: 'none', background: '#fff' }}
                                        required
                                    >
                                        <option value="">-- Select Store --</option>
                                        {effectiveStores.map(st => (
                                            <option key={st.id} value={st.id}>{st.name || `Store #${st.id}`}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {/* Section 2: Invoice & Logistics Metadata */}
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 6 }}>
                                        Invoice Number <span style={{ color: '#ef4444' }}>*</span>
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="e.g. INV-2026-001"
                                        value={invoiceNumber}
                                        onChange={e => {
                                            setInvoiceNumber(e.target.value);
                                            if (formError && formError.toLowerCase().includes('invoice')) {
                                                setFormError(null);
                                            }
                                        }}
                                        style={{
                                            width: '100%', padding: '9px 12px',
                                            border: (formError && formError.toLowerCase().includes('invoice')) ? '1px solid #ef4444' : '1px solid #cbd5e1',
                                            borderRadius: 8, fontSize: 13, boxSizing: 'border-box'
                                        }}
                                        required
                                    />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 6 }}>
                                        Invoice Date <span style={{ color: '#ef4444' }}>*</span>
                                    </label>
                                    <input
                                        type="date"
                                        value={invoiceDate}
                                        onChange={e => setInvoiceDate(e.target.value)}
                                        style={{ width: '100%', padding: '9px 12px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 13, boxSizing: 'border-box' }}
                                        required
                                    />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 6 }}>
                                        Vehicle Number
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="e.g. MH15AB1234"
                                        value={vehicleNumber}
                                        onChange={e => setVehicleNumber(e.target.value)}
                                        style={{ width: '100%', padding: '9px 12px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 13, boxSizing: 'border-box' }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 6 }}>
                                        Transporter Name
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="e.g. Nashik Logistics"
                                        value={transporterName}
                                        onChange={e => setTransporterName(e.target.value)}
                                        style={{ width: '100%', padding: '9px 12px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 13, boxSizing: 'border-box' }}
                                    />
                                </div>
                            </div>

                            <div>
                                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 6 }}>
                                    Receipt Remarks
                                </label>
                                <input
                                    type="text"
                                    placeholder="e.g. Goods received in good condition at dock 2"
                                    value={remarks}
                                    onChange={e => setRemarks(e.target.value)}
                                    style={{ width: '100%', padding: '9px 12px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 13, boxSizing: 'border-box' }}
                                />
                            </div>

                            {/* Section 3: Line Items Table */}
                            <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                    <label style={{ fontSize: 13, fontWeight: 700, color: '#1e293b' }}>
                                        Purchase Order Line Items ({items.length})
                                    </label>
                                    <span style={{ fontSize: 12, color: '#64748b' }}>
                                        Accepted + Rejected must equal Received Quantity
                                    </span>
                                </div>

                                {loadingPoDetails ? (
                                    <div style={{ padding: '24px', textAlign: 'center', color: '#64748b', background: '#f8fafc', borderRadius: 8 }}>
                                        Loading line items for selected PO...
                                    </div>
                                ) : items.length === 0 ? (
                                    <div style={{ padding: '24px', textAlign: 'center', color: '#64748b', background: '#f8fafc', borderRadius: 8, border: '1px dashed #cbd5e1' }}>
                                        {selectedPoId ? 'No product line items found for this Purchase Order.' : 'Please select a Purchase Order above to load products.'}
                                    </div>
                                ) : (
                                    <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: 8 }}>
                                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                                            <thead style={{ background: '#f1f5f9', color: '#334155', fontWeight: 600 }}>
                                                <tr>
                                                    <th style={{ padding: '10px 12px', textAlign: 'left' }}>Product</th>
                                                    <th style={{ padding: '10px 8px', width: 80, textAlign: 'right' }}>Ord Qty</th>
                                                    <th style={{ padding: '10px 8px', width: 90, textAlign: 'right' }}>Recv Qty</th>
                                                    <th style={{ padding: '10px 8px', width: 90, textAlign: 'right' }}>Accept</th>
                                                    <th style={{ padding: '10px 8px', width: 90, textAlign: 'right' }}>Reject</th>
                                                    <th style={{ padding: '10px 8px', width: 90, textAlign: 'right' }}>Unit Cost</th>
                                                    <th style={{ padding: '10px 8px', width: 100 }}>Batch #</th>
                                                    <th style={{ padding: '10px 8px', width: 110 }}>Expiry Date</th>
                                                    <th style={{ padding: '10px 8px', width: 130 }}>Damage Reason</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {items.map((it, idx) => (
                                                    <tr key={it.product_id || idx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                                                        <td style={{ padding: '8px 12px', fontWeight: 600, color: '#1e293b' }}>
                                                            {it.product_name}
                                                            <div style={{ fontSize: 11, color: '#64748b', fontWeight: 400 }}>ID: {it.product_id}</div>
                                                        </td>
                                                        <td style={{ padding: '8px' }}>
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                value={it.ordered_quantity}
                                                                onChange={e => handleItemChange(idx, 'ordered_quantity', e.target.value)}
                                                                style={{ width: '100%', padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 12, textAlign: 'right', boxSizing: 'border-box' }}
                                                            />
                                                        </td>
                                                        <td style={{ padding: '8px' }}>
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                value={it.received_quantity}
                                                                onChange={e => handleItemChange(idx, 'received_quantity', e.target.value)}
                                                                style={{ width: '100%', padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 12, textAlign: 'right', boxSizing: 'border-box' }}
                                                            />
                                                        </td>
                                                        <td style={{ padding: '8px' }}>
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                value={it.accepted_quantity}
                                                                onChange={e => handleItemChange(idx, 'accepted_quantity', e.target.value)}
                                                                style={{ width: '100%', padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 12, textAlign: 'right', boxSizing: 'border-box' }}
                                                            />
                                                        </td>
                                                        <td style={{ padding: '8px' }}>
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                value={it.rejected_quantity}
                                                                onChange={e => handleItemChange(idx, 'rejected_quantity', e.target.value)}
                                                                style={{ width: '100%', padding: '6px 8px', border: Number(it.rejected_quantity) > 0 ? '1px solid #f87171' : '1px solid #cbd5e1', borderRadius: 6, fontSize: 12, textAlign: 'right', boxSizing: 'border-box' }}
                                                            />
                                                        </td>
                                                        <td style={{ padding: '8px' }}>
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                step="0.01"
                                                                value={it.unit_cost}
                                                                onChange={e => handleItemChange(idx, 'unit_cost', e.target.value)}
                                                                style={{ width: '100%', padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 12, textAlign: 'right', boxSizing: 'border-box' }}
                                                            />
                                                        </td>
                                                        <td style={{ padding: '8px' }}>
                                                            <input
                                                                type="text"
                                                                placeholder="BATCH-..."
                                                                value={it.batch_number}
                                                                onChange={e => handleItemChange(idx, 'batch_number', e.target.value)}
                                                                style={{ width: '100%', padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 12, boxSizing: 'border-box' }}
                                                            />
                                                        </td>
                                                        <td style={{ padding: '8px' }}>
                                                            <input
                                                                type="date"
                                                                min={new Date().toISOString().split('T')[0]}
                                                                value={it.expiry_date}
                                                                onChange={e => handleItemChange(idx, 'expiry_date', e.target.value)}
                                                                style={{ width: '100%', padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 12, boxSizing: 'border-box' }}
                                                            />
                                                        </td>
                                                        <td style={{ padding: '8px' }}>
                                                            <input
                                                                type="text"
                                                                placeholder={Number(it.rejected_quantity) > 0 ? "Reason required" : "Optional"}
                                                                value={it.damage_reason}
                                                                onChange={e => handleItemChange(idx, 'damage_reason', e.target.value)}
                                                                style={{
                                                                    width: '100%', padding: '6px 8px',
                                                                    border: Number(it.rejected_quantity) > 0 && !it.damage_reason.trim() ? '1px solid #ef4444' : '1px solid #cbd5e1',
                                                                    borderRadius: 6, fontSize: 12, boxSizing: 'border-box'
                                                                }}
                                                            />
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>

                            {/* Modal Footer Actions */}
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 12, paddingTop: 16, borderTop: '1px solid #e2e8f0' }}>
                                <button
                                    type="button"
                                    onClick={handleCloseCreateModal}
                                    disabled={isSubmitting}
                                    style={{
                                        padding: '10px 18px', background: '#f1f5f9', border: '1px solid #cbd5e1',
                                        borderRadius: 8, fontSize: 13, fontWeight: 600, color: '#475569', cursor: 'pointer'
                                    }}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSubmitting || isPoFullyReceived || items.length === 0}
                                    style={{
                                        padding: '10px 22px',
                                        background: (isSubmitting || isPoFullyReceived || items.length === 0) ? '#94a3b8' : '#6366f1',
                                        border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600, color: '#ffffff',
                                        cursor: (isSubmitting || isPoFullyReceived || items.length === 0) ? 'not-allowed' : 'pointer',
                                        display: 'flex', alignItems: 'center', gap: 8
                                    }}
                                    title={isPoFullyReceived ? "This Purchase Order has already been fully received." : ""}
                                >
                                    {isSubmitting ? 'Submitting GRN...' : 'Post & Inward GRN'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* VIEW GRN NOTE DETAILS MODAL (Populated dynamically via GET /api/v1/grn/{grn_id} with by-number fallback) */}
            {selectedGrn && (
                <div style={{
                    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                    backgroundColor: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(3px)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1200, padding: 16
                }}>
                    <div style={{
                        background: '#ffffff', borderRadius: 14, width: '100%', maxWidth: 860,
                        maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                        border: '1px solid #e2e8f0'
                    }}>
                        <div style={{ padding: '18px 24px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{ width: 38, height: 38, borderRadius: 8, background: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <BsTruck size={20} />
                                </div>
                                <div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                        <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#1e293b' }}>
                                            Goods Received Note
                                        </h3>
                                        {detailLoading && (
                                            <span style={{ fontSize: 11, background: '#eff6ff', color: '#2563eb', padding: '2px 8px', borderRadius: 10, display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 600 }}>
                                                <BsArrowRepeat size={12} /> Loading details...
                                            </span>
                                        )}
                                    </div>
                                    <p style={{ margin: '2px 0 0 0', fontSize: 12, color: '#64748b' }}>
                                        Status: {selectedGrn.status || 'Verified'}
                                    </p>
                                </div>
                            </div>
                            <button onClick={handleCloseDetailModal} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}>
                                <BsX size={26} />
                            </button>
                        </div>

                        {/* Modal Navigation Tabs */}
                        <div style={{
                            display: 'flex',
                            borderBottom: '1px solid #e2e8f0',
                            background: '#f8fafc',
                            padding: '0 24px',
                            gap: 12
                        }}>
                            <button
                                type="button"
                                onClick={() => setDetailTab('details')}
                                style={{
                                    padding: '12px 16px',
                                    background: 'none',
                                    border: 'none',
                                    borderBottom: detailTab === 'details' ? '2px solid #6366f1' : '2px solid transparent',
                                    color: detailTab === 'details' ? '#4f46e5' : '#64748b',
                                    fontWeight: detailTab === 'details' ? 700 : 600,
                                    fontSize: 13,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 6
                                }}
                            >
                                <BsEye size={14} /> Overview & Line Items
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setDetailTab('history');
                                    const rawId = selectedGrn.id ?? selectedGrn.grn_id;
                                    if (rawId && (!historyData || historyGrnId !== Number(rawId))) {
                                        fetchGrnHistory(rawId, selectedGrn);
                                    }
                                }}
                                style={{
                                    padding: '12px 16px',
                                    background: 'none',
                                    border: 'none',
                                    borderBottom: detailTab === 'history' ? '2px solid #6366f1' : '2px solid transparent',
                                    color: detailTab === 'history' ? '#4f46e5' : '#64748b',
                                    fontWeight: detailTab === 'history' ? 700 : 600,
                                    fontSize: 13,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 6
                                }}
                            >
                                <BsClockHistory size={14} /> History & Timeline
                                {historyLoading && (
                                    <span style={{ fontSize: 10.5, background: '#eff6ff', color: '#2563eb', padding: '1px 6px', borderRadius: 8, fontWeight: 700 }}>
                                        Loading...
                                    </span>
                                )}
                            </button>
                        </div>

                        <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
                            {receiveGrnError && (
                                <div style={{
                                    padding: '10px 14px', background: '#fef2f2', border: '1px solid #fecaca',
                                    borderRadius: 8, color: '#dc2626', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <BsExclamationTriangle size={16} style={{ color: '#dc2626', flexShrink: 0 }} />
                                        <span><strong>Error:</strong> {receiveGrnError}</span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setReceiveGrnError(null)}
                                        style={{ background: 'transparent', color: '#dc2626', border: 'none', cursor: 'pointer', padding: 2 }}
                                    >
                                        <BsX size={18} />
                                    </button>
                                </div>
                            )}

                            {receiveGrnSuccess && (
                                <div style={{
                                    padding: '10px 14px', background: '#ecfdf5', border: '1px solid #a7f3d0',
                                    borderRadius: 8, color: '#065f46', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <BsCheckCircle size={16} style={{ color: '#059669', flexShrink: 0 }} />
                                        <span><strong>Received:</strong> {receiveGrnSuccess}</span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setReceiveGrnSuccess(null)}
                                        style={{ background: 'transparent', color: '#065f46', border: 'none', cursor: 'pointer', padding: 2 }}
                                    >
                                        <BsX size={18} />
                                    </button>
                                </div>
                            )}

                            {rejectGrnSuccess && (
                                <div style={{
                                    padding: '10px 14px', background: '#ecfdf5', border: '1px solid #a7f3d0',
                                    borderRadius: 8, color: '#065f46', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <BsCheckCircle size={16} style={{ color: '#059669', flexShrink: 0 }} />
                                        <span><strong>Rejected:</strong> {rejectGrnSuccess}</span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setRejectGrnSuccess(null)}
                                        style={{ background: 'transparent', color: '#065f46', border: 'none', cursor: 'pointer', padding: 2 }}
                                    >
                                        <BsX size={18} />
                                    </button>
                                </div>
                            )}

                            {rejectGrnError && (
                                <div style={{
                                    padding: '10px 14px', background: '#fef2f2', border: '1px solid #fecaca',
                                    borderRadius: 8, color: '#dc2626', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <BsExclamationTriangle size={16} style={{ color: '#dc2626', flexShrink: 0 }} />
                                        <span><strong>Error:</strong> {rejectGrnError}</span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setRejectGrnError(null)}
                                        style={{ background: 'transparent', color: '#dc2626', border: 'none', cursor: 'pointer', padding: 2 }}
                                    >
                                        <BsX size={18} />
                                    </button>
                                </div>
                            )}

                            {pdfDownloadSuccess && (
                                <div style={{
                                    padding: '10px 14px', background: '#ecfdf5', border: '1px solid #a7f3d0',
                                    borderRadius: 8, color: '#065f46', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <BsCheckCircle size={16} style={{ color: '#059669', flexShrink: 0 }} />
                                        <span><strong>Downloaded:</strong> {pdfDownloadSuccess}</span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setPdfDownloadSuccess(null)}
                                        style={{ background: 'transparent', color: '#065f46', border: 'none', cursor: 'pointer', padding: 2 }}
                                    >
                                        <BsX size={18} />
                                    </button>
                                </div>
                            )}

                            {pdfDownloadError && (
                                <div style={{
                                    padding: '10px 14px', background: '#fef2f2', border: '1px solid #fecaca',
                                    borderRadius: 8, color: '#dc2626', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <BsExclamationTriangle size={16} style={{ color: '#dc2626', flexShrink: 0 }} />
                                        <span><strong>PDF Download Error:</strong> {pdfDownloadError}</span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setPdfDownloadError(null)}
                                        style={{ background: 'transparent', color: '#dc2626', border: 'none', cursor: 'pointer', padding: 2 }}
                                    >
                                        <BsX size={18} />
                                    </button>
                                </div>
                            )}

                            {printSlipError && (
                                <div style={{
                                    padding: '10px 14px', background: '#fef2f2', border: '1px solid #fecaca',
                                    borderRadius: 8, color: '#dc2626', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <BsExclamationTriangle size={16} style={{ color: '#dc2626', flexShrink: 0 }} />
                                        <span><strong>Print Slip Error:</strong> {printSlipError}</span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setPrintSlipError(null)}
                                        style={{ background: 'transparent', color: '#dc2626', border: 'none', cursor: 'pointer', padding: 2 }}
                                    >
                                        <BsX size={18} />
                                    </button>
                                </div>
                            )}

                            {detailTab === 'details' ? (
                                <>
                                    {/* API Error Banner with Retry */}
                                    {detailError && (
                                        <div style={{
                                            padding: '12px 16px', background: '#fef2f2', border: '1px solid #fecaca',
                                            borderRadius: 8, color: '#dc2626', fontSize: 13, display: 'flex',
                                            justifyContent: 'space-between', alignItems: 'center'
                                        }}>
                                            <span><strong>Error loading details:</strong> {detailError}</span>
                                            <button
                                                type="button"
                                                onClick={handleRetryDetail}
                                                style={{ background: '#dc2626', color: '#fff', border: 'none', padding: '5px 12px', borderRadius: 6, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}
                                            >
                                                Retry
                                            </button>
                                        </div>
                                    )}

                                    {/* GRN Overview Attributes Grid */}
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12, background: '#f8fafc', padding: 14, borderRadius: 8, border: '1px solid #f1f5f9' }}>
                                        <div><span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>GRN #</span><strong>{selectedGrn.grn_number || (selectedGrn.id ? `GRN-${selectedGrn.id}` : '—')}</strong></div>
                                        <div><span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>System ID</span><strong>{selectedGrn.id != null ? `#${selectedGrn.id}` : '—'}</strong></div>
                                        <div>
                                            <span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>PO Reference</span>
                                            <strong>{selectedGrn.purchase_order_number || (selectedGrn.purchase_order_id ? `PO-${selectedGrn.purchase_order_id}` : '—')}</strong>
                                            {selectedGrn.purchase_order_id != null && <span style={{ fontSize: 10.5, color: '#94a3b8', display: 'block' }}>ID: #{selectedGrn.purchase_order_id}</span>}
                                        </div>
                                        <div>
                                            <span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>Supplier</span>
                                            <strong>{selectedGrn.supplier_name || selectedGrn.supplier?.name || '—'}</strong>
                                            {selectedGrn.supplier_id != null && <span style={{ fontSize: 10.5, color: '#94a3b8', display: 'block' }}>ID: #{selectedGrn.supplier_id}</span>}
                                        </div>
                                        <div>
                                            <span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>Warehouse</span>
                                            <strong>{selectedGrn.warehouse_name || selectedGrn.warehouse?.name || (selectedGrn.warehouse_id ? `WH #${selectedGrn.warehouse_id}` : '—')}</strong>
                                            {selectedGrn.warehouse_id != null && <span style={{ fontSize: 10.5, color: '#94a3b8', display: 'block' }}>ID: #{selectedGrn.warehouse_id}</span>}
                                        </div>
                                        <div>
                                            <span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>Store</span>
                                            <strong>{selectedGrn.store_name || selectedGrn.store?.name || (selectedGrn.store_id ? `Store #${selectedGrn.store_id}` : '—')}</strong>
                                            {selectedGrn.store_id != null && <span style={{ fontSize: 10.5, color: '#94a3b8', display: 'block' }}>ID: #{selectedGrn.store_id}</span>}
                                        </div>
                                        <div><span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>Status</span><div>{renderStatusBadge(selectedGrn.status)}</div></div>
                                        <div><span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>Invoice Number</span><strong>{selectedGrn.invoice_number || '—'}</strong></div>
                                        <div><span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>Invoice Date</span><strong>{formatGrnDate(selectedGrn.invoice_date)}</strong></div>
                                        <div><span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>Transporter</span><strong>{selectedGrn.transporter_name || '—'}</strong></div>
                                        <div><span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>Vehicle #</span><strong>{selectedGrn.vehicle_number || '—'}</strong></div>
                                        <div><span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>Created By</span><strong>{selectedGrn.created_by_name || '—'}</strong></div>
                                        <div><span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>Received By</span><strong>{selectedGrn.received_by_name || '—'}</strong></div>
                                        <div><span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>Total Items Count</span><strong>{selectedGrn.total_items_count ?? (Array.isArray(selectedGrn.items) ? selectedGrn.items.length : 0)} items</strong></div>
                                        <div><span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>Ordered Quantity</span><strong>{selectedGrn.total_ordered_quantity ?? 0} pcs</strong></div>
                                        <div><span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>Received Quantity</span><strong style={{ color: '#059669' }}>{selectedGrn.total_received_quantity ?? 0} pcs</strong></div>
                                        <div><span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>Accepted Quantity</span><strong style={{ color: '#059669' }}>{selectedGrn.total_accepted_quantity != null ? `${selectedGrn.total_accepted_quantity} pcs` : '—'}</strong></div>
                                        <div><span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>Rejected Quantity</span><strong style={{ color: Number(selectedGrn.total_rejected_quantity) > 0 ? '#dc2626' : '#64748b' }}>{selectedGrn.total_rejected_quantity ?? 0} pcs</strong></div>
                                        <div><span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>Total Cost Value</span><strong>{selectedGrn.total_cost_value != null ? `₹${Number(selectedGrn.total_cost_value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '₹0.00'}</strong></div>
                                        <div><span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>Received At</span><strong>{formatGrnDate(selectedGrn.received_at, true)}</strong></div>
                                        <div><span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>Created At</span><strong>{formatGrnDate(selectedGrn.created_at, true)}</strong></div>
                                        <div><span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>Updated At</span><strong>{formatGrnDate(selectedGrn.updated_at, true)}</strong></div>
                                        <div style={{ gridColumn: '1 / -1' }}><span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>Remarks</span><strong>{selectedGrn.remarks || '—'}</strong></div>
                                        {selectedGrn.rejection_reason && (
                                            <div style={{ gridColumn: '1 / -1', background: '#fef2f2', padding: '8px 12px', borderRadius: 6, border: '1px solid #fecaca' }}>
                                                <span style={{ fontSize: 11, color: '#dc2626', display: 'block', fontWeight: 600 }}>Rejection Reason</span>
                                                <strong style={{ color: '#dc2626' }}>{selectedGrn.rejection_reason}</strong>
                                            </div>
                                        )}
                                    </div>

                                    {/* Itemized Received Breakdown */}
                                    <div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                            <h4 style={{ margin: 0, fontSize: 13, fontWeight: 700, color: '#1e293b' }}>Received Items Breakdown</h4>
                                            <span style={{ fontSize: 11, color: '#64748b' }}>
                                                {Array.isArray(selectedGrn.items) ? `${selectedGrn.items.length} items recorded` : '0 items'}
                                            </span>
                                        </div>
                                        {Array.isArray(selectedGrn.items) && selectedGrn.items.length > 0 ? (
                                            <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: 8 }}>
                                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                                                    <thead style={{ background: '#f1f5f9', fontWeight: 600, color: '#475569' }}>
                                                        <tr>
                                                            <th style={{ padding: '8px 10px', textAlign: 'left' }}>Product</th>
                                                            <th style={{ padding: '8px 10px', textAlign: 'left' }}>SKU</th>
                                                            <th style={{ padding: '8px 10px', textAlign: 'right' }}>Ordered</th>
                                                            <th style={{ padding: '8px 10px', textAlign: 'right' }}>Received</th>
                                                            <th style={{ padding: '8px 10px', textAlign: 'right' }}>Accepted</th>
                                                            <th style={{ padding: '8px 10px', textAlign: 'right' }}>Rejected</th>
                                                            <th style={{ padding: '8px 10px', textAlign: 'right' }}>Unit Cost</th>
                                                            <th style={{ padding: '8px 10px', textAlign: 'center' }}>Batch</th>
                                                            <th style={{ padding: '8px 10px', textAlign: 'center' }}>Expiry</th>
                                                            <th style={{ padding: '8px 10px', textAlign: 'left' }}>Remarks</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {selectedGrn.items.map((it, idx) => {
                                                            const prodName = it.product_name || (it.product_id != null ? `Product #${it.product_id}` : '—');
                                                            const prodSku = it.product_sku || '—';
                                                            const ordQty = it.ordered_quantity != null ? String(it.ordered_quantity) : '—';
                                                            const recQty = it.received_quantity != null ? String(it.received_quantity) : '—';
                                                            const accQty = it.accepted_quantity != null ? String(it.accepted_quantity) : '—';
                                                            const rejQty = it.rejected_quantity != null ? String(it.rejected_quantity) : '0';
                                                            const costFormatted = it.unit_cost != null ? `₹${Number(it.unit_cost || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—';
                                                            const batchNo = it.batch_number || '—';
                                                            const expDate = formatGrnDate(it.expiry_date);
                                                            const itemRemarks = it.remarks || '—';

                                                            return (
                                                                <tr key={it.id || idx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                                                                    <td style={{ padding: '8px 10px', fontWeight: 600 }}>
                                                                        <div>{prodName}</div>
                                                                        {it.product_id != null && <div style={{ fontSize: 10.5, color: '#94a3b8', fontWeight: 400 }}>ID: #{it.product_id}</div>}
                                                                    </td>
                                                                    <td style={{ padding: '8px 10px', color: '#475569', fontSize: 11.5 }}>{prodSku}</td>
                                                                    <td style={{ padding: '8px 10px', textAlign: 'right' }}>{ordQty}</td>
                                                                    <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 600, color: '#059669' }}>{recQty}</td>
                                                                    <td style={{ padding: '8px 10px', textAlign: 'right' }}>{accQty}</td>
                                                                    <td style={{ padding: '8px 10px', textAlign: 'right', color: Number(it.rejected_quantity) > 0 ? '#dc2626' : '#475569' }}>
                                                                        {rejQty}
                                                                        {it.damage_reason ? ` (${it.damage_reason})` : ''}
                                                                    </td>
                                                                    <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 600 }}>{costFormatted}</td>
                                                                    <td style={{ padding: '8px 10px', textAlign: 'center' }}>{batchNo}</td>
                                                                    <td style={{ padding: '8px 10px', textAlign: 'center' }}>{expDate}</td>
                                                                    <td style={{ padding: '8px 10px', color: '#64748b', fontSize: 11.5 }}>{itemRemarks}</td>
                                                                </tr>
                                                            );
                                                        })}
                                                    </tbody>
                                                </table>
                                            </div>
                                        ) : (
                                            <p style={{ margin: 0, fontSize: 13, color: '#64748b', textAlign: 'center', padding: '16px 0', background: '#f8fafc', borderRadius: 8 }}>
                                                No itemized breakdown recorded on this note.
                                            </p>
                                        )}
                                    </div>
                                </>
                            ) : (
                                /* History & Audit Timeline View */
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                                    {/* History Meta Overview */}
                                    <div style={{
                                        background: '#f8fafc',
                                        border: '1px solid #e2e8f0',
                                        borderRadius: 10,
                                        padding: '16px 18px',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: 12
                                    }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                                            <div>
                                                <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#1e293b' }}>
                                                    GRN Audit & Lifecycle History
                                                </h4>
                                                <p style={{ margin: '2px 0 0 0', fontSize: 12, color: '#64748b' }}>
                                                    Chronological record of status transitions, inwarding actions, and operator details
                                                </p>
                                            </div>
                                        </div>

                                        {/* Overview Metadata Grid */}
                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, paddingTop: 6, borderTop: '1px solid #edf2f7' }}>
                                            <div>
                                                <span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>GRN Number</span>
                                                <strong>{historyData?.grn_number || selectedGrn.grn_number || (selectedGrn.id ? `GRN-${selectedGrn.id}` : '—')}</strong>
                                            </div>
                                            <div>
                                                <span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>Current Status</span>
                                                <div>{renderStatusBadge(historyData?.status || selectedGrn.status)}</div>
                                            </div>
                                            <div>
                                                <span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>Created Date</span>
                                                <strong>{formatGrnDate(historyData?.created_at || selectedGrn.created_at, true)}</strong>
                                            </div>
                                            <div>
                                                <span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>Received At</span>
                                                <strong>{(historyData?.received_at || selectedGrn.received_at) ? formatGrnDate(historyData?.received_at || selectedGrn.received_at, true) : 'N/A'}</strong>
                                            </div>
                                            <div>
                                                <span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>Updated At</span>
                                                <strong>{(historyData?.updated_at || selectedGrn.updated_at) ? formatGrnDate(historyData?.updated_at || selectedGrn.updated_at, true) : 'N/A'}</strong>
                                            </div>
                                            <div>
                                                <span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>Created By</span>
                                                <strong>{historyData?.created_by_name || selectedGrn.created_by_name || 'N/A'}</strong>
                                            </div>
                                            <div>
                                                <span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>Received By</span>
                                                <strong>{historyData?.received_by_name || selectedGrn.received_by_name || 'N/A'}</strong>
                                            </div>
                                            <div>
                                                <span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>Rejection Reason</span>
                                                <strong>{historyData?.rejection_reason || selectedGrn.rejection_reason || 'N/A'}</strong>
                                            </div>
                                        </div>

                                        {(historyData?.rejection_reason || selectedGrn.rejection_reason) && (
                                            <div style={{
                                                background: '#fef2f2',
                                                border: '1px solid #fecaca',
                                                borderRadius: 6,
                                                padding: '8px 12px',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 8,
                                                color: '#dc2626',
                                                fontSize: 12.5
                                            }}>
                                                <BsExclamationTriangle size={15} style={{ flexShrink: 0 }} />
                                                <div>
                                                    <strong>Rejection Reason:</strong> {historyData?.rejection_reason || selectedGrn.rejection_reason}
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* History Error Banner */}
                                    {historyError && (
                                        <div style={{
                                            padding: '12px 16px', background: '#fef2f2', border: '1px solid #fecaca',
                                            borderRadius: 8, color: '#dc2626', fontSize: 13, display: 'flex',
                                            justifyContent: 'space-between', alignItems: 'center'
                                        }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                <BsExclamationTriangle size={16} style={{ flexShrink: 0 }} />
                                                <span><strong>Error loading history:</strong> {historyError}</span>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const rawId = selectedGrn.id ?? selectedGrn.grn_id;
                                                    fetchGrnHistory(rawId, selectedGrn);
                                                }}
                                                style={{ background: '#dc2626', color: '#fff', border: 'none', padding: '5px 12px', borderRadius: 6, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}
                                            >
                                                Retry
                                            </button>
                                        </div>
                                    )}

                                    {/* History Loading Indicator */}
                                    {historyLoading && !historyData && (
                                        <div style={{ padding: '48px 20px', textAlign: 'center', color: '#64748b' }}>
                                            <BsClockHistory size={26} style={{ animation: 'spin 1.5s linear infinite', color: '#6366f1', marginBottom: 10 }} />
                                            <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: '#374151' }}>Loading GRN history & event timeline...</p>
                                            <p style={{ margin: '4px 0 0 0', fontSize: 12, color: '#9ca3af' }}>Fetching audit records from backend API</p>
                                        </div>
                                    )}

                                    {/* Empty Timeline Fallback */}
                                    {!historyLoading && !historyError && (!historyData?.timeline || historyData.timeline.length === 0) && (
                                        <div style={{ padding: '36px 20px', textAlign: 'center', background: '#f8fafc', borderRadius: 8, border: '1px dashed #cbd5e1' }}>
                                            <BsClockHistory size={30} style={{ color: '#94a3b8', marginBottom: 10 }} />
                                            <p style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#374151' }}>
                                                No history events available for this GRN.
                                            </p>
                                            <p style={{ margin: '4px 0 0 0', fontSize: 12, color: '#64748b' }}>
                                                Events will appear here as the GRN progresses through creation, quality checks, and inventory inwarding.
                                            </p>
                                        </div>
                                    )}

                                    {/* Vertical Event Timeline */}
                                    {Array.isArray(historyData?.timeline) && historyData.timeline.length > 0 && (
                                        <div style={{ padding: '8px 4px 16px 4px' }}>
                                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                                                {([...historyData.timeline].sort((a, b) => {
                                                    const tA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
                                                    const tB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
                                                    return tA - tB;
                                                })).map((item, idx, arr) => {
                                                    const eventStr = String(item.event || '').toLowerCase();
                                                    let badgeBg = '#eef2ff';
                                                    let badgeColor = '#4f46e5';
                                                    let badgeBorder = '#c7d2fe';
                                                    let icon = <BsClockHistory size={15} />;

                                                    if (eventStr.includes('received') || eventStr.includes('inward')) {
                                                        badgeBg = '#ecfdf5';
                                                        badgeColor = '#059669';
                                                        badgeBorder = '#a7f3d0';
                                                        icon = <BsCheckCircleFill size={15} />;
                                                    } else if (eventStr.includes('reject')) {
                                                        badgeBg = '#fef2f2';
                                                        badgeColor = '#dc2626';
                                                        badgeBorder = '#fecaca';
                                                        icon = <BsXCircleFill size={15} />;
                                                    } else if (eventStr.includes('qc') || eventStr.includes('quality')) {
                                                        badgeBg = '#eff6ff';
                                                        badgeColor = '#2563eb';
                                                        badgeBorder = '#bfdbfe';
                                                        icon = <BsShieldLock size={15} />;
                                                    } else if (eventStr.includes('creat') || eventStr.includes('init')) {
                                                        badgeBg = '#eef2ff';
                                                        badgeColor = '#4f46e5';
                                                        badgeBorder = '#c7d2fe';
                                                        icon = <BsPlus size={18} />;
                                                    }

                                                    return (
                                                        <div key={idx} style={{ display: 'flex', gap: 16, position: 'relative' }}>
                                                            {/* Vertical Connector Line */}
                                                            {idx < arr.length - 1 && (
                                                                <div style={{
                                                                    position: 'absolute',
                                                                    left: 17,
                                                                    top: 36,
                                                                    bottom: -8,
                                                                    width: 2,
                                                                    background: '#e2e8f0',
                                                                    zIndex: 0
                                                                }} />
                                                            )}

                                                            {/* Icon Circle */}
                                                            <div style={{
                                                                width: 36,
                                                                height: 36,
                                                                borderRadius: '50%',
                                                                background: badgeBg,
                                                                color: badgeColor,
                                                                border: `2px solid ${badgeBorder}`,
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                flexShrink: 0,
                                                                zIndex: 1,
                                                                boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
                                                            }}>
                                                                {icon}
                                                            </div>

                                                            {/* Event Card */}
                                                            <div style={{
                                                                flex: 1,
                                                                background: '#ffffff',
                                                                border: '1px solid #e2e8f0',
                                                                borderRadius: 10,
                                                                padding: '14px 18px',
                                                                marginBottom: 16,
                                                                boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
                                                            }}>
                                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
                                                                    <h5 style={{ margin: 0, fontSize: 13.5, fontWeight: 700, color: '#1e293b' }}>
                                                                        {item.event || 'System Event'}
                                                                    </h5>
                                                                    <span style={{ fontSize: 11.5, color: '#64748b', fontWeight: 500, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                                                        <BsClockHistory size={11} /> {formatGrnDate(item.timestamp, true)}
                                                                    </span>
                                                                </div>

                                                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#475569', marginBottom: 8 }}>
                                                                    <span style={{ fontWeight: 600, color: '#64748b' }}>Performed By:</span>
                                                                    <span style={{
                                                                        background: '#f1f5f9',
                                                                        color: '#334155',
                                                                        padding: '2px 8px',
                                                                        borderRadius: 4,
                                                                        fontWeight: 600,
                                                                        fontSize: 11.5
                                                                    }}>
                                                                        {item.performed_by || 'System Operator'}
                                                                    </span>
                                                                </div>

                                                                {item.details && (
                                                                    <div style={{
                                                                        fontSize: 12.5,
                                                                        color: '#334155',
                                                                        background: '#f8fafc',
                                                                        padding: '10px 14px',
                                                                        borderRadius: 6,
                                                                        border: '1px solid #f1f5f9',
                                                                        wordBreak: 'break-word',
                                                                        lineHeight: 1.5
                                                                    }}>
                                                                        {item.details}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {(() => {
                                const modalGrnId = selectedGrn.id ?? selectedGrn.grn_id;
                                const modalGrnStatus = selectedGrn.status ?? selectedGrn.grn_status ?? '';
                                const modalEligible = isGrnReceiveEligible(modalGrnStatus);
                                const isModalDisabled = !modalEligible || Boolean(receivingGrnId);

                                console.log("GRN Receive Debug:", {
                                    id: modalGrnId,
                                    status: modalGrnStatus,
                                    eligible: modalEligible,
                                    receivingGrnId,
                                    disabled: isModalDisabled
                                });
                                return null;
                            })()}

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                    <button
                                        type="button"
                                        onClick={() => handleDownloadPdf(selectedGrn)}
                                        disabled={downloadingPdfGrnId === (selectedGrn.id ?? selectedGrn.grn_id)}
                                        title={`Download PDF for ${selectedGrn.grn_number || (selectedGrn.id ? `GRN-${selectedGrn.id}` : 'this GRN')}`}
                                        style={{
                                            padding: '8px 16px',
                                            background: '#f8fafc',
                                            color: '#1e293b',
                                            border: '1px solid #cbd5e1',
                                            borderRadius: 6,
                                            fontSize: 13,
                                            fontWeight: 600,
                                            cursor: downloadingPdfGrnId === (selectedGrn.id ?? selectedGrn.grn_id) ? 'not-allowed' : 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 6
                                        }}
                                    >
                                        <BsDownload size={14} /> {downloadingPdfGrnId === (selectedGrn.id ?? selectedGrn.grn_id) ? 'Downloading PDF...' : 'Download PDF'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleOpenPrintSlip(selectedGrn)}
                                        disabled={fetchingSlipGrnId === (selectedGrn.id ?? selectedGrn.grn_id)}
                                        title={`Open Print Slip for ${selectedGrn.grn_number || (selectedGrn.id ? `GRN-${selectedGrn.id}` : 'this GRN')}`}
                                        style={{
                                            padding: '8px 16px',
                                            background: '#f8fafc',
                                            color: '#1e293b',
                                            border: '1px solid #cbd5e1',
                                            borderRadius: 6,
                                            fontSize: 13,
                                            fontWeight: 600,
                                            cursor: fetchingSlipGrnId === (selectedGrn.id ?? selectedGrn.grn_id) ? 'not-allowed' : 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 6
                                        }}
                                    >
                                        <BsPrinter size={14} /> {fetchingSlipGrnId === (selectedGrn.id ?? selectedGrn.grn_id) ? 'Loading Slip...' : 'Print Slip'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleOpenEditGrnModal(selectedGrn)}
                                        disabled={isGrnReceived(selectedGrn.status ?? selectedGrn.grn_status) || editGrnSubmitting}
                                        title={isGrnReceived(selectedGrn.status ?? selectedGrn.grn_status) ? "Cannot update a GRN that has already been received" : "Edit GRN Details"}
                                        style={{
                                            padding: '8px 16px',
                                            background: isGrnReceived(selectedGrn.status ?? selectedGrn.grn_status) ? '#f1f5f9' : '#ffffff',
                                            color: isGrnReceived(selectedGrn.status ?? selectedGrn.grn_status) ? '#94a3b8' : '#334155',
                                            border: '1px solid #cbd5e1',
                                            borderRadius: 6,
                                            fontSize: 13,
                                            fontWeight: 600,
                                            cursor: (isGrnReceived(selectedGrn.status ?? selectedGrn.grn_status) || editGrnSubmitting) ? 'not-allowed' : 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 6,
                                            opacity: isGrnReceived(selectedGrn.status ?? selectedGrn.grn_status) ? 0.6 : 1
                                        }}
                                    >
                                        <BsPencilFill size={13} /> Edit GRN
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleOpenQcModal(selectedGrn)}
                                        disabled={!isGrnQcEligible(selectedGrn.status ?? selectedGrn.grn_status)}
                                        title={!isGrnQcEligible(selectedGrn.status ?? selectedGrn.grn_status) ? "Quality check can only be performed on pending GRN records" : "Perform Quality Check"}
                                        style={{
                                            padding: '8px 16px',
                                            background: !isGrnQcEligible(selectedGrn.status ?? selectedGrn.grn_status) ? '#f1f5f9' : '#4f46e5',
                                            color: !isGrnQcEligible(selectedGrn.status ?? selectedGrn.grn_status) ? '#94a3b8' : '#ffffff',
                                            border: 'none',
                                            borderRadius: 6,
                                            fontSize: 13,
                                            fontWeight: 600,
                                            cursor: !isGrnQcEligible(selectedGrn.status ?? selectedGrn.grn_status) ? 'not-allowed' : 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 6,
                                            opacity: !isGrnQcEligible(selectedGrn.status ?? selectedGrn.grn_status) ? 0.6 : 1
                                        }}
                                    >
                                        <BsShieldLock size={14} /> Quality Check
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            console.log('[GRN Receive Button Click] Clicked Receive in GRN Detail Modal:', selectedGrn);
                                            handleReceiveGrn(selectedGrn);
                                        }}
                                        disabled={!isGrnReceiveEligible(selectedGrn.status ?? selectedGrn.grn_status) || Boolean(receivingGrnId)}
                                        title={!isGrnReceiveEligible(selectedGrn.status ?? selectedGrn.grn_status) ? (isGrnReceived(selectedGrn.status ?? selectedGrn.grn_status) ? "This GRN has already been received and inventory has been updated" : "Cannot receive a rejected GRN") : "Receive items into inventory"}
                                        style={{
                                            padding: '8px 16px',
                                            background: !isGrnReceiveEligible(selectedGrn.status ?? selectedGrn.grn_status) ? '#f1f5f9' : '#059669',
                                            color: !isGrnReceiveEligible(selectedGrn.status ?? selectedGrn.grn_status) ? '#94a3b8' : '#ffffff',
                                            border: 'none',
                                            borderRadius: 6,
                                            fontSize: 13,
                                            fontWeight: 600,
                                            cursor: (!isGrnReceiveEligible(selectedGrn.status ?? selectedGrn.grn_status) || Boolean(receivingGrnId)) ? 'not-allowed' : 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 6,
                                            opacity: !isGrnReceiveEligible(selectedGrn.status ?? selectedGrn.grn_status) ? 0.6 : 1
                                        }}
                                    >
                                        <BsBoxSeam size={14} /> {receivingGrnId === (selectedGrn.id ?? selectedGrn.grn_id) ? 'Receiving...' : 'Receive GRN'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleRequestRejectGrn(selectedGrn)}
                                        disabled={!isGrnRejectEligible(selectedGrn.status ?? selectedGrn.grn_status) || Boolean(rejectingGrnId)}
                                        title={!isGrnRejectEligible(selectedGrn.status ?? selectedGrn.grn_status) ? (isGrnReceived(selectedGrn.status ?? selectedGrn.grn_status) ? "Cannot reject a GRN that has already been received into inventory" : "This GRN has already been rejected") : "Reject this Goods Received Note"}
                                        style={{
                                            padding: '8px 16px',
                                            background: !isGrnRejectEligible(selectedGrn.status ?? selectedGrn.grn_status) ? '#f1f5f9' : '#dc2626',
                                            color: !isGrnRejectEligible(selectedGrn.status ?? selectedGrn.grn_status) ? '#94a3b8' : '#ffffff',
                                            border: 'none',
                                            borderRadius: 6,
                                            fontSize: 13,
                                            fontWeight: 600,
                                            cursor: (!isGrnRejectEligible(selectedGrn.status ?? selectedGrn.grn_status) || Boolean(rejectingGrnId)) ? 'not-allowed' : 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 6,
                                            opacity: !isGrnRejectEligible(selectedGrn.status ?? selectedGrn.grn_status) ? 0.6 : 1
                                        }}
                                    >
                                        <BsXCircle size={14} /> {rejectingGrnId === (selectedGrn.id ?? selectedGrn.grn_id) ? 'Rejecting...' : 'Reject GRN'}
                                    </button>
                                </div>
                                <button
                                    type="button"
                                    onClick={handleCloseDetailModal}
                                    style={{ padding: '8px 18px', background: '#6366f1', color: '#fff', border: 'none', borderRadius: 6, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
                                >
                                    Close Note
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* QUALITY CHECK (QC) MODAL */}
            {isQcModalOpen && qcGrn && (
                <div style={{
                    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                    backgroundColor: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(3px)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1220, padding: 16
                }}>
                    <div style={{
                        background: '#ffffff', borderRadius: 14, width: '100%', maxWidth: 960,
                        maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                        border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column'
                    }}>
                        {/* Header */}
                        <div style={{
                            padding: '18px 24px', borderBottom: '1px solid #e2e8f0',
                            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                            position: 'sticky', top: 0, background: '#fff', zIndex: 10
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{
                                    width: 38, height: 38, borderRadius: 8, background: '#e0e7ff',
                                    color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center'
                                }}>
                                    <BsShieldLock size={20} />
                                </div>
                                <div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                        <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#1e293b' }}>
                                            Quality Check: {qcGrn.grn_number || (qcGrn.id ? `GRN-${qcGrn.id}` : 'Note')}
                                        </h3>
                                        <span style={{ fontSize: 11, background: '#fef3c7', color: '#b45309', padding: '2px 8px', borderRadius: 10, fontWeight: 600 }}>
                                            Status: {qcGrn.status || 'Pending'}
                                        </span>
                                    </div>
                                    <p style={{ margin: '2px 0 0 0', fontSize: 12, color: '#64748b' }}>
                                        Inspect incoming shipment items, approve accepted stock, specify rejected quantities with reasons, and assign batch / expiry.
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={handleCloseQcModal}
                                disabled={qcSubmitting}
                                style={{
                                    background: 'none', border: 'none', cursor: qcSubmitting ? 'not-allowed' : 'pointer',
                                    color: '#94a3b8', padding: 4
                                }}
                            >
                                <BsX size={26} />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
                            {/* Error Banner */}
                            {qcError && (
                                <div style={{
                                    padding: '12px 16px', background: '#fef2f2', border: '1px solid #fecaca',
                                    borderRadius: 8, color: '#dc2626', fontSize: 13, display: 'flex', alignItems: 'flex-start', gap: 8
                                }}>
                                    <BsExclamationTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                                    <div style={{ flex: 1, wordBreak: 'break-word', fontWeight: 600 }}>
                                        {qcError}
                                    </div>
                                </div>
                            )}

                            {/* Shipment Context Cards */}
                            <div style={{
                                display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                                gap: 12, background: '#f8fafc', padding: 14, borderRadius: 8, border: '1px solid #f1f5f9', fontSize: 12
                            }}>
                                <div>
                                    <span style={{ color: '#64748b', display: 'block', fontSize: 11 }}>PO Reference</span>
                                    <strong>{qcGrn.purchase_order_number || (qcGrn.purchase_order_id ? `PO-${qcGrn.purchase_order_id}` : '—')}</strong>
                                </div>
                                <div>
                                    <span style={{ color: '#64748b', display: 'block', fontSize: 11 }}>Supplier</span>
                                    <strong>{qcGrn.supplier_name || '—'}</strong>
                                </div>
                                <div>
                                    <span style={{ color: '#64748b', display: 'block', fontSize: 11 }}>Receiving Warehouse</span>
                                    <strong>{qcGrn.warehouse_name || '—'}</strong>
                                </div>
                                <div>
                                    <span style={{ color: '#64748b', display: 'block', fontSize: 11 }}>Store</span>
                                    <strong>{qcGrn.store_name || '—'}</strong>
                                </div>
                            </div>

                            {/* Line Items Table */}
                            <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                    <h4 style={{ margin: 0, fontSize: 13.5, fontWeight: 700, color: '#334155' }}>
                                        Line Items to Inspect ({qcItems.length})
                                    </h4>
                                    <span style={{ fontSize: 11, color: '#64748b' }}>
                                        Item ID maps to backend GRN Item ID
                                    </span>
                                </div>

                                {qcLoadingItems ? (
                                    <div style={{ padding: '36px 20px', textAlign: 'center', color: '#6b7280', fontSize: 13 }}>
                                        <BsClockHistory size={20} style={{ animation: 'spin 1.5s linear infinite', marginBottom: 6, color: '#6366f1' }} />
                                        <p style={{ margin: 0 }}>Loading line item details from backend...</p>
                                    </div>
                                ) : qcItems.length === 0 ? (
                                    <div style={{ padding: '24px', textAlign: 'center', background: '#f8fafc', borderRadius: 8, color: '#64748b', fontSize: 13 }}>
                                        No line items found for Quality Check on this note.
                                    </div>
                                ) : (
                                    <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: 8 }}>
                                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12 }}>
                                            <thead style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 600 }}>
                                                <tr>
                                                    <th style={{ padding: '10px 12px' }}>Product</th>
                                                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Recv Qty</th>
                                                    <th style={{ padding: '10px 12px', width: 100 }}>Accepted *</th>
                                                    <th style={{ padding: '10px 12px', width: 100 }}>Rejected</th>
                                                    <th style={{ padding: '10px 12px', minWidth: 150 }}>Damage Reason</th>
                                                    <th style={{ padding: '10px 12px', width: 110 }}>Batch #</th>
                                                    <th style={{ padding: '10px 12px', width: 125 }}>Expiry Date</th>
                                                    <th style={{ padding: '10px 12px', minWidth: 130 }}>Item Remarks</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {qcItems.map((it, idx) => {
                                                    const recQty = Number(it.received_quantity ?? 0);
                                                    const accQty = Number(it.accepted_quantity ?? 0);
                                                    const rejQty = Number(it.rejected_quantity ?? 0);
                                                    const isQtyExceeded = recQty > 0 && (accQty + rejQty) > recQty;
                                                    const isDamageRequired = rejQty > 0 && !it.damage_reason.trim();

                                                    return (
                                                        <tr key={it.item_id || idx} style={{ borderBottom: '1px solid #f1f5f9', background: idx % 2 === 0 ? '#fff' : '#fcfcfd' }}>
                                                            <td style={{ padding: '8px 12px' }}>
                                                                <div style={{ fontWeight: 600, color: '#1e293b' }}>{it.product_name}</div>
                                                                <div style={{ fontSize: 10.5, color: '#64748b' }}>
                                                                    SKU: {it.product_sku || '—'}
                                                                </div>
                                                            </td>
                                                            <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 700, color: '#059669' }}>
                                                                {recQty}
                                                            </td>
                                                            <td style={{ padding: '6px 8px' }}>
                                                                <input
                                                                    type="number"
                                                                    min="0"
                                                                    step="1"
                                                                    value={it.accepted_quantity}
                                                                    onChange={e => handleQcItemChange(idx, 'accepted_quantity', e.target.value)}
                                                                    style={{
                                                                        width: '100%', padding: '6px 8px',
                                                                        border: isQtyExceeded ? '1px solid #ef4444' : '1px solid #cbd5e1',
                                                                        borderRadius: 6, fontSize: 12, boxSizing: 'border-box'
                                                                    }}
                                                                />
                                                            </td>
                                                            <td style={{ padding: '6px 8px' }}>
                                                                <input
                                                                    type="number"
                                                                    min="0"
                                                                    step="1"
                                                                    value={it.rejected_quantity}
                                                                    onChange={e => handleQcItemChange(idx, 'rejected_quantity', e.target.value)}
                                                                    style={{
                                                                        width: '100%', padding: '6px 8px',
                                                                        border: isQtyExceeded || isDamageRequired ? '1px solid #ef4444' : '1px solid #cbd5e1',
                                                                        borderRadius: 6, fontSize: 12, boxSizing: 'border-box'
                                                                    }}
                                                                />
                                                            </td>
                                                            <td style={{ padding: '6px 8px' }}>
                                                                <input
                                                                    type="text"
                                                                    maxLength={255}
                                                                    placeholder={rejQty > 0 ? "Required (damage reason)" : "Optional"}
                                                                    value={it.damage_reason}
                                                                    onChange={e => handleQcItemChange(idx, 'damage_reason', e.target.value)}
                                                                    style={{
                                                                        width: '100%', padding: '6px 8px',
                                                                        border: isDamageRequired ? '1px solid #ef4444' : '1px solid #cbd5e1',
                                                                        borderRadius: 6, fontSize: 12, boxSizing: 'border-box'
                                                                    }}
                                                                />
                                                            </td>
                                                            <td style={{ padding: '6px 8px' }}>
                                                                <input
                                                                    type="text"
                                                                    maxLength={100}
                                                                    placeholder="BATCH-..."
                                                                    value={it.batch_number}
                                                                    onChange={e => handleQcItemChange(idx, 'batch_number', e.target.value)}
                                                                    style={{ width: '100%', padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 12, boxSizing: 'border-box' }}
                                                                />
                                                            </td>
                                                            <td style={{ padding: '6px 8px' }}>
                                                                <input
                                                                    type="date"
                                                                    min={new Date().toISOString().split('T')[0]}
                                                                    value={it.expiry_date}
                                                                    onChange={e => handleQcItemChange(idx, 'expiry_date', e.target.value)}
                                                                    style={{ width: '100%', padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 12, boxSizing: 'border-box' }}
                                                                />
                                                            </td>
                                                            <td style={{ padding: '6px 8px' }}>
                                                                <input
                                                                    type="text"
                                                                    maxLength={500}
                                                                    placeholder="Remarks..."
                                                                    value={it.remarks}
                                                                    onChange={e => handleQcItemChange(idx, 'remarks', e.target.value)}
                                                                    style={{ width: '100%', padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 12, boxSizing: 'border-box' }}
                                                                />
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>

                            {/* Overall QC Remarks */}
                            <div>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 6 }}>
                                    Overall Quality Inspection Remarks
                                </label>
                                <textarea
                                    rows={3}
                                    maxLength={1000}
                                    placeholder="Enter inspection summary, overall consignment condition, or warehouse manager approval notes..."
                                    value={qcRemarks}
                                    onChange={e => setQcRemarks(e.target.value)}
                                    style={{
                                        width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1',
                                        borderRadius: 8, fontSize: 12.5, boxSizing: 'border-box', outline: 'none', resize: 'vertical'
                                    }}
                                />
                            </div>

                            {/* Footer Actions */}
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, paddingTop: 14, borderTop: '1px solid #e2e8f0' }}>
                                <button
                                    type="button"
                                    onClick={handleCloseQcModal}
                                    disabled={qcSubmitting}
                                    style={{
                                        padding: '9px 18px', background: '#f1f5f9', border: '1px solid #cbd5e1',
                                        borderRadius: 8, fontSize: 13, fontWeight: 600, color: '#475569',
                                        cursor: qcSubmitting ? 'not-allowed' : 'pointer'
                                    }}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={handleSubmitQc}
                                    disabled={qcSubmitting || qcLoadingItems || qcItems.length === 0}
                                    style={{
                                        padding: '9px 22px',
                                        background: (qcSubmitting || qcLoadingItems || qcItems.length === 0) ? '#94a3b8' : '#4f46e5',
                                        border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600, color: '#ffffff',
                                        cursor: (qcSubmitting || qcLoadingItems || qcItems.length === 0) ? 'not-allowed' : 'pointer',
                                        display: 'flex', alignItems: 'center', gap: 8,
                                        boxShadow: '0 2px 4px rgba(79, 70, 229, 0.2)'
                                    }}
                                >
                                    <BsCheckCircleFill size={15} />
                                    {qcSubmitting ? 'Submitting QC...' : 'Submit Quality Check'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* DELETE GRN CONFIRMATION MODAL */}
            {grnToDelete && (
                <div style={{
                    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                    backgroundColor: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(3px)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1250, padding: 16
                }}>
                    <div style={{
                        background: '#ffffff', borderRadius: 14, width: '100%', maxWidth: 480,
                        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                        border: '1px solid #e2e8f0', overflow: 'hidden'
                    }}>
                        {/* Header */}
                        <div style={{
                            padding: '16px 20px', borderBottom: '1px solid #fee2e2',
                            background: '#fef2f2', display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{
                                    width: 36, height: 36, borderRadius: 8, background: '#fee2e2',
                                    color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center'
                                }}>
                                    <BsExclamationTriangle size={18} />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#991b1b' }}>
                                        Confirm GRN Deletion
                                    </h3>
                                    <div style={{ fontSize: 12, color: '#b91c1c' }}>
                                        Permanent deletion of Goods Receipt Note
                                    </div>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={handleCancelDeleteGrn}
                                disabled={Boolean(deletingGrnId)}
                                style={{
                                    background: 'none', border: 'none', cursor: deletingGrnId ? 'not-allowed' : 'pointer',
                                    color: '#9ca3af', padding: 4
                                }}
                            >
                                <BsX size={22} />
                            </button>
                        </div>

                        {/* Body */}
                        <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 14 }}>
                            {/* Deletion Error / 409 Conflict Banner */}
                            {deleteGrnError && (
                                <div style={{
                                    padding: '12px 14px', background: '#fef2f2', border: '1px solid #fecaca',
                                    borderRadius: 8, color: '#dc2626', fontSize: 13, display: 'flex', alignItems: 'flex-start', gap: 8
                                }}>
                                    <BsExclamationTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                                    <div style={{ flex: 1, wordBreak: 'break-word', fontWeight: 600 }}>
                                        {deleteGrnError}
                                    </div>
                                </div>
                            )}

                            <p style={{ margin: 0, fontSize: 13.5, color: '#374151', lineHeight: 1.5 }}>
                                Are you sure you want to delete Goods Receipt Note{' '}
                                <strong style={{ color: '#111827' }}>
                                    {grnToDelete.grn_number || (grnToDelete.id ? `GRN-${grnToDelete.id}` : '—')}
                                </strong>
                                {grnToDelete.id && <span style={{ color: '#6b7280' }}> (ID: #{grnToDelete.id})</span>}?
                            </p>

                            {/* Summary Box */}
                            <div style={{
                                background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 8,
                                padding: '12px 14px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 12
                            }}>
                                <div>
                                    <span style={{ color: '#6b7280', display: 'block' }}>PO Reference:</span>
                                    <strong style={{ color: '#1f2937' }}>
                                        {grnToDelete.purchase_order_number || (grnToDelete.purchase_order_id ? `PO-${grnToDelete.purchase_order_id}` : '—')}
                                    </strong>
                                </div>
                                <div>
                                    <span style={{ color: '#6b7280', display: 'block' }}>Status:</span>
                                    <div>{renderStatusBadge(grnToDelete.status)}</div>
                                </div>
                                <div>
                                    <span style={{ color: '#6b7280', display: 'block' }}>Supplier:</span>
                                    <span style={{ color: '#1f2937', fontWeight: 600 }}>
                                        {grnToDelete.supplier_name || '—'}
                                    </span>
                                </div>
                                <div>
                                    <span style={{ color: '#6b7280', display: 'block' }}>Received Qty:</span>
                                    <span style={{ color: '#1f2937', fontWeight: 600 }}>
                                        {grnToDelete.total_received_quantity ?? 0} pcs
                                    </span>
                                </div>
                            </div>

                            <div style={{
                                fontSize: 12, color: '#64748b', background: '#f8fafc',
                                padding: '8px 12px', borderRadius: 6, border: '1px dashed #cbd5e1'
                            }}>
                                <strong>Notice:</strong> Received inventory cannot be deleted once inwarded. This action will permanently remove this note record from Retail OS.
                            </div>
                        </div>

                        {/* Footer */}
                        <div style={{
                            padding: '14px 20px', borderTop: '1px solid #e5e7eb', background: '#f9fafb',
                            display: 'flex', justifyContent: 'flex-end', gap: 10
                        }}>
                            <button
                                type="button"
                                onClick={handleCancelDeleteGrn}
                                disabled={Boolean(deletingGrnId)}
                                style={{
                                    padding: '8px 16px', background: '#ffffff', border: '1px solid #d1d5db',
                                    borderRadius: 6, fontSize: 13, fontWeight: 600, color: '#374151',
                                    cursor: deletingGrnId ? 'not-allowed' : 'pointer'
                                }}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirmDeleteGrn}
                                disabled={Boolean(deletingGrnId)}
                                style={{
                                    padding: '8px 18px', background: deletingGrnId ? '#94a3b8' : '#dc2626',
                                    border: 'none', borderRadius: 6, fontSize: 13, fontWeight: 600, color: '#ffffff',
                                    cursor: deletingGrnId ? 'not-allowed' : 'pointer', display: 'flex',
                                    alignItems: 'center', gap: 6, boxShadow: '0 1px 2px rgba(220, 38, 38, 0.2)'
                                }}
                            >
                                <BsTrash size={14} />
                                {deletingGrnId ? 'Deleting...' : 'Delete GRN'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* RECEIVE GRN INFORMATION MODAL (POST /api/v1/grn/{grn_id}/receive) */}
            {receiveGrnModalRecord && (
                <div style={{
                    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                    backgroundColor: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(3px)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1260, padding: 16
                }}>
                    <div style={{
                        background: '#ffffff', borderRadius: 14, width: '100%', maxWidth: 520,
                        display: 'flex', flexDirection: 'column',
                        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                        border: '1px solid #e2e8f0', overflow: 'hidden'
                    }}>
                        {/* Header */}
                        <div style={{
                            padding: '16px 20px', borderBottom: '1px solid #e2e8f0',
                            background: '#f8fafc', display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{
                                    width: 36, height: 36, borderRadius: '50%', background: '#ecfdf5',
                                    color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center'
                                }}>
                                    <BsBoxSeam size={16} />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
                                        Receive GRN {receiveGrnModalRecord.grn_number || `#${receiveGrnModalRecord.id ?? receiveGrnModalRecord.grn_id}`}
                                    </h3>
                                    <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
                                        Confirm GRN details before receiving into inventory
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setReceiveGrnModalRecord(null)}
                                disabled={Boolean(receivingGrnId)}
                                style={{ background: 'transparent', border: 'none', color: '#64748b', cursor: 'pointer', padding: 4 }}
                            >
                                <BsX size={22} />
                            </button>
                        </div>

                        {/* Body */}
                        <div style={{ padding: 20, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, fontSize: 13 }}>
                            <div>
                                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>PO Reference</div>
                                <div style={{ color: '#0f172a', fontWeight: 600, marginTop: 2 }}>{receiveGrnModalRecord.po_number || receiveGrnModalRecord.purchase_order_number || receiveGrnModalRecord.po_reference || '—'}</div>
                            </div>
                            <div>
                                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Status</div>
                                <div style={{ color: '#0f172a', fontWeight: 600, marginTop: 2 }}>{receiveGrnModalRecord.status || receiveGrnModalRecord.grn_status || '—'}</div>
                            </div>
                            <div>
                                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Supplier</div>
                                <div style={{ color: '#0f172a', fontWeight: 500, marginTop: 2 }}>{receiveGrnModalRecord.supplier_name || receiveGrnModalRecord.supplier || '—'}</div>
                            </div>
                            <div>
                                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Warehouse</div>
                                <div style={{ color: '#0f172a', fontWeight: 500, marginTop: 2 }}>{receiveGrnModalRecord.warehouse_name || receiveGrnModalRecord.warehouse || '—'}</div>
                            </div>
                            <div>
                                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Invoice Number</div>
                                <div style={{ color: '#0f172a', fontWeight: 500, marginTop: 2 }}>{receiveGrnModalRecord.invoice_number || '—'}</div>
                            </div>
                            <div>
                                <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Items</div>
                                <div style={{ color: '#0f172a', fontWeight: 500, marginTop: 2 }}>
                                    {Array.isArray(receiveGrnModalRecord.items) ? `${receiveGrnModalRecord.items.length} Item(s)` : (receiveGrnModalRecord.items_count ?? receiveGrnModalRecord.total_items ?? '—')}
                                </div>
                            </div>
                        </div>

                        {/* Footer */}
                        <div style={{
                            padding: '14px 20px', borderTop: '1px solid #e2e8f0',
                            background: '#f8fafc', display: 'flex', justifyContent: 'flex-end', gap: 10
                        }}>
                            <button
                                type="button"
                                onClick={() => setReceiveGrnModalRecord(null)}
                                disabled={Boolean(receivingGrnId)}
                                style={{
                                    padding: '8px 16px', borderRadius: 8, border: '1px solid #cbd5e1',
                                    background: '#ffffff', color: '#334155', fontSize: 13, fontWeight: 600, cursor: 'pointer'
                                }}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={() => executeReceiveGrn(receiveGrnModalRecord)}
                                disabled={Boolean(receivingGrnId)}
                                style={{
                                    padding: '8px 16px', borderRadius: 8, border: 'none',
                                    background: '#059669', color: '#ffffff', fontSize: 13, fontWeight: 600, cursor: 'pointer'
                                }}
                            >
                                {receivingGrnId ? 'Receiving...' : 'Confirm Receive GRN'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* EDIT GRN MODAL (PUT /api/v1/grn/{grn_id}) */}
            {isEditGrnModalOpen && editingGrn && (
                <div style={{
                    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                    backgroundColor: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(3px)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1260, padding: 16
                }}>
                    <form
                        onSubmit={handleSubmitEditGrn}
                        style={{
                            background: '#ffffff', borderRadius: 14, width: '100%', maxWidth: 920, maxHeight: '90vh',
                            display: 'flex', flexDirection: 'column',
                            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                            border: '1px solid #e2e8f0', overflow: 'hidden'
                        }}
                    >
                        {/* Header */}
                        <div style={{
                            padding: '16px 20px', borderBottom: '1px solid #e2e8f0',
                            background: '#f8fafc', display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{
                                    width: 36, height: 36, borderRadius: '50%', background: '#eef2ff',
                                    color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center'
                                }}>
                                    <BsPencilFill size={15} />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
                                        Edit GRN {editingGrn.grn_number || `#${editingGrn.id ?? editingGrn.grn_id}`}
                                    </h3>
                                    <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
                                        Update invoice, transport, warehouse, remarks, and item quantities
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={handleCloseEditGrnModal}
                                disabled={editGrnSubmitting}
                                style={{ background: 'transparent', border: 'none', color: '#64748b', cursor: 'pointer', padding: 4 }}
                            >
                                <BsX size={22} />
                            </button>
                        </div>

                        {/* Body */}
                        <div style={{ padding: 20, overflowY: 'auto', flex: 1 }}>
                            {editGrnError && (
                                <div style={{
                                    marginBottom: 14, padding: '10px 14px', background: '#fef2f2',
                                    border: '1px solid #fecaca', borderRadius: 8, color: '#dc2626', fontSize: 13
                                }}>
                                    {editGrnError}
                                </div>
                            )}

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginBottom: 16 }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 4 }}>Invoice Number</label>
                                    <input
                                        type="text"
                                        maxLength={100}
                                        value={editGrnForm.invoice_number}
                                        onChange={(e) => setEditGrnForm(prev => ({ ...prev, invoice_number: e.target.value }))}
                                        placeholder="e.g. INV-2026-001"
                                        style={{ width: '100%', padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 13 }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 4 }}>Invoice Date</label>
                                    <input
                                        type="date"
                                        value={editGrnForm.invoice_date}
                                        onChange={(e) => setEditGrnForm(prev => ({ ...prev, invoice_date: e.target.value }))}
                                        style={{ width: '100%', padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 13 }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 4 }}>Vehicle Number</label>
                                    <input
                                        type="text"
                                        maxLength={50}
                                        value={editGrnForm.vehicle_number}
                                        onChange={(e) => setEditGrnForm(prev => ({ ...prev, vehicle_number: e.target.value }))}
                                        placeholder="e.g. MH-12-AB-1234"
                                        style={{ width: '100%', padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 13 }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 4 }}>Transporter Name</label>
                                    <input
                                        type="text"
                                        maxLength={100}
                                        value={editGrnForm.transporter_name}
                                        onChange={(e) => setEditGrnForm(prev => ({ ...prev, transporter_name: e.target.value }))}
                                        placeholder="e.g. BlueDart Logistics"
                                        style={{ width: '100%', padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 13 }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 4 }}>Warehouse ID</label>
                                    <input
                                        type="number"
                                        min={1}
                                        value={editGrnForm.warehouse_id}
                                        onChange={(e) => setEditGrnForm(prev => ({ ...prev, warehouse_id: e.target.value }))}
                                        placeholder="Warehouse ID"
                                        style={{ width: '100%', padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 13 }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 4 }}>Store ID</label>
                                    <input
                                        type="number"
                                        min={1}
                                        value={editGrnForm.store_id}
                                        onChange={(e) => setEditGrnForm(prev => ({ ...prev, store_id: e.target.value }))}
                                        placeholder="Store ID"
                                        style={{ width: '100%', padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 13 }}
                                    />
                                </div>
                            </div>

                            <div style={{ marginBottom: 16 }}>
                                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 4 }}>Remarks</label>
                                <textarea
                                    rows={2}
                                    maxLength={1000}
                                    value={editGrnForm.remarks}
                                    onChange={(e) => setEditGrnForm(prev => ({ ...prev, remarks: e.target.value }))}
                                    placeholder="Optional GRN remarks"
                                    style={{ width: '100%', padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 13, resize: 'vertical' }}
                                />
                            </div>

                            {editGrnLoadingItems ? (
                                <div style={{ padding: 20, textAlign: 'center', color: '#64748b', fontSize: 13 }}>
                                    Loading GRN items...
                                </div>
                            ) : editGrnItems.length > 0 && (
                                <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, overflowX: 'auto' }}>
                                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                                        <thead>
                                            <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#475569' }}>
                                                <th style={{ padding: '8px 10px' }}>Product</th>
                                                <th style={{ padding: '8px 10px' }}>Received</th>
                                                <th style={{ padding: '8px 10px' }}>Accepted</th>
                                                <th style={{ padding: '8px 10px' }}>Rejected</th>
                                                <th style={{ padding: '8px 10px' }}>Unit Cost</th>
                                                <th style={{ padding: '8px 10px' }}>Batch</th>
                                                <th style={{ padding: '8px 10px' }}>Expiry</th>
                                                <th style={{ padding: '8px 10px' }}>Damage / Remarks</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {editGrnItems.map((it, idx) => (
                                                <tr key={it.grn_item_id || idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                                    <td style={{ padding: '8px 10px', minWidth: 140 }}>
                                                        <div style={{ fontWeight: 600, color: '#1e293b' }}>{it.product_name}</div>
                                                        {it.product_sku && <div style={{ fontSize: 11, color: '#64748b' }}>SKU: {it.product_sku}</div>}
                                                    </td>
                                                    <td style={{ padding: '8px 10px' }}>
                                                        <input type="number" min={0} value={it.received_quantity} onChange={(e) => handleEditGrnItemChange(idx, 'received_quantity', e.target.value)} style={{ width: 64, padding: '4px 6px', border: '1px solid #cbd5e1', borderRadius: 4 }} />
                                                    </td>
                                                    <td style={{ padding: '8px 10px' }}>
                                                        <input type="number" min={0} value={it.accepted_quantity} onChange={(e) => handleEditGrnItemChange(idx, 'accepted_quantity', e.target.value)} style={{ width: 64, padding: '4px 6px', border: '1px solid #cbd5e1', borderRadius: 4 }} />
                                                    </td>
                                                    <td style={{ padding: '8px 10px' }}>
                                                        <input type="number" min={0} value={it.rejected_quantity} onChange={(e) => handleEditGrnItemChange(idx, 'rejected_quantity', e.target.value)} style={{ width: 64, padding: '4px 6px', border: '1px solid #cbd5e1', borderRadius: 4 }} />
                                                    </td>
                                                    <td style={{ padding: '8px 10px' }}>
                                                        <input type="number" min={0} step="0.01" value={it.unit_cost} onChange={(e) => handleEditGrnItemChange(idx, 'unit_cost', e.target.value)} style={{ width: 78, padding: '4px 6px', border: '1px solid #cbd5e1', borderRadius: 4 }} />
                                                    </td>
                                                    <td style={{ padding: '8px 10px' }}>
                                                        <input type="text" maxLength={100} value={it.batch_number} onChange={(e) => handleEditGrnItemChange(idx, 'batch_number', e.target.value)} style={{ width: 100, padding: '4px 6px', border: '1px solid #cbd5e1', borderRadius: 4 }} />
                                                    </td>
                                                    <td style={{ padding: '8px 10px' }}>
                                                        <input type="date" value={it.expiry_date} onChange={(e) => handleEditGrnItemChange(idx, 'expiry_date', e.target.value)} style={{ width: 124, padding: '4px 6px', border: '1px solid #cbd5e1', borderRadius: 4 }} />
                                                    </td>
                                                    <td style={{ padding: '8px 10px', minWidth: 150 }}>
                                                        <input type="text" maxLength={255} placeholder="Damage reason" value={it.damage_reason} onChange={(e) => handleEditGrnItemChange(idx, 'damage_reason', e.target.value)} style={{ width: '100%', padding: '4px 6px', border: '1px solid #cbd5e1', borderRadius: 4, marginBottom: 4 }} />
                                                        <input type="text" maxLength={500} placeholder="Item remarks" value={it.remarks} onChange={(e) => handleEditGrnItemChange(idx, 'remarks', e.target.value)} style={{ width: '100%', padding: '4px 6px', border: '1px solid #cbd5e1', borderRadius: 4 }} />
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>

                        {/* Footer */}
                        <div style={{
                            padding: '14px 20px', borderTop: '1px solid #e2e8f0', background: '#f8fafc',
                            display: 'flex', justifyContent: 'flex-end', gap: 10
                        }}>
                            <button
                                type="button"
                                onClick={handleCloseEditGrnModal}
                                disabled={editGrnSubmitting}
                                style={{
                                    padding: '8px 16px', background: '#ffffff', border: '1px solid #cbd5e1',
                                    borderRadius: 6, fontSize: 13, fontWeight: 600, color: '#334155',
                                    cursor: editGrnSubmitting ? 'not-allowed' : 'pointer'
                                }}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={editGrnSubmitting || editGrnLoadingItems}
                                style={{
                                    padding: '8px 18px', background: editGrnSubmitting ? '#94a3b8' : '#4f46e5',
                                    border: 'none', borderRadius: 6, fontSize: 13, fontWeight: 600, color: '#ffffff',
                                    cursor: (editGrnSubmitting || editGrnLoadingItems) ? 'not-allowed' : 'pointer',
                                    display: 'inline-flex', alignItems: 'center', gap: 6
                                }}
                            >
                                {editGrnSubmitting ? 'Saving...' : 'Save Changes'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* REJECT GRN CONFIRMATION MODAL */}
            {grnToReject && (
                <div style={{
                    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                    backgroundColor: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(3px)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1250, padding: 16
                }}>
                    <div style={{
                        background: '#ffffff', borderRadius: 14, width: '100%', maxWidth: 480,
                        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                        border: '1px solid #e2e8f0', overflow: 'hidden'
                    }}>
                        {/* Header */}
                        <div style={{
                            padding: '16px 20px', borderBottom: '1px solid #fee2e2',
                            background: '#fef2f2', display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{
                                    width: 36, height: 36, borderRadius: 8, background: '#fee2e2',
                                    color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center'
                                }}>
                                    <BsXCircle size={18} />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#991b1b' }}>
                                        Reject Goods Receipt Note
                                    </h3>
                                    <div style={{ fontSize: 12, color: '#b91c1c' }}>
                                        Confirm rejection and provide mandatory reason
                                    </div>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={handleCancelRejectGrn}
                                disabled={Boolean(rejectingGrnId)}
                                style={{
                                    background: 'none', border: 'none', cursor: rejectingGrnId ? 'not-allowed' : 'pointer',
                                    color: '#9ca3af', padding: 4
                                }}
                            >
                                <BsX size={22} />
                            </button>
                        </div>

                        {/* Body */}
                        <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 14 }}>
                            {/* Rejection Error Banner */}
                            {rejectGrnError && (
                                <div style={{
                                    padding: '12px 14px', background: '#fef2f2', border: '1px solid #fecaca',
                                    borderRadius: 8, color: '#dc2626', fontSize: 13, display: 'flex', alignItems: 'flex-start', gap: 8
                                }}>
                                    <BsExclamationTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                                    <div style={{ flex: 1, wordBreak: 'break-word', fontWeight: 600 }}>
                                        {rejectGrnError}
                                    </div>
                                </div>
                            )}

                            <p style={{ margin: 0, fontSize: 13.5, color: '#374151', lineHeight: 1.5 }}>
                                Are you sure you want to reject Goods Receipt Note{' '}
                                <strong style={{ color: '#111827' }}>
                                    {grnToReject.grn_number || (grnToReject.id ? `GRN-${grnToReject.id}` : '—')}
                                </strong>
                                {grnToReject.id && <span style={{ color: '#6b7280' }}> (ID: #{grnToReject.id})</span>}?
                            </p>

                            {/* Summary Box */}
                            <div style={{
                                background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 8,
                                padding: '12px 14px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 12
                            }}>
                                <div>
                                    <span style={{ color: '#6b7280', display: 'block' }}>PO Reference:</span>
                                    <strong style={{ color: '#1f2937' }}>
                                        {grnToReject.purchase_order_number || (grnToReject.purchase_order_id ? `PO-${grnToReject.purchase_order_id}` : '—')}
                                    </strong>
                                </div>
                                <div>
                                    <span style={{ color: '#6b7280', display: 'block' }}>Current Status:</span>
                                    <div>{renderStatusBadge(grnToReject.status)}</div>
                                </div>
                                <div>
                                    <span style={{ color: '#6b7280', display: 'block' }}>Supplier:</span>
                                    <span style={{ color: '#1f2937', fontWeight: 600 }}>
                                        {grnToReject.supplier_name || '—'}
                                    </span>
                                </div>
                                <div>
                                    <span style={{ color: '#6b7280', display: 'block' }}>Received Qty:</span>
                                    <span style={{ color: '#1f2937', fontWeight: 600 }}>
                                        {grnToReject.total_received_quantity ?? 0} pcs
                                    </span>
                                </div>
                            </div>

                            {/* Reason Input */}
                            <div>
                                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                                    Rejection Reason <span style={{ color: '#dc2626' }}>*</span>
                                </label>
                                <textarea
                                    rows={3}
                                    maxLength={500}
                                    placeholder="Enter specific reason for rejecting this GRN shipment (e.g. damaged goods, wrong specification, missing invoice)..."
                                    value={rejectReason}
                                    onChange={(e) => {
                                        setRejectReason(e.target.value);
                                        if (rejectGrnError) setRejectGrnError(null);
                                    }}
                                    disabled={Boolean(rejectingGrnId)}
                                    style={{
                                        width: '100%', padding: '9px 12px', border: '1px solid #cbd5e1',
                                        borderRadius: 8, fontSize: 13, boxSizing: 'border-box', outline: 'none', resize: 'vertical',
                                        background: rejectingGrnId ? '#f1f5f9' : '#fff'
                                    }}
                                />
                                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4, textAlign: 'right' }}>
                                    {rejectReason.length}/500
                                </div>
                            </div>

                            <div style={{
                                fontSize: 12, color: '#64748b', background: '#f8fafc',
                                padding: '8px 12px', borderRadius: 6, border: '1px dashed #cbd5e1'
                            }}>
                                <strong>Notice:</strong> Once rejected, this GRN cannot be received into inventory.
                            </div>
                        </div>

                        {/* Footer */}
                        <div style={{
                            padding: '14px 20px', borderTop: '1px solid #e5e7eb', background: '#f9fafb',
                            display: 'flex', justifyContent: 'flex-end', gap: 10
                        }}>
                            <button
                                type="button"
                                onClick={handleCancelRejectGrn}
                                disabled={Boolean(rejectingGrnId)}
                                style={{
                                    padding: '8px 16px', background: '#ffffff', border: '1px solid #d1d5db',
                                    borderRadius: 6, fontSize: 13, fontWeight: 600, color: '#374151',
                                    cursor: rejectingGrnId ? 'not-allowed' : 'pointer'
                                }}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirmRejectGrn}
                                disabled={Boolean(rejectingGrnId) || !rejectReason.trim()}
                                style={{
                                    padding: '8px 18px',
                                    background: (Boolean(rejectingGrnId) || !rejectReason.trim()) ? '#94a3b8' : '#dc2626',
                                    border: 'none', borderRadius: 6, fontSize: 13, fontWeight: 600, color: '#ffffff',
                                    cursor: (Boolean(rejectingGrnId) || !rejectReason.trim()) ? 'not-allowed' : 'pointer',
                                    display: 'flex', alignItems: 'center', gap: 6,
                                    boxShadow: '0 1px 2px rgba(220, 38, 38, 0.2)'
                                }}
                            >
                                <BsXCircle size={14} />
                                {rejectingGrnId ? 'Rejecting...' : 'Confirm Reject'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* GRN PRINT SLIP PREVIEW MODAL */}
            {isPrintSlipModalOpen && printSlipHtml && (
                <div style={{
                    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                    backgroundColor: 'rgba(15, 23, 42, 0.75)', zIndex: 1250,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    padding: 16, backdropFilter: 'blur(3px)'
                }}>
                    <div style={{
                        background: '#ffffff', borderRadius: 12,
                        width: '100%', maxWidth: '980px', maxHeight: '94vh',
                        display: 'flex', flexDirection: 'column',
                        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                        border: '1px solid #e2e8f0', overflow: 'hidden'
                    }}>
                        {/* Header */}
                        <div style={{
                            padding: '16px 24px', borderBottom: '1px solid #e2e8f0',
                            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                            background: '#f8fafc', flexWrap: 'wrap', gap: 12
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                <div style={{
                                    width: 38, height: 38, borderRadius: 8,
                                    background: '#e0e7ff', color: '#4338ca',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center'
                                }}>
                                    <BsPrinter size={20} />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#1e293b' }}>
                                        Goods Received Note Slip: {printSlipGrn?.grn_number || (printSlipGrn?.id ? `GRN-${printSlipGrn.id}` : 'Printable')}
                                    </h3>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
                                        <span style={{ fontSize: 11.5, color: '#64748b' }}>
                                            Status: <strong>{printSlipGrn?.status || 'Active'}</strong>
                                        </span>
                                        <span style={{ fontSize: 11, color: '#94a3b8' }}>•</span>
                                        <span style={{ fontSize: 11.5, color: '#64748b' }}>
                                            Isolated A4 Document Preview
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {/* Header Actions */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                                <button
                                    type="button"
                                    onClick={handleTriggerPrintSlipIframe}
                                    style={{
                                        padding: '8px 16px', background: '#4f46e5', color: '#ffffff',
                                        border: 'none', borderRadius: 6, fontSize: 13, fontWeight: 600,
                                        cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6,
                                        boxShadow: '0 1px 2px rgba(79, 70, 229, 0.2)'
                                    }}
                                    title="Open browser print dialog for this GRN slip"
                                >
                                    <BsPrinter size={15} /> Print Slip
                                </button>
                                {printSlipGrn && (
                                    <button
                                        type="button"
                                        onClick={() => handleDownloadPdf(printSlipGrn)}
                                        disabled={downloadingPdfGrnId === (printSlipGrn.id ?? printSlipGrn.grn_id)}
                                        style={{
                                            padding: '8px 14px', background: '#f8fafc', color: '#334155',
                                            border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 13, fontWeight: 600,
                                            cursor: downloadingPdfGrnId === (printSlipGrn.id ?? printSlipGrn.grn_id) ? 'not-allowed' : 'pointer',
                                            display: 'inline-flex', alignItems: 'center', gap: 6
                                        }}
                                        title="Download original backend PDF binary"
                                    >
                                        <BsDownload size={14} /> {downloadingPdfGrnId === (printSlipGrn.id ?? printSlipGrn.grn_id) ? 'Downloading...' : 'PDF'}
                                    </button>
                                )}
                                {printSlipGrn && (
                                    <button
                                        type="button"
                                        onClick={() => handlePreviewPdf(printSlipGrn)}
                                        disabled={previewingPdfGrnId === (printSlipGrn.id ?? printSlipGrn.grn_id)}
                                        style={{
                                            padding: '8px 14px', background: '#f8fafc', color: '#334155',
                                            border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 13, fontWeight: 600,
                                            cursor: previewingPdfGrnId === (printSlipGrn.id ?? printSlipGrn.grn_id) ? 'not-allowed' : 'pointer',
                                            display: 'inline-flex', alignItems: 'center', gap: 6
                                        }}
                                        title="Preview GRN PDF document in a new window"
                                    >
                                        <BsEye size={14} /> {previewingPdfGrnId === (printSlipGrn.id ?? printSlipGrn.grn_id) ? 'Loading...' : 'PDF Preview'}
                                    </button>
                                )}
                                {printSlipGrn && (
                                    <button
                                        type="button"
                                        onClick={() => handleSlipDownloadCsv(printSlipGrn)}
                                        disabled={downloadingCsvSlipGrnId === (printSlipGrn.id ?? printSlipGrn.grn_id)}
                                        style={{
                                            padding: '8px 14px', background: '#f8fafc', color: '#334155',
                                            border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 13, fontWeight: 600,
                                            cursor: downloadingCsvSlipGrnId === (printSlipGrn.id ?? printSlipGrn.grn_id) ? 'not-allowed' : 'pointer',
                                            display: 'inline-flex', alignItems: 'center', gap: 6
                                        }}
                                        title="Export GRN as CSV file"
                                    >
                                        <BsDownload size={14} /> {downloadingCsvSlipGrnId === (printSlipGrn.id ?? printSlipGrn.grn_id) ? 'Exporting...' : 'CSV'}
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => {
                                        setIsPrintSlipModalOpen(false);
                                        setPrintSlipHtml('');
                                        setPrintSlipGrn(null);
                                    }}
                                    style={{
                                        background: 'transparent', border: 'none',
                                        cursor: 'pointer', color: '#64748b', padding: 4, display: 'flex'
                                    }}
                                    title="Close preview"
                                >
                                    <BsX size={24} />
                                </button>
                            </div>
                        </div>

                        {printSlipError && (
                            <div style={{
                                padding: '8px 24px', background: '#fef2f2', borderBottom: '1px solid #fee2e2',
                                color: '#b91c1c', fontSize: 12.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between'
                            }}>
                                <span>{printSlipError}</span>
                                <button
                                    type="button"
                                    onClick={() => setPrintSlipError(null)}
                                    style={{ background: 'transparent', border: 'none', color: '#b91c1c', cursor: 'pointer', fontWeight: 700 }}
                                >
                                    ✕
                                </button>
                            </div>
                        )}

                        {/* Sandboxed Iframe Container */}
                        <div style={{ flex: 1, padding: 12, background: '#f8fafc', overflow: 'hidden', display: 'flex' }}>
                            <iframe
                                ref={printSlipIframeRef}
                                srcDoc={preparePrintSlipHtml(printSlipHtml)}
                                title={`GRN Slip ${printSlipGrn?.grn_number || ''}`}
                                sandbox="allow-scripts allow-modals"
                                style={{
                                    width: '100%', height: '72vh', border: '1px solid #cbd5e1',
                                    borderRadius: 8, background: '#ffffff'
                                }}
                            />
                        </div>

                        {/* Footer */}
                        <div style={{
                            padding: '12px 24px', borderTop: '1px solid #e2e8f0', background: '#ffffff',
                            display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                        }}>
                            <span style={{ fontSize: 12, color: '#64748b' }}>
                                Tip: You can print directly using the <strong>Print Slip</strong> button above or the print button inside the slip.
                            </span>
                            <button
                                type="button"
                                onClick={() => {
                                    setIsPrintSlipModalOpen(false);
                                    setPrintSlipHtml('');
                                    setPrintSlipGrn(null);
                                }}
                                style={{
                                    padding: '7px 18px', background: '#f1f5f9', border: '1px solid #d1d5db',
                                    borderRadius: 6, fontSize: 13, fontWeight: 600, color: '#334155', cursor: 'pointer'
                                }}
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

        </ModuleContainer>
        </div>
    );
};

/* ─────────────────────────────────────────────────────────────
   7. INVENTORY: Purchase Returns
───────────────────────────────────────────────────────────── */


/* ─────────────────────────────────────────────────────────────
   7. INVENTORY: Purchase Returns
───────────────────────────────────────────────────────────── */


export const PurchaseReturnsPage = (props) => <PurchaseOrderReturns {...props} />;


/* ─────────────────────────────────────────────────────────────
   8. INVENTORY: Store Transfers
───────────────────────────────────────────────────────────── */
export const StoreTransfersPage = () => {
    const [transfers, setTransfers] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    // Summary & Analytics State from GET /api/v1/store-transfers/summary
    const [summary, setSummary] = useState(null);
    const [summaryLoading, setSummaryLoading] = useState(false);
    const [summaryError, setSummaryError] = useState(null);

    // Available Stores (for store selector filter & context)
    const [stores, setStores] = useState([]);
    // Inactive store IDs tracked to disable invalid transfer approvals
    const [inactiveStoreIds, setInactiveStoreIds] = useState(new Set());

    const { selectedStoreId: globalStoreId } = useStore();

    // Determine initial store ID dynamically from StoreContext or authorized user context
    const [selectedStoreId, setSelectedStoreId] = useState(() => {
        const ctxStoreId = globalStoreId ?? getSelectedStoreId();
        if (ctxStoreId && Number(ctxStoreId) > 0) return String(ctxStoreId);
        try {
            const user = JSON.parse(localStorage.getItem("user") || "{}");
            const id = user.store_id || user.storeId || user.store?.id;
            if (id && Number(id) > 0) return String(id);
        } catch {
            // ignore
        }
        return "all";
    });

    // Keep Store Transfer page synced with the global top-level Store Selector
    useEffect(() => {
        if (globalStoreId && Number(globalStoreId) > 0) {
            setSelectedStoreId(String(globalStoreId));
            setPage(1);
        }
    }, [globalStoreId]);

    // Toggle for Analytics panel (default true / open when summary is loaded)
    const [showAnalytics, setShowAnalytics] = useState(true);

    // Search & Filter State
    const [searchTerm, setSearchTerm] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");

    // Pagination State (Client view with skip/limit support)
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    // Expandable item details state: set of expanded transfer IDs
    const [expandedTransferIds, setExpandedTransferIds] = useState(new Set());

    // Create Stock Transfer Modal & Feedback State
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [createSuccessMsg, setCreateSuccessMsg] = useState("");

    // View Transfer Details Modal State (GET /api/v1/store-transfers/{transfer_id})
    const [selectedDetailsTransferId, setSelectedDetailsTransferId] = useState(null);
    const [detailsModalOpen, setDetailsModalOpen] = useState(false);
    const [detailsData, setDetailsData] = useState(null);
    const [detailsLoading, setDetailsLoading] = useState(false);
    const [detailsError, setDetailsError] = useState(null);

    const handleOpenDetailsModal = async (transferId) => {
        if (!transferId) return;
        setSelectedDetailsTransferId(transferId);
        setDetailsModalOpen(true);
        setDetailsData(null); // Clear stale details from previous selection
        setDetailsError(null);
        setDetailsLoading(true);

        try {
            const data = await getStoreTransferById(transferId);
            console.log(`STORE TRANSFER #${transferId} DETAILS =>`, data);
            setDetailsData(data);
            if (data?.source_store_id != null) {
                checkStoreActiveStatus(data.source_store_id).then((chk) => {
                    if (chk?.isInactiveOrDeleted) {
                        setInactiveStoreIds((prev) => new Set(prev).add(Number(data.source_store_id)));
                    }
                }).catch(() => {});
            }
        } catch (err) {
            console.error(`Failed to fetch store transfer #${transferId} details:`, err);
            const status = err?.response?.status;
            const rawDetail = err?.response?.data?.detail;
            const arrayDetail = Array.isArray(rawDetail)
                ? rawDetail.map((d) => d?.msg || (typeof d === "string" ? d : JSON.stringify(d))).filter(Boolean).join("; ")
                : null;
            let msg =
                err?.response?.data?.message ||
                err?.response?.data?.detail?.message ||
                (typeof rawDetail === "string" ? rawDetail : null) ||
                arrayDetail ||
                err?.message ||
                "Failed to load store transfer details";
            if (!err?.response) {
                msg = "Network error: Unable to load transfer details. Please check your connection.";
            } else if (status === 401) {
                msg = "Unauthorized (401): Invalid or expired token. Please log in again.";
            } else if (status === 422) {
                msg = `Validation error (422): ${msg}`;
            }
            setDetailsError(msg);
        } finally {
            setDetailsLoading(false);
        }
    };

    const handleCloseDetailsModal = () => {
        setDetailsModalOpen(false);
        setDetailsData(null);
        setDetailsError(null);
        setSelectedDetailsTransferId(null);
    };

    // Transfer Approval State (PUT /api/v1/store-transfers/{transfer_id}/approve)
    const [confirmApproveTransfer, setConfirmApproveTransfer] = useState(null);
    const [approvingTransferId, setApprovingTransferId] = useState(null);
    const [approveError, setApproveError] = useState(null);
    const [approveSuccessMsg, setApproveSuccessMsg] = useState("");
    const isApprovingRef = useRef(false);

    const handleRequestApprove = async (transfer) => {
        if (!transfer || approvingTransferId || isApprovingRef.current) return;
        setApproveError(null);

        const trId = transfer.id;
        const trNum = transfer.transfer_number || `#${trId}`;
        const srcStoreId = transfer.source_store_id != null ? Number(transfer.source_store_id) : null;

        // 1. Immediate client check: only Pending transfers can be approved
        const rawStatus = transfer?.status;
        const normalized = normalizeStatus(rawStatus);
        if (normalized !== 'pending') {
            setApproveError({
                transferId: trId,
                transferNumber: trNum,
                message: `Transfer #${trNum} cannot be approved because its current status is "${rawStatus || 'Unknown'}". Only transfers in "Pending" status can be approved.`,
                backendDetail: `Current status is ${rawStatus}`,
                status: 400
            });
            return;
        }

        // 2. Client check: source store already known to be inactive or deleted
        if (srcStoreId && inactiveStoreIds.has(srcStoreId)) {
            setApproveError({
                transferId: trId,
                transferNumber: trNum,
                message: "Cannot approve this transfer because its source store is inactive or has been deleted.",
                backendDetail: "Source store is inactive or has been deleted",
                status: 400
            });
            return;
        }

        // 3. Verify latest transfer status from backend before showing confirmation modal
        let latestTransfer = transfer;
        try {
            const latest = await getStoreTransferById(trId);
            if (latest) {
                latestTransfer = latest;
                if (normalizeStatus(latest.status) !== 'pending') {
                    setApproveError({
                        transferId: trId,
                        transferNumber: trNum,
                        message: `Transfer #${trNum} cannot be approved because it has already transitioned to "${latest.status}". Only transfers in "Pending" status can be approved.`,
                        backendDetail: `Live backend status is ${latest.status}`,
                        status: 400
                    });
                    fetchTransfers();
                    return;
                }
            }
        } catch (fetchErr) {
            console.warn("Could not pre-fetch latest transfer details, using row data:", fetchErr);
        }

        // 4. Verify source store active status from backend
        const resolvedSrcStoreId = latestTransfer.source_store_id != null ? Number(latestTransfer.source_store_id) : srcStoreId;
        if (resolvedSrcStoreId) {
            try {
                const storeCheck = await checkStoreActiveStatus(resolvedSrcStoreId);
                if (storeCheck.isInactiveOrDeleted) {
                    setInactiveStoreIds((prev) => new Set(prev).add(resolvedSrcStoreId));
                    setApproveError({
                        transferId: trId,
                        transferNumber: trNum,
                        message: "Cannot approve this transfer because its source store is inactive or has been deleted.",
                        backendDetail: storeCheck.reason || "Source store is inactive or has been deleted",
                        status: 400
                    });
                    return;
                }
            } catch (err) {
                console.warn("Could not check store active status:", err);
            }
        }

        setConfirmApproveTransfer(latestTransfer);
    };

    const handleConfirmApprove = async (targetId = null) => {
        if (isApprovingRef.current || approvingTransferId) return;
        const transfer = confirmApproveTransfer;
        const trId = targetId || transfer?.id;
        if (!trId) return;

        const trNum = transfer?.transfer_number || `#${trId}`;

        isApprovingRef.current = true;
        setApprovingTransferId(trId);
        setApproveError(null);

        try {
            const result = await approveStoreTransfer(trId);
            console.log("APPROVE RESULT =>", result);
            const updatedStatus = result?.status || result?.data?.status || "Approved";
            setTransfers((prev) =>
                Array.isArray(prev)
                    ? prev.map((t) =>
                          t.id === trId
                              ? {
                                    ...t,
                                    ...(result && typeof result === "object" ? result : {}),
                                    status: updatedStatus,
                                }
                              : t
                      )
                    : prev
            );
            setConfirmApproveTransfer(null);
            const successText = `Store Transfer ${trNum} approved successfully!`;
            setApproveSuccessMsg(successText);
            notificationService.success(successText);

            // Refresh list and summary after successful approval
            fetchTransfers();
            fetchSummary(selectedStoreId);

            // If details modal is open for this transfer, reload latest backend details
            if (detailsModalOpen && selectedDetailsTransferId === trId) {
                handleOpenDetailsModal(trId);
            }
        } catch (err) {
            console.error(`Approval failed for transfer #${trId}:`, err);
            const status = err?.response?.status;
            const data = err?.response?.data;

            // Robust backend error message extraction
            let rawMsg = data?.message || data?.detail?.message;
            if (!rawMsg && typeof data?.detail === "string") {
                rawMsg = data.detail;
            } else if (!rawMsg && Array.isArray(data?.detail)) {
                rawMsg = data.detail.map(d => d?.msg || (typeof d === "string" ? d : JSON.stringify(d))).join("; ");
            } else if (!rawMsg && typeof data?.detail === "object" && data?.detail !== null) {
                rawMsg = data.detail.message || JSON.stringify(data.detail);
            }
            if (!rawMsg) {
                rawMsg = err?.message || "Failed to approve store transfer";
            }

            let userFriendlyMsg = rawMsg;
            const lowerMsg = String(rawMsg || '').toLowerCase();

            if (lowerMsg.includes("source store is inactive") || lowerMsg.includes("deleted") || lowerMsg.includes("has been deleted")) {
                userFriendlyMsg = "Cannot approve this transfer because its source store is inactive or has been deleted.";
                if (transfer?.source_store_id != null) {
                    setInactiveStoreIds((prev) => new Set(prev).add(Number(transfer.source_store_id)));
                }
            } else if (lowerMsg.includes("pending") || lowerMsg.includes("already approved") || lowerMsg.includes("cannot be approved") || lowerMsg.includes("invalid status")) {
                userFriendlyMsg = `Approval not permitted: Transfer is not in Pending status (${rawMsg}). Please refresh your transfer list.`;
            } else if (lowerMsg.includes("stock") || lowerMsg.includes("inventory") || lowerMsg.includes("insufficient") || lowerMsg.includes("quantity")) {
                userFriendlyMsg = `Approval failed: Insufficient stock in source store for requested item(s) (${rawMsg}).`;
            } else if (status === 400) {
                userFriendlyMsg = `Approval validation failed (HTTP 400): ${rawMsg}`;
            } else if (status === 401 || status === 403) {
                userFriendlyMsg = "Authentication or permission error: You are not authorized to approve store transfers.";
            } else if (status === 404) {
                userFriendlyMsg = `Store transfer #${trId} was not found on the server.`;
            } else if (status === 409) {
                userFriendlyMsg = `Conflict: ${rawMsg}`;
            } else if (status === 422) {
                userFriendlyMsg = `Validation error: ${rawMsg}`;
            }

            setApproveError({
                transferId: trId,
                transferNumber: trNum,
                message: userFriendlyMsg,
                backendDetail: rawMsg,
                status: status || 400
            });
            notificationService.error(userFriendlyMsg);
            setConfirmApproveTransfer(null);
        } finally {
            setApprovingTransferId(null);
            isApprovingRef.current = false;
        }
    };

    // Transfer Rejection State (PUT /api/v1/store-transfers/{transfer_id}/reject)
    const [confirmRejectTransfer, setConfirmRejectTransfer] = useState(null);
    const [rejectionReason, setRejectionReason] = useState("");
    const [rejectReasonError, setRejectReasonError] = useState("");
    const [rejectingTransferId, setRejectingTransferId] = useState(null);
    const [rejectError, setRejectError] = useState(null);
    const [rejectSuccessMsg, setRejectSuccessMsg] = useState("");
    const isRejectingRef = useRef(false);

    const handleRequestReject = (transfer) => {
        if (!transfer || rejectingTransferId || approvingTransferId) return;
        const trId = Number(transfer.id);
        if (!Number.isSafeInteger(trId) || trId <= 0) {
            const msg = "Invalid transfer ID. Store transfer ID must be a positive integer.";
            setRejectError({
                transferId: transfer.id,
                transferNumber: transfer.transfer_number || "",
                message: msg,
                status: 400,
            });
            notificationService.error(msg);
            return;
        }
        const normalized = normalizeStatus(transfer.status);
        if (normalized !== "pending") {
            const trNum = transfer.transfer_number || `#${trId}`;
            const msg = `Cannot reject transfer ${trNum}: Only pending transfers can be rejected (current status is "${transfer.status || "Unknown"}").`;
            setRejectError({
                transferId: trId,
                transferNumber: trNum,
                message: msg,
                status: 400,
            });
            notificationService.error(msg);
            return;
        }
        setRejectError(null);
        setRejectReasonError("");
        setRejectionReason("");
        setConfirmRejectTransfer(transfer);
    };

    const handleConfirmReject = async () => {
        if (!confirmRejectTransfer || rejectingTransferId || isRejectingRef.current) return;
        if (rejectionReason.length > 500) {
            setRejectReasonError("Rejection reason cannot exceed 500 characters.");
            return;
        }

        const transfer = confirmRejectTransfer;
        const trId = Number(transfer.id);
        if (!Number.isSafeInteger(trId) || trId <= 0) {
            setRejectReasonError("Invalid transfer ID.");
            return;
        }
        const trNum = transfer.transfer_number || `#${trId}`;

        isRejectingRef.current = true;
        setRejectingTransferId(trId);
        setRejectError(null);
        setRejectReasonError("");

        try {
            const result = await rejectStoreTransfer(trId, rejectionReason);
            console.log("REJECT RESULT =>", result);
            const updatedStatus = result?.status || result?.data?.status || "Rejected";
            setTransfers((prev) =>
                Array.isArray(prev)
                    ? prev.map((t) =>
                          t.id === trId
                              ? {
                                    ...t,
                                    ...(result && typeof result === "object" ? result : {}),
                                    status: updatedStatus,
                                }
                              : t
                      )
                    : prev
            );
            setConfirmRejectTransfer(null);
            setRejectionReason("");
            const successText = `Store Transfer ${trNum} rejected successfully!`;
            setRejectSuccessMsg(successText);
            notificationService.success(successText);

            // Refresh list and summary after successful rejection
            fetchTransfers();
            fetchSummary(selectedStoreId);

            // If details modal is open for this transfer, reload latest backend details
            if (detailsModalOpen && selectedDetailsTransferId === trId) {
                handleOpenDetailsModal(trId);
            }
        } catch (err) {
            console.error(`Rejection failed for transfer #${trId}:`, err);
            const status = err?.response?.status;
            const data = err?.response?.data;
            const arrayDetail = Array.isArray(data?.detail)
                ? data.detail.map((d) => d?.msg || (typeof d === "string" ? d : JSON.stringify(d))).filter(Boolean).join("; ")
                : null;
            const rawMsg =
                data?.message ||
                data?.detail?.message ||
                (typeof data?.detail === "string" ? data.detail : null) ||
                arrayDetail ||
                err?.message ||
                "Failed to reject store transfer";

            let userFriendlyMsg = rawMsg;
            const lowerMsg = String(rawMsg || '').toLowerCase();

            if (!err?.response) {
                userFriendlyMsg = "Network error: Unable to reject store transfer. Please check your connection.";
            } else if (lowerMsg.includes("only pending transfers can be rejected") || (status === 400 && lowerMsg.includes("pending"))) {
                userFriendlyMsg = "Only pending transfers can be rejected.";
            } else if (status === 400) {
                userFriendlyMsg = `Rejection validation failed: ${rawMsg}`;
            } else if (status === 401) {
                userFriendlyMsg = "Unauthorized (401): Invalid or expired token. Please log in again.";
            } else if (status === 403) {
                userFriendlyMsg = "Permission denied (403): You are not authorized to reject store transfers.";
            } else if (status === 404) {
                userFriendlyMsg = `Store transfer #${trId} not found on the server.`;
            } else if (status === 409) {
                userFriendlyMsg = `Conflict: ${rawMsg}`;
            } else if (status === 422) {
                userFriendlyMsg = `Validation error (422): ${rawMsg}`;
            }

            setRejectError({
                transferId: trId,
                transferNumber: trNum,
                message: userFriendlyMsg,
                backendDetail: rawMsg,
                status: status || 400
            });
            notificationService.error(userFriendlyMsg);
            setConfirmRejectTransfer(null);
            setRejectionReason("");
        } finally {
            setRejectingTransferId(null);
            isRejectingRef.current = false;
        }
    };

    // Transfer Dispatch State (PUT /api/v1/store-transfers/{transfer_id}/dispatch)
    const [confirmDispatchTransfer, setConfirmDispatchTransfer] = useState(null);
    const [dispatchingTransferId, setDispatchingTransferId] = useState(null);
    const [dispatchError, setDispatchError] = useState(null);
    const [dispatchSuccessMsg, setDispatchSuccessMsg] = useState("");
    const isDispatchingRef = useRef(false);

    const handleRequestDispatch = (transfer) => {
        if (!transfer || dispatchingTransferId || approvingTransferId || rejectingTransferId) return;
        setDispatchError(null);
        setConfirmDispatchTransfer(transfer);
    };

    const handleConfirmDispatch = async () => {
        if (!confirmDispatchTransfer || dispatchingTransferId || isDispatchingRef.current) return;
        const transfer = confirmDispatchTransfer;
        const trId = transfer.id;
        const trNum = transfer.transfer_number || `#${trId}`;

        isDispatchingRef.current = true;
        setDispatchingTransferId(trId);
        setDispatchError(null);

        try {
            const result = await dispatchStoreTransfer(trId);
            console.log("DISPATCH RESULT =>", result);
            setConfirmDispatchTransfer(null);
            setDispatchSuccessMsg(`Store Transfer ${trNum} dispatched successfully!`);

            // Refresh list and summary after successful dispatch
            fetchTransfers();
            fetchSummary(selectedStoreId);

            // If details modal is open for this transfer, reload latest backend details
            if (detailsModalOpen && selectedDetailsTransferId === trId) {
                handleOpenDetailsModal(trId);
            }
        } catch (err) {
            console.error(`Dispatch failed for transfer #${trId}:`, err);
            const status = err?.response?.status;
            const data = err?.response?.data;
            const rawMsg =
                data?.message ||
                data?.detail?.message ||
                (typeof data?.detail === "string" ? data.detail : null) ||
                err?.message ||
                "Failed to dispatch store transfer";

            let userFriendlyMsg = rawMsg;
            const lowerMsg = String(rawMsg || '').toLowerCase();

            if (lowerMsg.includes("only approved transfers can be dispatched") || (status === 400 && lowerMsg.includes("approved"))) {
                userFriendlyMsg = "Cannot dispatch this transfer because it is not currently Approved. Only approved transfers can be dispatched.";
            } else if (status === 400) {
                userFriendlyMsg = `Dispatch validation failed: ${rawMsg}`;
            } else if (status === 401 || status === 403) {
                userFriendlyMsg = "Authentication or permission error: You are not authorized to dispatch store transfers.";
            } else if (status === 404) {
                userFriendlyMsg = `Store transfer #${trId} not found on the server.`;
            } else if (status === 409) {
                userFriendlyMsg = `Conflict: ${rawMsg}`;
            } else if (status === 422) {
                userFriendlyMsg = `Validation error: ${rawMsg}`;
            }

            setDispatchError({
                transferId: trId,
                transferNumber: trNum,
                message: userFriendlyMsg,
                backendDetail: rawMsg,
                status: status || 400
            });
            setConfirmDispatchTransfer(null);
        } finally {
            setDispatchingTransferId(null);
            isDispatchingRef.current = false;
        }
    };

    // Transfer Receive State (PUT /api/v1/store-transfers/{transfer_id}/receive)
    const [confirmReceiveTransfer, setConfirmReceiveTransfer] = useState(null);
    const [receivingTransferId, setReceivingTransferId] = useState(null);
    const [receiveError, setReceiveError] = useState(null);
    const [receiveSuccessMsg, setReceiveSuccessMsg] = useState("");
    const isReceivingRef = useRef(false);

    const handleRequestReceive = (transfer) => {
        if (!transfer || receivingTransferId || approvingTransferId || rejectingTransferId || dispatchingTransferId) return;
        setReceiveError(null);
        setConfirmReceiveTransfer(transfer);
    };

    const handleConfirmReceive = async () => {
        if (!confirmReceiveTransfer || receivingTransferId || isReceivingRef.current) return;
        const transfer = confirmReceiveTransfer;
        const trId = transfer.id;
        const trNum = transfer.transfer_number || `#${trId}`;

        isReceivingRef.current = true;
        setReceivingTransferId(trId);
        setReceiveError(null);

        try {
            const result = await receiveStoreTransfer(trId);
            console.log("RECEIVE RESULT =>", result);
            setConfirmReceiveTransfer(null);
            setReceiveSuccessMsg(`Store Transfer ${trNum} received successfully!`);

            // Refresh list and summary after successful receipt
            fetchTransfers();
            fetchSummary(selectedStoreId);

            // If details modal is open for this transfer, reload latest backend details
            if (detailsModalOpen && selectedDetailsTransferId === trId) {
                handleOpenDetailsModal(trId);
            }
        } catch (err) {
            console.error(`Receive failed for transfer #${trId}:`, err);
            const status = err?.response?.status;
            const data = err?.response?.data;
            const rawMsg =
                data?.message ||
                data?.detail?.message ||
                (typeof data?.detail === "string" ? data.detail : null) ||
                err?.message ||
                "Failed to receive store transfer";

            let userFriendlyMsg = rawMsg;
            const lowerMsg = String(rawMsg || '').toLowerCase();

            if (lowerMsg.includes("only dispatched transfers can be received") || (status === 400 && lowerMsg.includes("dispatched"))) {
                userFriendlyMsg = "Cannot receive this transfer because it has not been dispatched yet. Only dispatched transfers can be received.";
            } else if (status === 400) {
                userFriendlyMsg = `Receive validation failed: ${rawMsg}`;
            } else if (status === 401 || status === 403) {
                userFriendlyMsg = "Authentication or permission error: You are not authorized to receive store transfers.";
            } else if (status === 404) {
                userFriendlyMsg = `Store transfer #${trId} not found on the server.`;
            } else if (status === 409) {
                userFriendlyMsg = `Conflict: ${rawMsg}`;
            } else if (status === 422) {
                userFriendlyMsg = `Validation error: ${rawMsg}`;
            }

            setReceiveError({
                transferId: trId,
                transferNumber: trNum,
                message: userFriendlyMsg,
                backendDetail: rawMsg,
                status: status || 400
            });
            setConfirmReceiveTransfer(null);
        } finally {
            setReceivingTransferId(null);
            isReceivingRef.current = false;
        }
    };

    // Transfer Receive With Discrepancy State (POST /api/v1/store-transfers/{transfer_id}/receive-with-discrepancy)
    const [discrepancyModalOpen, setDiscrepancyModalOpen] = useState(false);
    const [discrepancyTransfer, setDiscrepancyTransfer] = useState(null);
    const [verifyingDiscrepancyStatusId, setVerifyingDiscrepancyStatusId] = useState(null);
    const [discrepancyItems, setDiscrepancyItems] = useState([]);
    const [discrepancyNotes, setDiscrepancyNotes] = useState("Received with discrepancy");
    const [receivingDiscrepancyTransferId, setReceivingDiscrepancyTransferId] = useState(null);
    const [discrepancyError, setDiscrepancyError] = useState(null);
    const [discrepancySuccessMsg, setDiscrepancySuccessMsg] = useState("");
    const [discrepancyStatusWarning, setDiscrepancyStatusWarning] = useState("");
    const isSubmittingDiscrepancyRef = useRef(false);

    // Requirement 3, 4, 5: Fetch selected transfer's actual status from backend before enabling/opening Receive With Discrepancy
    const handleRequestReceiveWithDiscrepancy = async (transfer) => {
        if (!transfer || receivingDiscrepancyTransferId || isSubmittingDiscrepancyRef.current) return;
        const trId = Number(transfer.id);
        if (!Number.isSafeInteger(trId) || trId <= 0) return;

        setDiscrepancyError(null);
        setDiscrepancyStatusWarning("");
        setVerifyingDiscrepancyStatusId(trId);

        try {
            // Live status fetch directly from GET /api/v1/store-transfers/{transfer_id}
            const liveTransfer = await getStoreTransferById(trId);
            console.log(`VERIFIED LIVE TRANSFER #${trId} BEFORE RECEIVE WITH DISCREPANCY =>`, liveTransfer);

            const liveStatusNorm = normalizeStatus(liveTransfer?.status);

            // Allow this API action only when the transfer status is 'dispatched'
            if (liveStatusNorm !== 'dispatched') {
                const currentStatusDisplay = liveTransfer?.status || transfer.status || 'Unknown';
                let reason = `Current status is "${currentStatusDisplay}".`;
                if (liveStatusNorm === 'pending') {
                    reason += " Transfer is pending approval. It must be approved and dispatched before receiving with discrepancy.";
                } else if (liveStatusNorm === 'approved') {
                    reason += " Transfer is approved but has not been dispatched yet. Please dispatch it first.";
                } else if (liveStatusNorm === 'received') {
                    reason += " Transfer has already been received.";
                } else if (liveStatusNorm === 'rejected') {
                    reason += " Transfer was rejected and cannot be received.";
                }

                const msg = `Cannot receive with discrepancy: Only dispatched transfers can be received with discrepancy. ${reason}`;
                setDiscrepancyStatusWarning(msg);
                setDiscrepancyError({
                    transferId: trId,
                    transferNumber: liveTransfer?.transfer_number || transfer.transfer_number || `#${trId}`,
                    message: msg,
                    status: 400
                });

                // Update local transfer record with latest real status
                setTransfers(prev => prev.map(t => t.id === trId ? { ...t, ...liveTransfer } : t));
                return;
            }

            // Populate items from live server record
            const rawItems = Array.isArray(liveTransfer?.items) && liveTransfer.items.length > 0
                ? liveTransfer.items
                : (Array.isArray(transfer.items) && transfer.items.length > 0 ? transfer.items : []);

            const initialFormItems = rawItems.map(it => {
                const prodId = Number(it.product_id ?? it.productId ?? it.id);
                const dispQty = Number(it.quantity ?? it.dispatched_quantity ?? it.qty ?? 0);
                return {
                    product_id: prodId,
                    product_name: it.product_name || it.name || `Product #${prodId}`,
                    sku: it.sku || '—',
                    dispatched_quantity: dispQty,
                    received_quantity: dispQty, // Default all received, user enters damaged/missing
                    damaged_quantity: 0,
                    missing_quantity: 0,
                    remarks: "",
                    userEditedRemarks: false
                };
            });

            setDiscrepancyTransfer(liveTransfer);
            setDiscrepancyItems(initialFormItems);
            setDiscrepancyNotes("Received with discrepancy");
            setDiscrepancyModalOpen(true);
        } catch (err) {
            console.error(`Failed to verify status for transfer #${trId}:`, err);
            const errMsg = err?.response?.data?.message || err?.response?.data?.detail || err?.message || "Failed to verify transfer status";
            setDiscrepancyError({
                transferId: trId,
                transferNumber: transfer.transfer_number || `#${trId}`,
                message: `Could not verify transfer status with the server: ${errMsg}`,
                status: err?.response?.status || 400
            });
        } finally {
            setVerifyingDiscrepancyStatusId(null);
        }
    };

    const handleUpdateDiscrepancyItem = (index, field, value) => {
        setDiscrepancyItems(prev => {
            const next = [...prev];
            const item = { ...next[index] };

            if (field === 'remarks') {
                item.remarks = String(value).slice(0, 255);
                item.userEditedRemarks = true;
            } else {
                const num = value === '' ? '' : Math.max(0, parseInt(value, 10) || 0);
                item[field] = num;

                // Auto-sync remarks if user has not manually customized remarks
                const recQty = Number(field === 'received_quantity' ? (num === '' ? 0 : num) : (item.received_quantity || 0));
                const dmgQty = Number(field === 'damaged_quantity' ? (num === '' ? 0 : num) : (item.damaged_quantity || 0));
                const misQty = Number(field === 'missing_quantity' ? (num === '' ? 0 : num) : (item.missing_quantity || 0));

                if (!item.userEditedRemarks) {
                    const parts = [];
                    if (dmgQty > 0) parts.push(`${dmgQty} product${dmgQty > 1 ? 's' : ''} damaged`);
                    if (misQty > 0) parts.push(`${misQty} product${misQty > 1 ? 's' : ''} missing`);
                    item.remarks = parts.join(' and ');
                }
            }
            next[index] = item;
            return next;
        });
    };

    const handleRemarksChange = (index, value) => {
        setDiscrepancyItems(prev => {
            const next = [...prev];
            next[index] = {
                ...next[index],
                remarks: String(value).slice(0, 255),
                userEditedRemarks: true
            };
            return next;
        });
    };

    const getDiscrepancyValidationErrors = () => {
        if (!discrepancyTransfer) return ["No transfer selected."];
        if (normalizeStatus(discrepancyTransfer.status) !== 'dispatched') {
            return [`Transfer status is "${discrepancyTransfer.status}". Only dispatched transfers can be received with discrepancy.`];
        }
        if (!discrepancyItems || discrepancyItems.length === 0) {
            return ["At least one transfer item is required."];
        }

        const errors = [];
        let hasAnyDiscrepancy = false;

        discrepancyItems.forEach((it, idx) => {
            const prodName = it.product_name || `Item #${idx + 1}`;
            const rec = it.received_quantity === '' ? 0 : Number(it.received_quantity);
            const dmg = it.damaged_quantity === '' ? 0 : Number(it.damaged_quantity);
            const mis = it.missing_quantity === '' ? 0 : Number(it.missing_quantity);
            const dispatched = Number(it.dispatched_quantity);

            if (!Number.isSafeInteger(it.product_id) || it.product_id <= 0) {
                errors.push(`${prodName}: Invalid Product ID.`);
            }
            if (!Number.isSafeInteger(rec) || rec < 0) {
                errors.push(`${prodName}: Received quantity must be a non-negative whole number.`);
            }
            if (!Number.isSafeInteger(dmg) || dmg < 0) {
                errors.push(`${prodName}: Damaged quantity must be a non-negative whole number.`);
            }
            if (!Number.isSafeInteger(mis) || mis < 0) {
                errors.push(`${prodName}: Missing quantity must be a non-negative whole number.`);
            }

            const accounted = (Number.isSafeInteger(rec) ? rec : 0) +
                              (Number.isSafeInteger(dmg) ? dmg : 0) +
                              (Number.isSafeInteger(mis) ? mis : 0);

            if (accounted !== dispatched) {
                errors.push(`${prodName}: Accounted quantity (${accounted}) does not match dispatched quantity (${dispatched}). [Received: ${rec || 0} + Damaged: ${dmg || 0} + Missing: ${mis || 0} = ${accounted}]`);
            }

            if (dmg > 0 || mis > 0 || rec < dispatched) {
                hasAnyDiscrepancy = true;
            }
        });

        if (!hasAnyDiscrepancy) {
            errors.push("No discrepancy reported (0 damaged, 0 missing, all items received). If all products arrived in full sellable condition, please use standard 'Confirm & Receive'.");
        }

        return errors;
    };

    const handleConfirmReceiveWithDiscrepancy = async () => {
        if (!discrepancyTransfer || receivingDiscrepancyTransferId || isSubmittingDiscrepancyRef.current) return;

        const validationErrors = getDiscrepancyValidationErrors();
        if (validationErrors.length > 0) {
            setDiscrepancyError({
                message: validationErrors[0],
                allErrors: validationErrors,
                status: 422
            });
            return;
        }

        const trId = Number(discrepancyTransfer.id);
        const trNum = discrepancyTransfer.transfer_number || `#${trId}`;

        // Requirement 8: Send exact request body structure
        const payload = {
            items: discrepancyItems.map(it => {
                const itemObj = {
                    product_id: Number(it.product_id),
                    received_quantity: Number(it.received_quantity || 0),
                    damaged_quantity: Number(it.damaged_quantity || 0),
                    missing_quantity: Number(it.missing_quantity || 0)
                };
                if (it.remarks && String(it.remarks).trim()) {
                    itemObj.remarks = String(it.remarks).trim().slice(0, 255);
                }
                return itemObj;
            }),
            notes: discrepancyNotes ? String(discrepancyNotes).trim().slice(0, 500) : "Received with discrepancy"
        };

        isSubmittingDiscrepancyRef.current = true;
        setReceivingDiscrepancyTransferId(trId);
        setDiscrepancyError(null);

        try {
            const result = await receiveStoreTransferWithDiscrepancy(trId, payload);
            console.log("RECEIVE WITH DISCREPANCY RESULT =>", result);

            setDiscrepancyModalOpen(false);
            setDiscrepancyTransfer(null);
            setDiscrepancyItems([]);

            const totalRec = result?.total_received_quantity ?? payload.items.reduce((acc, it) => acc + it.received_quantity, 0);
            const totalDmg = result?.total_damaged_quantity ?? payload.items.reduce((acc, it) => acc + it.damaged_quantity, 0);
            const totalMis = result?.total_missing_quantity ?? payload.items.reduce((acc, it) => acc + it.missing_quantity, 0);

            setDiscrepancySuccessMsg(
                `Store Transfer ${trNum} received with discrepancy recorded! (Received: ${totalRec}, Damaged: ${totalDmg}, Missing: ${totalMis})`
            );

            // Requirement 12: On successful response, update transfer status, discrepancy details, and transfer summary using real API data
            fetchTransfers();
            fetchSummary(selectedStoreId);

            // If details modal is open for this transfer, reload latest backend details
            if (detailsModalOpen && selectedDetailsTransferId === trId) {
                handleOpenDetailsModal(trId);
            }
        } catch (err) {
            console.error(`Receive with discrepancy failed for transfer #${trId}:`, err);
            const status = err?.response?.status;
            const data = err?.response?.data;

            let userFriendlyMsg = "";
            let backendDetail = "";

            if (status === 400) {
                backendDetail = data?.message || data?.detail?.message || (typeof data?.detail === 'string' ? data.detail : null) || err?.message || "Bad Request";
                if (String(backendDetail).toLowerCase().includes("only dispatched transfers")) {
                    userFriendlyMsg = "Cannot receive with discrepancy: Only dispatched transfers can be received with discrepancy. Please check the transfer status.";
                } else {
                    userFriendlyMsg = `Discrepancy receipt rejected (400): ${backendDetail}`;
                }
            } else if (status === 422) {
                if (Array.isArray(data?.detail)) {
                    backendDetail = data.detail.map(d => {
                        const loc = Array.isArray(d.loc) ? d.loc.filter(l => l !== 'body').join('.') : '';
                        return `${loc ? `[${loc}]: ` : ''}${d.msg || 'Invalid value'}`;
                    }).join('; ');
                } else {
                    backendDetail = data?.message || (typeof data?.detail === 'string' ? data.detail : null) || err?.message || "Validation Error";
                }
                userFriendlyMsg = `Validation failed (422): ${backendDetail}`;
            } else if (status === 401 || status === 403) {
                userFriendlyMsg = "Authentication or permission error: You are not authorized to perform this action.";
                backendDetail = data?.message || err?.message || "Unauthorized";
            } else if (status === 404) {
                userFriendlyMsg = `Store transfer #${trId} was not found on the server.`;
                backendDetail = "Not Found";
            } else {
                backendDetail = data?.message || (typeof data?.detail === 'string' ? data.detail : null) || err?.message || "An unexpected error occurred";
                userFriendlyMsg = `Failed to process discrepancy receipt: ${backendDetail}`;
            }

            setDiscrepancyError({
                transferId: trId,
                transferNumber: trNum,
                message: userFriendlyMsg,
                backendDetail: backendDetail,
                status: status || 400
            });
        } finally {
            setReceivingDiscrepancyTransferId(null);
            isSubmittingDiscrepancyRef.current = false;
        }
    };

    // Helper: Normalize status string for consistent comparisons
    const normalizeStatus = (status) => String(status || '').trim().toLowerCase();

    // Format Date helper
    const formatDateTime = (dateStr) => {
        if (!dateStr) return "—";
        try {
            const d = new Date(dateStr);
            if (Number.isNaN(d.getTime())) return String(dateStr);
            return d.toLocaleString("en-IN", {
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
                hour: "2-digit",
                minute: "2-digit",
                hour12: true,
            });
        } catch {
            return String(dateStr);
        }
    };

    // Load available stores list on mount for selector (handles direct JSON array or wrapped response)
    useEffect(() => {
        let isMounted = true;
        listStores()
            .then((res) => {
                if (!isMounted) return;
                let list = [];
                if (Array.isArray(res)) {
                    list = res;
                } else if (Array.isArray(res?.data)) {
                    list = res.data;
                } else if (Array.isArray(res?.stores)) {
                    list = res.stores;
                } else if (Array.isArray(res?.data?.stores)) {
                    list = res.data.stores;
                } else if (Array.isArray(res?.items)) {
                    list = res.items;
                }
                console.log("STORES API PROCESSED LIST =>", list);
                setStores(list);

                const inactiveSet = new Set();
                list.forEach((s) => {
                    if (s.is_active === false || s.status === 'inactive' || s.status === 'deactivated' || s.deleted_at || s.is_deleted) {
                        inactiveSet.add(Number(s.id));
                    }
                });
                if (inactiveSet.size > 0) {
                    setInactiveStoreIds((prev) => new Set([...prev, ...inactiveSet]));
                }
            })
            .catch((err) => {
                console.warn("Failed to load stores for transfer filter:", err?.message || err);
            });
        return () => {
            isMounted = false;
        };
    }, []);

    // Fetch store transfers from GET /api/v1/store-transfers?skip=0&limit=100
    const fetchTransfers = useCallback(async () => {
        try {
            setLoading(true);
            setError(null);

            // Calls GET /api/v1/store-transfers?skip=0&limit=100
            const responseData = await getStoreTransfers({ skip: 0, limit: 100 });
            const list = extractTransfers(responseData);

            console.log("STORE TRANSFERS API RESPONSE =>", list);
            setTransfers(Array.isArray(list) ? list : []);
        } catch (err) {
            console.error("Failed to fetch store transfers:", err);
            const status = err?.response?.status;
            const rawDetail = err?.response?.data?.detail;
            const arrayDetail = Array.isArray(rawDetail)
                ? rawDetail.map((d) => d?.msg || (typeof d === "string" ? d : JSON.stringify(d))).filter(Boolean).join("; ")
                : null;
            let errorDetail =
                err?.response?.data?.message ||
                err?.response?.data?.detail?.message ||
                (typeof rawDetail === "string" ? rawDetail : null) ||
                arrayDetail ||
                err?.message ||
                "Failed to load store transfers";

            if (!err?.response) {
                errorDetail = "Network error: Unable to load store transfers. Please check your connection.";
            } else if (status === 401 || status === 403) {
                errorDetail = "Authentication error: Please log in to view store transfers.";
            } else if (status === 422) {
                errorDetail = `Validation error: ${errorDetail}`;
            } else if (status >= 500) {
                errorDetail = "Server error: Unable to load store transfers at this time.";
            }

            setError(errorDetail);
            setTransfers([]);
        } finally {
            setLoading(false);
        }
    }, []);

    // Fetch Summary from GET /api/v1/store-transfers/summary?store_id=...
    const fetchSummary = useCallback(async (storeId) => {
        try {
            setSummaryLoading(true);
            setSummaryError(null);

            const storeParam = storeId && storeId !== "all" ? Number(storeId) : null;
            const data = await getStoreTransfersSummary(storeParam);
            console.log("STORE TRANSFERS SUMMARY RESPONSE =>", data);
            setSummary(data || null);
        } catch (err) {
            console.warn("Store transfers summary notice:", err?.message || err);
            const msg =
                err?.response?.data?.message ||
                err?.response?.data?.detail ||
                err?.message ||
                "Summary metrics unavailable";
            setSummaryError(typeof msg === "string" ? msg : "Summary metrics unavailable");
            setSummary(null);
        } finally {
            setSummaryLoading(false);
        }
    }, []);

    // Initial load: fetch complete transfers list
    useEffect(() => {
        fetchTransfers();
    }, [fetchTransfers]);

    // Fetch summary whenever selected store changes
    useEffect(() => {
        fetchSummary(selectedStoreId);
    }, [selectedStoreId, fetchSummary]);

    const handleRefresh = () => {
        fetchTransfers();
        fetchSummary(selectedStoreId);
    };

    const handleCreateSuccess = (newTransfer) => {
        const transferNum = newTransfer?.transfer_number || (newTransfer?.id ? `#${newTransfer.id}` : "");
        setCreateSuccessMsg(`Stock Transfer ${transferNum} created successfully! (201 Created)`);
        fetchTransfers();
        fetchSummary(selectedStoreId);
    };

    const toggleExpandRow = (id) => {
        setExpandedTransferIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }
            return next;
        });
    };

    // Safe transfers array
    const safeTransfers = Array.isArray(transfers) ? transfers : [];

    // Authoritative counts from GET /api/v1/store-transfers/summary with fallback to loaded list
    const totalTransfersVal = summary?.total_transfers != null ? summary.total_transfers : safeTransfers.length;
    const pendingTransfersVal = summary?.pending_transfers != null ? summary.pending_transfers : safeTransfers.filter((t) => normalizeStatus(t.status) === 'pending').length;
    const receivedTransfersVal = summary?.received_transfers != null ? summary.received_transfers : safeTransfers.filter((t) => normalizeStatus(t.status) === 'received').length;
    const rejectedTransfersVal = summary?.rejected_transfers != null ? summary.rejected_transfers : safeTransfers.filter((t) => normalizeStatus(t.status) === 'rejected').length;
    const approvedTransfersVal = summary?.approved_transfers != null ? summary.approved_transfers : safeTransfers.filter((t) => normalizeStatus(t.status) === 'approved').length;
    const dispatchedTransfersVal = summary?.dispatched_transfers != null ? summary.dispatched_transfers : safeTransfers.filter((t) => normalizeStatus(t.status) === 'dispatched').length;
    const inTransitTransfersVal = summary?.in_transit_transfers != null ? summary.in_transit_transfers : safeTransfers.filter((t) => normalizeStatus(t.status) === 'in-transit').length;
    const totalUnitsVal = summary?.total_units_transferred;

    // Filter and search logic
    const filteredTransfers = useMemo(() => {
        return safeTransfers.filter((tr) => {
            // Store filter (matches either source or destination store)
            if (selectedStoreId !== "all") {
                const sId = String(selectedStoreId);
                const matchesSource = String(tr.source_store_id) === sId;
                const matchesDest = String(tr.destination_store_id) === sId;
                if (!matchesSource && !matchesDest) {
                    return false;
                }
            }

            const st = normalizeStatus(tr.status);
            if (statusFilter !== "all" && st !== normalizeStatus(statusFilter)) {
                return false;
            }

            if (!searchTerm.trim()) return true;

            const term = searchTerm.toLowerCase();
            const trNum = String(tr.transfer_number || tr.id || "").toLowerCase();
            const src = String(tr.source_store_name || "").toLowerCase();
            const dst = String(tr.destination_store_name || "").toLowerCase();
            const approver = String(tr.approved_by_name || "").toLowerCase();
            const itemsMatch = Array.isArray(tr.items) && tr.items.some((it) =>
                String(it.product_name || "").toLowerCase().includes(term) ||
                String(it.sku || "").toLowerCase().includes(term)
            );

            return (
                trNum.includes(term) ||
                src.includes(term) ||
                dst.includes(term) ||
                approver.includes(term) ||
                itemsMatch
            );
        });
    }, [safeTransfers, selectedStoreId, statusFilter, searchTerm]);

    // Pagination calculations
    const totalPages = Math.max(1, Math.ceil(filteredTransfers.length / pageSize));
    const paginatedTransfers = useMemo(() => {
        const start = (page - 1) * pageSize;
        return filteredTransfers.slice(start, start + pageSize);
    }, [filteredTransfers, page, pageSize]);

    // Reset page to 1 on filter/search/store change
    useEffect(() => {
        setPage(1);
    }, [searchTerm, statusFilter, selectedStoreId]);

    // Ensure page stays within totalPages bounds
    useEffect(() => {
        if (page > totalPages && totalPages > 0) {
            setPage(totalPages);
        }
    }, [page, totalPages]);

    return (
        <div className="store-transfers-page-root" style={{ width: '100%', minHeight: '100%' }}>
            <ModuleContainer
            title="Store Transfer"
            subtitle="Transfer products between retail outlets, generate gate passes and track in-transit stock"
            icon={<BsArrowLeftRight />}
            actionBtn={
                <>
                    <button
                        type="button"
                        onClick={() => setIsCreateModalOpen(true)}
                        title="Request Stock Transfer"
                        aria-label="Request Stock Transfer"
                        className="adm-btn-primary"
                    >
                        <BsPlus size={18} />
                        <span>Request Stock Transfer</span>
                    </button>
                </>
            }
        >
            {/* Summary KPI Cards */}

            {/* Create Success Banner */}
            {createSuccessMsg && (
                <div style={{
                    background: '#f0fdf4',
                    border: '1px solid #bbf7d0',
                    color: '#15803d',
                    padding: '12px 18px',
                    borderRadius: 8,
                    marginBottom: 16,
                    fontSize: 13.5,
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                }}>
                    <span>✓ {createSuccessMsg}</span>
                    <button
                        type="button"
                        onClick={() => setCreateSuccessMsg("")}
                        style={{ background: 'transparent', border: 'none', color: '#15803d', cursor: 'pointer', fontSize: 14 }}
                    >
                        ✕
                    </button>
                </div>
            )}

            {/* Approval Error Alert */}
            {approveError && (
                <div style={{
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    borderRadius: 8,
                    padding: '12px 18px',
                    marginBottom: 16,
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: 12
                }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                        <span style={{ fontSize: 16, color: '#dc2626', marginTop: 1 }}>⚠</span>
                        <div>
                            <div style={{ fontWeight: 700, color: '#991b1b', fontSize: 13.5 }}>
                                {approveError.message}
                            </div>
                            {approveError.backendDetail && approveError.backendDetail !== approveError.message && (
                                <div style={{ fontSize: 12, color: '#b91c1c', marginTop: 3 }}>
                                    Backend validation message: <em>{approveError.backendDetail}</em> (HTTP {approveError.status})
                                </div>
                            )}
                            <div style={{ fontSize: 11.5, color: '#6b7280', marginTop: 3 }}>
                                Store Transfer {approveError.transferNumber} remains in its current status. No changes were applied.
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => setApproveError(null)}
                        style={{ background: 'transparent', border: 'none', color: '#991b1b', cursor: 'pointer', fontSize: 16, padding: '2px 6px' }}
                    >
                        ✕
                    </button>
                </div>
            )}

            {/* Approval Success Banner */}
            {approveSuccessMsg && (
                <div style={{
                    background: '#f0fdf4',
                    border: '1px solid #bbf7d0',
                    color: '#15803d',
                    padding: '12px 18px',
                    borderRadius: 8,
                    marginBottom: 16,
                    fontSize: 13.5,
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                }}>
                    <span>✓ {approveSuccessMsg}</span>
                    <button
                        type="button"
                        onClick={() => setApproveSuccessMsg("")}
                        style={{ background: 'transparent', border: 'none', color: '#15803d', cursor: 'pointer', fontSize: 14 }}
                    >
                        ✕
                    </button>
                </div>
            )}

            {/* Rejection Error Alert Banner */}
            {rejectError && (
                <div style={{
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    padding: '12px 18px',
                    borderRadius: 8,
                    marginBottom: 16,
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: 12
                }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                        <span style={{ fontSize: 16, color: '#dc2626', marginTop: 1 }}>⚠</span>
                        <div>
                            <div style={{ fontWeight: 700, color: '#991b1b', fontSize: 13.5 }}>
                                {rejectError.message}
                            </div>
                            {rejectError.backendDetail && rejectError.backendDetail !== rejectError.message && (
                                <div style={{ fontSize: 12, color: '#b91c1c', marginTop: 3 }}>
                                    Backend validation message: <em>{rejectError.backendDetail}</em> (HTTP {rejectError.status})
                                </div>
                            )}
                            <div style={{ fontSize: 11.5, color: '#6b7280', marginTop: 3 }}>
                                Store Transfer {rejectError.transferNumber} remains in its current status. No changes were applied.
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => setRejectError(null)}
                        style={{ background: 'transparent', border: 'none', color: '#991b1b', cursor: 'pointer', fontSize: 16, padding: '2px 6px' }}
                    >
                        ✕
                    </button>
                </div>
            )}

            {/* Rejection Success Banner */}
            {rejectSuccessMsg && (
                <div style={{
                    background: '#f0fdf4',
                    border: '1px solid #bbf7d0',
                    color: '#15803d',
                    padding: '12px 18px',
                    borderRadius: 8,
                    marginBottom: 16,
                    fontSize: 13.5,
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                }}>
                    <span>✓ {rejectSuccessMsg}</span>
                    <button
                        type="button"
                        onClick={() => setRejectSuccessMsg("")}
                        style={{ background: 'transparent', border: 'none', color: '#15803d', cursor: 'pointer', fontSize: 14 }}
                    >
                        ✕
                    </button>
                </div>
            )}

            {/* Dispatch Error Alert Banner */}
            {dispatchError && (
                <div style={{
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    padding: '12px 18px',
                    borderRadius: 8,
                    marginBottom: 16,
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: 12
                }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                        <span style={{ fontSize: 16, color: '#dc2626', marginTop: 1 }}>⚠</span>
                        <div>
                            <div style={{ fontWeight: 700, color: '#991b1b', fontSize: 13.5 }}>
                                {dispatchError.message}
                            </div>
                            {dispatchError.backendDetail && dispatchError.backendDetail !== dispatchError.message && (
                                <div style={{ fontSize: 12, color: '#b91c1c', marginTop: 3 }}>
                                    Backend validation message: <em>{dispatchError.backendDetail}</em> (HTTP {dispatchError.status})
                                </div>
                            )}
                            <div style={{ fontSize: 11.5, color: '#6b7280', marginTop: 3 }}>
                                Store Transfer {dispatchError.transferNumber} remains in its current status. No changes were applied.
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => setDispatchError(null)}
                        style={{ background: 'transparent', border: 'none', color: '#991b1b', cursor: 'pointer', fontSize: 16, padding: '2px 6px' }}
                    >
                        ✕
                    </button>
                </div>
            )}

            {/* Dispatch Success Banner */}
            {dispatchSuccessMsg && (
                <div style={{
                    background: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    color: '#1d4ed8',
                    padding: '12px 18px',
                    borderRadius: 8,
                    marginBottom: 16,
                    fontSize: 13.5,
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                }}>
                    <span>✓ {dispatchSuccessMsg}</span>
                    <button
                        type="button"
                        onClick={() => setDispatchSuccessMsg("")}
                        style={{ background: 'transparent', border: 'none', color: '#1d4ed8', cursor: 'pointer', fontSize: 14 }}
                    >
                        ✕
                    </button>
                </div>
            )}

            {/* Receive Error Alert Banner */}
            {receiveError && (
                <div style={{
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    padding: '12px 18px',
                    borderRadius: 8,
                    marginBottom: 16,
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: 12
                }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                        <span style={{ fontSize: 16, color: '#dc2626', marginTop: 1 }}>⚠</span>
                        <div>
                            <div style={{ fontWeight: 700, color: '#991b1b', fontSize: 13.5 }}>
                                {receiveError.message}
                            </div>
                            {receiveError.backendDetail && receiveError.backendDetail !== receiveError.message && (
                                <div style={{ fontSize: 12, color: '#b91c1c', marginTop: 3 }}>
                                    Backend validation message: <em>{receiveError.backendDetail}</em> (HTTP {receiveError.status})
                                </div>
                            )}
                            <div style={{ fontSize: 11.5, color: '#6b7280', marginTop: 3 }}>
                                Store Transfer {receiveError.transferNumber} remains in its current status. No changes were applied.
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => setReceiveError(null)}
                        style={{ background: 'transparent', border: 'none', color: '#991b1b', cursor: 'pointer', fontSize: 16, padding: '2px 6px' }}
                    >
                        ✕
                    </button>
                </div>
            )}

            {/* Receive Success Banner */}
            {receiveSuccessMsg && (
                <div style={{
                    background: '#ecfdf5',
                    border: '1px solid #a7f3d0',
                    color: '#065f46',
                    padding: '12px 18px',
                    borderRadius: 8,
                    marginBottom: 16,
                    fontSize: 13.5,
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                }}>
                    <span>✓ {receiveSuccessMsg}</span>
                    <button
                        type="button"
                        onClick={() => setReceiveSuccessMsg("")}
                        style={{ background: 'transparent', border: 'none', color: '#065f46', cursor: 'pointer', fontSize: 14 }}
                    >
                        ✕
                    </button>
                </div>
            )}

            {/* Discrepancy Error Alert Banner (e.g. 400 Bad Request / 422 Validation) */}
            {discrepancyError && (
                <div style={{
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    padding: '12px 18px',
                    borderRadius: 8,
                    marginBottom: 16,
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: 12
                }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                        <span style={{ fontSize: 16, color: '#dc2626', marginTop: 1 }}>⚠</span>
                        <div>
                            <div style={{ fontWeight: 700, color: '#991b1b', fontSize: 13.5 }}>
                                {discrepancyError.message}
                            </div>
                            {discrepancyError.backendDetail && discrepancyError.backendDetail !== discrepancyError.message && (
                                <div style={{ fontSize: 12, color: '#b91c1c', marginTop: 3 }}>
                                    Backend validation message: <em>{discrepancyError.backendDetail}</em> (HTTP {discrepancyError.status})
                                </div>
                            )}
                            {Array.isArray(discrepancyError.allErrors) && discrepancyError.allErrors.length > 1 && (
                                <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 12, color: '#991b1b' }}>
                                    {discrepancyError.allErrors.map((err, i) => (
                                        <li key={i}>{err}</li>
                                    ))}
                                </ul>
                            )}
                            {discrepancyError.transferNumber && (
                                <div style={{ fontSize: 11.5, color: '#6b7280', marginTop: 3 }}>
                                    Store Transfer {discrepancyError.transferNumber} status was verified before submission.
                                </div>
                            )}
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => setDiscrepancyError(null)}
                        style={{ background: 'transparent', border: 'none', color: '#991b1b', cursor: 'pointer', fontSize: 16, padding: '2px 6px' }}
                    >
                        ✕
                    </button>
                </div>
            )}

            {/* Discrepancy Status Warning Alert Banner */}
            {discrepancyStatusWarning && (
                <div style={{
                    background: '#fffbeb',
                    border: '1px solid #fde68a',
                    padding: '12px 18px',
                    borderRadius: 8,
                    marginBottom: 16,
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: 12
                }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                        <span style={{ fontSize: 16, color: '#d97706', marginTop: 1 }}>ℹ️</span>
                        <div>
                            <div style={{ fontWeight: 700, color: '#92400e', fontSize: 13.5 }}>
                                Discrepancy Action Restriction Notice
                            </div>
                            <div style={{ fontSize: 12.5, color: '#b45309', marginTop: 2 }}>
                                {discrepancyStatusWarning}
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => setDiscrepancyStatusWarning("")}
                        style={{ background: 'transparent', border: 'none', color: '#92400e', cursor: 'pointer', fontSize: 16, padding: '2px 6px' }}
                    >
                        ✕
                    </button>
                </div>
            )}

            {/* Discrepancy Success Banner */}
            {discrepancySuccessMsg && (
                <div style={{
                    background: '#fffbeb',
                    border: '1px solid #fde68a',
                    color: '#92400e',
                    padding: '12px 18px',
                    borderRadius: 8,
                    marginBottom: 16,
                    fontSize: 13.5,
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <BsCheckCircleFill color="#d97706" /> {discrepancySuccessMsg}
                    </span>
                    <button
                        type="button"
                        onClick={() => setDiscrepancySuccessMsg("")}
                        style={{ background: 'transparent', border: 'none', color: '#92400e', cursor: 'pointer', fontSize: 14 }}
                    >
                        ✕
                    </button>
                </div>
            )}

            {/* Summary Error Alert (Non-blocking) */}
            {summaryError && (
                <div style={{
                    background: '#fffbeb',
                    border: '1px solid #fef3c7',
                    color: '#92400e',
                    padding: '10px 16px',
                    borderRadius: 8,
                    marginBottom: 16,
                    fontSize: 13,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                }}>
                    <span>ℹ️ Summary analytics notice: {summaryError}. Showing direct store transfers list.</span>
                    <button
                        type="button"
                        onClick={() => fetchSummary(selectedStoreId)}
                        style={{
                            background: '#f59e0b',
                            color: '#fff',
                            border: 'none',
                            padding: '4px 10px',
                            borderRadius: 6,
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: 'pointer'
                        }}
                    >
                        Retry Summary
                    </button>
                </div>
            )}



            {/* Summary KPI Cards */}
            <KpiGrid columns={6} ariaLabel="Store Transfer Summary Indicators">
                <KpiCard
                    title="Total Transfers"
                    value={loading && safeTransfers.length === 0 ? '...' : safeTransfers.length.toLocaleString('en-IN')}
                    subtitle="All store transfers"
                    subtitleColor="#64748b"
                    icon={<BsArrowLeftRight />}
                    accentColor="#6366f1"
                    valueColor="#4338ca"
                    loading={loading && safeTransfers.length === 0}
                    active={statusFilter === 'all'}
                    tooltip="Show all transfers"
                    onClick={() => {
                        setStatusFilter('all');
                        setPage(1);
                    }}
                />
                <KpiCard
                    title="Pending"
                    value={loading && safeTransfers.length === 0 ? '...' : pendingTransfersVal.toLocaleString('en-IN')}
                    subtitle="Awaiting approval"
                    subtitleColor="#d97706"
                    icon={<BsClockHistory />}
                    accentColor="#f59e0b"
                    valueColor="#d97706"
                    loading={loading && safeTransfers.length === 0}
                    active={statusFilter === 'Pending'}
                    tooltip="Click to filter pending transfers"
                    onClick={() => {
                        setStatusFilter('Pending');
                        setPage(1);
                    }}
                />
                <KpiCard
                    title="Approved"
                    value={loading && safeTransfers.length === 0 ? '...' : approvedTransfersVal.toLocaleString('en-IN')}
                    subtitle="Ready to dispatch"
                    subtitleColor="#2563eb"
                    icon={<BsCheckCircle />}
                    accentColor="#2563eb"
                    valueColor="#1d4ed8"
                    loading={loading && safeTransfers.length === 0}
                    active={statusFilter === 'Approved'}
                    tooltip="Click to filter approved transfers"
                    onClick={() => {
                        setStatusFilter('Approved');
                        setPage(1);
                    }}
                />
                <KpiCard
                    title="Dispatched"
                    value={loading && safeTransfers.length === 0 ? '...' : dispatchedTransfersVal.toLocaleString('en-IN')}
                    subtitle="In transit"
                    subtitleColor="#7c3aed"
                    icon={<BsTruck />}
                    accentColor="#7c3aed"
                    valueColor="#6d28d9"
                    loading={loading && safeTransfers.length === 0}
                    active={statusFilter === 'Dispatched'}
                    tooltip="Click to filter dispatched transfers"
                    onClick={() => {
                        setStatusFilter('Dispatched');
                        setPage(1);
                    }}
                />
                <KpiCard
                    title="Received"
                    value={loading && safeTransfers.length === 0 ? '...' : receivedTransfersVal.toLocaleString('en-IN')}
                    subtitle="Completed transfers"
                    subtitleColor="#059669"
                    icon={<BsBoxSeam />}
                    accentColor="#10b981"
                    valueColor="#059669"
                    loading={loading && safeTransfers.length === 0}
                    active={statusFilter === 'Received'}
                    tooltip="Click to filter received transfers"
                    onClick={() => {
                        setStatusFilter('Received');
                        setPage(1);
                    }}
                />
                <KpiCard
                    title="Rejected"
                    value={loading && safeTransfers.length === 0 ? '...' : rejectedTransfersVal.toLocaleString('en-IN')}
                    subtitle="Declined requests"
                    subtitleColor="#dc2626"
                    icon={<BsXCircle />}
                    accentColor="#ef4444"
                    valueColor="#dc2626"
                    loading={loading && safeTransfers.length === 0}
                    active={statusFilter === 'Rejected'}
                    tooltip="Click to filter rejected transfers"
                    onClick={() => {
                        setStatusFilter('Rejected');
                        setPage(1);
                    }}
                />
            </KpiGrid>

            {/* Store Transfer Analytics & Insights (from GET /api/v1/store-transfers/summary) */}
            {summary && (
                <div className="st-analytics-panel">
                    <div
                        className="st-analytics-panel-header"
                        onClick={() => setShowAnalytics(!showAnalytics)}
                    >
                        <div className="st-analytics-title-group">
                            <span style={{ fontSize: 18, color: '#6366f1' }}>📊</span>
                            <div>
                                <h3 className="st-analytics-main-title">
                                    Transfer Analytics & Insights
                                </h3>
                                <p className="st-analytics-sub-title">
                                    Route volume, top transferred products, and recent transfer activity
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            className="st-analytics-toggle-btn"
                        >
                            {showAnalytics ? <>Collapse Insights <BsChevronUp size={12} /></> : <>Expand Insights <BsChevronDown size={12} /></>}
                        </button>
                    </div>

                    {showAnalytics && (
                        <div className="st-analytics-grid-4">
                            {/* 1. Top Source Stores */}
                            <div className="st-analytics-card">
                                <div className="st-analytics-card-header">
                                    <BsShop style={{ color: '#6366f1' }} size={14} />
                                    <span className="st-analytics-card-title">
                                        Top Source Stores
                                    </span>
                                </div>
                                {Array.isArray(summary.top_source_stores) && summary.top_source_stores.length > 0 ? (
                                    <div className="st-analytics-list">
                                        {summary.top_source_stores.slice(0, 5).map((st, i) => (
                                            <div key={st.store_id || i} className="st-analytics-row">
                                                <span className="st-analytics-store-name" title={st.store_name}>
                                                    {st.store_name}
                                                </span>
                                                <span className="st-analytics-badge-source">
                                                    {st.transfer_count} transfers
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="st-analytics-empty">No source store data</div>
                                )}
                            </div>

                            {/* 2. Top Destination Stores */}
                            <div className="st-analytics-card">
                                <div className="st-analytics-card-header">
                                    <BsShop style={{ color: '#10b981' }} size={14} />
                                    <span className="st-analytics-card-title">
                                        Top Destination Stores
                                    </span>
                                </div>
                                {Array.isArray(summary.top_destination_stores) && summary.top_destination_stores.length > 0 ? (
                                    <div className="st-analytics-list">
                                        {summary.top_destination_stores.slice(0, 5).map((st, i) => (
                                            <div key={st.store_id || i} className="st-analytics-row">
                                                <span className="st-analytics-store-name" title={st.store_name}>
                                                    {st.store_name}
                                                </span>
                                                <span className="st-analytics-badge-dest">
                                                    {st.transfer_count} transfers
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="st-analytics-empty">No destination store data</div>
                                )}
                            </div>

                            {/* 3. Top Transferred Products */}
                            <div className="st-analytics-card">
                                <div className="st-analytics-card-header">
                                    <BsBoxSeam style={{ color: '#0ea5e9' }} size={14} />
                                    <span className="st-analytics-card-title">
                                        Top Transferred Products
                                    </span>
                                </div>
                                {Array.isArray(summary.top_transferred_products) && summary.top_transferred_products.length > 0 ? (
                                    <div className="st-analytics-list">
                                        {summary.top_transferred_products.slice(0, 5).map((p, i) => (
                                            <div key={p.product_id || i} className="st-analytics-row">
                                                <div className="st-analytics-prod-info">
                                                    <div className="st-analytics-prod-name" title={p.product_name}>
                                                        {p.product_name}
                                                    </div>
                                                    <div className="st-analytics-prod-sku">
                                                        {p.sku ? `SKU: ${p.sku}` : `ID: #${p.product_id}`}
                                                    </div>
                                                </div>
                                                <div className="st-analytics-prod-qty">
                                                    <span className="st-analytics-qty-num">
                                                        {Number(p.total_quantity || 0).toLocaleString('en-IN')}
                                                    </span>
                                                    <span className="st-analytics-qty-unit">units</span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="st-analytics-empty">
                                        No product transfer metrics available
                                    </div>
                                )}
                            </div>

                            {/* 4. Recent Activity Snapshot */}
                            <div className="st-analytics-card">
                                <div className="st-analytics-card-header">
                                    <BsClockHistory style={{ color: '#f59e0b' }} size={14} />
                                    <span className="st-analytics-card-title">
                                        Recent Activity Snapshot
                                    </span>
                                </div>
                                {Array.isArray(summary.recent_transfers) && summary.recent_transfers.length > 0 ? (
                                    <div className="st-analytics-list">
                                        {summary.recent_transfers.slice(0, 5).map((rt, i) => {
                                            const stNorm = normalizeStatus(rt.status);
                                            let badgeBg = '#fef3c7';
                                            let badgeColor = '#b45309';
                                            if (stNorm === 'received') {
                                                badgeBg = '#dcfce7';
                                                badgeColor = '#15803d';
                                            } else if (stNorm === 'rejected') {
                                                badgeBg = '#fee2e2';
                                                badgeColor = '#b91c1c';
                                            } else if (stNorm === 'approved' || stNorm === 'dispatched') {
                                                badgeBg = '#e0e7ff';
                                                badgeColor = '#4338ca';
                                            }
                                            return (
                                                <div key={rt.id || i} className="st-analytics-activity-row">
                                                    <div className="st-analytics-activity-head">
                                                        <span className="st-analytics-activity-tr">
                                                            {rt.transfer_number || `#${rt.id}`}
                                                        </span>
                                                        <span
                                                            className="st-analytics-activity-status"
                                                            style={{ background: badgeBg, color: badgeColor }}
                                                        >
                                                            {rt.status || 'Pending'}
                                                        </span>
                                                    </div>
                                                    <div className="st-analytics-activity-route">
                                                        <span className="st-truncate-text">{rt.source_store_name || 'Source'}</span>
                                                        <span style={{ color: '#94a3b8', flexShrink: 0 }}>→</span>
                                                        <span className="st-truncate-text" style={{ fontWeight: 600, color: '#047857' }}>
                                                            {rt.destination_store_name || 'Destination'}
                                                        </span>
                                                    </div>
                                                    <div className="st-analytics-activity-meta">
                                                        <span>{rt.total_items} item{rt.total_items === 1 ? '' : 's'}</span>
                                                        <span>{formatDateTime(rt.created_at)}</span>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div className="st-analytics-empty">
                                        No recent transfer snapshots found
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Search, Store Selector & Status Filter Toolbar */}
            <SectionCard
                title="Search & Filter Transfers"
                subtitle="Search by transfer #, store, product, SKU, or approver and filter by store or status"
                icon={<BsFilter />}
                iconVariant="blue"
            >
                <div className="st-toolbar-controls">
                    {/* Search Input */}
                    <div className="st-search-input-container">
                        <SearchInput
                            className="st-search-input-wrap"
                            placeholder="Search transfer #, store, product, SKU..."
                            value={searchTerm}
                            onChange={(e) => {
                                setSearchTerm(e.target.value);
                                setPage(1);
                            }}
                            icon={<BsSearch size={14} />}
                            aria-label="Search store transfers"
                        />
                        {searchTerm && (
                            <button
                                type="button"
                                className="st-search-clear-btn"
                                onClick={() => {
                                    setSearchTerm('');
                                    setPage(1);
                                }}
                                title="Clear search"
                                aria-label="Clear search"
                            >
                                <BsX size={14} />
                            </button>
                        )}
                    </div>

                    {/* Status Filter */}
                    <div className="st-filter-group">
                        <label className="st-filter-label" htmlFor="st-status-filter">
                            <BsFilter size={15} /> Status:
                        </label>
                        <select
                            id="st-status-filter"
                            value={statusFilter}
                            onChange={(e) => {
                                setStatusFilter(e.target.value);
                                setPage(1);
                            }}
                            className="st-filter-select"
                        >
                            <option value="all">All Status ({safeTransfers.length})</option>
                            <option value="Pending">Pending ({pendingTransfersVal})</option>
                            <option value="Approved">Approved ({approvedTransfersVal})</option>
                            <option value="Dispatched">Dispatched ({dispatchedTransfersVal})</option>
                            <option value="Received">Received ({receivedTransfersVal})</option>
                            <option value="Rejected">Rejected ({rejectedTransfersVal})</option>
                        </select>
                    </div>

                    {(searchTerm || statusFilter !== 'all') && (
                        <button
                            type="button"
                            className="adm-btn-secondary st-reset-btn"
                            onClick={() => {
                                setSearchTerm('');
                                setStatusFilter('all');
                                setPage(1);
                            }}
                            title="Reset all filters"
                        >
                            <BsArrowRepeat size={13} />
                            <span>Reset</span>
                        </button>
                    )}
                </div>
            </SectionCard>

            {/* Store Transfers Table Container */}
            <SectionCard
                title="Store Transfer Directory"
                icon={<BsArrowLeftRight />}
                iconVariant="blue"
            >
                <div className="store-transfers-table-container dashboard-table-wrap custom-scrollbar">
                    <table className="store-transfers-table dashboard-table" style={{ width: '100%', tableLayout: 'auto' }}>
                        <thead className="st-thead">
                            <tr className="st-thead-row">
                                <th className="st-th st-col-tr-num">Transfer Number</th>
                                <th className="st-th st-col-src-store">Source Store</th>
                                <th className="st-th st-col-dst-store">Destination Store</th>
                                <th className="st-th st-col-product">Product Details</th>
                                <th className="st-th st-col-items st-th-center">Total Items</th>
                                <th className="st-th st-col-qty st-th-center">Quantity</th>
                                <th className="st-th st-col-status st-th-center">Status</th>
                                <th className="st-th st-col-date st-th-center">Created Date &amp; Time</th>
                                <th className="st-th st-col-approver">Approved By</th>
                                <th className="st-th st-col-actions st-th-center">Actions</th>
                            </tr>
                        </thead>
                    <tbody>
                        {loading ? (
                            <tr>
                                <td colSpan="10" style={{ textAlign: 'center', padding: '36px 16px', color: '#6b7280' }}>
                                    <div style={{
                                        display: 'inline-block',
                                        width: 24,
                                        height: 24,
                                        border: '3px solid #e5e7eb',
                                        borderTopColor: '#6366f1',
                                        borderRadius: '50%',
                                        animation: 'spin 1s linear infinite',
                                        marginBottom: 8
                                    }} />
                                    <div>Loading store transfers from backend...</div>
                                </td>
                            </tr>
                        ) : error ? (
                            <tr>
                                <td colSpan="10" style={{ textAlign: 'center', padding: '32px 16px', color: '#dc2626' }}>
                                    <div style={{ fontWeight: 600, marginBottom: 8 }}>{error}</div>
                                    <button
                                        type="button"
                                        onClick={handleRefresh}
                                        style={{
                                            background: '#dc2626',
                                            color: '#fff',
                                            border: 'none',
                                            padding: '6px 14px',
                                            borderRadius: 6,
                                            fontSize: 12.5,
                                            fontWeight: 600,
                                            cursor: 'pointer'
                                        }}
                                    >
                                        Try Again
                                    </button>
                                </td>
                            </tr>
                        ) : paginatedTransfers.length === 0 ? (
                            <tr>
                                <td colSpan="10" style={{ textAlign: 'center', padding: '36px 16px', color: '#6b7280', fontSize: 13.5 }}>
                                    {searchTerm || statusFilter !== "all"
                                        ? "No store transfers found matching your filters."
                                        : "No store transfers found."}
                                </td>
                            </tr>
                        ) : (
                            paginatedTransfers.map((tr) => {
                                const trId = tr.id;
                                const trNum = tr.transfer_number || (trId ? `#${trId}` : '—');
                                const isSrcInactive = tr.source_store_id != null && inactiveStoreIds.has(Number(tr.source_store_id));
                                const srcStore = tr.source_store_name || (tr.source_store_id != null ? `Store #${tr.source_store_id}` : '—');
                                const dstStore = tr.destination_store_name || (tr.destination_store_id != null ? `Store #${tr.destination_store_id}` : '—');
                                const statusRaw = tr.status || 'Pending';
                                const statusNorm = normalizeStatus(statusRaw);

                                // Total items & quantity
                                const itemsArray = Array.isArray(tr.items) ? tr.items : [];
                                const totalItems = tr.total_items ?? (itemsArray.length > 0 ? itemsArray.length : 1);
                                const totalQuantity = tr.total_quantity ?? (
                                    itemsArray.length > 0
                                        ? itemsArray.reduce((acc, it) => acc + (Number(it.quantity) || 0), 0)
                                        : 0
                                );

                                const createdDate = formatDateTime(tr.created_at);
                                const approvedBy = tr.approved_by_name || '—';
                                const isExpanded = expandedTransferIds.has(trId);

                                return (
                                    <React.Fragment key={trId || trNum}>
                                        <tr className="st-tbody-row" style={{ borderBottom: isExpanded ? 'none' : '1px solid #f1f5f9', background: isExpanded ? '#fafafa' : '#fff' }}>
                                            {/* Transfer Number */}
                                            <td className="st-col-tr-num">
                                                <div className="st-tr-num-wrap">
                                                    <span className="st-code-badge">{trNum}</span>
                                                </div>
                                            </td>

                                            {/* Source Store */}
                                            <td className="st-col-src-store">
                                                <div className="st-store-cell">
                                                    <BsShop className="st-store-icon st-icon-src" size={13} />
                                                    <span className="st-store-name" title={srcStore}>{srcStore}</span>
                                                    {isSrcInactive && (
                                                        <span
                                                            className="st-inactive-badge"
                                                            title="Source store is inactive or has been deleted"
                                                        >
                                                            Inactive
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            {/* Destination Store */}
                                            <td className="st-col-dst-store">
                                                <div className="st-store-cell">
                                                    <BsShop className="st-store-icon st-icon-dst" size={13} />
                                                    <span className="st-store-name" title={dstStore}>{dstStore}</span>
                                                </div>
                                            </td>

                                            {/* Product Details */}
                                            <td className="st-col-product">
                                                {itemsArray.length > 0 ? (
                                                    <div className="st-product-wrap">
                                                        <span className="st-product-name" title={itemsArray[0].product_name || `Product #${itemsArray[0].product_id}`}>
                                                            {itemsArray[0].product_name || `Product #${itemsArray[0].product_id}`}
                                                        </span>
                                                        <div className="st-product-sub">
                                                            {itemsArray[0].sku && <span>SKU: {itemsArray[0].sku}</span>}
                                                            {itemsArray.length > 1 && (
                                                                <span className="st-more-items-badge">
                                                                    +{itemsArray.length - 1} more item{itemsArray.length > 2 ? 's' : ''}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <span className="st-empty-dash">—</span>
                                                )}
                                            </td>

                                            {/* Total Items */}
                                            <td className="st-col-items st-td-center">
                                                <span className="st-items-count">{totalItems}</span>
                                            </td>

                                            {/* Quantity */}
                                            <td className="st-col-qty st-td-center">
                                                <span className="st-quantity-val">{Number(totalQuantity).toLocaleString()}</span>
                                            </td>

                                            {/* Status Badge */}
                                            <td className="st-col-status st-td-center">
                                                <StatusBadge
                                                    variant={
                                                        statusNorm === 'received'
                                                            ? 'success'
                                                            : statusNorm === 'approved' || statusNorm === 'dispatched'
                                                            ? 'info'
                                                            : statusNorm === 'pending'
                                                            ? 'warning'
                                                            : statusNorm === 'rejected'
                                                            ? 'danger'
                                                            : 'neutral'
                                                    }
                                                    label={
                                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                                            <span className="st-status-dot" />
                                                            <span>{statusRaw}</span>
                                                        </span>
                                                    }
                                                />
                                            </td>

                                            {/* Created Date */}
                                            <td className="st-col-date st-td-center">
                                                <span className="st-date-text">{createdDate}</span>
                                            </td>

                                            {/* Approved By */}
                                            <td className="st-col-approver">
                                                {approvedBy !== '—' ? (
                                                    <div className="st-approver-wrap">
                                                        <BsShieldCheck className="st-approver-icon" size={13} />
                                                        <span className="st-approver-name" title={approvedBy}>{approvedBy}</span>
                                                    </div>
                                                ) : (
                                                    <span className="st-empty-dash">—</span>
                                                )}
                                            </td>

                                            {/* Transfer Actions */}
                                            <td className="st-col-actions st-td-center">
                                                <div className="st-actions-wrapper">
                                                    {/* 1. View button */}
                                                    <button
                                                        type="button"
                                                        className="store-transfer-action-btn store-transfer-btn-view"
                                                        data-tooltip="View Transfer Details"
                                                        title="View Transfer Details"
                                                        aria-label="View Transfer Details"
                                                        onClick={() => handleOpenDetailsModal(trId)}
                                                    >
                                                        <BsEye size={14} />
                                                    </button>

                                                    {/* Subtle visual divider before status progression buttons */}
                                                    <span className="st-action-divider" />

                                                    {/* 2. Status-based Workflow Progression Actions (always visible, disabled when not applicable) */}
                                                    {/* Approve (Pending transfers) */}
                                                    <button
                                                        type="button"
                                                        className="store-transfer-action-btn store-transfer-btn-approve"
                                                        onClick={() => handleRequestApprove(tr)}
                                                        disabled={statusNorm !== 'pending' || isSrcInactive || approvingTransferId === trId || rejectingTransferId === trId || dispatchingTransferId === trId || receivingTransferId === trId}
                                                        data-tooltip={isSrcInactive ? "Cannot approve: Source store is inactive" : statusNorm !== 'pending' ? `Approve (Only for Pending transfers)` : "Approve Transfer"}
                                                        title={isSrcInactive ? "Cannot approve this transfer because its source store is inactive or has been deleted." : statusNorm !== 'pending' ? "Only pending transfers can be approved" : "Approve this stock transfer"}
                                                        aria-label="Approve this stock transfer"
                                                        style={(statusNorm !== 'pending' || isSrcInactive) ? { opacity: 0.45, cursor: 'not-allowed' } : {}}
                                                    >
                                                        {approvingTransferId === trId ? (
                                                            <span style={{ display: 'inline-block', width: 13, height: 13, border: '2px solid currentColor', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
                                                        ) : (
                                                            <BsCheckCircle size={14} />
                                                        )}
                                                    </button>

                                                    {/* Reject (Pending transfers) */}
                                                    <button
                                                        type="button"
                                                        className="store-transfer-action-btn store-transfer-btn-reject"
                                                        onClick={() => handleRequestReject(tr)}
                                                        disabled={statusNorm !== 'pending' || rejectingTransferId === trId || approvingTransferId === trId || dispatchingTransferId === trId || receivingTransferId === trId}
                                                        data-tooltip={statusNorm !== 'pending' ? "Reject (Only for Pending transfers)" : "Reject Transfer"}
                                                        title={statusNorm !== 'pending' ? "Only pending transfers can be rejected" : "Reject this stock transfer"}
                                                        aria-label="Reject this stock transfer"
                                                        style={statusNorm !== 'pending' ? { opacity: 0.45, cursor: 'not-allowed' } : {}}
                                                    >
                                                        {rejectingTransferId === trId ? (
                                                            <span style={{ display: 'inline-block', width: 13, height: 13, border: '2px solid currentColor', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
                                                        ) : (
                                                            <BsXCircle size={14} />
                                                        )}
                                                    </button>

                                                    {/* Dispatch (Approved transfers) */}
                                                    <button
                                                        type="button"
                                                        className="store-transfer-action-btn store-transfer-btn-dispatch"
                                                        onClick={() => handleRequestDispatch(tr)}
                                                        disabled={statusNorm !== 'approved' || dispatchingTransferId === trId || approvingTransferId === trId || rejectingTransferId === trId || receivingTransferId === trId}
                                                        data-tooltip={statusNorm !== 'approved' ? "Dispatch (Only for Approved transfers)" : "Dispatch Transfer"}
                                                        title={statusNorm !== 'approved' ? "Only approved transfers can be dispatched" : "Dispatch this approved stock transfer"}
                                                        aria-label="Dispatch this approved stock transfer"
                                                        style={statusNorm !== 'approved' ? { opacity: 0.45, cursor: 'not-allowed' } : {}}
                                                    >
                                                        {dispatchingTransferId === trId ? (
                                                            <span style={{ display: 'inline-block', width: 13, height: 13, border: '2px solid currentColor', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
                                                        ) : (
                                                            <BsTruck size={14} />
                                                        )}
                                                    </button>

                                                    {/* Receive (Dispatched transfers) */}
                                                    <button
                                                        type="button"
                                                        className="store-transfer-action-btn store-transfer-btn-receive"
                                                        onClick={() => handleRequestReceive(tr)}
                                                        disabled={statusNorm !== 'dispatched' || receivingTransferId === trId || dispatchingTransferId === trId || approvingTransferId === trId || rejectingTransferId === trId || receivingDiscrepancyTransferId === trId || verifyingDiscrepancyStatusId === trId}
                                                        data-tooltip={statusNorm !== 'dispatched' ? "Receive (Only for Dispatched transfers)" : "Receive Transfer"}
                                                        title={statusNorm !== 'dispatched' ? "Only dispatched transfers can be received" : "Receive this dispatched stock transfer"}
                                                        aria-label="Receive this dispatched stock transfer"
                                                        style={statusNorm !== 'dispatched' ? { opacity: 0.45, cursor: 'not-allowed' } : {}}
                                                    >
                                                        {receivingTransferId === trId ? (
                                                            <span style={{ display: 'inline-block', width: 13, height: 13, border: '2px solid currentColor', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
                                                        ) : (
                                                            <BsBoxSeam size={14} />
                                                        )}
                                                    </button>

                                                    {/* Receive With Discrepancy (Dispatched transfers) */}
                                                    <button
                                                        type="button"
                                                        className="store-transfer-action-btn store-transfer-btn-discrepancy"
                                                        onClick={() => handleRequestReceiveWithDiscrepancy(tr)}
                                                        disabled={statusNorm !== 'dispatched' || receivingDiscrepancyTransferId === trId || verifyingDiscrepancyStatusId === trId || receivingTransferId === trId || dispatchingTransferId === trId || approvingTransferId === trId || rejectingTransferId === trId}
                                                        data-tooltip={statusNorm !== 'dispatched' ? "Receive with Discrepancy (Only for Dispatched transfers)" : "Receive with Discrepancy"}
                                                        title={statusNorm !== 'dispatched' ? "Only dispatched transfers can be received with discrepancy" : "Receive this dispatched transfer with discrepancy breakdown (good, damaged, missing)"}
                                                        aria-label="Receive this dispatched transfer with discrepancy breakdown"
                                                        style={statusNorm !== 'dispatched' ? { opacity: 0.45, cursor: 'not-allowed' } : {}}
                                                    >
                                                        {verifyingDiscrepancyStatusId === trId || receivingDiscrepancyTransferId === trId ? (
                                                            <span style={{ display: 'inline-block', width: 13, height: 13, border: '2px solid currentColor', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
                                                        ) : (
                                                            <BsExclamationTriangle size={14} />
                                                        )}
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>

                                        {/* Expandable Items Breakdown Row */}
                                        {isExpanded && (
                                            <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e5e7eb' }}>
                                                <td colSpan="10" style={{ padding: '14px 20px' }}>
                                                    <div className="st-expandable-card">
                                                        <div className="st-expandable-header">
                                                            <span>
                                                                📦 Products in Transfer {trNum}
                                                            </span>
                                                            <span style={{ fontSize: 12, fontWeight: 500, color: '#64748b' }}>
                                                                {itemsArray.length} {itemsArray.length === 1 ? 'item' : 'items'} | Total: {Number(totalQuantity).toLocaleString()} units
                                                            </span>
                                                        </div>

                                                        {itemsArray.length > 0 ? (
                                                            <div className="custom-scrollbar" style={{ overflowX: 'auto' }}>
                                                                <table className="st-sub-table">
                                                                    <thead>
                                                                        <tr>
                                                                            <th>Product Details</th>
                                                                            <th>SKU</th>
                                                                            <th style={{ textAlign: 'right' }}>Quantity</th>
                                                                        </tr>
                                                                    </thead>
                                                                    <tbody>
                                                                        {itemsArray.map((item, idx) => (
                                                                            <tr key={item.product_id || idx}>
                                                                                <td style={{ fontWeight: 500, color: '#0f172a' }}>
                                                                                    {item.product_name || '—'}
                                                                                </td>
                                                                                <td style={{ color: '#64748b' }}>
                                                                                    {item.sku || '—'}
                                                                                </td>
                                                                                <td style={{ textAlign: 'right', fontWeight: 700, color: '#0f172a' }}>
                                                                                    {Number(item.quantity).toLocaleString()}
                                                                                </td>
                                                                            </tr>
                                                                        ))}
                                                                    </tbody>
                                                                </table>
                                                            </div>
                                                        ) : (
                                                            <div style={{ color: '#64748b', fontSize: 12 }}>
                                                                No individual item details returned for this transfer.
                                                            </div>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        )}
                                    </React.Fragment>
                                );
                            })
                        )}
                    </tbody>
                </table>
                </div>

                {/* Pagination Toolbar */}
                {!loading && filteredTransfers.length > 0 && (
                    <Pagination
                        page={page}
                        totalPages={totalPages}
                        totalItems={filteredTransfers.length}
                        pageSize={pageSize}
                        onPageChange={setPage}
                        onPageSizeChange={(newSize) => {
                            setPageSize(newSize);
                            setPage(1);
                        }}
                        pageSizeOptions={[10, 20, 50, 100]}
                        itemLabel={filteredTransfers.length === 1 ? 'record' : 'records'}
                    />
                )}
            </SectionCard>

            {/* CREATE STOCK TRANSFER MODAL */}
            <TransferStockModal
                isOpen={isCreateModalOpen}
                onClose={() => setIsCreateModalOpen(false)}
                onSuccess={handleCreateSuccess}
                initialSourceStoreId={selectedStoreId !== "all" ? selectedStoreId : null}
            />

            {/* VIEW STORE TRANSFER DETAILS MODAL (GET /api/v1/store-transfers/{transfer_id}) */}
            {detailsModalOpen && (
                <div
                    style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'rgba(15, 23, 42, 0.65)',
                        backdropFilter: 'blur(4px)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 9999,
                        padding: 16
                    }}
                    onClick={handleCloseDetailsModal}
                >
                    <div
                        style={{
                            background: '#fff',
                            borderRadius: 14,
                            width: '100%',
                            maxWidth: 720,
                            maxHeight: '90vh',
                            display: 'flex',
                            flexDirection: 'column',
                            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.15), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
                            overflow: 'hidden'
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Modal Header */}
                        <div style={{
                            padding: '16px 22px',
                            borderBottom: '1px solid #e5e7eb',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: '#f9fafb'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{
                                    width: 36,
                                    height: 36,
                                    borderRadius: 8,
                                    background: '#e0e7ff',
                                    color: '#4f46e5',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center'
                                }}>
                                    <BsArrowLeftRight size={18} />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#111827' }}>
                                        Transfer Details
                                    </h3>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={handleCloseDetailsModal}
                                style={{
                                    background: 'transparent',
                                    border: 'none',
                                    color: '#6b7280',
                                    cursor: 'pointer',
                                    fontSize: 18,
                                    padding: '4px 8px',
                                    borderRadius: 6
                                }}
                            >
                                ✕
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div className="modal-scrollable-body custom-scrollbar" style={{ padding: '20px 22px', overflowY: 'auto', flex: 1 }}>
                            {detailsLoading ? (
                                <div style={{ textAlign: 'center', padding: '48px 16px', color: '#6b7280' }}>
                                    <div style={{
                                        display: 'inline-block',
                                        width: 28,
                                        height: 28,
                                        border: '3px solid #e5e7eb',
                                        borderTopColor: '#6366f1',
                                        borderRadius: '50%',
                                        animation: 'spin 1s linear infinite',
                                        marginBottom: 12
                                    }} />
                                    <div style={{ fontSize: 13.5, fontWeight: 500 }}>
                                        Loading store transfer #{selectedDetailsTransferId} details from backend...
                                    </div>
                                </div>
                            ) : detailsError ? (
                                <div style={{
                                    background: '#fef2f2',
                                    border: '1px solid #fecaca',
                                    borderRadius: 10,
                                    padding: '16px 20px',
                                    color: '#991b1b',
                                    textAlign: 'center'
                                }}>
                                    <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 8 }}>
                                        ⚠ {detailsError}
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => handleOpenDetailsModal(selectedDetailsTransferId)}
                                        style={{
                                            background: '#dc2626',
                                            color: '#fff',
                                            border: 'none',
                                            padding: '6px 16px',
                                            borderRadius: 6,
                                            fontSize: 12.5,
                                            fontWeight: 600,
                                            cursor: 'pointer'
                                        }}
                                    >
                                        Try Again
                                    </button>
                                </div>
                            ) : detailsData ? (
                                <div>
                                    {/* Source Store Inactive Notice */}
                                    {detailsData.source_store_id != null && inactiveStoreIds.has(Number(detailsData.source_store_id)) && (
                                        <div style={{
                                            background: '#fef2f2',
                                            border: '1px solid #fecaca',
                                            borderRadius: 8,
                                            padding: '10px 14px',
                                            marginBottom: 16,
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 8,
                                            color: '#991b1b',
                                            fontSize: 13,
                                            fontWeight: 600
                                        }}>
                                            <BsExclamationTriangle size={16} style={{ flexShrink: 0 }} />
                                            <span>Cannot approve this transfer because its source store is inactive or has been deleted.</span>
                                        </div>
                                    )}

                                    {/* Key Details Grid */}
                                    <div style={{
                                        display: 'grid',
                                        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                                        gap: 14,
                                        background: '#f8fafc',
                                        borderRadius: 10,
                                        border: '1px solid #e2e8f0',
                                        padding: '14px 16px',
                                        marginBottom: 20
                                    }}>
                                        <div>
                                            <span style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>Transfer Number</span>
                                            <span style={{ fontSize: 14, fontWeight: 700, color: '#4f46e5' }}>{detailsData.transfer_number || `#${detailsData.id}`}</span>
                                        </div>
                                        <div>
                                            <span style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>Status</span>
                                            <span style={{
                                                display: 'inline-block',
                                                padding: '2px 8px',
                                                borderRadius: 10,
                                                fontSize: 11.5,
                                                fontWeight: 700,
                                                marginTop: 2,
                                                background: normalizeStatus(detailsData.status) === 'received' ? '#dcfce7' : normalizeStatus(detailsData.status) === 'rejected' ? '#fee2e2' : '#fef3c7',
                                                color: normalizeStatus(detailsData.status) === 'received' ? '#15803d' : normalizeStatus(detailsData.status) === 'rejected' ? '#b91c1c' : '#b45309'
                                            }}>
                                                {detailsData.status || 'Pending'}
                                            </span>
                                        </div>
                                        <div>
                                            <span style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>Source Store</span>
                                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                                <span style={{ fontSize: 13, fontWeight: 600, color: '#1e293b' }}>
                                                    {detailsData.source_store_name || (detailsData.source_store_id != null ? `Store #${detailsData.source_store_id}` : '—')}
                                                </span>
                                                {detailsData.source_store_id != null && inactiveStoreIds.has(Number(detailsData.source_store_id)) && (
                                                    <span style={{
                                                        padding: '1px 6px',
                                                        borderRadius: 4,
                                                        fontSize: 10.5,
                                                        fontWeight: 700,
                                                        background: '#fee2e2',
                                                        color: '#dc2626',
                                                        border: '1px solid #fecaca'
                                                    }}>
                                                        Inactive
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <div>
                                            <span style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>Destination Store</span>
                                            <span style={{ fontSize: 13, fontWeight: 600, color: '#047857' }}>
                                                {detailsData.destination_store_name || (detailsData.destination_store_id != null ? `Store #${detailsData.destination_store_id}` : '—')}
                                            </span>
                                        </div>
                                        <div>
                                            <span style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>Created Date</span>
                                            <span style={{ fontSize: 12.5, color: '#334155' }}>{formatDateTime(detailsData.created_at)}</span>
                                        </div>
                                        <div>
                                            <span style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>Approved By</span>
                                            <span style={{ fontSize: 12.5, fontWeight: detailsData.approved_by_name ? 600 : 400, color: detailsData.approved_by_name ? '#047857' : '#94a3b8' }}>
                                                {detailsData.approved_by_name || 'Not Approved Yet'}
                                            </span>
                                        </div>
                                        <div>
                                            <span style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>Total Items</span>
                                            <span style={{ fontSize: 13.5, fontWeight: 700, color: '#1e293b' }}>
                                                {detailsData.total_items ?? (Array.isArray(detailsData.items) ? detailsData.items.length : 0)} items
                                            </span>
                                        </div>
                                        <div>
                                            <span style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>Total Quantity</span>
                                            <span style={{ fontSize: 13.5, fontWeight: 700, color: '#0284c7' }}>
                                                {Number(detailsData.total_quantity ?? (Array.isArray(detailsData.items) ? detailsData.items.reduce((acc, it) => acc + (Number(it.quantity) || 0), 0) : 0)).toLocaleString()} units
                                            </span>
                                        </div>

                                        {/* Discrepancy Overview Banner inside Key Details Grid */}
                                        {(detailsData.has_discrepancy || detailsData.total_damaged_quantity > 0 || detailsData.total_missing_quantity > 0 || detailsData.discrepancy_notes) && (
                                            <div style={{
                                                gridColumn: '1 / -1',
                                                background: '#fffbeb',
                                                border: '1px solid #fde68a',
                                                borderRadius: 8,
                                                padding: '12px 16px',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                gap: 8
                                            }}>
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#92400e', fontWeight: 700, fontSize: 13.5 }}>
                                                        <BsExclamationTriangle size={16} color="#d97706" />
                                                        <span>Discrepancy Details (Recorded on Receipt)</span>
                                                    </div>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 12.5 }}>
                                                        <span>Dispatched: <strong>{Number(detailsData.total_dispatched_quantity ?? detailsData.total_quantity ?? 0).toLocaleString()}</strong></span>
                                                        <span>Good Received: <strong style={{ color: '#047857' }}>{Number(detailsData.total_received_quantity ?? 0).toLocaleString()}</strong></span>
                                                        <span>Damaged: <strong style={{ color: '#dc2626' }}>{Number(detailsData.total_damaged_quantity ?? 0).toLocaleString()}</strong></span>
                                                        <span>Missing: <strong style={{ color: '#d97706' }}>{Number(detailsData.total_missing_quantity ?? 0).toLocaleString()}</strong></span>
                                                    </div>
                                                </div>
                                                {detailsData.discrepancy_notes && (
                                                    <div style={{ fontSize: 12.5, color: '#b45309', borderTop: '1px dashed #fde68a', paddingTop: 6 }}>
                                                        <strong>Discrepancy Notes:</strong> {detailsData.discrepancy_notes}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    {/* Products Table */}
                                    <div className="custom-scrollbar" style={{ border: '1px solid #e2e8f0', borderRadius: 10, overflowX: 'auto' }}>
                                        <div style={{
                                            background: '#f8fafc',
                                            padding: '10px 14px',
                                            borderBottom: '1px solid #e2e8f0',
                                            fontSize: 13,
                                            fontWeight: 700,
                                            color: '#1e293b',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            minWidth: '650px'
                                        }}>
                                            <span>📦 Transferred Products</span>
                                            <span style={{ fontSize: 11.5, fontWeight: 600, color: '#64748b' }}>
                                                {Array.isArray(detailsData.items) ? detailsData.items.length : 0} item line{(Array.isArray(detailsData.items) && detailsData.items.length === 1) ? '' : 's'}
                                            </span>
                                        </div>
                                        <table style={{ width: '100%', minWidth: '650px', borderCollapse: 'collapse', fontSize: 12.5, textAlign: 'left' }}>
                                            <thead>
                                                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#64748b' }}>
                                                    <th style={{ padding: '8px 12px' }}>Product Name</th>
                                                    <th style={{ padding: '8px 12px' }}>Product Details</th>
                                                    <th style={{ padding: '8px 12px' }}>SKU</th>
                                                    {(detailsData.has_discrepancy || detailsData.items?.some(it => it.damaged_quantity > 0 || it.missing_quantity > 0)) ? (
                                                        <>
                                                            <th style={{ padding: '8px 12px', textAlign: 'right' }}>Dispatched</th>
                                                            <th style={{ padding: '8px 12px', textAlign: 'right', color: '#047857' }}>Received</th>
                                                            <th style={{ padding: '8px 12px', textAlign: 'right', color: '#dc2626' }}>Damaged</th>
                                                            <th style={{ padding: '8px 12px', textAlign: 'right', color: '#d97706' }}>Missing</th>
                                                            <th style={{ padding: '8px 12px' }}>Remarks</th>
                                                        </>
                                                    ) : (
                                                        <th style={{ padding: '8px 12px', textAlign: 'right' }}>Quantity</th>
                                                    )}
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {Array.isArray(detailsData.items) && detailsData.items.length > 0 ? (
                                                    detailsData.items.map((item, idx) => (
                                                        <tr key={item.product_id || idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                                            <td style={{ padding: '8px 12px', fontWeight: 600, color: '#0f172a' }}>
                                                                {item.product_name || '—'}
                                                            </td>
                                                            <td style={{ padding: '8px 12px', fontWeight: 500, color: '#0f172a' }}>
                                                                {item.product_name || '—'}
                                                            </td>
                                                            <td style={{ padding: '8px 12px', color: '#64748b' }}>
                                                                {item.sku || '—'}
                                                            </td>
                                                            {(detailsData.has_discrepancy || detailsData.items?.some(it => it.damaged_quantity > 0 || it.missing_quantity > 0)) ? (
                                                                <>
                                                                    <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 600 }}>
                                                                        {Number(item.dispatched_quantity ?? item.quantity ?? 0).toLocaleString()}
                                                                    </td>
                                                                    <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 700, color: '#047857' }}>
                                                                        {Number(item.received_quantity ?? item.quantity ?? 0).toLocaleString()}
                                                                    </td>
                                                                    <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 700, color: item.damaged_quantity > 0 ? '#dc2626' : '#9ca3af' }}>
                                                                        {Number(item.damaged_quantity ?? 0).toLocaleString()}
                                                                    </td>
                                                                    <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 700, color: item.missing_quantity > 0 ? '#d97706' : '#9ca3af' }}>
                                                                        {Number(item.missing_quantity ?? 0).toLocaleString()}
                                                                    </td>
                                                                    <td style={{ padding: '8px 12px', color: item.remarks ? '#1f2937' : '#9ca3af', fontStyle: item.remarks ? 'normal' : 'italic' }}>
                                                                        {item.remarks || '—'}
                                                                    </td>
                                                                </>
                                                            ) : (
                                                                <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 700, color: '#0f172a' }}>
                                                                    {Number(item.quantity).toLocaleString()}
                                                                </td>
                                                            )}
                                                        </tr>
                                                    ))
                                                ) : (
                                                    <tr>
                                                        <td colSpan="8" style={{ textAlign: 'center', padding: '18px 12px', color: '#94a3b8', fontStyle: 'italic' }}>
                                                            No product items found in this transfer record.
                                                        </td>
                                                    </tr>
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            ) : null}
                        </div>

                        {/* Modal Footer */}
                        <div className="store-transfers-modal-footer">
                            <div className="store-transfers-modal-actions-left">
                                {detailsData && normalizeStatus(detailsData.status) === 'pending' && (
                                    <>
                                        <button
                                            type="button"
                                            className="store-transfer-modal-btn store-transfer-modal-btn-approve"
                                            disabled={
                                                (detailsData.source_store_id != null && inactiveStoreIds.has(Number(detailsData.source_store_id))) ||
                                                approvingTransferId === detailsData.id ||
                                                rejectingTransferId === detailsData.id
                                            }
                                            onClick={() => handleRequestApprove(detailsData)}
                                            title={
                                                detailsData.source_store_id != null && inactiveStoreIds.has(Number(detailsData.source_store_id))
                                                    ? "Cannot approve this transfer because its source store is inactive or has been deleted."
                                                    : "Approve this stock transfer"
                                            }
                                            style={
                                                detailsData.source_store_id != null && inactiveStoreIds.has(Number(detailsData.source_store_id))
                                                    ? { background: '#9ca3af', borderColor: '#9ca3af', cursor: 'not-allowed' }
                                                    : {}
                                            }
                                        >
                                            <BsCheckCircleFill size={14} />
                                            {approvingTransferId === detailsData.id ? 'Approving...' : 'Approve Transfer'}
                                        </button>
                                        <button
                                            type="button"
                                            className="store-transfer-modal-btn store-transfer-modal-btn-reject"
                                            disabled={rejectingTransferId === detailsData.id || approvingTransferId === detailsData.id}
                                            onClick={() => handleRequestReject(detailsData)}
                                            title="Reject this stock transfer"
                                        >
                                            <BsXCircleFill size={14} />
                                            {rejectingTransferId === detailsData.id ? 'Rejecting...' : 'Reject Transfer'}
                                        </button>
                                    </>
                                )}
                                {detailsData && normalizeStatus(detailsData.status) === 'approved' && (
                                    <button
                                        type="button"
                                        className="store-transfer-modal-btn store-transfer-modal-btn-dispatch"
                                        disabled={dispatchingTransferId === detailsData.id}
                                        onClick={() => handleRequestDispatch(detailsData)}
                                        title="Dispatch this approved stock transfer"
                                    >
                                        <BsTruck size={14} />
                                        {dispatchingTransferId === detailsData.id ? 'Dispatching...' : 'Dispatch Transfer'}
                                    </button>
                                )}
                                {detailsData && normalizeStatus(detailsData.status) === 'dispatched' && (
                                    <>
                                        <button
                                            type="button"
                                            className="store-transfer-modal-btn store-transfer-modal-btn-receive"
                                            disabled={receivingTransferId === detailsData.id || receivingDiscrepancyTransferId === detailsData.id || verifyingDiscrepancyStatusId === detailsData.id}
                                            onClick={() => handleRequestReceive(detailsData)}
                                            title="Receive this dispatched stock transfer"
                                        >
                                            <BsBoxSeam size={14} />
                                            {receivingTransferId === detailsData.id ? 'Receiving...' : 'Receive Transfer'}
                                        </button>
                                        <button
                                            type="button"
                                            className="store-transfer-modal-btn store-transfer-modal-btn-discrepancy"
                                            disabled={receivingDiscrepancyTransferId === detailsData.id || verifyingDiscrepancyStatusId === detailsData.id || receivingTransferId === detailsData.id}
                                            onClick={() => handleRequestReceiveWithDiscrepancy(detailsData)}
                                            title="Receive transfer with discrepancy recorded (good, damaged, missing)"
                                        >
                                            <BsExclamationTriangle size={14} />
                                            {verifyingDiscrepancyStatusId === detailsData.id ? 'Verifying...' : receivingDiscrepancyTransferId === detailsData.id ? 'Receiving...' : 'Receive with Discrepancy'}
                                        </button>
                                    </>
                                )}
                            </div>
                            <button
                                type="button"
                                className="store-transfer-modal-btn store-transfer-modal-btn-close"
                                onClick={handleCloseDetailsModal}
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Approval Confirmation Modal */}
            {confirmApproveTransfer && (
                <div style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    background: 'rgba(15, 23, 42, 0.55)',
                    backdropFilter: 'blur(3px)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 999999,
                    padding: 16
                }}>
                    <div style={{
                        background: '#ffffff',
                        borderRadius: 12,
                        width: '100%',
                        maxWidth: 480,
                        maxHeight: '90vh',
                        display: 'flex',
                        flexDirection: 'column',
                        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
                        overflow: 'hidden',
                        animation: 'fadeIn 0.15s ease-out'
                    }}>
                        {/* Header */}
                        <div style={{
                            padding: '16px 20px',
                            borderBottom: '1px solid #e5e7eb',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: '#f9fafb',
                            flexShrink: 0
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{
                                    width: 34,
                                    height: 34,
                                    borderRadius: '50%',
                                    background: '#d1fae5',
                                    color: '#059669',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center'
                                }}>
                                    <BsCheckCircleFill size={18} />
                                </div>
                                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#111827' }}>
                                    Confirm Transfer Approval
                                </h3>
                            </div>
                            <button
                                type="button"
                                disabled={approvingTransferId === confirmApproveTransfer.id}
                                onClick={() => setConfirmApproveTransfer(null)}
                                style={{
                                    background: 'transparent',
                                    border: 'none',
                                    color: '#9ca3af',
                                    cursor: 'pointer',
                                    padding: 4
                                }}
                            >
                                <BsX size={20} />
                            </button>
                        </div>

                        {/* Body */}
                        <div className="modal-scrollable-body custom-scrollbar" style={{ padding: '20px', overflowY: 'auto', flex: 1 }}>
                            <p style={{ margin: '0 0 14px', fontSize: 14, color: '#374151', lineHeight: 1.5 }}>
                                Are you sure you want to approve this stock transfer?
                            </p>
                            <div style={{
                                background: '#f8fafc',
                                border: '1px solid #e2e8f0',
                                borderRadius: 8,
                                padding: 12,
                                fontSize: 13,
                                color: '#475569',
                                display: 'grid',
                                gridTemplateColumns: 'auto 1fr',
                                rowGap: 8,
                                columnGap: 12
                            }}>
                                <span style={{ fontWeight: 600, color: '#1e293b' }}>Transfer Number:</span>
                                <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>
                                    {confirmApproveTransfer.transfer_number || `#${confirmApproveTransfer.id}`}
                                </span>

                                <span style={{ fontWeight: 600, color: '#1e293b' }}>Source Store:</span>
                                <span>{confirmApproveTransfer.source_store_name || confirmApproveTransfer.source_store || `Store #${confirmApproveTransfer.source_store_id || 'N/A'}`}</span>

                                <span style={{ fontWeight: 600, color: '#1e293b' }}>Destination Store:</span>
                                <span>{confirmApproveTransfer.destination_store_name || confirmApproveTransfer.destination_store || `Store #${confirmApproveTransfer.destination_store_id || 'N/A'}`}</span>

                                <span style={{ fontWeight: 600, color: '#1e293b' }}>Total Items:</span>
                                <span>{confirmApproveTransfer.total_items ?? (confirmApproveTransfer.items?.length ?? 1)} item(s) (Quantity: {confirmApproveTransfer.total_quantity ?? '—'})</span>
                            </div>
                            <p style={{ margin: '14px 0 0', fontSize: 12, color: '#6b7280' }}>
                                This action will validate source stock availability and transition this transfer to Approved.
                            </p>
                        </div>

                        {/* Footer */}
                        <div style={{
                            padding: '12px 20px',
                            background: '#f9fafb',
                            borderTop: '1px solid #e5e7eb',
                            display: 'flex',
                            justifyContent: 'flex-end',
                            gap: 10,
                            flexShrink: 0
                        }}>
                            <button
                                type="button"
                                disabled={approvingTransferId === confirmApproveTransfer.id}
                                onClick={() => setConfirmApproveTransfer(null)}
                                style={{
                                    background: '#fff',
                                    border: '1px solid #d1d5db',
                                    color: '#374151',
                                    padding: '7px 16px',
                                    borderRadius: 6,
                                    fontSize: 13,
                                    fontWeight: 600,
                                    cursor: 'pointer'
                                }}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={approvingTransferId === confirmApproveTransfer.id}
                                onClick={() => handleConfirmApprove(confirmApproveTransfer.id)}
                                style={{
                                    background: '#059669',
                                    border: 'none',
                                    color: '#fff',
                                    padding: '7px 18px',
                                    borderRadius: 6,
                                    fontSize: 13,
                                    fontWeight: 600,
                                    cursor: approvingTransferId === confirmApproveTransfer.id ? 'not-allowed' : 'pointer',
                                    opacity: approvingTransferId === confirmApproveTransfer.id ? 0.7 : 1,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 6
                                }}
                            >
                                <BsCheckCircleFill size={13} />
                                {approvingTransferId === confirmApproveTransfer.id ? 'Approving...' : 'Confirm & Approve'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Rejection Confirmation Modal */}
            {confirmRejectTransfer && (
                <div style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    background: 'rgba(15, 23, 42, 0.55)',
                    backdropFilter: 'blur(3px)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 999999,
                    padding: 16
                }}>
                    <div style={{
                        background: '#ffffff',
                        borderRadius: 12,
                        width: '100%',
                        maxWidth: 480,
                        maxHeight: '90vh',
                        display: 'flex',
                        flexDirection: 'column',
                        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
                        overflow: 'hidden',
                        animation: 'fadeIn 0.15s ease-out'
                    }}>
                        {/* Header */}
                        <div style={{
                            padding: '16px 20px',
                            borderBottom: '1px solid #e5e7eb',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: '#fef2f2',
                            flexShrink: 0
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{
                                    width: 34,
                                    height: 34,
                                    borderRadius: '50%',
                                    background: '#fee2e2',
                                    color: '#dc2626',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center'
                                }}>
                                    <BsXCircleFill size={18} />
                                </div>
                                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#991b1b' }}>
                                    Confirm Transfer Rejection
                                </h3>
                            </div>
                            <button
                                type="button"
                                disabled={rejectingTransferId === confirmRejectTransfer.id}
                                onClick={() => {
                                    setConfirmRejectTransfer(null);
                                    setRejectionReason("");
                                    setRejectReasonError("");
                                }}
                                style={{
                                    background: 'transparent',
                                    border: 'none',
                                    color: '#9ca3af',
                                    cursor: 'pointer',
                                    padding: 4
                                }}
                            >
                                <BsX size={20} />
                            </button>
                        </div>

                        {/* Body */}
                        <div className="modal-scrollable-body custom-scrollbar" style={{ padding: '20px', overflowY: 'auto', flex: 1 }}>
                            <p style={{ margin: '0 0 14px', fontSize: 14, color: '#374151', lineHeight: 1.5 }}>
                                Are you sure you want to reject this stock transfer? This action will transition the transfer to Rejected.
                            </p>
                            <div style={{
                                background: '#f8fafc',
                                border: '1px solid #e2e8f0',
                                borderRadius: 8,
                                padding: 12,
                                fontSize: 13,
                                color: '#475569',
                                display: 'grid',
                                gridTemplateColumns: 'auto 1fr',
                                rowGap: 8,
                                columnGap: 12,
                                marginBottom: 16
                            }}>
                                <span style={{ fontWeight: 600, color: '#1e293b' }}>Transfer Number:</span>
                                <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>
                                    {confirmRejectTransfer.transfer_number || `#${confirmRejectTransfer.id}`}
                                </span>

                                <span style={{ fontWeight: 600, color: '#1e293b' }}>Source Store:</span>
                                <span>{confirmRejectTransfer.source_store_name || confirmRejectTransfer.source_store || `Store #${confirmRejectTransfer.source_store_id || 'N/A'}`}</span>

                                <span style={{ fontWeight: 600, color: '#1e293b' }}>Destination Store:</span>
                                <span>{confirmRejectTransfer.destination_store_name || confirmRejectTransfer.destination_store || `Store #${confirmRejectTransfer.destination_store_id || 'N/A'}`}</span>

                                <span style={{ fontWeight: 600, color: '#1e293b' }}>Total Items:</span>
                                <span>{confirmRejectTransfer.total_items ?? (confirmRejectTransfer.items?.length ?? 1)} item(s) (Quantity: {confirmRejectTransfer.total_quantity ?? '—'})</span>
                            </div>

                            {/* Rejection Reason Input */}
                            <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                                    <label style={{ fontSize: 13, fontWeight: 600, color: '#374151' }}>
                                        Rejection Reason <span style={{ fontWeight: 400, color: '#6b7280' }}>(Optional)</span>
                                    </label>
                                    <span style={{ fontSize: 11.5, color: rejectionReason.length > 500 ? '#dc2626' : '#6b7280' }}>
                                        {rejectionReason.length} / 500
                                    </span>
                                </div>
                                <textarea
                                    value={rejectionReason}
                                    maxLength={500}
                                    disabled={rejectingTransferId === confirmRejectTransfer.id}
                                    onChange={(e) => {
                                        setRejectionReason(e.target.value);
                                        if (e.target.value.length <= 500) {
                                            setRejectReasonError("");
                                        }
                                    }}
                                    placeholder="e.g. The source store does not have sufficient available stock to fulfill the requested transfer quantity."
                                    rows={3}
                                    style={{
                                        width: '100%',
                                        boxSizing: 'border-box',
                                        padding: '9px 12px',
                                        borderRadius: 8,
                                        border: rejectReasonError ? '1px solid #ef4444' : '1px solid #d1d5db',
                                        fontSize: 13,
                                        color: '#1f2937',
                                        resize: 'vertical',
                                        outline: 'none',
                                        fontFamily: 'inherit'
                                    }}
                                />
                                {rejectReasonError && (
                                    <p style={{ margin: '4px 0 0', fontSize: 12, color: '#dc2626' }}>
                                        {rejectReasonError}
                                    </p>
                                )}
                            </div>
                        </div>

                        {/* Footer */}
                        <div style={{
                            padding: '12px 20px',
                            background: '#f9fafb',
                            borderTop: '1px solid #e5e7eb',
                            display: 'flex',
                            justifyContent: 'flex-end',
                            gap: 10,
                            flexShrink: 0
                        }}>
                            <button
                                type="button"
                                disabled={rejectingTransferId === confirmRejectTransfer.id}
                                onClick={() => {
                                    setConfirmRejectTransfer(null);
                                    setRejectionReason("");
                                    setRejectReasonError("");
                                }}
                                style={{
                                    background: '#fff',
                                    border: '1px solid #d1d5db',
                                    color: '#374151',
                                    padding: '7px 16px',
                                    borderRadius: 6,
                                    fontSize: 13,
                                    fontWeight: 600,
                                    cursor: 'pointer'
                                }}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={rejectingTransferId === confirmRejectTransfer.id}
                                onClick={handleConfirmReject}
                                style={{
                                    background: '#dc2626',
                                    border: 'none',
                                    color: '#fff',
                                    padding: '7px 18px',
                                    borderRadius: 6,
                                    fontSize: 13,
                                    fontWeight: 600,
                                    cursor: rejectingTransferId === confirmRejectTransfer.id ? 'not-allowed' : 'pointer',
                                    opacity: rejectingTransferId === confirmRejectTransfer.id ? 0.7 : 1,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 6
                                }}
                            >
                                <BsXCircleFill size={13} />
                                {rejectingTransferId === confirmRejectTransfer.id ? 'Rejecting...' : 'Confirm & Reject'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Dispatch Confirmation Modal */}
            {confirmDispatchTransfer && (
                <div style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    background: 'rgba(15, 23, 42, 0.55)',
                    backdropFilter: 'blur(3px)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 999999,
                    padding: 16
                }}>
                    <div style={{
                        background: '#ffffff',
                        borderRadius: 12,
                        width: '100%',
                        maxWidth: 480,
                        maxHeight: '90vh',
                        display: 'flex',
                        flexDirection: 'column',
                        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
                        overflow: 'hidden',
                        animation: 'fadeIn 0.15s ease-out'
                    }}>
                        {/* Header */}
                        <div style={{
                            padding: '16px 20px',
                            borderBottom: '1px solid #e5e7eb',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: '#eff6ff',
                            flexShrink: 0
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{
                                    width: 34,
                                    height: 34,
                                    borderRadius: '50%',
                                    background: '#dbeafe',
                                    color: '#2563eb',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center'
                                }}>
                                    <BsTruck size={18} />
                                </div>
                                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#1e40af' }}>
                                    Confirm Transfer Dispatch
                                </h3>
                            </div>
                            <button
                                type="button"
                                disabled={dispatchingTransferId === confirmDispatchTransfer.id}
                                onClick={() => setConfirmDispatchTransfer(null)}
                                style={{
                                    background: 'transparent',
                                    border: 'none',
                                    color: '#9ca3af',
                                    cursor: 'pointer',
                                    padding: 4
                                }}
                            >
                                <BsX size={20} />
                            </button>
                        </div>

                        {/* Body */}
                        <div className="modal-scrollable-body custom-scrollbar" style={{ padding: '20px', overflowY: 'auto', flex: 1 }}>
                            <p style={{ margin: '0 0 14px', fontSize: 14, color: '#374151', lineHeight: 1.5 }}>
                                Are you sure you want to dispatch this approved stock transfer? This will transition the transfer to Dispatched and mark inventory in transit.
                            </p>
                            <div style={{
                                background: '#f8fafc',
                                border: '1px solid #e2e8f0',
                                borderRadius: 8,
                                padding: 12,
                                fontSize: 13,
                                color: '#475569',
                                display: 'grid',
                                gridTemplateColumns: 'auto 1fr',
                                rowGap: 8,
                                columnGap: 12
                            }}>
                                <span style={{ fontWeight: 600, color: '#1e293b' }}>Transfer Number:</span>
                                <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>
                                    {confirmDispatchTransfer.transfer_number || `#${confirmDispatchTransfer.id}`}
                                </span>

                                <span style={{ fontWeight: 600, color: '#1e293b' }}>Status:</span>
                                <span>
                                    <span style={{
                                        display: 'inline-block',
                                        padding: '2px 8px',
                                        borderRadius: 10,
                                        fontSize: 11,
                                        fontWeight: 700,
                                        background: '#d1fae5',
                                        color: '#065f46'
                                    }}>
                                        {confirmDispatchTransfer.status || 'Approved'}
                                    </span>
                                </span>

                                <span style={{ fontWeight: 600, color: '#1e293b' }}>Source Store:</span>
                                <span>{confirmDispatchTransfer.source_store_name || confirmDispatchTransfer.source_store || `Store #${confirmDispatchTransfer.source_store_id || 'N/A'}`}</span>

                                <span style={{ fontWeight: 600, color: '#1e293b' }}>Destination Store:</span>
                                <span>{confirmDispatchTransfer.destination_store_name || confirmDispatchTransfer.destination_store || `Store #${confirmDispatchTransfer.destination_store_id || 'N/A'}`}</span>

                                <span style={{ fontWeight: 600, color: '#1e293b' }}>Total Items:</span>
                                <span>{confirmDispatchTransfer.total_items ?? (confirmDispatchTransfer.items?.length ?? 1)} item(s) (Quantity: {confirmDispatchTransfer.total_quantity ?? '—'})</span>
                            </div>
                        </div>

                        {/* Footer */}
                        <div style={{
                            padding: '12px 20px',
                            background: '#f9fafb',
                            borderTop: '1px solid #e5e7eb',
                            display: 'flex',
                            justifyContent: 'flex-end',
                            gap: 10,
                            flexShrink: 0
                        }}>
                            <button
                                type="button"
                                disabled={dispatchingTransferId === confirmDispatchTransfer.id}
                                onClick={() => setConfirmDispatchTransfer(null)}
                                style={{
                                    background: '#fff',
                                    border: '1px solid #d1d5db',
                                    color: '#374151',
                                    padding: '7px 16px',
                                    borderRadius: 6,
                                    fontSize: 13,
                                    fontWeight: 600,
                                    cursor: 'pointer'
                                }}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={dispatchingTransferId === confirmDispatchTransfer.id}
                                onClick={handleConfirmDispatch}
                                style={{
                                    background: '#2563eb',
                                    border: 'none',
                                    color: '#fff',
                                    padding: '7px 18px',
                                    borderRadius: 6,
                                    fontSize: 13,
                                    fontWeight: 600,
                                    cursor: dispatchingTransferId === confirmDispatchTransfer.id ? 'not-allowed' : 'pointer',
                                    opacity: dispatchingTransferId === confirmDispatchTransfer.id ? 0.7 : 1,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 6
                                }}
                            >
                                <BsTruck size={14} />
                                {dispatchingTransferId === confirmDispatchTransfer.id ? 'Dispatching...' : 'Confirm & Dispatch'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Receive Confirmation Modal */}
            {confirmReceiveTransfer && (
                <div style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    background: 'rgba(15, 23, 42, 0.55)',
                    backdropFilter: 'blur(3px)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 999999,
                    padding: 16
                }}>
                    <div style={{
                        background: '#ffffff',
                        borderRadius: 12,
                        width: '100%',
                        maxWidth: 520,
                        maxHeight: '90vh',
                        display: 'flex',
                        flexDirection: 'column',
                        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
                        overflow: 'hidden',
                        animation: 'fadeIn 0.15s ease-out'
                    }}>
                        {/* Header */}
                        <div style={{
                            padding: '16px 20px',
                            borderBottom: '1px solid #e5e7eb',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: '#ecfdf5',
                            flexShrink: 0
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{
                                    width: 34,
                                    height: 34,
                                    borderRadius: '50%',
                                    background: '#d1fae5',
                                    color: '#059669',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center'
                                }}>
                                    <BsBoxSeam size={17} />
                                </div>
                                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#065f46' }}>
                                    Confirm Transfer Receipt
                                </h3>
                            </div>
                            <button
                                type="button"
                                disabled={receivingTransferId === confirmReceiveTransfer.id}
                                onClick={() => setConfirmReceiveTransfer(null)}
                                style={{
                                    background: 'transparent',
                                    border: 'none',
                                    color: '#9ca3af',
                                    cursor: 'pointer',
                                    padding: 4
                                }}
                            >
                                <BsX size={20} />
                            </button>
                        </div>

                        {/* Body */}
                        <div className="modal-scrollable-body custom-scrollbar" style={{ padding: '20px', overflowY: 'auto', flex: 1 }}>
                            <p style={{ margin: '0 0 14px', fontSize: 14, color: '#374151', lineHeight: 1.5 }}>
                                Are you sure you want to receive this dispatched stock transfer? This will transition the transfer to Received and update inventory at the destination store.
                            </p>
                            <div style={{
                                background: '#f8fafc',
                                border: '1px solid #e2e8f0',
                                borderRadius: 8,
                                padding: 12,
                                fontSize: 13,
                                color: '#475569',
                                display: 'grid',
                                gridTemplateColumns: 'auto 1fr',
                                rowGap: 8,
                                columnGap: 12
                            }}>
                                <span style={{ fontWeight: 600, color: '#1e293b' }}>Transfer Number:</span>
                                <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>
                                    {confirmReceiveTransfer.transfer_number || `#${confirmReceiveTransfer.id}`}
                                </span>

                                <span style={{ fontWeight: 600, color: '#1e293b' }}>Status:</span>
                                <span>
                                    <span style={{
                                        display: 'inline-block',
                                        padding: '2px 8px',
                                        borderRadius: 10,
                                        fontSize: 11,
                                        fontWeight: 700,
                                        background: '#dbeafe',
                                        color: '#1e40af'
                                    }}>
                                        {confirmReceiveTransfer.status || 'Dispatched'}
                                    </span>
                                </span>

                                <span style={{ fontWeight: 600, color: '#1e293b' }}>Source Store:</span>
                                <span>{confirmReceiveTransfer.source_store_name || confirmReceiveTransfer.source_store || `Store #${confirmReceiveTransfer.source_store_id || 'N/A'}`}</span>

                                <span style={{ fontWeight: 600, color: '#1e293b' }}>Destination Store:</span>
                                <span>{confirmReceiveTransfer.destination_store_name || confirmReceiveTransfer.destination_store || `Store #${confirmReceiveTransfer.destination_store_id || 'N/A'}`}</span>

                                <span style={{ fontWeight: 600, color: '#1e293b' }}>Total Items & Quantity:</span>
                                <span>{confirmReceiveTransfer.total_items ?? (confirmReceiveTransfer.items?.length ?? 1)} item(s) | Total: {Number(confirmReceiveTransfer.total_quantity ?? 0).toLocaleString()} units</span>
                            </div>

                            {/* Transferred Products Breakdown */}
                            <div style={{ marginTop: 14 }}>
                                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#374151', marginBottom: 6 }}>
                                    Products in this transfer:
                                </div>
                                <div style={{
                                    maxHeight: 160,
                                    overflowY: 'auto',
                                    border: '1px solid #e5e7eb',
                                    borderRadius: 8,
                                    background: '#fafafa'
                                }}>
                                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                                        <thead>
                                            <tr style={{ background: '#f3f4f6', borderBottom: '1px solid #e5e7eb', textAlign: 'left' }}>
                                                <th style={{ padding: '6px 10px', color: '#4b5563', fontWeight: 600 }}>Product Details</th>
                                                <th style={{ padding: '6px 10px', color: '#4b5563', fontWeight: 600 }}>SKU</th>
                                                <th style={{ padding: '6px 10px', color: '#4b5563', fontWeight: 600, textAlign: 'right' }}>Quantity</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {Array.isArray(confirmReceiveTransfer.items) && confirmReceiveTransfer.items.length > 0 ? (
                                                confirmReceiveTransfer.items.map((it, idx) => (
                                                    <tr key={idx} style={{ borderBottom: idx < confirmReceiveTransfer.items.length - 1 ? '1px solid #f3f4f6' : 'none' }}>
                                                        <td style={{ padding: '6px 10px', color: '#111827', fontWeight: 500 }}>
                                                            {it.product_name || `Product #${it.product_id}`}
                                                        </td>
                                                        <td style={{ padding: '6px 10px', color: '#6b7280', fontFamily: 'monospace' }}>
                                                            {it.sku || '—'}
                                                        </td>
                                                        <td style={{ padding: '6px 10px', color: '#047857', fontWeight: 700, textAlign: 'right' }}>
                                                            {Number(it.quantity || 0).toLocaleString()}
                                                        </td>
                                                    </tr>
                                                ))
                                            ) : (
                                                <tr>
                                                    <td colSpan="3" style={{ padding: '8px 10px', color: '#6b7280', textAlign: 'center' }}>
                                                        {confirmReceiveTransfer.total_quantity != null ? `${Number(confirmReceiveTransfer.total_quantity).toLocaleString()} units` : '1 unit'}
                                                    </td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>

                        {/* Footer */}
                        <div style={{
                            padding: '12px 20px',
                            background: '#f9fafb',
                            borderTop: '1px solid #e5e7eb',
                            display: 'flex',
                            justifyContent: 'flex-end',
                            gap: 10,
                            flexShrink: 0
                        }}>
                            <button
                                type="button"
                                disabled={receivingTransferId === confirmReceiveTransfer.id}
                                onClick={() => setConfirmReceiveTransfer(null)}
                                style={{
                                    background: '#fff',
                                    border: '1px solid #d1d5db',
                                    color: '#374151',
                                    padding: '7px 16px',
                                    borderRadius: 6,
                                    fontSize: 13,
                                    fontWeight: 600,
                                    cursor: 'pointer'
                                }}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={receivingTransferId === confirmReceiveTransfer.id}
                                onClick={handleConfirmReceive}
                                style={{
                                    background: '#059669',
                                    border: 'none',
                                    color: '#fff',
                                    padding: '7px 18px',
                                    borderRadius: 6,
                                    fontSize: 13,
                                    fontWeight: 600,
                                    cursor: receivingTransferId === confirmReceiveTransfer.id ? 'not-allowed' : 'pointer',
                                    opacity: receivingTransferId === confirmReceiveTransfer.id ? 0.7 : 1,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 6
                                }}
                            >
                                <BsBoxSeam size={14} />
                                {receivingTransferId === confirmReceiveTransfer.id ? 'Receiving...' : 'Confirm & Receive'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Receive With Discrepancy Modal */}
            {discrepancyModalOpen && discrepancyTransfer && (
                <div style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    background: 'rgba(15, 23, 42, 0.6)',
                    backdropFilter: 'blur(3px)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 999999,
                    padding: 16
                }}>
                    <div style={{
                        background: '#ffffff',
                        borderRadius: 12,
                        width: '100%',
                        maxWidth: 820,
                        maxHeight: '90vh',
                        display: 'flex',
                        flexDirection: 'column',
                        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                        overflow: 'hidden',
                        animation: 'fadeIn 0.15s ease-out'
                    }}>
                        {/* Header */}
                        <div style={{
                            padding: '16px 22px',
                            borderBottom: '1px solid #fde68a',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: '#fffbeb'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{
                                    width: 36,
                                    height: 36,
                                    borderRadius: '50%',
                                    background: '#fef3c7',
                                    color: '#d97706',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center'
                                }}>
                                    <BsExclamationTriangle size={18} />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#92400e' }}>
                                        Receive Transfer With Discrepancy
                                    </h3>
                                    <p style={{ margin: '2px 0 0', fontSize: 12, color: '#b45309' }}>
                                        POST /api/v1/store-transfers/{discrepancyTransfer.id}/receive-with-discrepancy
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                disabled={receivingDiscrepancyTransferId === discrepancyTransfer.id}
                                onClick={() => {
                                    setDiscrepancyModalOpen(false);
                                    setDiscrepancyTransfer(null);
                                    setDiscrepancyError(null);
                                }}
                                style={{
                                    background: 'transparent',
                                    border: 'none',
                                    color: '#9ca3af',
                                    cursor: 'pointer',
                                    padding: 4
                                }}
                            >
                                <BsX size={22} />
                            </button>
                        </div>

                        {/* Subheader / Status Bar */}
                        <div style={{
                            padding: '10px 22px',
                            background: '#f8fafc',
                            borderBottom: '1px solid #e2e8f0',
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            fontSize: 12.5,
                            gap: 12
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                                <span><strong>Transfer Number:</strong> <span style={{ fontFamily: 'monospace', color: '#4f46e5' }}>{discrepancyTransfer.transfer_number || `#${discrepancyTransfer.id}`}</span></span>
                                <span><strong>Source Store:</strong> {discrepancyTransfer.source_store_name || `Store #${discrepancyTransfer.source_store_id || 'N/A'}`}</span>
                                <span><strong>Destination Store:</strong> {discrepancyTransfer.destination_store_name || `Store #${discrepancyTransfer.destination_store_id || 'N/A'}`}</span>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <span style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    padding: '2px 8px',
                                    borderRadius: 10,
                                    fontSize: 11,
                                    fontWeight: 700,
                                    background: '#dcfce7',
                                    color: '#15803d',
                                    border: '1px solid #bbf7d0'
                                }}>
                                    ✓ Status: Dispatched (Verified)
                                </span>
                            </div>
                        </div>

                        {/* Modal Body */}
                        <div className="modal-scrollable-body custom-scrollbar" style={{ padding: '18px 22px', overflowY: 'auto', flex: 1 }}>
                            {/* Guidelines */}
                            <div style={{
                                background: '#eff6ff',
                                border: '1px solid #bfdbfe',
                                borderRadius: 8,
                                padding: '10px 14px',
                                fontSize: 12.5,
                                color: '#1e40af',
                                marginBottom: 16,
                                lineHeight: 1.45
                            }}>
                                <strong>Instructions:</strong> Specify the actual quantity received in good sellable condition, damaged items, and missing items for each product line. The total <strong>(Received + Damaged + Missing)</strong> must match the <strong>Dispatched Quantity</strong> for each product.
                            </div>

                            {/* Items Discrepancy Table */}
                            <div style={{ border: '1px solid #e5e7eb', borderRadius: 8, overflow: 'hidden', marginBottom: 16 }}>
                                <div style={{
                                    padding: '8px 12px',
                                    background: '#f9fafb',
                                    borderBottom: '1px solid #e5e7eb',
                                    fontSize: 12.5,
                                    fontWeight: 700,
                                    color: '#374151',
                                    display: 'flex',
                                    justifyContent: 'space-between'
                                }}>
                                    <span>Transfer Item Breakdown ({discrepancyItems.length} product{discrepancyItems.length === 1 ? '' : 's'})</span>
                                    <span style={{ fontSize: 11.5, fontWeight: 500, color: '#6b7280' }}>All quantities must be non-negative integers</span>
                                </div>

                                <div className="custom-scrollbar" style={{ overflowX: 'auto' }}>
                                    <table style={{ width: '100%', minWidth: '780px', borderCollapse: 'collapse', fontSize: 12.5 }}>
                                        <thead>
                                            <tr style={{ background: '#f3f4f6', borderBottom: '1px solid #e5e7eb', color: '#4b5563', textAlign: 'left' }}>
                                                <th style={{ padding: '8px 10px', minWidth: 160 }}>Product Details</th>
                                                <th style={{ padding: '8px 8px', width: 95, textAlign: 'center' }}>Dispatched Qty</th>
                                                <th style={{ padding: '8px 8px', width: 105, textAlign: 'center' }}>Good Qty</th>
                                                <th style={{ padding: '8px 8px', width: 95, textAlign: 'center' }}>Damaged Qty</th>
                                                <th style={{ padding: '8px 8px', width: 95, textAlign: 'center' }}>Missing Qty</th>
                                                <th style={{ padding: '8px 8px', width: 85, textAlign: 'center' }}>Accounted Qty</th>
                                                <th style={{ padding: '8px 10px', minWidth: 180 }}>Item Remarks</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {discrepancyItems.map((it, idx) => {
                                                const rec = Number(it.received_quantity || 0);
                                                const dmg = Number(it.damaged_quantity || 0);
                                                const mis = Number(it.missing_quantity || 0);
                                                const disp = Number(it.dispatched_quantity || 0);
                                                const accounted = rec + dmg + mis;
                                                const isBalanced = accounted === disp;

                                                return (
                                                    <tr key={it.product_id || idx} style={{
                                                        borderBottom: idx < discrepancyItems.length - 1 ? '1px solid #e5e7eb' : 'none',
                                                        background: !isBalanced ? '#fef2f2' : (dmg > 0 || mis > 0 ? '#fffbeb' : '#fff')
                                                    }}>
                                                        {/* Product Info */}
                                                        <td style={{ padding: '8px 10px' }}>
                                                            <div style={{ fontWeight: 600, color: '#111827' }}>
                                                                {it.product_name || `Product #${it.product_id}`}
                                                            </div>
                                                            <div style={{ fontSize: 11, color: '#6b7280' }}>
                                                                ID: #{it.product_id} {it.sku && it.sku !== '—' ? `| SKU: ${it.sku}` : ''}
                                                            </div>
                                                        </td>

                                                        {/* Dispatched */}
                                                        <td style={{ padding: '8px 8px', textAlign: 'center', fontWeight: 700, color: '#1e293b' }}>
                                                            <span style={{
                                                                display: 'inline-block',
                                                                padding: '2px 8px',
                                                                borderRadius: 6,
                                                                background: '#f1f5f9',
                                                                color: '#334155'
                                                            }}>
                                                                {disp}
                                                            </span>
                                                        </td>

                                                        {/* Received */}
                                                        <td style={{ padding: '8px 8px', textAlign: 'center' }}>
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                max={disp}
                                                                value={it.received_quantity}
                                                                onChange={(e) => handleUpdateDiscrepancyItem(idx, 'received_quantity', e.target.value)}
                                                                disabled={receivingDiscrepancyTransferId === discrepancyTransfer.id}
                                                                style={{
                                                                    width: '100%',
                                                                    maxWidth: 80,
                                                                    padding: '4px 6px',
                                                                    border: '1px solid #10b981',
                                                                    borderRadius: 6,
                                                                    fontSize: 12.5,
                                                                    fontWeight: 600,
                                                                    textAlign: 'center',
                                                                    color: '#065f46',
                                                                    background: '#f0fdf4'
                                                                }}
                                                            />
                                                        </td>

                                                        {/* Damaged */}
                                                        <td style={{ padding: '8px 8px', textAlign: 'center' }}>
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                max={disp}
                                                                value={it.damaged_quantity}
                                                                onChange={(e) => handleUpdateDiscrepancyItem(idx, 'damaged_quantity', e.target.value)}
                                                                disabled={receivingDiscrepancyTransferId === discrepancyTransfer.id}
                                                                style={{
                                                                    width: '100%',
                                                                    maxWidth: 80,
                                                                    padding: '4px 6px',
                                                                    border: dmg > 0 ? '1px solid #ef4444' : '1px solid #d1d5db',
                                                                    borderRadius: 6,
                                                                    fontSize: 12.5,
                                                                    fontWeight: 600,
                                                                    textAlign: 'center',
                                                                    color: dmg > 0 ? '#b91c1c' : '#374151',
                                                                    background: dmg > 0 ? '#fef2f2' : '#fff'
                                                                }}
                                                            />
                                                        </td>

                                                        {/* Missing */}
                                                        <td style={{ padding: '8px 8px', textAlign: 'center' }}>
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                max={disp}
                                                                value={it.missing_quantity}
                                                                onChange={(e) => handleUpdateDiscrepancyItem(idx, 'missing_quantity', e.target.value)}
                                                                disabled={receivingDiscrepancyTransferId === discrepancyTransfer.id}
                                                                style={{
                                                                    width: '100%',
                                                                    maxWidth: 80,
                                                                    padding: '4px 6px',
                                                                    border: mis > 0 ? '1px solid #f59e0b' : '1px solid #d1d5db',
                                                                    borderRadius: 6,
                                                                    fontSize: 12.5,
                                                                    fontWeight: 600,
                                                                    textAlign: 'center',
                                                                    color: mis > 0 ? '#b45309' : '#374151',
                                                                    background: mis > 0 ? '#fffbeb' : '#fff'
                                                                }}
                                                            />
                                                        </td>

                                                        {/* Accounted Match */}
                                                        <td style={{ padding: '8px 8px', textAlign: 'center' }}>
                                                            <span style={{
                                                                display: 'inline-block',
                                                                padding: '2px 6px',
                                                                borderRadius: 10,
                                                                fontSize: 11,
                                                                fontWeight: 700,
                                                                background: isBalanced ? '#d1fae5' : '#fee2e2',
                                                                color: isBalanced ? '#065f46' : '#991b1b',
                                                                border: `1px solid ${isBalanced ? '#a7f3d0' : '#fecaca'}`
                                                            }}>
                                                                {accounted}/{disp}
                                                            </span>
                                                        </td>

                                                        {/* Remarks */}
                                                        <td style={{ padding: '8px 10px' }}>
                                                            <input
                                                                type="text"
                                                                placeholder="Remarks for this item"
                                                                value={it.remarks}
                                                                maxLength={255}
                                                                onChange={(e) => handleRemarksChange(idx, e.target.value)}
                                                                disabled={receivingDiscrepancyTransferId === discrepancyTransfer.id}
                                                                style={{
                                                                    width: '100%',
                                                                    padding: '4px 8px',
                                                                    border: '1px solid #d1d5db',
                                                                    borderRadius: 6,
                                                                    fontSize: 12,
                                                                    color: '#374151'
                                                                }}
                                                            />
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            {/* Overall Notes */}
                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, color: '#374151', marginBottom: 4 }}>
                                    Overall Discrepancy Notes / Remarks (Optional, max 500 chars)
                                </label>
                                <textarea
                                    rows={2}
                                    maxLength={500}
                                    value={discrepancyNotes}
                                    onChange={(e) => setDiscrepancyNotes(e.target.value)}
                                    placeholder="e.g. Received with discrepancy: goods verified on arrival"
                                    disabled={receivingDiscrepancyTransferId === discrepancyTransfer.id}
                                    style={{
                                        width: '100%',
                                        padding: '8px 10px',
                                        border: '1px solid #d1d5db',
                                        borderRadius: 6,
                                        fontSize: 12.5,
                                        color: '#1f2937',
                                        resize: 'vertical',
                                        boxSizing: 'border-box'
                                    }}
                                />
                            </div>

                            {/* Summary Totals Bar */}
                            {(() => {
                                const totalDisp = discrepancyItems.reduce((acc, it) => acc + (Number(it.dispatched_quantity) || 0), 0);
                                const totalRec = discrepancyItems.reduce((acc, it) => acc + (Number(it.received_quantity) || 0), 0);
                                const totalDmg = discrepancyItems.reduce((acc, it) => acc + (Number(it.damaged_quantity) || 0), 0);
                                const totalMis = discrepancyItems.reduce((acc, it) => acc + (Number(it.missing_quantity) || 0), 0);
                                const totalAccounted = totalRec + totalDmg + totalMis;
                                const isAllBalanced = totalAccounted === totalDisp && discrepancyItems.every(it => ((Number(it.received_quantity) || 0) + (Number(it.damaged_quantity) || 0) + (Number(it.missing_quantity) || 0)) === (Number(it.dispatched_quantity) || 0));

                                return (
                                    <div style={{
                                        display: 'flex',
                                        flexWrap: 'wrap',
                                        gap: 12,
                                        padding: '10px 14px',
                                        background: isAllBalanced ? '#f8fafc' : '#fef2f2',
                                        border: `1px solid ${isAllBalanced ? '#e2e8f0' : '#fecaca'}`,
                                        borderRadius: 8,
                                        fontSize: 12.5,
                                        alignItems: 'center',
                                        justifyContent: 'space-between'
                                    }}>
                                        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                                            <span>Dispatched Quantity: <strong>{totalDisp}</strong></span>
                                            <span>Good Quantity: <strong style={{ color: '#047857' }}>{totalRec}</strong></span>
                                            <span>Damaged Quantity: <strong style={{ color: '#dc2626' }}>{totalDmg}</strong></span>
                                            <span>Missing Quantity: <strong style={{ color: '#d97706' }}>{totalMis}</strong></span>
                                        </div>
                                        <div>
                                            {isAllBalanced ? (
                                                <span style={{ color: '#047857', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                                    ✓ All quantities balanced ({totalAccounted}/{totalDisp})
                                                </span>
                                            ) : (
                                                <span style={{ color: '#dc2626', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                                    ⚠ Quantity mismatch: Accounted {totalAccounted} of {totalDisp} dispatched
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                );
                            })()}

                            {/* In-Modal Error Display */}
                            {discrepancyError && (
                                <div style={{
                                    marginTop: 14,
                                    background: '#fef2f2',
                                    border: '1px solid #fecaca',
                                    borderRadius: 8,
                                    padding: '10px 14px',
                                    color: '#991b1b',
                                    fontSize: 12.5
                                }}>
                                    <div style={{ fontWeight: 700, marginBottom: 2 }}>
                                        ⚠ {discrepancyError.message}
                                    </div>
                                    {discrepancyError.backendDetail && discrepancyError.backendDetail !== discrepancyError.message && (
                                        <div style={{ fontSize: 11.5, color: '#b91c1c', marginTop: 2 }}>
                                            Backend response (HTTP {discrepancyError.status}): {discrepancyError.backendDetail}
                                        </div>
                                    )}
                                    {Array.isArray(discrepancyError.allErrors) && discrepancyError.allErrors.length > 1 && (
                                        <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 11.5 }}>
                                            {discrepancyError.allErrors.map((err, i) => (
                                                <li key={i}>{err}</li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Modal Footer */}
                        <div style={{
                            padding: '12px 22px',
                            background: '#f9fafb',
                            borderTop: '1px solid #e5e7eb',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'flex-end',
                            gap: 10
                        }}>
                            <button
                                type="button"
                                disabled={receivingDiscrepancyTransferId === discrepancyTransfer.id}
                                onClick={() => {
                                    setDiscrepancyModalOpen(false);
                                    setDiscrepancyTransfer(null);
                                    setDiscrepancyError(null);
                                }}
                                style={{
                                    background: '#fff',
                                    border: '1px solid #d1d5db',
                                    color: '#374151',
                                    padding: '7px 16px',
                                    borderRadius: 6,
                                    fontSize: 13,
                                    fontWeight: 600,
                                    cursor: 'pointer'
                                }}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={receivingDiscrepancyTransferId === discrepancyTransfer.id || getDiscrepancyValidationErrors().length > 0}
                                onClick={handleConfirmReceiveWithDiscrepancy}
                                style={{
                                    background: '#d97706',
                                    border: 'none',
                                    color: '#fff',
                                    padding: '7px 20px',
                                    borderRadius: 6,
                                    fontSize: 13,
                                    fontWeight: 600,
                                    cursor: (receivingDiscrepancyTransferId === discrepancyTransfer.id || getDiscrepancyValidationErrors().length > 0) ? 'not-allowed' : 'pointer',
                                    opacity: (receivingDiscrepancyTransferId === discrepancyTransfer.id || getDiscrepancyValidationErrors().length > 0) ? 0.6 : 1,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 6
                                }}
                            >
                                <BsExclamationTriangle size={14} />
                                {receivingDiscrepancyTransferId === discrepancyTransfer.id ? 'Submitting Discrepancy Receipt...' : 'Confirm & Receive With Discrepancy'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </ModuleContainer>
        </div>
    );
};

export { CustomerLoyaltyPage } from '../CustomerLoyalty';

/* ─────────────────────────────────────────────────────────────
   10. PEOPLE: Roles & Permissions
───────────────────────────────────────────────────────────── */
export const RolesPermissionsPage = () => {
    // Role selection & API state
    const [selectedRoleId, setSelectedRoleId] = useState(1); // Default: Admin (Role ID 1)
    const [selectedStoreId, setSelectedStoreId] = useState(1); // Default: Store ID 1
    const [stores, setStores] = useState([]);
    const [roleUsers, setRoleUsers] = useState([]);
    const [totalUsers, setTotalUsers] = useState(0);
    const [roleName, setRoleName] = useState('admin');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    // Dynamic Store List fetching
    useEffect(() => {
        let isMounted = true;
        listStores().then(res => {
            if (!isMounted) return;
            const storeList = res?.data?.data || res?.data || (Array.isArray(res) ? res : []);
            if (Array.isArray(storeList) && storeList.length > 0) {
                setStores(storeList);
            }
        }).catch(() => { });
        return () => { isMounted = false; };
    }, []);

    const defaultRolesList = [
        { id: 1, role: 'Super Admin / Admin', pos: 'Full', disc: 'Unlimited', inv: 'Full Control', tax: 'Full Control' },
        { id: 2, role: 'Store Manager', pos: 'Full', disc: 'Up to 25%', inv: 'Transfers & Inward', tax: 'View Only' },
        { id: 3, role: 'Cashier / POS Operator', pos: 'Create Invoices', disc: 'Requires Manager PIN', inv: 'No Access', tax: 'No Access' },
        { id: 4, role: 'Inventory Clerk', pos: 'No Access', disc: 'No Access', inv: 'Stock Inward & GRN', tax: 'No Access' },
    ];

    // Dynamic Roles state
    const [roles, setRoles] = useState(defaultRolesList);
    const [permissionGroups, setPermissionGroups] = useState([]);
    const [matrixLoading, setMatrixLoading] = useState(false);
    const [matrixError, setMatrixError] = useState('');
    const [permSearch, setPermSearch] = useState('');
    const [draftPermissions, setDraftPermissions] = useState([]);
    const [permSaving, setPermSaving] = useState(false);
    const [permSaveBanner, setPermSaveBanner] = useState(null);

    // Create Role Modal state
    const [isCreateRoleOpen, setIsCreateRoleOpen] = useState(false);
    const [newRoleName, setNewRoleName] = useState('');
    const [newRoleDesc, setNewRoleDesc] = useState('');
    const [createRoleBusy, setCreateRoleBusy] = useState(false);
    const [createRoleErr, setCreateRoleErr] = useState('');

    // Reassign Users state
    const [isReassignModalOpen, setIsReassignModalOpen] = useState(false);
    const [reassignSourceId, setReassignSourceId] = useState(1);
    const [reassignTargetId, setReassignTargetId] = useState('');
    const [confirmAcknowledged, setConfirmAcknowledged] = useState(false);
    const [reassignSubmitting, setReassignSubmitting] = useState(false);
    const [reassignError, setReassignError] = useState(null);
    const [reassignSuccessBanner, setReassignSuccessBanner] = useState(null);

    // Reset to Default Modal state
    const [isResetModalOpen, setIsResetModalOpen] = useState(false);
    const [resetRoleId, setResetRoleId] = useState(1);
    const [resetAcknowledged, setResetAcknowledged] = useState(false);
    const [resetSubmitting, setResetSubmitting] = useState(false);
    const [resetError, setResetError] = useState(null);
    const [resetSuccessBanner, setResetSuccessBanner] = useState(null);

    const normalizePermissionCatalog = useCallback((matrixData, permCatalogData) => {
        const modules = Array.isArray(matrixData?.modules) ? matrixData.modules : [];
        if (modules.length > 0) {
            return modules.map((m) => ({
                module: m.module || m.label || 'general',
                label: m.label || m.module || 'General',
                permissions: Array.isArray(m.permissions)
                    ? m.permissions.map((p) => ({
                          code: p.code,
                          label: p.label || p.code,
                          description: p.description || '',
                          role_access: p.role_access || {},
                      }))
                    : [],
            }));
        }
        if (Array.isArray(permCatalogData)) {
            return permCatalogData.map((m) => ({
                module: m.module || m.label || 'general',
                label: m.label || m.module || 'General',
                permissions: Array.isArray(m.permissions)
                    ? m.permissions.map((p) =>
                          typeof p === 'string'
                              ? { code: p, label: p, description: '' }
                              : { code: p.code, label: p.label || p.code, description: p.description || '' }
                      )
                    : [],
            }));
        }
        if (permCatalogData && typeof permCatalogData === 'object') {
            return Object.entries(permCatalogData)
                .filter(([, list]) => Array.isArray(list))
                .map(([key, list]) => ({
                    module: key,
                    label: key.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase()),
                    permissions: list.map((p) =>
                        typeof p === 'string'
                            ? { code: p, label: p, description: '' }
                            : { code: p.code, label: p.label || p.code, description: p.description || '' }
                    ),
                }));
        }
        return [];
    }, []);

    // Fetch dynamic roles list & RBAC permission matrix from API
    const fetchRoles = useCallback(async () => {
        setMatrixLoading(true);
        setMatrixError('');
        try {
            const [rolesRes, matrixRes, permRes] = await Promise.all([
                userService.getRoles(),
                userService.getRoleMatrix().catch(() => null),
                userService.getPermissions().catch(() => null),
            ]);
            const rawRoles = rolesRes?.data?.items || rolesRes?.data?.data || rolesRes?.data || (Array.isArray(rolesRes) ? rolesRes : []);
            const matrixData = matrixRes?.data?.data || matrixRes?.data || matrixRes;
            const permCatalogData = permRes?.data?.data || permRes?.data || permRes;
            const groups = normalizePermissionCatalog(matrixData, permCatalogData);
            setPermissionGroups(groups);

            if (Array.isArray(rawRoles) && rawRoles.length > 0) {
                const mapped = rawRoles.map((r) => {
                    const existing = defaultRolesList.find((x) => x.id === r.id);
                    const perms = Array.isArray(r.permissions) ? r.permissions : [];
                    return {
                        id: r.id,
                        role: r.name ? (r.name.charAt(0).toUpperCase() + r.name.slice(1).replace(/_/g, ' ')) : (existing?.role || `Role #${r.id}`),
                        name: r.name,
                        description: r.description || '',
                        permissions: perms,
                        pos: perms.includes('*') ? 'Full' : (perms.some((p) => p.startsWith('billing:')) ? 'Permitted' : (existing?.pos || 'Restricted')),
                        disc: perms.includes('*') ? 'Unlimited' : (perms.includes('billing:price_override') ? 'Override Enabled' : (existing?.disc || 'Standard')),
                        inv: perms.includes('*') ? 'Full Control' : (perms.some((p) => p.startsWith('inventory:')) ? 'Permitted' : (existing?.inv || 'Restricted')),
                        tax: perms.includes('*') ? 'Full Control' : (perms.some((p) => p.startsWith('reports:') || p.startsWith('gst')) ? 'Permitted' : (existing?.tax || 'Standard')),
                        user_count: r.user_count,
                        is_system: r.is_system,
                    };
                });
                setRoles(mapped);
            } else if (groups.length === 0) {
                setMatrixError('Could not load role permission matrix from backend.');
            }
        } catch (err) {
            setMatrixError(err?.response?.data?.detail || err?.message || 'Failed to load RBAC matrix.');
        } finally {
            setMatrixLoading(false);
        }
    }, [normalizePermissionCatalog]);

    useEffect(() => {
        fetchRoles();
    }, [fetchRoles]);

    const sourceRoleObj = roles.find(r => Number(r.id) === Number(reassignSourceId)) || { id: reassignSourceId, role: `Role #${reassignSourceId}` };
    const targetRoleObj = roles.find(r => Number(r.id) === Number(reassignTargetId)) || (reassignTargetId ? { id: reassignTargetId, role: `Role #${reassignTargetId}` } : null);

    const handleOpenReassignModal = (sourceId = null) => {
        const srcId = sourceId ? Number(sourceId) : Number(selectedRoleId);
        setReassignSourceId(srcId);
        setReassignTargetId('');
        setConfirmAcknowledged(false);
        setReassignError(null);
        setIsReassignModalOpen(true);
    };

    const handleCloseReassignModal = () => {
        if (reassignSubmitting) return;
        setIsReassignModalOpen(false);
        setReassignError(null);
    };

    const handleConfirmReassign = async () => {
        const sId = Number(reassignSourceId);
        const tId = Number(reassignTargetId);

        // Validation guard: source and target cannot be identical
        if (!tId || sId === tId) {
            setReassignError("Source and target roles cannot be the same.");
            return;
        }

        if (!confirmAcknowledged) {
            setReassignError("Please confirm user reassignment acknowledgment before proceeding.");
            return;
        }

        try {
            setReassignSubmitting(true);
            setReassignError(null);

            const response = await userService.reassignUsers(sId, tId);
            const resData = response?.data;

            const successMsg = resData?.message || `Successfully reassigned ${resData?.reassigned_count ?? ''} user(s).`;
            setReassignSuccessBanner({
                message: successMsg,
                reassigned_count: resData?.reassigned_count,
                source_role_name: resData?.source_role_name,
                target_role_name: resData?.target_role_name,
            });

            setIsReassignModalOpen(false);

            // Refresh user list for current role and stores
            await loadRoleUsers(selectedRoleId, selectedStoreId, page, pageSize);
            await fetchRoles();
        } catch (err) {
            console.error("Reassign Users API error:", err);
            const status = err?.response?.status;
            const resData = err?.response?.data;

            let errMsg = "Failed to reassign users. Please try again.";

            if (status === 409) {
                errMsg = resData?.message || resData?.detail?.message || (typeof resData?.detail === 'string' ? resData.detail : null) || "Source and target roles cannot be the same.";
            } else if (status === 401) {
                errMsg = "Unauthorized: Session expired. Please log in again.";
            } else if (status === 403) {
                errMsg = "Forbidden: Insufficient permissions to reassign role users.";
            } else if (status === 422) {
                const detail = resData?.detail;
                if (Array.isArray(detail)) {
                    errMsg = detail.map(d => d.msg || `${d.loc?.join('.')}: invalid`).join(', ');
                } else if (typeof detail === 'string') {
                    errMsg = detail;
                } else {
                    errMsg = resData?.message || "Validation error: Invalid role parameters.";
                }
            } else {
                errMsg = resData?.message || (typeof resData?.detail === 'string' ? resData.detail : null) || resData?.detail?.message || err?.message || "Failed to reassign users.";
            }

            setReassignError(errMsg);
        } finally {
            setReassignSubmitting(false);
        }
    };

    const selectedRoleObj = roles.find(r => Number(r.id) === Number(selectedRoleId)) || { id: selectedRoleId, role: `Role #${selectedRoleId}` };
    const resetRoleObj = roles.find(r => Number(r.id) === Number(resetRoleId)) || { id: resetRoleId, role: `Role #${resetRoleId}` };

    useEffect(() => {
        const currentPerms = Array.isArray(selectedRoleObj?.permissions)
            ? selectedRoleObj.permissions
            : [];
        setDraftPermissions(currentPerms);
        setPermSaveBanner(null);
    }, [selectedRoleId, selectedRoleObj?.permissions]);

    const selectedRoleHasWildcard = Array.isArray(selectedRoleObj?.permissions) && selectedRoleObj.permissions.includes('*');
    const savedPermSet = useMemo(
        () => new Set(Array.isArray(selectedRoleObj?.permissions) ? selectedRoleObj.permissions : []),
        [selectedRoleObj?.permissions]
    );
    const draftPermSet = useMemo(() => new Set(draftPermissions), [draftPermissions]);
    const hasUnsavedPermChanges = useMemo(() => {
        if (selectedRoleHasWildcard) return false;
        if (savedPermSet.size !== draftPermSet.size) return true;
        for (const p of draftPermSet) {
            if (!savedPermSet.has(p)) return true;
        }
        return false;
    }, [selectedRoleHasWildcard, savedPermSet, draftPermSet]);

    const handleTogglePermission = (code) => {
        if (selectedRoleHasWildcard || permSaving) return;
        setDraftPermissions((prev) =>
            prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
        );
    };

    const handleToggleModuleGroup = (groupCodes, shouldEnable) => {
        if (selectedRoleHasWildcard || permSaving) return;
        setDraftPermissions((prev) => {
            const next = new Set(prev);
            groupCodes.forEach((code) => {
                if (shouldEnable) next.add(code);
                else next.delete(code);
            });
            return Array.from(next);
        });
    };

    const handleSaveRolePermissions = async () => {
        if (!selectedRoleId || selectedRoleHasWildcard || permSaving) return;
        setPermSaving(true);
        setPermSaveBanner(null);
        setMatrixError('');
        try {
            await userService.updateRole(Number(selectedRoleId), {
                permissions: draftPermissions,
            });
            setPermSaveBanner({
                variant: 'success',
                message: `Updated ${draftPermissions.length} permission(s) for ${selectedRoleObj.role}. Users with this role will pick up changes on session refresh.`,
            });
            await fetchRoles();
        } catch (err) {
            const msg =
                err?.response?.data?.detail?.message ||
                err?.response?.data?.detail ||
                err?.response?.data?.message ||
                err?.message ||
                'Failed to update role permissions.';
            setPermSaveBanner({
                variant: 'error',
                message: typeof msg === 'string' ? msg : JSON.stringify(msg),
            });
        } finally {
            setPermSaving(false);
        }
    };

    const handleCreateRoleSubmit = async (e) => {
        e.preventDefault();
        if (createRoleBusy) return;
        const cleanName = newRoleName.trim().toLowerCase().replace(/\s+/g, '_');
        if (cleanName.length < 2) {
            setCreateRoleErr('Role name must be at least 2 characters.');
            return;
        }
        setCreateRoleBusy(true);
        setCreateRoleErr('');
        try {
            const res = await userService.createRole({
                name: cleanName,
                ...(newRoleDesc.trim() ? { description: newRoleDesc.trim() } : {}),
                permissions: [],
            });
            const created = res?.data?.data || res?.data;
            setIsCreateRoleOpen(false);
            setNewRoleName('');
            setNewRoleDesc('');
            await fetchRoles();
            if (created?.id) {
                setSelectedRoleId(Number(created.id));
            }
            setPermSaveBanner({
                variant: 'success',
                message: `Role "${cleanName}" created. Select permissions below and click Save Role Permissions.`,
            });
        } catch (err) {
            const msg =
                err?.response?.data?.detail?.message ||
                err?.response?.data?.detail ||
                err?.response?.data?.message ||
                err?.message ||
                'Failed to create role.';
            setCreateRoleErr(typeof msg === 'string' ? msg : JSON.stringify(msg));
        } finally {
            setCreateRoleBusy(false);
        }
    };

    const handleOpenResetModal = (roleId = null) => {
        const targetId = roleId ? Number(roleId) : Number(selectedRoleId);
        setResetRoleId(targetId);
        setResetAcknowledged(false);
        setResetError(null);
        setIsResetModalOpen(true);
    };

    const handleCloseResetModal = () => {
        if (resetSubmitting) return;
        setIsResetModalOpen(false);
        setResetError(null);
    };

    const handleConfirmReset = async () => {
        const targetId = Number(resetRoleId);
        if (!targetId) {
            setResetError("Please select a valid role to reset.");
            return;
        }

        if (!resetAcknowledged) {
            setResetError("Please confirm acknowledgment before proceeding with the reset.");
            return;
        }

        try {
            setResetSubmitting(true);
            setResetError(null);

            const response = await userService.resetRoleToDefault(targetId);
            const resData = response?.data;

            const permissionsList = Array.isArray(resData?.permissions) ? resData.permissions : [];
            const roleDisplayName = resData?.name
                ? (resData.name.charAt(0).toUpperCase() + resData.name.slice(1).replace(/_/g, ' '))
                : (resetRoleObj?.role || `Role #${targetId}`);

            setResetSuccessBanner({
                message: `Role '${roleDisplayName}' (Role ID: ${targetId}) was successfully reset to system default permissions.`,
                roleId: targetId,
                roleName: resData?.name,
                permissions: permissionsList,
                userCount: resData?.user_count,
            });

            setIsResetModalOpen(false);

            // Refresh role details and users after success
            await fetchRoles();
            await loadRoleUsers(selectedRoleId, selectedStoreId, page, pageSize);
        } catch (err) {
            console.error(`Failed to reset role #${targetId}:`, err);
            const status = err?.response?.status;
            const resData = err?.response?.data;

            let errMsg = "Failed to reset role to defaults. Please try again.";

            if (status === 404) {
                errMsg = resData?.message || resData?.detail?.message || (typeof resData?.detail === 'string' ? resData.detail : null) || `Role #${targetId} not found or does not support default system reset.`;
            } else if (status === 401) {
                errMsg = "Unauthorized: Session expired. Please log in again.";
            } else if (status === 403) {
                errMsg = "Forbidden: Insufficient permissions to reset this role.";
            } else if (status === 422) {
                const detail = resData?.detail;
                if (Array.isArray(detail)) {
                    errMsg = detail.map(d => d.msg || `${d.loc?.join('.')}: invalid`).join(', ');
                } else if (typeof detail === 'string') {
                    errMsg = detail;
                } else {
                    errMsg = resData?.message || "Validation error: Invalid role parameters.";
                }
            } else {
                errMsg = resData?.message || (typeof resData?.detail === 'string' ? resData.detail : null) || resData?.detail?.message || err?.message || "Failed to reset role.";
            }

            setResetError(errMsg);
        } finally {
            setResetSubmitting(false);
        }
    };

    const loadRoleUsers = useCallback(async (roleId, storeId, pageNum, size) => {
        setLoading(true);
        setError(null);
        try {
            const params = {
                page: pageNum,
                page_size: size,
                ...(storeId !== '' && storeId !== undefined && storeId !== null ? { store_id: Number(storeId) } : {}),
            };
            const response = await userService.getRoleUsers(Number(roleId), params);
            const resData = response?.data;
            // Parse response correctly using response.users, response.total_users, response.page, response.page_size
            const userList = resData?.users || (Array.isArray(resData) ? resData : (resData?.items || []));
            setRoleUsers(userList);
            setTotalUsers(resData?.total_users ?? (Array.isArray(resData) ? resData.length : (resData?.total ?? userList.length)));
            if (resData?.role_name) {
                setRoleName(resData.role_name);
            }
            if (resData?.page !== undefined && Number.isFinite(Number(resData.page)) && Number(resData.page) !== pageNum) {
                setPage(Number(resData.page));
            }
            if (resData?.page_size !== undefined && Number.isFinite(Number(resData.page_size)) && Number(resData.page_size) !== size) {
                setPageSize(Number(resData.page_size));
            }
        } catch (err) {
            console.error(`Failed to load users for role ${roleId}:`, err);
            const errMsg = err?.response?.data?.detail?.message ||
                err?.response?.data?.detail ||
                err?.response?.data?.message ||
                err?.message ||
                "Failed to load role users";
            setError(typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg));
            setRoleUsers([]);
            setTotalUsers(0);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadRoleUsers(selectedRoleId, selectedStoreId, page, pageSize);
    }, [selectedRoleId, selectedStoreId, page, pageSize, loadRoleUsers]);

    const handleRoleSelect = (roleId) => {
        setSelectedRoleId(roleId);
        setPage(1);
    };

    const handleStoreChange = (e) => {
        const val = e.target.value;
        setSelectedStoreId(val !== '' ? Number(val) : '');
        setPage(1);
    };

    const filteredUsers = roleUsers.filter(u =>
        (u.full_name || '').toLowerCase().includes(search.toLowerCase()) ||
        (u.email || '').toLowerCase().includes(search.toLowerCase()) ||
        (u.phone || '').toLowerCase().includes(search.toLowerCase()) ||
        (u.store_name || '').toLowerCase().includes(search.toLowerCase())
    );

    const totalPages = Math.max(1, Math.ceil(totalUsers / pageSize));

    return (
        <ModuleContainer
            title="Roles & Access Permissions"
            subtitle="Role-based access control matrix (RBAC) and assigned users for Cashiers, Store Managers, Accountants, and Admins"
            icon={<BsShieldLock />}
            actionBtn={
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <button
                        onClick={() => handleOpenResetModal(selectedRoleId)}
                        title={`Reset ${selectedRoleObj?.role || 'role'} to factory default permissions`}
                        style={{
                            background: '#fff', color: '#b91c1c', border: '1px solid #fca5a5', padding: '9px 15px',
                            borderRadius: 8, fontWeight: 600, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
                            transition: 'all 0.15s ease'
                        }}
                    >
                        <BsArrowRepeat size={14} /> Reset to Default
                    </button>
                    <button
                        onClick={() => handleOpenReassignModal(selectedRoleId)}
                        title="Reassign users from this role to another role"
                        style={{
                            background: '#fff', color: '#4f46e5', border: '1px solid #c7d2fe', padding: '9px 16px',
                            borderRadius: 8, fontWeight: 600, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
                            transition: 'all 0.15s ease'
                        }}
                    >
                        <BsArrowLeftRight size={14} /> Reassign Role Users
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setNewRoleName('');
                            setNewRoleDesc('');
                            setCreateRoleErr('');
                            setIsCreateRoleOpen(true);
                        }}
                        style={{
                            background: '#6366f1', color: '#fff', border: 'none', padding: '10px 18px',
                            borderRadius: 8, fontWeight: 600, fontSize: 13.5, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6
                        }}
                    >
                        <BsPlus size={18} /> Create New Role
                    </button>
                </div>
            }
        >
            {/* Roles Matrix Table */}
            <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #e5e7eb', overflow: 'hidden', marginBottom: 28 }}>
                <div style={{ padding: '14px 18px', borderBottom: '1px solid #e5e7eb', background: '#f9fafb', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#111827' }}>Role Permissions Matrix</h3>
                    <span style={{ fontSize: 12, color: '#6b7280' }}>Click a role to view assigned users</span>
                </div>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                    <thead style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', color: '#4b5563', fontWeight: 600 }}>
                        <tr>
                            <th style={{ padding: '14px 18px' }}>Role Name</th>
                            <th style={{ padding: '14px 18px' }}>Active Users</th>
                            <th style={{ padding: '14px 18px' }}>POS Billing Access</th>
                            <th style={{ padding: '14px 18px' }}>Price Override & Discounts</th>
                            <th style={{ padding: '14px 18px' }}>Inventory Adjustments</th>
                            <th style={{ padding: '14px 18px' }}>Tax & GST Reports</th>
                        </tr>
                    </thead>
                    <tbody>
                        {roles.map((r) => {
                            const isSelected = selectedRoleId === r.id;
                            return (
                                <tr
                                    key={r.id}
                                    onClick={() => handleRoleSelect(r.id)}
                                    style={{
                                        borderBottom: '1px solid #f3f4f6',
                                        cursor: 'pointer',
                                        background: isSelected ? '#f5f3ff' : '#fff',
                                        transition: 'background 0.15s ease'
                                    }}
                                >
                                    <td style={{ padding: '14px 18px', fontWeight: 700, color: isSelected ? '#4f46e5' : '#111827' }}>
                                        {r.role} {isSelected && <span style={{ fontSize: 11, background: '#e0e7ff', color: '#4338ca', padding: '2px 6px', borderRadius: 6, marginLeft: 6 }}>Selected</span>}
                                    </td>
                                    <td style={{ padding: '14px 18px' }}>
                                        <span style={{
                                            background: isSelected ? '#6366f1' : '#f3f4f6',
                                            color: isSelected ? '#fff' : '#111827',
                                            padding: '3px 10px', borderRadius: 10, fontSize: 12, fontWeight: 600
                                        }}>
                                            {isSelected ? `${totalUsers} Users` : (r.user_count !== undefined ? `${r.user_count} Users` : 'View Users')}
                                        </span>
                                    </td>
                                    <td style={{ padding: '14px 18px', color: '#059669', fontWeight: 600 }}>{r.pos || 'Standard'}</td>
                                    <td style={{ padding: '14px 18px' }}>{r.disc || 'Standard'}</td>
                                    <td style={{ padding: '14px 18px' }}>{r.inv || 'Standard'}</td>
                                    <td style={{ padding: '14px 18px' }}>{r.tax || 'Standard'}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            {/* Granular Module & Action Permission Matrix Editor */}
            <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #e5e7eb', overflow: 'hidden', marginBottom: 28 }}>
                <div style={{ padding: '16px 20px', borderBottom: '1px solid #e5e7eb', background: '#f9fafb', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                    <div>
                        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: '#111827' }}>
                            Module &amp; Action Permissions: <span style={{ color: '#4f46e5' }}>{selectedRoleObj?.role}</span>
                        </h3>
                        <p style={{ margin: '3px 0 0', fontSize: 12, color: '#6b7280' }}>
                            Control module visibility and individual action permissions returned by <code>/roles/matrix</code>
                        </p>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <div style={{ position: 'relative', width: 220 }}>
                            <BsSearch style={{ position: 'absolute', left: 10, top: 10, color: '#9ca3af', fontSize: 12 }} />
                            <input
                                type="text"
                                placeholder="Filter permission or module…"
                                value={permSearch}
                                onChange={(e) => setPermSearch(e.target.value)}
                                style={{ width: '100%', padding: '7px 10px 7px 30px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 12.5 }}
                            />
                        </div>
                        {!selectedRoleHasWildcard && (
                            <button
                                type="button"
                                onClick={handleSaveRolePermissions}
                                disabled={!hasUnsavedPermChanges || permSaving}
                                style={{
                                    background: !hasUnsavedPermChanges || permSaving ? '#9ca3af' : '#4f46e5',
                                    color: '#ffffff',
                                    border: 'none',
                                    borderRadius: 8,
                                    padding: '8px 16px',
                                    fontSize: 13,
                                    fontWeight: 700,
                                    cursor: !hasUnsavedPermChanges || permSaving ? 'not-allowed' : 'pointer',
                                }}
                            >
                                {permSaving ? 'Saving Permissions…' : `Save Permissions (${draftPermissions.length})`}
                            </button>
                        )}
                    </div>
                </div>

                {permSaveBanner && (
                    <div style={{
                        padding: '10px 20px',
                        borderBottom: '1px solid #e5e7eb',
                        background: permSaveBanner.variant === 'error' ? '#fef2f2' : '#ecfdf5',
                        color: permSaveBanner.variant === 'error' ? '#991b1b' : '#065f46',
                        fontSize: 13,
                        fontWeight: 600,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                    }}>
                        <span>{permSaveBanner.message}</span>
                        <button type="button" onClick={() => setPermSaveBanner(null)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'inherit', fontWeight: 700 }}>✕</button>
                    </div>
                )}

                {matrixError && (
                    <div style={{ padding: '12px 20px', background: '#fef2f2', color: '#991b1b', fontSize: 13, borderBottom: '1px solid #fecaca' }}>
                        {matrixError}
                    </div>
                )}

                {selectedRoleHasWildcard ? (
                    <div style={{ padding: '18px 20px', background: '#fffbeb', color: '#92400e', fontSize: 13, fontWeight: 600 }}>
                        ★ This role holds wildcard full access (<code>*</code>) across all modules and actions and cannot be restricted here. Select <strong>Store Manager</strong> or another role above to edit granular permissions.
                    </div>
                ) : matrixLoading && permissionGroups.length === 0 ? (
                    <div style={{ padding: 28, textAlign: 'center', color: '#6b7280', fontSize: 13 }}>
                        Loading backend permission matrix…
                    </div>
                ) : permissionGroups.length === 0 ? (
                    <div style={{ padding: 24, textAlign: 'center', color: '#6b7280', fontSize: 13 }}>
                        No permission catalog entries returned from backend.
                    </div>
                ) : (
                    <div style={{ padding: 18, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 14 }}>
                        {permissionGroups
                            .map((grp) => {
                                const q = permSearch.trim().toLowerCase();
                                const filteredPerms = !q
                                    ? grp.permissions
                                    : grp.permissions.filter(
                                          (p) =>
                                              String(grp.label || '').toLowerCase().includes(q) ||
                                              String(p.code || '').toLowerCase().includes(q) ||
                                              String(p.label || '').toLowerCase().includes(q)
                                      );
                                return { ...grp, filteredPerms };
                            })
                            .filter((grp) => grp.filteredPerms.length > 0)
                            .map((grp) => {
                                const codes = grp.filteredPerms.map((p) => p.code);
                                const enabledCount = codes.filter((c) => draftPermSet.has(c)).length;
                                const allEnabled = codes.length > 0 && enabledCount === codes.length;
                                return (
                                    <div key={grp.module} style={{ border: '1px solid #e5e7eb', borderRadius: 10, padding: 14, background: '#fcfcfd' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, paddingBottom: 8, borderBottom: '1px solid #f1f5f9' }}>
                                            <div>
                                                <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a' }}>{grp.label}</div>
                                                <div style={{ fontSize: 11, color: '#64748b' }}>{enabledCount} / {codes.length} enabled</div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => handleToggleModuleGroup(codes, !allEnabled)}
                                                style={{
                                                    border: '1px solid #c7d2fe',
                                                    background: allEnabled ? '#eef2ff' : '#ffffff',
                                                    color: '#4f46e5',
                                                    borderRadius: 6,
                                                    padding: '3px 8px',
                                                    fontSize: 11,
                                                    fontWeight: 700,
                                                    cursor: 'pointer',
                                                }}
                                            >
                                                {allEnabled ? 'Clear All' : 'Enable All'}
                                            </button>
                                        </div>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                                            {grp.filteredPerms.map((perm) => {
                                                const checked = draftPermSet.has(perm.code);
                                                return (
                                                    <label
                                                        key={perm.code}
                                                        style={{
                                                            display: 'flex',
                                                            alignItems: 'flex-start',
                                                            gap: 8,
                                                            cursor: 'pointer',
                                                            fontSize: 12.5,
                                                            color: '#1f2937',
                                                        }}
                                                    >
                                                        <input
                                                            type="checkbox"
                                                            checked={checked}
                                                            onChange={() => handleTogglePermission(perm.code)}
                                                            style={{ marginTop: 2, cursor: 'pointer' }}
                                                        />
                                                        <span style={{ lineHeight: 1.35 }}>
                                                            <strong style={{ display: 'block', fontSize: 12 }}>{perm.label}</strong>
                                                            <code style={{ fontSize: 11, color: '#4f46e5' }}>{perm.code}</code>
                                                            {perm.description && (
                                                                <span style={{ display: 'block', fontSize: 11, color: '#6b7280' }}>{perm.description}</span>
                                                            )}
                                                        </span>
                                                    </label>
                                                );
                                            })}
                                        </div>
                                    </div>
                                );
                            })}
                    </div>
                )}
            </div>

            {/* Assigned Role Users Section */}
            <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #e5e7eb', overflow: 'hidden' }}>
                <div style={{
                    padding: '16px 20px', borderBottom: '1px solid #e5e7eb',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12,
                    background: '#fcfcfd'
                }}>
                    <div>
                        <h2 style={{ fontSize: 16, fontWeight: 800, color: '#111827', margin: 0 }}>
                            Users Assigned to Role: <span style={{ color: '#6366f1', textTransform: 'capitalize' }}>{roleName || 'Admin'}</span>
                        </h2>
                        <p style={{ fontSize: 12.5, color: '#6b7280', margin: '3px 0 0 0' }}>
                            Role ID: <strong>{selectedRoleId}</strong> • Store ID: <strong>{selectedStoreId || 'All'}</strong> • Total Users: <strong>{totalUsers}</strong>
                        </p>
                        {/* Display actual backend permissions including wildcard '*' */}
                        {selectedRoleObj?.permissions && selectedRoleObj.permissions.length > 0 && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                                <span style={{ fontSize: 11.5, color: '#4b5563', fontWeight: 600 }}>Role Permissions:</span>
                                {selectedRoleObj.permissions.map((p, idx) => (
                                    <span
                                        key={idx}
                                        style={{
                                            padding: '1px 7px', borderRadius: 4, fontSize: 11, fontWeight: 700,
                                            background: p === '*' ? '#fef3c7' : '#e0e7ff',
                                            color: p === '*' ? '#b45309' : '#3730a3',
                                            border: p === '*' ? '1px solid #fcd34d' : '1px solid #c7d2fe',
                                            fontFamily: 'monospace'
                                        }}
                                    >
                                        {p === '*' ? '★ Full Access (*)' : p}
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                        {/* Search Filter */}
                        <div style={{ position: 'relative', width: 200 }}>
                            <BsSearch style={{ position: 'absolute', left: 10, top: 10, color: '#9ca3af', fontSize: 12 }} />
                            <input
                                type="text"
                                placeholder="Search role users..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                style={{ width: '100%', padding: '7px 10px 7px 30px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13 }}
                            />
                        </div>

                        {/* Role Selector */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <label style={{ fontSize: 12, fontWeight: 600, color: '#4b5563' }}>Role:</label>
                            <select
                                value={selectedRoleId}
                                onChange={(e) => handleRoleSelect(Number(e.target.value))}
                                style={{ padding: '7px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13, background: '#fff' }}
                            >
                                {roles.map(r => (
                                    <option key={r.id} value={r.id}>{r.role} (Role ID: {r.id})</option>
                                ))}
                            </select>
                        </div>

                        {/* Store Selector */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <BsShop style={{ color: '#6366f1' }} />
                            <select
                                value={selectedStoreId}
                                onChange={handleStoreChange}
                                style={{ padding: '7px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13, background: '#fff' }}
                            >
                                {stores.length > 0 ? (
                                    stores.map(s => (
                                        <option key={s.id} value={s.id}>
                                            {s.name || s.store_name || `Store #${s.id}`} (ID: {s.id})
                                        </option>
                                    ))
                                ) : (
                                    <>
                                        <option value="1">Store ID: 1 (Main Store)</option>
                                        <option value="2">Store ID: 2</option>
                                        <option value="3">Store ID: 3</option>
                                    </>
                                )}
                                <option value="">All Stores</option>
                            </select>
                        </div>

                        <button
                            onClick={() => loadRoleUsers(selectedRoleId, selectedStoreId, page, pageSize)}
                            title="Refresh Role Users"
                            style={{
                                background: '#f3f4f6', border: '1px solid #e5e7eb', borderRadius: 8,
                                padding: '8px 10px', cursor: 'pointer', display: 'flex', alignItems: 'center', color: '#4b5563'
                            }}
                        >
                            <BsArrowRepeat className={loading ? 'spin' : ''} />
                        </button>

                        {/* Reset Role to Default Button */}
                        <button
                            onClick={() => handleOpenResetModal(selectedRoleId)}
                            title={`Reset ${selectedRoleObj?.role || 'role'} permissions to system default`}
                            style={{
                                display: 'flex', alignItems: 'center', gap: 6,
                                background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca',
                                borderRadius: 8, padding: '7px 13px', fontSize: 12.5, fontWeight: 600,
                                cursor: 'pointer', transition: 'all 0.15s ease'
                            }}
                        >
                            <BsArrowRepeat size={13} /> Reset to Default
                        </button>

                        {/* Reassign Users Action Button */}
                        <button
                            onClick={() => handleOpenReassignModal(selectedRoleId)}
                            title="Reassign users from this role to another role"
                            style={{
                                display: 'flex', alignItems: 'center', gap: 6,
                                background: '#eef2ff', color: '#4f46e5', border: '1px solid #c7d2fe',
                                borderRadius: 8, padding: '7px 14px', fontSize: 12.5, fontWeight: 600,
                                cursor: 'pointer', transition: 'all 0.15s ease'
                            }}
                        >
                            <BsArrowLeftRight size={13} /> Reassign Role Users
                        </button>
                    </div>
                </div>

                {/* Reset Default Success Banner */}
                {resetSuccessBanner && (
                    <div style={{
                        background: '#eff6ff', borderBottom: '1px solid #bfdbfe', padding: '12px 20px',
                        display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', color: '#1e40af', fontSize: 13
                    }}>
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                            <BsCheckCircleFill color="#2563eb" size={16} style={{ marginTop: 2, flexShrink: 0 }} />
                            <div>
                                <div><strong>Success:</strong> {resetSuccessBanner.message}</div>
                                {resetSuccessBanner.permissions && resetSuccessBanner.permissions.length > 0 && (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                                        <span style={{ fontSize: 12, fontWeight: 600, color: '#1e3a8a' }}>Restored Permissions:</span>
                                        {resetSuccessBanner.permissions.map((p, idx) => (
                                            <span
                                                key={idx}
                                                style={{
                                                    padding: '1px 7px', borderRadius: 4, fontSize: 11, fontWeight: 700,
                                                    background: p === '*' ? '#fef3c7' : '#dbeafe',
                                                    color: p === '*' ? '#b45309' : '#1e40af',
                                                    border: p === '*' ? '1px solid #fcd34d' : '1px solid #93c5fd',
                                                    fontFamily: 'monospace'
                                                }}
                                            >
                                                {p === '*' ? '★ Full Access (*)' : p}
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                        <button
                            onClick={() => setResetSuccessBanner(null)}
                            style={{ background: 'transparent', border: 'none', color: '#1d4ed8', cursor: 'pointer', fontWeight: 700, fontSize: 14 }}
                        >
                            ✕
                        </button>
                    </div>
                )}

                {/* Reassignment Success Banner */}
                {reassignSuccessBanner && (
                    <div style={{
                        background: '#ecfdf5', borderBottom: '1px solid #a7f3d0', padding: '12px 20px',
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#065f46', fontSize: 13
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <BsCheckCircleFill color="#059669" size={16} />
                            <span>
                                <strong>Success:</strong> {reassignSuccessBanner.message}
                                {reassignSuccessBanner.reassigned_count !== undefined && (
                                    <span> (Reassigned Count: <strong>{reassignSuccessBanner.reassigned_count}</strong>)</span>
                                )}
                            </span>
                        </div>
                        <button
                            onClick={() => setReassignSuccessBanner(null)}
                            style={{ background: 'transparent', border: 'none', color: '#047857', cursor: 'pointer', fontWeight: 700, fontSize: 14 }}
                        >
                            ✕
                        </button>
                    </div>
                )}

                {error && (
                    <div style={{
                        background: '#fef2f2', borderBottom: '1px solid #fecaca', padding: '12px 20px',
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#991b1b', fontSize: 13
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <BsExclamationTriangle />
                            <span><strong>Error loading role users:</strong> {error}</span>
                        </div>
                        <button
                            onClick={() => loadRoleUsers(selectedRoleId, selectedStoreId, page, pageSize)}
                            style={{
                                background: '#fff', border: '1px solid #f87171', borderRadius: 6,
                                padding: '4px 10px', fontSize: 12, fontWeight: 600, color: '#b91c1c', cursor: 'pointer'
                            }}
                        >
                            Retry
                        </button>
                    </div>
                )}

                <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                        <thead style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', color: '#4b5563', fontWeight: 600 }}>
                            <tr>
                                <th style={{ padding: '12px 18px' }}>User ID</th>
                                <th style={{ padding: '12px 18px' }}>Full Name</th>
                                <th style={{ padding: '12px 18px' }}>Email Address</th>
                                <th style={{ padding: '12px 18px' }}>Phone</th>
                                <th style={{ padding: '12px 18px' }}>Store Name</th>
                                <th style={{ padding: '12px 18px' }}>Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr>
                                    <td colSpan={6} style={{ padding: '36px 18px', textAlign: 'center', color: '#6b7280' }}>
                                        <div style={{ display: 'inline-block', width: 24, height: 24, border: '3px solid #e5e7eb', borderTopColor: '#6366f1', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
                                        <p style={{ margin: '8px 0 0 0', fontSize: 13 }}>Loading assigned role users...</p>
                                    </td>
                                </tr>
                            ) : filteredUsers.length === 0 ? (
                                <tr>
                                    <td colSpan={6} style={{ padding: '36px 18px', textAlign: 'center', color: '#6b7280' }}>
                                        <p style={{ margin: 0, fontSize: 14, fontWeight: 500 }}>
                                            {search ? `No role users matching "${search}"` : 'No users assigned to this role and store.'}
                                        </p>
                                    </td>
                                </tr>
                            ) : (
                                filteredUsers.map((u) => (
                                    <tr key={u.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                                        <td style={{ padding: '14px 18px', color: '#9ca3af', fontWeight: 600 }}>#{u.id}</td>
                                        <td style={{ padding: '14px 18px' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                                <div style={{
                                                    width: 32, height: 32, borderRadius: '50%', background: '#6366f1',
                                                    color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 12
                                                }}>
                                                    {(u.full_name || 'U').charAt(0).toUpperCase()}
                                                </div>
                                                <strong style={{ color: '#111827' }}>{u.full_name || 'N/A'}</strong>
                                            </div>
                                        </td>
                                        <td style={{ padding: '14px 18px', color: '#6b7280' }}>{u.email || 'N/A'}</td>
                                        <td style={{ padding: '14px 18px', color: '#6b7280' }}>{u.phone ? u.phone : 'N/A'}</td>
                                        <td style={{ padding: '14px 18px', color: '#4b5563', fontWeight: 500 }}>
                                            {u.store_name || (u.store_id ? `Store #${u.store_id}` : 'N/A')}
                                        </td>
                                        <td style={{ padding: '14px 18px' }}>
                                            <span style={{
                                                padding: '3px 10px', borderRadius: 12, fontSize: 11.5, fontWeight: 700,
                                                background: u.is_active ? '#ecfdf5' : '#fef2f2',
                                                color: u.is_active ? '#059669' : '#dc2626'
                                            }}>
                                                {u.is_active ? 'Active' : 'Inactive'}
                                            </span>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination Controls */}
                <div style={{
                    padding: '12px 20px', borderTop: '1px solid #e5e7eb', background: '#f9fafb',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, color: '#6b7280'
                }}>
                    <div>
                        Showing <strong>{filteredUsers.length > 0 ? (page - 1) * pageSize + 1 : 0}</strong> to{' '}
                        <strong>{Math.min(page * pageSize, totalUsers)}</strong> of <strong>{totalUsers}</strong> users
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <button
                            onClick={() => setPage(p => Math.max(1, p - 1))}
                            disabled={page <= 1 || loading}
                            style={{
                                display: 'flex', alignItems: 'center', gap: 4, padding: '6px 12px',
                                border: '1px solid #d1d5db', borderRadius: 6, background: page <= 1 ? '#f3f4f6' : '#fff',
                                color: page <= 1 ? '#9ca3af' : '#374151', cursor: page <= 1 ? 'not-allowed' : 'pointer', fontSize: 12
                            }}
                        >
                            <BsChevronLeft size={12} /> Previous
                        </button>
                        <span style={{ padding: '0 6px', fontWeight: 600 }}>
                            Page {page} of {totalPages}
                        </span>
                        <button
                            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                            disabled={page >= totalPages || loading}
                            style={{
                                display: 'flex', alignItems: 'center', gap: 4, padding: '6px 12px',
                                border: '1px solid #d1d5db', borderRadius: 6, background: page >= totalPages ? '#f3f4f6' : '#fff',
                                color: page >= totalPages ? '#9ca3af' : '#374151', cursor: page >= totalPages ? 'not-allowed' : 'pointer', fontSize: 12
                            }}
                        >
                            Next <BsChevronRight size={12} />
                        </button>
                    </div>
                </div>
            </div>

            {/* Reassign Role Users Modal */}
            {isReassignModalOpen && (
                <div style={{
                    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                    background: 'rgba(17, 24, 39, 0.55)', backdropFilter: 'blur(3px)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999,
                    padding: 16
                }}>
                    <div style={{
                        background: '#fff', borderRadius: 14, width: '100%', maxWidth: 520,
                        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
                        overflow: 'hidden', border: '1px solid #e5e7eb'
                    }}>
                        {/* Modal Header */}
                        <div style={{
                            padding: '18px 24px', borderBottom: '1px solid #e5e7eb',
                            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                            background: '#f9fafb'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{
                                    width: 36, height: 36, borderRadius: 10, background: '#eef2ff',
                                    color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16
                                }}>
                                    <BsArrowLeftRight />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#111827' }}>
                                        Reassign Role Users
                                    </h3>
                                    <p style={{ margin: '2px 0 0 0', fontSize: 12, color: '#6b7280' }}>
                                        Bulk transfer all users from source role to target role
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={handleCloseReassignModal}
                                disabled={reassignSubmitting}
                                style={{
                                    background: 'transparent', border: 'none', color: '#9ca3af',
                                    fontSize: 18, cursor: reassignSubmitting ? 'not-allowed' : 'pointer', padding: 4
                                }}
                            >
                                ✕
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
                            {/* Error Alert */}
                            {reassignError && (
                                <div style={{
                                    background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8,
                                    padding: '10px 14px', display: 'flex', alignItems: 'flex-start', gap: 10,
                                    color: '#991b1b', fontSize: 13
                                }}>
                                    <BsExclamationTriangle style={{ marginTop: 2, flexShrink: 0 }} />
                                    <div style={{ flex: 1, wordBreak: 'break-word' }}>{reassignError}</div>
                                </div>
                            )}

                            {/* Source Role Selection */}
                            <div>
                                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                                    Source Role (Move users from)
                                </label>
                                <select
                                    value={reassignSourceId}
                                    onChange={(e) => {
                                        setReassignSourceId(Number(e.target.value));
                                        setReassignError(null);
                                    }}
                                    disabled={reassignSubmitting}
                                    style={{
                                        width: '100%', padding: '9px 12px', border: '1px solid #d1d5db',
                                        borderRadius: 8, fontSize: 13.5, background: '#f9fafb', color: '#111827', fontWeight: 500
                                    }}
                                >
                                    {roles.map(r => (
                                        <option key={r.id} value={r.id}>
                                            {r.role} (Role ID: {r.id})
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {/* Target Role Selection */}
                            <div>
                                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                                    Target Role (Move users to) <span style={{ color: '#dc2626' }}>*</span>
                                </label>
                                <select
                                    value={reassignTargetId}
                                    onChange={(e) => {
                                        setReassignTargetId(e.target.value !== '' ? Number(e.target.value) : '');
                                        setReassignError(null);
                                    }}
                                    disabled={reassignSubmitting}
                                    style={{
                                        width: '100%', padding: '9px 12px',
                                        border: (reassignTargetId !== '' && Number(reassignTargetId) === Number(reassignSourceId)) ? '1px solid #ef4444' : '1px solid #d1d5db',
                                        borderRadius: 8, fontSize: 13.5, background: '#fff', color: '#111827', fontWeight: 500
                                    }}
                                >
                                    <option value="">-- Select Target Role --</option>
                                    {roles.map(r => (
                                        <option key={r.id} value={r.id}>
                                            {r.role} (Role ID: {r.id})
                                        </option>
                                    ))}
                                </select>

                                {/* Validation Message: Source and target roles cannot be the same */}
                                {reassignTargetId !== '' && Number(reassignTargetId) === Number(reassignSourceId) && (
                                    <div style={{ color: '#dc2626', fontSize: 12, fontWeight: 600, marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                                        <BsExclamationTriangle size={12} />
                                        Source and target roles cannot be the same.
                                    </div>
                                )}
                            </div>

                            {/* Caution & Confirmation Notice */}
                            <div style={{
                                background: '#fffbeb', border: '1px solid #fef3c7', borderRadius: 8,
                                padding: '12px 14px', color: '#92400e', fontSize: 12.5, lineHeight: 1.45
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, marginBottom: 4 }}>
                                    <BsExclamationTriangle />
                                    <span>Confirmation Required</span>
                                </div>
                                <div>
                                    All active users currently assigned to <strong>{sourceRoleObj?.role || `Role #${reassignSourceId}`}</strong> will be atomically transferred to <strong>{targetRoleObj?.role || 'the target role'}</strong>. This operation cannot be automatically reversed.
                                </div>
                            </div>

                            {/* Explicit User Confirmation Checkbox */}
                            <label style={{
                                display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 12.5,
                                color: '#374151', cursor: reassignSubmitting ? 'not-allowed' : 'pointer', userSelect: 'none'
                            }}>
                                <input
                                    type="checkbox"
                                    checked={confirmAcknowledged}
                                    onChange={(e) => setConfirmAcknowledged(e.target.checked)}
                                    disabled={reassignSubmitting}
                                    style={{ marginTop: 2, cursor: 'pointer' }}
                                />
                                <span>
                                    I confirm that I want to reassign all users from <strong>{sourceRoleObj?.role || `Role #${reassignSourceId}`}</strong> to <strong>{targetRoleObj?.role || 'the selected target role'}</strong>.
                                </span>
                            </label>
                        </div>

                        {/* Modal Footer */}
                        <div style={{
                            padding: '14px 24px', background: '#f9fafb', borderTop: '1px solid #e5e7eb',
                            display: 'flex', justifyContent: 'flex-end', gap: 10
                        }}>
                            <button
                                onClick={handleCloseReassignModal}
                                disabled={reassignSubmitting}
                                style={{
                                    padding: '8px 16px', background: '#fff', border: '1px solid #d1d5db',
                                    borderRadius: 8, fontSize: 13, fontWeight: 600, color: '#374151',
                                    cursor: reassignSubmitting ? 'not-allowed' : 'pointer'
                                }}
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleConfirmReassign}
                                disabled={!reassignTargetId || Number(reassignTargetId) === Number(reassignSourceId) || !confirmAcknowledged || reassignSubmitting}
                                style={{
                                    display: 'flex', alignItems: 'center', gap: 6, padding: '8px 18px',
                                    background: (!reassignTargetId || Number(reassignTargetId) === Number(reassignSourceId) || !confirmAcknowledged || reassignSubmitting) ? '#9ca3af' : '#4f46e5',
                                    color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600,
                                    cursor: (!reassignTargetId || Number(reassignTargetId) === Number(reassignSourceId) || !confirmAcknowledged || reassignSubmitting) ? 'not-allowed' : 'pointer',
                                    transition: 'background 0.15s ease'
                                }}
                            >
                                {reassignSubmitting && (
                                    <div style={{
                                        width: 14, height: 14, border: '2px solid #fff', borderTopColor: 'transparent',
                                        borderRadius: '50%', animation: 'spin 1s linear infinite'
                                    }} />
                                )}
                                {reassignSubmitting ? 'Reassigning Users...' : 'Confirm & Reassign Users'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Reset Role to Default Modal */}
            {isResetModalOpen && (
                <div style={{
                    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                    background: 'rgba(17, 24, 39, 0.55)', backdropFilter: 'blur(3px)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999,
                    padding: 16
                }}>
                    <div style={{
                        background: '#fff', borderRadius: 14, width: '100%', maxWidth: 500,
                        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
                        overflow: 'hidden', border: '1px solid #e5e7eb'
                    }}>
                        {/* Modal Header */}
                        <div style={{
                            padding: '18px 24px', borderBottom: '1px solid #e5e7eb',
                            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                            background: '#fef2f2'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{
                                    width: 36, height: 36, borderRadius: 10, background: '#fee2e2',
                                    color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16
                                }}>
                                    <BsArrowRepeat />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#991b1b' }}>
                                        Reset Role to Defaults
                                    </h3>
                                    <p style={{ margin: '2px 0 0 0', fontSize: 12, color: '#7f1d1d' }}>
                                        Restore official factory default permissions for this role
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={handleCloseResetModal}
                                disabled={resetSubmitting}
                                style={{
                                    background: 'transparent', border: 'none', color: '#9ca3af',
                                    fontSize: 18, cursor: resetSubmitting ? 'not-allowed' : 'pointer', padding: 4
                                }}
                            >
                                ✕
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
                            {/* Error Alert */}
                            {resetError && (
                                <div style={{
                                    background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8,
                                    padding: '10px 14px', display: 'flex', alignItems: 'flex-start', gap: 10,
                                    color: '#991b1b', fontSize: 13
                                }}>
                                    <BsExclamationTriangle style={{ marginTop: 2, flexShrink: 0 }} />
                                    <div style={{ flex: 1, wordBreak: 'break-word' }}>{resetError}</div>
                                </div>
                            )}

                            {/* Role to Reset Selection */}
                            <div>
                                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                                    Role to Reset
                                </label>
                                <select
                                    value={resetRoleId}
                                    onChange={(e) => {
                                        setResetRoleId(Number(e.target.value));
                                        setResetError(null);
                                    }}
                                    disabled={resetSubmitting}
                                    style={{
                                        width: '100%', padding: '9px 12px', border: '1px solid #d1d5db',
                                        borderRadius: 8, fontSize: 13.5, background: '#f9fafb', color: '#111827', fontWeight: 600
                                    }}
                                >
                                    {roles.map(r => (
                                        <option key={r.id} value={r.id}>
                                            {r.role} (Role ID: {r.id})
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {/* Caution & Explanation Notice */}
                            <div style={{
                                background: '#fffbeb', border: '1px solid #fef3c7', borderRadius: 8,
                                padding: '12px 14px', color: '#92400e', fontSize: 12.5, lineHeight: 1.45
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, marginBottom: 4 }}>
                                    <BsExclamationTriangle />
                                    <span>Warning: Permissions Overwrite</span>
                                </div>
                                <div>
                                    Resetting will overwrite all existing custom permissions for <strong>{resetRoleObj?.role || `Role #${resetRoleId}`}</strong> and replace them with the official system default permissions. User assignments will be kept intact.
                                </div>
                            </div>

                            {/* Explicit User Confirmation Checkbox */}
                            <label style={{
                                display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 12.5,
                                color: '#374151', cursor: resetSubmitting ? 'not-allowed' : 'pointer', userSelect: 'none'
                            }}>
                                <input
                                    type="checkbox"
                                    checked={resetAcknowledged}
                                    onChange={(e) => setResetAcknowledged(e.target.checked)}
                                    disabled={resetSubmitting}
                                    style={{ marginTop: 2, cursor: 'pointer' }}
                                />
                                <span>
                                    I understand and confirm that I want to reset <strong>{resetRoleObj?.role || `Role #${resetRoleId}`}</strong> to factory default permissions.
                                </span>
                            </label>
                        </div>

                        {/* Modal Footer */}
                        <div style={{
                            padding: '14px 24px', background: '#f9fafb', borderTop: '1px solid #e5e7eb',
                            display: 'flex', justifyContent: 'flex-end', gap: 10
                        }}>
                            <button
                                onClick={handleCloseResetModal}
                                disabled={resetSubmitting}
                                style={{
                                    padding: '8px 16px', background: '#fff', border: '1px solid #d1d5db',
                                    borderRadius: 8, fontSize: 13, fontWeight: 600, color: '#374151',
                                    cursor: resetSubmitting ? 'not-allowed' : 'pointer'
                                }}
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleConfirmReset}
                                disabled={!resetAcknowledged || resetSubmitting}
                                style={{
                                    display: 'flex', alignItems: 'center', gap: 6, padding: '8px 18px',
                                    background: (!resetAcknowledged || resetSubmitting) ? '#9ca3af' : '#dc2626',
                                    color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600,
                                    cursor: (!resetAcknowledged || resetSubmitting) ? 'not-allowed' : 'pointer',
                                    transition: 'background 0.15s ease'
                                }}
                            >
                                {resetSubmitting && (
                                    <div style={{
                                        width: 14, height: 14, border: '2px solid #fff', borderTopColor: 'transparent',
                                        borderRadius: '50%', animation: 'spin 1s linear infinite'
                                    }} />
                                )}
                                {resetSubmitting ? 'Resetting to Defaults...' : 'Confirm & Reset to Default'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Create New Role Modal */}
            {isCreateRoleOpen && (
                <div style={{
                    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                    background: 'rgba(17, 24, 39, 0.55)', backdropFilter: 'blur(3px)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999,
                    padding: 16
                }}>
                    <div style={{
                        background: '#fff', borderRadius: 14, width: '100%', maxWidth: 460,
                        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)', overflow: 'hidden', border: '1px solid #e5e7eb'
                    }}>
                        <div style={{ padding: '16px 22px', borderBottom: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f9fafb' }}>
                            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#111827' }}>Create New Role</h3>
                            <button type="button" onClick={() => !createRoleBusy && setIsCreateRoleOpen(false)} style={{ background: 'transparent', border: 'none', fontSize: 18, color: '#9ca3af', cursor: 'pointer' }}>✕</button>
                        </div>
                        <form onSubmit={handleCreateRoleSubmit} style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: 14 }}>
                            {createRoleErr && (
                                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '8px 12px', color: '#991b1b', fontSize: 12.5 }}>
                                    {createRoleErr}
                                </div>
                            )}
                            <div>
                                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 5 }}>Role Name *</label>
                                <input
                                    type="text"
                                    required
                                    value={newRoleName}
                                    onChange={(e) => setNewRoleName(e.target.value)}
                                    placeholder="e.g. assistant_manager"
                                    style={{ width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13 }}
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#374151', marginBottom: 5 }}>Description</label>
                                <input
                                    type="text"
                                    value={newRoleDesc}
                                    onChange={(e) => setNewRoleDesc(e.target.value)}
                                    placeholder="Role responsibilities…"
                                    style={{ width: '100%', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13 }}
                                />
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 6 }}>
                                <button type="button" onClick={() => setIsCreateRoleOpen(false)} disabled={createRoleBusy} style={{ padding: '8px 16px', background: '#fff', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
                                <button type="submit" disabled={createRoleBusy} style={{ padding: '8px 18px', background: '#4f46e5', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                                    {createRoleBusy ? 'Creating…' : 'Create Role'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </ModuleContainer>
    );
};

/* ─────────────────────────────────────────────────────────────
   11. WHATSAPP: Campaigns
───────────────────────────────────────────────────────────── */
export const WhatsAppCampaignsPage = () => {
    return (
        <ModuleContainer
            title="WhatsApp Marketing Campaigns"
            subtitle="Automated marketing broadcast templates, festival discount announcements and bill receipts via WhatsApp Cloud API"
            icon={<BsMegaphone />}
            actionBtn={
                <button style={{
                    background: '#10b981', color: '#fff', border: 'none', padding: '10px 18px',
                    borderRadius: 8, fontWeight: 600, fontSize: 13.5, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6
                }}>
                    <BsSend size={16} /> Broadcast New Campaign
                </button>
            }
        >
            <div style={{ display: 'flex', gap: 16, marginBottom: 24, flexWrap: 'wrap' }}>
                <StatCard label="Messages Sent (This Month)" value="12,450" sub="98.2% Delivered" color="#10b981" />
                <StatCard label="Customer Read Rate" value="84.6%" sub="Industry Avg: 72%" color="#6366f1" />
                <StatCard label="Attributed Sales" value="₹1,84,000" sub="Direct link conversions" color="#0ea5e9" />
                <StatCard label="API Credit Balance" value="8,550 Credits" sub="Tier: Unlimited Tier" color="#f59e0b" />
            </div>

            <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #e5e7eb', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                    <thead style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', color: '#4b5563', fontWeight: 600 }}>
                        <tr>
                            <th style={{ padding: '12px 18px' }}>Campaign Name</th>
                            <th style={{ padding: '12px 18px' }}>Audience Segment</th>
                            <th style={{ padding: '12px 18px' }}>Recipients</th>
                            <th style={{ padding: '12px 18px' }}>Sent Date</th>
                            <th style={{ padding: '12px 18px' }}>Open Rate</th>
                            <th style={{ padding: '12px 18px' }}>Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        {[
                            { name: 'Diwali Mega Festive Sale 20% Off', seg: 'Repeat Customers (Gold/Platinum)', count: '1,840', date: '01 Oct 2026', read: '89.4%', status: 'Completed' },
                            { name: 'Abandoned POS Cart Follow-up', seg: 'Walk-ins (Enquiry only)', count: '320', date: 'Yesterday', read: '82.1%', status: 'Active' },
                            { name: 'Loyalty Points Expiry Reminder', seg: 'Expiring in < 15 days', count: '640', date: '28 Sep 2026', read: '91.2%', status: 'Completed' },
                        ].map((c, i) => (
                            <tr key={i} style={{ borderBottom: '1px solid #f3f4f6' }}>
                                <td style={{ padding: '14px 18px', fontWeight: 700, color: '#111827' }}>{c.name}</td>
                                <td style={{ padding: '14px 18px', color: '#6366f1', fontWeight: 500 }}>{c.seg}</td>
                                <td style={{ padding: '14px 18px' }}>{c.count} contacts</td>
                                <td style={{ padding: '14px 18px', color: '#6b7280' }}>{c.date}</td>
                                <td style={{ padding: '14px 18px', fontWeight: 700, color: '#10b981' }}>{c.read}</td>
                                <td style={{ padding: '14px 18px' }}>
                                    <span style={{ padding: '3px 8px', borderRadius: 10, background: '#ecfdf5', color: '#059669', fontWeight: 700, fontSize: 11 }}>
                                        {c.status}
                                    </span>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </ModuleContainer>
    );
};

/* ─────────────────────────────────────────────────────────────
   12. WHATSAPP: Support Chat
───────────────────────────────────────────────────────────── */
export const WhatsAppChatPage = () => {
    return (
        <ModuleContainer
            title="WhatsApp Live Support & Chat Console"
            subtitle="Chat directly with store customers, resolve order queries and share digital invoices instantly"
            icon={<BsChatDots />}
        >
            <div style={{
                background: '#fff', borderRadius: 12, border: '1px solid #e5e7eb',
                height: 540, display: 'grid', gridTemplateColumns: '320px 1fr', overflow: 'hidden'
            }}>
                {/* Chat conversation list */}
                <div style={{ borderRight: '1px solid #e5e7eb', display: 'flex', flexDirection: 'column' }}>
                    <div style={{ padding: '14px 16px', borderBottom: '1px solid #e5e7eb' }}>
                        <input
                            type="text"
                            placeholder="Search chats by name or phone..."
                            style={{ width: '100%', padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 12.5 }}
                        />
                    </div>
                    <div style={{ flex: 1, overflowY: 'auto' }}>
                        {[
                            { name: 'Kavita Joshi', phone: '+91 98210 99412', last: 'Can you please resend my invoice for yesterday?', time: '11:40 AM', unread: 1, active: true },
                            { name: 'Sameer Sheikh', phone: '+91 99102 33410', last: 'Is the Polo t-shirt in size XL available?', time: '10:15 AM', unread: 0 },
                            { name: 'Ananya Roy', phone: '+91 98114 55901', last: 'Thank you for the quick replacement!', time: 'Yesterday', unread: 0 },
                        ].map((chat, i) => (
                            <div key={i} style={{
                                padding: '12px 16px', borderBottom: '1px solid #f3f4f6', cursor: 'pointer',
                                background: chat.active ? '#eff6ff' : 'transparent'
                            }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span style={{ fontWeight: 700, fontSize: 13, color: '#111827' }}>{chat.name}</span>
                                    <span style={{ fontSize: 11, color: '#9ca3af' }}>{chat.time}</span>
                                </div>
                                <p style={{ fontSize: 12, color: '#6b7280', margin: '4px 0 0 0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                    {chat.last}
                                </p>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Chat window */}
                <div style={{ display: 'flex', flexDirection: 'column', background: '#f8fafc' }}>
                    <div style={{ padding: '14px 20px', background: '#fff', borderBottom: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                            <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>Kavita Joshi</h4>
                            <span style={{ fontSize: 11, color: '#10b981', fontWeight: 600 }}>● Online on WhatsApp</span>
                        </div>
                        <button style={{ background: '#eef2ff', color: '#6366f1', border: 'none', padding: '6px 12px', borderRadius: 6, fontSize: 12, fontWeight: 600 }}>
                            Send Digital Invoice PDF
                        </button>
                    </div>

                    <div style={{ flex: 1, padding: 20, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div style={{ alignSelf: 'flex-start', background: '#fff', padding: '10px 14px', borderRadius: '12px 12px 12px 2px', maxWidth: '70%', fontSize: 13, boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
                            Hello! I visited your Connaught Place store yesterday and purchased 2 items. Can you please resend my invoice copy?
                        </div>
                        <div style={{ alignSelf: 'flex-end', background: '#6366f1', color: '#fff', padding: '10px 14px', borderRadius: '12px 12px 2px 12px', maxWidth: '70%', fontSize: 13 }}>
                            Hi Kavita! Sure, here is your GST Invoice #INV-2026-089 for ₹2,450.00. Thank you for shopping with us!
                        </div>
                    </div>

                    <div style={{ padding: '12px 16px', background: '#fff', borderTop: '1px solid #e5e7eb', display: 'flex', gap: 10 }}>
                        <input
                            type="text"
                            placeholder="Type a message or select quick reply..."
                            style={{ flex: 1, padding: '10px 14px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13 }}
                        />
                        <button style={{ background: '#10b981', color: '#fff', border: 'none', padding: '0 18px', borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>
                            Send
                        </button>
                    </div>
                </div>
            </div>
        </ModuleContainer>
    );
};

/* ─────────────────────────────────────────────────────────────
   13. ANALYTICS: AI Insights
───────────────────────────────────────────────────────────── */
export const AIInsightsPage = () => {
    return (
        <ModuleContainer
            title="AI Retail Intelligence & Demand Forecasting"
            subtitle="Machine learning predictions for stockouts, deadstock alerts, peak traffic hours and intelligent bundling"
            icon={<BsStars />}
        >
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20, marginBottom: 24 }}>
                <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #e5e7eb', borderLeft: '4px solid #ef4444', padding: 20 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                        <BsExclamationTriangle color="#ef4444" size={16} />
                        <h4 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#111827' }}>Predicted Stockout in 5 Days</h4>
                    </div>
                    <p style={{ fontSize: 13, color: '#4b5563', margin: '0 0 12px 0' }}>
                        <strong>Denim Jacket Slim Fit (Size M)</strong> is selling 3.4x faster than usual. Current inventory (18 units) will exhaust by Friday.
                    </p>
                    <button style={{ background: '#fef2f2', color: '#dc2626', border: 'none', padding: '6px 12px', borderRadius: 6, fontSize: 12, fontWeight: 700 }}>
                        Auto-generate PO to Supplier
                    </button>
                </div>

                <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #e5e7eb', borderLeft: '4px solid #10b981', padding: 20 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                        <BsStars color="#10b981" size={16} />
                        <h4 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#111827' }}>Smart Product Bundle Opportunity</h4>
                    </div>
                    <p style={{ fontSize: 13, color: '#4b5563', margin: '0 0 12px 0' }}>
                        42% of shoppers who buy <strong>Formal Shirt White</strong> also buy <strong>Leather Belt Classic</strong>. Bundle discount of 8% could increase basket size by ₹850.
                    </p>
                    <button style={{ background: '#ecfdf5', color: '#059669', border: 'none', padding: '6px 12px', borderRadius: 6, fontSize: 12, fontWeight: 700 }}>
                        Create POS Combo Rule
                    </button>
                </div>

                <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #e5e7eb', borderLeft: '4px solid #6366f1', padding: 20 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                        <BsClockHistory color="#6366f1" size={16} />
                        <h4 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#111827' }}>Upcoming Peak Store Hours</h4>
                    </div>
                    <p style={{ fontSize: 13, color: '#4b5563', margin: '0 0 12px 0' }}>
                        Foot traffic forecast indicates peak surge today between <strong>5:30 PM – 8:30 PM</strong>. Recommend opening Counter 3 for POS billing.
                    </p>
                    <button style={{ background: '#eef2ff', color: '#4f46e5', border: 'none', padding: '6px 12px', borderRadius: 6, fontSize: 12, fontWeight: 700 }}>
                        Assign Staff Roster
                    </button>
                </div>
            </div>
        </ModuleContainer>
    );
};

/* ─────────────────────────────────────────────────────────────
   14. SETTINGS: Integrations
───────────────────────────────────────────────────────────── */
export const IntegrationsPage = () => {
    return (
        <ModuleContainer
            title="Integrations & API Ecosystem"
            subtitle="Connect payment gateways, SMS & WhatsApp APIs, logistics partners and accounting software"
            icon={<BsPlug />}
        >
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 20 }}>
                {[
                    { name: 'Razorpay Payment Gateway', cat: 'Payments & UPI QR', desc: 'Accept online payments, dynamic QR at checkout and split payments.', status: 'Connected', active: true },
                    { name: 'Pine Labs EDC Machine', cat: 'POS Card Swiping', desc: 'Automated credit/debit card swipe sync with POS counter billing.', status: 'Connected', active: true },
                    { name: 'WhatsApp Cloud API (Meta)', cat: 'Messaging & Notifications', desc: 'Direct WhatsApp broadcast for GST invoice PDFs and delivery updates.', status: 'Connected', active: true },
                    { name: 'Shiprocket Logistics', cat: 'E-Commerce Shipping', desc: 'Automated AWB generation, courier pickup, and order tracking.', status: 'Configured', active: true },
                    { name: 'Tally Prime / Zoho Books', cat: 'Accounting Sync', desc: 'Daily automated sales, purchases, and GST tax ledger synchronization.', status: 'Connect', active: false },
                ].map((item, i) => (
                    <div key={i} style={{ background: '#fff', borderRadius: 12, border: '1px solid #e5e7eb', padding: 22 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                            <div>
                                <span style={{ fontSize: 11, fontWeight: 700, color: '#6366f1', background: '#eef2ff', padding: '2px 8px', borderRadius: 4 }}>{item.cat}</span>
                                <h4 style={{ fontSize: 15, fontWeight: 700, color: '#111827', margin: '8px 0 4px 0' }}>{item.name}</h4>
                            </div>
                            <span style={{
                                fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 10,
                                background: item.active ? '#ecfdf5' : '#f3f4f6',
                                color: item.active ? '#059669' : '#6b7280'
                            }}>
                                {item.status}
                            </span>
                        </div>
                        <p style={{ fontSize: 12.5, color: '#6b7280', margin: '10px 0 16px 0', lineHeight: 1.4 }}>{item.desc}</p>
                        <button style={{
                            width: '100%', background: item.active ? '#f9fafb' : '#6366f1',
                            color: item.active ? '#374151' : '#fff',
                            border: item.active ? '1px solid #d1d5db' : 'none',
                            padding: '8px', borderRadius: 8, fontSize: 12.5, fontWeight: 600, cursor: 'pointer'
                        }}>
                            {item.active ? 'Configure Settings' : 'Connect Now'}
                        </button>
                    </div>
                ))}
            </div>
        </ModuleContainer>
    );
};

/* ─────────────────────────────────────────────────────────────
   15. SETTINGS: Devices
───────────────────────────────────────────────────────────── */
export const DevicesPage = () => {
    return (
        <ModuleContainer
            title="POS Hardware & Peripheral Devices"
            subtitle="Configure thermal receipt printers, USB/Bluetooth barcode scanners, cash drawers and weighing scales"
            icon={<BsDisplay />}
            actionBtn={
                <button style={{
                    background: '#6366f1', color: '#fff', border: 'none', padding: '10px 18px',
                    borderRadius: 8, fontWeight: 600, fontSize: 13.5, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6
                }}>
                    <BsPlus size={18} /> Add Peripheral Device
                </button>
            }
        >
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20 }}>
                {[
                    { name: 'Epson TM-T82X Thermal Receipt Printer', type: 'Receipt Printer', port: 'USB & LAN Port (192.168.1.105)', status: 'Online & Ready', defaultDevice: true },
                    { name: 'Honeywell Voyager 1400g 2D Scanner', type: 'Barcode & QR Scanner', port: 'USB HID Keyboard Emulation', status: 'Active', defaultDevice: true },
                    { name: 'Posiflex Electronic Cash Drawer (24V)', type: 'Cash Drawer', port: 'RJ11 via Printer Kickout', status: 'Configured', defaultDevice: true },
                    { name: 'Citizen Customer Facing Display (VFD)', type: 'Pole Display', port: 'COM3 (9600 Baud)', status: 'Connected', defaultDevice: false },
                ].map((d, i) => (
                    <div key={i} style={{ background: '#fff', borderRadius: 12, border: '1px solid #e5e7eb', padding: 22 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                            <span style={{ fontSize: 11, fontWeight: 700, color: '#6366f1', background: '#eef2ff', padding: '2px 8px', borderRadius: 4 }}>{d.type}</span>
                            <span style={{ fontSize: 11, fontWeight: 700, color: '#059669', background: '#ecfdf5', padding: '3px 8px', borderRadius: 10 }}>{d.status}</span>
                        </div>
                        <h4 style={{ fontSize: 15, fontWeight: 700, color: '#111827', margin: '4px 0' }}>{d.name}</h4>
                        <p style={{ fontSize: 12, color: '#6b7280', margin: '0 0 14px 0' }}>{d.port}</p>
                        <div style={{ display: 'flex', gap: 8 }}>
                            <button style={{ flex: 1, background: '#f3f4f6', border: 'none', padding: '7px', borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                                Test Print / Ping
                            </button>
                            <button style={{ background: 'transparent', border: '1px solid #d1d5db', padding: '7px 12px', borderRadius: 6, fontSize: 12, cursor: 'pointer' }}>
                                Configure
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        </ModuleContainer>
    );
};
