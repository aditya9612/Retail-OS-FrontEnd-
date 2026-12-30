import { createActionButton } from './createActionButton';

export const AddCustomerButton = createActionButton('addCustomer');
export const EditCustomerButton = createActionButton('editCustomer');
export const ViewCustomerButton = createActionButton('viewCustomer');
export const DeleteCustomerButton = createActionButton('deleteCustomer');
export const ActivateButton = createActionButton('activate');
export const ActivateCustomerButton = ActivateButton;
export const DeactivateButton = createActionButton('deactivate');
export const DeactivateCustomerButton = DeactivateButton;
export const BlockButton = createActionButton('block');
export const BlockCustomerButton = BlockButton;
export const UnblockButton = createActionButton('unblock');
export const UnblockCustomerButton = UnblockButton;
export const VerifyCustomerButton = createActionButton('verifyCustomer');
export const AddAddressButton = createActionButton('addAddress');
export const ViewPurchaseHistoryButton = createActionButton('viewPurchaseHistory');
export const RedeemPointsButton = createActionButton('redeemPoints');
