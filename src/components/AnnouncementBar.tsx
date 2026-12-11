import React, { useState, useEffect } from 'react';

export const AnnouncementBar: React.FC = () => {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const ua = navigator.userAgent || '';
    const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|mobile|CriOS/i.test(ua);
    return isMobileUA || window.innerWidth < 768;
  });

  useEffect(() => {
    const checkDevice = () => {
      if (typeof window === 'undefined') return;
      const ua = navigator.userAgent || '';
      const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|mobile|CriOS/i.test(ua);
      const isTouchDevice = Boolean(navigator.maxTouchPoints && navigator.maxTouchPoints > 1);
      const isSmallScreen = window.innerWidth < 768;
      setIsMobile(isMobileUA || isSmallScreen || (isTouchDevice && window.innerWidth < 1024));
    };

    checkDevice();
    window.addEventListener('resize', checkDevice);
    window.addEventListener('orientationchange', checkDevice);

    return () => {
      window.removeEventListener('resize', checkDevice);
      window.removeEventListener('orientationchange', checkDevice);
    };
  }, []);

  return (
    <div className="relative z-50 w-full px-3 sm:px-6 md:px-12 pt-2 pb-1.5 flex items-center justify-center bg-transparent">
      <div className="announcement-bar-glass relative w-full max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 py-1.5 sm:py-2 rounded-full bg-gradient-to-r from-[#141017]/75 via-[#09090D]/70 to-[#141017]/75 backdrop-blur-2xl border border-white/15 shadow-[0_8px_28px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.18)] flex items-center justify-center transition-all duration-300 overflow-hidden">
        {/* Glossy Liquid Glass Highlight Reflection */}
        <div className="absolute inset-x-6 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/40 to-transparent pointer-events-none" />

        {/* Centered Slim Cinematic Message */}
        <div className="w-full text-center">
          <p className="font-cinema uppercase tracking-[0.06em] text-[13px] sm:text-[14px] md:text-[15px] text-white font-normal leading-tight">
            {isMobile
              ? '📱 MOBILE USERS: DOWNLOAD TERABOX APP TO WATCH MOVIES FOR FREE.'
              : '💻 DESKTOP USERS: SIGN IN TO TERABOX VIDEO WITH YOUR GOOGLE ACCOUNT FOR THE BEST STREAMING EXPERIENCE.'}
          </p>
        </div>
      </div>
    </div>
  );
};
