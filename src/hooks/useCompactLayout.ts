import { useEffect, useState } from 'react';

export type LayoutKind = 'wide' | 'portrait' | 'landscape';

/** 手機版面判斷：直放（窄）或橫放（矮），其他算一般螢幕。 */
export function getLayoutKind(): LayoutKind {
  if (typeof window === 'undefined') return 'wide';
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (w < 640) return 'portrait';
  if (h < 500) return 'landscape';
  return 'wide';
}

export function useLayoutKind(): LayoutKind {
  const [kind, setKind] = useState<LayoutKind>(getLayoutKind);
  useEffect(() => {
    const update = () => setKind(getLayoutKind());
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);
  return kind;
}
