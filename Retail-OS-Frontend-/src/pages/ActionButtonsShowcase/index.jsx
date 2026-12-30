import React, { useMemo, useState } from 'react';
import { BsLayers, BsCheckCircleFill, BsCopy } from 'react-icons/bs';
import { toast } from 'react-toastify';
import { PageContainer, PageHeader, SectionCard, SearchInput, FilterSelect, DataTable, StatusBadge } from '../../components/ui';
import * as ActionsLib from '@/components/ui/actions';
import {
    ActionButton,
    ActionGroup,
    ActionDropdown,
    ActionToolbar,
    ActionConfirmDialog,
    ACTION_CATEGORIES,
    ACTION_CONFIG,
    getActionIcon,
    ViewButton,
    EditButton,
    DeleteButton,
    ApproveButton,
    RejectButton,
    PrintButton,
    DownloadButton,
    RefundButton,
    AddButton,
    ExportCsvButton,
    RefreshButton,
    VoidSaleButton,
    EodCloseButton,
} from '@/components/ui/actions';

const toExportName = (actionKey) =>
    `${actionKey.charAt(0).toUpperCase()}${actionKey.slice(1)}Button`;

const DEMO_TABLE_ROWS = [
    { id: 'UI-01', name: 'Sample Row — Active Record', module: 'Invoices', status: 'Active' },
    { id: 'UI-02', name: 'Sample Row — Pending Review', module: 'Approvals', status: 'Pending' },
    { id: 'UI-03', name: 'Sample Row — Archived Entry', module: 'Inventory', status: 'Inactive' },
];

const VARIANT_OPTIONS = [
    { value: 'default', label: 'Default (Preset Semantic)' },
    { value: 'primary', label: 'Primary' },
    { value: 'secondary', label: 'Secondary' },
    { value: 'outline', label: 'Outline' },
    { value: 'ghost', label: 'Ghost' },
    { value: 'success', label: 'Success' },
    { value: 'warning', label: 'Warning' },
    { value: 'danger', label: 'Danger' },
];

const SIZE_OPTIONS = [
    { value: 'xs', label: 'Extra Small (xs)' },
    { value: 'sm', label: 'Small (sm)' },
    { value: 'md', label: 'Medium (md)' },
    { value: 'lg', label: 'Large (lg)' },
];

const ActionButtonsShowcase = () => {
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('all');
    const [variantOverride, setVariantOverride] = useState('default');
    const [size, setSize] = useState('md');
    const [iconOnlyMode, setIconOnlyMode] = useState(false);
    const [loadingMode, setLoadingMode] = useState(false);
    const [disabledMode, setDisabledMode] = useState(false);
    const [simulatedPermission, setSimulatedPermission] = useState(true);
    const [lastEventLog, setLastEventLog] = useState('Click any button below to inspect handler invocation.');
    const [standaloneDialogOpen, setStandaloneDialogOpen] = useState(false);
    const [toolbarSearch, setToolbarSearch] = useState('');

    const logAction = (actionLabel, extra = '') => {
        const msg = `${actionLabel}${extra ? ` — ${extra}` : ''}`;
        setLastEventLog(msg);
        toast.info(msg, { autoClose: 1800 });
    };

    const copyImportSnippet = (exportName) => {
        const snippet = `import { ${exportName} } from '@/components/ui/actions';`;
        if (navigator?.clipboard?.writeText) {
            navigator.clipboard.writeText(snippet).catch(() => {});
        }
        setLastEventLog(`Copied: ${snippet}`);
        toast.success(`Copied import: ${exportName}`, { autoClose: 1800 });
    };

    const groupedCategories = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return ACTION_CATEGORIES
            .filter((cat) => selectedCategory === 'all' || cat.id === selectedCategory)
            .map((cat) => {
                const items = Object.entries(ACTION_CONFIG)
                    .filter(([, cfg]) => cfg.category === cat.id)
                    .map(([key, cfg]) => ({
                        key,
                        exportName: toExportName(key),
                        Component: ActionsLib[toExportName(key)] || ActionButton,
                        ...cfg,
                    }))
                    .filter((item) => {
                        if (!q) return true;
                        return (
                            item.label.toLowerCase().includes(q) ||
                            item.exportName.toLowerCase().includes(q) ||
                            item.key.toLowerCase().includes(q) ||
                            cat.label.toLowerCase().includes(q)
                        );
                    });
                return { ...cat, items };
            })
            .filter((cat) => cat.items.length > 0);
    }, [searchQuery, selectedCategory]);

    const totalButtonCount = Object.keys(ACTION_CONFIG).length;

    return (
        <PageContainer>
            <PageHeader
                icon={<BsLayers size={20} />}
                title="Action Button Library Showcase"
                subtitle={`Centralized catalog of ${totalButtonCount} reusable Retail OS action components across ${ACTION_CATEGORIES.length} categories. UI demonstration only — connect your module APIs via onClick.`}
                actions={
                    <ActionGroup>
                        <RefreshButton
                            size="md"
                            onClick={() => {
                                setSearchQuery('');
                                setSelectedCategory('all');
                                setVariantOverride('default');
                                setSize('md');
                                setIconOnlyMode(false);
                                setLoadingMode(false);
                                setDisabledMode(false);
                                setSimulatedPermission(true);
                                logAction('Showcase Reset', 'Restored default preview controls');
                            }}
                        />
                        <ActionButton
                            variant="primary"
                            size="md"
                            iconKey="copy"
                            label="Copy Core Import"
                            onClick={() => copyImportSnippet('ViewButton, EditButton, DeleteButton, ApproveButton, RejectButton')}
                        />
                    </ActionGroup>
                }
            />

            {/* Interactive Event Log */}
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    flexWrap: 'wrap',
                    padding: '10px 14px',
                    marginBottom: 16,
                    background: '#eef2ff',
                    border: '1px solid #c7d2fe',
                    borderRadius: 10,
                    fontSize: 13,
                    color: '#312e81',
                    fontWeight: 600,
                }}
            >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <BsCheckCircleFill size={15} color="#4f46e5" />
                    <span>Last Interaction: {lastEventLog}</span>
                </span>
                <span style={{ fontSize: 12, color: '#4338ca' }}>
                    Import Path: <code>@/components/ui/actions</code>
                </span>
            </div>

            {/* Global Playground Controls */}
            <SectionCard
                title="Interactive Playground Controls"
                subtitle="Preview every preset button across variants, sizes, icon-only mode, loading, disabled, and permission states"
                style={{ marginBottom: 16 }}
            >
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
                    <SearchInput
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        onClear={() => setSearchQuery('')}
                        placeholder="Search buttons (e.g. Refund, GRN, Void, Approve)..."
                        style={{ minWidth: 260, flex: '1 1 260px' }}
                    />
                    <FilterSelect
                        label="Category"
                        value={selectedCategory}
                        onChange={(e) => setSelectedCategory(e.target.value)}
                        options={[
                            { value: 'all', label: `All Categories (${ACTION_CATEGORIES.length})` },
                            ...ACTION_CATEGORIES.map((c) => ({ value: c.id, label: c.label })),
                        ]}
                    />
                    <FilterSelect
                        label="Variant"
                        value={variantOverride}
                        onChange={(e) => setVariantOverride(e.target.value)}
                        options={VARIANT_OPTIONS}
                    />
                    <FilterSelect
                        label="Size"
                        value={size}
                        onChange={(e) => setSize(e.target.value)}
                        options={SIZE_OPTIONS}
                    />
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginTop: 14, paddingTop: 12, borderTop: '1px solid #f1f5f9' }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 13, fontWeight: 600, color: '#334155', cursor: 'pointer' }}>
                        <input type="checkbox" checked={iconOnlyMode} onChange={(e) => setIconOnlyMode(e.target.checked)} />
                        Icon-Only Mode
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 13, fontWeight: 600, color: '#334155', cursor: 'pointer' }}>
                        <input type="checkbox" checked={loadingMode} onChange={(e) => setLoadingMode(e.target.checked)} />
                        Loading State
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 13, fontWeight: 600, color: '#334155', cursor: 'pointer' }}>
                        <input type="checkbox" checked={disabledMode} onChange={(e) => setDisabledMode(e.target.checked)} />
                        Disabled State
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 13, fontWeight: 600, color: '#334155', cursor: 'pointer' }}>
                        <input type="checkbox" checked={simulatedPermission} onChange={(e) => setSimulatedPermission(e.target.checked)} />
                        Simulated Permission Granted ({simulatedPermission ? 'Allowed' : 'Restricted'})
                    </label>
                </div>
            </SectionCard>

            {/* Section 1: Variants, Sizes & Modes */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16, marginBottom: 16 }}>
                <SectionCard title="Visual Variants" subtitle="All supported semantic and design-system variants">
                    <ActionGroup gap="md" wrap>
                        <ActionButton variant="primary" iconKey="add" label="Primary" onClick={() => logAction('Variant', 'Primary')} />
                        <ActionButton variant="secondary" iconKey="edit" label="Secondary" onClick={() => logAction('Variant', 'Secondary')} />
                        <ActionButton variant="outline" iconKey="filter" label="Outline" onClick={() => logAction('Variant', 'Outline')} />
                        <ActionButton variant="ghost" iconKey="copy" label="Ghost" onClick={() => logAction('Variant', 'Ghost')} />
                        <ActionButton variant="success" iconKey="approve" label="Success" onClick={() => logAction('Variant', 'Success')} />
                        <ActionButton variant="warning" iconKey="pause" label="Warning" onClick={() => logAction('Variant', 'Warning')} />
                        <ActionButton variant="danger" iconKey="delete" label="Danger" onClick={() => logAction('Variant', 'Danger')} />
                    </ActionGroup>
                </SectionCard>

                <SectionCard title="Sizes, States & Icon-Only" subtitle="Consistent control heights across xs, sm, md, lg">
                    <ActionGroup gap="sm" wrap style={{ marginBottom: 12 }}>
                        <ActionButton size="xs" variant="primary" iconKey="add" label="Extra Small" onClick={() => logAction('Size', 'xs')} />
                        <ActionButton size="sm" variant="primary" iconKey="add" label="Small" onClick={() => logAction('Size', 'sm')} />
                        <ActionButton size="md" variant="primary" iconKey="add" label="Medium" onClick={() => logAction('Size', 'md')} />
                        <ActionButton size="lg" variant="primary" iconKey="add" label="Large" onClick={() => logAction('Size', 'lg')} />
                    </ActionGroup>
                    <ActionGroup gap="sm" wrap>
                        <ViewButton size="sm" iconOnly onClick={() => logAction('Icon Only', 'View')} />
                        <EditButton size="sm" iconOnly onClick={() => logAction('Icon Only', 'Edit')} />
                        <PrintButton size="sm" iconOnly onClick={() => logAction('Icon Only', 'Print')} />
                        <DownloadButton size="sm" iconOnly onClick={() => logAction('Icon Only', 'Download')} />
                        <DeleteButton size="sm" iconOnly onClick={() => logAction('Icon Only', 'Delete')} />
                        <ActionButton variant="primary" size="sm" loading loadingLabel="Saving..." label="Save" />
                        <ActionButton variant="secondary" size="sm" disabled iconKey="lock" label="Disabled" />
                    </ActionGroup>
                </SectionCard>
            </div>

            {/* Section 2: Confirmations, Dropdowns & Permission Visibility */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16, marginBottom: 16 }}>
                <SectionCard title="Confirmation & Permission Controls" subtitle="Built-in confirm prop, standalone ActionConfirmDialog, and RBAC visibility">
                    <ActionGroup gap="sm" wrap style={{ marginBottom: 12 }}>
                        <DeleteButton
                            size="md"
                            confirm
                            onClick={() => logAction('Confirmed Delete', 'Callback executed after confirmation')}
                        />
                        <VoidSaleButton
                            size="md"
                            confirm
                            onClick={() => logAction('Confirmed Void Sale', 'Callback executed after confirmation')}
                        />
                        <RefundButton
                            size="md"
                            confirm={{
                                title: 'Issue Customer Refund',
                                message: 'Confirm refund callback demonstration (UI demo only).',
                                confirmText: 'Issue Refund',
                                variant: 'danger',
                            }}
                            onClick={() => logAction('Confirmed Refund', 'Custom confirmation message accepted')}
                        />
                        <EodCloseButton
                            size="md"
                            confirm
                            onClick={() => logAction('Confirmed EOD Close', 'EOD callback fired')}
                        />
                        <ActionButton
                            variant="outline"
                            size="md"
                            iconKey="verify"
                            label="Standalone Confirm"
                            onClick={() => setStandaloneDialogOpen(true)}
                        />
                    </ActionGroup>
                    <ActionGroup gap="sm" wrap>
                        <ApproveButton
                            size="sm"
                            canPerform={simulatedPermission}
                            unauthorizedBehavior="hide"
                            label="Permitted (Hide if Denied)"
                            onClick={() => logAction('RBAC Button', 'Hidden when canPerform is false')}
                        />
                        <RejectButton
                            size="sm"
                            canPerform={simulatedPermission}
                            unauthorizedBehavior="disable"
                            label="Permitted (Disable if Denied)"
                            onClick={() => logAction('RBAC Button', 'Disabled when canPerform is false')}
                        />
                    </ActionGroup>
                </SectionCard>

                <SectionCard title="ActionToolbar & ActionDropdown" subtitle="Responsive page toolbar and viewport-safe portal menu">
                    <ActionToolbar
                        style={{ marginBottom: 14, padding: 12, background: '#f8fafc', borderRadius: 10, border: '1px solid #e2e8f0' }}
                        left={
                            <SearchInput
                                value={toolbarSearch}
                                onChange={(e) => setToolbarSearch(e.target.value)}
                                onClear={() => setToolbarSearch('')}
                                placeholder="Toolbar filter..."
                                style={{ minWidth: 160 }}
                            />
                        }
                        actions={
                            <ActionGroup gap="sm">
                                <ExportCsvButton size="md" onClick={() => logAction('Toolbar', 'Export CSV clicked')} />
                                <AddButton size="md" label="New Item" onClick={() => logAction('Toolbar', 'Add clicked')} />
                            </ActionGroup>
                        }
                        dropdownItems={[
                            { type: 'section', label: 'Reports & Export' },
                            { id: 'pdf', label: 'Export PDF', icon: getActionIcon('exportPdf', 14), onClick: () => logAction('Dropdown', 'Export PDF') },
                            { id: 'print', label: 'Print Summary', icon: getActionIcon('print', 14), onClick: () => logAction('Dropdown', 'Print Summary') },
                            { type: 'divider' },
                            {
                                id: 'danger-archive',
                                label: 'Archive Selected',
                                icon: getActionIcon('archive', 14),
                                tone: 'danger',
                                confirm: true,
                                confirmMessage: 'Archive selected demonstration items?',
                                onClick: () => logAction('Dropdown', 'Confirmed Archive Selected'),
                            },
                        ]}
                    />

                    <ActionGroup gap="md" align="start" wrap>
                        <ActionDropdown
                            label="Row Quick Menu"
                            variant="outline"
                            size="md"
                            items={[
                                { type: 'section', label: 'Workflow' },
                                { id: 'approve', label: 'Approve Record', tone: 'success', onClick: () => logAction('Menu', 'Approve Record') },
                                { id: 'reassign', label: 'Reassign Owner', onClick: () => logAction('Menu', 'Reassign Owner') },
                                { type: 'divider' },
                                { id: 'delete', label: 'Delete Record', tone: 'danger', confirm: true, onClick: () => logAction('Menu', 'Confirmed Delete Record') },
                            ]}
                        />
                        <ActionDropdown
                            tooltip="Icon Trigger Action Menu"
                            size="md"
                            items={[
                                { id: 'view', label: 'View Details', onClick: () => logAction('Icon Menu', 'View Details') },
                                { id: 'download', label: 'Download Invoice', onClick: () => logAction('Icon Menu', 'Download Invoice') },
                                { id: 'void', label: 'Void Entry', tone: 'danger', confirm: true, onClick: () => logAction('Icon Menu', 'Confirmed Void Entry') },
                            ]}
                        />
                    </ActionGroup>
                </SectionCard>
            </div>

            {/* Section 3: Grouped Table Actions Example */}
            <SectionCard
                title="Grouped Table Actions Example"
                subtitle="Standardized row action bar inside DataTable using compact ActionGroup + ActionDropdown"
                style={{ marginBottom: 18 }}
            >
                <DataTable
                    columns={[
                        { key: 'id', header: 'ID', width: 90 },
                        { key: 'name', header: 'Sample Entry (UI Only)' },
                        { key: 'module', header: 'Module' },
                        {
                            key: 'status',
                            header: 'Status',
                            render: (row) => (
                                <StatusBadge
                                    tone={row.status === 'Active' ? 'success' : row.status === 'Pending' ? 'warning' : 'neutral'}
                                    label={row.status}
                                />
                            ),
                        },
                        {
                            key: 'actions',
                            header: 'Actions',
                            align: 'right',
                            render: (row) => (
                                <ActionGroup align="end" gap="xs" wrap={false}>
                                    <ViewButton size="sm" iconOnly onClick={() => logAction('Table View', row.id)} />
                                    <EditButton size="sm" iconOnly onClick={() => logAction('Table Edit', row.id)} />
                                    <ApproveButton size="sm" iconOnly onClick={() => logAction('Table Approve', row.id)} />
                                    <RejectButton size="sm" iconOnly confirm onClick={() => logAction('Table Reject', row.id)} />
                                    <ActionDropdown
                                        size="sm"
                                        items={[
                                            { id: 'print', label: 'Print Record', onClick: () => logAction('Table Menu Print', row.id) },
                                            { id: 'download', label: 'Download PDF', onClick: () => logAction('Table Menu Download', row.id) },
                                            { type: 'divider' },
                                            { id: 'delete', label: 'Delete Entry', tone: 'danger', confirm: true, onClick: () => logAction('Table Menu Delete', row.id) },
                                        ]}
                                    />
                                </ActionGroup>
                            ),
                        },
                    ]}
                    data={DEMO_TABLE_ROWS}
                    rowKey="id"
                />
            </SectionCard>

            {/* Section 4: Complete Category-Wise Catalogue */}
            {groupedCategories.map((category) => (
                <SectionCard
                    key={category.id}
                    title={`${category.label} (${category.items.length})`}
                    subtitle={category.description}
                    style={{ marginBottom: 16 }}
                >
                    <div
                        style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))',
                            gap: 12,
                        }}
                    >
                        {category.items.map((item) => {
                            const BtnComponent = item.Component;
                            return (
                                <div
                                    key={item.key}
                                    style={{
                                        display: 'flex',
                                        flexDirection: 'column',
                                        justifyContent: 'space-between',
                                        gap: 10,
                                        padding: '12px 14px',
                                        borderRadius: 10,
                                        border: '1px solid #e2e8f0',
                                        background: '#ffffff',
                                    }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                                        <code style={{ fontSize: 11.5, color: '#4338ca', fontWeight: 700, wordBreak: 'break-word' }}>
                                            {`<${item.exportName} />`}
                                        </code>
                                        <button
                                            type="button"
                                            onClick={() => copyImportSnippet(item.exportName)}
                                            title={`Copy import for ${item.exportName}`}
                                            aria-label={`Copy import for ${item.exportName}`}
                                            style={{
                                                border: 'none',
                                                background: '#f8fafc',
                                                color: '#64748b',
                                                borderRadius: 6,
                                                padding: '4px 6px',
                                                cursor: 'pointer',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                flexShrink: 0,
                                            }}
                                        >
                                            <BsCopy size={12} />
                                        </button>
                                    </div>

                                    <div>
                                        <BtnComponent
                                            size={size}
                                            variant={variantOverride === 'default' ? item.variant : variantOverride}
                                            iconOnly={iconOnlyMode}
                                            loading={loadingMode}
                                            disabled={disabledMode}
                                            canPerform={simulatedPermission}
                                            unauthorizedBehavior="disable"
                                            onClick={() => logAction(`${category.label} → ${item.exportName}`, `key="${item.key}"`)}
                                        />
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </SectionCard>
            ))}

            <ActionConfirmDialog
                open={standaloneDialogOpen}
                onClose={() => setStandaloneDialogOpen(false)}
                onConfirm={() => {
                    setStandaloneDialogOpen(false);
                    logAction('Standalone Dialog', 'Confirmed');
                }}
                title="Standalone Confirmation Dialog"
                message="Developers can also trigger ActionConfirmDialog independently for multi-step workflows."
                confirmText="Proceed"
                variant="primary"
            />
        </PageContainer>
    );
};

export default ActionButtonsShowcase;
