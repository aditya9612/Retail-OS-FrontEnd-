import api from '../api/axios';
import { getSelectedStoreId } from '../context/StoreContext';

const scope = () => {
    const id = Number(getSelectedStoreId());
    return Number.isInteger(id) && id > 0 ? { store_id: id } : {};
};
const root = '/sms';
export const smsService = {
    settings: () => api.get(root + '/settings', { params: scope() }).then(r => r.data),
    save: (data, storeScope) => api.put(root + '/settings', { ...data, ...(storeScope === 'store' ? scope() : { store_id: null }) }).then(r => r.data),
    test: (phone, message) => api.post(root + '/test-connection', { ...scope(), phone, message }).then(r => r.data),
    send: (data) => api.post(root + '/send', { ...scope(), ...data }).then(r => r.data),
    invoice: (id, force = false, storeContext) => api.post(root + '/invoices/' + id, null, { params: { force }, storeContext }).then(r => r.data),
    broadcast: (min_balance) => api.post(root + '/khata-reminders/broadcast', { ...scope(), min_balance }).then(r => r.data),
    reminder: (id, custom_message) => api.post(root + '/khata-reminders/' + id, { ...scope(), ...(custom_message ? { custom_message } : {}) }).then(r => r.data),
    history: (params, storeContext) => api.get(root + '/history', {
        params: { ...(storeContext === 'all' ? {} : scope()), ...params }, storeContext,
    }).then(r => r.data),
    details: (id) => api.get(root + '/messages/' + id).then(r => r.data),
    retry: (id) => api.post(root + '/messages/' + id + '/retry').then(r => r.data),
};
