import '@fontsource/courier-prime/400.css';
import '@fontsource/libre-caslon-text/400.css';
import '@fontsource/libre-caslon-text/400-italic.css';
import '@fontsource-variable/inter';
import '@fontsource-variable/inter-tight';
import './styles/main.css';

import gsap from 'gsap';
import Lenis from 'lenis';
import type { AppView, FragranceId, WorldId } from './types';
import { FRAGRANCES, FRAGRANCE_MAP, WORLD_ORDER } from './data/fragrances';
import { detectQualityProfile } from './utils/performance';
import { ExperienceEngine, type EnginePerfStats } from './scenes/ExperienceEngine';
import { MemoryRoomWorld } from './scenes/MemoryRoom/MemoryRoomWorld';
import { WorldHud } from './components/interface/WorldHud';
import { RevealHud } from './components/interface/RevealHud';
import { SpatialPois } from './components/interface/SpatialPois';
import { OverlayViews } from './components/interface/OverlayViews';
import { CartStore } from './components/product/CartStore';
import { BagDrawer } from './components/product/BagDrawer';
import { SoundEngine, type MotionAudioMetrics, type AudioDiagnostics } from './audio/SoundEngine';

declare global {
  interface Window {
    __replicaAudio?: () => AudioDiagnostics;
    __replicaPerf?: () => EnginePerfStats;
    startAlienIntro?: () => Promise<void>;
    alienPreloaderDone?: () => void;
    isAlienPreloaderRevealed?: () => boolean;
  }
}

async function waitForEditorialFonts(): Promise<void> {
  try {
    await Promise.all([
      document.fonts.load('800 96px "Inter Variable"'),
      document.fonts.load('600 40px "Inter Tight Variable"'),
      document.fonts.load('400 48px "Courier Prime"'),
      document.fonts.load('400 64px "Libre Caslon Text"'),
      document.fonts.load('italic 400 64px "Libre Caslon Text"'),
    ]);
  } catch {
    /* graceful fallback */
  }
}

function initCustomCursor(): { setActive: (active: boolean) => void } {
  const cursor = document.getElementById('custom-cursor');
  if (!cursor || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    return { setActive: () => {} };
  }

  let mx = window.innerWidth / 2;
  let my = window.innerHeight / 2;
  let rx = mx;
  let ry = my;
  let moved = false;
  let rafId = 0;

  const dot = cursor.querySelector('.cursor__dot') as HTMLElement;
  const ring = cursor.querySelector('.cursor__ring') as HTMLElement;

  // On-demand RAF loop: sleeps completely when mouse is still (0% idle CPU overhead)
  const tick = () => {
    rx += (mx - rx) * 0.22;
    ry += (my - ry) * 0.22;
    dot.style.transform = `translate3d(${mx}px, ${my}px, 0)`;
    ring.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
    if (Math.abs(mx - rx) > 0.15 || Math.abs(my - ry) > 0.15) {
      rafId = requestAnimationFrame(tick);
    } else {
      rx = mx;
      ry = my;
      ring.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
      rafId = 0;
    }
  };

  window.addEventListener(
    'pointermove',
    (e) => {
      mx = e.clientX;
      my = e.clientY;
      if (!moved) {
        moved = true;
        rx = mx;
        ry = my;
        cursor.classList.add('is-moved');
      }
      if (!rafId) {
        rafId = requestAnimationFrame(tick);
      }
    },
    { passive: true }
  );

  document.querySelectorAll<HTMLElement>('[data-magnetic]').forEach((btn) => {
    btn.addEventListener('pointermove', (e) => {
      const rect = btn.getBoundingClientRect();
      const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.16;
      const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.22;
      btn.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    });
    btn.addEventListener('pointerleave', () => {
      btn.style.transform = 'translate3d(0, 0, 0)';
    });
  });

  return {
    setActive(active: boolean) {
      cursor.classList.toggle('is-active', active);
    },
  };
}

function nextPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('gl-canvas') as HTMLCanvasElement | null;
  const preloader = document.getElementById('preloader');
  const preloaderBar = document.getElementById('preloader-bar');
  const preloaderPct = document.getElementById('preloader-pct');
  const preloaderStatus = document.getElementById('preloader-status');
  const navHeader = document.getElementById('nav-header');
  const heroStage = document.getElementById('hero-stage');
  const worldHudRoot = document.getElementById('world-hud-root');
  const revealHudRoot = document.getElementById('reveal-hud-root');
  const overlayViewsRoot = document.getElementById('overlay-views-root');
  const bagDrawerRoot = document.getElementById('bag-drawer-root');

  let currentPct = 0;
  const setProgress = async (targetPct: number, statusText: string): Promise<void> => {
    if (preloaderStatus) preloaderStatus.textContent = statusText;
    if (preloaderBar && preloaderPct) {
      const obj = { val: currentPct };
      await new Promise<void>((resolve) => {
        gsap.to(obj, {
          val: targetPct,
          duration: 0.24,
          ease: 'power2.out',
          onUpdate: () => {
            currentPct = obj.val;
            const v = Math.round(obj.val);
            preloaderBar.style.width = `${v}%`;
            preloaderPct.textContent = String(v).padStart(2, '0');
          },
          onComplete: resolve,
        });
      });
    }
    await nextPaint();
  };

  if (
    !canvas ||
    !worldHudRoot ||
    !revealHudRoot ||
    !overlayViewsRoot ||
    !bagDrawerRoot
  ) {
    preloader?.classList.add('is-done');
    return;
  }

  const quality = detectQualityProfile();
  let liteMode = quality.tier === 'low';
  const cursor = initCustomCursor();
  const sound = new SoundEngine();
  window.__replicaAudio = () => sound.getDiagnostics();
  const cartStore = new CartStore();
  const portraitCache = new Map<FragranceId, string>();

  // Continuous pointer & overlay scroll velocity state for motion-linked SoundEngine bus
  let lastPointerClientX = window.innerWidth * 0.5;
  let lastPointerClientY = window.innerHeight * 0.5;
  let lastPointerMoveMs = performance.now();
  let pointerVelSmooth = 0;
  let pointerNormX = 0;
  let overlayScrollVel = 0;
  let lastNativeScrollTop = 0;
  let overlayScrollCleanup: (() => void) | null = null;
  let lastRevealStage: 'cinema' | 'interactive' = 'interactive';
  let hadFocusedPoi = false;

  const motionAudioScratch: MotionAudioMetrics = {
    camSpeed: 0,
    camPanX: 0,
    orbitVel: 0,
    orbitDragging: false,
    orbitAngleDelta: 0,
    pointerVel: 0,
    pointerX: 0,
    scrollVel: 0,
    isReveal: false,
  };

  await setProgress(8, 'LOADING TYPOGRAPHY');
  await waitForEditorialFonts();
  await setProgress(14, 'INITIALIZING 3D ENGINE');

  let worldHud: WorldHud;
  let revealHud: RevealHud;
  let spatialPois: SpatialPois;
  let overlayViews: OverlayViews;
  let bagDrawer: BagDrawer;
  let currentView: AppView = 'experience';
  let activeRevealFragrance: FragranceId = 'fireplace';
  let overlayLenis: Lenis | null = null;

  const updateNavHighlights = (view: AppView) => {
    document.querySelectorAll<HTMLButtonElement>('[data-nav]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.nav === view);
    });
  };

  const syncThemeAndHud = (worldId: WorldId, revealActive: boolean) => {
    if (currentView !== 'experience') {
      document.documentElement.setAttribute('data-theme', 'dark');
      navHeader?.classList.add('is-solid');
      heroStage?.classList.add('is-hidden');
      worldHud.hide();
      revealHud.close();
      spatialPois?.setEnabled(false);
      return;
    }

    navHeader?.classList.remove('is-solid');
    const theme = worldId === 'memory-room' ? 'light' : FRAGRANCE_MAP[worldId].theme;
    document.documentElement.setAttribute('data-theme', theme);

    if (revealActive) {
      heroStage?.classList.add('is-hidden');
      worldHud.hide();
      spatialPois?.setEnabled(false);
      revealHud.open(activeRevealFragrance, quality.reducedMotion ? 'interactive' : 'cinema');
      return;
    }

    revealHud.close();
    spatialPois?.setEnabled(true);
    if (worldId === 'memory-room') {
      heroStage?.classList.remove('is-hidden');
      worldHud.hide();
    } else {
      heroStage?.classList.add('is-hidden');
      worldHud.showFragrance(worldId);
    }
  };

  let engine: ExperienceEngine;
  try {
    engine = new ExperienceEngine(canvas, quality, {
      onBottleHover: (hovered) => {
        if (currentView === 'experience' && !bagDrawer.isOpened()) {
          const isRev = engine.isRevealActive();
          cursor.setActive(hovered && !isRev);
          canvas.classList.toggle('is-pointer', hovered && !isRev);
          if (hovered && !isRev) {
            sound.playHover('bottle', lastPointerClientX);
          }
        } else {
          cursor.setActive(false);
          canvas.classList.remove('is-pointer');
        }
      },
      onBottleClick: () => {
        if (currentView !== 'experience' || bagDrawer.isOpened()) return;
        const wid = engine.getCurrentWorldId();
        activeRevealFragrance = wid === 'memory-room' ? 'fireplace' : wid;
        sound.playRevealFilmSync('start');
        engine.enterRevealMode(activeRevealFragrance);
      },
      onWorldChange: (worldId) => {
        sound.setWorld(worldId);
        spatialPois?.setWorld(worldId);
        syncThemeAndHud(worldId, engine.isRevealActive());
      },
      onRevealChange: (active) => {
        if (!active && engine.getCurrentWorldId() === 'memory-room') {
          engine.bottle.setMemoryRoomLook();
        }
        canvas.classList.toggle('is-grab', active);
        if (!active) canvas.classList.remove('is-grabbing');
        canvas.classList.remove('is-pointer');
        cursor.setActive(false);
        syncThemeAndHud(engine.getCurrentWorldId(), active);
      },
      onRevealSequenceStage: (stage) => {
        if (stage === 'interactive' && lastRevealStage === 'cinema' && engine.isRevealActive()) {
          sound.playRevealFilmSync('interactive');
        }
        lastRevealStage = stage;
        revealHud?.setStage(stage);
      },
      onTransitionStart: (fromId, toId) => {
        hadFocusedPoi = false;
        sound.playTransitionSwell(fromId, toId);
        spatialPois?.setEnabled(false);
      },
      onPoiChange: (poi) => {
        spatialPois?.setFocusedPoi(poi);
        worldHud?.setPoiDimmed(Boolean(poi));
        heroStage?.classList.toggle('is-poi-focused', Boolean(poi));
        if (poi) {
          hadFocusedPoi = true;
          const proj = engine.projectToScreen(...poi.anchor3D);
          sound.playPoiGlide(true, poi.id, proj.x);
        } else if (hadFocusedPoi) {
          hadFocusedPoi = false;
          if (!engine.isTransitioning() && !engine.isRevealActive()) {
            sound.playPoiGlide(false);
          }
        }
      },
      onAfterCameraUpdate: () => {
        spatialPois?.syncPositions();
      },
      onMotionFrame: (m) => {
        // Decay pointer and overlay scroll velocities gently to 0 at rest
        pointerVelSmooth *= 0.85;
        overlayScrollVel *= 0.86;
        motionAudioScratch.camSpeed = currentView === 'experience' ? m.camSpeed : 0;
        motionAudioScratch.camPanX = m.camPanX;
        motionAudioScratch.orbitVel = currentView === 'experience' ? m.orbitVel : 0;
        motionAudioScratch.orbitDragging = m.orbitDragging;
        motionAudioScratch.orbitAngleDelta = m.orbitAngleDelta;
        motionAudioScratch.pointerVel = pointerVelSmooth;
        motionAudioScratch.pointerX = pointerNormX;
        motionAudioScratch.scrollVel = currentView !== 'experience' ? overlayScrollVel : 0;
        motionAudioScratch.isReveal = m.isReveal;
        sound.updateMotionAudio(motionAudioScratch);
      },
      onRevealZoom: (dir) => {
        sound.playZoomTick(dir);
      },
      onRevealDrag: (dragging) => {
        canvas.classList.toggle('is-grabbing', dragging);
        sound.playRevealDrag(dragging);
      },
    });
    window.__replicaPerf = () => engine.getPerfStats();
  } catch {
    const fallback = document.getElementById('webgl-fallback');
    if (fallback) fallback.hidden = false;
    preloader?.classList.add('is-done');
    return;
  }

  const getPortrait = (id: FragranceId): string => {
    const cached = portraitCache.get(id);
    if (cached) return cached;
    const url = engine.captureBottlePortrait(id);
    portraitCache.set(id, url);
    return url;
  };

  // Code-split dynamic lazy imports for the 4 secondary worlds (keeps initial bundle & boot super light!)
  engine.registerWorld('fireplace', async () => {
    const { FireplaceWorld } = await import('./scenes/Fireplace/FireplaceWorld');
    return new FireplaceWorld();
  });
  engine.registerWorld('sailing-day', async () => {
    const { SailingDayWorld } = await import('./scenes/SailingDay/SailingDayWorld');
    return new SailingDayWorld();
  });
  engine.registerWorld('jazz-club', async () => {
    const { JazzClubWorld } = await import('./scenes/JazzClub/JazzClubWorld');
    return new JazzClubWorld();
  });
  engine.registerWorld('lazy-sunday', async () => {
    const { LazySundayMorningWorld } = await import(
      './scenes/LazySundayMorning/LazySundayMorningWorld'
    );
    return new LazySundayMorningWorld();
  });

  const pushOverlayScrollAudio = (vel: number) => {
    overlayScrollVel = vel;
    motionAudioScratch.camSpeed = 0;
    motionAudioScratch.orbitVel = 0;
    motionAudioScratch.orbitDragging = false;
    motionAudioScratch.orbitAngleDelta = 0;
    motionAudioScratch.pointerVel = 0;
    motionAudioScratch.scrollVel = vel;
    motionAudioScratch.isReveal = false;
    sound.updateMotionAudio(motionAudioScratch);
  };

  const setView = (view: AppView) => {
    const prevView = currentView;
    currentView = view;
    updateNavHighlights(view);
    overlayViews.show(view);

    // Pause WebGL render loop completely while opaque fullscreen overlays cover the 3D scene (0% GPU burn!)
    engine.setPaused(view !== 'experience');

    if (prevView !== view) {
      sound.playOverlayShift(view !== 'experience');
    }

    // Tear down or attach smooth Lenis scrolling + paper-glide scroll audio on overlay panels
    overlayLenis?.destroy();
    overlayLenis = null;
    overlayScrollCleanup?.();
    overlayScrollCleanup = null;
    pushOverlayScrollAudio(0);

    if (view !== 'experience') {
      const wrapper = overlayViewsRoot.querySelector('.overlay-views') as HTMLElement | null;
      const content = wrapper?.firstElementChild as HTMLElement | null;
      if (wrapper && content && !quality.reducedMotion) {
        overlayLenis = new Lenis({ wrapper, content, lerp: 0.1 });
        overlayLenis.on('scroll', (ev: { velocity: number }) => {
          pushOverlayScrollAudio(ev.velocity);
        });
        const raf = (t: number) => {
          if (!overlayLenis) return;
          overlayLenis.raf(t);
          if (Math.abs(overlayScrollVel) > 0.05) {
            pushOverlayScrollAudio(overlayScrollVel * 0.88);
          }
          requestAnimationFrame(raf);
        };
        requestAnimationFrame(raf);
      } else if (wrapper) {
        lastNativeScrollTop = wrapper.scrollTop;
        let decayTimer = 0;
        const onNativeScroll = () => {
          const delta = wrapper.scrollTop - lastNativeScrollTop;
          lastNativeScrollTop = wrapper.scrollTop;
          pushOverlayScrollAudio(delta * 0.65);
          if (decayTimer) window.clearTimeout(decayTimer);
          decayTimer = window.setTimeout(() => pushOverlayScrollAudio(0), 120);
        };
        wrapper.addEventListener('scroll', onNativeScroll, { passive: true });
        overlayScrollCleanup = () => {
          wrapper.removeEventListener('scroll', onNativeScroll);
          if (decayTimer) window.clearTimeout(decayTimer);
        };
      }
    }

    syncThemeAndHud(engine.getCurrentWorldId(), engine.isRevealActive());
  };

  const navigateToWorld = async (target: WorldId) => {
    if (currentView !== 'experience') {
      setView('experience');
    }
    if (engine.isTransitioning()) return;

    if (engine.getCurrentWorldId() === 'memory-room' && target !== 'memory-room') {
      heroStage?.classList.add('is-hidden');
    } else if (target !== engine.getCurrentWorldId()) {
      worldHud.hide();
    }

    await engine.transitionToWorld(target);
  };

  const handleAddToBag = (fragranceId: FragranceId, volumeId = '100ml', quantity = 1) => {
    cartStore.addItem(fragranceId, volumeId, quantity);
    engine.pulseInteractionLight();
    sound.playAtomizerSpray(lastPointerClientX);
    const f = FRAGRANCE_MAP[fragranceId];
    const vol = f.volumes.find((v) => v.id === volumeId) ?? f.volumes[1];
    bagDrawer.showToast(`ADDED TO BAG · ${f.displayName} ${vol.label}`);
  };

  worldHud = new WorldHud(worldHudRoot, {
    onSelectWorld: (w) => {
      sound.playClick('secondary', lastPointerClientX);
      void navigateToWorld(w);
    },
    onInspectBottle: (fid) => {
      activeRevealFragrance = fid;
      sound.playClick('primary', lastPointerClientX);
      sound.playRevealFilmSync('start');
      engine.enterRevealMode(fid);
    },
    onQuickAddBag: (fid) => {
      handleAddToBag(fid, '100ml', 1);
    },
    availableWorlds: () => WORLD_ORDER,
  });

  revealHud = new RevealHud(revealHudRoot, {
    onExit: () => {
      sound.playRevealFilmSync('exit');
      engine.exitRevealMode();
    },
    onSelectPreset: (preset) => {
      sound.playCameraPreset(preset);
      engine.setRevealPreset(preset);
    },
    onReplayFilm: () => {
      revealHud.setStage('cinema');
      sound.playRevealFilmSync('start');
      engine.playRevealCommercialSequence();
    },
    onAddToBag: (fid, volId, qty) => {
      handleAddToBag(fid, volId, qty);
    },
    onSelectVolume: (volId) => {
      sound.playClick(volId === '30ml' ? 'volume-30' : 'volume-100', lastPointerClientX);
    },
    onStepQuantity: (delta) => {
      sound.playClick(delta > 0 ? 'stepper-up' : 'stepper-down', lastPointerClientX);
    },
  });

  spatialPois = new SpatialPois(worldHudRoot, {
    getPois: (wid) => engine.getWorldPois(wid),
    project: (x, y, z) => engine.projectToScreen(x, y, z),
    onSelectPoi: (poiId) => {
      engine.focusPoi(poiId);
    },
    onClearPoi: () => {
      engine.clearPoiFocus();
    },
  });

  overlayViews = new OverlayViews(overlayViewsRoot, {
    getPortrait,
    onEnterWorld: (fid) => {
      sound.playClick('primary', lastPointerClientX);
      void navigateToWorld(fid);
    },
    onInspectProduct: (fid) => {
      sound.playClick('primary', lastPointerClientX);
      void navigateToWorld(fid).then(() => {
        activeRevealFragrance = fid;
        sound.playRevealFilmSync('start');
        engine.enterRevealMode(fid);
      });
    },
    onAddToBag: (fid, volId) => {
      handleAddToBag(fid, volId, 1);
    },
    onCloseToExperience: () => {
      setView('experience');
    },
    onToggleLiteMode: (lite) => {
      liteMode = lite;
      sound.playClick('toggle-lite', lastPointerClientX);
      engine.setLiteMode(lite);
    },
    isLiteMode: () => liteMode,
    onSelectVolume: (volId) => {
      sound.playClick(volId === '30ml' ? 'volume-30' : 'volume-100', lastPointerClientX);
    },
  });

  bagDrawer = new BagDrawer(bagDrawerRoot, {
    store: cartStore,
    getPortrait,
    onExploreMemories: () => {
      sound.playClick('primary', lastPointerClientX);
      void navigateToWorld('fireplace');
    },
    onSoundEvent: (ev) => {
      if (ev === 'open') sound.playDrawerSlide(true);
      else if (ev === 'close') sound.playDrawerSlide(false);
      else if (ev === 'stepper-up') sound.playClick('stepper-up', lastPointerClientX);
      else if (ev === 'stepper-down') sound.playClick('stepper-down', lastPointerClientX);
      else if (ev === 'remove' || ev === 'clear') sound.playClick('remove', lastPointerClientX);
      else if (ev === 'checkout') sound.playClick('primary', lastPointerClientX);
      else if (ev === 'checkout-back') sound.playClick('secondary', lastPointerClientX);
    },
  });

  // STAGE 1: Full-site preloading & FULL GPU pipeline warmup
  // Loads all 5 worlds, uploads 100% textures to VRAM, bakes ANGLE D3D11/D3D12 PSOs via real
  // EffectComposer + ShadowMap + Transmission + TransitionBridge renders, and caches all studio portraits!
  await setProgress(20, 'BUILDING MEMORY ROOM');
  engine.mountInitialWorld(new MemoryRoomWorld());
  engine.bottle.warmAllLabels(FRAGRANCES);
  await engine.warmWorld('memory-room');
  await setProgress(28, 'WARMING MEMORY ROOM GPU');

  const worldsToWarm: { id: FragranceId; pct: number; label: string }[] = [
    { id: 'fireplace', pct: 42, label: 'COMPILING BY THE FIREPLACE' },
    { id: 'sailing-day', pct: 56, label: 'COMPILING SAILING DAY' },
    { id: 'jazz-club', pct: 70, label: 'COMPILING JAZZ CLUB' },
    { id: 'lazy-sunday', pct: 84, label: 'COMPILING LAZY SUNDAY MORNING' },
  ];

  for (const w of worldsToWarm) {
    await setProgress(w.pct - 7, w.label);
    await engine.warmWorld(w.id);
    await setProgress(w.pct, w.label);
  }

  // Pre-render all 4 studio WebP bottle portraits using the already-warmed hero bottle
  for (let i = 0; i < FRAGRANCES.length; i++) {
    const f = FRAGRANCES[i];
    await setProgress(87 + i * 3, `RENDERING STUDIO ARCHIVE (${i + 1}/4)`);
    getPortrait(f.id);
  }

  // Restore Memory Room cleanly in its entrance pose, render 1 clean frame, and start loop
  engine.finishWarmupAndRestore('memory-room');
  engine.start();
  await setProgress(100, 'ARCHIVE READY');
  await new Promise((r) => window.setTimeout(r, 200));

  // STAGE 2: Play full "CREATED BY ALIEN" vector intro splash cleanly from frame 0, then reveal the site!
  const runHeroEntrance = () => {
    document.body.classList.remove('is-loading');
    engine.playEntranceReveal();

    const tl = gsap.timeline({ delay: 0.14 });
    tl.call(() => navHeader?.classList.add('is-visible'), undefined, 0.12)
      .to('.hero-eyebrow', { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out' }, 0.2)
      .to(
        '.hero-line > span',
        { y: '0%', duration: 1.05, stagger: 0.13, ease: 'power4.out' },
        0.3
      )
      .to('.hero-subtitle', { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out' }, 0.62)
      .to('.hero-cta-row', { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out' }, 0.76)
      .to('.hero-stage__meta', { opacity: 1, y: 0, duration: 0.75, ease: 'power2.out' }, 0.88);
  };

  if (window.startAlienIntro) {
    // Once Alien splash fades in over the preloader (~240ms), hide the black preloader underneath
    window.setTimeout(() => preloader?.classList.add('is-done'), 240);
    await window.startAlienIntro();
    preloader?.classList.add('is-done');
    runHeroEntrance();
  } else {
    preloader?.classList.add('is-done');
    runHeroEntrance();
  }

  /* ---------- Top Navigation, Sound, Bag, Delegated Hover Foley & Mobile Menu ---------- */

  const mobileBtn = document.getElementById('mobile-menu-btn');
  const mobileNav = document.getElementById('mobile-nav');
  const closeMobileNav = (silent = false) => {
    const wasOpen = mobileNav?.classList.contains('is-open');
    mobileNav?.classList.remove('is-open');
    mobileBtn?.setAttribute('aria-expanded', 'false');
    mobileNav?.setAttribute('aria-hidden', 'true');
    if (wasOpen && !silent) sound.playDrawerSlide(false);
  };

  mobileBtn?.addEventListener('click', () => {
    const open = mobileNav?.classList.toggle('is-open');
    mobileBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    mobileNav?.setAttribute('aria-hidden', open ? 'false' : 'true');
    sound.playDrawerSlide(Boolean(open));
  });

  document.querySelectorAll<HTMLButtonElement>('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.nav as AppView;
      closeMobileNav(true);
      if (target === currentView) {
        sound.playClick('secondary', lastPointerClientX);
      } else {
        setView(target);
      }
    });
  });

  document.getElementById('brand-home')?.addEventListener('click', () => {
    closeMobileNav(true);
    sound.playClick('secondary', lastPointerClientX);
    void navigateToWorld('memory-room');
  });

  document.getElementById('enter-memory-btn')?.addEventListener('click', () => {
    sound.playClick('primary', lastPointerClientX);
    void navigateToWorld('fireplace');
  });

  // Spatial stereo balance + smooth pointer velocity feeding continuous silk-air motion bus
  window.addEventListener('pointermove', (e) => {
    const now = performance.now();
    const dt = Math.max(8, now - lastPointerMoveMs);
    const dist = Math.hypot(e.clientX - lastPointerClientX, e.clientY - lastPointerClientY);
    lastPointerClientX = e.clientX;
    lastPointerClientY = e.clientY;
    lastPointerMoveMs = now;

    const instVel = Math.min(3.0, (dist / dt) * 1.15);
    pointerVelSmooth = pointerVelSmooth * 0.72 + instVel * 0.28;
    pointerNormX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    sound.setSpatialBalance(pointerNormX * 0.28);
  });

  // Global delegated hover foley router covering EVERY interactive control across static & dynamic DOM
  const HOVER_SELECTOR = [
    '.poi-node',
    '.memory-rail__item:not(:disabled)',
    '[data-magnetic]',
    '.preset-pill',
    '.nav-link',
    '.brand-lockup',
    '.nav-bag',
    '.nav-sound',
    '.nav-menu-btn',
    '.mobile-nav__link',
    '.story-chapter__visual',
    '.about-block',
    'button:not(:disabled)',
  ].join(', ');

  let lastHoveredEl: Element | null = null;
  document.addEventListener(
    'pointerover',
    (e) => {
      if (!sound.isEnabled()) return;
      const target = e.target as Element | null;
      const match = target?.closest(HOVER_SELECTOR) ?? null;
      if (!match || match === lastHoveredEl) return;
      lastHoveredEl = match;

      const rect = match.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;

      if (match.classList.contains('poi-node')) {
        sound.playHover('poi', cx);
      } else if (match.classList.contains('memory-rail__item')) {
        const wTarget = (match as HTMLElement).dataset.worldTarget as WorldId | undefined;
        sound.playHover('rail', cx, wTarget);
      } else if (match.hasAttribute('data-magnetic')) {
        sound.playHover('magnetic', cx);
      } else if (match.classList.contains('preset-pill')) {
        sound.playHover('preset', cx);
      } else if (
        match.classList.contains('nav-link') ||
        match.classList.contains('brand-lockup') ||
        match.classList.contains('nav-bag') ||
        match.classList.contains('nav-sound') ||
        match.classList.contains('nav-menu-btn') ||
        match.classList.contains('mobile-nav__link')
      ) {
        sound.playHover('nav', cx);
      } else if (
        match.classList.contains('story-chapter__visual') ||
        match.classList.contains('about-block')
      ) {
        sound.playHover('card', cx);
      } else {
        sound.playHover('button', cx);
      }
    },
    { passive: true }
  );

  document.addEventListener(
    'pointerout',
    (e) => {
      if (!lastHoveredEl) return;
      const related = e.relatedTarget as Element | null;
      if (!related || !lastHoveredEl.contains(related)) {
        lastHoveredEl = null;
      }
    },
    { passive: true }
  );

  const soundBtn = document.getElementById('sound-toggle');
  const soundLabel = document.getElementById('sound-label');
  let pulseTimer = 0;
  sound.setEnergyCallback(() => {
    if (!soundBtn) return;
    soundBtn.classList.add('is-pulsing');
    if (pulseTimer) window.clearTimeout(pulseTimer);
    pulseTimer = window.setTimeout(() => soundBtn.classList.remove('is-pulsing'), 190);
  });

  soundBtn?.addEventListener('click', async () => {
    const on = await sound.toggle();
    sound.setWorld(engine.getCurrentWorldId());
    soundBtn.classList.toggle('is-on', on);
    soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (soundLabel) soundLabel.textContent = on ? 'SOUND ON' : 'SOUND OFF';
  });

  document.getElementById('bag-toggle')?.addEventListener('click', () => {
    closeMobileNav(true);
    bagDrawer.open();
  });

  /* ---------- Deliberate Scroll-Wheel & Keyboard Navigation Between 3D Worlds ---------- */

  let lastWheelNavAt = 0;
  window.addEventListener(
    'wheel',
    (e) => {
      if (
        currentView !== 'experience' ||
        engine.isRevealActive() ||
        engine.isTransitioning() ||
        bagDrawer.isOpened()
      ) {
        return;
      }
      if (Math.abs(e.deltaY) < 38) return;
      const now = performance.now();
      if (now - lastWheelNavAt < 1400) return;
      lastWheelNavAt = now;

      const idx = WORLD_ORDER.indexOf(engine.getCurrentWorldId());
      const dir = e.deltaY > 0 ? 1 : -1;
      const nextIdx = Math.max(0, Math.min(WORLD_ORDER.length - 1, idx + dir));
      if (nextIdx !== idx) {
        sound.playKeyboardStep(dir);
        void navigateToWorld(WORLD_ORDER[nextIdx]);
      }
    },
    { passive: true }
  );

  window.addEventListener('keydown', (e) => {
    if (bagDrawer.isOpened()) return;
    if (currentView !== 'experience') {
      if (e.key === 'Escape') setView('experience');
      return;
    }
    if (engine.isRevealActive()) {
      if (e.key === 'Escape') {
        sound.playRevealFilmSync('exit');
        engine.exitRevealMode();
      }
      return;
    }
    if (e.key === 'Escape' && engine.getActivePoi()) {
      engine.clearPoiFocus();
      return;
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      const idx = WORLD_ORDER.indexOf(engine.getCurrentWorldId());
      sound.playKeyboardStep(1);
      void navigateToWorld(WORLD_ORDER[(idx + 1) % WORLD_ORDER.length]);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      const idx = WORLD_ORDER.indexOf(engine.getCurrentWorldId());
      sound.playKeyboardStep(-1);
      void navigateToWorld(WORLD_ORDER[(idx - 1 + WORLD_ORDER.length) % WORLD_ORDER.length]);
    }
  });
}

bootstrap();
