import React, { useState } from 'react';
import { 
  LayoutDashboard, Film, Tv, Compass, Users, HardDrive, 
  Settings, ArrowLeft, LogOut, ShieldCheck, AlertOctagon, 
  Menu, X, Video, CheckCircle2, Globe, LayoutGrid, Bell
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useFirestoreData } from '../../hooks/useFirestoreData';
import { MovieItem } from '../../types/movie';
import { AdminOverview } from './AdminOverview';
import { AdminMovies } from './AdminMovies';
import { AdminSeries } from './AdminSeries';
import { AdminCardManagement } from './AdminCardManagement';
import { AdminCategories } from './AdminCategories';
import { AdminUsers } from './AdminUsers';
import { AdminMedia } from './AdminMedia';
import { AdminSettings } from './AdminSettings';
import { AdminStreaming } from './AdminStreaming';
import { AdminWorldwideCatalogue } from './AdminWorldwideCatalogue';
import { AdminPushManager } from './AdminPushManager';
import { AdminAiCommandCenter } from './AdminAiCommandCenter';
import { MovieDetailsModal } from '../MovieDetailsModal';
import { VideoPlayerModal } from '../VideoPlayerModal';
import { Sparkles } from 'lucide-react';
import { GroqFloatingAssistant } from '../GroqFloatingAssistant';

interface AdminDashboardProps {
  onExitAdmin: () => void;
}

type AdminTabId =
  | 'overview'
  | 'ai-command'
  | 'cards'
  | 'movies'
  | 'series'
  | 'streaming'
  | 'worldwide'
  | 'notifications'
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
    { id: 'ai-command', label: 'GROQ V.5 ENGINE', icon: Sparkles },
    { id: 'cards', label: 'Movie Card Management', icon: LayoutGrid },
    { id: 'movies', label: 'Movies & Add Movie', icon: Film },
    { id: 'series', label: 'TV Series & Episodes', icon: Tv },
    { id: 'streaming', label: 'TeraBox & Streaming', icon: Video },
    { id: 'worldwide', label: 'Worldwide Cinema', icon: Globe },
    { id: 'notifications', label: 'Push Notification Manager', icon: Bell },
    { id: 'categories', label: 'Categories & Sections', icon: Compass },
    { id: 'users', label: 'Members & Roles', icon: Users },
    { id: 'media', label: 'Media Library', icon: HardDrive },
    { id: 'settings', label: 'Platform Settings', icon: Settings },
  ] as const;

  return (
    <div className="min-h-screen bg-[#09090D] text-white flex flex-col md:flex-row">
      
      {/* Mobile Sticky Top Header */}
      <div className="md:hidden sticky top-0 z-40 flex items-center justify-between px-4 py-3 bg-[#141017]/95 backdrop-blur-xl border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-[#E50935] to-[#C8102E] flex items-center justify-center shadow-md shadow-[#E50935]/30 shrink-0">
            <ShieldCheck className="w-4 h-4 text-white" />
          </div>
          <div className="flex flex-col">
            <span className="font-extrabold text-white text-xs tracking-wider">CINEVERSE CMS</span>
            <span className="text-[10px] text-[#F04478] font-semibold capitalize">
              {navItems.find(n => n.id === activeTab)?.label.split('&')[0].trim() || 'Admin'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onExitAdmin}
            title="Exit to Site"
            className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-[#B8B4BC] hover:text-white text-[11px] font-semibold border border-white/10 flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden xs:inline">Exit</span>
          </button>
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            aria-label="Toggle navigation drawer"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/10 text-white border border-white/10"
          >
            {sidebarOpen ? <X className="w-5 h-5 text-[#E50935]" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Backdrop Overlay */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/80 backdrop-blur-sm md:hidden animate-in fade-in duration-200"
        />
      )}

      {/* Mobile Slide-Out Navigation Drawer */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] bg-[#141017] border-r border-white/10 p-5 flex flex-col justify-between shadow-2xl transition-transform duration-300 ease-out md:hidden ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col gap-5 overflow-y-auto">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#E50935] to-[#C8102E] flex items-center justify-center shadow-lg shadow-[#E50935]/30">
                <ShieldCheck className="w-5 h-5 text-white" />
              </div>
              <div>
                <div className="font-extrabold text-white tracking-wider text-sm">CINEVERSE</div>
                <div className="text-[10px] text-[#F04478] font-mono tracking-widest uppercase">Admin CMS</div>
              </div>
            </div>

            <button
              onClick={() => setSidebarOpen(false)}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-[#B8B4BC] hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="flex flex-col gap-1.5">
            {navItems.map(item => {
              const Icon = item.icon;
              const active = activeTab === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id);
                    setSidebarOpen(false);
                  }}
                  className={`w-full min-h-[46px] flex items-center justify-between px-4 py-3 rounded-xl text-xs font-semibold transition-all ${
                    active ? 'cine-btn-primary text-white' : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </div>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col gap-3 pt-4 border-t border-white/10 mt-auto">
          <button
            onClick={onExitAdmin}
            className="w-full min-h-[44px] flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-[#E50935]/15 text-white text-xs font-semibold border border-white/10 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to Site</span>
          </button>

          <div className="p-3 rounded-2xl bg-white/5 flex items-center justify-between">
            <div className="flex items-center gap-2.5 truncate">
              <img
                src={user?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}
                alt={user?.name || 'Admin'}
                className="w-8 h-8 rounded-lg object-cover border border-white/10"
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
              className="p-2 rounded-lg text-[#B8B4BC] hover:text-[#E50935] hover:bg-white/10"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Desktop Left Sidebar (Wide Laptop & Desktop Layout) */}
      <aside className="hidden md:flex md:w-56 lg:w-64 xl:w-72 shrink-0 bg-[#141017] border-r border-white/10 p-4 lg:p-5 flex-col justify-between sticky top-0 h-screen overflow-y-auto">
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
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full min-h-[42px] flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                    active
                      ? 'cine-btn-primary text-white shadow-md shadow-[#E50935]/25'
                      : 'text-[#B8B4BC] hover:text-white hover:bg-white/5'
                  }`}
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
      <main className="flex-1 min-w-0 min-h-screen bg-[#09090D] p-3 sm:p-6 lg:p-8 xl:p-10 pb-28 md:pb-10 overflow-y-auto overflow-x-hidden w-full max-w-full">
        <div className="max-w-[1480px] mx-auto flex flex-col gap-6">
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

          {activeTab === 'ai-command' && (
            <AdminAiCommandCenter
              movies={movies}
              onSaveMovie={saveMovie}
              onRefreshMovies={reloadMovies}
              onApplyToCatalogue={({ type }) => {
                setEditTargetId(null);
                setActiveTab(type === 'tv' ? 'series' : 'movies');
              }}
            />
          )}

          {activeTab === 'cards' && (
            <AdminCardManagement
              movies={movies}
              onRemoveMovie={removeMovie}
              onRefreshMovies={reloadMovies}
              onPreviewCard={(m) => setPreviewMovie(m)}
              onEditCard={(m) => {
                setEditTargetId(m.id);
                setActiveTab(m.type === 'tv' ? 'series' : 'movies');
              }}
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

          {activeTab === 'worldwide' && (
            <AdminWorldwideCatalogue
              movies={movies}
              onSaveMovie={saveMovie}
              onRefreshMovies={reloadMovies}
            />
          )}

          {activeTab === 'notifications' && (
            <AdminPushManager movies={movies} />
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

      {/* Mobile Bottom Quick-Switch Navigation Bar */}
      <nav
        aria-label="Mobile Admin Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#141017]/95 backdrop-blur-xl border-t border-white/10 px-2 py-1.5 flex items-center justify-around shadow-[0_-8px_30px_rgba(0,0,0,0.8)]"
      >
        <button
          onClick={() => {
            setActiveTab('overview');
            setSidebarOpen(false);
          }}
          className={`flex flex-col items-center justify-center gap-1 min-w-[56px] min-h-[44px] px-2 py-1 rounded-xl transition-colors ${
            activeTab === 'overview' ? 'text-[#E50935]' : 'text-[#B8B4BC] hover:text-white'
          }`}
        >
          <LayoutDashboard className="w-4 h-4" />
          <span className="text-[10px] font-bold">Overview</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('movies');
            setSidebarOpen(false);
          }}
          className={`flex flex-col items-center justify-center gap-1 min-w-[56px] min-h-[44px] px-2 py-1 rounded-xl transition-colors ${
            activeTab === 'movies' ? 'text-[#E50935]' : 'text-[#B8B4BC] hover:text-white'
          }`}
        >
          <Film className="w-4 h-4" />
          <span className="text-[10px] font-bold">Movies</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('series');
            setSidebarOpen(false);
          }}
          className={`flex flex-col items-center justify-center gap-1 min-w-[56px] min-h-[44px] px-2 py-1 rounded-xl transition-colors ${
            activeTab === 'series' ? 'text-[#E50935]' : 'text-[#B8B4BC] hover:text-white'
          }`}
        >
          <Tv className="w-4 h-4" />
          <span className="text-[10px] font-bold">Series</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('streaming');
            setSidebarOpen(false);
          }}
          className={`flex flex-col items-center justify-center gap-1 min-w-[56px] min-h-[44px] px-2 py-1 rounded-xl transition-colors ${
            activeTab === 'streaming' ? 'text-[#E50935]' : 'text-[#B8B4BC] hover:text-white'
          }`}
        >
          <Video className="w-4 h-4" />
          <span className="text-[10px] font-bold">Streams</span>
        </button>

        <button
          onClick={() => setSidebarOpen(prev => !prev)}
          className={`flex flex-col items-center justify-center gap-1 min-w-[56px] min-h-[44px] px-2 py-1 rounded-xl transition-colors ${
            sidebarOpen || ['cards', 'worldwide', 'notifications', 'categories', 'users', 'media', 'settings'].includes(activeTab)
              ? 'text-[#F04478]'
              : 'text-[#B8B4BC] hover:text-white'
          }`}
        >
          <Menu className="w-4 h-4" />
          <span className="text-[10px] font-bold">More</span>
        </button>
      </nav>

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

      <GroqFloatingAssistant
        onSaveMovie={(m) => saveMovie(m)}
        onRefreshMovies={() => reloadMovies()}
      />
    </div>
  );
};
