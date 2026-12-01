import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  HeartPulse,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  XCircle,
} from 'lucide-react';
import type { Medicine, Order, PublicUser } from '../types';
import { api } from '../services/api';
import {
  formatTimeVi,
  formatVnd,
  getActivePendingOrderForMember,
  getDisplayName,
  isSafeExternalHttpsUrl,
} from '../utils/appLogic';

interface CartScreenProps {
  token: string;
  user: PublicUser;
  medicines: Medicine[];
  orders: Order[];
  onOrderCreated: (order: Order) => void;
  onOrderUpdated: (order: Order) => void;
}

function ProductImage({ src, name }: { src: string; name: string }) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        role="img"
        aria-label={name}
        className="w-full aspect-[4/3] rounded-2xl bg-[#E6F4F1] border-2 border-[#CBD5E1] flex flex-col items-center justify-center p-5 text-center text-[#0B6B5E] gap-2"
      >
        <HeartPulse className="w-12 h-12 shrink-0" aria-hidden="true" />
        <span className="text-base font-bold leading-snug">{name}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full aspect-[4/3] object-cover rounded-2xl border border-[#CBD5E1] bg-[#F1F5F9]"
    />
  );
}

function VerifiedPharmacyBlock({
  pharmacyName,
  pharmacyUrl,
  compact = false,
}: {
  pharmacyName?: string;
  pharmacyUrl?: string;
  compact?: boolean;
}) {
  if (!pharmacyName) return null;
  const safeUrl = isSafeExternalHttpsUrl(pharmacyUrl) ? pharmacyUrl : null;

  return (
    <div
      className={`rounded-2xl border border-[#0B6B5E]/30 bg-[#ECFDF5] ${
        compact ? 'p-3 space-y-2' : 'p-3.5 space-y-2.5'
      }`}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[#065F46]">
        <span className="inline-flex items-center gap-1.5 text-sm sm:text-base font-bold">
          <ShieldCheck className="w-5 h-5 shrink-0 text-[#0B6B5E]" aria-hidden="true" />
          ✓ Đã xác minh chính hãng
        </span>
        <span aria-hidden="true" className="text-[#065F46]/60">
          ·
        </span>
        <span className="text-sm sm:text-base font-semibold text-[#0F172A]">{pharmacyName}</span>
      </div>

      {safeUrl && (
        <a
          href={safeUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[44px] px-4 py-2 rounded-xl border-2 border-[#0B6B5E] bg-white hover:bg-[#E6F4F1] text-[#0B6B5E] text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
        >
          <span>Kiểm tra tại nhà thuốc</span>
          <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
        </a>
      )}
    </div>
  );
}

function OrderStatusLabel({ status }: { status: Order['status'] }) {
  if (status === 'pending') {
    return (
      <span className="inline-flex items-center gap-1.5 text-base font-bold text-[#B45309]">
        <Clock className="w-5 h-5 shrink-0" aria-hidden="true" />
        Đang chờ Người thân duyệt
      </span>
    );
  }
  if (status === 'approved') {
    return (
      <span className="inline-flex items-center gap-1.5 text-base font-bold text-[#0B6B5E]">
        <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
        Đã được Người thân duyệt
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-base font-bold text-[#B91C1C]">
      <XCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
      Đã bị Người thân từ chối
    </span>
  );
}

export function CartScreen({
  token,
  user,
  medicines,
  orders,
  onOrderCreated,
  onOrderUpdated,
}: CartScreenProps) {
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [decidingId, setDecidingId] = useState<string | null>(null);

  const medicineLookup = new Map(medicines.map((m) => [m.id, m]));

  const activePendingOrder =
    user.role === 'B' ? getActivePendingOrderForMember(orders, user.id) : null;
  const isLocked = user.role === 'B' && activePendingOrder !== null;

  const memberRecentDecidedOrder =
    user.role === 'B'
      ? orders.find((o) => o.memberId === user.id && o.status !== 'pending') ?? null
      : null;

  const pendingOrders = orders.filter((o) => o.status === 'pending');
  const processedOrders = orders.filter((o) => o.status !== 'pending');

  const selectedItems = medicines
    .map((med) => ({ medicine: med, quantity: quantities[med.id] ?? 0 }))
    .filter((entry) => entry.quantity > 0);

  const cartTotal = selectedItems.reduce(
    (sum, entry) => sum + entry.medicine.price * entry.quantity,
    0,
  );
  const totalItemCount = selectedItems.reduce((sum, entry) => sum + entry.quantity, 0);

  const updateQty = (medicineId: string, delta: number) => {
    if (isLocked) return;
    setError(null);
    setFeedback(null);
    setQuantities((prev) => {
      const next = Math.max(0, Math.min(99, (prev[medicineId] ?? 0) + delta));
      return { ...prev, [medicineId]: next };
    });
  };

  const handleSubmitOrder = async () => {
    if (isLocked) return;
    setError(null);
    setFeedback(null);

    if (selectedItems.length === 0) {
      setError('Vui lòng chọn số lượng cho ít nhất 1 sản phẩm sức khỏe.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = selectedItems.map((entry) => ({
        medicineId: entry.medicine.id,
        quantity: entry.quantity,
      }));
      const result = await api.createOrder(token, payload);
      onOrderCreated(result.order);
      setQuantities({});
      setFeedback('Đã gửi yêu cầu đặt hàng và thông báo vào phòng chat Gia đình.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gửi yêu cầu đặt hàng.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDecision = async (orderId: string, decision: 'approved' | 'rejected') => {
    setError(null);
    setFeedback(null);
    setDecidingId(orderId);
    try {
      const reason = decision === 'rejected' ? (reasons[orderId] ?? '').trim() : undefined;
      const result = await api.decideOrder(token, orderId, decision, reason);
      onOrderUpdated(result.order);
      setReasons((prev) => ({ ...prev, [orderId]: '' }));
      setFeedback(
        decision === 'approved'
          ? 'Đã duyệt đơn hàng và gửi tin xác nhận vào phòng chat Gia đình.'
          : 'Đã từ chối đơn hàng và gửi thông báo vào phòng chat Gia đình.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái đơn hàng.');
    } finally {
      setDecidingId(null);
    }
  };

  return (
    <main className="max-w-5xl mx-auto px-4 py-6 sm:px-6 space-y-8 pb-24">
      {error && (
        <div
          role="alert"
          className="p-4 rounded-2xl border-2 border-[#B91C1C] bg-[#FEF2F2] text-[#991B1B] text-base font-bold"
        >
          {error}
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className="p-4 rounded-2xl border-2 border-[#0B6B5E] bg-[#E6F4F1] text-[#08554B] text-base font-bold"
        >
          {feedback}
        </div>
      )}

      {/* ROLE A: Pending approval queue */}
      {user.role === 'A' && (
        <section aria-labelledby="pending-orders-heading" className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1
              id="pending-orders-heading"
              className="text-2xl sm:text-3xl font-bold text-[#0F172A]"
            >
              Đơn hàng đang chờ duyệt
            </h1>
            <span className="text-base font-semibold text-[#334155] tabular-nums">
              {pendingOrders.length} đơn đang chờ
            </span>
          </div>

          {pendingOrders.length === 0 ? (
            <div className="bg-white border-2 border-[#CBD5E1] rounded-3xl p-6 text-center space-y-2">
              <ShoppingBag className="w-10 h-10 text-[#64748B] mx-auto" aria-hidden="true" />
              <p className="text-xl font-bold text-[#0F172A]">
                Hiện chưa có đơn hàng nào đang chờ duyệt
              </p>
              <p className="text-base text-[#334155]">
                Khi Người cao tuổi gửi yêu cầu đặt thực phẩm bảo vệ sức khỏe, đơn sẽ xuất hiện ngay
                tại đây.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {pendingOrders.map((order) => {
                const requesterName = getDisplayName(order.memberName, order.memberEmail);
                return (
                  <article
                    key={order.id}
                    data-testid="pending-order-card"
                    className="bg-white border-2 border-[#B45309] rounded-3xl p-5 sm:p-6 space-y-4 overflow-hidden"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
                      <div className="min-w-0">
                        <p className="text-xl font-bold text-[#0F172A] [overflow-wrap:anywhere]">
                          {requesterName}
                        </p>
                        <p className="text-sm text-[#475569]">
                          Người cao tuổi · Gửi lúc {formatTimeVi(order.createdAt)}
                        </p>
                      </div>
                      <OrderStatusLabel status={order.status} />
                    </div>

                    <ul className="space-y-3 text-base text-[#0F172A]">
                      {order.items.map((item) => {
                        const catalogMatch = medicineLookup.get(item.medicineId);
                        const pharmacyName = item.pharmacyName || catalogMatch?.pharmacyName;
                        const pharmacyUrl = item.pharmacyUrl || catalogMatch?.pharmacyUrl;
                        return (
                          <li
                            key={item.medicineId}
                            className="space-y-2 pb-3 border-b border-[#F1F5F9] last:border-b-0 last:pb-0"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <span className="font-semibold">
                                {item.name} × {item.quantity}
                              </span>
                              <span className="font-bold tabular-nums shrink-0">
                                {formatVnd(item.lineTotal)}
                              </span>
                            </div>
                            <VerifiedPharmacyBlock
                              pharmacyName={pharmacyName}
                              pharmacyUrl={pharmacyUrl}
                              compact
                            />
                          </li>
                        );
                      })}
                    </ul>

                    <div className="flex items-center justify-between pt-2 text-xl font-bold text-[#0F172A]">
                      <span>Tổng cộng</span>
                      <span className="tabular-nums text-[#0B6B5E]">
                        {formatVnd(order.totalAmount)}
                      </span>
                    </div>

                    <div>
                      <label
                        htmlFor={`reason-${order.id}`}
                        className="block text-base font-bold text-[#0F172A] mb-1.5"
                      >
                        Lý do ngắn (nếu từ chối)
                      </label>
                      <input
                        id={`reason-${order.id}`}
                        type="text"
                        maxLength={200}
                        value={reasons[order.id] ?? ''}
                        onChange={(e) =>
                          setReasons((prev) => ({ ...prev, [order.id]: e.target.value }))
                        }
                        placeholder="Ví dụ: Ở nhà vẫn còn sản phẩm này"
                        className="w-full min-h-[48px] px-4 rounded-2xl border-2 border-[#64748B] bg-white text-base text-[#0F172A] placeholder:text-[#64748B]"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <button
                        type="button"
                        disabled={decidingId === order.id}
                        onClick={() => handleDecision(order.id, 'approved')}
                        className="min-h-[54px] rounded-2xl bg-[#0B6B5E] hover:bg-[#08554B] disabled:opacity-60 text-white text-lg font-bold transition-colors"
                      >
                        {decidingId === order.id ? 'Đang xử lý...' : 'Duyệt'}
                      </button>
                      <button
                        type="button"
                        disabled={decidingId === order.id}
                        onClick={() => handleDecision(order.id, 'rejected')}
                        className="min-h-[54px] rounded-2xl bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-60 text-white text-lg font-bold transition-colors"
                      >
                        {decidingId === order.id ? 'Đang xử lý...' : 'Từ chối'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {processedOrders.length > 0 && (
            <div className="space-y-3 pt-2">
              <h2 className="text-xl font-bold text-[#0F172A]">Lịch sử đơn đã xử lý</h2>
              <div className="space-y-3">
                {processedOrders.slice(0, 6).map((order) => (
                  <div
                    key={order.id}
                    className="bg-white border border-[#CBD5E1] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 overflow-hidden"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-base font-bold text-[#0F172A] [overflow-wrap:anywhere]">
                        {getDisplayName(order.memberName, order.memberEmail)} ·{' '}
                        {formatVnd(order.totalAmount)}
                      </p>
                      <p className="text-sm text-[#475569]">
                        {order.items.map((i) => `${i.name} x${i.quantity}`).join(', ')}
                      </p>
                      {order.decisionReason && (
                        <p className="text-sm font-semibold text-[#B91C1C]">
                          Lý do: {order.decisionReason}
                        </p>
                      )}
                    </div>
                    <OrderStatusLabel status={order.status} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ROLE B: Pending lock notice OR latest decision update */}
      {user.role === 'B' && activePendingOrder && (
        <section
          aria-live="polite"
          data-testid="member-pending-banner"
          className="bg-[#FFFBEB] border-2 border-[#B45309] rounded-3xl p-6 space-y-4"
        >
          <div className="flex items-start gap-3">
            <Clock className="w-8 h-8 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <h1 className="text-2xl font-bold text-[#78350F]">
                Đơn hàng của bạn đang chờ Người thân duyệt
              </h1>
              <p className="text-base text-[#78350F]">
                Nút đặt đơn mới tạm thời được khóa cho đến khi Người thân (Quản lý) duyệt hoặc từ
                chối đơn hiện tại.
              </p>
            </div>
          </div>

          <div className="bg-white border border-[#F59E0B] rounded-2xl p-4 space-y-2">
            {activePendingOrder.items.map((item) => (
              <div
                key={item.medicineId}
                className="flex items-center justify-between gap-3 text-base text-[#0F172A]"
              >
                <span className="font-semibold">
                  {item.name} × {item.quantity}
                </span>
                <span className="font-bold tabular-nums">{formatVnd(item.lineTotal)}</span>
              </div>
            ))}
            <div className="flex items-center justify-between pt-2 border-t border-[#E2E8F0] text-lg font-bold text-[#0F172A]">
              <span>Tổng đơn đang chờ</span>
              <span className="tabular-nums text-[#B45309]">
                {formatVnd(activePendingOrder.totalAmount)}
              </span>
            </div>
          </div>
        </section>
      )}

      {user.role === 'B' && !activePendingOrder && memberRecentDecidedOrder && (
        <section
          aria-live="polite"
          data-testid="member-latest-decision"
          className={`rounded-3xl border-2 p-5 space-y-2 ${
            memberRecentDecidedOrder.status === 'approved'
              ? 'bg-[#E6F4F1] border-[#0B6B5E] text-[#08554B]'
              : 'bg-[#FEF2F2] border-[#B91C1C] text-[#991B1B]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <OrderStatusLabel status={memberRecentDecidedOrder.status} />
            <span className="text-sm font-semibold">
              Cập nhật lúc{' '}
              {formatTimeVi(
                memberRecentDecidedOrder.decidedAt || memberRecentDecidedOrder.createdAt,
              )}
            </span>
          </div>
          <p className="text-base font-semibold text-[#0F172A]">
            {memberRecentDecidedOrder.items.map((i) => `${i.name} × ${i.quantity}`).join(', ')} ·{' '}
            <span className="tabular-nums">
              {formatVnd(memberRecentDecidedOrder.totalAmount)}
            </span>
          </p>
          {memberRecentDecidedOrder.decisionReason && (
            <p className="text-base font-bold">
              Lý do từ Người thân: {memberRecentDecidedOrder.decisionReason}
            </p>
          )}
        </section>
      )}

      {/* HEALTH SUPPLEMENTS CATALOG */}
      <section aria-labelledby="catalog-heading" className="space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="catalog-heading" className="text-2xl sm:text-3xl font-bold text-[#0F172A]">
            {user.role === 'B'
              ? 'Danh mục thực phẩm bảo vệ sức khỏe'
              : 'Danh mục 5 thực phẩm bảo vệ sức khỏe tham khảo'}
          </h2>
          <span className="text-base text-[#475569] tabular-nums">
            {medicines.length} sản phẩm
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {medicines.map((med) => {
            const qty = quantities[med.id] ?? 0;
            return (
              <article
                key={med.id}
                className="bg-white border-2 border-[#CBD5E1] rounded-3xl p-5 flex flex-col justify-between gap-4 overflow-hidden"
              >
                <div className="space-y-4">
                  <ProductImage src={med.image} name={med.name} />

                  <div className="space-y-1">
                    <h3 className="text-xl font-bold text-[#0F172A] leading-snug">{med.name}</h3>
                    <p className="text-base text-[#475569]">
                      Hãng: <strong className="text-[#0F172A]">{med.brand}</strong> · Xuất xứ:{' '}
                      <strong className="text-[#0F172A]">{med.origin}</strong>
                    </p>
                    <p className="text-2xl font-bold text-[#0B6B5E] tabular-nums">
                      {formatVnd(med.price)}
                    </p>
                  </div>

                  <VerifiedPharmacyBlock
                    pharmacyName={med.pharmacyName}
                    pharmacyUrl={med.pharmacyUrl}
                  />

                  <div className="space-y-2.5 text-base text-[#1E293B]">
                    <p>
                      <strong className="text-[#0F172A]">Thành phần chính:</strong>{' '}
                      {med.ingredients}
                    </p>
                    <p>
                      <strong className="text-[#0F172A]">Công dụng:</strong> {med.uses}
                    </p>
                    <p>
                      <strong className="text-[#0F172A]">Cách dùng:</strong> {med.usage}
                    </p>
                    <div className="p-3.5 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] flex items-start gap-2.5 text-[#991B1B]">
                      <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                      <p className="text-sm sm:text-base leading-snug">
                        <strong>Lưu ý:</strong> {med.warning}
                      </p>
                    </div>
                  </div>
                </div>

                {user.role === 'B' && (
                  <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between gap-3">
                    <span className="text-base font-bold text-[#0F172A]">Số lượng</span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        disabled={isLocked || qty <= 0}
                        onClick={() => updateQty(med.id, -1)}
                        aria-label={`Giảm số lượng ${med.name}`}
                        className="min-h-[48px] min-w-[48px] rounded-2xl border-2 border-[#0F172A] bg-white hover:bg-[#F1F5F9] disabled:opacity-40 flex items-center justify-center text-[#0F172A]"
                      >
                        <Minus className="w-6 h-6" aria-hidden="true" />
                      </button>
                      <span
                        data-testid={`qty-${med.id}`}
                        className="w-10 text-center text-2xl font-bold tabular-nums text-[#0F172A]"
                      >
                        {qty}
                      </span>
                      <button
                        type="button"
                        disabled={isLocked}
                        onClick={() => updateQty(med.id, 1)}
                        aria-label={`Tăng số lượng ${med.name}`}
                        className="min-h-[48px] min-w-[48px] rounded-2xl bg-[#0B6B5E] hover:bg-[#08554B] disabled:opacity-40 flex items-center justify-center text-white"
                      >
                        <Plus className="w-6 h-6" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* ROLE B: Order submission summary card */}
      {user.role === 'B' && (
        <section className="bg-white border-2 border-[#0F172A] rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-base text-[#334155]">Tổng giỏ hàng ({totalItemCount} sản phẩm)</p>
              <p className="text-2xl sm:text-3xl font-bold text-[#0B6B5E] tabular-nums">
                {formatVnd(cartTotal)}
              </p>
            </div>
            <button
              type="button"
              disabled={isLocked || submitting || totalItemCount === 0}
              onClick={handleSubmitOrder}
              className="w-full sm:w-auto min-h-[60px] px-5 sm:px-8 py-3 rounded-2xl bg-[#0B6B5E] hover:bg-[#08554B] disabled:bg-[#94A3B8] disabled:text-white text-white text-lg sm:text-xl font-bold leading-snug text-center transition-colors"
            >
              {isLocked
                ? 'Đơn hàng đang chờ Người thân duyệt'
                : submitting
                  ? 'Đang gửi yêu cầu...'
                  : 'Gửi yêu cầu đặt hàng'}
            </button>
          </div>
        </section>
      )}
    </main>
  );
}
