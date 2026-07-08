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
            PREMIUM: { companies: 2, accounts: 2, providers: 20 },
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
        res.json(requests);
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
        res.json(list);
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
        await db.run(`INSERT INTO companies (id, code, ruc, razon_social, user_id) VALUES (?, ?, ?, ?, ?)`, [id, code.toUpperCase(), ruc, razon, user.id]);
        res.status(201).json({ id, code, ruc, razon, userId: user.id });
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
        // Map to frontend naming camelCase
        const mapped = list.map((a) => ({
            id: a.id,
            companyCode: a.company_code,
            bank: a.bank,
            bankCode: a.bank_code,
            nro: a.nro,
            currency: a.currency,
            accountNumber: a.account_number,
            correlative: a.correlative
        }));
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
        // Check limit
        const accCount = await db.get(`
      SELECT count(*) as count FROM bank_accounts 
      WHERE company_code IN (SELECT code FROM companies WHERE user_id = ?)
    `, [user.id]);
        const limits = { FREE: 1, PREMIUM: 2, ENTERPRISE: 99999 };
        const limit = limits[user.subscription] || 1;
        if (accCount.count >= limit) {
            return res.status(400).json({
                error: `Límite de cuentas bancarias excedido (${accCount.count}/${limit}). Por favor, actualiza tu plan.`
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
// ----------------------------------------------------
// PROVIDERS ENDPOINTS
// ----------------------------------------------------
app.get('/api/providers', authenticateUser, async (req, res) => {
    try {
        const list = await db.all(`SELECT * FROM providers ORDER BY name ASC`);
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
        // Check limit
        const provCount = await db.get(`SELECT count(*) as count FROM providers`);
        const limits = { FREE: 5, PREMIUM: 20, ENTERPRISE: 99999 };
        const limit = limits[user.subscription] || 5;
        if (provCount.count >= limit) {
            return res.status(400).json({
                error: `Límite de proveedores excedido (${provCount.count}/${limit}). Por favor, actualiza tu plan.`
            });
        }
        const id = generateUUID();
        await db.run(`INSERT INTO providers (id, doc_type, doc_num, name, account_number, cci, bank, labor_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [id, docType, docNum, name, accountNumber, cci, bank, laborStatus]);
        res.status(201).json({ id, docType, docNum, name, accountNumber, cci, bank, laborStatus });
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
    const { date, providerName, providerDocType, providerDocNum, glosa, category, costCenter, amount, companyCode, observation, laborStatus, paymentMethod, approveNow } = req.body;
    if (!providerDocNum || !amount || !companyCode) {
        return res.status(400).json({ error: 'Faltan campos requeridos (proveedor, importe o empresa)' });
    }
    try {
        const id = generateUUID();
        const status = approveNow ? 'pending_support' : 'draft';
        const approvedBy = approveNow ? user.email : null;
        await db.run(`INSERT INTO purchase_orders (
        id, date, bank_code, provider_name, provider_doc_type, provider_doc_num,
        glosa, category, cost_center, amount, company_code, observation,
        labor_status, status, approved_by, paid_by, payment_method
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
            id,
            date || new Date().toISOString().split('T')[0],
            '002', // default bank code
            providerName,
            providerDocType,
            providerDocNum,
            glosa || '',
            category || '',
            costCenter || '',
            amount,
            companyCode,
            observation || '',
            laborStatus || 'RH',
            status,
            approvedBy,
            null,
            paymentMethod || 'transfer'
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
// Process 3: Export BBVA payment file & Mark as Paid
app.post('/api/payments/export', authenticateUser, async (req, res) => {
    const user = req.user;
    const { companyCode, accountId, paymentIds } = req.body;
    if (!companyCode || !accountId || !paymentIds || !Array.isArray(paymentIds) || paymentIds.length === 0) {
        return res.status(400).json({ error: 'Parámetros incompletos para generar el archivo de pagos' });
    }
    try {
        // 1. Get bank account details
        const acc = await db.get(`SELECT * FROM bank_accounts WHERE id = ?`, [accountId]);
        if (!acc) {
            return res.status(400).json({ error: 'Cuenta corriente no encontrada' });
        }
        // 2. Query payments
        const placeholders = paymentIds.map(() => '?').join(',');
        const sql = `SELECT * FROM purchase_orders WHERE id IN (${placeholders})`;
        const list = await db.all(sql, paymentIds);
        if (list.length === 0) {
            return res.status(400).json({ error: 'No se encontraron pagos válidos para procesar' });
        }
        // Double check that all payments belong to the active company
        if (list.some((p) => p.company_code !== companyCode)) {
            return res.status(400).json({ error: 'Algunos pagos no pertenecen a la empresa seleccionada' });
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
            const pCode = String(p.bank_code).padStart(3, '0');
            const pTipDoc = String(p.provider_doc_num).length === 11 ? 'R' : 'L';
            const pNumDoc = String(p.provider_doc_num).padEnd(12, ' ').substring(0, 12);
            // 'P' if provider bank is the same as the selected company account bank (e.g. BBVA)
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
        // 8. Update payments in DB to Paid
        const updateSql = `UPDATE purchase_orders SET status = 'paid', paid_by = ? WHERE id IN (${placeholders})`;
        await db.run(updateSql, [user.email, ...paymentIds]);
        // 9. Increment correlative for bank account
        await db.run(`UPDATE bank_accounts SET correlative = correlative + 1 WHERE id = ?`, [accountId]);
        // 10. Prepare filename: e.g. BBVA_PEN_PACARAN_000001.txt
        const formattedDate = new Date().toISOString().split('T')[0].replace(/-/g, '');
        const cleanCompCode = companyCode.replace(/[^a-zA-Z0-9]/g, '');
        const fileName = `PAGO_${acc.bank}_${acc.currency}_${cleanCompCode}_${correlativoField}_${formattedDate}.txt`;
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
        labor_status, status, approved_by, paid_by, payment_method
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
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
            method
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
    app.get('*', (req, res) => {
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
