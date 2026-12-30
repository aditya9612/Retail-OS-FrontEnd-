# Retail OS Centralized Action Button Library

One centralized, responsive, RBAC-aware action button library for the entire Retail OS frontend (`@/components/ui/actions`).

All frontend developers (**Akshay**, **Punam**, **Shital**, and **Mayur**) should import action buttons from `@/components/ui/actions` instead of building per-page button styles or duplicating confirmation/menu logic.

---

## 1. Quick Start & Import Examples

```jsx
import {
  ViewButton,
  EditButton,
  DeleteButton,
  ApproveButton,
  RejectButton,
} from '@/components/ui/actions';

import {
  PrintButton,
  DownloadButton,
  RefundButton,
} from '@/components/ui/actions';
```

Connect your own API functions cleanly via `onClick` (the library never embeds API calls or fake business logic):

```jsx
<ApproveButton
  loading={approvingId === row.id}
  permission="billing:refund"
  onClick={() => handleApproveRefund(row.id)}
/>

<DeleteButton
  confirm
  confirmMessage={`Delete customer "${row.name}" permanently?`}
  onClick={() => handleDeleteCustomer(row.id)}
/>
```

Developer Showcase Route: **`/ui/actions`**

---

## 2. Folder Structure

```text
src/components/ui/actions/
├── ActionButton.jsx          # Base action component (variants, sizes, RBAC, confirm, loading)
├── ActionGroup.jsx           # Responsive inline/wrapped/stacked action button container
├── ActionDropdown.jsx        # Trigger button + viewport-safe portal ActionMenu + confirm items
├── ActionConfirmDialog.jsx   # Reusable confirmation modal built on shared Modal & Button
├── ActionToolbar.jsx         # Responsive filter + actions + overflow menu toolbar
├── actionIcons.jsx           # Centralized Bootstrap icon mapping (ACTION_ICON_MAP)
├── actionConfig.js           # Registry & metadata for every action + RBAC checkActionPermission
├── actions.css               # Shared design-system variant/size/responsive CSS rules
├── categories/
│   ├── createActionButton.jsx
│   ├── CrudActions.jsx
│   ├── WorkflowActions.jsx
│   ├── PosActions.jsx
│   ├── InventoryActions.jsx
│   ├── OrderActions.jsx
│   ├── FinanceActions.jsx
│   ├── CustomerActions.jsx
│   ├── UserRoleActions.jsx
│   ├── ReportActions.jsx
│   ├── CommunicationActions.jsx
│   ├── SettingsActions.jsx
│   └── UtilityActions.jsx
├── index.js                  # Barrel exports for all components, presets, icons & config
└── README.md                 # Library documentation
```

---

## 3. Props & Customization (`ActionButton` & All Preset Buttons)

| Prop | Type | Default | Description |
|---|---|---|---|
| `onClick` | `(event) => void \| Promise<void>` | — | Handler invoked when clicked (or after confirmation if `confirm` is enabled). |
| `label` / `children` | `string \| ReactNode` | Preset default | Custom visible button text. Passing `children` overrides `label`. |
| `variant` | `'primary' \| 'secondary' \| 'outline' \| 'ghost' \| 'danger' \| 'success' \| 'warning' \| 'view' \| 'edit' \| 'info' \| 'pdf' \| 'whatsapp' \| 'download'` | Preset default | Visual style aligned with Retail OS tokens. |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg'` | `'md'` | Button height (`26px`, `28px`, `32px`, `40px`; touch-enlarged on mobile). |
| `icon` | `ReactNode` | Mapped icon | Override default Bootstrap icon (`null` hides the icon). |
| `iconKey` | `string` | Preset key | Lookup key in `ACTION_ICON_MAP`. |
| `iconPosition` | `'left' \| 'right'` | `'left'` | Icon placement relative to label. |
| `iconOnly` / `hideLabel` | `boolean` | `false` | Renders a compact square icon-only button with `aria-label` & tooltip fallback. |
| `tooltip` / `title` | `string` | Preset tooltip | Native tooltip / accessible label fallback. |
| `loading` | `boolean` | `false` | Shows spinning indicator, disables clicks, sets `aria-busy="true"`. |
| `loadingLabel` | `string` | — | Optional replacement label shown while `loading` is `true`. |
| `disabled` | `boolean` | `false` | Disables interaction cleanly. |
| `permission` | `string \| string[]` | — | RBAC permission code(s) checked against `AuthContext` & `hasUserPermission`. |
| `anyPermissions` | `string[]` | — | Grants access if user holds any listed permission. |
| `allPermissions` | `string[]` | — | Grants access only if user holds every listed permission. |
| `canPerform` | `boolean` | `true` | Optional explicit boolean override from component state. |
| `unauthorizedBehavior` | `'hide' \| 'disable'` | `'hide'` | Whether unauthorized buttons are omitted (`'hide'`) or shown disabled (`'disable'`). |
| `confirm` | `boolean \| { title?, message?, confirmText?, cancelText?, variant? }` | `false` | Requires confirmation in `ActionConfirmDialog` before calling `onClick` / `onConfirm`. |
| `onConfirm` | `() => void \| Promise<void>` | — | Optional separate confirmation callback (falls back to `onClick`). |

---

## 4. Usage Examples

### A. Inside Tables (`DataTable` Actions Column)

```jsx
import { ActionGroup, ActionDropdown, ViewButton, EditButton, DeleteButton } from '@/components/ui/actions';

{
  key: 'actions',
  header: 'Actions',
  align: 'right',
  render: (row) => (
    <ActionGroup align="end" gap="xs" wrap={false}>
      <ViewButton size="sm" iconOnly onClick={() => openDetail(row.id)} />
      <EditButton size="sm" iconOnly onClick={() => openEditModal(row)} />
      <DeleteButton
        size="sm"
        iconOnly
        confirm
        confirmMessage={`Delete ${row.name}?`}
        onClick={() => deleteRecord(row.id)}
      />
      <ActionDropdown
        size="sm"
        items={[
          { id: 'pdf', label: 'Export PDF', onClick: () => exportRowPdf(row.id) },
          { type: 'divider' },
          { id: 'archive', label: 'Archive', tone: 'danger', confirm: true, onClick: () => archiveRow(row.id) },
        ]}
      />
    </ActionGroup>
  ),
}
```

### B. Inside Page / Section Toolbars

```jsx
import { SearchInput } from '@/components/ui';
import { ActionToolbar, ActionGroup, ExportCsvButton, AddButton } from '@/components/ui/actions';

<ActionToolbar
  left={
    <SearchInput
      value={query}
      onChange={(e) => setQuery(e.target.value)}
      onClear={() => setQuery('')}
      placeholder="Search records..."
    />
  }
  actions={
    <ActionGroup>
      <ExportCsvButton onClick={handleExportCsv} />
      <AddButton label="Create Invoice" permission="billing:write" onClick={openCreateModal} />
    </ActionGroup>
  }
  dropdownItems={[
    { id: 'pdf', label: 'Export PDF', onClick: handleExportPdf },
    { id: 'print', label: 'Print Report', onClick: handlePrint },
  ]}
/>
```

### C. Dropdown Menus (`ActionDropdown`)

```jsx
import { ActionDropdown } from '@/components/ui/actions';

<ActionDropdown
  label="Order Actions"
  variant="outline"
  size="md"
  items={[
    { type: 'section', label: 'Fulfillment' },
    { id: 'confirm', label: 'Confirm Order', tone: 'success', onClick: () => confirmOrder(order.id) },
    { id: 'ship', label: 'Mark Shipped', permission: 'orders:ship', onClick: () => shipOrder(order.id) },
    { type: 'divider' },
    {
      id: 'cancel',
      label: 'Cancel Order',
      tone: 'danger',
      confirm: true,
      confirmMessage: 'Cancel this order and restore reserved stock?',
      onClick: () => cancelOrder(order.id),
    },
  ]}
/>
```

### D. Standalone Confirmation Dialog (`ActionConfirmDialog`)

```jsx
import { ActionConfirmDialog, VoidSaleButton } from '@/components/ui/actions';

<ActionConfirmDialog
  open={voidTarget !== null}
  onClose={() => setVoidTarget(null)}
  onConfirm={async () => {
    await voidInvoiceApi(voidTarget.id);
    setVoidTarget(null);
  }}
  loading={voidSubmitting}
  title="Void Tax Invoice"
  message="Voiding this invoice reverses inventory and marks the bill cancelled."
  confirmText="Void Invoice"
  variant="danger"
/>
```

### E. Permission-Based Visibility

Buttons automatically read `AuthContext` (`hasUserPermission`) or accept explicit overrides:

```jsx
<ApproveExpenseButton
  permission="expenses:approve"
  unauthorizedBehavior="hide"
  onClick={() => approveExpense(expense.id)}
/>

<ManagePermissionsButton
  anyPermissions={['roles:write', 'roles:*']}
  unauthorizedBehavior="disable"
  onClick={openRoleMatrix}
/>
```

---

## 5. Complete Category-Wise Action Button Catalogue

### 1. Basic CRUD
`AddButton`, `CreateButton`, `ViewButton`, `EditButton`, `UpdateButton`, `DeleteButton`, `RemoveButton`, `SaveButton`, `SubmitButton`, `CancelButton`, `ResetButton`, `ClearButton`, `CloseButton`, `BackButton`, `RestoreButton`, `DuplicateButton`, `ArchiveButton`

### 2. Workflow
`ApproveButton`, `RejectButton`, `AcceptButton`, `DeclineButton`, `VerifyButton`, `ReviewButton`, `AssignButton`, `ReassignButton`, `UnassignButton`, `CompleteButton`, `ReopenButton`, `ResolveButton`, `ForwardButton`, `EscalateButton`

### 3. POS
`AddToCartButton`, `RemoveFromCartButton`, `IncreaseQuantityButton`, `DecreaseQuantityButton`, `HoldCartButton`, `ResumeCartButton`, `ClearCartButton`, `CheckoutButton`, `CompleteSaleButton`, `ProcessPaymentButton`, `CashButton` (`CashPaymentButton`), `UpiButton` (`UpiPaymentButton`), `CardButton` (`CardPaymentButton`), `GenerateQrButton`, `VerifyPaymentButton`, `RetryPaymentButton`, `VoidSaleButton`, `PrintReceiptButton`

### 4. Inventory
`AddStockButton`, `UpdateStockButton`, `AdjustStockButton`, `StockInButton`, `StockOutButton`, `TransferStockButton`, `ReceiveStockButton`, `GenerateGrnButton`, `StockAuditButton`, `ReconcileStockButton`, `ReserveStockButton`, `ReleaseStockButton`, `MarkDamagedButton`, `RestockButton`

### 5. Orders
`CreateOrderButton`, `ConfirmOrderButton`, `ProcessOrderButton`, `FulfilOrderButton`, `DispatchButton` (`DispatchOrderButton`), `ShipButton` (`ShipOrderButton`), `TrackButton` (`TrackOrderButton`), `DeliverButton` (`DeliverOrderButton`), `CancelOrderButton`, `ReturnButton` (`ReturnOrderButton`), `ReorderButton`

### 6. Finance
`AddExpenseButton`, `ApproveExpenseButton`, `RejectExpenseButton`, `PayExpenseButton`, `MarkPaidButton`, `RecordPaymentButton`, `ReconcileButton` (`ReconcileFinanceButton`), `RefundButton`, `PartialRefundButton`, `GenerateInvoiceButton`, `DownloadInvoiceButton`, `PrintInvoiceButton`, `CreditNoteButton`, `DebitNoteButton`, `EodCloseButton`

### 7. Customers
`AddCustomerButton`, `EditCustomerButton`, `ViewCustomerButton`, `DeleteCustomerButton`, `ActivateButton` (`ActivateCustomerButton`), `DeactivateButton` (`DeactivateCustomerButton`), `BlockButton` (`BlockCustomerButton`), `UnblockButton` (`UnblockCustomerButton`), `VerifyCustomerButton`, `AddAddressButton`, `ViewPurchaseHistoryButton`, `RedeemPointsButton`

### 8. Users & Roles
`AddUserButton`, `EditUserButton`, `DeleteUserButton`, `ActivateUserButton`, `DeactivateUserButton`, `SuspendButton` (`SuspendUserButton`), `UnlockAccountButton`, `ResetPasswordButton`, `AssignRoleButton`, `ChangeRoleButton`, `RemoveRoleButton`, `AssignStoreButton`, `ChangeStoreButton`, `ManagePermissionsButton`

### 9. Reports
`GenerateButton` (`GenerateReportButton`), `RefreshReportButton`, `DownloadReportButton`, `ExportPdfButton`, `ExportExcelButton`, `ExportCsvButton`, `PrintReportButton`, `ScheduleButton` (`ScheduleReportButton`), `ShareReportButton`, `FilterButton`, `SearchButton`, `SortButton`, `CompareButton`

### 10. Communications
`CreateCampaignButton`, `EditCampaignButton`, `DeleteCampaignButton`, `SendButton` (`SendMessageButton`), `ScheduleCampaignButton`, `PauseButton` (`PauseCampaignButton`), `ResumeButton` (`ResumeCampaignButton`), `StopButton` (`StopCampaignButton`), `PreviewButton` (`PreviewMessageButton`), `TestMessageButton`, `ResendButton`, `RetryMessageButton`, `ManageTemplatesButton`

### 11. Settings
`ConfigureButton`, `EnableButton`, `DisableButton`, `ConnectButton`, `DisconnectButton`, `SyncButton`, `TestConnectionButton`, `SaveSettingsButton`, `ResetConfigurationButton`, `RestoreDefaultsButton`, `ImportSettingsButton`, `ExportSettingsButton`, `UploadSettingsButton`, `DownloadSettingsButton`

### 12. Utilities
`RefreshButton`, `ReloadButton`, `RetryButton`, `PrintButton`, `DownloadButton`, `UploadButton`, `ImportButton`, `ExportButton`, `ShareButton`, `CopyButton`, `CopyLinkButton`, `OpenButton`, `MoreActionsButton`, `ExpandButton`, `CollapseButton`, `NextButton`, `PreviousButton`

---

## 6. Developer Integration Guidelines
- Always pass module API handlers via `onClick` / `onConfirm` and pass async status via `loading`.
- Keep dangerous operations (`DeleteButton`, `VoidSaleButton`, `RefundButton`, `CancelOrderButton`, `EodCloseButton`, `DisconnectButton`) guarded with `confirm`.
- Use `ActionGroup` inside table `Actions` columns (`wrap={false}`, `size="sm"`, `iconOnly`) and `ActionDropdown` when more than 3–4 row actions are needed.
- Never copy/modify preset files just for one screen — override `label`, `variant`, `icon`, `size`, `tooltip`, or `permission` via props at the call site.
