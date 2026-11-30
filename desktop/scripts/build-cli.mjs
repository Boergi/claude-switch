import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const desktop = fileURLToPath(new URL('..', import.meta.url));
const root = path.dirname(desktop);
const upstream = JSON.parse(readFileSync(path.join(desktop, 'upstream.json'), 'utf8'));
execFileSync('git', ['diff', '--exit-code', upstream.revision, '--', 'src', 'Cargo.toml', 'Cargo.lock'], { cwd: root, stdio: 'inherit' });
const source = mkdtempSync(path.join(tmpdir(), 'claude-switch-cli-build-'));
const target = path.join(root, 'target/desktop-cli');
try {
  for (const entry of ['Cargo.toml', 'Cargo.lock', 'README.md', 'LICENSE', 'src', '.cargo']) {
    cpSync(path.join(root, entry), path.join(source, entry), { recursive: true });
  }
  const patch = path.join(desktop, 'patches/macos-launchservices.patch');
  execFileSync('git', ['apply', '--check', patch], { cwd: source, stdio: 'inherit' });
  execFileSync('git', ['apply', patch], { cwd: source, stdio: 'inherit' });
  const manifest = ['--manifest-path', path.join(source, 'Cargo.toml'), '--target-dir', target, '--locked'];
  execFileSync('cargo', ['test', ...manifest], { cwd: source, stdio: 'inherit' });
  if (process.argv.includes('--test-only')) {
    console.log('CLI_PATCH_VERIFIED');
  } else {
    execFileSync('cargo', ['build', '--release', ...manifest], { cwd: source, stdio: 'inherit' });
    const resources = path.join(desktop, 'src-tauri/resources');
    mkdirSync(resources, { recursive: true });
    copyFileSync(path.join(target, 'release/cswitch'), path.join(resources, 'cswitch'));
    chmodSync(path.join(resources, 'cswitch'), 0o755);
    console.log(`Bundled CLI from ${upstream.revision} with macOS Launch Services patch`);
    console.log('DESKTOP_CLI_BUILT');
  }
} finally {
  rmSync(source, { recursive: true, force: true });
}
