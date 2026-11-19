import {readFileSync, writeFileSync} from 'node:fs';

// Reuse the storefront's original drawing rather than maintaining two copies.
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const artwork = html.match(/<svg class="market-mascots"[^>]*>([\s\S]*?)<\/svg>/)?.[1];
if (!artwork) throw new Error('Storefront mascot SVG not found');
const parts = artwork.trim().replace(/<g stroke="#[^"]+" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">/, '').replace(/<\/g>\s*$/, '')
  .split(/<!--\s*(?:Cat in a cardboard box|Box back|Box front|Cat paws|Box label|Price tag)\s*-->/);
if (parts.length !== 7 || parts.some(part => !part.trim())) throw new Error('Mascot drawing layer markers are missing');
writeFileSync(new URL('./art.generated.json', import.meta.url), JSON.stringify(parts));
