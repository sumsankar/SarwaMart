import fs from 'fs';
import path from 'path';

const rootDir = path.resolve(process.cwd());
const pkgPath = path.join(rootDir, 'package.json');
const pbxprojPath = path.join(rootDir, 'ios', 'SarwaMart.xcodeproj', 'project.pbxproj');

const kind = (process.argv[2] || 'patch').toLowerCase();
if (!['build', 'patch', 'minor', 'major'].includes(kind)) {
  console.error('Usage: node scripts/bump-version.mjs <build|patch|minor|major>');
  process.exit(1);
}

const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const [major = 1, minor = 0, patch = 0] = String(pkg.version || '1.0.0')
  .split('.')
  .map(n => parseInt(n, 10) || 0);

let nextVersion = `${major}.${minor}.${patch}`;
if (kind === 'major') nextVersion = `${major + 1}.0.0`;
else if (kind === 'minor') nextVersion = `${major}.${minor + 1}.0`;
else if (kind === 'patch') nextVersion = `${major}.${minor}.${patch + 1}`;

const nextBuild = (Number(pkg.buildNumber) || 1) + 1;

pkg.version = nextVersion;
pkg.buildNumber = nextBuild;
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');

if (fs.existsSync(pbxprojPath)) {
  let pbx = fs.readFileSync(pbxprojPath, 'utf8');
  pbx = pbx.replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${nextVersion};`);
  pbx = pbx.replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${nextBuild};`);
  fs.writeFileSync(pbxprojPath, pbx, 'utf8');
}

console.log(`Updated SarwaMart version -> v${nextVersion} (Build ${nextBuild})`);
