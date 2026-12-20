import { useEffect, useState } from 'react';

export type ViewportMode = 'mobile' | 'tablet' | 'desktop';

function readViewportMode(): ViewportMode {
  if (typeof window === 'undefined' || !window.matchMedia) return 'desktop';
  if (window.matchMedia('(max-width: 767px)').matches) return 'mobile';
  if (window.matchMedia('(max-width: 1023px)').matches) return 'tablet';
  return 'desktop';
}

export function useViewportMode(): ViewportMode {
  const [mode, setMode] = useState<ViewportMode>(readViewportMode);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mqMobile = window.matchMedia('(max-width: 767px)');
    const mqTablet = window.matchMedia('(max-width: 1023px)');

    const update = () => {
      const next: ViewportMode = mqMobile.matches
        ? 'mobile'
        : mqTablet.matches
        ? 'tablet'
        : 'desktop';
      setMode((prev) => (prev === next ? prev : next));
    };

    update();
    if (typeof mqMobile.addEventListener === 'function') {
      mqMobile.addEventListener('change', update);
      mqTablet.addEventListener('change', update);
      return () => {
        mqMobile.removeEventListener('change', update);
        mqTablet.removeEventListener('change', update);
      };
    }
    return undefined;
  }, []);

  return mode;
}
