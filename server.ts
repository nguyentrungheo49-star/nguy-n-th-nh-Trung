import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  FamilyGroup,
  FamilyMessage,
  Medicine,
  Order,
  PublicUser,
  UserRole,
  WsServerEvent,
} from './src/types';
import {
  buildDeepSeekSystemPrompt,
  findMatchedProduct,
  formatOrderDecisionChatText,
  formatOrderSubmittedChatText,
  generateFamilyCode,
  getDisplayName,
  hasPendingOrderForMember,
  isValidFamilyCode,
  normalizeFamilyCode,
  validateOrderItems,
} from './src/utils/appLogic';

interface StoredUser {
  id: string;
  email: string;
  displayName?: string;
  role: UserRole;
  passwordHash: string;
  passwordSalt: string;
  familyCode: string | null;
  createdAt: string;
}

interface PersistedStore {
  users: StoredUser[];
  families: Record<string, FamilyGroup>;
  orders: Order[];
  messages: FamilyMessage[];
}

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const ROOT_DIR = process.cwd();
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');
const MEDICINES_PATH = path.resolve(ROOT_DIR, 'src/data/medicines.json');
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const revokedTokens = new Set<string>();

function loadStore(): PersistedStore {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf-8')) as Partial<PersistedStore>;
      return {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        families: parsed.families && typeof parsed.families === 'object' ? parsed.families : {},
        orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      };
    }
  } catch (err) {
    console.error('Failed to read persisted store, initializing empty store:', err);
  }
  return { users: [], families: {}, orders: [], messages: [] };
}

function saveStore(store: PersistedStore): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf-8');
  fs.renameSync(tmpPath, STORE_PATH);
}

function readMedicines(): Medicine[] {
  const raw = fs.readFileSync(MEDICINES_PATH, 'utf-8');
  return JSON.parse(raw) as Medicine[];
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const computed = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(storedHash, 'hex');
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

function createAuthToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: userId,
      iat: Date.now(),
      exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
      jti: crypto.randomUUID(),
    }),
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAuthToken(token: string): string | null {
  if (!token || revokedTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      sub?: string;
      exp?: number;
    };
    if (!parsed.sub || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed.sub;
  } catch {
    return null;
  }
}

function toPublicUser(user: StoredUser): PublicUser {
  return {
    id: user.id,
    email: user.email,
    displayName: getDisplayName(user.displayName, user.email),
    role: user.role,
    familyCode: user.familyCode,
    createdAt: user.createdAt,
  };
}

const store = loadStore();

interface AuthedRequest extends Request {
  user?: StoredUser;
  authToken?: string;
}

interface ClientSocketMeta {
  ws: WebSocket;
  userId: string;
  familyCode: string | null;
}

const wsClients = new Set<ClientSocketMeta>();

function broadcastToFamily(familyCode: string, event: WsServerEvent): void {
  const serialized = JSON.stringify(event);
  for (const client of wsClients) {
    if (client.familyCode === familyCode && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(serialized);
    }
  }
}

function updateClientFamilySubscription(userId: string, familyCode: string | null): void {
  for (const client of wsClients) {
    if (client.userId === userId) {
      client.familyCode = familyCode;
    }
  }
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const userId = verifyAuthToken(token);
  if (!userId) {
    res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' });
    return;
  }
  const user = store.users.find((u) => u.id === userId);
  if (!user) {
    res.status(401).json({ error: 'Tài khoản không tồn tại.' });
    return;
  }
  req.user = user;
  req.authToken = token;
  next();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Serve generated medicine images cleanly in both dev and prod
  app.use('/images', express.static(path.resolve(ROOT_DIR, 'public/images')));

  // --- AUTH ROUTES ---
  app.post('/api/auth/register', (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const rawDisplayName =
      typeof req.body?.displayName === 'string' ? req.body.displayName.trim().slice(0, 60) : '';
    const role = req.body?.role;

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Địa chỉ email không hợp lệ.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Mật khẩu cần có ít nhất 6 ký tự.' });
      return;
    }
    if (role !== 'A' && role !== 'B') {
      res
        .status(400)
        .json({ error: 'Vui lòng chọn vai trò Người thân (Quản lý) hoặc Người cao tuổi.' });
      return;
    }
    if (store.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'Email này đã được đăng ký. Vui lòng chọn Đăng nhập.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const newUser: StoredUser = {
      id: crypto.randomUUID(),
      email,
      displayName: rawDisplayName || undefined,
      role,
      passwordSalt: salt,
      passwordHash: hashPassword(password, salt),
      familyCode: null,
      createdAt: new Date().toISOString(),
    };

    store.users.push(newUser);
    saveStore(store);

    const token = createAuthToken(newUser.id);
    res.status(201).json({
      token,
      user: toPublicUser(newUser),
      family: null,
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Vui lòng nhập đầy đủ Email và Mật khẩu.' });
      return;
    }

    const user = store.users.find((u) => u.email === email);
    if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      res.status(401).json({ error: 'Email hoặc mật khẩu không chính xác.' });
      return;
    }

    const token = createAuthToken(user.id);
    const family = user.familyCode ? store.families[user.familyCode] ?? null : null;
    res.json({
      token,
      user: toPublicUser(user),
      family,
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const family = user.familyCode ? store.families[user.familyCode] ?? null : null;
    res.json({ user: toPublicUser(user), family });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
    if (req.authToken) {
      revokedTokens.add(req.authToken);
    }
    res.json({ ok: true });
  });

  // --- FAMILY GROUP ROUTES ---
  app.post('/api/family/create', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    if (user.role !== 'A') {
      res.status(403).json({
        error: 'Chỉ Người thân (Quản lý) mới được tạo nhóm gia đình.',
      });
      return;
    }
    if (user.familyCode && store.families[user.familyCode]) {
      res.json({ user: toPublicUser(user), family: store.families[user.familyCode] });
      return;
    }

    const existingCodes = new Set(Object.keys(store.families));
    const code = generateFamilyCode(existingCodes, (max) => crypto.randomInt(0, max));
    const now = new Date().toISOString();

    const family: FamilyGroup = {
      code,
      createdByUserId: user.id,
      createdAt: now,
      members: [
        {
          id: user.id,
          email: user.email,
          displayName: getDisplayName(user.displayName, user.email),
          role: user.role,
          joinedAt: now,
        },
      ],
    };

    store.families[code] = family;
    user.familyCode = code;
    saveStore(store);
    updateClientFamilySubscription(user.id, code);

    res.status(201).json({ user: toPublicUser(user), family });
  });

  app.post('/api/family/join', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const rawCode = typeof req.body?.code === 'string' ? req.body.code : '';
    const code = normalizeFamilyCode(rawCode);

    if (!isValidFamilyCode(code)) {
      res.status(400).json({ error: 'Mã mời gia đình phải gồm đúng 6 ký tự chữ hoặc số.' });
      return;
    }

    const family = store.families[code];
    if (!family) {
      res.status(404).json({ error: 'Không tìm thấy nhóm gia đình với mã mời này.' });
      return;
    }

    if (user.familyCode && user.familyCode !== code) {
      res.status(409).json({ error: 'Tài khoản này đã thuộc về một nhóm gia đình khác.' });
      return;
    }

    const alreadyMember = family.members.some((m) => m.id === user.id);
    if (!alreadyMember) {
      family.members.push({
        id: user.id,
        email: user.email,
        displayName: getDisplayName(user.displayName, user.email),
        role: user.role,
        joinedAt: new Date().toISOString(),
      });
    }

    user.familyCode = code;
    saveStore(store);
    updateClientFamilySubscription(user.id, code);
    broadcastToFamily(code, { type: 'family:updated', family });

    res.json({ user: toPublicUser(user), family });
  });

  app.get('/api/family', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    if (!user.familyCode || !store.families[user.familyCode]) {
      res.json({ family: null });
      return;
    }
    res.json({ family: store.families[user.familyCode] });
  });

  // --- MEDICINES / HEALTH SUPPLEMENTS ROUTE ---
  app.get('/api/medicines', (_req: Request, res: Response) => {
    try {
      const medicines = readMedicines();
      res.json({ medicines });
    } catch (err) {
      console.error('Failed to read medicines.json:', err);
      res.status(500).json({ error: 'Không thể tải danh sách thực phẩm bảo vệ sức khỏe.' });
    }
  });

  // --- ORDERS ROUTES ---
  app.get('/api/orders', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    if (!user.familyCode) {
      res.json({ orders: [] });
      return;
    }
    const familyOrders = store.orders
      .filter((o) => o.familyCode === user.familyCode)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ orders: familyOrders });
  });

  app.post('/api/orders', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    if (user.role !== 'B') {
      res.status(403).json({ error: 'Chỉ Người cao tuổi mới gửi yêu cầu đặt sản phẩm.' });
      return;
    }
    if (!user.familyCode || !store.families[user.familyCode]) {
      res.status(400).json({ error: 'Bạn cần tham gia nhóm gia đình trước khi đặt sản phẩm.' });
      return;
    }

    const familyOrders = store.orders.filter((o) => o.familyCode === user.familyCode);
    if (hasPendingOrderForMember(familyOrders, user.id)) {
      res.status(409).json({
        error: 'Đơn hàng của bạn đang chờ Người thân duyệt. Không thể gửi thêm đơn mới lúc này.',
      });
      return;
    }

    let medicines: Medicine[];
    try {
      medicines = readMedicines();
    } catch (err) {
      console.error('Failed to read medicines.json during order creation:', err);
      res.status(500).json({ error: 'Không thể tải danh sách thực phẩm bảo vệ sức khỏe.' });
      return;
    }
    const validation = validateOrderItems(req.body?.items, medicines);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const now = new Date().toISOString();
    const memberDisplayName = getDisplayName(user.displayName, user.email);
    const order: Order = {
      id: crypto.randomUUID(),
      familyCode: user.familyCode,
      memberId: user.id,
      memberEmail: user.email,
      memberName: memberDisplayName,
      items: validation.items,
      totalAmount: validation.totalAmount,
      status: 'pending',
      createdAt: now,
    };

    const autoMessage: FamilyMessage = {
      id: crypto.randomUUID(),
      familyCode: user.familyCode,
      senderId: user.id,
      senderEmail: user.email,
      senderName: memberDisplayName,
      senderRole: user.role,
      kind: 'order_notification',
      text: formatOrderSubmittedChatText(memberDisplayName, order),
      createdAt: now,
    };

    store.orders.push(order);
    store.messages.push(autoMessage);
    saveStore(store);

    broadcastToFamily(user.familyCode, { type: 'order:created', order });
    broadcastToFamily(user.familyCode, { type: 'chat:message', message: autoMessage });

    res.status(201).json({ order, notificationMessage: autoMessage });
  });

  app.post('/api/orders/:id/decision', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    if (user.role !== 'A') {
      res.status(403).json({
        error: 'Chỉ Người thân (Quản lý) mới được duyệt hoặc từ chối đơn hàng.',
      });
      return;
    }
    if (!user.familyCode) {
      res.status(400).json({ error: 'Bạn chưa thuộc nhóm gia đình nào.' });
      return;
    }

    const orderId = req.params.id;
    const decision = req.body?.decision;
    const rawReason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 200) : '';

    if (decision !== 'approved' && decision !== 'rejected') {
      res.status(400).json({ error: 'Trạng thái xử lý không hợp lệ.' });
      return;
    }

    const order = store.orders.find(
      (o) => o.id === orderId && o.familyCode === user.familyCode,
    );
    if (!order) {
      res.status(404).json({ error: 'Không tìm thấy đơn hàng trong nhóm gia đình.' });
      return;
    }
    if (order.status !== 'pending') {
      res.status(409).json({ error: 'Đơn hàng này đã được xử lý trước đó.' });
      return;
    }

    const now = new Date().toISOString();
    const managerDisplayName = getDisplayName(user.displayName, user.email);
    order.status = decision;
    order.decidedAt = now;
    order.decidedByEmail = user.email;
    order.decidedByName = managerDisplayName;
    if (decision === 'rejected' && rawReason) {
      order.decisionReason = rawReason;
    }

    const confirmMessage: FamilyMessage = {
      id: crypto.randomUUID(),
      familyCode: user.familyCode,
      senderId: user.id,
      senderEmail: user.email,
      senderName: managerDisplayName,
      senderRole: user.role,
      kind: 'order_notification',
      text: formatOrderDecisionChatText(managerDisplayName, order),
      createdAt: now,
    };

    store.messages.push(confirmMessage);
    saveStore(store);

    broadcastToFamily(user.familyCode, { type: 'order:updated', order });
    broadcastToFamily(user.familyCode, { type: 'chat:message', message: confirmMessage });

    res.json({ order, notificationMessage: confirmMessage });
  });

  // --- FAMILY REALTIME CHAT ROUTES ---
  app.get('/api/chat/family', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    if (!user.familyCode) {
      res.json({ messages: [] });
      return;
    }
    const messages = store.messages
      .filter((m) => m.familyCode === user.familyCode)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    res.json({ messages });
  });

  app.post('/api/chat/family', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    if (!user.familyCode || !store.families[user.familyCode]) {
      res.status(400).json({ error: 'Bạn cần liên kết nhóm gia đình trước khi nhắn tin.' });
      return;
    }

    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text) {
      res.status(400).json({ error: 'Vui lòng nhập nội dung tin nhắn.' });
      return;
    }
    if (text.length > 1000) {
      res.status(400).json({ error: 'Tin nhắn quá dài (tối đa 1000 ký tự).' });
      return;
    }

    const message: FamilyMessage = {
      id: crypto.randomUUID(),
      familyCode: user.familyCode,
      senderId: user.id,
      senderEmail: user.email,
      senderName: getDisplayName(user.displayName, user.email),
      senderRole: user.role,
      kind: 'user',
      text,
      createdAt: new Date().toISOString(),
    };

    store.messages.push(message);
    saveStore(store);
    broadcastToFamily(user.familyCode, { type: 'chat:message', message });

    res.status(201).json({ message });
  });

  // --- DEEPSEEK AI CHAT ROUTE (/api/chat) ---
  app.post('/api/chat', requireAuth, async (req: AuthedRequest, res: Response) => {
    const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error:
          'Chưa cấu hình biến môi trường DEEPSEEK_API_KEY trên máy chủ. Vui lòng thêm DEEPSEEK_API_KEY trong phần Secrets để trò chuyện với AI.',
      });
      return;
    }

    const rawMessages = req.body?.messages;
    if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
      res.status(400).json({ error: 'Vui lòng nhập câu hỏi cần tư vấn.' });
      return;
    }

    const sanitizedHistory = rawMessages
      .slice(-10)
      .filter(
        (m: unknown): m is { role: 'user' | 'assistant'; content: string } =>
          typeof m === 'object' &&
          m !== null &&
          ((m as { role?: unknown }).role === 'user' ||
            (m as { role?: unknown }).role === 'assistant') &&
          typeof (m as { content?: unknown }).content === 'string' &&
          (m as { content: string }).content.trim().length > 0,
      )
      .map((m) => ({
        role: m.role,
        content: m.content.trim().slice(0, 1000),
      }));

    if (sanitizedHistory.length === 0) {
      res.status(400).json({ error: 'Nội dung câu hỏi không hợp lệ.' });
      return;
    }

    try {
      const medicines = readMedicines();
      const systemPrompt = buildDeepSeekSystemPrompt(medicines);

      const deepseekRes = await fetch('https://api.deepseek.com/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: 'deepseek-chat',
          temperature: 0.45,
          messages: [{ role: 'system', content: systemPrompt }, ...sanitizedHistory],
        }),
      });

      if (!deepseekRes.ok) {
        const errText = await deepseekRes.text().catch(() => '');
        console.error('DeepSeek API error:', deepseekRes.status, errText);
        res.status(502).json({
          error: 'Không thể kết nối tới dịch vụ DeepSeek lúc này. Vui lòng kiểm tra khóa DEEPSEEK_API_KEY và thử lại.',
        });
        return;
      }

      const data = (await deepseekRes.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const reply = data.choices?.[0]?.message?.content?.trim();
      if (!reply) {
        res.status(502).json({ error: 'AI không trả về nội dung. Vui lòng thử lại.' });
        return;
      }

      const matchedProduct = findMatchedProduct(medicines, sanitizedHistory, reply);
      res.json({ reply, matchedProduct });
    } catch (err) {
      console.error('Error calling DeepSeek API:', err);
      res.status(502).json({ error: 'Đã xảy ra lỗi khi gọi máy chủ DeepSeek. Vui lòng thử lại.' });
    }
  });

  // --- VITE / STATIC FRONTEND ---
  const server = http.createServer(app);

  // Attach WebSocket server on /ws on the same port 3000
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const pathname = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`)
      .pathname;
    if (pathname === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else if (IS_PROD) {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    let clientMeta: ClientSocketMeta | null = null;

    ws.on('message', (rawData) => {
      try {
        const parsed = JSON.parse(rawData.toString('utf-8')) as {
          type?: string;
          token?: string;
        };
        if (parsed.type === 'auth' && typeof parsed.token === 'string') {
          const userId = verifyAuthToken(parsed.token);
          const user = userId ? store.users.find((u) => u.id === userId) : undefined;
          if (!user) {
            const errEvent: WsServerEvent = {
              type: 'auth:error',
              error: 'Xác thực kết nối thất bại.',
            };
            ws.send(JSON.stringify(errEvent));
            ws.close();
            return;
          }
          if (clientMeta) {
            wsClients.delete(clientMeta);
          }
          clientMeta = {
            ws,
            userId: user.id,
            familyCode: user.familyCode,
          };
          wsClients.add(clientMeta);
          const okEvent: WsServerEvent = {
            type: 'auth:ok',
            familyCode: user.familyCode,
          };
          ws.send(JSON.stringify(okEvent));
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    ws.on('close', () => {
      if (clientMeta) {
        wsClients.delete(clientMeta);
      }
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`An Tam Gia Dinh server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
