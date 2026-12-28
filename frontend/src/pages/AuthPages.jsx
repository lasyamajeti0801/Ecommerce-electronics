import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Lock, Mail, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { extractApiError } from '../utils/format';

export function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      showToast(`Welcome back, ${user.first_name || user.username}!`);
      navigate(user.is_store_owner && from === '/' ? '/admin' : from, { replace: true });
    } catch (err) {
      setError(extractApiError(err, 'Invalid email or password.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="glass-card p-8 space-y-6">
        <div className="text-center space-y-2">
          <h1 className="font-display text-3xl font-bold text-white">Welcome Back</h1>
          <p className="text-sm text-silver-400">Sign in to your ElectroNova account</p>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-sm text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-silver-300 mb-1.5">Email Address</label>
            <div className="relative">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="input-field pl-10"
              />
              <Mail className="w-4 h-4 text-silver-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-silver-300 mb-1.5">Password</label>
            <div className="relative">
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="input-field pl-10"
              />
              <Lock className="w-4 h-4 text-silver-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
            {submitting ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

        <p className="text-center text-sm text-silver-400">
          New to ElectroNova?{' '}
          <Link to="/register" className="text-purple-glow hover:underline font-medium">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const initialRef = new URLSearchParams(location.search).get('ref') || '';

  const [form, setForm] = useState({
    first_name: '',
    last_name: '',
    username: '',
    email: '',
    phone: '',
    referral_code: initialRef,
    password: '',
    confirm_password: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirm_password) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await register(form);
      showToast('Account created! Welcome to ElectroNova.');
      navigate('/');
    } catch (err) {
      setError(extractApiError(err, 'Registration failed. Please verify your details.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-14">
      <div className="glass-card p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-11 h-11 rounded-xl bg-purple-electric/15 border border-purple-electric/35 flex items-center justify-center mx-auto text-purple-glow">
            <UserCheck className="w-5 h-5" />
          </div>
          <h1 className="font-display text-3xl font-bold text-white">Create Account</h1>
          <p className="text-sm text-silver-400">Join ElectroNova for fast checkout and order tracking</p>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-sm text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-silver-300 mb-1">First Name</label>
              <input name="first_name" required value={form.first_name} onChange={handleChange} className="input-field" />
            </div>
            <div>
              <label className="block text-xs font-medium text-silver-300 mb-1">Last Name</label>
              <input name="last_name" required value={form.last_name} onChange={handleChange} className="input-field" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-silver-300 mb-1">Username</label>
              <input name="username" required value={form.username} onChange={handleChange} className="input-field" />
            </div>
            <div>
              <label className="block text-xs font-medium text-silver-300 mb-1">Phone Number</label>
              <input name="phone" value={form.phone} onChange={handleChange} placeholder="+91 98765 43210" className="input-field" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-silver-300 mb-1">Email Address</label>
            <input name="email" type="email" required value={form.email} onChange={handleChange} className="input-field" />
          </div>

          <div>
            <label className="block text-xs font-medium text-silver-300 mb-1">Referral Code (Optional — earn +150 bonus pts)</label>
            <input name="referral_code" value={form.referral_code} onChange={handleChange} placeholder="NOVA-XXXXXX" className="input-field font-mono uppercase" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-silver-300 mb-1">Password (min 8 chars)</label>
              <input name="password" type="password" minLength={8} required value={form.password} onChange={handleChange} className="input-field" />
            </div>
            <div>
              <label className="block text-xs font-medium text-silver-300 mb-1">Confirm Password</label>
              <input name="confirm_password" type="password" minLength={8} required value={form.confirm_password} onChange={handleChange} className="input-field" />
            </div>
          </div>

          <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
            {submitting ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>

        <p className="text-center text-sm text-silver-400">
          Already have an account?{' '}
          <Link to="/login" className="text-purple-glow hover:underline font-medium">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
