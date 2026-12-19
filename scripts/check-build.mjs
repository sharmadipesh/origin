import { readFile, access } from 'node:fs/promises';
const manifest = JSON.parse(await readFile('dist/manifest.json', 'utf8'));
const metadata = JSON.parse(await readFile('package.json', 'utf8'));
if (manifest.version !== metadata.version) throw Error('Manifest and package versions must match');
if (manifest.action.default_popup) throw Error('The toolbar must open the side panel, not a popup');
if (!manifest.permissions.includes('sidePanel'))
  throw Error('Native side panel permission is required');
if (manifest.manifest_version !== 3) throw Error('Manifest V3 is required');
for (const file of [
  manifest.background.service_worker,
  manifest.side_panel.default_path,
  'index.html',
  ...Object.values(manifest.icons),
])
  await access(`dist/${file}`);
for (const file of ['dist/index.html', 'dist/sidepanel.html']) {
  const html = await readFile(file, 'utf8');
  if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(html))
    throw Error('Inline scripts violate extension CSP');
  for (const match of html.matchAll(/(?:src|href)="\.\/([^"#?]+)"/g))
    await access(`dist/${match[1]}`);
}
console.log('Manifest, extension entries, icons, CSP and linked assets verified.');
