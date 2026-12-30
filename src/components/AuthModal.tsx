import React from 'react';
import { X, ShieldCheck, AlertCircle, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { CinverseLogo } from './CinverseLogo';

export const AuthModal: React.FC = () => {
  const { isAuthModalOpen, closeAuthModal, signInWithGoogle, isLoading, errorMessage } = useAuth();
  const [isSigningIn, setIsSigningIn] = React.useState(false);

  if (!isAuthModalOpen) return null;

  const handleGoogleLogin = async () => {
    setIsSigningIn(true);
    await signInWithGoogle();
    setIsSigningIn(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-xl flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="cine-card-glass relative w-full max-w-md rounded-3xl overflow-hidden shadow-2xl p-8 flex flex-col gap-6">
        
        <button
          onClick={closeAuthModal}
          aria-label="Close modal"
          className="absolute top-6 right-6 p-2.5 rounded-full bg-white/5 hover:bg-[#7C3AED] text-white transition-colors min-h-[42px] min-w-[42px] flex items-center justify-center"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Brand Header */}
        <div className="flex flex-col items-center text-center gap-2">
          <CinverseLogo
            variant="dark"
            alt="CINEVERSE"
            className="h-10 sm:h-11 w-auto mb-1"
          />
          <h2 className="text-2xl font-extrabold text-white tracking-tight">
            Sign In to CINEVERSE
          </h2>
          <p className="text-xs text-[#B8B4BC]">
            Access your watchlist, 4K HDR streaming, and personalized profile across devices.
          </p>
          <span className="text-[11px] text-[#A78BFA] font-medium">
            cinversemovies.netlify.app
          </span>
        </div>

        {/* Error Message Display */}
        {errorMessage && (
          <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center gap-3 text-red-300 text-xs">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Google Sign In Button */}
        <div className="flex flex-col gap-4 pt-2">
          <button
            onClick={handleGoogleLogin}
            disabled={isSigningIn}
            className="w-full py-4 px-6 rounded-2xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-sm shadow-xl flex items-center justify-center gap-3 transition-all hover:scale-[1.02] disabled:opacity-50 disabled:pointer-events-none min-h-[52px]"
          >
            {isSigningIn ? (
              <Loader2 className="w-5 h-5 animate-spin text-[#7C3AED]" />
            ) : (
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.13 0-5.78-2.11-6.73-4.96H1.18v3.15C3.15 21.32 7.21 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.27 14.24c-.25-.72-.38-1.49-.38-2.24s.13-1.52.38-2.24V6.61H1.18C.43 8.14 0 9.87 0 12s.43 3.86 1.18 5.39l4.09-3.15z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.21 0 3.15 2.68 1.18 6.61l4.09 3.15c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
            )}
            <span>{isSigningIn ? 'Connecting to Google...' : 'Continue with Google'}</span>
          </button>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-500 justify-center pt-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>CINVERSE MOVIES · Secured by Firebase Authentication</span>
        </div>

      </div>
    </div>
  );
};
