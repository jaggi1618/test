/**
 * ═══════════════════════════════════════════════════════════
 *  WARENEXIS — Supabase Backend Integration
 *  Connection: db.okjfwmsagunmyftnpnfa.supabase.co
 *  Production-ready: auth, inventory, transactions, alerts
 * ═══════════════════════════════════════════════════════════
 */

// ── Supabase CDN client (loaded via <script> tag in each HTML file)
// Uses: https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2

const SUPABASE_URL = 'https://okjfwmsagunmyftnpnfa.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9ramZ3bXNhZ3VubXlmdG5wbmZhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ1MDc4MzcsImV4cCI6MjA5MDA4MzgzN30.Ny2Yq1fAPU5PvJumzIeiLKNk5EWVB5mkXwtDN67DGNs';
 
// NOTE: Replace SUPABASE_ANON_KEY with your actual anon/public key from:
// Supabase Dashboard → Project Settings → API → Project API keys → anon public

// Initialize client
const { createClient } = supabase;
const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ══════════════════════════════════════════════════
//  AUTH MODULE
// ══════════════════════════════════════════════════
const Auth = {
  /** Sign up a new user and create their profile */
  async signUp({ email, password, name, role, companyName, warehouseName, warehouseId }) {
    const { data, error } = await db.auth.signUp({ email, password,
      options: { data: { name, role, company_name: companyName, warehouse_name: warehouseName, warehouse_id: warehouseId } }
    });
    if (error) throw error;

    // Insert profile row
    if (data.user) {
      const { error: profileError } = await db.from('profiles').insert({
        id: data.user.id, email, name, role,
        company_name: companyName,
        warehouse_name: warehouseName,
        warehouse_id: warehouseId || `wh-${Date.now()}`,
        created_at: new Date().toISOString()
      });
      if (profileError) console.warn('Profile insert error:', profileError);
    }
    return data;
  },

  /** Sign in */
  async signIn(email, password) {
    const { data, error } = await db.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  },

  /** Sign out */
  async signOut() {
    const { error } = await db.auth.signOut();
    if (error) throw error;
  },

  /** Get current session */
  async getSession() {
    const { data: { session } } = await db.auth.getSession();
    return session;
  },

  /** Get current user profile */
  async getProfile() {
    const session = await Auth.getSession();
    if (!session) return null;
    const { data, error } = await db.from('profiles').select('*').eq('id', session.user.id).single();
    if (error) throw error;
    return data;
  },

  /** Listen to auth state changes */
  onAuthChange(callback) {
    return db.auth.onAuthStateChange(callback);
  }
};

// ══════════════════════════════════════════════════
//  WAREHOUSES MODULE
// ══════════════════════════════════════════════════
const Warehouses = {
  /** Get all warehouses */
  async getAll() {
    const { data, error } = await db.from('warehouses').select('*').order('name');
    if (error) throw error;
    return data;
  },

  /** Get single warehouse */
  async getById(id) {
    const { data, error } = await db.from('warehouses').select('*').eq('id', id).single();
    if (error) throw error;
    return data;
  },

  /** Create warehouse */
  async create({ name, location, capacity, manager_id }) {
    const { data, error } = await db.from('warehouses').insert({
      name, location, capacity, manager_id,
      status: 'active', created_at: new Date().toISOString()
    }).select().single();
    if (error) throw error;
    return data;
  },

  /** Update warehouse */
  async update(id, updates) {
    const { data, error } = await db.from('warehouses').update({ ...updates, updated_at: new Date().toISOString() }).eq('id', id).select().single();
    if (error) throw error;
    return data;
  }
};

// ══════════════════════════════════════════════════
//  PRODUCTS MODULE
// ══════════════════════════════════════════════════
const Products = {
  /** Get all products for a warehouse */
  async getByWarehouse(warehouseId) {
    const { data, error } = await db.from('products')
      .select('*, warehouses(name)')
      .eq('warehouse_id', warehouseId)
      .order('name');
    if (error) throw error;
    return data;
  },

  /** Get all products (stakeholder view) */
  async getAll(filters = {}) {
    let query = db.from('products').select('*, warehouses(name)');
    if (filters.warehouse_id) query = query.eq('warehouse_id', filters.warehouse_id);
    if (filters.low_stock) query = query.lt('quantity', db.raw('low_stock_threshold'));
    const { data, error } = await query.order('name');
    if (error) throw error;
    return data;
  },

  /** Get single product */
  async getById(id) {
    const { data, error } = await db.from('products').select('*, warehouses(name)').eq('id', id).single();
    if (error) throw error;
    return data;
  },

  /** Create product */
  async create({ name, sku, category, quantity, unit, low_stock_threshold, warehouse_id, price }) {
    const { data, error } = await db.from('products').insert({
      name, sku: sku || `SKU-${Date.now()}`, category, quantity: quantity || 0,
      unit: unit || 'units', low_stock_threshold: low_stock_threshold || 10,
      warehouse_id, price: price || 0, created_at: new Date().toISOString()
    }).select().single();
    if (error) throw error;
    return data;
  },

  /** Update product quantity */
  async updateQuantity(id, delta, type = 'adjust') {
    // Get current quantity
    const { data: product, error: fetchErr } = await db.from('products').select('quantity').eq('id', id).single();
    if (fetchErr) throw fetchErr;
    const newQty = Math.max(0, product.quantity + delta);
    const { data, error } = await db.from('products').update({ quantity: newQty, updated_at: new Date().toISOString() }).eq('id', id).select().single();
    if (error) throw error;
    return data;
  },

  /** Update product */
  async update(id, updates) {
    const { data, error } = await db.from('products').update({ ...updates, updated_at: new Date().toISOString() }).eq('id', id).select().single();
    if (error) throw error;
    return data;
  },

  /** Delete product */
  async delete(id) {
    const { error } = await db.from('products').delete().eq('id', id);
    if (error) throw error;
  },

  /** Get low stock products */
  async getLowStock() {
    const { data, error } = await db.from('products')
      .select('*, warehouses(name)')
      .filter('quantity', 'lte', db.raw('low_stock_threshold'))
      .order('quantity');
    if (error) throw error;
    return data;
  }
};

// ══════════════════════════════════════════════════
//  TRANSACTIONS MODULE
// ══════════════════════════════════════════════════
const Transactions = {
  /** Log a stock transaction */
  async log({ product_id, warehouse_id, type, quantity, note, user_id, user_name }) {
    // type: 'in' | 'out' | 'adjust' | 'transfer'
    const { data, error } = await db.from('transactions').insert({
      product_id, warehouse_id, type, quantity,
      note: note || '', user_id, user_name,
      timestamp: new Date().toISOString()
    }).select('*, products(name, sku), warehouses(name)').single();
    if (error) throw error;

    // Update product quantity
    const delta = (type === 'in' || type === 'transfer_in') ? quantity : -quantity;
    await Products.updateQuantity(product_id, delta, type);

    return data;
  },

  /** Get recent transactions for a warehouse */
  async getByWarehouse(warehouseId, limit = 50) {
    const { data, error } = await db.from('transactions')
      .select('*, products(name, sku), warehouses(name)')
      .eq('warehouse_id', warehouseId)
      .order('timestamp', { ascending: false })
      .limit(limit);
    if (error) throw error;
    return data;
  },

  /** Get all transactions (stakeholder) */
  async getAll({ limit = 100, from_date, to_date, warehouse_id, type } = {}) {
    let query = db.from('transactions')
      .select('*, products(name, sku), warehouses(name)')
      .order('timestamp', { ascending: false })
      .limit(limit);
    if (warehouse_id) query = query.eq('warehouse_id', warehouse_id);
    if (type) query = query.eq('type', type);
    if (from_date) query = query.gte('timestamp', from_date);
    if (to_date) query = query.lte('timestamp', to_date);
    const { data, error } = await query;
    if (error) throw error;
    return data;
  },

  /** Get transaction stats */
  async getStats(warehouseId, days = 7) {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await db.from('transactions')
      .select('type, quantity, timestamp')
      .eq('warehouse_id', warehouseId)
      .gte('timestamp', since);
    if (error) throw error;

    const stats = { in: 0, out: 0, adjust: 0, total: data.length };
    data.forEach(t => { if (stats[t.type] !== undefined) stats[t.type] += t.quantity; });
    return stats;
  }
};

// ══════════════════════════════════════════════════
//  ALERTS MODULE
// ══════════════════════════════════════════════════
const Alerts = {
  /** Get all active alerts */
  async getActive() {
    const { data, error } = await db.from('alerts')
      .select('*, products(name, sku, quantity), warehouses(name)')
      .eq('resolved', false)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  },

  /** Create alert */
  async create({ product_id, warehouse_id, type, message, severity }) {
    // type: 'low_stock' | 'out_of_stock' | 'overstock' | 'expiry'
    // severity: 'low' | 'medium' | 'high' | 'critical'
    const { data, error } = await db.from('alerts').insert({
      product_id, warehouse_id, type, message, severity: severity || 'medium',
      resolved: false, created_at: new Date().toISOString()
    }).select().single();
    if (error) throw error;
    return data;
  },

  /** Resolve alert */
  async resolve(id) {
    const { data, error } = await db.from('alerts').update({
      resolved: true, resolved_at: new Date().toISOString()
    }).eq('id', id).select().single();
    if (error) throw error;
    return data;
  },

  /** Auto-check and create low stock alerts */
  async checkLowStock(warehouseId) {
    const products = await Products.getByWarehouse(warehouseId);
    const lowStockItems = products.filter(p => p.quantity <= p.low_stock_threshold);
    const alerts = [];
    for (const product of lowStockItems) {
      const severity = product.quantity === 0 ? 'critical' : product.quantity <= product.low_stock_threshold / 2 ? 'high' : 'medium';
      const type = product.quantity === 0 ? 'out_of_stock' : 'low_stock';
      // Avoid duplicate alerts
      const { data: existing } = await db.from('alerts')
        .select('id').eq('product_id', product.id).eq('resolved', false).eq('type', type);
      if (!existing || existing.length === 0) {
        const alert = await Alerts.create({
          product_id: product.id, warehouse_id: warehouseId, type,
          message: `${product.name} is ${product.quantity === 0 ? 'out of stock' : `low (${product.quantity} ${product.unit} remaining)`}`,
          severity
        });
        alerts.push(alert);
      }
    }
    return alerts;
  }
};

// ══════════════════════════════════════════════════
//  REAL-TIME SUBSCRIPTIONS
// ══════════════════════════════════════════════════
const Realtime = {
  /** Subscribe to product updates for a warehouse */
  subscribeProducts(warehouseId, callback) {
    return db.channel(`products-${warehouseId}`)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'products',
        filter: `warehouse_id=eq.${warehouseId}`
      }, callback)
      .subscribe();
  },

  /** Subscribe to new transactions */
  subscribeTransactions(warehouseId, callback) {
    return db.channel(`transactions-${warehouseId}`)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'transactions',
        filter: `warehouse_id=eq.${warehouseId}`
      }, callback)
      .subscribe();
  },

  /** Subscribe to alerts */
  subscribeAlerts(callback) {
    return db.channel('alerts-global')
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'alerts'
      }, callback)
      .subscribe();
  },

  /** Unsubscribe */
  unsubscribe(channel) {
    db.removeChannel(channel);
  }
};

// ══════════════════════════════════════════════════
//  ANALYTICS MODULE
// ══════════════════════════════════════════════════
const Analytics = {
  /** Get stock movement over time (for charts) */
  async getStockTrend(warehouseId, days = 30) {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await db.from('transactions')
      .select('type, quantity, timestamp')
      .eq('warehouse_id', warehouseId)
      .gte('timestamp', since)
      .order('timestamp');
    if (error) throw error;

    // Group by day
    const byDay = {};
    data.forEach(t => {
      const day = t.timestamp.slice(0, 10);
      if (!byDay[day]) byDay[day] = { in: 0, out: 0 };
      if (t.type === 'in') byDay[day].in += t.quantity;
      else if (t.type === 'out') byDay[day].out += t.quantity;
    });
    return byDay;
  },

  /** Get category distribution */
  async getCategoryBreakdown(warehouseId) {
    const { data, error } = await db.from('products')
      .select('category, quantity')
      .eq('warehouse_id', warehouseId);
    if (error) throw error;
    const cats = {};
    data.forEach(p => {
      cats[p.category || 'Uncategorized'] = (cats[p.category || 'Uncategorized'] || 0) + p.quantity;
    });
    return cats;
  },

  /** Get warehouse comparison (all warehouses total stock) */
  async getWarehouseComparison() {
    const { data, error } = await db.from('products')
      .select('warehouse_id, quantity, warehouses(name)');
    if (error) throw error;
    const wh = {};
    data.forEach(p => {
      const name = p.warehouses?.name || p.warehouse_id;
      wh[name] = (wh[name] || 0) + p.quantity;
    });
    return wh;
  },

  /** Get summary KPIs */
  async getKPIs(warehouseId) {
    const [products, txStats, lowStock] = await Promise.all([
      Products.getByWarehouse(warehouseId),
      Transactions.getStats(warehouseId, 7),
      db.from('products').select('id').eq('warehouse_id', warehouseId).filter('quantity', 'lte', db.raw('low_stock_threshold'))
    ]);
    return {
      totalProducts: products.length,
      totalStock: products.reduce((s, p) => s + p.quantity, 0),
      lowStockCount: lowStock.data?.length || 0,
      weeklyIn: txStats.in,
      weeklyOut: txStats.out,
      totalTransactions: txStats.total
    };
  }
};

// ══════════════════════════════════════════════════
//  EXPORT
// ══════════════════════════════════════════════════
window.WN = { db, Auth, Warehouses, Products, Transactions, Alerts, Realtime, Analytics };
