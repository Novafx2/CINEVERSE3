import React from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { CountryTvChannelsSection } from './CountryTvChannelsSection';

interface WorldCinemaTvDirectoryPageProps {
  onNavigateHome: () => void;
  onOpenAdminCountryTv?: () => void;
}

export const WorldCinemaTvDirectoryPage: React.FC<WorldCinemaTvDirectoryPageProps> = ({
  onNavigateHome,
  onOpenAdminCountryTv
}) => {
  return (
    <div className="min-h-screen bg-[#030917] text-white pb-16">
      <div className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-3 sm:px-6 md:px-12 pt-4 pb-2">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-sky-200/75">
          <button
            type="button"
            onClick={onNavigateHome}
            className="hover:text-white transition-colors inline-flex items-center gap-1 min-h-[36px]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Home</span>
          </button>
          <ChevronRight className="w-3 h-3 text-white/30" />
          <span className="text-sky-200/80">World Cinema</span>
          <ChevronRight className="w-3 h-3 text-white/30" />
          <span className="text-sky-400 font-semibold">Country TV Channels</span>
        </nav>
      </div>

      <div className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-3 sm:px-6 md:px-12 pt-2">
        <CountryTvChannelsSection
          mode="worldwide"
          onOpenAdminCountryTv={onOpenAdminCountryTv}
        />
      </div>
    </div>
  );
};
