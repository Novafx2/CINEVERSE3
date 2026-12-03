import React from 'react';
import { ArrowLeft, Film, Compass, ShieldCheck, Globe } from 'lucide-react';

interface AboutViewProps {
  onBackHome: () => void;
  onNavigatePath: (path: string) => void;
}

export const AboutView: React.FC<AboutViewProps> = ({ onBackHome, onNavigatePath }) => {
  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
      e.preventDefault();
      onNavigatePath(path);
    }
  };

  return (
    <div className="min-h-screen bg-[#070204] text-slate-100 pb-20">
      <div className="relative overflow-hidden border-b border-red-500/15 bg-[#090205]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[38rem] h-[20rem] rounded-full bg-[#dc143c]/20 blur-[120px]"
        />
        <div className="relative max-w-4xl mx-auto px-4 sm:px-6 pt-10 pb-12 flex flex-col gap-5">
          <div>
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-rose-600/20 text-slate-200 hover:text-white border border-red-500/20 text-xs sm:text-sm font-semibold transition-colors"
            >
              <ArrowLeft className="w-4 h-4 text-pink-400" />
              <span>Back to Catalog</span>
            </button>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold text-pink-300">
            <Film className="w-4 h-4 text-pink-400" />
            <span>About CINEVERSE</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight text-balance">
            About CINEVERSE
          </h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
            CINEVERSE is a free-to-browse movie and television discovery platform built to help
            viewers explore film metadata, trailers, genres, and authorized streaming links cleanly
            across mobile and desktop devices.
          </p>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-10 flex flex-col gap-6 text-sm leading-relaxed text-slate-300">
        <section className="cine-card-glass rounded-2xl p-6 flex flex-col gap-3">
          <div className="flex items-center gap-2.5 text-white">
            <Compass className="w-5 h-5 text-pink-400" />
            <h2 className="text-lg sm:text-xl font-bold">How CINEVERSE Works</h2>
          </div>
          <p>
            Visitors can browse published movies, TV series, genres, release years, and synopses
            without creating an account or paying a subscription fee. Optional Google Sign-In
            lets members maintain a personal Watchlist synced via Cloud Firestore.
          </p>
          <p>
            When a title includes an external link such as TeraBox or a direct authorized stream,
            CINEVERSE clearly labels the destination so viewers always know how playback is delivered.
          </p>
        </section>

        <section className="cine-card-glass rounded-2xl p-6 flex flex-col gap-3">
          <div className="flex items-center gap-2.5 text-white">
            <Globe className="w-5 h-5 text-pink-400" />
            <h2 className="text-lg sm:text-xl font-bold">Responsible Discovery &amp; Transparency</h2>
          </div>
          <p>
            CINEVERSE publishes curated catalog information managed by verified administrators, uses
            Cloudinary for reliable poster delivery, and relies on Firebase Authentication and
            Firestore security rules to safeguard user data. External hosting platforms operate under
            their own independent terms and privacy policies.
          </p>
        </section>

        <section className="cine-card-glass rounded-2xl p-6 flex flex-col gap-4">
          <div className="flex items-center gap-2.5 text-white">
            <ShieldCheck className="w-5 h-5 text-pink-400" />
            <h2 className="text-lg sm:text-xl font-bold">Explore Key Pages</h2>
          </div>
          <div className="flex items-center gap-3 flex-wrap text-xs font-semibold">
            <a
              href="/movies"
              onClick={(e) => handleLinkClick(e, '/movies')}
              className="cine-btn-primary px-4 py-2.5 rounded-xl text-white transition-all"
            >
              Browse Movies
            </a>
            <a
              href="/collections/free-movies"
              onClick={(e) => handleLinkClick(e, '/collections/free-movies')}
              className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 transition-colors"
            >
              Free &amp; Authorized Collection
            </a>
            <a
              href="/contact"
              onClick={(e) => handleLinkClick(e, '/contact')}
              className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 transition-colors"
            >
              Contact Us
            </a>
            <a
              href="/privacy-policy"
              onClick={(e) => handleLinkClick(e, '/privacy-policy')}
              className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 transition-colors"
            >
              Privacy Policy
            </a>
            <a
              href="/terms"
              onClick={(e) => handleLinkClick(e, '/terms')}
              className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 transition-colors"
            >
              Terms of Service
            </a>
          </div>
        </section>
      </div>
    </div>
  );
};
