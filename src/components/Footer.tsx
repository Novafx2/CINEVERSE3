import React from 'react';
import { ShieldCheck, Cpu, Lock, Globe } from 'lucide-react';
import { useRegionPreference } from '../utils/regionPreference';
import { openCookiePreferencesModal } from '../services/cookieConsentService';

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
  const { regionCode, regions, updateRegion } = useRegionPreference();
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
    <footer className="bg-[#09090D] border-t border-white/10 mt-12 sm:mt-16 pt-12 sm:pt-14 pb-24 lg:pb-10 px-4 sm:px-6 md:px-12">
      <div className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto flex flex-col gap-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8">
          <div className="flex flex-col gap-4 md:col-span-1">
            <div className="flex items-center gap-2.5">
              <img
                src="/icon-192.png"
                alt="Cinverse Movies logo"
                width={34}
                height={34}
                loading="lazy"
                decoding="async"
                className="w-8 h-8 rounded-xl object-cover border border-[#E50935]/40 shadow-md shadow-[#E50935]/20"
              />
              <span className="font-cinema text-2xl tracking-[0.08em] text-white">
                CINEVERSE
              </span>
            </div>
            <p className="text-xs text-[#B8B4BC] leading-relaxed">
              The premier discovery platform for free and authorized movies, classic cinema, and TV series with rich metadata and verified watch links.
            </p>
          </div>

          <div className="flex flex-col gap-2.5">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-1">Browse</h4>
            <a href="/" onClick={(e) => handleLinkNav(e, '/')} className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-0.5">Home</a>
            <a href="/movies" onClick={(e) => handleLinkNav(e, '/movies')} className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-0.5">Movies</a>
            <a href="/tv-series" onClick={(e) => handleLinkNav(e, '/tv-series')} className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-0.5">TV Series</a>
            <a href="/trending" onClick={(e) => handleLinkNav(e, '/trending')} className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-0.5">Trending</a>
            <a href="/categories" onClick={(e) => handleLinkNav(e, '/categories')} className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-0.5">Genres &amp; Categories</a>
            <a href="/subscription" onClick={(e) => handleLinkNav(e, '/subscription')} className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-0.5">Subscriptions</a>
            <a href="/search" onClick={(e) => handleLinkNav(e, '/search')} className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-0.5">Search Catalog</a>
          </div>

          <div className="flex flex-col gap-2.5">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-1">Collections &amp; CMS</h4>
            <a href="/collections/free-movies" onClick={(e) => handleLinkNav(e, '/collections/free-movies')} className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-0.5">Free &amp; Authorized Movies</a>
            <a href="/collections/public-domain-classics" onClick={(e) => handleLinkNav(e, '/collections/public-domain-classics')} className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-0.5">Classic Cinema</a>
            <a href="/collections/latest-releases" onClick={(e) => handleLinkNav(e, '/collections/latest-releases')} className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-0.5">Latest Releases</a>
            <span className="text-xs text-[#B8B4BC] flex items-center gap-2 pt-1">
              <Cpu className="w-3.5 h-3.5 text-[#F04478]" />
              <span>HLS Streaming Ready</span>
            </span>
            <span className="text-xs text-[#B8B4BC] flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Firebase Auth &amp; Firestore</span>
            </span>
            {onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="text-xs text-[#B8B4BC] hover:text-white transition-colors flex items-center gap-2 text-left pt-1"
              >
                <Lock className="w-3.5 h-3.5 text-[#E50935]" />
                <span>Admin Dashboard &amp; CMS</span>
              </button>
            )}
          </div>

          <div className="flex flex-col gap-2.5">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-1">Legal &amp; Company</h4>
            <a href="/about" onClick={(e) => handleLinkNav(e, '/about')} className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-0.5">About Us</a>
            <a href="/contact" onClick={(e) => handleLinkNav(e, '/contact')} className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-0.5">Contact Us</a>
            {onOpenWelcomeNotice && (
              <button
                type="button"
                onClick={onOpenWelcomeNotice}
                className="text-xs text-[#B8B4BC] hover:text-white transition-colors text-left underline underline-offset-4 decoration-[#E50935]/60 py-0.5"
              >
                TeraBox Notice
              </button>
            )}
            <a
              href="/privacy-policy"
              onClick={(e) => handleLinkNav(e, '/privacy-policy', onOpenPrivacyPolicy)}
              className="text-xs text-[#B8B4BC] hover:text-white transition-colors text-left underline underline-offset-4 decoration-[#E50935]/60 py-0.5"
            >
              Privacy Policy
            </a>
            <a
              href="/terms"
              onClick={(e) => handleLinkNav(e, '/terms', onOpenTerms)}
              className="text-xs text-[#B8B4BC] hover:text-white transition-colors text-left underline underline-offset-4 decoration-[#E50935]/60 py-0.5"
            >
              Terms of Service
            </a>
            <button
              type="button"
              onClick={openCookiePreferencesModal}
              className="text-xs text-[#B8B4BC] hover:text-white transition-colors text-left underline underline-offset-4 decoration-[#3B82F6]/60 py-0.5"
            >
              Cookie Preferences
            </button>
          </div>
        </div>

        <div className="h-px bg-white/10 w-full" />

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#B8B4BC]">
          <div>© 2026 CINEVERSE Inc. All rights reserved.</div>
          <div className="flex items-center gap-4 sm:gap-5 flex-wrap justify-center">
            {onOpenWelcomeNotice && (
              <button
                type="button"
                onClick={onOpenWelcomeNotice}
                className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-1"
              >
                TeraBox Notice
              </button>
            )}
            <a href="/about" onClick={(e) => handleLinkNav(e, '/about')} className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-1">
              About
            </a>
            <a href="/contact" onClick={(e) => handleLinkNav(e, '/contact')} className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-1">
              Contact
            </a>
            <a
              href="/privacy-policy"
              onClick={(e) => handleLinkNav(e, '/privacy-policy', onOpenPrivacyPolicy)}
              className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-1"
            >
              Privacy Policy
            </a>
            <a
              href="/terms"
              onClick={(e) => handleLinkNav(e, '/terms', onOpenTerms)}
              className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-1"
            >
              Terms of Service
            </a>
            <button
              type="button"
              onClick={openCookiePreferencesModal}
              className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-1"
            >
              Cookie Preferences
            </button>
            <label className="inline-flex items-center gap-1.5 text-xs text-[#B8B4BC]">
              <Globe className="w-3.5 h-3.5 text-[#E50935]" />
              <select
                aria-label="Preferred Viewing Region"
                value={regionCode}
                onChange={(e) => updateRegion(e.target.value)}
                className="bg-transparent border border-white/15 rounded-lg px-2 py-1 text-xs text-[#B8B4BC] hover:text-white focus:outline-none focus:border-[#E50935]"
              >
                {regions.map(r => (
                  <option key={r.code} value={r.code} className="bg-[#141017] text-white">
                    {r.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </div>
    </footer>
  );
};
