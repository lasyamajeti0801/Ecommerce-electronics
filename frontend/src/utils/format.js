export const formatINR = (amount) => {
  const num = Number(amount || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
};

export const formatINRPrecise = (amount) => {
  const num = Number(amount || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
};

export const formatDate = (iso) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

export const formatDateTime = (iso) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const STATUS_BADGE_MAP = {
  PENDING_PAYMENT: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  CONFIRMED: 'bg-purple-electric/20 text-purple-glow border-purple-electric/40',
  PROCESSING: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  SHIPPED: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  OUT_FOR_DELIVERY: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  DELIVERED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  CANCELLED: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  FAILED: 'bg-red-500/15 text-red-300 border-red-500/30',
  PENDING: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  PAID: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  REFUNDED: 'bg-slate-500/20 text-slate-300 border-slate-500/30',
};

export const extractApiError = (err, fallback = 'Something went wrong. Please try again.') => {
  const data = err?.response?.data;
  if (!data) return err?.message || fallback;
  if (typeof data.detail === 'string') return data.detail;
  if (Array.isArray(data)) return data[0];
  if (typeof data === 'object') {
    const firstKey = Object.keys(data)[0];
    const val = data[firstKey];
    if (Array.isArray(val)) return `${firstKey}: ${val[0]}`;
    if (typeof val === 'string') return val;
  }
  return fallback;
};
