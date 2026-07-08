import sqlite3 from 'sqlite3';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
// DB file path
const dbPath = join(__dirname, '../database.sqlite');
console.log('Database path:', dbPath);
const sqlite = new sqlite3.Database(dbPath);
// Wrap SQLite methods in Promises
export const db = {
    exec(sql) {
        return new Promise((resolve, reject) => {
            sqlite.exec(sql, (err) => {
                if (err)
                    reject(err);
                else
                    resolve();
            });
        });
    },
    run(sql, params = []) {
        return new Promise((resolve, reject) => {
            sqlite.run(sql, params, function (err) {
                if (err)
                    reject(err);
                else
                    resolve({ lastID: this.lastID, changes: this.changes });
            });
        });
    },
    all(sql, params = []) {
        return new Promise((resolve, reject) => {
            sqlite.all(sql, params, (err, rows) => {
                if (err)
                    reject(err);
                else
                    resolve(rows);
            });
        });
    },
    get(sql, params = []) {
        return new Promise((resolve, reject) => {
            sqlite.get(sql, params, (err, row) => {
                if (err)
                    reject(err);
                else
                    resolve(row);
            });
        });
    }
};
export async function initDb() {
    // Create tables
    await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL,
      subscription TEXT NOT NULL,
      api_token TEXT,
      created_at TEXT NOT NULL
    );
  `);
    await db.exec(`
    CREATE TABLE IF NOT EXISTS companies (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      ruc TEXT NOT NULL,
      razon_social TEXT NOT NULL,
      user_id TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id)
    );
  `);
    await db.exec(`
    CREATE TABLE IF NOT EXISTS bank_accounts (
      id TEXT PRIMARY KEY,
      company_code TEXT NOT NULL,
      bank TEXT NOT NULL,
      bank_code TEXT NOT NULL,
      nro INTEGER NOT NULL,
      currency TEXT NOT NULL,
      account_number TEXT NOT NULL,
      correlative INTEGER NOT NULL
    );
  `);
    await db.exec(`
    CREATE TABLE IF NOT EXISTS providers (
      id TEXT PRIMARY KEY,
      doc_type TEXT NOT NULL,
      doc_num TEXT NOT NULL,
      name TEXT NOT NULL,
      account_number TEXT NOT NULL,
      cci TEXT NOT NULL,
      bank TEXT NOT NULL,
      labor_status TEXT NOT NULL
    );
  `);
    await db.exec(`
    CREATE TABLE IF NOT EXISTS purchase_orders (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      bank_code TEXT NOT NULL,
      provider_name TEXT NOT NULL,
      provider_doc_type TEXT NOT NULL,
      provider_doc_num TEXT NOT NULL,
      glosa TEXT NOT NULL,
      category TEXT NOT NULL,
      cost_center TEXT NOT NULL,
      amount REAL NOT NULL,
      company_code TEXT NOT NULL,
      observation TEXT NOT NULL,
      labor_status TEXT NOT NULL,
      status TEXT NOT NULL,
      approved_by TEXT,
      paid_by TEXT,
      payment_method TEXT NOT NULL,
      evidence_type TEXT,
      evidence_doc_num TEXT,
      evidence_file_name TEXT,
      evidence_uploaded_at TEXT,
      evidence_file_data TEXT
    );
  `);
    await db.exec(`
    CREATE TABLE IF NOT EXISTS subscription_requests (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      email TEXT NOT NULL,
      current_plan TEXT NOT NULL,
      requested_plan TEXT NOT NULL,
      screenshot TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id)
    );
  `);
    // Seeding
    const usersCount = await db.get(`SELECT count(*) as count FROM users`);
    if (usersCount.count === 0) {
        console.log('Database empty. Seeding from seedData.json...');
        const clientUserId = 'client-default-id';
        const adminUserId = 'admin-default-id';
        const nowStr = new Date().toISOString().split('T')[0];
        // Seed default users
        // client password: client123
        // admin password: admin123
        await db.run(`INSERT INTO users (id, email, password, role, subscription, api_token, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`, [clientUserId, 'cliente@renwin.com', 'cliente123', 'client', 'FREE', 'token-premium-mock-1234', nowStr]);
        await db.run(`INSERT INTO users (id, email, password, role, subscription, api_token, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`, [adminUserId, 'admin@renwin.com', 'admin123', 'admin', 'ENTERPRISE', null, nowStr]);
        // Read seedData.json
        let seedPath = join(__dirname, '../src/seedData.json');
        if (!fs.existsSync(seedPath)) {
            seedPath = join(__dirname, '../../src/seedData.json');
        }
        if (fs.existsSync(seedPath)) {
            const data = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
            // Seed companies
            for (const comp of data.companies) {
                await db.run(`INSERT INTO companies (id, code, ruc, razon_social, user_id) VALUES (?, ?, ?, ?, ?)`, [comp.id, comp.code, comp.ruc, comp.razon, clientUserId]);
            }
            // Seed bank accounts
            for (const acc of data.accounts) {
                await db.run(`INSERT INTO bank_accounts (id, company_code, bank, bank_code, nro, currency, account_number, correlative) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [acc.id, acc.companyCode, acc.bank, acc.bankCode, acc.nro, acc.currency, acc.accountNumber, acc.correlative || 1]);
            }
            // Seed providers
            for (const prov of data.providers) {
                await db.run(`INSERT INTO providers (id, doc_type, doc_num, name, account_number, cci, bank, labor_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [prov.id, prov.docType, prov.docNum, prov.name, prov.accountNumber, prov.cci, prov.bank, prov.laborStatus]);
            }
            // Seed payments (mapped to purchase_orders)
            for (const p of data.payments) {
                const ev = p.evidence || {};
                await db.run(`INSERT INTO purchase_orders (
            id, date, bank_code, provider_name, provider_doc_type, provider_doc_num, 
            glosa, category, cost_center, amount, company_code, observation, 
            labor_status, status, approved_by, paid_by, payment_method, 
            evidence_type, evidence_doc_num, evidence_file_name, evidence_uploaded_at, evidence_file_data
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
                    p.id,
                    p.date,
                    p.bankCode,
                    p.providerName,
                    p.providerDocType,
                    p.providerDocNum,
                    p.glosa,
                    p.category,
                    p.costCenter,
                    p.amount,
                    p.companyCode,
                    p.observation,
                    p.laborStatus,
                    p.status,
                    p.approvedBy,
                    p.paidBy,
                    p.paymentMethod,
                    ev.type || null,
                    ev.docNum || null,
                    ev.fileName || null,
                    ev.uploadedAt || null,
                    ev.fileData || null
                ]);
            }
            console.log('Successfully seeded database from seedData.json');
        }
        else {
            console.log('seedData.json not found in src/ folder. Skipping seeding.');
        }
    }
}
