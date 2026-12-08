/* Dawn Focus Lock v1 — the one GAME FOCUS LOCK for every Dawn game (Hector GOLD 2026-11-21).
 *
 * The rule: a visible LOCK button on the game surface (top corner, >=44px hit area, icon >=22px) whose
 * icon shows the CURRENT state one-to-one (locked = closed padlock, unlocked = open padlock). One tap
 * toggles it at any time; a round START auto-locks; a round END releases it so result cards can scroll.
 * A manual unlock mid-round is respected until the next round start re-locks.
 * Reference: OpenMusic Song Beat (services/songbeat-scroll-lock.ts + actions/pinScroll.ts).
 *
 * While locked the page under the game cannot move: html/body and the nearest scroller get
 * overflow:hidden + overscroll-behavior:none, and non-passive touchmove / wheel / gesture guards stop
 * scroll, rubber-band, pull-to-refresh and pinch-zoom from shifting the board. Previous inline styles
 * are saved and restored verbatim on unlock / destroy. Never throws.
 *
 * Usage (browser):
 *   <script src="https://dawnstudio.app/lib/dawn-focus-lock/v1/dawn-focus-lock.js"></script>
 *   var lock = DawnFocusLock.mount(hostEl, { label: "Lock board", inline: true, onChange: fn });
 *   lock.roundStart(); lock.roundEnd(); lock.toggle(); lock.locked();
 * Node: require() gives the pure reducer + constants for tests (no DOM touched).
 */
(function (root, factory) {
  var lib = factory();
  if (typeof module === "object" && module.exports) module.exports = lib;
  else root.DawnFocusLock = lib;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var VERSION = "1.0.0", MIN_HIT = 44, ICON = 22;

  /** Pure rules: roundStart -> locked, roundEnd -> unlocked, toggle -> flip. */
  function next(locked, ev) {
    if (ev === "roundStart") return true;
    if (ev === "roundEnd") return false;
    if (ev === "toggle") return !locked;
    return !!locked;
  }

  // 24x24 padlock pictograms (stroke icons, one per state)
  var ICONS = {
    locked: '<rect x="4.5" y="10.5" width="15" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><path d="M12 14.5v2.5"/>',
    unlocked: '<rect x="4.5" y="10.5" width="15" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 7.6-1.7"/><path d="M12 14.5v2.5"/>'
  };
  function icon(state) {
    return '<svg class="dfl-icon" data-state="' + state + '" width="' + ICON + '" height="' + ICON + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[state] + "</svg>";
  }

  var CSS = ".dawn-lock-toggle{width:" + MIN_HIT + "px;height:" + MIN_HIT + "px;min-width:" + MIN_HIT + "px;min-height:" + MIN_HIT + "px;flex:none;display:inline-grid;place-items:center;padding:0;margin:0;" +
    "border-radius:12px;border:1px solid rgba(255,255,255,.18);background:rgba(16,24,20,.88);color:#a9c4b2;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;z-index:8}" +
    ".dawn-lock-toggle.dfl-abs{position:absolute;top:4px}.dawn-lock-toggle.dfl-right{right:4px}.dawn-lock-toggle.dfl-left{left:4px}" +
    ".dawn-lock-toggle[aria-pressed=true]{background:var(--dfl-on,#3ecf8e);border-color:var(--dfl-on,#3ecf8e);color:var(--dfl-on-ink,#08130d)}" +
    ".dawn-lock-toggle:focus-visible{outline:2px solid var(--dfl-on,#3ecf8e);outline-offset:2px}" +
    ".dawn-lock-toggle .dfl-icon{width:" + ICON + "px;height:" + ICON + "px;display:block}" +
    "html.dawn-focus-locked,html.dawn-focus-locked body{overflow:hidden!important;overscroll-behavior:none!important}";
  function injectCss(doc) {
    if (doc.getElementById("dawn-focus-lock-css")) return;
    var s = doc.createElement("style"); s.id = "dawn-focus-lock-css"; s.textContent = CSS; (doc.head || doc.documentElement).appendChild(s);
  }

  function findScroller(node) {
    var p = node && node.parentElement;
    while (p && p !== p.ownerDocument.body && p !== p.ownerDocument.documentElement) {
      try { var oy = getComputedStyle(p).overflowY; if ((oy === "auto" || oy === "scroll") && p.scrollHeight > p.clientHeight) return p; } catch (e) {}
      p = p.parentElement;
    }
    return null;
  }

  /**
   * Mount the toggle into `host` (the game surface, or a HUD bar with inline:true).
   * opts: label (aria-label/title), inline (in flow instead of absolute), corner ("right"|"left"),
   *       surface (element the guards protect; default host), locked (initial, default false), onChange(locked, ev).
   */
  function mount(host, opts) {
    opts = opts || {};
    var doc = host.ownerDocument, html = doc.documentElement, surface = opts.surface || host, locked = false, pinned = null;
    injectCss(doc);
    var btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "dawn-lock-toggle" + (opts.inline ? "" : " dfl-abs dfl-" + (opts.corner === "left" ? "left" : "right"));
    btn.setAttribute("data-dawn-focus-lock", VERSION);
    host.appendChild(btn);

    function guard(e) { if (locked && e.cancelable) e.preventDefault(); }
    // pinch anywhere, or a drag that starts on the game surface, never moves the page while locked
    function touchGuard(e) { if (locked && e.cancelable && ((e.touches && e.touches.length > 1) || surface.contains(e.target))) e.preventDefault(); }
    function pin() {
      if (pinned) return;
      var sc = findScroller(surface);
      pinned = { sc: sc, html: [html.style.overflow, html.style.overscrollBehavior], body: doc.body ? [doc.body.style.overflow, doc.body.style.overscrollBehavior] : null,
        sct: sc ? [sc.style.overflowY, sc.style.overscrollBehavior] : null, sx: (doc.defaultView || {}).scrollX || 0, sy: (doc.defaultView || {}).scrollY || 0 };
      html.classList.add("dawn-focus-locked");
      html.style.overflow = "hidden"; html.style.overscrollBehavior = "none";
      if (doc.body) { doc.body.style.overflow = "hidden"; doc.body.style.overscrollBehavior = "none"; }
      if (sc) { sc.style.overflowY = "hidden"; sc.style.overscrollBehavior = "none"; }
    }
    function release() {
      if (!pinned) return;
      html.classList.remove("dawn-focus-locked");
      html.style.overflow = pinned.html[0]; html.style.overscrollBehavior = pinned.html[1];
      if (doc.body && pinned.body) { doc.body.style.overflow = pinned.body[0]; doc.body.style.overscrollBehavior = pinned.body[1]; }
      if (pinned.sc && pinned.sct) { pinned.sc.style.overflowY = pinned.sct[0]; pinned.sc.style.overscrollBehavior = pinned.sct[1]; }
      pinned = null;
    }
    // a locked page never scrolls: undo any programmatic / keyboard scroll that slips through
    function onScroll() { var w = doc.defaultView; if (locked && pinned && w && (w.scrollX !== pinned.sx || w.scrollY !== pinned.sy)) w.scrollTo(pinned.sx, pinned.sy); }
    surface.addEventListener("touchmove", guard, { passive: false });
    surface.addEventListener("wheel", guard, { passive: false });
    doc.addEventListener("touchmove", touchGuard, { passive: false });
    doc.addEventListener("gesturestart", guard, { passive: false });
    doc.addEventListener("gesturechange", guard, { passive: false });
    if (doc.defaultView) doc.defaultView.addEventListener("scroll", onScroll, { passive: true });

    function render() {
      var st = locked ? "locked" : "unlocked";
      btn.innerHTML = icon(st);
      btn.setAttribute("aria-pressed", locked ? "true" : "false");
      btn.setAttribute("data-state", st);
      var label = typeof opts.label === "function" ? opts.label(locked) : (opts.label || "Lock");
      btn.setAttribute("aria-label", label); btn.title = label;
    }
    function apply(ev) {
      var was = locked; locked = next(locked, ev);
      if (locked) pin(); else release();
      render();
      if (was !== locked && opts.onChange) { try { opts.onChange(locked, ev); } catch (e) {} }
      return locked;
    }
    btn.addEventListener("click", function () { apply("toggle"); });
    locked = !!opts.locked; if (locked) pin(); render();

    return {
      el: btn,
      locked: function () { return locked; },
      roundStart: function () { return apply("roundStart"); },
      roundEnd: function () { return apply("roundEnd"); },
      toggle: function () { return apply("toggle"); },
      relabel: render,
      destroy: function () {
        release();
        surface.removeEventListener("touchmove", guard); surface.removeEventListener("wheel", guard);
        doc.removeEventListener("touchmove", touchGuard); doc.removeEventListener("gesturestart", guard); doc.removeEventListener("gesturechange", guard);
        if (doc.defaultView) doc.defaultView.removeEventListener("scroll", onScroll);
        if (btn.parentNode) btn.parentNode.removeChild(btn);
      }
    };
  }

  return { version: VERSION, MIN_HIT: MIN_HIT, ICON: ICON, next: next, icon: icon, CSS: CSS, mount: mount };
});
