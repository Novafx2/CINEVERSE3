import React from 'react';
import { Film, ShieldCheck, Cpu, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface FooterProps {
  onOpenAdmin?: () => void;
  onOpenWelcomeNotice?: () => void;
  onOpenPrivacyPolicy?: () => void;
  onOpenTerms?: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  onOpenAdmin,
  onOpenWelcomeNotice,
  onOpenPrivacyPolicy,
  onOpenTerms
}) => {
  const { isAdmin } = useAuth();

  const handlePrivacyClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (
      onOpenPrivacyPolicy &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.shiftKey &&
      !e.altKey &&
      e.button === 0
    ) {
      e.preventDefault();
      onOpenPrivacyPolicy();
    }
  };

  const handleTermsClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (
      onOpenTerms &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.shiftKey &&
      !e.altKey &&
      e.button === 0
    ) {
      e.preventDefault();
      onOpenTerms();
    }
  };

  return (
    <footer className="bg-[#030306] border-t border-white/10 mt-20 pt-16 pb-12 px-6">
      <div className="max-w-7xl mx-auto flex flex-col gap-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          
          <div className="flex flex-col gap-4 md:col-span-1">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-purple-600 to-blue-500 flex items-center justify-center">
                <Film className="w-4 h-4 text-white" />
              </div>
              <span className="text-lg font-bold text-white tracking-wider">CINEVERSE</span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              The premier streaming platform for blockbuster movies, award-winning TV series, and exclusive originals in stunning 4K HDR.
            </p>
          </div>

          <div className="flex flex-col gap-3">
            <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider">Navigation</h4>
            <a href="#home" className="text-xs text-slate-400 hover:text-white transition-colors">Home</a>
            <a href="#movies" className="text-xs text-slate-400 hover:text-white transition-colors">Movies</a>
            <a href="#tv" className="text-xs text-slate-400 hover:text-white transition-colors">TV Series</a>
            <a href="#trending" className="text-xs text-slate-400 hover:text-white transition-colors">Trending</a>
          </div>

          <div className="flex flex-col gap-3">
            <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider">Architecture & CMS</h4>
            <span className="text-xs text-slate-400 flex items-center gap-2">
              <Cpu className="w-3.5 h-3.5 text-purple-400" />
              <span>HLS Streaming Ready</span>
            </span>
            <span className="text-xs text-slate-400 flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Firebase Auth & Firestore</span>
            </span>
            {onOpenAdmin && (
              <button
                onClick={onOpenAdmin}
                className="text-xs text-purple-400 hover:text-purple-300 transition-colors flex items-center gap-2 text-left pt-1"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Admin Dashboard & CMS</span>
              </button>
            )}
          </div>

          <div className="flex flex-col gap-3">
            <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider">Legal & Privacy</h4>
            {onOpenWelcomeNotice && (
              <button
                type="button"
                onClick={onOpenWelcomeNotice}
                className="text-xs text-purple-300 hover:text-purple-200 transition-colors text-left underline underline-offset-4 decoration-purple-500/40"
              >
                TeraBox Notice
              </button>
            )}
            <a
              href="/privacy-policy"
              onClick={handlePrivacyClick}
              className="text-xs text-purple-300 hover:text-white transition-colors text-left underline underline-offset-4 decoration-purple-500/40"
            >
              Privacy Policy
            </a>
            <a
              href="/terms"
              onClick={handleTermsClick}
              className="text-xs text-purple-300 hover:text-white transition-colors text-left underline underline-offset-4 decoration-purple-500/40"
            >
              Terms of Service
            </a>
            <span className="text-xs text-slate-400">Cookie Preferences</span>
          </div>

        </div>

        <div className="h-px bg-white/10 w-full" />

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div>© 2026 CINEVERSE Inc. All rights reserved.</div>
          <div className="flex items-center gap-6">
            {onOpenWelcomeNotice && (
              <button
                type="button"
                onClick={onOpenWelcomeNotice}
                className="text-xs text-slate-400 hover:text-purple-300 transition-colors"
              >
                TeraBox Notice
              </button>
            )}
            <a
              href="/privacy-policy"
              onClick={handlePrivacyClick}
              className="text-xs text-slate-400 hover:text-purple-300 transition-colors"
            >
              Privacy Policy
            </a>
            <a
              href="/terms"
              onClick={handleTermsClick}
              className="text-xs text-slate-400 hover:text-purple-300 transition-colors"
            >
              Terms of Service
            </a>
            <span>English (US)</span>
            <span>Privacy & Security</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
