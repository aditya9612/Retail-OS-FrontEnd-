import './WhatsAppCampaignsPage.css';
import { useNavigate } from 'react-router-dom';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { toast } from 'react-toastify';
import {
    BsMegaphone,
    BsSend,
    BsCheckCircleFill,
    BsExclamationTriangle,
    BsPeople,
    BsChatLeftText,
    BsPlug,
    BsX,
    BsCurrencyRupee,
} from 'react-icons/bs';
import {
    PageContainer,
    PageHeader,
    KpiGrid,
    KpiCard,
    SectionCard,
    SearchInput,
    StatusBadge,
    Pagination,
} from '../../components/Common/PageComponents';
import { useStore } from '../../context/StoreContext';
import { extractApiError } from '../../services/api';
import { getCustomers, getCommunications } from '../../services/customer';
import {
    getWhatsAppSettings,
    getWhatsAppLogs,
    sendWhatsAppCampaign,
    testWhatsAppConnection,
    getNotificationTemplates,
    getKhataPendingCustomers,
    sendKhataReminder,
    broadcastKhataReminders,
} from '../../services/whatsappService';

const formatDateTime = (value) => {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
};

const normalizeList = (res) => {
    if (Array.isArray(res)) return res;
    if (Array.isArray(res?.items)) return res.items;
    if (Array.isArray(res?.data)) return res.data;
    return [];
};

const statusVariant = (status) => {
    const value = String(status || '').toLowerCase();
    if (['sent', 'delivered', 'read', 'success', 'paid'].includes(value)) return 'success';
    if (['failed', 'error', 'disputed'].includes(value)) return 'danger';
    if (['pending', 'queued', 'promised', 'reminder_sent'].includes(value)) return 'warning';
    return 'neutral';
};

const WhatsAppCampaignsPage = () => {
    const navigate = useNavigate();
    const { selectedStoreId } = useStore();

    const [activeTab, setActiveTab] = useState('communications');
    const [loading, setLoading] = useState(true);

    // Core datasets
    const [settings, setSettings] = useState(null);
    const [settingsError, setSettingsError] = useState('');
    const [customers, setCustomers] = useState([]);
    const [communications, setCommunications] = useState([]);
    const [logs, setLogs] = useState([]);
    const [logsTotal, setLogsTotal] = useState(0);
    const [logsPage, setLogsPage] = useState(1);
    const [logsPageSize, setLogsPageSize] = useState(10);
    const [templates, setTemplates] = useState([]);
    const [khataPending, setKhataPending] = useState([]);

    // Filters
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [commPage, setCommPage] = useState(1);
    const [commPageSize, setCommPageSize] = useState(10);

    // Campaign Modal state
    const [showCampaignModal, setShowCampaignModal] = useState(false);
    const [campaignChannel, setCampaignChannel] = useState('whatsapp');
    const [campaignType, setCampaignType] = useState('PROMOTIONAL');
    const [segmentFilter, setSegmentFilter] = useState('all');
    const [onlyOptIn, setOnlyOptIn] = useState(false);
    const [selectedCustomerIds, setSelectedCustomerIds] = useState([]);
    const [campaignMessage, setCampaignMessage] = useState('');
    const [sendingCampaign, setSendingCampaign] = useState(false);

    // Test Connection Modal state
    const [showTestModal, setShowTestModal] = useState(false);
    const [testPhone, setTestPhone] = useState('');
    const [testTemplate, setTestTemplate] = useState('');
    const [testingConnection, setTestingConnection] = useState(false);

    // Khata broadcast state
    const [khataMinBalance, setKhataMinBalance] = useState(100);
    const [sendingKhataId, setSendingKhataId] = useState(null);
    const [broadcastingKhata, setBroadcastingKhata] = useState(false);

    const loadAllData = useCallback(async (silent = false) => {
        if (!silent) setLoading(true);

        try {
            const [
                settingsRes,
                customersRes,
                commsRes,
                logsRes,
                templatesRes,
                khataRes,
            ] = await Promise.allSettled([
                getWhatsAppSettings(selectedStoreId || null),
                getCustomers({ page: 1, page_size: 100 }),
                getCommunications({ page: 1, page_size: 100 }),
                getWhatsAppLogs({
                    page: logsPage,
                    page_size: logsPageSize,
                    ...(statusFilter ? { status: statusFilter } : {}),
                    ...(searchTerm && activeTab === 'logs' ? { phone: searchTerm } : {}),
                }),
                getNotificationTemplates({ channel: 'whatsapp' }),
                getKhataPendingCustomers(),
            ]);

            if (settingsRes.status === 'fulfilled') {
                setSettings(settingsRes.value);
                setSettingsError('');
            } else {
                setSettings(null);
                setSettingsError(extractApiError(settingsRes.reason, 'WhatsApp settings unavailable'));
            }

            if (customersRes.status === 'fulfilled') {
                setCustomers(normalizeList(customersRes.value));
            }

            if (commsRes.status === 'fulfilled') {
                setCommunications(normalizeList(commsRes.value));
            }

            if (logsRes.status === 'fulfilled') {
                const logData = logsRes.value;
                setLogs(normalizeList(logData));
                setLogsTotal(Number(logData?.total ?? normalizeList(logData).length) || 0);
            }

            if (templatesRes.status === 'fulfilled') {
                setTemplates(normalizeList(templatesRes.value));
            }

            if (khataRes.status === 'fulfilled') {
                setKhataPending(normalizeList(khataRes.value));
            }
        } catch (err) {
            if (!silent) {
                toast.error(extractApiError(err, 'Failed to load WhatsApp campaign data.'));
            }
        } finally {
            setLoading(false);
        }
    }, [selectedStoreId, logsPage, logsPageSize, statusFilter, searchTerm, activeTab]);

    useEffect(() => {
        loadAllData(false);
    }, [loadAllData]);

    // Auto-refresh campaigns, delivery logs and Khata status in the background
    useEffect(() => {
        const refreshSilently = () => {
            if (document.visibilityState === 'visible') {
                loadAllData(true);
            }
        };
        const intervalId = setInterval(refreshSilently, 15000);
        document.addEventListener('visibilitychange', refreshSilently);
        return () => {
            clearInterval(intervalId);
            document.removeEventListener('visibilitychange', refreshSilently);
        };
    }, [loadAllData]);

    const customerMap = useMemo(() => {
        const map = new Map();
        customers.forEach((c) => {
            if (c?.id != null) map.set(Number(c.id), c);
        });
        return map;
    }, [customers]);

    const whatsappComms = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        return communications.filter((item) => {
            const ch = String(item.channel || '').toLowerCase();
            if (ch && ch !== 'whatsapp' && activeTab === 'communications') {
                // Keep all communications visible or prioritize whatsapp; let's allow all channels with filter clarity
            }
            const st = String(item.delivery_status || item.status || '').toLowerCase();
            if (statusFilter && st !== statusFilter.toLowerCase()) return false;
            if (!q) return true;
            const cust = customerMap.get(Number(item.customer_id));
            return (
                String(item.message || '').toLowerCase().includes(q) ||
                String(item.communication_type || '').toLowerCase().includes(q) ||
                String(item.channel || '').toLowerCase().includes(q) ||
                String(cust?.name || '').toLowerCase().includes(q) ||
                String(cust?.phone || '').toLowerCase().includes(q)
            );
        });
    }, [communications, searchTerm, statusFilter, customerMap, activeTab]);

    const paginatedComms = useMemo(() => {
        const start = (commPage - 1) * commPageSize;
        return whatsappComms.slice(start, start + commPageSize);
    }, [whatsappComms, commPage, commPageSize]);

    const filteredKhata = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        return khataPending.filter((item) => {
            const matchesSearch = !q || [item.customer_name, item.phone, item.customer_id].some((v) => String(v ?? '').toLowerCase().includes(q));
            return matchesSearch && (!statusFilter || String(item.recovery_status || '').toLowerCase() === statusFilter);
        });
    }, [khataPending, searchTerm, statusFilter]);

    const filteredCampaignCustomers = useMemo(() => {
        return customers.filter((c) => {
            if (onlyOptIn && !c.whatsapp_opt_in) return false;
            if (segmentFilter !== 'all') {
                const seg = String(c.segment || 'regular').toLowerCase();
                if (seg !== segmentFilter.toLowerCase()) return false;
            }
            return true;
        });
    }, [customers, onlyOptIn, segmentFilter]);

    const handleOpenCampaignModal = () => {
        const initialIds = customers
            .filter((c) => c?.id && (!onlyOptIn || c.whatsapp_opt_in))
            .map((c) => Number(c.id));
        setSelectedCustomerIds(initialIds);
        setShowCampaignModal(true);
    };

    const handleSelectSegment = (seg) => {
        setSegmentFilter(seg);
        const matching = customers.filter((c) => {
            if (onlyOptIn && !c.whatsapp_opt_in) return false;
            if (seg !== 'all' && String(c.segment || 'regular').toLowerCase() !== seg.toLowerCase()) {
                return false;
            }
            return true;
        });
        setSelectedCustomerIds(matching.map((c) => Number(c.id)));
    };

    const toggleCustomerSelection = (id) => {
        const numId = Number(id);
        setSelectedCustomerIds((prev) =>
            prev.includes(numId) ? prev.filter((item) => item !== numId) : [...prev, numId]
        );
    };

    const handleSendCampaign = async (e) => {
        e.preventDefault();
        if (selectedCustomerIds.length === 0) {
            toast.warning('Please select at least one customer.');
            return;
        }
        if (campaignMessage.trim().length < 5) {
            toast.warning('Campaign message must be at least 5 characters.');
            return;
        }

        setSendingCampaign(true);
        try {
            const res = await sendWhatsAppCampaign({
                channel: campaignChannel,
                customer_ids: selectedCustomerIds,
                communication_type: campaignType,
                message: campaignMessage.trim(),
            });
            toast.success(
                res?.message ||
                `Campaign dispatched! Sent: ${res?.sent_count ?? 0}, Failed: ${res?.failed_count ?? 0}`
            );
            setCampaignMessage('');
            setShowCampaignModal(false);
            await loadAllData(true);
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to broadcast campaign.'));
        } finally {
            setSendingCampaign(false);
        }
    };

    const handleTestConnection = async (e) => {
        e.preventDefault();
        if (!testPhone.trim()) {
            toast.warning('Please enter a valid 10-digit WhatsApp phone number.');
            return;
        }
        setTestingConnection(true);
        try {
            const res = await testWhatsAppConnection(
                {
                    recipient_phone: testPhone.trim(),
                    template_name: testTemplate.trim() || null,
                },
                selectedStoreId || null
            );
            toast.success(res?.message || 'Test WhatsApp message sent successfully!');
            setShowTestModal(false);
            await loadAllData(true);
        } catch (err) {
            toast.error(extractApiError(err, 'Meta WhatsApp connection test failed.'));
        } finally {
            setTestingConnection(false);
        }
    };

    const handleSendSingleKhataReminder = async (customerId) => {
        setSendingKhataId(customerId);
        try {
            const res = await sendKhataReminder(customerId, {}, selectedStoreId || null);
            toast.success(res?.message || 'AI Khata reminder sent via WhatsApp!');
            await loadAllData(true);
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to send Khata reminder.'));
        } finally {
            setSendingKhataId(null);
        }
    };

    const handleBroadcastKhata = async () => {
        setBroadcastingKhata(true);
        try {
            const res = await broadcastKhataReminders({
                min_balance: Number(khataMinBalance) || 100,
                store_id: selectedStoreId || null,
            });
            toast.success(res?.message || 'AI Khata reminders broadcast initiated!');
            await loadAllData(true);
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to broadcast Khata reminders.'));
        } finally {
            setBroadcastingKhata(false);
        }
    };

    return (
        <PageContainer className="wa-campaign-page">
            <PageHeader
                title="WhatsApp Marketing Campaigns"
                subtitle="Automated marketing broadcasts, festival discount announcements and delivery tracking"
                icon={<BsMegaphone />}
                actions={
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                        <button type="button" onClick={() => navigate('/whatsapp/tools')}
                            style={{ background: '#fff', color: '#5046e5', border: '1px solid #c7d2fe', padding: '9px 14px', borderRadius: 8, fontWeight: 600, cursor: 'pointer' }}>
                            WhatsApp Tools
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowTestModal(true)}
                            style={{
                                background: '#f4f4f4',
                                color: '#404040',
                                border: '1px solid #d5d5d5',
                                padding: '9px 14px',
                                borderRadius: 8,
                                fontWeight: 600,
                                fontSize: 13,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                            }}
                        >
                            <BsPlug /> Test Connection
                        </button>
                        <button
                            type="button"
                            onClick={handleOpenCampaignModal}
                            style={{
                                background: '#5046e5',
                                color: '#fff',
                                border: 'none',
                                padding: '9px 16px',
                                borderRadius: 8,
                                fontWeight: 600,
                                fontSize: 13.5,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                            }}
                        >
                            <BsSend size={14} /> Broadcast New Campaign
                        </button>
                    </div>
                }
            />

            <KpiGrid columns={4}>
                <KpiCard
                    title="WhatsApp Delivery Logs"
                    value={loading ? '...' : logsTotal}
                    icon={<BsSend />}
                    accentColor="#2563eb"
                />
                <KpiCard
                    title="Targetable Customers"
                    value={loading ? '...' : customers.length}
                    icon={<BsPeople />}
                    accentColor="#059669"
                />
                <KpiCard
                    title="Customer Communications"
                    value={loading ? '...' : communications.length}
                    icon={<BsChatLeftText />}
                    accentColor="#8b5cf6"
                />
                <KpiCard
                    title="WhatsApp Status"
                    value={
                        loading
                            ? '...'
                            : settings?.is_enabled
                              ? settings?.has_access_token
                                  ? 'Connected'
                                  : 'Token Missing'
                              : settingsError
                                ? 'Unavailable'
                                : 'Disabled'
                    }
                    icon={settings?.is_enabled && settings?.has_access_token ? <BsCheckCircleFill /> : <BsExclamationTriangle />}
                    accentColor={settings?.is_enabled && settings?.has_access_token ? '#059669' : '#d97706'}
                />
            </KpiGrid>

            <SectionCard>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'nowrap', overflowX: 'auto', paddingBottom: 12, marginBottom: 4 }}>
                    <div style={{ flex: '1 1 260px', minWidth: 220 }}>
                        <SearchInput value={searchTerm} icon={<BsChatLeftText />}
                            placeholder={activeTab === 'logs' ? 'Filter by recipient phone...' : activeTab === 'khata' ? 'Search Khata customers...' : 'Search customer, phone or message...'}
                            onChange={(e) => { setSearchTerm(e.target.value); setCommPage(1); setLogsPage(1); }} />
                    </div>
                    {[
                        { id: 'communications', label: `Campaign History (${communications.length})` },
                        { id: 'logs', label: `WhatsApp Delivery Logs (${logsTotal})` },
                        { id: 'khata', label: `Khata Recovery (${khataPending.length})` },
                    ].map((tab) => <button key={tab.id} type="button" aria-pressed={activeTab === tab.id}
                        onClick={() => { setActiveTab(tab.id); setSearchTerm(''); setStatusFilter(''); setCommPage(1); setLogsPage(1); }}
                        style={{ flexShrink: 0, padding: '7px 14px', borderRadius: 8, whiteSpace: 'nowrap',
                            border: activeTab === tab.id ? '1px solid #5046e5' : '1px solid #e7e7e7',
                            background: activeTab === tab.id ? '#5046e5' : '#fff',
                            color: activeTab === tab.id ? '#fff' : '#404040', fontWeight: 600, fontSize: 12.5, cursor: 'pointer' }}>
                        {tab.label}
                    </button>)}
                    <select aria-label="Filter status" value={statusFilter}
                        onChange={(e) => { setStatusFilter(e.target.value); setCommPage(1); setLogsPage(1); }}
                        style={{ flexShrink: 0, padding: '9px 12px', borderRadius: 8, border: '1px solid #d5d5d5', fontSize: 13, background: '#fff' }}>
                        <option value="">All Statuses</option>
                        {(activeTab === 'khata' ? ['reminder_sent', 'promised', 'paid', 'disputed'] : ['sent', 'delivered', 'queued', 'failed'])
                            .map((value) => <option key={value} value={value}>{value.replace('_', ' ')}</option>)}
                    </select>
                </div>

                {activeTab === 'communications' && (
                    <>
                        <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                                <thead style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 600 }}>
                                    <tr>
                                        <th style={{ padding: '12px 14px' }}>Customer</th>
                                        <th style={{ padding: '12px 14px' }}>Channel / Type</th>
                                        <th style={{ padding: '12px 14px' }}>Message</th>
                                        <th style={{ padding: '12px 14px' }}>Sent At</th>
                                        <th style={{ padding: '12px 14px' }}>Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {loading ? (
                                        <tr>
                                            <td colSpan={5} style={{ padding: 28, textAlign: 'center', color: '#727272' }}>
                                                Loading campaign communications...
                                            </td>
                                        </tr>
                                    ) : paginatedComms.length === 0 ? (
                                        <tr>
                                            <td colSpan={5} style={{ padding: 28, textAlign: 'center', color: '#727272' }}>
                                                No campaign communications found. Click &ldquo;Broadcast New Campaign&rdquo; to send one.
                                            </td>
                                        </tr>
                                    ) : (
                                        paginatedComms.map((item) => {
                                            const cust = customerMap.get(Number(item.customer_id));
                                            const st = item.delivery_status || item.status || 'sent';
                                            return (
                                                <tr key={item.id} style={{ borderBottom: '1px solid #f4f4f4' }}>
                                                    <td style={{ padding: '12px 14px' }}>
                                                        <div style={{ fontWeight: 700, color: '#181818' }}>
                                                            {cust?.name || `Customer #${item.customer_id}`}
                                                        </div>
                                                        <div style={{ fontSize: 12, color: '#727272' }}>
                                                            {cust?.phone || '—'}
                                                        </div>
                                                    </td>
                                                    <td style={{ padding: '12px 14px' }}>
                                                        <span style={{ fontWeight: 600, textTransform: 'uppercase', color: '#404040', fontSize: 12 }}>
                                                            {item.channel || 'whatsapp'}
                                                        </span>
                                                        {item.communication_type && (
                                                            <div style={{ fontSize: 11.5, color: '#727272' }}>
                                                                {item.communication_type}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td style={{ padding: '12px 14px', maxWidth: 380, color: '#404040' }}>
                                                        {item.message}
                                                    </td>
                                                    <td style={{ padding: '12px 14px', color: '#727272', whiteSpace: 'nowrap' }}>
                                                        {formatDateTime(item.sent_at || item.created_at)}
                                                    </td>
                                                    <td style={{ padding: '12px 14px' }}>
                                                        <StatusBadge label={st} variant={statusVariant(st)} />
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                        <Pagination
                            page={commPage}
                            totalItems={whatsappComms.length}
                            pageSize={commPageSize}
                            onPageChange={setCommPage}
                            onPageSizeChange={(size) => {
                                setCommPageSize(size);
                                setCommPage(1);
                            }}
                            itemLabel="messages"
                        />
                    </>
                )}

                {activeTab === 'logs' && (
                    <>
                        <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                                <thead style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 600 }}>
                                    <tr>
                                        <th style={{ padding: '12px 14px' }}>Recipient Phone</th>
                                        <th style={{ padding: '12px 14px' }}>Message Type</th>
                                        <th style={{ padding: '12px 14px' }}>Template</th>
                                        <th style={{ padding: '12px 14px' }}>Created At</th>
                                        <th style={{ padding: '12px 14px' }}>Status</th>
                                        <th style={{ padding: '12px 14px' }}>Error / Meta ID</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {loading ? (
                                        <tr>
                                            <td colSpan={6} style={{ padding: 28, textAlign: 'center', color: '#727272' }}>
                                                Loading WhatsApp delivery logs...
                                            </td>
                                        </tr>
                                    ) : logs.length === 0 ? (
                                        <tr>
                                            <td colSpan={6} style={{ padding: 28, textAlign: 'center', color: '#727272' }}>
                                                No WhatsApp delivery logs found.
                                            </td>
                                        </tr>
                                    ) : (
                                        logs.map((log) => (
                                            <tr key={log.id} style={{ borderBottom: '1px solid #f4f4f4' }}>
                                                <td style={{ padding: '12px 14px', fontWeight: 700, color: '#181818' }}>
                                                    {log.recipient_phone}
                                                </td>
                                                <td style={{ padding: '12px 14px', color: '#404040', fontWeight: 600 }}>
                                                    {log.message_type}
                                                </td>
                                                <td style={{ padding: '12px 14px', color: '#545454' }}>
                                                    {log.template_name || 'Freeform / Custom'}
                                                </td>
                                                <td style={{ padding: '12px 14px', color: '#727272', whiteSpace: 'nowrap' }}>
                                                    {formatDateTime(log.created_at)}
                                                </td>
                                                <td style={{ padding: '12px 14px' }}>
                                                    <StatusBadge label={log.status} variant={statusVariant(log.status)} />
                                                </td>
                                                <td style={{ padding: '12px 14px', fontSize: 12, color: log.error_message ? '#404040' : '#727272' }}>
                                                    {log.error_message || log.meta_message_id || '—'}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                        <Pagination
                            page={logsPage}
                            totalItems={logsTotal}
                            pageSize={logsPageSize}
                            onPageChange={setLogsPage}
                            onPageSizeChange={(size) => {
                                setLogsPageSize(size);
                                setLogsPage(1);
                            }}
                            itemLabel="logs"
                        />
                    </>
                )}

                {activeTab === 'khata' && (
                    <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <label style={{ fontSize: 13, fontWeight: 600, color: '#404040' }}>
                                    Min Overdue Balance (₹):
                                </label>
                                <input
                                    type="number"
                                    min={1}
                                    value={khataMinBalance}
                                    onChange={(e) => setKhataMinBalance(e.target.value)}
                                    style={{ width: 110, padding: '7px 10px', border: '1px solid #d5d5d5', borderRadius: 8, fontSize: 13 }}
                                />
                            </div>
                            <button
                                type="button"
                                onClick={handleBroadcastKhata}
                                disabled={broadcastingKhata || khataPending.length === 0}
                                style={{
                                    background: broadcastingKhata || khataPending.length === 0 ? '#eeecff' : '#5046e5',
                                    color: broadcastingKhata || khataPending.length === 0 ? '#5145b5' : '#fff',
                                    border: 'none',
                                    padding: '9px 16px',
                                    borderRadius: 8,
                                    fontWeight: 700,
                                    fontSize: 13,
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 6,
                                }}
                            >
                                <BsCurrencyRupee /> {broadcastingKhata ? 'Broadcasting...' : 'Broadcast AI Khata Reminders'}
                            </button>
                        </div>

                        <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                                <thead style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 600 }}>
                                    <tr>
                                        <th style={{ padding: '12px 14px' }}>Customer</th>
                                        <th style={{ padding: '12px 14px' }}>Phone</th>
                                        <th style={{ padding: '12px 14px' }}>Outstanding</th>
                                        <th style={{ padding: '12px 14px' }}>Last Reminder</th>
                                        <th style={{ padding: '12px 14px' }}>Status</th>
                                        <th style={{ padding: '12px 14px' }}>Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredKhata.length === 0 ? (
                                        <tr>
                                            <td colSpan={6} style={{ padding: 28, textAlign: 'center', color: '#727272' }}>
                                                No pending Khata balances found.
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredKhata.map((item) => (
                                            <tr key={item.customer_id} style={{ borderBottom: '1px solid #f4f4f4' }}>
                                                <td style={{ padding: '12px 14px', fontWeight: 700, color: '#181818' }}>
                                                    {item.customer_name}
                                                </td>
                                                <td style={{ padding: '12px 14px', color: '#545454' }}>{item.phone}</td>
                                                <td style={{ padding: '12px 14px', fontWeight: 700, color: '#404040' }}>
                                                    ₹{Number(item.outstanding_balance || 0).toLocaleString('en-IN')}
                                                </td>
                                                <td style={{ padding: '12px 14px', color: '#727272' }}>
                                                    {formatDateTime(item.last_reminder_at)}
                                                </td>
                                                <td style={{ padding: '12px 14px' }}>
                                                    <StatusBadge
                                                        label={item.recovery_status}
                                                        variant={statusVariant(item.recovery_status)}
                                                    />
                                                </td>
                                                <td style={{ padding: '12px 14px' }}>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleSendSingleKhataReminder(item.customer_id)}
                                                        disabled={sendingKhataId === item.customer_id}
                                                        style={{
                                                            background: '#f4f4f4',
                                                            color: '#404040',
                                                            border: '1px solid #d5d5d5',
                                                            padding: '6px 12px',
                                                            borderRadius: 6,
                                                            fontWeight: 600,
                                                            fontSize: 12,
                                                            cursor: 'pointer',
                                                        }}
                                                    >
                                                        {sendingKhataId === item.customer_id ? 'Sending...' : 'Send Reminder'}
                                                    </button>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </SectionCard>

            {/* Broadcast Campaign Modal */}
            {showCampaignModal && (
                <div
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(15, 23, 42, 0.55)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 1000,
                        padding: 16,
                    }}
                >
                    <form
                        onSubmit={handleSendCampaign}
                        style={{
                            background: '#fff',
                            borderRadius: 14,
                            width: '100%',
                            maxWidth: 680,
                            maxHeight: '90vh',
                            overflowY: 'auto',
                            padding: 24,
                            boxShadow: '0 20px 50px rgba(0,0,0,0.2)',
                        }}
                    >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#181818' }}>
                                    Broadcast New Campaign
                                </h3>
                                <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#727272' }}>
                                    Send promotional messages to selected customer segments
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowCampaignModal(false)}
                                style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 20, color: '#727272' }}
                            >
                                <BsX />
                            </button>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
                            <div>
                                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 5 }}>
                                    Channel
                                </label>
                                <select
                                    value={campaignChannel}
                                    onChange={(e) => setCampaignChannel(e.target.value)}
                                    style={{ width: '100%', padding: '9px 10px', borderRadius: 8, border: '1px solid #d5d5d5', fontSize: 13 }}
                                >
                                    <option value="whatsapp">WhatsApp</option>
                                    <option value="sms">SMS</option>
                                    <option value="email">Email</option>
                                </select>
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 5 }}>
                                    Communication Type
                                </label>
                                <select
                                    value={campaignType}
                                    onChange={(e) => setCampaignType(e.target.value)}
                                    style={{ width: '100%', padding: '9px 10px', borderRadius: 8, border: '1px solid #d5d5d5', fontSize: 13 }}
                                >
                                    <option value="PROMOTIONAL">Promotional</option>
                                    <option value="FESTIVAL_OFFER">Festival Offer</option>
                                    <option value="LOYALTY_UPDATE">Loyalty Update</option>
                                    <option value="ANNOUNCEMENT">Store Announcement</option>
                                </select>
                            </div>
                        </div>

                        {templates.length > 0 && (
                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 5 }}>
                                    Load From Notification Template (Optional)
                                </label>
                                <select
                                    defaultValue=""
                                    onChange={(e) => {
                                        const tpl = templates.find((t) => String(t.id) === e.target.value);
                                        if (tpl?.body_template) setCampaignMessage(tpl.body_template);
                                    }}
                                    style={{ width: '100%', padding: '9px 10px', borderRadius: 8, border: '1px solid #d5d5d5', fontSize: 13 }}
                                >
                                    <option value="">-- Choose a template --</option>
                                    {templates.map((t) => (
                                        <option key={t.id} value={t.id}>
                                            {t.event_code} ({t.locale})
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        <div style={{ marginBottom: 14 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, flexWrap: 'wrap', gap: 8 }}>
                                <label style={{ fontSize: 12.5, fontWeight: 600 }}>
                                    Target Customers ({selectedCustomerIds.length} selected)
                                </label>
                                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                    <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 4 }}>
                                        <input
                                            type="checkbox"
                                            checked={onlyOptIn}
                                            onChange={(e) => setOnlyOptIn(e.target.checked)}
                                        />
                                        WhatsApp Opt-In only
                                    </label>
                                    <select
                                        value={segmentFilter}
                                        onChange={(e) => handleSelectSegment(e.target.value)}
                                        style={{ padding: '5px 8px', borderRadius: 6, border: '1px solid #d5d5d5', fontSize: 12 }}
                                    >
                                        <option value="all">All Segments</option>
                                        <option value="vip">VIP</option>
                                        <option value="regular">Regular</option>
                                        <option value="new">New</option>
                                        <option value="wholesale">Wholesale</option>
                                    </select>
                                </div>
                            </div>

                            <div
                                style={{
                                    border: '1px solid #e7e7e7',
                                    borderRadius: 8,
                                    maxHeight: 150,
                                    overflowY: 'auto',
                                    padding: 8,
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
                                    gap: 6,
                                }}
                            >
                                {filteredCampaignCustomers.length === 0 ? (
                                    <span style={{ fontSize: 12, color: '#727272', padding: 6 }}>
                                        No customers match this filter.
                                    </span>
                                ) : (
                                    filteredCampaignCustomers.map((c) => (
                                        <label
                                            key={c.id}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 6,
                                                fontSize: 12,
                                                padding: '4px 6px',
                                                borderRadius: 6,
                                                background: selectedCustomerIds.includes(Number(c.id)) ? '#f4f4f4' : '#fafafa',
                                                cursor: 'pointer',
                                            }}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={selectedCustomerIds.includes(Number(c.id))}
                                                onChange={() => toggleCustomerSelection(c.id)}
                                            />
                                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                {c.name} ({c.phone})
                                            </span>
                                        </label>
                                    ))
                                )}
                            </div>
                        </div>

                        <div style={{ marginBottom: 18 }}>
                            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 5 }}>
                                Campaign Message * (min 5 characters)
                            </label>
                            <textarea
                                rows={4}
                                value={campaignMessage}
                                onChange={(e) => setCampaignMessage(e.target.value)}
                                placeholder="e.g. Namaskar! Festive 20% OFF on all groceries at our store this weekend..."
                                style={{ width: '100%', padding: 10, borderRadius: 8, border: '1px solid #d5d5d5', fontSize: 13 }}
                                required
                            />
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                            <button
                                type="button"
                                onClick={() => setShowCampaignModal(false)}
                                style={{
                                    padding: '9px 16px',
                                    borderRadius: 8,
                                    border: '1px solid #d5d5d5',
                                    background: '#fff',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                }}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={sendingCampaign}
                                style={{
                                    padding: '9px 18px',
                                    borderRadius: 8,
                                    border: 'none',
                                    background: '#4f46e5',
                                    color: '#fff',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                }}
                            >
                                {sendingCampaign ? 'Sending...' : `Send to ${selectedCustomerIds.length} Customers`}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Test Connection Modal */}
            {showTestModal && (
                <div
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(15, 23, 42, 0.55)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 1000,
                        padding: 16,
                    }}
                >
                    <form
                        onSubmit={handleTestConnection}
                        style={{
                            background: '#fff',
                            borderRadius: 14,
                            width: '100%',
                            maxWidth: 440,
                            padding: 24,
                            boxShadow: '0 20px 50px rgba(0,0,0,0.2)',
                        }}
                    >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Test WhatsApp Connection</h3>
                            <button
                                type="button"
                                onClick={() => setShowTestModal(false)}
                                style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 20, color: '#727272' }}
                            >
                                <BsX />
                            </button>
                        </div>
                        <div style={{ marginBottom: 12 }}>
                            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 5 }}>
                                Recipient Phone *
                            </label>
                            <input
                                type="text"
                                value={testPhone}
                                onChange={(e) => setTestPhone(e.target.value)}
                                placeholder="9876543210 or +919876543210"
                                style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid #d5d5d5', fontSize: 13 }}
                                required
                            />
                        </div>
                        <div style={{ marginBottom: 16 }}>
                            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 5 }}>
                                Approved Template Name (Optional)
                            </label>
                            <input
                                type="text"
                                value={testTemplate}
                                onChange={(e) => setTestTemplate(e.target.value)}
                                placeholder="e.g. hello_world"
                                style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid #d5d5d5', fontSize: 13 }}
                            />
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                            <button
                                type="button"
                                onClick={() => setShowTestModal(false)}
                                style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #d5d5d5', background: '#fff', fontWeight: 600 }}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={testingConnection}
                                style={{ padding: '8px 16px', borderRadius: 8, border: 'none', background: '#4f46e5', color: '#fff', fontWeight: 700 }}
                            >
                                {testingConnection ? 'Testing...' : 'Send Test Message'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </PageContainer>
    );
};

export default WhatsAppCampaignsPage;
