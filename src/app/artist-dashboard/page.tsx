"use client";

import React, { useState,useEffect } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase"; // Adjust path to your Supabase client
import { 
  PlusCircle, 
  Image as ImageIcon, 
  DollarSign, 
  Eye, 
  Clock, 
  Edit3, 
  Trash2, 
  ArrowLeft,
  Video,
  Calendar,
  Users,
  Brush,
  SquareCheckBig,
  PiggyBank,
  MessageCircle,
  ShieldAlert,
  CheckCircle,
  XCircle,
  X,
  Loader2,
  AlertCircle,
  Package,
} from "lucide-react";

interface ArtistOrder {
  order_id: number;
  art_id: number;
  customer_id: number;
  order_date?: string | null;
  total_amount?: number | null;
  status?: string | null;
  buyer_name?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  postal_code?: string | null;
  artwork?: {
    art_id: number;
    title?: string | null;
    image_path?: string | null;
    price?: number | null;
    artist_id?: number | null;
  } | null;
  customer?: {
    first_name?: string | null;
    last_name?: string | null;
    email?: string | null;
  } | null;
  courier_name?: string | null;
  tracking_number?: string | null;
  shipped_at?: string | null;
  delivered_at?: string | null;
}

interface ArtistDispute {
  id: string;
  order_id: number;
  art_id: number;
  customer_id: number;
  artist_id: number;
  reason: string;
  status:
    | "Pending Artist Review"
    | "Artist Approved"
    | "Artist Rejected"
    | "Reverse Approved"
    | "Admin Rejected";
  artist_response?: string | null;
  artist_responded_at?: string | null;
  admin_response?: string | null;
  admin_responded_at?: string | null;
  created_at: string;
  artwork?: {
    art_id: number;
    title?: string | null;
    image_path?: string | null;
    price?: number | null;
  } | null;
  customer?: {
    first_name?: string | null;
    last_name?: string | null;
    email?: string | null;
  } | null;
  orders?: {
    order_id: number;
    order_date?: string | null;
    total_amount?: number | null;
    status?: string | null;
  } | null;
}

export default function ArtistDashboard() {
  // State for switching between 'artworks', 'workshops', and 'disputes' tabs
  const [activeTab, setActiveTab] = useState<"artworks" | "workshops" | "orders" | "disputes">("artworks");
  const [artistProfile, setArtistProfile] = useState<{ firstName: string, lastName: string, avatarUrl: string | null } | null>(null);
  const [artworks, setArtworks] = useState<any[]>([]);
  const [orders, setOrders] = useState<ArtistOrder[]>([]);
  const [workshops, setWorkshops] = useState<any[]>([]);
  const [disputes, setDisputes] = useState<ArtistDispute[]>([]);
  const [reviewingDispute, setReviewingDispute] = useState<ArtistDispute | null>(null);
  const [reviewAction, setReviewAction] = useState<"approve" | "reject">("approve");
  const [reviewReason, setReviewReason] = useState("");
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [activeUserId, setActiveUserId] = useState<number | null>(null);

  const [selectedOrder, setSelectedOrder] = useState<ArtistOrder | null>(null);
  const [courierName, setCourierName] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [isShipping, setIsShipping] = useState(false);
  const [shippingError, setShippingError] = useState<string | null>(null);

  const totalArtworks = artworks.length;
  const approvedArtworks = artworks.filter(art => art.status === 'Approved').length;
  const pendingApprovals = artworks.filter(art => art.status === 'Pending').length;
  const totalWorkshops = workshops.length;
  const ordersToShip = orders.filter(
    (order) => (order.status || "").toLowerCase() === "paid"
  ).length;
  const totalRevenue = artworks
  .filter((art) => art.status === 'Sold')
  .reduce((sum, art) => sum + (Number(art.price) || 0), 0);
  const totalAssetValue = artworks.reduce((sum, art) => sum + (Number(art.price) || 0), 0);

  useEffect(() => {
    const fetchArtistData = async () => {
      setIsLoading(true);
      
      // 1. Get Logged-in User
      const { data: { user } } = await supabase.auth.getUser();

      if (!user){ 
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
        
        // Save the real profile data to state
        setArtistProfile({
          firstName: artistData.first_name,
          lastName: artistData.last_name,
          avatarUrl: artistData.avatar_url 
        });

        // 3. Fetch ONLY this artist's artworks
        const { data: artData, error } = await supabase
          .from("artwork")
          .select("*")
          .eq("artist_id", artistId)
          ;

        if (artData && !error) {
          setArtworks(artData);
        } else if (error) {
          console.error("Error fetching artworks:", error);
        }

        // Fetch successful orders for this artist's artworks
        const artistArtIds = (artData || []).map((a) => a.art_id);

        const { data: ordersData, error: ordersError } = await supabase
          .from("orders")
          .select(`
            *,
            artwork:art_id (
              art_id,
              title,
              image_path,
              price,
              artist_id
            ),
            customer:customer_id (
              first_name,
              last_name,
              email
            )
          `)
          .in("art_id", artistArtIds)
          .order("order_date", { ascending: false });

        if (!ordersError && ordersData) {
          setOrders(ordersData as ArtistOrder[]);
        } else if (ordersError) {
          console.error("Error fetching orders:", ordersError);
        }

        // 4. Fetch disputes for this artist
        const { data: disputesData, error: disputesError } = await supabase
          .from("disputes")
          .select(`
            *,
            artwork:art_id (
              art_id,
              title,
              image_path,
              price
            ),
            customer:customer_id (
              first_name,
              last_name,
              email
            ),
            orders:order_id (
              order_id,
              order_date,
              total_amount,
              status
            )
          `)
          .eq("artist_id", artistId)
          .order("created_at", { ascending: false });

        if (!disputesError && disputesData) {
          setDisputes(disputesData as ArtistDispute[]);
        }
      }

      setIsLoading(false);
    };

    fetchArtistData();
  }, []);

  const pendingDisputesCount = disputes.filter(
    (d) => d.status === "Pending Artist Review"
  ).length;

  const handleSubmitDisputeReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingDispute || isSubmittingReview) return;

    const trimmed = reviewReason.trim();
    if (!trimmed) {
      setReviewError(
        reviewAction === "approve"
          ? "Please provide an acceptable reason for the Admin to approve the reverse order."
          : "Please explain why you are rejecting this dispute."
      );
      return;
    }

    setIsSubmittingReview(true);
    setReviewError(null);

    const newStatus: ArtistDispute["status"] =
      reviewAction === "approve" ? "Artist Approved" : "Artist Rejected";
    const respondedAt = new Date().toISOString();

    const { error } = await supabase
      .from("disputes")
      .update({
        status: newStatus,
        artist_response: trimmed,
        artist_responded_at: respondedAt,
      })
      .eq("id", reviewingDispute.id);

    if (error) {
      setReviewError(error.message || "Failed to update dispute.");
      setIsSubmittingReview(false);
      return;
    }

    setDisputes((prev) =>
      prev.map((d) =>
        d.id === reviewingDispute.id
          ? {
              ...d,
              status: newStatus,
              artist_response: trimmed,
              artist_responded_at: respondedAt,
            }
          : d
      )
    );

    // Notify customer by email (non-blocking)
    try {
      const custEmail = reviewingDispute.customer?.email;
      if (custEmail) {
        const custName = `${reviewingDispute.customer?.first_name || ""} ${
          reviewingDispute.customer?.last_name || ""
        }`.trim();
        await fetch("/api/email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "dispute_artist_decision",
            recipientEmail: custEmail,
            recipientName: custName || "Customer",
            itemTitle: reviewingDispute.artwork?.title || "Artwork",
            orderId: reviewingDispute.order_id,
            disputeStatus: newStatus,
            disputeReason: trimmed,
            itemLink:
              typeof window !== "undefined"
                ? `${window.location.origin}/customer-dashboard`
                : undefined,
          }),
        });
      }
    } catch (emailErr) {
      console.warn("Dispute decision email could not be sent:", emailErr);
    }

    setIsSubmittingReview(false);
    setReviewingDispute(null);
    setReviewReason("");
    setReviewError(null);
  };

  const handleMarkAsShipped = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !selectedOrder ||
      isShipping ||
      (selectedOrder.status || "").toLowerCase() === "shipped"
    ) {
      return;
    }

    setIsShipping(true);
    setShippingError(null);
    const shippedAt = new Date().toISOString();

    const { error } = await supabase
      .from("orders")
      .update({
        status: "Shipped",
        courier_name: courierName.trim() || null,
        tracking_number: trackingNumber.trim() || null,
        shipped_at: shippedAt,
      })
      .eq("order_id", selectedOrder.order_id);

    if (error) {
      setShippingError(error.message || "Failed to mark order as shipped.");
      setIsShipping(false);
      return;
    }

    // Update UI state immediately
    const updatedOrder: ArtistOrder = {
      ...selectedOrder,
      status: "Shipped",
      courier_name: courierName.trim() || null,
      tracking_number: trackingNumber.trim() || null,
      shipped_at: shippedAt,
    };

    setOrders((prev) =>
      prev.map((o) => (o.order_id === selectedOrder.order_id ? updatedOrder : o))
    );
    setSelectedOrder(updatedOrder);

    // Notify buyer by email (non-blocking)
    try {
      const custEmail = selectedOrder.email || selectedOrder.customer?.email;
      if (custEmail) {
        const custName =
          selectedOrder.buyer_name ||
          `${selectedOrder.customer?.first_name || ""} ${
            selectedOrder.customer?.last_name || ""
          }`.trim() ||
          "Customer";

        await fetch("/api/email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "order_shipped",
            recipientEmail: custEmail,
            recipientName: custName,
            itemTitle: selectedOrder.artwork?.title || "Artwork",
            orderId: selectedOrder.order_id,
            courierName: courierName.trim() || undefined,
            trackingNumber: trackingNumber.trim() || undefined,
            itemLink:
              typeof window !== "undefined"
                ? `${window.location.origin}/customer-dashboard`
                : undefined,
          }),
        });
      }
    } catch (emailErr) {
      console.warn("Shipping email could not be sent:", emailErr);
    }

    setIsShipping(false);
  };


  return (
    <div className="min-h-screen bg-gray-50/50 pb-20">

      {/* Header Bar */}
      <div className="bg-white border-b border-gray-100 py-6 px-6 sm:px-12">
        
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          
          <div className=" gap-4">
             <Link href="/" className="inline-flex items-center gap-2 pb-5 text-xs font-semibold text-gray-500 hover:text-purple-600 mb-1 transition">
                <ArrowLeft size={12} /> Back to Home
              </Link>
            <div className="w-40 h-40  border-purple-200 rounded-lg rectangle-full bg-purple-100 flex items-center m-5 justify-center overflow-hidden border-2 border-purple-200 shrink-0 shadow-sm">
              {artistProfile?.avatarUrl ? (
                <img src={artistProfile.avatarUrl} alt="Artist Profile" className="w-full h-full object-cover" />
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
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">Total Artworks</p>
              <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{totalArtworks}</h3>
            </div>
          </div>

          <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-green-50 text-green-700 flex items-center justify-center">
              <SquareCheckBig size={22} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">APPROVED ARTWORKS</p>
              <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{approvedArtworks}</h3>
            </div>
          </div>
          
          <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock size={22} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">Pending Approvals</p>
              <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{pendingApprovals}</h3>
            </div>
          </div>

          <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Video size={22} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">Workshops Hosted</p>
              <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{totalWorkshops}</h3>
            </div>
          </div>

          <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-gray-50 text-gray-600 flex items-center justify-center">
              <PiggyBank size={22} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">Total Asset</p>
              <h3 className="text-2xl font-bold text-slate-900 mt-0.5">LKR {totalAssetValue.toLocaleString()}</h3>
            </div>
          </div>

          <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <DollarSign size={22} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">Total Income</p>
              <h3 className="text-2xl font-bold text-slate-900 mt-0.5">LKR {totalRevenue.toLocaleString()}</h3>
            </div>
          </div>
        </div>

        {/* Tab Selection */}
        <div className="border-b border-gray-200 flex items-center gap-8">
          <button
            onClick={() => setActiveTab("artworks")}
            className={`pb-3 text-sm font-bold border-b-2 transition ${
              activeTab === "artworks"
                ? "border-purple-600 text-purple-600"
                : "border-transparent text-gray-400 hover:text-gray-600"
            }`}
          >
            
            My Artworks ({artworks.length})
          </button>

          <button
            onClick={() => setActiveTab("orders")}
            className={`pb-3 text-sm font-bold border-b-2 transition flex items-center gap-2 ${
              activeTab === "orders"
                ? "border-purple-600 text-purple-600"
                : "border-transparent text-gray-400 hover:text-gray-600"
            }`}
          >
            <span>Orders ({orders.length})</span>
            {ordersToShip > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                {ordersToShip} to ship
              </span>
            )}
          </button>
          
          <button
            onClick={() => setActiveTab("workshops")}
            className={`pb-3 text-sm font-bold border-b-2 transition ${
              activeTab === "workshops"
                ? "border-purple-600 text-purple-600"
                : "border-transparent text-gray-400 hover:text-gray-600"
            }`}
          >
            My Workshops ({workshops.length})
          </button>

          <button
            onClick={() => setActiveTab("disputes")}
            className={`pb-3 text-sm font-bold border-b-2 transition flex items-center gap-2 ${
              activeTab === "disputes"
                ? "border-purple-600 text-purple-600"
                : "border-transparent text-gray-400 hover:text-gray-600"
            }`}
          >
            <span>Disputes ({disputes.length})</span>
            {pendingDisputesCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold">
                {pendingDisputesCount} pending
              </span>
            )}
          </button>
        </div>

        {/* TAB 1: ARTWORKS GRID */}
        {activeTab === "artworks" && (<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {isLoading ? (
              <p className="text-gray-500 font-semibold">Loading your artworks...</p>
            ) : artworks.length === 0 ? (
              <p className="text-gray-500 italic">No artworks found. Upload your first piece!</p>
            ) : (
              
              artworks.map((art) => (
                // 👇 Changed art.id to art.artwork_id (or whatever your DB primary key is!)
                <div key={art.art_id} className="bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition group">
                  <div className="relative h-48 w-full bg-gray-100 overflow-hidden">
                    <img src={art.image_path } 
                    alt={art.title} className="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
                    <span className={`absolute top-3 left-3 px-3 py-1 rounded-full text-[10px] font-bold uppercase ${
                      art.status === 'Approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                      {art.status}
                    </span>
                  </div>
                  <div className="p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-serif font-bold text-base text-slate-900 truncate">
                        <Link href={`/artworks/${art.art_id}`} className="hover:text-purple-600 transition">
                          {art.title}
                        </Link>
                      </h3>
                      <span className="font-bold text-xs text-purple-600">LKR {art.price}</span>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-gray-50 text-xs text-gray-500">
                      <span className="flex items-center gap-1"><Calendar size={14} className="text-purple-600" /> {art.date_added}</span>
                      {(art.status || "").toLowerCase() !== "sold" && (
                        <div className="flex gap-2">
                          <Link href={`/artist-dashboard/edit/${art.art_id}`} className="p-1 hover:text-purple-600">
                            <Edit3 size={15} />
                          </Link>
                          <button className="p-1 hover:text-rose-600"><Trash2 size={15} /></button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 3: ORDERS */}
        {activeTab === "orders" && (
          <div className="space-y-4">
            {isLoading ? (
              <p className="text-gray-500 font-semibold">Loading your orders...</p>
            ) : orders.length === 0 ? (
              <div className="bg-white border border-dashed border-gray-200 rounded-2xl p-12 text-center space-y-2">
                <Package className="w-8 h-8 text-gray-300 mx-auto" />
                <p className="text-sm font-semibold text-gray-600">
                  No paid orders yet
                </p>
                <p className="text-xs text-gray-400">
                  When a customer successfully pays for one of your artworks, it will appear here.
                </p>
              </div>
            ) : (
              orders.map((order) => {
                const custName =
                  order.buyer_name ||
                  `${order.customer?.first_name || ""} ${
                    order.customer?.last_name || ""
                  }`.trim() ||
                  "Customer";

                return (
                  <div
                    key={order.order_id}
                    onClick={() => {
                      setSelectedOrder(order);
                      setCourierName(order.courier_name || "");
                      setTrackingNumber(order.tracking_number || "");
                      setShippingError(null);
                    }}
                    className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm hover:shadow-md hover:border-purple-200 transition flex flex-col md:flex-row gap-5 items-start cursor-pointer"
                  >
                    <img
                      src={
                        order.artwork?.image_path ||
                        "https://images.unsplash.com/photo-1579783900882-c0d3dad7b119"
                      }
                      alt={order.artwork?.title || "Artwork"}
                      className="w-full md:w-28 h-28 rounded-xl object-cover shrink-0 bg-gray-100"
                    />

                    <div className="flex-1 space-y-2 min-w-0">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3 className="font-serif font-bold text-lg text-slate-900">
                            {order.artwork?.title || `Artwork #${order.art_id}`}
                          </h3>
                          <p className="text-xs text-gray-500">
                            Order #{order.order_id} · LKR{" "}
                            {Number(
                              order.total_amount ?? order.artwork?.price ?? 0
                            ).toLocaleString()}{" "}
                            ·{" "}
                            {order.order_date
                              ? new Date(order.order_date).toLocaleDateString()
                              : "Recent"}
                          </p>
                        </div>

                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                            (order.status || "").toLowerCase() === "shipped"
                              ? "bg-blue-100 text-blue-800 border-blue-200"
                              : "bg-emerald-100 text-emerald-800 border-emerald-200"
                          }`}
                        >
                          {order.status || "Paid"}
                        </span>
                      </div>

                      <div className="p-3 rounded-xl bg-gray-50 border border-gray-100 text-xs text-gray-600 space-y-1">
                        <p>
                          <span className="font-semibold text-slate-800">Buyer:</span>{" "}
                          {custName}
                          {order.email || order.customer?.email
                            ? ` (${order.email || order.customer?.email})`
                            : ""}
                        </p>
                        {order.phone && (
                          <p>
                            <span className="font-semibold text-slate-800">Phone:</span>{" "}
                            {order.phone}
                          </p>
                        )}
                        {(order.address || order.city) && (
                          <p>
                            <span className="font-semibold text-slate-800">Shipping:</span>{" "}
                            {[order.address, order.city, order.postal_code]
                              .filter(Boolean)
                              .join(", ")}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
        

        {/* TAB 2: WORKSHOPS GRID */}
        {activeTab === "workshops" && (<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {isLoading ? (
              <p className="text-gray-500 font-semibold">Loading your workshops...</p>
            ) : workshops.length === 0 ? (
              <p className="text-gray-500 italic">No workshops scheduled yet. Create one today!</p>
            ) : (
              // 👇 Changed from sampleWorkshops.map to workshops.map
              workshops.map((ws) => (
                // 👇 Make sure ws.workshop_id matches your DB primary key!
                <div key={ws.workshop_id} className="bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition group">
                  <div className="relative h-48 w-full bg-gray-100 overflow-hidden">
                    <img src={ws.image_url} alt={ws.title} className="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
                    <span className="absolute top-3 left-3 px-3 py-1 rounded-full text-[10px] font-bold uppercase bg-emerald-100 text-emerald-700">
                      Active
                    </span>
                  </div>
                  <div className="p-5 space-y-3">
                    <h3 className="font-serif font-bold text-base text-slate-900 truncate">{ws.title}</h3>
                    <div className="space-y-1.5 text-xs text-gray-500">
                      <p className="flex items-center gap-2"><Calendar size={14} className="text-purple-600" /> {ws.date_added}</p>
                      <p className="flex items-center gap-2"><Users size={14} className="text-purple-600" /> {ws.participants || 0} Registered</p>
                    </div>
                    <div className="flex items-center justify-between pt-3 border-t border-gray-100 text-xs">
                      <span className="font-bold text-purple-600">LKR {ws.price}</span>
                      <div className="flex gap-2">
                        <button className="p-1 hover:text-purple-600"><Edit3 size={15} /></button>
                        <button className="p-1 hover:text-rose-600"><Trash2 size={15} /></button>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 3: ORDER DISPUTES */}
        {activeTab === "disputes" && (
          <div className="space-y-4">
            {isLoading ? (
              <p className="text-gray-500 font-semibold">Loading disputes...</p>
            ) : disputes.length === 0 ? (
              <div className="bg-white border border-dashed border-gray-200 rounded-2xl p-12 text-center space-y-2">
                <ShieldAlert className="w-8 h-8 text-gray-300 mx-auto" />
                <p className="text-sm font-semibold text-gray-600">
                  No disputes opened for your artworks
                </p>
                <p className="text-xs text-gray-400">
                  When a customer opens a dispute within 7 days of purchase, it will
                  appear here for your review.
                </p>
              </div>
            ) : (
              disputes.map((dispute) => {
                const isPending = dispute.status === "Pending Artist Review";
                const custName =
                  `${dispute.customer?.first_name || ""} ${
                    dispute.customer?.last_name || ""
                  }`.trim() || "Customer";

                return (
                  <div
                    key={dispute.id}
                    className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm flex flex-col md:flex-row gap-5"
                  >
                    <img
                      src={
                        dispute.artwork?.image_path ||
                        "https://images.unsplash.com/photo-1579783900882-c0d3dad7b119"
                      }
                      alt={dispute.artwork?.title || "Artwork"}
                      className="w-full md:w-32 h-32 rounded-xl object-cover shrink-0 bg-gray-100"
                    />

                    <div className="flex-1 space-y-2.5 min-w-0">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3 className="font-serif font-bold text-lg text-slate-900">
                            {dispute.artwork?.title || `Artwork #${dispute.art_id}`}
                          </h3>
                          <p className="text-xs text-gray-500">
                            Order #{dispute.order_id} &middot;{" "}
                            {Number(
                              dispute.orders?.total_amount ??
                                dispute.artwork?.price ??
                                0
                            ).toLocaleString()}{" "}
                            LKR &middot; Opened{" "}
                            {new Date(dispute.created_at).toLocaleDateString()}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                            dispute.status === "Pending Artist Review"
                              ? "bg-amber-100 text-amber-800 border-amber-200"
                              : dispute.status === "Artist Approved"
                              ? "bg-blue-100 text-blue-800 border-blue-200"
                              : dispute.status === "Reverse Approved"
                              ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                              : "bg-red-100 text-red-700 border-red-200"
                          }`}
                        >
                          {dispute.status}
                        </span>
                      </div>

                      <div className="p-3 rounded-xl bg-gray-50 border border-gray-100 text-xs space-y-1">
                        <p className="text-gray-500 font-semibold">
                          Customer: {custName}{" "}
                          {dispute.customer?.email
                            ? `(${dispute.customer.email})`
                            : ""}
                        </p>
                        <p className="text-slate-800">
                          <strong>Dispute reason:</strong> {dispute.reason}
                        </p>
                      </div>

                      {dispute.artist_response && (
                        <div className="p-3 rounded-xl bg-purple-50/70 border border-purple-100 text-xs text-purple-900">
                          <strong>Your response:</strong> {dispute.artist_response}
                        </div>
                      )}

                      {dispute.admin_response && (
                        <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-800">
                          <strong>Admin decision note:</strong>{" "}
                          {dispute.admin_response}
                        </div>
                      )}

                      {isPending && (
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setReviewingDispute(dispute);
                              setReviewAction("approve");
                              setReviewReason("");
                              setReviewError(null);
                            }}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold uppercase tracking-wider transition cursor-pointer"
                          >
                            <CheckCircle size={14} />
                            Approve &amp; Send to Admin
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReviewingDispute(dispute);
                              setReviewAction("reject");
                              setReviewReason("");
                              setReviewError(null);
                            }}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-red-200 text-red-600 hover:bg-red-50 text-xs font-bold uppercase tracking-wider transition cursor-pointer"
                          >
                            <XCircle size={14} />
                            Reject Dispute
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      
      {/* Artist Dispute Review Modal */}
      {reviewingDispute && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4"
          onClick={() => {
            if (!isSubmittingReview) setReviewingDispute(null);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {reviewAction === "approve"
                    ? "Approve Dispute for Admin Review"
                    : "Reject Dispute"}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Order #{reviewingDispute.order_id} &middot;{" "}
                  {reviewingDispute.artwork?.title || "Artwork"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewingDispute(null)}
                disabled={isSubmittingReview}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              {reviewAction === "approve"
                ? "Provide a clear, acceptable reason for the Admin team to approve reversing this order."
                : "Explain clearly to the customer why this dispute is being rejected."}
            </p>

            {reviewError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0" />
                <span>{reviewError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitDisputeReview} className="space-y-4">
              <textarea
                rows={4}
                required
                value={reviewReason}
                onChange={(e) => setReviewReason(e.target.value)}
                disabled={isSubmittingReview}
                placeholder={
                  reviewAction === "approve"
                    ? "E.g. Package was damaged in transit; confirmed via courier photos and buyer returned item..."
                    : "E.g. Item was delivered intact and matches listing description; tracking proof attached..."
                }
                className="w-full rounded-xl border border-slate-200 p-3 text-sm text-slate-800 focus:outline-none focus:border-purple-500 resize-none disabled:opacity-50"
              />

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setReviewingDispute(null)}
                  disabled={isSubmittingReview}
                  className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold uppercase tracking-wider hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReview || !reviewReason.trim()}
                  className={`flex-1 py-2.5 px-4 rounded-xl text-white text-xs font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2 ${
                    reviewAction === "approve"
                      ? "bg-emerald-600 hover:bg-emerald-700"
                      : "bg-red-600 hover:bg-red-700"
                  }`}
                >
                  {isSubmittingReview ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      Saving...
                    </>
                  ) : reviewAction === "approve" ? (
                    "Approve & Escalate"
                  ) : (
                    "Confirm Reject"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Order Details & Mark as Shipped Modal */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[3px] p-4"
          onClick={() => {
            if (!isShipping) setSelectedOrder(null);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-5 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  

                   {selectedOrder.artwork?.title || `Artwork #${selectedOrder.art_id}`} · LKR{" "}
                  {Number(
                    selectedOrder.total_amount ?? selectedOrder.artwork?.price ?? 0
                  ).toLocaleString()}
                </h2>

                <p className="text-sm text-slate-500 mt-0.5">
                 Order #{selectedOrder.order_id}
                </p>

              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                disabled={isShipping}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {/* Customer & Shipping Info */}
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-100 text-sm space-y-1.5 text-slate-700">
              <p className="font-bold text-slate-900 uppercase tracking-wider text-xs mb-1">
                Customer & Shipping Details
              </p>
              <p>
                <strong>Buyer:</strong>{" "}
                {selectedOrder.buyer_name ||
                  `${selectedOrder.customer?.first_name || ""} ${
                    selectedOrder.customer?.last_name || ""
                  }`.trim() ||
                  "Customer"}
              </p>
              <p>
                <strong>Email:</strong>{" "}
                {selectedOrder.email || selectedOrder.customer?.email || "Not provided"}
              </p>
              <p>
                <strong>Phone:</strong> {selectedOrder.phone || "Not provided"}
              </p>
              <p>
                <strong>Address:</strong>{" "}
                {[selectedOrder.address, selectedOrder.city, selectedOrder.postal_code]
                  .filter(Boolean)
                  .join(", ") || "Not provided"}
              </p>
            </div>

            {shippingError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
                <AlertCircle size={16} className="shrink-0" />
                <span>{shippingError}</span>
              </div>
            )}

            {/* Shipping Action or Already Shipped View */}
            {["shipped", "delivered"].includes(
              (selectedOrder.status || "").toLowerCase()
            ) ? (
              <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-sm text-blue-900 space-y-1.5">
                <p className="font-bold flex items-center gap-1.5 text-base">
                  <CheckCircle size={18} className="text-blue-600" />
                  {(selectedOrder.status || "").toLowerCase() === "delivered"
                    ? "Delivery Confirmed"
                    : "Order Marked as Shipped"}
                </p>
                {selectedOrder.courier_name && (
                  <p>
                    <strong>Courier:</strong> {selectedOrder.courier_name}
                  </p>
                )}
                {selectedOrder.tracking_number && (
                  <p>
                    <strong>Tracking No:</strong> {selectedOrder.tracking_number}
                  </p>
                )}
                {selectedOrder.shipped_at && (
                  <p>
                    <strong>Shipped At:</strong>{" "}
                    {new Date(selectedOrder.shipped_at).toLocaleString()}
                  </p>
                )}
                {selectedOrder.delivered_at && (
                  <p>
                    <strong>Delivery Confirmed At:</strong>{" "}
                    {new Date(selectedOrder.delivered_at).toLocaleString()}
                  </p>
                )}
              </div>
            ) : (
              <form onSubmit={handleMarkAsShipped} className="space-y-4">
                <div className="space-y-3">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">
                      Courier Service
                    </label>
                    <input
                      type="text"
                      value={courierName}
                      onChange={(e) => setCourierName(e.target.value)}
                      placeholder="e.g. PromptXpress, Domex, Sri Lanka Post"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-base text-slate-800 focus:outline-none focus:border-purple-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">
                      Tracking Number 
                    </label>
                    <input
                      type="text"
                      value={trackingNumber}
                      onChange={(e) => setTrackingNumber(e.target.value)}
                      placeholder="e.g. PX-123456789"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-base text-slate-800 focus:outline-none focus:border-purple-500"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setSelectedOrder(null)}
                    disabled={isShipping}
                    className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 text-slate-700 text-sm font-bold uppercase tracking-wider hover:bg-slate-50 cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={
                      isShipping ||
                      (selectedOrder.status || "").toLowerCase() === "shipped"
                    }
                    className="flex-1 py-2.5 px-4 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-bold uppercase tracking-wider cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {isShipping ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        Updating...
                      </>
                    ) : (
                      <>
                        <Package size={16} />
                        Mark as Shipped
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
