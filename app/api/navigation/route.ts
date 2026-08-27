import { getDatabase, nextPosition, snapshot } from '../../../db/index';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function text(value: unknown, max = 100) { return String(value ?? '').trim().slice(0, max); }
function id(value: unknown) { const parsed = Number(value); return Number.isInteger(parsed) && parsed > 0 ? parsed : null; }
function validUrl(value: unknown) {
  const raw = text(value, 500);
  try { const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`); return ['http:', 'https:'].includes(url.protocol) ? url.toString() : null; } catch { return null; }
}

export async function GET() {
  return Response.json(snapshot());
}

export async function POST(request: Request) {
  const database = getDatabase();
  const body = await request.json() as Record<string, unknown>;
  if (body.type === 'category') {
    const name = text(body.name, 30);
    if (!name) return Response.json({ error: '请输入分类名称' }, { status: 400 });
    const row = database.prepare('SELECT COUNT(*) AS count FROM categories').get() as { count: number };
    database.prepare('INSERT INTO categories (name, position) VALUES (?, ?)').run(name, Number(row.count));
  } else if (body.type === 'site') {
    const name = text(body.name, 60); const url = validUrl(body.url);
    if (!name || !url) return Response.json({ error: '请填写有效的名称和网址' }, { status: 400 });
    database.prepare('INSERT INTO sites (category_id, name, url, description, color, position) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id(body.categoryId), name, url, text(body.description, 120), text(body.color, 20) || 'sage', nextPosition(database));
  } else if (body.type === 'divider') {
    const name = text(body.name, 40);
    if (!name) return Response.json({ error: '请输入分隔符名称' }, { status: 400 });
    database.prepare('INSERT INTO dividers (category_id, name, position) VALUES (?, ?, ?)').run(id(body.categoryId), name, nextPosition(database));
  } else return Response.json({ error: '未知操作' }, { status: 400 });
  return Response.json(snapshot(database));
}

export async function PATCH(request: Request) {
  const database = getDatabase();
  const body = await request.json() as Record<string, unknown>; const targetId = id(body.id);
  if (!targetId) return Response.json({ error: '记录不存在' }, { status: 400 });
  if (body.type === 'category') {
    const name = text(body.name, 30); if (!name) return Response.json({ error: '请输入分类名称' }, { status: 400 });
    database.prepare('UPDATE categories SET name = ? WHERE id = ?').run(name, targetId);
  } else if (body.type === 'site') {
    const name = text(body.name, 60); const url = validUrl(body.url);
    if (!name || !url) return Response.json({ error: '请填写有效的名称和网址' }, { status: 400 });
    database.prepare('UPDATE sites SET category_id = ?, name = ?, url = ?, description = ?, color = ? WHERE id = ?')
      .run(id(body.categoryId), name, url, text(body.description, 120), text(body.color, 20) || 'sage', targetId);
  } else if (body.type === 'divider') {
    const name = text(body.name, 40); if (!name) return Response.json({ error: '请输入分隔符名称' }, { status: 400 });
    database.prepare('UPDATE dividers SET category_id = ?, name = ? WHERE id = ?').run(id(body.categoryId), name, targetId);
  } else return Response.json({ error: '未知操作' }, { status: 400 });
  return Response.json(snapshot(database));
}

export async function DELETE(request: Request) {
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
  return Response.json(snapshot(database));
}
