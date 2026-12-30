import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
    BsCameraFill,
    BsGeoAltFill,
    BsClockHistory,
    BsCalendar3,
    BsGraphUpArrow,
    BsActivity,
    BsCheckCircleFill,
    BsXCircleFill,
    BsTrash,
    BsPlusLg,
} from 'react-icons/bs';
import staffAttendanceService from '../../services/staffAttendanceService';
import { useStore } from '../../context/StoreContext';

export const STAFF_SUBMODULES = [
    { key: 'staff_management', label: 'Staff Management' },
    { key: 'staff_attendance', label: 'Staff Attendance' },
    { key: 'shift_management', label: 'Shift Management' },
    { key: 'attendance_tracking', label: 'Attendance Tracking' },
    { key: 'cashier_performance', label: 'Cashier Performance' },
    { key: 'staff_activity', label: 'Staff Activity' },
];

export const StaffSubmoduleNav = ({ activeTab, onChange }) => (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 18, borderBottom: '1px solid #e2e8f0', paddingBottom: 10 }}>
        {STAFF_SUBMODULES.map((tab) => {
            const active = activeTab === tab.key;
            return (
                <button
                    key={tab.key}
                    type="button"
                    onClick={() => onChange(tab.key)}
                    style={{
                        padding: '8px 14px',
                        borderRadius: 8,
                        border: active ? '1px solid #4f46e5' : '1px solid #e2e8f0',
                        background: active ? '#4f46e5' : '#ffffff',
                        color: active ? '#ffffff' : '#334155',
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: 'pointer',
                    }}
                >
                    {tab.label}
                </button>
            );
        })}
    </div>
);

const StaffPerformanceTabs = ({ activeTab, users = [], stores = [], isAdmin = false, onNotify }) => {
    const { selectedStoreId } = useStore();
    const [loading, setLoading] = useState(false);
    const [attendanceList, setAttendanceList] = useState([]);
    const [attendanceSummary, setAttendanceSummary] = useState(null);
    const [rosters, setRosters] = useState([]);
    const [cashierPerf, setCashierPerf] = useState([]);
    const [staffActivity, setStaffActivity] = useState([]);

    // Camera + GPS Check-in / Check-out Modal State
    const [captureMode, setCaptureMode] = useState(null); // 'check-in' | 'check-out' | null
    const [capturedPhoto, setCapturedPhoto] = useState('');
    const [gpsData, setGpsData] = useState(null);
    const [gpsError, setGpsError] = useState('');
    const [cameraError, setCameraError] = useState('');
    const [submittingCapture, setSubmittingCapture] = useState(false);
    const [captureNotes, setCaptureNotes] = useState('');
    const videoRef = useRef(null);
    const streamRef = useRef(null);

    // Shift Create Form State
    const [shiftForm, setShiftForm] = useState({
        user_id: '',
        store_id: selectedStoreId || '',
        shift_date: new Date().toISOString().slice(0, 10),
        shift_name: 'Morning Shift',
        start_time: '09:00',
        end_time: '18:00',
    });

    const stopCamera = useCallback(() => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach((t) => t.stop());
            streamRef.current = null;
        }
    }, []);

    const startCameraAndGps = useCallback(async (mode) => {
        setCaptureMode(mode);
        setCapturedPhoto('');
        setGpsData(null);
        setGpsError('');
        setCameraError('');
        setCaptureNotes('');

        // 1. Request Camera
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            setCameraError('Camera API is not supported in this browser.');
        } else {
            try {
                const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
                streamRef.current = stream;
                if (videoRef.current) {
                    videoRef.current.srcObject = stream;
                }
            } catch {
                setCameraError('Camera permission denied or camera unavailable.');
            }
        }

        // 2. Request Live GPS Location
        if (!navigator.geolocation) {
            setGpsError('Geolocation is not supported in this browser.');
        } else {
            navigator.geolocation.getCurrentPosition(
                (pos) => {
                    setGpsData({
                        latitude: pos.coords.latitude,
                        longitude: pos.coords.longitude,
                        accuracy: pos.coords.accuracy,
                        location_captured_at: new Date(pos.timestamp).toISOString(),
                    });
                },
                (err) => {
                    setGpsError(err.message || 'Location permission denied or GPS unavailable.');
                },
                { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
            );
        }
    }, []);

    useEffect(() => () => stopCamera(), [stopCamera]);

    const takePhoto = () => {
        if (!videoRef.current) return;
        const canvas = document.createElement('canvas');
        canvas.width = videoRef.current.videoWidth || 640;
        canvas.height = videoRef.current.videoHeight || 480;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
        setCapturedPhoto(canvas.toDataURL('image/jpeg', 0.85));
    };

    const loadTabData = useCallback(async () => {
        setLoading(true);
        try {
            const storeParam = selectedStoreId ? { store_id: Number(selectedStoreId) } : {};
            if (activeTab === 'staff_attendance' || activeTab === 'attendance_tracking') {
                const [listRes, sumRes] = await Promise.all([
                    staffAttendanceService.listAttendance(storeParam),
                    staffAttendanceService.getAttendanceSummary(storeParam),
                ]);
                setAttendanceList(listRes?.items || []);
                setAttendanceSummary(sumRes || null);
            } else if (activeTab === 'shift_management') {
                const res = await staffAttendanceService.listRosters(storeParam);
                setRosters(res?.items || []);
            } else if (activeTab === 'cashier_performance') {
                const res = await staffAttendanceService.getCashierPerformance(storeParam);
                setCashierPerf(res?.items || res?.cashiers || (Array.isArray(res) ? res : []));
            } else if (activeTab === 'staff_activity') {
                const res = await staffAttendanceService.getStaffActivityReport(storeParam);
                setStaffActivity(res?.items || []);
            }
        } catch (err) {
            onNotify?.('error', err.response?.data?.message || err.message || 'Failed to load data');
        } finally {
            setLoading(false);
        }
    }, [activeTab, selectedStoreId, onNotify]);

    useEffect(() => {
        if (activeTab !== 'staff_management') {
            loadTabData();
        }
    }, [activeTab, loadTabData]);

    const handleSubmitCapture = async () => {
        if (submittingCapture) return;
        if (!capturedPhoto) {
            onNotify?.('error', 'Please capture a live photo first.');
            return;
        }
        if (!gpsData) {
            onNotify?.('error', gpsError || 'Live GPS location is required.');
            return;
        }
        setSubmittingCapture(true);
        try {
            const payload = {
                ...(captureMode === 'check-in' && selectedStoreId ? { store_id: Number(selectedStoreId) } : {}),
                photo_data: capturedPhoto,
                latitude: gpsData.latitude,
                longitude: gpsData.longitude,
                accuracy: gpsData.accuracy,
                location_captured_at: gpsData.location_captured_at,
                notes: captureNotes.trim() || undefined,
            };
            if (captureMode === 'check-in') {
                await staffAttendanceService.checkIn(payload);
                onNotify?.('success', 'Checked in successfully with photo & live GPS!');
            } else {
                await staffAttendanceService.checkOut(payload);
                onNotify?.('success', 'Checked out successfully with photo & live GPS!');
            }
            stopCamera();
            setCaptureMode(null);
            loadTabData();
        } catch (err) {
            onNotify?.('error', err.response?.data?.message || err.response?.data?.detail || 'Submission failed');
        } finally {
            setSubmittingCapture(false);
        }
    };

    const handleCreateShift = async (e) => {
        e.preventDefault();
        if (!shiftForm.user_id || !shiftForm.store_id) {
            onNotify?.('error', 'Staff and Store are required.');
            return;
        }
        try {
            await staffAttendanceService.createRoster({
                user_id: Number(shiftForm.user_id),
                store_id: Number(shiftForm.store_id),
                shift_date: shiftForm.shift_date,
                shift_name: shiftForm.shift_name.trim(),
                start_time: `${shiftForm.start_time}:00`,
                end_time: `${shiftForm.end_time}:00`,
            });
            onNotify?.('success', 'Shift schedule created.');
            loadTabData();
        } catch (err) {
            onNotify?.('error', err.response?.data?.message || 'Failed to create shift');
        }
    };

    const handleDeleteShift = async (scheduleId) => {
        if (!isAdmin) return;
        try {
            await staffAttendanceService.deleteRoster(scheduleId);
            onNotify?.('success', 'Shift schedule deleted.');
            loadTabData();
        } catch (err) {
            onNotify?.('error', err.response?.data?.message || 'Failed to delete shift');
        }
    };

    if (activeTab === 'staff_management') return null;

    return (
        <div style={{ background: '#fff', borderRadius: 12, padding: 20, border: '1px solid #e2e8f0' }}>
            {(activeTab === 'staff_attendance' || activeTab === 'attendance_tracking') && (
                <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
                        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                            {activeTab === 'staff_attendance' ? 'Staff Attendance (Live Photo & GPS)' : 'Attendance Tracking & Summary'}
                        </h3>
                        <div style={{ display: 'flex', gap: 10 }}>
                            <button type="button" onClick={() => startCameraAndGps('check-in')} style={{ padding: '8px 14px', borderRadius: 8, border: 'none', background: '#16a34a', color: '#fff', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                <BsCameraFill /> Check-In
                            </button>
                            <button type="button" onClick={() => startCameraAndGps('check-out')} style={{ padding: '8px 14px', borderRadius: 8, border: 'none', background: '#dc2626', color: '#fff', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                <BsCameraFill /> Check-Out
                            </button>
                        </div>
                    </div>

                    {attendanceSummary && (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10, marginBottom: 16 }}>
                            {[
                                ['Total Staff', attendanceSummary.total_staff],
                                ['Present', attendanceSummary.present],
                                ['Late', attendanceSummary.late],
                                ['Half Day', attendanceSummary.half_day],
                                ['Absent', attendanceSummary.absent],
                            ].map(([label, val]) => (
                                <div key={label} style={{ padding: 12, borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                    <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>{label}</div>
                                    <div style={{ fontSize: 20, fontWeight: 700, color: '#0f172a' }}>{val ?? 0}</div>
                                </div>
                            ))}
                        </div>
                    )}

                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                        <thead>
                            <tr style={{ borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
                                <th style={{ padding: 8 }}>Staff</th>
                                <th style={{ padding: 8 }}>Date</th>
                                <th style={{ padding: 8 }}>Status</th>
                                <th style={{ padding: 8 }}>Check-In (GPS)</th>
                                <th style={{ padding: 8 }}>Check-Out (GPS)</th>
                                <th style={{ padding: 8 }}>Hours</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr><td colSpan={6} style={{ padding: 16, textAlign: 'center' }}>Loading...</td></tr>
                            ) : attendanceList.length === 0 ? (
                                <tr><td colSpan={6} style={{ padding: 16, textAlign: 'center', color: '#64748b' }}>No attendance records found.</td></tr>
                            ) : attendanceList.map((a) => (
                                <tr key={a.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                    <td style={{ padding: 8, fontWeight: 600 }}>{a.staff_name || `User #${a.user_id}`}</td>
                                    <td style={{ padding: 8 }}>{a.attendance_date}</td>
                                    <td style={{ padding: 8 }}>{a.status}</td>
                                    <td style={{ padding: 8 }}>{a.check_in_at ? new Date(a.check_in_at).toLocaleTimeString() : '—'} {a.check_in_latitude != null ? `(${a.check_in_latitude.toFixed(4)}, ${a.check_in_longitude.toFixed(4)})` : ''}</td>
                                    <td style={{ padding: 8 }}>{a.check_out_at ? new Date(a.check_out_at).toLocaleTimeString() : '—'} {a.check_out_latitude != null ? `(${a.check_out_latitude.toFixed(4)}, ${a.check_out_longitude.toFixed(4)})` : ''}</td>
                                    <td style={{ padding: 8 }}>{a.working_hours ?? '—'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {activeTab === 'shift_management' && (
                <div>
                    <h3 style={{ marginTop: 0, fontSize: 16, fontWeight: 700 }}>Shift Management & Roster</h3>
                    <form onSubmit={handleCreateShift} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 16, padding: 12, background: '#f8fafc', borderRadius: 8 }}>
                        <select value={shiftForm.user_id} onChange={(e) => setShiftForm({ ...shiftForm, user_id: e.target.value })} required style={{ padding: 8, borderRadius: 6, border: '1px solid #cbd5e1' }}>
                            <option value="">Select Staff *</option>
                            {users.map((u) => <option key={u.id} value={u.id}>{u.full_name || u.name}</option>)}
                        </select>
                        <select value={shiftForm.store_id} onChange={(e) => setShiftForm({ ...shiftForm, store_id: e.target.value })} required style={{ padding: 8, borderRadius: 6, border: '1px solid #cbd5e1' }}>
                            <option value="">Select Store *</option>
                            {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </select>
                        <input type="date" value={shiftForm.shift_date} onChange={(e) => setShiftForm({ ...shiftForm, shift_date: e.target.value })} required style={{ padding: 8, borderRadius: 6, border: '1px solid #cbd5e1' }} />
                        <input type="time" value={shiftForm.start_time} onChange={(e) => setShiftForm({ ...shiftForm, start_time: e.target.value })} required style={{ padding: 8, borderRadius: 6, border: '1px solid #cbd5e1' }} />
                        <input type="time" value={shiftForm.end_time} onChange={(e) => setShiftForm({ ...shiftForm, end_time: e.target.value })} required style={{ padding: 8, borderRadius: 6, border: '1px solid #cbd5e1' }} />
                        <button type="submit" style={{ padding: '8px 14px', borderRadius: 6, border: 'none', background: '#4f46e5', color: '#fff', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <BsPlusLg /> Assign Shift
                        </button>
                    </form>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                        <thead>
                            <tr style={{ borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
                                <th style={{ padding: 8 }}>Staff</th>
                                <th style={{ padding: 8 }}>Date</th>
                                <th style={{ padding: 8 }}>Shift</th>
                                <th style={{ padding: 8 }}>Time</th>
                                <th style={{ padding: 8 }}>Status</th>
                                {isAdmin && <th style={{ padding: 8 }}>Action</th>}
                            </tr>
                        </thead>
                        <tbody>
                            {rosters.map((r) => (
                                <tr key={r.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                    <td style={{ padding: 8, fontWeight: 600 }}>{r.staff_name || `User #${r.user_id}`}</td>
                                    <td style={{ padding: 8 }}>{r.shift_date}</td>
                                    <td style={{ padding: 8 }}>{r.shift_name}</td>
                                    <td style={{ padding: 8 }}>{r.start_time} - {r.end_time}</td>
                                    <td style={{ padding: 8 }}>{r.status}</td>
                                    {isAdmin && (
                                        <td style={{ padding: 8 }}>
                                            <button type="button" onClick={() => handleDeleteShift(r.id)} style={{ border: 'none', background: 'transparent', color: '#dc2626', cursor: 'pointer' }} title="Delete Shift (Admin Only)">
                                                <BsTrash />
                                            </button>
                                        </td>
                                    )}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {activeTab === 'cashier_performance' && (
                <div>
                    <h3 style={{ marginTop: 0, fontSize: 16, fontWeight: 700 }}>Cashier Performance Report</h3>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                        <thead>
                            <tr style={{ borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
                                <th style={{ padding: 8 }}>Cashier</th>
                                <th style={{ padding: 8 }}>Transactions</th>
                                <th style={{ padding: 8 }}>Total Sales</th>
                                <th style={{ padding: 8 }}>Cash Variance</th>
                            </tr>
                        </thead>
                        <tbody>
                            {cashierPerf.length === 0 ? (
                                <tr><td colSpan={4} style={{ padding: 16, textAlign: 'center', color: '#64748b' }}>No cashier performance data available.</td></tr>
                            ) : cashierPerf.map((c, idx) => (
                                <tr key={c.cashier_id || idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                    <td style={{ padding: 8, fontWeight: 600 }}>{c.cashier_name || c.name}</td>
                                    <td style={{ padding: 8 }}>{c.transaction_count ?? c.total_transactions ?? 0}</td>
                                    <td style={{ padding: 8 }}>₹{Number(c.total_sales ?? c.total_revenue ?? 0).toLocaleString('en-IN')}</td>
                                    <td style={{ padding: 8 }}>₹{Number(c.cash_variance ?? 0).toLocaleString('en-IN')}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {activeTab === 'staff_activity' && (
                <div>
                    <h3 style={{ marginTop: 0, fontSize: 16, fontWeight: 700 }}>Staff Activity & Productivity Summary</h3>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                        <thead>
                            <tr style={{ borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
                                <th style={{ padding: 8 }}>Staff</th>
                                <th style={{ padding: 8 }}>Total Days</th>
                                <th style={{ padding: 8 }}>Present</th>
                                <th style={{ padding: 8 }}>Late</th>
                                <th style={{ padding: 8 }}>Working Hours</th>
                            </tr>
                        </thead>
                        <tbody>
                            {staffActivity.length === 0 ? (
                                <tr><td colSpan={5} style={{ padding: 16, textAlign: 'center', color: '#64748b' }}>No staff activity records found.</td></tr>
                            ) : staffActivity.map((s) => (
                                <tr key={s.staff_id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                    <td style={{ padding: 8, fontWeight: 600 }}>{s.staff_name}</td>
                                    <td style={{ padding: 8 }}>{s.total_days}</td>
                                    <td style={{ padding: 8 }}>{s.present_days}</td>
                                    <td style={{ padding: 8 }}>{s.late_days}</td>
                                    <td style={{ padding: 8 }}>{s.total_working_hours} hrs</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {captureMode && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
                    <div style={{ background: '#fff', borderRadius: 12, maxWidth: 460, width: '100%', padding: 20 }}>
                        <h4 style={{ margin: '0 0 12px 0' }}>{captureMode === 'check-in' ? 'Staff Check-In (Photo & Live GPS)' : 'Staff Check-Out (Photo & Live GPS)'}</h4>
                        {cameraError ? (
                            <div style={{ color: '#dc2626', fontSize: 13, marginBottom: 10 }}>{cameraError}</div>
                        ) : capturedPhoto ? (
                            <img src={capturedPhoto} alt="Captured" style={{ width: '100%', borderRadius: 8, marginBottom: 10 }} />
                        ) : (
                            <video ref={videoRef} autoPlay playsInline style={{ width: '100%', borderRadius: 8, background: '#0f172a', marginBottom: 10 }} />
                        )}
                        <div style={{ fontSize: 12, marginBottom: 10, color: gpsData ? '#16a34a' : '#dc2626', display: 'flex', alignItems: 'center', gap: 6 }}>
                            <BsGeoAltFill />
                            {gpsData ? `GPS Locked: ${gpsData.latitude.toFixed(5)}, ${gpsData.longitude.toFixed(5)} (±${Math.round(gpsData.accuracy)}m)` : (gpsError || 'Acquiring live GPS location...')}
                        </div>
                        <input type="text" placeholder="Optional remarks..." value={captureNotes} onChange={(e) => setCaptureNotes(e.target.value)} style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid #cbd5e1', marginBottom: 12, boxSizing: 'border-box' }} />
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                            <button type="button" onClick={() => { stopCamera(); setCaptureMode(null); }} style={{ padding: '8px 14px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}>Cancel</button>
                            <div style={{ display: 'flex', gap: 8 }}>
                                {!capturedPhoto && !cameraError && (
                                    <button type="button" onClick={takePhoto} style={{ padding: '8px 14px', borderRadius: 6, border: 'none', background: '#0284c7', color: '#fff', fontWeight: 600, cursor: 'pointer' }}>Capture Photo</button>
                                )}
                                <button type="button" disabled={submittingCapture || !capturedPhoto || !gpsData} onClick={handleSubmitCapture} style={{ padding: '8px 14px', borderRadius: 6, border: 'none', background: '#16a34a', color: '#fff', fontWeight: 600, cursor: 'pointer', opacity: submittingCapture || !capturedPhoto || !gpsData ? 0.6 : 1 }}>
                                    {submittingCapture ? 'Submitting...' : 'Submit'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default StaffPerformanceTabs;
