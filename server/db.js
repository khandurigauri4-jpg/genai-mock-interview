require("dotenv").config({
    path: require("path").resolve(__dirname, "../.env")
});

const { Pool } = require("pg");
const { randomUUID } = require("crypto");

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
    throw new Error("DATABASE_URL is missing from the project root .env file.");
}

const pool = new Pool({
    connectionString,
    ssl: connectionString.includes("neon.tech") ? { rejectUnauthorized: false } : undefined,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000
});

const ALLOWED_TABLES = new Set(["users", "resumes", "interviews", "feedback", "atsScores"]);
let connected = false;

function sqlTable(name) {
    if (!ALLOWED_TABLES.has(name)) throw new Error("Unknown database table: " + name);
    return `"${name}"`;
}

function toJsonValue(value) {
    if (value instanceof Date) return value.toISOString();
    if (Array.isArray(value)) return value.map(toJsonValue);
    if (value && typeof value === "object") {
        const result = {};
        for (const [key, item] of Object.entries(value)) result[key] = toJsonValue(item);
        return result;
    }
    return value;
}

function matchesToSql(filter = {}, startIndex = 1) {
    const clauses = [];
    const values = [];
    for (const [key, value] of Object.entries(filter)) {
        values.push(value instanceof Date ? value.toISOString() : value);
        const column = key === "_id" ? "id" : `data->>'${key.replace(/'/g, "''")}'`;
        clauses.push(`${column} = $${startIndex + values.length - 1}`);
    }
    return { where: clauses.length ? clauses.join(" AND ") : "TRUE", values };
}

class Cursor {
    constructor(table, filter) {
        this.table = table;
        this.filter = filter || {};
        this.sortSpec = {};
    }

    sort(spec = {}) {
        this.sortSpec = spec;
        return this;
    }

    async toArray() {
        const { where, values } = matchesToSql(this.filter);
        const orderParts = Object.entries(this.sortSpec).map(([key, direction]) => {
            const expression = key === "_id" ? "id" : `data->>'${key.replace(/'/g, "''")}'`;
            return `${expression} ${Number(direction) < 0 ? "DESC" : "ASC"}`;
        });
        const order = orderParts.length ? `ORDER BY ${orderParts.join(", ")}` : "";
        const result = await pool.query(
            `SELECT data FROM ${sqlTable(this.table)} WHERE ${where} ${order}`,
            values
        );
        return result.rows.map(row => row.data);
    }
}

class Collection {
    constructor(name) {
        this.name = name;
        sqlTable(name);
    }

    async findOne(filter = {}, options = {}) {
        const { where, values } = matchesToSql(filter);
        let order = "";
        if (options.sort) {
            const parts = Object.entries(options.sort).map(([key, direction]) => {
                const expression = key === "_id" ? "id" : `data->>'${key.replace(/'/g, "''")}'`;
                return `${expression} ${Number(direction) < 0 ? "DESC" : "ASC"}`;
            });
            if (parts.length) order = `ORDER BY ${parts.join(", ")}`;
        }
        const result = await pool.query(
            `SELECT data FROM ${sqlTable(this.name)} WHERE ${where} ${order} LIMIT 1`,
            values
        );
        if (!result.rows.length) return null;
        const document = { ...result.rows[0].data };
        if (options.projection && options.projection.password === 0) delete document.password;
        return document;
    }

    async insertOne(document) {
        const id = document._id || randomUUID();
        const stored = { ...toJsonValue(document), _id: String(id) };
        const email = stored.email || null;
        const userId = stored.userId || null;
        await pool.query(
            `INSERT INTO ${sqlTable(this.name)} (id, data, email, user_id)
             VALUES ($1::uuid, $2::jsonb, $3, $4)`,
            [String(id), JSON.stringify(stored), email, userId]
        );
        return { acknowledged: true, insertedId: String(id) };
    }

    async updateOne(filter = {}, update = {}) {
        const setValues = update.$set || update;
        const { where, values } = matchesToSql(filter, 2);
        const patch = toJsonValue(setValues);
        const result = await pool.query(
            `UPDATE ${sqlTable(this.name)}
             SET data = data || $1::jsonb,
                 email = COALESCE($1::jsonb->>'email', email),
                 user_id = COALESCE($1::jsonb->>'userId', user_id)
             WHERE ${where}`,
            [JSON.stringify(patch), ...values]
        );
        return { acknowledged: true, matchedCount: result.rowCount, modifiedCount: result.rowCount };
    }

    find(filter = {}) {
        return new Cursor(this.name, filter);
    }
}

const db = {
    collection(name) {
        return new Collection(name);
    }
};

async function connectDB() {
    try {
        await pool.query("SELECT 1");
        const tables = ["users", "resumes", "interviews", "feedback", "atsScores"];
        for (const table of tables) {
            await pool.query(`
                CREATE TABLE IF NOT EXISTS ${sqlTable(table)} (
                    id UUID PRIMARY KEY,
                    data JSONB NOT NULL,
                    email TEXT,
                    user_id TEXT
                )
            `);
            await pool.query(`CREATE INDEX IF NOT EXISTS "${table}_user_id_idx" ON ${sqlTable(table)} (user_id)`);
            await pool.query(`CREATE INDEX IF NOT EXISTS "${table}_created_at_idx" ON ${sqlTable(table)} ((data->>'createdAt'))`);
        }
        await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS "users_email_unique_idx" ON "users" ((data->>'email'))`);
        await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS "resumes_user_id_unique_idx" ON "resumes" (user_id) WHERE user_id IS NOT NULL`);
        connected = true;
        console.log("✅ PostgreSQL (Neon-compatible) connected successfully. Tables are ready.");
        return db;
    } catch (error) {
        connected = false;
        console.error("❌ PostgreSQL connection failed:", error.message);
        throw error;
    }
}

function getDB() {
    if (!connected) throw new Error("PostgreSQL is not connected.");
    return db;
}

async function closeDB() {
    connected = false;
    await pool.end();
}

module.exports = { connectDB, getDB, closeDB, pool };
