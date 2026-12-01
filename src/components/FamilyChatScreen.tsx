import React, { useEffect, useRef, useState } from 'react';
import { BellRing, Check, Copy, Send } from 'lucide-react';
import type { FamilyGroup, FamilyMessage, PublicUser } from '../types';
import { api } from '../services/api';
import {
  formatRoleLabel,
  formatTimeVi,
  getDisplayName,
  parseMessageSegments,
} from '../utils/appLogic';

interface FamilyChatScreenProps {
  token: string;
  user: PublicUser;
  family: FamilyGroup;
  messages: FamilyMessage[];
  onMessageSent: (message: FamilyMessage) => void;
}

export function FamilyChatScreen({
  token,
  user,
  family,
  messages,
  onMessageSent,
}: FamilyChatScreenProps) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(family.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const handleSend = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    setError(null);
    setSending(true);
    try {
      const result = await api.sendFamilyMessage(token, trimmed);
      onMessageSent(result.message);
      setText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gửi tin nhắn.');
    } finally {
      setSending(false);
    }
  };

  return (
    <main className="max-w-4xl mx-auto px-4 py-5 sm:px-6 flex flex-col gap-5 min-h-[calc(100vh-64px)]">
      {/* Family Invite Code & Members Header */}
      <section className="bg-white border-2 border-[#CBD5E1] rounded-3xl p-5 space-y-3 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-base font-semibold text-[#334155]">Mã mời gia đình (6 ký tự)</p>
            <p
              data-testid="family-invite-code"
              className="font-code text-3xl font-bold tracking-[0.2em] text-[#0B6B5E] mt-0.5"
            >
              {family.code}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyCode}
            className="min-h-[48px] px-5 rounded-2xl border-2 border-[#0F172A] bg-white hover:bg-[#F1F5F9] text-[#0F172A] text-base font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            {copied ? (
              <>
                <Check className="w-5 h-5 text-[#0B6B5E]" aria-hidden="true" />
                Đã sao chép
              </>
            ) : (
              <>
                <Copy className="w-5 h-5" aria-hidden="true" />
                Sao chép mã
              </>
            )}
          </button>
        </div>

        <div className="pt-2 border-t border-[#E2E8F0] text-base text-[#334155] [overflow-wrap:anywhere]">
          <span className="font-bold text-[#0F172A]">Thành viên ({family.members.length}): </span>
          {family.members.map((member, index) => (
            <span key={member.id}>
              {index > 0 && <span aria-hidden="true"> · </span>}
              <span>
                {getDisplayName(member.displayName, member.email)} ({formatRoleLabel(member.role)})
              </span>
            </span>
          ))}
        </div>
      </section>

      {/* Realtime Message Feed */}
      <section
        aria-label="Tin nhắn phòng chat gia đình"
        className="flex-1 bg-white border-2 border-[#CBD5E1] rounded-3xl p-4 sm:p-6 flex flex-col gap-4 min-h-[340px] max-h-[56vh] overflow-y-auto overflow-x-hidden"
      >
        {messages.length === 0 ? (
          <div className="m-auto text-center space-y-2 py-8">
            <p className="text-xl font-bold text-[#0F172A]">Chưa có tin nhắn nào</p>
            <p className="text-base text-[#475569]">
              Hãy gửi lời chào cho gia đình hoặc đặt sản phẩm sức khỏe để nhận thông báo tự động
              tại đây.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isOwn = msg.senderId === user.id;
            const friendlySender = getDisplayName(msg.senderName, msg.senderEmail);

            if (msg.kind === 'order_notification') {
              return (
                <div
                  key={msg.id}
                  data-testid="order-notification-msg"
                  className="rounded-2xl border-2 border-[#B45309] bg-[#FFFBEB] p-4 space-y-1.5 overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-2 text-sm font-bold text-[#92400E]">
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <BellRing className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">Thông báo đơn hàng tự động</span>
                    </span>
                    <span className="tabular-nums shrink-0">{formatTimeVi(msg.createdAt)}</span>
                  </div>
                  <p className="text-base sm:text-lg font-semibold text-[#0F172A] leading-relaxed [overflow-wrap:anywhere]">
                    {msg.text}
                  </p>
                </div>
              );
            }

            return (
              <div
                key={msg.id}
                className={`flex flex-col min-w-0 ${isOwn ? 'items-end' : 'items-start'}`}
              >
                <div className="text-sm text-[#475569] mb-1 px-1 [overflow-wrap:anywhere]">
                  <span className="font-semibold text-[#0F172A]">
                    {isOwn ? `Bạn (${friendlySender})` : friendlySender}
                  </span>
                  <span aria-hidden="true"> · </span>
                  <span>{formatRoleLabel(msg.senderRole)}</span>
                  <span aria-hidden="true"> · </span>
                  <span className="tabular-nums">{formatTimeVi(msg.createdAt)}</span>
                </div>
                <div
                  className={`max-w-[88%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-lg leading-relaxed [overflow-wrap:anywhere] ${
                    isOwn
                      ? 'bg-[#0B6B5E] text-white'
                      : 'bg-[#F1F5F9] text-[#0F172A] border border-[#CBD5E1]'
                  }`}
                >
                  {parseMessageSegments(msg.text).map((seg, idx) =>
                    seg.type === 'link' ? (
                      <a
                        key={`${seg.url}-${idx}`}
                        href={seg.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`underline font-bold break-all ${
                          isOwn ? 'text-white hover:text-[#CCFBF1]' : 'text-[#0369A1] hover:text-[#075985]'
                        }`}
                      >
                        {seg.label}
                      </a>
                    ) : (
                      <React.Fragment key={idx}>{seg.value}</React.Fragment>
                    ),
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </section>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl border-2 border-[#B91C1C] bg-[#FEF2F2] text-[#991B1B] text-base font-bold"
        >
          {error}
        </div>
      )}

      {/* Compose Message Bar */}
      <form onSubmit={handleSend} className="flex items-center gap-2.5 sm:gap-3 pb-4">
        <label htmlFor="family-chat-input" className="sr-only">
          Nhập tin nhắn cho gia đình
        </label>
        <input
          id="family-chat-input"
          type="text"
          maxLength={1000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Nhập tin nhắn gửi gia đình..."
          className="flex-1 min-w-0 min-h-[56px] px-4 rounded-2xl border-2 border-[#64748B] bg-white text-lg text-[#0F172A] placeholder:text-[#64748B]"
        />
        <button
          type="submit"
          disabled={sending || !text.trim()}
          className="min-h-[56px] px-5 sm:px-6 rounded-2xl bg-[#0B6B5E] hover:bg-[#08554B] disabled:bg-[#94A3B8] text-white text-lg font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <Send className="w-5 h-5" aria-hidden="true" />
          Gửi
        </button>
      </form>
    </main>
  );
}
