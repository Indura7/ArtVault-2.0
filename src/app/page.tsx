"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Calendar, User, Bell, Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase";

import FavoriteButton from "@/components/modules/artworks/likecount";
import NewsletterSignup from "@/components/modules/subscribe/subscribe";

// --- MAIN HOME PAGE COMPONENT ---
export default function Home() {
  const [dbArtworks, setDbArtworks] = useState<any[]>([]);
  const [dbArtists, setDbArtists] = useState<any[]>([]);
  const [dbWorkshops, setDbWorkshops] = useState<any[]>([]);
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
        `).in('status', ['Approved', 'Sold']),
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
      <section className="relative py-20 px-6 text-center overflow-hidden">
        <div 
          className="absolute inset-0 bg-cover bg-center bg-no-repeat"
          style={{ backgroundImage: "url('/assets/images/home_bg.png')" }}
        />

        <div className="max-w-3xl mx-auto z-10 relative">
          <span className="text-xs font-semibold tracking-widest text-indigo-600 uppercase">
            Discover Beautiful Art
          </span>
          <h1 className="text-5xl font-serif text-gray-900 mt-2">
            Art That <span className="text-pink-500 italic">Inspires You</span>
          </h1>
          <p className="mt-4 text-gray-700 max-w-xl mx-auto text-sm leading-relaxed">
            Explore original artworks, connect with talented artists, and join exciting workshops in a secure, curated digital gallery experience.
          </p>
          <div className="mt-8 flex justify-center gap-4">
            <Link href="/artworks" className="inline-block">
              <button className="px-6 py-3 bg-indigo-700 text-white text-xs font-semibold tracking-wider rounded-md hover:bg-indigo-800 transition shadow-md cursor-pointer">
                EXPLORE GALLERY
              </button>
            </Link>

            <Link href="/workshops" className="inline-block">
              <button className="px-6 py-3 border border-gray-300 bg-white/90 text-gray-700 text-xs font-semibold tracking-wider rounded-md hover:bg-white transition shadow-sm cursor-pointer">
                View Workshops
              </button>
            </Link>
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

        {dbArtworks.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6">
            {dbArtworks.map((art: any, index: number) => {
              const artworkId = art.art_id || art.id || art.artwork_id;
              const artistName = art.artist
                ? `${art.artist.first_name || ""} ${art.artist.last_name || ""}`.trim()
                : art.artist_name || "Unknown Artist";

              return (
                <div 
                  key={artworkId || index} 
                  className="border border-gray-100 rounded-lg overflow-hidden shadow-sm hover:shadow-md transition bg-white flex flex-col justify-between group relative"
                >
          
                  {/* Clickable Card Link -> Routes to /artworks/[id] */}
                  <Link href={`/artworks/${artworkId}`} className="block flex-1">
                    <div className="relative h-64 bg-gray-100 overflow-hidden">
                      <img 
                        src={art.image_path || art.image || art.photo || "https://images.unsplash.com/photo-1541701494587-cb58502866ab"} 
                        alt={art.title || "Artwork"} 
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-500" 
                      />
                      {/* {art.status && (
                        <span className="absolute top-3 left-3 text-[10px] font-bold text-white px-2 py-0.5 rounded-full uppercase tracking-wider bg-blue-600">
                          {art.status}
                        </span>
                      )} */}
                    </div>
                    
                    <div className="p-4">
                      <span className="text-[10px] font-bold text-gray-400 tracking-wider uppercase block mb-1">
                        {art.category || art.genre || "PAINTING"}
                      </span>
                      <h3 className="font-serif font-bold text-gray-800 text-base group-hover:text-indigo-600 transition truncate">
                        {art.title || art.name}
                      </h3>
                      <p className="text-xs text-gray-500 mb-1 truncate">
                        by {artistName}
                      </p>
                    </div>
                  </Link>

                  {/* Card Footer */}
                  <div className="p-4 pt-0">
                    <div className="flex justify-between items-center pt-2 border-t border-gray-50">
                      <span className="font-semibold text-sm text-gray-900">
                        {art.price ? `${Number(art.price).toLocaleString()} LKR` : "Inquire for Price"}
                      </span>
                      
                      <Link 
                        href={`/artworks/${artworkId}`}
                        className="text-xs font-bold text-indigo-600 hover:underline uppercase tracking-wider"
                      >
                        View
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
              No artworks found in database table <code className="text-xs bg-gray-200 px-1 py-0.5 rounded">artwork</code>.
            </p>
          </div>
        )}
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
      <section className="bg-gradient-to-r from-indigo-900 via-purple-700 to-pink-500 text-white py-16 px-6 text-center">
        <div className="max-w-2xl mx-auto flex flex-col items-center">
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