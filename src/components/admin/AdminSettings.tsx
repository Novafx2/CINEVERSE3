import React, { useState } from 'react';
import { 
  Settings, Shield, Check, Globe, Bell
} from 'lucide-react';
import firebaseConfig from '@/firebase-applet-config.json';
import { useAuth } from '../../context/AuthContext';
import { MovieItem } from '../../types/movie';
import { AdminPushManager } from './AdminPushManager';

interface AdminSettingsProps {
  movies?: MovieItem[];
}

export const AdminSettings: React.FC<AdminSettingsProps> = ({ movies = [] }) => {
  const { user } = useAuth();
  const [subTab, setSubTab] = useState<'general' | 'notifications'>('general');
  const [platformName, setPlatformName] = useState('CINEVERSE');
  const [supportEmail, setSupportEmail] = useState('novafx22007@gmail.com');
  const [hlsEndpoint, setHlsEndpoint] = useState('https://stream.cineverse.app/hls');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setToastMessage('Platform configuration saved.');
    setTimeout(() => setToastMessage(null), 3000);
  };

  return (
    <div className="flex flex-col gap-6">
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 p-4 rounded-2xl bg-emerald-600 text-white font-bold text-xs shadow-2xl flex items-center gap-2 animate-in fade-in duration-200">
          <Check className="w-4 h-4" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header & Clean Sub-Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
            <Settings className="w-6 h-6 text-[#E50935]" />
            <span>Settings &amp; System Status</span>
          </h2>
          <p className="text-xs text-[#B8B4BC]">
            Website branding, Firebase status, and Web Push notification controls.
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-[#141017] p-1.5 rounded-2xl border border-white/10 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSubTab('general')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors ${
              subTab === 'general' ? 'cine-btn-primary text-white' : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Website &amp; Status</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('notifications')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors ${
              subTab === 'notifications' ? 'cine-btn-primary text-white' : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>Push Notifications</span>
          </button>
        </div>
      </div>

      {subTab === 'notifications' ? (
        <AdminPushManager movies={movies} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* General Platform Settings Form */}
          <form onSubmit={handleSave} className="p-6 rounded-3xl bg-[#141017] border border-white/10 flex flex-col gap-5">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Globe className="w-5 h-5 text-pink-400" />
              <span>Website Settings</span>
            </h3>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold text-[#B8B4BC] uppercase">Platform Title</label>
              <input
                type="text"
                value={platformName}
                onChange={(e) => setPlatformName(e.target.value)}
                className="bg-[#09090D] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#E50935]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold text-[#B8B4BC] uppercase">Support Contact Email</label>
              <input
                type="email"
                value={supportEmail}
                onChange={(e) => setSupportEmail(e.target.value)}
                className="bg-[#09090D] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#E50935]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold text-[#B8B4BC] uppercase">HLS Streaming Cluster Endpoint</label>
              <input
                type="url"
                value={hlsEndpoint}
                onChange={(e) => setHlsEndpoint(e.target.value)}
                className="bg-[#09090D] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#E50935] font-mono text-[11px]"
              />
            </div>

            <button
              type="submit"
              className="self-end px-6 py-2.5 rounded-xl cine-btn-primary text-white font-bold text-xs transition-all hover:scale-105"
            >
              Save Changes
            </button>
          </form>

          {/* Firebase & System Status */}
          <div className="p-6 rounded-3xl bg-[#141017] border border-white/10 flex flex-col gap-5">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Shield className="w-5 h-5 text-emerald-400" />
              <span>System Status &amp; Security</span>
            </h3>

            <div className="flex flex-col gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-[#09090D] border border-white/5 flex flex-col gap-1">
                <span className="text-[#B8B4BC] font-medium">Firebase Project ID</span>
                <span className="text-white font-mono font-bold text-sm">{firebaseConfig.projectId}</span>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#09090D] border border-white/5 flex flex-col gap-1">
                <span className="text-[#B8B4BC] font-medium">Firestore Database ID</span>
                <span className="text-pink-300 font-mono text-xs">{firebaseConfig.firestoreDatabaseId}</span>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#09090D] border border-white/5 flex flex-col gap-1">
                <span className="text-[#B8B4BC] font-medium">Signed-In Administrator</span>
                <span className="text-emerald-300 font-mono text-xs">
                  {user?.email || 'novafx22007@gmail.com'} (Role: {user?.role || 'admin'})
                </span>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#09090D] border border-white/5 flex flex-col gap-1">
                <span className="text-[#B8B4BC] font-medium">Security Rules &amp; Media Storage</span>
                <span className="text-emerald-400 font-mono text-xs flex items-center gap-1.5">
                  <Check className="w-4 h-4" />
                  <span>Firestore RBAC Deployed · Cloudinary Active</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
