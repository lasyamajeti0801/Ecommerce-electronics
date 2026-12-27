import { useEffect, useState } from 'react';
import { KeyRound, MapPin, Plus, Trash2, User } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { extractApiError } from '../utils/format';

export function ProfilePage() {
  const { user, updateProfile } = useAuth();
  const { showToast } = useToast();

  const [profileForm, setProfileForm] = useState({
    first_name: '',
    last_name: '',
    username: '',
    phone: '',
    newsletter_subscribed: false,
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const [pwForm, setPwForm] = useState({
    old_password: '',
    new_password: '',
    confirm_password: '',
  });
  const [savingPw, setSavingPw] = useState(false);

  const [addresses, setAddresses] = useState([]);
  const [addrForm, setAddrForm] = useState({
    full_name: '',
    phone: '',
    address_line1: '',
    address_line2: '',
    city: '',
    state: '',
    postal_code: '',
    country: 'India',
    is_default: true,
  });

  useEffect(() => {
    if (user) {
      setProfileForm({
        first_name: user.first_name || '',
        last_name: user.last_name || '',
        username: user.username || '',
        phone: user.profile?.phone || '',
        newsletter_subscribed: Boolean(user.profile?.newsletter_subscribed),
      });
    }
  }, [user]);

  useEffect(() => {
    api.get('/auth/addresses/').then((res) => setAddresses(res.data || [])).catch(() => {});
  }, []);

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateProfile(profileForm);
      showToast('Profile updated successfully.');
    } catch (err) {
      showToast(extractApiError(err, 'Profile update failed.'), 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    if (pwForm.new_password !== pwForm.confirm_password) {
      showToast('New passwords do not match.', 'error');
      return;
    }
    setSavingPw(true);
    try {
      await api.post('/auth/change-password/', pwForm);
      setPwForm({ old_password: '', new_password: '', confirm_password: '' });
      showToast('Password updated successfully.');
    } catch (err) {
      showToast(extractApiError(err, 'Password change failed.'), 'error');
    } finally {
      setSavingPw(false);
    }
  };

  const handleAddAddress = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/auth/addresses/', addrForm);
      setAddresses((prev) => [res.data, ...prev.map((a) => (addrForm.is_default ? { ...a, is_default: false } : a))]);
      setAddrForm({
        full_name: '',
        phone: '',
        address_line1: '',
        address_line2: '',
        city: '',
        state: '',
        postal_code: '',
        country: 'India',
        is_default: false,
      });
      showToast('Shipping address saved.');
    } catch (err) {
      showToast(extractApiError(err, 'Could not save address.'), 'error');
    }
  };

  const handleDeleteAddress = async (id) => {
    try {
      await api.delete(`/auth/addresses/${id}/`);
      setAddresses((prev) => prev.filter((a) => a.id !== id));
      showToast('Address removed.', 'info');
    } catch {
      showToast('Failed to remove address.', 'error');
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      <div>
        <h1 className="font-display text-3xl font-bold text-white">Account & Settings</h1>
        <p className="text-sm text-silver-400 mt-1">{user?.email}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Profile Form */}
        <form onSubmit={handleProfileSubmit} className="glass-card p-6 space-y-4">
          <h2 className="font-display text-xl font-semibold text-white flex items-center gap-2">
            <User className="w-5 h-5 text-purple-glow" /> Profile Information
          </h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-silver-400 mb-1">First Name</label>
              <input
                value={profileForm.first_name}
                onChange={(e) => setProfileForm({ ...profileForm, first_name: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs text-silver-400 mb-1">Last Name</label>
              <input
                value={profileForm.last_name}
                onChange={(e) => setProfileForm({ ...profileForm, last_name: e.target.value })}
                className="input-field"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-silver-400 mb-1">Username</label>
            <input
              value={profileForm.username}
              onChange={(e) => setProfileForm({ ...profileForm, username: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs text-silver-400 mb-1">Phone</label>
            <input
              value={profileForm.phone}
              onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
              className="input-field"
            />
          </div>
          <label className="flex items-center gap-2.5 text-sm text-silver-300 cursor-pointer">
            <input
              type="checkbox"
              checked={profileForm.newsletter_subscribed}
              onChange={(e) => setProfileForm({ ...profileForm, newsletter_subscribed: e.target.checked })}
              className="rounded border-white/20 bg-obsidian-800 text-purple-electric"
            />
            Receive product drops and hardware news
          </label>
          <button type="submit" disabled={savingProfile} className="btn-primary">
            {savingProfile ? 'Saving...' : 'Save Profile'}
          </button>
        </form>

        {/* Change Password */}
        <form onSubmit={handlePasswordSubmit} className="glass-card p-6 space-y-4">
          <h2 className="font-display text-xl font-semibold text-white flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-purple-glow" /> Security & Password
          </h2>
          <div>
            <label className="block text-xs text-silver-400 mb-1">Current Password</label>
            <input
              type="password"
              required
              value={pwForm.old_password}
              onChange={(e) => setPwForm({ ...pwForm, old_password: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs text-silver-400 mb-1">New Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={pwForm.new_password}
              onChange={(e) => setPwForm({ ...pwForm, new_password: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs text-silver-400 mb-1">Confirm New Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={pwForm.confirm_password}
              onChange={(e) => setPwForm({ ...pwForm, confirm_password: e.target.value })}
              className="input-field"
            />
          </div>
          <button type="submit" disabled={savingPw} className="btn-secondary">
            {savingPw ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </div>

      {/* Saved Addresses */}
      <div className="glass-card p-6 space-y-6">
        <h2 className="font-display text-xl font-semibold text-white flex items-center gap-2">
          <MapPin className="w-5 h-5 text-purple-glow" /> Saved Shipping Addresses
        </h2>

        {addresses.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {addresses.map((addr) => (
              <div key={addr.id} className="glass-panel p-4 flex justify-between items-start gap-3">
                <div className="space-y-1 text-sm">
                  <div className="font-semibold text-white flex items-center gap-2">
                    {addr.full_name}
                    {addr.is_default && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-electric/20 text-purple-glow border border-purple-electric/35">
                        Default
                      </span>
                    )}
                  </div>
                  <p className="text-silver-300">{addr.address_line1}{addr.address_line2 ? `, ${addr.address_line2}` : ''}</p>
                  <p className="text-silver-400 text-xs">{addr.city}, {addr.state} - {addr.postal_code}</p>
                  <p className="text-silver-400 text-xs">Phone: {addr.phone}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteAddress(addr.id)}
                  className="text-silver-500 hover:text-rose-400 p-1"
                  aria-label="Delete address"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleAddAddress} className="pt-4 border-t border-white/10 space-y-4">
          <h3 className="text-sm font-semibold text-silver-200 flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-purple-glow" /> Add New Address
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input required placeholder="Full Name" value={addrForm.full_name} onChange={(e) => setAddrForm({ ...addrForm, full_name: e.target.value })} className="input-field" />
            <input required placeholder="Phone Number" value={addrForm.phone} onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })} className="input-field" />
            <input required placeholder="Address Line 1" value={addrForm.address_line1} onChange={(e) => setAddrForm({ ...addrForm, address_line1: e.target.value })} className="input-field sm:col-span-2" />
            <input placeholder="Address Line 2 (Optional)" value={addrForm.address_line2} onChange={(e) => setAddrForm({ ...addrForm, address_line2: e.target.value })} className="input-field sm:col-span-2" />
            <input required placeholder="City" value={addrForm.city} onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })} className="input-field" />
            <input required placeholder="State" value={addrForm.state} onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })} className="input-field" />
            <input required placeholder="Postal Code" value={addrForm.postal_code} onChange={(e) => setAddrForm({ ...addrForm, postal_code: e.target.value })} className="input-field" />
            <input required placeholder="Country" value={addrForm.country} onChange={(e) => setAddrForm({ ...addrForm, country: e.target.value })} className="input-field" />
          </div>
          <button type="submit" className="btn-secondary">
            Save Address
          </button>
        </form>
      </div>
    </div>
  );
}
