import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
console.log('=== Bharat HealthConnect One-Command Environment Setup ===');

// 1. Check Node.js prerequisite (>= 20)
const nodeMajor = Number(process.versions.node.split('.')[0]);
if (Number.isNaN(nodeMajor) || nodeMajor < 20) {
  console.error(`Error: Node.js v20+ is required (detected v${process.versions.node}).`);
  process.exit(1);
}
console.log(`✔ Node.js v${process.versions.node} verified.`);

// 2. Install dependencies only when missing (never overwrites locked installs)
if (!fs.existsSync(path.join(root, 'node_modules'))) {
  console.log('Installing root frontend dependencies...');
  execSync('npm install', { stdio: 'inherit' });
}
if (!fs.existsSync(path.join(root, 'server', 'node_modules'))) {
  console.log('Installing server backend dependencies...');
  execSync('npm --prefix server install', { stdio: 'inherit' });
}

// 3. Copy missing environment templates without overwriting existing secrets
for (const pair of [
  ['.env.example', '.env'],
  ['server/.env.example', 'server/.env'],
]) {
  const src = path.join(root, pair[0]);
  const dst = path.join(root, pair[1]);
  if (fs.existsSync(src) && !fs.existsSync(dst)) {
    fs.copyFileSync(src, dst);
    console.log(`✔ Created ${pair[1]} from ${pair[0]} template.`);
  } else if (fs.existsSync(dst)) {
    console.log(`✔ Preserved existing ${pair[1]} (secrets untouched).`);
  }
}

// 4. Build backend & frontend bundles
console.log('Building backend TypeScript service...');
execSync('npm --prefix server run build', { stdio: 'inherit' });

console.log('Building frontend production bundle...');
execSync('npm run build', { stdio: 'inherit' });

console.log('');
console.log('=== Setup Complete ===');
console.log('Start backend : npm run server      (http://localhost:5000/api/health)');
console.log('Start frontend: npm run dev         (http://localhost:5173)');
console.log('Demo seed     : npm run seed        (Synthetic accounts / Demo@1234)');
console.log('Run tests     : npm test && npm run test:unit && npm run test:e2e');
