import React, { useState } from 'react';
import { ShieldCheck, Cpu, Lock, Globe, Download } from 'lucide-react';
import { useRegionPreference } from '../utils/regionPreference';
import { openCookiePreferencesModal } from '../services/cookieConsentService';
import { useTheme } from '../context/ThemeContext';
import { CinverseLogo } from './CinverseLogo';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { subscribeAppSettings } from '../services/appSettingsService';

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
  const { theme } = useTheme();
  const { canPrompt, isInstalled, isIos, promptInstall } = usePWAInstall();
  const [downloadAppUrl, setDownloadAppUrl] = useState('');
  const [installTip, setInstallTip] = useState<string | null>(null);
  const isLight = theme === 'light';

  React.useEffect(() => {
    return subscribeAppSettings((settings) => {
      setDownloadAppUrl(settings.downloadAppUrl);
    });
  }, []);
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
            <div className="flex items-center">
              <CinverseLogo
                variant="auto"
                alt="CINEVERSE"
                loading="lazy"
                className="h-9 sm:h-10 w-auto max-w-[190px]"
              />
            </div>
            <p className="text-xs text-[#B8B4BC] leading-relaxed">
              The premier discovery platform for free and authorized movies, classic cinema, and TV series with rich metadata and verified watch links.
            </p>
            {downloadAppUrl ? (
              <div className="flex flex-col gap-1.5 items-start">
                <a
                  href={downloadAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
                    isLight
                      ? 'bg-violet-50 hover:bg-violet-100 border-violet-300/80 text-violet-900'
                      : 'bg-[#8B5CF6]/15 hover:bg-[#8B5CF6]/25 border-[#8B5CF6]/45 text-white'
                  }`}
                >
                  <CinverseLogo variant="emblem" className="w-4 h-4" />
                  <span>Download CINEVERSE</span>
                  <Download className="w-3.5 h-3.5 text-[#8B5CF6]" />
                </a>
              </div>
            ) : !isInstalled ? (
              <div className="flex flex-col gap-1.5 items-start">
                <button
                  type="button"
                  onClick={async () => {
                    if (canPrompt) {
                      await promptInstall();
                    } else if (isIos) {
                      setInstallTip('In Safari, tap Share then "Add to Home Screen".');
                    } else {
                      setInstallTip('Use your browser menu → "Install CINEVERSE".');
                    }
                  }}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    isLight
                      ? 'bg-violet-50 hover:bg-violet-100 border-violet-300/80 text-violet-900'
                      : 'bg-[#8B5CF6]/15 hover:bg-[#8B5CF6]/25 border-[#8B5CF6]/45 text-white'
                  }`}
                >
                  <CinverseLogo variant="emblem" className="w-4 h-4" />
                  <span>Download CINEVERSE</span>
                  <Download className="w-3.5 h-3.5 text-[#8B5CF6]" />
                </button>
                {installTip && (
                  <span className="text-[11px] text-[#B8B4BC] leading-snug">{installTip}</span>
                )}
              </div>
            ) : null}
          </div>

          <div className="flex flex-col gap-2.5">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-1">Browse</h4>
            <a href="/" onClick={(e) => handleLinkNav(e, '/')} className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-0.5">Home</a>
            <a href="/movies" onClick={(e) => handleLinkNav(e, '/movies')} className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-0.5">Movies</a>
            <a href="/tv-series" onClick={(e) => handleLinkNav(e, '/tv-series')} className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-0.5">TV Series</a>
            <a href="/trending" onClick={(e) => handleLinkNav(e, '/trending')} className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-0.5">Trending</a>
            <a href="/categories" onClick={(e) => handleLinkNav(e, '/categories')} className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-0.5">Genres &amp; Categories</a>
            <a href="/world-cinema" onClick={(e) => handleLinkNav(e, '/world-cinema')} className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-0.5">World Cinema</a>
            <a href="/search" onClick={(e) => handleLinkNav(e, '/search')} className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-0.5">Search Catalog</a>
          </div>

          <div className="flex flex-col gap-2.5">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-1">Collections &amp; Genres</h4>
            <a href="/collections/free-movies" onClick={(e) => handleLinkNav(e, '/collections/free-movies')} className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-0.5">Free &amp; Authorized Movies</a>
            <a href="/collections/public-domain-classics" onClick={(e) => handleLinkNav(e, '/collections/public-domain-classics')} className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-0.5">Classic Cinema</a>
            <a href="/collections/latest-releases" onClick={(e) => handleLinkNav(e, '/collections/latest-releases')} className="text-xs text-[#B8B4BC] hover:text-white transition-colors py-0.5">Latest Releases</a>
            <div className="flex flex-wrap gap-x-2.5 gap-y-1 pt-1 text-xs">
              <a href="/genre/action" onClick={(e) => handleLinkNav(e, '/genre/action')} className="text-[#B8B4BC] hover:text-white transition-colors">Action</a>
              <a href="/genre/drama" onClick={(e) => handleLinkNav(e, '/genre/drama')} className="text-[#B8B4BC] hover:text-white transition-colors">Drama</a>
              <a href="/genre/thriller" onClick={(e) => handleLinkNav(e, '/genre/thriller')} className="text-[#B8B4BC] hover:text-white transition-colors">Thriller</a>
              <a href="/genre/horror" onClick={(e) => handleLinkNav(e, '/genre/horror')} className="text-[#B8B4BC] hover:text-white transition-colors">Horror</a>
              <a href="/genre/comedy" onClick={(e) => handleLinkNav(e, '/genre/comedy')} className="text-[#B8B4BC] hover:text-white transition-colors">Comedy</a>
              <a href="/genre/romance" onClick={(e) => handleLinkNav(e, '/genre/romance')} className="text-[#B8B4BC] hover:text-white transition-colors">Romance</a>
            </div>
            <span className="text-xs text-[#B8B4BC] flex items-center gap-2 pt-1">
              <Cpu className="w-3.5 h-3.5 text-[#8B5CF6]" />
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
                <Lock className="w-3.5 h-3.5 text-[#7C3AED]" />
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
                className="text-xs text-[#B8B4BC] hover:text-white transition-colors text-left underline underline-offset-4 decoration-[#7C3AED]/60 py-0.5"
              >
                TeraBox Notice
              </button>
            )}
            <a
              href="/privacy-policy"
              onClick={(e) => handleLinkNav(e, '/privacy-policy', onOpenPrivacyPolicy)}
              className="text-xs text-[#B8B4BC] hover:text-white transition-colors text-left underline underline-offset-4 decoration-[#7C3AED]/60 py-0.5"
            >
              Privacy Policy
            </a>
            <a
              href="/terms"
              onClick={(e) => handleLinkNav(e, '/terms', onOpenTerms)}
              className="text-xs text-[#B8B4BC] hover:text-white transition-colors text-left underline underline-offset-4 decoration-[#7C3AED]/60 py-0.5"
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

        <div className={`h-px w-full ${isLight ? 'bg-slate-200' : 'bg-white/10'}`} />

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
              <Globe className="w-3.5 h-3.5 text-[#7C3AED]" />
              <select
                aria-label="Preferred Viewing Region"
                value={regionCode}
                onChange={(e) => updateRegion(e.target.value)}
                className={`rounded-lg px-2 py-1 text-xs focus:outline-none focus:border-[#7C3AED] ${
                  isLight
                    ? 'bg-white border border-slate-300 text-[#111216] hover:text-[#111216]'
                    : 'bg-transparent border border-white/15 text-[#B8B4BC] hover:text-white'
                }`}
              >
                {regions.map(r => (
                  <option
                    key={r.code}
                    value={r.code}
                    className={isLight ? 'bg-white text-[#111216]' : 'bg-[#141017] text-white'}
                  >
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
