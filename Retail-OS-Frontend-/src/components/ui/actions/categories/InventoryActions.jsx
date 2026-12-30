import { createActionButton } from './createActionButton';

export const AddStockButton = createActionButton('addStock');
export const UpdateStockButton = createActionButton('updateStock');
export const AdjustStockButton = createActionButton('adjustStock');
export const StockInButton = createActionButton('stockIn');
export const StockOutButton = createActionButton('stockOut');
export const TransferStockButton = createActionButton('transferStock');
export const ReceiveStockButton = createActionButton('receiveStock');
export const GenerateGrnButton = createActionButton('generateGrn');
export const StockAuditButton = createActionButton('stockAudit');
export const ReconcileStockButton = createActionButton('reconcileStock');
export const ReserveStockButton = createActionButton('reserveStock');
export const ReleaseStockButton = createActionButton('releaseStock');
export const MarkDamagedButton = createActionButton('markDamaged');
export const RestockButton = createActionButton('restock');
