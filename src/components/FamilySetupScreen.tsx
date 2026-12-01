import React, { useState } from 'react';
import { KeyRound, Users } from 'lucide-react';
import type { FamilyGroup, PublicUser } from '../types';
import { api } from '../services/api';
import { formatRoleLabel, normalizeFamilyCode } from '../utils/appLogic';

interface FamilySetupScreenProps {
  token: string;
  user: PublicUser;
  onFamilyLinked: (user: PublicUser, family: FamilyGroup) => void;
}

export function FamilySetupScreen({ token, user, onFamilyLinked }: FamilySetupScreenProps) {
  const [codeInput, setCodeInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreateFamily = async () => {
    setError(null);
    setLoading(true);
    try {
      const result = await api.createFamily(token);
      onFamilyLinked(result.user, result.family);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo nhóm gia đình.');
    } finally {
      setLoading(false);
    }
  };

  const handleJoinFamily = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    const cleaned = normalizeFamilyCode(codeInput);
    if (cleaned.length !== 6) {
      setError('Mã mời gia đình phải gồm đúng 6 ký tự.');
      return;
    }

    setLoading(true);
    try {
      const result = await api.joinFamily(token, cleaned);
      onFamilyLinked(result.user, result.family);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tham gia nhóm gia đình.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="max-w-2xl mx-auto px-4 py-8 sm:px-6">
      <div className="bg-white border-2 border-[#CBD5E1] rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="space-y-2">
          <p className="text-base font-semibold text-[#0B6B5E]">{formatRoleLabel(user.role)}</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0F172A] [text-wrap:balance]">
            {user.role === 'A' ? 'Tạo nhóm gia đình của bạn' : 'Nhập mã mời để vào nhóm gia đình'}
          </h1>
          <p className="text-lg text-[#334155]">
            {user.role === 'A'
              ? 'Hệ thống sẽ tạo mã mời 6 ký tự duy nhất. Bạn gửi mã này cho Người cao tuổi để liên kết chung nhóm.'
              : 'Hãy nhập đúng mã mời 6 ký tự do Người thân (Quản lý) cung cấp để kết nối cùng nhóm gia đình.'}
          </p>
        </div>

        {user.role === 'A' ? (
          <div className="space-y-4">
            <div className="p-5 rounded-2xl bg-[#F1F5F9] border border-[#CBD5E1] flex items-center gap-4">
              <Users className="w-8 h-8 text-[#0B6B5E] shrink-0" aria-hidden="true" />
              <p className="text-base text-[#0F172A]">
                Sau khi tạo nhóm, mã mời 6 ký tự luôn hiển thị rõ ràng trong mục{' '}
                <strong>Gia đình</strong> để bạn xem lại bất cứ lúc nào.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="p-4 rounded-2xl border-2 border-[#B91C1C] bg-[#FEF2F2] text-[#991B1B] text-base font-semibold"
              >
                {error}
              </div>
            )}

            <button
              type="button"
              disabled={loading}
              onClick={handleCreateFamily}
              className="w-full min-h-[64px] rounded-2xl bg-[#0B6B5E] hover:bg-[#08554B] disabled:opacity-60 text-white text-xl font-bold transition-colors"
            >
              {loading ? 'Đang tạo nhóm...' : 'Tạo nhóm gia đình và lấy mã 6 ký tự'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleJoinFamily} className="space-y-5" noValidate>
            <div>
              <label
                htmlFor="family-code-input"
                className="block text-lg font-bold text-[#0F172A] mb-2"
              >
                Mã mời gia đình (6 ký tự)
              </label>
              <div className="relative">
                <KeyRound
                  className="w-6 h-6 text-[#64748B] absolute left-4 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id="family-code-input"
                  type="text"
                  inputMode="text"
                  autoCapitalize="characters"
                  maxLength={6}
                  value={codeInput}
                  onChange={(e) => setCodeInput(normalizeFamilyCode(e.target.value))}
                  placeholder="VD: AB23CD"
                  className="w-full min-h-[64px] pl-12 pr-4 rounded-2xl border-2 border-[#64748B] bg-white font-code text-2xl font-bold tracking-[0.25em] text-center text-[#0F172A] placeholder:tracking-normal placeholder:font-sans placeholder:text-[#64748B]"
                />
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="p-4 rounded-2xl border-2 border-[#B91C1C] bg-[#FEF2F2] text-[#991B1B] text-base font-semibold"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[64px] rounded-2xl bg-[#0B6B5E] hover:bg-[#08554B] disabled:opacity-60 text-white text-xl font-bold transition-colors"
            >
              {loading ? 'Đang kết nối...' : 'Tham gia nhóm gia đình'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
