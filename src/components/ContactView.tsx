import React from 'react';
import { ArrowLeft, Mail, ShieldAlert, FileCheck2 } from 'lucide-react';

interface ContactViewProps {
  onBackHome: () => void;
  onNavigatePath: (path: string) => void;
}

export const ContactView: React.FC<ContactViewProps> = ({ onBackHome, onNavigatePath }) => {
  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
      e.preventDefault();
      onNavigatePath(path);
    }
  };

  return (
    <div className="min-h-screen bg-[#09090D] text-white pb-20">
      <div className="relative overflow-hidden border-b border-white/10 bg-[#141017]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[38rem] h-[20rem] rounded-full bg-[#E50935]/15 blur-[120px]"
        />
        <div className="relative max-w-4xl mx-auto px-4 sm:px-6 pt-8 sm:pt-10 pb-10 sm:pb-12 flex flex-col gap-5">
          <div>
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-white/5 hover:bg-[#E50935]/15 text-[#B8B4BC] hover:text-white border border-white/10 text-xs sm:text-sm font-semibold transition-colors"
            >
              <ArrowLeft className="w-4 h-4 text-[#F04478]" />
              <span>Back to Catalog</span>
            </button>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#F04478]">
            <Mail className="w-4 h-4 text-[#E50935]" />
            <span>CINEVERSE Support &amp; Inquiries</span>
          </div>
          <h1 className="cine-section-heading text-4xl sm:text-6xl text-white text-balance">
            Contact Us
          </h1>
          <p className="text-sm sm:text-base text-[#B8B4BC] leading-relaxed max-w-2xl">
            Reach out to the CINEVERSE site administrator for catalog corrections, link updates,
            copyright or content removal notices, and user privacy requests.
          </p>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-8 sm:pt-10 grid grid-cols-1 md:grid-cols-2 gap-6 text-sm leading-relaxed text-[#B8B4BC]">
        <section className="cine-card-glass rounded-2xl p-6 flex flex-col gap-3">
          <div className="flex items-center gap-2.5 text-white">
            <Mail className="w-5 h-5 text-[#E50935]" />
            <h2 className="text-lg font-bold">Direct Contact Email</h2>
          </div>
          <p className="text-xs sm:text-sm text-[#B8B4BC]">
            For all general inquiries, broken link reports, privacy requests, or legal notices,
            please email the CINEVERSE administrator directly:
          </p>
          <a
            href="mailto:novafx22007@gmail.com"
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-3 rounded-xl bg-[#E50935]/15 hover:bg-[#E50935]/25 border border-[#E50935]/35 text-white font-mono text-xs sm:text-sm font-semibold transition-colors w-fit"
          >
            <Mail className="w-4 h-4 text-[#F04478]" />
            <span>novafx22007@gmail.com</span>
          </a>
        </section>

        <section className="cine-card-glass rounded-2xl p-6 flex flex-col gap-3">
          <div className="flex items-center gap-2.5 text-white">
            <ShieldAlert className="w-5 h-5 text-[#E50935]" />
            <h2 className="text-lg font-bold">Content, Rights &amp; Privacy Notices</h2>
          </div>
          <p className="text-xs sm:text-sm text-[#B8B4BC]">
            To help us review a catalog or external link request promptly, please include the movie
            title, the CINEVERSE page URL, and a brief explanation of your request.
          </p>
          <div className="flex items-center gap-4 pt-1 flex-wrap text-xs font-semibold">
            <a
              href="/privacy-policy"
              onClick={(e) => handleLinkClick(e, '/privacy-policy')}
              className="text-[#F04478] hover:text-white underline underline-offset-4 flex items-center gap-1 min-h-[36px]"
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              <span>Privacy Policy</span>
            </a>
            <a
              href="/terms"
              onClick={(e) => handleLinkClick(e, '/terms')}
              className="text-[#F04478] hover:text-white underline underline-offset-4 flex items-center gap-1 min-h-[36px]"
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              <span>Terms of Service</span>
            </a>
          </div>
        </section>
      </div>
    </div>
  );
};
