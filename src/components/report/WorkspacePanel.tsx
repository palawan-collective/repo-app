"use client";

import { useState } from "react";
import Link from "next/link";
import type { LibraryEntry, Scan } from "@/db/schema";
import { useToast } from "@/components/Toast";
import { cn } from "@/lib/format";

export interface LibraryPatch {
  collection?: string | null;
  category?: string | null;
  tags?: string[];
  teamShared?: boolean;
  savedByName?: string | null;
  rating?: number | null;
  ourConcept?: string | null;
  ourChanges?: string | null;
  licenseMustKeep?: string | null;
  opportunities?: string | null;
}

const CATEGORY_SUGGESTIONS = [
  "Developer Tools",
  "Agents & Automation",
  "Booking & Hospitality",
  "E-commerce & Payments",
  "CMS & Content",
  "Data, Analytics & Search",
  "Communication & Messaging",
  "Infrastructure & DevOps",
  "Design & Media",
  "Business Operations",
];

const COLLECTION_SUGGESTIONS = ["MerQato Pipeline", "Client Candidates", "Reference Architecture", "Watchlist", "Palawan Tourism Stack"];

export function WorkspacePanel({
  scan,
  entry,
  saving,
  onSave,
}: {
  scan: Scan;
  entry: LibraryEntry | null;
  saving: boolean;
  onSave: (patch: LibraryPatch) => Promise<LibraryEntry | null>;
}) {
  const { notify } = useToast();
  const analysis = scan.analysis;
  const [collection, setCollection] = useState(entry?.collection ?? "MerQato Pipeline");
  const [category, setCategory] = useState(entry?.category ?? "");
  const [tagsText, setTagsText] = useState((entry?.tags ?? analysis?.keywords.slice(0, 4) ?? []).join(", "));
  const [savedByName, setSavedByName] = useState(entry?.savedByName ?? "MerQato team");
  const [rating, setRating] = useState(entry?.rating ?? 0);
  const [teamShared, setTeamShared] = useState(entry?.teamShared ?? true);
  const [ourConcept, setOurConcept] = useState(entry?.ourConcept ?? "");
  const [ourChanges, setOurChanges] = useState(entry?.ourChanges ?? "");
  const [licenseMustKeep, setLicenseMustKeep] = useState(entry?.licenseMustKeep ?? "");
  const [opportunities, setOpportunities] = useState(entry?.opportunities ?? "");

  const license = analysis?.license;
  const suggestedMustKeep = license
    ? [
        `Keep the ${license.spdxId ?? license.name} copyright and license notice in distributions.`,
        license.attributionText ?? "",
        ...license.obligations.slice(0, 3),
      ]
        .filter(Boolean)
        .join(" ")
    : "";
  const suggestedOpportunities = analysis?.productOpportunities.map((o) => `• ${o.title} — ${o.detail}`).join("\n") ?? "";

  async function save() {
    const tags = tagsText.split(",").map((t) => t.trim().replace(/^#/, "")).filter(Boolean);
    const saved = await onSave({
      collection: collection.trim() || null,
      category: category.trim() || null,
      tags,
      teamShared,
      savedByName: savedByName.trim() || null,
      rating: rating || null,
      ourConcept,
      ourChanges,
      licenseMustKeep,
      opportunities,
    });
    if (saved) notify("Repository workspace saved to the team library.");
  }

  return (
    <div className="space-y-7">
      {/* Library organization */}
      <section className="card p-7 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="eyebrow">Library organization</p>
            <h2 className="h-display mt-2 text-[28px] uppercase">Save, classify &amp; share</h2>
          </div>
          <span className={cn("chip", entry ? "chip-crimson" : "")}>{entry ? "✓ In library" : "Not saved yet"}</span>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <div>
            <label className="label" htmlFor="ws-collection">Collection</label>
            <input id="ws-collection" className="input" list="collection-suggestions" value={collection} onChange={(e) => setCollection(e.target.value)} placeholder="e.g. MerQato Pipeline" />
            <datalist id="collection-suggestions">{COLLECTION_SUGGESTIONS.map((c) => <option key={c} value={c} />)}</datalist>
          </div>
          <div>
            <label className="label" htmlFor="ws-category">Category</label>
            <input id="ws-category" className="input" list="category-suggestions" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Choose or type a category" />
            <datalist id="category-suggestions">{CATEGORY_SUGGESTIONS.map((c) => <option key={c} value={c} />)}</datalist>
          </div>
          <div className="md:col-span-2">
            <label className="label" htmlFor="ws-tags">Tags (comma separated)</label>
            <input id="ws-tags" className="input" value={tagsText} onChange={(e) => setTagsText(e.target.value)} placeholder="booking, agent, self-hosted, palawan…" />
          </div>
          <div>
            <label className="label" htmlFor="ws-by">Saved by</label>
            <input id="ws-by" className="input" value={savedByName} onChange={(e) => setSavedByName(e.target.value)} placeholder="Your name" />
          </div>
          <div>
            <span className="label">Team rating</span>
            <div className="flex h-[46px] items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button key={star} type="button" onClick={() => setRating(star === rating ? 0 : star)} aria-label={`Rate ${star} star${star > 1 ? "s" : ""}`} className="rounded-md p-1 transition hover:scale-110">
                  <svg width="26" height="26" viewBox="0 0 24 24" fill={star <= rating ? "#CD7C32" : "none"} stroke={star <= rating ? "#CD7C32" : "var(--line-strong)"} strokeWidth="1.8" strokeLinejoin="round">
                    <path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1L12 2Z" />
                  </svg>
                </button>
              ))}
              {rating > 0 && <span className="ml-2 text-[12px] font-bold text-muted">{rating}/5</span>}
            </div>
          </div>
        </div>

        <label className="mt-5 flex cursor-pointer items-center gap-3 rounded-xl border border-line bg-paper/55 p-4 dark:bg-white/[0.03]">
          <input type="checkbox" checked={teamShared} onChange={(e) => setTeamShared(e.target.checked)} className="h-5 w-5 shrink-0 accent-[#B60212]" />
          <span>
            <span className="block text-[13.5px] font-extrabold text-ink">Share with the MerQato team library</span>
            <span className="block text-[12px] text-muted">When on, this saved report appears in the shared Library for everyone on the studio.</span>
          </span>
        </label>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button type="button" onClick={save} disabled={saving} className="btn-primary">
            {saving ? "Saving…" : entry ? "Update library entry" : "Save to library"}
          </button>
          <Link href="/library" className="btn-ghost">Open team library</Link>
        </div>
      </section>

      {/* Our development workspace */}
      <section className="card p-7 sm:p-8">
        <p className="eyebrow">Our branding &amp; development workspace</p>
        <h2 className="h-display mt-2 text-[28px] uppercase">How we make it <span className="serif-accent normal-case text-crimson">our own</span></h2>
        <p className="mt-2 text-[13.5px] text-muted">Private team notes attached to this repository. For the studio-wide brand identity (name, logo, domain, colors), visit the <Link href="/branding" className="font-extrabold text-crimson underline-offset-2 hover:underline">Our Branding workspace</Link>.</p>

        <div className="mt-7 space-y-6">
          <WorkspaceField
            label="How we could make it our own"
            hint="Productize, package, host, localize or combine it with MerQato services."
            value={ourConcept}
            onChange={setOurConcept}
            rows={4}
            placeholder="e.g. Rebrand as a Palawan tour-operator booking console; host on our VPS; bundle setup, GCash/Maya payments and a care plan…"
          />
          <WorkspaceField
            label="What we would change or add"
            hint="Concrete modifications, missing features and integrations for our version."
            value={ourChanges}
            onChange={setOurChanges}
            rows={4}
            placeholder="e.g. Add multi-tenant accounts, guest SMS reminders, GCash checkout, Filipino/Chinese localization, branded email templates…"
          />

          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <label className="!mb-0 label" htmlFor="ws-license">What must remain because of license obligations</label>
              {suggestedMustKeep && (
                <button type="button" onClick={() => setLicenseMustKeep(suggestedMustKeep)} className="btn-subtle !py-1 text-[11.5px] text-crimson">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M12 2v4M12 18v4M2 12h4M18 12h4" strokeLinecap="round" /></svg>
                  Fill from license brief
                </button>
              )}
            </div>
            <textarea id="ws-license" className="input min-h-[110px] resize-y leading-[1.7]" value={licenseMustKeep} onChange={(e) => setLicenseMustKeep(e.target.value)} placeholder="Copyright notices, LICENSE/NOTICE files, attribution screens, source-disclosure duties, trademark removal…" />
            {license && (
              <p className="mt-2 text-[11.5px] font-bold text-muted">
                Detected: <span className="text-crimson">{license.name}</span> · {license.whiteLabelLegal.summary.slice(0, 180)}…
              </p>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <label className="!mb-0 label" htmlFor="ws-opps">Potential product or service opportunities</label>
              {suggestedOpportunities && (
                <button type="button" onClick={() => setOpportunities(suggestedOpportunities)} className="btn-subtle !py-1 text-[11.5px] text-crimson">
                  Suggest from analysis
                </button>
              )}
            </div>
            <textarea id="ws-opps" className="input min-h-[130px] resize-y leading-[1.7]" value={opportunities} onChange={(e) => setOpportunities(e.target.value)} placeholder="Products, services, retainers, vertical packages and partnerships this repository enables…" />
          </div>
        </div>

        <div className="mt-7 flex flex-wrap items-center gap-3 border-t border-line pt-6">
          <button type="button" onClick={save} disabled={saving} className="btn-primary">
            {saving ? "Saving…" : "Save all workspace notes"}
          </button>
          <Link href="/branding" className="btn-ghost">Open Our Branding studio</Link>
        </div>
      </section>
    </div>
  );
}

function WorkspaceField({ label, hint, value, onChange, rows = 3, placeholder }: { label: string; hint?: string; value: string; onChange: (v: string) => void; rows?: number; placeholder?: string }) {
  return (
    <div>
      <label className="label" htmlFor={`f-${label.slice(0, 12)}`}>{label}</label>
      {hint && <p className="-mt-0.5 mb-1.5 text-[11.5px] font-semibold text-muted">{hint}</p>}
      <textarea id={`f-${label.slice(0, 12)}`} className="input resize-y leading-[1.7]" rows={rows} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </div>
  );
}
