import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

assert.equal(process.platform, 'darwin', 'This integration test requires macOS Launch Services.');
const cli = fileURLToPath(new URL('../src-tauri/resources/cswitch', import.meta.url));
const sandbox = mkdtempSync(path.join(tmpdir(), 'claude-switch-native-launch-'));
const bundle = path.join(sandbox, 'Launch Probe.app');
const executable = path.join(bundle, 'Contents/MacOS/LaunchProbe');
const reports = path.join(sandbox, 'reports');
const home = path.join(sandbox, 'switch home');
const launches = [];

try {
  mkdirSync(path.dirname(executable), { recursive: true });
  mkdirSync(reports);
  mkdirSync(path.join(home, 'state'), { recursive: true });
  writeFileSync(path.join(bundle, 'Contents/Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>LaunchProbe</string>
<key>CFBundleIdentifier</key><string>dev.boergi.claudeswitch.probe.${Date.now()}</string>
<key>CFBundleName</key><string>Launch Probe</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleVersion</key><string>1</string>
<key>LSUIElement</key><true/>
</dict></plist>`);
  const swift = path.join(sandbox, 'LaunchProbe.swift');
  writeFileSync(swift, `import AppKit
import Foundation

let application = NSApplication.shared
application.setActivationPolicy(.prohibited)
let environment = ProcessInfo.processInfo.environment
let pid = ProcessInfo.processInfo.processIdentifier
let report: [String: Any] = [
    "pid": pid, "ppid": getppid(),
    "args": Array(CommandLine.arguments.dropFirst()),
    "profile": environment["CSWITCH_PROFILE"] as Any? ?? NSNull(),
    "config": environment["CLAUDE_CONFIG_DIR"] as Any? ?? NSNull(),
    "apiKey": environment["ANTHROPIC_API_KEY"] as Any? ?? NSNull(),
    "token": environment["CLAUDE_CODE_OAUTH_TOKEN"] as Any? ?? NSNull()
]
let directory = URL(fileURLWithPath: environment["CSWITCH_PROBE_OUTPUT"]!)
try JSONSerialization.data(withJSONObject: report).write(to: directory.appendingPathComponent("\\(pid).json"), options: .atomic)
Timer.scheduledTimer(withTimeInterval: 60, repeats: false) { _ in application.terminate(nil) }
application.run()
`);
  execFileSync('/usr/bin/swiftc', [swift, '-o', executable], { stdio: 'inherit' });
  execFileSync('/usr/bin/codesign', ['--force', '--sign', '-', bundle], { stdio: 'pipe' });
  writeFileSync(path.join(home, 'config.toml'), `[desktop]\nrouter_enabled = false\n[profiles.work]\nlabel = 'Arbeit'\n[profiles.personal]\nlabel = 'Privat'\n`);
  writeFileSync(path.join(home, 'state/desktop-install.json'), JSON.stringify({
    kind: 'mac-app', exe: executable, root: bundle, version: 'test', aumid: null, family: null, app_bundle: bundle,
  }));
  const env = { ...process.env, CSWITCH_HOME: home, CSWITCH_PROBE_OUTPUT: reports,
    ANTHROPIC_API_KEY: 'must-be-stripped', CLAUDE_CODE_OAUTH_TOKEN: 'must-be-stripped' };
  for (const profile of ['work', 'personal']) {
    execFileSync(cli, ['desktop', profile], { env, encoding: 'utf8', timeout: 30000 });
  }
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    const files = readdirSync(reports).filter(name => name.endsWith('.json'));
    if (files.length === 2) {
      launches.push(...files.map(file => JSON.parse(readFileSync(path.join(reports, file), 'utf8'))));
      break;
    }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.equal(launches.length, 2, 'both app instances must report a native launch');
  assert.notEqual(launches[0].pid, launches[1].pid);
  for (const profile of ['work', 'personal']) {
    const launch = launches.find(report => report.profile === profile);
    assert.ok(launch, `missing ${profile} instance`);
    assert.equal(launch.ppid, 1, 'Launch Services must detach the app from the CLI process tree');
    assert.deepEqual(launch.args, [`--user-data-dir=${path.join(home, 'profiles', profile, 'desktop')}`]);
    assert.equal(launch.config, path.join(home, 'profiles', profile, 'code'));
    assert.equal(launch.apiKey, null);
    assert.equal(launch.token, null);
  }
  const status = JSON.parse(execFileSync(cli, ['status', '--json'], { env, encoding: 'utf8', timeout: 30000 }));
  assert.equal(status.profiles.filter(profile => profile.desktop.running).length, 2, 'CLI must still recognize both running profiles');
  console.log('MACOS_LAUNCH_VERIFIED');
} finally {
  for (const file of readdirSync(reports).filter(name => name.endsWith('.json'))) {
    const { pid } = JSON.parse(readFileSync(path.join(reports, file), 'utf8'));
    try { process.kill(pid, 'SIGTERM'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
  }
  rmSync(sandbox, { recursive: true, force: true });
}
