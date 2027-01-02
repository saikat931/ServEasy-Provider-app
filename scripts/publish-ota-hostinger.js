#!/usr/bin/env node
/**
 * Self-Hosted OTA Publisher for ServEasy Provider App (Zero Expo Account / Zero eas login)
 *
 * Usage:
 *   npm run ota:hostinger
 *
 * Exports the Android Hermes bundle + assets, writes them into
 *   ../../backend/api/ota/bundles/provider/<runtimeVersion>/android/
 * along with update-info.json (fresh UUIDv4 + timestamp + extra.expoClient),
 * ready to be pushed to GitHub so Hostinger auto-deploys them.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execSync } = require('child_process');

const appRoot = path.resolve(__dirname, '..');
const appJsonPath = path.join(appRoot, 'app.json');
const appJson = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
const expoConfig = appJson.expo;
const runtimeVersion = String(expoConfig.runtimeVersion || expoConfig.version);
const targetDir = path.resolve(appRoot, '..', '..', 'backend', 'api', 'ota', 'bundles', 'provider', runtimeVersion, 'android');
const tempOut = path.join(appRoot, '.ota-dist-temp');

console.log(`[Hostinger OTA - Provider] Exporting Android bundle for runtimeVersion=${runtimeVersion}...`);
if (fs.existsSync(tempOut)) fs.rmSync(tempOut, { recursive: true, force: true });

execSync(`npx expo export --platform android --output-dir "${tempOut}"`, {
  cwd: appRoot,
  stdio: 'inherit',
});

if (!fs.existsSync(path.join(tempOut, 'metadata.json'))) {
  throw new Error('Export failed: metadata.json not found.');
}

fs.mkdirSync(path.dirname(targetDir), { recursive: true });
if (fs.existsSync(targetDir)) fs.rmSync(targetDir, { recursive: true, force: true });
fs.cpSync(tempOut, targetDir, { recursive: true });
fs.rmSync(tempOut, { recursive: true, force: true });

const updateInfo = {
  id: crypto.randomUUID(),
  createdAt: new Date().toISOString(),
  runtimeVersion,
  extra: {
    expoClient: expoConfig,
  },
};
fs.writeFileSync(path.join(targetDir, 'update-info.json'), JSON.stringify(updateInfo, null, 2) + '\n', 'utf8');

console.log(`[Hostinger OTA - Provider] Published bundle to: ${targetDir}`);
console.log(`[Hostinger OTA - Provider] Update ID: ${updateInfo.id}`);
console.log(`[Hostinger OTA - Provider] Next: commit & push backend/api/ota/bundles/provider/${runtimeVersion}/android to GitHub (Hostinger auto-deploys).`);

