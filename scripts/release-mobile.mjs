#!/usr/bin/env node
/**
 * One-command release helper (Windows, macOS, Linux). Needs only Node 20+, git and internet.
 *
 *   node scripts/release-mobile.mjs            pull, check, build the Android APK on EAS, download it to ./dist, push
 *   node scripts/release-mobile.mjs --ota      JS-only change: publish an over-the-air update instead of a new APK
 *   node scripts/release-mobile.mjs --skip-build   only pull, check and push
 *   node scripts/release-mobile.mjs --install  also install the APK on a phone connected with USB debugging (adb)
 *
 * The server deploys itself: pushing to main runs CI, and CI success triggers the deploy workflow.
 * Never put tokens in this file. Sign in once with `npx eas-cli login` (or set EXPO_TOKEN in your shell).
 */
import { spawnSync } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MOBILE = join(ROOT, 'mobile');
const args = new Set(process.argv.slice(2));
const win = process.platform === 'win32';
const say = (m) => console.log(`\n\x1b[36m▶ ${m}\x1b[0m`);
const ok = (m) => console.log(`\x1b[32m✔ ${m}\x1b[0m`);
const die = (m) => { console.error(`\n\x1b[31m✖ ${m}\x1b[0m`); process.exit(1); };

function run(cmd, a, { cwd = ROOT, capture = false, allowFail = false } = {}) {
  const r = spawnSync(cmd, a, { cwd, shell: win, stdio: capture ? ['inherit', 'pipe', 'inherit'] : 'inherit', encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0 && !allowFail) die(`Command failed: ${cmd} ${a.join(' ')}`);
  return capture ? r.stdout : r.status === 0;
}
const has = (cmd) => spawnSync(cmd, ['--version'], { shell: win, stdio: 'ignore' }).status === 0;

if (!has('git')) die('git is not installed.');
if (Number(process.versions.node.split('.')[0]) < 20) die('Node 20 or newer is required.');

say('1/6 Getting the latest code');
const dirty = run('git', ['status', '--porcelain'], { capture: true }).trim();
if (dirty) { say('You have local changes; keeping them safe while pulling'); run('git', ['stash', 'push', '-u', '-m', 'release-script-autostash']); }
run('git', ['pull', '--rebase', 'origin', 'main']);
if (dirty) run('git', ['stash', 'pop'], { allowFail: true });
ok('Code is up to date');

say('2/6 Installing phone-app packages');
if (!run('npm', ['ci', '--no-audit', '--no-fund'], { cwd: MOBILE, allowFail: true })) { say('npm ci failed (lock file out of date?), trying npm install'); run('npm', ['install', '--no-audit', '--no-fund'], { cwd: MOBILE }); }
ok('Packages installed');

say('3/6 Checking the code compiles');
run('npx', ['tsc', '--noEmit'], { cwd: MOBILE });
ok('TypeScript check passed');

const app = JSON.parse(readFileSync(join(MOBILE, 'app.json'), 'utf8')).expo;
if (!args.has('--skip-build')) {
  say('4/6 Signing in to Expo (EAS)');
  const who = spawnSync('npx', ['eas-cli', 'whoami'], { cwd: MOBILE, shell: win, encoding: 'utf8' });
  if (who.status !== 0) { console.log('Not signed in. A login prompt follows (or set EXPO_TOKEN and run again).'); run('npx', ['eas-cli', 'login'], { cwd: MOBILE }); }
  if (!app.extra?.eas?.projectId) { say('First run: linking this app to your Expo project'); run('npx', ['eas-cli', 'update:configure'], { cwd: MOBILE }); }
  ok('Signed in');

  if (args.has('--ota')) {
    say('5/6 Publishing an over-the-air update (no new APK needed)');
    run('npx', ['eas-cli', 'update', '--channel', 'production', '--message', `release ${new Date().toISOString().slice(0, 16)}`, '--non-interactive'], { cwd: MOBILE });
    ok('Update published. Phones pick it up the next time the app opens (or Settings, Check for updates).');
  } else {
    say('5/6 Building the Android APK on Expo (about 10 to 20 minutes; you can leave this running)');
    const out = run('npx', ['eas-cli', 'build', '-p', 'android', '--profile', 'preview', '--non-interactive', '--wait', '--json'], { cwd: MOBILE, capture: true });
    let url; for (let i = out.indexOf('['); i >= 0 && !url; i = out.indexOf('[', i + 1)) { try { url = JSON.parse(out.slice(i))[0]?.artifacts?.buildUrl; } catch { /* try the next bracket */ } }
    if (!url) die('Build finished but no download link was found. Open https://expo.dev, Builds, and download the APK there.');
    mkdirSync(join(ROOT, 'dist'), { recursive: true });
    const file = join(ROOT, 'dist', `livoriyo-${app.version}-${new Date().toISOString().slice(0, 10)}.apk`);
    say('Downloading the APK');
    const res = await fetch(url); if (!res.ok) die(`Download failed (${res.status}). Link: ${url}`);
    await pipeline(Readable.fromWeb(res.body), createWriteStream(file));
    ok(`APK saved: ${file}`);
    console.log(`Download link (also works on the phone): ${url}`);
    if (args.has('--install')) { if (has('adb')) run('adb', ['install', '-r', file]); else console.log('adb not found; copy the APK to the phone instead.'); }
  }
} else console.log('Skipping the build (--skip-build)');

say('6/6 Pushing any changes to main (this also deploys the server)');
const left = run('git', ['status', '--porcelain'], { capture: true }).trim();
if (left) { run('git', ['add', '-A']); run('git', ['commit', '-qm', `Release helper: ${new Date().toISOString().slice(0, 16)}`]); }
run('git', ['push', '-q', 'origin', 'HEAD:main'], { allowFail: true });
if (has('gh')) run('gh', ['run', 'list', '--limit', '3'], { allowFail: true });
ok('Done. CI runs on GitHub; when it passes, the server updates itself.');
