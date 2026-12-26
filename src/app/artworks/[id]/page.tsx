import { supabase } from "@/lib/supabase";
import { notFound } from "next/navigation";
import Zoom from "@/components/modules/artworks/zoom";
import Link from "next/link";
import { Truck, MessagesSquare, Star } from "lucide-react";
import ArtworkCard from "@/components/modules/artworks/artworkcard";
import Artworkcomment from "@/components/modules/artworks/artworkcomment";
import BuyNowButton from "@/components/modules/artworks/buynowbtn";
import LikeCount from "@/components/modules/artworks/likecount";
import FavoriteButton from "@/components/modules/customer/wishlist";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function ArtworkDetailPage({ params }: PageProps) {
  const { id } = await params;

  const { data: artwork, error } = await supabase
    .from("artwork")
    .select(`*,
      medium(medium_name),
      artist (
        first_name,
        last_name
      )
    `)
    .eq("art_id", id)
    .single();

  if (error || !artwork) {
    notFound();
  }

  // 1. Aggregated rating summary from public view
  const { data: ratingSummary, error: ratingError } = await supabase
    .from("artwork_ratings")
    .select("avg_rating, review_count")
    .eq("art_id", artwork.art_id)
    .maybeSingle();

  if (ratingError) {
    console.error("Error fetching artwork_ratings:", ratingError.message);
  }

  const avgRating = ratingSummary?.avg_rating ?? null;
  const reviewCount = ratingSummary?.review_count ?? 0;

  // 2. Verified buyer reviews from public view (newest first)
  const { data: reviews, error: reviewsError } = await supabase
    .from("public_artwork_reviews")
    .select("order_id, rating, review, reviewed_at, reviewer_name")
    .eq("art_id", artwork.art_id)
    .order("reviewed_at", { ascending: false, nullsFirst: false });

  if (reviewsError) {
    console.error("Error fetching public_artwork_reviews:", reviewsError.message);
  }

  // 3. Related & category artworks
  const { data: relatedArtworks } = await supabase
    .from("artwork")
    .select(`*,
      medium(medium_name),
      artist (
        first_name,
        last_name
      )
    `)
    .eq("artist_id", artwork.artist_id)
    .neq("art_id", artwork.art_id)
    .limit(6);

  const { data: categoryArtworks } = await supabase
    .from("artwork")
    .select(`*,
      medium(medium_name),
      artist (
        first_name,
        last_name
      )
    `)
    .eq("medium_id", artwork.medium_id)
    .neq("art_id", artwork.art_id)
    .limit(6);

  // 4. Attach rating summaries to related/category cards
  const extraIds = [
    ...(relatedArtworks ?? []).map((a) => a.art_id),
    ...(categoryArtworks ?? []).map((a) => a.art_id),
  ];

  const ratingMap = new Map<number, { avg_rating: number; review_count: number }>();

  if (extraIds.length > 0) {
    const { data: extraRatings } = await supabase
      .from("artwork_ratings")
      .select("art_id, avg_rating, review_count")
      .in("art_id", extraIds);

    for (const row of extraRatings ?? []) {
      ratingMap.set(Number(row.art_id), {
        avg_rating: Number(row.avg_rating),
        review_count: Number(row.review_count),
      });
    }
  }

  const enrichedRelated = (relatedArtworks ?? []).map((art) => {
    const r = ratingMap.get(Number(art.art_id));
    return {
      ...art,
      avg_rating: r?.avg_rating ?? null,
      review_count: r?.review_count ?? 0,
    };
  });

  const enrichedCategory = (categoryArtworks ?? []).map((art) => {
    const r = ratingMap.get(Number(art.art_id));
    return {
      ...art,
      avg_rating: r?.avg_rating ?? null,
      review_count: r?.review_count ?? 0,
    };
  });

  return (
    <div className="container mx-auto pb-10 max-w-5xl space-y-5">
      <p>Artwork Detail Page </p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="hover:scale-110 transition-transform duration-300">
          <Zoom src={artwork.image_path} alt={artwork.title} />
        </div>

        <div className="flex flex-col justify-start gap-8">
          <div className="px-2">
            <br />
            <h1 className="text-3xl font-bold py-1">{artwork.title}</h1>

            <Link href={`/artists/${artwork.artist_id}`} className="text-blue-500">
              <p className="text-gray-600 mt-1">
                <span>By </span>
                <span className="hover-scale-text">
                  {artwork.artist
                    ? `${artwork.artist.first_name} ${artwork.artist.last_name}`
                    : "Unknown Artist"}
                </span>
              </p>
            </Link>

            <p className="text-gray-600 mt-1">
              added on : {artwork.date_added.split("-")[1]} -{" "}
              {artwork.date_added.split("-")[0]}
            </p>
            <p className="text-gray-600 mt-1">
              Dimensions : {artwork.width} x {artwork.height} cm
            </p>
            <p className="inline-block mt-2 px-3 py-1 bg-purple-100 text-purple-700 text-xs font-semibold rounded-full uppercase">
              {artwork.medium ? `${artwork.medium.medium_name}` : "Unknown Medium"}
            </p>

            {/* Wish/Like count + 5-star average rating */}
            <div className="flex flex-wrap items-center gap-3 mt-2">
              <LikeCount artworkId={artwork.art_id} />

              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
                {avgRating ? (
                  <>
                    <div
                      className="flex items-center gap-0.5"
                      aria-label={`Average rating ${Number(avgRating).toFixed(1)} out of 5`}
                    >
                      {[1, 2, 3, 4, 5].map((star) => {
                        const numericAvg = Number(avgRating);
                        const fillPercent = Math.max(
                          0,
                          Math.min(100, (numericAvg - (star - 1)) * 100)
                        );

                        return (
                          <span key={star} className="relative inline-flex w-3.5 h-3.5">
                            <Star
                              size={14}
                              className="text-amber-300 fill-transparent shrink-0"
                            />
                            <span
                              className="absolute inset-y-0 left-0 overflow-hidden"
                              style={{ width: `${fillPercent}%` }}
                            >
                              <Star
                                size={14}
                                className="text-amber-400 fill-amber-400 shrink-0"
                              />
                            </span>
                          </span>
                        );
                      })}
                    </div>
                    <span>
                      {Number(avgRating).toFixed(1)}{" "}
                      <span className="text-amber-600/80">({reviewCount})</span>
                    </span>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1 text-gray-500">
                    <Star size={13} className="text-gray-300" />
                    No ratings
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="bg-gray-100 p-6 rounded-lg space-y-3">
            <h2 className="text-3xl font-extrabold text-blue-600">
              {Number(artwork.price).toLocaleString("en-US", {
                minimumFractionDigits: 2,
              })}{" "}
              LKR
            </h2>

            <BuyNowButton artwork={artwork} />
            <FavoriteButton artworkId={Number(artwork.art_id)} />
            <p className="flex items-center gap-2 mt-2">
              <MessagesSquare size={16} className="shrink-0" />
              Message Artist regarding inquiries.
            </p>

            <p className="flex items-center gap-2 mt-0">
              <Truck size={16} />
              Ships directly from the artist
            </p>
          </div>
        </div>
      </div>

      <div className="pt-6 space-y-8">
        <div>
          <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-2">
            Description
          </h3>
          <p className="text-gray-700">
            {artwork.description || "No description available for this artwork."}
          </p>
        </div>

        <Artworkcomment artworkId={artwork.art_id} />

        {/* Verified Buyer Reviews directly under the comment section */}
        <div className="border-t pt-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider">
              Verified Buyer Reviews ({reviews?.length ?? 0})
            </h3>
            {avgRating && (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700">
                <Star size={14} className="fill-amber-400 text-amber-400" />
                {Number(avgRating).toFixed(1)} / 5.0
              </span>
            )}
          </div>

          {!reviews || reviews.length === 0 ? (
            <p className="text-sm text-gray-500">
              {reviewsError
                ? `Could not load reviews: ${reviewsError.message}`
                : "No verified buyer reviews yet."}
            </p>
          ) : (
            <div className="space-y-3">
              {reviews.map((rev) => (
                <div
                  key={rev.order_id}
                  className="bg-white border border-gray-100 rounded-xl p-4 shadow-xs space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {rev.reviewer_name}
                      </span>
                      <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                        Verified Purchase
                      </span>
                    </div>
                    {rev.reviewed_at && (
                      <span className="text-xs text-gray-400">
                        {new Date(rev.reviewed_at).toLocaleDateString()}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        size={13}
                        className={
                          s <= Number(rev.rating)
                            ? "fill-amber-400 text-amber-400"
                            : "text-gray-300"
                        }
                      />
                    ))}
                  </div>

                  {rev.review && (
                    <p className="text-sm text-slate-700">“{rev.review}”</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {enrichedRelated.length > 0 && (
        <div className="border-t pt-10 mt-10">
          <h3 className="text-xl font-bold text-gray-900 mb-6">
            More Works by {artwork.artist?.first_name || "this Artist"}
          </h3>

          <div className="flex overflow-x-auto gap-6 pb-6 snap-x snap-mandatory hide-scrollbar">
            {enrichedRelated.map((art) => (
              <div key={art.art_id} className="flex-none w-[280px] snap-start">
                <Link href={`/artworks/${art.art_id}`}>
                  <ArtworkCard artwork={art} />
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}

      {enrichedCategory.length > 0 && (
        <div className="border-t pt-10 mt-10">
          <h3 className="text-xl font-bold text-gray-900 mb-6">
            More in {artwork.medium?.medium_name || "this Category"}
          </h3>

          <div className="flex overflow-x-auto gap-6 pb-6 snap-x snap-mandatory hide-scrollbar">
            {enrichedCategory.map((art) => (
              <div key={art.art_id} className="flex-none w-[280px] snap-start">
                <Link href={`/artworks/${art.art_id}`}>
                  <ArtworkCard artwork={art} />
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}