"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase"; // Adjust path to your Supabase client
import {
  PlusCircle,
  DollarSign,
  Clock,
  Edit3,
  Trash2,
  ArrowLeft,
  Video,
  Calendar,
  Users,
  UserCheck,
  UserMinus,
  ChevronDown,
  X,
  Brush,
  SquareCheckBig,
  PiggyBank,
  MessageCircle,
  Heart,
  ShoppingBag,
} from "lucide-react";

export default function ArtistDashboard() {
  // State for switching between 'artworks', 'workshops', and 'wishlist' tabs
  const [activeTab, setActiveTab] = useState<"artworks" | "workshops" | "wishlist">("artworks");
  const [artistProfile, setArtistProfile] = useState<{
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
  } | null>(null);
  const [artworks, setArtworks] = useState<any[]>([]);
  const [workshops, setWorkshops] = useState<any[]>([]);
  const [wishlist, setWishlist] = useState<any[]>([]);
  const [followers, setFollowers] = useState<any[]>([]);
  const [followersCount, setFollowersCount] = useState<number>(0);
  const [followingArtists, setFollowingArtists] = useState<any[]>([]);
  const [linkedCustomerId, setLinkedCustomerId] = useState<number | string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeUserId, setActiveUserId] = useState<number | null>(null);

  // Dropdown states for Followers & Following
  const [followersOpen, setFollowersOpen] = useState(false);
  const [followingOpen, setFollowingOpen] = useState(false);
  const followersDropdownRef = useRef<HTMLDivElement | null>(null);
  const followingDropdownRef = useRef<HTMLDivElement | null>(null);

  const totalArtworks = artworks.length;
  const approvedArtworks = artworks.filter((art) => art.status === "Approved").length;
  const pendingApprovals = artworks.filter((art) => art.status === "Pending").length;
  const totalWorkshops = workshops.length;
  const totalRevenue = artworks
    .filter((art) => art.status === "Sold")
    .reduce((sum, art) => sum + (Number(art.price) || 0), 0);
  const totalAssetValue = artworks.reduce((sum, art) => sum + (Number(art.price) || 0), 0);

  // Close dropdowns when clicking outside
  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      const target = e.target as Node;
      if (followersDropdownRef.current && !followersDropdownRef.current.contains(target)) {
        setFollowersOpen(false);
      }
      if (followingDropdownRef.current && !followingDropdownRef.current.contains(target)) {
        setFollowingOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    const fetchArtistData = async () => {
      setIsLoading(true);

      // 1. Get Logged-in User
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setIsLoading(false);
        return;
      }

      // 2. Get Artist Data
      const { data: artistData } = await supabase
        .from("artist")
        .select("artist_id, first_name, last_name, avatar_url")
        .eq("auth_id", user.id)
        .single();

      if (artistData) {
        const artistId = artistData.artist_id;
        setActiveUserId(artistId);

        setArtistProfile({
          firstName: artistData.first_name,
          lastName: artistData.last_name,
          avatarUrl: artistData.avatar_url,
        });

        // 3. Fetch ONLY this artist's artworks
        const { data: artData, error } = await supabase
          .from("artwork")
          .select("*")
          .eq("artist_id", artistId);

        if (artData && !error) {
          setArtworks(artData);
        } else if (error) {
          console.error("Error fetching artworks:", error);
        }

        // 4. Fetch ONLY this artist's workshops
        const { data: wsData, error: wsError } = await supabase
          .from("workshop")
          .select("*")
          .eq("artist_id", artistId);

        if (wsData && !wsError) {
          setWorkshops(wsData);
        } else if (wsError) {
          console.error("Error fetching workshops:", wsError);
        }

        // 5. Fetch followers list + exact count from follower table
        const { count, error: countError } = await supabase
          .from("follower")
          .select("*", { count: "exact", head: true })
          .eq("artist_id", artistId);

        if (!countError && count !== null) {
          setFollowersCount(count);
        }

        const { data: followerRows, error: followerError } = await supabase
          .from("follower")
          .select(`
            customer_id,
            artist_id,
            customer (
              customer_id,
              first_name,
              last_name,
              email
            )
          `)
          .eq("artist_id", artistId);

        if (followerError) {
          console.error("Error fetching followers list:", followerError.message || followerError);
          const { data: rawRows } = await supabase
            .from("follower")
            .select("customer_id, artist_id")
            .eq("artist_id", artistId);
          if (rawRows) setFollowers(rawRows);
        } else if (followerRows) {
          setFollowers(followerRows);
          if (count === null) setFollowersCount(followerRows.length);
        }

        // 6. Resolve linked customer record so artists can view Following & Wishlist
        let customerRow: any = null;
        const { data: byAuth } = await supabase
          .from("customer")
          .select("customer_id")
          .eq("auth_id", user.id)
          .limit(1);

        if (byAuth && byAuth.length > 0) {
          customerRow = byAuth[0];
        } else if (user.email) {
          const { data: byEmail } = await supabase
            .from("customer")
            .select("customer_id")
            .eq("email", user.email)
            .limit(1);
          if (byEmail && byEmail.length > 0) customerRow = byEmail[0];
        }

        if (customerRow) {
          setLinkedCustomerId(customerRow.customer_id);

          // Load artists this user follows
          const { data: followingRows, error: followingError } = await supabase
            .from("follower")
            .select(`
              customer_id,
              artist_id,
              artist (
                artist_id,
                first_name,
                last_name,
                avatar_url
              )
            `)
            .eq("customer_id", customerRow.customer_id);

          if (followingError) {
            console.error("Error fetching following:", followingError.message || followingError);
          } else if (followingRows) {
            setFollowingArtists(followingRows);
          }

          // Load this artist's saved wishlist items
          const { data: wishlistData, error: wishError } = await supabase
            .from("wish_list")
            .select(`
              id,
              artwork_id,
              artwork (
                art_id,
                title,
                price,
                image_path,
                artist (
                  first_name,
                  last_name
                )
              )
            `)
            .eq("customer_id", customerRow.customer_id);

          if (wishError) {
            console.error("Error fetching wishlist:", wishError.message || wishError);
          } else if (wishlistData) {
            setWishlist(wishlistData);
          }
        }
      }

      setIsLoading(false);
    };

    fetchArtistData();
  }, []);

  const handleRemoveFollower = async (customerId: number | string) => {
    if (!activeUserId) return;

    const { error } = await supabase
      .from("follower")
      .delete()
      .eq("artist_id", activeUserId)
      .eq("customer_id", customerId);

    if (!error) {
      setFollowers((prev) =>
        prev.filter((row) => (row.customer?.customer_id ?? row.customer_id) !== customerId)
      );
      setFollowersCount((prev) => Math.max(0, prev - 1));
    } else {
      console.error("Error removing follower:", error.message || error);
    }
  };

  const handleUnfollowArtist = async (artistId: number | string) => {
    if (!linkedCustomerId) return;

    const { error } = await supabase
      .from("follower")
      .delete()
      .eq("customer_id", linkedCustomerId)
      .eq("artist_id", artistId);

    if (!error) {
      setFollowingArtists((prev) =>
        prev.filter((row) => (row.artist?.artist_id ?? row.artist_id) !== artistId)
      );
    } else {
      console.error("Error unfollowing artist:", error.message || error);
    }
  };

  const handleRemoveFromWishlist = async (wishlistEntryId: number) => {
    const { error } = await supabase
      .from("wish_list")
      .delete()
      .eq("id", wishlistEntryId);

    if (!error) {
      setWishlist((prev) => prev.filter((item) => item.id !== wishlistEntryId));
    } else {
      console.error("Error removing wishlist item:", error.message || error);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50/50 pb-20">
      {/* Header Bar */}
      <div className="bg-white border-b border-gray-100 py-6 px-6 sm:px-12">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="gap-4">
            <Link
              href="/"
              className="inline-flex items-center gap-2 pb-5 text-xs font-semibold text-gray-500 hover:text-purple-600 mb-1 transition"
            >
              <ArrowLeft size={12} /> Back to Home
            </Link>
            <div className="w-40 h-40 border-purple-200 rounded-lg bg-purple-100 flex items-center m-5 justify-center overflow-hidden border-2 shrink-0 shadow-sm">
              {artistProfile?.avatarUrl ? (
                <img
                  src={artistProfile.avatarUrl}
                  alt="Artist Profile"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-2xl font-bold text-purple-700 uppercase">
                  {artistProfile?.firstName?.charAt(0) || "A"}
                </span>
              )}
            </div>

            {/* Greeting Text */}
            <div>
              <h1 className="text-2xl sm:text-3xl font-serif font-bold text-slate-900">
                Welcome back, {artistProfile ? artistProfile.firstName : "Artist"}!
              </h1>
              <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                Manage your portfolio, host interactive workshops, and track your creative stats.
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-3">
            <Link
              href="/artworks/upload"
              className="inline-flex items-center gap-2 bg-purple-600 hover:bg-purple-700 text-white px-4 py-2.5 rounded-full text-xs font-bold transition shadow-md shadow-purple-200"
            >
              <PlusCircle size={15} />
              Upload New Art
            </Link>

            <Link
              href="/workshops/create"
              className="inline-flex items-center gap-2 bg-purple-600 hover:bg-purple-700 text-white px-4 py-2.5 rounded-full text-xs font-bold transition shadow-md shadow-purple-200"
            >
              <Video size={15} />
              Create Workshop
            </Link>

            <Link
              href="/messages"
              className="inline-flex items-center gap-2 bg-white hover:bg-purple-50 text-purple-600 border border-purple-200 px-4 py-2.5 rounded-full text-xs font-bold transition shadow-sm"
            >
              <MessageCircle size={15} />
              Messages
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 sm:px-12 mt-8 space-y-8">
        {/* Stats Cards Overview */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <Brush size={22} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">
                Total Artworks
              </p>
              <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{totalArtworks}</h3>
            </div>
          </div>

          <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-green-50 text-green-700 flex items-center justify-center">
              <SquareCheckBig size={22} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">
                APPROVED ARTWORKS
              </p>
              <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{approvedArtworks}</h3>
            </div>
          </div>

          <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock size={22} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">
                Pending Approvals
              </p>
              <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{pendingApprovals}</h3>
            </div>
          </div>

          <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Video size={22} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">
                Workshops Hosted
              </p>
              <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{totalWorkshops}</h3>
            </div>
          </div>

          <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-gray-50 text-gray-600 flex items-center justify-center">
              <PiggyBank size={22} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">
                Total Asset
              </p>
              <h3 className="text-2xl font-bold text-slate-900 mt-0.5">
                LKR {totalAssetValue.toLocaleString()}
              </h3>
            </div>
          </div>

          <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <DollarSign size={22} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">
                Total Income
              </p>
              <h3 className="text-2xl font-bold text-slate-900 mt-0.5">
                LKR {totalRevenue.toLocaleString()}
              </h3>
            </div>
          </div>

          {/* Wishlist Stat Card (switches to wishlist tab on click) */}
          <button
            type="button"
            onClick={() => setActiveTab("wishlist")}
            className="p-5 bg-white border border-gray-100 hover:border-rose-300 rounded-2xl shadow-sm flex items-center gap-4 text-left transition cursor-pointer"
          >
            <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <Heart size={22} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">
                Wishlist Items
              </p>
              <h3 className="text-2xl font-bold text-slate-900 mt-0.5">
                {wishlist.length.toLocaleString()}
              </h3>
            </div>
          </button>

          {/* Followers Dropdown Card */}
          <div ref={followersDropdownRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setFollowersOpen((prev) => !prev);
                setFollowingOpen(false);
              }}
              aria-expanded={followersOpen}
              className="w-full h-full p-5 bg-white border border-gray-100 hover:border-indigo-300 rounded-2xl shadow-sm flex items-center justify-between gap-3 text-left transition cursor-pointer"
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                  <Users size={22} />
                </div>
                <div>
                  <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">
                    Followers
                  </p>
                  <h3 className="text-2xl font-bold text-slate-900 mt-0.5">
                    {followersCount.toLocaleString()}
                  </h3>
                </div>
              </div>
              <ChevronDown
                size={18}
                className={`text-gray-400 transition-transform ${
                  followersOpen ? "rotate-180 text-indigo-600" : ""
                }`}
              />
            </button>

            {followersOpen && (
              <div className="fixed inset-x-4 top-32 sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:w-[30rem] mt-2 z-40 bg-white border border-gray-200 rounded-3xl shadow-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/70">
                  <span className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                    Followers ({followersCount})
                  </span>
                  <button
                    type="button"
                    onClick={() => setFollowersOpen(false)}
                    className="p-1.5 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-200/70 transition"
                    aria-label="Close followers list"
                  >
                    <X size={18} />
                  </button>
                </div>

                {followers.length === 0 ? (
                  <div className="p-10 text-center space-y-2">
                    <p className="text-sm text-gray-500">No followers yet.</p>
                  </div>
                ) : (
                  <ul className="max-h-[32rem] overflow-y-auto divide-y divide-gray-100">
                    {followers.map((row) => {
                      const cust = row.customer;
                      const custId = cust?.customer_id ?? row.customer_id;
                      const fullName =
                        `${cust?.first_name || ""} ${cust?.last_name || ""}`.trim() ||
                        `Collector #${custId}`;
                      const initial = fullName.charAt(0).toUpperCase() || "C";

                      return (
                        <li
                          key={custId}
                          className="px-6 py-4 flex items-center justify-between gap-4 hover:bg-indigo-50/40 transition"
                        >
                          <div className="flex items-center gap-4 min-w-0 flex-1">
                            <div className="w-12 h-12 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-base font-bold shrink-0">
                              {initial}
                            </div>
                            <div className="min-w-0">
                              <p className="text-base font-bold text-slate-900 truncate">
                                {fullName}
                              </p>
                              <p className="text-xs text-gray-500 truncate">
                                {cust?.email || "ArtVault Collector"}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRemoveFollower(custId)}
                            title="Remove follower"
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-600 hover:text-red-600 bg-gray-100 hover:bg-red-50 px-3.5 py-2 rounded-full transition shrink-0"
                          >
                            <UserMinus size={14} />
                            Remove
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Following Dropdown Card */}
          <div ref={followingDropdownRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setFollowingOpen((prev) => !prev);
                setFollowersOpen(false);
              }}
              aria-expanded={followingOpen}
              className="w-full h-full p-5 bg-white border border-gray-100 hover:border-purple-300 rounded-2xl shadow-sm flex items-center justify-between gap-3 text-left transition cursor-pointer"
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                  <UserCheck size={22} />
                </div>
                <div>
                  <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">
                    Following
                  </p>
                  <h3 className="text-2xl font-bold text-slate-900 mt-0.5">
                    {followingArtists.length.toLocaleString()}
                  </h3>
                </div>
              </div>
              <ChevronDown
                size={18}
                className={`text-gray-400 transition-transform ${
                  followingOpen ? "rotate-180 text-purple-600" : ""
                }`}
              />
            </button>

            {followingOpen && (
              <div className="fixed inset-x-4 top-32 sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:w-[30rem] mt-2 z-40 bg-white border border-gray-200 rounded-3xl shadow-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/70">
                  <span className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                    Following Artists ({followingArtists.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setFollowingOpen(false)}
                    className="p-1.5 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-200/70 transition"
                    aria-label="Close following list"
                  >
                    <X size={18} />
                  </button>
                </div>

                {followingArtists.length === 0 ? (
                  <div className="p-10 text-center space-y-3">
                    <p className="text-sm text-gray-500">
                      You aren&apos;t following any artists yet.
                    </p>
                    <Link
                      href="/artists"
                      onClick={() => setFollowingOpen(false)}
                      className="inline-block text-sm font-bold text-purple-600 hover:underline"
                    >
                      Browse Artists
                    </Link>
                  </div>
                ) : (
                  <ul className="max-h-[32rem] overflow-y-auto divide-y divide-gray-100">
                    {followingArtists.map((row) => {
                      const artist = row.artist;
                      const artistId = artist?.artist_id ?? row.artist_id;
                      const fullName =
                        `${artist?.first_name || ""} ${artist?.last_name || ""}`.trim() ||
                        "Artist";
                      const initial = fullName.charAt(0).toUpperCase() || "A";
                      const avatarUrl = artist?.avatar_url || null;

                      return (
                        <li
                          key={artistId}
                          className="px-6 py-4 flex items-center justify-between gap-4 hover:bg-purple-50/40 transition"
                        >
                          <Link
                            href={`/artists/${artistId}`}
                            onClick={() => setFollowingOpen(false)}
                            className="flex items-center gap-4 min-w-0 flex-1"
                          >
                            {avatarUrl ? (
                              <img
                                src={avatarUrl}
                                alt={fullName}
                                className="w-14 h-14 rounded-full object-cover border-2 border-purple-200 bg-purple-50 shrink-0"
                                onError={(e) => {
                                  e.currentTarget.style.display = "none";
                                }}
                              />
                            ) : (
                              <div className="w-14 h-14 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center text-lg font-bold shrink-0">
                                {initial}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-base font-bold text-slate-900 truncate hover:text-purple-600">
                                {fullName}
                              </p>
                              <p className="text-xs text-gray-500">View artist profile</p>
                            </div>
                          </Link>

                          <button
                            type="button"
                            onClick={() => handleUnfollowArtist(artistId)}
                            title="Unfollow"
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-600 hover:text-red-600 bg-gray-100 hover:bg-red-50 px-3.5 py-2 rounded-full transition shrink-0"
                          >
                            <UserMinus size={14} />
                            Unfollow
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Tab Selection */}
        <div className="border-b border-gray-200 flex items-center gap-8 overflow-x-auto">
          <button
            onClick={() => setActiveTab("artworks")}
            className={`pb-3 text-sm font-bold border-b-2 transition whitespace-nowrap ${
              activeTab === "artworks"
                ? "border-purple-600 text-purple-600"
                : "border-transparent text-gray-400 hover:text-gray-600"
            }`}
          >
            My Artworks ({artworks.length})
          </button>

          <button
            onClick={() => setActiveTab("workshops")}
            className={`pb-3 text-sm font-bold border-b-2 transition whitespace-nowrap ${
              activeTab === "workshops"
                ? "border-purple-600 text-purple-600"
                : "border-transparent text-gray-400 hover:text-gray-600"
            }`}
          >
            My Workshops ({workshops.length})
          </button>

          <button
            onClick={() => setActiveTab("wishlist")}
            className={`pb-3 text-sm font-bold border-b-2 transition whitespace-nowrap ${
              activeTab === "wishlist"
                ? "border-purple-600 text-purple-600"
                : "border-transparent text-gray-400 hover:text-gray-600"
            }`}
          >
            Wishlist ({wishlist.length})
          </button>
        </div>

        {/* TAB 1: ARTWORKS GRID */}
        {activeTab === "artworks" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {isLoading ? (
              <p className="text-gray-500 font-semibold">Loading your artworks...</p>
            ) : artworks.length === 0 ? (
              <p className="text-gray-500 italic">No artworks found. Upload your first piece!</p>
            ) : (
              artworks.map((art) => (
                <div
                  key={art.art_id}
                  className="bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition group"
                >
                  <div className="relative h-48 w-full bg-gray-100 overflow-hidden">
                    <img
                      src={art.image_path}
                      alt={art.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    />
                    <span
                      className={`absolute top-3 left-3 px-3 py-1 rounded-full text-[10px] font-bold uppercase ${
                        art.status === "Approved"
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-red-100 text-red-700"
                      }`}
                    >
                      {art.status}
                    </span>
                  </div>
                  <div className="p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-serif font-bold text-base text-slate-900 truncate">
                        {art.title}
                      </h3>
                      <span className="font-bold text-xs text-purple-600">LKR {art.price}</span>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-gray-50 text-xs text-gray-500">
                      <span className="flex items-center gap-1">
                        <Calendar size={14} className="text-purple-600" /> {art.date_added}
                      </span>
                      <div className="flex gap-2">
                        <Link
                          href={`/artist-dashboard/edit/${art.art_id}`}
                          className="p-1 hover:text-purple-600"
                        >
                          <Edit3 size={15} />
                        </Link>
                        <button className="p-1 hover:text-rose-600">
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 2: WORKSHOPS GRID */}
        {activeTab === "workshops" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {isLoading ? (
              <p className="text-gray-500 font-semibold">Loading your workshops...</p>
            ) : workshops.length === 0 ? (
              <p className="text-gray-500 italic">
                No workshops scheduled yet. Create one today!
              </p>
            ) : (
              workshops.map((ws) => (
                <div
                  key={ws.workshop_id}
                  className="bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition group"
                >
                  <div className="relative h-48 w-full bg-gray-100 overflow-hidden">
                    <img
                      src={ws.image_url}
                      alt={ws.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    />
                    <span className="absolute top-3 left-3 px-3 py-1 rounded-full text-[10px] font-bold uppercase bg-emerald-100 text-emerald-700">
                      Active
                    </span>
                  </div>
                  <div className="p-5 space-y-3">
                    <h3 className="font-serif font-bold text-base text-slate-900 truncate">
                      {ws.title}
                    </h3>
                    <div className="space-y-1.5 text-xs text-gray-500">
                      <p className="flex items-center gap-2">
                        <Calendar size={14} className="text-purple-600" /> {ws.date_added}
                      </p>
                      <p className="flex items-center gap-2">
                        <Users size={14} className="text-purple-600" /> {ws.participants || 0}{" "}
                        Registered
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-3 border-t border-gray-100 text-xs">
                      <span className="font-bold text-purple-600">LKR {ws.price}</span>
                      <div className="flex gap-2">
                        <button className="p-1 hover:text-purple-600">
                          <Edit3 size={15} />
                        </button>
                        <button className="p-1 hover:text-rose-600">
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 3: WISHLIST GRID */}
        {activeTab === "wishlist" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {isLoading ? (
              <p className="text-gray-500 font-semibold">Loading your wishlist...</p>
            ) : wishlist.length === 0 ? (
              <div className="col-span-full py-12 text-center bg-white border border-dashed border-gray-200 rounded-2xl">
                <p className="text-sm text-gray-500">Your wishlist is currently empty.</p>
                <Link
                  href="/artworks"
                  className="mt-3 inline-block text-xs font-bold text-purple-600 hover:underline"
                >
                  Browse Gallery to Add Artworks
                </Link>
              </div>
            ) : (
              wishlist.map((item) => {
                const art = item.artwork;
                return (
                  <div
                    key={item.id}
                    className="bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition group relative"
                  >
                    <button
                      type="button"
                      onClick={() => handleRemoveFromWishlist(item.id)}
                      title="Remove from Wishlist"
                      className="absolute top-3 right-3 z-10 p-2 bg-white/90 hover:bg-red-500 hover:text-white text-gray-600 rounded-full transition shadow-md"
                    >
                      <Trash2 size={14} />
                    </button>

                    <div className="relative h-48 w-full bg-gray-100 overflow-hidden">
                      <img
                        src={
                          art?.image_path ||
                          "https://images.unsplash.com/photo-1579783900882-c0d3dad7b119"
                        }
                        alt={art?.title || "Artwork"}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                    </div>

                    <div className="p-5 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-serif font-bold text-base text-slate-900 truncate">
                            {art?.title || "Untitled Artwork"}
                          </h3>
                          <p className="text-xs text-gray-500">
                            By {art?.artist?.first_name || ""} {art?.artist?.last_name || ""}
                          </p>
                        </div>
                        <span className="font-bold text-xs text-purple-600 shrink-0">
                          {art?.price ? `${Number(art.price).toLocaleString()} LKR` : "N/A"}
                        </span>
                      </div>

                      <div className="pt-2 border-t border-gray-50">
                        <Link
                          href={`/artworks/${art?.art_id}`}
                          className="w-full inline-flex items-center justify-center gap-2 bg-purple-600 hover:bg-purple-700 text-white px-4 py-2.5 rounded-full text-xs font-bold transition shadow-md shadow-purple-200"
                        >
                          <ShoppingBag size={15} />
                          View Artwork
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
}