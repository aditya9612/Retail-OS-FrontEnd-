import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import {
    BsDownload,
    BsJournalText,
    BsReceipt,
    BsSend,
    BsStarFill,
    BsWallet2,
} from 'react-icons/bs';
import {
    createNote,
    creditWallet,
    debitWallet,
    earnLoyalty,
    exportCustomerLedgerPdf,
    getCustomerLedger,
    getCustomerOrders,
    getCustomerWallet,
    getLoyaltyHistory,
    getNotesByCustomerId,
    getWalletTransactions,
    recordCustomerLedgerPayment,
    redeemLoyalty,
    sendCustomerLedgerPdf,
    updateCreditLimit,
} from '../../../services/customer';
import { formatExactCurrency } from '../../../utils/currencyFormat';
import { extractManagerError, normalizeListResponse } from '../../../components/manager/managerErrorUtils';
import {
    Button,
    FormGrid,
    SectionCard,
    SelectInput,
    SlideDrawer,
    SummaryStrip,
    SummaryStripItem,
    TabGroup,
    TextareaInput,
    TextInput,
} from '../../../components/ui';

const formatDateTime = (val) => {
    if (!val) return '—';
    const d = new Date(val);
    return Number.isNaN(d.getTime())
        ? String(val)
        : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
};

const CustomerLedgerDrawer = ({ customer, storeId, onClose, onUpdated }) => {
    const [drawerTab, setDrawerTab] = useState('khata'); // 'khata' | 'wallet' | 'orders'
    const [loading, setLoading] = useState(false);
    const [busy, setBusy] = useState(false);

    const [wallet, setWallet] = useState(null);
    const [walletTxns, setWalletTxns] = useState([]);
    const [loyaltyHistory, setLoyaltyHistory] = useState([]);
    const [ledger, setLedger] = useState(null);
    const [orders, setOrders] = useState([]);
    const [notes, setNotes] = useState([]);

    const [creditLimitInput, setCreditLimitInput] = useState('0');
    const [khataPayForm, setKhataPayForm] = useState({ amount: '', payment_method: 'cash', reference_no: '', notes: '' });
    const [walletForm, setWalletForm] = useState({ type: 'credit', amount: '', reference_no: '', remarks: '' });
    const [loyaltyForm, setLoyaltyForm] = useState({ type: 'earn', points: '', reason: '' });
    const [noteText, setNoteText] = useState('');

    const loadDetails = useCallback(async () => {
        if (!customer?.id) return;
        setLoading(true);
        try {
            const [wRes, wtRes, lhRes, lRes, oRes, nRes] = await Promise.all([
                getCustomerWallet(customer.id).catch(() => null),
                getWalletTransactions(customer.id, { page: 1, page_size: 20 }).catch(() => []),
                getLoyaltyHistory(customer.id, { page: 1, page_size: 20 }).catch(() => []),
                getCustomerLedger(customer.id).catch(() => null),
                getCustomerOrders(customer.id, { store_id: storeId }).catch(() => []),
                getNotesByCustomerId(customer.id).catch(() => []),
            ]);
            setWallet(wRes?.data || wRes);
            setWalletTxns(normalizeListResponse(wtRes).items);
            setLoyaltyHistory(normalizeListResponse(lhRes).items);
            setLedger(lRes?.data || lRes);
            setOrders(normalizeListResponse(oRes).items);
            setNotes(normalizeListResponse(nRes).items);
        } finally {
            setLoading(false);
        }
    }, [customer?.id, storeId]);

    useEffect(() => {
        if (customer?.id) {
            setDrawerTab('khata');
            setCreditLimitInput(String(customer.credit_limit ?? 0));
            setKhataPayForm({ amount: '', payment_method: 'cash', reference_no: '', notes: '' });
            setWalletForm({ type: 'credit', amount: '', reference_no: '', remarks: '' });
            setLoyaltyForm({ type: 'earn', points: '', reason: '' });
            setNoteText('');
            loadDetails();
        }
    }, [customer, loadDetails]);

    const runAction = async (fn, successMsg) => {
        if (busy) return;
        setBusy(true);
        try {
            await fn();
            toast.success(successMsg);
            await loadDetails();
            if (onUpdated) onUpdated();
        } catch (err) {
            toast.error(extractManagerError(err, 'Action failed.').message);
        } finally {
            setBusy(false);
        }
    };

    const handleDownloadLedgerPdf = async () => {
        if (!customer?.id) return;
        try {
            const res = await exportCustomerLedgerPdf(customer.id);
            const blob = res.data instanceof Blob ? res.data : new Blob([res.data], { type: 'application/pdf' });
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `Ledger_${customer.name || customer.id}.pdf`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            window.URL.revokeObjectURL(url);
            toast.success('Customer ledger PDF downloaded.');
        } catch (err) {
            toast.error(extractManagerError(err, 'Failed to download ledger PDF.').message);
        }
    };

    const handleSendLedgerPdf = async () => {
        if (!customer?.id || busy) return;
        runAction(
            () => sendCustomerLedgerPdf(customer.id, { channel: 'whatsapp' }),
            'Customer ledger PDF sent.'
        );
    };

    const walletBalance = wallet?.current_balance ?? wallet?.balance ?? customer?.wallet_balance ?? 0;
    const ledgerDue = ledger?.outstanding_balance ?? customer?.outstanding_balance ?? 0;
    const ledgerEntries = Array.isArray(ledger?.entries)
        ? ledger.entries
        : Array.isArray(ledger?.transactions)
          ? ledger.transactions
          : [];

    return (
        <SlideDrawer
            open={Boolean(customer)}
            onClose={onClose}
            title={customer?.name || ''}
            subtitle={`${customer?.phone || ''}${customer?.email ? ` · ${customer.email}` : ''}`}
        >
            {customer && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <SummaryStrip>
                        <SummaryStripItem label="Wallet Balance" value={formatExactCurrency(walletBalance)} />
                        <SummaryStripItem
                            label="Khata Due"
                            value={formatExactCurrency(ledgerDue)}
                            valueColor={Number(ledgerDue) > 0 ? '#dc2626' : '#059669'}
                        />
                        <SummaryStripItem
                            label="Credit Limit"
                            value={formatExactCurrency(ledger?.credit_limit ?? customer.credit_limit ?? 0)}
                        />
                        <SummaryStripItem
                            label="Loyalty Points"
                            value={`${Number(customer.loyalty_points ?? 0)} pts`}
                            valueColor="#d97706"
                        />
                    </SummaryStrip>

                    <TabGroup
                        activeTab={drawerTab}
                        onChange={setDrawerTab}
                        style={{ marginBottom: 0, width: '100%' }}
                        tabs={[
                            { id: 'khata', label: 'Khata & Credit', icon: <BsReceipt size={13} /> },
                            { id: 'wallet', label: 'Wallet & Loyalty', icon: <BsWallet2 size={13} /> },
                            { id: 'orders', label: 'Orders & Notes', icon: <BsJournalText size={13} /> },
                        ]}
                    />

                    {drawerTab === 'khata' && (
                        <>
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
                                <Button variant="secondary" size="sm" onClick={handleSendLedgerPdf} loading={busy} icon={<BsSend size={12} />}>
                                    Send Ledger PDF
                                </Button>
                                <Button variant="secondary" size="sm" onClick={handleDownloadLedgerPdf} icon={<BsDownload size={12} />}>
                                    Download PDF
                                </Button>
                            </div>

                            <SectionCard title="Credit Limit (₹)">
                                <form
                                    onSubmit={(e) => {
                                        e.preventDefault();
                                        runAction(
                                            () => updateCreditLimit(customer.id, Number(creditLimitInput || 0)),
                                            'Credit limit updated.'
                                        );
                                    }}
                                    style={{ display: 'flex', gap: 8 }}
                                >
                                    <TextInput
                                        type="number"
                                        min="0"
                                        value={creditLimitInput}
                                        onChange={(e) => setCreditLimitInput(e.target.value)}
                                    />
                                    <Button type="submit" variant="secondary" loading={busy}>
                                        Update
                                    </Button>
                                </form>
                            </SectionCard>

                            <SectionCard title="Record Khata Payment">
                                <form
                                    onSubmit={(e) => {
                                        e.preventDefault();
                                        const amt = Number(khataPayForm.amount);
                                        if (!Number.isFinite(amt) || amt <= 0) {
                                            toast.warning('Enter a valid payment amount.');
                                            return;
                                        }
                                        runAction(async () => {
                                            await recordCustomerLedgerPayment(customer.id, {
                                                amount: amt,
                                                payment_method: khataPayForm.payment_method,
                                                ...(khataPayForm.reference_no.trim()
                                                    ? { reference_no: khataPayForm.reference_no.trim() }
                                                    : {}),
                                                ...(khataPayForm.notes.trim() ? { notes: khataPayForm.notes.trim() } : {}),
                                            });
                                            setKhataPayForm({ amount: '', payment_method: 'cash', reference_no: '', notes: '' });
                                        }, 'Khata payment recorded.');
                                    }}
                                    style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
                                >
                                    <FormGrid>
                                        <TextInput
                                            type="number"
                                            min="1"
                                            step="0.01"
                                            placeholder="Amount (₹)"
                                            value={khataPayForm.amount}
                                            onChange={(e) => setKhataPayForm((p) => ({ ...p, amount: e.target.value }))}
                                        />
                                        <SelectInput
                                            value={khataPayForm.payment_method}
                                            onChange={(e) => setKhataPayForm((p) => ({ ...p, payment_method: e.target.value }))}
                                        >
                                            <option value="cash">Cash</option>
                                            <option value="upi">UPI</option>
                                            <option value="card">Card</option>
                                            <option value="bank_transfer">Bank Transfer</option>
                                        </SelectInput>
                                    </FormGrid>
                                    <TextInput
                                        type="text"
                                        placeholder="Reference No (optional)"
                                        value={khataPayForm.reference_no}
                                        onChange={(e) => setKhataPayForm((p) => ({ ...p, reference_no: e.target.value }))}
                                    />
                                    <Button type="submit" variant="primary" loading={busy}>
                                        Record Payment
                                    </Button>
                                </form>
                            </SectionCard>

                            <SectionCard title={`Ledger Entries (${ledgerEntries.length})`}>
                                {loading ? (
                                    <div style={{ color: '#64748b', fontSize: 13 }}>Loading ledger…</div>
                                ) : ledgerEntries.length === 0 ? (
                                    <div style={{ color: '#64748b', fontSize: 13 }}>No ledger entries yet.</div>
                                ) : (
                                    ledgerEntries.slice(0, 10).map((ent, idx) => (
                                        <div
                                            key={ent.id || idx}
                                            style={{
                                                padding: '8px 0',
                                                borderBottom: '1px solid #f1f5f9',
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                fontSize: 13,
                                            }}
                                        >
                                            <div>
                                                <div style={{ fontWeight: 600 }}>
                                                    {ent.description || ent.entry_type || ent.type || 'Transaction'}
                                                </div>
                                                <div style={{ fontSize: 11.5, color: '#64748b' }}>
                                                    {formatDateTime(ent.created_at || ent.date)}
                                                </div>
                                            </div>
                                            <strong>{formatExactCurrency(ent.amount ?? 0)}</strong>
                                        </div>
                                    ))
                                )}
                            </SectionCard>
                        </>
                    )}

                    {drawerTab === 'wallet' && (
                        <>
                            <SectionCard title="Wallet Credit / Debit">
                                <form
                                    onSubmit={(e) => {
                                        e.preventDefault();
                                        const amt = Number(walletForm.amount);
                                        if (!Number.isFinite(amt) || amt <= 0) {
                                            toast.warning('Enter a valid wallet amount.');
                                            return;
                                        }
                                        const payload = {
                                            customer_id: Number(customer.id),
                                            amount: amt,
                                            reference_no: walletForm.reference_no.trim() || `MGR-${Date.now()}`,
                                            ...(walletForm.remarks.trim() ? { remarks: walletForm.remarks.trim() } : {}),
                                        };
                                        runAction(async () => {
                                            if (walletForm.type === 'credit') await creditWallet(payload);
                                            else await debitWallet(payload);
                                            setWalletForm({ type: walletForm.type, amount: '', reference_no: '', remarks: '' });
                                        }, `Wallet ${walletForm.type} applied.`);
                                    }}
                                    style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
                                >
                                    <FormGrid>
                                        <SelectInput
                                            value={walletForm.type}
                                            onChange={(e) => setWalletForm((p) => ({ ...p, type: e.target.value }))}
                                        >
                                            <option value="credit">Credit (+)</option>
                                            <option value="debit">Debit (-)</option>
                                        </SelectInput>
                                        <TextInput
                                            type="number"
                                            min="1"
                                            step="0.01"
                                            placeholder="Amount (₹)"
                                            value={walletForm.amount}
                                            onChange={(e) => setWalletForm((p) => ({ ...p, amount: e.target.value }))}
                                        />
                                    </FormGrid>
                                    <TextInput
                                        type="text"
                                        placeholder="Remarks (optional)"
                                        value={walletForm.remarks}
                                        onChange={(e) => setWalletForm((p) => ({ ...p, remarks: e.target.value }))}
                                    />
                                    <Button type="submit" variant="secondary" loading={busy}>
                                        Apply Wallet {walletForm.type === 'credit' ? 'Credit' : 'Debit'}
                                    </Button>
                                </form>
                            </SectionCard>

                            <SectionCard title="Loyalty Points Adjustment" icon={<BsStarFill />} iconVariant="warning">
                                <form
                                    onSubmit={(e) => {
                                        e.preventDefault();
                                        const pts = Number(loyaltyForm.points);
                                        if (!Number.isFinite(pts) || pts <= 0) {
                                            toast.warning('Enter valid loyalty points.');
                                            return;
                                        }
                                        runAction(async () => {
                                            if (loyaltyForm.type === 'earn') {
                                                await earnLoyalty({
                                                    customer_id: Number(customer.id),
                                                    points: pts,
                                                    reason: loyaltyForm.reason.trim() || 'Store Manager Bonus Points',
                                                });
                                            } else {
                                                await redeemLoyalty({
                                                    customer_id: Number(customer.id),
                                                    points: pts,
                                                });
                                            }
                                            setLoyaltyForm({ type: loyaltyForm.type, points: '', reason: '' });
                                        }, `Loyalty points ${loyaltyForm.type === 'earn' ? 'awarded' : 'redeemed'}.`);
                                    }}
                                    style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
                                >
                                    <FormGrid>
                                        <SelectInput
                                            value={loyaltyForm.type}
                                            onChange={(e) => setLoyaltyForm((p) => ({ ...p, type: e.target.value }))}
                                        >
                                            <option value="earn">Earn (+)</option>
                                            <option value="redeem">Redeem (-)</option>
                                        </SelectInput>
                                        <TextInput
                                            type="number"
                                            min="1"
                                            placeholder="Points"
                                            value={loyaltyForm.points}
                                            onChange={(e) => setLoyaltyForm((p) => ({ ...p, points: e.target.value }))}
                                        />
                                    </FormGrid>
                                    {loyaltyForm.type === 'earn' && (
                                        <TextInput
                                            type="text"
                                            placeholder="Reason (e.g. Festival bonus)"
                                            value={loyaltyForm.reason}
                                            onChange={(e) => setLoyaltyForm((p) => ({ ...p, reason: e.target.value }))}
                                        />
                                    )}
                                    <Button type="submit" variant="primary" loading={busy}>
                                        {loyaltyForm.type === 'earn' ? 'Award Points' : 'Redeem Points'}
                                    </Button>
                                </form>
                            </SectionCard>

                            <SectionCard title={`Wallet Transactions (${walletTxns.length})`}>
                                {walletTxns.length === 0 ? (
                                    <div style={{ color: '#64748b', fontSize: 13 }}>No wallet transactions yet.</div>
                                ) : (
                                    walletTxns.slice(0, 8).map((tx, idx) => (
                                        <div
                                            key={tx.id || idx}
                                            style={{
                                                padding: '8px 0',
                                                borderBottom: '1px solid #f1f5f9',
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                fontSize: 13,
                                            }}
                                        >
                                            <div>
                                                <div style={{ fontWeight: 600 }}>
                                                    {tx.remarks || tx.transaction_type || tx.reference_no || 'Wallet Txn'}
                                                </div>
                                                <div style={{ fontSize: 11.5, color: '#64748b' }}>
                                                    {formatDateTime(tx.created_at)}
                                                </div>
                                            </div>
                                            <strong>{formatExactCurrency(tx.amount ?? 0)}</strong>
                                        </div>
                                    ))
                                )}
                            </SectionCard>

                            <SectionCard title={`Loyalty History (${loyaltyHistory.length})`}>
                                {loyaltyHistory.length === 0 ? (
                                    <div style={{ color: '#64748b', fontSize: 13 }}>No loyalty point history yet.</div>
                                ) : (
                                    loyaltyHistory.slice(0, 8).map((item, idx) => (
                                        <div
                                            key={item.id || idx}
                                            style={{
                                                padding: '8px 0',
                                                borderBottom: '1px solid #f1f5f9',
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                fontSize: 13,
                                            }}
                                        >
                                            <div>
                                                <div style={{ fontWeight: 600 }}>{item.reason || item.type || 'Points'}</div>
                                                <div style={{ fontSize: 11.5, color: '#64748b' }}>
                                                    {formatDateTime(item.created_at)}
                                                </div>
                                            </div>
                                            <strong>{Number(item.points ?? 0)} pts</strong>
                                        </div>
                                    ))
                                )}
                            </SectionCard>
                        </>
                    )}

                    {drawerTab === 'orders' && (
                        <>
                            <SectionCard title="Add Branch Note">
                                <form
                                    onSubmit={(e) => {
                                        e.preventDefault();
                                        if (!noteText.trim()) return;
                                        runAction(async () => {
                                            await createNote({ customer_id: Number(customer.id), note: noteText.trim() });
                                            setNoteText('');
                                        }, 'Customer note saved.');
                                    }}
                                    style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
                                >
                                    <TextareaInput
                                        rows={2}
                                        value={noteText}
                                        onChange={(e) => setNoteText(e.target.value)}
                                        placeholder="Add follow-up or preference note…"
                                    />
                                    <Button type="submit" variant="secondary" loading={busy}>
                                        Save Note
                                    </Button>
                                </form>
                            </SectionCard>

                            <SectionCard title={`Notes (${notes.length})`}>
                                {notes.length === 0 ? (
                                    <div style={{ color: '#64748b', fontSize: 13 }}>No notes saved yet.</div>
                                ) : (
                                    notes.map((n, idx) => (
                                        <div key={n.id || idx} style={{ padding: '8px 0', borderBottom: '1px solid #f1f5f9', fontSize: 13 }}>
                                            <div>{n.note || n.content}</div>
                                            <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                                                {formatDateTime(n.created_at)}
                                            </div>
                                        </div>
                                    ))
                                )}
                            </SectionCard>

                            <SectionCard title={`Recent Branch Orders (${orders.length})`}>
                                {orders.length === 0 ? (
                                    <div style={{ color: '#64748b', fontSize: 13 }}>No recent orders found.</div>
                                ) : (
                                    orders.map((o) => (
                                        <div
                                            key={o.id}
                                            style={{
                                                padding: '8px 0',
                                                borderBottom: '1px solid #f1f5f9',
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                fontSize: 13,
                                            }}
                                        >
                                            <div>
                                                <strong>{o.order_number || `#${o.id}`}</strong>
                                                <div style={{ fontSize: 11.5, color: '#64748b' }}>
                                                    {o.status || ''} · {formatDateTime(o.created_at)}
                                                </div>
                                            </div>
                                            <strong>{formatExactCurrency(o.total_amount ?? 0)}</strong>
                                        </div>
                                    ))
                                )}
                            </SectionCard>
                        </>
                    )}
                </div>
            )}
        </SlideDrawer>
    );
};

export default CustomerLedgerDrawer;
