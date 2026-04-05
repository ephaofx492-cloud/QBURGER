// auth_delivery.js — Handling Delivery Registration & Login

const SUPABASE_URL = 'https://wfwrbwgfxhqpcossdzdh.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Indmd3Jid2dmeGhxcGNvc3NkemRoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQwMjU2NTcsImV4cCI6MjA4OTYwMTY1N30.7q4O5-1GXK-MdLtESRxPP8GafoC1X8W3tQZZla-630E';
const { createClient } = supabase;
const db = createClient(SUPABASE_URL, SUPABASE_KEY);

const auth = {
    // Hash password using CryptoJS (SHA256)
    hashPassword: (password) => {
        return CryptoJS.SHA256(password).toString();
    },

    register: async (name, phone, password) => {
        console.log('[Auth] Registering delivery guy:', name);
        const hashedPassword = auth.hashPassword(password);

        const { data, error } = await db
            .from('delivery_guys')
            .insert([{ 
                name: name, 
                phone: phone, 
                password: hashedPassword,
                status: 'Available'
            }]);

        if (error) {
            console.error('[Auth] Registration error:', error);
            // Error is surfaced by the calling page via Swal
            window._lastAuthError = error.message;
            return false;
        }
        return true;
    },

    login: async (phone, password) => {
        console.log('[Auth] Logging in delivery guy:', phone);
        const hashedPassword = auth.hashPassword(password);

        const { data, error } = await db
            .from('delivery_guys')
            .select('*')
            .eq('phone', phone)
            .eq('password', hashedPassword)
            .single();

        if (error) {
            console.error('[Auth] Login error:', error);
            return null;
        }

        if (data) {
            // Save session to localStorage
            localStorage.setItem('oneBurgerDeliveryUser', JSON.stringify(data));
            return data;
        }
        return null;
    },

    logout: () => {
        localStorage.removeItem('oneBurgerDeliveryUser');
        location.href = 'delivery_login.html';
    },

    getUser: () => {
        const user = localStorage.getItem('oneBurgerDeliveryUser');
        return user ? JSON.parse(user) : null;
    },

    checkAuth: () => {
        const user = auth.getUser();
        if (!user && !location.href.includes('login') && !location.href.includes('register')) {
            location.href = 'delivery_login.html';
        }
        return user;
    }
};

window.auth = auth;
