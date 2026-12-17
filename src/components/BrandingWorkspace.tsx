"use client";

import { useRef, useState } from "react";
import type { BrandColors, BrandingData } from "@/lib/types";
import { useToast } from "@/components/Toast";

const COLOR_FIELDS: Array<{ key: keyof BrandColors; label: string; hint: string }> = [
  { key: "paper", label: "Paper", hint: "Light background" },
  { key: "ink", label: "Ink", hint: "Primary text" },
  { key: "slate", label: "Slate", hint: "Dark surfaces" },
  { key: "crimson", label: "Crimson", hint: "Primary actions" },
  { key: "sand", label: "Sand", hint: "Editorial warmth" },
  { key: "ochre", label: "Ochre", hint: "Editorial accent" },
];

const FALLBACK: BrandingData = {
  productName: "RepoIntel",
  tagline: "GitHub Repository Intelligence & Opportunity Library",
  logoDataUrl: null,
  domain: "repointel.merqato.digital",
  colors: { paper: "#F7F2EA", ink: "#151719", slate: "#24292F", crimson: "#B60212", sand: "#E7CCB1", ochre: "#CD7C32" },
  description: "",
  rebrandingNotes: "",
};

export function BrandingWorkspace({ initial }: { initial: BrandingData }) {
  const { notify } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<BrandingData>(initial);
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof BrandingData>(key: K, value: BrandingData[K]) => setForm((f) => ({ ...f, [key]: value }));
  const setColor = (key: keyof BrandColors, value: string) => setForm((f) => ({ ...f, colors: { ...f.colors, [key]: value } }));

  function onLogoFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      notify("Choose an image file (PNG, JPG or SVG).", "error");
      return;
    }
    if (file.size > 1_200_000) {
      notify("Logo must be under ~1.2 MB so it can be stored with the workspace.", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => set("logoDataUrl", String(reader.result));
    reader.readAsDataURL(file);
  }

  async function save() {
    setSaving(true);
    try {
      const res = await fetch("/api/branding", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save branding.");
      setForm(data.branding);
      notify("Our Branding workspace saved for the team.");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Save failed.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-10 grid gap-7 lg:grid-cols-[1.15fr_0.85fr]">
      {/* Form */}
      <div className="space-y-7">
        <section className="card p-7 sm:p-8">
          <h2 className="text-[12px] font-extrabold uppercase tracking-[0.2em] text-crimson">Identity</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="brand-name">Proposed product name</label>
              <input id="brand-name" className="input" value={form.productName} onChange={(e) => set("productName", e.target.value)} placeholder="RepoIntel" />
            </div>
            <div>
              <label className="label" htmlFor="brand-domain">Domain</label>
              <input id="brand-domain" className="input" value={form.domain} onChange={(e) => set("domain", e.target.value)} placeholder="product.merqato.digital" />
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="brand-tagline">Tagline</label>
              <input id="brand-tagline" className="input" value={form.tagline} onChange={(e) => set("tagline", e.target.value)} placeholder="One-line promise" />
            </div>
            <div className="sm:col-span-2">
              <span className="label">Logo</span>
              <div className="flex flex-wrap items-center gap-4">
                <span className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl border border-line bg-paper-deep">
                  {form.logoDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={form.logoDataUrl} alt="Proposed logo" className="h-full w-full object-contain p-2" />
                  ) : (
                    <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">No logo</span>
                  )}
                </span>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => fileRef.current?.click()} className="btn-ghost !py-2.5 text-[13px]">Upload logo</button>
                  {form.logoDataUrl && (
                    <button type="button" onClick={() => set("logoDataUrl", null)} className="btn-subtle text-crimson">Remove</button>
                  )}
                  <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => onLogoFile(e.target.files?.[0])} />
                </div>
                <p className="w-full text-[11.5px] font-semibold text-muted">PNG/JPG/SVG up to ~1.2 MB, stored with the shared workspace. The previous studio symbol was removed — upload the studio logo to see it here.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="card p-7 sm:p-8">
          <h2 className="text-[12px] font-extrabold uppercase tracking-[0.2em] text-crimson">Palette — MerQato Digital guide</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {COLOR_FIELDS.map((f) => (
              <div key={f.key} className="rounded-xl border border-line p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor={`c-${f.key}`} className="text-[13px] font-extrabold text-ink">{f.label}</label>
                  <input id={`c-${f.key}`} type="color" value={form.colors[f.key]} onChange={(e) => setColor(f.key, e.target.value)} className="h-8 w-10 cursor-pointer rounded-md border border-line bg-surface p-0.5" />
                </div>
                <input className="mt-2 w-full rounded-lg border border-line bg-paper/70 px-2.5 py-1.5 font-mono text-[12px] font-bold uppercase text-ink outline-none focus:border-crimson dark:bg-white/5" value={form.colors[f.key]} onChange={(e) => setColor(f.key, e.target.value)} />
                <p className="mt-1 text-[10.5px] font-semibold text-muted">{f.hint}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="card p-7 sm:p-8">
          <h2 className="text-[12px] font-extrabold uppercase tracking-[0.2em] text-crimson">Description &amp; rebranding notes</h2>
          <label className="label mt-4" htmlFor="brand-desc">Product description</label>
          <textarea id="brand-desc" className="input min-h-[120px] resize-y leading-[1.75]" value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="What is this product, who is it for, and why does it matter to MerQato?" />
          <label className="label mt-5" htmlFor="brand-notes">Rebranding notes</label>
          <textarea id="brand-notes" className="input min-h-[150px] resize-y leading-[1.75]" value={form.rebrandingNotes} onChange={(e) => set("rebrandingNotes", e.target.value)} placeholder="Naming ideas, trademark checks, attribution screens required by licenses, domains to register, rollout plan…" />
        </section>

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={save} disabled={saving} className="btn-primary !px-8 !py-3.5 text-[15px]">{saving ? "Saving…" : "Save Our Branding"}</button>
          <button type="button" onClick={() => setForm(FALLBACK)} className="btn-ghost">Reset form to RepoIntel defaults</button>
        </div>
      </div>

      {/* Live preview */}
      <div className="lg:sticky lg:top-[92px] lg:self-start">
        <p className="label mb-3">Live brand preview</p>
        <div className="overflow-hidden rounded-[20px] border border-line-strong bg-surface shadow-[var(--shadow-lift)]">
          <div className="flex items-center gap-2 border-b border-line bg-surface-2/70 px-4 py-3">
            <span className="h-3 w-3 rounded-full bg-[#e06a5f]" />
            <span className="h-3 w-3 rounded-full bg-ochre" />
            <span className="h-3 w-3 rounded-full bg-[#7a9b6d]" />
            <span className="ml-2 truncate rounded-md bg-surface px-3 py-1 font-mono text-[10.5px] font-bold text-muted">https://{form.domain || "your.domain"}</span>
          </div>
          <div className="p-7" style={{ background: `linear-gradient(160deg, ${form.colors.paper} 0%, color-mix(in srgb, ${form.colors.sand} 45%, ${form.colors.paper}) 100%)` }}>
            <div className="flex items-center gap-3">
              {form.logoDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={form.logoDataUrl} alt="logo preview" className="h-12 w-12 rounded-xl border border-black/10 object-contain bg-white/60 p-1" />
              ) : (
                <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-dashed border-black/25 text-[9px] font-extrabold uppercase tracking-[0.14em] text-black/35">No logo</span>
              )}
              <div>
                <p className="font-display text-[28px] font-bold leading-none" style={{ color: form.colors.ink }}>{form.productName || "Product Name"}</p>
                <p className="mt-1 text-[9px] font-extrabold uppercase tracking-[0.28em]" style={{ color: form.colors.ink, opacity: 0.6 }}>MerQato Digital Studio</p>
              </div>
            </div>
            <p className="mt-5 font-editorial text-[19px] italic leading-snug" style={{ color: form.colors.crimson }}>{form.tagline || "Your editorial tagline goes here."}</p>
            <p className="mt-4 line-clamp-4 text-[12.5px] leading-[1.7]" style={{ color: form.colors.ink, opacity: 0.75 }}>{form.description || "The product description will appear here — a concise, editorial explanation of who it serves and the outcome it delivers."}</p>
            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <span className="rounded-xl px-5 py-2.5 text-[13px] font-bold text-white" style={{ background: form.colors.crimson }}>Primary action</span>
              <span className="rounded-xl border px-5 py-2.5 text-[13px] font-bold" style={{ borderColor: form.colors.ink + "55", color: form.colors.ink }}>Secondary</span>
            </div>
            <div className="mt-6 flex gap-1.5">
              {COLOR_FIELDS.map((f) => (
                <span key={f.key} className="h-7 flex-1 rounded-md ring-1 ring-black/10" style={{ background: form.colors[f.key] }} title={f.label} />
              ))}
            </div>
          </div>
        </div>
        <p className="mt-3 text-[11.5px] font-semibold leading-relaxed text-muted">Preview uses your recorded palette directly; the RepoIntel application interface itself follows the MerQato brand guide (paper, ink, slate, crimson, sand, ochre) with remembered dark mode.</p>
      </div>
    </div>
  );
}
