const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');

const app = express();
app.use(express.json());
app.use(cors());
app.use(cookieParser());

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
const PBKDF2_ITERATIONS = 100000;

// In-memory database (for Vercel serverless - use proper DB for production)
let users = [];
let companies = [];
let orders = [];
let sessions = [];
let products = [];

const hashPassword = async (pwd, salt) => {
  const encoder = new TextEncoder();
  const saltBytes = salt ? Buffer.from(salt, 'base64') : crypto.randomBytes(16);
  const key = crypto.pbkdf2Sync(pwd, saltBytes, PBKDF2_ITERATIONS, 32, 'sha256');
  return {
    hash: key.toString('base64'),
    salt: saltBytes.toString('base64')
  };
};

const verifyPassword = async (pwd, hash, salt) => {
  const { hash: computed } = await hashPassword(pwd, salt);
  return computed === hash;
};

const getCookie = (req, name) => {
  return req.cookies[name] || null;
};

const json = (data, status = 200) => {
  return { data, status };
};

// Routes
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  const emailLower = (email || '').trim().toLowerCase();
  const pwd = password || '';

  if (!emailLower || !pwd) return res.status(400).json({ error: 'E-mail e senha.' });

  const user = users.find(u => u.email === emailLower);
  if (!user) return res.status(401).json({ error: 'Inválido.' });
  if (!user.password_hash) return res.status(401).json({ error: 'Sem senha.' });

  const ok = await verifyPassword(pwd, user.password_hash, user.password_salt);
  if (!ok) return res.status(401).json({ error: 'Inválido.' });

  const t = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000);
  sessions.push({ token: t, email: emailLower, expires_at: expiresAt });

  res.cookie('gs_session', t, { httpOnly: true, secure: true, maxAge: SESSION_MAX_AGE_SECONDS });
  res.json({ email: emailLower, role: user.role, name: user.name });
});

app.get('/api/auth/logout', (req, res) => {
  res.clearCookie('gs_session');
  res.json({ ok: true });
});

app.get('/api/me', (req, res) => {
  const token = getCookie(req, 'gs_session');
  if (!token) return res.status(401).json({ error: 'not_authenticated' });

  const sess = sessions.find(s => s.token === token && new Date(s.expires_at) > new Date());
  if (!sess) return res.status(401).json({ error: 'not_authenticated' });

  const user = users.find(u => u.email === sess.email);
  if (!user) return res.status(401).json({ error: 'not_authenticated' });

  res.json({ email: user.email, role: user.role, name: user.name });
});

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.get('/api/products', (req, res) => {
  res.json(products.sort((a, b) => (a.seq || 0) - (b.seq || 0)));
});

app.post('/api/products', (req, res) => {
  const { produto, estampa, franquia, categoria, cor, linha, price, image, id } = req.body;
  const produtoStr = (produto || '').trim();
  if (!produtoStr) return res.status(400).json({ error: 'Obrigatório.' });

  const newId = id || crypto.randomUUID();
  products.push({
    id: newId,
    produto: produtoStr,
    estampa: estampa || '',
    franquia: franquia || '',
    categoria: categoria || '',
    cor: cor || '',
    linha: linha || '',
    price: Number(price || 0),
    image: image || '',
    seq: 0,
    created_at: new Date().toISOString()
  });

  res.json({ id: newId });
});

app.patch('/api/products/:id', (req, res) => {
  const { id } = req.params;
  const { produto, price, image } = req.body;

  const product = products.find(p => p.id === id);
  if (!product) return res.status(404).json({ error: 'Não encontrado.' });

  if (produto !== undefined) product.produto = String(produto);
  if (price !== undefined) product.price = Number(price);
  if (image !== undefined) product.image = String(image).trim();

  product.updated_at = new Date().toISOString();
  res.json({ ok: true });
});

app.post('/api/products/bulk', (req, res) => {
  const { data } = req.body;
  (data || []).forEach(item => {
    const id = item.id || crypto.randomUUID();
    products.push({
      id,
      produto: String(item.produto || ''),
      estampa: String(item.estampa || ''),
      franquia: String(item.franquia || ''),
      categoria: String(item.categoria || ''),
      cor: String(item.cor || ''),
      linha: String(item.linha || ''),
      price: Number(item.price || 0),
      image: String(item.image || ''),
      seq: Number(item.seq || 0),
      created_at: new Date().toISOString()
    });
  });
  res.json({ ok: true });
});

app.delete('/api/products/:id', (req, res) => {
  const idx = products.findIndex(p => p.id === req.params.id);
  if (idx >= 0) products.splice(idx, 1);
  res.json({ ok: true });
});

app.get('/api/companies', (req, res) => {
  const token = getCookie(req, 'gs_session');
  if (!token) return res.status(401).json({ error: 'not_authenticated' });

  const sess = sessions.find(s => s.token === token);
  if (!sess) return res.status(401).json({ error: 'not_authenticated' });

  res.json(companies.filter(c => c.owner_email === sess.email));
});

app.post('/api/companies', (req, res) => {
  const token = getCookie(req, 'gs_session');
  if (!token) return res.status(401).json({ error: 'not_authenticated' });

  const sess = sessions.find(s => s.token === token);
  if (!sess) return res.status(401).json({ error: 'not_authenticated' });

  const { name, cnpj, email, phone, address } = req.body;
  if (!name) return res.status(400).json({ error: 'Obrigatório.' });

  companies.push({
    id: companies.length + 1,
    name,
    cnpj: cnpj || '',
    email: email || '',
    phone: phone || '',
    address: address || '',
    owner_email: sess.email,
    created_at: new Date().toISOString()
  });

  res.json({ ok: true });
});

app.get('/api/orders', (req, res) => {
  const token = getCookie(req, 'gs_session');
  if (!token) return res.status(401).json({ error: 'not_authenticated' });

  const sess = sessions.find(s => s.token === token);
  if (!sess) return res.status(401).json({ error: 'not_authenticated' });

  const user = users.find(u => u.email === sess.email);
  const isAdmin = user && user.role === 'admin';

  res.json(isAdmin ? orders : orders.filter(o => o.owner_email === sess.email));
});

app.post('/api/orders', (req, res) => {
  const token = getCookie(req, 'gs_session');
  if (!token) return res.status(401).json({ error: 'not_authenticated' });

  const sess = sessions.find(s => s.token === token);
  if (!sess) return res.status(401).json({ error: 'not_authenticated' });

  const { company_id, description, quantity, order_value } = req.body;
  if (!company_id) return res.status(400).json({ error: 'Obrigatório.' });

  orders.push({
    id: orders.length + 1,
    company_id: Number(company_id),
    description: description || '',
    quantity: Number(quantity || 1),
    order_value: Number(order_value || 0),
    status: 'pendente',
    owner_email: sess.email,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  });

  res.json({ ok: true });
});

app.patch('/api/orders/:id', (req, res) => {
  const token = getCookie(req, 'gs_session');
  if (!token) return res.status(401).json({ error: 'not_authenticated' });

  const oid = Number(req.params.id);
  const { status, quantity } = req.body;
  const order = orders.find(o => o.id === oid);

  if (!order) return res.status(404).json({ error: 'Não encontrado.' });

  if (status !== undefined) order.status = String(status);
  if (quantity !== undefined) order.quantity = Number(quantity);
  order.updated_at = new Date().toISOString();

  res.json({ ok: true });
});

app.delete('/api/orders/:id', (req, res) => {
  const token = getCookie(req, 'gs_session');
  if (!token) return res.status(401).json({ error: 'not_authenticated' });

  const idx = orders.findIndex(o => o.id === Number(req.params.id));
  if (idx >= 0) orders.splice(idx, 1);
  res.json({ ok: true });
});

app.use(express.static('public'));

module.exports = app;
