import React, { useState } from 'react';
import { 
  LayoutDashboard, Film, Tv, Compass, Users, HardDrive, 
  Settings, ArrowLeft, LogOut, ShieldCheck, AlertOctagon, 
  Menu, X, Video, CheckCircle2 
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useFirestoreData } from '../../hooks/useFirestoreData';
import { MovieItem } from '../../types/movie';
import { AdminOverview } from './AdminOverview';
import { AdminMovies } from './AdminMovies';
import { AdminSeries } from './AdminSeries';
import { AdminCategories } from './AdminCategories';
import { AdminUsers } from './AdminUsers';
import { AdminMedia } from './AdminMedia';
import { AdminSettings } from './AdminSettings';
import { AdminStreaming } from './AdminStreaming';
import { MovieDetailsModal } from '../MovieDetailsModal';
import { VideoPlayerModal } from '../VideoPlayerModal';

interface AdminDashboardProps {
  onExitAdmin: () => void;
}

type AdminTabId =
  | 'overview'
  | 'movies'
  | 'series'
  | 'streaming'
  | 'categories'
  | 'users'
  | 'media'
  | 'settings';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onExitAdmin }) => {
  const { user, isAdmin, openAuthModal, signOut } = useAuth();
  const { movies, saveMovie, removeMovie, seedInitialData, reloadMovies } = useFirestoreData();
  
  const [activeTab, setActiveTab] = useState<AdminTabId>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);
  const [seedNotice, setSeedNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [streamingTargetId, setStreamingTargetId] = useState<string | null>(null);
  const [editTargetId, setEditTargetId] = useState<string | null>(null);
  const [previewMovie, setPreviewMovie] = useState<MovieItem | null>(null);
  const [playingMovieState, setPlayingMovieState] = useState<{
    movie: MovieItem;
    seasonIdx?: number;
    episodeIdx?: number;
  } | null>(null);

  const handleSeed = async () => {
    setIsSeeding(true);
    setSeedNotice(null);
    try {
      await seedInitialData();
      setSeedNotice({
        type: 'success',
        text: 'Firestore populated with initial CINEVERSE movie and TV series records.'
      });
    } catch (e: any) {
      setSeedNotice({
        type: 'error',
        text: `Seed error: ${e.message || 'Permission denied'}`
      });
    } finally {
      setIsSeeding(false);
    }
  };

  const handleOpenStreaming = (movieId: string) => {
    setStreamingTargetId(movieId);
    setActiveTab('streaming');
  };

  // Guard against non-admin visitors
  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#09090D] flex items-center justify-center p-6 text-center">
        <div className="max-w-md w-full bg-[#141017] border border-white/10 rounded-3xl p-8 flex flex-col items-center gap-6 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-[#E50935]/15 text-[#E50935] flex items-center justify-center">
            <AlertOctagon className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-2xl font-extrabold text-white">Access Restricted</h2>
            <p className="text-xs text-[#B8B4BC] mt-2 leading-relaxed">
              This area is restricted to authorized CINEVERSE Administrators. Access requires an authenticated session with verified admin privileges.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3 w-full">
            <button
              onClick={onExitAdmin}
              className="w-full min-h-[44px] py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-semibold text-xs border border-white/10 transition-colors"
            >
              Return to Streaming
            </button>
            <button
              onClick={openAuthModal}
              className="w-full min-h-[44px] py-3 rounded-xl cine-btn-primary text-white font-bold text-xs transition-all"
            >
              Sign In with Admin Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'movies', label: 'Movies & Add Movie', icon: Film },
    { id: 'series', label: 'TV Series & Episodes', icon: Tv },
    { id: 'streaming', label: 'TeraBox & Streaming', icon: Video },
    { id: 'categories', label: 'Categories & Sections', icon: Compass },
    { id: 'users', label: 'Members & Roles', icon: Users },
    { id: 'media', label: 'Media Library', icon: HardDrive },
    { id: 'settings', label: 'Platform Settings', icon: Settings },
  ] as const;

  return (
    <div className="min-h-screen bg-[#09090D] text-white flex flex-col md:flex-row">
      
      {/* Mobile Header */}
      <div className="md:hidden flex items-center justify-between p-4 bg-[#141017] border-b border-white/10">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-[#E50935] to-[#C8102E] flex items-center justify-center shadow-md shadow-[#E50935]/30">
            <ShieldCheck className="w-4 h-4 text-white" />
          </div>
          <span className="font-bold text-white text-base">CINEVERSE CMS</span>
        </div>
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-white/5 text-[#B8B4BC] border border-white/10"
        >
          {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Sidebar Navigation */}
      <aside className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#141017] border-r border-white/10 p-5 flex flex-col justify-between transition-transform duration-200 md:static md:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex flex-col gap-6">
          {/* Brand Wordmark */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#E50935] to-[#C8102E] flex items-center justify-center shadow-lg shadow-[#E50935]/30">
                <ShieldCheck className="w-5 h-5 text-white" />
              </div>
              <div>
                <div className="font-extrabold text-white tracking-wider text-sm">CINEVERSE</div>
                <div className="text-[10px] text-[#F04478] font-mono tracking-widest uppercase">Admin CMS</div>
              </div>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="flex flex-col gap-1.5">
            {navItems.map(item => {
              const Icon = item.icon;
              const active = activeTab === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() => { setActiveTab(item.id); setSidebarOpen(false); }}
                  className={`w-full min-h-[42px] flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${active ? 'cine-btn-primary text-white' : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'}`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </div>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer Controls */}
        <div className="flex flex-col gap-3 pt-4 border-t border-white/10">
          <button
            onClick={onExitAdmin}
            className="w-full min-h-[44px] flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-[#E50935]/15 text-[#B8B4BC] hover:text-white text-xs font-semibold border border-white/10 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to Site</span>
          </button>

          <div className="p-3 rounded-2xl bg-white/5 flex items-center justify-between">
            <div className="flex items-center gap-2.5 truncate">
              <img
                src={user?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}
                alt={user?.name || 'Admin'}
                className="w-7 h-7 rounded-lg object-cover"
                referrerPolicy="no-referrer"
              />
              <div className="truncate text-left">
                <div className="text-xs font-bold text-white truncate">{user?.name}</div>
                <div className="text-[10px] text-emerald-400 font-mono">Verified Admin</div>
              </div>
            </div>
            <button
              onClick={signOut}
              title="Sign Out"
              className="p-1.5 rounded-lg text-[#B8B4BC] hover:text-[#E50935] hover:bg-white/5"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-h-screen bg-[#09090D] p-4 sm:p-10 overflow-y-auto">
        <div className="max-w-7xl mx-auto flex flex-col gap-6">
          {seedNotice && (
            <div className={`p-4 rounded-2xl border text-xs flex items-center justify-between gap-3 ${
              seedNotice.type === 'success'
                ? 'bg-emerald-600/15 border-emerald-500/30 text-emerald-300'
                : 'bg-red-600/15 border-red-500/30 text-red-300'
            }`}>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{seedNotice.text}</span>
              </div>
              <button onClick={() => setSeedNotice(null)} className="p-1 hover:bg-white/10 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {activeTab === 'overview' && (
            <AdminOverview
              movies={movies}
              userCount={1}
              onNavigateTab={(tab) => setActiveTab(tab as AdminTabId)}
              onSeedData={handleSeed}
              isSeeding={isSeeding}
            />
          )}

          {activeTab === 'movies' && (
            <AdminMovies
              movies={movies}
              onSaveMovie={saveMovie}
              onRemoveMovie={removeMovie}
              onRefreshMovies={reloadMovies}
              onConfigureStreaming={handleOpenStreaming}
              onPreviewMovie={(m) => setPreviewMovie(m)}
              initialEditMovieId={editTargetId}
              onClearInitialEdit={() => setEditTargetId(null)}
            />
          )}

          {activeTab === 'series' && (
            <AdminSeries
              movies={movies}
              onSaveMovie={saveMovie}
              onRemoveMovie={removeMovie}
              onConfigureStreaming={handleOpenStreaming}
              onPreviewMovie={(m) => setPreviewMovie(m)}
              initialEditMovieId={editTargetId}
              onClearInitialEdit={() => setEditTargetId(null)}
            />
          )}

          {activeTab === 'streaming' && (
            <AdminStreaming
              movies={movies}
              initialSelectedMovieId={streamingTargetId}
              onSaveMovie={saveMovie}
              onRefreshMovies={reloadMovies}
            />
          )}

          {activeTab === 'categories' && (
            <AdminCategories
              movies={movies}
              onSaveMovie={saveMovie}
            />
          )}

          {activeTab === 'users' && (
            <AdminUsers />
          )}

          {activeTab === 'media' && (
            <AdminMedia />
          )}

          {activeTab === 'settings' && (
            <AdminSettings />
          )}
        </div>
      </main>

      {previewMovie && (
        <MovieDetailsModal
          movie={previewMovie}
          onClose={() => setPreviewMovie(null)}
          onPlay={(m, sIdx, eIdx) => setPlayingMovieState({ movie: m, seasonIdx: sIdx, episodeIdx: eIdx })}
        />
      )}

      {playingMovieState && (
        <VideoPlayerModal
          movie={playingMovieState.movie}
          initialSeasonIdx={playingMovieState.seasonIdx}
          initialEpisodeIdx={playingMovieState.episodeIdx}
          isTestPreview={true}
          onClose={() => setPlayingMovieState(null)}
        />
      )}
    </div>
  );
};
