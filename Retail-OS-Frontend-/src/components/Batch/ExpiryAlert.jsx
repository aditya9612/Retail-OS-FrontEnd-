import React from "react";

const parseDateSafe = (val) => {
    if (!val) return null;
    if (val instanceof Date) {
        return isNaN(val.getTime()) ? null : new Date(val.getFullYear(), val.getMonth(), val.getDate(), 0, 0, 0, 0);
    }
    if (typeof val === 'number') {
        const d = new Date(val);
        return isNaN(d.getTime()) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
    }
    if (typeof val !== 'string') return null;
    const s = val.trim();
    if (!s) return null;

    if (s.includes('T') || s.includes('Z')) {
        const d = new Date(s);
        if (!isNaN(d.getTime())) {
            return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
        }
    }

    const ymd = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (ymd) {
        return new Date(parseInt(ymd[1], 10), parseInt(ymd[2], 10) - 1, parseInt(ymd[3], 10), 0, 0, 0, 0);
    }

    const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (dmy) {
        return new Date(parseInt(dmy[3], 10), parseInt(dmy[2], 10) - 1, parseInt(dmy[1], 10), 0, 0, 0, 0);
    }

    const standard = new Date(s);
    if (!isNaN(standard.getTime())) {
        return new Date(standard.getFullYear(), standard.getMonth(), standard.getDate(), 0, 0, 0, 0);
    }

    return null;
};

const ExpiryAlert = ({ batches }) => {
    const today = new Date();
    const todayZero = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0, 0);

    const alerts = (Array.isArray(batches) ? batches : [])
        .map((batch) => {
            const rawExp = batch.expiryDate || batch.expiry_date || batch.expiry;
            if (!rawExp) return null;
            const expZero = parseDateSafe(rawExp);
            if (!expZero) return null;
            const diffDays = Math.round((expZero.getTime() - todayZero.getTime()) / (1000 * 60 * 60 * 24));
            // If expiry date is greater than today's date, do not display any expiry status
            if (diffDays > 0) return null;
            return {
                ...batch,
                diffDays,
                isExpired: diffDays < 0,
                isExpiringToday: diffDays === 0
            };
        })
        .filter(Boolean);

    return (
        <div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm p-8">
            <h3 className="text-xl font-black text-slate-800 mb-6">
                Expiry Alerts
            </h3>

            {alerts.length === 0 ? (
                <p className="text-green-600 font-bold">
                    ✅ No products expiring today or expired.
                </p>
            ) : (
                alerts.map((batch, index) => {
                    const isExp = batch.isExpired;
                    return (
                        <div
                            key={index}
                            className={`mb-4 p-4 rounded-xl border ${isExp
                                    ? 'bg-red-50 border-red-200'
                                    : 'bg-amber-50 border-amber-200'
                                }`}
                        >
                            <p className={`font-black ${isExp ? 'text-red-700' : 'text-amber-800'}`}>
                                Batch: {batch.batchNo || batch.batch_no || '—'}
                            </p>
                            <p className={`text-sm font-semibold ${isExp ? 'text-red-600' : 'text-amber-700'}`}>
                                {isExp ? "Expired" : "Expiring Today"}
                            </p>
                        </div>
                    );
                })
            )}
        </div>
    );
};

export default ExpiryAlert;