import { execSync } from 'node:child_process';

function detectJavaMajor() {
  try {
    const out = execSync('java -version 2>&1', { encoding: 'utf-8' });
    const m = out.match(/version\s+"(\d+)/);
    return m ? Number(m[1]) : 0;
  } catch {
    return 0;
  }
}

const javaMajor = detectJavaMajor();
console.log('=== Bharat HealthConnect — Firebase Emulator Suite Runner ===');
console.log(`Detected Java JDK major version: ${javaMajor || 'NOT FOUND'}`);

if (javaMajor < 21) {
  console.error('');
  console.error('BLOCKER: firebase-tools v15+ requires Java JDK 21 or newer to boot Firestore/Auth/Storage emulators.');
  console.error('Fix on Windows:');
  console.error('  1. Install Eclipse Temurin JDK 21: winget install EclipseAdoptium.Temurin.21.JDK');
  console.error('  2. Set JAVA_HOME to C:\\Program Files\\Eclipse Adoptium\\jdk-21... and prepend %JAVA_HOME%\\bin to PATH.');
  console.error('  3. Re-run: npm run test:emulator');
  process.exit(1);
}

const mode = process.argv[2] || 'test';
const env = {
  ...process.env,
  FIRESTORE_EMULATOR_HOST: process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080',
  FIREBASE_AUTH_EMULATOR_HOST: process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099',
  FIREBASE_STORAGE_EMULATOR_HOST: process.env.FIREBASE_STORAGE_EMULATOR_HOST || '127.0.0.1:9199',
  FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID || 'bharat-healthconnect-local',
};

const cmd =
  mode === 'demo'
    ? 'npx firebase emulators:exec --only firestore,auth,storage "npm run seed && npm run server"'
    : 'npx firebase emulators:exec --only firestore,auth,storage "npm test"';

console.log(`Executing against Firebase Emulator Suite (${env.FIRESTORE_EMULATOR_HOST})...`);
execSync(cmd, { stdio: 'inherit', env });
