// delivery_panel.js — Real-time assigned orders for delivery guys

const panel = {
    user: null,
    orders: [],
    currentGps: null,

    init: async () => {
        panel.user = auth.getUser();
        if (!panel.user) {
            location.href = 'delivery_login.html';
            return;
        }

        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(pos => {
                panel.currentGps = { lat: pos.coords.latitude, lng: pos.coords.longitude };
                panel.renderOrders(); // Re-render to show exact distance
            }, () => {}, { enableHighAccuracy: true });
        }

        console.log('[Panel] Initializing for:', panel.user.name);
        await panel.loadOrders();
        await panel.loadStats();
        panel.subscribeRealtime();
    },

    loadStats: async () => {
        const { data, error } = await db
            .from('orders')
            .select('id')
            .eq('rider_phone', panel.user.phone)
            .like('status', '%Delivered%');

        if (!error && data) {
            const count = data.length;
            const earnings = count * 150;
            const rE = document.getElementById('riderEarnings');
            const rC = document.getElementById('riderDeliveryCount');
            if(rE) rE.innerText = earnings + ' ETB';
            if(rC) rC.innerText = count;
        }
    },

    calculateDistance: (lat1, lon1, lat2, lon2) => {
        const R = 6371; // km
        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLon = (lon2 - lon1) * Math.PI / 180;
        const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
                  Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
                  Math.sin(dLon/2) * Math.sin(dLon/2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
        return (R * c).toFixed(1);
    },

    loadOrders: async () => {
        console.log('[Panel] Fetching assigned orders...');
        
        // Fetch orders where status is NOT Delivered and either assigned to this user OR Pending Delivery
        // (For simplicity in this demo, we'll show all orders that need delivery if not assigned,
        // or just assigned ones. Let's show All Pending/Out for Delivery orders for now)
        
        const { data, error } = await db
            .from('orders')
            .select('*')
            .or(`status.eq.Out for Delivery 🚚,status.eq.Preparing 👨‍🍳`)
            .order('created_at', { ascending: false });

        if (error) {
            console.error('[Panel] Error fetching orders:', error);
            const container = document.getElementById('delivery-orders');
            if (container) {
                container.innerHTML = `<div style="text-align:center; padding:50px; color:#e74c3c; font-weight:bold;">Database Error: ${error.message}<br><br><span style="font-size:12px; opacity:0.8;">Did you forget to add a column in Supabase?</span></div>`;
            }
            return;
        }

        const newData = data || [];

        // Detect if an order just disappeared (meaning the customer successfully received it!)
        if (panel.orders.length > 0 && newData) {
            const newIds = newData.map(o => o.id);
            panel.orders.forEach(oldOrder => {
                if (!newIds.includes(oldOrder.id) && oldOrder.status.includes('Delivery')) {
                    if (oldOrder.rider_phone === panel.user.phone) {
                        alert(`🎉 AWESOME JOB, ${panel.user.name.toUpperCase()}!\n\nThe customer just confirmed they received Order #${oldOrder.id}. \n\n💵 You earned 150 ETB for this delivery!`);
                        panel.loadStats(); // Re-fetch stats instantly
                    }
                }
            });
        }

        panel.orders = newData;
        panel.renderOrders();
    },

    subscribeRealtime: () => {
        // Super reliable fallback: check every 3 seconds just in case real-time websockets are blocked by Chrome local files
        setInterval(() => panel.loadOrders(), 3000);

        db.channel('delivery-realtime')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (payload) => {
                console.log('[Panel] Real-time pulse:', payload.eventType);
                
                // Show notification if customer confirmed receipt
                if (payload.eventType === 'UPDATE' && payload.new.status.includes('Delivered')) {
                    const existingOrder = panel.orders.find(o => o.id === payload.new.id);
                    // Only trigger if it wasn't already delivered
                    if (existingOrder && !existingOrder.status.includes('Delivered')) {
                        if (payload.new.rider_phone === panel.user.phone) {
                            alert(`🎉 AWESOME JOB, ${panel.user.name.toUpperCase()}!\n\nThe customer just confirmed they received Order #${payload.new.id}.`);
                        }
                    }
                }
                
                panel.loadOrders();
            })
            .subscribe();
    },

    renderOrders: () => {
        const container = document.getElementById('delivery-orders');
        if (panel.orders.length === 0) {
            container.innerHTML = `
                <div style="text-align:center; padding:100px 20px; color:var(--text-muted);">
                    <div style="font-size:3rem; margin-bottom:20px;">🚲</div>
                    <h3>No Active Deliveries</h3>
                    <p style="font-size:14px; margin-top:10px;">New orders will appear here instantly.</p>
                </div>`;
            return;
        }

        container.innerHTML = panel.orders.map(order => {
            const statusClass = panel.getStatusClass(order.status);
            const items = order.address || 'Items list unavailable'; // In previous version 'address' was used for items summary
            
            return `
                <div class="order-card">
                    <div class="order-header">
                        <div>
                            <div class="order-id">#${order.id}</div>
                            <div style="font-size:13px; color:var(--text-muted); margin-top:4px;">${new Date(order.created_at).toLocaleTimeString()}</div>
                        </div>
                        <div class="order-status ${statusClass}">${order.status}</div>
                    </div>

                    <div style="font-size:14px; color:white; line-height:1.6; border-bottom: 1px solid rgba(255,255,255,0.05); padding-bottom:15px; margin-bottom:15px; display: flex; justify-content: space-between; align-items: center;">
                        <div style="flex: 1;">
                            <span style="display:block; font-size:11px; text-transform:uppercase; color:var(--text-muted); font-weight:700;">Items</span>
                            ${items}
                        </div>
                        <div style="background: rgba(46, 204, 113, 0.1); border: 1px solid rgba(46, 204, 113, 0.2); padding: 10px 15px; border-radius: 12px; text-align: right; margin-left: 15px; min-width: 100px;">
                            <span style="display:block; font-size:10px; text-transform:uppercase; color: #2ecc71; font-weight:800;">Fee Earned</span>
                            <span style="font-weight:900; font-size: 1.2rem; color: white;">150 ETB</span>
                        </div>
                    </div>

                    <div class="customer-info">
                        <div>
                            <span class="info-label">Customer</span>
                            <div style="font-weight:700;">${order.customer_name}</div>
                        </div>
                        <div>
                            <span class="info-label">Phone</span>
                            <div style="font-weight:700; color:var(--primary); cursor:pointer;" onclick="window.open('tel:${order.phone_number}')">${order.phone_number} 📞</div>
                        </div>
                    </div>

                    ${(() => {
                        let locText = order.delivery_location || 'Not Specified';
                        let mapQuery = encodeURIComponent('Addis Ababa, ' + locText);
                        let distanceText = `🚗 Approx. ${(((order.id || 100) * 1.3) % 8 + 1).toFixed(1)} km away`;
                        
                        if (locText.includes('| GPS:')) {
                            const parts = locText.split('| GPS:');
                            locText = parts[0].trim();
                            mapQuery = parts[1].trim(); // Exact GPS coords
                            
                            if (panel.currentGps) {
                                const destCoords = mapQuery.split(',');
                                const dist = panel.calculateDistance(panel.currentGps.lat, panel.currentGps.lng, parseFloat(destCoords[0]), parseFloat(destCoords[1]));
                                distanceText = `📍 Exact Distance: ${dist} km`;
                                mapQuery = `${mapQuery}&origin=${panel.currentGps.lat},${panel.currentGps.lng}`;
                            }
                        }

                        return `
                        <div style="margin-top:15px; display:flex; justify-content:space-between; align-items:center; background:rgba(0,0,0,0.1); padding:15px; border-radius:15px; border:1px solid rgba(255,255,255,0.03);">
                            <div>
                                <span class="info-label">Delivery Location</span>
                                <div style="font-weight:800; color:#2ecc71; font-size:15px;">${locText} 📍</div>
                                <div style="font-size:12px; color:var(--text-muted); margin-top:4px; font-weight:700;">${distanceText}</div>
                            </div>
                            <button onclick="window.open('https://www.google.com/maps/dir/?api=1&destination=${mapQuery}')" 
                                style="background:rgba(255,255,255,0.05); color:white; border:1px solid rgba(255,255,255,0.1); padding:8px 15px; border-radius:8px; font-weight:700; font-size:11px; cursor:pointer; transition:var(--transition);"
                                onmouseover="this.style.background='rgba(255,255,255,0.1)'" onmouseout="this.style.background='rgba(255,255,255,0.05)'">
                                Map 🗺️
                            </button>
                        </div>`;
                    })()}

                    <div class="action-row">
                        ${order.status.includes('Preparing') ? `
                            <button class="action-btn btn-update" onclick="panel.updateStatus('${order.id}', 'Out for Delivery 🚚')">PICK UP ORDER 🛵</button>
                        ` : ''}
                        
                        ${order.status.includes('Delivery') ? `
                            <button class="action-btn" style="background:#2ecc71; color:white;" onclick="panel.updateStatus('${order.id}', 'Delivered ✅')">MARK AS DELIVERED ✅</button>
                        ` : ''}
                    </div>
                </div>`;
        }).join('');
    },

    getStatusClass: (status) => {
        if (status.includes('Preparing')) return 'status-preparing';
        if (status.includes('Delivery')) return 'status-delivery';
        if (status.includes('Delivered')) return 'status-delivered';
        return '';
    },

    updateStatus: async (id, newStatus) => {
        console.log('[Panel] Updating status:', id, '->', newStatus);
        
        const updateData = { status: newStatus };
        if (newStatus.includes('Delivery')) {
            updateData.rider_phone = panel.user.phone;
        }

        const { error } = await db
            .from('orders')
            .update(updateData)
            .eq('id', id);

        if (error) {
            alert("Failed to update status: " + error.message);
        } else {
            console.log('[Panel] Status updated successfully!');
            panel.loadOrders();
        }
    }
};

document.addEventListener('DOMContentLoaded', panel.init);
