import { mkdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

type NavigationDatabase = DatabaseSync;

const globalDatabase = globalThis as typeof globalThis & {
  navigationDatabase?: NavigationDatabase;
};

function initialize(database: NavigationDatabase) {
  database.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      position INTEGER NOT NULL DEFAULT 0,
      is_private INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS sites (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      url TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT 'sage',
      position INTEGER NOT NULL DEFAULT 0,
      is_private INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS dividers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      position INTEGER NOT NULL DEFAULT 0,
      is_private INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sites_category_id ON sites(category_id);
    CREATE INDEX IF NOT EXISTS idx_dividers_category_id ON dividers(category_id);
  `);

  const categoryColumns = database.prepare('PRAGMA table_info(categories)').all() as Array<{ name: string }>;
  if (!categoryColumns.some((column) => column.name === 'is_private')) database.exec('ALTER TABLE categories ADD COLUMN is_private INTEGER NOT NULL DEFAULT 0');
  const siteColumns = database.prepare('PRAGMA table_info(sites)').all() as Array<{ name: string }>;
  if (!siteColumns.some((column) => column.name === 'is_private')) database.exec('ALTER TABLE sites ADD COLUMN is_private INTEGER NOT NULL DEFAULT 0');
  const dividerColumns = database.prepare('PRAGMA table_info(dividers)').all() as Array<{ name: string }>;
  if (!dividerColumns.some((column) => column.name === 'is_private')) database.exec('ALTER TABLE dividers ADD COLUMN is_private INTEGER NOT NULL DEFAULT 0');
  const addSetting = database.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  addSetting.run('site_name', '方舟');
  addSetting.run('session_secret', randomBytes(32).toString('hex'));
  addSetting.run('session_max_age_days', '180');

  const row = database.prepare('SELECT COUNT(*) AS count FROM categories').get() as { count: number };
  if (Number(row.count) > 0) return;

  database.exec('BEGIN IMMEDIATE');
  try {
    const addCategory = database.prepare('INSERT INTO categories (name, position) VALUES (?, ?)');
    addCategory.run('工作', 0); addCategory.run('设计', 1); addCategory.run('开发', 2);
    const categoryRows = database.prepare('SELECT id, name FROM categories').all() as Array<{ id: number; name: string }>;
    const ids = Object.fromEntries(categoryRows.map((item) => [item.name, item.id]));
    const addSite = database.prepare('INSERT INTO sites (name, url, description, color, category_id, position) VALUES (?, ?, ?, ?, ?, ?)');
    [
      ['Linear', 'https://linear.app', '产品与任务管理', 'purple', ids['工作']],
      ['Notion', 'https://notion.so', '笔记、文档与知识库', 'cream', ids['工作']],
      ['Figma', 'https://figma.com', '设计与原型协作', 'coral', ids['设计']],
      ['Pinterest', 'https://pinterest.com', '灵感与视觉收藏', 'red', ids['设计']],
      ['GitHub', 'https://github.com', '代码仓库与项目', 'ink', ids['开发']],
      ['Vercel', 'https://vercel.com', '部署与网站分析', 'blue', ids['开发']],
    ].forEach((site, position) => addSite.run(...site, position));
    database.exec('COMMIT');
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}

export function getDatabase() {
  if (globalDatabase.navigationDatabase) return globalDatabase.navigationDatabase;
  const workingDirectory = process.cwd();
  const isLocalStandalone = path.basename(workingDirectory) === 'standalone'
    && path.basename(path.dirname(workingDirectory)) === '.next';
  const projectDirectory = isLocalStandalone
    ? path.dirname(path.dirname(workingDirectory))
    : workingDirectory;
  const dataDirectory = path.join(projectDirectory, 'data');
  mkdirSync(dataDirectory, { recursive: true });
  const database = new DatabaseSync(path.join(/* turbopackIgnore: true */ dataDirectory, 'navigation.sqlite'));
  initialize(database);
  globalDatabase.navigationDatabase = database;
  return database;
}

export function snapshot(database = getDatabase(), authenticated = false) {
  if (authenticated) return {
    authenticated,
    siteName: getSetting('site_name', database) || '方舟',
    categories: database.prepare('SELECT id, name, position, is_private AS isPrivate FROM categories ORDER BY position, id').all(),
    sites: database.prepare('SELECT id, category_id AS categoryId, name, url, description, color, position, is_private AS isPrivate FROM sites ORDER BY position, id').all(),
    dividers: database.prepare('SELECT id, category_id AS categoryId, name, position, is_private AS isPrivate FROM dividers ORDER BY position, id').all(),
  };
  return {
    authenticated,
    siteName: getSetting('site_name', database) || '方舟',
    categories: database.prepare('SELECT id, name, position, is_private AS isPrivate FROM categories WHERE is_private = 0 ORDER BY position, id').all(),
    sites: database.prepare(`SELECT s.id, s.category_id AS categoryId, s.name, s.url, s.description, s.color, s.position, s.is_private AS isPrivate FROM sites s LEFT JOIN categories c ON c.id = s.category_id WHERE s.is_private = 0 AND (s.category_id IS NULL OR COALESCE(c.is_private, 0) = 0) ORDER BY s.position, s.id`).all(),
    dividers: database.prepare(`SELECT d.id, d.category_id AS categoryId, d.name, d.position, d.is_private AS isPrivate FROM dividers d LEFT JOIN categories c ON c.id = d.category_id WHERE d.is_private = 0 AND (d.category_id IS NULL OR COALESCE(c.is_private, 0) = 0) ORDER BY d.position, d.id`).all(),
  };
}

export function nextPosition(database = getDatabase()) {
  const row = database.prepare('SELECT MAX(position) AS position FROM (SELECT position FROM sites UNION ALL SELECT position FROM dividers)').get() as { position: number | null };
  return Number(row.position ?? -1) + 1;
}

export function getSetting(key: string, database = getDatabase()) {
  return (database.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined)?.value ?? null;
}

export function setSetting(key: string, value: string, database = getDatabase()) {
  database.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
}
