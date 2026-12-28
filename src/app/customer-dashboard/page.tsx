"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  ShoppingBag,
  Video,
  Heart,
  DollarSign,
  User,
  Mail,
  MapPin,
  ArrowLeft,
  Package,
  Trash2,
  Loader2,
  MessageCircle,
  Star,
  X,
  Users,
  UserMinus,
  ChevronDown,
} from "lucide-react";

export default function CustomerDashboard() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<
    "orders" | "purchased" | "workshops" | "wishlist" | "profile"
  >("orders");
  const [loading, setLoading] = useState(true);

  // Dynamic Data States
  const [customer, setCustomer] = useState<any>(null);
  const [wishlist, setWishlist] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [workshops, setWorkshops] = useState<any[]>([]);
  const [followingArtists, setFollowingArtists] = useState<any[]>([]);

  // Following Dropdown State
  const [followingOpen, setFollowingOpen] = useState(false);
  const followingDropdownRef = useRef<HTMLDivElement | null>(null);

  // Inline Review Modal States
  const [reviewTarget, setReviewTarget] = useState<any | null>(null);
  const [rating, setRating] = useState<number>(0);
  const [hoveredStar, setHoveredStar] = useState<number>(0);
  const [comment, setComment] = useState<string>("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  // Unique purchased artworks from orders (preserves order review fields)
  const purchasedArtworks = useMemo(() => {
    const seen = new Set<string | number>();
    const list: any[] = [];

    for (const order of orders) {
      const art = order.artwork;
      const artId = art?.art_id ?? order.art_id;
      if (!artId || seen.has(artId)) continue;
      seen.add(artId);
      list.push({
        art_id: artId,
        title: art?.title || "Untitled Artwork",
        image_path: art?.image_path,
        price: art?.price,
        order,
      });
    }

    return list;
  }, [orders]);

  // Close following dropdown when clicking outside
  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (
        followingDropdownRef.current &&
        !followingDropdownRef.current.contains(e.target as Node)
      ) {
        setFollowingOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    async function loadDashboardData() {
      setLoading(true);

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setLoading(false);
        router.push("/auth/login");
        return;
      }

      let { data: customerDataArray } = await supabase
        .from("customer")
        .select("*")
        .eq("auth_id", user.id)
        .limit(1);

      let customerData =
        customerDataArray && customerDataArray.length > 0 ? customerDataArray[0] : null;

      if (!customerData && user.email) {
        const { data: byEmail } = await supabase
          .from("customer")
          .select("*")
          .eq("email", user.email)
          .limit(1);

        if (byEmail && byEmail.length > 0) {
          customerData = byEmail[0];
          await supabase
            .from("customer")
            .update({ auth_id: user.id })
            .eq("customer_id", customerData.customer_id);
        }
      }

      if (!customerData) {
        const fullName =
          user.user_metadata?.full_name || user.email?.split("@")[0] || "Customer";
        const parts = fullName.split(" ");
        const first_name = parts[0] || "Customer";
        const last_name = parts.slice(1).join(" ") || "";
        const { data: newCustArray } = await supabase
          .from("customer")
          .insert({
            auth_id: user.id,
            email: user.email,
            first_name,
            last_name,
          })
          .select("*");

        if (newCustArray && newCustArray.length > 0) customerData = newCustArray[0];
      }

      if (customerData) {
        setCustomer(customerData);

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
          .eq("customer_id", customerData.customer_id);

        if (wishError) {
          console.error("Error fetching wishlist:", wishError.message || wishError);
        } else if (wishlistData) {
          setWishlist(wishlistData);
        }

        const { data: ordersData, error: ordersError } = await supabase
          .from("orders")
          .select(`
            order_id,
            order_date,
            total_amount,
            status,
            rating,
            review,
            reviewed_at,
            buyer_name,
            phone,
            address,
            city,
            postal_code,
            art_id,
            artwork:artwork!fk_artwork_link (
              art_id,
              title,
              image_path,
              price
            )
          `)
          .eq("customer_id", customerData.customer_id);

        if (ordersError) {
          console.error("Error fetching orders:", ordersError.message || ordersError);
        } else if (ordersData) {
          setOrders(ordersData);
        }

        // Fetch followed artists with the exact avatar_url column
        const { data: followerRows, error: followerError } = await supabase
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
          .eq("customer_id", customerData.customer_id);

        if (followerError) {
          console.error("Error fetching following:", followerError.message || followerError);
        } else if (followerRows) {
          setFollowingArtists(followerRows);
        }
      }

      setLoading(false);
    }

    loadDashboardData();
  }, [router]);

  const handleRemoveFromWishlist = async (wishlistEntryId: number) => {
    const { error } = await supabase
      .from("wish_list")
      .delete()
      .eq("id", wishlistEntryId);

    if (!error) {
      setWishlist((prev) => prev.filter((item) => item.id !== wishlistEntryId));
    } else {
      console.error("Error removing item:", error.message || error);
    }
  };

  const handleUnfollowArtist = async (artistId: number | string) => {
    if (!customer) return;

    const { error } = await supabase
      .from("follower")
      .delete()
      .eq("customer_id", customer.customer_id)
      .eq("artist_id", artistId);

    if (!error) {
      setFollowingArtists((prev) =>
        prev.filter((row) => (row.artist?.artist_id ?? row.artist_id) !== artistId)
      );
    } else {
      console.error("Error unfollowing artist:", error.message || error);
    }
  };

  // Open the inline review modal pre-filled with any existing rating/review
  const openReviewModal = (target: any) => {
    setReviewTarget(target);
    setRating(target.rating || 0);
    setHoveredStar(0);
    setComment(target.review || "");
    setReviewError(null);
  };

  const closeReviewModal = () => {
    setReviewTarget(null);
    setReviewError(null);
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget || !customer) return;

    if (rating < 1 || rating > 5) {
      setReviewError("Please select a star rating from 1 to 5.");
      return;
    }

    setSubmittingReview(true);
    setReviewError(null);

    const reviewedAt = new Date().toISOString();
    const trimmedComment = comment.trim();

    const { error } = await supabase
      .from("orders")
      .update({
        rating,
        review: trimmedComment,
        reviewed_at: reviewedAt,
      })
      .eq("order_id", reviewTarget.orderId)
      .eq("customer_id", customer.customer_id);

    setSubmittingReview(false);

    if (error) {
      setReviewError(error.message || "Could not save your review.");
      return;
    }

    setOrders((prev) =>
      prev.map((o) =>
        o.order_id === reviewTarget.orderId
          ? { ...o, rating, review: trimmedComment, reviewed_at: reviewedAt }
          : o
      )
    );
    closeReviewModal();
  };

  const activeStar = hoveredStar || rating;
  const ratingLabels: Record<number, string> = {
    1: "Poor",
    2: "Fair",
    3: "Good",
    4: "Very Good",
    5: "Excellent!",
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50">
        <Loader2 size={32} className="animate-spin text-purple-600 mb-2" />
        <p className="text-xs text-gray-500 font-medium">Loading your dashboard...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50/50 pb-20">
      {/* Header Bar */}
      <div className="bg-white border-b border-gray-100 py-6 px-6 sm:px-12">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-xs font-semibold text-gray-500 hover:text-purple-600 mb-2 transition"
            >
              <ArrowLeft size={14} /> Back to Home
            </Link>
            <h1 className="text-2xl sm:text-3xl font-serif font-bold text-slate-900">
              Welcome back, {customer?.first_name || customer?.name || "Customer"}
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 mt-1">
              Track your purchased art, enrolled workshops, saved items, and personal details.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/artworks"
              className="inline-flex items-center gap-2 bg-purple-600 hover:bg-purple-700 text-white px-4 py-2.5 rounded-full text-xs font-bold transition shadow-md shadow-purple-200"
            >
              <ShoppingBag size={15} />
              Explore Gallery
            </Link>

            <Link
              href="/workshops"
              className="inline-flex items-center gap-2 bg-purple-600 hover:bg-purple-700 text-white px-4 py-2.5 rounded-full text-xs font-bold transition shadow-md shadow-purple-200"
            >
              <Video size={15} />
              Browse Workshops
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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">
          <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <Package size={22} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">
                Purchased Art
              </p>
              <h3 className="text-2xl font-bold text-slate-900 mt-0.5">
                {purchasedArtworks.length}
              </h3>
            </div>
          </div>

          <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Video size={22} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">
                My Workshops
              </p>
              <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{workshops.length}</h3>
            </div>
          </div>

          <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <Heart size={22} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">
                Wishlist Items
              </p>
              <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{wishlist.length}</h3>
            </div>
          </div>

          {/* Following Dropdown Card */}
          <div ref={followingDropdownRef} className="relative">
            <button
              type="button"
              onClick={() => setFollowingOpen((prev) => !prev)}
              aria-expanded={followingOpen}
              className="w-full h-full p-5 bg-white border border-gray-100 hover:border-purple-300 rounded-2xl shadow-sm flex items-center justify-between gap-3 text-left transition cursor-pointer"
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                  <Users size={22} />
                </div>
                <div>
                  <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">
                    Following
                  </p>
                  <h3 className="text-2xl font-bold text-slate-900 mt-0.5">
                    {followingArtists.length}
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

          <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <DollarSign size={22} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">
                Total Spent
              </p>
              <h3 className="text-2xl font-bold text-slate-900 mt-0.5">
                {orders
                  .reduce((acc, order) => acc + (Number(order.total_amount) || 0), 0)
                  .toLocaleString("en-US", { minimumFractionDigits: 2 })}{" "}
                LKR
              </h3>
            </div>
          </div>
        </div>

        {/* Tab Selection Navigation */}
        <div className="border-b border-gray-200 flex items-center gap-8 overflow-x-auto">
          <button
            onClick={() => setActiveTab("orders")}
            className={`pb-3 text-sm font-bold border-b-2 transition whitespace-nowrap ${
              activeTab === "orders"
                ? "border-purple-600 text-purple-600"
                : "border-transparent text-gray-400 hover:text-gray-600"
            }`}
          >
            My Orders ({orders.length})
          </button>

          <button
            onClick={() => setActiveTab("purchased")}
            className={`pb-3 text-sm font-bold border-b-2 transition whitespace-nowrap ${
              activeTab === "purchased"
                ? "border-purple-600 text-purple-600"
                : "border-transparent text-gray-400 hover:text-gray-600"
            }`}
          >
            Purchased Artworks ({purchasedArtworks.length})
          </button>

          <button
            onClick={() => setActiveTab("workshops")}
            className={`pb-3 text-sm font-bold border-b-2 transition whitespace-nowrap ${
              activeTab === "workshops"
                ? "border-purple-600 text-purple-600"
                : "border-transparent text-gray-400 hover:text-gray-600"
            }`}
          >
            Enrolled Workshops ({workshops.length})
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

          <button
            onClick={() => setActiveTab("profile")}
            className={`pb-3 text-sm font-bold border-b-2 transition whitespace-nowrap ${
              activeTab === "profile"
                ? "border-purple-600 text-purple-600"
                : "border-transparent text-gray-400 hover:text-gray-600"
            }`}
          >
            Personal Details
          </button>
        </div>

        {/* TAB 1: MY ORDERS */}
        {activeTab === "orders" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {orders.length === 0 ? (
              <div className="col-span-full py-12 text-center bg-white border border-dashed border-gray-200 rounded-2xl">
                <p className="text-sm text-gray-500">No artwork purchases found.</p>
              </div>
            ) : (
              orders.map((order) => {
                const art = order.artwork;
                return (
                  <div
                    key={order.order_id}
                    className="bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition group"
                  >
                    <div className="relative h-48 w-full bg-gray-100 overflow-hidden">
                      <img
                        src={
                          art?.image_path ||
                          "https://images.unsplash.com/photo-1579783900882-c0d3dad7b119"
                        }
                        alt={art?.title || "Artwork"}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                      {order.status && (
                        <span className="absolute top-3 left-3 text-[10px] font-bold text-white px-2 py-0.5 rounded-full uppercase tracking-wider bg-purple-600">
                          {order.status}
                        </span>
                      )}
                    </div>
                    <div className="p-5 space-y-2">
                      <h3 className="font-serif font-bold text-base text-slate-900 truncate">
                        {art?.title || "Artwork Order"}
                      </h3>
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-gray-400">
                          {order.order_date
                            ? new Date(order.order_date).toLocaleDateString()
                            : ""}
                        </span>
                        <span className="font-bold text-purple-600">
                          {Number(order.total_amount || 0).toLocaleString()} LKR
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 2: PURCHASED ARTWORKS WITH INLINE REVIEW BUTTON */}
        {activeTab === "purchased" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {purchasedArtworks.length === 0 ? (
              <div className="col-span-full py-12 text-center bg-white border border-dashed border-gray-200 rounded-2xl">
                <p className="text-sm text-gray-500">No purchased artworks found.</p>
              </div>
            ) : (
              purchasedArtworks.map((item) => {
                const matchedOrder = item.order;
                const canReview =
                  matchedOrder &&
                  ["Paid", "Completed", "Delivered"].includes(matchedOrder.status);

                return (
                  <div
                    key={item.art_id}
                    className="bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition group flex flex-col justify-between"
                  >
                    <div>
                      <div className="relative h-48 w-full bg-gray-100 overflow-hidden">
                        <img
                          src={
                            item.image_path ||
                            "https://images.unsplash.com/photo-1579783900882-c0d3dad7b119"
                          }
                          alt={item.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                        />
                        {matchedOrder?.status && (
                          <span className="absolute top-3 left-3 text-[10px] font-bold text-white px-2 py-0.5 rounded-full uppercase tracking-wider bg-slate-900/80">
                            {matchedOrder.status}
                          </span>
                        )}
                      </div>

                      <div className="p-5 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-serif font-bold text-base text-slate-900 truncate">
                            {item.title}
                          </h3>
                          <span className="font-bold text-xs text-purple-600 shrink-0">
                            {item.price
                              ? `${Number(item.price).toLocaleString()} LKR`
                              : "N/A"}
                          </span>
                        </div>

                        {matchedOrder?.rating && (
                          <div className="bg-amber-50/70 border border-amber-100 rounded-xl p-2.5 space-y-1">
                            <div className="flex items-center gap-0.5">
                              {[1, 2, 3, 4, 5].map((s) => (
                                <Star
                                  key={s}
                                  size={13}
                                  className={
                                    s <= matchedOrder.rating
                                      ? "fill-amber-400 text-amber-400"
                                      : "text-gray-300"
                                  }
                                />
                              ))}
                            </div>
                            {matchedOrder.review && (
                              <p className="text-xs text-slate-600 line-clamp-2">
                                &ldquo;{matchedOrder.review}&rdquo;
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="px-5 pb-5 flex items-center gap-2">
                      <Link
                        href={`/artworks/${item.art_id}`}
                        className="flex-1 inline-flex items-center justify-center bg-gray-100 hover:bg-gray-200 text-slate-700 px-3 py-2 rounded-full text-xs font-bold transition"
                      >
                        View Artwork
                      </Link>

                      {canReview ? (
                        <button
                          onClick={() =>
                            openReviewModal({
                              orderId: matchedOrder.order_id,
                              artworkTitle: item.title,
                              artworkImage: item.image_path,
                              rating: matchedOrder.rating,
                              review: matchedOrder.review,
                            })
                          }
                          className="flex-1 inline-flex items-center justify-center gap-1.5 bg-purple-600 hover:bg-purple-700 text-white px-3 py-2 rounded-full text-xs font-bold transition"
                        >
                          <Star size={13} className="fill-current" />
                          {matchedOrder.rating ? "Edit Review" : "Review"}
                        </button>
                      ) : (
                        <span className="flex-1 text-center text-[11px] font-medium text-gray-400">
                          {matchedOrder?.status === "Pending"
                            ? "Awaiting payment"
                            : "Unavailable"}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 3: ENROLLED WORKSHOPS */}
        {activeTab === "workshops" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {workshops.length === 0 ? (
              <div className="col-span-full py-12 text-center bg-white border border-dashed border-gray-200 rounded-2xl">
                <p className="text-sm text-gray-500">
                  You haven&apos;t enrolled in any workshops yet.
                </p>
              </div>
            ) : (
              workshops.map((ws) => (
                <div
                  key={ws.id}
                  className="bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-sm"
                >
                  <div className="p-5">
                    <h3 className="font-serif font-bold text-base text-slate-900">
                      {ws.title}
                    </h3>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 4: DYNAMIC WISHLIST */}
        {activeTab === "wishlist" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {wishlist.length === 0 ? (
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
                        <div>
                          <h3 className="font-serif font-bold text-base text-slate-900 truncate">
                            {art?.title || "Untitled Artwork"}
                          </h3>
                          <p className="text-xs text-gray-500">
                            By {art?.artist?.first_name || ""} {art?.artist?.last_name || ""}
                          </p>
                        </div>
                        <span className="font-bold text-xs text-purple-600">
                          {art?.price ? `${Number(art.price).toLocaleString()} LKR` : "N/A"}
                        </span>
                      </div>

                      <div className="pt-2 border-t border-gray-50">
                        <Link
                          href={`/artworks/${art?.art_id}`}
                          className="w-full inline-flex items-center justify-center gap-2 bg-purple-600 hover:bg-purple-700 text-white px-4 py-2.5 rounded-full text-xs font-bold transition shadow-md shadow-purple-200"
                        >
                          <ShoppingBag size={15} />
                          Buy Artwork Now
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 5: PERSONAL DETAILS */}
        {activeTab === "profile" && (
          <div className="bg-white border border-gray-100 rounded-2xl p-6 sm:p-8 shadow-sm max-w-2xl space-y-6">
            <div className="flex items-center gap-5">
              <div className="w-20 h-20 rounded-full bg-purple-100 border-2 border-purple-500 text-purple-700 flex items-center justify-center text-xl font-bold">
                {customer?.first_name ? customer.first_name[0] : "C"}
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {customer?.first_name} {customer?.last_name}
                </h2>
                <p className="text-xs text-gray-500">Registered Customer</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-gray-100 text-xs">
              <div className="p-4 bg-gray-50 rounded-xl space-y-1">
                <p className="text-gray-400 font-semibold flex items-center gap-1.5">
                  <Mail size={14} /> Email Address
                </p>
                <p className="font-bold text-slate-800">{customer?.email || "N/A"}</p>
              </div>

              <div className="p-4 bg-gray-50 rounded-xl space-y-1">
                <p className="text-gray-400 font-semibold flex items-center gap-1.5">
                  <User size={14} /> Contact Number
                </p>
                <p className="font-bold text-slate-800">
                  {customer?.mobile_no || customer?.phone || "N/A"}
                </p>
              </div>

              <div className="p-4 bg-gray-50 rounded-xl space-y-1 sm:col-span-2">
                <p className="text-gray-400 font-semibold flex items-center gap-1.5">
                  <MapPin size={14} /> Shipping Address
                </p>
                <p className="font-bold text-slate-800">{customer?.address || "N/A"}</p>
              </div>
            </div>

            <button className="bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold px-5 py-2.5 rounded-full transition shadow-md shadow-purple-200">
              Edit Profile Info
            </button>
          </div>
        )}
      </div>

      {/* INLINE REVIEW MODAL */}
      {reviewTarget && customer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-gray-100 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <h3 className="font-serif font-bold text-lg text-slate-900">
                {reviewTarget.rating ? "Update Your Review" : "Rate & Review Artwork"}
              </h3>
              <button
                type="button"
                onClick={closeReviewModal}
                className="p-1.5 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition"
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleReviewSubmit} className="p-6 space-y-5">
              <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl border border-gray-100">
                <img
                  src={
                    reviewTarget.artworkImage ||
                    "https://images.unsplash.com/photo-1579783900882-c0d3dad7b119"
                  }
                  alt={reviewTarget.artworkTitle}
                  className="w-14 h-14 rounded-lg object-cover bg-gray-200 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-purple-600 uppercase tracking-wider">
                    Purchased Artwork
                  </p>
                  <p className="text-sm font-bold text-slate-900 truncate">
                    {reviewTarget.artworkTitle}
                  </p>
                </div>
              </div>

              <div className="text-center space-y-2">
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider">
                  How would you rate it?
                </label>
                <div
                  className="flex items-center justify-center gap-2"
                  onMouseLeave={() => setHoveredStar(0)}
                >
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      onMouseEnter={() => setHoveredStar(star)}
                      className="p-1 transition-transform hover:scale-115 focus:outline-none"
                      aria-label={`Rate ${star} star${star > 1 ? "s" : ""}`}
                    >
                      <Star
                        size={32}
                        className={
                          star <= activeStar
                            ? "fill-amber-400 text-amber-400"
                            : "text-gray-300"
                        }
                      />
                    </button>
                  ))}
                </div>
                <p className="text-xs font-semibold text-amber-600 h-4">
                  {activeStar > 0 ? ratingLabels[activeStar] : ""}
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Your Comment
                </label>
                <textarea
                  rows={4}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Share what you liked about the artwork, colors, quality, or delivery..."
                  className="w-full rounded-xl border border-gray-200 p-3 text-sm text-slate-800 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500 resize-none"
                  required
                />
              </div>

              {reviewError && (
                <p className="text-xs font-medium text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
                  {reviewError}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeReviewModal}
                  className="px-4 py-2.5 rounded-full text-xs font-bold text-gray-600 hover:bg-gray-100 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingReview}
                  className="inline-flex items-center gap-2 bg-purple-600 hover:bg-purple-700 text-white px-5 py-2.5 rounded-full text-xs font-bold transition shadow-md shadow-purple-200 disabled:opacity-50"
                >
                  {submittingReview && <Loader2 size={14} className="animate-spin" />}
                  {submittingReview
                    ? "Saving..."
                    : reviewTarget.rating
                    ? "Update Review"
                    : "Submit Review"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}