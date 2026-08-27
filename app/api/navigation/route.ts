import { getDatabase, nextPosition, setSetting, snapshot } from '../../../db/index';
import { authConfigured, isAdmin } from '../../../lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function text(value: unknown, max = 100) { return String(value ?? '').trim().slice(0, max); }
function id(value: unknown) { const parsed = Number(value); return Number.isInteger(parsed) && parsed > 0 ? parsed : null; }
function validUrl(value: unknown) {
  const raw = text(value, 500);
  try { const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`); return ['http:', 'https:'].includes(url.protocol) ? url.toString() : null; } catch { return null; }
}

export async function GET() {
  const authenticated = await isAdmin();
  return Response.json({ ...snapshot(getDatabase(), authenticated), configured: authConfigured() });
}

function unauthorized() { return Response.json({ error: '请先输入管理密码' }, { status: 401 }); }

export async function POST(request: Request) {
  if (!(await isAdmin())) return unauthorized();
  const database = getDatabase();
  const body = await request.json() as Record<string, unknown>;
  if (body.type === 'category') {
    const name = text(body.name, 30);
    if (!name) return Response.json({ error: '请输入分类名称' }, { status: 400 });
    const row = database.prepare('SELECT COUNT(*) AS count FROM categories').get() as { count: number };
    database.prepare('INSERT INTO categories (name, position, is_private) VALUES (?, ?, ?)').run(name, Number(row.count), body.isPrivate ? 1 : 0);
  } else if (body.type === 'site') {
    const name = text(body.name, 60); const url = validUrl(body.url);
    if (!name || !url) return Response.json({ error: '请填写有效的名称和网址' }, { status: 400 });
    database.prepare('INSERT INTO sites (category_id, name, url, description, color, position, is_private) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(id(body.categoryId), name, url, text(body.description, 120), text(body.color, 20) || 'sage', nextPosition(database), body.isPrivate ? 1 : 0);
  } else if (body.type === 'divider') {
    const name = text(body.name, 40);
    if (!name) return Response.json({ error: '请输入分隔符名称' }, { status: 400 });
    database.prepare('INSERT INTO dividers (category_id, name, position, is_private) VALUES (?, ?, ?, ?)').run(id(body.categoryId), name, nextPosition(database), body.isPrivate ? 1 : 0);
  } else return Response.json({ error: '未知操作' }, { status: 400 });
  return Response.json({ ...snapshot(database, true), configured: true });
}

export async function PATCH(request: Request) {
  if (!(await isAdmin())) return unauthorized();
  const database = getDatabase();
  const body = await request.json() as Record<string, unknown>;
  if (body.type === 'settings') {
    const siteName = text(body.siteName, 30);
    if (!siteName) return Response.json({ error: '请输入站点名称' }, { status: 400 });
    setSetting('site_name', siteName, database);
    return Response.json({ ...snapshot(database, true), configured: true });
  }
  if (body.type === 'orderList') {
    if (body.scope === 'categories') {
      const orderedIds = Array.isArray(body.ids) ? body.ids.map(id).filter((value): value is number => value !== null) : [];
      const existingIds = (database.prepare('SELECT id FROM categories').all() as Array<{ id: number }>).map((row) => row.id);
      if (orderedIds.length !== existingIds.length || new Set(orderedIds).size !== orderedIds.length || existingIds.some((value) => !orderedIds.includes(value))) {
        return Response.json({ error: '分类排序数据不完整' }, { status: 400 });
      }
      database.exec('BEGIN IMMEDIATE');
      try {
        const update = database.prepare('UPDATE categories SET position = ? WHERE id = ?');
        orderedIds.forEach((value, position) => update.run(position, value));
        database.exec('COMMIT');
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
      return Response.json({ ...snapshot(database, true), configured: true });
    }
    if (body.scope === 'items') {
      const categoryId = id(body.categoryId);
      const orderedItems = Array.isArray(body.items) ? body.items.flatMap((value) => {
        if (!value || typeof value !== 'object') return [];
        const item = value as Record<string, unknown>;
        const itemId = id(item.id);
        const kind = item.kind === 'site' || item.kind === 'divider' ? item.kind : null;
        return itemId && kind ? [{ id: itemId, kind }] : [];
      }) : [];
      const existingItems = database.prepare(`
        SELECT kind, id FROM (
          SELECT 'site' AS kind, id, category_id FROM sites
          UNION ALL
          SELECT 'divider' AS kind, id, category_id FROM dividers
        ) WHERE category_id IS ?
      `).all(categoryId) as Array<{ id: number; kind: 'site' | 'divider' }>;
      const key = (item: { id: number; kind: string }) => `${item.kind}-${item.id}`;
      const orderedKeys = orderedItems.map(key);
      if (orderedItems.length !== existingItems.length || new Set(orderedKeys).size !== orderedKeys.length || existingItems.some((value) => !orderedKeys.includes(key(value)))) {
        return Response.json({ error: '站点排序数据不完整' }, { status: 400 });
      }
      database.exec('BEGIN IMMEDIATE');
      try {
        const updateSite = database.prepare('UPDATE sites SET position = ? WHERE id = ?');
        const updateDivider = database.prepare('UPDATE dividers SET position = ? WHERE id = ?');
        orderedItems.forEach((item, position) => (item.kind === 'site' ? updateSite : updateDivider).run(position, item.id));
        database.exec('COMMIT');
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
      return Response.json({ ...snapshot(database, true), configured: true });
    }
    return Response.json({ error: '未知排序范围' }, { status: 400 });
  }
  if (body.type === 'order') {
    const targetId = id(body.id);
    const targetType = body.targetType === 'category' || body.targetType === 'site' || body.targetType === 'divider' ? body.targetType : null;
    const direction = Number(body.direction) === -1 ? -1 : Number(body.direction) === 1 ? 1 : 0;
    if (!targetId || !targetType || !direction) return Response.json({ error: '排序参数无效' }, { status: 400 });

    const rows = targetType === 'category'
      ? database.prepare("SELECT 'category' AS kind, id, position FROM categories ORDER BY position, id").all() as Array<{ kind: string; id: number; position: number }>
      : database.prepare(`
          SELECT kind, id, position FROM (
            SELECT 'site' AS kind, id, category_id, position FROM sites
            UNION ALL
            SELECT 'divider' AS kind, id, category_id, position FROM dividers
          )
          WHERE category_id IS ?
          ORDER BY position, kind, id
        `).all(id(body.categoryId)) as Array<{ kind: string; id: number; position: number }>;
    const currentIndex = rows.findIndex((row) => row.kind === targetType && row.id === targetId);
    const neighbor = rows[currentIndex + direction];
    if (currentIndex < 0 || !neighbor) return Response.json({ ...snapshot(database, true), configured: true });

    const table = targetType === 'category' ? 'categories' : `${targetType}s`;
    const neighborTable = neighbor.kind === 'category' ? 'categories' : `${neighbor.kind}s`;
    database.exec('BEGIN IMMEDIATE');
    try {
      database.prepare(`UPDATE ${table} SET position = ? WHERE id = ?`).run(neighbor.position, targetId);
      database.prepare(`UPDATE ${neighborTable} SET position = ? WHERE id = ?`).run(rows[currentIndex].position, neighbor.id);
      database.exec('COMMIT');
    } catch (error) {
      database.exec('ROLLBACK');
      throw error;
    }
    return Response.json({ ...snapshot(database, true), configured: true });
  }
  const targetId = id(body.id);
  if (!targetId) return Response.json({ error: '记录不存在' }, { status: 400 });
  if (body.type === 'category') {
    const name = text(body.name, 30); if (!name) return Response.json({ error: '请输入分类名称' }, { status: 400 });
    database.prepare('UPDATE categories SET name = ?, is_private = ? WHERE id = ?').run(name, body.isPrivate ? 1 : 0, targetId);
  } else if (body.type === 'site') {
    const name = text(body.name, 60); const url = validUrl(body.url);
    if (!name || !url) return Response.json({ error: '请填写有效的名称和网址' }, { status: 400 });
    database.prepare('UPDATE sites SET category_id = ?, name = ?, url = ?, description = ?, color = ?, is_private = ? WHERE id = ?')
      .run(id(body.categoryId), name, url, text(body.description, 120), text(body.color, 20) || 'sage', body.isPrivate ? 1 : 0, targetId);
  } else if (body.type === 'divider') {
    const name = text(body.name, 40); if (!name) return Response.json({ error: '请输入分隔符名称' }, { status: 400 });
    database.prepare('UPDATE dividers SET category_id = ?, name = ?, is_private = ? WHERE id = ?').run(id(body.categoryId), name, body.isPrivate ? 1 : 0, targetId);
  } else return Response.json({ error: '未知操作' }, { status: 400 });
  return Response.json({ ...snapshot(database, true), configured: true });
}

export async function DELETE(request: Request) {
  if (!(await isAdmin())) return unauthorized();
  const database = getDatabase();
  const body = await request.json() as Record<string, unknown>; const targetId = id(body.id);
  if (!targetId) return Response.json({ error: '记录不存在' }, { status: 400 });
  if (body.type === 'category') {
    database.exec('BEGIN IMMEDIATE');
    try {
      database.prepare('UPDATE sites SET category_id = NULL WHERE category_id = ?').run(targetId);
      database.prepare('UPDATE dividers SET category_id = NULL WHERE category_id = ?').run(targetId);
      database.prepare('DELETE FROM categories WHERE id = ?').run(targetId);
      database.exec('COMMIT');
    } catch (error) { database.exec('ROLLBACK'); throw error; }
  } else if (body.type === 'site') database.prepare('DELETE FROM sites WHERE id = ?').run(targetId);
  else if (body.type === 'divider') database.prepare('DELETE FROM dividers WHERE id = ?').run(targetId);
  else return Response.json({ error: '未知操作' }, { status: 400 });
  return Response.json({ ...snapshot(database, true), configured: true });
}
