import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import {
    BsPencilFill,
    BsPeopleFill,
    BsPlus,
    BsShieldCheck,
    BsTrashFill,
    BsToggleOff,
    BsToggleOn,
} from 'react-icons/bs';
import userService from '../../../services/userService';
import ManagerDataTable from '../../../components/manager/ManagerDataTable';
import PermissionGate from '../../../components/manager/PermissionGate';
import { extractManagerError } from '../../../components/manager/managerErrorUtils';
import {
    ActionButton,
    ActionButtonGroup,
    Button,
    FormField,
    InlineAlert,
    Modal,
    ConfirmDialog,
    PageContainer,
    PageHeader,
    SearchInput,
    SelectInput,
    TextInput,
} from '../../../components/ui';
import { EXCLUDED_STAFF_ROLES, useBranchStaffDirectory } from './staffHelpers';
import './managerStaff.css';

const ManagerStaffDirectoryPage = () => {
    const { storeId, staff, roles, loading, error, loadStaffAndRoles } = useBranchStaffDirectory({ includeRoles: true });

    const [search, setSearch] = useState('');
    const [busyId, setBusyId] = useState(null);

    const [modalOpen, setModalOpen] = useState(false);
    const [editingStaff, setEditingStaff] = useState(null);
    const [form, setForm] = useState({ full_name: '', email: '', phone: '', role_id: '', password: '' });
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState('');
    const [fieldErrors, setFieldErrors] = useState({});
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleteBusy, setDeleteBusy] = useState(false);

    useEffect(() => {
        const timer = window.setInterval(loadStaffAndRoles, 30000);
        return () => window.clearInterval(timer);
    }, [loadStaffAndRoles]);

    const filteredStaff = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return staff;
        return staff.filter(
            (s) =>
                String(s.full_name || '').toLowerCase().includes(q) ||
                String(s.email || '').toLowerCase().includes(q) ||
                String(s.phone || '').toLowerCase().includes(q)
        );
    }, [staff, search]);

    const openCreate = () => {
        setEditingStaff(null);
        setForm({ full_name: '', email: '', phone: '', role_id: roles[0]?.id ? String(roles[0].id) : '', password: '' });
        setFormError('');
        setFieldErrors({});
        setModalOpen(true);
    };

    const openEdit = (member) => {
        setEditingStaff(member);
        setForm({
            full_name: member.full_name || '',
            email: member.email || '',
            phone: member.phone || '',
            role_id: String(member.role_id || member.role?.id || ''),
            password: '',
        });
        setFormError('');
        setFieldErrors({});
        setModalOpen(true);
    };

    const handleSave = async (e) => {
        e.preventDefault();
        if (saving) return;
        setSaving(true);
        setFormError('');
        setFieldErrors({});
        try {
            if (editingStaff) {
                const updatePayload = {
                    full_name: form.full_name.trim(),
                    ...(form.phone.trim() ? { phone: form.phone.trim() } : {}),
                    role_id: Number(form.role_id),
                    store_id: Number(storeId),
                    ...(form.password.trim() ? { password: form.password.trim() } : {}),
                };
                await userService.update(editingStaff.id, updatePayload);
                toast.success('Branch staff member updated.');
            } else {
                const formData = new FormData();
                formData.append('full_name', form.full_name.trim());
                formData.append('email', form.email.trim().toLowerCase());
                if (form.phone.trim()) formData.append('phone', form.phone.trim());
                formData.append('role_id', String(Number(form.role_id)));
                formData.append('store_id', String(Number(storeId)));
                formData.append('password', form.password);
                await userService.create(formData);
                toast.success('Branch staff member created.');
            }
            setModalOpen(false);
            loadStaffAndRoles();
        } catch (err) {
            const parsed = extractManagerError(err, 'Failed to save staff member.');
            setFormError(parsed.message);
            setFieldErrors(parsed.fieldErrors);
        } finally {
            setSaving(false);
        }
    };

    const handleToggleStatus = async (member) => {
        if (busyId) return;
        setBusyId(member.id);
        try {
            if (member.is_active) {
                await userService.deactivate(member.id);
                toast.success(`${member.full_name} deactivated.`);
            } else {
                await userService.activate(member.id);
                toast.success(`${member.full_name} activated.`);
            }
            loadStaffAndRoles();
        } catch (err) {
            toast.error(extractManagerError(err, 'Could not change staff status.').message);
        } finally {
            setBusyId(null);
        }
    };

    const handleDelete = async () => {
        if (!deleteTarget || deleteBusy) return;
        setDeleteBusy(true);
        try {
            await userService.delete(deleteTarget.id);
            toast.success(`${deleteTarget.full_name || 'Staff member'} deleted.`);
            setDeleteTarget(null);
            loadStaffAndRoles();
        } catch (err) {
            toast.error(extractManagerError(err, 'Could not delete staff member.').message);
        } finally {
            setDeleteBusy(false);
        }
    };

    const staffColumns = [
        {
            key: 'full_name',
            label: 'Staff Member',
            render: (r) => (
                <div>
                    <strong>{r.full_name || '—'}</strong>
                </div>
            ),
        },
        { key: 'email', label: 'Email', render: (r) => r.email || '—' },
        { key: 'phone', label: 'Phone', render: (r) => r.phone || '—' },
        {
            key: 'role',
            label: 'Role',
            render: (r) => {
                const rName = typeof r.role === 'object' ? r.role?.name : (r.role || r.role_name || '—');
                return (
                    <span style={{ padding: '3px 9px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, background: '#eef2ff', color: '#4338ca' }}>
                        {String(rName).toUpperCase()}
                    </span>
                );
            },
        },
        {
            key: 'is_active',
            label: 'Status',
            render: (r) => (
                <span style={{ fontWeight: 700, fontSize: 12, color: r.is_active ? '#047857' : '#dc2626' }}>
                    {r.is_active ? 'Active' : 'Inactive'}
                </span>
            ),
        },
        {
            key: 'actions',
            label: 'Actions',
            align: 'right',
            render: (r) => {
                const roleName = String(typeof r.role === 'object' ? r.role?.name : r.role || '').toLowerCase();
                const isProtected = EXCLUDED_STAFF_ROLES.has(roleName) && roleName !== 'customer';
                return (
                    <ActionButtonGroup align="end">
                        <PermissionGate permission="users:update">
                            <ActionButton
                                intent="edit"
                                disabled={isProtected}
                                onClick={() => openEdit(r)}
                                icon={<BsPencilFill size={11} />}
                            >
                                Edit
                            </ActionButton>
                            <ActionButton
                                intent={r.is_active ? 'approve' : 'neutral'}
                                disabled={busyId === r.id || isProtected}
                                onClick={() => handleToggleStatus(r)}
                                icon={r.is_active ? <BsToggleOn size={15} /> : <BsToggleOff size={15} />}
                            >
                                {r.is_active ? 'Deactivate' : 'Activate'}
                            </ActionButton>
                            <ActionButton
                                intent="delete"
                                disabled={deleteBusy || isProtected}
                                onClick={() => setDeleteTarget(r)}
                                icon={<BsTrashFill size={11} />}
                            >
                                Delete
                            </ActionButton>
                        </PermissionGate>
                    </ActionButtonGroup>
                );
            },
        },
    ];

    return (
        <PageContainer className="manager-staff-page">
            <PageHeader
                icon={<BsPeopleFill />}
                title="Staff Directory"
                subtitle="Manage branch cashiers and store staff accounts, role assignments, and active statuses"
                actions={
                    <>
                        <PermissionGate permission="users:create">
                            <Button variant="primary" onClick={openCreate} icon={<BsPlus size={16} />}>
                                Add Branch Staff
                            </Button>
                        </PermissionGate>
                    </>
                }
            />

            <ManagerDataTable
                columns={staffColumns}
                rows={filteredStaff}
                loading={loading}
                error={error}
                onRetry={loadStaffAndRoles}
                total={filteredStaff.length}
                emptyText="No staff assigned to this branch yet."
                toolbar={
                    <SearchInput
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        onClear={() => setSearch('')}
                        placeholder="Search staff by name, email, or phone…"
                    />
                }
            />

            <Modal
                open={modalOpen}
                onClose={() => !saving && setModalOpen(false)}
                title={editingStaff ? 'Edit Branch Staff' : 'Add Branch Staff'}
                size="md"
                disableBackdropClose={saving}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saving}>
                            Cancel
                        </Button>
                        <Button type="submit" form="mgr-staff-form" variant="primary" loading={saving}>
                            {saving ? 'Saving…' : 'Save Staff'}
                        </Button>
                    </>
                }
            >
                <InlineAlert
                    variant="success"
                    message={
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <BsShieldCheck size={14} /> Assigned Branch Staff
                        </span>
                    }
                    style={{ marginBottom: 12 }}
                />

                <form id="mgr-staff-form" onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
                    <FormField label="Full Name" required error={fieldErrors.full_name}>
                        <TextInput type="text" required value={form.full_name} onChange={(e) => setForm((p) => ({ ...p, full_name: e.target.value }))} placeholder="Full Name *" />
                    </FormField>
                    <FormField label="Email" required={!editingStaff} error={fieldErrors.email}>
                        <TextInput type="email" required={!editingStaff} disabled={Boolean(editingStaff)} value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} placeholder="Email *" />
                    </FormField>
                    <FormField label="Mobile Number">
                        <TextInput type="text" value={form.phone} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} placeholder="Mobile Number" />
                    </FormField>
                    <FormField
                        label="Role"
                        required
                        hint={roles.length === 0 ? 'No assignable staff roles returned by /roles.' : ''}
                    >
                        <SelectInput required value={form.role_id} onChange={(e) => setForm((p) => ({ ...p, role_id: e.target.value }))}>
                            <option value="">Select branch role…</option>
                            {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                        </SelectInput>
                    </FormField>
                    {!editingStaff && (
                        <FormField label="Initial Password" required>
                            <TextInput type="password" required value={form.password} onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))} placeholder="Initial Password *" />
                        </FormField>
                    )}
                    <InlineAlert variant="error" message={formError} />
                </form>
            </Modal>

            <ConfirmDialog
                open={Boolean(deleteTarget)}
                onClose={() => !deleteBusy && setDeleteTarget(null)}
                onConfirm={handleDelete}
                title={deleteTarget ? 'Delete Branch Staff?' : ''}
                message={deleteTarget ? `Delete ${deleteTarget.full_name || 'this staff member'} permanently?` : ''}
                confirmText={deleteBusy ? 'Deleting…' : 'Delete Staff'}
                variant="danger"
                loading={deleteBusy}
            />
        </PageContainer>
    );
};

export default ManagerStaffDirectoryPage;
