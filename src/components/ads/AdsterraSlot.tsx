import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ADSTERRA_UNITS,
  type AdsterraUnitDefinition,
  type AdsterraUnitId
} from '../../config/adsterraUnits';
import {
  DEFAULT_APP_SETTINGS,
  type AppSettings,
  subscribeAppSettings
} from '../../services/appSettingsService';
import { useTheme } from '../../context/ThemeContext';

const NATIVE_SCRIPT_ATTR = 'data-adsterra-native';
const NATIVE_UNIT = ADSTERRA_UNITS.native_banner;

/** Tracks whether the single allowed native container is currently mounted in the DOM. */
let activeNativeContainerOwner: symbol | null = null;

/** Strictly blocks ad rendering on all video playback and Admin CMS routes. */
export function isBlockedAdsterraRoute(pathname: string): boolean {
  const path = (pathname || '').toLowerCase();
  return (
    path === '/watch' ||
    path.startsWith('/watch/') ||
    path === '/after-dark/watch' ||
    path.startsWith('/after-dark/watch/') ||
    path === '/admin' ||
    path.startsWith('/admin/')
  );
}

/**
 * Builds an isolated HTML document for a hardcoded Adsterra iframe unit so
 * concurrent banners never clobber global window.atOptions or overwrite React DOM.
 * Reports external script load failures back via postMessage without requiring
 * same-origin access to the parent window.
 */
function buildAdsterraIframeSrcDoc(unit: AdsterraUnitDefinition): string {
  const width = unit.width ?? 300;
  const height = unit.height ?? 250;
  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<style>',
    'html,body{margin:0;padding:0;overflow:hidden;background:transparent;width:100%;height:100%;display:flex;align-items:center;justify-content:center;}',
    '</style>',
    '</head>',
    '<body>',
    '<script>',
    `atOptions = {'key':'${unit.key}','format':'iframe','height':${height},'width':${width},'params':{}};`,
    '</script>',
    `<script data-cfasync="false" src="${unit.scriptSrc}" onerror="try{window.parent.postMessage({type:'cineverse-adsterra-script-error',key:'${unit.key}'},'*');}catch(e){}"></script>`,
    '</body>',
    '</html>'
  ].join('');
}

interface AdsterraSlotProps {
  unitId: AdsterraUnitId;
  className?: string;
  /** Responsive display class (e.g. "flex md:hidden" or "hidden lg:flex"). Defaults to "flex". */
  visibilityClassName?: string;
  /** Extra route-level block flag (e.g., player/overlay open). */
  isBlockedRoute?: boolean;
  /** Defer iframe load until near viewport. Defaults to true. */
  lazy?: boolean;
  /** Show compact "Advertisement" label above slot when active. Defaults to true. */
  showLabel?: boolean;
}

const AdsterraNativeSlot: React.FC<{
  unit: AdsterraUnitDefinition;
  className?: string;
  showLabel: boolean;
}> = ({ unit, className = '', showLabel }) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const ownerToken = useRef<symbol>(Symbol('adsterra-native-slot'));
  const [canOwnContainer, setCanOwnContainer] = useState(false);

  useEffect(() => {
    const token = ownerToken.current;
    const containerId = unit.containerId || '';
    if (!containerId) return;

    // Prevent duplicate container IDs if multiple views briefly coexist.
    if (
      activeNativeContainerOwner !== null &&
      activeNativeContainerOwner !== token
    ) {
      return;
    }

    activeNativeContainerOwner = token;
    setCanOwnContainer(true);

    return () => {
      if (activeNativeContainerOwner === token) {
        activeNativeContainerOwner = null;
      }
    };
  }, [unit.containerId]);

  useEffect(() => {
    if (!canOwnContainer || !unit.containerId) return;

    const existingScript = document.querySelector(
      `script[${NATIVE_SCRIPT_ATTR}="${unit.key}"]`
    );
    if (existingScript) {
      return;
    }

    const containerEl = document.getElementById(unit.containerId);
    if (!containerEl) return;

    try {
      const script = document.createElement('script');
      script.async = true;
      script.setAttribute('data-cfasync', 'false');
      script.setAttribute('fetchpriority', 'high');
      script.setAttribute(NATIVE_SCRIPT_ATTR, unit.key);
      script.src = unit.scriptSrc;
      script.onerror = () => {
        // Silently ignore ad-blocker / network errors without crashing the page.
      };
      containerEl.parentNode?.insertBefore(script, containerEl);
    } catch {
      // Never break browsing experience if ad script injection fails.
    }
  }, [canOwnContainer, unit.containerId, unit.key, unit.scriptSrc]);

  if (!canOwnContainer || !unit.containerId) return null;

  return (
    <aside
      aria-label="Advertisement"
      data-adsterra-unit={unit.id}
      className={`w-full flex flex-col items-center justify-center overflow-x-clip ${className}`}
    >
      <div
        className={`w-full rounded-2xl border px-3 py-3 sm:px-5 sm:py-4 transition-colors ${
          isLight
            ? 'bg-white/75 border-slate-200/80'
            : 'bg-white/[0.025] border-white/[0.08]'
        }`}
      >
        {showLabel && (
          <div
            className={`text-[10px] font-semibold uppercase tracking-[0.14em] mb-2 text-center select-none ${
              isLight ? 'text-slate-500' : 'text-white/40'
            }`}
          >
            Advertisement
          </div>
        )}
        <div
          id={unit.containerId}
          className="w-full min-w-0 flex justify-center overflow-hidden"
        />
      </div>
    </aside>
  );
};

const AdsterraIframeSlot: React.FC<{
  unit: AdsterraUnitDefinition;
  className?: string;
  visibilityClassName: string;
  lazy: boolean;
  showLabel: boolean;
}> = ({ unit, className = '', visibilityClassName, lazy, showLabel }) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const hostRef = useRef<HTMLElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [shouldLoad, setShouldLoad] = useState(!lazy);
  const [failed, setFailed] = useState(false);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    if (!lazy || shouldLoad) return;
    const node = hostRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setShouldLoad(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: '250px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [lazy, shouldLoad]);

  // Measure available container width and scale proportionally (never > 1) so fixed-width
  // banners never clip or introduce horizontal scrolling on narrow phones/tablets/laptops.
  useEffect(() => {
    const node = hostRef.current;
    const bannerWidth = unit.width ?? 0;
    if (!node || !bannerWidth) return;

    const updateScale = () => {
      const availableWidth = node.clientWidth;
      if (availableWidth <= 0) return;
      // Reserve 2px for the outer 1px border on each side.
      const usableWidth = Math.max(0, availableWidth - 2);
      const nextScale = Math.min(1, usableWidth / bannerWidth);
      setScale((prev) => (Math.abs(prev - nextScale) > 0.002 ? nextScale : prev));
    };

    updateScale();

    if (typeof ResizeObserver !== 'undefined') {
      const resizeObserver = new ResizeObserver(updateScale);
      resizeObserver.observe(node);
      return () => resizeObserver.disconnect();
    }

    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, [unit.width]);

  // Collapse cleanly if the sandboxed frame reports an external script load error.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleMessage = (event: MessageEvent) => {
      const iframeWindow = iframeRef.current?.contentWindow;
      if (!iframeWindow || event.source !== iframeWindow) return;
      const data = event.data as { type?: unknown; key?: unknown } | null;
      if (
        data &&
        data.type === 'cineverse-adsterra-script-error' &&
        data.key === unit.key
      ) {
        setFailed(true);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [unit.key]);

  const srcDoc = useMemo(() => buildAdsterraIframeSrcDoc(unit), [unit]);

  if (failed || !unit.width || !unit.height) return null;

  const scaledWidth = Math.max(0, Math.floor(unit.width * scale));
  const scaledHeight = Math.max(0, Math.floor(unit.height * scale));

  return (
    <aside
      ref={hostRef}
      aria-label="Advertisement"
      data-adsterra-unit={unit.id}
      className={`${visibilityClassName} w-full flex-col items-center justify-center max-w-full overflow-hidden ${className}`}
    >
      {showLabel && (
        <span
          className={`text-[10px] font-semibold uppercase tracking-[0.14em] mb-1.5 select-none ${
            isLight ? 'text-slate-500' : 'text-white/40'
          }`}
        >
          Advertisement
        </span>
      )}
      <div
        className={`relative rounded-xl overflow-hidden border box-content ${
          isLight
            ? 'bg-white/70 border-slate-200/80'
            : 'bg-white/[0.025] border-white/[0.08]'
        }`}
        style={{ width: `${scaledWidth}px`, height: `${scaledHeight}px` }}
      >
        {shouldLoad && (
          <iframe
            ref={iframeRef}
            title={`Advertisement — ${unit.name}`}
            srcDoc={srcDoc}
            width={unit.width}
            height={unit.height}
            loading={lazy ? 'lazy' : 'eager'}
            scrolling="no"
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms"
            onError={() => setFailed(true)}
            className="border-0 block max-w-none origin-top-left overflow-hidden bg-transparent"
            style={scale < 1 ? { transform: `scale(${scale})` } : undefined}
          />
        )}
      </div>
    </aside>
  );
};

export const AdsterraSlot: React.FC<AdsterraSlotProps> = ({
  unitId,
  className = '',
  visibilityClassName = 'flex',
  isBlockedRoute = false,
  lazy = true,
  showLabel = true
}) => {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );

  useEffect(() => {
    const unsubscribe = subscribeAppSettings((next) => {
      setSettings(next);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncPath = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', syncPath);
    return () => window.removeEventListener('popstate', syncPath);
  }, []);

  const currentPath =
    typeof window !== 'undefined' ? window.location.pathname : pathname;

  if (isBlockedRoute || isBlockedAdsterraRoute(currentPath)) {
    return null;
  }

  const unit = ADSTERRA_UNITS[unitId];
  if (!unit) return null;

  const isMasterEnabled = settings.adsterraEnabled === true;
  const isCategoryEnabled = settings[unit.categorySettingKey] === true;
  const isUnitEnabled = settings[unit.settingKey] === true;

  if (!isMasterEnabled || !isCategoryEnabled || !isUnitEnabled) {
    return null;
  }

  if (unit.format === 'native') {
    return (
      <AdsterraNativeSlot
        unit={NATIVE_UNIT}
        className={className}
        showLabel={showLabel}
      />
    );
  }

  return (
    <AdsterraIframeSlot
      unit={unit}
      className={className}
      visibilityClassName={visibilityClassName}
      lazy={lazy}
      showLabel={showLabel}
    />
  );
};
