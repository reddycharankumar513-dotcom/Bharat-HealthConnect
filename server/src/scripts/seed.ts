import '../bootstrap.js';
import dotenv from 'dotenv';
import { runFirestoreSeed } from '../seedFirestore.js';

dotenv.config();

runFirestoreSeed()
  .then(() => {
    console.log('✅ Standalone Firestore Seed finished.');
    process.exit(0);
  })
  .catch((err) => {
    console.error('❌ Firestore Seed failed:', err);
    process.exit(1);
  });
