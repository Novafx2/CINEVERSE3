import React from 'react';
import {
  ArrowLeft,
  Scale,
  FileText,
  UserCheck,
  ShieldAlert,
  Film,
  ExternalLink,
  Globe,
  Copyright,
  ShieldCheck,
  Ban,
  AlertTriangle,
  Mail
} from 'lucide-react';

interface TermsOfServiceViewProps {
  onBackHome: () => void;
  onOpenPrivacyPolicy?: () => void;
}

const SECTION_LINKS = [
  { id: 'acceptance', label: '01. Acceptance of Terms' },
  { id: 'purpose', label: '02. Website Purpose & Services' },
  { id: 'accounts', label: '03. User Accounts & Google Sign-In' },
  { id: 'responsibilities', label: '04. Responsibilities & Prohibited Use' },
  { id: 'metadata', label: '05. Movie Info, Posters & Metadata' },
  { id: 'streaming-links', label: '06. Third-Party Links (TeraBox)' },
  { id: 'external-services', label: '07. External Websites & Services' },
  { id: 'copyright', label: '08. Copyright & Intellectual Property' },
  { id: 'privacy', label: '09. Privacy & Data Protection' },
  { id: 'termination', label: '10. Suspension & Termination' },
  { id: 'availability', label: '11. Service Availability & Limits' },
  { id: 'warranties', label: '12. Disclaimer of Warranties' },
  { id: 'liability', label: '13. Limitation of Liability' },
  { id: 'changes', label: '14. Changes to These Terms' },
  { id: 'governing-law', label: '15. Governing Law' },
  { id: 'contact', label: '16. Contact Information' }
];

export const TermsOfServiceView: React.FC<TermsOfServiceViewProps> = ({
  onBackHome,
  onOpenPrivacyPolicy
}) => {
  const handlePrivacyNavigation = (e: React.MouseEvent<HTMLAnchorElement>) => {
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

  return (
    <div className="min-h-screen bg-[#050509] text-slate-100 pb-20">
      {/* Header Banner */}
      <div className="relative overflow-hidden border-b border-white/10 bg-[#090910]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[42rem] h-[22rem] rounded-full bg-purple-600/15 blur-[120px]"
        />

        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 pt-10 pb-12 flex flex-col gap-6">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-purple-600/20 text-slate-200 hover:text-white border border-white/10 hover:border-purple-500/40 text-xs sm:text-sm font-semibold transition-colors"
            >
              <ArrowLeft className="w-4 h-4 text-purple-400" />
              <span>Back to Catalog</span>
            </button>

            <div className="flex items-center gap-2.5 text-xs text-slate-400">
              <span>Last Updated: December 2, 2026</span>
              <span aria-hidden="true">·</span>
              <span>Public Terms</span>
              <span aria-hidden="true">·</span>
              <span>No Sign-In Required</span>
            </div>
          </div>

          <div className="flex flex-col gap-3 max-w-3xl">
            <div className="flex items-center gap-2.5 text-xs font-semibold text-purple-300 tracking-wide">
              <Scale className="w-4 h-4 text-purple-400 shrink-0" />
              <span>CINEVERSE Legal Terms</span>
            </div>
            <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight text-balance">
              Terms of Service
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              Please read these Terms of Service carefully before using CINEVERSE. They govern your
              access to and use of our movie and TV series discovery catalog, user account features,
              and external streaming links.
            </p>
          </div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Table of Contents */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24 rounded-2xl bg-[#10101a] border border-white/10 p-5 flex flex-col gap-3">
          <h2 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
            Sections
          </h2>
          <nav
            aria-label="Terms of Service sections"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1"
          >
            {SECTION_LINKS.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className="px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:text-white hover:bg-purple-600/15 transition-colors font-medium"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </aside>

        {/* Terms Clauses */}
        <article className="lg:col-span-8 flex flex-col gap-6 text-sm leading-relaxed text-slate-300">
          {/* 01. Acceptance of Terms */}
          <section id="acceptance" className="scroll-mt-24 rounded-2xl bg-[#10101a] border border-white/10 p-6 flex flex-col gap-3">
            <div className="flex items-center gap-2.5 text-white">
              <FileText className="w-5 h-5 text-purple-400 shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold">01. Acceptance of Terms</h2>
            </div>
            <p>
              By accessing, browsing, or using CINEVERSE, you agree to be bound by these Terms of
              Service and our Privacy Policy. If you do not agree to any part of these terms, please
              discontinue using the website.
            </p>
          </section>

          {/* 02. Website Purpose and Services */}
          <section id="purpose" className="scroll-mt-24 rounded-2xl bg-[#10101a] border border-white/10 p-6 flex flex-col gap-3">
            <div className="flex items-center gap-2.5 text-white">
              <Film className="w-5 h-5 text-purple-400 shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold">02. Website Purpose and Services</h2>
            </div>
            <p>
              CINEVERSE is a free-to-browse movie and television discovery catalog. The website
              allows visitors to search titles, explore genres and metadata, view poster artwork,
              maintain personal Watchlists when signed in, and follow streaming or sharing links
              configured for listed titles.
            </p>
            <p>
              CINEVERSE does not charge a subscription fee to browse the catalog or access public
              pages.
            </p>
          </section>

          {/* 03. User Accounts and Google Sign-In */}
          <section id="accounts" className="scroll-mt-24 rounded-2xl bg-[#10101a] border border-white/10 p-6 flex flex-col gap-3">
            <div className="flex items-center gap-2.5 text-white">
              <UserCheck className="w-5 h-5 text-purple-400 shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold">03. User Accounts and Google Sign-In</h2>
            </div>
            <p>
              You can browse the public catalog without creating an account. If you choose to sign
              in for Watchlist syncing, playback progress tracking, or authorized administrative
              access, authentication is handled through Google Sign-In and Firebase Authentication.
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-300">
              <li>You are responsible for maintaining the security of your Google account credentials.</li>
              <li>You must provide accurate information from an authorized Google account you own.</li>
              <li>Administrative access is restricted strictly to explicitly authorized accounts.</li>
            </ul>
          </section>

          {/* 04. User Responsibilities and Prohibited Activities */}
          <section id="responsibilities" className="scroll-mt-24 rounded-2xl bg-[#10101a] border border-white/10 p-6 flex flex-col gap-3">
            <div className="flex items-center gap-2.5 text-white">
              <ShieldAlert className="w-5 h-5 text-purple-400 shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold">04. User Responsibilities and Prohibited Activities</h2>
            </div>
            <p>When using CINEVERSE, you agree to act lawfully and responsibly. You must not:</p>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-300">
              <li>Attempt to bypass authentication, Firestore security rules, or admin access controls.</li>
              <li>Scrape, crawl, flood, or disrupt the website, database, or hosting infrastructure through automated bots or abusive traffic.</li>
              <li>Attempt unauthorized uploads, tampering with catalog records, or modification of streaming links.</li>
              <li>Use CINEVERSE for any unlawful purpose or in violation of applicable local, national, or international laws.</li>
            </ul>
          </section>

          {/* 05. Movie Information, Posters and Metadata */}
          <section id="metadata" className="scroll-mt-24 rounded-2xl bg-[#10101a] border border-white/10 p-6 flex flex-col gap-3">
            <h2 className="text-lg sm:text-xl font-bold text-white">05. Movie Information, Posters and Metadata</h2>
            <p>
              Movie titles, descriptions, release years, genres, ratings, and poster or backdrop
              images displayed on CINEVERSE are provided for catalog discovery and informational
              purposes only. Poster images are served via Cloudinary URLs managed by site
              administrators.
            </p>
            <p>
              While we strive to keep catalog entries accurate and up to date, CINEVERSE does not
              warrant that all metadata, ratings, runtimes, or image displays are complete, current,
              or error-free.
            </p>
          </section>

          {/* 06. Third-Party Streaming Links (including TeraBox) */}
          <section id="streaming-links" className="scroll-mt-24 rounded-2xl bg-[#12121c] border border-purple-500/25 p-6 flex flex-col gap-3">
            <div className="flex items-center gap-2.5 text-white">
              <ExternalLink className="w-5 h-5 text-purple-400 shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold">06. Third-Party Streaming Links (including TeraBox)</h2>
            </div>
            <p>
              CINEVERSE may provide links to external third-party streaming or cloud-sharing
              platforms, including <strong className="text-white">TeraBox</strong> (such as{' '}
              <code className="text-purple-300 font-mono text-xs">terabox.com</code> or related domains),
              as well as other external video URLs configured for catalog titles.
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-300">
              <li>
                <strong className="text-white">Independent Platforms:</strong> Third-party platforms
                such as TeraBox operate independently from CINEVERSE under their own terms of
                service, technical rules, and privacy policies.
              </li>
              <li>
                <strong className="text-white">No Ownership or Hosting of Third-Party Media:</strong>{' '}
                CINEVERSE does not own, host, store, or control video files located on TeraBox or
                other external third-party servers.
              </li>
              <li>
                <strong className="text-white">External Behavior &amp; Prompts:</strong> Depending on
                your device, browser, or region, TeraBox or other external sites may show app
                prompts, sign-in requests, permission notices, or playback errors outside
                CINEVERSE&apos;s control. CINEVERSE never asks for your TeraBox password or OTP.
              </li>
            </ul>
          </section>

          {/* 07. External Websites and Third-Party Services */}
          <section id="external-services" className="scroll-mt-24 rounded-2xl bg-[#10101a] border border-white/10 p-6 flex flex-col gap-3">
            <div className="flex items-center gap-2.5 text-white">
              <Globe className="w-5 h-5 text-purple-400 shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold">07. External Websites and Third-Party Services</h2>
            </div>
            <p>
              CINEVERSE integrates infrastructure services such as Google Firebase (Authentication
              and Cloud Firestore) and Cloudinary (poster image hosting), and links out to external
              services such as TeraBox. When you follow an external link or interact with a
              third-party service, your use of that external website or application is governed
              strictly by its own terms and policies.
            </p>
            <p>
              CINEVERSE is not responsible for the content, availability, security, advertising, or
              practices of any external third-party website.
            </p>
          </section>

          {/* 08. Copyright and Intellectual Property */}
          <section id="copyright" className="scroll-mt-24 rounded-2xl bg-[#10101a] border border-white/10 p-6 flex flex-col gap-3">
            <div className="flex items-center gap-2.5 text-white">
              <Copyright className="w-5 h-5 text-purple-400 shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold">08. Copyright and Intellectual Property</h2>
            </div>
            <p>
              All movie titles, trademarks, logos, artwork, and audiovisual works referenced in the
              catalog belong to their respective copyright owners and rightsholders. CINEVERSE makes
              no claim of ownership or exclusive licensing over third-party films, television
              series, or externally hosted video content.
            </p>
            <p>
              The CINEVERSE interface design, source code, and site branding remain the property of
              CINEVERSE. If you are a copyright owner or authorized representative and believe any
              metadata, poster, or link listed on CINEVERSE should be reviewed or removed, please
              contact us using the email in Section 16 with relevant details.
            </p>
          </section>

          {/* 09. User Privacy and Data Protection */}
          <section id="privacy" className="scroll-mt-24 rounded-2xl bg-[#10101a] border border-white/10 p-6 flex flex-col gap-3">
            <div className="flex items-center gap-2.5 text-white">
              <ShieldCheck className="w-5 h-5 text-purple-400 shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold">09. User Privacy and Data Protection</h2>
            </div>
            <p>
              Your use of CINEVERSE is also subject to our{' '}
              <a
                href="/privacy-policy"
                onClick={handlePrivacyNavigation}
                className="text-purple-300 hover:text-purple-200 underline underline-offset-4 font-semibold"
              >
                Privacy Policy
              </a>
              , which explains how Google Sign-In, Firebase Authentication, Cloud Firestore, local
              browser storage, Cloudinary posters, and external TeraBox links handle user
              information.
            </p>
          </section>

          {/* 10. Account Suspension and Termination */}
          <section id="termination" className="scroll-mt-24 rounded-2xl bg-[#10101a] border border-white/10 p-6 flex flex-col gap-3">
            <div className="flex items-center gap-2.5 text-white">
              <Ban className="w-5 h-5 text-purple-400 shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold">10. Account Suspension and Termination</h2>
            </div>
            <p>
              You may stop using CINEVERSE or sign out of your account at any time. CINEVERSE
              reserves the right to restrict, suspend, or terminate access to account features or the
              website without prior notice if we reasonably determine that a user has violated these
              Terms, abused infrastructure, or attempted unauthorized access.
            </p>
          </section>

          {/* 11. Service Availability and Limitations */}
          <section id="availability" className="scroll-mt-24 rounded-2xl bg-[#10101a] border border-white/10 p-6 flex flex-col gap-3">
            <h2 className="text-lg sm:text-xl font-bold text-white">11. Service Availability and Limitations</h2>
            <p>
              CINEVERSE may update, modify, pause, or discontinue any part of the website, catalog
              entries, or linked playback sources at any time without prior notice. External links
              may change, expire, or become unavailable at the discretion of the third-party host.
            </p>
          </section>

          {/* 12. Disclaimer of Warranties */}
          <section id="warranties" className="scroll-mt-24 rounded-2xl bg-[#10101a] border border-white/10 p-6 flex flex-col gap-3">
            <div className="flex items-center gap-2.5 text-white">
              <AlertTriangle className="w-5 h-5 text-purple-400 shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold">12. Disclaimer of Warranties</h2>
            </div>
            <p>
              CINEVERSE is provided on an <strong className="text-white">&ldquo;AS IS&rdquo;</strong>{' '}
              and <strong className="text-white">&ldquo;AS AVAILABLE&rdquo;</strong> basis without
              warranties of any kind, either express or implied, including implied warranties of
              merchantability, fitness for a particular purpose, non-infringement, continuous
              uptime, or error-free playback through external links.
            </p>
          </section>

          {/* 13. Limitation of Liability */}
          <section id="liability" className="scroll-mt-24 rounded-2xl bg-[#10101a] border border-white/10 p-6 flex flex-col gap-3">
            <h2 className="text-lg sm:text-xl font-bold text-white">13. Limitation of Liability</h2>
            <p>
              To the maximum extent permitted by applicable law, CINEVERSE and its operators shall
              not be liable for any indirect, incidental, special, consequential, or punitive
              damages, or any loss of data, access, or profits arising out of your use of (or
              inability to use) CINEVERSE, external streaming links, or third-party services such as
              TeraBox.
            </p>
          </section>

          {/* 14. Changes to These Terms */}
          <section id="changes" className="scroll-mt-24 rounded-2xl bg-[#10101a] border border-white/10 p-6 flex flex-col gap-3">
            <h2 className="text-lg sm:text-xl font-bold text-white">14. Changes to These Terms</h2>
            <p>
              We may revise these Terms of Service from time to time to reflect updates to website
              features, legal requirements, or third-party integrations. When we make changes, we
              will update the &ldquo;Last Updated&rdquo; date at the top of this page. Your
              continued use of CINEVERSE after updates take effect constitutes acceptance of the
              revised Terms.
            </p>
          </section>

          {/* 15. Governing Law */}
          <section id="governing-law" className="scroll-mt-24 rounded-2xl bg-[#10101a] border border-white/10 p-6 flex flex-col gap-3">
            <h2 className="text-lg sm:text-xl font-bold text-white">15. Governing Law</h2>
            <p>
              These Terms of Service shall be governed by and construed in accordance with
              applicable laws, without regard to conflict-of-law principles. Any mandatory consumer
              protections applicable in your jurisdiction remain unaffected.
            </p>
          </section>

          {/* 16. Contact Information */}
          <section id="contact" className="scroll-mt-24 rounded-2xl bg-[#12121c] border border-purple-500/25 p-6 flex flex-col gap-3">
            <div className="flex items-center gap-2.5 text-white">
              <Mail className="w-5 h-5 text-purple-400 shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold">16. Contact Information</h2>
            </div>
            <p>
              If you have questions about these Terms of Service, content or link removal requests,
              or account inquiries, please contact CINEVERSE at{' '}
              <a
                href="mailto:novafx22007@gmail.com"
                className="text-purple-300 hover:text-purple-200 underline underline-offset-4 font-semibold"
              >
                novafx22007@gmail.com
              </a>
              .
            </p>
            <div className="pt-3 flex items-center gap-3 flex-wrap">
              <button
                type="button"
                onClick={onBackHome}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white font-bold text-xs sm:text-sm shadow-lg shadow-purple-600/25 transition-all"
              >
                Return to CINEVERSE Home
              </button>
            </div>
          </section>
        </article>
      </div>
    </div>
  );
};
