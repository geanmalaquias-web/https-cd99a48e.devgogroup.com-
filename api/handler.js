const crypto = require('crypto');

// In-memory database
let users = [], companies = [], orders = [], sessions = [], products = [];

const SESSION_MAX_AGE = 60 * 60 * 24 * 30;
const hashPassword = async (pwd, salt) => {
  const saltBytes = salt ? Buffer.from(salt, 'base64') : crypto.randomBytes(16);
  const key = crypto.pbkdf2Sync(pwd, saltBytes, 100000, 32, 'sha256');
  return { hash: key.toString('base64'), salt: saltBytes.toString('base64') };
};

const getCookie = (req, name) => {
  const cookies = req.headers.cookie ? Object.fromEntries(req.headers.cookie.split('; ').map(c => c.split('='))) : {};
  return cookies[name] || null;
};

const json = (data, status = 200, setCookie = null) => {
  const headers = { 'content-type': 'application/json', 'access-control-allow-origin': '*' };
  if (setCookie) headers['set-cookie'] = setCookie;
  return { statusCode: status, headers, body: JSON.stringify(data) };
};

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();

  const path = req.url.split('?')[0];
  const body = req.method !== 'GET' ? req.body : {};

  try {
    if (path === '/api/auth/login' && req.method === 'POST') {
      const { email, password } = body;
      const emailLower = (email || '').trim().toLowerCase();
      if (!emailLower || !password) return res.status(400).json({ error: 'E-mail e senha.' });
      const user = users.find(u => u.email === emailLower);
      if (!user) return res.status(401).json({ error: 'Inválido.' });
      const { hash: computed } = await hashPassword(password, user.password_salt);
      if (computed !== user.password_hash) return res.status(401).json({ error: 'Inválido.' });
      const t = crypto.randomBytes(32).toString('hex');
      sessions.push({ token: t, email: emailLower, expires_at: Date.now() + SESSION_MAX_AGE * 1000 });
      res.setHeader('Set-Cookie', `gs_session=${t}; HttpOnly; Secure; Max-Age=${SESSION_MAX_AGE}`);
      return res.status(200).json({ email: emailLower, role: user.role, name: user.name });
    }

    if (path === '/api/auth/logout') {
      res.setHeader('Set-Cookie', 'gs_session=; Max-Age=0');
      return res.status(200).json({ ok: true });
    }

    if (path === '/api/me') {
      const token = getCookie(req, 'gs_session');
      if (!token) return res.status(401).json({ error: 'not_authenticated' });
      const sess = sessions.find(s => s.token === token && s.expires_at > Date.now());
      if (!sess) return res.status(401).json({ error: 'not_authenticated' });
      const user = users.find(u => u.email === sess.email);
      return res.status(user ? 200 : 401).json(user || { error: 'not_authenticated' });
    }

    if (path === '/api/health') return res.status(200).json({ ok: true });

    if (path === '/api/products' && req.method === 'GET') {
      return res.status(200).json(products.sort((a, b) => (a.seq || 0) - (b.seq || 0)));
    }

    if (path === '/api/products' && req.method === 'POST') {
      const { produto, estampa, franquia, categoria, cor, linha, price, image, id } = body;
      if (!(produto || '').trim()) return res.status(400).json({ error: 'Obrigatório.' });
      const newId = id || crypto.randomUUID();
      products.push({ id: newId, produto, estampa: estampa || '', franquia: franquia || '', categoria: categoria || '', cor: cor || '', linha: linha || '', price: Number(price || 0), image: image || '', seq: 0, created_at: new Date().toISOString() });
      return res.status(200).json({ id: newId });
    }

    if (path.match(/^\/api\/products\/[^\/]+$/) && req.method === 'PATCH') {
      const id = path.split('/').pop();
      const { produto, price, image } = body;
      const p = products.find(x => x.id === id);
      if (!p) return res.status(404).json({ error: 'Não encontrado.' });
      if (produto) p.produto = String(produto);
      if (price !== undefined) p.price = Number(price);
      if (image !== undefined) p.image = String(image).trim();
      return res.status(200).json({ ok: true });
    }

    if (path === '/api/products/bulk' && req.method === 'POST') {
      (body.data || []).forEach(item => {
        const id = item.id || crypto.randomUUID();
        products.push({ id, produto: item.produto || '', estampa: item.estampa || '', franquia: item.franquia || '', categoria: item.categoria || '', cor: item.cor || '', linha: item.linha || '', price: Number(item.price || 0), image: item.image || '', seq: Number(item.seq || 0), created_at: new Date().toISOString() });
      });
      return res.status(200).json({ ok: true });
    }

    if (path.match(/^\/api\/products\/[^\/]+$/) && req.method === 'DELETE') {
      const idx = products.findIndex(p => p.id === path.split('/').pop());
      if (idx >= 0) products.splice(idx, 1);
      return res.status(200).json({ ok: true });
    }

    if (path === '/api/companies' && req.method === 'GET') {
      const token = getCookie(req, 'gs_session');
      if (!token) return res.status(401).json({ error: 'not_authenticated' });
      const sess = sessions.find(s => s.token === token);
      if (!sess) return res.status(401).json({ error: 'not_authenticated' });
      return res.status(200).json(companies.filter(c => c.owner_email === sess.email));
    }

    if (path === '/api/companies' && req.method === 'POST') {
      const token = getCookie(req, 'gs_session');
      if (!token) return res.status(401).json({ error: 'not_authenticated' });
      const sess = sessions.find(s => s.token === token);
      if (!sess) return res.status(401).json({ error: 'not_authenticated' });
      const { name } = body;
      if (!name) return res.status(400).json({ error: 'Obrigatório.' });
      companies.push({ id: companies.length + 1, name, cnpj: body.cnpj || '', email: body.email || '', phone: body.phone || '', address: body.address || '', owner_email: sess.email, created_at: new Date().toISOString() });
      return res.status(200).json({ ok: true });
    }

    if (path === '/api/orders' && req.method === 'GET') {
      const token = getCookie(req, 'gs_session');
      if (!token) return res.status(401).json({ error: 'not_authenticated' });
      const sess = sessions.find(s => s.token === token);
      if (!sess) return res.status(401).json({ error: 'not_authenticated' });
      const user = users.find(u => u.email === sess.email);
      const isAdmin = user && user.role === 'admin';
      return res.status(200).json(isAdmin ? orders : orders.filter(o => o.owner_email === sess.email));
    }

    if (path === '/api/orders' && req.method === 'POST') {
      const token = getCookie(req, 'gs_session');
      if (!token) return res.status(401).json({ error: 'not_authenticated' });
      const sess = sessions.find(s => s.token === token);
      if (!sess) return res.status(401).json({ error: 'not_authenticated' });
      const { company_id } = body;
      if (!company_id) return res.status(400).json({ error: 'Obrigatório.' });
      orders.push({ id: orders.length + 1, company_id: Number(company_id), description: body.description || '', quantity: Number(body.quantity || 1), order_value: Number(body.order_value || 0), status: 'pendente', owner_email: sess.email, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
      return res.status(200).json({ ok: true });
    }

    if (path.match(/^\/api\/orders\/\d+$/) && req.method === 'PATCH') {
      const token = getCookie(req, 'gs_session');
      if (!token) return res.status(401).json({ error: 'not_authenticated' });
      const oid = Number(path.split('/').pop());
      const order = orders.find(o => o.id === oid);
      if (!order) return res.status(404).json({ error: 'Não encontrado.' });
      if (body.status !== undefined) order.status = String(body.status);
      if (body.quantity !== undefined) order.quantity = Number(body.quantity);
      return res.status(200).json({ ok: true });
    }

    if (path.match(/^\/api\/orders\/\d+$/) && req.method === 'DELETE') {
     