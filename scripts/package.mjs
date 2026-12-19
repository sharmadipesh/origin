import { execFileSync } from 'node:child_process';
import { mkdir, rm } from 'node:fs/promises';
await mkdir('release', { recursive: true });
await rm('release/origin-chrome.zip', { force: true });
execFileSync('zip', ['-rq', '../release/origin-chrome.zip', '.'], { cwd: 'dist' });
console.log('Ready to unzip and load: release/origin-chrome.zip');
