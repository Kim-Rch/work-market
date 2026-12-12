// Page motion: smooth scrolling, words that blur into place, and the pinned wheel scene.
const motionOk = !matchMedia('(prefers-reduced-motion: reduce)').matches;

// Splits text into words so each can arrive a beat after the last.
function splitWords(node, count = {i: 0}) {
  for (const child of [...node.childNodes]) {
    if (child.nodeType !== Node.TEXT_NODE) { splitWords(child, count); continue; }
    child.replaceWith(...child.textContent.split(/(\s+)/).filter(Boolean).map(part => {
      if (!part.trim()) return part;
      const word = document.createElement('span');
      word.className = 'word'; word.textContent = part; word.style.setProperty('--i', count.i++);
      return word;
    }));
  }
}
const arrivals = new IntersectionObserver(entries => {
  for (const {target, isIntersecting} of entries) if (isIntersecting) { arrivals.unobserve(target); target.classList.add('in'); }
}, {rootMargin: '0px 0px -8% 0px'});
function reveal(node) {
  if (!motionOk) return;
  splitWords(node); node.classList.add('waiting'); arrivals.observe(node);
}
document.querySelectorAll('.reveal').forEach(reveal);

// What scrolls: the page, or on a wide gallery screen just its list of projects.
const list = document.getElementById('pieces');
const scroller = () => list && getComputedStyle(list).overflowY === 'auto' ? list : document.scrollingElement;

// Smooth scrolling: the mouse wheel sets a goal and the scroller glides to it.
if (motionOk) {
  let goal = 0, at = 0, last = 0, frame = 0, fresh = false, box = null;
  const stop = () => { cancelAnimationFrame(frame); frame = 0; };
  const glide = now => {
    if (Math.abs(box.scrollTop - at) > 2) { // something else moved the page, such as the scrollbar
      if (!fresh) return stop();
      at = box.scrollTop; // a key press was still scrolling when the glide began
    }
    fresh = false;
    at += (goal - at) * (1 - Math.exp(-Math.max(0, now - last) / 130)); last = now;
    if (Math.abs(goal - at) < 0.5) at = goal;
    box.scrollTop = at;
    frame = at === goal ? 0 : requestAnimationFrame(glide);
  };
  const glideTo = y => {
    if (!frame) box = scroller();
    goal = Math.max(0, Math.min(box.scrollHeight - box.clientHeight, y));
    if (!frame) { fresh = true; at = box.scrollTop; last = performance.now(); frame = requestAnimationFrame(glide); }
  };
  addEventListener('wheel', e => {
    if (e.defaultPrevented || !e.cancelable || e.target.closest?.('.menu-list') || e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    glideTo((frame ? goal : scroller().scrollTop) + e.deltaY * [1, 32, innerHeight][e.deltaMode]);
  }, {passive: false});
  for (const type of ['keydown', 'pointerdown', 'touchstart', 'popstate']) addEventListener(type, stop, {passive: true});
  document.addEventListener('click', e => {
    const link = e.target.closest('a[href*="#"]');
    if (!link || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || link.pathname !== '/') return;
    const section = document.querySelector(link.hash);
    if (!section) return;
    e.preventDefault(); history.pushState(null, '', link.href); section.focus({preventScroll: true});
    glideTo(section.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop));
  });
}

// Pinned scene: the panel opens to full screen, the wheel clunks round, and the words light up.
const scene = document.getElementById('scene'), sceneWords = document.getElementById('scene-words');
const footer = document.querySelector('footer'), mark = document.getElementById('mark');
const footCanvas = document.getElementById('foot-wheel');
const sceneWheel = scene && mountWheel(document.getElementById('scene-wheel')); // the scene and footer wheel are only on the home page
const footWheel = footCanvas && mountWheel(footCanvas);
if (scene) splitWords(sceneWords);
// Turns a steady number into notches: rest, swing, rest.
const clunk = turns => { const whole = Math.floor(turns), t = turns - whole; return (whole + t ** 3 * (10 - 15 * t + 6 * t * t)) * NOTCH; };
const clamp01 = n => Math.max(0, Math.min(1, n));
let queued = false;
function onScroll() {
  queued = false;
  document.body.classList.toggle('scrolled', scrollY > 20); // the menu bar only needs a backdrop once content passes under it
  mark.style.rotate = `${Math.round(scroller().scrollTop / 500) * 45}deg`;
  const box = scene?.getBoundingClientRect();
  if (box && box.top < innerHeight && box.bottom > 0) {
    const through = clamp01(-box.top / (box.height - innerHeight));
    scene.style.setProperty('--open', motionOk ? clamp01(1 - box.top / innerHeight) : 1);
    if (motionOk) sceneWheel.rotate(clunk(through * 6));
    [...sceneWords.children].forEach((word, i, all) => word.classList.toggle('lit', !motionOk || through * 1.15 > (i + 0.5) / all.length));
  }
  const footTop = footer?.getBoundingClientRect().top;
  if (footWheel && motionOk && footTop < innerHeight) footWheel.rotate(clunk((innerHeight - footTop) / 400));
}
addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(onScroll); } }, {passive: true, capture: true}); // capture also hears the list
addEventListener('resize', onScroll);
onScroll();
