import { Bot, ShoppingCart, Users } from 'lucide-react';
import type { PublicUser } from '../types';

export type AppView = 'home' | 'ai' | 'cart' | 'family';

interface HomeScreenProps {
  user: PublicUser;
  familyCode: string;
  pendingCount: number;
  hasOwnPendingOrder: boolean;
  onSelectView: (view: Exclude<AppView, 'home'>) => void;
}

export function HomeScreen({
  user,
  familyCode,
  pendingCount,
  hasOwnPendingOrder,
  onSelectView,
}: HomeScreenProps) {
  const cartSubtitle =
    user.role === 'A'
      ? pendingCount > 0
        ? `Có ${pendingCount} đơn hàng đang chờ bạn duyệt`
        : 'Xem và duyệt yêu cầu đặt sản phẩm'
      : hasOwnPendingOrder
        ? 'Đơn hàng của bạn đang chờ Người thân duyệt'
        : 'Xem sản phẩm sức khỏe và gửi yêu cầu';

  return (
    <main className="max-w-5xl mx-auto px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="sr-only">Màn hình chính An Tâm Gia Đình</h1>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6 items-stretch">
        <button
          type="button"
          onClick={() => onSelectView('ai')}
          className="w-full min-h-[132px] lg:min-h-[248px] p-6 sm:p-8 rounded-3xl border-2 border-[#0B6B5E] bg-[#0B6B5E] hover:bg-[#08554B] active:scale-[0.99] text-white text-left flex flex-row lg:flex-col items-start justify-start gap-5 transition-all"
        >
          <span className="w-16 h-16 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            <Bot className="w-9 h-9 text-white" aria-hidden="true" />
          </span>
          <span className="flex flex-col justify-start space-y-2 min-w-0">
            <span className="block text-2xl sm:text-3xl font-bold leading-tight">
              Nói chuyện AI
            </span>
            <span className="block text-base sm:text-lg text-white/90 font-normal leading-snug">
              Hỏi công dụng, cách dùng và lưu ý sản phẩm
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectView('cart')}
          className="w-full min-h-[132px] lg:min-h-[248px] p-6 sm:p-8 rounded-3xl border-2 border-[#0F172A] bg-white hover:bg-[#F1F5F9] active:scale-[0.99] text-[#0F172A] text-left flex flex-row lg:flex-col items-start justify-start gap-5 transition-all"
        >
          <span className="w-16 h-16 rounded-2xl bg-[#E6F4F1] text-[#0B6B5E] flex items-center justify-center shrink-0">
            <ShoppingCart className="w-9 h-9" aria-hidden="true" />
          </span>
          <span className="flex flex-col justify-start space-y-2 min-w-0">
            <span className="block text-2xl sm:text-3xl font-bold leading-tight">Giỏ hàng</span>
            <span
              className={`block text-base sm:text-lg leading-snug ${
                (user.role === 'A' && pendingCount > 0) ||
                (user.role === 'B' && hasOwnPendingOrder)
                  ? 'text-[#B45309] font-semibold'
                  : 'text-[#334155] font-normal'
              }`}
            >
              {cartSubtitle}
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectView('family')}
          className="w-full min-h-[132px] lg:min-h-[248px] p-6 sm:p-8 rounded-3xl border-2 border-[#0F172A] bg-white hover:bg-[#F1F5F9] active:scale-[0.99] text-[#0F172A] text-left flex flex-row lg:flex-col items-start justify-start gap-5 transition-all"
        >
          <span className="w-16 h-16 rounded-2xl bg-[#E6F4F1] text-[#0B6B5E] flex items-center justify-center shrink-0">
            <Users className="w-9 h-9" aria-hidden="true" />
          </span>
          <span className="flex flex-col justify-start space-y-2 min-w-0">
            <span className="block text-2xl sm:text-3xl font-bold leading-tight">Gia đình</span>
            <span className="block text-base sm:text-lg text-[#334155] font-normal leading-snug">
              Nhắn tin nhóm · Mã{' '}
              <span className="font-code font-bold text-[#0F172A]">{familyCode}</span>
            </span>
          </span>
        </button>
      </div>
    </main>
  );
}
