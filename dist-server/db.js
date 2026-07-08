import sqlite3 from 'sqlite3';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
// Initialize SQLite connection
const dbPath = join(__dirname, '../database.sqlite');
const sqlite = new sqlite3.Database(dbPath);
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
                    resolve(this);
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
      default_currency TEXT NOT NULL DEFAULT 'PEN',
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
      labor_status TEXT NOT NULL,
      user_id TEXT,
      FOREIGN KEY(user_id) REFERENCES users(id)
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
      evidence_file_data TEXT,
      currency TEXT NOT NULL DEFAULT 'PEN',
      payment_batch_id TEXT,
      items_json TEXT NOT NULL DEFAULT '[]',
      exchange_rate REAL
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
    await db.exec(`
    CREATE TABLE IF NOT EXISTS supported_banks (
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL,
      code TEXT NOT NULL
    );
  `);
    await db.exec(`
    CREATE TABLE IF NOT EXISTS clients (
      id TEXT PRIMARY KEY,
      doc_type TEXT NOT NULL,
      doc_num TEXT NOT NULL,
      name TEXT NOT NULL,
      email TEXT,
      phone TEXT,
      user_id TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id)
    );
  `);
    await db.exec(`
    CREATE TABLE IF NOT EXISTS sales_orders (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_doc_type TEXT NOT NULL,
      customer_doc_num TEXT NOT NULL,
      glosa TEXT NOT NULL,
      category TEXT,
      cost_center TEXT,
      amount REAL NOT NULL,
      status TEXT NOT NULL,
      company_code TEXT NOT NULL,
      linked_po_id TEXT,
      invoice_type TEXT,
      invoice_doc_num TEXT,
      invoice_file_name TEXT,
      invoice_file_data TEXT,
      invoice_uploaded_at TEXT,
      paid_by TEXT,
      reconciled_at TEXT,
      currency TEXT NOT NULL DEFAULT 'PEN',
      items_json TEXT NOT NULL DEFAULT '[]',
      exchange_rate REAL,
      FOREIGN KEY(company_code) REFERENCES companies(code)
    );
  `);
    await db.exec(`
    CREATE TABLE IF NOT EXISTS loans (
      id TEXT PRIMARY KEY,
      bank_name TEXT NOT NULL,
      amount REAL NOT NULL,
      interest_rate REAL NOT NULL,
      term_months INTEGER NOT NULL,
      disbursement_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      monthly_payment REAL NOT NULL,
      status TEXT NOT NULL,
      company_code TEXT NOT NULL,
      FOREIGN KEY(company_code) REFERENCES companies(code)
    );
  `);
    await db.exec(`
    CREATE TABLE IF NOT EXISTS exchange_rates (
      date TEXT NOT NULL,
      user_id TEXT NOT NULL,
      buy_rate REAL NOT NULL,
      sell_rate REAL NOT NULL,
      is_manual INTEGER DEFAULT 0,
      PRIMARY KEY(date, user_id)
    );
  `);
    await db.exec(`
    CREATE TABLE IF NOT EXISTS document_types (
      code TEXT PRIMARY KEY,
      description TEXT NOT NULL
    );
  `);
    await db.exec(`
    CREATE TABLE IF NOT EXISTS company_correlatives (
      id TEXT PRIMARY KEY,
      company_code TEXT NOT NULL,
      document_type_code TEXT NOT NULL,
      series TEXT NOT NULL,
      correlative INTEGER NOT NULL,
      FOREIGN KEY(company_code) REFERENCES companies(code),
      FOREIGN KEY(document_type_code) REFERENCES document_types(code),
      UNIQUE(company_code, document_type_code)
    );
  `);
    await db.exec(`
    CREATE TABLE IF NOT EXISTS payment_batches (
      id TEXT PRIMARY KEY,
      company_code TEXT NOT NULL,
      bank_account_id TEXT NOT NULL,
      filename TEXT NOT NULL,
      total_amount REAL NOT NULL,
      currency TEXT NOT NULL,
      payment_count INTEGER NOT NULL,
      generated_at TEXT NOT NULL
    );
  `);
    await db.exec(`
    CREATE TABLE IF NOT EXISTS collections (
      id TEXT PRIMARY KEY,
      company_code TEXT NOT NULL,
      sales_order_id TEXT NOT NULL,
      bank_account_id TEXT,
      received_date TEXT NOT NULL,
      amount REAL NOT NULL,
      currency TEXT NOT NULL,
      operation_number TEXT NOT NULL,
      reconciled_at TEXT NOT NULL
    );
  `);
    await db.exec(`
    CREATE TABLE IF NOT EXISTS initial_balance_logs (
      id TEXT PRIMARY KEY,
      bank_account_id TEXT NOT NULL,
      user_email TEXT NOT NULL,
      old_balance REAL NOT NULL,
      new_balance REAL NOT NULL,
      changed_at TEXT NOT NULL,
      FOREIGN KEY(bank_account_id) REFERENCES bank_accounts(id)
    );
  `);
    try {
        await db.exec(`ALTER TABLE companies ADD COLUMN default_currency TEXT NOT NULL DEFAULT 'PEN'`);
    }
    catch (e) { }
    try {
        await db.exec(`ALTER TABLE purchase_orders ADD COLUMN exchange_rate REAL`);
    }
    catch (e) { }
    try {
        await db.exec(`ALTER TABLE sales_orders ADD COLUMN exchange_rate REAL`);
    }
    catch (e) { }
    // Seeding
    const usersCount = await db.get(`SELECT count(*) as count FROM users`);
    if (usersCount.count === 0) {
        console.log('Database empty. Seeding from seedData.json...');
        const clientUserId = 'client-default-id';
        const adminUserId = 'admin-default-id';
        const nowStr = new Date().toISOString().split('T')[0];
        // Seed default users
        await db.run(`INSERT INTO users (id, email, password, role, subscription, api_token, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`, [clientUserId, 'cliente@renwin.com', 'cliente123', 'client', 'FREE', 'token-premium-mock-1234', nowStr]);
        await db.run(`INSERT INTO users (id, email, password, role, subscription, api_token, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`, [adminUserId, 'admin@renwin.com', 'admin123', 'admin', 'ENTERPRISE', null, nowStr]);
        // Seed default supported banks
        const defaultBanks = [
            { id: 'b1', name: 'BBVA', code: '780' },
            { id: 'b2', name: 'BCP', code: '002' },
            { id: 'b3', name: 'INTERBANK', code: '003' },
            { id: 'b4', name: 'SCOTIABANK', code: '009' },
            { id: 'b5', name: 'NACION', code: '018' },
            { id: 'b6', name: 'CAJA HUANCAYO', code: '808' },
            { id: 'b7', name: 'MI BANCO', code: '049' }
        ];
        for (const b of defaultBanks) {
            await db.run(`INSERT OR IGNORE INTO supported_banks (id, name, code) VALUES (?, ?, ?)`, [b.id, b.name, b.code]);
        }
        // Seed SUNAT Table 10 Document Types
        const docTypes = [
            { code: '00', description: 'Otros (Recibo Interno)' },
            { code: '01', description: 'Factura' },
            { code: '02', description: 'Recibo por Honorarios' },
            { code: '03', description: 'Boleta de Venta' },
            { code: '04', description: 'Liquidación de compra' },
            { code: '07', description: 'Nota de crédito' },
            { code: '08', description: 'Nota de débito' },
            { code: '09', description: 'Guía de remisión - Remitente' },
            { code: '10', description: 'Recibo por Arrendamiento' },
            { code: '12', description: 'Ticket de máquina registradora' },
            { code: '14', description: 'Recibo por servicios públicos' },
            { code: '20', description: 'Comprobante de Retención' },
            { code: '31', description: 'Guía de Remisión - Transportista' },
            { code: '50', description: 'Declaración Única de Aduanas' },
            { code: '91', description: 'Comprobante de No Domiciliado' },
            { code: 'OV', description: 'Orden de Venta' }
        ];
        for (const dt of docTypes) {
            await db.run(`INSERT OR IGNORE INTO document_types (code, description) VALUES (?, ?)`, [dt.code, dt.description]);
        }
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
                await db.run(`INSERT INTO providers (id, doc_type, doc_num, name, account_number, cci, bank, labor_status, user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [prov.id, prov.docType, prov.docNum, prov.name, prov.accountNumber, prov.cci, prov.bank, prov.laborStatus, clientUserId]);
            }
            // Seed clients (same as providers for demo matching)
            for (const prov of data.providers) {
                await db.run(`INSERT OR IGNORE INTO clients (id, doc_type, doc_num, name, email, phone, user_id) VALUES (?, ?, ?, ?, ?, ?, ?)`, [prov.id, prov.docType, prov.docNum, prov.name, `${prov.name.toLowerCase().replace(/[^a-z]/g, '')}@test.com`, '999888777', clientUserId]);
            }
            const defaultCorrels = [
                { comp: 'PACARAN', doc: '01', series: 'F001', corr: 1 },
                { comp: 'PACARAN', doc: '03', series: 'B001', corr: 1 },
                { comp: 'PACARAN', doc: '00', series: 'R001', corr: 1 },
                { comp: 'PACARAN', doc: 'OV', series: 'OV', corr: 1 },
                { comp: 'MOLLEPATA', doc: '01', series: 'F001', corr: 1 },
                { comp: 'MOLLEPATA', doc: '03', series: 'B001', corr: 1 },
                { comp: 'MOLLEPATA', doc: '00', series: 'R001', corr: 1 },
                { comp: 'MOLLEPATA', doc: 'OV', series: 'OV', corr: 1 }
            ];
            for (const dc of defaultCorrels) {
                await db.run(`INSERT OR IGNORE INTO company_correlatives (id, company_code, document_type_code, series, correlative) VALUES (?, ?, ?, ?, ?)`, [`${dc.comp}-${dc.doc}`, dc.comp, dc.doc, dc.series, dc.corr]);
            }
            // Seed payments (mapped to purchase_orders)
            for (const p of data.payments) {
                const ev = p.evidence || {};
                await db.run(`INSERT INTO purchase_orders (
            id, date, bank_code, provider_name, provider_doc_type, provider_doc_num, 
            glosa, category, cost_center, amount, company_code, observation, 
            labor_status, status, approved_by, paid_by, payment_method, 
            evidence_type, evidence_doc_num, evidence_file_name, evidence_uploaded_at, evidence_file_data, currency
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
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
                    ev.fileData || null,
                    p.currency || 'PEN'
                ]);
            }
            console.log('Successfully seeded database from seedData.json');
        }
        else {
            console.log('seedData.json not found in src/ folder. Skipping seeding.');
        }
    }
    // Migrations for existing DB files
    try {
        await db.exec(`ALTER TABLE purchase_orders ADD COLUMN payment_batch_id TEXT;`);
    }
    catch (err) {
        // Column already exists, safe to ignore
    }
    try {
        await db.exec(`ALTER TABLE purchase_orders ADD COLUMN currency TEXT NOT NULL DEFAULT 'PEN';`);
    }
    catch (err) {
        // Column already exists, safe to ignore
    }
    try {
        await db.exec(`ALTER TABLE sales_orders ADD COLUMN currency TEXT NOT NULL DEFAULT 'PEN';`);
    }
    catch (err) {
        // Column already exists, safe to ignore
    }
    try {
        await db.exec(`ALTER TABLE sales_orders ADD COLUMN items_json TEXT NOT NULL DEFAULT '[]';`);
    }
    catch (err) {
        // Column already exists, safe to ignore
    }
    try {
        await db.exec(`ALTER TABLE purchase_orders ADD COLUMN items_json TEXT NOT NULL DEFAULT '[]';`);
    }
    catch (err) {
        // Column already exists, safe to ignore
    }
    try {
        await db.exec(`ALTER TABLE sales_orders ADD COLUMN sales_order_correlative TEXT;`);
    }
    catch (err) {
        // Column already exists, safe to ignore
    }
}
