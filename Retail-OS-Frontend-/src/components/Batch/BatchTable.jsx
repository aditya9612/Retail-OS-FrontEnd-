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

const BatchTable = ({ batches, setBatches }) => {

    const deleteBatch = (index) => {

        const updated = batches.filter((_, i) => i !== index);

        setBatches(updated);

    };

    return (

        <div className="overflow-hidden rounded-2xl border border-slate-100 mt-6">

            <table className="w-full">

                <thead className="bg-slate-50">

                    <tr>

                        <th className="px-6 py-4 text-left font-black text-slate-500">
                            Batch No
                        </th>

                        <th className="px-6 py-4 text-left font-black text-slate-500">
                            MFG Date
                        </th>

                        <th className="px-6 py-4 text-left font-black text-slate-500">
                            Expiry Date
                        </th>

                        <th className="px-6 py-4 text-left font-black text-slate-500">
                            Quantity
                        </th>

                        <th className="px-6 py-4 text-center font-black text-slate-500">
                            Action
                        </th>

                    </tr>

                </thead>

                <tbody>

                    {
                        batches.length === 0 ? (

                            <tr>

                                <td
                                    colSpan="5"
                                    className="px-6 py-8 text-center text-slate-400 font-bold"
                                >

                                    No Batch Available

                                </td>

                            </tr>

                        ) : (

                            batches.map((batch, index) => (

                                <tr
                                    key={index}
                                    className="border-t border-slate-100"
                                >

                                    <td className="px-6 py-4 font-bold">
                                        {batch.batchNo}
                                    </td>

                                    <td className="px-6 py-4">
                                        {batch.mfgDate}
                                    </td>

                                    <td className="px-6 py-4">
                                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                                            <span>{batch.expiryDate}</span>
                                            {(() => {
                                                const expZero = parseDateSafe(batch.expiryDate);
                                                if (!expZero) return null;
                                                const today = new Date();
                                                const todayZero = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0, 0);
                                                const diffDays = Math.round((expZero.getTime() - todayZero.getTime()) / (1000 * 60 * 60 * 24));
                                                if (diffDays < 0) {
                                                    return (
                                                        <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca' }}>
                                                            Expired
                                                        </span>
                                                    );
                                                }
                                                if (diffDays === 0) {
                                                    return (
                                                        <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: '#fffbeb', color: '#d97706', border: '1px solid #fde68a' }}>
                                                            Expiring Today
                                                        </span>
                                                    );
                                                }
                                                // If expiry date is greater than today's date, do not display any expiry status
                                                return null;
                                            })()}
                                        </div>
                                    </td>

                                    <td className="px-6 py-4 font-bold">
                                        {batch.quantity}
                                    </td>

                                    <td className="px-6 py-4 text-center">

                                        <button
                                            onClick={() => deleteBatch(index)}
                                            className="
                                                px-4
                                                py-2
                                                bg-red-500
                                                text-white
                                                rounded-xl
                                                text-xs
                                                font-black
                                            "
                                        >
                                            Delete
                                        </button>

                                    </td>

                                </tr>

                            ))

                        )
                    }

                </tbody>

            </table>

        </div>

    );

};

export default BatchTable;