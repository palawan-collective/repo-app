"use client";

import { useRef, useState } from "react";
import { cn, formatDate } from "@/lib/format";

type Message = {
  id: string;
  role: string;
  content: string;
  images?: Array<{ dataUrl: string; caption?: string }>;
  createdAt: string | Date;
};

const SUGGESTED_QUESTIONS = [
  "What should we do first?",
  "What are the licensing risks we must handle?",
  "Which repo should we extend, and why?",
  "Turn the plan into a 1-page summary",
  "What could break in the merge?",
];

export function ChatBox({
  workstationId,
  messages,
  onSend,
}: {
  workstationId: string;
  messages: Message[];
  onSend: (payload: { message: string; images: Array<{ dataUrl: string; caption?: string }> }) => Promise<void>;
}) {
  const [input, setInput] = useState("");
  const [images, setImages] = useState<Array<{ dataUrl: string; caption?: string }>>([]);
  const [pending, setPending] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  function pickFiles(fileList: FileList | null) {
    if (!fileList) return;
    const files = Array.from(fileList).slice(0, 6 - images.length);
    files.forEach((file) => {
      if (!file.type.startsWith("image/") || file.size > 1_800_000) return;
      const reader = new FileReader();
      reader.onload = () => {
        setImages((prev) => [...prev, { dataUrl: String(reader.result), caption: file.name }].slice(0, 6));
      };
      reader.readAsDataURL(file);
    });
  }

  async function send(text?: string) {
    const message = (text ?? input).trim();
    if (!message || pending) return;
    if (!images.length && !message) return;
    if (images.length > 6) return;
    setPending(true);
    setInput("");
    const sentImages = images;
    setImages([]);
    try {
      await onSend({ message, images: sentImages });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-[12px] font-extrabold uppercase tracking-[0.2em] text-ink">Talk to the agent</h3>
        <span className="text-[10.5px] font-extrabold uppercase tracking-[0.16em] text-muted">{messages.length} messages</span>
      </div>

      {/* History */}
      <div className="code-scroll mt-4 max-h-[380px] space-y-3 overflow-y-auto pr-1">
        {messages.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line-strong p-6 text-center text-[12.5px] leading-relaxed text-muted">
            Nothing yet. Ask the agent about this report — which repo to extend, what's blocking the merge, what to do first — or pick a suggestion below.
          </p>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
              <div
                className={cn(
                  "max-w-[85%] rounded-2xl px-4 py-3 text-[13px] leading-[1.7]",
                  m.role === "user"
                    ? "bg-crimson text-white"
                    : "border border-line bg-paper-deep/60 text-ink-soft shadow-[var(--shadow-card)] dark:bg-white/[0.05]",
                )}
              >
                {m.images && m.images.length > 0 && (
                  <div className="mb-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {m.images.map((img, i) => (
                      <img key={i} src={img.dataUrl} alt={img.caption ?? `Image ${i + 1}`} className="max-h-36 w-full rounded-lg border border-white/20 object-cover" />
                    ))}
                  </div>
                )}
                <p className="whitespace-pre-wrap">{m.content}</p>
                <p className={cn("mt-1.5 text-[9.5px] font-extrabold uppercase tracking-[0.14em]", m.role === "user" ? "text-white/70" : "text-muted")}>
                  {m.role === "user" ? "You" : "Agent"} · {formatDate(m.createdAt)}
                </p>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Suggested questions */}
      <div className="mt-4 flex flex-wrap gap-1.5">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => send(q)}
            disabled={pending}
            className="chip cursor-pointer transition hover:border-crimson/40 hover:bg-crimson-soft hover:text-crimson"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Image attachments */}
      {images.length > 0 && (
        <p className="mt-3 rounded-xl border border-ochre/40 bg-ochre/10 px-4 py-3 text-[12px] font-semibold leading-[1.6] text-[#7c4a17] dark:text-[#e0a463]">
          Text-only models can&apos;t view images — the message will send but the reply will admit it can&apos;t see them. Pick a vision-capable free model (e.g. gemma) in Settings for image reviews.
        </p>
      )}
      {images.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {images.map((img, i) => (
            <span key={i} className="group relative inline-flex">
              <img src={img.dataUrl} alt="Attachment" className="h-16 w-16 rounded-lg border border-line object-cover" />
              <button
                type="button"
                onClick={() => setImages((prev) => prev.filter((_, j) => j !== i))}
                aria-label="Remove attachment"
                className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-crimson text-[10px] font-bold text-white shadow"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Composer */}
      <div className="mt-4 flex items-end gap-2">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          aria-label="Attach image"
          title="Attach image(s) — up to 6"
          className="btn-subtle !px-3 !py-2.5 hover:border-crimson hover:text-crimson"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></svg>
        </button>
        <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => pickFiles(e.target.files)} />
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
          placeholder="Ask about the report, make suggestions, or attach an image…"
          rows={1}
          className="input !min-h-[52px] flex-1 resize-y py-3 text-[13.5px]"
        />
        <button type="button" onClick={() => send()} disabled={pending || !input.trim()} className="btn-primary !px-5 !py-3 text-[13.5px] !min-h-[52px]">
          {pending ? (
            <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="4" /><path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" /></svg>
          ) : (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 14-7-5 14-3-6-6-1Z" /></svg>
          )}
        </button>
      </div>
      <p className="mt-2 text-[10.5px] font-semibold text-muted">Enter to send · Shift+Enter for a new line · images up to 1.8 MB each</p>
    </div>
  );
}
