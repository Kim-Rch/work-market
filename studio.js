const $ = id => document.getElementById(id);
const form = $('editor');
const fields = ['title','category','summary','description','cover','link','theme'];
for (const group of WORK_GROUPS) {
  const options = document.createElement('optgroup'); options.label = group;
  options.append(...WORKS.filter(work => work.group === group).map(work => new Option(work.label)));
  form.elements.category.append(options);
}
let projects = [], token = '', selected = null, busy = false, uploadedCover = false;
const notice = text => { $('notice').textContent = text; };
async function api(path = '', method = 'GET', data) {
  const multipart = data instanceof FormData;
  const headers = {'X-Market-Token':token};
  if (data !== undefined && !multipart) headers['Content-Type'] = 'application/json';
  const response = await fetch('/api/studio' + path, {method, headers, body: multipart ? data : JSON.stringify(data)});
  const result = await response.json().catch(() => null);
  if (!response.ok) throw Error(result?.error || (response.status === 413 ? 'The cover and listing are too large to save together.' : 'Could not complete the request.'));
  return result;
}

async function imageForUpload(file, limit) {
  if (file.size > 20 * 1024 * 1024) throw Error('Choose an image under 20 MB.');
  if (limit < 4000) throw Error('Shorten the listing text before uploading a cover.');
  let bitmap;
  try { bitmap = await createImageBitmap(file); }
  catch { throw Error('Could not read the image. Choose a JPG, PNG, or WebP file.'); }
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    for (const longest of [1200, 960, 760, 600, 480, 360, 240, 160]) {
      const scale = Math.min(1, longest / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of [.86, .70, .55]) {
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', quality));
        if (blob && blob.size <= limit) return blob;
      }
    }
    throw Error('This image is too large to save. Try a smaller one.');
  } finally { bitmap.close(); }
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
  if (p) form.elements.category.value = workFor(p.category)?.label ?? ''; // older names move to the new list on save
  uploadedCover = p?.cover?.startsWith('/covers/') ?? false;
  $('uploaded-cover').hidden = !uploadedCover;
  if (uploadedCover) {
    form.elements.cover.value = '';
    $('cover-preview').src = p.cover;
  } else $('cover-preview').removeAttribute('src');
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
    const meta = document.createElement('small'); meta.textContent = `${p.featured ? '★ Recommended · ' : ''}${p.published ? 'Published' : 'Draft'} · ${p.category}`;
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
  values.keep_cover = uploadedCover && !form.elements.remove_cover.checked;
  const file = form.elements.cover_file.files[0];
  busy = true; buttons();
  try {
    let body = values;
    if (file) {
      notice('Preparing the cover image…');
      values.cover = '';
      const json = JSON.stringify(values);
      const image = await imageForUpload(file, 62500 - new TextEncoder().encode(json).length);
      body = new FormData();
      body.set('project', json);
      body.set('cover_file', image, 'cover');
    }
    const {id} = await api(selected ? `/${selected}` : '', selected ? 'PUT' : 'POST', body);
    await refresh(); choose(projects.find(p => p.id === id));
    notice(values.published ? 'Listing saved and published.' : 'Draft saved.');
  }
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
