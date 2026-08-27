import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';

const projectDirectory = process.cwd();
const standaloneDirectory = path.join(projectDirectory, '.next', 'standalone');
const standaloneNextDirectory = path.join(standaloneDirectory, '.next');

if (!existsSync(standaloneDirectory)) {
  throw new Error('未找到 standalone 构建产物，请先执行 next build');
}

// A previous local production run may have created runtime data here.
// Never carry a SQLite database into a standalone artifact or Docker image.
rmSync(path.join(standaloneDirectory, 'data'), { recursive: true, force: true });
mkdirSync(standaloneNextDirectory, { recursive: true });
cpSync(path.join(projectDirectory, '.next', 'static'), path.join(standaloneNextDirectory, 'static'), { recursive: true });

const publicDirectory = path.join(projectDirectory, 'public');
if (existsSync(publicDirectory)) {
  cpSync(publicDirectory, path.join(standaloneDirectory, 'public'), { recursive: true });
}
