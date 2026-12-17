import { getBranding } from "@/lib/server-data";
import { BrandingWorkspace } from "@/components/BrandingWorkspace";

export const dynamic = "force-dynamic";
export const metadata = { title: "Our Branding Workspace" };

export default async function BrandingPage() {
  const branding = await getBranding();
  return (
    <div className="wrap py-12 lg:py-16">
      <div className="border-b border-line pb-9">
        <p className="eyebrow flex items-center gap-2.5">
          <span className="inline-block h-[3px] w-8 bg-crimson" />
          Our Branding · Development workspace
        </p>
        <h1 className="h-display mt-3 text-[40px] uppercase sm:text-[54px]">
          The brand we are <span className="serif-accent normal-case text-crimson">building toward</span>
        </h1>
        <p className="mt-4 max-w-3xl text-[15px] leading-[1.75] text-ink-soft">
          Record the proposed product name, logo, domain, palette, description and rebranding notes for the
          MerQato repository studio and the products we shape from saved open-source projects. This workspace is
          shared by the team and stays intentionally simple.
        </p>
      </div>
      <BrandingWorkspace initial={branding} />
    </div>
  );
}
