import React, { useState, useEffect, useMemo } from 'react';
import {
  Users,
  Shield,
  Crown,
  Search,
  Check,
  RefreshCw,
  Activity,
  Download,
  UserCheck,
  ShieldCheck,
  Clock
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
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'editor' | 'member'>('all');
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

  const filteredUsers = useMemo(() => {
    return users.filter(u => {
      const matchesRole = roleFilter === 'all' || (u.role || 'member') === roleFilter;
      const q = searchTerm.toLowerCase().trim();
      const matchesQuery =
        !q ||
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q);
      return matchesRole && matchesQuery;
    });
  }, [users, searchTerm, roleFilter]);

  const adminCount = useMemo(() => users.filter(u => u.role === 'admin').length, [users]);
  const memberCount = useMemo(() => users.filter(u => u.role !== 'admin').length, [users]);

  const handleExportCsv = () => {
    const header = ['ID', 'Name', 'Email', 'Role', 'Created At'];
    const rows = filteredUsers.map(u => [
      u.id,
      `"${(u.name || '').replace(/"/g, '""')}"`,
      `"${(u.email || '').replace(/"/g, '""')}"`,
      u.role || 'member',
      u.createdAt || ''
    ]);
    const csv = [header.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cineverse-users-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filteredUsers.length} user record(s) to CSV.`);
  };

  return (
    <div className="flex flex-col gap-6">
      {toastMessage && (
        <div className="cv-admin-keep-white fixed top-20 right-6 z-50 p-4 rounded-2xl bg-emerald-600 text-white font-bold text-xs shadow-2xl flex items-center gap-2 animate-in fade-in duration-200">
          <Check className="w-4 h-4" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header (Panel 5) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold cv-admin-text-main tracking-tight flex items-center gap-2.5 font-space-grotesk">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-[#8B5CF6]">
              <Users className="w-5 h-5" />
            </div>
            <span>Users &amp; Activity</span>
          </h2>
          <p className="text-xs cv-admin-text-muted mt-1 font-inter">
            Manage user roles and inspect recent administrator activity.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto flex-wrap">
          <button
            type="button"
            onClick={() => void fetchUsersAndActivity()}
            className="px-4 py-2.5 rounded-xl cv-admin-btn-secondary font-semibold text-xs flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-4 py-2.5 rounded-xl cv-admin-btn-primary font-bold text-xs flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Cards (Panel 5) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl cv-admin-card flex flex-col gap-2">
          <div className="flex items-center justify-between cv-admin-text-muted">
            <span className="text-xs font-bold">Total Users</span>
            <div className="w-8 h-8 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-[#8B5CF6]">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black cv-admin-text-main font-space-grotesk tabular-nums">
            {users.length}
          </div>
          <div className="text-[11px] text-[#8B5CF6] font-semibold">Firestore accounts</div>
        </div>

        <div className="p-5 rounded-2xl cv-admin-card flex flex-col gap-2">
          <div className="flex items-center justify-between cv-admin-text-muted">
            <span className="text-xs font-bold">Active Members</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-500">
              <UserCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black cv-admin-text-main font-space-grotesk tabular-nums">
            {memberCount}
          </div>
          <div className="text-[11px] text-emerald-500 font-semibold">Members &amp; editors</div>
        </div>

        <div className="p-5 rounded-2xl cv-admin-card flex flex-col gap-2">
          <div className="flex items-center justify-between cv-admin-text-muted">
            <span className="text-xs font-bold">Admins</span>
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-500">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black cv-admin-text-main font-space-grotesk tabular-nums">
            {adminCount}
          </div>
          <div className="text-[11px] text-amber-500 font-semibold">Privileged access</div>
        </div>

        <div className="p-5 rounded-2xl cv-admin-card flex flex-col gap-2">
          <div className="flex items-center justify-between cv-admin-text-muted">
            <span className="text-xs font-bold">Activity Events</span>
            <div className="w-8 h-8 rounded-xl bg-cyan-500/20 border border-cyan-500/30 flex items-center justify-center text-cyan-500">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black cv-admin-text-main font-space-grotesk tabular-nums">
            {activities.length}
          </div>
          <div className="text-[11px] text-cyan-500 font-semibold">Recorded audit actions</div>
        </div>
      </div>

      {/* Search & Role Filter Bar */}
      <div className="p-3 rounded-2xl cv-admin-card flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1 flex items-center">
          <Search className="w-4 h-4 cv-admin-text-muted ml-2 mr-2 shrink-0" />
          <input
            type="text"
            placeholder="Search members by name or email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-transparent text-xs cv-admin-text-main placeholder-slate-400 focus:outline-none py-1.5"
          />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as any)}
          aria-label="Filter users by role"
          className="cv-admin-input rounded-xl px-3 py-2 text-xs cursor-pointer sm:w-44"
        >
          <option value="all">All Roles</option>
          <option value="admin">Admins</option>
          <option value="editor">Editors</option>
          <option value="member">Members</option>
        </select>
      </div>

      {/* Users Table */}
      <div className="rounded-3xl cv-admin-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="cv-admin-text-muted uppercase tracking-wider cv-admin-surface border-b border-white/10 text-[10px]">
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
                  <tr key={u.id} className="hover:bg-indigo-500/5 transition-colors">
                    <td className="px-6 py-4 flex items-center gap-3">
                      {u.avatar ? (
                        <img
                          src={u.avatar}
                          alt={u.name}
                          className="w-9 h-9 rounded-xl object-cover shrink-0 border border-white/10"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="cv-admin-keep-white w-9 h-9 rounded-xl bg-gradient-to-tr from-[#6366F1] to-[#8B5CF6] flex items-center justify-center text-xs font-bold text-white shrink-0">
                          {u.name?.[0] || 'U'}
                        </div>
                      )}
                      <div>
                        <div className="font-bold cv-admin-text-main flex items-center gap-1.5 flex-wrap">
                          <span>{u.name}</span>
                          {isPrimaryOwner && (
                            <span title="Primary Platform Owner">
                              <Crown className="w-3.5 h-3.5 text-amber-500" />
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] cv-admin-text-muted font-mono">UID: {u.id.slice(0, 12)}...</div>
                      </div>
                    </td>
                    <td className="px-4 py-4 cv-admin-text-main font-mono">{u.email}</td>
                    <td className="px-4 py-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold border uppercase tracking-wider flex items-center gap-1 w-max ${
                          u.role === 'admin'
                            ? 'bg-violet-500/15 text-[#8B5CF6] border-violet-500/35'
                            : u.role === 'editor'
                              ? 'bg-cyan-500/15 text-cyan-500 border-cyan-500/35'
                              : 'cv-admin-surface cv-admin-text-muted'
                        }`}
                      >
                        <Shield className="w-3 h-3" />
                        <span>{u.role || 'Member'}</span>
                      </span>
                    </td>
                    <td className="px-4 py-4 cv-admin-text-muted text-[11px] tabular-nums">
                      {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : 'Active'}
                    </td>
                    <td className="px-6 py-4 text-right">
                      {isPrimaryOwner ? (
                        <span className="text-[10px] text-amber-500 font-semibold px-2.5 py-1 bg-amber-500/15 border border-amber-500/30 rounded-lg">
                          Primary Owner
                        </span>
                      ) : (
                        <select
                          value={u.role || 'member'}
                          onChange={(e) => handleUpdateRole(u, e.target.value as any)}
                          className="cv-admin-input rounded-xl px-2.5 py-1.5 text-xs cursor-pointer"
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
      <div className="p-6 rounded-3xl cv-admin-card flex flex-col gap-4">
        <h3 className="text-base font-bold cv-admin-text-main font-space-grotesk flex items-center gap-2">
          <Activity className="w-4 h-4 text-emerald-500" />
          <span>Recent Admin Activity ({activities.length})</span>
        </h3>
        {activities.length === 0 ? (
          <p className="text-xs cv-admin-text-muted">
            No activity recorded yet. Content updates, role changes, and site edits will appear here.
          </p>
        ) : (
          <div className="divide-y divide-white/5">
            {activities.map((act) => (
              <div key={act.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="px-2 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/30 text-[10px] font-mono uppercase text-[#8B5CF6] shrink-0">
                    {act.category}
                  </span>
                  <span className="cv-admin-text-main font-medium truncate">{act.summary}</span>
                </div>
                <div className="text-[11px] cv-admin-text-muted shrink-0">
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
