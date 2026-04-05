// admin.js — Queen Burger Manager Dashboard

const SUPABASE_URL = 'https://wfwrbwgfxhqpcossdzdh.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Indmd3Jid2dmeGhxcGNvc3NkemRoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQwMjU2NTcsImV4cCI6MjA4OTYwMTY1N30.7q4O5-1GXK-MdLtESRxPP8GafoC1X8W3tQZZla-630E';
const { createClient } = supabase;
const db = createClient(SUPABASE_URL, SUPABASE_KEY);

/**
 * Modern promise-based confirm dialog.
 * @param {Object} opts - { icon, title, message, okLabel }
 * @returns {Promise<boolean>}
 */
function showConfirm({ icon = '⚠️', title = 'Are you sure?', message = 'This action cannot be undone.', okLabel = 'Confirm' } = {}) {
    return new Promise(resolve => {
        const overlay = document.getElementById('adminConfirmOverlay');
        document.getElementById('adminConfirmIcon').textContent  = icon;
        document.getElementById('adminConfirmTitle').textContent = title;
        document.getElementById('adminConfirmMsg').textContent   = message;
        document.getElementById('adminConfirmOk').textContent    = okLabel;

        overlay.classList.add('active');

        const close = (result) => {
            overlay.classList.remove('active');
            okBtn.removeEventListener('click', onOk);
            cancelBtn.removeEventListener('click', onCancel);
            resolve(result);
        };

        const okBtn     = document.getElementById('adminConfirmOk');
        const cancelBtn = document.getElementById('adminConfirmCancel');
        const onOk      = () => close(true);
        const onCancel  = () => close(false);

        okBtn.addEventListener('click', onOk);
        cancelBtn.addEventListener('click', onCancel);
    });
}

const admin = {
    orders: [],
    deliveryGuys: [],

    init: async () => {
        console.log('[Admin] Initializing Manager Dashboard...');
        await admin.loadData();
        admin.subscribeRealtime();
    },

    loadData: async () => {
        // Fetch orders
        const { data: oData, error: oError } = await db
            .from('orders')
            .select('*')
            .order('created_at', { ascending: false });

        // Fetch delivery guys
        const { data: dData } = await db
            .from('delivery_guys')
            .select('*');

        if (oError) {
            console.error('[Admin] Fetch error:', oError);
            return;
        }

        admin.orders = oData || [];
        admin.deliveryGuys = dData || [];
        admin.renderDashboard();
    },

    subscribeRealtime: () => {
        // Super reliable fallback: check every 5 seconds just in case real-time websockets are blocked by Chrome local files
        setInterval(() => admin.loadData(), 5000);

        db.channel('admin-realtime')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (payload) => {
                admin.loadData();
            })
            .subscribe();
    },

    renderDashboard: () => {
        admin.renderStats();
        admin.renderTable();
    },

    renderStats: () => {
        const totalRev = admin.orders.reduce((s, o) => s + (o.total_price || 0), 0);
        const pending = admin.orders.filter(o => o.status.includes('Pending')).length;

        document.getElementById('statOrders').innerText = admin.orders.length;
        document.getElementById('statRevenue').innerText = totalRev + ' ETB';
        document.getElementById('statPending').innerText = pending;
    },

    renderTable: () => {
        const tbody = document.getElementById('adminOrderTable');
        if (!tbody) return;

        if (admin.orders.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:50px;">No orders found.</td></tr>`;
            return;
        }

        tbody.innerHTML = admin.orders.map(order => {
            const date = new Date(order.created_at).toLocaleString();
            const statusClass = admin.getStatusClass(order.status);
            
            return `
                <tr>
                    <td><strong style="color:var(--primary); font-family:var(--font-display);">#${order.id}</strong></td>
                    <td>
                        <div style="font-weight:700;">${order.customer_name}</div>
                        <div style="font-size:11px; color:var(--text-muted);">${order.phone_number}</div>
                    </td>
                    <td style="max-width:200px; font-size:12px; color:#aaa;">${order.address}</td>
                    <td>
                        <div style="font-size:13px; font-weight:700;">${order.total_price} ETB</div>
                        <div style="font-size:10px; color:var(--text-muted); text-transform:uppercase;">${order.payment_method}</div>
                    </td>
                    <td>
                        <div style="font-size:12px; font-weight:600; color:#2ecc71;">${order.delivery_location || 'Pickup'}</div>
                    </td>
                    <td><span class="status-badge ${statusClass}">${order.status}</span></td>
                    <td>
                        <select onchange="admin.updateStatus('${order.id}', this.value)"
                            style="background:#1a1a1a; color:white; border:1px solid rgba(255,255,255,0.1); padding:8px; border-radius:8px; font-size:12px; outline:none;">
                            <option value="Pending ⏳" ${order.status.includes('Pending') ? 'selected' : ''}>Pending ⏳</option>
                            <option value="Preparing 👨‍🍳" ${order.status.includes('Preparing') ? 'selected' : ''}>Preparing 👨‍🍳</option>
                            <option value="Out for Delivery 🚚" ${order.status.includes('Delivery') ? 'selected' : ''}>Out for Delivery 🚚</option>
                            <option value="Delivered ✅" ${order.status.includes('Delivered') ? 'selected' : ''}>Delivered ✅</option>
                        </select>
                        <button onclick="admin.deleteOrder('${order.id}')"
                            style="background:transparent; border:none; color:#555; cursor:pointer; margin-left:10px; font-size:1.2rem;">&times;</button>
                    </td>
                </tr>`;
        }).join('');
    },

    getStatusClass: (status) => {
        if (status.includes('Pending')) return 'status-pending';
        if (status.includes('Preparing')) return 'status-preparing';
        if (status.includes('Delivery')) return 'status-ready';
        if (status.includes('Delivered')) return 'status-delivered';
        return 'status-pending';
    },

    updateStatus: async (id, newStatus) => {
        const { error } = await db.from('orders').update({ status: newStatus }).eq('id', id);
        if (error) alert("Error: " + error.message);
        else admin.loadData();
    },

    deleteOrder: async (id) => {
        const ok = await showConfirm({
            icon: '🗑️',
            title: 'Delete Order?',
            message: `Order #${id} will be permanently removed from the system.`,
            okLabel: 'Yes, Delete'
        });
        if (!ok) return;
        const { error } = await db.from('orders').delete().eq('id', id);
        if (error) alert("Error: " + error.message);
        else admin.loadData();
    },

    clearOrders: async () => {
        const ok = await showConfirm({
            icon: '🔥',
            title: 'Purge All History?',
            message: 'This will permanently erase every order record. This cannot be undone.',
            okLabel: 'Purge Everything'
        });
        if (!ok) return;
        const { error } = await db.from('orders').delete().neq('id', 0);
        if (error) alert("Error: " + error.message);
        else admin.loadData();
    }
};

document.addEventListener('DOMContentLoaded', admin.init);
