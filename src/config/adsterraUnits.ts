import type { AdsterraSettings } from '../services/appSettingsService';

export type AdsterraUnitId =
  | 'banner_320x50'
  | 'native_banner'
  | 'banner_300x250'
  | 'banner_468x60'
  | 'banner_160x600'
  | 'banner_728x90';

export type AdsterraCategory = 'mobile' | 'desktop' | 'native';

export interface AdsterraUnitDefinition {
  readonly id: AdsterraUnitId;
  readonly key: string;
  readonly name: string;
  readonly dimensionsLabel: string;
  readonly format: 'iframe' | 'native';
  readonly width?: number;
  readonly height?: number;
  readonly scriptSrc: string;
  readonly containerId?: string;
  readonly category: AdsterraCategory;
  readonly categorySettingKey: keyof Pick<
    AdsterraSettings,
    'adsterraMobileEnabled' | 'adsterraDesktopEnabled' | 'adsterraNativeEnabled'
  >;
  readonly settingKey: keyof Pick<
    AdsterraSettings,
    | 'adsterraBanner320x50'
    | 'adsterraNativeBanner'
    | 'adsterraBanner300x250'
    | 'adsterraBanner468x60'
    | 'adsterraBanner160x600'
    | 'adsterraBanner728x90'
  >;
  readonly placementLabel: string;
  readonly visibilityNote: string;
  readonly previewRoute: string;
}

export const ADSTERRA_UNITS: Record<AdsterraUnitId, AdsterraUnitDefinition> = {
  banner_320x50: {
    id: 'banner_320x50',
    key: '9f97044afba4346f34e6e19f033f9791',
    name: 'Banner 320x50 — Mobile',
    dimensionsLabel: '320×50',
    format: 'iframe',
    width: 320,
    height: 50,
    scriptSrc: 'https://bancadeltempoidea.org/22/9f97044afba4346f34e6e19f033f9791',
    category: 'mobile',
    categorySettingKey: 'adsterraMobileEnabled',
    settingKey: 'adsterraBanner320x50',
    placementLabel: 'Homepage · After Trending Now (Mobile)',
    visibilityNote: 'Mobile viewports only (< 768px). Zero horizontal scroll.',
    previewRoute: '/'
  },
  native_banner: {
    id: 'native_banner',
    key: '77b4ab4b1b7074c659ba9dfc6c7f4e5d',
    name: 'Native Banner',
    dimensionsLabel: 'Responsive Native',
    format: 'native',
    scriptSrc: 'https://bancadeltempoidea.org/21/77b4ab4b1b7074c659ba9dfc6c7f4e5d',
    containerId: 'container-77b4ab4b1b7074c659ba9dfc6c7f4e5d',
    category: 'native',
    categorySettingKey: 'adsterraNativeEnabled',
    settingKey: 'adsterraNativeBanner',
    placementLabel: 'Homepage · Between New Releases & Categories',
    visibilityNote: 'Responsive width across mobile and desktop browsing.',
    previewRoute: '/'
  },
  banner_300x250: {
    id: 'banner_300x250',
    key: '4fd89f1abd9da646915a76ac8c67c06f',
    name: 'Banner 300x250 — Medium Rectangle',
    dimensionsLabel: '300×250',
    format: 'iframe',
    width: 300,
    height: 250,
    scriptSrc: 'https://bancadeltempoidea.org/22/4fd89f1abd9da646915a76ac8c67c06f',
    category: 'desktop',
    categorySettingKey: 'adsterraDesktopEnabled',
    settingKey: 'adsterraBanner300x250',
    placementLabel: 'Movie Details Page · Below Info & Above More Like This (Mobile & Desktop)',
    visibilityNote: 'Display banner shown on both mobile and desktop below movie metadata/tabs (scales proportionally on narrow phones); never covers hero or controls.',
    previewRoute: '/movie/*'
  },
  banner_468x60: {
    id: 'banner_468x60',
    key: 'c3ed677c2207804347867936f970ae10',
    name: 'Banner 468x60 — Classic Banner',
    dimensionsLabel: '468×60',
    format: 'iframe',
    width: 468,
    height: 60,
    scriptSrc: 'https://bancadeltempoidea.org/22/c3ed677c2207804347867936f970ae10',
    category: 'desktop',
    categorySettingKey: 'adsterraDesktopEnabled',
    settingKey: 'adsterraBanner468x60',
    placementLabel: 'Homepage · After Editor’s Picks (Desktop)',
    visibilityNote: 'Hidden on narrow mobile viewports; shown when width >= 768px.',
    previewRoute: '/'
  },
  banner_160x600: {
    id: 'banner_160x600',
    key: 'e684064db723580eea25c3b14c63cc27',
    name: 'Banner 160x600 — Wide Skyscraper',
    dimensionsLabel: '160×600',
    format: 'iframe',
    width: 160,
    height: 600,
    scriptSrc: 'https://bancadeltempoidea.org/22/e684064db723580eea25c3b14c63cc27',
    category: 'desktop',
    categorySettingKey: 'adsterraDesktopEnabled',
    settingKey: 'adsterraBanner160x600',
    placementLabel: 'Desktop Sidebar · Expanded Rail Only',
    visibilityNote: 'Desktop expanded sidebar only (>= 1024px). Hidden when collapsed or on mobile.',
    previewRoute: 'Global Desktop Sidebar'
  },
  banner_728x90: {
    id: 'banner_728x90',
    key: 'a93d6d87123d861ae6c5d066e7bcdbd8',
    name: 'Banner 728x90 — Leaderboard',
    dimensionsLabel: '728×90',
    format: 'iframe',
    width: 728,
    height: 90,
    scriptSrc: 'https://bancadeltempoidea.org/22/a93d6d87123d861ae6c5d066e7bcdbd8',
    category: 'desktop',
    categorySettingKey: 'adsterraDesktopEnabled',
    settingKey: 'adsterraBanner728x90',
    placementLabel: 'Homepage · After Trending Now (Desktop)',
    visibilityNote: 'Wide desktop viewports only (>= 1024px). Hidden on smaller screens.',
    previewRoute: '/'
  }
};

export const ADSTERRA_UNIT_LIST: ReadonlyArray<AdsterraUnitDefinition> = [
  ADSTERRA_UNITS.banner_320x50,
  ADSTERRA_UNITS.native_banner,
  ADSTERRA_UNITS.banner_300x250,
  ADSTERRA_UNITS.banner_468x60,
  ADSTERRA_UNITS.banner_160x600,
  ADSTERRA_UNITS.banner_728x90
];
