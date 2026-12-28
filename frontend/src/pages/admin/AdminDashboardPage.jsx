import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Boxes,
  Database,
  DollarSign,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  History,
  Package,
  Plus,
  RotateCcw,
  ShoppingBag,
  Tag,
  Trash2,
  TrendingUp,
  Truck,
  Upload,
  Users,
  X,
} from 'lucide-react';
import api from '../../api/client';
import { LoadingSpinner } from '../../components/LoadingSpinner';
import { useToast } from '../../context/ToastContext';
import { STATUS_BADGE_MAP, extractApiError, formatDateTime, formatINR } from '../../utils/format';

const TABS = [
  { id: 'overview', label: 'Overview', icon: BarChart3 },
  { id: 'bi', label: 'BI & Forecast', icon: TrendingUp },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'orders', label: 'Orders', icon: ShoppingBag },
  { id: 'inventory', label: 'Inventory', icon: Boxes },
  { id: 'supply', label: 'Supply & Bulk', icon: Truck },
  { id: 'coupons', label: 'Coupons', icon: Tag },
  { id: 'returns', label: 'Returns', icon: RotateCcw },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'monitoring', label: 'Monitoring & DB', icon: Activity },
  { id: 'audit', label: 'Audit Log', icon: History },
];

export function AdminDashboardPage() {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState('overview');
  const [chartScale, setChartScale] = useState('daily'); // 'daily' | 'monthly' | 'yearly'
  const [loading, setLoading] = useState(true);

  const [overview, setOverview] = useState(null);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [orders, setOrders] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [returns, setReturns] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  const [biData, setBiData] = useState(null);
  const [suppliers, setSuppliers] = useState([]);
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [warehouseStocks, setWarehouseStocks] = useState([]);
  const [monitoringData, setMonitoringData] = useState(null);
  const [healthData, setHealthData] = useState(null);
  const [lastBackup, setLastBackup] = useState(null);

  const [supplierForm, setSupplierForm] = useState({
    name: '',
    contact_person: '',
    email: '',
    phone: '',
    lead_time_days: '5',
  });
  const [poForm, setPoForm] = useState({ supplier: '', product: '', quantity: '10', unit_cost: '', notes: '' });
  const [warehouseForm, setWarehouseForm] = useState({ name: '', code: '', city: '' });
  const [transferForm, setTransferForm] = useState({
    product: '',
    from_warehouse: '',
    to_warehouse: '',
    quantity: '5',
    note: '',
  });
  const [csvImportFile, setCsvImportFile] = useState(null);
  const [busyAction, setBusyAction] = useState(false);

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [productFiles, setProductFiles] = useState([]);
  const [productForm, setProductForm] = useState({
    name: '',
    sku: '',
    category: '',
    brand: '',
    short_description: '',
    description: '',
    price: '',
    discount_percent: '0',
    stock_quantity: '10',
    low_stock_threshold: '5',
    warranty_months: '12',
    warranty_details: '1 Year Official Manufacturer Warranty',
    is_featured: false,
    is_trending: false,
    is_bestseller: false,
    is_active: true,
    specificationsText: '{\n  "Warranty": "1 Year Official"\n}',
  });

  const [selectedOrder, setSelectedOrder] = useState(null);
  const [orderStatusForm, setOrderStatusForm] = useState({ status: '', carrier: '', tracking_number: '' });
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newBrandName, setNewBrandName] = useState('');

  const [couponForm, setCouponForm] = useState({
    code: '',
    description: '',
    discount_type: 'PERCENT',
    discount_value: '10',
    min_order_amount: '1000',
    usage_limit: '100',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [
        ovRes, prodRes, catRes, brandRes, ordRes, invRes, txRes, custRes, coupRes, retRes, audRes,
        biRes, supRes, poRes, whRes, trRes, monRes, hlRes,
      ] = await Promise.all([
        api.get('/dashboard/overview/'),
        api.get('/products/?include_inactive=true&page_size=100'),
        api.get('/categories/?all=true'),
        api.get('/categories/brands/?all=true'),
        api.get('/dashboard/orders/'),
        api.get('/dashboard/inventory/'),
        api.get('/dashboard/inventory/transactions/'),
        api.get('/dashboard/customers/'),
        api.get('/coupons/manage/'),
        api.get('/dashboard/returns/'),
        api.get('/dashboard/audit-logs/'),
        api.get('/operations/bi/'),
        api.get('/operations/suppliers/'),
        api.get('/operations/purchase-orders/'),
        api.get('/operations/warehouses/'),
        api.get('/operations/stock-transfers/'),
        api.get('/operations/monitoring/'),
        api.get('/health/'),
      ]);
      setOverview(ovRes.data);
      setProducts(prodRes.data.results || prodRes.data || []);
      setCategories(catRes.data || []);
      setBrands(brandRes.data || []);
      setOrders(ordRes.data.results || ordRes.data || []);
      setInventory(invRes.data || []);
      setTransactions(txRes.data.results || txRes.data || []);
      setCustomers(custRes.data || []);
      setCoupons(coupRes.data || []);
      setReturns(retRes.data || []);
      setAuditLogs(audRes.data || []);
      setBiData(biRes.data || null);
      setSuppliers(supRes.data || []);
      setPurchaseOrders(poRes.data || []);
      setWarehouses(whRes.data || []);
      setTransfers(trRes.data?.transfers || []);
      setWarehouseStocks(trRes.data?.warehouse_stocks || []);
      setMonitoringData(monRes.data || null);
      setHealthData(hlRes.data || null);
    } catch (err) {
      showToast(extractApiError(err, 'Failed to load owner dashboard.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const downloadBlob = async (url, filename) => {
    try {
      const res = await api.get(url, { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(blobUrl);
      showToast(`Exported ${filename}`);
    } catch {
      showToast(`Failed to export ${filename}`, 'error');
    }
  };

  const openCreateProduct = () => {
    setEditingProduct(null);
    setProductFiles([]);
    setProductForm({
      name: '',
      sku: '',
      category: categories[0]?.id || '',
      brand: brands[0]?.id || '',
      short_description: '',
      description: '',
      price: '',
      discount_percent: '0',
      stock_quantity: '10',
      low_stock_threshold: '5',
      warranty_months: '12',
      warranty_details: '1 Year Official Manufacturer Warranty',
      is_featured: false,
      is_trending: false,
      is_bestseller: false,
      is_active: true,
      specificationsText: '{\n  "Warranty": "1 Year Official"\n}',
    });
    setProductModalOpen(true);
  };

  const openEditProduct = async (prod) => {
    try {
      const res = await api.get(`/products/${prod.slug}/`);
      const full = res.data;
      setEditingProduct(full);
      setProductFiles([]);
      setProductForm({
        name: full.name,
        sku: full.sku,
        category: full.category,
        brand: full.brand,
        short_description: full.short_description || '',
        description: full.description || '',
        price: full.price,
        discount_percent: full.discount_percent,
        stock_quantity: String(full.stock_quantity),
        low_stock_threshold: String(full.low_stock_threshold),
        warranty_months: String(full.warranty_months || 12),
        warranty_details: full.warranty_details || '',
        is_featured: full.is_featured,
        is_trending: full.is_trending,
        is_bestseller: full.is_bestseller,
        is_active: full.is_active,
        specificationsText: JSON.stringify(full.specifications || {}, null, 2),
      });
      setProductModalOpen(true);
    } catch (err) {
      showToast(extractApiError(err, 'Could not load product details.'), 'error');
    }
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    let specsObj = {};
    try {
      specsObj = JSON.parse(productForm.specificationsText || '{}');
    } catch {
      showToast('Specifications must be valid JSON.', 'error');
      return;
    }

    const payload = {
      name: productForm.name,
      sku: productForm.sku,
      category: Number(productForm.category),
      brand: Number(productForm.brand),
      short_description: productForm.short_description,
      description: productForm.description,
      price: productForm.price,
      discount_percent: productForm.discount_percent || '0',
      stock_quantity: Number(productForm.stock_quantity),
      low_stock_threshold: Number(productForm.low_stock_threshold),
      warranty_months: Number(productForm.warranty_months || 12),
      warranty_details: productForm.warranty_details,
      is_featured: productForm.is_featured,
      is_trending: productForm.is_trending,
      is_bestseller: productForm.is_bestseller,
      is_active: productForm.is_active,
      specifications: specsObj,
    };

    try {
      let savedSlug;
      if (editingProduct) {
        const res = await api.patch(`/products/${editingProduct.slug}/`, payload);
        savedSlug = res.data.slug;
      } else {
        const res = await api.post('/products/', payload);
        savedSlug = res.data.slug;
      }

      if (productFiles.length > 0 && savedSlug) {
        const formData = new FormData();
        productFiles.forEach((f) => formData.append('images', f));
        await api.post(`/products/${savedSlug}/images/`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      }

      showToast(editingProduct ? 'Product updated.' : 'Product created.');
      setProductModalOpen(false);
      loadAll();
    } catch (err) {
      showToast(extractApiError(err, 'Could not save product.'), 'error');
    }
  };

  const handleDeleteProduct = async (slug) => {
    if (!window.confirm('Delete this product permanently?')) return;
    try {
      await api.delete(`/products/${slug}/`);
      showToast('Product deleted.', 'info');
      loadAll();
    } catch (err) {
      showToast(extractApiError(err, 'Cannot delete product referenced by orders; set inactive instead.'), 'error');
    }
  };

  const handleAdjustStock = async (prod, delta) => {
    try {
      await api.post(`/products/${prod.slug}/adjust-stock/`, {
        quantity_change: delta,
        transaction_type: delta > 0 ? 'RESTOCK' : 'ADJUSTMENT',
        note: delta > 0 ? 'Owner dashboard restock' : 'Owner manual adjustment',
      });
      showToast(`Stock updated for ${prod.name}.`);
      loadAll();
    } catch (err) {
      showToast(extractApiError(err, 'Stock adjustment failed.'), 'error');
    }
  };

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    try {
      await api.post('/categories/', { name: newCategoryName.trim() });
      setNewCategoryName('');
      showToast('Category added.');
      loadAll();
    } catch (err) {
      showToast(extractApiError(err, 'Could not create category.'), 'error');
    }
  };

  const handleCreateBrand = async (e) => {
    e.preventDefault();
    if (!newBrandName.trim()) return;
    try {
      await api.post('/categories/brands/', { name: newBrandName.trim() });
      setNewBrandName('');
      showToast('Brand added.');
      loadAll();
    } catch (err) {
      showToast(extractApiError(err, 'Could not create brand.'), 'error');
    }
  };

  const handleCreateCoupon = async (e) => {
    e.preventDefault();
    try {
      const now = new Date();
      const nextYear = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
      await api.post('/coupons/manage/', {
        ...couponForm,
        valid_from: now.toISOString(),
        valid_until: nextYear.toISOString(),
        is_active: true,
      });
      setCouponForm({ code: '', description: '', discount_type: 'PERCENT', discount_value: '10', min_order_amount: '1000', usage_limit: '100' });
      showToast('Coupon created.');
      loadAll();
    } catch (err) {
      showToast(extractApiError(err, 'Could not create coupon.'), 'error');
    }
  };

  const handleToggleCoupon = async (coupon) => {
    try {
      await api.patch(`/coupons/manage/${coupon.id}/`, { is_active: !coupon.is_active });
      showToast(`Coupon ${coupon.code} ${!coupon.is_active ? 'activated' : 'paused'}.`);
      loadAll();
    } catch {
      showToast('Failed to update coupon.', 'error');
    }
  };

  const handleDeleteCoupon = async (id) => {
    try {
      await api.delete(`/coupons/manage/${id}/`);
      showToast('Coupon deleted.', 'info');
      loadAll();
    } catch {
      showToast('Failed to delete coupon.', 'error');
    }
  };

  const handleUpdateReturn = async (rr, nextStatus) => {
    try {
      await api.patch(`/dashboard/returns/${rr.id}/`, {
        status: nextStatus,
        admin_note: `Processed by owner (${nextStatus})`,
      });
      showToast(`Return #${rr.id} marked ${nextStatus}.`);
      loadAll();
    } catch {
      showToast('Failed to update return request.', 'error');
    }
  };

  const openOrderModal = (ord) => {
    setSelectedOrder(ord);
    setOrderStatusForm({
      status: ord.status,
      carrier: ord.carrier || '',
      tracking_number: ord.tracking_number || '',
    });
  };

  const handleUpdateOrderStatus = async (e) => {
    e.preventDefault();
    try {
      await api.patch(`/orders/${selectedOrder.order_number}/status/`, orderStatusForm);
      showToast(`Order ${selectedOrder.order_number} updated.`);
      setSelectedOrder(null);
      loadAll();
    } catch (err) {
      showToast(extractApiError(err, 'Order update failed.'), 'error');
    }
  };

  const handleViewCustomer = async (id) => {
    try {
      const res = await api.get(`/dashboard/customers/${id}/`);
      setSelectedCustomer(res.data);
    } catch {
      showToast('Failed to load customer details.', 'error');
    }
  };

  const handleCreateSupplier = async (e) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      await api.post('/operations/suppliers/', {
        ...supplierForm,
        lead_time_days: Number(supplierForm.lead_time_days) || 5,
      });
      setSupplierForm({ name: '', contact_person: '', email: '', phone: '', lead_time_days: '5' });
      showToast('Supplier added.');
      loadAll();
    } catch (err) {
      showToast(extractApiError(err, 'Failed to add supplier.'), 'error');
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreatePO = async (e) => {
    e.preventDefault();
    if (!poForm.supplier || !poForm.product) {
      showToast('Select both supplier and product.', 'error');
      return;
    }
    setBusyAction(true);
    try {
      await api.post('/operations/purchase-orders/', {
        supplier: Number(poForm.supplier),
        notes: poForm.notes,
        items: [
          {
            product: Number(poForm.product),
            quantity: Number(poForm.quantity) || 1,
            unit_cost: poForm.unit_cost || '1000.00',
          },
        ],
      });
      setPoForm({ supplier: '', product: '', quantity: '10', unit_cost: '', notes: '' });
      showToast('Purchase order created.');
      loadAll();
    } catch (err) {
      showToast(extractApiError(err, 'Failed to create purchase order.'), 'error');
    } finally {
      setBusyAction(false);
    }
  };

  const handleReceivePO = async (poId) => {
    setBusyAction(true);
    try {
      await api.post(`/operations/purchase-orders/${poId}/receive/`);
      showToast('Purchase order received & stock updated.');
      loadAll();
    } catch (err) {
      showToast(extractApiError(err, 'Failed to receive purchase order.'), 'error');
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateWarehouse = async (e) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      await api.post('/operations/warehouses/', warehouseForm);
      setWarehouseForm({ name: '', code: '', city: '' });
      showToast('Warehouse added.');
      loadAll();
    } catch (err) {
      showToast(extractApiError(err, 'Failed to add warehouse.'), 'error');
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateTransfer = async (e) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      await api.post('/operations/stock-transfers/', {
        product: Number(transferForm.product),
        from_warehouse: Number(transferForm.from_warehouse),
        to_warehouse: Number(transferForm.to_warehouse),
        quantity: Number(transferForm.quantity) || 1,
        note: transferForm.note,
      });
      setTransferForm({ product: '', from_warehouse: '', to_warehouse: '', quantity: '5', note: '' });
      showToast('Inter-warehouse stock transfer recorded.');
      loadAll();
    } catch (err) {
      showToast(extractApiError(err, 'Stock transfer failed.'), 'error');
    } finally {
      setBusyAction(false);
    }
  };

  const handleImportCSV = async (e) => {
    e.preventDefault();
    if (!csvImportFile) {
      showToast('Please select a CSV file first.', 'error');
      return;
    }
    setBusyAction(true);
    try {
      const fd = new FormData();
      fd.append('file', csvImportFile);
      const res = await api.post('/operations/products/import-csv/', fd);
      showToast(`Imported CSV: ${res.data.created} created, ${res.data.updated} updated.`);
      setCsvImportFile(null);
      loadAll();
    } catch (err) {
      showToast(extractApiError(err, 'Bulk CSV import failed.'), 'error');
    } finally {
      setBusyAction(false);
    }
  };

  const handleTriggerBackup = async () => {
    setBusyAction(true);
    try {
      const res = await api.post('/operations/backup/');
      setLastBackup(res.data);
      showToast('Database snapshot backup generated.');
      loadAll();
    } catch (err) {
      showToast(extractApiError(err, 'Database backup failed.'), 'error');
    } finally {
      setBusyAction(false);
    }
  };

  if (loading && !overview) return <LoadingSpinner label="Loading Owner Control Center..." />;

  const stats = overview?.stats || {};
  const chartData =
    chartScale === 'monthly'
      ? (overview?.monthly_revenue || []).map((x) => ({ date: x.label, revenue: x.revenue, orders: x.orders }))
      : chartScale === 'yearly'
      ? (overview?.yearly_revenue || []).map((x) => ({ date: x.label, revenue: x.revenue, orders: x.orders }))
      : overview?.sales_chart || [];
  const maxRevenue = Math.max(1, ...chartData.map((d) => d.revenue));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-purple-glow">Owner Console</span>
          <h1 className="font-display text-3xl font-bold text-white">ElectroNova Operations</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => downloadBlob('/dashboard/orders/export-csv/', 'electronova-orders.csv')}
            className="btn-secondary py-2 px-3 text-xs"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" /> Export Orders CSV
          </button>
          <button
            type="button"
            onClick={() => downloadBlob('/dashboard/sales/export-csv/', 'electronova-sales-report.csv')}
            className="btn-secondary py-2 px-3 text-xs"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-purple-glow" /> Export Sales CSV
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? 'bg-purple-electric text-white shadow-purple-soft'
                  : 'bg-obsidian-900 text-silver-300 border border-white/10 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" /> {tab.label}
            </button>
          );
        })}
      </div>

      {/* OVERVIEW TAB */}
      {activeTab === 'overview' && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
            {[
              { label: 'Total Revenue', val: formatINR(stats.total_revenue), icon: DollarSign, accent: 'text-emerald-400' },
              { label: 'Total Orders', val: stats.total_orders, icon: ShoppingBag, accent: 'text-purple-glow' },
              { label: 'Pending Orders', val: stats.pending_orders, icon: Package, accent: 'text-amber-300' },
              { label: 'Total Products', val: stats.total_products, icon: Boxes, accent: 'text-sky-300' },
              { label: 'Customers', val: stats.total_customers, icon: Users, accent: 'text-indigo-300' },
              { label: 'Low Stock Alerts', val: stats.low_stock_count, icon: AlertTriangle, accent: 'text-rose-400' },
            ].map((kpi) => {
              const Icon = kpi.icon;
              return (
                <div key={kpi.label} className="glass-card p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs text-silver-400">
                    <span>{kpi.label}</span>
                    <Icon className={`w-4 h-4 ${kpi.accent}`} />
                  </div>
                  <div className="font-display text-2xl font-bold text-white">{kpi.val ?? 0}</div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 glass-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-semibold text-white">Revenue Analytics</h2>
                <div className="inline-flex rounded-lg bg-obsidian-950 border border-white/10 p-0.5 text-xs">
                  {['daily', 'monthly', 'yearly'].map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => setChartScale(sc)}
                      className={`px-2.5 py-1 rounded-md capitalize ${chartScale === sc ? 'bg-purple-electric text-white' : 'text-silver-400 hover:text-white'}`}
                    >
                      {sc}
                    </button>
                  ))}
                </div>
              </div>

              {chartData.length === 0 ? (
                <p className="text-sm text-silver-400 py-10 text-center">No paid sales data recorded yet.</p>
              ) : (
                <div className="flex items-end gap-3 h-52 pt-4">
                  {chartData.map((pt) => {
                    const heightPct = Math.max(8, Math.round((pt.revenue / maxRevenue) * 100));
                    return (
                      <div key={pt.date} className="flex-1 flex flex-col items-center gap-2 h-full justify-end group">
                        <div className="text-[10px] font-mono text-silver-300 opacity-0 group-hover:opacity-100 transition-opacity">
                          {formatINR(pt.revenue)}
                        </div>
                        <div
                          style={{ height: `${heightPct}%` }}
                          className="w-full max-w-[48px] rounded-t-lg bg-gradient-to-t from-purple-deep to-purple-electric group-hover:from-purple-electric group-hover:to-purple-glow transition-all"
                          title={`${pt.date}: ${formatINR(pt.revenue)} (${pt.orders} orders)`}
                        />
                        <div className="text-[11px] text-silver-400">{pt.date}</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="glass-card p-6 space-y-4">
              <h2 className="font-display text-lg font-semibold text-white">Sales by Category</h2>
              <div className="space-y-3">
                {(overview?.category_breakdown || []).map((cat) => (
                  <div key={cat.category} className="space-y-1 text-xs">
                    <div className="flex justify-between text-silver-200">
                      <span>{cat.category}</span>
                      <span className="font-mono">{formatINR(cat.revenue)}</span>
                    </div>
                    <div className="h-2 rounded-full bg-obsidian-800 overflow-hidden">
                      <div
                        className="h-full bg-purple-electric rounded-full"
                        style={{
                          width: `${Math.min(100, Math.round((cat.revenue / Math.max(1, Number(stats.total_revenue))) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="glass-card p-6 space-y-4">
              <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-400" /> Low Stock Alerts
              </h2>
              <div className="space-y-3">
                {(overview?.low_stock_products || []).map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-obsidian-950/70 border border-white/5 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium text-white truncate">{p.name}</p>
                      <p className="text-xs text-rose-300">Remaining: {p.stock_quantity} (threshold {p.low_stock_threshold})</p>
                    </div>
                    <button type="button" onClick={() => handleAdjustStock(p, 10)} className="btn-secondary text-xs py-1.5 px-3 shrink-0">
                      +10 Stock
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="glass-card p-6 space-y-4">
              <h2 className="font-display text-lg font-semibold text-white">Recent Orders</h2>
              <div className="space-y-3">
                {(overview?.recent_orders || []).slice(0, 5).map((ord) => (
                  <div key={ord.id} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-obsidian-950/70 border border-white/5 text-sm">
                    <div>
                      <p className="font-mono font-semibold text-white">{ord.order_number}</p>
                      <p className="text-xs text-silver-400">{ord.shipping_full_name}</p>
                    </div>
                    <div className="text-right">
                      <div className="font-mono font-semibold text-white">{formatINR(ord.total_amount)}</div>
                      <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] border ${STATUS_BADGE_MAP[ord.status] || ''}`}>
                        {ord.status_display}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PRODUCTS TAB */}
      {activeTab === 'products' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-display text-xl font-bold text-white">Products ({products.length})</h2>
            <button type="button" onClick={openCreateProduct} className="btn-primary">
              <Plus className="w-4 h-4" /> Add Product
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <form onSubmit={handleCreateCategory} className="glass-panel p-4 flex gap-2 items-center">
              <input value={newCategoryName} onChange={(e) => setNewCategoryName(e.target.value)} placeholder="New Category Name" className="input-field" />
              <button type="submit" className="btn-secondary shrink-0 text-xs">Add Category</button>
            </form>
            <form onSubmit={handleCreateBrand} className="glass-panel p-4 flex gap-2 items-center">
              <input value={newBrandName} onChange={(e) => setNewBrandName(e.target.value)} placeholder="New Brand Name" className="input-field" />
              <button type="submit" className="btn-secondary shrink-0 text-xs">Add Brand</button>
            </form>
          </div>

          <div className="glass-card overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="border-b border-white/10 text-xs uppercase text-silver-400">
                <tr>
                  <th className="p-4">Product</th>
                  <th className="p-4">Category / Brand</th>
                  <th className="p-4">Price</th>
                  <th className="p-4">Stock</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {products.map((prod) => (
                  <tr key={prod.id} className="hover:bg-white/[0.02]">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        {prod.primary_image && <img src={prod.primary_image} alt={prod.name} className="w-10 h-10 rounded-lg object-cover bg-obsidian-950" />}
                        <div>
                          <div className="font-medium text-white">{prod.name}</div>
                          <div className="text-xs font-mono text-silver-500">{prod.sku}</div>
                        </div>
                      </div>
                    </td>
                    <td className="p-4 text-silver-300 text-xs">{prod.category_name} • {prod.brand_name}</td>
                    <td className="p-4 font-mono text-white">
                      {formatINR(prod.discounted_price)}
                      {Number(prod.discount_percent) > 0 && <span className="ml-2 text-xs text-purple-glow">-{Math.round(Number(prod.discount_percent))}%</span>}
                    </td>
                    <td className="p-4 font-mono">
                      <span className={prod.stock_quantity <= prod.low_stock_threshold ? 'text-rose-400 font-semibold' : 'text-emerald-300'}>
                        {prod.stock_quantity}
                      </span>
                    </td>
                    <td className="p-4 text-right space-x-2">
                      <button type="button" onClick={() => openEditProduct(prod)} className="btn-secondary py-1.5 px-2.5 text-xs"><Edit3 className="w-3.5 h-3.5" /></button>
                      <button type="button" onClick={() => handleDeleteProduct(prod.slug)} className="btn-secondary py-1.5 px-2.5 text-xs text-rose-400 hover:border-rose-500/40"><Trash2 className="w-3.5 h-3.5" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ORDERS TAB */}
      {activeTab === 'orders' && (
        <div className="glass-card overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-white/10 text-xs uppercase text-silver-400">
              <tr>
                <th className="p-4">Order #</th>
                <th className="p-4">Customer</th>
                <th className="p-4">Total</th>
                <th className="p-4">Order Status</th>
                <th className="p-4">Payment</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {orders.map((ord) => (
                <tr key={ord.id} className="hover:bg-white/[0.02]">
                  <td className="p-4 font-mono text-white">
                    {ord.order_number}
                    <div className="text-[11px] text-silver-500">{formatDateTime(ord.created_at)}</div>
                  </td>
                  <td className="p-4">
                    <div className="text-silver-100">{ord.shipping_full_name}</div>
                    <div className="text-xs text-silver-400">{ord.shipping_email}</div>
                  </td>
                  <td className="p-4 font-mono text-white">{formatINR(ord.total_amount)}</td>
                  <td className="p-4">
                    <span className={`px-2.5 py-0.5 rounded-full text-xs border ${STATUS_BADGE_MAP[ord.status] || ''}`}>{ord.status_display}</span>
                  </td>
                  <td className="p-4">
                    <span className={`px-2.5 py-0.5 rounded-full text-xs border ${STATUS_BADGE_MAP[ord.payment_status] || ''}`}>{ord.payment_status_display}</span>
                  </td>
                  <td className="p-4 text-right space-x-2">
                    <button type="button" onClick={() => openOrderModal(ord)} className="btn-secondary py-1.5 px-3 text-xs">Manage</button>
                    <button type="button" onClick={() => downloadBlob(`/orders/${ord.order_number}/invoice/`, `ElectroNova-Invoice-${ord.order_number}.pdf`)} className="btn-secondary py-1.5 px-2.5 text-xs">
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* INVENTORY TAB */}
      {activeTab === 'inventory' && (
        <div className="space-y-8">
          <div className="glass-card overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="border-b border-white/10 text-xs uppercase text-silver-400">
                <tr>
                  <th className="p-4">SKU & Product</th>
                  <th className="p-4">Current Stock</th>
                  <th className="p-4">Sold</th>
                  <th className="p-4 text-right">Quick Adjustment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {inventory.map((item) => (
                  <tr key={item.id}>
                    <td className="p-4">
                      <div className="font-medium text-white">{item.name}</div>
                      <div className="text-xs font-mono text-silver-500">{item.sku}</div>
                    </td>
                    <td className="p-4 font-mono">
                      <span className={item.stock_quantity <= item.low_stock_threshold ? 'text-rose-400 font-bold' : 'text-emerald-300'}>{item.stock_quantity}</span>
                    </td>
                    <td className="p-4 font-mono text-silver-300">{item.sold_count}</td>
                    <td className="p-4 text-right space-x-2">
                      <button type="button" onClick={() => handleAdjustStock(item, 5)} className="btn-secondary py-1 px-2.5 text-xs">+5</button>
                      <button type="button" onClick={() => handleAdjustStock(item, 20)} className="btn-secondary py-1 px-2.5 text-xs">+20</button>
                      <button type="button" disabled={item.stock_quantity <= 0} onClick={() => handleAdjustStock(item, -1)} className="btn-secondary py-1 px-2.5 text-xs">-1</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="glass-card p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-white">Stock Adjustment Audit Log</h3>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {transactions.map((tx) => (
                <div key={tx.id} className="flex flex-wrap justify-between gap-2 p-3 rounded-xl bg-obsidian-950/70 border border-white/5 text-xs">
                  <div>
                    <span className="font-mono text-purple-glow mr-2">{tx.transaction_type}</span>
                    <span className="text-white font-medium">{tx.product_name}</span>
                    <span className="text-silver-400 ml-2">{tx.note}</span>
                  </div>
                  <div className="font-mono text-silver-300">
                    {tx.previous_stock} → {tx.new_stock} ({tx.quantity_change > 0 ? `+${tx.quantity_change}` : tx.quantity_change})
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* COUPONS TAB */}
      {activeTab === 'coupons' && (
        <div className="space-y-6">
          <form onSubmit={handleCreateCoupon} className="glass-card p-6 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-end">
            <div>
              <label className="block text-xs text-silver-400 mb-1">Code</label>
              <input required value={couponForm.code} onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })} placeholder="MEGA15" className="input-field font-mono uppercase" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-silver-400 mb-1">Description</label>
              <input required value={couponForm.description} onChange={(e) => setCouponForm({ ...couponForm, description: e.target.value })} placeholder="15% off audio gear" className="input-field" />
            </div>
            <div>
              <label className="block text-xs text-silver-400 mb-1">Type</label>
              <select value={couponForm.discount_type} onChange={(e) => setCouponForm({ ...couponForm, discount_type: e.target.value })} className="input-field">
                <option value="PERCENT">Percent (%)</option>
                <option value="FIXED">Fixed (₹)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-silver-400 mb-1">Value</label>
              <input required type="number" step="0.01" value={couponForm.discount_value} onChange={(e) => setCouponForm({ ...couponForm, discount_value: e.target.value })} className="input-field" />
            </div>
            <button type="submit" className="btn-primary">Create Coupon</button>
          </form>

          <div className="glass-card overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="border-b border-white/10 text-xs uppercase text-silver-400">
                <tr>
                  <th className="p-4">Code</th>
                  <th className="p-4">Description</th>
                  <th className="p-4">Value</th>
                  <th className="p-4">Usage</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {coupons.map((c) => (
                  <tr key={c.id}>
                    <td className="p-4 font-mono font-bold text-purple-glow">{c.code}</td>
                    <td className="p-4 text-silver-300 text-xs">{c.description}</td>
                    <td className="p-4 font-mono text-white">{c.discount_type === 'PERCENT' ? `${c.discount_value}%` : formatINR(c.discount_value)}</td>
                    <td className="p-4 font-mono text-silver-300">{c.used_count} / {c.usage_limit}</td>
                    <td className="p-4 text-xs">{c.is_active ? <span className="text-emerald-300">Active</span> : <span className="text-silver-500">Paused</span>}</td>
                    <td className="p-4 text-right space-x-2">
                      <button type="button" onClick={() => handleToggleCoupon(c)} className="btn-secondary py-1 px-2.5 text-xs">
                        {c.is_active ? 'Pause' : 'Activate'}
                      </button>
                      <button type="button" onClick={() => handleDeleteCoupon(c.id)} className="btn-secondary py-1 px-2.5 text-xs text-rose-400">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* RETURNS TAB */}
      {activeTab === 'returns' && (
        <div className="glass-card p-6 space-y-4">
          <h2 className="font-display text-xl font-bold text-white">Return & Refund Requests ({returns.length})</h2>
          {returns.length === 0 ? (
            <p className="text-sm text-silver-400">No return requests submitted yet.</p>
          ) : (
            <div className="space-y-3">
              {returns.map((rr) => (
                <div key={rr.id} className="p-4 rounded-xl bg-obsidian-950/70 border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-sm">
                      <span className="font-mono font-semibold text-white">{rr.order_number}</span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-purple-electric/15 text-purple-glow border border-purple-electric/35">{rr.status_display}</span>
                    </div>
                    <p className="text-xs text-silver-300">{rr.reason}</p>
                    <p className="text-[11px] text-silver-500">{rr.customer_email} • {formatDateTime(rr.created_at)}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => handleUpdateReturn(rr, 'APPROVED')} className="btn-secondary py-1.5 px-3 text-xs">Approve</button>
                    <button type="button" onClick={() => handleUpdateReturn(rr, 'REFUNDED')} className="btn-primary py-1.5 px-3 text-xs">Mark Refunded</button>
                    <button type="button" onClick={() => handleUpdateReturn(rr, 'REJECTED')} className="btn-secondary py-1.5 px-3 text-xs text-rose-400">Reject</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CUSTOMERS TAB */}
      {activeTab === 'customers' && (
        <div className="glass-card overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-white/10 text-xs uppercase text-silver-400">
              <tr>
                <th className="p-4">Customer</th>
                <th className="p-4">Email</th>
                <th className="p-4">Orders</th>
                <th className="p-4">Total Spend</th>
                <th className="p-4 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {customers.map((c) => (
                <tr key={c.id} className="hover:bg-white/[0.02]">
                  <td className="p-4 font-medium text-white">{`${c.first_name} ${c.last_name}`.trim() || c.username}</td>
                  <td className="p-4 text-silver-300">{c.email}</td>
                  <td className="p-4 font-mono text-silver-200">{c.order_count}</td>
                  <td className="p-4 font-mono text-emerald-300">{formatINR(c.total_spent)}</td>
                  <td className="p-4 text-right">
                    <button type="button" onClick={() => handleViewCustomer(c.id)} className="btn-secondary py-1.5 px-3 text-xs">
                      <Eye className="w-3.5 h-3.5" /> History
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* AUDIT LOG TAB */}
      {activeTab === 'audit' && (
        <div className="glass-card p-6 space-y-4">
          <h2 className="font-display text-xl font-bold text-white">Owner Audit Log</h2>
          {auditLogs.length === 0 ? (
            <p className="text-sm text-silver-400">No owner actions logged yet.</p>
          ) : (
            <div className="space-y-2 max-h-[500px] overflow-y-auto">
              {auditLogs.map((log) => (
                <div key={log.id} className="p-3 rounded-xl bg-obsidian-950/70 border border-white/10 flex flex-wrap justify-between gap-2 text-xs">
                  <div>
                    <span className="font-mono text-purple-glow font-semibold mr-2">{log.action}</span>
                    <span className="text-white">{log.target_type} ({log.target_id})</span>
                    <span className="text-silver-400 ml-2">by {log.actor_email}</span>
                  </div>
                  <span className="text-silver-500 font-mono">{formatDateTime(log.created_at)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* BI & FORECAST TAB */}
      {activeTab === 'bi' && biData && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="glass-card p-5 space-y-1">
              <p className="text-xs text-silver-400">Gross Profit</p>
              <p className="font-display text-2xl font-bold text-emerald-400">{formatINR(biData.profit_margin?.gross_profit)}</p>
              <p className="text-xs text-silver-400">Margin: {biData.profit_margin?.margin_percent}%</p>
            </div>
            <div className="glass-card p-5 space-y-1">
              <p className="text-xs text-silver-400">Last 30d Paid Revenue</p>
              <p className="font-display text-2xl font-bold text-white">{formatINR(biData.sales_forecast?.last_30_days_revenue)}</p>
              <p className="text-xs text-purple-glow">Next 30d Forecast: {formatINR(biData.sales_forecast?.projected_next_30_days)}</p>
            </div>
            <div className="glass-card p-5 space-y-1">
              <p className="text-xs text-silver-400">Abandoned Carts</p>
              <p className="font-display text-2xl font-bold text-amber-300">{biData.abandoned_carts?.active_abandoned_carts || 0}</p>
              <p className="text-xs text-silver-400">Recovery Value: {formatINR(biData.abandoned_carts?.potential_recovery_value)}</p>
            </div>
            <div className="glass-card p-5 space-y-2">
              <p className="text-xs text-silver-400">Customer Segments</p>
              <div className="grid grid-cols-2 gap-1 text-xs">
                {(biData.customer_segments || []).map((seg) => (
                  <div key={seg.segment} className="flex justify-between text-silver-200 bg-obsidian-950/60 px-2 py-1 rounded">
                    <span>{seg.segment}</span>
                    <span className="font-mono text-purple-glow">{seg.count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="glass-card p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-white">4-Week Revenue Forecast (+12% Trend)</h2>
              <div className="space-y-3">
                {(biData.sales_forecast?.weekly_projection || []).map((wk) => (
                  <div key={wk.label} className="flex items-center justify-between p-3 rounded-xl bg-obsidian-950/60 border border-white/10 text-sm">
                    <span className="text-silver-300">{wk.label}</span>
                    <span className="font-mono font-semibold text-emerald-300">{formatINR(wk.projected_revenue)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="glass-card p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-white">Top Profit Margin Products</h2>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {(biData.profit_margin?.top_products || []).map((p) => (
                  <div key={p.sku} className="p-3 rounded-xl bg-obsidian-950/60 border border-white/10 flex justify-between text-xs">
                    <div>
                      <p className="font-medium text-white">{p.name}</p>
                      <p className="text-silver-400">SKU {p.sku} • {p.units} sold</p>
                    </div>
                    <div className="text-right font-mono">
                      <p className="text-emerald-300">+{formatINR(p.profit)}</p>
                      <p className="text-silver-400">{p.margin_percent}% margin</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="glass-card p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-white">Inventory Stockout Forecast</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-white/10 text-silver-400 uppercase">
                    <tr>
                      <th className="py-2 pr-3">Product</th>
                      <th className="py-2 px-2">Stock</th>
                      <th className="py-2 px-2">Velocity/d</th>
                      <th className="py-2 px-2">Days Left</th>
                      <th className="py-2 pl-2 text-right">Reorder</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {(biData.inventory_forecast || []).map((row) => (
                      <tr key={row.id}>
                        <td className="py-2 pr-3 text-white">{row.name}</td>
                        <td className="py-2 px-2 font-mono">{row.stock_quantity}</td>
                        <td className="py-2 px-2 font-mono">{row.daily_velocity}</td>
                        <td className={`py-2 px-2 font-mono ${row.days_until_stockout < 14 ? 'text-rose-400' : 'text-emerald-300'}`}>
                          {row.days_until_stockout}d
                        </td>
                        <td className="py-2 pl-2 text-right font-mono text-purple-glow">{row.recommended_reorder}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="glass-card p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-white">Most Abandoned Cart Items</h2>
              {(biData.abandoned_carts?.top_abandoned_items || []).length === 0 ? (
                <p className="text-sm text-silver-400">No abandoned carts at the moment.</p>
              ) : (
                <div className="space-y-2">
                  {biData.abandoned_carts.top_abandoned_items.map((item) => (
                    <div key={item.sku} className="p-3 rounded-xl bg-obsidian-950/60 border border-white/10 flex justify-between text-xs">
                      <div>
                        <p className="font-medium text-white">{item.name}</p>
                        <p className="text-silver-400 font-mono">{item.sku}</p>
                      </div>
                      <span className="font-mono text-amber-300">{item.units} units across {item.carts} carts</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUPPLY & BULK OPS TAB */}
      {activeTab === 'supply' && (
        <div className="space-y-6">
          {/* Bulk CSV Import/Export */}
          <div className="glass-card p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold text-white">Bulk Product Catalog CSV Import / Export</h2>
              <p className="text-xs text-silver-400">Export active SKU pricing, cost prices, and stock levels or upsert rows via CSV upload.</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => downloadBlob('/operations/products/export-csv/', 'electronova-products-catalog.csv')}
                className="btn-secondary text-xs py-2"
              >
                <Download className="w-3.5 h-3.5 text-emerald-400" /> Export Products CSV
              </button>
              <form onSubmit={handleImportCSV} className="flex items-center gap-2">
                <input
                  type="file"
                  accept=".csv"
                  onChange={(e) => setCsvImportFile(e.target.files?.[0] || null)}
                  className="text-xs text-silver-300"
                />
                <button type="submit" disabled={busyAction} className="btn-primary text-xs py-2">
                  <Upload className="w-3.5 h-3.5" /> Import CSV
                </button>
              </form>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Suppliers + Create Supplier */}
            <div className="glass-card p-6 space-y-4">
              <h3 className="font-display text-lg font-semibold text-white">Suppliers ({suppliers.length})</h3>
              <form onSubmit={handleCreateSupplier} className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input required placeholder="Supplier Name" value={supplierForm.name} onChange={(e) => setSupplierForm({ ...supplierForm, name: e.target.value })} className="input-field text-xs" />
                <input placeholder="Contact Person" value={supplierForm.contact_person} onChange={(e) => setSupplierForm({ ...supplierForm, contact_person: e.target.value })} className="input-field text-xs" />
                <input type="email" placeholder="Email" value={supplierForm.email} onChange={(e) => setSupplierForm({ ...supplierForm, email: e.target.value })} className="input-field text-xs" />
                <input placeholder="Lead Time (days)" type="number" value={supplierForm.lead_time_days} onChange={(e) => setSupplierForm({ ...supplierForm, lead_time_days: e.target.value })} className="input-field text-xs" />
                <button type="submit" disabled={busyAction} className="btn-secondary text-xs sm:col-span-2">
                  <Plus className="w-3.5 h-3.5" /> Add Supplier
                </button>
              </form>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {suppliers.map((s) => (
                  <div key={s.id} className="p-3 rounded-xl bg-obsidian-950/60 border border-white/10 text-xs flex justify-between">
                    <div>
                      <p className="font-semibold text-white">{s.name}</p>
                      <p className="text-silver-400">{s.contact_person || 'Primary'} • {s.email || 'No email'}</p>
                    </div>
                    <span className="font-mono text-purple-glow">{s.lead_time_days}d lead</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Purchase Orders */}
            <div className="glass-card p-6 space-y-4">
              <h3 className="font-display text-lg font-semibold text-white">Purchase Orders ({purchaseOrders.length})</h3>
              <form onSubmit={handleCreatePO} className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select required value={poForm.supplier} onChange={(e) => setPoForm({ ...poForm, supplier: e.target.value })} className="input-field text-xs">
                  <option value="">Select Supplier</option>
                  {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                <select required value={poForm.product} onChange={(e) => setPoForm({ ...poForm, product: e.target.value })} className="input-field text-xs">
                  <option value="">Select Product</option>
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
                </select>
                <input required type="number" min="1" placeholder="Quantity" value={poForm.quantity} onChange={(e) => setPoForm({ ...poForm, quantity: e.target.value })} className="input-field text-xs" />
                <input required type="number" step="0.01" placeholder="Unit Cost (INR)" value={poForm.unit_cost} onChange={(e) => setPoForm({ ...poForm, unit_cost: e.target.value })} className="input-field text-xs" />
                <button type="submit" disabled={busyAction} className="btn-primary text-xs sm:col-span-2">Create Purchase Order</button>
              </form>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {purchaseOrders.map((po) => (
                  <div key={po.id} className="p-3 rounded-xl bg-obsidian-950/60 border border-white/10 text-xs flex items-center justify-between gap-2">
                    <div>
                      <p className="font-mono text-white font-semibold">{po.po_number} • {po.status}</p>
                      <p className="text-silver-400">{po.supplier_name} • {formatINR(po.total_cost)}</p>
                    </div>
                    {po.status !== 'RECEIVED' && (
                      <button type="button" onClick={() => handleReceivePO(po.id)} className="btn-secondary py-1 px-2.5 text-xs">
                        Receive Stock
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Warehouses & Stock Transfers */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="glass-card p-6 space-y-4">
              <h3 className="font-display text-lg font-semibold text-white">Warehouses ({warehouses.length})</h3>
              <form onSubmit={handleCreateWarehouse} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input required placeholder="Name" value={warehouseForm.name} onChange={(e) => setWarehouseForm({ ...warehouseForm, name: e.target.value })} className="input-field text-xs" />
                <input required placeholder="Code (e.g. BLR-01)" value={warehouseForm.code} onChange={(e) => setWarehouseForm({ ...warehouseForm, code: e.target.value })} className="input-field text-xs font-mono" />
                <input required placeholder="City" value={warehouseForm.city} onChange={(e) => setWarehouseForm({ ...warehouseForm, city: e.target.value })} className="input-field text-xs" />
                <button type="submit" disabled={busyAction} className="btn-secondary text-xs sm:col-span-3">Add Warehouse</button>
              </form>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {warehouses.map((w) => (
                  <div key={w.id} className="p-3 rounded-xl bg-obsidian-950/60 border border-white/10 text-xs flex justify-between">
                    <span className="text-white font-medium">{w.name} ({w.code})</span>
                    <span className="text-silver-400">{w.city}{w.is_primary ? ' • Primary' : ''}</span>
                  </div>
                ))}
                {warehouseStocks.length > 0 && (
                  <div className="pt-2 border-t border-white/10 space-y-1">
                    <p className="text-[11px] uppercase tracking-wider text-silver-400">Tracked Warehouse Stock</p>
                    {warehouseStocks.slice(0, 6).map((ws) => (
                      <div key={ws.id} className="flex justify-between text-[11px] text-silver-300">
                        <span>{ws.warehouse_name}: {ws.product_name}</span>
                        <span className="font-mono text-purple-glow">{ws.quantity}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="glass-card p-6 space-y-4">
              <h3 className="font-display text-lg font-semibold text-white flex items-center gap-2">
                <ArrowLeftRight className="w-4 h-4 text-purple-glow" /> Stock Transfers ({transfers.length})
              </h3>
              <form onSubmit={handleCreateTransfer} className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select required value={transferForm.product} onChange={(e) => setTransferForm({ ...transferForm, product: e.target.value })} className="input-field text-xs sm:col-span-2">
                  <option value="">Select Product</option>
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
                </select>
                <select required value={transferForm.from_warehouse} onChange={(e) => setTransferForm({ ...transferForm, from_warehouse: e.target.value })} className="input-field text-xs">
                  <option value="">From Warehouse</option>
                  {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select>
                <select required value={transferForm.to_warehouse} onChange={(e) => setTransferForm({ ...transferForm, to_warehouse: e.target.value })} className="input-field text-xs">
                  <option value="">To Warehouse</option>
                  {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select>
                <input required type="number" min="1" placeholder="Qty" value={transferForm.quantity} onChange={(e) => setTransferForm({ ...transferForm, quantity: e.target.value })} className="input-field text-xs" />
                <input placeholder="Note" value={transferForm.note} onChange={(e) => setTransferForm({ ...transferForm, note: e.target.value })} className="input-field text-xs" />
                <button type="submit" disabled={busyAction} className="btn-primary text-xs sm:col-span-2">Transfer Stock</button>
              </form>
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {transfers.map((tr) => (
                  <div key={tr.id} className="p-2.5 rounded-xl bg-obsidian-950/60 border border-white/10 text-xs flex justify-between">
                    <span className="text-white">{tr.product_name} ({tr.quantity})</span>
                    <span className="text-silver-400">{tr.from_warehouse_name} → {tr.to_warehouse_name}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MONITORING & DATABASE BACKUP TAB */}
      {activeTab === 'monitoring' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="glass-card p-5 space-y-1">
              <p className="text-xs text-silver-400">System Health</p>
              <p className="font-display text-2xl font-bold text-emerald-400 uppercase">{healthData?.status || 'unknown'}</p>
              <p className="text-xs text-silver-400">DB: {healthData?.database} • Cache: {healthData?.cache}</p>
            </div>
            <div className="glass-card p-5 space-y-1">
              <p className="text-xs text-silver-400">Requests Monitored</p>
              <p className="font-display text-2xl font-bold text-white">{monitoringData?.runtime?.total_requests ?? 0}</p>
              <p className="text-xs text-silver-400">Errors (5xx): {monitoringData?.runtime?.errors_5xx ?? 0}</p>
            </div>
            <div className="glass-card p-5 space-y-1">
              <p className="text-xs text-silver-400">Avg Latency</p>
              <p className="font-display text-2xl font-bold text-purple-glow">{monitoringData?.runtime?.avg_latency_ms ?? 0} ms</p>
              <p className="text-xs text-silver-400">Errors (4xx): {monitoringData?.runtime?.errors_4xx ?? 0}</p>
            </div>
            <div className="glass-card p-5 space-y-1">
              <p className="text-xs text-silver-400">Async Worker & Cache</p>
              <p className="text-sm font-mono text-white truncate">{monitoringData?.celery_eager ? 'Celery: Eager Local' : 'Celery: Broker Active'}</p>
              <p className="text-[11px] font-mono text-silver-400 truncate">{monitoringData?.cache_backend}</p>
            </div>
          </div>

          <div className="glass-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Database className="w-5 h-5 text-purple-glow" /> Automated Database Backup & Recovery
              </h2>
              <p className="text-xs text-silver-400">
                Create a compressed JSON snapshot of all PostgreSQL models (restore via <code className="text-purple-glow">python manage.py restore_db</code>).
              </p>
              {lastBackup && (
                <p className="text-xs font-mono text-emerald-300 pt-1">Latest snapshot: {lastBackup.backup_file}</p>
              )}
            </div>
            <button type="button" onClick={handleTriggerBackup} disabled={busyAction} className="btn-primary text-sm shrink-0">
              {busyAction ? 'Creating Backup...' : 'Create Database Snapshot'}
            </button>
          </div>
        </div>
      )}

      {/* PRODUCT CREATE / EDIT MODAL */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="glass-card w-full max-w-2xl p-6 space-y-5 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold text-white">
                {editingProduct ? `Edit: ${editingProduct.name}` : 'Add New Product'}
              </h3>
              <button type="button" onClick={() => setProductModalOpen(false)} className="text-silver-400 hover:text-white"><X className="w-5 h-5" /></button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-silver-400 mb-1">Product Name</label>
                  <input required value={productForm.name} onChange={(e) => setProductForm({ ...productForm, name: e.target.value })} className="input-field" />
                </div>
                <div>
                  <label className="block text-xs text-silver-400 mb-1">SKU</label>
                  <input required value={productForm.sku} onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })} className="input-field font-mono" />
                </div>
                <div>
                  <label className="block text-xs text-silver-400 mb-1">Category</label>
                  <select value={productForm.category} onChange={(e) => setProductForm({ ...productForm, category: e.target.value })} className="input-field">
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-silver-400 mb-1">Brand</label>
                  <select value={productForm.brand} onChange={(e) => setProductForm({ ...productForm, brand: e.target.value })} className="input-field">
                    {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-silver-400 mb-1">Price (₹)</label>
                  <input required type="number" step="0.01" min="1" value={productForm.price} onChange={(e) => setProductForm({ ...productForm, price: e.target.value })} className="input-field" />
                </div>
                <div>
                  <label className="block text-xs text-silver-400 mb-1">Discount (%)</label>
                  <input type="number" step="0.01" min="0" max="95" value={productForm.discount_percent} onChange={(e) => setProductForm({ ...productForm, discount_percent: e.target.value })} className="input-field" />
                </div>
                <div>
                  <label className="block text-xs text-silver-400 mb-1">Stock Quantity</label>
                  <input required type="number" min="0" value={productForm.stock_quantity} onChange={(e) => setProductForm({ ...productForm, stock_quantity: e.target.value })} className="input-field" />
                </div>
                <div>
                  <label className="block text-xs text-silver-400 mb-1">Warranty (Months)</label>
                  <input required type="number" min="0" value={productForm.warranty_months} onChange={(e) => setProductForm({ ...productForm, warranty_months: e.target.value })} className="input-field" />
                </div>
              </div>

              <div>
                <label className="block text-xs text-silver-400 mb-1">Short Description</label>
                <input value={productForm.short_description} onChange={(e) => setProductForm({ ...productForm, short_description: e.target.value })} className="input-field" />
              </div>

              <div>
                <label className="block text-xs text-silver-400 mb-1">Full Description</label>
                <textarea required rows={3} value={productForm.description} onChange={(e) => setProductForm({ ...productForm, description: e.target.value })} className="input-field" />
              </div>

              <div>
                <label className="block text-xs text-silver-400 mb-1">Technical Specifications (JSON)</label>
                <textarea rows={4} value={productForm.specificationsText} onChange={(e) => setProductForm({ ...productForm, specificationsText: e.target.value })} className="input-field font-mono text-xs" />
              </div>

              <div>
                <label className="block text-xs text-silver-400 mb-1 flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5 text-purple-glow" /> Upload Product Images (PNG, JPG, WEBP)
                </label>
                <input type="file" multiple accept="image/png,image/jpeg,image/webp" onChange={(e) => setProductFiles(Array.from(e.target.files || []))} className="input-field text-xs" />
              </div>

              <div className="flex flex-wrap gap-4 text-xs text-silver-200">
                {[['is_featured', 'Featured'], ['is_trending', 'Trending'], ['is_bestseller', 'Bestseller'], ['is_active', 'Active']].map(([field, label]) => (
                  <label key={field} className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={productForm[field]} onChange={(e) => setProductForm({ ...productForm, [field]: e.target.checked })} className="rounded bg-obsidian-800 border-white/20 text-purple-electric" />
                    {label}
                  </label>
                ))}
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setProductModalOpen(false)} className="btn-secondary">Cancel</button>
                <button type="submit" className="btn-primary">Save Product</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ORDER MANAGE MODAL */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-card w-full max-w-lg p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white font-mono">Manage {selectedOrder.order_number}</h3>
              <button type="button" onClick={() => setSelectedOrder(null)} className="text-silver-400 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="text-xs text-silver-300 space-y-1 bg-obsidian-950/70 p-3.5 rounded-xl border border-white/10">
              <p className="font-semibold text-white">{selectedOrder.shipping_full_name} ({selectedOrder.shipping_phone})</p>
              <p>{selectedOrder.shipping_address_line1}, {selectedOrder.shipping_city}, {selectedOrder.shipping_state} - {selectedOrder.shipping_postal_code}</p>
              <p className="text-purple-glow font-mono">Total: {formatINR(selectedOrder.total_amount)} • Payment: {selectedOrder.payment_status_display}</p>
            </div>
            <form onSubmit={handleUpdateOrderStatus} className="space-y-4">
              <div>
                <label className="block text-xs text-silver-400 mb-1">Order Status</label>
                <select value={orderStatusForm.status} onChange={(e) => setOrderStatusForm({ ...orderStatusForm, status: e.target.value })} className="input-field">
                  {['PENDING_PAYMENT', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'].map((st) => (
                    <option key={st} value={st}>{st.replaceAll('_', ' ')}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-silver-400 mb-1">Courier / Carrier</label>
                <input value={orderStatusForm.carrier} onChange={(e) => setOrderStatusForm({ ...orderStatusForm, carrier: e.target.value })} placeholder="BlueDart Express, Delhivery..." className="input-field" />
              </div>
              <div>
                <label className="block text-xs text-silver-400 mb-1">Tracking Number</label>
                <input value={orderStatusForm.tracking_number} onChange={(e) => setOrderStatusForm({ ...orderStatusForm, tracking_number: e.target.value })} placeholder="AWB / Tracking ID" className="input-field font-mono" />
              </div>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setSelectedOrder(null)} className="btn-secondary">Close</button>
                <button type="submit" className="btn-primary">Update Order</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CUSTOMER DETAIL MODAL */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-card w-full max-w-2xl p-6 space-y-5 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold text-white">
                {selectedCustomer.customer.first_name} {selectedCustomer.customer.last_name} ({selectedCustomer.customer.email})
              </h3>
              <button type="button" onClick={() => setSelectedCustomer(null)} className="text-silver-400 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="text-xs text-silver-300 flex gap-6">
              <span>Orders: <strong className="text-white">{selectedCustomer.order_count}</strong></span>
              <span>Total Paid: <strong className="text-emerald-300">{formatINR(selectedCustomer.total_spent)}</strong></span>
            </div>
            <div className="space-y-3">
              <h4 className="text-xs uppercase tracking-wider text-silver-400">Order History</h4>
              {selectedCustomer.orders.length === 0 ? (
                <p className="text-sm text-silver-500">No orders yet.</p>
              ) : (
                selectedCustomer.orders.map((ord) => (
                  <div key={ord.id} className="p-3 rounded-xl bg-obsidian-950/70 border border-white/10 flex justify-between text-xs">
                    <div>
                      <span className="font-mono text-white font-semibold">{ord.order_number}</span>
                      <span className="ml-2 text-silver-400">{formatDateTime(ord.created_at)}</span>
                    </div>
                    <div className="font-mono text-white">{formatINR(ord.total_amount)} • {ord.status_display}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
