"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Slider from "react-slick";
import { supabase } from "@/lib/supabase";

interface Artwork {
  art_id: number;
  title: string;
  description: string | null;
  image_path: string | null;
  status: string | null;
}

export default function SliderComponent() {
  const [artworks, setArtworks] = useState<Artwork[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadArtworks = async () => {
      setLoading(true);
      setError(null);

      const { data, error: queryError } = await supabase
        .from("artwork")
        .select("art_id, title, description, image_path, status")
        .eq("status", "Approved");

      if (queryError) {
        setError("Unable to load artworks.");
        setArtworks([]);
      } else {
        setArtworks((data as Artwork[]) || []);
      }

      setLoading(false);
    };

    loadArtworks();
  }, []);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <p className="text-sm text-gray-500">Loading artworks...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-64 items-center justify-center">
        <p className="text-sm font-medium text-red-600">{error}</p>
      </div>
    );
  }

  if (artworks.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center">
        <p className="text-lg font-bold text-gray-800">No artworks available.</p>
      </div>
    );
  }

  return (
    <Slider
      className="slider"
      slidesToShow={3}
      slidesToScroll={3}
      arrows
      dots
      infinite
      speed={1000}
      autoplay
      autoplaySpeed={5000}
      pauseOnHover
      pauseOnDotsHover
      responsive={[
        {
          breakpoint: 1024,
          settings: { slidesToShow: 2, slidesToScroll: 2 },
        },
        {
          breakpoint: 640,
          settings: { slidesToShow: 1, slidesToScroll: 1 },
        },
      ]}
    >
      {artworks.map((artwork) => (
        <div key={artwork.art_id} className="px-2">
          <article className="overflow-hidden rounded-lg border border-gray-100 bg-white shadow-sm transition hover:shadow-md">
            <div className="relative h-64 overflow-hidden bg-gray-100">
              <Image
                src={
                  artwork.image_path ||
                  "https://images.unsplash.com/photo-1541701494587-cb58502866ab"
                }
                alt={artwork.title || "Artwork"}
                fill
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                className="object-cover transition duration-500 hover:scale-105"
              />
            </div>
            <div className="p-4">
              <h3 className="mb-2 text-lg font-bold text-gray-800">
                {artwork.title}
              </h3>
              {artwork.description && (
                <p className="line-clamp-2 text-sm text-gray-500">
                  {artwork.description}
                </p>
              )}
            </div>
          </article>
        </div>
      ))}
    </Slider>
  );
}
