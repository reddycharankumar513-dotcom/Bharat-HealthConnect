import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
console.log('=== Bharat HealthConnect One-Command Environment Setup ===');

for (const pair of [
  ['.env.example', '.env'],
  ['server/.env.example', 'server/.env'],
]) {
  const src = path.join(root, pair[0]);
  const dst = path.join(root, pair[1]);
  if (fs.existsSync(src) && !fs.existsSync(dst)) {
    fs.copyFileSync(src, dst);
    console.log(`Created ${pair[1]} from ${pair[0]} template.`);
  }
}

execSync('npm --prefix server run build', { stdio: 'inherit' });
console.log('Setup complete. Run `npm run seed` (optional demo seed) and `npm run dev` + `npm run server`.');
