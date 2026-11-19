const $ = id => document.getElementById(id);
const form = $('editor');
const fields = ['title','category','summary','description','cover','link','theme'];
let projects = [], token = '', selected = null, busy = false;
const notice = text => { $('notice').textContent = text; };
async function api(path = '', method = 'GET', data) {
  const response = await fetch('/api/studio' + path, {method, headers: {'Content-Type':'application/json', 'X-Market-Token':token}, body: data === undefined ? undefined : JSON.stringify(data)});
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}
function buttons() {
  $('save').disabled = busy || !token;
  $('delete').disabled = busy || !token;
  $('new').disabled = busy;
  $('list').querySelectorAll('button').forEach(button => { button.disabled = busy; });
}
function choose(p) {
  selected = p?.id ?? null;
  form.reset();
  for (const key of fields) form.elements[key].value = p?.[key] ?? (key === 'theme' ? 'monochrome' : '');
  for (const key of ['published','featured']) form.elements[key].checked = !!p?.[key];
  $('delete').hidden = !p; $('form-title').textContent = p ? 'Edit listing' : 'New listing';
  draw();
}
function draw() {
  $('list').replaceChildren();
  for (const p of projects) {
    const button = document.createElement('button'); button.className = 'stock-item'; button.type = 'button';
    button.setAttribute('aria-pressed', p.id === selected);
    const title = document.createElement('strong'); title.textContent = p.title;
    const meta = document.createElement('small'); meta.textContent = `${p.published ? 'Published' : 'Draft'} · ${p.category}`;
    button.append(title, meta); button.onclick = () => { notice(''); choose(p); form.elements.title.focus(); }; $('list').append(button);
  }
  if (!projects.length) $('list').textContent = 'No listings yet.';
  buttons();
}
async function refresh() {
  const data = await api(); token = data.token; projects = data.projects;
  $('logout').hidden = !data.authenticated;
  $('logout').elements.csrf.value = token;
  draw();
}
$('new').onclick = () => { notice(''); choose(null); form.elements.title.focus(); };
form.addEventListener('submit', async e => {
  e.preventDefault(); if (busy || !token) return;
  const values = Object.fromEntries(fields.map(k => [k, form.elements[k].value]));
  for (const key of ['published','featured']) values[key] = form.elements[key].checked;
  busy = true; buttons();
  try { const {id} = await api(selected ? `/${selected}` : '', selected ? 'PUT' : 'POST', values); await refresh(); choose(projects.find(p => p.id === id)); notice(values.published ? 'Listing saved and published.' : 'Draft saved.'); }
  catch (e) { notice(e.message || 'Could not save listing.'); }
  finally { busy = false; buttons(); }
});
$('delete').onclick = async () => {
  if (busy || !selected || !confirm('Delete this listing permanently?')) return;
  busy = true; buttons();
  try { await api(`/${selected}`, 'DELETE'); await refresh(); choose(null); notice('Listing deleted.'); }
  catch (e) { notice(e.message || 'Could not delete listing.'); }
  finally { busy = false; buttons(); }
};
refresh().catch(() => notice('Could not load the studio. Refresh to try again.'));
