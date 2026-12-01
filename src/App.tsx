import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, LogOut } from 'lucide-react';
import medicinesSeed from './data/medicines.json';
import type { FamilyGroup, FamilyMessage, Medicine, Order, PublicUser } from './types';
import { api, type AuthResponse } from './services/api';
import { useFamilyRealtime } from './hooks/useFamilyRealtime';
import { AuthScreen } from './components/AuthScreen';
import { FamilySetupScreen } from './components/FamilySetupScreen';
import { HomeScreen, type AppView } from './components/HomeScreen';
import { CartScreen } from './components/CartScreen';
import { FamilyChatScreen } from './components/FamilyChatScreen';
import { AiChatScreen } from './components/AiChatScreen';
import {
  formatRoleLabel,
  getDisplayName,
  hasPendingOrderForMember,
  mergeUniqueById,
} from './utils/appLogic';

const VIEW_TITLES: Record<Exclude<AppView, 'home'>, string> = {
  ai: 'Nói chuyện AI',
  cart: 'Giỏ hàng',
  family: 'Gia đình',
};

export default function App() {
  // Keep Bearer token strictly in JS/React memory (never in localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [family, setFamily] = useState<FamilyGroup | null>(null);
  const [medicines, setMedicines] = useState<Medicine[]>(medicinesSeed as Medicine[]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [messages, setMessages] = useState<FamilyMessage[]>([]);
  const [view, setView] = useState<AppView>('home');

  useEffect(() => {
    api
      .getMedicines()
      .then((res) => {
        if (Array.isArray(res.medicines) && res.medicines.length > 0) {
          setMedicines(res.medicines);
        }
      })
      .catch(() => {
        // Fallback already initialized from src/data/medicines.json
      });
  }, []);

  const syncFamilyState = useCallback(async () => {
    if (!token || !user?.familyCode) return;
    try {
      const [familyRes, ordersRes, messagesRes] = await Promise.all([
        api.getFamily(token),
        api.getOrders(token),
        api.getFamilyMessages(token),
      ]);
      if (familyRes.family) setFamily(familyRes.family);
      setOrders(ordersRes.orders);
      setMessages(messagesRes.messages);
    } catch {
      // Transient network errors will resync on reconnect
    }
  }, [token, user?.familyCode]);

  useEffect(() => {
    void syncFamilyState();
  }, [syncFamilyState]);

  const handleOrderCreated = useCallback((order: Order) => {
    setOrders((prev) => mergeUniqueById(prev, order, true));
  }, []);

  const handleOrderUpdated = useCallback((order: Order) => {
    setOrders((prev) => mergeUniqueById(prev, order, false));
  }, []);

  const handleChatMessage = useCallback((message: FamilyMessage) => {
    setMessages((prev) => mergeUniqueById(prev, message, false));
  }, []);

  const handleFamilyUpdated = useCallback((updatedFamily: FamilyGroup) => {
    setFamily(updatedFamily);
  }, []);

  useFamilyRealtime({
    token,
    familyCode: user?.familyCode ?? null,
    onOrderCreated: handleOrderCreated,
    onOrderUpdated: handleOrderUpdated,
    onChatMessage: handleChatMessage,
    onFamilyUpdated: handleFamilyUpdated,
    onSyncNeeded: syncFamilyState,
  });

  const handleAuthSuccess = (result: AuthResponse) => {
    setToken(result.token);
    setUser(result.user);
    setFamily(result.family);
    setOrders([]);
    setMessages([]);
    setView('home');
  };

  const handleFamilyLinked = (updatedUser: PublicUser, linkedFamily: FamilyGroup) => {
    setUser(updatedUser);
    setFamily(linkedFamily);
    setView('home');
  };

  const handleLogout = async () => {
    const activeToken = token;
    setToken(null);
    setUser(null);
    setFamily(null);
    setOrders([]);
    setMessages([]);
    setView('home');
    if (activeToken) {
      try {
        await api.logout(activeToken);
      } catch {
        // Already cleared client session
      }
    }
  };

  if (!token || !user) {
    return <AuthScreen onAuthSuccess={handleAuthSuccess} />;
  }

  const pendingCount = orders.filter((o) => o.status === 'pending').length;
  const hasOwnPending =
    user.role === 'B' ? hasPendingOrderForMember(orders, user.id) : false;

  return (
    <div className="min-h-screen bg-[#F7F9FA] text-[#0F172A]">
      {/* Compact single-row top bar (56px <= 15% mobile sticky cap) */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b-2 border-[#CBD5E1] px-4 sm:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {user.familyCode && view !== 'home' ? (
            <button
              type="button"
              onClick={() => setView('home')}
              className="min-h-[44px] px-3 -ml-2 rounded-xl text-[#0F172A] hover:bg-[#F1F5F9] font-bold text-base inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              Quay lại
            </button>
          ) : (
            <span className="text-lg font-bold tracking-tight text-[#0B6B5E] whitespace-nowrap shrink-0">
              An Tâm Gia Đình
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1 text-center">
          {user.familyCode && view !== 'home' ? (
            <span className="text-base sm:text-lg font-bold text-[#0F172A] truncate block">
              {VIEW_TITLES[view]}
            </span>
          ) : (
            <span className="text-sm sm:text-base font-semibold text-[#334155] truncate block">
              {getDisplayName(user.displayName, user.email)}
              <span className="hidden sm:inline"> · {formatRoleLabel(user.role)}</span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => void handleLogout()}
          aria-label="Đăng xuất"
          className="min-h-[44px] px-3 rounded-xl text-[#0F172A] hover:bg-[#F1F5F9] font-bold text-base inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <LogOut className="w-5 h-5" aria-hidden="true" />
          <span className="hidden xs:inline sm:inline">Đăng xuất</span>
        </button>
      </header>

      {!user.familyCode || !family ? (
        <FamilySetupScreen token={token} user={user} onFamilyLinked={handleFamilyLinked} />
      ) : view === 'home' ? (
        <HomeScreen
          user={user}
          familyCode={family.code}
          pendingCount={pendingCount}
          hasOwnPendingOrder={hasOwnPending}
          onSelectView={(nextView) => setView(nextView)}
        />
      ) : view === 'ai' ? (
        <AiChatScreen token={token} onOpenCart={() => setView('cart')} />
      ) : view === 'cart' ? (
        <CartScreen
          token={token}
          user={user}
          medicines={medicines}
          orders={orders}
          onOrderCreated={handleOrderCreated}
          onOrderUpdated={handleOrderUpdated}
        />
      ) : (
        <FamilyChatScreen
          token={token}
          user={user}
          family={family}
          messages={messages}
          onMessageSent={handleChatMessage}
        />
      )}
    </div>
  );
}
