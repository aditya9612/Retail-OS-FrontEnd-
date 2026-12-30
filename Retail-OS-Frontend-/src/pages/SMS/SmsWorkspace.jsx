import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BsChatLeftText, BsGrid, BsGear, BsSend, BsReceipt, BsCurrencyRupee, BsListUl, BsPlug, BsDownload } from 'react-icons/bs';
import { useStore } from '../../context/StoreContext';
import { extractApiError } from '../../services/api';
import { getCustomers } from '../../services/customer';
import apiClient from '../../api/axios';
import { isAdminOrOwnerRole } from '../../utils/authSession';
import {
    PageHeader, SectionCard, KpiGrid, KpiCard, TabGroup, Button,
    FormField, TextInput, SelectInput, TextareaInput, SearchInput, StatusBadge,
    InlineAlert, DataTable,
} from '../../components/ui';
import { smsService as api } from '../../services/smsService';
import './SmsWorkspace.css';

const tabs = [
    ['overview', 'Overview', BsGrid], ['connection', 'Connection', BsGear],
    ['messaging', 'Messaging', BsSend], ['invoices', 'Invoice SMS', BsReceipt],
    ['khata', 'Khata reminders', BsCurrencyRupee], ['history', 'Message history', BsListUl],
];
const switches = [
    ['is_enabled', 'Enable SMS'], ['auto_send_invoice', 'Send invoices automatically'],
    ['auto_send_order_confirm', 'Order confirmations'], ['auto_send_payment_confirm', 'Payment confirmations'],
    ['auto_send_delivery', 'Delivery updates'], ['auto_send_return', 'Return updates'],
    ['auto_send_khata_reminder', 'Khata reminders'],
];
const date = v => {
    if (!v) return '—';
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
};
const phoneValid = v => /^\d{8,15}$/.test(String(v).replace(/[\s+()-]/g, ''));
const positiveId = v => /^\d+$/.test(String(v)) && Number(v) > 0;
const statuses = ['PENDING', 'SENT', 'DELIVERED', 'FAILED'];
const messageTypes = ['custom', 'invoice', 'khata_reminder', 'order_confirmation', 'payment_confirmation', 'delivery_update', 'return_update'];
const messageTypeLabels = {
    custom: 'Custom / promotional', invoice: 'Invoice SMS', khata_reminder: 'Khata reminder',
    order_confirmation: 'Order confirmation', payment_confirmation: 'Payment confirmation',
    delivery_update: 'Delivery update', return_update: 'Return update', test: 'Test SMS',
};
const messageTypeLabel = value => messageTypeLabels[value] ||
    (value ? String(value).replace(/[_-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : '—');
const templates = [
    { key: 'welcome', label: 'Welcome', type: 'custom', text: 'Hello {{customer_name}}, welcome to our store. Thank you for shopping with us!' },
    { key: 'offer', label: 'Promotional offer', type: 'custom', text: 'Hello {{customer_name}}, enjoy {{offer}} at our store until {{date}}.' },
    { key: 'order', label: 'Order confirmation', type: 'order_confirmation', text: 'Hello {{customer_name}}, your order {{order_number}} is confirmed. Thank you!' },
    { key: 'payment', label: 'Payment confirmation', type: 'payment_confirmation', text: 'Hello {{customer_name}}, we received your payment of ₹{{amount}}. Thank you!' },
    { key: 'khata', label: 'Khata reminder', type: 'khata_reminder', text: 'Hello {{customer_name}}, your outstanding balance is ₹{{balance}}. Please arrange payment when convenient.' },
    { key: 'delivery', label: 'Delivery update', type: 'delivery_update', text: 'Hello {{customer_name}}, your order {{order_number}} is out for delivery.' },
];
function CustomerPicker({ name, storeId, onSelect, initialValue = null, required = false }) {
    const searchId = useId();
    const [query, setQuery] = useState(initialValue?.name || '');
    const [selected, setSelected] = useState(initialValue);
    const [results, setResults] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    useEffect(() => {
        let active = true;
        setResults([]); setError(''); setLoading(false);
        if (selected || query.trim().length < 2) return () => { active = false; };
        setLoading(true);
        const timer = setTimeout(async () => {
            try {
                const data = await getCustomers({ search: query.trim(), page: 1, page_size: 20 });
                if (active) setResults(Array.isArray(data) ? data : data?.items || []);
            } catch (e) { if (active) setError(extractApiError(e, 'Customer search failed.')); }
            finally { if (active) setLoading(false); }
        }, 300);
        return () => { active = false; clearTimeout(timer); };
    }, [query, selected, storeId]);
    const select = customer => {
        setSelected(customer); setQuery(customer.name || String(customer.id)); setResults([]); onSelect?.(customer);
    };
    const clear = () => { setSelected(null); setQuery(''); onSelect?.(null); };
    return <div className="sms-picker">
        <FormField label={'Customer ' + (required ? '' : '(optional)')} htmlFor={searchId}>
            <SearchInput id={searchId} value={query} placeholder="Search by name or phone" autoComplete="off"
                onClear={clear} onChange={e => { setQuery(e.target.value); if (selected) { setSelected(null); onSelect?.(null); } }} />
        </FormField>
        <input type="hidden" name={name} value={selected?.id || ''} />
        {selected ? <div className="sms-picked"><span>{selected.name} · {selected.phone || 'No phone'}{selected.sms_opt_in === false ? ' · SMS opted out' : ''}</span>
            <Button size="sm" onClick={clear}>Clear</Button></div> :
            query.trim().length >= 2 && <div className="sms-picker-results">
                {loading ? <small>Searching…</small> : error ? <small role="alert">{error}</small> : results.length ?
                    results.map(c => <button type="button" key={c.id} onClick={() => select(c)}><b>{c.name}</b><small>{c.phone} · ID {c.id}{c.sms_opt_in === false ? ' · SMS opted out' : ''}</small></button>)
                    : <small>No customers found.</small>}
            </div>}
    </div>;
}
const invoiceName = x => x?.customer_name || x?.customer?.name || 'Customer';
const invoiceAmount = x => {
    const amount = x?.total_amount ?? x?.grand_total ?? x?.total;
    return amount == null ? '—' : '₹' + Number(amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};
function InvoiceSmsPanel({ storeId, busy, onSend }) {
    const canViewAll = isAdminOrOwnerRole();
    const [allStores, setAllStores] = useState(false);
    const scope = allStores && canViewAll ? 'all' : storeId;
    const [query, setQuery] = useState('');
    const [mode, setMode] = useState('search');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);
    const [invoices, setInvoices] = useState([]);
    const [total, setTotal] = useState(0);
    const [pages, setPages] = useState(1);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [selected, setSelected] = useState(null);
    const [preview, setPreview] = useState(null);
    const [previous, setPrevious] = useState([]);
    const [recent, setRecent] = useState([]);
    const [historyError, setHistoryError] = useState('');
    const [previewError, setPreviewError] = useState('');
    const [force, setForce] = useState(false);
    const [revision, setRevision] = useState(0);
    useEffect(() => {
        const refresh = () => {
            if (!document.hidden && !busy && !selected) setRevision(v => v + 1);
        };
        const timer = window.setInterval(refresh, 30000);
        return () => window.clearInterval(timer);
    }, [busy, selected]);
    const [names, setNames] = useState({});
    useEffect(() => {
        const timer = setTimeout(() => {
            setSearch(query.trim()); setPage(1); setSelected(null); setForce(false);
        }, 300);
        return () => clearTimeout(timer);
    }, [query, mode]);
    useEffect(() => {
        let active = true;
        setError(''); setInvoices([]); setTotal(0); setPages(1);
        if (!scope) { setLoading(false); return () => { active = false; }; }
        setLoading(true);
        const params = { page, page_size: pageSize, sort_by: 'created_at', sort_order: 'desc',
            ...(scope !== 'all' ? { store_id: Number(scope) } : {}), ...(search ? { [mode]: search } : {}) };
        apiClient.get('/invoices', { params, storeContext: scope }).then(({ data }) => {
            if (!active) return;
            const items = Array.isArray(data?.items) ? data.items : [];
            setInvoices(items); setTotal(Number(data?.total ?? items.length));
            setPages(Math.max(1, Number(data?.total_pages) || Math.ceil(Number(data?.total || items.length) / pageSize)));
            // Invoice responses contain customer IDs. Resolve names for this page when available.
            const requestedCustomers = new Set();
            items.forEach(async invoice => {
                if (!invoice.customer_id || invoiceName(invoice) !== 'Customer') return;
                if (requestedCustomers.has(invoice.customer_id)) return;
                requestedCustomers.add(invoice.customer_id);
                try {
                    const r = await apiClient.get('/customers/' + invoice.customer_id, {
                        storeContext: canViewAll ? invoice.store_id || scope : scope
                    });
                    const name = r.data?.name || r.data?.customer?.name;
                    if (active && name) setNames(old => ({ ...old, [invoice.customer_id]: name }));
                } catch { /* Keep the customer ID as a fallback. */ }
            });
        }).catch(e => { if (active) setError(extractApiError(e, 'Invoices could not be loaded.')); })
          .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [scope, page, pageSize, search, mode, revision, canViewAll]);
    useEffect(() => {
        let active = true;
        setHistoryError(''); setRecent([]);
        if (scope) api.history({ message_type: 'invoice', ...(scope !== 'all' ? { store_id: Number(scope) } : {}),
            page: 1, page_size: 10 }, scope).then(data => {
            if (active) setRecent(data?.items || []);
        }).catch(e => { if (active) setHistoryError(extractApiError(e, 'Invoice SMS history unavailable.')); });
        return () => { active = false; };
    }, [scope, revision]);
    useEffect(() => {
        let active = true;
        setPreview(null); setPrevious([]); setPreviewError('');
        if (!selected) return () => { active = false; };
        const context = canViewAll ? selected.store_id || scope : scope;
        setPreview(selected);
        apiClient.get('/invoices/' + selected.id, { storeContext: context }).then(r => {
            if (active) setPreview(r.data?.invoice || r.data?.data || r.data);
        }).catch(e => { if (active) setPreviewError(extractApiError(e, 'Invoice details unavailable.')); });
        api.history({ invoice_id: selected.id, ...(selected.store_id ? { store_id: selected.store_id } : {}),
            page: 1, page_size: 5 }, context).then(data => {
            if (active) setPrevious(data?.items || []);
        }).catch(() => { if (active) setPreviewError('Previous SMS history could not be loaded.'); });
        return () => { active = false; };
    }, [selected, scope, canViewAll, revision]);
    const submit = async e => {
        e.preventDefault();
        if (!selected || busy) return;
        if (await onSend(selected.id, force, canViewAll ? selected.store_id || scope : scope)) {
            setRevision(v => v + 1); setForce(false);
        }
    };
    const customer = x => names[x?.customer_id] || (invoiceName(x) !== 'Customer' ? invoiceName(x) :
        x?.customer_id ? 'Customer #' + x.customer_id : 'Walk-in customer');
    const rows = list => list.map(x => <div className="sms-invoice-log" key={x.id}>
        <span>Invoice {x.invoice_id ? '#' + x.invoice_id : '—'} · {x.recipient_phone || '—'} · {date(x.sent_at || x.created_at)}</span>
        <span className={'sms-badge ' + String(x.status).toLowerCase()}>{x.status}</span>
        {x.error_message && <small>{x.error_message}</small>}
    </div>);
    return <>
        <Card title="Invoice SMS" subtitle="Browse invoices for the selected store and review before sending." icon={BsReceipt}>
            <form className="sms-form" onSubmit={submit}>
                {canViewAll && storeId && <label className="sms-check"><input type="checkbox" checked={allStores}
                    onChange={e => { setAllStores(e.target.checked); setPage(1); setSelected(null); setForce(false); }} />
                    All accessible stores</label>}
                <div className="sms-grid">
                    <Field label="Search by"><select value={mode} onChange={e => { setMode(e.target.value); setQuery(''); }}>
                        <option value="search">Invoice number or customer</option><option value="invoice_number">Invoice number</option>
                        <option value="customer_name">Customer name</option><option value="mobile">Phone</option>
                    </select></Field>
                    <Field label="Find invoice"><input value={query} onChange={e => { setQuery(e.target.value); setSelected(null); }} placeholder="Search invoices..." /></Field>
                </div>
                <strong>{total} invoices</strong>
                {!scope ? <div className="sms-empty">Select a store to view invoices.</div> :
                    error ? <div className="sms-error" role="alert">{error}</div> :
                    <DataTable rows={invoices} loading={loading} emptyText="No invoices found for this store or search."
                        page={page} pageSize={pageSize} total={total} totalPages={pages} itemLabel="invoices"
                        onPageChange={p => { setPage(p); setSelected(null); setForce(false); }}
                        onPageSizeChange={size => { setPageSize(size); setPage(1); setSelected(null); }}
                        columns={[
                            { key: 'invoice_number', label: 'Invoice number' },
                            { key: 'customer', label: 'Customer', render: customer },
                            { key: 'total_amount', label: 'Amount', render: invoiceAmount },
                            { key: 'created_at', label: 'Date', render: x => date(x.created_at) },
                            { key: 'status', label: 'Status', render: x => <StatusBadge label={x.status || 'Unknown'}
                                variant={x.status === 'paid' ? 'success' : x.status === 'unpaid' ? 'warning' : 'default'} /> },
                            { key: 'action', label: 'Action', render: x => <Button type="button" size="sm"
                                variant={selected?.id === x.id ? 'primary' : 'secondary'}
                                onClick={() => { setSelected(x); setForce(false); }}>{selected?.id === x.id ? 'Selected' : 'Review'}</Button> },
                        ]} />}
                {selected && <div className="sms-preview">
                    <b>Invoice SMS preview</b><span>{preview?.invoice_number || selected.invoice_number}</span>
                    <span>Customer · {customer(preview || selected)}</span><span>Amount · {invoiceAmount(preview || selected)}</span>
                    <span>Date · {date((preview || selected).created_at)}</span>
                    <div className="sms-bubble">Invoice {selected.invoice_number} · {invoiceAmount(preview || selected)}</div>
                    <small>Illustrative preview. The configured template determines the final SMS text.</small>
                    <small>SMS content is generated from the configured invoice template.</small>
                    {previewError && <small role="alert">{previewError}</small>}
                    {previous.length > 0 && <><b>Previous SMS</b>{rows(previous)}</>}
                    <label className="sms-check"><input type="checkbox" checked={force} onChange={e => setForce(e.target.checked)} /> Force resend</label>
                    <div className="sms-actions"><Button type="submit" variant="primary" loading={busy}>Send invoice SMS</Button></div>
                </div>}
            </form>
        </Card>
        <Card title="Recent invoice SMS" subtitle="Latest invoice message delivery records." icon={BsListUl}>
            {historyError ? <div className="sms-error">{historyError}</div> : recent.length ? rows(recent) : <div className="sms-empty">No invoice SMS records found.</div>}
        </Card>
    </>;
}

const smsEstimate = text => {
    const basic = new Set(Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 @£$¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ!\u0022#¤%&'()*+,-./:;<=>?¡ÄÖÑÜ§¿äöñüà\n\r"));
    const extended = new Set(Array.from('^{}\\[~]|€'));
    let units = 0, gsm = true;
    for (const ch of text) {
        if (basic.has(ch)) units++;
        else if (extended.has(ch)) units += 2;
        else { gsm = false; break; }
    }
    if (!gsm) units = text.length;
    const single = gsm ? 160 : 70, multi = gsm ? 153 : 67;
    return { encoding: gsm ? 'GSM-7' : 'Unicode', units, segments: units ? (units <= single ? 1 : Math.ceil(units / multi)) : 0 };
};
const csvCell = value => {
    let text = String(value ?? '');
    if (/^[\s]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
};
const downloadHistory = rows => {
    const columns = ['id', 'recipient_phone', 'customer_id', 'invoice_id', 'message_type', 'message', 'status', 'provider', 'provider_message_id', 'dlt_template_id', 'created_at', 'sent_at', 'delivered_at', 'error_message', 'attempt_count'];
    const csv = [columns.join(','), ...rows.map(row => columns.map(k => csvCell(row[k])).join(','))].join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'sms-history.csv'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};
function Card({ title, subtitle, icon: Icon, children }) {
    return <SectionCard className="sms-card" title={title} subtitle={subtitle} icon={Icon && <Icon />}>{children}</SectionCard>;
}
function Field({ label, children, hint, ...props }) {
    const id = useId();
    const Control = children?.type === 'select' ? SelectInput : children?.type === 'textarea' ? TextareaInput : TextInput;
    return <div className="sms-field"><FormField label={label} htmlFor={id} hint={hint}>
        <Control {...(children?.props || props)} id={id} />
    </FormField></div>;
}
function ActionForm({ title, subtitle, icon, onSubmit, busy, button, className = '', children }) {
    return <Card title={title} subtitle={subtitle} icon={icon}>
        <form className={'sms-form ' + className} onSubmit={e => { e.preventDefault(); onSubmit(new FormData(e.currentTarget)); }}>
            <div className="sms-grid">{children}</div>
            <div className="sms-actions"><Button type="submit" variant="primary" loading={busy}>{button}</Button></div>
        </form>
    </Card>;
}
function MessagingPanel({ storeId, recipient, onSelect, template, applyTemplate, messageType, setMessageType, message, setMessage, estimate, busy, onSubmit }) {
    const [mode, setMode] = useState('customer');
    const changeMode = next => {
        setMode(next);
        if (next === 'phone') onSelect(null);
    };
    return <Card title="Send SMS" subtitle="Choose a recipient and compose your message." icon={BsSend}>
        <form className="sms-compose" onSubmit={e => { e.preventDefault(); onSubmit(new FormData(e.currentTarget)); }}>
            <div className="sms-compose-main">
                <section className="sms-compose-section">
                    <h3>Recipient</h3>
                    <div className="sms-mode">
                        <Button size="sm" variant={mode === 'customer' ? 'primary' : 'secondary'} onClick={() => changeMode('customer')}>Customer</Button>
                        <Button size="sm" variant={mode === 'phone' ? 'primary' : 'secondary'} onClick={() => changeMode('phone')}>Manual phone</Button>
                    </div>
                    {mode === 'customer' ? <>
                        <CustomerPicker name="customer_id" storeId={storeId} onSelect={onSelect} initialValue={recipient} required />
                        {recipient && <Field label="Phone number" value={recipient.phone || ''} readOnly />}
                    </> : <Field label="Phone number" name="phone" type="tel" placeholder="+91..." required />}
                </section>
                <section className="sms-compose-section">
                    <h3>Message</h3>
                    <div className="sms-grid">
                        <Field label="SMS template"><select value={template} onChange={e => applyTemplate(e.target.value)}>
                            <option value="">Custom message</option>{templates.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
                        </select></Field>
                        <Field label="Message type"><select name="message_type" value={messageType} onChange={e => setMessageType(e.target.value)}>
                            <option value="custom">Custom / promotional</option><option value="khata_reminder">Khata reminder</option>
                            <option value="order_confirmation">Order confirmation</option><option value="payment_confirmation">Payment confirmation</option>
                            <option value="delivery_update">Delivery update</option><option value="return_update">Return update</option>
                        </select></Field>
                    </div>
                    <Field label="Message" hint="Replace any remaining {{placeholders}} before sending.">
                        <textarea name="message" required minLength={2} maxLength={1600} rows={6} placeholder="Write your SMS..."
                            value={message} onChange={e => setMessage(e.target.value)} />
                    </Field>
                    <Field label="DLT template ID (optional)" name="dlt_template_id" maxLength={100} />
                </section>
            </div>
            <aside className="sms-compose-aside">
                <div className="sms-preview"><b>SMS preview</b>
                    <div className="sms-bubble">{message || 'Your message preview appears here.'}</div>
                    <small>{message.length}/1600 characters · {estimate.encoding}</small>
                    <small>Estimated {estimate.segments} segment(s)</small>
                    <small>Actual billing depends on your provider and encoding.</small>
                </div>
            </aside>
            <div className="sms-actions sms-compose-actions"><Button type="submit" variant="primary" loading={busy}>Send SMS</Button></div>
        </form>
    </Card>;
}
export default function SmsWorkspace() {
    const { selectedStoreId } = useStore();
    const [params, setParams] = useSearchParams();
    const section = tabs.some(([k]) => k === params.get('section')) ? params.get('section') : 'overview';
    const [settings, setSettings] = useState(null);
    const [history, setHistory] = useState(null);
    const [historyNames, setHistoryNames] = useState({});
    const historyNameCache = useRef(new Map());
    const [loadError, setLoadError] = useState('');
    const [error, setError] = useState('');
    const [result, setResult] = useState(null);
    const [busy, setBusy] = useState(false);
    const [loading, setLoading] = useState(false);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);
    const [status, setStatus] = useState('');
    const [filters, setFilters] = useState({});
    const [counts, setCounts] = useState(null);
    const [draftMessage, setDraftMessage] = useState('');
    const [template, setTemplate] = useState('');
    const [messageType, setMessageType] = useState('custom');
    const [recipientState, setRecipientState] = useState(null);
    const recipient = recipientState && recipientState.storeId === selectedStoreId ? recipientState.customer : null;
    const applyTemplate = key => {
        setTemplate(key);
        const item = templates.find(t => t.key === key);
        if (item) {
            setDraftMessage(recipient ? item.text.replaceAll('{{customer_name}}', recipient.name) : item.text);
            setMessageType(item.type);
        }
    };
    const selectRecipient = customer => {
        setRecipientState(customer ? { customer, storeId: selectedStoreId } : null);
        setDraftMessage(text => {
            let next = text;
            if (template && recipient?.name) next = next.replaceAll(recipient.name, '{{customer_name}}');
            return customer ? next.replaceAll('{{customer_name}}', customer.name) : next;
        });
    };
    useEffect(() => { setRecipientState(null); setDraftMessage(''); setTemplate(''); setMessageType('custom'); }, [selectedStoreId]);
    const [provider, setProvider] = useState('mock');
    const [scope, setScope] = useState(selectedStoreId ? 'store' : 'tenant');
    const [detail, setDetail] = useState(null);
    const [configKey, setConfigKey] = useState(0);
    const loadSequence = useRef(0);
    const go = key => { setParams(key === 'overview' ? {} : { section: key }); setError(''); setResult(null); setDetail(null); };
    const load = useCallback(async (silent = false) => {
        const sequence = ++loadSequence.current;
        if (!silent) { setLoading(true); setLoadError(''); }
        const query = { ...filters, ...(status ? { status } : {}) };
        const [s, h, ...stats] = await Promise.allSettled([
            silent ? Promise.resolve(null) : api.settings(), api.history({ ...query, page, page_size: pageSize }),
            ...statuses.map(state => api.history({ ...filters, status: state, page: 1, page_size: 1 })),
        ]);
        if (sequence !== loadSequence.current) return;
        if (!silent && s.status === 'fulfilled') { setSettings(s.value); setProvider(s.value?.provider || 'mock'); setConfigKey(k => k + 1); }
        else if (!silent && s.status === 'rejected') { setSettings(null); setLoadError(extractApiError(s.reason)); }
        if (h.status === 'fulfilled') setHistory(h.value);
        else { setHistory(null); setLoadError(extractApiError(h.reason)); }
        setCounts(stats.every(x => x.status === 'fulfilled') ? Object.fromEntries(statuses.map((k, i) => [k, stats[i].value.total])) : null);
        if (!silent) setLoading(false);
    }, [selectedStoreId, page, pageSize, status, filters]);
    useEffect(() => { load(); return () => { loadSequence.current += 1; }; }, [load]);
    useEffect(() => {
        if (section !== 'history') return;
        let active = true;
        const ids = [...new Set((history?.items || []).map(x => x.customer_id).filter(Boolean))];
        ids.forEach(async id => {
            const key = String(selectedStoreId || 'tenant') + ':' + id;
            if (historyNameCache.current.has(key)) {
                if (active) setHistoryNames(old => ({ ...old, [key]: historyNameCache.current.get(key) }));
                return;
            }
            try {
                const { data } = await apiClient.get('/customers/' + id, { storeContext: selectedStoreId });
                const name = data?.name || data?.customer?.name;
                if (name) {
                    historyNameCache.current.set(key, name);
                    if (active) setHistoryNames(old => ({ ...old, [key]: name }));
                }
            } catch { /* Keep the phone number visible if the customer is unavailable. */ }
        });
        return () => { active = false; };
    }, [history, section, selectedStoreId]);
    const historyCustomerName = x => x?.customer_name ||
        historyNames[String(selectedStoreId || 'tenant') + ':' + x?.customer_id];
    useEffect(() => {
        if (loading || busy || !['overview', 'history'].includes(section)) return;
        const refresh = () => { if (!document.hidden) load(true); };
        const timer = window.setInterval(refresh, 30000);
        document.addEventListener('visibilitychange', refresh);
        return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
    }, [load, loading, busy, section]);
    useEffect(() => { setScope(selectedStoreId ? 'store' : 'tenant'); }, [selectedStoreId]);
    const run = async (fn, label, refresh = true) => {
        if (busy) return;
        setBusy(true); setError(''); setResult(null);
        try {
            const data = await fn();
            setResult({ label, data });
            if (refresh) await load();
            return data;
        } catch (e) { setError(extractApiError(e)); }
        finally { setBusy(false); }
    };
    const input = (f, key) => String(f.get(key) || '').trim();
    const validate = (ok, message) => { if (!ok) setError(message); return ok; };
    const send = f => {
        const phone = input(f, 'phone'), customer = input(f, 'customer_id'), message = input(f, 'message');
        if (!validate(!/\{\{[^}]+\}\}/.test(message), 'Replace all template placeholders before sending.')) return;
        if (!validate(customer ? positiveId(customer) : phoneValid(phone), 'Enter a valid phone number or customer ID.')) return;
        run(() => api.send({ ...(customer ? { customer_id: Number(customer) } : { phone }), message,
            message_type: input(f, 'message_type'), ...(input(f, 'dlt_template_id') ? { dlt_template_id: input(f, 'dlt_template_id') } : {}) }), 'SMS request completed');
    };
    const save = f => {
        const data = { provider };
        switches.forEach(([k]) => { data[k] = f.has(k); });
        ['sender_id', 'twilio_account_sid', 'twilio_messaging_service_sid', 'twilio_auth_token',
            'exotel_account_sid', 'exotel_base_url', 'exotel_api_key', 'exotel_api_secret',
            'dlt_entity_id', 'dlt_invoice_template_id', 'dlt_otp_template_id', 'dlt_general_template_id', 'khata_min_balance']
            .forEach(k => { if (input(f, k)) data[k] = input(f, k); });
        if (!validate(scope !== 'store' || !!selectedStoreId, 'Select a store in the top bar first.')) return;
        run(() => api.save(data, scope), 'SMS settings saved');
    };
    const items = history?.items || [];
    const estimate = smsEstimate(draftMessage);
    const exportHistory = () => run(async () => {
        const query = { ...filters, ...(status ? { status } : {}), page_size: 100 };
        const first = await api.history({ ...query, page: 1 });
        const rows = [...(first.items || [])];
        const pages = first.total_pages || Math.ceil((first.total || 0) / 100);
        for (let p = 2; p <= pages; p++) {
            const next = await api.history({ ...query, page: p });
            rows.push(...(next.items || []));
        }
        downloadHistory(rows);
        return null;
    }, 'CSV exported', false);
    const metrics = [
        ['SMS provider', settings?.provider || '—', BsPlug],
        ['SMS status', settings ? (settings.is_enabled ? 'Enabled' : 'Disabled') : '—', BsChatLeftText],
        ['Message history', history?.total ?? '—', BsListUl],
        ['Failed on page', history ? items.filter(x => x.status === 'FAILED').length : '—', BsSend],
    ];
    const configField = (key, label, secret = false) => <Field key={key} label={label} name={key}
        type={secret ? 'password' : 'text'} autoComplete={secret ? 'new-password' : 'off'}
        defaultValue={secret ? '' : settings?.[key] || ''} hint={secret ? 'Leave blank to keep the saved secret.' : undefined} />;
    return <main className="sms-page">
        <PageHeader className="sms-header" title="SMS Workspace" subtitle="Manage SMS delivery, customer messages and reminders."
            icon={<BsChatLeftText />} />
        <TabGroup className="sms-nav" tabs={tabs.map(([id, label, Icon]) => ({ id, label, icon: <Icon /> }))} activeTab={section} onChange={go} />
        <InlineAlert message={loadError} />
        <InlineAlert message={error} />
        {result && <div className={result.data?.status === 'FAILED' ? 'sms-error' : 'sms-result'} role="status"><b>{result.label}</b>
            {result.data?.status && <span> · {result.data.status}</span>}
            {result.data?.message && <div>{result.data.message}</div>}
            {['sent', 'failed', 'total', 'sent_count', 'failed_count', 'total_customers'].filter(k => result.data?.[k] != null)
                .map(k => <div key={k}>{k.replaceAll('_', ' ')} · {String(result.data[k])}</div>)}</div>}
        <div className="sms-body">
        {section === 'overview' && <>
            <KpiGrid className="sms-metrics" columns={4}>{metrics.map(([label, value, Icon], i) =>
                <KpiCard key={label} title={label} value={String(value)} icon={<Icon />}
                    accentColor={['#2563eb', '#059669', '#7c3aed', '#d97706'][i]} />)}</KpiGrid>
            <Card title="Delivery analytics" subtitle="Message status totals for the current history filters." icon={BsListUl}>
                {counts ? <div className="sms-analytics">{statuses.map(s => {
                    const total = Object.values(counts).reduce((a, b) => a + b, 0);
                    return <button key={s} className="sms-stat" onClick={() => { setStatus(s); setPage(1); go('history'); }}>
                        <span>{s}</span><strong>{counts[s]}</strong>
                        <i><em className={s.toLowerCase()} style={{ width: (total ? counts[s] / total * 100 : 0) + '%' }} /></i>
                    </button>;
                })}</div> : <div className="sms-empty">{loading ? 'Loading…' : 'Analytics unavailable.'}</div>}
            </Card>
            <Card title="Recent messages" subtitle="Latest SMS records for the selected store." icon={BsListUl}>
                {items.length ? <div className="sms-recent">{items.slice(0, 5).map(x => <div key={x.id}><b>{x.recipient_phone}</b><span>{x.status}</span><small>{date(x.created_at)}</small></div>)}</div>
                    : <div className="sms-empty">{loading ? 'Loading…' : 'No SMS messages found.'}</div>}
                <div className="sms-actions"><button className="sms-secondary" onClick={() => go('history')}>View history</button></div>
            </Card>
        </>}
        {section === 'connection' && <Card title="SMS connection" subtitle="Configure your SMS provider and automatic notifications." icon={BsPlug}>
            {settings ? <form key={configKey} className="sms-form" onSubmit={e => { e.preventDefault(); save(new FormData(e.currentTarget)); }}>
                <small className="sms-note">Effective settings source: {settings.source || 'unknown'}. Saving applies to the scope selected below.</small>
                <div className="sms-grid">
                    <Field label="Settings scope"><select value={scope} onChange={e => setScope(e.target.value)}><option value="tenant">Tenant</option><option value="store">Selected store</option></select></Field>
                    <Field label="Provider"><select value={provider} onChange={e => setProvider(e.target.value)}><option value="mock">Mock (testing)</option><option value="twilio">Twilio</option><option value="exotel">Exotel</option></select></Field>
                    {configField('sender_id', 'Sender ID')}
                    {provider === 'twilio' && <>{configField('twilio_account_sid', 'Twilio account SID')}{configField('twilio_messaging_service_sid', 'Messaging service SID')}{configField('twilio_auth_token', 'Twilio auth token', true)}</>}
                    {provider === 'exotel' && <>{configField('exotel_account_sid', 'Exotel account SID')}{configField('exotel_base_url', 'Exotel base URL')}{configField('exotel_api_key', 'Exotel API key', true)}{configField('exotel_api_secret', 'Exotel API secret', true)}</>}
                    {configField('dlt_entity_id', 'DLT entity ID')}{configField('dlt_invoice_template_id', 'DLT invoice template ID')}
                    {configField('dlt_otp_template_id', 'DLT OTP template ID')}{configField('dlt_general_template_id', 'DLT general template ID')}
                    <Field label="Khata minimum balance (₹)" name="khata_min_balance" type="number" min="0" max="999999.99" step="0.01" defaultValue={settings.khata_min_balance || '100.00'} />
                </div>
                <div className="sms-checks">{switches.map(([k, label]) => <label key={k}><input type="checkbox" name={k} defaultChecked={!!settings[k]} />{label}</label>)}</div>
                <div className="sms-actions"><Button type="submit" variant="primary" loading={busy}>Save settings</Button></div>
            </form> : <div className="sms-empty">{loading ? 'Loading settings…' : 'Settings unavailable. Refresh to try again.'}</div>}
        </Card>}
        {section === 'connection' && <ActionForm title="Test connection" subtitle="Send a test SMS using the active provider. This may incur charges." icon={BsSend} busy={busy} button="Send test SMS"
            onSubmit={f => { if (validate(phoneValid(input(f, 'phone')), 'Enter a valid phone number.')) run(() => api.test(input(f, 'phone'), input(f, 'message') || undefined), 'Test SMS response received'); }}>
            <Field label="Phone number" name="phone" type="tel" placeholder="+91..." required />
            <Field label="Test message" name="message" minLength={2} maxLength={500} placeholder="Optional" />
        </ActionForm>}
        {section === 'messaging' && <MessagingPanel key={selectedStoreId || 'tenant'} storeId={selectedStoreId}
            recipient={recipient} onSelect={selectRecipient} template={template} applyTemplate={applyTemplate}
            messageType={messageType} setMessageType={setMessageType} message={draftMessage} setMessage={setDraftMessage}
            estimate={estimate} busy={busy} onSubmit={send} />}
        {section === 'invoices' && <InvoiceSmsPanel key={selectedStoreId || 'tenant'} storeId={selectedStoreId} busy={busy}
            onSend={(id, force, storeContext) => run(() => api.invoice(id, force, storeContext), 'Invoice SMS request completed')} />}
        {section === 'khata' && <>
            <ActionForm title="Customer reminder" subtitle="Send a balance reminder to one customer." icon={BsCurrencyRupee} busy={busy} button="Send reminder" className="sms-khata-form"
                onSubmit={f => { if (validate(positiveId(input(f, 'id')), 'Enter a valid customer ID.')) run(() => api.reminder(Number(input(f, 'id')), input(f, 'message')), 'Reminder request completed'); }}>
                <CustomerPicker key={'khata-' + selectedStoreId} name="id" storeId={selectedStoreId} required />
                <Field label="Custom message (optional)" hint="Leave blank to use the configured reminder message.">
                    <textarea name="message" minLength={2} maxLength={1600} rows={3} placeholder="Write a reminder..." />
                </Field>
            </ActionForm>
            <ActionForm title="Broadcast Khata reminders" subtitle="Send reminders to eligible customers. This may incur charges." icon={BsSend} busy={busy} button="Broadcast reminders"
                onSubmit={f => { if (window.confirm('Send reminder SMS to all eligible customers?')) run(() => api.broadcast(input(f, 'balance')), 'Broadcast request completed'); }}>
                <Field label="Minimum balance (₹)" name="balance" type="number" min="0" max="999999.99" step="0.01" required defaultValue={settings?.khata_min_balance || '100.00'} />
            </ActionForm>
        </>}
        {section === 'history' && <Card title="SMS message history" subtitle="Review delivery status and retry failed messages." icon={BsListUl}>
            <form className="sms-history-filters" key={JSON.stringify(filters)} onSubmit={e => {
                e.preventDefault();
                const f = new FormData(e.currentTarget), next = {};
                ['customer_id', 'invoice_id'].forEach(k => { if (f.get(k)) next[k] = Number(f.get(k)); });
                if (f.get('message_type')) next.message_type = f.get('message_type');
                setPage(1); setFilters(next);
            }}>
                <Field label="Customer ID" name="customer_id" type="number" min="1" defaultValue={filters.customer_id || ''} />
                <Field label="Invoice ID" name="invoice_id" type="number" min="1" defaultValue={filters.invoice_id || ''} />
                <Field label="Message type"><select name="message_type" defaultValue={filters.message_type || ''}>
                    <option value="">All types</option>{[...messageTypes, 'test'].map(t => <option key={t} value={t}>{messageTypeLabel(t)}</option>)}
                </select></Field>
                <Button variant="primary" type="submit">Apply filters</Button>
                <Button onClick={() => { setFilters({}); setStatus(''); setPage(1); }}>Reset</Button>
                <Button disabled={busy || loading} onClick={exportHistory} icon={<BsDownload />}>Export CSV</Button>
            </form>
            <div className="sms-filter"><Field label="Status"><select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
                <option value="">All statuses</option>{statuses.map(s => <option key={s}>{s}</option>)}
            </select></Field></div>
            <div className="sms-history-table"><DataTable rows={items} loading={loading} emptyText="No SMS messages found." page={page} pageSize={pageSize}
                total={history?.total || 0} totalPages={history?.total_pages} itemLabel="messages" onPageChange={setPage}
                onPageSizeChange={size => { setPageSize(size); setPage(1); }}
                columns={[
                    { key: 'recipient_phone', label: 'Recipient', render: x => <div className="sms-history-recipient">
                        {historyCustomerName(x) && <strong>{historyCustomerName(x)}</strong>}<span>{x.recipient_phone || '—'}</span>
                    </div> },
                    { key: 'message', label: 'Message', render: x => <span className="sms-history-message">{x.message || '—'}</span> },
                    { key: 'message_type', label: 'Type', render: x => <span className="sms-history-type">{messageTypeLabel(x.message_type)}</span> },
                    { key: 'created_at', label: 'Created', render: x => date(x.created_at) },
                    { key: 'status', label: 'Status', render: x => <StatusBadge label={x.status} variant={x.status === 'FAILED' ? 'danger' : x.status === 'PENDING' ? 'warning' : 'success'} /> },
                    { key: 'actions', label: 'Action', render: x => <div className="sms-row-actions">
                        <Button size="sm" disabled={busy} onClick={() => run(async () => { const d = await api.details(x.id); setDetail(d); return null; }, 'Message details loaded', false)}>Details</Button>
                        {x.status === 'FAILED' && <Button size="sm" disabled={busy} onClick={() => { if (window.confirm('Retry this failed SMS?')) run(() => api.retry(x.id), 'Retry request completed'); }}>Retry</Button>}
                    </div> },
                ]} /></div>
            {detail && <div className="sms-detail"><b>Message #{detail.id}</b><p>{detail.message}</p>
                <dl>{[['Recipient', detail.recipient_phone], ['Status', detail.status], ['Type', messageTypeLabel(detail.message_type)],
                    ['Customer ID', detail.customer_id], ['Invoice ID', detail.invoice_id], ['Provider', detail.provider],
                    ['Provider message ID', detail.provider_message_id], ['DLT template ID', detail.dlt_template_id],
                    ['Attempts', detail.attempt_count], ['Created', date(detail.created_at)], ['Sent', date(detail.sent_at)],
                    ['Delivered', date(detail.delivered_at)]].map(([label, value]) => <React.Fragment key={label}>
                        <dt>{label}</dt><dd>{value ?? '—'}</dd></React.Fragment>)}</dl>
                {detail.error_message && <p>{detail.error_message}</p>}<button className="sms-secondary" onClick={() => setDetail(null)}>Close</button></div>}
        </Card>}
        </div>
    </main>;
}
