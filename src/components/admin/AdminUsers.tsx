import React, { useState, useEffect } from 'react';
import { 
  Users, Shield, Crown, Search, Check, 
  RefreshCw, Activity
} from 'lucide-react';
import { collection, getDocs, doc, setDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { AdminUser } from '../../types/movie';
import { useAuth } from '../../context/AuthContext';
import { AdminActivityEntry, listAdminActivity, logAdminActivity } from '../../services/aiAssistantClient';

export const AdminUsers: React.FC = () => {
  const { user: currentAdmin } = useAuth();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [activities, setActivities] = useState<AdminActivityEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const fetchUsersAndActivity = async () => {
    setIsLoading(true);
    try {
      const [snapshot, activityRows] = await Promise.all([
        getDocs(collection(db, 'users')),
        listAdminActivity(25).catch(() => [] as AdminActivityEntry[])
      ]);
      const list: AdminUser[] = [];
      snapshot.forEach(docSnap => {
        const data = docSnap.data();
        list.push({
          id: docSnap.id,
          name: data.name || 'Anonymous User',
          email: data.email || 'No email',
          avatar: data.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150',
          role: data.role || (data.email === 'novafx22007@gmail.com' ? 'admin' : 'member'),
          createdAt: data.createdAt || data.updatedAt || 'Recently',
          updatedAt: data.updatedAt
        });
      });

      if (list.length === 0 && currentAdmin) {
        list.push({
          id: currentAdmin.id,
          name: currentAdmin.name,
          email: currentAdmin.email,
          avatar: currentAdmin.avatar,
          role: 'admin',
          createdAt: 'Active Session'
        });
      }

      setUsers(list);
      setActivities(activityRows);
    } catch (err) {
      console.error('Error fetching users from Firestore:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void fetchUsersAndActivity();
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleUpdateRole = async (targetUser: AdminUser, newRole: 'admin' | 'editor' | 'member') => {
    if (targetUser.email.toLowerCase() === 'novafx22007@gmail.com' && newRole !== 'admin') {
      return;
    }

    try {
      const userRef = doc(db, 'users', targetUser.id);
      await setDoc(userRef, { role: newRole, updatedAt: new Date().toISOString() }, { merge: true });

      const adminRef = doc(db, 'admins', targetUser.id);
      if (newRole === 'admin') {
        await setDoc(adminRef, {
          uid: targetUser.id,
          email: targetUser.email,
          role: 'admin',
          grantedAt: new Date().toISOString()
        });
      } else {
        await deleteDoc(adminRef).catch(() => {});
      }

      void logAdminActivity({
        action: 'update_user_role',
        category: 'users',
        targetId: targetUser.id,
        summary: `Changed ${targetUser.email} role to ${newRole.toUpperCase()}`
      });

      setUsers(users.map(u => u.id === targetUser.id ? { ...u, role: newRole } : u));
      showToast(`Updated ${targetUser.name}'s role to ${newRole.toUpperCase()}`);
    } catch (err: any) {
      setToastMessage(`Role change error: ${err.message || 'Permission denied'}`);
    }
  };

  const filteredUsers = users.filter(u => 
    u.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    u.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="flex flex-col gap-6">
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 p-4 rounded-2xl bg-emerald-600 text-white font-bold text-xs shadow-2xl flex items-center gap-2 animate-in fade-in duration-200">
          <Check className="w-4 h-4" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
            <Users className="w-6 h-6 text-[#E50935]" />
            <span>Users &amp; Activity</span>
          </h2>
          <p className="text-xs text-[#B8B4BC]">
            Manage member access roles and inspect recent administrator activity across CINEVERSE.
          </p>
        </div>

        <button
          onClick={() => void fetchUsersAndActivity()}
          className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-white font-semibold text-xs flex items-center gap-2 border border-white/10 transition-colors self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Search Input */}
      <div className="p-4 rounded-2xl bg-[#141017] border border-white/10 flex items-center">
        <Search className="w-4 h-4 text-[#B8B4BC] mr-3 shrink-0" />
        <input
          type="text"
          placeholder="Search members by name or email..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full bg-transparent text-xs text-white placeholder-[#B8B4BC]/60 focus:outline-none"
        />
      </div>

      {/* Users Table */}
      <div className="rounded-3xl bg-[#141017] border border-white/10 overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-[#B8B4BC] uppercase tracking-wider bg-white/5 border-b border-white/10 text-[10px]">
              <tr>
                <th className="px-6 py-4">User</th>
                <th className="px-4 py-4">Email</th>
                <th className="px-4 py-4">Current Role</th>
                <th className="px-4 py-4">Registered</th>
                <th className="px-6 py-4 text-right">Change Permission</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredUsers.map(u => {
                const isPrimaryOwner = u.email.toLowerCase() === 'novafx22007@gmail.com';
                return (
                  <tr key={u.id} className="hover:bg-white/5 transition-colors">
                    <td className="px-6 py-4 flex items-center gap-3">
                      {u.avatar ? (
                        <img
                          src={u.avatar}
                          alt={u.name}
                          className="w-9 h-9 rounded-xl object-cover shrink-0"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-xl bg-[#E50935]/25 flex items-center justify-center text-xs font-bold text-white shrink-0">
                          {u.name?.[0] || 'U'}
                        </div>
                      )}
                      <div>
                        <div className="font-bold text-white flex items-center gap-1.5">
                          <span>{u.name}</span>
                          {isPrimaryOwner && (
                            <span title="Primary Platform Owner">
                              <Crown className="w-3.5 h-3.5 text-amber-400" />
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-[#B8B4BC] font-mono">UID: {u.id.slice(0, 12)}...</div>
                      </div>
                    </td>
                    <td className="px-4 py-4 text-slate-200 font-mono">{u.email}</td>
                    <td className="px-4 py-4">
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border uppercase tracking-wider flex items-center gap-1 w-max ${u.role === 'admin' ? 'bg-[#E50935]/20 text-pink-300 border-[#E50935]/40' : u.role === 'editor' ? 'bg-pink-500/20 text-pink-200 border-pink-500/40' : 'bg-white/5 text-slate-300 border-white/10'}`}>
                        <Shield className="w-3 h-3" />
                        <span>{u.role || 'Member'}</span>
                      </span>
                    </td>
                    <td className="px-4 py-4 text-slate-300 text-[11px]">
                      {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : 'Active'}
                    </td>
                    <td className="px-6 py-4 text-right">
                      {isPrimaryOwner ? (
                        <span className="text-[10px] text-amber-400 font-semibold px-2 py-1 bg-amber-500/10 rounded-lg">
                          Primary Owner
                        </span>
                      ) : (
                        <select
                          value={u.role || 'member'}
                          onChange={(e) => handleUpdateRole(u, e.target.value as any)}
                          className="bg-[#09090D] border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#E50935] cursor-pointer"
                        >
                          <option value="member">Member</option>
                          <option value="editor">Editor</option>
                          <option value="admin">Admin</option>
                        </select>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Admin Activity Timeline */}
      <div className="p-6 rounded-3xl bg-[#141017] border border-white/10 flex flex-col gap-4">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <Activity className="w-4 h-4 text-emerald-400" />
          <span>Recent Admin Activity ({activities.length})</span>
        </h3>
        {activities.length === 0 ? (
          <p className="text-xs text-[#B8B4BC]">
            No activity recorded yet. Content updates, role changes, and AI assistant actions will appear here.
          </p>
        ) : (
          <div className="divide-y divide-white/5">
            {activities.map((act) => (
              <div key={act.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[10px] font-mono uppercase text-pink-300 shrink-0">
                    {act.category}
                  </span>
                  <span className="text-white font-medium truncate">{act.summary}</span>
                </div>
                <div className="text-[11px] text-[#B8B4BC] shrink-0">
                  {act.actorEmail ? `${act.actorEmail} · ` : ''}
                  {new Date(act.createdAt).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
