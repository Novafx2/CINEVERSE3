import React from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { CountryTvChannelsSection } from './CountryTvChannelsSection';

interface WorldCinemaTvDirectoryPageProps {
  onNavigateHome: () => void;
  onOpenAdminCountryTv?: () => void;
}

export const WorldCinemaTvDirectoryPage: React.FC<WorldCinemaTvDirectoryPageProps> = ({
  onNavigateHome,
  onOpenAdminCountryTv
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';

  return (
    <div
      className={`min-h-screen pb-16 transition-colors duration-300 ${
        isLight ? 'bg-transparent text-[#111216]' : 'bg-[#09090D] text-white'
      }`}
    >
      <div className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-3 sm:px-6 md:px-12 pt-4 pb-2">
        <nav
          aria-label="Breadcrumb"
          className={`flex items-center gap-2 text-xs ${
            isLight ? 'text-[#565B68]' : 'text-white/65'
          }`}
        >
          <button
            type="button"
            onClick={onNavigateHome}
            className={`transition-colors inline-flex items-center gap-1 min-h-[36px] ${
              isLight ? 'hover:text-[#111216]' : 'hover:text-white'
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Home</span>
          </button>
          <ChevronRight className={`w-3 h-3 ${isLight ? 'text-slate-400' : 'text-white/30'}`} />
          <span className={isLight ? 'text-[#565B68]' : 'text-white/70'}>World Cinema</span>
          <ChevronRight className={`w-3 h-3 ${isLight ? 'text-slate-400' : 'text-white/30'}`} />
          <span className={`font-semibold ${isLight ? 'text-[#6D28D9]' : 'text-[#A78BFA]'}`}>
            Country TV Channels
          </span>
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
