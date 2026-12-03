import React from 'react';
import { ShieldCheck, Cpu, Lock } from 'lucide-react';

interface FooterProps {
  onOpenAdmin?: () => void;
  onOpenWelcomeNotice?: () => void;
  onOpenPrivacyPolicy?: () => void;
  onOpenTerms?: () => void;
  onNavigatePath?: (path: string) => void;
}

export const Footer: React.FC<FooterProps> = ({
  onOpenAdmin,
  onOpenWelcomeNotice,
  onOpenPrivacyPolicy,
  onOpenTerms,
  onNavigatePath
}) => {
  const handleLinkNav = (
    e: React.MouseEvent<HTMLAnchorElement>,
    path: string,
    fallback?: () => void
  ) => {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
      e.preventDefault();
      if (fallback) {
        fallback();
      } else if (onNavigatePath) {
        onNavigatePath(path);
      } else {
        window.location.href = path;
      }
    }
  };

  return (
    <footer className="bg-[#050103] border-t border-red-500/20 mt-20 pt-16 pb-12 px-6">
      <div className="max-w-7xl mx-auto flex flex-col gap-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          
          <div className="flex flex-col gap-4 md:col-span-1">
            <div className="flex items-center gap-2.5">
              <img
                src="/icon-192.png"
                alt="Cinverse Movies logo"
                width={32}
                height={32}
                loading="lazy"
                decoding="async"
                className="w-8 h-8 rounded-xl object-cover border border-pink-500/35 shadow-md shadow-red-600/30"
              />
              <span className="text-lg font-extrabold text-white tracking-wider">CINEVERSE</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              The premier discovery platform for free and authorized movies, classic cinema, and TV series with clean metadata and verified watch links.
            </p>
          </div>

          <div className="flex flex-col gap-3">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider">Navigation</h4>
            <a href="/" onClick={(e) => handleLinkNav(e, '/')} className="text-xs text-slate-300 hover:text-pink-300 transition-colors">Home</a>
            <a href="/movies" onClick={(e) => handleLinkNav(e, '/movies')} className="text-xs text-slate-300 hover:text-pink-300 transition-colors">Movies</a>
            <a href="/tv-series" onClick={(e) => handleLinkNav(e, '/tv-series')} className="text-xs text-slate-300 hover:text-pink-300 transition-colors">TV Series</a>
            <a href="/trending" onClick={(e) => handleLinkNav(e, '/trending')} className="text-xs text-slate-300 hover:text-pink-300 transition-colors">Trending</a>
            <a href="/collections/free-movies" onClick={(e) => handleLinkNav(e, '/collections/free-movies')} className="text-xs text-slate-300 hover:text-pink-300 transition-colors">Free &amp; Authorized Collection</a>
            <a href="/collections/public-domain-classics" onClick={(e) => handleLinkNav(e, '/collections/public-domain-classics')} className="text-xs text-slate-300 hover:text-pink-300 transition-colors">Classic Cinema</a>
          </div>

          <div className="flex flex-col gap-3">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider">Company &amp; CMS</h4>
            <a href="/about" onClick={(e) => handleLinkNav(e, '/about')} className="text-xs text-slate-300 hover:text-pink-300 transition-colors">About Us</a>
            <a href="/contact" onClick={(e) => handleLinkNav(e, '/contact')} className="text-xs text-slate-300 hover:text-pink-300 transition-colors">Contact Us</a>
            <span className="text-xs text-slate-300 flex items-center gap-2">
              <Cpu className="w-3.5 h-3.5 text-pink-400" />
              <span>HLS Streaming Ready</span>
            </span>
            <span className="text-xs text-slate-300 flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Firebase Auth &amp; Firestore</span>
            </span>
            {onOpenAdmin && (
              <button
                onClick={onOpenAdmin}
                className="text-xs text-pink-300 hover:text-white transition-colors flex items-center gap-2 text-left pt-1"
              >
                <Lock className="w-3.5 h-3.5 text-red-400" />
                <span>Admin Dashboard &amp; CMS</span>
              </button>
            )}
          </div>

          <div className="flex flex-col gap-3">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider">Legal &amp; Privacy</h4>
            {onOpenWelcomeNotice && (
              <button
                type="button"
                onClick={onOpenWelcomeNotice}
                className="text-xs text-pink-300 hover:text-white transition-colors text-left underline underline-offset-4 decoration-[#e11d48]/50"
              >
                TeraBox Notice
              </button>
            )}
            <a
              href="/privacy-policy"
              onClick={(e) => handleLinkNav(e, '/privacy-policy', onOpenPrivacyPolicy)}
              className="text-xs text-pink-300 hover:text-white transition-colors text-left underline underline-offset-4 decoration-[#e11d48]/50"
            >
              Privacy Policy
            </a>
            <a
              href="/terms"
              onClick={(e) => handleLinkNav(e, '/terms', onOpenTerms)}
              className="text-xs text-pink-300 hover:text-white transition-colors text-left underline underline-offset-4 decoration-[#e11d48]/50"
            >
              Terms of Service
            </a>
            <a
              href="/categories"
              onClick={(e) => handleLinkNav(e, '/categories')}
              className="text-xs text-slate-300 hover:text-pink-300 transition-colors text-left"
            >
              Browse All Genres
            </a>
          </div>

        </div>

        <div className="h-px bg-red-500/20 w-full" />

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div>© 2026 CINEVERSE Inc. All rights reserved.</div>
          <div className="flex items-center gap-5 flex-wrap justify-center">
            {onOpenWelcomeNotice && (
              <button
                type="button"
                onClick={onOpenWelcomeNotice}
                className="text-xs text-slate-300 hover:text-pink-300 transition-colors"
              >
                TeraBox Notice
              </button>
            )}
            <a
              href="/about"
              onClick={(e) => handleLinkNav(e, '/about')}
              className="text-xs text-slate-300 hover:text-pink-300 transition-colors"
            >
              About
            </a>
            <a
              href="/contact"
              onClick={(e) => handleLinkNav(e, '/contact')}
              className="text-xs text-slate-300 hover:text-pink-300 transition-colors"
            >
              Contact
            </a>
            <a
              href="/privacy-policy"
              onClick={(e) => handleLinkNav(e, '/privacy-policy', onOpenPrivacyPolicy)}
              className="text-xs text-slate-300 hover:text-pink-300 transition-colors"
            >
              Privacy Policy
            </a>
            <a
              href="/terms"
              onClick={(e) => handleLinkNav(e, '/terms', onOpenTerms)}
              className="text-xs text-slate-300 hover:text-pink-300 transition-colors"
            >
              Terms of Service
            </a>
            <span>English (US)</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
