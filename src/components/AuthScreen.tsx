import React, { useState } from 'react';
import { Eye, EyeOff, HeartHandshake, ShieldCheck, UserCheck } from 'lucide-react';
import type { UserRole } from '../types';
import { api, type AuthResponse } from '../services/api';

interface AuthScreenProps {
  onAuthSuccess: (result: AuthResponse) => void;
}

export function AuthScreen({ onAuthSuccess }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('A');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    const trimmedName = displayName.trim();
    if (mode === 'register' && !trimmedName) {
      setError('Vui lòng nhập Tên hiển thị (ví dụ: Mẹ, Bố, Con trai).');
      return;
    }
    if (!trimmedEmail) {
      setError('Vui lòng nhập địa chỉ email.');
      return;
    }
    if (password.length < 6) {
      setError('Mật khẩu cần có ít nhất 6 ký tự.');
      return;
    }

    setLoading(true);
    try {
      const result =
        mode === 'register'
          ? await api.register(trimmedEmail, password, role, trimmedName)
          : await api.login(trimmedEmail, password);
      onAuthSuccess(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đã có lỗi xảy ra. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#F7F9FA] text-[#0F172A] px-4 py-8 sm:px-6 lg:px-10 flex items-center justify-center">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <section className="lg:col-span-5 space-y-5">
          <div className="inline-flex items-center gap-3 text-[#0B6B5E]">
            <HeartHandshake className="w-9 h-9 shrink-0" aria-hidden="true" />
            <span className="text-xl font-bold tracking-tight">An Tâm Gia Đình</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold leading-tight text-[#0F172A] [text-wrap:balance]">
            Chăm sóc thực phẩm bảo vệ sức khỏe gia đình an tâm mỗi ngày
          </h1>

          <p className="text-lg text-[#334155] leading-relaxed">
            Thiết kế chữ lớn, độ tương phản cao, dễ thao tác trên điện thoại. Kết nối nhanh giữa
            Người thân và Người cao tuổi chỉ bằng mã mời 6 ký tự.
          </p>

          <div className="pt-2 space-y-3 border-t border-[#CBD5E1] text-base text-[#334155]">
            <p>
              <strong className="text-[#0F172A]">Người thân (Quản lý):</strong> Tạo mã mời 6 ký tự,
              kiểm tra nguồn gốc và duyệt yêu cầu đặt sản phẩm sức khỏe.
            </p>
            <p>
              <strong className="text-[#0F172A]">Người cao tuổi:</strong> Nhập mã mời để vào nhóm
              gia đình, chọn thực phẩm bảo vệ sức khỏe và trò chuyện cùng người thân.
            </p>
          </div>
        </section>

        <section className="lg:col-span-7 bg-white border-2 border-[#CBD5E1] rounded-3xl p-6 sm:p-8">
          <div
            role="tablist"
            aria-label="Chọn đăng nhập hoặc đăng ký"
            className="grid grid-cols-2 gap-2 p-1.5 bg-[#E2E8F0] rounded-2xl mb-6"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`min-h-[52px] rounded-xl text-lg font-bold transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-[#0B6B5E] text-white'
                  : 'text-[#0F172A] hover:bg-white/60'
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`min-h-[52px] rounded-xl text-lg font-bold transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-[#0B6B5E] text-white'
                  : 'text-[#0F172A] hover:bg-white/60'
              }`}
            >
              Đăng ký mới
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-display-name"
                  className="block text-lg font-bold text-[#0F172A] mb-2"
                >
                  Tên hiển thị
                </label>
                <input
                  id="auth-display-name"
                  type="text"
                  autoComplete="name"
                  required
                  maxLength={60}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Ví dụ: Mẹ, Bố, Con trai..."
                  className="w-full min-h-[56px] px-4 rounded-2xl border-2 border-[#64748B] bg-white text-lg text-[#0F172A] placeholder:text-[#64748B]"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-lg font-bold text-[#0F172A] mb-2">
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="vi-du@giadinh.vn"
                className="w-full min-h-[56px] px-4 rounded-2xl border-2 border-[#64748B] bg-white text-lg text-[#0F172A] placeholder:text-[#64748B]"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-lg font-bold text-[#0F172A] mb-2"
              >
                Mật khẩu
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Ít nhất 6 ký tự"
                  className="w-full min-h-[56px] pl-4 pr-14 rounded-2xl border-2 border-[#64748B] bg-white text-lg text-[#0F172A] placeholder:text-[#64748B]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#334155] hover:bg-[#F1F5F9]"
                >
                  {showPassword ? (
                    <EyeOff className="w-6 h-6" aria-hidden="true" />
                  ) : (
                    <Eye className="w-6 h-6" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {mode === 'register' && (
              <fieldset className="space-y-3 pt-1">
                <legend className="text-lg font-bold text-[#0F172A] mb-2">
                  Chọn vai trò trong gia đình
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={role === 'A'}
                    onClick={() => setRole('A')}
                    className={`min-h-[88px] p-4 rounded-2xl border-2 text-left transition-colors flex items-start gap-3 ${
                      role === 'A'
                        ? 'border-[#0B6B5E] bg-[#E6F4F1] text-[#0F172A]'
                        : 'border-[#CBD5E1] bg-white text-[#334155] hover:border-[#64748B]'
                    }`}
                  >
                    <ShieldCheck
                      className={`w-7 h-7 shrink-0 mt-0.5 ${
                        role === 'A' ? 'text-[#0B6B5E]' : 'text-[#64748B]'
                      }`}
                      aria-hidden="true"
                    />
                    <div>
                      <div className="text-lg font-bold text-[#0F172A]">Người thân (Quản lý)</div>
                      <div className="text-sm text-[#334155] mt-0.5">
                        Tạo mã mời và duyệt đơn sản phẩm
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={role === 'B'}
                    onClick={() => setRole('B')}
                    className={`min-h-[88px] p-4 rounded-2xl border-2 text-left transition-colors flex items-start gap-3 ${
                      role === 'B'
                        ? 'border-[#0B6B5E] bg-[#E6F4F1] text-[#0F172A]'
                        : 'border-[#CBD5E1] bg-white text-[#334155] hover:border-[#64748B]'
                    }`}
                  >
                    <UserCheck
                      className={`w-7 h-7 shrink-0 mt-0.5 ${
                        role === 'B' ? 'text-[#0B6B5E]' : 'text-[#64748B]'
                      }`}
                      aria-hidden="true"
                    />
                    <div>
                      <div className="text-lg font-bold text-[#0F172A]">Người cao tuổi</div>
                      <div className="text-sm text-[#334155] mt-0.5">
                        Nhập mã mời và gửi yêu cầu đặt hàng
                      </div>
                    </div>
                  </button>
                </div>
              </fieldset>
            )}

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
              className="w-full min-h-[60px] rounded-2xl bg-[#0B6B5E] hover:bg-[#08554B] active:scale-[0.99] disabled:opacity-60 text-white text-xl font-bold transition-all"
            >
              {loading
                ? 'Đang xử lý...'
                : mode === 'register'
                  ? 'Tạo tài khoản và tiếp tục'
                  : 'Đăng nhập'}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
