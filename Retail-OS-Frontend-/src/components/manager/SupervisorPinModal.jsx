import React, { useState, useEffect } from 'react';
import { BsKeyFill, BsShieldLockFill } from 'react-icons/bs';
import { verifySupervisorPin } from '../../services/managerService';
import { extractManagerError } from './managerErrorUtils';
import { Button, FormField, InlineAlert, Modal } from '../ui';

/**
 * Reusable 4-digit Manager PIN verification modal calling POST /api/v1/auth/verify-supervisor-pin.
 * Passes { override_token, expires_in } to onVerified(res).
 */
const SupervisorPinModal = ({
    open,
    onClose,
    action = 'sale_void', // 'price_override' | 'sale_void' | 'discount'
    resourceId,
    title = 'Supervisor PIN Authorization',
    description = 'Enter your 4-digit Store Manager security PIN to authorize this action.',
    onVerified,
}) => {
    const [pin, setPin] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (open) {
            setPin('');
            setError('');
            setLoading(false);
        }
    }, [open]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        const cleanPin = pin.replace(/\D/g, '');
        if (cleanPin.length !== 4) {
            setError('Supervisor PIN must be exactly 4 digits.');
            return;
        }
        if (!resourceId) {
            setError('Target resource ID is required for PIN verification.');
            return;
        }
        setLoading(true);
        setError('');
        try {
            const res = await verifySupervisorPin({
                supervisor_pin: cleanPin,
                action,
                resource_id: Number(resourceId),
            });
            if (!res?.override_token) {
                throw new Error('Supervisor PIN verified, but no override_token was returned.');
            }
            if (onVerified) {
                await onVerified(res);
            }
        } catch (err) {
            const parsed = extractManagerError(err, 'Invalid supervisor PIN or insufficient permission.');
            setError(parsed.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <Modal
            open={open}
            onClose={onClose}
            title={title}
            icon={<BsShieldLockFill size={18} />}
            size="sm"
            disableBackdropClose={loading}
            footer={
                <>
                    <Button variant="secondary" onClick={onClose} disabled={loading}>
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        form="supervisor-pin-form"
                        variant="primary"
                        loading={loading}
                        disabled={pin.length !== 4}
                    >
                        {loading ? 'Verifying…' : 'Verify & Authorize'}
                    </Button>
                </>
            }
        >
            <form id="supervisor-pin-form" onSubmit={handleSubmit}>
                <p style={{ margin: '0 0 14px', fontSize: 13, color: '#475569', lineHeight: 1.5 }}>{description}</p>

                <FormField label="4-Digit Security PIN" required style={{ marginBottom: 12 }}>
                    <div style={{ position: 'relative' }}>
                        <BsKeyFill
                            size={14}
                            color="#94a3b8"
                            style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }}
                        />
                        <input
                            type="password"
                            inputMode="numeric"
                            maxLength={4}
                            value={pin}
                            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                            placeholder="••••"
                            autoFocus
                            className="ros-input"
                            style={{
                                paddingLeft: 36,
                                fontSize: 16,
                                letterSpacing: '0.35em',
                                fontWeight: 700,
                            }}
                        />
                    </div>
                </FormField>

                <InlineAlert variant="error" message={error} />
            </form>
        </Modal>
    );
};

export default SupervisorPinModal;
