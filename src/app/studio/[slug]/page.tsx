import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { preload } from "react-dom";

import { CinematicHeader } from "@/components/home/cinematic-header";
import { HomeFooter } from "@/components/home/home-footer";
import { LayerView } from "@/components/studio/layers/layer-view";
import { LAYER_SQUARE, stillSizes } from "@/components/studio/layers/still-picture";
import { ProductDetails } from "@/components/studio/product/product-details";
import { PictureView } from "@/components/studio/product/picture-view";
import { ProductShops } from "@/components/studio/product/product-shops";
import { buildPageMetadata } from "@/lib/metadata";
import { buildBreadcrumbJsonLd, getBaseUrl } from "@/lib/seo";
import { STUDIO, studioProduct } from "@/lib/studio";
import { STUDIO_MODELS, stillSources } from "@/lib/studio-models";
import { studioPage, studioPath } from "@/lib/studio-rooms";

/**
 * /studio/<slug> — one product. A design opens with the part itself, which can be
 * turned and pulled apart into its layers (`LayerView`); art and printed goods open
 * with their picture.
 *
 * Fully static, one page for each product of `studio.json`. The rules of /studio hold
 * here too: no prices, no ratings, no claim of a printed test, every picture says what
 * it is, and every shop button is a listing the records have as live. For the same
 * reason there is no `Product` markup: it would need a price.
 */
export const dynamicParams = false;

export function generateStaticParams() {
  return STUDIO.products.map((p) => ({ slug: p.slug }));
}

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const product = studioProduct((await params).slug);
  if (!product) return {};
  const page = studioPage(product);
  return buildPageMetadata({
    title: page.title,
    description: page.description,
    path: studioPath(product.slug),
    ogTitle: product.name,
    image: { url: `/images/studio/${product.slug}/share.jpg`, width: 1200, height: 630, alt: `${product.name}: ${page.kind}`, type: "image/jpeg" },
  });
}

export default async function StudioProductPage({ params }: Params) {
  const product = studioProduct((await params).slug);
  if (!product) notFound();
  const model = STUDIO_MODELS[product.slug];
  const page = studioPage(product);
  const base = getBaseUrl();

  if (model) {
    const still = model.parts[0].still;
    const { src, srcSet } = stillSources(still);
    preload(src, { as: "image", imageSrcSet: srcSet, imageSizes: stillSizes(still, LAYER_SQUARE), fetchPriority: "high" });
  }

  const title = (
    <>
      <p className="text-ink-mid">
        <Link href={`/studio#${product.slug}`} className="inline-flex min-h-11 items-center underline decoration-1 underline-offset-[0.3em] hover:decoration-2">
          All objects
        </Link>
      </p>
      <h1 id="product-title" className="max-w-[16ch] text-balance font-serif text-[clamp(2.1rem,4.3vw,4rem)] font-semibold leading-[1.04] tracking-[-0.02em]">
        {product.name}
      </h1>
    </>
  );
  const rest = (
    <>
      <p className="max-w-[46ch] text-[1.1875rem] leading-[1.45]">{product.tagline}</p>
      <ProductShops product={product} className="mt-5" />
      {product.ledOnly && <p className="mt-4 font-bold">For LED candles only.</p>}
    </>
  );

  return (
    <div className="layer-page">
      <CinematicHeader active="studio" />
      <main id="main-content">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(
              buildBreadcrumbJsonLd(base, [
                { name: "Home", path: "/" },
                { name: "Studio", path: "/studio" },
                { name: product.name, path: studioPath(product.slug) },
              ]),
            ),
          }}
        />
        {model ? (
          <LayerView slug={product.slug} parts={model.parts} title={title}>
            {rest}
          </LayerView>
        ) : (
          <PictureView product={product} title={title}>
            {rest}
          </PictureView>
        )}
        <ProductDetails product={product} model={model} kind={page.kind} />
      </main>
      <HomeFooter />
    </div>
  );
}
