import React, { useState, useRef, useEffect } from "react";
import "./InventoryFilters.css";
import { SearchInput } from "./Common";
import {
  FiRotateCcw,
  FiFilter,
  FiDownload,
  FiSearch,
  FiX,
} from "react-icons/fi";

const InventoryFilters = ({
  search,
  setSearch,

  inventory,
  categories,
  warehouses,
  stores,

  filterWarehouse,
  setFilterWarehouse,

  filterCat,
  setFilterCat,

  filterStatus,
  setFilterStatus,

  onSearch,
  onExport,
}) => {
  /* =====================================================
     WAREHOUSE OPTIONS

     - Only active warehouses are shown.
     - UI displays warehouse name.
     - Warehouse ID is used internally for filtering.
  ===================================================== */

  const warehouseOptions =
    Array.isArray(warehouses) && warehouses.length > 0
      ? warehouses.filter((wh) => wh?.is_active !== false)
      : (stores || []).filter(
          (store) =>
            store?.is_active !== false &&
            store?.is_warehouse === true
        );

  /* =====================================================
     CLEAR / RESET FILTERS
  ===================================================== */

  const handleReset = () => {
    if (typeof setSearch === "function") {
      setSearch("");
    }
    setFilterWarehouse("All Warehouses");
    setFilterCat("All Categories");
    setFilterStatus("All");
  };

  /* =====================================================
     FILTER / APPLY SEARCH CRITERIA
  ===================================================== */

  const handleSearch = () => {
    if (typeof onSearch === "function") {
      onSearch();
    }
  };

  /* =====================================================
     EXPORT INVENTORY DATA
  ===================================================== */

  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const getExportRows = () => {
    const exportData = Array.isArray(inventory) ? inventory : [];
    const headers = [
      "Product Name",
      "SKU",
      "Category",
      "Store",
      "Warehouse",
      "Stock Status",
      "Available Quantity",
      "Unit",
      "Created Date",
    ];
    const rows = exportData.map((item) => [
      item?.name || item?.product_name || "",
      item?.sku || "",
      item?.category_name || item?.category || "",
      item?.store_name || "",
      item?.warehouse_name || "",
      item?.stock_status || item?.status || "",
      item?.available_quantity ?? item?.quantity ?? 0,
      item?.unit || "Pcs",
      String(item?.created_at || item?.created_date || item?.createdDate || "").slice(0, 10),
    ]);
    return { exportData, headers, rows };
  };

  const handleExportFormat = (format) => {
    setExportMenuOpen(false);
    if (format === "csv") {
      if (typeof onExport === "function") {
        onExport();
        return;
      }
      const { exportData, headers, rows } = getExportRows();
      if (exportData.length === 0) return;
      const csvRows = rows.map((r) =>
        r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
      );
      const csvContent = [headers.join(","), ...csvRows].join("\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `inventory_export_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      return;
    }

    const { exportData, headers, rows } = getExportRows();
    if (exportData.length === 0) return;

    if (format === "excel") {
      const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const tableHtml = `<table><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows
        .map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`)
        .join("")}</tbody></table>`;
      const blob = new Blob([`\ufeff${tableHtml}`], { type: "application/vnd.ms-excel;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `inventory_export_${new Date().toISOString().slice(0, 10)}.xls`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      return;
    }

    if (format === "pdf") {
      const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const printWin = window.open("", "_blank", "width=1000,height=700");
      if (!printWin) return;
      printWin.document.write(`<!doctype html><html><head><title>Inventory Stock Export</title><style>body{font-family:Arial,sans-serif;padding:20px;}h2{margin:0 0 12px;}table{width:100%;border-collapse:collapse;font-size:12px;}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;}th{background:#f1f5f9;}</style></head><body><h2>Inventory Stock Overview</h2><table><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows
        .map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`)
        .join("")}</tbody></table></body></html>`);
      printWin.document.close();
      printWin.focus();
      printWin.print();
    }
  };

  return (
    <div className="inventory-filters">
      {/* =================================================
          SEARCH & FILTERS GRID
      ================================================= */}
      <div className="filters-row filters-row-middle" style={{ display: 'flex', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
        {/* =====================
            Search Product / SKU
        ===================== */}
        <div className="filter-group search-product-group">
          <label htmlFor="inventory-search">
            Search Product / SKU
          </label>
          <div className="inv-search-input-container">
            <SearchInput
              id="inventory-search"
              className="inv-filter-search"
              value={search || ""}
              onChange={(e) => setSearch && setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  handleSearch();
                }
              }}
              placeholder="Search by product name or SKU..."
            />
            {search && (
              <button
                type="button"
                className="inv-search-clear-btn"
                onClick={() => setSearch && setSearch("")}
                title="Clear search"
                aria-label="Clear search"
              >
                <FiX size={13} />
              </button>
            )}
          </div>
        </div>

        {/* =====================
            Category
        ===================== */}

        <div className="filter-group">
          <label htmlFor="inventory-category-filter">
            Category
          </label>

          <select
            id="inventory-category-filter"
            value={filterCat}
            onChange={(e) => setFilterCat(e.target.value)}
          >
            <option value="All Categories">All Categories</option>
            {(Array.isArray(categories) ? categories : []).map((cat) => {
              const label = typeof cat === "string" ? cat : cat?.name || cat?.category_name || "";
              const val = typeof cat === "string" ? cat : cat?.name || cat?.category_name || cat?.id;
              if (!label) return null;
              return (
                <option key={cat?.id ?? label} value={val}>
                  {label}
                </option>
              );
            })}
          </select>
        </div>

        {/* =====================
            Stock Status
        ===================== */}

        <div className="filter-group">
          <label htmlFor="inventory-stock-status">
            Stock Status
          </label>

          <select
            id="inventory-stock-status"
            value={filterStatus}
            onChange={(e) =>
              setFilterStatus(e.target.value)
            }
          >
            <option value="All">
              All
            </option>

            <option value="In Stock">
              In Stock
            </option>

            <option value="Low Stock">
              Low Stock
            </option>

            <option value="Out of Stock">
              Out of Stock
            </option>
          </select>
        </div>

        {/* =====================
            Filter Actions (Filter, Clear, Export)
        ===================== */}
        <div className="filter-group filter-action-group">
          <label className="filter-action-label" aria-hidden="true">
            &nbsp;
          </label>
          <div className="filter-actions-btn-group" ref={exportMenuRef} style={{ position: "relative" }}>
            {/* Export */}
            <button
              type="button"
              className="adm-btn-secondary inv-filter-action-btn"
              onClick={() => setExportMenuOpen((prev) => !prev)}
              title="Export – Download/export inventory data"
              aria-label="Export – Download/export inventory data"
              data-action="export"
            >
              <FiDownload size={14} />
              <span>Export</span>
            </button>
            {exportMenuOpen && (
              <div
                style={{
                  position: "absolute",
                  top: "100%",
                  right: 0,
                  marginTop: 6,
                  background: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: 8,
                  boxShadow: "0 10px 25px rgba(15, 23, 42, 0.12)",
                  minWidth: 140,
                  zIndex: 50,
                  overflow: "hidden",
                }}
              >
                {[
                  { key: "excel", label: "Excel (.xls)" },
                  { key: "csv", label: "CSV (.csv)" },
                  { key: "pdf", label: "PDF (.pdf)" },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => handleExportFormat(opt.key)}
                    style={{
                      display: "block",
                      width: "100%",
                      textAlign: "left",
                      padding: "9px 14px",
                      background: "transparent",
                      border: "none",
                      fontSize: 13,
                      fontWeight: 500,
                      color: "#1e293b",
                      cursor: "pointer",
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = "#f1f5f9";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = "transparent";
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default InventoryFilters;
