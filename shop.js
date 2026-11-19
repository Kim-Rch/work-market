const $ = id => document.getElementById(id);
const el = (tag, text, cls) => { const node = document.createElement(tag); if (text) node.textContent = text; if (cls) node.className = cls; return node; };
let projects = [], category = '', savedOnly = false, ready = false, loadError = false;
const gamesCategory = 'Games Mod';
let saved = new Set();
try { const value = JSON.parse(localStorage.getItem('market-shortlist') || '[]'); if (Array.isArray(value)) saved = new Set(value); } catch {}
const revealMotion = matchMedia('(prefers-reduced-motion: no-preference)');
const revealedProjects = new Set();
const markRevealed = node => {
  if (node.dataset.revealProject) revealedProjects.add(node.dataset.revealProject);
};
const revealObserver = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
  for (const {target, isIntersecting} of entries) {
    if (!isIntersecting || !target.isConnected) continue;
    revealObserver.unobserve(target);
    markRevealed(target);
    target.classList.remove('scroll-reveal-pending');
    if (revealMotion.matches && !target.matches(':focus-within')) {
      target.classList.add('scroll-reveal');
      const clear = () => target.classList.remove('scroll-reveal');
      target.addEventListener('animationend', clear, {once:true});
      target.addEventListener('animationcancel', clear, {once:true});
    }
  }
}) : null;
function watchReveal(node) {
  if (!revealObserver || revealedProjects.has(node.dataset.revealProject)) return;
  if (node.getBoundingClientRect().top < document.documentElement.clientHeight) markRevealed(node);
  else {
    node.classList.add('scroll-reveal-pending');
    revealObserver.observe(node);
  }
}
document.querySelectorAll('#catalog .section-head, #about').forEach(watchReveal);

function art(project) {
  const game = project.category === gamesCategory;
  const panel = el('div', '', `art ${project.theme}${game ? ' game-art' : ''}`);
  const mark = el('span', game ? (project.theme === 'afterhours' ? '▥' : '✿') : {orchard:'✿',afterhours:'◉',fieldnotes:'✷',monochrome:'✳'}[project.theme], 'art-mark');
  mark.setAttribute('aria-hidden', 'true');
  panel.append(mark, el('span', project.title, 'art-name'), el('span', game ? 'Stardew Valley' : project.category, 'art-label'));
  if (project.cover) {
    const image = el('img'); image.alt = `${project.title} cover`; image.loading = 'lazy';
    image.addEventListener('error', () => image.remove()); image.src = project.cover; panel.append(image);
  }
  return panel;
}
function render() {
  const gamesMode = category === gamesCategory;
  $('catalog').classList.toggle('is-games-mod', gamesMode);
  const query = $('search').value.trim().toLowerCase();
  const results = projects.filter(p => (!category || p.category === category) && (!savedOnly || saved.has(p.id)) && `${p.title} ${p.summary} ${p.category}`.toLowerCase().includes(query));
  $('shortlist').setAttribute('aria-pressed', savedOnly);
  $('saved-count').textContent = projects.filter(p => saved.has(p.id)).length;
  $('count').textContent = ready ? `${results.length} ${results.length === 1 ? 'LISTING' : 'LISTINGS'}` : loadError ? 'UNAVAILABLE' : 'Loading listings…';
  $('empty').hidden = !loadError && (!ready || !!results.length);
  $('empty').textContent = loadError ? 'The catalog couldn’t load. Refresh to try again.' : savedOnly ? 'No saved listings match. Try clearing the filters or saving a project.' : 'Nothing on this shelf. Try another search or category.';
  $('filters').replaceChildren(...['', ...new Set(projects.map(p => p.category))].map(name => {
    const button = el('button', name || 'All work', `pill${category === name ? ' active' : ''}`);
    if (name === gamesCategory) button.classList.add('games-filter');
    button.setAttribute('aria-pressed', category === name);
    button.onclick = () => { category = name; render(); [...$('filters').children].find(b => b.textContent === button.textContent)?.focus(); };
    return button;
  }));
  const grid = $('grid');
  for (const card of grid.children) revealObserver?.unobserve(card);
  grid.replaceChildren(...results.map(p => {
    const card = el('article', '', 'card'); const link = el('a', '', 'listing');
    card.dataset.revealProject = p.id;
    link.href = `/projects/${p.id}`;
    link.addEventListener('click', e => { if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); history.pushState({marketProject:true}, '', link.href); showProject(); });
    const text = el('div', '', 'card-text');
    text.append(el('p', p.category + (p.featured ? ' / FEATURED' : ''), 'label'), el('h3', p.title), el('p', p.summary, 'summary'), el('span', 'View listing ↗', 'view'));
    link.append(art(p), text);
    const heart = el('button', saved.has(p.id) ? '♥' : '♡', 'heart');
    heart.dataset.save = p.id; heart.setAttribute('aria-label', `Shortlist ${p.title}`); heart.setAttribute('aria-pressed', saved.has(p.id));
    heart.onclick = () => {
      if (saved.has(p.id)) saved.delete(p.id); else saved.add(p.id);
      try { localStorage.setItem('market-shortlist', JSON.stringify([...saved])); } catch {}
      render(); ($('grid').querySelector(`[data-save="${p.id}"]`) || $('shortlist')).focus();
    };
    card.append(link, heart); return card;
  }));
  for (const card of grid.children) watchReveal(card);
}
function showProject() {
  const id = location.pathname.match(/^\/projects\/(\d+)$/)?.[1];
  if (!id) { if ($('detail').open) $('detail').close(); return; }
  const project = projects.find(p => p.id === Number(id));
  $('detail-art').replaceChildren(...(project ? [art(project)] : []));
  $('detail-category').textContent = project?.category || 'WORK MARKET';
  $('detail-title').textContent = project?.title || (loadError ? 'Catalog unavailable' : 'Listing not found');
  $('detail-summary').textContent = project?.summary || '';
  $('detail-description').textContent = project?.description || '';
  $('detail-link').hidden = !project?.link;
  $('detail-link').textContent = project?.category === gamesCategory && project.link.startsWith('https://github.com/') ? 'View on GitHub ↗' : 'Visit project ↗';
  if (project?.link) $('detail-link').href = project.link; else $('detail-link').removeAttribute('href');
  if (!$('detail').open) $('detail').showModal();
}
function closeProject() {
  if (history.state?.marketProject) history.back(); else { history.replaceState(null, '', '/'); showProject(); }
}
$('close-detail').onclick = closeProject;
$('detail').addEventListener('cancel', e => { e.preventDefault(); closeProject(); });
addEventListener('popstate', showProject);
$('search').addEventListener('input', render);
$('shortlist').onclick = () => { savedOnly = !savedOnly; if (savedOnly) { category = ''; $('search').value = ''; location.hash = 'catalog'; } render(); };
const catVideo = $('cat-pop'), replayCat = $('replay-cat');
if (catVideo && replayCat && catVideo.canPlayType('video/webm; codecs="vp9"')) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const updateCatControl = () => {
    replayCat.textContent = catVideo.ended ? '↻ Replay' : catVideo.paused ? '▷ Play' : 'Ⅱ Pause';
    replayCat.setAttribute('aria-label', `${catVideo.ended ? 'Replay' : catVideo.paused ? 'Play' : 'Pause'} cat animation`);
  };
  const showStaticCat = () => { catVideo.pause(); catVideo.hidden = true; updateCatControl(); };
  const playCat = async () => {

    if (!catVideo.hasAttribute('src')) catVideo.src = catVideo.dataset.src;
    if (catVideo.ended) catVideo.currentTime = 0;
    try {
      await catVideo.play();
      if (!catVideo.paused) catVideo.hidden = false;
    } catch { showStaticCat(); }
  };
  for (const event of ['playing', 'pause', 'ended']) catVideo.addEventListener(event, updateCatControl);
  catVideo.addEventListener('error', showStaticCat);
  reducedMotion.addEventListener('change', e => {

    if (e.matches) showStaticCat();
  });
  updateCatControl();
  replayCat.hidden = false;
  replayCat.addEventListener('click', () => {
    if (catVideo.paused) playCat(); else catVideo.pause();
  });
  if (!reducedMotion.matches) playCat();
}

fetch('/api/projects').then(r => { if (!r.ok) throw Error(); return r.json(); }).then(data => { projects = data; ready = true; }).catch(() => { loadError = true; }).finally(() => { render(); showProject(); });
