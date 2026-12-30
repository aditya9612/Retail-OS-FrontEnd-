import WhatsAppTools from './WhatsAppTools';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { toast } from 'react-toastify';
import {
    BsChatDots,
    BsSend,
    BsSearch,
    BsFileEarmarkPdf,
    BsRobot,
    BsTruck,
    BsQuestionCircle,
    BsX,
    BsCodeSlash,
} from 'react-icons/bs';
import {
    PageContainer,
    PageHeader,
    StatusBadge,
} from '../../components/Common/PageComponents';
import { useStore } from '../../context/StoreContext';
import { extractApiError } from '../../services/api';
import { getCustomers, getCommunications } from '../../services/customer';
import { getInvoices } from '../../services/billingService';
import {
    getWhatsAppLogs,
    sendWhatsAppMessage,
    sendWhatsAppInvoice,
    normalizeWhatsAppPhone,
} from '../../services/whatsappService';
import {
    getSupportStores,
    sendSupportChatQuery,
    trackSupportOrder,
    lookupSupportInvoice,
    getSupportFaq,
    getSupportWidgetConfig,
} from '../../services/supportService';

const normalizeList = (res) => {
    if (Array.isArray(res)) return res;
    if (Array.isArray(res?.items)) return res.items;
    if (Array.isArray(res?.data)) return res.data;
    return [];
};

const formatTime = (value) => {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
};

const phoneTail = (phone) => {
    const digits = String(phone || '').replace(/\D/g, '');
    return digits.length > 10 ? digits.slice(-10) : digits;
};

const WhatsAppChatPage = () => {
    const [toolsOpen, setToolsOpen] = useState(false);
    const { selectedStoreId } = useStore();
    const chatBottomRef = useRef(null);

    const [loading, setLoading] = useState(true);
    const [mode, setMode] = useState('customer'); // 'customer' | 'ai_bot'
    const [searchTerm, setSearchTerm] = useState('');

    // Customer WhatsApp data
    const [customers, setCustomers] = useState([]);
    const [logs, setLogs] = useState([]);
    const [communications, setCommunications] = useState([]);
    const [selectedCustomerId, setSelectedCustomerId] = useState(null);
    const [sessionMessages, setSessionMessages] = useState({}); // { [customerId]: [...] }
    const [messageText, setMessageText] = useState('');
    const [sendingMessage, setSendingMessage] = useState(false);

    // Invoice PDF modal state
    const [showInvoiceModal, setShowInvoiceModal] = useState(false);
    const [customerInvoices, setCustomerInvoices] = useState([]);
    const [loadingInvoices, setLoadingInvoices] = useState(false);
    const [manualInvoiceId, setManualInvoiceId] = useState('');
    const [invoiceNote, setInvoiceNote] = useState('');
    const [sendingInvoiceId, setSendingInvoiceId] = useState(null);

    // 24/7 AI Support Bot state
    const [supportStores, setSupportStores] = useState([]);
    const [supportStoreId, setSupportStoreId] = useState(selectedStoreId || '');
    const [supportLang, setSupportLang] = useState('mr');
    const [supportPhone, setSupportPhone] = useState('');
    const [supportOrderNo, setSupportOrderNo] = useState('');
    const [supportSessionId, setSupportSessionId] = useState('');
    const [aiMessages, setAiMessages] = useState([
        {
            id: 'welcome',
            sender: 'bot',
            text: 'नमस्कार! मी RetailOS 24/7 AI Support Assistant आहे. ऑर्डर ट्रॅक करणे, इनव्हॉइस डाउनलोड, रिटर्न किंवा स्टोअर माहितीबद्दल विचारा.',
            suggestedActions: ['Store timings & FAQ', 'Track my order', 'Download invoice'],
            timestamp: new Date().toISOString(),
        },
    ]);
    const [aiInput, setAiInput] = useState('');
    const [aiSending, setAiSending] = useState(false);
    const [supportPanelInfo, setSupportPanelInfo] = useState(null); // FAQ / Order Track / Invoice / Widget

    const loadChatConsoleData = useCallback(async (silent = false) => {
        if (!silent) setLoading(true);
        try {
            const [custRes, logsRes, commsRes, storesRes] = await Promise.allSettled([
                getCustomers({ page: 1, page_size: 100 }),
                getWhatsAppLogs({ page: 1, page_size: 100 }),
                getCommunications({ page: 1, page_size: 100 }),
                getSupportStores({ page: 1, page_size: 20 }),
            ]);

            if (custRes.status === 'fulfilled') {
                const list = normalizeList(custRes.value);
                setCustomers(list);
                setSelectedCustomerId((prev) => prev ?? (list[0]?.id ?? null));
            }
            if (logsRes.status === 'fulfilled') {
                setLogs(normalizeList(logsRes.value));
            }
            if (commsRes.status === 'fulfilled') {
                setCommunications(normalizeList(commsRes.value));
            }
            if (storesRes.status === 'fulfilled') {
                const storesList = normalizeList(storesRes.value);
                setSupportStores(storesList);
                if (!supportStoreId && storesList[0]?.id) {
                    setSupportStoreId(String(storesList[0].id));
                }
            }
        } catch (err) {
            if (!silent) {
                toast.error(extractApiError(err, 'Failed to load chat console data.'));
            }
        } finally {
            setLoading(false);
        }
    }, [supportStoreId]);

    useEffect(() => {
        loadChatConsoleData(false);
    }, [loadChatConsoleData]);

    // Auto-refresh customer conversations and delivery logs in the background
    useEffect(() => {
        const refreshSilently = () => {
            if (document.visibilityState === 'visible') {
                loadChatConsoleData(true);
            }
        };
        const intervalId = setInterval(refreshSilently, 10000);
        document.addEventListener('visibilitychange', refreshSilently);
        return () => {
            clearInterval(intervalId);
            document.removeEventListener('visibilitychange', refreshSilently);
        };
    }, [loadChatConsoleData]);

    const selectedCustomer = useMemo(
        () => customers.find((c) => Number(c.id) === Number(selectedCustomerId)) || null,
        [customers, selectedCustomerId]
    );

    const customerConversations = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        return customers
            .map((cust) => {
                const tail = phoneTail(cust.phone);
                const matchingLogs = logs.filter((l) => phoneTail(l.recipient_phone) === tail && tail);
                const matchingComms = communications.filter((cm) => Number(cm.customer_id) === Number(cust.id));
                const latestLog = matchingLogs[0];
                const latestComm = matchingComms[0];
                const lastText =
                    latestComm?.message ||
                    (latestLog ? `${latestLog.message_type} (${latestLog.status})` : 'No recent WhatsApp logs');
                const lastTime = latestComm?.sent_at || latestComm?.created_at || latestLog?.created_at || '';

                return {
                    ...cust,
                    lastText,
                    lastTime,
                    logCount: matchingLogs.length + matchingComms.length,
                };
            })
            .filter((c) => {
                if (!q) return true;
                return (
                    String(c.name || '').toLowerCase().includes(q) ||
                    String(c.phone || '').toLowerCase().includes(q)
                );
            })
            .sort((a, b) => new Date(b.lastTime || 0) - new Date(a.lastTime || 0));
    }, [customers, logs, communications, searchTerm]);

    const activeCustomerThread = useMemo(() => {
        if (!selectedCustomer) return [];
        const tail = phoneTail(selectedCustomer.phone);
        const items = [];

        communications
            .filter((cm) => Number(cm.customer_id) === Number(selectedCustomer.id))
            .forEach((cm) => {
                items.push({
                    id: `comm-${cm.id}`,
                    direction: 'outbound',
                    text: cm.message,
                    meta: `${cm.channel || 'whatsapp'} • ${cm.delivery_status || cm.status || 'sent'}`,
                    timestamp: cm.sent_at || cm.created_at,
                });
            });

        logs
            .filter((l) => tail && phoneTail(l.recipient_phone) === tail)
            .forEach((l) => {
                items.push({
                    id: `log-${l.id}`,
                    direction: 'outbound',
                    text: l.template_name
                        ? `[Template: ${l.template_name}] (${l.message_type})`
                        : `[WhatsApp ${l.message_type}]`,
                    meta: `Status: ${l.status}${l.error_message ? ` • ${l.error_message}` : ''}`,
                    timestamp: l.created_at,
                });
            });

        const local = sessionMessages[selectedCustomer.id] || [];
        local.forEach((m) => items.push(m));

        return items.sort((a, b) => new Date(a.timestamp || 0) - new Date(b.timestamp || 0));
    }, [selectedCustomer, communications, logs, sessionMessages]);

    useEffect(() => {
        chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [activeCustomerThread.length, aiMessages.length, mode]);

    const handleSendCustomerWhatsApp = async (e) => {
        e.preventDefault();
        if (!selectedCustomer?.phone) {
            toast.warning('Selected customer does not have a valid phone number.');
            return;
        }
        if (!messageText.trim()) return;

        const text = messageText.trim();
        setSendingMessage(true);
        try {
            const res = await sendWhatsAppMessage({
                phone: normalizeWhatsAppPhone(selectedCustomer.phone),
                message: text,
                store_id: selectedStoreId || null,
            });
            setSessionMessages((prev) => ({
                ...prev,
                [selectedCustomer.id]: [
                    ...(prev[selectedCustomer.id] || []),
                    {
                        id: `local-${Date.now()}`,
                        direction: 'outbound',
                        text,
                        meta: res?.status ? `WhatsApp • ${res.status}` : 'WhatsApp • Sent',
                        timestamp: new Date().toISOString(),
                    },
                ],
            }));
            setMessageText('');
            toast.success(res?.message || 'WhatsApp message sent!');
            const refreshedLogs = await getWhatsAppLogs({ page: 1, page_size: 100 });
            setLogs(normalizeList(refreshedLogs));
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to send WhatsApp message.'));
        } finally {
            setSendingMessage(false);
        }
    };

    const handleOpenInvoiceModal = async () => {
        if (!selectedCustomer) return;
        setShowInvoiceModal(true);
        setLoadingInvoices(true);
        try {
            const res = await getInvoices({
                customer_id: selectedCustomer.id,
                page: 1,
                page_size: 15,
            });
            setCustomerInvoices(normalizeList(res));
        } catch {
            setCustomerInvoices([]);
        } finally {
            setLoadingInvoices(false);
        }
    };

    const handleDispatchInvoice = async (invoiceId) => {
        if (!invoiceId) {
            toast.warning('Please enter or select an Invoice ID.');
            return;
        }
        setSendingInvoiceId(invoiceId);
        try {
            const res = await sendWhatsAppInvoice(invoiceId, {
                recipient_phone: selectedCustomer?.phone || null,
                custom_message: invoiceNote.trim() || null,
            });
            toast.success(res?.message || `Invoice #${invoiceId} dispatched on WhatsApp!`);
            setShowInvoiceModal(false);
            setManualInvoiceId('');
            setInvoiceNote('');
            const refreshedLogs = await getWhatsAppLogs({ page: 1, page_size: 100 });
            setLogs(normalizeList(refreshedLogs));
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to send invoice via WhatsApp.'));
        } finally {
            setSendingInvoiceId(null);
        }
    };

    const handleSendAiSupport = async (customQuery = null) => {
        const q = (customQuery ?? aiInput).trim();
        if (!q || aiSending) return;

        const userMsg = {
            id: `u-${Date.now()}`,
            sender: 'user',
            text: q,
            timestamp: new Date().toISOString(),
        };
        setAiMessages((prev) => [...prev, userMsg]);
        if (!customQuery) setAiInput('');
        setAiSending(true);

        try {
            const res = await sendSupportChatQuery({
                query: q,
                customer_phone: supportPhone.trim() || null,
                order_number: supportOrderNo.trim() || null,
                session_id: supportSessionId || null,
                store_id: supportStoreId || null,
                language: supportLang,
            });
            if (res?.session_id) setSupportSessionId(res.session_id);
            setAiMessages((prev) => [
                ...prev,
                {
                    id: `b-${Date.now()}`,
                    sender: 'bot',
                    text: res?.reply || 'No reply received.',
                    intent: res?.intent,
                    suggestedActions: res?.suggested_actions || [],
                    data: res?.data || null,
                    timestamp: res?.timestamp || new Date().toISOString(),
                },
            ]);
        } catch (err) {
            toast.error(extractApiError(err, 'Support AI query failed.'));
        } finally {
            setAiSending(false);
        }
    };

    const handleFetchFaq = async () => {
        try {
            const res = await getSupportFaq({
                store_id: supportStoreId || null,
                phone: supportPhone.trim() || null,
                lang: supportLang,
            });
            setSupportPanelInfo({ type: 'faq', data: res });
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to load store FAQ.'));
        }
    };

    const handleTrackOrder = async () => {
        if (!supportOrderNo.trim() || !supportPhone.trim()) {
            toast.warning('Enter both Order Number and Customer Phone to track order.');
            return;
        }
        try {
            const res = await trackSupportOrder(supportOrderNo.trim(), {
                phone: supportPhone.trim(),
                lang: supportLang,
            });
            setSupportPanelInfo({ type: 'track', data: res });
        } catch (err) {
            toast.error(extractApiError(err, 'Order tracking lookup failed.'));
        }
    };

    const handleLookupInvoice = async () => {
        if (!supportOrderNo.trim() || !supportPhone.trim()) {
            toast.warning('Enter Order/Invoice Number and Customer Phone to lookup invoice.');
            return;
        }
        try {
            const res = await lookupSupportInvoice(supportOrderNo.trim(), {
                phone: supportPhone.trim(),
            });
            setSupportPanelInfo({ type: 'invoice', data: res });
        } catch (err) {
            toast.error(extractApiError(err, 'Invoice lookup failed.'));
        }
    };

    const handleFetchWidgetConfig = async () => {
        try {
            const res = await getSupportWidgetConfig('json');
            setSupportPanelInfo({ type: 'widget', data: res });
        } catch (err) {
            toast.error(extractApiError(err, 'Failed to fetch support widget config.'));
        }
    };

    return (
        <PageContainer>
            <PageHeader
                title="WhatsApp & Support Chat Console"
                subtitle="Chat directly with store customers, share digital invoices and get 24/7 AI support"
                icon={<BsChatDots />}
                actions={
                    <div style={{ display: 'flex', gap: 8 }}>
                        <button type="button" onClick={() => setToolsOpen(true)}
                            style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #c7d2fe', background: '#fff', color: '#5046e5', fontWeight: 600, cursor: 'pointer' }}>
                            Support Return
                        </button>
                        <button
                            type="button"
                            onClick={() => setMode('customer')}
                            style={{
                                padding: '8px 14px',
                                borderRadius: 8,
                                border: mode === 'customer' ? 'none' : '1px solid #d1d5db',
                                background: mode === 'customer' ? '#10b981' : '#fff',
                                color: mode === 'customer' ? '#fff' : '#374151',
                                fontWeight: 600,
                                fontSize: 13,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                            }}
                        >
                            <BsChatDots /> Customer WhatsApp
                        </button>
                        <button
                            type="button"
                            onClick={() => setMode('ai_bot')}
                            style={{
                                padding: '8px 14px',
                                borderRadius: 8,
                                border: mode === 'ai_bot' ? 'none' : '1px solid #d1d5db',
                                background: mode === 'ai_bot' ? '#6366f1' : '#fff',
                                color: mode === 'ai_bot' ? '#fff' : '#374151',
                                fontWeight: 600,
                                fontSize: 13,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                            }}
                        >
                            <BsRobot /> 24/7 AI Support Bot
                        </button>
                    </div>
                }
            />

            <div
                style={{
                    background: '#fff',
                    borderRadius: 12,
                    border: '1px solid #e5e7eb',
                    height: 580,
                    display: 'grid',
                    gridTemplateColumns: '320px 1fr',
                    overflow: 'hidden',
                }}
            >
                {/* Left Column: Customer Directory & AI Bot Quick Switch */}
                <div style={{ borderRight: '1px solid #e5e7eb', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
                    <div style={{ padding: '12px 14px', borderBottom: '1px solid #e5e7eb' }}>
                        <div style={{ position: 'relative' }}>
                            <BsSearch
                                style={{ position: 'absolute', left: 10, top: 11, color: '#9ca3af', fontSize: 13 }}
                            />
                            <input
                                type="text"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                placeholder="Search customer name or phone..."
                                style={{
                                    width: '100%',
                                    padding: '8px 10px 8px 30px',
                                    border: '1px solid #d1d5db',
                                    borderRadius: 8,
                                    fontSize: 12.5,
                                }}
                            />
                        </div>
                    </div>

                    <div
                        onClick={() => setMode('ai_bot')}
                        style={{
                            padding: '12px 14px',
                            borderBottom: '1px solid #e5e7eb',
                            cursor: 'pointer',
                            background: mode === 'ai_bot' ? '#eef2ff' : '#f8fafc',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                        }}
                    >
                        <div
                            style={{
                                width: 34,
                                height: 34,
                                borderRadius: '50%',
                                background: '#6366f1',
                                color: '#fff',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                            }}
                        >
                            <BsRobot />
                        </div>
                        <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 700, fontSize: 13, color: '#1e1b4b' }}>
                                24/7 AI Support Bot
                            </div>
                            <div style={{ fontSize: 11.5, color: '#4f46e5' }}>
                                24/7 AI Assistant • Marathi / EN / HI
                            </div>
                        </div>
                    </div>

                    <div style={{ flex: 1, overflowY: 'auto' }}>
                        {loading ? (
                            <div style={{ padding: 20, fontSize: 13, color: '#6b7280', textAlign: 'center' }}>
                                Loading customers...
                            </div>
                        ) : customerConversations.length === 0 ? (
                            <div style={{ padding: 20, fontSize: 13, color: '#6b7280', textAlign: 'center' }}>
                                No matching customers found.
                            </div>
                        ) : (
                            customerConversations.map((cust) => {
                                const isActive = mode === 'customer' && Number(selectedCustomerId) === Number(cust.id);
                                return (
                                    <div
                                        key={cust.id}
                                        onClick={() => {
                                            setSelectedCustomerId(cust.id);
                                            setMode('customer');
                                        }}
                                        style={{
                                            padding: '12px 14px',
                                            borderBottom: '1px solid #f3f4f6',
                                            cursor: 'pointer',
                                            background: isActive ? '#ecfdf5' : 'transparent',
                                        }}
                                    >
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <span style={{ fontWeight: 700, fontSize: 13, color: '#111827' }}>
                                                {cust.name}
                                            </span>
                                            <span style={{ fontSize: 11, color: '#9ca3af' }}>
                                                {formatTime(cust.lastTime) || (cust.logCount > 0 ? `${cust.logCount} logs` : '')}
                                            </span>
                                        </div>
                                        <div style={{ fontSize: 11.5, color: '#059669', fontWeight: 600 }}>
                                            {cust.phone || 'No phone'}
                                        </div>
                                        <p
                                            style={{
                                                fontSize: 12,
                                                color: '#6b7280',
                                                margin: '3px 0 0',
                                                whiteSpace: 'nowrap',
                                                overflow: 'hidden',
                                                textOverflow: 'ellipsis',
                                            }}
                                        >
                                            {cust.lastText}
                                        </p>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>

                {/* Right Column: Customer WhatsApp Thread OR 24/7 AI Support Bot */}
                {mode === 'customer' ? (
                    <div style={{ display: 'flex', flexDirection: 'column', background: '#f8fafc', minHeight: 0 }}>
                        <div
                            style={{
                                padding: '12px 18px',
                                background: '#fff',
                                borderBottom: '1px solid #e5e7eb',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: 10,
                            }}
                        >
                            <div>
                                <h4 style={{ margin: 0, fontSize: 14.5, fontWeight: 700 }}>
                                    {selectedCustomer ? selectedCustomer.name : 'Select a Customer'}
                                </h4>
                                <span style={{ fontSize: 11.5, color: '#10b981', fontWeight: 600 }}>
                                    {selectedCustomer
                                        ? `${selectedCustomer.phone || 'No phone'} • ${selectedCustomer.whatsapp_opt_in ? 'WhatsApp Opt-In' : 'Standard Contact'}`
                                        : 'Choose a customer from the left list'}
                                </span>
                            </div>

                            {selectedCustomer && (
                                <button
                                    type="button"
                                    onClick={handleOpenInvoiceModal}
                                    style={{
                                        background: '#eef2ff',
                                        color: '#4f46e5',
                                        border: '1px solid #c7d2fe',
                                        padding: '7px 12px',
                                        borderRadius: 7,
                                        fontSize: 12,
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 6,
                                    }}
                                >
                                    <BsFileEarmarkPdf /> Send Digital Invoice PDF
                                </button>
                            )}
                        </div>

                        <div style={{ flex: 1, padding: 18, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
                            {!selectedCustomer ? (
                                <div style={{ margin: 'auto', color: '#6b7280', fontSize: 13 }}>
                                    Select a customer to view WhatsApp logs & send messages.
                                </div>
                            ) : activeCustomerThread.length === 0 ? (
                                <div style={{ margin: 'auto', textAlign: 'center', color: '#6b7280', fontSize: 13 }}>
                                    No messages yet for {selectedCustomer.name}.
                                    <br />
                                    Type a message below to start the conversation.
                                </div>
                            ) : (
                                activeCustomerThread.map((msg) => (
                                    <div
                                        key={msg.id}
                                        style={{
                                            alignSelf: 'flex-end',
                                            background: '#6366f1',
                                            color: '#fff',
                                            padding: '10px 14px',
                                            borderRadius: '12px 12px 2px 12px',
                                            maxWidth: '75%',
                                            fontSize: 13,
                                        }}
                                    >
                                        <div>{msg.text}</div>
                                        <div style={{ fontSize: 10.5, opacity: 0.85, marginTop: 4, textAlign: 'right' }}>
                                            {msg.meta} {msg.timestamp ? `• ${formatTime(msg.timestamp)}` : ''}
                                        </div>
                                    </div>
                                ))
                            )}
                            <div ref={chatBottomRef} />
                        </div>

                        <form
                            onSubmit={handleSendCustomerWhatsApp}
                            style={{ padding: '12px 16px', background: '#fff', borderTop: '1px solid #e5e7eb', display: 'flex', gap: 10 }}
                        >
                            <input
                                type="text"
                                value={messageText}
                                onChange={(e) => setMessageText(e.target.value)}
                                disabled={!selectedCustomer || sendingMessage}
                                placeholder={
                                    selectedCustomer
                                        ? `Send WhatsApp message to ${selectedCustomer.name}...`
                                        : 'Select a customer first...'
                                }
                                style={{ flex: 1, padding: '10px 14px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13 }}
                            />
                            <button
                                type="submit"
                                disabled={!selectedCustomer || !messageText.trim() || sendingMessage}
                                style={{
                                    background: '#10b981',
                                    color: '#fff',
                                    border: 'none',
                                    padding: '0 18px',
                                    borderRadius: 8,
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 6,
                                }}
                            >
                                <BsSend size={13} /> {sendingMessage ? 'Sending...' : 'Send'}
                            </button>
                        </form>
                    </div>
                ) : (
                    /* 24/7 AI Support Bot Mode */
                    <div style={{ display: 'flex', flexDirection: 'column', background: '#f8fafc', minHeight: 0 }}>
                        <div
                            style={{
                                padding: '10px 16px',
                                background: '#fff',
                                borderBottom: '1px solid #e5e7eb',
                                display: 'flex',
                                gap: 8,
                                flexWrap: 'wrap',
                                alignItems: 'center',
                            }}
                        >
                            <select
                                value={supportStoreId}
                                onChange={(e) => setSupportStoreId(e.target.value)}
                                style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid #d1d5db', fontSize: 12 }}
                            >
                                <option value="">Auto Store</option>
                                {supportStores.map((st) => (
                                    <option key={st.id} value={st.id}>
                                        {st.name} {st.city ? `(${st.city})` : ''}
                                    </option>
                                ))}
                            </select>

                            <select
                                value={supportLang}
                                onChange={(e) => setSupportLang(e.target.value)}
                                style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid #d1d5db', fontSize: 12 }}
                            >
                                <option value="mr">Marathi (mr)</option>
                                <option value="en">English (en)</option>
                                <option value="hi">Hindi (hi)</option>
                            </select>

                            <input
                                type="text"
                                value={supportPhone}
                                onChange={(e) => setSupportPhone(e.target.value)}
                                placeholder="Customer Phone (optional)"
                                style={{ width: 155, padding: '6px 8px', borderRadius: 6, border: '1px solid #d1d5db', fontSize: 12 }}
                            />
                            <input
                                type="text"
                                value={supportOrderNo}
                                onChange={(e) => setSupportOrderNo(e.target.value)}
                                placeholder="Order / Invoice #"
                                style={{ width: 135, padding: '6px 8px', borderRadius: 6, border: '1px solid #d1d5db', fontSize: 12 }}
                            />

                            <button
                                type="button"
                                onClick={handleTrackOrder}
                                style={{ padding: '6px 9px', borderRadius: 6, border: '1px solid #d1d5db', background: '#fff', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
                            >
                                <BsTruck /> Track
                            </button>
                            <button
                                type="button"
                                onClick={handleLookupInvoice}
                                style={{ padding: '6px 9px', borderRadius: 6, border: '1px solid #d1d5db', background: '#fff', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
                            >
                                <BsFileEarmarkPdf /> Invoice
                            </button>
                            <button
                                type="button"
                                onClick={handleFetchFaq}
                                style={{ padding: '6px 9px', borderRadius: 6, border: '1px solid #d1d5db', background: '#fff', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
                            >
                                <BsQuestionCircle /> FAQ
                            </button>
                            <button
                                type="button"
                                onClick={handleFetchWidgetConfig}
                                style={{ padding: '6px 9px', borderRadius: 6, border: '1px solid #d1d5db', background: '#fff', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
                            >
                                <BsCodeSlash /> Widget
                            </button>
                        </div>

                        {supportPanelInfo && (
                            <div
                                style={{
                                    background: '#eef2ff',
                                    borderBottom: '1px solid #c7d2fe',
                                    padding: '10px 16px',
                                    fontSize: 12,
                                    maxHeight: 150,
                                    overflowY: 'auto',
                                    position: 'relative',
                                }}
                            >
                                <button
                                    type="button"
                                    onClick={() => setSupportPanelInfo(null)}
                                    style={{ position: 'absolute', right: 10, top: 8, background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 16 }}
                                >
                                    <BsX />
                                </button>
                                {supportPanelInfo.type === 'faq' && (
                                    <div>
                                        <strong>{supportPanelInfo.data?.store_name}</strong> — {supportPanelInfo.data?.operating_hours} | {supportPanelInfo.data?.return_policy}
                                        <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                                            {(supportPanelInfo.data?.faqs || []).slice(0, 4).map((f, idx) => (
                                                <li key={idx}>
                                                    <strong>{f.question}</strong> {f.answer}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                                {supportPanelInfo.type === 'track' && (
                                    <div>
                                        <strong>Order #{supportPanelInfo.data?.order_number}</strong> — Status:{' '}
                                        <StatusBadge label={supportPanelInfo.data?.status} variant="info" /> | ₹{supportPanelInfo.data?.total_amount}
                                        <div>{supportPanelInfo.data?.status_description}</div>
                                    </div>
                                )}
                                {supportPanelInfo.type === 'invoice' && (
                                    <div>
                                        <strong>Invoice {supportPanelInfo.data?.invoice_number}</strong> (Order {supportPanelInfo.data?.order_number}) — ₹{supportPanelInfo.data?.total_amount}{' '}
                                        {supportPanelInfo.data?.download_link && (
                                            <a href={supportPanelInfo.data.download_link} target="_blank" rel="noreferrer" style={{ color: '#4f46e5', fontWeight: 700, marginLeft: 8 }}>
                                                Download PDF
                                            </a>
                                        )}
                                    </div>
                                )}
                                {supportPanelInfo.type === 'widget' && (
                                    <div>
                                        <strong>{supportPanelInfo.data?.title}</strong> — URL: <code>{supportPanelInfo.data?.widget_url}</code>
                                        <div style={{ marginTop: 4 }}>
                                            <code>{supportPanelInfo.data?.iframe_embed_code}</code>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        <div style={{ flex: 1, padding: 18, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
                            {aiMessages.map((msg) => (
                                <div
                                    key={msg.id}
                                    style={{
                                        alignSelf: msg.sender === 'user' ? 'flex-end' : 'flex-start',
                                        background: msg.sender === 'user' ? '#6366f1' : '#fff',
                                        color: msg.sender === 'user' ? '#fff' : '#111827',
                                        padding: '10px 14px',
                                        borderRadius: msg.sender === 'user' ? '12px 12px 2px 12px' : '12px 12px 12px 2px',
                                        maxWidth: '78%',
                                        fontSize: 13,
                                        boxShadow: msg.sender === 'bot' ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                                    }}
                                >
                                    {msg.intent && (
                                        <div style={{ fontSize: 10.5, fontWeight: 700, color: '#6366f1', marginBottom: 4, textTransform: 'uppercase' }}>
                                            Intent: {msg.intent}
                                        </div>
                                    )}
                                    <div style={{ whiteSpace: 'pre-wrap' }}>{msg.text}</div>
                                    {Array.isArray(msg.suggestedActions) && msg.suggestedActions.length > 0 && (
                                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                                            {msg.suggestedActions.map((act, idx) => (
                                                <button
                                                    key={idx}
                                                    type="button"
                                                    onClick={() => handleSendAiSupport(act)}
                                                    style={{
                                                        background: '#eef2ff',
                                                        color: '#4f46e5',
                                                        border: '1px solid #c7d2fe',
                                                        borderRadius: 999,
                                                        padding: '3px 10px',
                                                        fontSize: 11.5,
                                                        fontWeight: 600,
                                                        cursor: 'pointer',
                                                    }}
                                                >
                                                    {act}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            ))}
                            <div ref={chatBottomRef} />
                        </div>

                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                handleSendAiSupport();
                            }}
                            style={{ padding: '12px 16px', background: '#fff', borderTop: '1px solid #e5e7eb', display: 'flex', gap: 10 }}
                        >
                            <input
                                type="text"
                                value={aiInput}
                                onChange={(e) => setAiInput(e.target.value)}
                                disabled={aiSending}
                                placeholder="Ask 24/7 AI Support Bot (e.g. माझा ऑर्डर कुठे आहे? / Store hours)..."
                                style={{ flex: 1, padding: '10px 14px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13 }}
                            />
                            <button
                                type="submit"
                                disabled={!aiInput.trim() || aiSending}
                                style={{
                                    background: '#6366f1',
                                    color: '#fff',
                                    border: 'none',
                                    padding: '0 18px',
                                    borderRadius: 8,
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 6,
                                }}
                            >
                                <BsSend size={13} /> {aiSending ? 'Thinking...' : 'Ask AI'}
                            </button>
                        </form>
                    </div>
                )}
            </div>

            {/* Send Digital Invoice Modal */}
            {showInvoiceModal && selectedCustomer && (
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
                    <div
                        style={{
                            background: '#fff',
                            borderRadius: 14,
                            width: '100%',
                            maxWidth: 520,
                            padding: 22,
                            boxShadow: '0 20px 50px rgba(0,0,0,0.2)',
                        }}
                    >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Send Digital Invoice PDF</h3>
                                <p style={{ margin: '3px 0 0', fontSize: 12, color: '#6b7280' }}>
                                    To {selectedCustomer.name} ({selectedCustomer.phone})
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowInvoiceModal(false)}
                                style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 20, color: '#6b7280' }}
                            >
                                <BsX />
                            </button>
                        </div>

                        <div style={{ marginBottom: 12 }}>
                            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 5 }}>
                                Optional Custom Note
                            </label>
                            <input
                                type="text"
                                value={invoiceNote}
                                onChange={(e) => setInvoiceNote(e.target.value)}
                                placeholder="e.g. Thank you for shopping with us!"
                                style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid #d1d5db', fontSize: 13 }}
                            />
                        </div>

                        <div style={{ maxHeight: 200, overflowY: 'auto', border: '1px solid #e5e7eb', borderRadius: 8, marginBottom: 14 }}>
                            {loadingInvoices ? (
                                <div style={{ padding: 18, textAlign: 'center', fontSize: 13, color: '#6b7280' }}>
                                    Loading customer invoices...
                                </div>
                            ) : customerInvoices.length === 0 ? (
                                <div style={{ padding: 18, textAlign: 'center', fontSize: 13, color: '#6b7280' }}>
                                    No invoices found for this customer. Enter an Invoice ID below.
                                </div>
                            ) : (
                                customerInvoices.map((inv) => (
                                    <div
                                        key={inv.id}
                                        style={{
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                            padding: '10px 12px',
                                            borderBottom: '1px solid #f3f4f6',
                                        }}
                                    >
                                        <div>
                                            <div style={{ fontWeight: 700, fontSize: 13 }}>
                                                {inv.invoice_number || `Invoice #${inv.id}`}
                                            </div>
                                            <div style={{ fontSize: 12, color: '#6b7280' }}>
                                                ₹{Number(inv.total_amount || 0).toLocaleString('en-IN')} • {inv.status}
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            disabled={sendingInvoiceId === inv.id}
                                            onClick={() => handleDispatchInvoice(inv.id)}
                                            style={{
                                                background: '#10b981',
                                                color: '#fff',
                                                border: 'none',
                                                padding: '6px 12px',
                                                borderRadius: 6,
                                                fontSize: 12,
                                                fontWeight: 600,
                                                cursor: 'pointer',
                                            }}
                                        >
                                            {sendingInvoiceId === inv.id ? 'Sending...' : 'Send PDF'}
                                        </button>
                                    </div>
                                ))
                            )}
                        </div>

                        <div style={{ display: 'flex', gap: 8 }}>
                            <input
                                type="number"
                                value={manualInvoiceId}
                                onChange={(e) => setManualInvoiceId(e.target.value)}
                                placeholder="Or enter Invoice ID manually..."
                                style={{ flex: 1, padding: '8px 10px', borderRadius: 8, border: '1px solid #d1d5db', fontSize: 13 }}
                            />
                            <button
                                type="button"
                                disabled={!manualInvoiceId || Boolean(sendingInvoiceId)}
                                onClick={() => handleDispatchInvoice(manualInvoiceId)}
                                style={{
                                    background: '#6366f1',
                                    color: '#fff',
                                    border: 'none',
                                    padding: '8px 14px',
                                    borderRadius: 8,
                                    fontWeight: 600,
                                    fontSize: 13,
                                    cursor: 'pointer',
                                }}
                            >
                                Send By ID
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {toolsOpen && <WhatsAppTools initialTab="returns" onClose={() => setToolsOpen(false)} />}
        </PageContainer>
    );
};

export default WhatsAppChatPage;
