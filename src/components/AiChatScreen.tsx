import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  ExternalLink,
  HeartPulse,
  Mic,
  MicOff,
  Send,
  ShieldCheck,
  ShoppingCart,
} from 'lucide-react';
import type { AiChatMessage, Medicine } from '../types';
import { api } from '../services/api';
import {
  formatTimeVi,
  formatVnd,
  isSafeExternalHttpsUrl,
  parseMessageSegments,
} from '../utils/appLogic';

interface AiChatScreenProps {
  token: string;
  onOpenCart: () => void;
}

interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: {
      [index: number]: {
        transcript: string;
      };
    };
  };
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

const SAMPLE_QUESTIONS = [
  'Bác hay bị đau mỏi khớp gối, cháu tư vấn giúp bác nhé',
  'Sữa dinh dưỡng người lớn tuổi hãng nào, giá bao nhiêu?',
  'Bác hay mỏi mắt, khô mắt có sản phẩm nào hỗ trợ không?',
];

function RenderLinkedText({ text, isUser }: { text: string; isUser: boolean }) {
  const segments = parseMessageSegments(text);
  return (
    <>
      {segments.map((seg, idx) =>
        seg.type === 'link' ? (
          <a
            key={`${seg.url}-${idx}`}
            href={seg.url}
            target="_blank"
            rel="noopener noreferrer"
            className={`underline font-bold break-all transition-colors ${
              isUser
                ? 'text-white hover:text-[#CCFBF1]'
                : 'text-[#0369A1] hover:text-[#075985]'
            }`}
          >
            {seg.label}
          </a>
        ) : (
          <React.Fragment key={idx}>{seg.value}</React.Fragment>
        ),
      )}
    </>
  );
}

function MatchedProductCard({
  product,
  onOpenCart,
}: {
  product: Medicine;
  onOpenCart: () => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const safeUrl = isSafeExternalHttpsUrl(product.pharmacyUrl) ? product.pharmacyUrl : null;

  return (
    <div
      data-testid="ai-matched-product-card"
      className="mt-2.5 w-full max-w-[92%] sm:max-w-[78%] rounded-2xl border-2 border-[#0B6B5E] bg-white p-4 space-y-3.5 overflow-hidden"
    >
      <div className="flex items-start gap-3.5">
        {imgFailed || !product.image ? (
          <div className="w-20 h-20 rounded-xl bg-[#E6F4F1] border border-[#CBD5E1] flex items-center justify-center shrink-0 text-[#0B6B5E]">
            <HeartPulse className="w-8 h-8" aria-hidden="true" />
          </div>
        ) : (
          <img
            src={product.image}
            alt={product.name}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-20 h-20 rounded-xl object-cover border border-[#CBD5E1] bg-[#F1F5F9] shrink-0"
          />
        )}

        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="text-lg font-bold text-[#0F172A] leading-snug">{product.name}</h3>
          <p className="text-sm text-[#475569]">
            {product.brand} · Xuất xứ: {product.origin}
          </p>
          <p className="text-xl font-bold text-[#0B6B5E] tabular-nums">
            {formatVnd(product.price)}
          </p>
          <p className="text-sm font-bold text-[#065F46] inline-flex items-center gap-1.5 flex-wrap">
            <ShieldCheck className="w-4 h-4 shrink-0 text-[#0B6B5E]" aria-hidden="true" />
            <span>✓ Đã xác minh chính hãng · {product.pharmacyName}</span>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {safeUrl && (
          <a
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[52px] px-4 py-2.5 rounded-xl bg-[#0B6B5E] hover:bg-[#08554B] text-white text-base font-bold inline-flex items-center justify-center gap-2 text-center transition-colors"
          >
            <span>Xem chi tiết tại {product.pharmacyName} ↗</span>
            <ExternalLink className="w-4 h-4 shrink-0 hidden sm:inline" aria-hidden="true" />
          </a>
        )}
        <button
          type="button"
          onClick={onOpenCart}
          className="min-h-[52px] px-4 py-2.5 rounded-xl border-2 border-[#0F172A] bg-white hover:bg-[#F1F5F9] text-[#0F172A] text-base font-bold inline-flex items-center justify-center gap-2 text-center transition-colors"
        >
          <ShoppingCart className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>Xem trong Giỏ hàng</span>
        </button>
      </div>
    </div>
  );
}

export function AiChatScreen({ token, onOpenCart }: AiChatScreenProps) {
  const [messages, setMessages] = useState<AiChatMessage[]>([
    {
      id: 'welcome-ai',
      role: 'assistant',
      content:
        'Dạ cháu chào Bác ạ! Cháu là Trợ lý Sức khỏe AI, luôn sẵn sàng lắng nghe và giải đáp nhẹ nhàng cho Bác về các thực phẩm chức năng chính hãng trên hệ thống. Bác cứ gõ hoặc bấm nút Micro để nói với cháu nhé!',
      createdAt: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, loading]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore cleanup error
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  const toggleVoiceInput = () => {
    setVoiceNotice(null);

    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        setIsListening(false);
      }
      return;
    }

    const SpeechRecognitionCtor =
      typeof window !== 'undefined'
        ? window.SpeechRecognition || window.webkitSpeechRecognition
        : undefined;

    if (!SpeechRecognitionCtor) {
      setVoiceNotice(
        'Trình duyệt hiện tại chưa hỗ trợ nhập bằng giọng nói. Bác có thể gõ câu hỏi hoặc bấm vào câu hỏi gợi ý ở trên ạ.',
      );
      return;
    }

    try {
      const recognition = new SpeechRecognitionCtor();
      recognition.lang = 'vi-VN';
      recognition.continuous = false;
      recognition.interimResults = true;

      recognition.onstart = () => {
        setIsListening(true);
        setVoiceNotice(null);
      };

      recognition.onresult = (event) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i += 1) {
          const item = event.results[i]?.[0]?.transcript;
          if (item) combined += item;
        }
        if (combined.trim()) {
          setInput(combined.trim());
        }
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        if (event?.error === 'not-allowed' || event?.error === 'service-not-allowed') {
          setVoiceNotice(
            'Chưa có quyền dùng micro. Bác hãy cho phép micro trên trình duyệt hoặc gõ câu hỏi trực tiếp nhé.',
          );
        } else if (event?.error === 'no-speech') {
          setVoiceNotice('Cháu chưa nghe thấy giọng nói. Bác bấm lại nút Micro rồi nói chậm rãi ạ.');
        } else {
          setVoiceNotice(
            'Không thể nhận diện giọng nói lúc này. Bác vui lòng thử lại hoặc gõ câu hỏi ạ.',
          );
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceNotice('Không thể bật micro trên thiết bị này. Bác vui lòng gõ câu hỏi giúp cháu ạ.');
    }
  };

  const sendQuestion = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || loading) return;

    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        setIsListening(false);
      }
    }

    setError(null);
    setVoiceNotice(null);
    const userMsg: AiChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: question,
      createdAt: new Date().toISOString(),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');
    setLoading(true);

    try {
      const apiHistory = nextMessages
        .filter((m) => m.id !== 'welcome-ai')
        .map((m) => ({ role: m.role, content: m.content }));
      const result = await api.sendAiChat(token, apiHistory);
      const replyMsg: AiChatMessage = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        content: result.reply,
        matchedProduct: result.matchedProduct ?? null,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, replyMsg]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể nhận câu trả lời từ AI lúc này.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void sendQuestion(input);
  };

  return (
    <main className="max-w-4xl mx-auto px-4 py-5 sm:px-6 flex flex-col gap-5 min-h-[calc(100vh-64px)]">
      <section className="bg-white border-2 border-[#CBD5E1] rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-3">
          <Bot className="w-7 h-7 text-[#0B6B5E] shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A]">
              Trợ lý tra cứu sản phẩm sức khỏe
            </h1>
            <p className="text-sm sm:text-base text-[#475569]">
              Giải đáp tự nhiên về hãng, xuất xứ, dinh dưỡng và cách dùng sản phẩm · Không chẩn
              đoán hay kê đơn
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          {SAMPLE_QUESTIONS.map((sample) => (
            <button
              key={sample}
              type="button"
              disabled={loading}
              onClick={() => void sendQuestion(sample)}
              className="min-h-[44px] px-4 py-2 rounded-2xl border-2 border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#0B6B5E] hover:bg-[#E6F4F1] text-base font-semibold text-[#0F172A] text-left transition-colors"
            >
              {sample}
            </button>
          ))}
        </div>
      </section>

      <section
        aria-label="Cuộc trò chuyện với AI"
        className="flex-1 bg-white border-2 border-[#CBD5E1] rounded-3xl p-4 sm:p-6 flex flex-col gap-4 min-h-[300px] max-h-[54vh] overflow-y-auto overflow-x-hidden"
      >
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`flex flex-col min-w-0 ${isUser ? 'items-end' : 'items-start'}`}
            >
              <div className="text-sm text-[#475569] mb-1 px-1">
                <span className="font-semibold text-[#0F172A]">
                  {isUser ? 'Bác' : 'Trợ lý sản phẩm AI'}
                </span>
                <span aria-hidden="true"> · </span>
                <span className="tabular-nums">{formatTimeVi(msg.createdAt)}</span>
              </div>
              <div
                className={`max-w-[92%] sm:max-w-[78%] rounded-2xl px-4 py-3.5 text-lg leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere] ${
                  isUser
                    ? 'bg-[#0B6B5E] text-white'
                    : 'bg-[#F1F5F9] text-[#0F172A] border border-[#CBD5E1]'
                }`}
              >
                <RenderLinkedText text={msg.content} isUser={isUser} />
              </div>

              {!isUser && msg.matchedProduct && (
                <MatchedProductCard product={msg.matchedProduct} onOpenCart={onOpenCart} />
              )}
            </div>
          );
        })}

        {loading && (
          <div className="self-start rounded-2xl bg-[#F1F5F9] border border-[#CBD5E1] px-4 py-3 text-base font-semibold text-[#334155]">
            Cháu đang xem thông tin sản phẩm cho Bác...
          </div>
        )}
        <div ref={bottomRef} />
      </section>

      {isListening && (
        <div
          role="status"
          aria-live="polite"
          className="p-3.5 rounded-2xl border-2 border-[#0B6B5E] bg-[#E6F4F1] text-[#08554B] text-base font-bold flex items-center justify-between gap-3"
        >
          <span>Đang nghe... Bác hãy nói câu hỏi bằng tiếng Việt ạ.</span>
          <button
            type="button"
            onClick={toggleVoiceInput}
            className="min-h-[40px] px-3 rounded-xl bg-[#0B6B5E] text-white text-sm font-bold whitespace-nowrap shrink-0"
          >
            Dừng nghe
          </button>
        </div>
      )}

      {voiceNotice && (
        <div
          role="status"
          className="p-3.5 rounded-2xl border border-[#CBD5E1] bg-[#F8FAFC] text-[#334155] text-base font-medium"
        >
          {voiceNotice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="p-4 rounded-2xl border-2 border-[#B91C1C] bg-[#FEF2F2] text-[#991B1B] text-base font-bold"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex items-center gap-2 sm:gap-3 pb-4">
        <label htmlFor="ai-chat-input" className="sr-only">
          Nhập câu hỏi về thực phẩm bảo vệ sức khỏe
        </label>
        <input
          id="ai-chat-input"
          type="text"
          maxLength={1000}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Hỏi hãng, thành phần, cách dùng sản phẩm..."
          className="flex-1 min-w-0 min-h-[56px] px-4 rounded-2xl border-2 border-[#64748B] bg-white text-lg text-[#0F172A] placeholder:text-[#64748B]"
        />
        <button
          type="button"
          onClick={toggleVoiceInput}
          disabled={loading}
          aria-pressed={isListening}
          aria-label={isListening ? 'Dừng ghi âm giọng nói' : 'Nói bằng giọng tiếng Việt'}
          className={`min-h-[56px] min-w-[56px] px-3.5 rounded-2xl border-2 font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
            isListening
              ? 'border-[#B91C1C] bg-[#B91C1C] text-white hover:bg-[#991B1B]'
              : 'border-[#0B6B5E] bg-white text-[#0B6B5E] hover:bg-[#E6F4F1]'
          }`}
        >
          {isListening ? (
            <MicOff className="w-6 h-6 shrink-0" aria-hidden="true" />
          ) : (
            <Mic className="w-6 h-6 shrink-0" aria-hidden="true" />
          )}
          <span className="hidden sm:inline text-base">
            {isListening ? 'Đang nghe...' : 'Nói'}
          </span>
        </button>
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="min-h-[56px] px-4 sm:px-6 rounded-2xl bg-[#0B6B5E] hover:bg-[#08554B] disabled:bg-[#94A3B8] text-white text-lg font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <Send className="w-5 h-5" aria-hidden="true" />
          Gửi
        </button>
      </form>
    </main>
  );
}
