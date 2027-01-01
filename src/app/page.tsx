"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, ArrowRight, Calendar, User, Bell, Loader2, Sparkles } from "lucide-react";
import { supabase } from "@/lib/supabase";

import NewsletterSignup from "@/components/modules/subscribe/subscribe";
import SliderComponent from "@/components/modules/home/slider";

// --- MAIN HOME PAGE COMPONENT ---
export default function Home() {
  const [dbArtworks, setDbArtworks] = useState<any[]>([]);
  const [dbArtists, setDbArtists] = useState<any[]>([]);
  const [dbWorkshops, setDbWorkshops] = useState<any[]>([]);
  const [heroArtworkIndex, setHeroArtworkIndex] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadHomeData() {
      setLoading(true);

      const [
        { data: artworkData },
        { data: artistData },
        { data: workshopData },
      ] = await Promise.all([
        supabase.from("artwork").select(`
          *,
          artist (
            first_name,
            last_name
          )
        `).eq("status", "Approved"),
        supabase.from("artist").select("*"),
        supabase.from("workshop").select("*"),
      ]);

      setDbArtworks(artworkData || []);
      setDbArtists(artistData || []);
      setDbWorkshops(workshopData || []);
      setLoading(false);
    }

    loadHomeData();
  }, []);

  const heroArtworks = dbArtworks.length > 0
    ? dbArtworks
    : [
        {
          art_id: null,
          title: "Coastal Light",
          image_path: "https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5",
          price: null,
        },
        {
          art_id: null,
          title: "Still Water",
          image_path: "https://images.unsplash.com/photo-1577083552431-6e5fd01aa342",
          price: null,
        },
        {
          art_id: null,
          title: "The Old Quarter",
          image_path: "https://images.unsplash.com/photo-1578301978693-85fa9c0320b9",
          price: null,
        },
      ];
  const currentHeroArtworkIndex = heroArtworkIndex % heroArtworks.length;
  const activeHeroArtwork = heroArtworks[currentHeroArtworkIndex];
  const activeHeroArtworkId =
    activeHeroArtwork.art_id || activeHeroArtwork.id || activeHeroArtwork.artwork_id;
  const heroPreviews = [1, 2]
    .map((offset) => ({
      artwork: heroArtworks[(currentHeroArtworkIndex + offset) % heroArtworks.length],
      offset,
    }))
    .filter(({ artwork }) => artwork !== activeHeroArtwork);

  useEffect(() => {
    const artworkCount = heroArtworks.length;
    const interval = window.setInterval(() => {
      setHeroArtworkIndex((index) => (index + 1) % artworkCount);
    }, 5000);

    return () => window.clearInterval(interval);
  }, [heroArtworks.length]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <Loader2 size={32} className="animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white text-gray-800 font-sans">
      
      {/* HERO SECTION */}
      <section className="relative isolate overflow-hidden bg-gradient-to-br from-white via-white to-fuchsia-50/70">
        <div className="pointer-events-none absolute -right-24 -top-28 h-96 w-96 rounded-full bg-violet-200/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 left-1/4 h-96 w-96 rounded-full bg-pink-100/50 blur-3xl" />

        <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-6 py-16 sm:py-5 lg:grid-cols-[0.9fr_1.1fr] lg:gap-10 lg:py-5">
          <div className="relative z-10">
            <span className="mb-5 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-indigo-700">
              <Sparkles size={15} />
              Discover beautiful art
            </span>
            <h1 className="max-w-xl font-serif text-5xl leading-[1.05] text-gray-900 sm:text-6xl lg:text-7xl">
              Art That
              <span className="block bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-500 bg-clip-text pb-2 italic text-transparent">
                Inspires You
              </span>
            </h1>
            <p className="mt-5 max-w-lg text-base leading-7 text-slate-600">
              Explore original works from local Sri Lankan artists, reserve hands-on studio workshops, and connect with creators in a curated gallery space.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/artworks"
                className="group inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-200 transition hover:-translate-y-0.5 hover:bg-indigo-800 hover:shadow-xl"
              >
                Explore Gallery
                <ArrowRight size={17} className="transition-transform group-hover:translate-x-1" />
              </Link>
              <Link
                href="/workshops"
                className="inline-flex items-center rounded-lg border border-indigo-200 bg-white/80 px-6 py-3.5 text-sm font-semibold text-slate-800 transition hover:-translate-y-0.5 hover:border-indigo-400 hover:bg-white"
              >
                View Workshops
              </Link>
            </div>
            <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-indigo-100 pt-5 text-xs font-medium text-slate-500">
              <span>Moderated originals</span>
              <span className="hidden h-1 w-1 rounded-full bg-fuchsia-400 sm:block" />
              <span>Direct studio pricing</span>
              <span className="hidden h-1 w-1 rounded-full bg-fuchsia-400 sm:block" />
              <span>Live artist chat</span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-2xl pb-12 pt-5 sm:px-7 sm:pb-14">
            <Link
              href={activeHeroArtworkId ? `/artworks/${activeHeroArtworkId}` : "/artworks"}
              className="group relative block aspect-[1.12] overflow-hidden rounded-2xl border border-violet-100 bg-white p-3 shadow-[0_24px_70px_-28px_rgba(79,70,229,0.38)] transition duration-500 hover:-translate-y-1 hover:shadow-[0_30px_80px_-28px_rgba(79,70,229,0.48)] sm:p-4"
            >
              <div className="relative h-full overflow-hidden rounded-lg bg-slate-100">
                <Image
                  key={activeHeroArtwork.image_path || activeHeroArtwork.image || activeHeroArtwork.photo}
                  src={
                    activeHeroArtwork.image_path ||
                    activeHeroArtwork.image ||
                    activeHeroArtwork.photo ||
                    "https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5"
                  }
                  alt={activeHeroArtwork.title || "Featured artwork"}
                  fill
                  priority
                  sizes="(max-width: 1024px) 90vw, 50vw"
                  className="artwork-change-fade object-cover transition duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/55 via-transparent to-transparent" />
                {/* <div className="absolute inset-x-0 bottom-0 flex justify-end p-5 sm:p-7">
                  {activeHeroArtwork.price && (
                    <span className="rounded-full bg-slate-950/60 px-3 py-1.5 text-sm font-semibold text-white backdrop-blur">
                      LKR {Number(activeHeroArtwork.price).toLocaleString()}
                    </span>
                  )}
                </div> */}
              </div>
            </Link>

            {heroPreviews.map(({ artwork, offset }) => {
              const artworkImage =
                artwork.image_path ||
                artwork.image ||
                artwork.photo ||
                "https://images.unsplash.com/photo-1577083552431-6e5fd01aa342";

              return (
                <button
                  type="button"
                  key={artwork.art_id || artwork.title || offset}
                  onClick={() =>
                    setHeroArtworkIndex(
                      (currentHeroArtworkIndex + offset) % heroArtworks.length,
                    )
                  }
                  aria-label={`Feature ${artwork.title || artwork.name || "artwork"}`}
                  className={`absolute z-10 hidden w-48 rounded-xl border border-violet-100 bg-white p-2 shadow-xl shadow-indigo-950/10 transition duration-300 hover:-translate-y-2 hover:scale-[1.03] sm:block ${
                    offset === 1
                      ? "-right-1 top-0 sm:right-0 lg:-right-4"
                      : "bottom-0 left-0 sm:left-0 lg:-left-4"
                  }`}
                >
                  <div className="relative h-28 overflow-hidden rounded-lg bg-slate-100">
                    <Image
                      key={currentHeroArtworkIndex}
                      src={artworkImage}
                      alt={artwork.title || "Artwork preview"}
                      fill
                      sizes="192px"
                      className="artwork-change-fade object-cover"
                    />
                  </div>
                </button>
              );
            })}

            <div className="absolute bottom-0 right-0 z-20 flex items-center gap-2 rounded-full border border-violet-100 bg-white/90 p-1.5 shadow-lg backdrop-blur">
              <button
                type="button"
                aria-label="Previous featured artwork"
                onClick={() =>
                  setHeroArtworkIndex((index) => (index - 1 + heroArtworks.length) % heroArtworks.length)
                }
                className="rounded-full p-2 text-slate-600 transition hover:bg-indigo-50 hover:text-indigo-700"
              >
                <ArrowLeft size={16} />
              </button>
              <span className="min-w-10 text-center text-xs font-semibold tabular-nums text-slate-500">
                {String(currentHeroArtworkIndex + 1).padStart(2, "0")} / {String(heroArtworks.length).padStart(2, "0")}
              </span>
              <button
                type="button"
                aria-label="Next featured artwork"
                onClick={() => setHeroArtworkIndex((index) => (index + 1) % heroArtworks.length)}
                className="rounded-full p-2 text-slate-600 transition hover:bg-indigo-50 hover:text-indigo-700"
              >
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 1. FEATURED ARTWORKS FROM DATABASE */}
      <section className="max-w-6xl mx-auto px-6 py-12">
        <div className="flex justify-between items-center mb-8">
          <h2 className="text-2xl font-serif font-bold text-gray-900">Featured Artworks</h2>
          <Link href="/artworks" className="text-xs font-semibold text-blue-500 hover:underline">
            View All Arts ({dbArtworks.length})
          </Link>
        </div>

        <SliderComponent />
      </section>

      {/* 2. MEET OUR ARTISTS FROM DATABASE (UPDATED LINK NAVIGATION) */}
      <section className="max-w-6xl mx-auto px-6 py-12 border-t border-gray-100">
        <div className="flex justify-between items-start mb-10">
          <div>
            <h2 className="text-2xl font-serif font-bold text-gray-900">Meet Our Artists</h2>
            <p className="text-xs text-gray-500 mt-1">
              The brilliant minds pushing the boundaries of contemporary and digital art.
            </p>
          </div>
          <Link href="/artists" className="text-xs font-semibold text-blue-500 hover:underline">
            View All Artists ({dbArtists.length})
          </Link>
        </div>

        {dbArtists.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {dbArtists.map((artist: any, index: number) => {
              const combinedName = `${artist.first_name || ""} ${artist.last_name || ""}`.trim();

              const artistName =
                artist.name ||
                artist.artist_name ||
                artist.full_name ||
                artist.username ||
                artist.title ||
                (combinedName.length > 0 ? combinedName : null);

              // Use primary key or artist_id
              const artistId = artist.artist_id || artist.id || artist.username || index;

              return (
                <div 
                  key={artistId} 
                  className="flex flex-col items-center text-center group"
                >
                  {/* Clickable Avatar -> Routes to /artists/[id] */}
                  <Link href={`/artists/${artistId}`} className="block">
                    <div className="w-28 h-28 rounded-full p-1 border-2 border-dashed border-blue-400 mb-4 overflow-hidden group-hover:border-indigo-600 transition duration-300">
                      <img 
                        src={
                          artist.image_url || 
                          artist.profile_image || 
                          artist.image || 
                          artist.avatar_url || 
                          artist.avatar || 
                          "https://images.unsplash.com/photo-1534528741775-53994a69daeb"
                        } 
                        alt={artistName || "Artist"} 
                        className="w-full h-full rounded-full object-cover group-hover:scale-105 transition duration-300" 
                      />
                    </div>
                  </Link>
                  
                  {/* Clickable Artist Name */}
                  <Link href={`/artists/${artistId}`} className="block">
                    <h3 className="font-serif font-bold text-gray-800 text-lg group-hover:text-indigo-600 transition">
                      {artistName || "Unnamed Artist"}
                    </h3>
                  </Link>

                  <span className="text-[10px] font-bold text-pink-500 tracking-wider uppercase mb-2 mt-1">
                    {artist.specialty || artist.category || "CONTEMPORARY ARTIST"}
                  </span>
                  <p className="text-xs text-gray-500 italic max-w-xs mb-3 line-clamp-2">
                    {artist.bio || artist.quote || artist.description || "No biography available."}
                  </p>

                  <Link href={`/artists/${artistId}`} className="text-xs font-semibold text-blue-500 hover:text-indigo-600 hover:underline">
                    View Profile &rarr;
                  </Link>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-8 bg-gray-50 rounded-lg border border-dashed border-gray-200">
            <p className="text-sm text-gray-500">
              No artists found in database table <code className="text-xs bg-gray-200 px-1 py-0.5 rounded">artist</code>.
            </p>
          </div>
        )}
      </section>

      {/* 3. UPCOMING WORKSHOPS FROM DATABASE */}
      <section className="max-w-6xl mx-auto px-6 py-12 border-t border-gray-100">
        <div className="flex justify-between items-start mb-8">
          <div>
            <h2 className="text-2xl font-serif font-bold text-gray-900">Upcoming Workshops</h2>
            <p className="text-xs text-gray-500 mt-1">Learn from the masters in exclusive, small-group sessions.</p>
          </div>
          <Link href="/workshops" className="text-xs font-semibold text-blue-500 hover:underline">
            View All Workshops ({dbWorkshops.length})
          </Link>
        </div>

        {dbWorkshops.length > 0 ? (
          <div className="space-y-6">
            {dbWorkshops.map((ws: any, index: number) => {
              const workshopId = ws.workshop_id || ws.id || index;
              return (
                <div 
                  key={workshopId} 
                  className="flex flex-col md:flex-row bg-white border border-gray-100 rounded-xl overflow-hidden shadow-sm hover:shadow-md transition"
                >
                  <div className="md:w-1/3 h-48 md:h-auto bg-gray-100">
                    <Link href={`/workshops/${workshopId}`}>
                      <img 
                        src={ws.image_url || ws.image || "https://images.unsplash.com/photo-1626785774573-4b799315345d"} 
                        alt={ws.title || ws.name || "Workshop"} 
                        className="w-full h-full object-cover cursor-pointer hover:opacity-90 transition" 
                      />
                    </Link>
                  </div>

                  <div className="md:w-2/3 p-6 flex flex-col justify-between">
                    <div>
                      <div className="flex gap-3 text-[10px] font-bold mb-2">
                        <span className="text-pink-500 uppercase tracking-wider">{ws.category || "MASTERCLASS"}</span>
                        {ws.date && (
                          <span className="text-gray-400 flex items-center gap-1">
                            <Calendar size={12} /> {ws.date}
                          </span>
                        )}
                      </div>
                      <h3 className="font-serif font-bold text-xl text-gray-800 mb-2">{ws.title || ws.name}</h3>
                      <p className="text-xs text-gray-500 leading-relaxed mb-4">{ws.description || "No workshop description available."}</p>
                    </div>
                    <div className="flex justify-between items-center pt-4 border-t border-gray-50">
                      <span className="text-xs font-bold text-blue-500 flex items-center gap-1">
                        <User size={14} /> {ws.seats || ws.capacity ? `${ws.seats || ws.capacity} Seats` : "Available"}
                      </span>

                      <Link href={`/checkout/workshop/${workshopId}`}>
                        <button className="px-5 py-2 bg-indigo-700 text-white text-xs font-semibold tracking-wider rounded-md hover:bg-indigo-800 transition shadow-md cursor-pointer">
                          BOOK SEAT
                        </button>
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-8 bg-gray-50 rounded-lg border border-dashed border-gray-200">
            <p className="text-sm text-gray-500">
              No workshops found in database table <code className="text-xs bg-gray-200 px-1 py-0.5 rounded">workshop</code>.
            </p>
          </div>
        )}
      </section>

      {/* CTA BANNER */}
     <section className="relative bg-[url('/assets/images/home_bg.png')] bg-cover bg-center bg-no-repeat text-white py-16 px-6 text-center">
        <div className="absolute inset-0 bg-gradient-to-r from-indigo-100/80 via-purple-500/70 to-pink-100/70"></div>
        <div className="max-w-2xl mx-auto flex flex-col items-center relative z-10">
          <div className="w-12 h-12 bg-white/20 rounded-full flex items-center justify-center mb-4 backdrop-blur-md">
            <Bell size={20} className="text-white" />
          </div>
          <h2 className="text-3xl font-serif font-bold mb-3">Stay Informed & Inspired</h2>
          <p className="text-xs text-purple-100 leading-relaxed mb-8 max-w-lg">
            Our intelligent notification system ensures that you're always connected to the artists and events you love.
          </p>
         

          <NewsletterSignup />
        </div>
      </section>
    </div>
  );
}