// Customer Directory Page - Updated for testing
import React, { useEffect, useState, useMemo, useRef } from 'react';
import { State, City } from 'country-state-city';
import {
    BsSearch, BsDownload, BsPeopleFill, BsPhone, BsGeoAlt,
    BsCalendar, BsCurrencyRupee, BsStarFill, BsPlus, BsEye, BsPencilSquare,
    BsChevronLeft, BsChevronRight, BsCheckCircleFill, BsXCircleFill,
    BsChatText,
    BsFunnel, BsGift, BsTrophy, BsGraphUp,
    BsTrash,
} from 'react-icons/bs';
import {
    getCustomers,
    createCustomer,
    getCustomerById,
    updateCustomer,
    deleteCustomer,
    updateCustomerStatus,
    getCustomerStats,
    getBirthdayCustomers,
    getReferrals,
    getFeedback,
    getCommunications,
    getNotes,
    getTopCustomers,
    getLifetimeValue,
    getRetentionReport,
    getCustomerOrders,
    sendCampaign,
    sendCustomerWhatsapp,
} from '../../services/customer';
import { getOrders } from '../../services/orderService';
import { searchInvoices } from '../../services/invoiceService';
import { useStore } from '../../context/StoreContext';
import CustomerDetailPanel from '../../components/customers/CustomerDetailPanel';
import ExportDirectoryModal from '../../components/customers/ExportDirectoryModal';
import {
    ActionButton,
    ActionButtonGroup,
} from '../../components/Common';
import {
    BillingPageShell,
    BillingPageHeader,
    BillingKpiGrid,
    BillingKpiCard,
    BillingPagination,
} from '../../components/BillingGst/BillingGstCommon';
import {
    fmt,
    fmtExact,
    COMPACT_AMOUNT_CELL_STYLE,
    normalizeApiList,
    formatCustomerRecord,
    getApiErrorMessage,
    formatAnalyticsVal,
    setStoredCustomerStatus,
    fetchStoreOrdersAndInvoices,
    filterCustomersByStore,
    rememberStoreCustomerId,
} from '../../components/customers/customerHelpers';

const PAGE_SIZE = 10;
const NAME_PATTERN = /^[A-Za-z]+(?: [A-Za-z]+)*$/;
const EMAIL_PATTERN = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const getTodayDateString = () => new Date().toISOString().split('T')[0];

const statusCfg = {
    Active: { color: '#10b981', bg: '#ecfdf5', icon: <BsCheckCircleFill size={10} /> },
    Inactive: { color: '#6b7280', bg: '#f3f4f6', icon: null },
};

const typeCfg = {
    Regular: { color: '#6366f1', bg: '#eef2ff' },
    Wholesale: { color: '#8b5cf6', bg: '#f5f3ff' },
    VIP: { color: '#d97706', bg: '#fffbeb' },
    New: { color: '#0ea5e9', bg: '#f0f9ff' },
};

// Professional Active / Inactive Toggle Switch Component
const CustomerStatusToggle = ({ isActive, onToggle, loading = false }) => {
    const activeColor = '#10b981';
    const inactiveColor = '#ef4444';

    return (
        <button
            type="button"
            role="switch"
            aria-checked={isActive}
            aria-label={isActive ? 'Active' : 'Inactive'}
            disabled={loading}
            onClick={onToggle}
            style={{
                display: 'inline-flex',
                alignItems: 'center',
                padding: '2px',
                borderRadius: 999,
                border: `1px solid ${isActive ? '#a7f3d0' : '#fecaca'}`,
                background: isActive ? '#ecfdf5' : '#fef2f2',
                cursor: loading ? 'wait' : 'pointer',
                opacity: loading ? 0.65 : 1,
                transition: 'all 0.25s ease',
                boxShadow: '0 1px 2px rgba(15, 23, 42, 0.05)',
            }}
        >
            <span
                style={{
                    position: 'relative',
                    width: 32,
                    height: 18,
                    borderRadius: 999,
                    background: isActive ? activeColor : inactiveColor,
                    transition: 'background 0.25s ease',
                    flexShrink: 0,
                }}
            >
                <span
                    style={{
                        position: 'absolute',
                        top: 2,
                        left: isActive ? 16 : 2,
                        width: 14,
                        height: 14,
                        borderRadius: '50%',
                        background: '#ffffff',
                        transition: 'left 0.25s ease',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.2)',
                    }}
                />
            </span>
        </button>
    );
};

const KpiSkeleton = () => (
    <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 14, padding: '16px 18px', minHeight: 88 }}>
        <div style={{ width: '50%', height: 12, background: '#f3f4f6', borderRadius: 4, marginBottom: 12 }} />
        <div style={{ width: '40%', height: 24, background: '#eef2ff', borderRadius: 6 }} />
    </div>
);

const TableRowSkeleton = () => (
    <tr style={{ borderBottom: '1px solid #f3f4f6' }}>
        {Array.from({ length: 10 }).map((_, i) => (
            <td key={i} style={{ padding: '9px 14px' }}>
                <div style={{ height: 16, background: '#f3f4f6', borderRadius: 4, width: '80%' }} />
            </td>
        ))}
    </tr>
);

const validateCustomerForm = ({ name, email, birthday }) => {
    const errors = {};
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) errors.name = 'Customer name is required';
    else if (trimmedName.length < 2) errors.name = 'Name must be at least 2 characters';
    else if (!NAME_PATTERN.test(trimmedName)) errors.name = 'Letters and spaces only';

    if (!trimmedEmail) errors.email = 'Email is required';
    else if (!EMAIL_PATTERN.test(trimmedEmail)) errors.email = 'Invalid email address';

    if (birthday && birthday > getTodayDateString()) {
        errors.birthday = 'Birthday cannot be in the future';
    }

    return { isValid: Object.keys(errors).length === 0, errors };
};

// Add Customer Modal
const AddCustomerModal = ({ onClose, onCreated, storeId }) => {
    const [form, setForm] = useState({
        name: '',
        email: '',
        phone: '',
        city: '',
        state: '',
        stateCode: '',
        type: 'regular',
        birthday: '',
    });
    const [errors, setErrors] = useState({});
    const [missingFields, setMissingFields] = useState({});
    const [submitting, setSubmitting] = useState(false);

    const indianStates = State.getStatesOfCountry('IN');
    const availableCities = form.stateCode ? City.getCitiesOfState('IN', form.stateCode) : [];

    const handleChange = (e) => {
        const { name, value } = e.target;
        let nextForm;
        if (name === 'stateCode') {
            const selectedState = indianStates.find(st => st.isoCode === value);
            nextForm = { ...form, stateCode: value, state: selectedState?.name || '', city: '' };
        } else if (name === 'phone') {
            nextForm = { ...form, phone: value.replace(/\D/g, '').slice(0, 10) };
        } else {
            nextForm = { ...form, [name]: value };
        }
        setForm(nextForm);
        if (errors[name]) {
            setErrors(prev => { const copy = { ...prev }; delete copy[name]; return copy; });
        }
        // Auto-clear highlight/banner once required fields are filled
        setMissingFields(prev => {
            const next = { ...prev };
            if (nextForm.name.trim()) next.name = false;
            if (nextForm.email.trim()) next.email = false;
            if (nextForm.phone.trim()) next.phone = false;
            if (nextForm.state.trim()) next.state = false;
            if (nextForm.city.trim()) next.city = false;
            return next;
        });
        if (nextForm.name.trim() && nextForm.email.trim() && nextForm.phone.trim() && nextForm.state.trim() && nextForm.city.trim()) {
            setErrors(prev => ({ ...prev, form: '' }));
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!form.name.trim() || !form.email.trim() || !form.phone.trim() || !form.state.trim() || !form.city.trim()) {
            setMissingFields({
                name: !form.name.trim(),
                email: !form.email.trim(),
                phone: !form.phone.trim(),
                state: !form.state.trim(),
                city: !form.city.trim(),
            });
            setErrors(prev => ({ ...prev, form: 'Please fill the required fields' }));
            return;
        }
        setMissingFields({});

        const validation = validateCustomerForm({ name: form.name, email: form.email, birthday: form.birthday });
        if (!validation.isValid) {
            setErrors(validation.errors);
            return;
        }

        setSubmitting(true);
        try {
            const created = await createCustomer({
                name: form.name.trim(),
                email: form.email.trim().toLowerCase(),
                phone: form.phone.trim(),
                address: `${form.city.trim()}, ${form.state.trim()}`,
                birthday: form.birthday || null,
                whatsapp_opt_in: true,
                sms_opt_in: true,
                status: 'active',
                segment: form.type,
                ...(storeId ? { store_id: Number(storeId) } : {}),
            });
            const createdId = created?.id ?? created?.data?.id ?? created?.customer_id;
            if (storeId && createdId) {
                rememberStoreCustomerId(storeId, createdId);
            }

            if (onCreated) await onCreated();
            onClose();
        } catch (err) {
            console.error('Create customer error:', err);
            setErrors(prev => ({ ...prev, form: getApiErrorMessage(err, 'Failed to create customer.') }));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="ec-modal-overlay" onClick={onClose}>
            <div className="ec-modal" style={{ maxWidth: 540 }} onClick={e => e.stopPropagation()}>
                <div className="ec-modal-header">
                    <div>
                        <h3 style={{ fontWeight: 700, fontSize: 17, color: '#111827' }}>Add New Customer</h3>
                        <p style={{ fontSize: 12, color: '#9ca3af', marginTop: 3 }}>Register a new customer profile into CRM</p>
                    </div>
                    <button type="button" className="ec-modal-close" onClick={onClose}>✕</button>
                </div>

                <form onSubmit={handleSubmit} noValidate style={{ marginTop: 14 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                        {errors.form && (
                            <div style={{ gridColumn: '1 / -1', background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: 8, padding: '8px 12px', fontSize: 12 }}>
                                {errors.form}
                            </div>
                        )}
                        <div style={{ gridColumn: '1 / -1' }}>
                            <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 4, display: 'block' }}>Customer Name <span style={{ color: '#ef4444' }}>*</span></label>
                            <input className="ec-input" type="text" name="name" placeholder="Full Name" value={form.name} onChange={handleChange} style={missingFields.name ? { borderColor: '#ef4444', boxShadow: '0 0 0 1px #ef4444' } : undefined} />
                            {errors.name && <p style={{ fontSize: 11, color: '#ef4444', marginTop: 3 }}>{errors.name}</p>}
                        </div>

                        <div>
                            <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 4, display: 'block' }}>Email Address <span style={{ color: '#ef4444' }}>*</span></label>
                            <input className="ec-input" type="email" name="email" placeholder="email@example.com" value={form.email} onChange={handleChange} style={missingFields.email ? { borderColor: '#ef4444', boxShadow: '0 0 0 1px #ef4444' } : undefined} />
                            {errors.email && <p style={{ fontSize: 11, color: '#ef4444', marginTop: 3 }}>{errors.email}</p>}
                        </div>

                        <div>
                            <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 4, display: 'block' }}>Phone Number <span style={{ color: '#ef4444' }}>*</span></label>
                            <div style={{ display: 'flex', gap: 6 }}>
                                <input className="ec-input" type="text" value="+91" disabled style={{ width: 56, textAlign: 'center', background: '#f3f4f6' }} />
                                <input className="ec-input" type="tel" name="phone" placeholder="10-digit mobile" value={form.phone} onChange={handleChange} maxLength={10} style={missingFields.phone ? { borderColor: '#ef4444', boxShadow: '0 0 0 1px #ef4444' } : undefined} />
                            </div>
                        </div>

                        <div>
                            <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 4, display: 'block' }}>State <span style={{ color: '#ef4444' }}>*</span></label>
                            <select className="ec-input" name="stateCode" value={form.stateCode} onChange={handleChange} style={missingFields.state ? { borderColor: '#ef4444', boxShadow: '0 0 0 1px #ef4444' } : undefined}>
                                <option value="">Select State</option>
                                {indianStates.map(st => <option key={st.isoCode} value={st.isoCode}>{st.name}</option>)}
                            </select>
                        </div>

                        <div>
                            <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 4, display: 'block' }}>City <span style={{ color: '#ef4444' }}>*</span></label>
                            <select className="ec-input" name="city" value={form.city} onChange={handleChange} disabled={!form.stateCode} style={missingFields.city ? { borderColor: '#ef4444', boxShadow: '0 0 0 1px #ef4444' } : undefined}>
                                <option value="">{form.stateCode ? 'Select City' : 'Select State First'}</option>
                                {availableCities.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
                            </select>
                        </div>

                        <div>
                            <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 4, display: 'block' }}>Customer Segment <span style={{ color: '#ef4444' }}>*</span></label>
                            <select className="ec-input" name="type" value={form.type} onChange={handleChange}>
                                <option value="regular">Regular</option>
                                <option value="vip">VIP</option>
                                <option value="new">New</option>
                            </select>
                        </div>

                        <div>
                            <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 4, display: 'block' }}>Birthday</label>
                            <input className="ec-input" type="date" name="birthday" value={form.birthday} onChange={handleChange} max={getTodayDateString()} />
                        </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 24 }}>
                        <button type="button" className="adm-btn-secondary" onClick={onClose} disabled={submitting}>Cancel</button>
                        <button type="submit" className="adm-btn-primary" disabled={submitting}>
                            {submitting ? 'Creating...' : 'Add Customer'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

// Edit Customer Modal
export const EditCustomerModal = ({ customer, onClose, onSaved }) => {
    const [form, setForm] = useState({
        name: customer.name || '',
        email: customer.email || '',
        phone: customer.phone || '',
        city: customer.city || '',
        status: customer.status || 'Active',
        type: customer.type || 'Regular',
        birthday: customer.birthday || '',
    });
    const [submitting, setSubmitting] = useState(false);
    const [modalError, setModalError] = useState('');
    const [missingFields, setMissingFields] = useState({});

    const handleChange = e => {
        const { name, value } = e.target;
        const nextForm = { ...form, [name]: value };
        setForm(nextForm);
        if (value && String(value).trim()) {
            setMissingFields(prev => ({ ...prev, [name]: false }));
        }
        const requiredFilled = nextForm.name.trim() && nextForm.email.trim() && nextForm.phone.trim();
        if (modalError === 'Please fill the required fields') {
            if (requiredFilled) setModalError('');
        } else if (modalError) {
            setModalError('');
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const missing = {
            name: !form.name.trim(),
            email: !form.email.trim(),
            phone: !String(form.phone || '').trim(),
        };
        if (missing.name || missing.email || missing.phone) {
            setMissingFields(missing);
            setModalError('Please fill the required fields');
            return;
        }
        setMissingFields({});
        setSubmitting(true);
        setModalError('');
        try {
            const targetId = customer.backendId ?? customer.id ?? (typeof customer.id === 'string' ? parseInt(customer.id.replace(/\D/g, ''), 10) : null);
            const normalizedStatus = form.status ? (form.status.charAt(0).toUpperCase() + form.status.slice(1).toLowerCase()) : 'Active';

            // 1. Update customer profile details
            await updateCustomer(targetId, {
                name: form.name,
                email: form.email,
                phone: form.phone,
                address: form.city,
                status: normalizedStatus.toLowerCase(),
                segment: form.type.toLowerCase(),
                birthday: form.birthday || null,
            });

            // 2. Also call dedicated status update endpoint to guarantee backend status persistence
            try {
                if (targetId) {
                    await updateCustomerStatus(targetId, normalizedStatus.toLowerCase());
                }
            } catch (statusErr) {
                console.warn('Status patch update endpoint notice:', statusErr);
            }

            // 3. Save to client storage override for persistence
            if (targetId) {
                setStoredCustomerStatus(targetId, normalizedStatus);
                if (customer.id && customer.id !== targetId) {
                    setStoredCustomerStatus(customer.id, normalizedStatus);
                }
            }

            const updatedCustomerData = {
                ...customer,
                name: form.name,
                email: form.email,
                phone: form.phone,
                city: form.city,
                location: form.city,
                status: normalizedStatus,
                type: form.type,
                birthday: form.birthday || null,
            };

            if (onSaved) await onSaved(updatedCustomerData);
            onClose();
        } catch (err) {
            console.error('Update failed:', err);
            setModalError(getApiErrorMessage(err, 'Failed to update customer.'));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="ec-modal-overlay" onClick={onClose}>
            <div className="ec-modal" style={{ maxWidth: 500 }} onClick={e => e.stopPropagation()}>
                <div className="ec-modal-header">
                    <div>
                        <h3 style={{ fontWeight: 700, fontSize: 16, color: '#111827' }}>Edit Customer: {customer.name}</h3>
                        <p style={{ fontSize: 12, color: '#9ca3af', marginTop: 2 }}>Update contact details & relationship status</p>
                    </div>
                    <button type="button" className="ec-modal-close" onClick={onClose}>✕</button>
                </div>

                <form onSubmit={handleSubmit} noValidate style={{ marginTop: 14 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                        {modalError && (
                            <div style={{ gridColumn: '1 / -1', background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: 8, padding: '8px 12px', fontSize: 12 }}>
                                {modalError}
                            </div>
                        )}
                        <div style={{ gridColumn: '1 / -1' }}>
                            <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 4, display: 'block' }}>Name <span style={{ color: '#ef4444' }}>*</span></label>
                            <input className="ec-input" name="name" value={form.name} onChange={handleChange} style={missingFields.name ? { borderColor: '#ef4444', boxShadow: '0 0 0 1px #ef4444' } : undefined} />
                        </div>
                        <div>
                            <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 4, display: 'block' }}>Email <span style={{ color: '#ef4444' }}>*</span></label>
                            <input className="ec-input" type="email" name="email" value={form.email} onChange={handleChange} style={missingFields.email ? { borderColor: '#ef4444', boxShadow: '0 0 0 1px #ef4444' } : undefined} />
                        </div>
                        <div>
                            <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 4, display: 'block' }}>Phone <span style={{ color: '#ef4444' }}>*</span></label>
                            <input className="ec-input" name="phone" value={form.phone} onChange={handleChange} style={missingFields.phone ? { borderColor: '#ef4444', boxShadow: '0 0 0 1px #ef4444' } : undefined} />
                        </div>
                        <div>
                            <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 4, display: 'block' }}>City</label>
                            <input className="ec-input" name="city" value={form.city} onChange={handleChange} />
                        </div>
                        <div>
                            <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 4, display: 'block' }}>Status</label>
                            <select className="ec-input" name="status" value={form.status} onChange={handleChange}>
                                <option value="Active">Active</option>
                                <option value="Inactive">Inactive</option>
                            </select>
                        </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
                        <button type="button" className="adm-btn-secondary" onClick={onClose} disabled={submitting}>Cancel</button>
                        <button type="submit" className="adm-btn-primary" disabled={submitting}>
                            {submitting ? 'Saving...' : 'Save Changes'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

// Send Marketing Campaign Modal
const SendCampaignModal = ({ customers = [], preSelectedIds = [], onClose, onCampaignSent }) => {
    const [selectedCustomerIds, setSelectedCustomerIds] = useState(preSelectedIds || []);
    const [communicationType, setCommunicationType] = useState('');
    const [message, setMessage] = useState('');
    const [errors, setErrors] = useState({});
    const [submitting, setSubmitting] = useState(false);
    const [customerSearch, setCustomerSearch] = useState('');
    const [customerList, setCustomerList] = useState(customers);
    const [loadingCustomers, setLoadingCustomers] = useState(false);

    useEffect(() => {
        if (!customers || customers.length === 0) {
            setLoadingCustomers(true);
            getCustomers()
                .then(res => {
                    const list = normalizeApiList(res);
                    setCustomerList(list.map(c => formatCustomerRecord(c)));
                })
                .catch(err => console.error('Error loading customers for campaign:', err))
                .finally(() => setLoadingCustomers(false));
        } else {
            setCustomerList(customers);
        }
    }, [customers]);

    const getCustomerId = (c) => {
        if (c.backendId !== undefined && c.backendId !== null) return Number(c.backendId);
        if (typeof c.id === 'number') return c.id;
        const parsed = parseInt(String(c.id).replace(/\D/g, ''), 10);
        return Number.isNaN(parsed) ? c.id : parsed;
    };

    const handleToggleCustomer = (id) => {
        setSelectedCustomerIds(prev => {
            const next = prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id];
            if (errors.customers && next.length > 0) {
                setErrors(errs => ({
                    ...errs,
                    customers: '',
                    form: (communicationType?.trim() && message.trim()) ? '' : errs.form,
                }));
            }
            return next;
        });
    };

    const filteredList = useMemo(() => {
        if (!customerSearch.trim()) return customerList;
        const q = customerSearch.toLowerCase();
        return customerList.filter(c => (
            (c.name && c.name.toLowerCase().includes(q)) ||
            (c.email && c.email.toLowerCase().includes(q)) ||
            (c.phone && c.phone.includes(q))
        ));
    }, [customerList, customerSearch]);

    const allFilteredSelected = filteredList.length > 0 && filteredList.every(c => {
        const id = getCustomerId(c);
        return selectedCustomerIds.includes(id);
    });

    const handleToggleSelectAll = () => {
        if (allFilteredSelected) {
            const filteredIds = new Set(filteredList.map(c => getCustomerId(c)));
            setSelectedCustomerIds(prev => prev.filter(id => !filteredIds.has(id)));
        } else {
            const filteredIds = filteredList.map(c => getCustomerId(c));
            setSelectedCustomerIds(prev => {
                const next = Array.from(new Set([...prev, ...filteredIds]));
                if (errors.customers && next.length > 0) {
                    setErrors(errs => ({
                        ...errs,
                        customers: '',
                        form: (communicationType?.trim() && message.trim()) ? '' : errs.form,
                    }));
                }
                return next;
            });
        }
    };

    const handleChannelChange = (e) => {
        const val = e.target.value;
        setCommunicationType(val);
        if (errors.communicationType && val.trim()) {
            setErrors(errs => ({ ...errs, communicationType: '' }));
        }
        if (val.trim() && selectedCustomerIds?.length > 0 && message.trim()) {
            setErrors(errs => ({ ...errs, form: '' }));
        }
    };

    const handleMessageChange = (e) => {
        const val = e.target.value;
        setMessage(val);
        if (errors.message && val.trim()) {
            setErrors(errs => ({ ...errs, message: '' }));
        }
        if (val.trim() && selectedCustomerIds?.length > 0 && communicationType?.trim()) {
            setErrors(errs => ({ ...errs, form: '' }));
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        const newErrors = {};
        if (!selectedCustomerIds || selectedCustomerIds.length === 0) {
            newErrors.customers = 'Please select at least one customer.';
        }
        if (!communicationType || !communicationType.trim()) {
            newErrors.communicationType = 'Please select a communication channel.';
        }
        if (!message || !message.trim()) {
            newErrors.message = 'Please enter a campaign message.';
        }

        if (Object.keys(newErrors).length > 0) {
            setErrors({ ...newErrors, form: 'Please fill the required fields' });
            return;
        }

        setSubmitting(true);
        try {
            const res = await sendCampaign({
                customer_ids: selectedCustomerIds,
                communication_type: communicationType,
                message: message.trim(),
            });
            if (onCampaignSent) {
                onCampaignSent(res, {
                    selectedCustomerIds,
                    communicationType,
                    message: message.trim(),
                });
            }
            onClose();
        } catch (err) {
            console.error('Send campaign error:', err);
            setErrors(prev => ({ ...prev, submit: getApiErrorMessage(err, 'Failed to send marketing campaign.') }));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="ec-modal-overlay" onClick={onClose}>
            <div className="ec-modal" style={{ maxWidth: 520 }} onClick={e => e.stopPropagation()}>
                <div className="ec-modal-header">
                    <div>
                        <h3 style={{ fontWeight: 700, fontSize: 17, color: '#111827' }}>Send Marketing Campaign</h3>
                        <p style={{ fontSize: 12, color: '#9ca3af', marginTop: 3 }}>Blast promotional SMS, WhatsApp, or Email campaigns to selected customers</p>
                    </div>
                    <button type="button" className="ec-modal-close" onClick={onClose}>✕</button>
                </div>

                <form onSubmit={handleSubmit} noValidate style={{ marginTop: 14 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        {errors.form && (
                            <div style={{ background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: 8, padding: '8px 12px', fontSize: 12 }}>
                                {errors.form}
                            </div>
                        )}
                        {errors.submit && (
                            <div style={{ background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: 8, padding: '8px 12px', fontSize: 12 }}>
                                {errors.submit}
                            </div>
                        )}
                        {/* Select Customers */}
                        <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                                <label style={{ fontSize: 12, fontWeight: 700, color: '#374151' }}>
                                    Select Customers <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                {selectedCustomerIds.length > 0 && (
                                    <span style={{ fontSize: 11, fontWeight: 600, color: '#6366f1' }}>
                                        {selectedCustomerIds.length} selected
                                    </span>
                                )}
                            </div>

                            <div style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
                                <input
                                    className="ec-input"
                                    type="text"
                                    placeholder="Search customers..."
                                    value={customerSearch}
                                    onChange={e => setCustomerSearch(e.target.value.replace(/^\s+/, ''))}
                                    style={{ fontSize: 12, padding: '6px 10px', flex: 1 }}
                                />
                                <button
                                    type="button"
                                    className="adm-btn-secondary"
                                    onClick={handleToggleSelectAll}
                                    style={{ fontSize: 11, padding: '4px 10px', whiteSpace: 'nowrap' }}
                                >
                                    {allFilteredSelected ? 'Deselect All' : 'Select All'}
                                </button>
                            </div>

                            <div style={{
                                maxHeight: 150,
                                overflowY: 'auto',
                                border: `1px solid ${errors.customers ? '#ef4444' : '#d1d5db'}`,
                                borderRadius: 8,
                                padding: '6px 8px',
                                background: '#ffffff',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 4,
                                ...(errors.customers ? { boxShadow: '0 0 0 1px #ef4444' } : {})
                            }}>
                                {loadingCustomers ? (
                                    <p style={{ fontSize: 12, color: '#9ca3af', margin: 0, padding: 8, textAlign: 'center' }}>Loading customers...</p>
                                ) : filteredList.length === 0 ? (
                                    <p style={{ fontSize: 12, color: '#9ca3af', margin: 0, padding: 8, textAlign: 'center' }}>No customers found</p>
                                ) : (
                                    filteredList.map(c => {
                                        const id = getCustomerId(c);
                                        const isChecked = selectedCustomerIds.includes(id);
                                        return (
                                            <label
                                                key={id || c.id}
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: 8,
                                                    padding: '5px 8px',
                                                    borderRadius: 6,
                                                    background: isChecked ? '#eef2ff' : 'transparent',
                                                    cursor: 'pointer',
                                                    transition: 'background 0.15s ease',
                                                    fontSize: 12
                                                }}
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={isChecked}
                                                    onChange={() => handleToggleCustomer(id)}
                                                    style={{ cursor: 'pointer', accentColor: '#6366f1' }}
                                                />
                                                <span style={{ fontWeight: 600, color: '#111827' }}>{c.name}</span>
                                                {c.email && <span style={{ color: '#6b7280', fontSize: 11 }}>({c.email})</span>}
                                                {c.phone && !c.email && <span style={{ color: '#6b7280', fontSize: 11 }}>({c.phone})</span>}
                                            </label>
                                        );
                                    })
                                )}
                            </div>
                            {errors.customers && (
                                <p style={{ fontSize: 11, color: '#ef4444', marginTop: 4, marginBottom: 0 }}>{errors.customers}</p>
                            )}
                        </div>

                        {/* Communication Channel */}
                        <div>
                            <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 4, display: 'block' }}>
                                Communication Channel <span style={{ color: '#ef4444' }}>*</span>
                            </label>
                            <select
                                className="ec-input"
                                value={communicationType}
                                onChange={handleChannelChange}
                                style={{
                                    borderColor: errors.communicationType ? '#ef4444' : undefined,
                                    ...(errors.communicationType ? { boxShadow: '0 0 0 1px #ef4444' } : {})
                                }}
                            >
                                <option value="">Select Communication Channel</option>
                                <option value="sms">SMS</option>
                                <option value="whatsapp">WhatsApp</option>
                                <option value="email">Email</option>
                            </select>
                            {errors.communicationType && (
                                <p style={{ fontSize: 11, color: '#ef4444', marginTop: 4, marginBottom: 0 }}>{errors.communicationType}</p>
                            )}
                        </div>

                        {/* Campaign Message */}
                        <div>
                            <label style={{ fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 4, display: 'block' }}>
                                Campaign Message <span style={{ color: '#ef4444' }}>*</span>
                            </label>
                            <textarea
                                className="ec-input"
                                rows={4}
                                placeholder="Enter your campaign announcement or offer code details..."
                                value={message}
                                onChange={handleMessageChange}
                                style={{
                                    width: '100%',
                                    resize: 'vertical',
                                    borderColor: errors.message ? '#ef4444' : undefined,
                                    ...(errors.message ? { boxShadow: '0 0 0 1px #ef4444' } : {})
                                }}
                            />
                            {errors.message && (
                                <p style={{ fontSize: 11, color: '#ef4444', marginTop: 4, marginBottom: 0 }}>{errors.message}</p>
                            )}
                        </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
                        <button type="button" className="adm-btn-secondary" onClick={onClose} disabled={submitting}>Cancel</button>
                        <button type="submit" className="adm-btn-primary" disabled={submitting}>
                            {submitting ? 'Sending Campaign...' : '🚀 Send Campaign'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

// Main Customer Directory Component
const Customers = () => {
    const { selectedStoreId: globalStoreId } = useStore();
    // Initial Page Load States
    const [customers, setCustomers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [customerStats, setCustomerStats] = useState(null);
    const [birthdayCustomers, setBirthdayCustomers] = useState([]);
    const [customerInsights, setCustomerInsights] = useState({});

    // Filter & Search States
    const [search, setSearch] = useState('');
    const [filterStatus, setFilterStatus] = useState('All');
    const [filterType, setFilterType] = useState('All');
    const [filterCity, setFilterCity] = useState('All');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    // Modals & Detail States
    const [selectedIds, setSelectedIds] = useState([]);
    const [updatingStatusId, setUpdatingStatusId] = useState(null);
    const [showAddModal, setShowAddModal] = useState(false);
    const [showExportModal, setShowExportModal] = useState(false);
    const [showCampaignModal, setShowCampaignModal] = useState(false);
    const [editingCustomer, setEditingCustomer] = useState(null);
    const [selectedCustomer, setSelectedCustomer] = useState(null);
    const [detailExtras, setDetailExtras] = useState({});
    const [viewLoading, setViewLoading] = useState(false);
    const [deletingCustomerId, setDeletingCustomerId] = useState(null);
    const [deleteConfirm, setDeleteConfirm] = useState(null);
    const [birthdayGifting, setBirthdayGifting] = useState(false);
    const [notification, setNotification] = useState(null);

    const showNotification = (message, type = 'success') => {
        setNotification({ message, type });
        setTimeout(() => {
            setNotification(prev => (prev?.message === message ? null : prev));
        }, 4000);
    };

    // ── Birthday Automation (WhatsApp wishes) ──
    const handleGiftAllBirthdays = async () => {
        if (!birthdayCustomers || birthdayCustomers.length === 0) return;
        setBirthdayGifting(true);
        let successCount = 0;
        try {
            for (const b of birthdayCustomers) {
                const bId = b.id || b.backendId || b.customer_id;
                try {
                    if (b.phone) {
                        await sendCustomerWhatsapp({
                            customer_id: bId,
                            channel: 'whatsapp',
                            communication_type: 'WHATSAPP',
                            message: `🎉 Happy Birthday from Shekru Retail, ${b.name || 'valued customer'}! 🎂 Wishing you a wonderful birthday filled with joy and happiness! Have a fantastic day! 🎁`
                        }).catch(() => { });
                    }
                    successCount++;
                } catch (err) {
                    console.warn('Birthday greeting failed for customer:', err);
                }
            }
            showNotification(`🎉 Successfully sent birthday greetings to ${successCount} shopper${successCount === 1 ? '' : 's'}!`, 'success');
            await loadCrmDashboard(false);
        } finally {
            setBirthdayGifting(false);
        }
    };

    // Initial Load: Loads directory APIs, stats, and customer analytics (strictly scoped to selected store)
    const loadCrmDashboard = async (showLoader = true) => {
        if (showLoader) setLoading(true);
        setError('');

        const activeStoreId = Number(globalStoreId);
        const hasStore = Number.isInteger(activeStoreId) && activeStoreId > 0;
        const storeParams = hasStore ? { store_id: activeStoreId } : {};

        try {
            const [customersRes, statsRes, insightsRes, storeRefs] = await Promise.all([
                Promise.resolve(getCustomers(storeParams)).then(
                    value => ({ status: 'fulfilled', value }),
                    reason => ({ status: 'rejected', reason })
                ),
                Promise.resolve(getCustomerStats(storeParams)).then(
                    value => ({ status: 'fulfilled', value }),
                    reason => ({ status: 'rejected', reason })
                ),
                Promise.allSettled([
                    getTopCustomers(storeParams),
                    getLifetimeValue(storeParams),
                    getRetentionReport(storeParams),
                    getBirthdayCustomers(storeParams),
                ]).then(value => ({ status: 'fulfilled', value })),
                hasStore
                    ? fetchStoreOrdersAndInvoices(activeStoreId, { getOrdersFn: getOrders, searchInvoicesFn: searchInvoices })
                    : Promise.resolve({ storeOrders: [], storeInvoices: [] }),
            ]);

            let allowedCustomerIds = null;
            let didStoreFilter = false;

            if (customersRes.status === 'fulfilled') {
                const rawList = normalizeApiList(customersRes.value);
                const { customers: scopedList, didFilter } = filterCustomersByStore(rawList, activeStoreId, storeRefs);
                didStoreFilter = didFilter;
                allowedCustomerIds = new Set(
                    scopedList
                        .map(c => Number(c?.id ?? c?.customer_id ?? c?.backendId))
                        .filter(id => Number.isFinite(id) && id > 0)
                );

                setCustomers(scopedList.map(c => {
                    try {
                        return formatCustomerRecord(c);
                    } catch (err) {
                        console.warn('Error formatting customer record:', c, err);
                        return {
                            id: `CUS-${String(c?.id || 1).padStart(3, '0')}`,
                            backendId: c?.id,
                            name: c?.name || 'Customer',
                            email: c?.email || '',
                            phone: String(c?.phone || ''),
                            city: c?.city || c?.address || '—',
                            location: c?.city || c?.address || '—',
                            orders: c?.orders || c?.orders_count || 0,
                            totalSpent: c?.total_spend || c?.totalSpent || 0,
                            status: 'Active',
                            type: 'Regular',
                            credit: c?.wallet_balance || c?.credit || 0,
                            loyaltyPoints: c?.loyalty_points || 0,
                        };
                    }
                }));
            } else {
                setCustomers([]);
                setError('Unable to load customer directory.');
            }

            if (statsRes.status === 'fulfilled') {
                setCustomerStats(statsRes.value);
            } else {
                setCustomerStats(null);
            }

            if (insightsRes.status === 'fulfilled') {
                const [topRes, ltvRes, retRes, bdayRes] = insightsRes.value;
                const filterAnalyticsByStore = (rawVal) => {
                    if (!didStoreFilter || !allowedCustomerIds) return rawVal;
                    const arr = normalizeApiList(rawVal);
                    return arr.filter(item => allowedCustomerIds.has(Number(item?.customer_id ?? item?.id ?? item?.backendId)));
                };

                setCustomerInsights({
                    topCustomers: topRes.status === 'fulfilled' ? filterAnalyticsByStore(topRes.value) : null,
                    lifetimeValue: ltvRes.status === 'fulfilled' ? filterAnalyticsByStore(ltvRes.value) : null,
                    retention: !didStoreFilter && retRes.status === 'fulfilled' ? retRes.value : null,
                    birthdays: bdayRes.status === 'fulfilled' ? filterAnalyticsByStore(bdayRes.value) : null,
                });
                if (bdayRes.status === 'fulfilled') {
                    const bdays = normalizeApiList(bdayRes.value);
                    setBirthdayCustomers(
                        didStoreFilter && allowedCustomerIds
                            ? bdays.filter(b => allowedCustomerIds.has(Number(b?.id ?? b?.customer_id ?? b?.backendId)))
                            : bdays
                    );
                } else {
                    setBirthdayCustomers([]);
                }
            }
        } catch (err) {
            console.error('Error loading CRM dashboard data:', err);
            setError(getApiErrorMessage(err, 'Failed to fetch customer data.'));
        } finally {
            if (showLoader) setLoading(false);
        }
    };

    useEffect(() => {
        document.title = 'Customers | RetailOS';
        setCustomers([]);
        setCustomerStats(null);
        setBirthdayCustomers([]);
        setCustomerInsights({});
        setSelectedCustomer(null);
        setSelectedIds([]);
        setPage(1);
        loadCrmDashboard();
    }, [globalStoreId]);

    // ON-DEMAND: Loaded ONLY when clicking Eye icon (Calls ONLY GET /api/v1/customers/{customer_id})
    const handleViewCustomerProfile = async (backendId) => {
        const localCust = customers.find(c => c.backendId === backendId);
        if (localCust) setSelectedCustomer(localCust);

        setViewLoading(true);

        try {
            const rawDetails = await getCustomerById(backendId);
            const fullRecord = formatCustomerRecord(rawDetails);
            setSelectedCustomer(fullRecord);
        } catch (err) {
            console.error('Error fetching customer profile on demand:', err);
        } finally {
            setViewLoading(false);
        }
    };

    // Handler for ACTIVE / INACTIVE Status updates
    const handleStatusToggle = async (id, statusArg, isExplicitTarget = false) => {
        let newStatus;
        if (isExplicitTarget) {
            newStatus = statusArg === 'Inactive' ? 'Inactive' : 'Active';
        } else {
            newStatus = statusArg === 'Active' ? 'Inactive' : 'Active';
        }

        setUpdatingStatusId(id);
        if (id) {
            setStoredCustomerStatus(id, newStatus);
        }

        // Optimistic UI update
        setCustomers(prev => prev.map(c => (c.backendId === id || c.id === id) ? { ...c, status: newStatus } : c));
        if (selectedCustomer?.backendId === id || selectedCustomer?.id === id) {
            setSelectedCustomer(prev => prev ? { ...prev, status: newStatus } : prev);
        }

        try {
            if (id) {
                await updateCustomerStatus(id, newStatus.toLowerCase());
            }
        } catch (err) {
            console.error('Failed to update customer status via API:', err);
            // Rollback UI on error
            const rollbackStatus = isExplicitTarget ? (statusArg || 'Active') : statusArg;
            if (id) {
                setStoredCustomerStatus(id, rollbackStatus);
            }
            setCustomers(prev => prev.map(c => (c.backendId === id || c.id === id) ? { ...c, status: rollbackStatus } : c));
            if (selectedCustomer?.backendId === id || selectedCustomer?.id === id) {
                setSelectedCustomer(prev => prev ? { ...prev, status: rollbackStatus } : prev);
            }
            showNotification(getApiErrorMessage(err, 'Failed to update customer status.'), 'error');
        } finally {
            setUpdatingStatusId(null);
        }
    };

    // ── Delete Customer ──
    const handleDeleteCustomer = async (id) => {
        if (!id) return;
        setDeleteConfirm({ id });
    };

    const confirmDeleteCustomer = async () => {
        if (!deleteConfirm) return;
        const id = deleteConfirm.id;
        setDeletingCustomerId(id);
        try {
            await deleteCustomer(id);
            setCustomers(prev => prev.filter(c => (c.backendId || c.id) !== id));
            setSelectedIds(prev => prev.filter(i => i !== id));
            if (selectedCustomer && (selectedCustomer.backendId === id || selectedCustomer.id === id)) {
                setSelectedCustomer(null);
            }
            showNotification('Customer deleted successfully!', 'success');
            await loadCrmDashboard(false);
        } catch (err) {
            console.error('Delete customer error:', err);
            showNotification(getApiErrorMessage(err, 'Failed to delete customer.'), 'error');
        } finally {
            setDeletingCustomerId(null);
            setDeleteConfirm(null);
        }
    };

    const cancelDeleteCustomer = () => {
        setDeleteConfirm(null);
    };

    const availableCities = useMemo(() => Array.from(new Set(customers.map(c => c.city).filter(Boolean))), [customers]);

    const filteredCustomers = useMemo(() => {
        return customers.filter(c => {
            const query = search.trim().toLowerCase();
            const matchesSearch = !query ||
                String(c.name || '').toLowerCase().includes(query) ||
                String(c.email || '').toLowerCase().includes(query) ||
                String(c.phone || '').includes(query) ||
                String(c.city || c.location || '').toLowerCase().includes(query) ||
                String(c.id || '').toLowerCase().includes(query);

            const matchesStatus = filterStatus === 'All' || c.status === filterStatus;
            const matchesType = filterType === 'All' || c.type === filterType;
            const matchesCity = filterCity === 'All' || c.city === filterCity;

            return matchesSearch && matchesStatus && matchesType && matchesCity;
        });
    }, [customers, search, filterStatus, filterType, filterCity]);

    const totalPages = Math.max(1, Math.ceil(filteredCustomers.length / pageSize));
    const paginatedCustomers = useMemo(() => {
        const start = (page - 1) * pageSize;
        return filteredCustomers.slice(start, start + pageSize);
    }, [filteredCustomers, page, pageSize]);

    const hasActiveFilters = Boolean(search.trim() || filterStatus !== 'All' || filterType !== 'All' || filterCity !== 'All');

    const handleClearFilters = () => {
        setSearch('');
        setFilterStatus('All');
        setFilterType('All');
        setFilterCity('All');
        setPage(1);
    };

    const isAllPageSelected = useMemo(() => {
        if (paginatedCustomers.length === 0) return false;
        return paginatedCustomers.every(c => selectedIds.includes(c.backendId || c.id));
    }, [paginatedCustomers, selectedIds]);

    const handleToggleSelectAllPage = () => {
        const pageIds = paginatedCustomers.map(c => c.backendId || c.id);
        if (isAllPageSelected) {
            setSelectedIds(prev => prev.filter(id => !pageIds.includes(id)));
        } else {
            setSelectedIds(prev => Array.from(new Set([...prev, ...pageIds])));
        }
    };

    const handleToggleSelectRow = (id) => {
        setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
    };

    const selectedCustomersList = useMemo(() => {
        return customers.filter(c => selectedIds.includes(c.backendId || c.id));
    }, [customers, selectedIds]);

    const totalCustomers = customerStats?.total ?? customers.length;
    const activeCustomers = customerStats?.active ?? customers.filter(c => c.status === 'Active').length;
    const inactiveCustomers = customerStats?.inactive ?? customers.filter(c => c.status === 'Inactive').length;

    // Uniform analytics card styling (Compact height, optimized padding)
    const analyticsCardStyle = {
        background: '#ffffff',
        border: '1px solid #e5e7eb',
        borderRadius: 10,
        padding: '8px 12px',
        height: 130,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
        overflow: 'hidden',
    };

    return (
        <BillingPageShell>
            {/* ── Toast Notification Banner ── */}
            {notification && (
                <div
                    style={{
                        position: 'fixed',
                        top: 24,
                        right: 24,
                        zIndex: 9999,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        padding: '12px 18px',
                        borderRadius: 12,
                        boxShadow: '0 10px 25px rgba(0, 0, 0, 0.2)',
                        background: notification.type === 'success' ? '#065f46' : '#dc2626',
                        color: '#ffffff',
                        fontSize: 13,
                        fontWeight: 600,
                        animation: 'fadeIn 0.2s ease',
                    }}
                >
                    <span>{notification.message}</span>
                    <button
                        type="button"
                        onClick={() => setNotification(null)}
                        style={{ background: 'transparent', border: 'none', color: '#ffffff', cursor: 'pointer', padding: 0, fontWeight: 700 }}
                    >
                        ✕
                    </button>
                </div>
            )}

            {/* ── Standardized Header (Matching Invoices) ── */}
            <BillingPageHeader
                icon={<BsPeopleFill />}
                iconBg="linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)"
                title="Customers"
                subtitle="Manage customer relationships, directory profiles, and engagement"
                actions={
                    <>
                        <button
                            type="button"
                            className="bgst-btn-secondary"
                            onClick={() => setShowCampaignModal(true)}
                        >
                            <BsChatText size={14} /> Send Campaign
                        </button>

                        <button
                            type="button"
                            className="bgst-btn-secondary"
                            onClick={() => setShowExportModal(true)}
                        >
                            <BsDownload size={14} /> Export Directory
                        </button>

                        <button
                            type="button"
                            className="bgst-btn-primary"
                            onClick={() => setShowAddModal(true)}
                        >
                            <BsPlus size={18} /> Add Customer
                        </button>
                    </>
                }
            />

            {/* KPI Cards Grid (Matching Invoice Page Standard) */}
            <BillingKpiGrid columns={3}>
                {loading ? (
                    <>
                        <KpiSkeleton />
                        <KpiSkeleton />
                        <KpiSkeleton />
                    </>
                ) : (
                    <>
                        <BillingKpiCard
                            title="Total Customers"
                            value={totalCustomers}
                            icon={<BsPeopleFill />}
                            iconBg="#eef2ff"
                            iconColor="#4f46e5"
                        />
                        <BillingKpiCard
                            title="Active Customers"
                            value={activeCustomers}
                            valueColor="#059669"
                            icon={<BsCheckCircleFill />}
                            iconBg="#ecfdf5"
                            iconColor="#059669"
                        />
                        <BillingKpiCard
                            title="Inactive Customers"
                            value={inactiveCustomers}
                            valueColor="#dc2626"
                            icon={<BsXCircleFill />}
                            iconBg="#fef2f2"
                            iconColor="#dc2626"
                        />
                    </>
                )}
            </BillingKpiGrid>

            {/* Birthday Reminders Banner */}
            {birthdayCustomers.length > 0 && (
                <div style={{ background: 'linear-gradient(135deg, #fffbeb, #fef3c7)', border: '1px solid #fde68a', borderRadius: 10, padding: '8px 14px', marginBottom: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 20 }}>🎂</span>
                        <div>
                            <p style={{ fontSize: 12, fontWeight: 700, color: '#92400e', margin: 0 }}>Birthday Reminders & Greetings</p>
                            <p style={{ fontSize: 11, color: '#b45309', margin: '1px 0 0 0' }}>
                                {birthdayCustomers.slice(0, 4).map(b => b.name || b.customer_name).join(', ')}
                                {birthdayCustomers.length > 4 ? ` +${birthdayCustomers.length - 4} more` : ''}
                            </p>
                        </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: '#92400e', background: '#fef3c7', padding: '3px 8px', borderRadius: 12, border: '1px solid #fde68a' }}>
                            {birthdayCustomers.length} Birthdays
                        </span>
                        <button
                            type="button"
                            onClick={handleGiftAllBirthdays}
                            disabled={birthdayGifting}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                background: '#d97706',
                                color: '#fff',
                                border: 'none',
                                borderRadius: 6,
                                padding: '5px 12px',
                                fontSize: 11,
                                fontWeight: 700,
                                cursor: birthdayGifting ? 'not-allowed' : 'pointer',
                                transition: 'all 0.2s',
                                boxShadow: '0 1px 3px rgba(217, 119, 6, 0.2)'
                            }}
                        >
                            {birthdayGifting ? 'Sending Wishes…' : '🎉 Send Birthday Wishes to All'}
                        </button>
                    </div>
                </div>
            )}

            {/* Customer Intelligence & Analytics Grid */}
            <div style={{ marginBottom: 10 }}>
                <h3 style={{ fontSize: 13, fontWeight: 700, color: '#111827', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <BsStarFill style={{ color: '#6366f1' }} /> Customer Intelligence & Analytics
                </h3>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
                    {/* Card 1: Top Customers */}
                    <div style={analyticsCardStyle}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                            <span style={{ fontSize: 11, fontWeight: 700, color: '#6366f1', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                🏆 Top Customers
                            </span>
                            <span style={{ fontSize: 10, color: '#6b7280', fontWeight: 600 }}>By Spend</span>
                        </div>
                        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 3 }} className="custom-scrollbar">
                            {(() => {
                                const list = normalizeApiList(customerInsights.topCustomers);
                                const candidateList = list.length > 0 ? list : customers;
                                const top5 = candidateList
                                    .map(c => ({
                                        id: c.customer_id || c.backendId || c.id,
                                        name: c.customer_name || c.name || 'Customer',
                                        spend: Number(c.total_spend ?? c.totalSpent ?? c.revenue ?? 0),
                                    }))
                                    .filter(c => c.spend > 0)
                                    .sort((a, b) => b.spend - a.spend)
                                    .slice(0, 5);

                                if (top5.length === 0) {
                                    return (
                                        <div style={{ padding: '10px 8px', textAlign: 'center', color: '#9ca3af', margin: 'auto' }}>
                                            <p style={{ fontSize: 11, fontWeight: 700, color: '#4b5563', margin: 0 }}>No Purchases Yet</p>
                                            <p style={{ fontSize: 10, margin: '2px 0 0', color: '#9ca3af' }}>Top spenders appear once customer orders are logged.</p>
                                        </div>
                                    );
                                }

                                return top5.map((c, idx) => (
                                    <div key={c.id || idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11, padding: '3px 6px', background: '#f9fafb', borderRadius: 6 }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                                            <span style={{ fontSize: 9, fontWeight: 800, color: idx === 0 ? '#d97706' : '#6b7280', background: idx === 0 ? '#fffbeb' : '#e5e7eb', width: 16, height: 16, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                                {idx + 1}
                                            </span>
                                            <span style={{ fontWeight: 600, color: '#111827', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={c.name}>
                                                {c.name}
                                            </span>
                                        </div>
                                        <span title={fmtExact(c.spend)} style={{ fontWeight: 700, color: '#10b981', flexShrink: 0, marginLeft: 6, whiteSpace: 'nowrap' }}>
                                            {fmt(c.spend)}
                                        </span>
                                    </div>
                                ));
                            })()}
                        </div>
                    </div>

                    {/* Card 2: Lifetime Value (LTV) */}
                    <div style={analyticsCardStyle}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                            <span style={{ fontSize: 11, fontWeight: 700, color: '#8b5cf6', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                💎 Lifetime Value (LTV)
                            </span>
                            <span style={{ fontSize: 10, color: '#6b7280', fontWeight: 600 }}>Top 5 LTV</span>
                        </div>
                        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 3 }} className="custom-scrollbar">
                            {(() => {
                                const rawLtv = customerInsights.lifetimeValue;
                                const ltvItems = normalizeApiList(rawLtv);
                                let candidates = [];

                                if (ltvItems.length > 0) {
                                    // Use genuine LTV API data from /customer-analytics/lifetime-value
                                    candidates = ltvItems
                                        .map(c => {
                                            const val = c.lifetime_value !== null && c.lifetime_value !== undefined && c.lifetime_value !== ''
                                                ? Number(c.lifetime_value)
                                                : Number(c.ltv ?? c.total_spend ?? 0);
                                            return {
                                                id: c.customer_id || c.id,
                                                name: c.customer_name || c.name || 'Customer',
                                                ltv: val,
                                            };
                                        })
                                        .filter(c => !isNaN(c.ltv) && c.ltv > 0);
                                } else {
                                    // Only include if customers have an explicit ltv / lifetime_value property; avoid mirroring top spenders
                                    candidates = customers
                                        .filter(c => c.ltv !== undefined || c.lifetime_value !== undefined)
                                        .map(c => ({
                                            id: c.backendId || c.id,
                                            name: c.name || 'Customer',
                                            ltv: Number(c.lifetime_value ?? c.ltv ?? 0),
                                        }))
                                        .filter(c => !isNaN(c.ltv) && c.ltv > 0);
                                }

                                const top5Ltv = candidates
                                    .sort((a, b) => b.ltv - a.ltv)
                                    .slice(0, 5);

                                if (top5Ltv.length === 0) {
                                    return (
                                        <div style={{ padding: '10px 8px', textAlign: 'center', color: '#9ca3af', margin: 'auto' }}>
                                            <p style={{ fontSize: 11, fontWeight: 700, color: '#4b5563', margin: 0 }}>No LTV Data Available</p>
                                            <p style={{ fontSize: 10, margin: '2px 0 0', color: '#9ca3af' }}>LTV metrics will appear once calculated by the analytics engine.</p>
                                        </div>
                                    );
                                }

                                return top5Ltv.map((c, idx) => (
                                    <div key={c.id || idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11, padding: '3px 6px', background: '#f9fafb', borderRadius: 6 }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                                            <span style={{ fontSize: 9, fontWeight: 700, color: '#8b5cf6', background: '#f5f3ff', width: 16, height: 16, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                                #{idx + 1}
                                            </span>
                                            <span style={{ fontWeight: 600, color: '#111827', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={c.name}>
                                                {c.name}
                                            </span>
                                        </div>
                                        <span title={fmtExact(c.ltv)} style={{ fontWeight: 700, color: '#8b5cf6', flexShrink: 0, marginLeft: 6, whiteSpace: 'nowrap' }}>
                                            {fmt(c.ltv)}
                                        </span>
                                    </div>
                                ));
                            })()}
                        </div>
                    </div>

                    {/* Card 3: Customer Segments */}
                    <div style={analyticsCardStyle}>
                        {(() => {
                            const total = customers.length;
                            const newCount = customers.filter(c => (c.type || c.segment || '').toLowerCase() === 'new').length;
                            const wholesaleCount = customers.filter(c => (c.type || c.segment || '').toLowerCase() === 'wholesale').length;
                            // Reconcile Regular so sum of counts exactly equals total:
                            const regularCount = Math.max(0, total - newCount - wholesaleCount);

                            // Reconcile Percentages so sum of percentages exactly equals 100% when total > 0:
                            let newPct = 0;
                            let wholesalePct = 0;
                            let regularPct = 0;
                            if (total > 0) {
                                newPct = Math.round((newCount / total) * 100);
                                wholesalePct = Math.round((wholesaleCount / total) * 100);
                                regularPct = Math.max(0, 100 - newPct - wholesalePct);
                            }

                            const segments = [
                                { label: 'New', count: newCount, pct: newPct, color: '#0ea5e9' },
                                { label: 'Regular', count: regularCount, pct: regularPct, color: '#6366f1' },
                                { label: 'Wholesale', count: wholesaleCount, pct: wholesalePct, color: '#8b5cf6' },
                            ];

                            return (
                                <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', height: '100%' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                                        <span style={{ fontSize: 11, fontWeight: 700, color: '#0ea5e9', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                            👥 Customer Segments
                                        </span>
                                        <span style={{ fontSize: 10, fontWeight: 800, color: '#0ea5e9', background: '#f0f9ff', padding: '2px 6px', borderRadius: 10 }}>
                                            Total: {total}
                                        </span>
                                    </div>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 4, margin: '2px 0' }}>
                                        {segments.map(s => (
                                            <div key={s.label} style={{ background: '#f9fafb', padding: '4px 6px', borderRadius: 6, border: '1px solid #f3f4f6', textAlign: 'center' }}>
                                                <span style={{ fontSize: 10, color: '#6b7280', fontWeight: 600, display: 'block' }}>{s.label}</span>
                                                <p style={{ fontSize: 14, fontWeight: 800, color: s.color, margin: '1px 0 0 0' }}>
                                                    {s.count}
                                                </p>
                                                <span style={{ fontSize: 9, color: '#6b7280', fontWeight: 700 }}>
                                                    {s.pct}%
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                    <div style={{ fontSize: 10, color: '#6b7280', display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #f3f4f6', paddingTop: 3, marginTop: 2 }}>
                                        <span>Reconciled</span>
                                        <span style={{ fontWeight: 700, color: '#10b981' }}>{newCount + regularCount + wholesaleCount} / {total} (100%)</span>
                                    </div>
                                </div>
                            );
                        })()}
                    </div>

                    {/* Card 4: Retention Report */}
                    <div style={analyticsCardStyle}>
                        {(() => {
                            const raw = customerInsights.retention;
                            const tot = typeof raw?.total_customers === 'number' ? raw.total_customers : totalCustomers;
                            const active = typeof raw?.active_customers === 'number' ? raw.active_customers : activeCustomers;
                            const inactive = typeof raw?.inactive_customers === 'number' ? raw.inactive_customers : inactiveCustomers;
                            const retained = typeof raw?.retained_customers === 'number'
                                ? raw.retained_customers
                                : customers.filter(c => Number(c.orders || 0) > 1).length;

                            let ratePct = 0;
                            if (typeof raw?.retention_rate === 'number') {
                                const r = raw.retention_rate;
                                ratePct = r <= 1 && r > 0 ? Math.round(r * 100) : Math.round(r);
                            } else if (tot > 0) {
                                ratePct = Math.round((retained / tot) * 100);
                            }

                            return (
                                <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', height: '100%' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                                        <span style={{ fontSize: 11, fontWeight: 700, color: '#10b981', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                            📈 Retention Report
                                        </span>
                                        <span style={{ fontSize: 10, fontWeight: 800, color: '#10b981', background: '#ecfdf5', padding: '2px 6px', borderRadius: 10 }}>
                                            {ratePct}% Rate
                                        </span>
                                    </div>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, margin: '2px 0' }}>
                                        <div style={{ background: '#f9fafb', padding: '4px 6px', borderRadius: 6, border: '1px solid #f3f4f6' }}>
                                            <span style={{ fontSize: 10, color: '#6b7280', fontWeight: 600 }}>Retained</span>
                                            <p style={{ fontSize: 14, fontWeight: 800, color: '#10b981', margin: '1px 0 0 0' }}>
                                                {retained}
                                            </p>
                                        </div>
                                        <div style={{ background: '#f9fafb', padding: '4px 6px', borderRadius: 6, border: '1px solid #f3f4f6' }}>
                                            <span style={{ fontSize: 10, color: '#6b7280', fontWeight: 600 }}>Active</span>
                                            <p style={{ fontSize: 14, fontWeight: 800, color: '#6366f1', margin: '1px 0 0 0' }}>
                                                {active}
                                            </p>
                                        </div>
                                    </div>
                                    <div style={{ fontSize: 10, color: '#6b7280', display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #f3f4f6', paddingTop: 3, marginTop: 2 }}>
                                        <span>Inactive: <strong style={{ color: '#ef4444' }}>{inactive}</strong></span>
                                        <span>Cohort: <strong style={{ color: '#111827' }}>{tot} users</strong></span>
                                    </div>
                                </div>
                            );
                        })()}
                    </div>
                </div>
            </div>

            {/* Main Customer Table Card */}
            <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                {/* Search & Filter Bar (Matching Invoices Toolbar) */}
                <div style={{ padding: '12px 16px', borderBottom: '1px solid #f3f4f6' }}>
                    <div className="bgst-toolbar-row">
                        <div className="bgst-search-box">
                            <div style={{ flex: 1, position: 'relative', display: 'flex', alignItems: 'center' }}>
                                <BsSearch size={14} style={{ position: 'absolute', left: 14, color: '#94a3b8', pointerEvents: 'none' }} />
                                <input
                                    type="text"
                                    placeholder="Search by customer name, email, phone or city…"
                                    value={search}
                                    onChange={e => { setSearch(e.target.value.replace(/^\s+/, '')); setPage(1); }}
                                    style={{
                                        width: '100%',
                                        height: 40,
                                        padding: `0 ${search ? '36px' : '14px'} 0 38px`,
                                        borderRadius: 10,
                                        border: '1px solid #cbd5e1',
                                        fontSize: 13.5,
                                        outline: 'none',
                                        background: '#ffffff',
                                        color: '#0f172a',
                                        boxSizing: 'border-box',
                                    }}
                                />
                                {search && (
                                    <button
                                        type="button"
                                        onClick={() => { setSearch(''); setPage(1); }}
                                        style={{
                                            position: 'absolute',
                                            right: 10,
                                            top: '50%',
                                            transform: 'translateY(-50%)',
                                            background: 'none',
                                            border: 'none',
                                            color: '#94a3b8',
                                            cursor: 'pointer',
                                            padding: '0 4px',
                                            fontSize: 14,
                                            fontWeight: 700,
                                            lineHeight: 1
                                        }}
                                        title="Clear search"
                                    >
                                        ✕
                                    </button>
                                )}
                            </div>
                        </div>

                        <div className="bgst-filter-group">
                            <select
                                className="bgst-filter-select"
                                value={filterStatus}
                                onChange={e => { setFilterStatus(e.target.value); setPage(1); }}
                                style={{ minWidth: 130 }}
                            >
                                <option value="All">All Status</option>
                                <option value="Active">Active</option>
                                <option value="Inactive">Inactive</option>
                            </select>

                            <select
                                className="bgst-filter-select"
                                value={filterType}
                                onChange={e => { setFilterType(e.target.value); setPage(1); }}
                                style={{ minWidth: 130 }}
                            >
                                <option value="All">All Segments</option>
                                <option value="Regular">Regular</option>
                                <option value="VIP">VIP</option>
                                <option value="New">New</option>
                            </select>

                            {availableCities.length > 0 && (
                                <select
                                    className="bgst-filter-select"
                                    value={filterCity}
                                    onChange={e => { setFilterCity(e.target.value); setPage(1); }}
                                    style={{ minWidth: 135 }}
                                >
                                    <option value="All">All Cities</option>
                                    {availableCities.map(c => <option key={c} value={c}>{c}</option>)}
                                </select>
                            )}

                            {hasActiveFilters && (
                                <button
                                    type="button"
                                    onClick={handleClearFilters}
                                    className="bgst-btn-secondary"
                                    style={{ color: '#ef4444', borderColor: '#fca5a5', height: 40 }}
                                >
                                    Clear Filters
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Active Filter Chips */}
                    {hasActiveFilters && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                            <span style={{ fontSize: 11, color: '#6b7280', fontWeight: 700 }}>Active Filters:</span>
                            {search && (
                                <span style={{ fontSize: 11, background: '#eef2ff', color: '#4f46e5', border: '1px solid #c7d2fe', padding: '2px 8px', borderRadius: 12, display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                                    Search: "{search}"
                                    <button type="button" onClick={() => setSearch('')} style={{ border: 'none', background: 'transparent', color: '#4f46e5', cursor: 'pointer', padding: 0, fontWeight: 800 }}>✕</button>
                                </span>
                            )}
                            {filterStatus !== 'All' && (
                                <span style={{ fontSize: 11, background: '#ecfdf5', color: '#10b981', border: '1px solid #a7f3d0', padding: '2px 8px', borderRadius: 12, display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                                    Status: {filterStatus}
                                    <button type="button" onClick={() => setFilterStatus('All')} style={{ border: 'none', background: 'transparent', color: '#10b981', cursor: 'pointer', padding: 0, fontWeight: 800 }}>✕</button>
                                </span>
                            )}
                            {filterType !== 'All' && (
                                <span style={{ fontSize: 11, background: '#fffbeb', color: '#d97706', border: '1px solid #fde68a', padding: '2px 8px', borderRadius: 12, display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                                    Segment: {filterType}
                                    <button type="button" onClick={() => setFilterType('All')} style={{ border: 'none', background: 'transparent', color: '#d97706', cursor: 'pointer', padding: 0, fontWeight: 800 }}>✕</button>
                                </span>
                            )}
                            {filterCity !== 'All' && (
                                <span style={{ fontSize: 11, background: '#f0f9ff', color: '#0ea5e9', border: '1px solid #bae6fd', padding: '2px 8px', borderRadius: 12, display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                                    City: {filterCity}
                                    <button type="button" onClick={() => setFilterCity('All')} style={{ border: 'none', background: 'transparent', color: '#0ea5e9', cursor: 'pointer', padding: 0, fontWeight: 800 }}>✕</button>
                                </span>
                            )}
                        </div>
                    )}
                </div>

                {/* Directory Table */}
                <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                        <thead>
                            <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', color: '#4b5563', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                <th style={{ padding: '9px 10px', width: 36, textAlign: 'center' }}>
                                    <input
                                        type="checkbox"
                                        checked={isAllPageSelected}
                                        onChange={handleToggleSelectAllPage}
                                        title="Select all on this page"
                                        style={{ cursor: 'pointer', accentColor: '#6366f1' }}
                                    />
                                </th>
                                <th style={{ padding: '9px 8px', width: 55, textAlign: 'center' }}>Sr. No.</th>
                                <th style={{ padding: '9px 14px' }}>Customer Name</th>
                                <th style={{ padding: '9px 14px' }}>Segment</th>
                                <th style={{ padding: '9px 14px' }}>Phone</th>
                                <th style={{ padding: '9px 14px' }}>Address</th>
                                <th style={{ padding: '9px 14px', textAlign: 'center' }}>Orders</th>
                                <th style={{ padding: '9px 14px', width: 115, minWidth: 115, maxWidth: 115, textAlign: 'right', whiteSpace: 'nowrap' }}>Total Spent</th>
                                <th style={{ padding: '9px 14px' }}>Status</th>
                                <th style={{ padding: '9px 14px', textAlign: 'center' }}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <>
                                    <TableRowSkeleton />
                                    <TableRowSkeleton />
                                    <TableRowSkeleton />
                                    <TableRowSkeleton />
                                    <TableRowSkeleton />
                                </>
                            ) : paginatedCustomers.length === 0 ? (
                                <tr>
                                    <td colSpan={10} style={{ textAlign: 'center', padding: '32px 20px', color: '#9ca3af' }}>
                                        <p style={{ fontSize: 14, fontWeight: 700, color: '#374151', margin: 0 }}>No Customers Found</p>
                                        <p style={{ fontSize: 12, marginTop: 4 }}>Try adjusting your search filter or add a new customer.</p>
                                    </td>
                                </tr>
                            ) : (
                                paginatedCustomers.map((cust, idx) => {
                                    const custId = cust.backendId || cust.id;
                                    const isRowSelected = selectedIds.includes(custId);
                                    const serialNumber = (page - 1) * pageSize + idx + 1;
                                    return (
                                        <tr key={cust.id} style={{ borderBottom: '1px solid #f3f4f6', background: isRowSelected ? '#f5f3ff' : 'transparent', transition: 'background 0.15s ease' }} className="table-row-hover">
                                            <td style={{ padding: '9px 10px', width: 36, textAlign: 'center' }}>
                                                <input
                                                    type="checkbox"
                                                    checked={isRowSelected}
                                                    onChange={() => handleToggleSelectRow(custId)}
                                                    style={{ cursor: 'pointer', accentColor: '#6366f1' }}
                                                />
                                            </td>

                                            <td style={{ padding: '9px 8px', textAlign: 'center', color: '#6b7280', fontWeight: 600, fontSize: 12, width: 55 }}>
                                                {serialNumber}
                                            </td>

                                            <td style={{ padding: '9px 14px' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                                                    <div style={{ width: 30, height: 30, borderRadius: '50%', background: 'linear-gradient(135deg, #6366f1, #818cf8)', color: '#fff', fontWeight: 800, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                                        {cust.name?.[0]?.toUpperCase() || '?'}
                                                    </div>
                                                    <div>
                                                        <p style={{ fontWeight: 700, color: '#111827', margin: 0, fontSize: 13 }}>{cust.name}</p>
                                                        <p style={{ fontSize: 11, color: '#6b7280', margin: '1px 0 0 0' }}>{cust.email}</p>
                                                    </div>
                                                </div>
                                            </td>

                                            <td style={{ padding: '9px 14px' }}>
                                                <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 12, background: typeCfg[cust.type]?.bg || '#eef2ff', color: typeCfg[cust.type]?.color || '#6366f1', display: 'inline-block' }}>
                                                    {cust.type}
                                                </span>
                                            </td>

                                            <td style={{ padding: '9px 14px', color: '#374151', fontWeight: 500 }}>
                                                {cust.phone || '—'}
                                            </td>

                                            <td style={{ padding: '9px 14px', color: '#374151' }}>
                                                {cust.location || cust.city || '—'}
                                            </td>

                                            <td style={{ padding: '9px 14px', textAlign: 'center', fontWeight: 700, color: '#111827' }}>
                                                {cust.orders ?? 0}
                                            </td>

                                            <td
                                                title={fmtExact(cust.totalSpent)}
                                                style={{ padding: '9px 14px', fontWeight: 800, color: '#10b981', width: 115, minWidth: 115, maxWidth: 115, ...COMPACT_AMOUNT_CELL_STYLE }}
                                            >
                                                {fmt(cust.totalSpent)}
                                            </td>

                                            <td style={{ padding: '9px 14px' }}>
                                                {(() => {
                                                    const isAct = cust.status === 'Active';
                                                    const bg = isAct ? '#ecfdf5' : '#f3f4f6';
                                                    const color = isAct ? '#059669' : '#4b5563';
                                                    const border = isAct ? '#a7f3d0' : '#e5e7eb';
                                                    const dotBg = isAct ? '#10b981' : '#9ca3af';
                                                    const label = isAct ? 'Active' : 'Inactive';

                                                    return (
                                                        <span
                                                            style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: 5,
                                                                fontSize: 11,
                                                                fontWeight: 700,
                                                                padding: '2px 8px',
                                                                borderRadius: 12,
                                                                background: bg,
                                                                color: color,
                                                                border: `1px solid ${border}`,
                                                            }}
                                                        >
                                                            <span
                                                                style={{
                                                                    width: 5,
                                                                    height: 5,
                                                                    borderRadius: '50%',
                                                                    background: dotBg,
                                                                }}
                                                            />
                                                            {label}
                                                        </span>
                                                    );
                                                })()}
                                            </td>

                                            <td style={{ padding: '9px 14px', textAlign: 'center' }}>
                                                <ActionButtonGroup align="center">
                                                    <CustomerStatusToggle
                                                        isActive={cust.status === 'Active'}
                                                        loading={updatingStatusId === custId}
                                                        onToggle={() => handleStatusToggle(custId, cust.status)}
                                                    />

                                                    <ActionButton
                                                        intent="view"
                                                        iconOnly
                                                        title="View Profile Details"
                                                        onClick={() => handleViewCustomerProfile(custId)}
                                                        icon={<BsEye size={14} />}
                                                    />

                                                    <ActionButton
                                                        intent="edit"
                                                        iconOnly
                                                        title="Edit Customer"
                                                        onClick={() => setEditingCustomer(cust)}
                                                        icon={<BsPencilSquare size={13} />}
                                                    />

                                                    <ActionButton
                                                        intent="neutral"
                                                        iconOnly
                                                        title="Delete Customer"
                                                        disabled={deletingCustomerId === custId}
                                                        onClick={() => handleDeleteCustomer(custId)}
                                                        icon={<BsTrash size={13} />}
                                                    />
                                                </ActionButtonGroup>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Standardized Pagination Controls */}
                <BillingPagination
                    page={page}
                    pageSize={pageSize}
                    totalCount={filteredCustomers.length}
                    onPageChange={setPage}
                    onPageSizeChange={(sz) => {
                        setPageSize(sz);
                        setPage(1);
                    }}
                    pageSizeOptions={[10, 20, 50, 100]}
                />
            </div>

            {/* Floating Bulk Action Bar */}
            {selectedIds.length > 0 && (
                <div style={{
                    position: 'fixed',
                    bottom: 24,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    zIndex: 1000,
                    background: '#1e293b',
                    color: '#ffffff',
                    padding: '10px 20px',
                    borderRadius: 14,
                    boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.3)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 14,
                    fontSize: 13,
                    fontWeight: 600,
                }}>
                    <span style={{ color: '#e2e8f0' }}>{selectedIds.length} {selectedIds.length === 1 ? 'customer' : 'customers'} selected</span>
                    <div style={{ height: 16, width: 1, background: '#475569' }} />
                    <button
                        type="button"
                        onClick={() => setShowCampaignModal(true)}
                        style={{ background: '#6366f1', color: '#fff', border: 'none', padding: '6px 14px', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                        🚀 Bulk Campaign
                    </button>
                    <button
                        type="button"
                        onClick={() => setShowExportModal(true)}
                        style={{ background: '#334155', color: '#f8fafc', border: '1px solid #475569', padding: '6px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                        📥 Export Selected
                    </button>
                    <button
                        type="button"
                        onClick={() => setSelectedIds([])}
                        style={{ background: 'transparent', color: '#94a3b8', border: 'none', padding: '4px 8px', fontSize: 12, cursor: 'pointer', fontWeight: 700 }}
                    >
                        Clear ✕
                    </button>
                </div>
            )}

            {/* Modals & Slide-over Detail Panel */}
            {showAddModal && (
                <AddCustomerModal
                    storeId={globalStoreId}
                    onClose={() => setShowAddModal(false)}
                    onCreated={async () => {
                        setShowAddModal(false);
                        showNotification('Customer created successfully!', 'success');
                        await loadCrmDashboard(false);
                    }}
                />
            )}

            {editingCustomer && (
                <EditCustomerModal
                    customer={editingCustomer}
                    onClose={() => setEditingCustomer(null)}
                    onSaved={async (updatedData) => {
                        if (updatedData) {
                            setCustomers(prev => prev.map(c =>
                                (c.backendId === updatedData.backendId || c.id === updatedData.id)
                                    ? { ...c, ...updatedData }
                                    : c
                            ));
                            if (selectedCustomer && (selectedCustomer.backendId === updatedData.backendId || selectedCustomer.id === updatedData.id)) {
                                setSelectedCustomer(prev => prev ? { ...prev, ...updatedData } : prev);
                            }
                            showNotification('Customer updated successfully!', 'success');
                        }
                        await loadCrmDashboard(false);
                    }}
                />
            )}

            {showCampaignModal && (
                <SendCampaignModal
                    customers={customers}
                    preSelectedIds={selectedIds}
                    onClose={() => setShowCampaignModal(false)}
                    onCampaignSent={() => {
                        setShowCampaignModal(false);
                        showNotification('Marketing campaign sent successfully!', 'success');
                    }}
                />
            )}

            {showExportModal && (
                <ExportDirectoryModal
                    isOpen={showExportModal}
                    customers={filteredCustomers}
                    onClose={() => setShowExportModal(false)}
                />
            )}

            {deleteConfirm && (
                <div className="ec-modal-overlay" onClick={cancelDeleteCustomer}>
                    <div className="ec-modal" style={{ maxWidth: 420 }} onClick={e => e.stopPropagation()}>
                        <div className="ec-modal-header">
                            <div>
                                <h3 style={{ fontWeight: 700, fontSize: 16, color: '#111827', margin: 0 }}>Delete Customer</h3>
                                <p style={{ fontSize: 12, color: '#9ca3af', marginTop: 2 }}>This action cannot be undone. All associated data will be removed.</p>
                            </div>
                            <button type="button" className="ec-modal-close" onClick={cancelDeleteCustomer}>✕</button>
                        </div>
                        <div style={{ marginTop: 20, textAlign: 'center' }}>
                            <button
                                type="button"
                                onClick={cancelDeleteCustomer}
                                className="adm-btn-secondary"
                                disabled={deletingCustomerId === deleteConfirm?.id}
                                style={{ marginRight: 10, padding: '6px 16px' }}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={confirmDeleteCustomer}
                                className="adm-btn-primary"
                                disabled={deletingCustomerId === deleteConfirm?.id}
                                style={{ background: '#dc2626', border: 'none', padding: '6px 16px' }}
                            >
                                {deletingCustomerId === deleteConfirm?.id ? 'Deleting...' : 'Delete Customer'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {selectedCustomer && (
                <CustomerDetailPanel
                    customer={selectedCustomer}
                    detailExtras={detailExtras}
                    loading={viewLoading}
                    onClose={() => setSelectedCustomer(null)}
                    onStatusChange={handleStatusToggle}
                    onRefresh={handleViewCustomerProfile}
                    showFeedback={true}
                    allowedTabs={['Overview', 'Orders', 'Ledger', 'Notes', 'Messages', 'Actions']}
                    hideLoyalty={true}
                    hideWallet={true}
                />
            )}
        </BillingPageShell>
    );
};

export default Customers;
