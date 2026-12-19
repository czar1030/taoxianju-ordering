const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');

const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '0.0.0.0';
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'taoxianju.sqlite');

const DEFAULT_MENU = [
  ['main-noodle', '鱼籽炸酱面', '主食', 22, '鱼籽酱香，面条爽滑', 'fish'],
  ['main-hotdry', '热干面', '主食', 5, '芝麻酱香，面条劲道', 'hotdry-baidu'],
  ['main-meat', '肉酱拌面', '主食', 8, '肉酱浓郁，拌匀更香', 'meat-baidu'],
  ['main-tomato', '番茄肉酱面', '主食', 8, '番茄酸香，肉酱顺口', 'tomato-baidu'],
  ['main-cold-noodle', '凉面', '主食', 6, '凉拌入味，清爽开胃', 'cold-noodle-baidu'],
  ['main-soup-noodle', '原汤粉', '主食', 4, '热汤细粉，现点现做', 'soup-noodle-baidu'],
  ['main-beef-noodle', '牛肉面', '主食', 15, '牛肉足量，汤面热乎', 'beef-baidu'],
  ['main-lamb-noodle', '羊肉面', '主食', 15, '羊肉鲜香，汤面顺口', 'lamb-baidu'],
  ['main-beef-rice-noodle', '牛肉粉', '主食', 15, '米粉爽滑，牛肉鲜香', 'beef-rice-noodle-baidu'],
  ['snack-egg', '卤蛋', '小吃', 2, '卤香入味，一份一个', 'egg-baidu'],
  ['snack-cucumber', '拍黄瓜', '小吃', 10, '蒜香脆口，适合分享', 'cucumber-baidu'],
  ['drink-plum', '酸梅汤', '饮品', 6, '冰镇饮品，清爽解腻', 'plum-baidu'],
  ['drink-tea', '茉莉花茶', '饮品', 5, '热饮一杯，慢慢喝', 'jasmine-baidu']
];

fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new Database(DB_FILE);
db.pragma('journal_mode = WAL');
db.exec(`
  CREATE TABLE IF NOT EXISTS menu (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    price REAL NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    image TEXT NOT NULL DEFAULT 'bowl',
    sold_out INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    created_at INTEGER NOT NULL,
    mode TEXT NOT NULL,
    table_number TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL,
    items_json TEXT NOT NULL
  );
`);

const menuCount = db.prepare('SELECT COUNT(*) AS count FROM menu').get().count;
if (!menuCount) {
  const insert = db.prepare(`INSERT INTO menu (id, name, category, price, description, image) VALUES (?, ?, ?, ?, ?, ?)`);
  const seed = db.transaction(() => DEFAULT_MENU.forEach((dish) => insert.run(...dish)));
  seed();
}

function mapMenu(row) {
  return { ...row, soldOut: Boolean(row.sold_out) };
}

function mapOrder(row) {
  return {
    id: row.id,
    createdAt: row.created_at,
    mode: row.mode,
    table: row.table_number,
    note: row.note,
    status: row.status,
    items: JSON.parse(row.items_json)
  };
}

function stateSnapshot() {
  return {
    menu: db.prepare('SELECT id, name, category, price, description, image, sold_out FROM menu ORDER BY rowid').all().map(mapMenu),
    orders: db.prepare('SELECT id, created_at, mode, table_number, note, status, items_json FROM orders ORDER BY created_at DESC').all().map(mapOrder)
  };
}

function sendJson(response, status, payload) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(payload));
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = '';
    request.setEncoding('utf8');
    request.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) request.destroy(new Error('Request body too large'));
    });
    request.on('end', () => {
      try { resolve(body ? JSON.parse(body) : {}); } catch (error) { reject(error); }
    });
    request.on('error', reject);
  });
}

function contentType(filePath) {
  return ({
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml'
  })[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
}

function serveStatic(request, response, pathname) {
  const requested = pathname === '/' ? '/index.html' : pathname;
  const filePath = path.resolve(ROOT, `.${requested}`);
  if (!filePath.startsWith(`${ROOT}${path.sep}`) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Not found');
    return;
  }
  response.writeHead(200, { 'Content-Type': contentType(filePath), 'Cache-Control': 'no-cache' });
  fs.createReadStream(filePath).pipe(response);
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
  try {
    if (url.pathname === '/api/state' && request.method === 'GET') return sendJson(response, 200, stateSnapshot());

    if (url.pathname === '/api/menu' && request.method === 'POST') {
      const dish = await readBody(request);
      if (!dish.id || !dish.name || !dish.category || !Number.isFinite(Number(dish.price))) return sendJson(response, 400, { error: 'Invalid menu item' });
      db.prepare(`INSERT INTO menu (id, name, category, price, description, image, sold_out, updated_at)
        VALUES (@id, @name, @category, @price, @description, @image, @soldOut, CURRENT_TIMESTAMP)
        ON CONFLICT(id) DO UPDATE SET name=@name, category=@category, price=@price, description=@description,
          image=@image, sold_out=@soldOut, updated_at=CURRENT_TIMESTAMP`).run({
        id: String(dish.id), name: String(dish.name), category: String(dish.category), price: Number(dish.price),
        description: String(dish.description || ''), image: String(dish.image || 'bowl'), soldOut: dish.soldOut ? 1 : 0
      });
      return sendJson(response, 200, { ok: true });
    }

    const orderMatch = url.pathname.match(/^\/api\/orders\/([^/]+)$/);
    if (orderMatch && request.method === 'POST') {
      const order = await readBody(request);
      if (!order.id || !Array.isArray(order.items) || !order.items.length) return sendJson(response, 400, { error: 'Invalid order' });
      db.prepare(`INSERT INTO orders (id, created_at, mode, table_number, note, status, items_json)
        VALUES (@id, @createdAt, @mode, @table, @note, @status, @items)
        ON CONFLICT(id) DO UPDATE SET mode=@mode, table_number=@table, note=@note, status=@status, items_json=@items`).run({
        id: String(order.id), createdAt: Number(order.createdAt) || Date.now(), mode: String(order.mode || '堂食'),
        table: String(order.table || '未填'), note: String(order.note || ''), status: String(order.status || '待制作'),
        items: JSON.stringify(order.items)
      });
      return sendJson(response, 200, { ok: true });
    }

    if (orderMatch && request.method === 'PATCH') {
      const update = await readBody(request);
      if (!['待制作', '制作中', '已完成'].includes(update.status)) return sendJson(response, 400, { error: 'Invalid status' });
      db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(update.status, orderMatch[1]);
      return sendJson(response, 200, { ok: true });
    }

    serveStatic(request, response, url.pathname);
  } catch (error) {
    console.error(error);
    sendJson(response, 500, { error: 'Server error' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`陶仙居点单网站运行在 http://localhost:${PORT}`);
  console.log(`SQLite 数据库：${DB_FILE}`);
});
