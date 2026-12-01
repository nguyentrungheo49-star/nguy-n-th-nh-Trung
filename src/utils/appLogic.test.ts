import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Medicine, Order } from '../types';
import {
  REFUSAL_SENTENCE,
  buildDeepSeekSystemPrompt,
  findMatchedProduct,
  formatOrderDecisionChatText,
  formatOrderSubmittedChatText,
  formatRoleLabel,
  formatVnd,
  generateFamilyCode,
  getDisplayName,
  hasPendingOrderForMember,
  isSafeExternalHttpsUrl,
  isValidFamilyCode,
  mergeUniqueById,
  normalizeFamilyCode,
  parseMessageSegments,
  validateOrderItems,
} from './appLogic';

const medicinesPath = path.resolve(process.cwd(), 'src/data/medicines.json');
const medicines: Medicine[] = JSON.parse(fs.readFileSync(medicinesPath, 'utf-8'));

test('medicines.json contains 5 senior health supplements with brand, origin, ingredients, and product-detail pharmacyUrl', () => {
  assert.equal(medicines.length, 5);
  const allNames = medicines.map((m) => m.name.toLowerCase()).join(' ');
  assert.equal(allNames.includes('paracetamol'), false);
  assert.ok(allNames.includes('omega-3'));
  assert.ok(allNames.includes('glucosamine'));
  assert.ok(allNames.includes('sữa'));
  assert.ok(allNames.includes('mắt'));
  assert.ok(allNames.includes('vitamin c'));

  for (const med of medicines) {
    assert.ok(med.id.startsWith('sp-'));
    assert.ok(med.name.length > 0);
    assert.ok(med.brand.length > 0);
    assert.ok(med.origin.length > 0);
    assert.ok(med.ingredients.length > 0);
    assert.equal(typeof med.price, 'number');
    assert.ok(med.price > 0);
    assert.match(med.image, /^\/images\/sp-\d{2}\.jpg$/);
    assert.ok(med.uses.length > 0);
    assert.ok(med.usage.length > 0);
    assert.ok(med.warning.length > 0);
    assert.ok(med.pharmacyName.length > 0);
    assert.equal(isSafeExternalHttpsUrl(med.pharmacyUrl), true);
    assert.equal(med.pharmacyUrl.includes('/tim-kiem'), false);
  }
});

test('parseMessageSegments auto-links https URLs and strips trailing punctuation cleanly', () => {
  const segments = parseMessageSegments(
    'Bác xem thêm tại https://nhathuoclongchau.com.vn/sp-01.html, hoặc https://www.pharmacity.vn/bo-mat.html.',
  );
  const links = segments.filter((s) => s.type === 'link');
  assert.equal(links.length, 2);
  assert.equal(links[0].url, 'https://nhathuoclongchau.com.vn/sp-01.html');
  assert.equal(links[1].url, 'https://www.pharmacity.vn/bo-mat.html');
  assert.equal(segments[2].type, 'text');
  assert.equal(segments[2].value, ',');
  const lastSegment = segments[segments.length - 1];
  assert.equal(lastSegment.type, 'text');
  assert.equal(lastSegment.value, '.');
});

test('findMatchedProduct handles voice typos, matches recommended products, and returns null when none match', () => {
  const milkMatch = findMatchedProduct(
    medicines,
    [{ role: 'user', content: 'Sữa dinh dưỡng người lớn tuổi hãng nào sản xuất?' }],
    'Dạ bác ơi, Sữa Dinh Dưỡng Cho Người Lớn Tuổi là của hãng Ensure Gold (Abbott), xuất xứ Singapore ạ.',
  );
  assert.equal(milkMatch?.id, 'sp-03');

  const voiceTypoJointMatch = findMatchedProduct(
    medicines,
    [{ role: 'user', content: 'Bác bị đeo cớp gối mấy hôm nay' }],
    'Dạ bác ơi, bác nên đi khám bác sĩ nếu đau kéo dài nhé. Cháu chỉ hỗ trợ thực phẩm chức năng, hiện hệ thống có Glucosamine Bổ Khớp giá 310.000 đ hỗ trợ nuôi dưỡng sụn khớp để bác tham khảo ạ.',
  );
  assert.equal(voiceTypoJointMatch?.id, 'sp-02');

  const unmatchedSymptom = findMatchedProduct(
    medicines,
    [{ role: 'user', content: 'Bác hay bị mất ngủ ban đêm' }],
    'Dạ bác nên ngâm chân nước ấm trước khi ngủ và đi khám bác sĩ nếu mất ngủ kéo dài ạ. Hiện trên hệ thống chưa có thực phẩm chức năng hỗ trợ giấc ngủ cho bác ạ.',
  );
  assert.equal(unmatchedSymptom, null);

  const refusalMatch = findMatchedProduct(
    medicines,
    [{ role: 'user', content: 'Hôm nay thời tiết thế nào?' }],
    REFUSAL_SENTENCE,
  );
  assert.equal(refusalMatch, null);
});

test('getDisplayName and role labels return friendly Vietnamese names', () => {
  assert.equal(getDisplayName('Mẹ', 'me@giadinh.vn'), 'Mẹ');
  assert.equal(getDisplayName('  Con trai  ', 'con@giadinh.vn'), 'Con trai');
  assert.equal(getDisplayName(undefined, 'nguyenvana@giadinh.vn'), 'nguyenvana');
  assert.equal(getDisplayName('', 'ba_ngoai@example.com'), 'ba_ngoai');
  assert.equal(formatRoleLabel('A'), 'Người thân (Quản lý)');
  assert.equal(formatRoleLabel('B'), 'Người cao tuổi');
  assert.equal(isSafeExternalHttpsUrl('javascript:alert(1)'), false);
});

test('family code generation and normalization work deterministically', () => {
  let calls = 0;
  const code = generateFamilyCode(new Set(['AAAAAA']), (max) => {
    const idx = Math.floor(calls / 6) % max;
    calls += 1;
    return idx;
  });
  assert.equal(code, 'BBBBBB');
  assert.equal(code.length, 6);
  assert.equal(isValidFamilyCode(code), true);
  assert.equal(normalizeFamilyCode(' ab-12 cd '), 'AB12CD');
  assert.equal(isValidFamilyCode('AB12C'), false);
});

test('validateOrderItems computes totals and preserves pharmacy metadata', () => {
  const valid = validateOrderItems(
    [
      { medicineId: 'sp-01', quantity: 2 },
      { medicineId: 'sp-05', quantity: 1 },
    ],
    medicines,
  );
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.items.length, 2);
    assert.equal(valid.totalAmount, medicines[0].price * 2 + medicines[4].price);
    assert.equal(valid.items[0].pharmacyName, medicines[0].pharmacyName);
    assert.equal(valid.items[0].pharmacyUrl, medicines[0].pharmacyUrl);
  }

  assert.equal(validateOrderItems([], medicines).ok, false);
  assert.equal(validateOrderItems([{ medicineId: 'unknown', quantity: 1 }], medicines).ok, false);
  assert.equal(validateOrderItems([{ medicineId: 'sp-01', quantity: 0 }], medicines).ok, false);
});

test('hasPendingOrderForMember locks while pending and unlocks after decision', () => {
  const sampleOrder: Order = {
    id: 'ord-1',
    familyCode: 'FAM123',
    memberId: 'user-b',
    memberEmail: 'me@example.com',
    memberName: 'Mẹ',
    items: [
      {
        medicineId: 'sp-01',
        name: medicines[0].name,
        unitPrice: medicines[0].price,
        quantity: 1,
        lineTotal: medicines[0].price,
      },
    ],
    totalAmount: medicines[0].price,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };

  assert.equal(hasPendingOrderForMember([sampleOrder], 'user-b'), true);
  assert.equal(hasPendingOrderForMember([sampleOrder], 'user-other'), false);
  assert.equal(
    hasPendingOrderForMember([{ ...sampleOrder, status: 'approved' }], 'user-b'),
    false,
  );
});

test('buildDeepSeekSystemPrompt embeds communication rules, voice typo tolerance, 3-step safety flow, and catalog summary', () => {
  const prompt = buildDeepSeekSystemPrompt(medicines);
  assert.ok(prompt.includes('QUY TẮC GIAO TIẾP:'));
  assert.ok(prompt.includes('QUY TẮC TRẢ LỜI & AN TOÀN:'));
  assert.ok(prompt.includes('"đeo" là "đau"'));
  assert.ok(prompt.includes('Bước 1:'));
  assert.ok(prompt.includes('Bước 2:'));
  assert.ok(prompt.includes('Bước 3:'));
  assert.ok(prompt.includes('DANH SÁCH SẢN PHẨM CỦA HỆ THỐNG:'));
  assert.ok(prompt.includes(REFUSAL_SENTENCE));
  for (const med of medicines) {
    assert.ok(prompt.includes(med.name));
    assert.ok(prompt.includes(med.uses));
    assert.ok(prompt.includes(formatVnd(med.price)));
  }
});

test('chat notification formatting uses display names and Người thân wording', () => {
  const order: Order = {
    id: 'ord-2',
    familyCode: 'FAM123',
    memberId: 'user-b',
    memberEmail: 'me@example.com',
    memberName: 'Mẹ',
    items: [
      {
        medicineId: 'sp-01',
        name: 'Omega-3 Hỗ Trợ Tim Mạch (Lọ 60 viên)',
        unitPrice: 245000,
        quantity: 1,
        lineTotal: 245000,
      },
    ],
    totalAmount: 245000,
    status: 'rejected',
    decisionReason: 'Ở nhà vẫn còn 1 lọ mới',
    createdAt: new Date().toISOString(),
  };

  const submittedMsg = formatOrderSubmittedChatText('Mẹ', { ...order, status: 'pending' });
  assert.ok(submittedMsg.includes('Mẹ'));
  assert.ok(submittedMsg.includes('Đang chờ Người thân duyệt'));

  const rejectedMsg = formatOrderDecisionChatText('Con trai', order);
  assert.ok(rejectedMsg.includes('Người thân (Con trai) ĐÃ TỪ CHỐI'));
  assert.ok(rejectedMsg.includes('Ở nhà vẫn còn 1 lọ mới'));

  const approvedMsg = formatOrderDecisionChatText('Con trai', { ...order, status: 'approved' });
  assert.ok(approvedMsg.includes('Người thân (Con trai) ĐÃ DUYỆT'));

  assert.equal(formatVnd(245000), '245.000 đ');
  const merged = mergeUniqueById([{ id: '1', v: 'old' }], { id: '1', v: 'new' });
  assert.equal(merged.length, 1);
  assert.equal(merged[0].v, 'new');
});
