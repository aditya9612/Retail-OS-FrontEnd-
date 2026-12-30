import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import { BsArrowRepeat, BsChatSquareText, BsClockHistory, BsMegaphone, BsSend } from 'react-icons/bs';
import apiClient from '../../api/axios';
import { useStore } from '../../context/StoreContext';
import { getCustomers, sendCampaign } from '../../services/customer';
import { extractApiValidation, FieldError } from '../../utils/formValidation';
import {
    Button,
    FormField,
    InlineAlert,
    PageContainer,
    PageHeader,
    SearchInput,
    SectionCard,
    StatusBadge,
    TabGroup,
    TextareaInput,
} from '../../components/ui';

const normalizeCustomers = (res) => {
    if (Array.isArray(res)) return res;
    if (Array.isArray(res?.items)) return res.items;
    if (Array.isArray(res?.customers)) return res.customers;
    if (Array.isArray(res?.data?.items)) return res.data.items;
    if (Array.isArray(res?.data)) return res.data;
    return [];
};

const normalizeCommunications = (res) => {
    const raw = res?.data?.data ?? res?.data ?? res;
    const list = Array.isArray(raw) ? raw : (Array.isArray(raw?.items) ? raw.items : []);
    return list.filter((item) => String(item?.channel || '').toLowerCase() === 'sms');
};

const extractErr = (err, fallback) => {
    const detail = err?.response?.data?.detail;
    if (typeof detail === 'string' && detail.trim()) return detail;
    if (Array.isArray(detail) && detail.length > 0) {
        return detail.map((d) => d?.msg || JSON.stringify(d)).join(', ');
    }
    return err?.response?.data?.message || err?.message || fallback;
};

const SmsPage = () => {
    const { selectedStoreId } = useStore();
    const [activeTab, setActiveTab] = useState('campaign');

    // SMS Campaign state (GET /api/v1/customers + POST /api/v1/customers/campaigns/send)
    const [customers, setCustomers] = useState([]);
    const [custLoading, setCustLoading] = useState(false);
    const [custError, setCustError] = useState('');
    const [search, setSearch] = useState('');
    const [selectedIds, setSelectedIds] = useState([]);
    const [message, setMessage] = useState('');
    const [sending, setSending] = useState(false);
    const [sendResult, setSendResult] = useState(null);
    const [sendFieldErrors, setSendFieldErrors] = useState({});

    // SMS History state (GET /api/v1/customers/communications)
    const [history, setHistory] = useState([]);
    const [histLoading, setHistLoading] = useState(false);
    const [histError, setHistError] = useState('');
    const [histPage, setHistPage] = useState(1);

    const loadCustomers = useCallback(async () => {
        setCustLoading(true);
        setCustError('');
        try {
            const res = await getCustomers({
                ...(selectedStoreId ? { store_id: Number(selectedStoreId) } : {}),
                search: search.trim() || undefined,
                page: 1,
                page_size: 50,
            });
            setCustomers(normalizeCustomers(res));
        } catch (err) {
            setCustError(extractErr(err, 'Failed to load customers for SMS broadcast.'));
        } finally {
            setCustLoading(false);
        }
    }, [selectedStoreId, search]);

    const loadHistory = useCallback(async () => {
        setHistLoading(true);
        setHistError('');
        try {
            const res = await apiClient.get('/api/v1/customers/communications', {
                params: { page: histPage, page_size: 50 },
            });
            setHistory(normalizeCommunications(res));
        } catch (err) {
            setHistError(extractErr(err, 'Failed to load SMS communication history.'));
        } finally {
            setHistLoading(false);
        }
    }, [histPage]);

    useEffect(() => {
        if (activeTab === 'campaign') {
            loadCustomers();
        } else {
            loadHistory();
        }
    }, [activeTab, loadCustomers, loadHistory]);

    const selectableCustomers = useMemo(
        () => customers.filter((c) => c?.id != null),
        [customers]
    );

    const toggleCustomer = (id) => {
        setSelectedIds((prev) => {
            const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
            if (next.length > 0) {
                setSendFieldErrors((e) => (e.recipients ? { ...e, recipients: '' } : e));
            }
            return next;
        });
    };

    const toggleSelectAll = () => {
        if (selectedIds.length === selectableCustomers.length && selectableCustomers.length > 0) {
            setSelectedIds([]);
        } else {
            setSelectedIds(selectableCustomers.map((c) => Number(c.id)));
            setSendFieldErrors((e) => (e.recipients ? { ...e, recipients: '' } : e));
        }
    };

    const handleSendSmsCampaign = async (e) => {
        e.preventDefault();
        if (sending) return;
        const cleanMsg = message.trim();
        const errs = {};
        if (selectedIds.length === 0) {
            errs.recipients = 'Select at least one recipient customer.';
        }
        if (!cleanMsg) {
            errs.message = 'SMS message is required.';
        } else if (cleanMsg.length < 5) {
            errs.message = 'SMS message must be at least 5 characters.';
        }
        if (Object.keys(errs).length > 0) {
            setSendFieldErrors(errs);
            return;
        }
        setSending(true);
        setSendFieldErrors({});
        setSendResult(null);
        try {
            const res = await sendCampaign({
                channel: 'sms',
                customer_ids: selectedIds,
                communication_type: 'campaign',
                message: cleanMsg,
            });
            setSendResult(res);
            toast.success(res?.message || 'SMS campaign processed.');
            setMessage('');
            setSelectedIds([]);
        } catch (err) {
            const parsed = extractApiValidation(err, 'Failed to send SMS campaign.');
            if (parsed.hasFieldErrors) {
                setSendFieldErrors(parsed.fieldErrors);
            } else {
                toast.error(parsed.message);
            }
        } finally {
            setSending(false);
        }
    };

    return (
        <PageContainer>
            <PageHeader
                icon={<BsChatSquareText />}
                title="SMS Communication Channel"
                subtitle="Send SMS broadcasts and review SMS communication history"
                actions={
                    <Button
                        variant="secondary"
                        onClick={activeTab === 'campaign' ? loadCustomers : loadHistory}
                        loading={custLoading || histLoading}
                        icon={<BsArrowRepeat size={14} />}
                    >
                        Refresh
                    </Button>
                }
            />

            <TabGroup
                activeTab={activeTab}
                onChange={setActiveTab}
                tabs={[
                    { id: 'campaign', label: 'SMS Campaign', icon: <BsMegaphone size={14} /> },
                    { id: 'history', label: 'SMS History', icon: <BsClockHistory size={14} /> },
                ]}
            />

            {activeTab === 'campaign' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
                    <SectionCard title={`Recipients (${selectedIds.length} selected)`}>
                        <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                            <div style={{ flex: 1, minWidth: 200 }}>
                                <SearchInput
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    onClear={() => setSearch('')}
                                    placeholder="Search customer name or phone…"
                                />
                            </div>
                            <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={toggleSelectAll}
                                disabled={selectableCustomers.length === 0}
                            >
                                {selectedIds.length === selectableCustomers.length && selectableCustomers.length > 0
                                    ? 'Clear All'
                                    : 'Select All'}
                            </Button>
                        </div>

                        {custError && <InlineAlert variant="error" message={custError} />}

                        {custLoading ? (
                            <div style={{ padding: 24, textAlign: 'center', color: '#64748b', fontSize: 13 }}>
                                Loading customers…
                            </div>
                        ) : selectableCustomers.length === 0 ? (
                            <div style={{ padding: 24, textAlign: 'center', color: '#64748b', fontSize: 13 }}>
                                No customers available for the current store filter.
                            </div>
                        ) : (
                            <div style={{ maxHeight: 340, overflowY: 'auto', border: `1px solid ${sendFieldErrors.recipients ? '#ef4444' : '#e2e8f0'}`, borderRadius: 10 }}>
                                {selectableCustomers.map((c) => {
                                    const checked = selectedIds.includes(Number(c.id));
                                    return (
                                        <label
                                            key={c.id}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                gap: 10,
                                                padding: '9px 12px',
                                                borderBottom: '1px solid #f1f5f9',
                                                cursor: 'pointer',
                                                background: checked ? '#eef2ff' : '#ffffff',
                                                fontSize: 13,
                                            }}
                                        >
                                            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={() => toggleCustomer(Number(c.id))}
                                                />
                                                <strong>{c.name || c.full_name || `Customer #${c.id}`}</strong>
                                            </span>
                                            <span style={{ color: '#64748b', fontSize: 12 }}>
                                                {c.phone || c.mobile || 'No phone'}
                                            </span>
                                        </label>
                                    );
                                })}
                            </div>
                        )}
                    </SectionCard>

                    <SectionCard title="Compose SMS Broadcast">
                        <form onSubmit={handleSendSmsCampaign} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                            <FieldError error={sendFieldErrors.recipients} />
                            <FormField label="SMS Message" required error={sendFieldErrors.message} hint="Minimum 5 characters (max 5000).">
                                <TextareaInput
                                    rows={5}
                                    hasError={Boolean(sendFieldErrors.message)}
                                    value={message}
                                    onChange={(e) => {
                                        setMessage(e.target.value);
                                        setSendFieldErrors((prev) => ({ ...prev, message: '' }));
                                    }}
                                    placeholder="Write SMS campaign message…"
                                    maxLength={5000}
                                />
                            </FormField>

                            {sendResult && (
                                <InlineAlert
                                    variant="success"
                                    message={`${sendResult.message || 'SMS campaign complete.'} (Sent: ${sendResult.sent_count ?? 0}, Failed: ${sendResult.failed_count ?? 0})`}
                                />
                            )}

                            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                                <Button
                                    type="submit"
                                    variant="primary"
                                    loading={sending}
                                    disabled={sending}
                                    icon={<BsSend size={13} />}
                                >
                                    {sending ? 'Sending SMS…' : `Send SMS (${selectedIds.length})`}
                                </Button>
                            </div>
                        </form>
                    </SectionCard>
                </div>
            )}

            {activeTab === 'history' && (
                <SectionCard title="SMS Communication Log">
                    {histError && <InlineAlert variant="error" message={histError} />}

                    {histLoading ? (
                        <div style={{ padding: 24, textAlign: 'center', color: '#64748b', fontSize: 13 }}>
                            Loading SMS communication logs…
                        </div>
                    ) : history.length === 0 ? (
                        <div style={{ padding: 24, textAlign: 'center', color: '#64748b', fontSize: 13 }}>
                            No SMS communication records found on this page.
                        </div>
                    ) : (
                        <div style={{ overflowX: 'auto' }}>
                            <table className="dashboard-table" style={{ width: '100%' }}>
                                <thead>
                                    <tr>
                                        <th>Customer ID</th>
                                        <th>Type</th>
                                        <th>Message</th>
                                        <th>Status</th>
                                        <th>Sent At</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {history.map((row) => (
                                        <tr key={row.id}>
                                            <td>#{row.customer_id}</td>
                                            <td>{row.communication_type || '—'}</td>
                                            <td style={{ maxWidth: 380 }}>{row.message}</td>
                                            <td>
                                                <StatusBadge
                                                    variant={
                                                        String(row.delivery_status || row.status).toLowerCase() === 'failed'
                                                            ? 'danger'
                                                            : 'success'
                                                    }
                                                    label={String(row.delivery_status || row.status || 'sent').toUpperCase()}
                                                />
                                            </td>
                                            <td>
                                                {row.sent_at || row.created_at
                                                    ? new Date(row.sent_at || row.created_at).toLocaleString('en-IN')
                                                    : '—'}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
                        <Button
                            variant="secondary"
                            size="sm"
                            disabled={histPage <= 1 || histLoading}
                            onClick={() => setHistPage((p) => Math.max(1, p - 1))}
                        >
                            Previous
                        </Button>
                        <Button
                            variant="secondary"
                            size="sm"
                            disabled={histLoading}
                            onClick={() => setHistPage((p) => p + 1)}
                        >
                            Next Page
                        </Button>
                    </div>
                </SectionCard>
            )}
        </PageContainer>
    );
};

export default SmsPage;
