
import { supabase } from "@/lib/supabase";
import { notFound } from "next/navigation";
import Zoom from "@/components/modules/artworks/zoom";
import Link from "next/link";
import {Truck} from 'lucide-react';
import {MessagesSquare } from 'lucide-react';
import ArtworkCard from "@/components/modules/artworks/artworkcard";
import Artworkcomment from "@/components/modules/artworks/artworkcomment";
import BuyNowButton from "@/components/modules/artworks/buynowbtn";
import LikeCount from "@/components/modules/artworks/likecount";
import FavoriteButton from "@/components/modules/customer/wishlist";
import MessageArtistButton from "@/components/modules/chat/message-artist-button";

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
        last_name,
        avatar_url)
    `)
    .eq("art_id", id)
    .single();

  
  if (error || !artwork) {
    notFound();
  }

  const { data: relatedArtworks } = await supabase
    .from("artwork")
    .select(`*,
      medium(medium_name),
      artist (
        first_name,
        last_name,
        avatar_url)
    `)
    .eq("artist_id", artwork.artist_id)
    .neq("art_id", artwork.art_id) // Exclude the current artwork
    .limit(6)
    .in('status', ['Approved', 'Sold']);

    const { data: categoryArtworks } = await supabase
    .from("artwork")
    .select(`*,
      medium(medium_name),
      artist (
        first_name,
        last_name,
        avatar_url)
    `)
    .eq("medium_id", artwork.medium_id) // Make sure 'medium_id' matches your DB column name!
    .neq("art_id", artwork.art_id)
    .limit(6)
    .in('status', ['Approved', 'Sold']);

  return (
    
    <div className="container mx-auto pb-10 max-w-5xl space-y-5">
      <p>Artwork Detail Page </p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        
         <div className="hover:scale-110 transition-transform duration-300">
          <Zoom
          src={artwork.image_path}
          alt={artwork.title}
       /*    width={800}
          height={1200} */
        />
        </div>


        <div className="flex flex-col justify-start gap-8">
          <div className="px-2">
            <br />
            <h1 className="text-3xl font-bold py-1">{artwork.title}</h1>

              <Link href={`/artists/${artwork.artist_id}`} className="text-blue-500 ">
                <p className="text-gray-600 mt-1 ">
                  <span>By  </span> 
                   <span className="hover-scale-text ">
                     {artwork.artist
                      ? `${artwork.artist.first_name} ${artwork.artist.last_name}`
                      : "Unknown Artist"}
                   </span>
                </p>
              </Link>
           

            <p className="text-gray-600 mt-1">
              added on : {artwork.date_added.split("-")[1]} - {artwork.date_added.split("-")[0]} 
            </p>
            <p className="text-gray-600 mt-1">
              Dimensions : {artwork.width} x {artwork.height} cm
            </p>
            <p className="inline-block mt-2 px-3 py-1 bg-purple-100 text-purple-700 text-xs font-semibold rounded-full uppercase">
              {artwork.medium? `${artwork.medium.medium_name}` : "Unknown Medium"}
            </p>
            <p>
              <LikeCount artworkId={artwork.art_id} />
            </p>
            
            
          </div>

          <div className="bg-gray-100 p-6 rounded-lg  space-y-3">
            <h2 className="text-3xl font-extrabold text-blue-600">
              {Number(artwork.price).toLocaleString("en-US", { minimumFractionDigits: 2 })} LKR
            </h2>

              <BuyNowButton artwork={artwork} />
              <div className="flex flex-col sm:flex-row items-stretch gap-3">
                <div className="flex-1">
                  <FavoriteButton artworkId={Number(artwork.art_id)} />
                </div>
                {artwork.artist_id && (
                  <MessageArtistButton
                    artistId={Number(artwork.artist_id)}
                    artistName={
                      artwork.artist
                        ? `${artwork.artist.first_name || ""} ${artwork.artist.last_name || ""}`.trim() || "Artist"
                        : "Artist"
                    }
                    artistAvatarUrl={artwork.artist?.avatar_url || null}
                    artwork={{
                      art_id: Number(artwork.art_id),
                      title: artwork.title,
                      price: artwork.price != null ? Number(artwork.price) : null,
                      image_path: artwork.image_path || null,
                    }}
                    label="Message Artist"
                    variant="outline"
                    className="flex-1"
                  />
                )}
              </div>
            <p className="flex items-center gap-2 mt-2 text-sm text-gray-600"><MessagesSquare size={16} className="shrink-0" />Message the artist regarding inquiries.</p>
            
            <p className="flex items-center gap-2 mt-0 text-sm text-gray-600"><Truck size={16}/>Ships directly from the artist</p>
          </div>

        </div>
      </div>


      <div className="pt-6">
        <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-2">Description</h3>
        <p className="text-gray-700">
          {artwork.description || "No description available for this artwork."}
        </p>
        <Artworkcomment artworkId={artwork.art_id} />
      </div>


      

      
      {relatedArtworks && relatedArtworks.length > 0 && (
        <div className="border-t pt-10 mt-10">
          <h3 className="text-xl font-bold text-gray-900 mb-6">
            More Works by {artwork.artist?.first_name || "this Artist"}
          </h3>
          
          <div className="columns-1 sm:columns-2 lg:columns-3   ">
            {relatedArtworks.map((art) => (
              <div key={art.art_id} className="flex-none w-[350px] snap-start p-3 break-inside-avoid">

                <Link href={`/artworks/${art.art_id}`}>
                <ArtworkCard artwork={art} />
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}

      {categoryArtworks && categoryArtworks.length > 0 && (
        <div className="border-t pt-10 mt-10">
          <h3 className="text-xl font-bold text-gray-900 mb-6">
            More in {artwork.medium?.medium_name || "this Category"}
          </h3>
          
          <div className="columns-1 sm:columns-2 lg:columns-3">
            {categoryArtworks.map((art) => (
              <div key={art.art_id} className="flex-none w-[350px] snap-start p-3 break-inside-avoid">
                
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