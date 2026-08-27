import { authConfigured, clearAdminSession, createAdminSession, initializePassword, isAdmin, verifyPassword } from '../../../lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return Response.json({ authenticated: await isAdmin(), configured: authConfigured() });
}

export async function POST(request: Request) {
  const body = await request.json() as { password?: unknown };
  const configured = authConfigured();
  try {
    if (!configured) initializePassword(body.password);
    else if (!verifyPassword(body.password)) return Response.json({ error: '密码不正确' }, { status: 401 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : '密码设置失败' }, { status: 400 });
  }
  await createAdminSession(request);
  return Response.json({ authenticated: true, initialized: !configured });
}

export async function DELETE() {
  await clearAdminSession();
  return Response.json({ authenticated: false });
}
