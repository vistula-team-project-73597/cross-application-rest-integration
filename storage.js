import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function openStorage(env) {
    if (env.SUPABASE_URL || env.SUPABASE_SECRET_KEY) {
        if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) {
            throw new Error('Configure both SUPABASE_URL and SUPABASE_SECRET_KEY.');
        }
        return supabaseStorage(env);
    }
    if (env.NODE_ENV === 'production') {
        throw new Error('Configure Supabase for persistent production storage.');
    }
    const file = env.DB_FILE || 'data/inventory.sqlite';
    mkdirSync(dirname(file), { recursive: true });
    const db = new DatabaseSync(file);
    db.exec(`
        CREATE TABLE IF NOT EXISTS products (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            description TEXT NOT NULL,
            price_cents INTEGER NOT NULL,
            stock INTEGER NOT NULL
        ) STRICT
    `);
    const columns = 'id, name, description, price_cents AS priceCents, stock';
    return {
        list: () => db.prepare(`SELECT ${columns} FROM products ORDER BY id`).all(),
        get: id => db.prepare(`SELECT ${columns} FROM products WHERE id=?`).get(id),
        create: product => db.prepare(`INSERT INTO products(name, description, price_cents, stock)
            VALUES (?, ?, ?, ?) RETURNING ${columns}`).get(...values(product)),
        update: (id, product) => db.prepare(`UPDATE products SET name=?, description=?,
            price_cents=?, stock=? WHERE id=? RETURNING ${columns}`).get(...values(product), id),
        remove: id => db.prepare('DELETE FROM products WHERE id=? RETURNING id').get(id)
    };
}

function values(product) {
    return [product.name, product.description, product.priceCents, product.stock];
}

function supabaseStorage(env) {
    const endpoint = new URL('/rest/v1/integration_products', env.SUPABASE_URL);
    async function request(method, id, product) {
        const url = new URL(endpoint);
        url.searchParams.set('select', 'id,name,description,priceCents:price_cents,stock');
        if (id !== undefined) url.searchParams.set('id', 'eq.' + id);
        if (method === 'GET') url.searchParams.set('order', 'id.asc');
        const response = await fetch(url, {
            method,
            headers: {
                apikey: env.SUPABASE_SECRET_KEY,
                'Content-Type': 'application/json',
                Prefer: 'return=representation'
            },
            body: product && JSON.stringify({
                name: product.name, description: product.description,
                price_cents: product.priceCents, stock: product.stock
            }),
            signal: AbortSignal.timeout(8000)
        });
        if (!response.ok) throw new Error(`Database request failed (${response.status})`);
        return response.json();
    }
    return {
        list: () => request('GET'),
        get: async id => (await request('GET', id))[0],
        create: async product => (await request('POST', undefined, product))[0],
        update: async (id, product) => (await request('PATCH', id, product))[0],
        remove: async id => (await request('DELETE', id))[0]
    };
}
