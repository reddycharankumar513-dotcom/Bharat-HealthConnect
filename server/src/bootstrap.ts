import fs from 'fs';
import path from 'path';
import Module from 'module';

// Register server/node_modules for Vercel Services Lambda runtime where compiled
// dist files sit at /var/task/* while traced packages reside under /var/task/server/node_modules.
const candidateDirs = [
  path.join(__dirname, 'server', 'node_modules'),
  path.join(__dirname, 'node_modules'),
  path.resolve(__dirname, '..', 'server', 'node_modules'),
  path.resolve(__dirname, '..', 'node_modules'),
  path.resolve(__dirname, '..', '..', 'server', 'node_modules'),
  path.resolve(__dirname, '..', '..', 'node_modules'),
  path.join(process.cwd(), 'server', 'node_modules'),
  path.join(process.cwd(), 'node_modules'),
].filter((dir) => fs.existsSync(dir));

if (candidateDirs.length > 0) {
  process.env.NODE_PATH = process.env.NODE_PATH
    ? `${candidateDirs.join(path.delimiter)}${path.delimiter}${process.env.NODE_PATH}`
    : candidateDirs.join(path.delimiter);
  (Module as any)._initPaths();
}
