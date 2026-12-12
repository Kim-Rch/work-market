// /gallery shows every project; /gallery/<slug> shows one kind of work.
// The wheel is the dial: a click moves to the next gallery, a drag spins through them one notch at a time.
// It is a mouse and touch extra; the list of links does the same job for keyboards and screen readers.
const STOPS = [{label: 'All work'}, ...WORKS];
const pathOf = stop => stop.slug ? `/gallery/${stop.slug}` : '/gallery';
const inStop = stop => stop.slug ? projects.filter(p => workFor(p.category) === stop) : projects;
// Which gallery the address names: 0 is all work, -1 is an address that doesn't exist.
function stopFromPath() {
  const slug = location.pathname.split('/')[2] || '';
  return slug ? STOPS.findIndex(stop => stop.slug?.toLowerCase() === slug.toLowerCase()) : 0;
}
const wrap = i => (i + STOPS.length) % STOPS.length;

let at = stopFromPath(), tabs = [];
const canvas = $('gallery-wheel'), dial = mountWheel(canvas, {followsCursor: false});
dial.turn(1);

function piece(p) {
  const item = el('article', '', 'piece'), title = el('h2');
  title.append(projectLink(p));
  item.append(art(p), title, el('p', p.summary), el('p', labelOf(p), 'group'));
  if (p.featured) item.append(el('span', 'Recommended', 'badge'));
  return item;
}
function buildTabs() {
  tabs = STOPS.map((stop, i) => {
    const link = el('a', stop.label); link.href = pathOf(stop);
    link.append(el('span', String(inStop(stop).length)));
    link.addEventListener('click', e => { if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); if (i !== at) go(i, i - Math.max(at, 0)); });
    return link;
  });
  const all = el('div'); all.append(tabs[0]);
  $('tabs').replaceChildren(all, ...WORK_GROUPS.map(group => {
    const box = el('div');
    box.append(el('h2', group), ...tabs.filter((_, i) => STOPS[i].group === group));
    return box;
  }));
}
function show(direction = 0) {
  const stop = STOPS[at], shown = stop ? inStop(stop) : [];
  const heading = stop ? stop.label : 'No such gallery';
  document.title = `${heading}: Work Market`;
  $('gallery-title').textContent = heading;
  $('gallery-count').textContent = loadError || !stop ? '' : shown.length === 1 ? '1 project' : `${shown.length} projects`;
  tabs.forEach((tab, i) => { if (i === at) tab.setAttribute('aria-current', 'page'); else tab.removeAttribute('aria-current'); });
  if (tabs[at]) $('tabs').scrollLeft = tabs[at].offsetLeft - $('tabs').offsetLeft - 60; // on phones the list is a sideways strip
  $('pieces').replaceChildren(...shown.map(piece));
  if (direction) $('pieces').scrollTop = 0;
  $('status').hidden = shown.length > 0;
  $('status').textContent = loadError ? 'The projects couldn’t load. Refresh to try again.'
    : !stop ? 'That address doesn’t match any kind of work. Pick one from the list, or turn the wheel.'
    : 'Nothing here yet. Turn the wheel to see another kind of work.';
  if (direction && motionOk) $('gallery-main').animate([{opacity: 0, filter: 'blur(10px)', translate: `0 ${Math.sign(direction) * 40}px`}, {opacity: 1, filter: 'blur(0)', translate: '0 0'}], {duration: 450, easing: 'ease-out'});
}
function go(index, notches) {
  at = index; dial.turn(notches);
  history.pushState(null, '', pathOf(STOPS[at]));
  show(notches);
  if (scrollY > 0) scrollTo({top: 0, behavior: motionOk ? 'smooth' : 'auto'});
}
const next = () => go(wrap(at + 1), 1);

// Dragging: follow the pointer's angle around the hub and change gallery at every notch crossed.
let drag = null;
const angleAt = e => {
  const box = canvas.getBoundingClientRect();
  return Math.atan2(e.clientY - box.top - box.height / 2, e.clientX - box.left - box.width / 2);
};
canvas.addEventListener('pointerdown', e => {
  if (e.button || drag) return;
  canvas.setPointerCapture(e.pointerId);
  drag = {id: e.pointerId, x: e.clientX, y: e.clientY, last: angleAt(e), turned: 0, crossed: 0, moved: false};
});
canvas.addEventListener('pointermove', e => {
  if (drag?.id !== e.pointerId) return;
  if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
  drag.moved = true; canvas.classList.add('held');
  const now = angleAt(e), delta = now - drag.last;
  drag.last = now;
  drag.turned += Math.atan2(Math.sin(delta), Math.cos(delta)) / NOTCH; // the short way round, in notches
  dial.rotate(drag.turned * NOTCH);
  const crossed = Math.round(drag.turned);
  if (crossed !== drag.crossed) {
    const direction = crossed - drag.crossed;
    drag.crossed = crossed; at = wrap((at + direction) % STOPS.length); show(direction);
  }
});
function release(e) {
  if (drag?.id !== e.pointerId) return;
  const {moved, turned, crossed} = drag;
  drag = null; canvas.classList.remove('held');
  if (!moved) { if (e.type === 'pointerup') next(); return; }
  dial.turn(crossed - turned); // settle into the notch
  if (crossed && at >= 0 && pathOf(STOPS[at]) !== location.pathname) history.pushState(null, '', pathOf(STOPS[at]));
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);

addEventListener('popstate', () => {
  if (!location.pathname.startsWith('/gallery')) return; // a project popup; catalog.js opens it
  const index = stopFromPath();
  if (index !== at) { const notches = index - at; at = index; dial.turn(notches); show(notches); }
});
loaded.then(() => { buildTabs(); show(); });
