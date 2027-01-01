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
const IFRAME_MSG_TYPE = 'cineverse-adsterra-status';
const IFRAME_POST_LOAD_GRACE_MS = 5000;
const IFRAME_HARD_TIMEOUT_MS = 12000;
const NATIVE_POST_LOAD_GRACE_MS = 6000;
const NATIVE_HARD_TIMEOUT_MS = 15000;

type SlotLoadStatus = 'loading' | 'loaded' | 'empty' | 'error';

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

/** Checks if a DOM container holds actual rendered ad content (not just whitespace/scripts). */
function hasVisibleAdMarkup(root: Element | null | undefined): boolean {
  if (!root) return false;
  for (let i = 0; i < root.children.length; i += 1) {
    const el = root.children[i];
    const tag = el.tagName.toLowerCase();
    if (tag === 'script' || tag === 'style' || tag === 'meta' || tag === 'link') {
      continue;
    }
    if (
      tag === 'iframe' ||
      tag === 'img' ||
      tag === 'ins' ||
      tag === 'a' ||
      tag === 'canvas' ||
      tag === 'video' ||
      tag === 'object' ||
      tag === 'embed'
    ) {
      return true;
    }
    if (el.children.length > 0 || (el.textContent && el.textContent.trim().length > 0)) {
      return true;
    }
  }
  return false;
}

/**
 * Builds an isolated HTML document for a hardcoded Adsterra iframe unit so
 * concurrent banners never clobber global window.atOptions or overwrite React DOM.
 * Reports load/fill/error state back via postMessage without requiring same-origin
 * access to the parent window.
 */
function buildAdsterraIframeSrcDoc(
  key: string,
  scriptSrc: string,
  width: number,
  height: number
): string {
  const safeKey = JSON.stringify(key);
  const safeSrc = JSON.stringify(scriptSrc);
  const safeMsgType = JSON.stringify(IFRAME_MSG_TYPE);
  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<meta name="referrer" content="strict-origin-when-cross-origin">',
    '<style>',
    'html,body{margin:0;padding:0;overflow:hidden;background:transparent;width:100%;height:100%;display:flex;align-items:center;justify-content:center;}',
    '</style>',
    '</head>',
    '<body>',
    '<script>',
    '(function(){',
    'var settled=false;',
    'var graceTimer=null;',
    'var hardTimer=null;',
    'var observer=null;',
    `var msgType=${safeMsgType};`,
    `var unitKey=${safeKey};`,
    'function notify(status){',
    'if(settled&&status!=="loaded")return;',
    'if(status==="loaded"){settled=true;if(graceTimer)clearTimeout(graceTimer);if(hardTimer)clearTimeout(hardTimer);if(observer)observer.disconnect();}',
    'else if(status==="error"||status==="empty"){settled=true;if(graceTimer)clearTimeout(graceTimer);if(hardTimer)clearTimeout(hardTimer);if(observer)observer.disconnect();}',
    'try{window.parent.postMessage({type:msgType,key:unitKey,status:status},"*");}catch(e){}',
    '}',
    'function hasAd(){',
    'var body=document.body;',
    'if(!body)return false;',
    'var els=body.children;',
    'for(var i=0;i<els.length;i++){',
    'var t=(els[i].tagName||"").toLowerCase();',
    'if(t==="script"||t==="style"||t==="meta"||t==="link")continue;',
    'if(t==="iframe"||t==="img"||t==="ins"||t==="a"||t==="canvas"||t==="video"||t==="object"||t==="embed")return true;',
    'if(els[i].children.length>0||(els[i].textContent&&els[i].textContent.trim().length>0))return true;',
    '}',
    'return false;',
    '}',
    'function check(){if(hasAd()){notify("loaded");return true;}return false;}',
    'if(typeof MutationObserver!=="undefined"){',
    'observer=new MutationObserver(function(){check();});',
    'observer.observe(document.documentElement,{childList:true,subtree:true});',
    '}',
    'window.__cvAdLoaded=function(){if(!check()){if(graceTimer)clearTimeout(graceTimer);graceTimer=setTimeout(function(){if(!check())notify("empty");},' +
      `${IFRAME_POST_LOAD_GRACE_MS}` +
      ');}};',
    'window.__cvAdError=function(){notify("error");};',
    'hardTimer=setTimeout(function(){if(!check())notify("empty");},' +
      `${IFRAME_HARD_TIMEOUT_MS}` +
      ');',
    'window.atOptions={key:unitKey,format:"iframe",height:' +
      `${height}` +
      ',width:' +
      `${width}` +
      ',params:{}};',
    '})();',
    '</script>',
    `<script data-cfasync="false" src=${safeSrc} onload="window.__cvAdLoaded&&window.__cvAdLoaded()" onerror="window.__cvAdError&&window.__cvAdError()"></script>`,
    '<script>if(typeof MutationObserver==="undefined"){setTimeout(function(){window.__cvAdLoaded&&window.__cvAdLoaded();},1000);}</script>',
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
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [canOwnContainer, setCanOwnContainer] = useState(false);
  const [status, setStatus] = useState<SlotLoadStatus>('loading');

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

    const containerEl = document.getElementById(unit.containerId);
    if (!containerEl) return;

    if (hasVisibleAdMarkup(containerEl)) {
      setStatus('loaded');
      return;
    }

    let settled = false;
    let graceTimer: number | null = null;
    let hardTimer: number | null = null;

    const clearTimers = () => {
      if (graceTimer !== null) {
        window.clearTimeout(graceTimer);
        graceTimer = null;
      }
      if (hardTimer !== null) {
        window.clearTimeout(hardTimer);
        hardTimer = null;
      }
    };

    const observer =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => {
            if (hasVisibleAdMarkup(containerEl)) {
              settled = true;
              clearTimers();
              observer?.disconnect();
              setStatus('loaded');
            }
          })
        : null;

    observer?.observe(containerEl, { childList: true, subtree: true });

    hardTimer = window.setTimeout(() => {
      if (!settled) {
        if (hasVisibleAdMarkup(containerEl)) {
          settled = true;
          setStatus('loaded');
        } else {
          settled = true;
          setStatus('empty');
        }
        observer?.disconnect();
      }
    }, NATIVE_HARD_TIMEOUT_MS);

    // Prevent duplicate concurrent native scripts while cleanly initializing
    // a newly mounted empty container after SPA navigation.
    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[${NATIVE_SCRIPT_ATTR}="${unit.key}"]`
    );
    let injectedScript: HTMLScriptElement | null = null;

    if (!existingScript || !wrapperRef.current?.contains(existingScript)) {
      if (existingScript && existingScript.parentNode) {
        existingScript.parentNode.removeChild(existingScript);
      }
      try {
        const script = document.createElement('script');
        script.async = true;
        script.setAttribute('data-cfasync', 'false');
        script.setAttribute(NATIVE_SCRIPT_ATTR, unit.key);
        script.src = unit.scriptSrc;
        script.onload = () => {
          if (settled) return;
          if (hasVisibleAdMarkup(containerEl)) {
            settled = true;
            clearTimers();
            observer?.disconnect();
            setStatus('loaded');
            return;
          }
          if (graceTimer !== null) window.clearTimeout(graceTimer);
          graceTimer = window.setTimeout(() => {
            if (settled) return;
            settled = true;
            clearTimers();
            observer?.disconnect();
            setStatus(hasVisibleAdMarkup(containerEl) ? 'loaded' : 'empty');
          }, NATIVE_POST_LOAD_GRACE_MS);
        };
        script.onerror = () => {
          if (settled) return;
          settled = true;
          clearTimers();
          observer?.disconnect();
          setStatus('error');
        };
        containerEl.parentNode?.insertBefore(script, containerEl);
        injectedScript = script;
      } catch {
        settled = true;
        clearTimers();
        observer?.disconnect();
        setStatus('error');
      }
    }

    return () => {
      clearTimers();
      observer?.disconnect();
      if (injectedScript && injectedScript.parentNode) {
        injectedScript.parentNode.removeChild(injectedScript);
      }
    };
  }, [canOwnContainer, unit.containerId, unit.key, unit.scriptSrc]);

  if (!canOwnContainer || !unit.containerId || status === 'error' || status === 'empty') {
    return null;
  }

  const isLoaded = status === 'loaded';

  return (
    <aside
      aria-label="Advertisement"
      aria-hidden={!isLoaded}
      data-adsterra-unit={unit.id}
      data-adsterra-status={status}
      className={`w-full flex flex-col items-center justify-center overflow-x-clip ${
        isLoaded ? className : 'h-0 overflow-hidden m-0 p-0 pointer-events-none'
      }`}
    >
      <div
        ref={wrapperRef}
        className={
          isLoaded
            ? `w-full rounded-2xl border px-3 py-3 sm:px-5 sm:py-4 transition-colors ${
                isLight
                  ? 'bg-white/75 border-slate-200/80'
                  : 'bg-white/[0.025] border-white/[0.08]'
              }`
            : 'w-full'
        }
      >
        {showLabel && isLoaded && (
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
  const [status, setStatus] = useState<SlotLoadStatus>('loading');
  const [scale, setScale] = useState(1);

  const unitKey = unit.key;
  const unitScriptSrc = unit.scriptSrc;
  const unitWidth = unit.width ?? 0;
  const unitHeight = unit.height ?? 0;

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
    if (!node || !unitWidth) return;

    const updateScale = () => {
      const availableWidth = node.clientWidth;
      if (availableWidth <= 0) return;
      // Reserve 2px for the outer 1px border on each side.
      const usableWidth = Math.max(0, availableWidth - 2);
      const nextScale = Math.min(1, usableWidth / unitWidth);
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
  }, [unitWidth]);

  // Listen for validated lifecycle updates from this exact sandboxed iframe.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleMessage = (event: MessageEvent) => {
      const iframeWindow = iframeRef.current?.contentWindow;
      if (!iframeWindow || event.source !== iframeWindow) return;
      const data = event.data as {
        type?: unknown;
        key?: unknown;
        status?: unknown;
      } | null;
      if (!data || data.type !== IFRAME_MSG_TYPE || data.key !== unitKey) return;
      if (
        data.status === 'loaded' ||
        data.status === 'empty' ||
        data.status === 'error'
      ) {
        setStatus(data.status);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [unitKey]);

  const srcDoc = useMemo(
    () => buildAdsterraIframeSrcDoc(unitKey, unitScriptSrc, unitWidth, unitHeight),
    [unitKey, unitScriptSrc, unitWidth, unitHeight]
  );

  if (status === 'error' || status === 'empty' || !unitWidth || !unitHeight) {
    return null;
  }

  const isLoaded = status === 'loaded';
  const scaledWidth = Math.max(0, Math.floor(unitWidth * scale));
  const scaledHeight = Math.max(0, Math.floor(unitHeight * scale));

  return (
    <aside
      ref={hostRef}
      aria-label="Advertisement"
      aria-hidden={!isLoaded}
      data-adsterra-unit={unit.id}
      data-adsterra-status={status}
      className={`${visibilityClassName} w-full flex-col items-center justify-center max-w-full overflow-hidden ${
        isLoaded ? className : 'h-0 m-0 p-0 pointer-events-none'
      }`}
    >
      {showLabel && isLoaded && (
        <span
          className={`text-[10px] font-semibold uppercase tracking-[0.14em] mb-1.5 select-none ${
            isLight ? 'text-slate-500' : 'text-white/40'
          }`}
        >
          Advertisement
        </span>
      )}
      <div
        className={
          isLoaded
            ? `relative rounded-xl overflow-hidden border box-content ${
                isLight
                  ? 'bg-white/70 border-slate-200/80'
                  : 'bg-white/[0.025] border-white/[0.08]'
              }`
            : 'relative overflow-hidden'
        }
        style={{
          width: `${scaledWidth}px`,
          height: isLoaded ? `${scaledHeight}px` : '0px'
        }}
      >
        {shouldLoad && (
          <iframe
            ref={iframeRef}
            title={`Advertisement — ${unit.name}`}
            srcDoc={srcDoc}
            width={unitWidth}
            height={unitHeight}
            loading="eager"
            scrolling="no"
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms"
            onError={() => setStatus('error')}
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
