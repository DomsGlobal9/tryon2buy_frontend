import React, { useState, useEffect } from 'react';
import { API_URL } from '../../config';
import { useNavigate, useLocation } from 'react-router-dom';
import { Sparkles, ArrowRight, Store, Lock, Mail, User, Eye, EyeOff, ChevronLeft } from 'lucide-react';
import { getVendorToken, safeReturnPath, loginFailureMessage, LOGIN_UNAVAILABLE } from '../../utils/auth';
import { userFacingError } from '../../utils/generationRecovery';

export default function ClientAuth() {
  const navigate = useNavigate();
  const location = useLocation();
  const [isLogin, setIsLogin] = useState(location.state?.isLogin ?? true);
  const [showPassword, setShowPassword] = useState(false);
  
  // Form fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    // Redirect to appropriate workspace if already logged in -- a login that has expired
    // does not count, or this page would send it straight back to the guard that refused it.
    const token = getVendorToken();
    const portalType = localStorage.getItem('portal_type');
    
    if (token) {
      if (portalType === 'merchant') {
        navigate('/workspace');
      } else {
        navigate('/vendor/upload');
      }
    }



  }, [navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    // Our own messages, like the merchant sign-in (the browser's bubble said "Please fill out this field").
    if (!email.trim()) { setError('Please enter your business email address.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) { setError('Please enter a valid business email address.'); return; }
    if (!password.trim()) { setError('Please enter your password to sign in.'); return; }
    setLoading(true);

    const endpoint = '/api/auth/vendor/login';
    const payload = { email, password, expectedRole: 'b2b_client' };

    try {
      const res = await fetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw userFacingError(loginFailureMessage(res.status, data));
      }

      // Save token & info
      localStorage.setItem('vendor_token', data.token);
      localStorage.setItem('vendor_data', JSON.stringify(data.vendor));
      localStorage.setItem('portal_type', 'b2b');

      // Back to where the expired login was asked for, otherwise the digitise screen.
      navigate(safeReturnPath(location.state?.returnTo) || '/vendor/upload');
    } catch (err) {
      console.error('[ClientAuth] login failed', err);
      setError(err.isUserFacing ? err.message : LOGIN_UNAVAILABLE);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-[#1A1410] min-h-[100dvh] font-sans text-white flex flex-col items-center justify-center p-6 relative select-none">
      
      {/* Background patterns for premium B2B look */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-accent/10 rounded-full filter blur-[100px]" />
      <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-accent/10 rounded-full filter blur-[100px]" />

      <button 
        onClick={() => navigate('/')}
        className="tap-target absolute top-6 left-6 md:top-10 md:left-10 inline-flex items-center gap-1.5 text-xs uppercase font-bold tracking-widest text-[#f6ad55] hover:text-white transition-colors z-20"
      >
        <ChevronLeft className="w-4 h-4" />
        <span>Back to Home</span>
      </button>

      <div className="w-full max-w-[450px] bg-white/5 backdrop-blur-xl border border-white/10 p-8 rounded-3xl relative overflow-hidden shadow-2xl animate-in fade-in slide-in-from-bottom-8 duration-700">

        {/* Brand Header */}
        <div className="text-center mb-8 flex flex-col items-center">
          <button onClick={() => navigate('/')} className="hover:opacity-80 transition-opacity focus:outline-none">
            <img src="/TRYON2BUY%20LOGO%20(black%20).png" alt="TryOn2Buy Logo" className="h-10 md:h-12 object-contain invert brightness-0 pb-1" />
          </button>
          <span className="text-[11px] uppercase tracking-[3px] text-[#a69c92] font-bold block mt-4">
            B2B Client Portal
          </span>
        </div>

        {/* Single Header (No Tabs) */}
        <div className="flex items-center gap-4 mb-8 mt-2">
          <div className="h-px bg-white/10 flex-1"></div>
          <span className="text-xs uppercase font-bold tracking-widest text-white">
            Client Login
          </span>
          <div className="h-px bg-white/10 flex-1"></div>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="bg-red-500/10 text-red-400 text-xs uppercase tracking-wider p-4 mb-6 border border-red-500/20 text-center rounded-xl font-bold">
            {error}
          </div>
        )}

        {/* Auth Form */}
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">

          {/* Email */}
          <div className="flex flex-col gap-2">
            <label className="text-[11px] font-bold uppercase tracking-widest text-gray-400">Business Email</label>
            <div className="relative">
              <Mail className="absolute left-4 top-3.5 w-4 h-4 text-gray-400" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@yourbrand.com"
                className="w-full pl-12 pr-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white text-sm focus:outline-none focus:border-accent transition-all placeholder-gray-600"
              />
            </div>
          </div>

          {/* Password */}
          <div className="flex flex-col gap-2">
            <label className="text-[11px] font-bold uppercase tracking-widest text-gray-400">Password</label>
            <div className="relative">
              <Lock className="absolute left-4 top-3.5 w-4 h-4 text-gray-400" />
              <input
                type={showPassword ? "text" : "password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-12 pr-12 py-3 bg-white/5 border border-white/10 rounded-xl text-white text-sm focus:outline-none focus:border-accent transition-all placeholder-gray-600"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="tap-target absolute right-4 top-3.5 text-gray-400 hover:text-white transition-colors focus:outline-none"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-accent hover:bg-accent-dark text-white text-[11px] font-bold uppercase tracking-widest py-4 mt-2 transition-all flex items-center justify-center gap-3 relative shadow-lg hover:shadow-xl hover:-translate-y-0.5 disabled:opacity-75 disabled:cursor-not-allowed"
          >
            {loading ? (
              <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <span>Access Portal</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          {/* Link back to Merchant Portal */}
          <div className="mt-4 text-center border-t border-white/10 pt-6 flex flex-col gap-2">
            <span className="text-[11px] uppercase tracking-widest font-bold text-[#a69c92]">Are you a Merchant?</span>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="relative tap-target text-[11px] font-bold uppercase tracking-widest text-[#f6ad55] hover:text-white transition-colors flex items-center justify-center gap-1.5"
            >
              Go to Studio Portal <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
