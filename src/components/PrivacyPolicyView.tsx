import React from 'react';
import {
  ArrowLeft,
  ShieldCheck,
  Lock,
  Database,
  Cookie,
  Image as ImageIcon,
  ExternalLink,
  UserCheck,
  Mail
} from 'lucide-react';

interface PrivacyPolicyViewProps {
  onBackHome: () => void;
  onOpenTeraBoxNotice?: () => void;
}

const SECTION_LINKS = [
  { id: 'overview', label: '01. Account & Google Sign-In' },
  { id: 'firestore', label: '02. Firestore Data Storage' },
  { id: 'cookies', label: '03. Sessions, Storage & Cookies' },
  { id: 'cloudinary', label: '04. Cloudinary Poster Media' },
  { id: 'third-party', label: '05. TeraBox & External Links' },
  { id: 'usage-sharing', label: '06. Data Usage & Sharing' },
  { id: 'security', label: '07. Data Security' },
  { id: 'rights', label: '08. Your Privacy Rights' },
  { id: 'contact', label: '09. Updates & Contact' }
];

export const PrivacyPolicyView: React.FC<PrivacyPolicyViewProps> = ({
  onBackHome,
  onOpenTeraBoxNotice
}) => {
  return (
    <div className="min-h-screen bg-[#09090D] text-white pb-20">
      {/* Subtle Ambient Crimson Backdrop */}
      <div className="relative overflow-hidden border-b border-white/10 bg-[#141017]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[42rem] h-[22rem] rounded-full bg-[#7C3AED]/15 blur-[120px]"
        />

        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 pt-8 sm:pt-10 pb-10 sm:pb-12 flex flex-col gap-6">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-white/5 hover:bg-[#7C3AED]/15 text-[#B8B4BC] hover:text-white border border-white/10 hover:border-[#7C3AED]/40 text-xs sm:text-sm font-semibold transition-colors"
            >
              <ArrowLeft className="w-4 h-4 text-[#A78BFA]" />
              <span>Back to Catalog</span>
            </button>

            <div className="flex items-center gap-2.5 text-xs text-[#B8B4BC] flex-wrap">
              <span>Effective December 2, 2026</span>
              <span aria-hidden="true">·</span>
              <span>Public Policy</span>
              <span aria-hidden="true">·</span>
              <span>No Sign-In Required</span>
            </div>
          </div>

          <div className="flex flex-col gap-3 max-w-3xl">
            <div className="flex items-center gap-2.5 text-xs font-semibold text-[#A78BFA] tracking-wide">
              <ShieldCheck className="w-4 h-4 text-[#7C3AED] shrink-0" />
              <span>CINEVERSE Legal &amp; Transparency</span>
            </div>
            <h1 className="cine-section-heading text-4xl sm:text-6xl text-white text-balance">
              Privacy Policy
            </h1>
            <p className="text-sm sm:text-base text-[#B8B4BC] leading-relaxed">
              This Privacy Policy explains accurately how CINEVERSE collects, stores, uses, and protects
              information when you browse our movie and TV catalog, sign in with Google via Firebase
              Authentication, save titles to your Watchlist, or follow external streaming links such as TeraBox.
            </p>
          </div>
        </div>
      </div>

      {/* Main Content Container */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 sm:pt-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Sticky Table of Contents (Desktop) / Compact Quick Nav (Mobile) */}
        <aside className="cine-card-glass lg:col-span-4 lg:sticky lg:top-24 rounded-2xl p-5 flex flex-col gap-3">
          <h2 className="text-xs font-bold text-white uppercase tracking-wider">
            On This Page
          </h2>
          <nav aria-label="Privacy policy sections" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5">
            {SECTION_LINKS.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className="px-3 py-2 rounded-lg text-xs text-[#B8B4BC] hover:text-white hover:bg-[#7C3AED]/15 transition-colors font-medium"
              >
                {item.label}
              </a>
            ))}
          </nav>

          {onOpenTeraBoxNotice && (
            <div className="pt-3 mt-1 border-t border-white/10">
              <button
                type="button"
                onClick={onOpenTeraBoxNotice}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#7C3AED]/15 hover:bg-[#7C3AED]/25 text-white border border-[#7C3AED]/35 text-xs font-semibold transition-colors text-center"
              >
                Read TeraBox Viewing Notice
              </button>
            </div>
          )}
        </aside>

        {/* Policy Body */}
        <article className="lg:col-span-8 flex flex-col gap-6 text-sm leading-relaxed text-[#B8B4BC]">
          {/* Quick Summary Strip */}
          <section className="cine-card-glass rounded-2xl p-6 flex flex-col gap-4">
            <h2 className="text-base sm:text-lg font-bold text-white">
              Summary of Our Actual Data Practices
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
              <div className="p-4 rounded-xl bg-[#141017] border border-white/10 flex flex-col gap-1.5">
                <span className="font-semibold text-white">Browsing Without Sign-In</span>
                <p className="text-[#B8B4BC] text-xs leading-relaxed">
                  You can browse published movies, TV series, genres, search results, and this Privacy Policy without creating an account or signing in.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#141017] border border-white/10 flex flex-col gap-1.5">
                <span className="font-semibold text-white">Optional Google Sign-In</span>
                <p className="text-[#B8B4BC] text-xs leading-relaxed">
                  Signing in via Google &amp; Firebase Auth is only needed to sync your Watchlist, save playback progress, or access authorized Admin tools.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#141017] border border-white/10 flex flex-col gap-1.5">
                <span className="font-semibold text-white">No Advertising Trackers</span>
                <p className="text-[#B8B4BC] text-xs leading-relaxed">
                  CINEVERSE does not sell personal information, run ad networks, or set third-party marketing cookies.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[#141017] border border-white/10 flex flex-col gap-1.5">
                <span className="font-semibold text-white">External TeraBox Links</span>
                <p className="text-[#B8B4BC] text-xs leading-relaxed">
                  TeraBox and other external video hosts operate independently under their own privacy policies and terms when you leave CINEVERSE.
                </p>
              </div>
            </div>
          </section>

          {/* 01. Google Sign-In & Firebase Authentication */}
          <section id="overview" className="scroll-mt-24 rounded-2xl bg-[#141017] border border-white/10 p-6 flex flex-col gap-3">
            <div className="flex items-center gap-2.5 text-white">
              <UserCheck className="w-5 h-5 text-[#7C3AED] shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold">
                01. Account Information, Google Sign-In &amp; Firebase Authentication
              </h2>
            </div>
            <p>
              CINEVERSE uses <strong className="text-white">Firebase Authentication</strong> with{' '}
              <strong className="text-white">Google Sign-In</strong> (popup OAuth via Google) to authenticate members and administrators. We do not collect standalone account passwords, payment card details, or home addresses.
            </p>
            <p>When you choose to sign in with Google, Firebase Authentication supplies CINEVERSE with the basic profile fields from your Google account:</p>
            <ul className="list-disc pl-5 space-y-1.5 text-[#B8B4BC]">
              <li>
                <strong className="text-white">Firebase User ID (UID):</strong> A unique technical identifier used to isolate your personal data in our database.
              </li>
              <li>
                <strong className="text-white">Display Name &amp; Email Address:</strong> Shown in the navigation bar and your Profile page, and used to verify authorized administrator privileges.
              </li>
              <li>
                <strong className="text-white">Profile Photo URL:</strong> Used solely to render your avatar in the CINEVERSE interface if provided by Google.
              </li>
            </ul>
          </section>

          {/* 02. Cloud Firestore Data Storage */}
          <section id="firestore" className="scroll-mt-24 rounded-2xl bg-[#141017] border border-white/10 p-6 flex flex-col gap-3">
            <div className="flex items-center gap-2.5 text-white">
              <Database className="w-5 h-5 text-[#A78BFA] shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold">
                02. Cloud Firestore Data Storage
              </h2>
            </div>
            <p>
              CINEVERSE stores application and account records in <strong className="text-white">Google Cloud Firestore</strong>. Only the following collections and fields are written:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-[#B8B4BC]">
              <li>
                <strong className="text-white">User Profiles:</strong> For signed-in accounts, stores your UID, name, email, avatar URL, assigned role (<code className="text-[#A78BFA] font-mono text-xs">member</code> or <code className="text-[#A78BFA] font-mono text-xs">admin</code>), and last profile update timestamp.
              </li>
              <li>
                <strong className="text-white">Personal Watchlist:</strong> Stores the catalog IDs of movies or series you bookmark along with the date added.
              </li>
              <li>
                <strong className="text-white">Continue Watching Progress:</strong> When playing supported direct video streams while signed in, saves the title ID, current playback position in seconds, total duration, and update timestamp. Once playback exceeds 95% completion, that progress entry is automatically removed.
              </li>
              <li>
                <strong className="text-white">Catalog &amp; Streaming Configuration:</strong> Public movie/series metadata, Cloudinary image URLs, and administrator-configured streaming links (managed exclusively by verified administrators).
              </li>
            </ul>
          </section>

          {/* 03. Sessions, Local Storage, Push Notifications & Cookies */}
          <section id="cookies" className="scroll-mt-24 rounded-2xl bg-[#141017] border border-white/10 p-6 flex flex-col gap-3">
            <div className="flex items-center gap-2.5 text-white">
              <Cookie className="w-5 h-5 text-[#A78BFA] shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold">
                03. Browser Storage, Push Notifications &amp; Cookies
              </h2>
            </div>
            <p>
              CINEVERSE aims to keep client-side storage minimal and strictly functional:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-[#B8B4BC]">
              <li>
                <strong className="text-white">No First-Party Advertising Cookies:</strong> CINEVERSE application code does not create tracking, analytics, or advertising cookies. Cookie preferences allow you to accept or reject optional local viewing/notification preference flags independently.
              </li>
              <li>
                <strong className="text-white">Optional Web Push Notifications (FCM):</strong> CINEVERSE only requests browser notification permission when you explicitly click &quot;Enable Notifications&quot; or subscribe from the Notification Bell menu. If subscribed, a random install identifier, selected content categories, and your browser&apos;s Firebase Cloud Messaging (FCM) token are saved so release alerts can be delivered. You can unsubscribe anytime in one click via the Notification Bell menu, Profile preferences, or browser site settings.
              </li>
              <li>
                <strong className="text-white">Firebase Authentication Session Persistence:</strong> The Firebase Auth SDK stores authentication tokens in browser storage (such as IndexedDB or <code className="text-[#A78BFA] font-mono text-xs">localStorage</code>) so you remain signed in across reloads until you click Sign Out or clear site data.
              </li>
              <li>
                <strong className="text-white">Welcome Notice &amp; Consent Preferences:</strong> Preference flags (such as <code className="text-[#A78BFA] font-mono text-xs">cineverse_welcome_notice_dismissed_v1</code> and <code className="text-[#A78BFA] font-mono text-xs">cineverse_cookie_consent_v1</code>) are saved locally so dismissed dialogs do not repeat unexpectedly.
              </li>
              <li>
                <strong className="text-white">Third-Party Authentication Cookies:</strong> During Google Sign-In popups, Google sets and reads cookies necessary to authenticate your Google account under Google&apos;s own Privacy Policy.
              </li>
            </ul>
          </section>

          {/* 04. Cloudinary Poster & Backdrop Uploads */}
          <section id="cloudinary" className="scroll-mt-24 rounded-2xl bg-[#141017] border border-white/10 p-6 flex flex-col gap-3">
            <div className="flex items-center gap-2.5 text-white">
              <ImageIcon className="w-5 h-5 text-[#A78BFA] shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold">
                04. Cloudinary Poster &amp; Backdrop Images
              </h2>
            </div>
            <p>
              CINEVERSE uses <strong className="text-white">Cloudinary</strong> to host movie posters and backdrop images displayed in our catalog.
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-[#B8B4BC]">
              <li>
                <strong className="text-white">Public Visitors:</strong> Public users never upload files to Cloudinary. When browsing CINEVERSE, your browser loads the saved HTTPS poster URLs from Cloudinary&apos;s CDN (<code className="text-[#A78BFA] font-mono text-xs">res.cloudinary.com</code>) with <code className="text-[#A78BFA] font-mono text-xs">no-referrer</code> headers enabled.
              </li>
              <li>
                <strong className="text-white">Authorized Administrators Only:</strong> Poster and backdrop uploads are restricted to verified administrators in the Admin Panel. Uploaded JPG, JPEG, PNG, or WebP files (up to 5 MB) are sent directly over HTTPS to Cloudinary via an unsigned upload preset, and no Cloudinary API secret is stored or exposed in browser code.
              </li>
            </ul>
          </section>

          {/* 05. External Streaming Links (TeraBox) */}
          <section id="third-party" className="scroll-mt-24 rounded-2xl bg-[#141017] border border-white/10 p-6 flex flex-col gap-3">
            <div className="flex items-center gap-2.5 text-white">
              <ExternalLink className="w-5 h-5 text-[#A78BFA] shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold">
                05. External Streaming Links &amp; Third-Party Services (TeraBox)
              </h2>
            </div>
            <p>
              Many titles on CINEVERSE point to external sharing or streaming links—most commonly <strong className="text-white">TeraBox</strong> (such as <code className="text-[#A78BFA] font-mono text-xs">terabox.com</code> or <code className="text-[#A78BFA] font-mono text-xs">1024terabox.com</code>)—or external video URLs configured by an administrator.
            </p>
            <p>
              When you choose to watch a title hosted on TeraBox or another external site, CINEVERSE redirects or opens that third-party service outside our platform:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-[#B8B4BC]">
              <li>
                TeraBox and any external media providers are independent third-party services governed by their <strong className="text-white">own Terms of Service and Privacy Policies</strong>, not this policy.
              </li>
              <li>
                Those services may log standard network requests (such as your IP address, browser user agent, or cookies) or ask you to sign in on their official app or website.
              </li>
              <li>
                CINEVERSE has no access to your TeraBox account credentials, OTP codes, or activity inside TeraBox, and will never ask you for your TeraBox password or verification code.
              </li>
            </ul>
          </section>

          {/* 06. Data Usage & Sharing */}
          <section id="usage-sharing" className="scroll-mt-24 rounded-2xl bg-[#141017] border border-white/10 p-6 flex flex-col gap-3">
            <h2 className="text-lg sm:text-xl font-bold text-white">
              06. How We Use &amp; Share Information
            </h2>
            <p>We use collected information strictly to operate CINEVERSE features:</p>
            <ul className="list-disc pl-5 space-y-1.5 text-[#B8B4BC]">
              <li>Authenticating your account via Google Sign-In and recognizing your member or administrator role.</li>
              <li>Syncing your personal Watchlist and Continue Watching progress across sessions.</li>
              <li>Delivering published movie/series metadata, posters, and streaming links.</li>
              <li>Protecting the catalog and administrative tools against unauthorized modifications.</li>
            </ul>
            <p>
              <strong className="text-white">Data Sharing:</strong> We do not sell, rent, or trade your personal information. Data is processed only by the core infrastructure providers needed to run the site—<strong className="text-white">Google / Firebase</strong> (Authentication and Cloud Firestore) and <strong className="text-white">Cloudinary</strong> (catalog image delivery)—or when you intentionally click out to an external provider like <strong className="text-white">TeraBox</strong>. We may disclose data only if legally required by applicable law.
            </p>
          </section>

          {/* 07. Data Security */}
          <section id="security" className="scroll-mt-24 rounded-2xl bg-[#141017] border border-white/10 p-6 flex flex-col gap-3">
            <div className="flex items-center gap-2.5 text-white">
              <Lock className="w-5 h-5 text-[#A78BFA] shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold">
                07. Data Security &amp; Access Controls
              </h2>
            </div>
            <p>CINEVERSE applies layered technical safeguards to protect account and catalog data:</p>
            <ul className="list-disc pl-5 space-y-1.5 text-[#B8B4BC]">
              <li>
                <strong className="text-white">Encrypted Transport:</strong> All communication with Firebase Authentication, Cloud Firestore, and Cloudinary takes place over HTTPS/TLS.
              </li>
              <li>
                <strong className="text-white">Firestore Security Rules:</strong> Our database uses a default-deny catch-all rule. Access to user profiles, Watchlist items, and playback progress is strictly limited to the signed-in owner (<code className="text-[#A78BFA] font-mono text-xs">request.auth.uid == userId</code>) or verified administrators.
              </li>
              <li>
                <strong className="text-white">Admin Isolation:</strong> Creating, editing, or deleting catalog records, streaming URLs, and draft titles is restricted to verified administrator accounts.
              </li>
            </ul>
            <p className="text-xs text-slate-400">
              While we enforce strict access controls, no internet transmission or cloud system can guarantee absolute security. Always safeguard your Google account credentials.
            </p>
          </section>

          {/* 08. User Privacy Rights */}
          <section id="rights" className="scroll-mt-24 rounded-2xl bg-[#141017] border border-white/10 p-6 flex flex-col gap-3">
            <h2 className="text-lg sm:text-xl font-bold text-white">
              08. Your Privacy Rights &amp; Controls
            </h2>
            <p>Depending on your location and applicable privacy laws, you have direct control over your information on CINEVERSE:</p>
            <ul className="list-disc pl-5 space-y-1.5 text-[#B8B4BC]">
              <li>
                <strong className="text-white">Use Without an Account:</strong> You may explore the entire public movie/series catalog without signing in.
              </li>
              <li>
                <strong className="text-white">Access &amp; Review:</strong> Sign in and open your Profile or Watchlist pages to view your stored name, email, avatar, saved titles, and watch progress.
              </li>
              <li>
                <strong className="text-white">Remove Watchlist &amp; Local Data:</strong> Click any bookmarked title to delete it from your Firestore Watchlist immediately, click <strong className="text-white">Sign Out</strong> to end your session, and clear browser storage to remove cached Firebase tokens and local UI preferences.
              </li>
              <li>
                <strong className="text-white">Revoke Google Access:</strong> You can disconnect CINEVERSE at any time via your Google Account&apos;s Third-Party Apps &amp; Services settings.
              </li>
              <li>
                <strong className="text-white">Account Data Deletion:</strong> Contact the site administrator below to request permanent deletion of your Firestore user profile document and associated subcollections.
              </li>
            </ul>
          </section>

          {/* 09. Policy Updates & Contact */}
          <section id="contact" className="scroll-mt-24 cine-card-glass rounded-2xl p-6 flex flex-col gap-3">
            <div className="flex items-center gap-2.5 text-white">
              <Mail className="w-5 h-5 text-[#A78BFA] shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold">
                09. Updates to This Policy &amp; Contact
              </h2>
            </div>
            <p>
              We may update this Privacy Policy whenever we change how CINEVERSE handles authentication, storage, or third-party integrations. The effective date at the top of this page reflects the latest revision.
            </p>
            <p>
              If you have privacy questions, data access inquiries, or a request to remove your stored user record from Firestore, please contact the CINEVERSE administrator at{' '}
              <a
                href="mailto:novafx22007@gmail.com"
                className="text-[#A78BFA] hover:text-violet-200 underline underline-offset-4 font-semibold"
              >
                novafx22007@gmail.com
              </a>
              .
            </p>
            <div className="pt-3 flex items-center gap-3 flex-wrap">
              <button
                type="button"
                onClick={onBackHome}
                className="cine-btn-primary px-5 py-2.5 rounded-xl text-white font-bold text-xs sm:text-sm transition-all"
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
