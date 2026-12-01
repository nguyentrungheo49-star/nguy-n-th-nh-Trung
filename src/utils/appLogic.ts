import type { Medicine, Order, OrderItem } from '../types';

export const REFUSAL_SENTENCE =
  'Xin lỗi, tôi chỉ hỗ trợ giải đáp thông tin về các sản phẩm có trong hệ thống.';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function formatVnd(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return `${safeAmount.toLocaleString('vi-VN')} đ`;
}

export function getDisplayName(displayName: string | undefined | null, email: string): string {
  const cleaned = typeof displayName === 'string' ? displayName.trim() : '';
  if (cleaned.length > 0) {
    return cleaned;
  }
  const safeEmail = typeof email === 'string' ? email.trim() : '';
  const atIndex = safeEmail.indexOf('@');
  if (atIndex > 0) {
    return safeEmail.slice(0, atIndex);
  }
  return safeEmail || 'Thành viên';
}

export function isSafeExternalHttpsUrl(url: string | undefined | null): boolean {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function normalizeFamilyCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isValidFamilyCode(code: string): boolean {
  return /^[A-Z0-9]{6}$/.test(code);
}

export function generateFamilyCode(
  existingCodes: Set<string> = new Set(),
  randomIndexFn: (max: number) => number = (max) => Math.floor(Math.random() * max),
): string {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    let code = '';
    for (let i = 0; i < 6; i += 1) {
      const idx = Math.abs(randomIndexFn(CODE_ALPHABET.length)) % CODE_ALPHABET.length;
      code += CODE_ALPHABET[idx];
    }
    if (!existingCodes.has(code)) {
      return code;
    }
  }
  throw new Error('Không thể tạo mã nhóm gia đình mới. Vui lòng thử lại.');
}

export interface RawOrderItemInput {
  medicineId: string;
  quantity: number;
}

export type ValidateOrderResult =
  | { ok: true; items: OrderItem[]; totalAmount: number }
  | { ok: false; error: string };

export function validateOrderItems(
  rawItems: RawOrderItemInput[],
  medicines: Medicine[],
): ValidateOrderResult {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { ok: false, error: 'Vui lòng chọn ít nhất 1 sản phẩm trước khi gửi yêu cầu.' };
  }

  const medicineMap = new Map(medicines.map((med) => [med.id, med]));
  const aggregated = new Map<string, number>();

  for (const entry of rawItems) {
    if (!entry || typeof entry.medicineId !== 'string') {
      return { ok: false, error: 'Dữ liệu sản phẩm không hợp lệ.' };
    }
    const medicine = medicineMap.get(entry.medicineId);
    if (!medicine) {
      return { ok: false, error: `Sản phẩm "${entry.medicineId}" không có trong danh mục.` };
    }
    if (!Number.isInteger(entry.quantity) || entry.quantity < 1 || entry.quantity > 99) {
      return {
        ok: false,
        error: `Số lượng cho "${medicine.name}" phải là số nguyên từ 1 đến 99.`,
      };
    }
    aggregated.set(medicine.id, (aggregated.get(medicine.id) ?? 0) + entry.quantity);
  }

  const items: OrderItem[] = [];
  let totalAmount = 0;

  for (const [medicineId, quantity] of aggregated.entries()) {
    const medicine = medicineMap.get(medicineId)!;
    const lineTotal = medicine.price * quantity;
    items.push({
      medicineId: medicine.id,
      name: medicine.name,
      unitPrice: medicine.price,
      quantity,
      lineTotal,
      pharmacyName: medicine.pharmacyName,
      pharmacyUrl: medicine.pharmacyUrl,
    });
    totalAmount += lineTotal;
  }

  return { ok: true, items, totalAmount };
}

export function getActivePendingOrderForMember(orders: Order[], memberId: string): Order | null {
  return orders.find((order) => order.memberId === memberId && order.status === 'pending') ?? null;
}

export function hasPendingOrderForMember(orders: Order[], memberId: string): boolean {
  return getActivePendingOrderForMember(orders, memberId) !== null;
}

export function buildDeepSeekSystemPrompt(medicines: Medicine[]): string {
  const catalogSummary = medicines
    .map((med, idx) => {
      return [
        `${idx + 1}. ${med.name}`,
        `   - Công dụng chính: ${med.uses}`,
        `   - Giá: ${formatVnd(med.price)}`,
        `   - Hãng: ${med.brand} · Xuất xứ: ${med.origin}`,
        `   - Thành phần chính: ${med.ingredients}`,
        `   - Cách dùng: ${med.usage}`,
        `   - Lưu ý: ${med.warning}`,
        `   - Nhà thuốc xác minh: ${med.pharmacyName}`,
      ].join('\n');
    })
    .join('\n\n');

  return [
    'Bạn là Trợ lý Sức khỏe AI thân thiện, chuyên hỗ trợ người lớn tuổi tìm hiểu về thực phẩm chức năng chính hãng trên hệ thống.',
    '',
    'QUY TẮC GIAO TIẾP:',
    '1. Xưng hô lễ phép (cháu - bác), dùng từ ngữ đơn giản, dễ hiểu, câu ngắn gọn, không dùng thuật ngữ y khoa phức tạp.',
    '2. Người dùng là người lớn tuổi thường nhập bằng giọng nói nên hay bị sai chính tả/sai dấu (ví dụ: "đeo" là "đau", "khớp" thành "cớp"). Hãy tự động hiểu đúng ý định của bác, KHÔNG nhắc hay sửa lỗi chính tả của bác.',
    '3. Diễn đạt tự nhiên, ấm áp như con cháu trò chuyện, không tự dán đường dẫn URL thô vào giữa câu trả lời (vì hệ thống đã tự hiển thị thẻ sản phẩm kèm nút bấm bên dưới). Nếu chi tiết nào chưa có trong dữ liệu hệ thống, hãy nói thật lịch sự và gợi ý bác bấm nút xem đầy đủ trên trang nhà thuốc.',
    '',
    'QUY TẮC TRẢ LỜI & AN TOÀN:',
    '1. Khi bác hỏi về "thuốc chữa bệnh" hoặc mô tả triệu chứng (ví dụ: đau sưng khớp, mất ngủ):',
    '   - Bước 1: Hỏi thăm ngắn gọn và khuyên bác nên đi khám bác sĩ nếu đau nhiều hoặc kéo dài. Có thể chia sẻ 1-2 mẹo chăm sóc nhẹ nhàng tại nhà.',
    '   - Bước 2: Giải thích rõ cháu chỉ hỗ trợ tư vấn thực phẩm chức năng (không phải thuốc chữa bệnh).',
    '   - Bước 3: Kiểm tra DANH SÁCH SẢN PHẨM CỦA HỆ THỐNG bên dưới. Nếu có sản phẩm hỗ trợ đúng vấn đề bác đang gặp, hãy giới thiệu rõ tên, công dụng hỗ trợ và giá để bác tham khảo cùng người nhà.',
    `2. Chỉ từ chối khi bác hỏi những chủ đề hoàn toàn không liên quan đến sức khỏe/sản phẩm (như thời tiết, bóng đá, toán học), lúc đó chỉ trả lời: "${REFUSAL_SENTENCE}"`,
    '3. TUYỆT ĐỐI KHÔNG tự bịa ra sản phẩm không có trong danh sách bên dưới, KHÔNG kê đơn thuốc điều trị, KHÔNG cam kết chữa khỏi bệnh.',
    '',
    'DANH SÁCH SẢN PHẨM CỦA HỆ THỐNG:',
    catalogSummary,
  ].join('\n');
}

function normalizeSearchText(input: string): string {
  const base = input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Normalize common Vietnamese voice-to-text typos for elders
  return base
    .replace(/\bdeo\b/g, 'dau')
    .replace(/\bcop\b/g, 'khop')
    .replace(/\bkhop goi\b/g, 'khop')
    .replace(/\bnhuc moi\b/g, 'dau khop');
}

const GENERIC_PRODUCT_WORDS = new Set([
  'vien',
  'uong',
  'ho',
  'tro',
  'cho',
  'nguoi',
  'lon',
  'tuoi',
  'lo',
  'hop',
  'goi',
  'tang',
  'suc',
  'khoe',
  'bo',
  'va',
  'cua',
  'thuc',
  'pham',
  'bao',
  've',
  'san',
  'mat',
  'vitamin',
  'dinh',
  'duong',
]);

function hasWholePhrase(haystack: string, phrase: string): boolean {
  if (!haystack || !phrase) return false;
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`).test(haystack);
}

export function findMatchedProduct(
  medicines: Medicine[],
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  replyText: string,
): Medicine | null {
  if (!Array.isArray(medicines) || medicines.length === 0) return null;
  if (replyText.includes(REFUSAL_SENTENCE)) return null;

  const normReply = normalizeSearchText(replyText);
  const recentUserTexts = history
    .filter((m) => m.role === 'user')
    .slice(-2)
    .map((m) => normalizeSearchText(m.content));
  const latestUser = recentUserTexts[recentUserTexts.length - 1] ?? '';
  const previousUser = recentUserTexts.length > 1 ? recentUserTexts[0] : '';

  let bestProduct: Medicine | null = null;
  let bestScore = 0;

  for (const med of medicines) {
    let replyScore = 0;
    let userScore = 0;
    const normName = normalizeSearchText(med.name.replace(/\([^)]*\)/g, ''));
    const normBrand = normalizeSearchText(med.brand || '');

    if (normName && hasWholePhrase(normReply, normName)) replyScore += 12;
    if (normName && hasWholePhrase(latestUser, normName)) userScore += 6;

    const tokens = new Set<string>();
    for (const part of `${normName} ${normBrand}`.split(/\s+/)) {
      if (part.length >= 3 && !GENERIC_PRODUCT_WORDS.has(part) && !/^\d+g$|^\d+mg$/.test(part)) {
        tokens.add(part);
      }
    }

    if (normName.includes('omega')) {
      tokens.add('omega-3');
      tokens.add('omega 3');
      tokens.add('dau ca');
      tokens.add('tim mach');
    }
    if (normName.includes('glucosamine')) {
      tokens.add('glucosamine');
      tokens.add('bo khop');
      tokens.add('sun khop');
      tokens.add('dau khop');
      tokens.add('khop');
    }
    if (normName.includes('sua')) {
      tokens.add('sua');
      tokens.add('sua dinh duong');
      tokens.add('ensure');
      tokens.add('abbott');
      tokens.add('dinh duong');
    }
    if (normName.includes('bo mat') || normName.includes('lutein')) {
      tokens.add('bo mat');
      tokens.add('lutein');
      tokens.add('zeaxanthin');
      tokens.add('thi luc');
      tokens.add('moi mat');
      tokens.add('kho mat');
      tokens.add('vitamin a');
      tokens.add('ocuvite');
    }
    if (normName.includes('vitamin c')) {
      tokens.add('vitamin c');
      tokens.add('de khang');
      tokens.add('dhc');
    }

    for (const token of tokens) {
      if (hasWholePhrase(normReply, token)) replyScore += 4;
      if (hasWholePhrase(latestUser, token)) userScore += 2;
      if (hasWholePhrase(previousUser, token)) userScore += 1;
    }

    // Require the AI reply itself to reference the product so unmatched symptoms (e.g. mất ngủ) never attach an unrelated card
    if (replyScore >= 4) {
      const totalScore = replyScore + userScore;
      if (totalScore > bestScore) {
        bestScore = totalScore;
        bestProduct = med;
      }
    }
  }

  return bestScore >= 4 ? bestProduct : null;
}

export type MessageSegment =
  | { type: 'text'; value: string }
  | { type: 'link'; url: string; label: string };

export function parseMessageSegments(text: string): MessageSegment[] {
  if (!text) return [];
  const urlPattern = /https:\/\/[^\s<>()]+/gi;
  const segments: MessageSegment[] = [];
  let lastIndex = 0;

  let match: RegExpExecArray | null = urlPattern.exec(text);
  while (match !== null) {
    const rawMatch = match[0];
    const start = match.index;
    if (start > lastIndex) {
      segments.push({ type: 'text', value: text.slice(lastIndex, start) });
    }

    // Strip trailing sentence punctuation stuck to URL end
    const cleanedUrl = rawMatch.replace(/[.,;:!?"')\]}]+$/, '');
    const trailingPunct = rawMatch.slice(cleanedUrl.length);

    if (isSafeExternalHttpsUrl(cleanedUrl)) {
      segments.push({ type: 'link', url: cleanedUrl, label: cleanedUrl });
    } else {
      segments.push({ type: 'text', value: cleanedUrl });
    }

    if (trailingPunct) {
      segments.push({ type: 'text', value: trailingPunct });
    }

    lastIndex = start + rawMatch.length;
    match = urlPattern.exec(text);
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return segments;
}

export function formatOrderSubmittedChatText(memberDisplayName: string, order: Order): string {
  const summary = order.items.map((item) => `${item.name} x${item.quantity}`).join(', ');
  return `Yêu cầu đặt sản phẩm sức khỏe mới từ ${memberDisplayName}: ${summary}. Tổng cộng ${formatVnd(order.totalAmount)}. Trạng thái: Đang chờ Người thân duyệt.`;
}

export function formatOrderDecisionChatText(managerDisplayName: string, order: Order): string {
  const summary = order.items.map((item) => `${item.name} x${item.quantity}`).join(', ');
  const recipient = getDisplayName(order.memberName, order.memberEmail);
  if (order.status === 'approved') {
    return `Người thân (${managerDisplayName}) ĐÃ DUYỆT yêu cầu của ${recipient}: ${summary} (${formatVnd(order.totalAmount)}).`;
  }
  const reasonSuffix = order.decisionReason?.trim()
    ? ` Lý do: ${order.decisionReason.trim()}.`
    : '';
  return `Người thân (${managerDisplayName}) ĐÃ TỪ CHỐI yêu cầu của ${recipient}: ${summary}.${reasonSuffix}`;
}

export function mergeUniqueById<T extends { id: string }>(
  list: T[],
  incoming: T,
  prepend = false,
): T[] {
  const existingIndex = list.findIndex((item) => item.id === incoming.id);
  if (existingIndex !== -1) {
    const copy = [...list];
    copy[existingIndex] = incoming;
    return copy;
  }
  return prepend ? [incoming, ...list] : [...list, incoming];
}

export function formatRoleLabel(role: 'A' | 'B'): string {
  return role === 'A' ? 'Người thân (Quản lý)' : 'Người cao tuổi';
}

export function formatTimeVi(isoDate: string): string {
  try {
    return new Date(isoDate).toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}
