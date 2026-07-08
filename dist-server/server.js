import express from 'express';
import cors from 'cors';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { db, initDb } from './db.js';
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const app = express();
const PORT = process.env.PORT || 5000;
// Enable CORS and JSON parsing
app.use(cors());
app.use(express.json({ limit: '50mb' }));
// Utility function to generate UUIDs
function generateUUID() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
        const r = (Math.random() * 16) | 0;
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
    });
}
// ----------------------------------------------------
// MIDDLEWARES
// ----------------------------------------------------
// Internal Auth Middleware (Mock Session)
async function authenticateUser(req, res, next) {
    const userId = req.headers['x-user-id'];
    if (!userId) {
        return res.status(401).json({ error: 'No user session provided' });
    }
    try {
        const user = await db.get(`SELECT id, email, role, subscription, api_token FROM users WHERE id = ?`, [userId]);
        if (!user) {
            return res.status(401).json({ error: 'User session invalid' });
        }
        req.user = {
            id: user.id,
            email: user.email,
            role: user.role,
            subscription: user.subscription,
            apiToken: user.api_token
        };
        next();
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
}
// External Token Middleware for API Integration
async function authenticateApiToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Unauthorized. Bearer token missing' });
    }
    const token = authHeader.substring(7);
    try {
        const user = await db.get(`SELECT id, email, role, subscription, api_token FROM users WHERE api_token = ?`, [token]);
        if (!user) {
            return res.status(401).json({ error: 'Invalid API Token' });
        }
        // Check if subscription allows API integration
        if (user.subscription === 'FREE') {
            return res.status(403).json({ error: 'Forbidden. Integration API is only available for PREMIUM and ENTERPRISE plans' });
        }
        req.user = {
            id: user.id,
            email: user.email,
            role: user.role,
            subscription: user.subscription,
            apiToken: user.api_token
        };
        next();
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
}
// ----------------------------------------------------
// AUTH ENDPOINTS
// ----------------------------------------------------
app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body;
    try {
        const user = await db.get(`SELECT * FROM users WHERE email = ? AND password = ?`, [email, password]);
        if (!user) {
            return res.status(400).json({ error: 'Credenciales incorrectas' });
        }
        res.json({
            id: user.id,
            email: user.email,
            role: user.role,
            subscription: user.subscription,
            apiToken: user.api_token
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.post('/api/auth/register', async (req, res) => {
    const { email, password } = req.body;
    try {
        const existing = await db.get(`SELECT id FROM users WHERE email = ?`, [email]);
        if (existing) {
            return res.status(400).json({ error: 'El correo electrónico ya está registrado' });
        }
        const userId = generateUUID();
        const apiToken = 'token-' + generateUUID().substring(0, 13);
        const nowStr = new Date().toISOString().split('T')[0];
        await db.run(`INSERT INTO users (id, email, password, role, subscription, api_token, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`, [userId, email, password, 'client', 'FREE', apiToken, nowStr]);
        res.status(201).json({
            id: userId,
            email,
            role: 'client',
            subscription: 'FREE',
            apiToken
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// ----------------------------------------------------
// SUBSCRIPTION ENDPOINTS
// ----------------------------------------------------
app.get('/api/subscription', authenticateUser, async (req, res) => {
    const user = req.user;
    try {
        // Count current usages
        const compCount = await db.get(`SELECT count(*) as count FROM companies WHERE user_id = ?`, [user.id]);
        // For accounts, count bank accounts belonging to the user's companies
        const accCount = await db.get(`
      SELECT count(*) as count FROM bank_accounts 
      WHERE company_code IN (SELECT code FROM companies WHERE user_id = ?)
    `, [user.id]);
        // Count providers (global for now, but count for checking limits)
        const provCount = await db.get(`SELECT count(*) as count FROM providers`);
        // Retrieve active request
        const pendingRequest = await db.get(`SELECT * FROM subscription_requests WHERE user_id = ? AND status = 'pending'`, [user.id]);
        // Limits definition
        const limits = {
            FREE: { companies: 1, accounts: 1, providers: 5 },
            PREMIUM: { companies: 2, accounts: 4, providers: 20 },
            ENTERPRISE: { companies: 99999, accounts: 99999, providers: 99999 }
        };
        const currentLimits = limits[user.subscription] || limits.FREE;
        res.json({
            plan: user.subscription,
            apiToken: user.subscription !== 'FREE' ? user.apiToken : null,
            usage: {
                companies: compCount.count,
                accounts: accCount.count,
                providers: provCount.count
            },
            limits: currentLimits,
            pendingUpgrade: pendingRequest ? { id: pendingRequest.id, requested: pendingRequest.requested_plan } : null
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.post('/api/subscription/request-upgrade', authenticateUser, async (req, res) => {
    const user = req.user;
    const { requestedPlan, screenshot } = req.body;
    if (!requestedPlan || !screenshot) {
        return res.status(400).json({ error: 'Faltan parámetros requeridos (plan o comprobante)' });
    }
    try {
        // Check if there is already a pending request
        const existing = await db.get(`SELECT id FROM subscription_requests WHERE user_id = ? AND status = 'pending'`, [user.id]);
        if (existing) {
            return res.status(400).json({ error: 'Ya tienes una solicitud de mejora pendiente de aprobación' });
        }
        const requestId = generateUUID();
        const nowStr = new Date().toISOString();
        await db.run(`INSERT INTO subscription_requests (id, user_id, email, current_plan, requested_plan, screenshot, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [requestId, user.id, user.email, user.subscription, requestedPlan, screenshot, 'pending', nowStr]);
        res.json({ success: true, message: 'Solicitud enviada al administrador exitosamente' });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Admin: Get all requests
app.get('/api/subscription/requests', authenticateUser, async (req, res) => {
    const user = req.user;
    if (user.role !== 'admin') {
        return res.status(403).json({ error: 'Unauthorized. Admin role required' });
    }
    try {
        const requests = await db.all(`SELECT * FROM subscription_requests ORDER BY created_at DESC`);
        const mapped = requests.map((r) => ({
            id: r.id,
            userId: r.user_id,
            email: r.email,
            currentPlan: r.current_plan,
            requestedPlan: r.requested_plan,
            screenshot: r.screenshot,
            status: r.status,
            createdAt: r.created_at
        }));
        res.json(mapped);
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Admin: Approve/Reject request
app.post('/api/subscription/approve-upgrade', authenticateUser, async (req, res) => {
    const user = req.user;
    if (user.role !== 'admin') {
        return res.status(403).json({ error: 'Unauthorized. Admin role required' });
    }
    const { requestId } = req.body;
    try {
        const request = await db.get(`SELECT * FROM subscription_requests WHERE id = ?`, [requestId]);
        if (!request) {
            return res.status(400).json({ error: 'Solicitud no encontrada' });
        }
        // Update user plan
        await db.run(`UPDATE users SET subscription = ? WHERE id = ?`, [request.requested_plan, request.user_id]);
        // Update request status
        await db.run(`UPDATE subscription_requests SET status = 'approved' WHERE id = ?`, [requestId]);
        res.json({ success: true, message: 'Suscripción aprobada y actualizada correctamente' });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.post('/api/subscription/reject-upgrade', authenticateUser, async (req, res) => {
    const user = req.user;
    if (user.role !== 'admin') {
        return res.status(403).json({ error: 'Unauthorized. Admin role required' });
    }
    const { requestId } = req.body;
    try {
        await db.run(`UPDATE subscription_requests SET status = 'rejected' WHERE id = ?`, [requestId]);
        res.json({ success: true, message: 'Solicitud rechazada' });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// ----------------------------------------------------
// COMPANIES ENDPOINTS
// ----------------------------------------------------
app.get('/api/companies', authenticateUser, async (req, res) => {
    const user = req.user;
    try {
        const list = await db.all(`SELECT * FROM companies WHERE user_id = ?`, [user.id]);
        const mapped = list.map((c) => ({
            id: c.id,
            code: c.code,
            ruc: c.ruc,
            razon: c.razon_social,
            userId: c.user_id,
            defaultCurrency: c.default_currency || 'PEN'
        }));
        res.json(mapped);
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Update default currency of a company
app.put('/api/companies/:code/default-currency', authenticateUser, async (req, res) => {
    const user = req.user;
    const { code } = req.params;
    const { defaultCurrency } = req.body;
    if (!defaultCurrency || !['PEN', 'USD'].includes(defaultCurrency)) {
        return res.status(400).json({ error: 'Moneda inválida. Debe ser PEN o USD.' });
    }
    try {
        const comp = await db.get(`SELECT id FROM companies WHERE code = ? AND user_id = ?`, [code, user.id]);
        if (!comp && user.role !== 'admin') {
            return res.status(403).json({ error: 'No tienes permiso para modificar esta empresa' });
        }
        await db.run(`UPDATE companies SET default_currency = ? WHERE code = ?`, [defaultCurrency, code]);
        res.json({ success: true, defaultCurrency });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.post('/api/companies', authenticateUser, async (req, res) => {
    const user = req.user;
    const { code, ruc, razon } = req.body;
    if (!code || !ruc || !razon) {
        return res.status(400).json({ error: 'Faltan campos requeridos (código, RUC o razón social)' });
    }
    try {
        // Check limit
        const compCount = await db.get(`SELECT count(*) as count FROM companies WHERE user_id = ?`, [user.id]);
        const limits = { FREE: 1, PREMIUM: 2, ENTERPRISE: 99999 };
        const limit = limits[user.subscription] || 1;
        if (compCount.count >= limit) {
            return res.status(400).json({
                error: `Límite de empresas excedido (${compCount.count}/${limit}). Por favor, actualiza tu plan.`
            });
        }
        const id = generateUUID();
        const cleanCode = code.toUpperCase().trim();
        await db.run(`INSERT INTO companies (id, code, ruc, razon_social, user_id) VALUES (?, ?, ?, ?, ?)`, [id, cleanCode, ruc, razon, user.id]);
        const defaultCorrels = [
            { doc: '01', series: 'F001', corr: 1 },
            { doc: '03', series: 'B001', corr: 1 },
            { doc: '00', series: 'R001', corr: 1 },
            { doc: 'OV', series: 'OV', corr: 1 }
        ];
        for (const dc of defaultCorrels) {
            const corrId = `${cleanCode}-${dc.doc}`;
            await db.run(`INSERT OR IGNORE INTO company_correlatives (id, company_code, document_type_code, series, correlative) VALUES (?, ?, ?, ?, ?)`, [corrId, cleanCode, dc.doc, dc.series, dc.corr]);
        }
        res.status(201).json({ id, code: cleanCode, ruc, razon, userId: user.id });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// ----------------------------------------------------
// BANK ACCOUNTS ENDPOINTS
// ----------------------------------------------------
app.get('/api/accounts', authenticateUser, async (req, res) => {
    const user = req.user;
    try {
        // Retrieve accounts linked to user's companies
        const list = await db.all(`
      SELECT * FROM bank_accounts 
      WHERE company_code IN (SELECT code FROM companies WHERE user_id = ?)
    `, [user.id]);
        // Fetch totals spent per bank account from payment batches
        const batchSums = await db.all(`
      SELECT bank_account_id, SUM(total_amount) as total 
      FROM payment_batches 
      GROUP BY bank_account_id
    `);
        const sumsMap = new Map(batchSums.map(s => [s.bank_account_id, s.total || 0]));
        // Map to frontend naming camelCase with calculated currentBalance and formatted CCI
        const mapped = list.map((a) => {
            const initial = a.currency === 'USD' ? 8000 : 25000;
            const spent = sumsMap.get(a.id) || 0;
            const prefix = a.bank_code || '002';
            const cleanAcc = String(a.account_number).replace(/\D/g, '');
            const cci = prefix + '-191-' + cleanAcc.padEnd(12, '0').substring(0, 12) + '-0-99';
            return {
                id: a.id,
                companyCode: a.company_code,
                bank: a.bank,
                bankCode: a.bank_code,
                nro: a.nro,
                currency: a.currency,
                accountNumber: a.account_number,
                correlative: a.correlative,
                currentBalance: Math.max(initial - spent, 0),
                cci: cci
            };
        });
        res.json(mapped);
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.post('/api/accounts', authenticateUser, async (req, res) => {
    const user = req.user;
    const { companyCode, bank, bankCode, nro, currency, accountNumber } = req.body;
    if (!companyCode || !bank || !bankCode || !nro || !currency || !accountNumber) {
        return res.status(400).json({ error: 'Faltan campos requeridos para la cuenta bancaria' });
    }
    try {
        // Check total limit across all companies
        const accCount = await db.get(`
      SELECT count(*) as count FROM bank_accounts 
      WHERE company_code IN (SELECT code FROM companies WHERE user_id = ?)
    `, [user.id]);
        const totalLimits = { FREE: 1, PREMIUM: 4, ENTERPRISE: 99999 };
        const totalLimit = totalLimits[user.subscription] || 1;
        if (accCount.count >= totalLimit) {
            return res.status(400).json({
                error: `Límite total de cuentas bancarias excedido (${accCount.count}/${totalLimit}). Por favor, actualiza tu plan.`
            });
        }
        // Check limit per company
        const companyAccCount = await db.get(`
      SELECT count(*) as count FROM bank_accounts WHERE company_code = ?
    `, [companyCode]);
        const companyLimits = { FREE: 1, PREMIUM: 2, ENTERPRISE: 99999 };
        const companyLimit = companyLimits[user.subscription] || 1;
        if (companyAccCount.count >= companyLimit) {
            return res.status(400).json({
                error: `Límite de cuentas bancarias por empresa excedido para tu plan (${companyAccCount.count}/${companyLimit}).`
            });
        }
        const id = generateUUID();
        await db.run(`INSERT INTO bank_accounts (id, company_code, bank, bank_code, nro, currency, account_number, correlative)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [id, companyCode, bank, bankCode, nro, currency, accountNumber, 1]);
        res.status(201).json({ id, companyCode, bank, bankCode, nro, currency, accountNumber, correlative: 1 });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Edit initial balance of bank account and log change
app.put('/api/accounts/:id/initial-balance', authenticateUser, async (req, res) => {
    const user = req.user;
    const { id } = req.params;
    const { initialBalance } = req.body;
    if (initialBalance === undefined || typeof initialBalance !== 'number') {
        return res.status(400).json({ error: 'Saldo inicial inválido o no provisto.' });
    }
    try {
        const account = await db.get(`SELECT * FROM bank_accounts WHERE id = ?`, [id]);
        if (!account) {
            return res.status(404).json({ error: 'Cuenta bancaria no encontrada.' });
        }
        const oldBalance = account.nro;
        const nowStr = new Date().toISOString();
        // 1. Insert log
        await db.run(`INSERT INTO initial_balance_logs (id, bank_account_id, user_email, old_balance, new_balance, changed_at)
       VALUES (?, ?, ?, ?, ?, ?)`, [generateUUID(), id, user.email, oldBalance, initialBalance, nowStr]);
        // 2. Update balance
        await db.run(`UPDATE bank_accounts SET nro = ? WHERE id = ?`, [initialBalance, id]);
        res.json({ success: true, newBalance: initialBalance });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Get log modifications history for a company's accounts
app.get('/api/accounts/balance-logs', authenticateUser, async (req, res) => {
    const companyCode = req.query.companyCode;
    if (!companyCode) {
        return res.status(400).json({ error: 'Falta companyCode' });
    }
    try {
        const list = await db.all(`SELECT l.*, ba.bank, ba.account_number, ba.currency
       FROM initial_balance_logs l
       JOIN bank_accounts ba ON l.bank_account_id = ba.id
       WHERE ba.company_code = ?
       ORDER BY l.changed_at DESC`, [companyCode]);
        res.json(list.map(l => ({
            id: l.id,
            bankAccountId: l.bank_account_id,
            bank: l.bank,
            accountNumber: l.account_number,
            currency: l.currency,
            userEmail: l.user_email,
            oldBalance: l.old_balance,
            newBalance: l.new_balance,
            changedAt: l.changed_at
        })));
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// ----------------------------------------------------
// PROVIDERS ENDPOINTS
// ----------------------------------------------------
app.get('/api/providers', authenticateUser, async (req, res) => {
    const user = req.user;
    try {
        const list = await db.all(`SELECT * FROM providers WHERE user_id = ? ORDER BY name ASC`, [user.id]);
        const mapped = list.map((p) => ({
            id: p.id,
            docType: p.doc_type,
            docNum: p.doc_num,
            name: p.name,
            accountNumber: p.account_number,
            cci: p.cci,
            bank: p.bank,
            laborStatus: p.labor_status
        }));
        res.json(mapped);
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.post('/api/providers', authenticateUser, async (req, res) => {
    const user = req.user;
    const { docType, docNum, name, accountNumber, cci, bank, laborStatus } = req.body;
    if (!docType || !docNum || !name || !accountNumber || !cci || !bank || !laborStatus) {
        return res.status(400).json({ error: 'Faltan campos requeridos para registrar al proveedor' });
    }
    try {
        // Validate Bank
        const isSupported = await db.get(`SELECT id FROM supported_banks WHERE name = ?`, [bank.toUpperCase()]);
        if (!isSupported) {
            return res.status(400).json({ error: `El banco '${bank}' no es soportado por la plataforma.` });
        }
        // Check limit
        const provCount = await db.get(`SELECT count(*) as count FROM providers WHERE user_id = ?`, [user.id]);
        const limits = { FREE: 5, PREMIUM: 20, ENTERPRISE: 99999 };
        const limit = limits[user.subscription] || 5;
        if (provCount.count >= limit) {
            return res.status(400).json({
                error: `Límite de proveedores excedido (${provCount.count}/${limit}). Por favor, actualiza tu plan.`
            });
        }
        const id = generateUUID();
        await db.run(`INSERT INTO providers (id, doc_type, doc_num, name, account_number, cci, bank, labor_status, user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [id, docType, docNum, name, accountNumber, cci, bank.toUpperCase(), laborStatus, user.id]);
        res.status(201).json({ id, docType, docNum, name, accountNumber, cci, bank: bank.toUpperCase(), laborStatus });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// ----------------------------------------------------
// SUPPORTED BANKS ENDPOINTS
// ----------------------------------------------------
app.get('/api/banks', async (req, res) => {
    try {
        const list = await db.all(`SELECT * FROM supported_banks ORDER BY name ASC`);
        res.json(list.map((b) => ({
            id: b.id,
            name: b.name,
            code: b.code
        })));
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.post('/api/banks', authenticateUser, async (req, res) => {
    const user = req.user;
    if (user.role !== 'admin') {
        return res.status(403).json({ error: 'Unauthorized. Admin role required' });
    }
    const { name, code } = req.body;
    if (!name || !code) {
        return res.status(400).json({ error: 'Faltan parámetros requeridos (nombre o código del banco)' });
    }
    try {
        const existing = await db.get(`SELECT id FROM supported_banks WHERE name = ?`, [name.toUpperCase()]);
        if (existing) {
            return res.status(400).json({ error: 'El banco ya está registrado' });
        }
        const id = generateUUID();
        await db.run(`INSERT INTO supported_banks (id, name, code) VALUES (?, ?, ?)`, [id, name.toUpperCase(), code]);
        res.status(201).json({ id, name: name.toUpperCase(), code });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.delete('/api/banks/:id', authenticateUser, async (req, res) => {
    const user = req.user;
    if (user.role !== 'admin') {
        return res.status(403).json({ error: 'Unauthorized. Admin role required' });
    }
    const { id } = req.params;
    try {
        const bank = await db.get(`SELECT name FROM supported_banks WHERE id = ?`, [id]);
        if (!bank) {
            return res.status(404).json({ error: 'Banco no encontrado' });
        }
        await db.run(`DELETE FROM supported_banks WHERE id = ?`, [id]);
        res.json({ success: true, message: `Banco '${bank.name}' eliminado` });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// ----------------------------------------------------
// BULK IMPORTS ENDPOINTS
// ----------------------------------------------------
app.post('/api/providers/bulk', authenticateUser, async (req, res) => {
    const user = req.user;
    const { providers } = req.body;
    if (!providers || !Array.isArray(providers)) {
        return res.status(400).json({ error: 'Falta la lista de proveedores para cargar' });
    }
    try {
        // 1. Fetch active supported banks
        const activeBanksList = await db.all(`SELECT name FROM supported_banks`);
        const activeBanks = new Set(activeBanksList.map(b => b.name));
        // 2. Fetch current provider count
        const provCount = await db.get(`SELECT count(*) as count FROM providers WHERE user_id = ?`, [user.id]);
        const currentCount = provCount.count;
        // Check limits
        const limits = { FREE: 5, PREMIUM: 20, ENTERPRISE: 99999 };
        const limit = limits[user.subscription] || 5;
        if (currentCount >= limit) {
            return res.status(400).json({
                error: `Límite de proveedores excedido. No puedes agregar más (${currentCount}/${limit}). Por favor, actualiza tu plan.`
            });
        }
        let imported = 0;
        const skipped = [];
        // Begin parsing and inserting providers
        for (let idx = 0; idx < providers.length; idx++) {
            const p = providers[idx];
            const rowNum = idx + 2; // assuming header is row 1
            const docType = p.docType || 'DNI';
            const docNum = String(p.docNum || '').trim();
            const name = String(p.name || '').trim();
            const accountNumber = String(p.accountNumber || '').trim();
            let cci = String(p.cci || '').trim();
            const bank = String(p.bank || '').trim().toUpperCase();
            const laborStatus = p.laborStatus || 'RH';
            if (!docNum || !name || !accountNumber || !bank) {
                skipped.push({ row: rowNum, docNum, reason: 'Faltan campos obligatorios' });
                continue;
            }
            // Check limit
            if (currentCount + imported >= limit) {
                skipped.push({ row: rowNum, docNum, reason: `Límite de proveedores alcanzado (${limit})` });
                continue;
            }
            // Validate Bank
            if (!activeBanks.has(bank)) {
                skipped.push({ row: rowNum, docNum, reason: `Banco '${bank}' no es soportado por la plataforma` });
                continue;
            }
            // Auto calculation for BBVA CCI if incorrect length or empty
            if (bank === 'BBVA' && accountNumber.length === 18 && cci.length !== 20) {
                const part1 = accountNumber.substring(0, 8);
                const part2 = accountNumber.substring(8);
                cci = `${part1}00${part2}`;
            }
            // Validate CCI length
            if (cci.length !== 20) {
                skipped.push({ row: rowNum, docNum, reason: `CCI debe tener 20 dígitos (actual: ${cci.length})` });
                continue;
            }
            try {
                // Check if provider already exists for this user
                const existing = await db.get(`SELECT id FROM providers WHERE doc_num = ? AND user_id = ?`, [docNum, user.id]);
                if (existing) {
                    skipped.push({ row: rowNum, docNum, reason: 'El proveedor ya está registrado en tu cuenta' });
                    continue;
                }
                const id = generateUUID();
                await db.run(`INSERT INTO providers (id, doc_type, doc_num, name, account_number, cci, bank, labor_status, user_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [id, docType, docNum, name, accountNumber, cci, bank, laborStatus, user.id]);
                imported++;
            }
            catch (err) {
                skipped.push({ row: rowNum, docNum, reason: `Error: ${err.message}` });
            }
        }
        res.json({
            success: true,
            imported,
            total: providers.length,
            skipped
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.post('/api/payments/bulk', authenticateUser, async (req, res) => {
    const user = req.user;
    const { payments } = req.body;
    if (!payments || !Array.isArray(payments)) {
        return res.status(400).json({ error: 'Falta la lista de pagos para cargar' });
    }
    try {
        let imported = 0;
        const skipped = [];
        const nowStr = new Date().toISOString().split('T')[0];
        // Load active providers for this user to check registration
        const providersList = await db.all(`SELECT doc_num, name, doc_type, labor_status FROM providers WHERE user_id = ?`, [user.id]);
        const providersMap = new Map();
        for (const prov of providersList) {
            providersMap.set(prov.doc_num, prov);
        }
        // Resolve active company code for this user
        const comp = await db.get(`SELECT code FROM companies WHERE user_id = ? LIMIT 1`, [user.id]);
        if (!comp) {
            return res.status(400).json({ error: 'Debes registrar al menos una empresa antes de cargar pagos' });
        }
        for (let idx = 0; idx < payments.length; idx++) {
            const p = payments[idx];
            const rowNum = idx + 2; // assuming header is row 1
            const amount = parseFloat(p.amount);
            const glosa = String(p.glosa || '').trim();
            const category = String(p.category || '').trim();
            const costCenter = String(p.costCenter || '').trim();
            const providerDocNum = String(p.providerDocNum || '').trim();
            const paymentMethod = p.paymentMethod || 'transfer';
            const currency = String(p.currency || 'PEN').toUpperCase().trim();
            if (isNaN(amount) || amount <= 0 || !glosa || !providerDocNum) {
                skipped.push({ row: rowNum, providerDocNum, reason: 'Datos obligatorios incompletos o importe no válido' });
                continue;
            }
            // Check if provider is registered
            const prov = providersMap.get(providerDocNum);
            if (!prov) {
                skipped.push({
                    row: rowNum,
                    providerDocNum,
                    reason: `Proveedor con documento '${providerDocNum}' no está registrado previamente`
                });
                continue;
            }
            try {
                const id = generateUUID();
                // Imported orders start as pending_support (Process 2)
                await db.run(`INSERT INTO purchase_orders (
            id, date, bank_code, provider_name, provider_doc_type, provider_doc_num,
            glosa, category, cost_center, amount, company_code, observation,
            labor_status, status, approved_by, paid_by, payment_method, currency, exchange_rate
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
                    id,
                    nowStr,
                    '002', // default bank code
                    prov.name,
                    prov.doc_type,
                    prov.doc_num,
                    glosa,
                    category || 'Otros',
                    costCenter || 'ADMINISTRACIÓN',
                    amount,
                    comp.code,
                    'Importado de forma masiva via Excel/CSV',
                    prov.labor_status,
                    'pending_support', // starts as pending support
                    user.email, // Pre-approved by user doing import
                    null,
                    paymentMethod,
                    currency,
                    p.exchangeRate ? parseFloat(p.exchangeRate) : null
                ]);
                imported++;
            }
            catch (err) {
                skipped.push({ row: rowNum, providerDocNum, reason: `Error: ${err.message}` });
            }
        }
        res.json({
            success: true,
            imported,
            total: payments.length,
            skipped
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// ----------------------------------------------------
// PAYMENTS & PURCHASE ORDERS ENDPOINTS
// ----------------------------------------------------
app.get('/api/payments', authenticateUser, async (req, res) => {
    const companyCode = req.query.companyCode;
    try {
        let query = `SELECT * FROM purchase_orders`;
        const params = [];
        if (companyCode) {
            query += ` WHERE company_code = ?`;
            params.push(companyCode);
        }
        query += ` ORDER BY date DESC`;
        const list = await db.all(query, params);
        // Map database fields to frontend structure
        const mapped = list.map((p) => ({
            id: p.id,
            date: p.date,
            bankCode: p.bank_code,
            providerName: p.provider_name,
            providerDocType: p.provider_doc_type,
            providerDocNum: p.provider_doc_num,
            glosa: p.glosa,
            category: p.category,
            costCenter: p.cost_center,
            amount: p.amount,
            companyCode: p.company_code,
            observation: p.observation,
            laborStatus: p.labor_status,
            status: p.status,
            approvedBy: p.approved_by,
            paidBy: p.paid_by,
            paymentMethod: p.payment_method,
            currency: p.currency || 'PEN',
            exchangeRate: p.exchange_rate,
            evidence: p.evidence_type ? {
                type: p.evidence_type,
                docNum: p.evidence_doc_num,
                fileName: p.evidence_file_name,
                uploadedAt: p.evidence_uploaded_at,
                fileData: p.evidence_file_data
            } : null
        }));
        res.json(mapped);
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Process 1: Create PO
app.post('/api/payments', authenticateUser, async (req, res) => {
    const user = req.user;
    const { date, providerName, providerDocType, providerDocNum, glosa, category, costCenter, amount, companyCode, observation, laborStatus, paymentMethod, approveNow, currency, exchangeRate, useInternalReceipt } = req.body;
    if (!providerDocNum || !amount || !companyCode) {
        return res.status(400).json({ error: 'Faltan campos requeridos (proveedor, importe o empresa)' });
    }
    try {
        const id = generateUUID();
        let status = 'draft';
        if (approveNow) {
            status = paymentMethod === 'reimbursement' ? 'reimbursement_pending' : 'approved_supported';
        }
        const approvedBy = approveNow ? user.email : null;
        const finalCurrency = currency || 'PEN';
        let evidenceType = null;
        let evidenceDocNum = null;
        let evidenceFileName = null;
        let evidenceUploadedAt = null;
        if (useInternalReceipt) {
            status = 'approved_supported';
            evidenceType = 'Recibo Interno';
            evidenceUploadedAt = new Date().toISOString().split('T')[0];
            evidenceFileName = 'recibo_interno.pdf';
            const config = await db.get(`SELECT * FROM company_correlatives WHERE company_code = ? AND document_type_code = '00'`, [companyCode]);
            if (config) {
                evidenceDocNum = `${config.series}-${String(config.correlative).padStart(6, '0')}`;
                await db.run(`UPDATE company_correlatives SET correlative = correlative + 1 WHERE id = ?`, [config.id]);
            }
            else {
                evidenceDocNum = `R001-000001`;
            }
        }
        await db.run(`INSERT INTO purchase_orders (
        id, date, bank_code, provider_name, provider_doc_type, provider_doc_num,
        glosa, category, cost_center, amount, company_code, observation,
        labor_status, status, approved_by, paid_by, payment_method,
        evidence_type, evidence_doc_num, evidence_file_name, evidence_uploaded_at, evidence_file_data, currency, exchange_rate
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
            id,
            date || new Date().toISOString().split('T')[0],
            '002',
            providerName,
            providerDocType,
            providerDocNum,
            glosa || '',
            category || '',
            costCenter || '',
            parseFloat(amount),
            companyCode,
            observation || '',
            laborStatus || 'RH',
            status,
            approvedBy,
            null,
            paymentMethod || 'transfer',
            evidenceType,
            evidenceDocNum,
            evidenceFileName,
            evidenceUploadedAt,
            null, // evidenceFileData is null on creation
            finalCurrency,
            exchangeRate ? parseFloat(exchangeRate) : null
        ]);
        res.status(201).json({ id, status, approvedBy });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Process 2: Upload Evidence
app.post('/api/payments/:id/evidence', authenticateUser, async (req, res) => {
    const user = req.user;
    const { id } = req.params;
    const { type, docNum, fileName, fileData } = req.body;
    if (!type || !docNum) {
        return res.status(400).json({ error: 'Faltan campos requeridos de la evidencia' });
    }
    try {
        const po = await db.get(`SELECT * FROM purchase_orders WHERE id = ?`, [id]);
        if (!po) {
            return res.status(404).json({ error: 'Orden de compra no encontrada' });
        }
        const nowStr = new Date().toISOString().split('T')[0];
        // Update PO status to approved_supported if it was pending support or draft.
        // If the payment method was reimbursement, it stays pending reimbursement.
        let nextStatus = 'approved_supported';
        if (po.payment_method === 'reimbursement') {
            nextStatus = 'reimbursement_pending';
        }
        await db.run(`UPDATE purchase_orders SET
        status = ?,
        approved_by = ?,
        evidence_type = ?,
        evidence_doc_num = ?,
        evidence_file_name = ?,
        evidence_uploaded_at = ?,
        evidence_file_data = ?
       WHERE id = ?`, [
            nextStatus,
            po.approved_by || user.email, // Ensure approved by is set
            type,
            docNum,
            fileName || 'sustento.pdf',
            nowStr,
            fileData || null,
            id
        ]);
        res.json({ success: true, status: nextStatus });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Edit purchase order details
app.put('/api/payments/:id', authenticateUser, async (req, res) => {
    const user = req.user;
    const { id } = req.params;
    const { amount, glosa, category, costCenter, paymentMethod, status, currency } = req.body;
    try {
        const po = await db.get(`SELECT * FROM purchase_orders WHERE id = ?`, [id]);
        if (!po) {
            return res.status(404).json({ error: 'Orden de compra no encontrada' });
        }
        // Verify company belongs to the user to maintain tenant isolation
        const company = await db.get(`SELECT code FROM companies WHERE code = ? AND user_id = ?`, [po.company_code, user.id]);
        if (!company && user.role !== 'admin') {
            return res.status(403).json({ error: 'No tienes permiso para modificar esta orden' });
        }
        await db.run(`UPDATE purchase_orders SET
        amount = COALESCE(?, amount),
        glosa = COALESCE(?, glosa),
        category = COALESCE(?, category),
        cost_center = COALESCE(?, cost_center),
        payment_method = COALESCE(?, payment_method),
        status = COALESCE(?, status),
        currency = COALESCE(?, currency)
       WHERE id = ?`, [
            amount !== undefined ? parseFloat(amount) : null,
            glosa !== undefined ? glosa : null,
            category !== undefined ? category : null,
            costCenter !== undefined ? costCenter : null,
            paymentMethod !== undefined ? paymentMethod : null,
            status !== undefined ? status : null,
            currency !== undefined ? currency : null,
            id
        ]);
        res.json({ success: true, message: 'Orden de compra modificada correctamente' });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Delete purchase order
app.delete('/api/payments/:id', authenticateUser, async (req, res) => {
    const user = req.user;
    const { id } = req.params;
    try {
        const po = await db.get(`SELECT * FROM purchase_orders WHERE id = ?`, [id]);
        if (!po) {
            return res.status(404).json({ error: 'Orden de compra no encontrada' });
        }
        // Verify company belongs to user
        const company = await db.get(`SELECT code FROM companies WHERE code = ? AND user_id = ?`, [po.company_code, user.id]);
        if (!company && user.role !== 'admin') {
            return res.status(403).json({ error: 'No tienes permiso para eliminar esta orden' });
        }
        await db.run(`DELETE FROM purchase_orders WHERE id = ?`, [id]);
        res.json({ success: true, message: 'Orden de compra eliminada correctamente' });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Approve purchase order without support/evidence file
app.post('/api/payments/:id/approve-without-support', authenticateUser, async (req, res) => {
    const user = req.user;
    const { id } = req.params;
    try {
        const po = await db.get(`SELECT * FROM purchase_orders WHERE id = ?`, [id]);
        if (!po) {
            return res.status(404).json({ error: 'Orden de compra no encontrada' });
        }
        // Verify company belongs to user
        const company = await db.get(`SELECT code FROM companies WHERE code = ? AND user_id = ?`, [po.company_code, user.id]);
        if (!company && user.role !== 'admin') {
            return res.status(403).json({ error: 'No tienes permiso para modificar esta orden' });
        }
        let nextStatus = 'approved_supported';
        if (po.payment_method === 'reimbursement') {
            nextStatus = 'reimbursement_pending';
        }
        await db.run(`UPDATE purchase_orders SET
        status = ?,
        approved_by = ?,
        observation = 'Aprobado sin sustento físico por el usuario'
       WHERE id = ?`, [nextStatus, user.email, id]);
        res.json({ success: true, status: nextStatus });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Delete/revert evidence from a purchase order
app.delete('/api/payments/:id/evidence', authenticateUser, async (req, res) => {
    const user = req.user;
    const { id } = req.params;
    try {
        const po = await db.get(`SELECT * FROM purchase_orders WHERE id = ?`, [id]);
        if (!po) {
            return res.status(404).json({ error: 'Orden de compra no encontrada' });
        }
        // Verify company belongs to user
        const company = await db.get(`SELECT code FROM companies WHERE code = ? AND user_id = ?`, [po.company_code, user.id]);
        if (!company && user.role !== 'admin') {
            return res.status(403).json({ error: 'No tienes permiso para modificar esta orden' });
        }
        // Revert status back to pending support
        const nextStatus = 'pending_support';
        await db.run(`UPDATE purchase_orders SET
        status = ?,
        evidence_type = NULL,
        evidence_doc_num = NULL,
        evidence_file_name = NULL,
        evidence_uploaded_at = NULL,
        evidence_file_data = NULL
       WHERE id = ?`, [nextStatus, id]);
        res.json({ success: true, status: nextStatus, message: 'Evidencia eliminada y orden revertida a pendiente' });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Clean up all purchase orders and payments data for this user's companies
app.post('/api/settings/clear-data', authenticateUser, async (req, res) => {
    const user = req.user;
    const { modules } = req.body;
    if (!modules || !Array.isArray(modules) || modules.length === 0) {
        return res.status(400).json({ error: 'Debes indicar al menos un módulo para limpiar' });
    }
    try {
        const cleared = [];
        if (modules.includes('purchases')) {
            // Delete all purchase orders of companies registered by this user
            await db.run(`DELETE FROM purchase_orders 
         WHERE company_code IN (SELECT code FROM companies WHERE user_id = ?)`, [user.id]);
            // Delete all generated payment batches (planillas)
            await db.run(`DELETE FROM payment_batches 
         WHERE company_code IN (SELECT code FROM companies WHERE user_id = ?)`, [user.id]);
            cleared.push('compras y planillas');
        }
        if (modules.includes('sales')) {
            // Delete all sales orders of companies registered by this user
            await db.run(`DELETE FROM sales_orders 
         WHERE company_code IN (SELECT code FROM companies WHERE user_id = ?)`, [user.id]);
            // Delete all collections (historial de cobranza)
            await db.run(`DELETE FROM collections 
         WHERE company_code IN (SELECT code FROM companies WHERE user_id = ?)`, [user.id]);
            cleared.push('ventas e historial de cobranza');
        }
        if (modules.includes('treasury')) {
            // Delete bank statement reconciliation history (collections table)
            await db.run(`DELETE FROM collections 
         WHERE company_code IN (SELECT code FROM companies WHERE user_id = ?)`, [user.id]);
            // Delete all initial balance modification logs of the user's bank accounts
            await db.run(`DELETE FROM initial_balance_logs 
         WHERE bank_account_id IN (
           SELECT id FROM bank_accounts WHERE company_code IN (
             SELECT code FROM companies WHERE user_id = ?
           )
         )`, [user.id]);
            // Reset purchase orders paid by reconciliation back to ready_to_pay
            await db.run(`UPDATE purchase_orders 
         SET status = 'ready_to_pay', paid_by = NULL, observation = ''
         WHERE status = 'paid' 
           AND observation LIKE '%Pagado mediante conciliación%'
           AND company_code IN (SELECT code FROM companies WHERE user_id = ?)`, [user.id]);
            // Reset sales orders paid by reconciliation back to invoiced
            await db.run(`UPDATE sales_orders 
         SET status = 'invoiced', paid_by = NULL, reconciled_at = NULL
         WHERE status = 'paid'
           AND company_code IN (SELECT code FROM companies WHERE user_id = ?)`, [user.id]);
            cleared.push('tesorería (conciliación y logs de saldos iniciales)');
        }
        res.json({
            success: true,
            message: `Datos eliminados exitosamente para el/los módulo(s): ${cleared.join(', ')}.`
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.post('/api/payments/export', authenticateUser, async (req, res) => {
    const user = req.user;
    const { companyCode, accountId, paymentIds = [], tempPayments = [] } = req.body;
    if (!companyCode || !accountId) {
        return res.status(400).json({ error: 'Parámetros de empresa y cuenta corriente requeridos' });
    }
    if (paymentIds.length === 0 && tempPayments.length === 0) {
        return res.status(400).json({ error: 'Debes seleccionar al menos un pago para exportar' });
    }
    try {
        // 1. Get bank account details
        const acc = await db.get(`SELECT * FROM bank_accounts WHERE id = ?`, [accountId]);
        if (!acc) {
            return res.status(400).json({ error: 'Cuenta corriente no encontrada' });
        }
        // 2. Query normal payments from database
        let list = [];
        if (paymentIds && paymentIds.length > 0) {
            const placeholders = paymentIds.map(() => '?').join(',');
            const sql = `SELECT * FROM purchase_orders WHERE id IN (${placeholders})`;
            list = await db.all(sql, paymentIds);
            // Double check that all payments belong to the active company
            if (list.some((p) => p.company_code !== companyCode)) {
                return res.status(400).json({ error: 'Algunos pagos no pertenecen a la empresa seleccionada' });
            }
        }
        // Append temporary payments mapped to the same structure
        if (tempPayments && tempPayments.length > 0) {
            for (const tp of tempPayments) {
                list.push({
                    id: tp.id || generateUUID(),
                    amount: parseFloat(tp.amount),
                    glosa: tp.glosa || '',
                    provider_doc_num: tp.providerDocNum,
                    provider_name: tp.providerName,
                    bank_code: tp.bankCode || '002', // default BCP code
                    company_code: companyCode
                });
            }
        }
        if (list.length === 0) {
            return res.status(400).json({ error: 'No se encontraron pagos válidos para procesar' });
        }
        // 3. Load all providers to read CCI and Bank
        const providersList = await db.all(`SELECT * FROM providers`);
        const providersMap = new Map();
        for (const p of providersList) {
            providersMap.set(p.doc_num, p);
        }
        // 4. Calculate total amount
        const totalAmount = list.reduce((sum, p) => sum + p.amount, 0);
        // 5. Build Header Line (83 chars)
        const companyCodeField = String(acc.bank_code).padStart(3, '0');
        const ctacteField = String(acc.account_number).padEnd(20, ' ').substring(0, 20);
        const currencyField = String(acc.currency).padEnd(3, ' ').substring(0, 3);
        const totalInt = Math.floor(totalAmount);
        const totalDec = Math.round((totalAmount - totalInt) * 100);
        const totalIntStr = String(totalInt).padStart(13, '0');
        const totalDecStr = String(totalDec).padStart(2, '0').substring(0, 2);
        const estadoField = 'A';
        const spacesField = ''.padEnd(34, ' ');
        const correlativoField = String(acc.correlative).padStart(6, '0');
        const finField = 'S';
        const headerLine = `${companyCodeField}${ctacteField}${currencyField}${totalIntStr}${totalDecStr}${estadoField}${spacesField}${correlativoField}${finField}`;
        // 6. Build Detail Lines (106 chars each)
        const detailLines = [];
        for (const p of list) {
            const prov = providersMap.get(p.provider_doc_num) || {};
            const pCode = String(prov.bank_code || p.bank_code || '002').padStart(3, '0');
            const pTipDoc = String(p.provider_doc_num).length === 11 ? 'R' : 'L';
            const pNumDoc = String(p.provider_doc_num).padEnd(12, ' ').substring(0, 12);
            // 'P' if provider bank is the same as the selected company account bank
            const pBankFlag = prov.bank === acc.bank ? 'P' : 'I';
            const pCci = String(prov.cci || p.provider_doc_num).padStart(20, '0').substring(0, 20);
            const pName = String(prov.name || p.provider_name).toUpperCase().padEnd(40, ' ').substring(0, 40);
            const impInt = Math.floor(p.amount);
            const impDec = Math.round((p.amount - impInt) * 100);
            const impIntStr = String(impInt).padStart(13, '0');
            const impDecStr = String(impDec).padStart(2, '0').substring(0, 2);
            const pGlosa = String(p.glosa || '').padEnd(13, ' ').substring(0, 13);
            const pFin = 'S';
            const line = `${pCode}${pTipDoc}${pNumDoc}${pBankFlag}${pCci}${pName}${impIntStr}${impDecStr}${pGlosa}${pFin}`;
            detailLines.push(line);
        }
        // 7. Combine TXT content (CRLF or LF)
        const txtContent = [headerLine, ...detailLines].join('\r\n') + '\r\n';
        // 8. Prepare filename: e.g. BBVA_PEN_PACARAN_000001.txt
        const formattedDate = new Date().toISOString().split('T')[0].replace(/-/g, '');
        const cleanCompCode = companyCode.replace(/[^a-zA-Z0-9]/g, '');
        const fileName = `PAGO_${acc.bank}_${acc.currency}_${cleanCompCode}_${correlativoField}_${formattedDate}.txt`;
        // Create a Payment Batch record
        const batchId = generateUUID();
        const generatedAt = new Date().toISOString();
        await db.run(`INSERT INTO payment_batches (id, company_code, bank_account_id, filename, total_amount, currency, payment_count, generated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [batchId, companyCode, accountId, fileName, totalAmount, acc.currency, list.length, generatedAt]);
        // 9. Update payments in DB to Paid, linking them to the payment_batch_id
        if (paymentIds && paymentIds.length > 0) {
            const placeholders = paymentIds.map(() => '?').join(',');
            const updateSql = `UPDATE purchase_orders SET status = 'paid', paid_by = ?, payment_batch_id = ? WHERE id IN (${placeholders})`;
            await db.run(updateSql, [user.email, batchId, ...paymentIds]);
        }
        // 10. Increment correlative for bank account
        await db.run(`UPDATE bank_accounts SET correlative = correlative + 1 WHERE id = ?`, [accountId]);
        res.json({
            success: true,
            txtContent,
            fileName,
            totalAmount,
            count: list.length,
            nextCorrelative: acc.correlative + 1
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.get('/api/payments/batches', authenticateUser, async (req, res) => {
    const companyCode = req.query.companyCode;
    if (!companyCode) {
        return res.status(400).json({ error: 'Falta companyCode' });
    }
    try {
        const list = await db.all(`SELECT pb.*, ba.bank || ' - ' || ba.account_number as bank_account_name 
       FROM payment_batches pb
       LEFT JOIN bank_accounts ba ON pb.bank_account_id = ba.id
       WHERE pb.company_code = ? 
       ORDER BY pb.generated_at DESC`, [companyCode]);
        res.json(list.map(pb => ({
            id: pb.id,
            companyCode: pb.company_code,
            bankAccountId: pb.bank_account_id,
            bankAccountName: pb.bank_account_name || 'Cuenta General',
            filename: pb.filename,
            totalAmount: pb.total_amount,
            currency: pb.currency,
            paymentCount: pb.payment_count,
            generatedAt: pb.generated_at
        })));
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.get('/api/payments/batches/:id/download', authenticateUser, async (req, res) => {
    const { id } = req.params;
    try {
        const pb = await db.get(`SELECT * FROM payment_batches WHERE id = ?`, [id]);
        if (!pb) {
            return res.status(404).json({ error: 'Planilla de pago no encontrada' });
        }
        const acc = await db.get(`SELECT * FROM bank_accounts WHERE id = ?`, [pb.bank_account_id]);
        if (!acc) {
            return res.status(404).json({ error: 'Cuenta bancaria asociada no encontrada' });
        }
        const list = await db.all(`SELECT * FROM purchase_orders WHERE payment_batch_id = ?`, [id]);
        if (list.length === 0) {
            return res.status(404).json({ error: 'No se encontraron pagos asociados a esta planilla' });
        }
        // Load all providers to read CCI and Bank
        const providersList = await db.all(`SELECT * FROM providers`);
        const providersMap = new Map();
        for (const p of providersList) {
            providersMap.set(p.doc_num, p);
        }
        // Rebuild TXT
        const totalAmount = pb.total_amount;
        const companyCodeField = String(acc.bank_code).padStart(3, '0');
        const ctacteField = String(acc.account_number).padEnd(20, ' ').substring(0, 20);
        const currencyField = String(acc.currency).padEnd(3, ' ').substring(0, 3);
        const totalInt = Math.floor(totalAmount);
        const totalDec = Math.round((totalAmount - totalInt) * 100);
        const totalIntStr = String(totalInt).padStart(13, '0');
        const totalDecStr = String(totalDec).padStart(2, '0').substring(0, 2);
        const estadoField = 'A';
        const spacesField = ''.padEnd(34, ' ');
        const nameParts = pb.filename.split('_');
        const correlativoField = nameParts.length >= 5 ? nameParts[4] : '000001';
        const finField = 'S';
        const headerLine = `${companyCodeField}${ctacteField}${currencyField}${totalIntStr}${totalDecStr}${estadoField}${spacesField}${correlativoField}${finField}`;
        const detailLines = [];
        for (const p of list) {
            const prov = providersMap.get(p.provider_doc_num) || {};
            const pCode = String(prov.bank_code || p.bank_code || '002').padStart(3, '0');
            const pTipDoc = String(p.provider_doc_num).length === 11 ? 'R' : 'L';
            const pNumDoc = String(p.provider_doc_num).padEnd(12, ' ').substring(0, 12);
            const pBankFlag = prov.bank === acc.bank ? 'P' : 'I';
            const pCci = String(prov.cci || p.provider_doc_num).padStart(20, '0').substring(0, 20);
            const pName = String(prov.name || p.provider_name).toUpperCase().padEnd(40, ' ').substring(0, 40);
            const impInt = Math.floor(p.amount);
            const impDec = Math.round((p.amount - impInt) * 100);
            const impIntStr = String(impInt).padStart(13, '0');
            const impDecStr = String(impDec).padStart(2, '0').substring(0, 2);
            const pGlosa = String(p.glosa || '').padEnd(13, ' ').substring(0, 13);
            const pFin = 'S';
            const line = `${pCode}${pTipDoc}${pNumDoc}${pBankFlag}${pCci}${pName}${impIntStr}${impDecStr}${pGlosa}${pFin}`;
            detailLines.push(line);
        }
        const txtContent = [headerLine, ...detailLines].join('\r\n') + '\r\n';
        res.json({
            success: true,
            filename: pb.filename,
            txtContent
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// ----------------------------------------------------
// INTEGRATION API (TOKEN AUTHENTICATED)
// ----------------------------------------------------
// GET /api/v1/providers - Retrieve registered providers and CCIs
app.get('/api/v1/providers', authenticateApiToken, async (req, res) => {
    try {
        const list = await db.all(`SELECT doc_num, name, cci, bank, labor_status FROM providers ORDER BY name ASC`);
        res.json(list.map((p) => ({
            providerDocNum: p.doc_num,
            providerName: p.name,
            cci: p.cci,
            bank: p.bank,
            laborStatus: p.labor_status
        })));
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// POST /api/v1/orders - Register a purchase order from an external ERP
app.post('/api/v1/orders', authenticateApiToken, async (req, res) => {
    const user = req.user;
    const { providerDocNum, amount, currency, glosa, category, costCenter, paymentMethod } = req.body;
    if (!providerDocNum || !amount || !currency) {
        return res.status(400).json({ error: 'Faltan parámetros obligatorios (providerDocNum, amount, currency)' });
    }
    try {
        // 1. Resolve Provider in DB
        const prov = await db.get(`SELECT * FROM providers WHERE doc_num = ?`, [providerDocNum]);
        if (!prov) {
            return res.status(400).json({ error: `Proveedor con documento ${providerDocNum} no está registrado en el sistema` });
        }
        // 2. Resolve default company for this user
        const comp = await db.get(`SELECT code FROM companies WHERE user_id = ? LIMIT 1`, [user.id]);
        if (!comp) {
            return res.status(400).json({ error: 'El usuario no tiene una empresa registrada para asociar el gasto' });
        }
        const id = generateUUID();
        const nowStr = new Date().toISOString().split('T')[0];
        const method = paymentMethod || (prov.labor_status === 'RH' ? 'transfer' : 'reimbursement');
        // Integration orders start as pending_support (Process 2) since they need support files.
        // If they specify the support can be linked later.
        await db.run(`INSERT INTO purchase_orders (
        id, date, bank_code, provider_name, provider_doc_type, provider_doc_num,
        glosa, category, cost_center, amount, company_code, observation,
        labor_status, status, approved_by, paid_by, payment_method, currency
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
            id,
            nowStr,
            '002', // default bank code
            prov.name,
            prov.doc_type,
            prov.doc_num,
            glosa || 'API-IMPORT',
            category || 'Otros',
            costCenter || 'ADMINISTRACIÓN',
            parseFloat(amount),
            comp.code,
            'Importado vía API externa',
            prov.labor_status,
            'pending_support', // starts as pending support
            user.email, // Pre-approved by the API user
            null,
            method,
            String(currency).toUpperCase().trim()
        ]);
        res.status(201).json({
            success: true,
            orderId: id,
            status: 'pending_support',
            message: 'Orden de compra registrada vía API. Pendiente de sustento físico en el panel.'
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// GET /api/v1/orders/:id - Query payment/reimbursement status of an order
app.get('/api/v1/orders/:id', authenticateApiToken, async (req, res) => {
    const { id } = req.params;
    try {
        const po = await db.get(`SELECT * FROM purchase_orders WHERE id = ?`, [id]);
        if (!po) {
            return res.status(404).json({ error: 'Orden de compra no encontrada' });
        }
        res.json({
            orderId: po.id,
            date: po.date,
            providerName: po.provider_name,
            amount: po.amount,
            status: po.status, // draft / pending_support / approved_supported / paid
            paymentMethod: po.payment_method,
            approvedBy: po.approved_by,
            paidBy: po.paid_by,
            hasEvidence: !!po.evidence_type,
            evidenceType: po.evidence_type,
            evidenceDocNum: po.evidence_doc_num
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// ====================================================
// CLIENTS DIRECTORY ENDPOINTS
// ====================================================
app.get('/api/clients', authenticateUser, async (req, res) => {
    const user = req.user;
    try {
        const list = await db.all(`SELECT * FROM clients WHERE user_id = ? ORDER BY name ASC`, [user.id]);
        res.json(list.map((c) => ({
            id: c.id,
            docType: c.doc_type,
            docNum: c.doc_num,
            name: c.name,
            email: c.email || '',
            phone: c.phone || ''
        })));
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.post('/api/clients', authenticateUser, async (req, res) => {
    const user = req.user;
    const { docType, docNum, name, email, phone } = req.body;
    if (!docNum || !name) {
        return res.status(400).json({ error: 'Faltan campos obligatorios para registrar al cliente' });
    }
    try {
        const id = generateUUID();
        await db.run(`INSERT INTO clients (id, doc_type, doc_num, name, email, phone, user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`, [id, docType || 'RUC', docNum, name, email || '', phone || '', user.id]);
        res.status(201).json({ id, docType, docNum, name, email, phone });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.put('/api/clients/:id', authenticateUser, async (req, res) => {
    const user = req.user;
    const { id } = req.params;
    const { docType, docNum, name, email, phone } = req.body;
    try {
        const client = await db.get(`SELECT id FROM clients WHERE id = ? AND user_id = ?`, [id, user.id]);
        if (!client) {
            return res.status(404).json({ error: 'Cliente no encontrado' });
        }
        await db.run(`UPDATE clients SET
        doc_type = COALESCE(?, doc_type),
        doc_num = COALESCE(?, doc_num),
        name = COALESCE(?, name),
        email = COALESCE(?, email),
        phone = COALESCE(?, phone)
       WHERE id = ?`, [docType, docNum, name, email, phone, id]);
        res.json({ success: true, message: 'Cliente actualizado correctamente' });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.delete('/api/clients/:id', authenticateUser, async (req, res) => {
    const user = req.user;
    const { id } = req.params;
    try {
        const client = await db.get(`SELECT id FROM clients WHERE id = ? AND user_id = ?`, [id, user.id]);
        if (!client) {
            return res.status(404).json({ error: 'Cliente no encontrado' });
        }
        await db.run(`DELETE FROM clients WHERE id = ?`, [id]);
        res.json({ success: true, message: 'Cliente eliminado correctamente' });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.post('/api/clients/bulk', authenticateUser, async (req, res) => {
    const user = req.user;
    const { clients } = req.body;
    if (!clients || !Array.isArray(clients)) {
        return res.status(400).json({ error: 'Formato de carga inválido' });
    }
    try {
        let imported = 0;
        const skipped = [];
        for (let i = 0; i < clients.length; i++) {
            const c = clients[i];
            const rowNum = i + 2;
            if (!c.docNum || !c.name) {
                skipped.push({ row: rowNum, docNum: c.docNum || 'N/A', reason: 'Falta documento o nombre' });
                continue;
            }
            // Check if already exists in this user's directory
            const existing = await db.get(`SELECT id FROM clients WHERE doc_num = ? AND user_id = ?`, [c.docNum, user.id]);
            if (existing) {
                skipped.push({ row: rowNum, docNum: c.docNum, reason: 'El cliente ya se encuentra registrado' });
                continue;
            }
            await db.run(`INSERT INTO clients (id, doc_type, doc_num, name, email, phone, user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`, [generateUUID(), c.docType || 'RUC', c.docNum, c.name, c.email || '', c.phone || '', user.id]);
            imported++;
        }
        res.json({ success: true, imported, total: clients.length, skipped });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// ====================================================
// SALES ORDERS & RECONCILIATION ENDPOINTS
// ====================================================
app.get('/api/sales', authenticateUser, async (req, res) => {
    const companyCode = req.query.companyCode;
    try {
        let query = `SELECT * FROM sales_orders`;
        const params = [];
        if (companyCode) {
            query += ` WHERE company_code = ?`;
            params.push(companyCode);
        }
        query += ` ORDER BY date DESC`;
        const list = await db.all(query, params);
        res.json(list.map(s => ({
            id: s.id,
            date: s.date,
            customerName: s.customer_name,
            customerDocType: s.customer_doc_type,
            customerDocNum: s.customer_doc_num,
            glosa: s.glosa,
            category: s.category || '',
            costCenter: s.cost_center || '',
            amount: s.amount,
            status: s.status,
            companyCode: s.company_code,
            linkedPoId: s.linked_po_id,
            invoice: s.invoice_type ? {
                type: s.invoice_type,
                docNum: s.invoice_doc_num,
                fileName: s.invoice_file_name,
                uploadedAt: s.invoice_uploaded_at,
                fileData: s.invoice_file_data
            } : null,
            paidBy: s.paid_by,
            reconciledAt: s.reconciled_at,
            currency: s.currency || 'PEN',
            exchangeRate: s.exchange_rate,
            salesOrderCorrelative: s.sales_order_correlative,
            itemsJson: s.items_json ? JSON.parse(s.items_json) : []
        })));
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.post('/api/sales', authenticateUser, async (req, res) => {
    const { date, customerName, customerDocType, customerDocNum, glosa, category, costCenter, amount, companyCode, itemsJson, currency, exchangeRate } = req.body;
    if (!customerDocNum || !amount || !companyCode) {
        return res.status(400).json({ error: 'Faltan parámetros obligatorios de la venta (documento, monto o empresa)' });
    }
    try {
        const id = generateUUID();
        const itemsJsonStr = itemsJson ? JSON.stringify(itemsJson) : '[]';
        const finalCurrency = currency || 'PEN';
        await db.run(`INSERT INTO sales_orders (
        id, date, customer_name, customer_doc_type, customer_doc_num,
        glosa, category, cost_center, amount, status, company_code, currency, items_json, exchange_rate
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?)`, [
            id,
            date || new Date().toISOString().split('T')[0],
            customerName,
            customerDocType || 'RUC',
            customerDocNum,
            glosa || '',
            category || '',
            costCenter || '',
            amount,
            companyCode,
            finalCurrency,
            itemsJsonStr,
            exchangeRate ? parseFloat(exchangeRate) : null
        ]);
        res.status(201).json({ id, status: 'draft' });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.put('/api/sales/:id', authenticateUser, async (req, res) => {
    const { id } = req.params;
    const { customerName, customerDocType, customerDocNum, amount, glosa, category, costCenter, status, currency, itemsJson, invoiceType, invoiceDocNum, exchangeRate } = req.body;
    try {
        const order = await db.get(`SELECT * FROM sales_orders WHERE id = ?`, [id]);
        if (!order) {
            return res.status(404).json({ error: 'Orden de venta no encontrada' });
        }
        const itemsJsonStr = itemsJson ? JSON.stringify(itemsJson) : undefined;
        let finalSalesOrderCorrelative = order.sales_order_correlative;
        if (status && status !== order.status) {
            if (status === 'published') {
                if (!finalSalesOrderCorrelative) {
                    const config = await db.get(`SELECT * FROM company_correlatives WHERE company_code = ? AND document_type_code = 'OV'`, [order.company_code]);
                    if (config) {
                        finalSalesOrderCorrelative = `${config.series}-${String(config.correlative).padStart(8, '0')}`;
                        await db.run(`UPDATE company_correlatives SET correlative = correlative + 1 WHERE id = ?`, [config.id]);
                    }
                    else {
                        finalSalesOrderCorrelative = `OV-00000001`;
                    }
                }
            }
            else if (status === 'draft') {
                finalSalesOrderCorrelative = null;
            }
        }
        await db.run(`UPDATE sales_orders SET
        customer_name = ?,
        customer_doc_type = ?,
        customer_doc_num = ?,
        amount = ?,
        glosa = ?,
        category = ?,
        cost_center = ?,
        status = ?,
        currency = ?,
        items_json = ?,
        invoice_type = ?,
        invoice_doc_num = ?,
        exchange_rate = ?,
        sales_order_correlative = ?
       WHERE id = ?`, [
            customerName !== undefined ? customerName : order.customer_name,
            customerDocType !== undefined ? customerDocType : order.customer_doc_type,
            customerDocNum !== undefined ? customerDocNum : order.customer_doc_num,
            amount !== undefined ? amount : order.amount,
            glosa !== undefined ? glosa : order.glosa,
            category !== undefined ? category : order.category,
            costCenter !== undefined ? costCenter : order.cost_center,
            status !== undefined ? status : order.status,
            currency !== undefined ? currency : order.currency,
            itemsJsonStr !== undefined ? itemsJsonStr : order.items_json,
            invoiceType !== undefined ? invoiceType : order.invoice_type,
            invoiceDocNum !== undefined ? invoiceDocNum : order.invoice_doc_num,
            exchangeRate !== undefined ? (exchangeRate ? parseFloat(exchangeRate) : null) : order.exchange_rate,
            finalSalesOrderCorrelative,
            id
        ]);
        res.json({ success: true, message: 'Comprobante/Orden de venta modificada correctamente' });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.delete('/api/sales/:id', authenticateUser, async (req, res) => {
    const { id } = req.params;
    try {
        const order = await db.get(`SELECT id FROM sales_orders WHERE id = ?`, [id]);
        if (!order) {
            return res.status(404).json({ error: 'Orden de venta no encontrada' });
        }
        await db.run(`DELETE FROM sales_orders WHERE id = ?`, [id]);
        res.json({ success: true, message: 'Orden de venta eliminada correctamente' });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Upload CPE invoice for a sales order
app.post('/api/sales/:id/invoice', authenticateUser, async (req, res) => {
    const { id } = req.params;
    const { type, docNum, fileName, fileData } = req.body;
    if (!type) {
        return res.status(400).json({ error: 'Falta tipo de comprobante de venta' });
    }
    try {
        const order = await db.get(`SELECT * FROM sales_orders WHERE id = ?`, [id]);
        if (!order) {
            return res.status(404).json({ error: 'Orden de venta no encontrada' });
        }
        let finalDocNum = docNum;
        let docTypeCode = '01';
        const typeLower = type.toLowerCase();
        if (typeLower.includes('boleta'))
            docTypeCode = '03';
        else if (typeLower.includes('honorarios'))
            docTypeCode = '02';
        else if (typeLower.includes('nota de cr'))
            docTypeCode = '07';
        else if (typeLower.includes('nota de d'))
            docTypeCode = '08';
        else if (typeLower.includes('otros') || typeLower.includes('recibo interno'))
            docTypeCode = '00';
        const config = await db.get(`SELECT * FROM company_correlatives WHERE company_code = ? AND document_type_code = ?`, [order.company_code, docTypeCode]);
        if (config) {
            finalDocNum = `${config.series}-${String(config.correlative).padStart(6, '0')}`;
            await db.run(`UPDATE company_correlatives SET correlative = correlative + 1 WHERE id = ?`, [config.id]);
        }
        else if (!finalDocNum) {
            finalDocNum = `E001-${String(Math.floor(Math.random() * 10000)).padStart(6, '0')}`;
        }
        const nowStr = new Date().toISOString().split('T')[0];
        await db.run(`UPDATE sales_orders SET
        status = 'invoiced',
        invoice_type = ?,
        invoice_doc_num = ?,
        invoice_file_name = ?,
        invoice_uploaded_at = ?,
        invoice_file_data = ?
       WHERE id = ?`, [type, finalDocNum, fileName || 'comprobante.pdf', nowStr, fileData || null, id]);
        res.json({ success: true, status: 'invoiced', invoiceDocNum: finalDocNum });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// ====================================================
// INTER-COMPANY EXCHANGE
// ====================================================
// Queries Purchase Orders issued by other buyers where active company's RUC is the provider
app.get('/api/sales/received-pos', authenticateUser, async (req, res) => {
    const companyCode = req.query.companyCode;
    if (!companyCode) {
        return res.status(400).json({ error: 'Parámetro companyCode de la empresa vendedora requerido' });
    }
    try {
        // 1. Get this seller company's RUC
        const sellerCompany = await db.get(`SELECT ruc FROM companies WHERE code = ?`, [companyCode]);
        if (!sellerCompany) {
            return res.status(404).json({ error: 'Empresa vendedora no encontrada' });
        }
        // 2. Query POs sent by OTHER companies where provider_doc_num = seller RUC
        // Ensure we exclude POs that have already been redeemed (linked_po_id in sales_orders)
        const sql = `
      SELECT po.*, c.razon_social as buyer_company_name 
      FROM purchase_orders po
      JOIN companies c ON po.company_code = c.code
      WHERE po.provider_doc_num = ?
        AND po.status = 'approved_supported' -- Must be approved
        AND po.id NOT IN (SELECT linked_po_id FROM sales_orders WHERE linked_po_id IS NOT NULL)
      ORDER BY po.date DESC
    `;
        const list = await db.all(sql, [sellerCompany.ruc]);
        res.json(list.map(po => ({
            id: po.id,
            date: po.date,
            buyerName: po.buyer_company_name,
            buyerRuc: po.company_code, // buyer code
            glosa: po.glosa,
            category: po.category,
            costCenter: po.cost_center,
            amount: po.amount,
            status: po.status
        })));
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Redeems PO, creating Sales Order
app.post('/api/sales/redeem-po', authenticateUser, async (req, res) => {
    const { poId, companyCode } = req.body;
    if (!poId || !companyCode) {
        return res.status(400).json({ error: 'Faltan parámetros (poId o companyCode) para el canje' });
    }
    try {
        // 1. Find the purchase order
        const po = await db.get(`SELECT po.*, c.razon_social as buyer_name, c.ruc as buyer_ruc 
       FROM purchase_orders po
       JOIN companies c ON po.company_code = c.code
       WHERE po.id = ?`, [poId]);
        if (!po) {
            return res.status(404).json({ error: 'Orden de compra no encontrada' });
        }
        // 2. Check if already redeemed
        const existing = await db.get(`SELECT id FROM sales_orders WHERE linked_po_id = ?`, [poId]);
        if (existing) {
            return res.status(400).json({ error: 'Esta orden de compra ya fue canjeada' });
        }
        // 3. Create the Sales Order
        const salesOrderId = generateUUID();
        await db.run(`INSERT INTO sales_orders (
        id, date, customer_name, customer_doc_type, customer_doc_num,
        glosa, category, cost_center, amount, status, company_code, linked_po_id
      ) VALUES (?, ?, ?, 'RUC', ?, ?, ?, ?, ?, 'draft', ?, ?)`, [
            salesOrderId,
            new Date().toISOString().split('T')[0],
            po.buyer_name,
            po.buyer_ruc,
            `Canje OC: ${po.glosa}`,
            po.category,
            po.cost_center,
            po.amount,
            companyCode,
            poId
        ]);
        res.status(201).json({ success: true, salesOrderId });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// ====================================================
// BANK RECONCILIATION MATCHING
// ====================================================
app.post('/api/sales/reconcile-statement', authenticateUser, async (req, res) => {
    const { companyCode, statementRows } = req.body;
    if (!companyCode || !statementRows || !Array.isArray(statementRows)) {
        return res.status(400).json({ error: 'Parámetros del extracto incompletos' });
    }
    try {
        // 1. Load outstanding sales orders (status 'invoiced')
        const unpaidOrders = await db.all(`SELECT * FROM sales_orders WHERE company_code = ? AND status = 'invoiced'`, [companyCode]);
        const matches = [];
        // 2. Match each statement row
        // Statement row expected columns: 
        // 0: Date, 1: Description/Glosa/Depositant, 2: Ref/OpNum, 3: Deposit amount (Real)
        for (let i = 0; i < statementRows.length; i++) {
            const row = statementRows[i];
            if (!row || row.length < 4)
                continue;
            const date = String(row[0]);
            const desc = String(row[1] || '').trim();
            const opNum = String(row[2] || '').trim();
            const amount = parseFloat(row[3]);
            if (isNaN(amount) || amount <= 0)
                continue;
            let bestMatch = null;
            let highestScore = 0;
            let matchReason = '';
            for (const order of unpaidOrders) {
                let score = 0;
                let reasons = [];
                // Condition A: Exact amount match
                if (Math.abs(order.amount - amount) < 0.01) {
                    score += 50;
                    reasons.push('Monto exacto');
                    // Subcondition A1: Customer document num in bank transaction glosa
                    if (desc.includes(order.customer_doc_num)) {
                        score += 45;
                        reasons.push('RUC/DNI cliente en descripción');
                    }
                    // Subcondition A2: Customer name similar
                    const cleanDesc = desc.toUpperCase();
                    const cleanCust = order.customer_name.toUpperCase();
                    if (cleanDesc.includes(cleanCust) || cleanCust.includes(cleanDesc)) {
                        score += 40;
                        reasons.push('Nombre cliente similar');
                    }
                    // Subcondition A3: Operation number matches glosa
                    if (opNum && (order.glosa.includes(opNum) || opNum.includes(order.glosa))) {
                        score += 45;
                        reasons.push('Código operación coincide');
                    }
                }
                else {
                    // Condition B: Partial amount? We skip for strict matching, or give very low score
                    continue;
                }
                if (score > highestScore) {
                    highestScore = score;
                    bestMatch = order;
                    matchReason = reasons.join(' + ');
                }
            }
            matches.push({
                rowId: i,
                date,
                description: desc,
                opNum,
                amount,
                matchedOrder: bestMatch ? {
                    id: bestMatch.id,
                    date: bestMatch.date,
                    customerName: bestMatch.customer_name,
                    amount: bestMatch.amount,
                    glosa: bestMatch.glosa,
                    score: Math.min(highestScore, 99), // cap at 99%
                    reason: matchReason
                } : null
            });
        }
        res.json({ success: true, matches });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.post('/api/sales/:id/reconcile-confirm', authenticateUser, async (req, res) => {
    const user = req.user;
    const { id } = req.params;
    const { opNum } = req.body;
    try {
        const order = await db.get(`SELECT * FROM sales_orders WHERE id = ?`, [id]);
        if (!order) {
            return res.status(404).json({ error: 'Orden de venta no encontrada' });
        }
        const nowStr = new Date().toISOString();
        await db.run(`UPDATE sales_orders SET
        status = 'paid',
        paid_by = ?,
        reconciled_at = ?,
        glosa = CASE WHEN ? IS NOT NULL THEN glosa || ' (Op: ' || ? || ')' ELSE glosa END
       WHERE id = ?`, [user.email, nowStr, opNum || null, opNum || null, id]);
        // Save collection history
        const collectionId = generateUUID();
        await db.run(`INSERT INTO collections (id, company_code, sales_order_id, bank_account_id, received_date, amount, currency, operation_number, reconciled_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
            collectionId,
            order.company_code,
            id,
            null,
            nowStr.split('T')[0],
            order.amount,
            order.currency || 'PEN',
            opNum || 'N/A',
            nowStr
        ]);
        res.json({ success: true, message: 'Pago conciliado correctamente en tesorería' });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.get('/api/sales/collections', authenticateUser, async (req, res) => {
    const companyCode = req.query.companyCode;
    if (!companyCode) {
        return res.status(400).json({ error: 'Falta companyCode' });
    }
    try {
        const list = await db.all(`SELECT c.*, so.customer_name 
       FROM collections c
       LEFT JOIN sales_orders so ON c.sales_order_id = so.id
       WHERE c.company_code = ?
       ORDER BY c.reconciled_at DESC`, [companyCode]);
        res.json(list.map(c => ({
            id: c.id,
            companyCode: c.company_code,
            salesOrderId: c.sales_order_id,
            customerName: c.customer_name || 'Desconocido',
            bankAccountId: c.bank_account_id,
            receivedDate: c.received_date,
            amount: c.amount,
            currency: c.currency,
            operationNumber: c.operation_number,
            reconciledAt: c.reconciled_at
        })));
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Publish a draft invoice (CPE) and update correlatives
app.post('/api/sales/:id/publish', authenticateUser, async (req, res) => {
    const { id } = req.params;
    const { type, docNum, fileName, fileData } = req.body;
    if (!type) {
        return res.status(400).json({ error: 'Falta tipo de comprobante de venta (Factura/Boleta)' });
    }
    try {
        const order = await db.get(`SELECT * FROM sales_orders WHERE id = ?`, [id]);
        if (!order) {
            return res.status(404).json({ error: 'Comprobante no encontrado' });
        }
        let finalDocNum = docNum;
        let docTypeCode = '01';
        const typeLower = type.toLowerCase();
        if (typeLower.includes('boleta'))
            docTypeCode = '03';
        else if (typeLower.includes('honorarios'))
            docTypeCode = '02';
        else if (typeLower.includes('nota de cr'))
            docTypeCode = '07';
        else if (typeLower.includes('nota de d'))
            docTypeCode = '08';
        else if (typeLower.includes('otros') || typeLower.includes('recibo interno'))
            docTypeCode = '00';
        const config = await db.get(`SELECT * FROM company_correlatives WHERE company_code = ? AND document_type_code = ?`, [order.company_code, docTypeCode]);
        if (config) {
            finalDocNum = `${config.series}-${String(config.correlative).padStart(6, '0')}`;
            await db.run(`UPDATE company_correlatives SET correlative = correlative + 1 WHERE id = ?`, [config.id]);
        }
        else if (!finalDocNum) {
            finalDocNum = `E001-${String(Math.floor(Math.random() * 10000)).padStart(6, '0')}`;
        }
        const nowStr = new Date().toISOString().split('T')[0];
        await db.run(`UPDATE sales_orders SET
        status = 'invoiced',
        invoice_type = ?,
        invoice_doc_num = ?,
        invoice_file_name = ?,
        invoice_uploaded_at = ?,
        invoice_file_data = ?
       WHERE id = ?`, [type, finalDocNum, fileName || 'comprobante.pdf', nowStr, fileData || null, id]);
        res.json({ success: true, status: 'invoiced', invoiceDocNum: finalDocNum });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Manual collection of invoice with optional voucher details
app.post('/api/sales/:id/collect', authenticateUser, async (req, res) => {
    const user = req.user;
    const { id } = req.params;
    const { opNum, receivedDate, bankAccountId, amount, currency, fileName, fileData } = req.body;
    try {
        const order = await db.get(`SELECT * FROM sales_orders WHERE id = ?`, [id]);
        if (!order) {
            return res.status(404).json({ error: 'Comprobante no encontrado' });
        }
        const nowStr = new Date().toISOString();
        const finalOpNum = opNum || 'DIRECTO';
        const finalDate = receivedDate || nowStr.split('T')[0];
        await db.run(`UPDATE sales_orders SET
        status = 'paid',
        paid_by = ?,
        reconciled_at = ?
       WHERE id = ?`, [user.email, nowStr, id]);
        const collectionId = generateUUID();
        await db.run(`INSERT INTO collections (
        id, company_code, sales_order_id, bank_account_id, received_date, 
        amount, currency, operation_number, reconciled_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
            collectionId,
            order.company_code,
            id,
            bankAccountId || null,
            finalDate,
            amount || order.amount,
            currency || order.currency,
            finalOpNum,
            nowStr
        ]);
        res.json({ success: true, status: 'paid' });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Unified treasury history endpoint (both abonos/collections and cargos/paid purchases)
app.get('/api/treasury/history', authenticateUser, async (req, res) => {
    const companyCode = req.query.companyCode;
    if (!companyCode) {
        return res.status(400).json({ error: 'Falta companyCode' });
    }
    try {
        // 1. Get abonos (collections)
        const collectionsList = await db.all(`SELECT c.*, so.customer_name 
       FROM collections c
       LEFT JOIN sales_orders so ON c.sales_order_id = so.id
       WHERE c.company_code = ?`, [companyCode]);
        // 2. Get cargos (paid purchase orders)
        const paidPurchases = await db.all(`SELECT * FROM purchase_orders 
       WHERE company_code = ? AND status = 'paid'`, [companyCode]);
        const history = [];
        // Map collections (abonos)
        for (const c of collectionsList) {
            history.push({
                id: c.id,
                type: 'abono',
                date: c.received_date,
                description: `Cobro: ${c.customer_name || 'Desconocido'}`,
                amount: c.amount,
                currency: c.currency || 'PEN',
                opNumber: c.operation_number || 'N/A',
                reconciledAt: c.reconciled_at || c.received_date
            });
        }
        // Map paid purchases (cargos)
        for (const p of paidPurchases) {
            let opNum = 'N/A';
            if (p.observation) {
                const match = p.observation.match(/Op:\s*([^\s,]+)/i);
                if (match) {
                    opNum = match[1];
                }
            }
            history.push({
                id: p.id,
                type: 'cargo',
                date: p.date,
                description: `Pago Proveedor: ${p.provider_name}`,
                amount: p.amount,
                currency: p.currency || 'PEN',
                opNumber: opNum,
                reconciledAt: p.evidence_uploaded_at || p.date
            });
        }
        // Sort by reconciledAt / date descending
        history.sort((a, b) => new Date(b.reconciledAt).getTime() - new Date(a.reconciledAt).getTime());
        res.json(history);
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Consolidated Bank Statement Reconciliation (Matching abonos & cargos)
app.post('/api/treasury/reconcile-statement', authenticateUser, async (req, res) => {
    const { companyCode, statementRows } = req.body;
    if (!companyCode || !statementRows || !Array.isArray(statementRows)) {
        return res.status(400).json({ error: 'Parámetros del extracto bancario incompletos' });
    }
    try {
        // 1. Fetch exchange rates for conversions
        const todayStr = new Date().toISOString().split('T')[0];
        const user = req.user;
        let exchange = await db.get(`SELECT * FROM exchange_rates WHERE date = ? AND user_id = ?`, [todayStr, user.id]);
        if (!exchange) {
            const live = await getLiveExchangeRate();
            exchange = { buy_rate: live.buy, sell_rate: live.sell };
        }
        const TC_COMPRA = exchange.buy_rate;
        const TC_VENTA = exchange.sell_rate;
        // 2. Fetch outstanding sales invoices (status 'invoiced')
        const unpaidSales = await db.all(`SELECT * FROM sales_orders WHERE company_code = ? AND status = 'invoiced'`, [companyCode]);
        // 3. Fetch outstanding purchase invoices (status 'approved_supported' or 'reimbursement_pending')
        const unpaidPurchases = await db.all(`SELECT * FROM purchase_orders WHERE company_code = ? AND (status = 'approved_supported' OR status = 'reimbursement_pending')`, [companyCode]);
        const matches = [];
        for (let i = 0; i < statementRows.length; i++) {
            const row = statementRows[i];
            if (!row || row.length < 4)
                continue;
            const date = String(row[0]);
            const desc = String(row[1] || '').trim();
            const opNum = String(row[2] || '').trim();
            const amount = parseFloat(row[3]);
            if (isNaN(amount) || amount === 0)
                continue;
            let bestMatch = null;
            let matchType = null;
            let highestScore = 0;
            let matchReason = '';
            if (amount > 0) {
                // Abono (Inflow) -> Reconciles against unpaidSales
                for (const sale of unpaidSales) {
                    let score = 0;
                    let reasons = [];
                    if (Math.abs(sale.amount - amount) < 0.01) {
                        score += 50;
                        reasons.push('Monto exacto');
                        if (desc.includes(sale.customer_doc_num)) {
                            score += 45;
                            reasons.push('RUC/DNI cliente');
                        }
                        const cleanDesc = desc.toUpperCase();
                        const cleanCust = sale.customer_name.toUpperCase();
                        if (cleanDesc.includes(cleanCust) || cleanCust.includes(cleanDesc)) {
                            score += 40;
                            reasons.push('Nombre cliente');
                        }
                        if (opNum && (sale.glosa.includes(opNum) || opNum.includes(sale.glosa))) {
                            score += 45;
                            reasons.push('Código op.');
                        }
                    }
                    else {
                        continue;
                    }
                    if (score > highestScore) {
                        highestScore = score;
                        bestMatch = sale;
                        matchType = 'sale';
                        matchReason = reasons.join(' + ');
                    }
                }
            }
            else {
                // Cargo (Outflow) -> Reconciles against unpaidPurchases
                const absAmount = Math.abs(amount);
                for (const purchase of unpaidPurchases) {
                    let score = 0;
                    let reasons = [];
                    if (Math.abs(purchase.amount - absAmount) < 0.01) {
                        score += 50;
                        reasons.push('Monto exacto');
                        if (desc.includes(purchase.provider_doc_num)) {
                            score += 45;
                            reasons.push('RUC/DNI proveedor');
                        }
                        const cleanDesc = desc.toUpperCase();
                        const cleanProv = purchase.provider_name.toUpperCase();
                        if (cleanDesc.includes(cleanProv) || cleanProv.includes(cleanDesc)) {
                            score += 40;
                            reasons.push('Nombre proveedor');
                        }
                        if (opNum && (purchase.glosa.includes(opNum) || opNum.includes(purchase.glosa))) {
                            score += 45;
                            reasons.push('Código op.');
                        }
                    }
                    else {
                        continue;
                    }
                    if (score > highestScore) {
                        highestScore = score;
                        bestMatch = purchase;
                        matchType = 'purchase';
                        matchReason = reasons.join(' + ');
                    }
                }
            }
            matches.push({
                rowId: i,
                date,
                description: desc,
                opNum,
                amount,
                matched: bestMatch ? {
                    id: bestMatch.id,
                    type: matchType,
                    docNum: matchType === 'sale' ? bestMatch.invoice_doc_num : bestMatch.id,
                    name: matchType === 'sale' ? bestMatch.customer_name : bestMatch.provider_name,
                    amount: bestMatch.amount,
                    score: Math.min(highestScore, 99),
                    reason: matchReason
                } : null
            });
        }
        res.json({ success: true, matches });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Confirm multiple bank statement matches (Both sales paid and purchases paid)
app.post('/api/treasury/reconcile-confirm', authenticateUser, async (req, res) => {
    const user = req.user;
    const { matches } = req.body; // Array of { id, type, opNum }
    if (!matches || !Array.isArray(matches)) {
        return res.status(400).json({ error: 'Faltan parámetros de la conciliación' });
    }
    try {
        const nowStr = new Date().toISOString();
        const todayStr = nowStr.split('T')[0];
        for (const m of matches) {
            if (m.type === 'sale') {
                const sale = await db.get(`SELECT * FROM sales_orders WHERE id = ?`, [m.id]);
                if (!sale)
                    continue;
                await db.run(`UPDATE sales_orders SET status = 'paid', paid_by = ?, reconciled_at = ? WHERE id = ?`, [user.email, nowStr, m.id]);
                await db.run(`INSERT INTO collections (id, company_code, sales_order_id, bank_account_id, received_date, amount, currency, operation_number, reconciled_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [generateUUID(), sale.company_code, m.id, null, todayStr, sale.amount, sale.currency || 'PEN', m.opNum || 'CONC-EST', nowStr]);
            }
            else if (m.type === 'purchase') {
                const purchase = await db.get(`SELECT * FROM purchase_orders WHERE id = ?`, [m.id]);
                if (!purchase)
                    continue;
                await db.run(`UPDATE purchase_orders SET status = 'paid', paid_by = ?, observation = ? WHERE id = ?`, [user.email, user.email, `Pagado mediante conciliación de extracto. Op: ${m.opNum || 'CONC-EST'}`, m.id]);
            }
        }
        res.json({ success: true, message: 'Conciliación procesada y guardada con éxito' });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
async function getLiveExchangeRate() {
    try {
        const response = await fetch('https://open.er-api.com/v6/latest/USD');
        if (!response.ok)
            throw new Error('API response error');
        const data = await response.json();
        const penRate = data.rates?.PEN;
        if (typeof penRate === 'number') {
            return {
                buy: Math.round(penRate * 0.995 * 1000) / 1000,
                sell: Math.round(penRate * 1.005 * 1000) / 1000
            };
        }
    }
    catch (e) {
        console.error('Failed to fetch live exchange rate, using fallback', e);
    }
    return { buy: 3.745, sell: 3.778 };
}
// Exchange Rates API
app.get('/api/exchange-rates/today', authenticateUser, async (req, res) => {
    const user = req.user;
    const today = new Date().toISOString().split('T')[0];
    try {
        let rate = await db.get(`SELECT * FROM exchange_rates WHERE date = ? AND user_id = ?`, [today, user.id]);
        if (!rate) {
            const live = await getLiveExchangeRate();
            await db.run(`INSERT OR REPLACE INTO exchange_rates (date, user_id, buy_rate, sell_rate, is_manual) VALUES (?, ?, ?, ?, 0)`, [today, user.id, live.buy, live.sell]);
            rate = { date: today, user_id: user.id, buy_rate: live.buy, sell_rate: live.sell, is_manual: 0 };
        }
        res.json({
            date: rate.date,
            buyRate: rate.buy_rate,
            sellRate: rate.sell_rate,
            isManual: !!rate.is_manual
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.post('/api/exchange-rates', authenticateUser, async (req, res) => {
    const user = req.user;
    const today = new Date().toISOString().split('T')[0];
    const { buyRate, sellRate } = req.body;
    if (isNaN(parseFloat(buyRate)) || isNaN(parseFloat(sellRate))) {
        return res.status(400).json({ error: 'Tarifas de cambio inválidas' });
    }
    try {
        await db.run(`INSERT OR REPLACE INTO exchange_rates (date, user_id, buy_rate, sell_rate, is_manual) VALUES (?, ?, ?, ?, 1)`, [today, user.id, parseFloat(buyRate), parseFloat(sellRate)]);
        res.json({ success: true, message: 'Tipo de cambio actualizado manualmente' });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// SUNAT Document Types Catalog API
app.get('/api/document-types', async (req, res) => {
    try {
        const list = await db.all(`SELECT * FROM document_types ORDER BY code ASC`);
        res.json(list.map(dt => ({ code: dt.code, description: dt.description })));
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.post('/api/document-types', authenticateUser, async (req, res) => {
    const user = req.user;
    if (user.role !== 'admin') {
        return res.status(403).json({ error: 'Unauthorized. Admin role required' });
    }
    const { code, description } = req.body;
    if (!code || !description) {
        return res.status(400).json({ error: 'Faltan campos código o descripción' });
    }
    try {
        const existing = await db.get(`SELECT code FROM document_types WHERE code = ?`, [code.trim()]);
        if (existing) {
            return res.status(400).json({ error: 'El tipo de comprobante ya existe con ese código' });
        }
        await db.run(`INSERT INTO document_types (code, description) VALUES (?, ?)`, [code.trim(), description.trim()]);
        res.status(201).json({ code: code.trim(), description: description.trim() });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.delete('/api/document-types/:code', authenticateUser, async (req, res) => {
    const user = req.user;
    if (user.role !== 'admin') {
        return res.status(403).json({ error: 'Unauthorized. Admin role required' });
    }
    const { code } = req.params;
    try {
        const existing = await db.get(`SELECT code FROM document_types WHERE code = ?`, [code]);
        if (!existing) {
            return res.status(404).json({ error: 'Tipo de comprobante no encontrado' });
        }
        await db.run(`DELETE FROM document_types WHERE code = ?`, [code]);
        res.json({ success: true, message: `Tipo de comprobante '${code}' eliminado` });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Company Voucher Correlatives API
app.get('/api/correlatives', authenticateUser, async (req, res) => {
    const companyCode = req.query.companyCode;
    if (!companyCode) {
        return res.status(400).json({ error: 'Falta companyCode' });
    }
    try {
        const list = await db.all(`SELECT * FROM company_correlatives WHERE company_code = ?`, [companyCode]);
        res.json(list.map(c => ({
            companyCode: c.company_code,
            documentTypeCode: c.document_type_code,
            series: c.series,
            correlative: c.correlative
        })));
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.post('/api/correlatives', authenticateUser, async (req, res) => {
    const { companyCode, documentTypeCode, series, correlative } = req.body;
    if (!companyCode || !documentTypeCode || !series || isNaN(parseInt(correlative))) {
        return res.status(400).json({ error: 'Faltan parámetros requeridos de correlativo' });
    }
    try {
        const id = `${companyCode}-${documentTypeCode}`;
        await db.run(`INSERT OR REPLACE INTO company_correlatives (id, company_code, document_type_code, series, correlative)
       VALUES (?, ?, ?, ?, ?)`, [id, companyCode, documentTypeCode, series.toUpperCase().trim(), parseInt(correlative)]);
        res.json({ success: true, message: 'Correlativo configurado correctamente' });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Loans / Financing API
app.get('/api/loans', authenticateUser, async (req, res) => {
    const companyCode = req.query.companyCode;
    if (!companyCode)
        return res.status(400).json({ error: 'Falta companyCode' });
    try {
        const list = await db.all(`SELECT * FROM loans WHERE company_code = ?`, [companyCode]);
        res.json(list.map(l => ({
            id: l.id,
            bankName: l.bank_name,
            amount: l.amount,
            interestRate: l.interest_rate,
            termMonths: l.term_months,
            disbursementDate: l.disbursement_date,
            dueDate: l.due_date,
            monthlyPayment: l.monthly_payment,
            status: l.status,
            companyCode: l.company_code
        })));
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.post('/api/loans', authenticateUser, async (req, res) => {
    const { bankName, amount, interestRate, termMonths, disbursementDate, dueDate, monthlyPayment, companyCode } = req.body;
    if (!bankName || !amount || !interestRate || !termMonths || !disbursementDate || !dueDate || !monthlyPayment || !companyCode) {
        return res.status(400).json({ error: 'Faltan campos requeridos del préstamo' });
    }
    try {
        const id = generateUUID();
        await db.run(`INSERT INTO loans (
        id, bank_name, amount, interest_rate, term_months, disbursement_date, due_date, monthly_payment, status, company_code
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`, [id, bankName, parseFloat(amount), parseFloat(interestRate), parseInt(termMonths), disbursementDate, dueDate, parseFloat(monthlyPayment), companyCode]);
        res.status(201).json({ id, status: 'active' });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
app.delete('/api/loans/:id', authenticateUser, async (req, res) => {
    const { id } = req.params;
    try {
        await db.run(`DELETE FROM loans WHERE id = ?`, [id]);
        res.json({ success: true, message: 'Préstamo eliminado' });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Dynamic Cash Flow Projection API
app.get('/api/treasury/cash-flow', authenticateUser, async (req, res) => {
    const companyCode = req.query.companyCode;
    if (!companyCode)
        return res.status(400).json({ error: 'Falta companyCode' });
    try {
        const todayStr = new Date().toISOString().split('T')[0];
        const user = req.user;
        let exchange = await db.get(`SELECT * FROM exchange_rates WHERE date = ? AND user_id = ?`, [todayStr, user.id]);
        if (!exchange) {
            const live = await getLiveExchangeRate();
            await db.run(`INSERT OR REPLACE INTO exchange_rates (date, user_id, buy_rate, sell_rate, is_manual) VALUES (?, ?, ?, ?, 0)`, [todayStr, user.id, live.buy, live.sell]);
            exchange = { buy_rate: live.buy, sell_rate: live.sell };
        }
        const TC_COMPRA = exchange.buy_rate;
        const TC_VENTA = exchange.sell_rate;
        const initialPenBalance = 25000;
        const initialUsdBalance = 8000;
        const receivables = await db.all(`SELECT * FROM sales_orders WHERE company_code = ? AND status = 'invoiced'`, [companyCode]);
        const payables = await db.all(`SELECT * FROM purchase_orders WHERE company_code = ? AND (status = 'approved_supported' OR status = 'reimbursement_pending')`, [companyCode]);
        const loans = await db.all(`SELECT * FROM loans WHERE company_code = ? AND status = 'active'`, [companyCode]);
        const projectionPoints = [];
        let currentPenAccum = initialPenBalance;
        let currentUsdAccum = initialUsdBalance;
        for (let dayOffset = 0; dayOffset <= 30; dayOffset++) {
            const projectDate = new Date();
            projectDate.setDate(projectDate.getDate() + dayOffset);
            const dateStr = projectDate.toISOString().split('T')[0];
            const dayReceivables = receivables.filter(r => r.date === dateStr);
            const dayPayables = payables.filter(p => p.date === dateStr);
            dayReceivables.forEach(r => {
                const amt = r.amount;
                if (r.currency === 'USD') {
                    currentUsdAccum += amt;
                }
                else {
                    currentPenAccum += amt;
                }
            });
            dayPayables.forEach(p => {
                const amt = p.amount;
                const curr = p.currency || 'PEN';
                if (curr === 'USD') {
                    currentUsdAccum -= amt;
                }
                else {
                    currentPenAccum -= amt;
                }
            });
            const isPaymentDay = projectDate.getDate() === 15;
            if (isPaymentDay) {
                loans.forEach(l => {
                    currentPenAccum -= l.monthly_payment;
                });
            }
            const consolidatedPen = currentPenAccum + (currentUsdAccum * TC_COMPRA);
            const consolidatedUsd = currentUsdAccum + (currentPenAccum / TC_VENTA);
            projectionPoints.push({
                date: dateStr,
                penBalance: Math.round(currentPenAccum * 100) / 100,
                usdBalance: Math.round(currentUsdAccum * 100) / 100,
                consolidatedPen: Math.round(consolidatedPen * 100) / 100,
                consolidatedUsd: Math.round(consolidatedUsd * 100) / 100,
                receivables: dayReceivables.reduce((s, r) => s + (r.currency === 'USD' ? r.amount * TC_COMPRA : r.amount), 0),
                payables: dayPayables.reduce((s, p) => s + ((p.currency || 'PEN') === 'USD' ? p.amount * TC_VENTA : p.amount), 0)
            });
        }
        const alarms = [];
        const riskPoints = projectionPoints.filter(p => p.consolidatedPen < 0);
        if (riskPoints.length > 0) {
            alarms.push(`Alerta de liquidez: Se proyecta saldo de caja consolidad en Soles negativo a partir del día ${riskPoints[0].date}. Saldo proyectado: S/. ${riskPoints[0].consolidatedPen}.`);
        }
        res.json({
            success: true,
            initialPenBalance,
            initialUsdBalance,
            tcBuy: TC_COMPRA,
            tcSell: TC_VENTA,
            projection: projectionPoints,
            alarms,
            // Compatibility fields for TreasuryConsole.tsx:
            initialBalancePEN: initialPenBalance,
            initialBalanceUSD: initialUsdBalance,
            hasLiquidityAlert: riskPoints.length > 0,
            dailyForecast: projectionPoints.map(p => ({
                date: p.date,
                balance: p.consolidatedPen,
                inflow: p.receivables,
                outflow: p.payables
            }))
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// ----------------------------------------------------
// FRONTEND STATIC SERVING
// ----------------------------------------------------
// Serve built React assets from dist/ folder
let distPath = join(__dirname, '../dist');
if (!fs.existsSync(distPath)) {
    distPath = join(__dirname, '../../dist');
}
if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.use((req, res) => {
        res.sendFile(join(distPath, 'index.html'));
    });
}
else {
    console.log('Static build directory dist/ not found. Backend API running only.');
}
// ----------------------------------------------------
// STARTUP
// ----------------------------------------------------
(async () => {
    try {
        await initDb();
        app.listen(PORT, () => {
            console.log(`Server listening on port ${PORT}`);
        });
    }
    catch (err) {
        console.error('Failed to initialize database:', err);
    }
})();
