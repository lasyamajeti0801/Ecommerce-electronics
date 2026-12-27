import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Package } from 'lucide-react';
import api from '../api/client';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { STATUS_BADGE_MAP, formatDateTime, formatINR } from '../utils/format';

export function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/orders/')
      .then((res) => setOrders(res.data.results || res.data || []))
      .catch(() => setOrders([]))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner label="Loading your order history..." />;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-white">Order History</h1>
        <p className="text-sm text-silver-400 mt-1">Track shipments, download invoices, and manage eligible orders</p>
      </div>

      {orders.length === 0 ? (
        <div className="glass-card p-12 text-center space-y-4">
          <Package className="w-12 h-12 text-purple-glow mx-auto" />
          <h2 className="font-display text-xl text-white">No orders placed yet</h2>
          <Link to="/shop" className="btn-primary inline-flex">
            Start Shopping
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <Link
              key={order.id}
              to={`/orders/${order.order_number}`}
              className="block glass-card p-5 hover:border-purple-electric/50 transition-colors"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono font-semibold text-white">{order.order_number}</span>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs border ${STATUS_BADGE_MAP[order.status] || ''}`}>
                      {order.status_display}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs border ${STATUS_BADGE_MAP[order.payment_status] || ''}`}>
                      Payment: {order.payment_status_display}
                    </span>
                  </div>
                  <p className="text-xs text-silver-400">
                    Placed on {formatDateTime(order.created_at)} • {order.items?.length || 0} item(s)
                  </p>
                </div>

                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <div className="font-display font-bold text-lg text-white">{formatINR(order.total_amount)}</div>
                    {order.tracking_number && (
                      <div className="text-xs text-purple-glow font-mono">{order.tracking_number}</div>
                    )}
                  </div>
                  <ArrowRight className="w-4 h-4 text-silver-400" />
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
