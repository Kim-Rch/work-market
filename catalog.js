// Shared by the home page and the gallery: projects, their popup, and the Projects menu.
const $ = id => document.getElementById(id);
const el = (tag, text, cls) => { const node = document.createElement(tag); if (text) node.textContent = text; if (cls) node.className = cls; return node; };
let projects = [], loadError = false;
const groupOf = p => workFor(p.category)?.group || 'Other projects';
const labelOf = p => workFor(p.category)?.label || p.category;

// Projects menu: opens on hover with a mouse, toggles with touch or keyboard.
const menu = document.querySelector('.menu'), menuButton = menu.querySelector('button');
const setMenu = open => menuButton.setAttribute('aria-expanded', open);
menuButton.onclick = e => setMenu((e.detail && e.pointerType === 'mouse') || menuButton.getAttribute('aria-expanded') !== 'true');
menu.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') setMenu(true); });
menu.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') setMenu(false); });
menu.addEventListener('focusout', e => { if (!menu.contains(e.relatedTarget)) setMenu(false); });
menu.addEventListener('keydown', e => { if (e.key === 'Escape') { setMenu(false); menuButton.focus(); } });

function art(project) {
  const panel = el('div', '', `art ${project.theme}`);
  const mark = $('mark').cloneNode(true); mark.removeAttribute('id'); mark.removeAttribute('style'); panel.append(mark); // shows when there is no cover
  if (project.cover) {
    const image = el('img'); image.alt = `${project.title} cover`; image.loading = 'lazy';
    image.addEventListener('error', () => image.remove()); image.src = project.cover; panel.append(image);
  }
  return panel;
}
function projectLink(p) {
  const link = el('a', p.title); link.href = `/projects/${p.id}`;
  link.addEventListener('click', e => { if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); history.pushState({marketProject:true}, '', link.href); if (menu.contains(link)) menuButton.focus(); showProject(); });
  return link;
}
function showProject() {
  const id = location.pathname.match(/^\/projects\/(\d+)$/)?.[1];
  if (!id) { if ($('detail').open) $('detail').close(); return; }
  const project = projects.find(p => p.id === Number(id));
  $('detail-art').replaceChildren(...(project ? [art(project)] : []));
  $('detail-category').textContent = project ? labelOf(project) : '';
  $('detail-title').textContent = project?.title || (loadError ? 'Projects unavailable' : 'Project not found');
  $('detail-summary').textContent = project?.summary || '';
  $('detail-description').textContent = project?.description || '';
  $('detail-link').hidden = !project?.link;
  $('detail-link').textContent = project?.link?.startsWith('https://github.com/') ? 'View on GitHub' : 'Visit project';
  if (project?.link) $('detail-link').href = project.link; else $('detail-link').removeAttribute('href');
  if (!$('detail').open) $('detail').showModal();
}
let closing = false; // history.back() is slow enough for a second click to leave the site
function closeProject() {
  if (closing) return;
  if (history.state?.marketProject) { closing = true; history.back(); } else { history.replaceState(null, '', '/'); showProject(); }
}
$('close-detail').onclick = closeProject;
$('detail').addEventListener('cancel', e => { e.preventDefault(); closeProject(); });
addEventListener('popstate', () => { closing = false; showProject(); });


const loaded = fetch('/api/projects').then(r => { if (!r.ok) throw Error(); return r.json(); }).then(data => { projects = data; }).catch(() => { loadError = true; }).then(() => {
  menu.hidden = !projects.length;
  const picks = projects.filter(p => p.featured), all = el('a', 'All projects'); all.href = '/gallery';
  $('menu-list').replaceChildren(...(picks.length ? picks : projects.slice(0, 6)).map(projectLink), all);
});
