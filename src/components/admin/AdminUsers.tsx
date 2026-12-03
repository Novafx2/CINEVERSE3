import React, { useState, useEffect } from 'react';
import { 
  Users, Shield, ShieldCheck, Crown, Search, Check, 
  UserCheck, AlertCircle, RefreshCw 
} from 'lucide-react';
import { collection, getDocs, doc, setDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { AdminUser } from '../../types/movie';
import { useAuth } from '../../context/AuthContext';

export const AdminUsers: React.FC = () => {
  const { user: currentAdmin } = useAuth();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const fetchUsers = async () => {
    setIsLoading(true);
    try {
      const snapshot = await getDocs(collection(db, 'users'));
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

      // If database has only few or no users yet, include the current admin session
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
    } catch (err) {
      console.error('Error fetching users from Firestore:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleUpdateRole = async (targetUser: AdminUser, newRole: 'admin' | 'editor' | 'member') => {
    if (targetUser.email.toLowerCase() === 'novafx22007@gmail.com' && newRole !== 'admin') {
      alert('The primary platform owner cannot be demoted.');
      return;
    }

    try {
      // Update in users collection
      const userRef = doc(db, 'users', targetUser.id);
      await setDoc(userRef, { role: newRole, updatedAt: new Date().toISOString() }, { merge: true });

      // If granting admin, add to admins collection for security rules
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

      setUsers(users.map(u => u.id === targetUser.id ? { ...u, role: newRole } : u));
      showToast(`Updated ${targetUser.name}'s role to ${newRole.toUpperCase()}`);
    } catch (err: any) {
      alert(`Role change error: ${err.message || 'Permission denied'}`);
    }
  };

  const filteredUsers = users.filter(u => 
    u.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    u.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="flex flex-col gap-6">
      {/* Toast Notification */}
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
            <Users className="w-6 h-6 text-amber-400" />
            <span>Member & Admin Roles CMS</span>
          </h2>
          <p className="text-xs text-slate-400">
            View registered user profiles in Firestore and manage administrative role permissions
          </p>
        </div>

        <button
          onClick={fetchUsers}
          className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-white font-semibold text-xs flex items-center gap-2 border border-white/10 transition-colors self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh Users</span>
        </button>
      </div>

      {/* Search Input */}
      <div className="p-4 rounded-2xl bg-[#14060c] border border-red-500/20 flex items-center">
        <Search className="w-4 h-4 text-slate-400 mr-3 shrink-0" />
        <input
          type="text"
          placeholder="Search members by name or email..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full bg-transparent text-xs text-white placeholder-slate-400 focus:outline-none"
        />
      </div>

      {/* Users Table */}
      <div className="rounded-3xl bg-[#14060c] border border-red-500/20 overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-300 uppercase tracking-wider bg-white/5 border-b border-red-500/15 text-[10px]">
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
                        <div className="w-9 h-9 rounded-xl bg-[#dc143c]/25 flex items-center justify-center text-xs font-bold text-white shrink-0">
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
                        <div className="text-[10px] text-slate-400 font-mono">UID: {u.id.slice(0, 12)}...</div>
                      </div>
                    </td>
                    <td className="px-4 py-4 text-slate-200 font-mono">{u.email}</td>
                    <td className="px-4 py-4">
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border uppercase tracking-wider flex items-center gap-1 w-max ${u.role === 'admin' ? 'bg-[#dc143c]/20 text-pink-300 border-red-500/40' : u.role === 'editor' ? 'bg-[#ff2e88]/20 text-pink-200 border-pink-500/40' : 'bg-white/5 text-slate-300 border-white/10'}`}>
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
                          className="bg-[#16070d] border border-red-500/20 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#e11d48] cursor-pointer"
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

    </div>
  );
};
