import { spawn, spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const isWin = process.platform === 'win32';
const javaBinName = isWin ? 'java.exe' : 'java';

function getJavaMajorVersion(javaHome) {
  if (!javaHome) return 0;
  const javaBin = path.join(javaHome, 'bin', javaBinName);
  if (!fs.existsSync(javaBin)) return 0;
  const res = spawnSync(javaBin, ['-version'], { encoding: 'utf8' });
  const output = `${res.stderr || ''}\n${res.stdout || ''}`;
  const match = output.match(/version "(\d+)(?:\.(\d+))?/);
  if (!match) return 0;
  const major = parseInt(match[1], 10);
  return major === 1 && match[2] ? parseInt(match[2], 10) : major;
}

function findJdk17Plus() {
  const current = process.env.JAVA_HOME;
  if (getJavaMajorVersion(current) >= 17) {
    return current;
  }

  const candidates = [];
  if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Android Studio.app/Contents/jbr/Contents/Home',
      '/Applications/Android Studio Preview.app/Contents/jbr/Contents/Home',
      '/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home',
      '/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home',
      '/usr/local/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home',
      '/usr/local/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home'
    );
    const jvmDir = '/Library/Java/JavaVirtualMachines';
    if (fs.existsSync(jvmDir)) {
      for (const entry of fs.readdirSync(jvmDir)) {
        candidates.push(path.join(jvmDir, entry, 'Contents', 'Home'));
      }
    }
  } else if (isWin) {
    candidates.push('C:\\Program Files\\Android\\Android Studio\\jbr');
  } else {
    candidates.push(
      '/usr/lib/jvm/java-21-openjdk-amd64',
      '/usr/lib/jvm/java-17-openjdk-amd64',
      '/usr/lib/jvm/default-java'
    );
  }

  for (const candidate of candidates) {
    if (getJavaMajorVersion(candidate) >= 17) {
      return candidate;
    }
  }
  return null;
}

function findAndroidHome() {
  const existing = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  if (existing && fs.existsSync(existing)) return existing;

  const home = os.homedir();
  const candidates =
    process.platform === 'darwin'
      ? [path.join(home, 'Library', 'Android', 'sdk')]
      : isWin
        ? [path.join(process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local'), 'Android', 'Sdk')]
        : [path.join(home, 'Android', 'Sdk')];

  return candidates.find(dir => fs.existsSync(dir)) || null;
}

const mode = (process.argv[2] || 'run').toLowerCase();
const extraArgs = process.argv.slice(3);

const env = { ...process.env };
const jdkHome = findJdk17Plus();
if (!jdkHome) {
  console.error(
    'Error: Android Gradle Plugin requires JDK 17+, but no compatible JDK was found.\n' +
      'Install JDK 17/21 or Android Studio, or set JAVA_HOME to a JDK 17+ installation.'
  );
  process.exit(1);
}

if (env.JAVA_HOME !== jdkHome) {
  console.log(`[android] Using JDK ${getJavaMajorVersion(jdkHome)} at ${jdkHome}`);
}
env.JAVA_HOME = jdkHome;

const androidHome = findAndroidHome();
if (androidHome) {
  env.ANDROID_HOME = androidHome;
  env.ANDROID_SDK_ROOT = androidHome;
}

const pathSep = isWin ? ';' : ':';
const prependPaths = [path.join(jdkHome, 'bin')];
if (androidHome) {
  prependPaths.push(
    path.join(androidHome, 'platform-tools'),
    path.join(androidHome, 'emulator')
  );
}
env.PATH = `${prependPaths.join(pathSep)}${pathSep}${env.PATH || ''}`;

let cmd;
let args;
let cwd = process.cwd();

if (mode === 'run') {
  cmd = isWin ? 'npx.cmd' : 'npx';
  args = ['react-native', 'run-android', ...extraArgs];
} else if (mode === 'apk') {
  cwd = path.join(process.cwd(), 'android');
  cmd = isWin ? 'gradlew.bat' : './gradlew';
  args = ['assembleDebug', ...extraArgs];
} else if (mode === 'release-apk') {
  cwd = path.join(process.cwd(), 'android');
  cmd = isWin ? 'gradlew.bat' : './gradlew';
  args = ['assembleRelease', ...extraArgs];
} else {
  console.error('Usage: node scripts/run-android.mjs <run|apk|release-apk> [args...]');
  process.exit(1);
}

const child = spawn(cmd, args, {
  cwd,
  env,
  stdio: 'inherit',
  shell: isWin,
});

child.on('exit', code => process.exit(code ?? 1));
