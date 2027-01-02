"use client";

import React, { useState, useEffect } from "react";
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
  Calendar,
  X,
  AlertCircle,
  ShieldAlert
} from "lucide-react";

interface WorkshopEnrollment {
  customer_id: number;
  workshop_id: number;
  registration_date?: string | null;
  attendee_name?: string | null;
  email?: string | null;
  phone?: string | null;
  requirements?: string | null;
  status?: string | null;
  cancellation_reason?: string | null;
  cancelled_at?: string | null;
  workshop?: {
    workshop_id: number;
    title?: string | null;
    image_url?: string | null;
    date?: string | null;
    venue?: string | null;
    category?: string | null;
    seats_left?: number | null;
    artist?: {
      first_name?: string | null;
      last_name?: string | null;
    } | null;
  } | null;
}

interface OrderDispute {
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
}

const DISPUTE_WINDOW_DAYS = 7;

function getDisputeWindowInfo(orderDate?: string | null): {
  canOpen: boolean;
  daysLeft: number;
} {
  if (!orderDate) return { canOpen: false, daysLeft: 0 };
  const orderedAt = new Date(orderDate).getTime();
  if (Number.isNaN(orderedAt)) return { canOpen: false, daysLeft: 0 };
  const elapsedMs = Date.now() - orderedAt;
  const windowMs = DISPUTE_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  if (elapsedMs > windowMs) return { canOpen: false, daysLeft: 0 };
  const daysLeft = Math.max(
    1,
    Math.ceil((windowMs - elapsedMs) / (24 * 60 * 60 * 1000))
  );
  return { canOpen: true, daysLeft };
}

function getDisputeBadgeClasses(status: OrderDispute["status"]): string {
  switch (status) {
    case "Pending Artist Review":
      return "bg-amber-100 text-amber-800 border-amber-200";
    case "Artist Approved":
      return "bg-blue-100 text-blue-800 border-blue-200";
    case "Reverse Approved":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    case "Artist Rejected":
    case "Admin Rejected":
      return "bg-red-100 text-red-700 border-red-200";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
}

export default function CustomerDashboard() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"orders" | "workshops" | "wishlist" | "profile">("orders");
  const [loading, setLoading] = useState(true);

  // Dynamic Data States
  const [customer, setCustomer] = useState<any>(null);
  const [wishlist, setWishlist] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [workshops, setWorkshops] = useState<any[]>([]);

  // Cancel workshop reservation modal state
  const [cancellingEnrollment, setCancellingEnrollment] =
    useState<WorkshopEnrollment | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);

  // Order dispute states
  const [disputesByOrder, setDisputesByOrder] = useState<Record<number, OrderDispute>>({});
  const [disputingOrder, setDisputingOrder] = useState<{
    order_id: number;
    art_id?: number;
    order_date?: string | null;
    artwork?: {
      art_id: number;
      title?: string | null;
      artist_id?: number | null;
      artist?: {
        first_name?: string | null;
        last_name?: string | null;
        email?: string | null;
      } | null;
    } | null;
  } | null>(null);
  const [disputeReason, setDisputeReason] = useState("");
  const [disputeError, setDisputeError] = useState<string | null>(null);
  const [isSubmittingDispute, setIsSubmittingDispute] = useState(false);

  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
  const [isConfirmingDelivery, setIsConfirmingDelivery] = useState(false);
  const [deliveryError, setDeliveryError] = useState<string | null>(null);

  // Fetch logged-in customer's details, orders, and wishlist items on load
  useEffect(() => {
    async function loadDashboardData() {
      setLoading(true);

      // 1. Get Logged-in Auth User
      const { data: { user } } = await supabase.auth.getUser();

      if (!user) {
        setLoading(false);
        router.push("/auth/login");
        return;
      }

      // 2. Fetch Customer Details from public.customer safely
      let { data: customerDataArray } = await supabase
        .from("customer")
        .select("*")
        .eq("auth_id", user.id)
        .limit(1);

      let customerData = customerDataArray && customerDataArray.length > 0 ? customerDataArray[0] : null;

      // Fallback by email if auth_id was not yet linked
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

      // If still no customer record, create one
      if (!customerData) {
        const fullName = user.user_metadata?.full_name || user.email?.split("@")[0] || "Customer";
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

        // 3. Fetch Wishlist Joined with Artwork & Artist Details (FIXED: artwork_id typo)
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

        // 4. Fetch Customer Orders
        const { data: ordersData, error: ordersError } = await supabase
          .from("orders")
          .select(`
            order_id,
            art_id,
            order_date,
            total_amount,
            status,
            buyer_name,
            phone,
            address,
            city,
            postal_code,
            courier_name,
            tracking_number,
            shipped_at,
            delivered_at,
            artwork:artwork!fk_artwork_link (
              art_id,
              artist_id,
              title,
              image_path,
              price,
              artist (
                first_name,
                last_name,
                email
              )
            )
          `)
          .eq("customer_id", customerData.customer_id)
          .order("order_date", { ascending: false });

        if (!ordersError && ordersData) {
          setOrders(ordersData);
        }

        // 4b. Fetch Customer Disputes
        const { data: disputesData, error: disputesError } = await supabase
          .from("disputes")
          .select("*")
          .eq("customer_id", customerData.customer_id);

        if (!disputesError && disputesData) {
          const mapped: Record<number, OrderDispute> = {};
          for (const d of disputesData as OrderDispute[]) {
            mapped[Number(d.order_id)] = d;
          }
          setDisputesByOrder(mapped);
        }

        // 5. Fetch Enrolled Workshops from public.customer_workshop
        const { data: enrollmentsData, error: enrollmentsError } = await supabase
          .from("customer_workshop")
          .select(`
            customer_id,
            workshop_id,
            registration_date,
            attendee_name,
            email,
            phone,
            requirements,
            status,
            cancellation_reason,
            cancelled_at,
            workshop (
              workshop_id,
              title,
              image_url,
              date,
              venue,
              category,
              seats_left,
              artist (
                first_name,
                last_name
              )
            )
          `)
          .eq("customer_id", customerData.customer_id)
          .order("registration_date", { ascending: false });

        if (enrollmentsError) {
          console.error(
            "Error fetching enrolled workshops:",
            enrollmentsError.message || enrollmentsError
          );
        } else if (enrollmentsData) {
          setWorkshops(enrollmentsData);
        }
      }

      setLoading(false);
    }

    loadDashboardData();
  }, [router]);

  // Remove item from Wishlist directly inside Dashboard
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

  // Cancel workshop reservation with required reason
  const handleConfirmCancelWorkshop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancellingEnrollment || !customer || isCancelling) return;

    const trimmedReason = cancelReason.trim();
    if (!trimmedReason) {
      setCancelError("Please provide a reason for cancelling your reservation.");
      return;
    }

    setIsCancelling(true);
    setCancelError(null);

    const cancelledAt = new Date().toISOString();
    const { error } = await supabase
      .from("customer_workshop")
      .update({
        status: "Cancelled",
        cancellation_reason: trimmedReason,
        cancelled_at: cancelledAt,
      })
      .eq("customer_id", customer.customer_id)
      .eq("workshop_id", cancellingEnrollment.workshop_id);

    if (error) {
      setCancelError(error.message || "Failed to cancel reservation.");
      setIsCancelling(false);
      return;
    }

    // Update UI immediately
    setWorkshops((prev) =>
      prev.map((item) =>
        item.workshop_id === cancellingEnrollment.workshop_id
          ? {
              ...item,
              status: "Cancelled",
              cancellation_reason: trimmedReason,
              cancelled_at: cancelledAt,
            }
          : item
      )
    );

    // Send cancellation confirmation email (non-blocking)
    try {
      const ws = cancellingEnrollment.workshop;
      const recipientEmail = cancellingEnrollment.email || customer.email;
      if (recipientEmail) {
        const workshopUrl =
          typeof window !== "undefined"
            ? `${window.location.origin}/workshops/${cancellingEnrollment.workshop_id}`
            : undefined;

        await fetch("/api/email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "workshop_reservation_cancelled",
            recipientEmail,
            recipientName:
              cancellingEnrollment.attendee_name ||
              `${customer.first_name || ""} ${customer.last_name || ""}`.trim(),
            itemTitle: ws?.title || "ArtVault Workshop",
            itemLink: workshopUrl,
            workshopDate: ws?.date || undefined,
            workshopVenue: ws?.venue || "ArtVault Studio",
            cancellationReason: trimmedReason,
          }),
        });
      }
    } catch (emailErr) {
      console.warn("Cancellation email could not be sent:", emailErr);
    }

    setIsCancelling(false);
    setCancellingEnrollment(null);
    setCancelReason("");
    setCancelError(null);
  };

  // Submit a new dispute for an artwork order (only within 7 days)
  const handleSubmitDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputingOrder || !customer || isSubmittingDispute) return;

    const trimmedReason = disputeReason.trim();
    if (!trimmedReason) {
      setDisputeError("Please describe the issue to open a dispute.");
      return;
    }

    const windowInfo = getDisputeWindowInfo(disputingOrder.order_date);
    if (!windowInfo.canOpen) {
      setDisputeError("Disputes can only be opened within 7 days of the order date.");
      return;
    }

    const artId = disputingOrder.artwork?.art_id ?? disputingOrder.art_id;
    const artistId = disputingOrder.artwork?.artist_id;
    if (!artId || !artistId) {
      setDisputeError("Unable to identify the artwork or artist for this order.");
      return;
    }

    setIsSubmittingDispute(true);
    setDisputeError(null);

    const { data: created, error } = await supabase
      .from("disputes")
      .insert({
        order_id: disputingOrder.order_id,
        art_id: artId,
        customer_id: customer.customer_id,
        artist_id: artistId,
        reason: trimmedReason,
        status: "Pending Artist Review",
      })
      .select("*")
      .single();

    if (error || !created) {
      setDisputeError(error?.message || "Failed to open dispute. Please try again.");
      setIsSubmittingDispute(false);
      return;
    }

    const disputeRecord = created as OrderDispute;
    setDisputesByOrder((prev) => ({
      ...prev,
      [Number(disputingOrder.order_id)]: disputeRecord,
    }));

    // Notify artist by email (non-blocking)
    try {
      const artistObj = disputingOrder.artwork?.artist;
      const artistEmail = artistObj?.email;
      if (artistEmail) {
        const artistName = `${artistObj?.first_name || ""} ${
          artistObj?.last_name || ""
        }`.trim();
        await fetch("/api/email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "dispute_opened",
            recipientEmail: artistEmail,
            recipientName: artistName || "Artist",
            itemTitle: disputingOrder.artwork?.title || "Artwork",
            orderId: disputingOrder.order_id,
            disputeReason: trimmedReason,
            itemLink:
              typeof window !== "undefined"
                ? `${window.location.origin}/artist-dashboard`
                : undefined,
          }),
        });
      }
    } catch (emailErr) {
      console.warn("Dispute email could not be sent:", emailErr);
    }

    setIsSubmittingDispute(false);
    setDisputingOrder(null);
    setDisputeReason("");
    setDisputeError(null);
  };

  const handleMarkAsReceived = async () => {
    if (!selectedOrder || isConfirmingDelivery) return;

    setIsConfirmingDelivery(true);
    setDeliveryError(null);
    const deliveredAt = new Date().toISOString();

    const { error } = await supabase
      .from("orders")
      .update({ status: "Delivered", delivered_at: deliveredAt })
      .eq("order_id", selectedOrder.order_id);

    if (error) {
      setDeliveryError(error.message || "Failed to update order status.");
      setIsConfirmingDelivery(false);
      return;
    }

    const updatedOrder = {
      ...selectedOrder,
      status: "Delivered",
      delivered_at: deliveredAt,
    };
    setOrders((prev) =>
      prev.map((o) =>
        o.order_id === selectedOrder.order_id ? updatedOrder : o
      )
    );
    setSelectedOrder(updatedOrder);
    setIsConfirmingDelivery(false);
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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <Package size={22} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">Purchased Art</p>
              <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{orders.length}</h3>
            </div>
          </div>

          <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Video size={22} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">My Workshops</p>
              <h3 className="text-2xl font-bold text-slate-900 mt-0.5">
                {workshops.filter((w) => w.status !== "Cancelled").length}
              </h3>
            </div>
          </div>

          <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <Heart size={22} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">Wishlist Items</p>
              <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{wishlist.length}</h3>
            </div>
          </div>

          <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <DollarSign size={22} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">Total Spent</p>
              <h3 className="text-2xl font-bold text-slate-900 mt-0.5">
                {orders.reduce((acc, order) => acc + (Number(order.total_amount) || 0), 0).toLocaleString("en-US", { minimumFractionDigits: 2 })} LKR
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
                const dispute = disputesByOrder[Number(order.order_id)];
                const windowInfo = getDisputeWindowInfo(order.order_date);
                const isReversed =
                  order.status === "Reversed" ||
                  dispute?.status === "Reverse Approved";

                return (
                  <div key={order.order_id} className="bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition group flex flex-col">
                    <div className="relative h-48 w-full bg-gray-100 overflow-hidden">
                      <img 
                        src={art?.image_path || "https://images.unsplash.com/photo-1579783900882-c0d3dad7b119"} 
                        alt={art?.title || "Artwork"} 
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300" 
                      />
                      {order.status && (
                        <span
                          className={`absolute top-3 left-3 text-[10px] font-bold text-white px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                            isReversed 
                            ?"bg-slate-600"
                            : (order.status || "").toLowerCase() === "delivered"
                            ? "bg-emerald-600"
                            : (order.status || "").toLowerCase() === "shipped"
                            ? "bg-blue-600"
                            : "bg-purple-600"
                            }`}
                        >
                          {isReversed ? "Reversed" : order.status}
                        </span>
                      )}
                    </div>
                    <div className="p-5 space-y-3 flex-1 flex flex-col justify-between">
                      <div className="space-y-2">
                        {art?.art_id ? (
                          <h3 className="font-serif font-bold text-base text-slate-900 truncate">
                            <Link
                              href={`/artworks/${art.art_id}`}
                              className="hover:text-purple-600 transition"
                            >
                              {art.title || "Artwork Order"}
                            </Link>
                          </h3>
                        ) : (
                          <h3 className="font-serif font-bold text-base text-slate-900 truncate">
                            {art?.title || "Artwork Order"}
                          </h3>
                        )}
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-gray-400">
                            {order.order_date ? new Date(order.order_date).toLocaleDateString() : ""}
                          </span>
                          <span className="font-bold text-purple-600">
                            {Number(order.total_amount || 0).toLocaleString()} LKR
                          </span>
                        </div>

                        {dispute && (
                          <div className="p-2.5 rounded-xl border bg-slate-50 border-slate-200 space-y-1.5 text-[11px]">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wider ${getDisputeBadgeClasses(
                                dispute.status
                              )}`}
                            >
                              {dispute.status}
                            </span>
                            <p className="text-slate-600">
                              <strong className="text-slate-700">Your reason:</strong>{" "}
                              {dispute.reason}
                            </p>
                            {dispute.artist_response && (
                              <p className="text-slate-600">
                                <strong className="text-slate-700">Artist note:</strong>{" "}
                                {dispute.artist_response}
                              </p>
                            )}
                            {dispute.admin_response && (
                              <p className="text-slate-600">
                                <strong className="text-slate-700">Admin note:</strong>{" "}
                                {dispute.admin_response}
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                      {!dispute && (
                        <div className="pt-3 border-t border-gray-100 space-y-2" >
                          <button
                          type="button"
                          onClick={() => setSelectedOrder(order)}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full text-xs font-bold border border-purple-200 text-purple-600 bg-purple-50/50 hover:bg-purple-100 transition cursor-pointer"
                        >
                          <Package size={13} />
                          View Order Details
                        </button>

                          {isReversed ? (
                            <p className="text-[11px] text-slate-400 font-medium text-center">
                              Order reversed
                            </p>
                          ) : windowInfo.canOpen ? (
                            <button
                              type="button"
                              onClick={() => {
                                setDisputingOrder(order);
                                setDisputeReason("");
                                setDisputeError(null);
                              }}
                              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full text-xs font-bold border border-amber-300 text-amber-700 bg-amber-50/70 hover:bg-amber-100 transition cursor-pointer"
                            >
                              <ShieldAlert size={13} />
                              Open Dispute ({windowInfo.daysLeft}d left)
                            </button>
                          ) : (
                            <p className="text-[11px] text-gray-400 text-center">
                              Dispute window closed (7-day limit)
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 2: ENROLLED WORKSHOPS */}
        {activeTab === "workshops" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {workshops.length === 0 ? (
              <div className="col-span-full py-12 text-center bg-white border border-dashed border-gray-200 rounded-2xl">
                <p className="text-sm text-gray-500">
                  You haven&apos;t enrolled in any workshops yet.
                </p>
                <Link
                  href="/workshops"
                  className="mt-3 inline-block text-xs font-bold text-purple-600 hover:underline"
                >
                  Browse Workshops
                </Link>
              </div>
            ) : (
              workshops.map((enrollment) => {
                const ws = enrollment.workshop;
                const isCancelled = enrollment.status === "Cancelled";
                const instructorName = ws?.artist
                  ? `${ws.artist.first_name || ""} ${ws.artist.last_name || ""}`.trim()
                  : null;

                return (
                  <div
                    key={enrollment.workshop_id}
                    className={`bg-white border rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition group flex flex-col ${
                      isCancelled ? "border-red-100 opacity-90" : "border-gray-100"
                    }`}
                  >
                    <div className="relative h-48 w-full bg-gray-100 overflow-hidden">
                      <img
                        src={
                          ws?.image_url ||
                          "https://images.unsplash.com/photo-1579783900882-c0d3dad7b119"
                        }
                        alt={ws?.title || "Workshop"}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                      <span
                        className={`absolute top-3 left-3 text-[10px] font-bold text-white px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                          isCancelled ? "bg-red-500" : "bg-emerald-600"
                        }`}
                      >
                        {isCancelled ? "Cancelled" : "Confirmed"}
                      </span>
                    </div>

                    <div className="p-5 space-y-3 flex-1 flex flex-col justify-between">
                      <div className="space-y-1.5">
                        <h3 className="font-serif font-bold text-base text-slate-900 truncate">
                          {ws?.title || `Workshop #${enrollment.workshop_id}`}
                        </h3>
                        {instructorName && (
                          <p className="text-xs text-gray-500">By {instructorName}</p>
                        )}
                        <div className="text-xs text-gray-500 space-y-1 pt-1">
                          <p className="flex items-center gap-1.5">
                            <Calendar size={12} className="text-purple-600 shrink-0" />
                            <span>
                              {ws?.date
                                ? new Date(ws.date).toLocaleDateString("en-US", {
                                    month: "short",
                                    day: "numeric",
                                    year: "numeric",
                                  })
                                : "TBA"}
                            </span>
                          </p>
                          {ws?.venue && (
                            <p className="flex items-center gap-1.5 truncate">
                              <MapPin size={12} className="text-purple-600 shrink-0" />
                              <span className="truncate">{ws.venue}</span>
                            </p>
                          )}
                          {enrollment.registration_date && (
                            <p className="text-[11px] text-gray-400">
                              Registered:{" "}
                              {new Date(
                                enrollment.registration_date
                              ).toLocaleDateString()}
                            </p>
                          )}
                        </div>

                        {isCancelled && enrollment.cancellation_reason && (
                          <div className="mt-2 p-2.5 rounded-xl bg-red-50 border border-red-100 text-[11px] text-red-700 space-y-0.5">
                            <p className="font-bold uppercase tracking-wider text-[10px]">
                              Cancellation Reason
                            </p>
                            <p>{enrollment.cancellation_reason}</p>
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t border-gray-100 flex items-center gap-2">
                        <Link
                          href={`/workshops/${enrollment.workshop_id}`}
                          className="flex-1 text-center px-3 py-2 rounded-full text-xs font-bold border border-purple-200 text-purple-600 hover:bg-purple-50 transition"
                        >
                          View Workshop
                        </Link>
                        {!isCancelled && (
                          <button
                            type="button"
                            onClick={() => {
                              setCancellingEnrollment(enrollment);
                              setCancelReason("");
                              setCancelError(null);
                            }}
                            className="flex-1 text-center px-3 py-2 rounded-full text-xs font-bold border border-red-200 text-red-600 hover:bg-red-50 transition cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 3: DYNAMIC WISHLIST (FROM SUPABASE) */}
        {activeTab === "wishlist" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {wishlist.length === 0 ? (
              <div className="col-span-full py-12 text-center bg-white border border-dashed border-gray-200 rounded-2xl">
                <p className="text-sm text-gray-500">Your wishlist is currently empty.</p>
                <Link href="/artworks" className="mt-3 inline-block text-xs font-bold text-purple-600 hover:underline">
                  Browse Gallery to Add Artworks
                </Link>
              </div>
            ) : (
              wishlist.map((item) => {
                const art = item.artwork;
                return (
                  <div
                    key={item.id}
                    role="link"
                    tabIndex={0}
                    onClick={() => {
                      if (art?.art_id) router.push(`/artworks/${art.art_id}`);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        if (art?.art_id) router.push(`/artworks/${art.art_id}`);
                      }
                    }}
                    className="bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition group relative cursor-pointer"
                  >
                    {/* Delete Button */}
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        handleRemoveFromWishlist(item.id);
                      }}
                      title="Remove from Wishlist"
                      className="absolute top-3 right-3 z-10 p-2 bg-white/90 hover:bg-red-500 hover:text-white text-gray-600 rounded-full transition shadow-md"
                    >
                      <Trash2 size={14} />
                    </button>

                    <div className="relative h-48 w-full bg-gray-100 overflow-hidden">
                      <img 
                        src={art?.image_path || "https://images.unsplash.com/photo-1579783900882-c0d3dad7b119"} 
                        alt={art?.title || "Artwork"} 
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300" 
                      />
                    </div>

                    <div className="p-5 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-serif font-bold text-base text-slate-900 truncate">{art?.title || "Untitled Artwork"}</h3>
                          <p className="text-xs text-gray-500">
                            By {art?.artist?.first_name || ""} {art?.artist?.last_name || ""}
                          </p>
                        </div>
                        <span className="font-bold text-xs text-purple-600">
                          {art?.price ? `${Number(art.price).toLocaleString()} LKR` : "N/A"}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 4: PERSONAL DETAILS */}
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
                <p className="font-bold text-slate-800">{customer?.mobile_no || customer?.phone || "N/A"}</p>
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

      {/* Open Artwork Dispute Modal */}
      {disputingOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4"
          onClick={() => {
            if (!isSubmittingDispute) setDisputingOrder(null);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Open artwork order dispute"
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <ShieldAlert size={18} className="text-amber-600" />
                  Open Dispute
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Order #{disputingOrder.order_id} &middot;{" "}
                  {disputingOrder.artwork?.title || "Artwork"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDisputingOrder(null)}
                disabled={isSubmittingDispute}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer"
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 leading-relaxed">
              Because artists handle shipping directly, your dispute goes to the{" "}
              <strong>artist first</strong>. If the artist approves it with an
              acceptable reason, our <strong>Admin team</strong> reviews and approves
              the reverse order.
            </div>

            {disputeError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0" />
                <span>{disputeError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitDispute} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  Describe the Issue *
                </label>
                <textarea
                  rows={4}
                  required
                  value={disputeReason}
                  onChange={(e) => setDisputeReason(e.target.value)}
                  placeholder="E.g. Damaged during delivery, wrong artwork received, item not delivered..."
                  disabled={isSubmittingDispute}
                  className="w-full rounded-xl border border-slate-200 p-3 text-sm text-slate-800 focus:outline-none focus:border-amber-500 resize-none disabled:opacity-50"
                />
              </div>

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setDisputingOrder(null)}
                  disabled={isSubmittingDispute}
                  className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold uppercase tracking-wider hover:bg-slate-50 transition cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingDispute || !disputeReason.trim()}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold uppercase tracking-wider transition cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isSubmittingDispute ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    "Submit Dispute"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Order Details Modal */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4"
          onClick={() => setSelectedOrder(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Order details"
        >
          <div
            className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 sm:p-8 space-y-5 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  Order #{selectedOrder.order_id}
                </h2>
                <p className="text-sm text-slate-500 mt-0.5">
                  {selectedOrder.artwork?.title || "Artwork"} · LKR{" "}
                  {Number(selectedOrder.total_amount || 0).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Shipping Status Box */}
            {(selectedOrder.status || "").toLowerCase() === "shipped" ? (
              <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-sm text-blue-900 space-y-1.5">
                <p className="font-bold text-blue-800">
                  Awaiting Delivery — Your artwork is on the way.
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
                    <strong>Shipped On:</strong>{" "}
                    {new Date(selectedOrder.shipped_at).toLocaleString()}
                  </p>
                )}
              </div>
            ) : (selectedOrder.status || "").toLowerCase() !== "delivered" ? (
              <div className="p-4 rounded-xl bg-purple-50 border border-purple-200 text-sm text-purple-900">
                <p className="font-semibold">
                  Status: {selectedOrder.status || "Paid"} — Waiting for the artist to ship your order.
                </p>
              </div>
            ) : null}

            {/* Delivery Details */}
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-100 text-sm space-y-2 text-slate-700">
              <p className="font-bold text-slate-900 uppercase tracking-wider text-xs mb-1">
                Delivery Details
              </p>
              <p>
                <strong>Recipient:</strong> {selectedOrder.buyer_name || "N/A"}
              </p>
              <p>
                <strong>Phone:</strong> {selectedOrder.phone || "N/A"}
              </p>
              <p>
                <strong>Address:</strong>{" "}
                {[selectedOrder.address, selectedOrder.city, selectedOrder.postal_code]
                  .filter(Boolean)
                  .join(", ") || "N/A"}
              </p>
              <p>
                <strong>Ordered On:</strong>{" "}
                {selectedOrder.order_date
                  ? new Date(selectedOrder.order_date).toLocaleString()
                  : "N/A"}
              </p>
            </div>
            {deliveryError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0" />
                <span>{deliveryError}</span>
              </div>
            )}

            {(selectedOrder.status || "").toLowerCase() === "shipped" && (
              <button
                type="button"
                onClick={handleMarkAsReceived}
                disabled={isConfirmingDelivery}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold uppercase tracking-wider transition cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isConfirmingDelivery ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    Confirming...
                  </>
                ) : (
                  "Mark as Received"
                )}
              </button>
            )}

            {(selectedOrder.status || "").toLowerCase() === "delivered" && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold text-center space-y-1">
                <p>✓ Delivery Confirmed — Thank you for your order!</p>
                {selectedOrder.delivered_at && (
                  <p className="font-normal">
                    Confirmed on: {new Date(selectedOrder.delivered_at).toLocaleString()}
                  </p>
                )}
              </div>
            )}



            <button
              type="button"
              onClick={() => setSelectedOrder(null)}
              className="w-full py-2.5 px-4 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-bold uppercase tracking-wider transition cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Cancel Workshop Reservation Modal */}
      {cancellingEnrollment && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4"
          onClick={() => {
            if (!isCancelling) setCancellingEnrollment(null);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Cancel workshop reservation"
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Cancel Reservation
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {cancellingEnrollment.workshop?.title || "Workshop"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCancellingEnrollment(null)}
                disabled={isCancelling}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer"
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            {cancelError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0" />
                <span>{cancelError}</span>
              </div>
            )}

            <form onSubmit={handleConfirmCancelWorkshop} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  Reason for Cancellation *
                </label>
                <textarea
                  rows={4}
                  required
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Let us know why you're cancelling your seat..."
                  disabled={isCancelling}
                  className="w-full rounded-xl border border-slate-200 p-3 text-sm text-slate-800 focus:outline-none focus:border-red-400 resize-none disabled:opacity-50"
                />
              </div>

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setCancellingEnrollment(null)}
                  disabled={isCancelling}
                  className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold uppercase tracking-wider hover:bg-slate-50 transition cursor-pointer disabled:opacity-50"
                >
                  Keep Reservation
                </button>
                <button
                  type="submit"
                  disabled={isCancelling || !cancelReason.trim()}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold uppercase tracking-wider transition cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isCancelling ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      Cancelling...
                    </>
                  ) : (
                    "Confirm Cancel"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}