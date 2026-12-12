let filter = 'All';

// Hero: every turn of the wheel answers a different request.
const ASKS = ['Something new?', 'A website?', 'A game mod?', 'A case study?'];
let ask = 0;
const heroWheel = mountWheel($('hero-wheel'));
function adapt() {
  ask = (ask + 1) % ASKS.length; $('ask').textContent = ASKS[ask];
  if (motionOk) $('ask').animate([{opacity:0, filter:'blur(14px)'}, {opacity:1, filter:'blur(0)'}], {duration:600, easing:'ease-out'});
  heroWheel.turn(1);
}
$('turn').onclick = $('hero-wheel').onclick = adapt;
heroWheel.turn(1);

function row(p) {
  const item = el('article', '', 'row'), title = el('h3'), text = el('div', '', 'row-text'), summary = el('p', p.summary);
  title.append(projectLink(p)); title.className = summary.className = 'reveal';
  const more = el('span', 'View project', 'more'); more.setAttribute('aria-hidden', 'true'); // the title link covers the row
  text.append(title, summary);
  if (p.link) text.append(el('span', p.link.startsWith('https://github.com/') ? 'Source on GitHub' : 'Live website', 'chip'));
  text.append(more);
  item.append(el('p', labelOf(p), 'group'), text, art(p));
  return item;
}
function render() {
  // The home page shows what Studio marks as recommended, or the newest few while nothing is marked.
  const picks = projects.filter(p => p.featured), shown = picks.length ? picks : projects.slice(0, 6);
  $('work-title').textContent = picks.length ? 'Recommended' : 'Work';
  $('all-work').textContent = projects.length > 1 ? `See all ${projects.length} projects` : 'See all work';
  const groups = ['All', ...WORK_GROUPS].filter(g => g === 'All' || shown.some(p => groupOf(p) === g));
  $('filters').hidden = groups.length < 3; // one category needs no filter
  $('filters').replaceChildren(...groups.map(g => {
    const button = el('button', g); button.type = 'button'; button.setAttribute('aria-pressed', g === filter);
    button.onclick = () => { filter = g; render(); [...$('filters').children].find(b => b.textContent === g).focus(); };
    return button;
  }));
  $('rows').replaceChildren(...shown.filter(p => filter === 'All' || groupOf(p) === filter).map(row));
  $('rows').querySelectorAll('.reveal').forEach(reveal);
  $('status').hidden = projects.length > 0;
  $('status').textContent = loadError ? 'The projects couldn’t load. Refresh to try again.' : 'No projects published yet.';
}
// Everything outside the main list that is built from the same projects.
function renderExtras() {
  $('index').replaceChildren(...projects.map(p => {
    const item = el('li'); item.append(projectLink(p), el('span', labelOf(p)));
    item.addEventListener('pointermove', e => {
      if (!p.cover || e.pointerType !== 'mouse') return;
      if ($('peek').getAttribute('src') !== p.cover) $('peek').src = p.cover;
      $('peek').hidden = false; $('peek').style.translate = `${e.clientX + 24}px ${e.clientY - 60}px`;
    });
    item.addEventListener('pointerleave', () => { $('peek').hidden = true; });
    return item;
  }));
  $('floats').replaceChildren(...projects.filter(p => p.cover).slice(0, 4).map(art));

  let at = 0;
  const slides = projects.filter(p => p.description || p.summary).sort((a, b) => !a.description - !b.description); // fuller write-ups first
  $('details').hidden = !slides.length;
  const show = step => {
    at = (at + step + slides.length) % slides.length;
    const p = slides[at];
    // Only the first two sentences; the popup has the rest.
    $('slide-text').textContent = (p.description || p.summary).match(/.+?(?:[.!?](?=\s)|$)/gs).slice(0, 2).join('');
    $('slide-title').replaceChildren(projectLink(p)); $('slide-group').textContent = labelOf(p);
    $('slide-dots').replaceChildren(...slides.map((_, i) => el('i', '', i === at ? 'on' : '')));
    if (step && motionOk) $('slide').animate([{opacity:0, filter:'blur(10px)', translate:`${step * 30}px 0`}, {opacity:1, filter:'blur(0)', translate:'0 0'}], {duration:500, easing:'ease-out'});
  };
  if (slides.length) show(0);
  $('slide-prev').onclick = () => show(-1); $('slide-next').onclick = () => show(1);
}
// The projects arrive after the browser has placed the page, so hold the position and then redo any #link.
const root = document.documentElement;
root.style.overflowAnchor = 'none';
const linked = performance.getEntriesByType('navigation')[0]?.type === 'navigate' && location.hash && $(location.hash.slice(1));
loaded.then(() => { render(); renderExtras(); if (linked) linked.scrollIntoView(); root.style.overflowAnchor = ''; showProject(); });
