/*!
 * Alien Preloader — supports deferred start (`deferStart: true`) so the site's
 * full asset preloader can reach 100% first, then launch the complete
 * "created by alien" intro animation from frame 0 before revealing the 3D world.
 */
(function () {
  var cfg = Object.assign(
    {
      text: "created by alien",
      bg: "#F1F0EB",
      ink: "#080808",
      minTime: 0,
      maxTime: 8000,
      zoomSite: true,
      waitImages: false,
      deferStart: false,
      hold: 500,
      speed: 0.76
    },
    window.ALIEN_PRELOADER || {}
  );

  var K = 1 / (cfg.speed || 1);
  function T(sec) { return (sec * K).toFixed(3) + "s"; }

  function F(d) { return '<path d="' + d + '"/>'; }
  function S(d) { return '<path class="s" d="' + d + '"/>'; }
  var G = {
    A: [150, '<path fill-rule="evenodd" d="M0 100 52 0h46l52 100h-27l-10-20H37l-10 20ZM48 58h54L75 7Z"/>'],
    B: [120, S("M11.5 0V100M0 11.5H84A19.25 19.25 0 0 1 84 50H0M84 50H88A19.25 19.25 0 0 1 88 88.5H0")],
    C: [115, S("M115 11.5H42A30.5 30.5 0 0 0 11.5 42V58A30.5 30.5 0 0 0 42 88.5H115")],
    D: [120, S("M11.5 0V100M0 11.5H78A30.5 30.5 0 0 1 108.5 42V58A30.5 30.5 0 0 1 78 88.5H0")],
    E: [115, F("M0 0h115v22H24v17h86v22H24v17h91v22H0Z")],
    I: [24,  F("M0 0h24v100H0Z")],
    L: [110, F("M0 0h24v78h86v22H0Z")],
    N: [120, F("M0 0h26l70 64V0h24v100H94L24 36v64H0Z")],
    R: [118, S("M11.5 0V100M0 11.5H83A23.25 23.25 0 0 1 83 58H0") + F("M62 62h28l28 38H90Z")],
    T: [115, F("M0 0h115v22H69.5v78h-24V22H0Z")],
    Y: [130, F("M0 0h28l37 40 37-40h28L77 56v44H53V56Z")]
  };
  var GAP = 14;

  var li = 0;
  function word(w) {
    var x = 0, out = "";
    w.toUpperCase().split("").forEach(function (ch) {
      var g = G[ch];
      if (!g) return;
      var y = li % 2 ? -125 : 125;
      out += '<g transform="translate(' + x + ' 0)"><g class="ap-ch" style="--d:' + T(0.08 + li++ * 0.015) + ";--y:" + y + 'px">' + g[1] + "</g></g>";
      x += g[0] + GAP;
    });
    x -= GAP;
    return '<svg viewBox="0 0 ' + x + ' 100" style="aspect-ratio:' + x + '/100" aria-hidden="true">' + out + "</svg>";
  }

  var line = cfg.text.split(/\s+/).filter(Boolean).map(function (w) {
    return '<span class="ap-word' + (/alien/i.test(w) ? " ap-brand" : "") + '">' + word(w) + "</span>";
  }).join("");
  var total = (0.08 + li * 0.015 + 0.38) * K;
  var brandAt = total - 0.15 * K;

  var out = "cubic-bezier(.22,1,.36,1)";
  var H = "min(calc((100vw - 32px) / 20), 56px)";
  var css =
    "#alien-preloader{position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:0 16px;background:" + cfg.bg + ";clip-path:inset(0 0 0 0);transition:clip-path " + T(.42) + " cubic-bezier(.3,.75,.2,1);animation:ap-fadein .22s ease both;will-change:clip-path,opacity}" +
    "#alien-preloader .ap-inner{--h:" + H + ";display:flex;flex-direction:column;align-items:stretch}" +
    "#alien-preloader .ap-line{display:flex;gap:calc(var(--h) * .55)}" +
    "#alien-preloader svg{display:block;height:var(--h);width:auto;overflow:hidden;fill:" + cfg.ink + "}" +
    "#alien-preloader svg .s{fill:none;stroke:" + cfg.ink + ";stroke-width:23}" +
    "#alien-preloader .ap-ch{transform-box:fill-box;transform-origin:50% 50%;transform:translateY(var(--y));animation:ap-in " + T(.38) + " " + out + " var(--d) both}" +
    "#alien-preloader .ap-line{animation:ap-punch " + T(.3) + " " + out + " " + (brandAt + 0.05 * K).toFixed(3) + "s both}" +
    "#alien-preloader .ap-word{position:relative;display:block}" +
    "#alien-preloader .ap-brand{margin-left:calc(var(--h) * .35)}" +
    "#alien-preloader .ap-brand::before{content:'';position:absolute;inset:calc(var(--h) * -.38) calc(var(--h) * -.55);border-radius:999px;background:" + cfg.ink + ";transform:scaleX(0);transform-origin:left;animation:ap-wipe " + T(.28) + " " + out + " " + brandAt.toFixed(3) + "s both}" +
    "#alien-preloader .ap-brand svg{position:relative;animation:ap-white .01s linear " + (brandAt + 0.08 * K).toFixed(3) + "s both}" +
    "#alien-preloader.ap-out .ap-brand::before{animation:ap-unwipe " + T(.2) + " cubic-bezier(.4,0,1,1) both}" +
    "#alien-preloader.ap-hide{transform:none;clip-path:inset(50% 0 50% 0);pointer-events:none}" +
    "html.ap-zoom #gl-canvas{animation:ap-zoom " + T(.75) + " " + out + " both}" +
    "#alien-preloader.ap-out .ap-ch{animation:ap-leave " + T(.24) + " cubic-bezier(.4,0,1,1) calc(var(--d) * .15) both}" +
    "@keyframes ap-fadein{from{opacity:0}to{opacity:1}}" +
    "@keyframes ap-in{0%{transform:translateY(var(--y)) scaleY(1.6)}60%{transform:translateY(calc(var(--y) * -.07)) scaleY(.92)}80%{transform:translateY(calc(var(--y) * .02)) scaleY(1.02)}100%{transform:none}}" +
    "@keyframes ap-leave{from{transform:none}to{transform:translateY(calc(var(--y) * -1)) scaleY(1.6)}}" +
    "@keyframes ap-wipe{to{transform:none}}" +
    "@keyframes ap-unwipe{from{transform:none;transform-origin:right}to{transform:scaleX(0);transform-origin:right}}" +
    "@keyframes ap-white{to{fill:" + cfg.bg + "}}" +
    "@keyframes ap-zoom{from{transform:scale(1.06)}to{transform:none}}" +
    "@keyframes ap-punch{0%,100%{transform:none}35%{transform:scale(1.045)}}" +
    "@media (prefers-reduced-motion:reduce){#alien-preloader,#alien-preloader *{animation:none!important;transition:opacity .3s!important}#alien-preloader .ap-ch,#alien-preloader .ap-line{transform:none}#alien-preloader .ap-brand::before{transform:none}#alien-preloader .ap-brand svg{fill:" + cfg.bg + "}html.ap-zoom #gl-canvas{animation:none!important}#alien-preloader.ap-hide{transform:none;opacity:0}}" +
    "html.ap-lock,html.ap-lock body{overflow:hidden!important}";

  var start = 0;
  var root = null;
  var mounted = false;
  var done = false;
  var revealed = false;

  function mount() {
    if (mounted || document.getElementById("alien-preloader")) return;
    mounted = true;
    start = Date.now();

    var style = document.createElement("style");
    style.id = "alien-preloader-style";
    style.textContent = css;
    (document.head || document.documentElement).appendChild(style);

    root = document.createElement("div");
    root.id = "alien-preloader";
    root.setAttribute("role", "status");
    root.setAttribute("aria-label", cfg.text);
    root.innerHTML =
      '<div class="ap-inner">' +
        '<div class="ap-line">' + line + "</div>" +
      "</div>";
    (document.body || document.documentElement).appendChild(root);
    document.documentElement.classList.add("ap-lock");
  }

  function finish() {
    if (done) return;
    if (!mounted) mount();
    done = true;
    var wait = Math.max(0, Math.max(cfg.minTime, (brandAt + 0.28 * K) * 1000 + cfg.hold) - (Date.now() - start));
    setTimeout(function () {
      if (!root) return;
      revealed = true;
      var html = document.documentElement;
      root.classList.add("ap-out", "ap-hide");
      html.classList.remove("ap-lock");
      if (cfg.zoomSite) html.classList.add("ap-zoom");
      try {
        window.dispatchEvent(new CustomEvent("alien-preloader:reveal"));
      } catch (e) {}
      setTimeout(function () {
        if (root && root.parentNode) root.remove();
        var st = document.getElementById("alien-preloader-style");
        if (st && st.parentNode) st.remove();
      }, 520 * K);
      setTimeout(function () { html.classList.remove("ap-zoom"); }, 820 * K);
    }, wait);
  }

  /**
   * Launches the full "created by alien" splash sequence from frame 0
   * and resolves once the horizontal split-curtain reveals the website.
   */
  function startAlienIntro() {
    return new Promise(function (resolve) {
      if (revealed) {
        resolve();
        return;
      }
      window.addEventListener("alien-preloader:reveal", function () { resolve(); }, { once: true });
      mount();
      finish();
    });
  }

  if (!cfg.deferStart) {
    mount();
    if (cfg.waitImages) {
      if (document.readyState === "complete") finish();
      else window.addEventListener("load", finish);
    } else {
      if (document.readyState !== "loading") finish();
      else document.addEventListener("DOMContentLoaded", finish);
    }
    setTimeout(finish, cfg.maxTime);
  }

  window.startAlienIntro = startAlienIntro;
  window.alienPreloaderDone = finish;
  window.isAlienPreloaderRevealed = function () { return revealed; };
})();
