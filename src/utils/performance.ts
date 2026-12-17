import type { QualityProfile } from '../types';

export function detectQualityProfile(forceLite = false): QualityProfile {
  const width = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const isMobile = width < 768;
  const isTablet = width >= 768 && width < 1100;
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
  const memory =
    typeof navigator !== 'undefined' && 'deviceMemory' in navigator
      ? Number((navigator as Navigator & { deviceMemory?: number }).deviceMemory || 8)
      : 8;

  let tier: 'high' | 'medium' | 'low' = 'high';
  if (forceLite || isMobile || cores <= 2 || memory <= 2) {
    tier = 'low';
  } else if (isTablet || cores <= 4 || memory <= 4) {
    tier = 'medium';
  }

  return {
    tier,
    isMobile,
    isTablet,
    pixelRatio:
      tier === 'high'
        ? Math.min(dpr, 1.75)
        : tier === 'medium'
          ? Math.min(dpr, 1.35)
          : Math.min(dpr, 1.15),
    shadowMapSize: tier === 'high' ? 1024 : tier === 'medium' ? 1024 : 512,
    enablePostprocessing: tier !== 'low',
    enableBloom: tier === 'high',
    particleMultiplier: tier === 'high' ? 1 : tier === 'medium' ? 0.65 : 0.35,
    reducedMotion,
  };
}
