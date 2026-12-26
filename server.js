import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { openStorage } from './storage.js';

const storage = openStorage(process.env);
const partnerUrl = process.env.PARTNER_API_URL && new URL(process.env.PARTNER_API_URL);
if (partnerUrl && (!['http:', 'https:'].includes(partnerUrl.protocol) ||
    partnerUrl.username || partnerUrl.password || partnerUrl.pathname !== '/api/products' ||
    partnerUrl.search || partnerUrl.hash)) {
    throw new Error('PARTNER_API_URL must be the full partner /api/products URL.');
}
const files = {
    '/': ['index.html', 'text/html'],
    '/app.js': ['app.js', 'text/javascript'],
    '/style.css': ['style.css', 'text/css']
};
const asset = Object.fromEntries(await Promise.all(Object.entries(files).map(async ([route, [file, type]]) =>
    [route, [await readFile(new URL('./public/' + file, import.meta.url)), type]])));

function json(res, code, payload, headers = {}) {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
    res.end(JSON.stringify(payload));
}

function validate(product) {
    return product && typeof product.name === 'string' && product.name.trim().length > 0 &&
        product.name.trim().length <= 100 && typeof product.description === 'string' &&
        product.description.trim().length <= 500 && Number.isInteger(product.priceCents) &&
        product.priceCents >= 0 && product.priceCents <= 100000000 &&
        Number.isInteger(product.stock) && product.stock >= 0 && product.stock <= 1000000;
}

async function readProduct(req) {
    let bytes = 0;
    const parts = [];
    for await (const chunk of req) {
        bytes += chunk.length;
        if (bytes <= 16384) parts.push(chunk);
    }
    if (bytes > 16384) throw Object.assign(new Error('Request is too large.'), { status: 413 });
    if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
        throw Object.assign(new Error('Send application/json.'), { status: 415 });
    }
    let product;
    try { product = JSON.parse(Buffer.concat(parts)); }
    catch { throw Object.assign(new Error('Invalid JSON.'), { status: 400 }); }
    if (!validate(product)) throw Object.assign(new Error('Supply a product name, description, and valid integer priceCents and stock.'), { status: 400 });
    return {
        name: product.name.trim(), description: product.description.trim(),
        priceCents: product.priceCents, stock: product.stock
    };
}

async function external(res) {
    if (!partnerUrl) return json(res, 503, { products: [], message: 'Partner API is not configured.' });
    try {
        const response = await fetch(partnerUrl, {
            headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(4000)
        });
        if (!response.ok) throw new Error('Partner returned an error');
        const products = await response.json();
        if (!Array.isArray(products) || !products.every(product =>
            validate(product) && Number.isSafeInteger(product.id) && product.id > 0)) throw new Error('Invalid partner payload');
        return json(res, 200, { products });
    } catch {
        return json(res, 503, { products: [], message: 'Partner catalog is temporarily unavailable.' });
    }
}

async function handle(req, res) {
    const { pathname } = new URL(req.url, 'http://localhost');
    const method = req.method;
    if (method === 'GET' && Object.hasOwn(asset, pathname)) {
        const [body, type] = asset[pathname];
        res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' });
        return res.end(body);
    }
    if (method === 'GET' && pathname === '/api/external-products') return external(res);
    if (pathname === '/api/products') {
        if (method === 'GET') return json(res, 200, await storage.list());
        if (method === 'POST') {
            const product = await storage.create(await readProduct(req));
            return json(res, 201, product, { Location: '/api/products/' + product.id });
        }
        return json(res, 405, { message: 'Method not allowed.' }, { Allow: 'GET, POST' });
    }
    const match = /^\/api\/products\/(\d+)$/.exec(pathname);
    const id = match && Number(match[1]);
    if (id && Number.isSafeInteger(id)) {
        let product;
        if (method === 'GET') product = await storage.get(id);
        else if (method === 'PUT') product = await storage.update(id, await readProduct(req));
        else if (method === 'DELETE') {
            if (await storage.remove(id)) { res.writeHead(204); return res.end(); }
        } else return json(res, 405, { message: 'Method not allowed.' }, { Allow: 'GET, PUT, DELETE' });
        if (product) return json(res, 200, product);
    }
    return json(res, 404, { message: 'Resource not found.' });
}

const port = Number(process.env.PORT || 8080);
const server = createServer((req, res) => {
    handle(req, res).catch(error => {
        if (!error.status) console.error(error.message);
        json(res, error.status || 500, { message: error.status ? error.message : 'Local catalog is unavailable.' });
    });
});
server.listen(port, process.env.HOST || '0.0.0.0', () => console.log(`Listening on port ${port}`));
