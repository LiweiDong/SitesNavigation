import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const projectDirectory = path.dirname(fileURLToPath(import.meta.url));
const standaloneServer = path.join(projectDirectory, '.next', 'standalone', 'server.js');

if (!existsSync(standaloneServer)) {
  console.error('未找到生产构建，请先执行 npm run build');
  process.exit(1);
}

await import(pathToFileURL(standaloneServer).href);
