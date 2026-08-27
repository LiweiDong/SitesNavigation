'use client';

import { DragEvent as ReactDragEvent, FormEvent, KeyboardEvent as ReactKeyboardEvent, MouseEvent, useEffect, useMemo, useRef, useState } from 'react';

type Category = { id: number; name: string; position: number; isPrivate: number };
type Site = { id: number; categoryId: number | null; name: string; url: string; description: string; color: string; position: number; isPrivate: number };
type Divider = { id: number; categoryId: number | null; name: string; position: number; isPrivate: number };
type NavigationItem = (Site & { kind: 'site' }) | (Divider & { kind: 'divider' });
type Snapshot = { siteName: string; categories: Category[]; sites: Site[]; dividers: Divider[]; authenticated: boolean; configured: boolean };
type SiteDraft = { id?: number; name: string; url: string; description: string; categoryId: string; color: string; isPrivate: boolean };
type DividerDraft = { id?: number; name: string; categoryId: string; isPrivate: boolean };
type Theme = 'forest' | 'ocean' | 'plum' | 'sand';
type DragItem = { kind: 'category' | 'site' | 'divider'; id: number; categoryId: number | null };

const starter: Snapshot = {
  siteName: '方舟',
  categories: [{ id: 1, name: '工作', position: 0, isPrivate: 0 }, { id: 2, name: '设计', position: 1, isPrivate: 0 }, { id: 3, name: '开发', position: 2, isPrivate: 0 }],
  sites: [
    { id: 1, categoryId: 1, name: 'Linear', url: 'https://linear.app', description: '产品与任务管理', color: 'purple', position: 0, isPrivate: 0 },
    { id: 2, categoryId: 1, name: 'Notion', url: 'https://notion.so', description: '笔记、文档与知识库', color: 'cream', position: 1, isPrivate: 0 },
    { id: 3, categoryId: 2, name: 'Figma', url: 'https://figma.com', description: '设计与原型协作', color: 'coral', position: 2, isPrivate: 0 },
    { id: 4, categoryId: 3, name: 'GitHub', url: 'https://github.com', description: '代码仓库与项目', color: 'ink', position: 3, isPrivate: 0 },
  ],
  dividers: [],
  authenticated: false,
  configured: false,
};
const blankSite: SiteDraft = { name: '', url: '', description: '', categoryId: '', color: 'sage', isPrivate: false };
const colors = ['sage', 'purple', 'coral', 'ink', 'cream', 'red', 'blue'];
const themes: Array<{ id: Theme; name: string }> = [
  { id: 'forest', name: '森林' },
  { id: 'ocean', name: '海盐' },
  { id: 'plum', name: '暮紫' },
  { id: 'sand', name: '暖沙' },
];

function getSavedTheme(): Theme {
  if (typeof window === 'undefined') return 'forest';
  const savedTheme = window.localStorage.getItem('fangzhou-theme');
  return themes.some((item) => item.id === savedTheme) ? savedTheme as Theme : 'forest';
}

function SiteIcon({ site }: { site: Site }) {
  const direct = new URL('/favicon.ico', site.url).toString();
  const [source, setSource] = useState(direct);
  const [failed, setFailed] = useState(false);
  let icon = <span>{site.name.slice(0, 1).toUpperCase()}</span>;
  if (!failed) {
    // Arbitrary user-entered favicon hosts cannot be listed in Next Image config.
    // eslint-disable-next-line @next/next/no-img-element
    icon = <img src={source} alt="" onError={() => source === direct ? setSource(`https://www.google.com/s2/favicons?domain_url=${encodeURIComponent(site.url)}&sz=128`) : setFailed(true)} />;
  }
  return <div className={`site-icon ${site.color}`}>{icon}</div>;
}

export default function Home() {
  const [data, setData] = useState<Snapshot>(starter);
  const [selected, setSelected] = useState<number | 'all'>('all');
  const [query, setQuery] = useState('');
  const [siteDraft, setSiteDraft] = useState<SiteDraft | null>(null);
  const [dividerDraft, setDividerDraft] = useState<DividerDraft | null>(null);
  const [categoryDraft, setCategoryDraft] = useState<{ id?: number; name: string; isPrivate: boolean } | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [siteNameDraft, setSiteNameDraft] = useState<string | null>(null);
  const [theme, setTheme] = useState<Theme>(getSavedTheme);
  const [themeOpen, setThemeOpen] = useState(false);
  const [reorderMode, setReorderMode] = useState(false);
  const [draggedItem, setDraggedItem] = useState<DragItem | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const themeRef = useRef<HTMLDivElement>(null);

  async function loadSnapshot() { const response = await fetch('/api/navigation', { cache: 'no-store' }); const result = await response.json(); setData({ ...result, dividers: result.dividers ?? [] }); }
  useEffect(() => { fetch('/api/navigation', { cache: 'no-store' }).then((response) => response.json()).then((result) => setData({ ...result, dividers: result.dividers ?? [] })).catch(() => setMessage('暂时无法读取保存的数据')); }, []);
  useEffect(() => { const onKey = (event: KeyboardEvent) => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); searchRef.current?.focus(); } }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey); }, []);
  useEffect(() => { if (!message) return; const timer = window.setTimeout(() => setMessage(''), 2600); return () => window.clearTimeout(timer); }, [message]);
  useEffect(() => { document.title = `${data.siteName} · 个人导航`; }, [data.siteName]);
  useEffect(() => { document.documentElement.dataset.theme = theme; window.localStorage.setItem('fangzhou-theme', theme); }, [theme]);
  useEffect(() => {
    const closeTheme = (event: PointerEvent) => { if (!themeRef.current?.contains(event.target as Node)) setThemeOpen(false); };
    window.addEventListener('pointerdown', closeTheme);
    return () => window.removeEventListener('pointerdown', closeTheme);
  }, []);

  const visibleSites = useMemo(() => data.sites.filter((site) => {
    const inCategory = selected === 'all' || site.categoryId === selected; const term = query.trim().toLowerCase();
    return inCategory && (!term || `${site.name} ${site.description} ${site.url}`.toLowerCase().includes(term));
  }), [data.sites, query, selected]);
  const visibleItems = useMemo(() => {
    const sites = visibleSites.map((site) => ({ ...site, kind: 'site' as const }));
    if (query.trim()) return sites;
    const dividers = data.dividers.filter((item) => selected === 'all' || item.categoryId === selected).map((item) => ({ ...item, kind: 'divider' as const }));
    return [...sites, ...dividers].sort((a, b) => a.position - b.position);
  }, [data.dividers, query, selected, visibleSites]);
  const itemGroups = useMemo(() => {
    if (selected !== 'all') return [];
    const categoryGroups = data.categories.map((category) => ({
      key: `category-${category.id}`,
      name: category.name,
      isPrivate: category.isPrivate,
      items: visibleItems.filter((item) => item.categoryId === category.id),
    })).filter((group) => group.items.length > 0);
    const uncategorized = visibleItems.filter((item) => item.categoryId === null);
    return uncategorized.length > 0
      ? [...categoryGroups, { key: 'uncategorized', name: '未分类', isPrivate: 0, items: uncategorized }]
      : categoryGroups;
  }, [data.categories, selected, visibleItems]);
  const activeName = selected === 'all' ? '全部站点' : data.categories.find((item) => item.id === selected)?.name ?? '全部站点';

  async function mutate(method: 'POST' | 'PATCH' | 'DELETE', payload: Record<string, unknown>, success: string) {
    setBusy(true);
    try { const response = await fetch('/api/navigation', { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) }); const result = await response.json(); if (!response.ok) { if (response.status === 401) setLoginOpen(true); throw new Error(result.error || '保存失败'); } setData({ ...result, dividers: result.dividers ?? [] }); setMessage(success); return true; }
    catch (error) { setMessage(error instanceof Error ? error.message : '保存失败'); return false; }
    finally { setBusy(false); }
  }
  async function saveSite(event: FormEvent) { event.preventDefault(); if (!siteDraft) return; const ok = await mutate(siteDraft.id ? 'PATCH' : 'POST', { type: 'site', ...siteDraft, categoryId: siteDraft.categoryId || null }, siteDraft.id ? '站点已更新' : '站点已添加'); if (ok) setSiteDraft(null); }
  async function saveDivider(event: FormEvent) { event.preventDefault(); if (!dividerDraft) return; const ok = await mutate(dividerDraft.id ? 'PATCH' : 'POST', { type: 'divider', ...dividerDraft, categoryId: dividerDraft.categoryId || null }, dividerDraft.id ? '分隔符已更新' : '分隔符已添加'); if (ok) setDividerDraft(null); }
  async function saveCategory(event: FormEvent) { event.preventDefault(); if (!categoryDraft) return; const ok = await mutate(categoryDraft.id ? 'PATCH' : 'POST', { type: 'category', ...categoryDraft }, categoryDraft.id ? '分类已更新' : '分类已添加'); if (ok) setCategoryDraft(null); }
  async function saveSettings(event: FormEvent) { event.preventDefault(); if (siteNameDraft === null) return; const ok = await mutate('PATCH', { type: 'settings', siteName: siteNameDraft }, '站点名称已更新'); if (ok) setSiteNameDraft(null); }
  async function moveItem(targetType: 'category' | 'site' | 'divider', targetId: number, direction: -1 | 1, categoryId: number | null = null) {
    await mutate('PATCH', { type: 'order', targetType, id: targetId, direction, categoryId }, '顺序已更新');
  }
  function dragKey(item: Pick<DragItem, 'kind' | 'id'>) { return `${item.kind}-${item.id}`; }
  function beginDrag(event: ReactDragEvent, item: DragItem) {
    if (busy) { event.preventDefault(); return; }
    setDraggedItem(item); setDragOverKey(null); event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', dragKey(item));
  }
  function endDrag() { setDraggedItem(null); setDragOverKey(null); }
  function reorder<T>(items: T[], from: number, to: number) { const result = [...items]; const [moved] = result.splice(from, 1); result.splice(to, 0, moved); return result; }
  async function dropCategory(event: ReactDragEvent, targetId: number) {
    event.preventDefault();
    if (!draggedItem || draggedItem.kind !== 'category' || draggedItem.id === targetId) return endDrag();
    const from = data.categories.findIndex((item) => item.id === draggedItem.id); const to = data.categories.findIndex((item) => item.id === targetId);
    if (from < 0 || to < 0) return endDrag();
    const ids = reorder(data.categories, from, to).map((item) => item.id); endDrag();
    await mutate('PATCH', { type: 'orderList', scope: 'categories', ids }, '分类顺序已更新');
  }
  async function dropNavigationItem(event: ReactDragEvent, target: NavigationItem, items: NavigationItem[]) {
    event.preventDefault();
    if (!draggedItem || draggedItem.kind === 'category' || draggedItem.categoryId !== target.categoryId || (draggedItem.kind === target.kind && draggedItem.id === target.id)) return endDrag();
    const from = items.findIndex((item) => item.kind === draggedItem.kind && item.id === draggedItem.id); const to = items.findIndex((item) => item.kind === target.kind && item.id === target.id);
    if (from < 0 || to < 0) return endDrag();
    const orderedItems = reorder(items, from, to).map((item) => ({ kind: item.kind, id: item.id })); endDrag();
    await mutate('PATCH', { type: 'orderList', scope: 'items', categoryId: target.categoryId, items: orderedItems }, '顺序已更新');
  }
  function keyboardMove(event: ReactKeyboardEvent, item: DragItem) {
    if (busy || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault(); moveItem(item.kind, item.id, event.key === 'ArrowUp' ? -1 : 1, item.categoryId);
  }
  function editSite(event: MouseEvent, site: Site) { event.preventDefault(); event.stopPropagation(); if (!data.authenticated) return; setSiteDraft({ id: site.id, name: site.name, url: site.url, description: site.description, categoryId: site.categoryId?.toString() ?? '', color: site.color, isPrivate: Boolean(site.isPrivate) }); }
  async function login(event: FormEvent) { event.preventDefault(); setBusy(true); try { const response = await fetch('/api/auth', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password }) }); const result = await response.json(); if (!response.ok) throw new Error(result.error || '登录失败'); await loadSnapshot(); setPassword(''); setLoginOpen(false); setMessage('已进入管理模式'); } catch (error) { setMessage(error instanceof Error ? error.message : '登录失败'); } finally { setBusy(false); } }
  async function logout() { await fetch('/api/auth', { method: 'DELETE' }); setSelected('all'); setReorderMode(false); await loadSnapshot(); setMessage('已退出管理模式'); }
  function chooseTheme(nextTheme: Theme) { setTheme(nextTheme); setThemeOpen(false); }
  function renderItems(items: NavigationItem[]) {
    return items.map((item) => item.kind === 'site' ? <div className={`site-card ${draggedItem?.kind === 'site' && draggedItem.id === item.id ? 'dragging' : ''} ${dragOverKey === dragKey(item) ? 'drop-target' : ''}`} key={`site-${item.id}`} onDragOver={(event) => { if (draggedItem && draggedItem.kind !== 'category' && draggedItem.categoryId === item.categoryId) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; setDragOverKey(dragKey(item)); } }} onDrop={(event) => dropNavigationItem(event, item, items)}><a className="card-main" href={item.url} target="_blank" rel="noreferrer"><SiteIcon key={item.url} site={item} /><div className="card-copy"><h3>{item.name}{Boolean(item.isPrivate) && <small className="private-badge">私密</small>}</h3><p>{item.description || new URL(item.url).hostname.replace(/^www\./, '')}</p></div><span className="card-arrow">↗</span></a>{data.authenticated && <div className="card-actions">{reorderMode && !query.trim() && <span className="drag-handle" draggable onDragStart={(event) => beginDrag(event, { kind: 'site', id: item.id, categoryId: item.categoryId })} onDragEnd={endDrag} onKeyDown={(event) => keyboardMove(event, { kind: 'site', id: item.id, categoryId: item.categoryId })} role="button" tabIndex={0} aria-label={`拖动 ${item.name} 排序，或按上下方向键调整`}>⠿</span>}<button className="card-menu" onClick={(event) => editSite(event, item)} aria-label={`编辑 ${item.name}`}>•••</button></div>}</div> : <div className={`divider-row ${draggedItem?.kind === 'divider' && draggedItem.id === item.id ? 'dragging' : ''} ${dragOverKey === dragKey(item) ? 'drop-target' : ''}`} key={`divider-${item.id}`} onDragOver={(event) => { if (draggedItem && draggedItem.kind !== 'category' && draggedItem.categoryId === item.categoryId) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; setDragOverKey(dragKey(item)); } }} onDrop={(event) => dropNavigationItem(event, item, items)}><span>{item.name}{Boolean(item.isPrivate) && <small className="private-badge">私密</small>}</span><i />{data.authenticated && <div className="divider-actions">{reorderMode && !query.trim() && <span className="drag-handle" draggable onDragStart={(event) => beginDrag(event, { kind: 'divider', id: item.id, categoryId: item.categoryId })} onDragEnd={endDrag} onKeyDown={(event) => keyboardMove(event, { kind: 'divider', id: item.id, categoryId: item.categoryId })} role="button" tabIndex={0} aria-label={`拖动分隔符 ${item.name} 排序，或按上下方向键调整`}>⠿</span>}<button onClick={() => setDividerDraft({ id: item.id, name: item.name, categoryId: item.categoryId?.toString() ?? '', isPrivate: Boolean(item.isPrivate) })}>编辑</button></div>}</div>);
  }

  return <main className="app-shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark">↗</span><span>{data.siteName}</span></div>
      <nav className="nav-list" aria-label="站点分类">
        <button className={`nav-item ${selected === 'all' ? 'active' : ''}`} onClick={() => setSelected('all')}><span>⌘</span>全部站点<em>{data.sites.length}</em></button>
        {data.categories.map((category, index) => <div className={`nav-entry ${draggedItem?.kind === 'category' && draggedItem.id === category.id ? 'dragging' : ''} ${dragOverKey === `category-${category.id}` ? 'drop-target' : ''}`} key={category.id} onDragOver={(event) => { if (draggedItem?.kind === 'category') { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; setDragOverKey(`category-${category.id}`); } }} onDrop={(event) => dropCategory(event, category.id)}><button className={`nav-item ${selected === category.id ? 'active' : ''}`} onClick={() => setSelected(category.id)} onDoubleClick={() => data.authenticated && setCategoryDraft({ id: category.id, name: category.name, isPrivate: Boolean(category.isPrivate) })}><span>{category.isPrivate ? '●' : ['◇','◌','△','□'][index % 4]}</span>{category.name}<em>{data.sites.filter((site) => site.categoryId === category.id).length}</em></button>{data.authenticated && reorderMode && <div className="nav-order"><span className="drag-handle" draggable onDragStart={(event) => beginDrag(event, { kind: 'category', id: category.id, categoryId: null })} onDragEnd={endDrag} onKeyDown={(event) => keyboardMove(event, { kind: 'category', id: category.id, categoryId: null })} role="button" tabIndex={0} aria-label={`拖动分类 ${category.name} 排序，或按上下方向键调整`}>⠿</span></div>}</div>)}
      </nav>
      {data.authenticated && <button className="add-category" onClick={() => setCategoryDraft({ name: '', isPrivate: false })}>＋ 添加分类</button>}<p className="category-hint">{data.authenticated ? '双击分类可编辑' : '访客浏览模式'}</p><p className="sidebar-foot">你的私人互联网入口</p>
    </aside>

    <section className="content">
      <header className="topbar"><label className="search-wrap"><span>⌕</span><input ref={searchRef} value={query} onChange={(event) => setQuery(event.target.value)} aria-label="搜索站点" placeholder="搜索你的站点…" /><kbd>⌘ K</kbd></label><div className="top-actions"><div className="theme-picker" ref={themeRef}><button className="theme-trigger" type="button" aria-label="切换页面配色" aria-haspopup="menu" aria-expanded={themeOpen} onClick={() => setThemeOpen((open) => !open)}><i className="theme-dot" /><span className="theme-label">配色</span><b>⌔</b></button>{themeOpen && <div className="theme-menu" role="menu" aria-label="页面配色">{themes.map((item) => <button type="button" role="menuitemradio" aria-checked={theme === item.id} className={theme === item.id ? 'selected' : ''} onClick={() => chooseTheme(item.id)} key={item.id}><i className={`theme-swatch ${item.id}`} /><span>{item.name}</span>{theme === item.id && <b>✓</b>}</button>)}</div>}</div>{data.authenticated ? <><button className={`order-button ${reorderMode ? 'active' : ''}`} aria-pressed={reorderMode} onClick={() => setReorderMode((active) => !active)}>{reorderMode ? '完成排序' : '调整顺序'}</button><button className="settings-button" onClick={() => setSiteNameDraft(data.siteName)}>站点设置</button><button className="logout-button" onClick={logout}>退出管理</button><button className="add-divider" onClick={() => setDividerDraft({ name: '', categoryId: selected === 'all' ? '' : String(selected), isPrivate: false })}>— 分隔符</button><button className="add-site" onClick={() => setSiteDraft({ ...blankSite, categoryId: selected === 'all' ? '' : String(selected) })}>＋ 添加站点</button></> : <button className="login-button" onClick={() => setLoginOpen(true)}>管理登录</button>}</div></header>
      <div className="mobile-categories"><button className={selected === 'all' ? 'active' : ''} onClick={() => setSelected('all')}>全部</button>{data.categories.map((category) => <button className={selected === category.id ? 'active' : ''} onClick={() => setSelected(category.id)} key={category.id}>{category.isPrivate ? '● ' : ''}{category.name}</button>)}{data.authenticated && <button onClick={() => setCategoryDraft({ name: '', isPrivate: false })}>＋</button>}</div>
      <div className="hero"><p className="eyebrow">YOUR PRIVATE COMPASS</p><h1>今天，要去哪里？</h1><p>把常去的地方放在手边，让每一次出发都更简单。</p></div>
      <div className="section-head"><div><h2>{activeName}</h2><span>{visibleSites.length} 个收藏</span>{data.authenticated && <b className="admin-mark">管理中</b>}{reorderMode && <b className="sort-hint">拖动 ⠿ 调整顺序</b>}</div>{data.authenticated && selected !== 'all' && <button className="manage-category" onClick={() => { const category = data.categories.find((item) => item.id === selected); if (category) setCategoryDraft({ id: category.id, name: category.name, isPrivate: Boolean(category.isPrivate) }); }}>编辑分类</button>}</div>
      {selected === 'all' ? <div className="site-groups">{itemGroups.map((group) => <section className="site-group" key={group.key}><div className="category-group-head"><h3>{group.name}{Boolean(group.isPrivate) && <small className="private-badge">私密</small>}</h3><span>{group.items.filter((item) => item.kind === 'site').length} 个站点</span><i /></div><div className="site-grid">{renderItems(group.items)}</div></section>)}</div> : <div className="site-grid">{renderItems(visibleItems)}{data.authenticated && <button className="empty-card" onClick={() => setSiteDraft({ ...blankSite, categoryId: String(selected) })}><span>＋</span><strong>添加站点</strong></button>}</div>}
      {data.authenticated && selected === 'all' && <div className="site-grid add-site-grid"><button className="empty-card" onClick={() => setSiteDraft({ ...blankSite, categoryId: '' })}><span>＋</span><strong>添加站点</strong></button></div>}
      {visibleSites.length === 0 && query && <div className="no-results"><span>⌕</span><strong>没有找到匹配的站点</strong><p>换个关键词，或添加一个新站点。</p></div>}
      <footer className="site-footer"><span>Fangzhou Navigation</span><a href="https://github.com/LiweiDong/SitesNavigation" target="_blank" rel="noreferrer" aria-label="在 GitHub 查看 SitesNavigation 开源项目">GitHub <b>↗</b></a></footer>
    </section>

    {siteDraft && <div className="modal-backdrop" onMouseDown={() => !busy && setSiteDraft(null)}><form className="modal" onSubmit={saveSite} onMouseDown={(event) => event.stopPropagation()}><div className="modal-head"><div><p>{siteDraft.id ? 'EDIT DESTINATION' : 'NEW DESTINATION'}</p><h2>{siteDraft.id ? '编辑站点' : '添加站点'}</h2></div><button type="button" onClick={() => setSiteDraft(null)}>×</button></div><label>名称<input autoFocus required value={siteDraft.name} onChange={(event) => setSiteDraft({ ...siteDraft, name: event.target.value })} placeholder="例如：Notion" /></label><label>网址<input required value={siteDraft.url} onChange={(event) => setSiteDraft({ ...siteDraft, url: event.target.value })} placeholder="notion.so" /></label><label>描述<input value={siteDraft.description} onChange={(event) => setSiteDraft({ ...siteDraft, description: event.target.value })} placeholder="它是做什么的？" /></label><div className="form-row"><label>分类<select value={siteDraft.categoryId} onChange={(event) => setSiteDraft({ ...siteDraft, categoryId: event.target.value })}><option value="">未分类</option>{data.categories.map((category) => <option value={category.id} key={category.id}>{category.isPrivate ? '私密 · ' : ''}{category.name}</option>)}</select></label><fieldset><legend>备用颜色</legend><div className="color-list">{colors.map((color) => <button aria-label={color} type="button" className={`${color} ${siteDraft.color === color ? 'chosen' : ''}`} onClick={() => setSiteDraft({ ...siteDraft, color })} key={color} />)}</div></fieldset></div><label className="privacy-toggle"><input type="checkbox" checked={siteDraft.isPrivate} onChange={(event) => setSiteDraft({ ...siteDraft, isPrivate: event.target.checked })} /><span><strong>私密站点</strong><small>仅在管理登录后显示</small></span></label><p className="favicon-note">保存后会自动加载该网站的图标，加载失败时使用首字母。</p><div className="modal-actions">{siteDraft.id && <button className="delete-button" type="button" disabled={busy} onClick={async () => { if (await mutate('DELETE', { type: 'site', id: siteDraft.id }, '站点已删除')) setSiteDraft(null); }}>删除</button>}<span /><button type="button" className="cancel-button" onClick={() => setSiteDraft(null)}>取消</button><button className="save-button" disabled={busy}>{busy ? '保存中…' : '保存站点'}</button></div></form></div>}

    {dividerDraft && <div className="modal-backdrop" onMouseDown={() => !busy && setDividerDraft(null)}><form className="modal compact" onSubmit={saveDivider} onMouseDown={(event) => event.stopPropagation()}><div className="modal-head"><div><p>DIVIDER</p><h2>{dividerDraft.id ? '编辑分隔符' : '添加分隔符'}</h2></div><button type="button" onClick={() => setDividerDraft(null)}>×</button></div><label>标题<input autoFocus required value={dividerDraft.name} onChange={(event) => setDividerDraft({ ...dividerDraft, name: event.target.value })} placeholder="例如：常用工具" /></label><label>所属分类<select value={dividerDraft.categoryId} onChange={(event) => setDividerDraft({ ...dividerDraft, categoryId: event.target.value })}><option value="">全部 / 未分类</option>{data.categories.map((category) => <option value={category.id} key={category.id}>{category.isPrivate ? '私密 · ' : ''}{category.name}</option>)}</select></label><label className="privacy-toggle"><input type="checkbox" checked={dividerDraft.isPrivate} onChange={(event) => setDividerDraft({ ...dividerDraft, isPrivate: event.target.checked })} /><span><strong>私密分隔线</strong><small>仅在管理登录后显示</small></span></label><div className="modal-actions">{dividerDraft.id && <button className="delete-button" type="button" disabled={busy} onClick={async () => { if (await mutate('DELETE', { type: 'divider', id: dividerDraft.id }, '分隔符已删除')) setDividerDraft(null); }}>删除</button>}<span /><button type="button" className="cancel-button" onClick={() => setDividerDraft(null)}>取消</button><button className="save-button" disabled={busy}>{busy ? '保存中…' : '保存分隔符'}</button></div></form></div>}

    {categoryDraft && <div className="modal-backdrop" onMouseDown={() => !busy && setCategoryDraft(null)}><form className="modal compact" onSubmit={saveCategory} onMouseDown={(event) => event.stopPropagation()}><div className="modal-head"><div><p>CATEGORY</p><h2>{categoryDraft.id ? '编辑分类' : '添加分类'}</h2></div><button type="button" onClick={() => setCategoryDraft(null)}>×</button></div><label>分类名称<input autoFocus required value={categoryDraft.name} onChange={(event) => setCategoryDraft({ ...categoryDraft, name: event.target.value })} placeholder="例如：灵感" /></label><label className="privacy-toggle"><input type="checkbox" checked={categoryDraft.isPrivate} onChange={(event) => setCategoryDraft({ ...categoryDraft, isPrivate: event.target.checked })} /><span><strong>私密分类</strong><small>分类及其中全部站点仅登录后显示</small></span></label><div className="modal-actions">{categoryDraft.id && <button className="delete-button" type="button" disabled={busy} onClick={async () => { if (await mutate('DELETE', { type: 'category', id: categoryDraft.id }, '分类已删除，原内容已移至未分类')) { setCategoryDraft(null); setSelected('all'); } }}>删除</button>}<span /><button type="button" className="cancel-button" onClick={() => setCategoryDraft(null)}>取消</button><button className="save-button" disabled={busy}>{busy ? '保存中…' : '保存分类'}</button></div></form></div>}
    {siteNameDraft !== null && <div className="modal-backdrop" onMouseDown={() => !busy && setSiteNameDraft(null)}><form className="modal compact" onSubmit={saveSettings} onMouseDown={(event) => event.stopPropagation()}><div className="modal-head"><div><p>SITE SETTINGS</p><h2>站点设置</h2></div><button type="button" onClick={() => setSiteNameDraft(null)}>×</button></div><label>站点名称<input autoFocus required maxLength={30} value={siteNameDraft} onChange={(event) => setSiteNameDraft(event.target.value)} placeholder="例如：方舟" /></label><p className="login-copy">名称会显示在页面左上角，并同步更新浏览器标题。</p><div className="modal-actions"><span /><button type="button" className="cancel-button" onClick={() => setSiteNameDraft(null)}>取消</button><button className="save-button" disabled={busy}>{busy ? '保存中…' : '保存设置'}</button></div></form></div>}
    {loginOpen && <div className="modal-backdrop" onMouseDown={() => !busy && setLoginOpen(false)}><form className="modal compact login-modal" onSubmit={login} onMouseDown={(event) => event.stopPropagation()}><div className="modal-head"><div><p>ADMIN ACCESS</p><h2>{data.configured ? '进入管理模式' : '设置管理密码'}</h2></div><button type="button" onClick={() => setLoginOpen(false)}>×</button></div><p className="login-copy">{data.configured ? '登录后可以编辑内容，并查看私密分类和站点。登录状态会在此浏览器长期保留。' : '首次使用，请设置至少 8 位的管理密码。密码将加密保存在本机数据库中。'}</p><label>管理密码<input type="password" autoFocus required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={data.configured ? 'current-password' : 'new-password'} placeholder={data.configured ? '请输入管理密码' : '请设置管理密码'} /></label><div className="modal-actions"><span /><button type="button" className="cancel-button" onClick={() => setLoginOpen(false)}>取消</button><button className="save-button" disabled={busy}>{busy ? '验证中…' : data.configured ? '登录' : '设置并登录'}</button></div></form></div>}
    {message && <div className="toast" role="status">{message}</div>}
  </main>;
}
