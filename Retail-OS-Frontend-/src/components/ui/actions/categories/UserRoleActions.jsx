import { createActionButton } from './createActionButton';

export const AddUserButton = createActionButton('addUser');
export const EditUserButton = createActionButton('editUser');
export const DeleteUserButton = createActionButton('deleteUser');
export const ActivateUserButton = createActionButton('activateUser');
export const DeactivateUserButton = createActionButton('deactivateUser');
export const SuspendButton = createActionButton('suspend');
export const SuspendUserButton = SuspendButton;
export const UnlockAccountButton = createActionButton('unlockAccount');
export const ResetPasswordButton = createActionButton('resetPassword');
export const AssignRoleButton = createActionButton('assignRole');
export const ChangeRoleButton = createActionButton('changeRole');
export const RemoveRoleButton = createActionButton('removeRole');
export const AssignStoreButton = createActionButton('assignStore');
export const ChangeStoreButton = createActionButton('changeStore');
export const ManagePermissionsButton = createActionButton('managePermissions');
