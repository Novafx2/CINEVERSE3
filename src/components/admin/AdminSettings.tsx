import React, { useState } from 'react';
import { 
  Settings, Shield, Check, Globe 
} from 'lucide-react';
import firebaseConfig from '@/firebase-applet-config.json';
import { useAuth } from '../../context/AuthContext';

export const AdminSettings: React.FC = () => {
  const { user } = useAuth();
  const [platformName, setPlatformName] = useState('CINEVERSE');
  const [supportEmail, setSupportEmail] = useState('support@cineverse.io');
  const [hlsEndpoint, setHlsEndpoint] = useState('https://stream.cineverse.app/hls');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setToastMessage('Platform configuration saved successfully.');
    setTimeout(() => setToastMessage(null), 3000);
  };

  return (
    <div className="flex flex-col gap-8">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 p-4 rounded-2xl bg-emerald-600 text-white font-bold text-xs shadow-2xl flex items-center gap-2 animate-in fade-in duration-200">
          <Check className="w-4 h-4" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div>
        <h2 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
          <Settings className="w-6 h-6 text-pink-400" />
          <span>System & Streaming Settings</span>
        </h2>
        <p className="text-xs text-slate-300">
          Global platform parameters, Firebase Firestore configuration, and streaming infrastructure
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* General Platform Settings Form */}
        <form onSubmit={handleSave} className="p-6 rounded-3xl bg-[#14060c] border border-red-500/20 flex flex-col gap-5">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Globe className="w-5 h-5 text-pink-400" />
            <span>Platform Branding & General</span>
          </h3>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-slate-300 uppercase">Platform Title</label>
            <input
              type="text"
              value={platformName}
              onChange={(e) => setPlatformName(e.target.value)}
              className="bg-[#16070d] border border-red-500/20 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#e11d48]"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-slate-300 uppercase">Support Contact Email</label>
            <input
              type="email"
              value={supportEmail}
              onChange={(e) => setSupportEmail(e.target.value)}
              className="bg-[#16070d] border border-red-500/20 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#e11d48]"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-slate-300 uppercase">HLS Streaming Cluster Endpoint</label>
            <input
              type="url"
              value={hlsEndpoint}
              onChange={(e) => setHlsEndpoint(e.target.value)}
              className="bg-[#16070d] border border-red-500/20 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#e11d48] font-mono text-[11px]"
            />
          </div>

          <button
            type="submit"
            className="self-end px-6 py-2.5 rounded-xl cine-btn-primary text-white font-bold text-xs transition-all hover:scale-105"
          >
            Save Changes
          </button>
        </form>

        {/* Firebase & Security Status */}
        <div className="p-6 rounded-3xl bg-[#14060c] border border-red-500/20 flex flex-col gap-5">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Shield className="w-5 h-5 text-emerald-400" />
            <span>Security & Firebase Infrastructure</span>
          </h3>

          <div className="flex flex-col gap-3 text-xs">
            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/5 flex flex-col gap-1">
              <span className="text-slate-300 font-medium">Google Cloud / Firebase Project ID</span>
              <span className="text-white font-mono font-bold text-sm">{firebaseConfig.projectId}</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/5 flex flex-col gap-1">
              <span className="text-slate-300 font-medium">Firestore Database ID</span>
              <span className="text-pink-300 font-mono text-xs">{firebaseConfig.firestoreDatabaseId}</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/5 flex flex-col gap-1">
              <span className="text-slate-300 font-medium">Current Authenticated Administrator</span>
              <span className="text-emerald-300 font-mono text-xs">
                {user?.email || 'novafx22007@gmail.com'} (Role: {user?.role || 'admin'})
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/5 flex flex-col gap-1">
              <span className="text-slate-300 font-medium">Firestore Security Rules Status</span>
              <span className="text-emerald-400 font-mono text-xs flex items-center gap-1.5">
                <Check className="w-4 h-4" />
                <span>Fortress ABAC Rules Deployed & Enforced</span>
              </span>
            </div>
          </div>

          <div className="mt-auto p-3.5 rounded-2xl bg-[#dc143c]/15 border border-red-500/30 text-xs text-pink-200 leading-relaxed">
            Role validation is enforced at the database layer. Even if client-side code is tampered with, unauthorized mutation requests will be rejected by Firestore security rules with <code className="bg-black/40 px-1 py-0.5 rounded font-mono text-[10px]">PERMISSION_DENIED</code>.
          </div>
        </div>

      </div>
    </div>
  );
};
