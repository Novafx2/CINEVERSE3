import React, { useState } from 'react';
import { Crown, Check, Sparkles, Film, Tv, ShieldCheck, ArrowLeft, Info } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface SubscriptionViewProps {
  onBackHome: () => void;
}

export const SubscriptionView: React.FC<SubscriptionViewProps> = ({ onBackHome }) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [selectedNoticePlan, setSelectedNoticePlan] = useState<string | null>(null);

  const plans = [
    {
      id: 'free',
      name: 'Free Discovery',
      price: '$0',
      period: 'Forever Free',
      description: 'Browse our entire curated catalog of movies, TV shows, trailers, and external watch links.',
      badge: 'Current Default',
      highlighted: false,
      features: [
        'Full movie & TV series catalog discovery',
        'Trailer previews and cast information',
        'Personal Watchlist & Continue Watching',
        'TeraBox & direct public watch links'
      ]
    },
    {
      id: 'plus',
      name: 'CINEVERSE Plus',
      price: billingCycle === 'monthly' ? '$4.99' : '$49.99',
      period: billingCycle === 'monthly' ? 'per month' : 'per year',
      description: 'Enhanced viewing experience with priority stream access and zero-interruption navigation.',
      badge: 'Most Popular',
      highlighted: true,
      features: [
        'Everything in Free Discovery',
        'Ad-free browsing & priority link speed',
        'High-bitrate 1080p / 4K stream preference',
        'Early access to newly curated collections'
      ]
    },
    {
      id: 'cinema',
      name: 'Cinema Club',
      price: billingCycle === 'monthly' ? '$9.99' : '$99.99',
      period: billingCycle === 'monthly' ? 'per month' : 'per year',
      description: 'Designed for cinephiles who want multi-device sync and exclusive curated spotlights.',
      badge: 'Premium UI Preview',
      highlighted: false,
      features: [
        'Everything in CINEVERSE Plus',
        'Multi-device Watchlist & progress sync',
        'Personalized genre collections',
        'Priority support & catalog requests'
      ]
    }
  ];

  return (
    <section className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 md:px-12 py-10 sm:py-14 flex flex-col gap-10">
      {/* Top Breadcrumb / Back */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <button
          type="button"
          onClick={onBackHome}
          className={`inline-flex items-center gap-2 text-xs font-semibold px-3.5 py-2 rounded-xl border transition-colors min-h-[40px] ${
            isLight
              ? 'bg-white border-black/10 text-slate-700 hover:text-slate-950 hover:border-black/25'
              : 'bg-white/5 border-white/10 text-[#B8B4BC] hover:text-white hover:border-white/25'
          }`}
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </button>

        <div
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[11px] font-semibold border ${
            isLight
              ? 'bg-rose-50 border-rose-200 text-[#C8102E]'
              : 'bg-[#E50935]/10 border-[#E50935]/30 text-[#F04478]'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Membership Plans Preview</span>
        </div>
      </div>

      {/* Header */}
      <div className="text-center max-w-2xl mx-auto flex flex-col items-center gap-4">
        <div className="w-12 h-12 rounded-2xl bg-[#E50935]/15 border border-[#E50935]/35 flex items-center justify-center text-[#E50935]">
          <Crown className="w-6 h-6" />
        </div>
        <h1
          className={`cine-section-heading text-4xl sm:text-5xl ${
            isLight ? 'text-slate-900' : 'text-white'
          }`}
        >
          CINEVERSE Subscriptions
        </h1>
        <p className={`text-sm sm:text-base leading-relaxed ${isLight ? 'text-slate-600' : 'text-[#B8B4BC]'}`}>
          Explore upcoming membership tiers designed for CINEVERSE viewers. All catalog discovery remains freely accessible right now.
        </p>

        {/* Billing Cycle Toggle (UI preview) */}
        <div
          className={`inline-flex items-center p-1 rounded-2xl border mt-2 ${
            isLight ? 'bg-white border-black/10' : 'bg-[#141017] border-white/10'
          }`}
        >
          <button
            type="button"
            onClick={() => setBillingCycle('monthly')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all min-h-[38px] ${
              billingCycle === 'monthly'
                ? 'bg-[#E50935] text-white shadow-sm'
                : isLight
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'text-[#B8B4BC] hover:text-white'
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle('annual')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all min-h-[38px] flex items-center gap-1.5 ${
              billingCycle === 'annual'
                ? 'bg-[#E50935] text-white shadow-sm'
                : isLight
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'text-[#B8B4BC] hover:text-white'
            }`}
          >
            <span>Annual</span>
            <span className="text-[10px] opacity-85">(Save 17%)</span>
          </button>
        </div>
      </div>

      {/* Preview Notice Banner (No backend / payment active yet) */}
      {selectedNoticePlan && (
        <div
          className={`p-4 rounded-2xl border flex items-start sm:items-center gap-3 text-xs sm:text-sm ${
            isLight
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-[#19151B] border-[#E50935]/35 text-slate-200'
          }`}
        >
          <Info className="w-5 h-5 text-[#E50935] shrink-0 mt-0.5 sm:mt-0" />
          <div className="flex-1">
            <strong className={isLight ? 'text-slate-950' : 'text-white'}>
              {selectedNoticePlan} — UI Preview Only:
            </strong>{' '}
            Online checkout and billing activation will be available in a future update. You can continue streaming and discovering movies for free today.
          </div>
          <button
            type="button"
            onClick={() => setSelectedNoticePlan(null)}
            className="text-xs font-semibold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Plans Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {plans.map(plan => (
          <div
            key={plan.id}
            className={`rounded-3xl p-6 sm:p-7 flex flex-col justify-between gap-6 border transition-all ${
              plan.highlighted
                ? isLight
                  ? 'bg-white border-[#E50935] shadow-xl shadow-rose-500/10'
                  : 'bg-[#19151B] border-[#E50935]/70 shadow-2xl shadow-[#E50935]/15'
                : isLight
                  ? 'bg-white border-black/10 shadow-sm'
                  : 'bg-[#141017] border-white/10'
            }`}
          >
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className={`text-lg font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  {plan.name}
                </h2>
                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                    plan.highlighted
                      ? 'bg-[#E50935]/15 text-[#E50935] border border-[#E50935]/30'
                      : isLight
                        ? 'bg-slate-100 text-slate-600'
                        : 'bg-white/5 text-[#B8B4BC]'
                  }`}
                >
                  {plan.badge}
                </span>
              </div>

              <div className="flex items-baseline gap-2">
                <span className={`text-4xl font-extrabold tabular-nums ${isLight ? 'text-slate-950' : 'text-white'}`}>
                  {plan.price}
                </span>
                <span className={`text-xs font-medium ${isLight ? 'text-slate-500' : 'text-[#B8B4BC]'}`}>
                  {plan.period}
                </span>
              </div>

              <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-600' : 'text-[#B8B4BC]'}`}>
                {plan.description}
              </p>

              <ul className="flex flex-col gap-2.5 pt-2">
                {plan.features.map(feature => (
                  <li
                    key={feature}
                    className={`flex items-start gap-2.5 text-xs ${isLight ? 'text-slate-700' : 'text-slate-200'}`}
                  >
                    <Check className="w-4 h-4 text-[#E50935] shrink-0 mt-0.5" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={() => {
                if (plan.id === 'free') {
                  onBackHome();
                } else {
                  setSelectedNoticePlan(plan.name);
                }
              }}
              className={`w-full min-h-[46px] rounded-xl text-xs font-bold uppercase tracking-wider transition-all ${
                plan.highlighted
                  ? 'cine-btn-primary text-white'
                  : isLight
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-900 border border-black/10'
                    : 'bg-white/5 hover:bg-white/10 text-white border border-white/15'
              }`}
            >
              {plan.id === 'free' ? 'Continue Free' : 'Preview Plan'}
            </button>
          </div>
        ))}
      </div>

      {/* Bottom Highlights */}
      <div
        className={`rounded-2xl p-5 sm:p-6 border grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs ${
          isLight
            ? 'bg-white border-black/10 text-slate-600'
            : 'bg-[#141017] border-white/10 text-[#B8B4BC]'
        }`}
      >
        <div className="flex items-center gap-3">
          <Film className="w-5 h-5 text-[#E50935] shrink-0" />
          <span>Full movie &amp; genre catalog unlocked for discovery</span>
        </div>
        <div className="flex items-center gap-3">
          <Tv className="w-5 h-5 text-[#E50935] shrink-0" />
          <span>Multi-season TV series with episode guides</span>
        </div>
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0" />
          <span>UI Preview — no billing or card details required</span>
        </div>
      </div>
    </section>
  );
};
