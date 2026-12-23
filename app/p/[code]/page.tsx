import type { Metadata } from "next";
import Link from "next/link";
import { supabaseConfigured } from "@/lib/supabase";
import { supabaseServer } from "@/lib/supabase-server";
import { currentSeller } from "@/lib/auth";
import { T } from "@/lib/db";
import { rupees, categoryLabel } from "@/lib/constants";
import type { ExtraCategory, Product } from "@/lib/types";
import ShopClient from "@/components/ShopClient";
import ProductTopBar from "@/components/ProductTopBar";
import ProductGallery from "@/components/ProductGallery";
import RelatedProducts from "@/components/RelatedProducts";
import { Footer } from "@/components/Footer";
import ShareButton from "@/components/ShareButton";
import SellerBar from "@/components/SellerBar";
import { STORE_NAME, STORE_URL } from "@/lib/seo";

export const dynamic = "force-dynamic";

const shopName = process.env.NEXT_PUBLIC_SHOP_NAME || "India Recycle";

async function getProduct(code: string): Promise<Product | null> {
  if (!supabaseConfigured()) return null;
  const supabase = await supabaseServer();
  const { data } = await supabase
    .from(T.products)
    .select("*")
    .eq("code", code.toUpperCase())
    .maybeSingle();
  return (data as Product) || null;
}

async function getRelated(
  currentId: string,
  category: string,
  size: string | null
): Promise<Product[]> {
  if (!supabaseConfigured()) return [];
  const supabase = await supabaseServer();
  // Pull a wider pool than we show so we can prefer same-size / give-away items
  // even when they are not the very newest additions.
  const { data } = await supabase
    .from(T.products)
    .select("*")
    .eq("category", category)
    .eq("is_active", true)
    .gt("stock", 0)
    .neq("id", currentId)
    .order("created_at", { ascending: false })
    .limit(30);
  const pool = (data as Product[]) || [];
  const target = (size || "").trim().toLowerCase();
  // Ranking: give-aways first, then products in the same size as the opened one,
  // then the rest. Array.sort is stable, so the query's newest-first order is
  // preserved within each group. If nothing matches the size, other sizes still
  // show (they just rank after any same-size items).
  const ranked = [...pool].sort((a, b) => {
    const giveaway = Number(!!b.giveaway) - Number(!!a.giveaway);
    if (giveaway !== 0) return giveaway;
    if (target) {
      const sameA = (a.size || "").trim().toLowerCase() === target ? 0 : 1;
      const sameB = (b.size || "").trim().toLowerCase() === target ? 0 : 1;
      if (sameA !== sameB) return sameA - sameB;
    }
    return 0;
  });
  return ranked.slice(0, 6);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code } = await params;
  const p = await getProduct(code);
  if (!p) return { title: { absolute: STORE_NAME }, robots: { index: false, follow: true } };
  const desc = `${p.giveaway ? "Give away (Free)" : rupees(p.price)} · ${categoryLabel(p.category)}`;
  // What WhatsApp, Instagram etc. show on the card when the link is shared.
  const shareTitle = `${p.name} - ${p.giveaway ? "Free" : rupees(p.price)}`;
  const images = p.image_url ? [{ url: p.image_url, alt: p.name }] : [];
  return {
    title: { absolute: `${p.name} · ${STORE_NAME}` },
    description: desc,
    alternates: { canonical: `/p/${encodeURIComponent(p.code)}` },
    openGraph: {
      type: "website",
      siteName: STORE_NAME,
      url: `/p/${encodeURIComponent(p.code)}`,
      title: shareTitle,
      description: desc,
      images,
    },
    twitter: { card: "summary_large_image", title: shareTitle, description: desc, images },
  };
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const [p, seller] = await Promise.all([getProduct(code), currentSeller()]);
  const related = p ? await getRelated(p.id, p.category, p.size) : [];

  // Settings are read for every visitor, not just the seller: a custom category
  // needs its label here too, or the "More from …" heading shows the slug id.
  let subcats: Record<string, string[]> = {};
  let extraCats: ExtraCategory[] = [];
  if (supabaseConfigured()) {
    const supabase = await supabaseServer();
    const { data: row } = await supabase
      .from("snapsell_settings")
      .select("subcats, extra_categories")
      .eq("id", 1)
      .single();
    if (row?.subcats && typeof row.subcats === "object") subcats = row.subcats as Record<string, string[]>;
    if (Array.isArray(row?.extra_categories)) extraCats = row.extra_categories as ExtraCategory[];
  }

  // Product schema so listings can surface with price and availability.
  // Only emitted for a real, buyable product.
  const productJsonLd = p
    ? {
        "@context": "https://schema.org",
        "@type": "Product",
        name: p.name,
        sku: p.code,
        description: p.description || `${categoryLabel(p.category)} from ${STORE_NAME}.`,
        image: p.image_url ? [p.image_url, ...(p.images || [])].filter(Boolean) : undefined,
        category: categoryLabel(p.category),
        color: p.color || undefined,
        size: p.size || undefined,
        // Thrifted stock is second-hand by definition.
        itemCondition: "https://schema.org/UsedCondition",
        offers: {
          "@type": "Offer",
          url: `${STORE_URL}/p/${encodeURIComponent(p.code)}`,
          priceCurrency: "INR",
          price: p.giveaway ? 0 : p.price,
          availability:
            p.stock > 0 && p.is_active
              ? "https://schema.org/InStock"
              : "https://schema.org/OutOfStock",
          itemCondition: "https://schema.org/UsedCondition",
          seller: { "@type": "Organization", name: STORE_NAME, url: STORE_URL },
        },
      }
    : null;

  return (
    <main className="min-h-screen">
      {productJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
        />
      )}
      {/* Product codes are for staff only; shoppers never see them. */}
      <ProductTopBar code={seller ? p?.code : undefined} />

      {!p ? (
        <div className="mx-auto max-w-md px-4 py-24 text-center text-neutral-500">
          <p className="text-lg">Product not found.</p>
          <Link href="/" className="mt-3 inline-block text-brand underline">
            Go to shop
          </Link>
        </div>
      ) : (
        <div className="mx-auto max-w-2xl px-4 py-6">
          <ProductGallery images={p.images?.length ? p.images : p.image_url ? [p.image_url] : []} name={p.name} />
          <div className="mt-4 flex items-start justify-between gap-3">
            <h1 className="min-w-0 break-words text-2xl font-semibold">{p.name}</h1>
            <ShareButton code={p.code} title={p.name} />
          </div>
          <p className="mt-1 text-neutral-500">
            {[p.size, p.color, p.subcategory].filter(Boolean).join(" · ")}
            {p.size || p.color || p.subcategory ? " · " : ""}
            {p.giveaway ? (
              <span className="font-semibold text-emerald-700">Give away · Free</span>
            ) : (
              <>
                <span className="font-semibold text-ink">{rupees(p.price)}</span>
                {p.mrp > p.price ? <span className="ml-1 line-through">{rupees(p.mrp)}</span> : null}
              </>
            )}
          </p>
          {p.description ? (
            <p className="mt-3 whitespace-pre-wrap text-neutral-700">{p.description}</p>
          ) : null}

          {p.stock <= 0 ? (
            <>
              <p className="mt-5 rounded-xl bg-red-50 p-4 text-center font-medium text-red-700">Sold out</p>
              <Link href="/" className="mt-4 block text-center text-brand underline">
                See other products
              </Link>
            </>
          ) : (
            <div className="mt-6">
              <ShopClient products={[p]} shopName={shopName} detail />
            </div>
          )}

          <RelatedProducts products={related} category={p.category} extraCats={extraCats} />
        </div>
      )}

      <div className="mx-auto mt-12 max-w-2xl px-4">
        <Footer />
      </div>

      {seller && p && <SellerBar product={p} subcats={subcats} extraCats={extraCats} />}
    </main>
  );
}

