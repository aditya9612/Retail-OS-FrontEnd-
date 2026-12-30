import { createActionButton } from './createActionButton';

export const AddExpenseButton = createActionButton('addExpense');
export const ApproveExpenseButton = createActionButton('approveExpense');
export const RejectExpenseButton = createActionButton('rejectExpense');
export const PayExpenseButton = createActionButton('payExpense');
export const MarkPaidButton = createActionButton('markPaid');
export const RecordPaymentButton = createActionButton('recordPayment');
export const ReconcileButton = createActionButton('reconcile');
export const ReconcileFinanceButton = ReconcileButton;
export const RefundButton = createActionButton('refund');
export const PartialRefundButton = createActionButton('partialRefund');
export const GenerateInvoiceButton = createActionButton('generateInvoice');
export const DownloadInvoiceButton = createActionButton('downloadInvoice');
export const PrintInvoiceButton = createActionButton('printInvoice');
export const CreditNoteButton = createActionButton('creditNote');
export const DebitNoteButton = createActionButton('debitNote');
export const EodCloseButton = createActionButton('eodClose');
