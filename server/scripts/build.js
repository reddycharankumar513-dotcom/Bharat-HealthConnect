const { execSync } = require('child_process');

console.log('-------------------------------------------------------');
console.log('🔥 Bharat HealthConnect Server Build (Firebase Firestore)');
console.log('-------------------------------------------------------');

console.log('⚙️ Compiling CommonJS TypeScript (No SQL / No Prisma)...');
execSync('npx tsc', { stdio: 'inherit' });

console.log('-------------------------------------------------------');
console.log('✅ Server build completed with 0 errors!');
console.log('-------------------------------------------------------');
