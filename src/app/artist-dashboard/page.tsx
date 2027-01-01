"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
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
  UserCog,
  Loader2,
  X,
  Lock,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

const FALLBACK_ART_IMAGE =
  "https://images.unsplash.com/photo-1541701494587-cb58502866ab?auto=format&fit=crop&w=500&q=80";

const FALLBACK_WORKSHOP_IMAGE =
  "https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&w=500&q=80";

const ARTIST_CATEGORIES = [
  "Neon-Noir",
  "Realism",
  "Minimalism",
  "Geometric Abstract Artist",
  "Surrealism",
  "Contemporary Abstract Painter",
  "Expressionism",
];

export default function ArtistDashboard() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"artworks" | "workshops" | "profile">("artworks");
  const [loading, setLoading] = useState(true);

  const [artist, setArtist] = useState<any>(null);
  const [artworks, setArtworks] = useState<any[]>([]);
  const [workshops, setWorkshops] = useState<any[]>([]);
  const [totalRevenue, setTotalRevenue] = useState<number>(0);

  // Edit Profile Modal States
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileStatus, setProfileStatus] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Avatar Upload States
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string>("");

  const [formData, setFormData] = useState({
    first_name: "",
    last_name: "",
    email: "",
    category: "",
    bio: "",
    password: "",
    confirmPassword: "",
  });

  const getArtistAvatarUrl = (row: any) =>
    row?.avatar_url || row?.profile_image || row?.image_path || "";

  const loadDashboardData = useCallback(async () => {
    setLoading(true);

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setLoading(false);
      router.push("/auth/login");
      return;
    }

    // 1. Fetch artist record by auth_id, fallback to email
    let { data: artistRows } = await supabase
      .from("artist")
      .select("*")
      .eq("auth_id", user.id)
      .limit(1);

    let artistData = artistRows && artistRows.length > 0 ? artistRows[0] : null;

    if (!artistData && user.email) {
      const { data: byEmail } = await supabase
        .from("artist")
        .select("*")
        .eq("email", user.email)
        .limit(1);

      if (byEmail && byEmail.length > 0) {
        artistData = byEmail[0];
        await supabase
          .from("artist")
          .update({ auth_id: user.id })
          .eq("artist_id", artistData.artist_id);
      }
    }

    if (!artistData) {
      setLoading(false);
      return;
    }

    setArtist(artistData);
    setAvatarPreview(getArtistAvatarUrl(artistData));
    setAvatarFile(null);

    setFormData({
      first_name: artistData.first_name || "",
      last_name: artistData.last_name || "",
      email: artistData.email || user.email || "",
      category: artistData.category || artistData.specialty || "",
      bio: artistData.bio || "",
      password: "",
      confirmPassword: "",
    });

    const artistId = artistData.artist_id;

    // 2. Fetch Artworks for this artist
    const { data: artsData, error: artsError } = await supabase
      .from("artwork")
      .select("*")
      .eq("artist_id", artistId)
      .order("art_id", { ascending: false });

    const artsList = !artsError && artsData ? artsData : [];
    setArtworks(artsList);

    // 3. Fetch Workshops for this artist
    const { data: wsData, error: wsError } = await supabase
      .from("workshop")
      .select("*")
      .eq("artist_id", artistId)
      .order("workshop_id", { ascending: false });

    const wsList = !wsError && wsData ? wsData : [];
    setWorkshops(wsList);

    // 4. Calculate Revenue from orders linked to this artist's artworks (if available)
    const artIds = artsList.map((a: any) => a.art_id).filter(Boolean);
    if (artIds.length > 0) {
      const { data: ordersData, error: ordersError } = await supabase
        .from("orders")
        .select("total_amount, artwork_id")
        .in("artwork_id", artIds);

      if (!ordersError && ordersData) {
        const sum = ordersData.reduce((acc: number, row: any) => acc + (Number(row.total_amount) || 0), 0);
        setTotalRevenue(sum);
      } else {
        setTotalRevenue(0);
      }
    } else {
      setTotalRevenue(0);
    }

    setLoading(false);
  }, [router]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  const openEditProfile = () => {
    setProfileStatus(null);
    setAvatarFile(null);
    setAvatarPreview(getArtistAvatarUrl(artist));
    setFormData({
      first_name: artist?.first_name || "",
      last_name: artist?.last_name || "",
      email: artist?.email || "",
      category: artist?.category || artist?.specialty || "",
      bio: artist?.bio || "",
      password: "",
      confirmPassword: "",
    });
    setIsEditingProfile(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileStatus(null);

    if (!artist) return;

    if (!formData.first_name.trim() || !formData.email.trim()) {
      setProfileStatus({ type: "error", text: "First name and email are required." });
      return;
    }

    if (formData.password) {
      if (formData.password.length < 6) {
        setProfileStatus({ type: "error", text: "Password must be at least 6 characters." });
        return;
      }
      if (formData.password !== formData.confirmPassword) {
        setProfileStatus({ type: "error", text: "Passwords do not match." });
        return;
      }
    }

    setSavingProfile(true);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const emailChanged = Boolean(user?.email && formData.email.trim() !== user.email);
      const passwordChanged = Boolean(formData.password);

      const authUpdates: { email?: string; password?: string; data?: Record<string, any> } = {
        data: {
          full_name: `${formData.first_name.trim()} ${formData.last_name.trim()}`.trim(),
        },
      };

      if (emailChanged) {
        authUpdates.email = formData.email.trim();
      }
      if (passwordChanged) {
        authUpdates.password = formData.password;
      }

      if (user && (emailChanged || passwordChanged || authUpdates.data?.full_name)) {
        const { error: authError } = await supabase.auth.updateUser(authUpdates);
        if (authError) throw authError;
      }

      let avatarUrl = getArtistAvatarUrl(artist) || null;

      if (avatarFile) {
        const fileExt = avatarFile.name.split(".").pop() || "jpg";
        const filePath = `${artist.artist_id}-${Date.now()}.${fileExt}`;

        const { error: uploadError } = await supabase.storage
          .from("avatars")
          .upload(filePath, avatarFile, { upsert: true });

        if (uploadError) throw uploadError;

        const { data: publicUrlData } = supabase.storage
          .from("avatars")
          .getPublicUrl(filePath);

        avatarUrl = publicUrlData.publicUrl;
      }

      const updatePayload: Record<string, any> = {
        first_name: formData.first_name.trim(),
        last_name: formData.last_name.trim(),
        email: formData.email.trim(),
        category: formData.category.trim() || null,
        bio: formData.bio.trim() || null,
      };

      if (avatarUrl) {
        if ("avatar_url" in artist) {
          updatePayload.avatar_url = avatarUrl;
        }
        if ("profile_image" in artist) {
          updatePayload.profile_image = avatarUrl;
        }
        if (!("avatar_url" in artist) && !("profile_image" in artist)) {
          updatePayload.avatar_url = avatarUrl;
        }
      }

      const { data: updatedArtist, error: dbError } = await supabase
        .from("artist")
        .update(updatePayload)
        .eq("artist_id", artist.artist_id)
        .select("*")
        .single();

      if (dbError) throw dbError;

      setArtist(updatedArtist);
      setAvatarFile(null);
      setAvatarPreview(getArtistAvatarUrl(updatedArtist));
      setFormData((prev) => ({ ...prev, password: "", confirmPassword: "" }));
      setProfileStatus({
        type: "success",
        text: emailChanged
          ? "Profile updated! Check your new email inbox to confirm the email change."
          : "Artist profile updated successfully!",
      });

      setTimeout(() => {
        setIsEditingProfile(false);
      }, 1200);
    } catch (err: any) {
      setProfileStatus({
        type: "error",
        text: err?.message || "Failed to update artist profile.",
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleDeleteArtwork = async (artId: number | string) => {
    const { error } = await supabase.from("artwork").delete().eq("art_id", artId);
    if (!error) {
      setArtworks((prev) => prev.filter((item) => item.art_id !== artId));
    } else {
      console.error("Failed to delete artwork:", error.message || error);
    }
  };

  const handleDeleteWorkshop = async (workshopId: number | string) => {
    const { error } = await supabase.from("workshop").delete().eq("workshop_id", workshopId);
    if (!error) {
      setWorkshops((prev) => prev.filter((item) => item.workshop_id !== workshopId));
    } else {
      console.error("Failed to delete workshop:", error.message || error);
    }
  };

  const pendingCount =
    artworks.filter((a) => (a.status || "").toLowerCase() === "pending").length +
    workshops.filter((w) => (w.status || "").toLowerCase() === "pending").length;

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50">
        <Loader2 size={32} className="animate-spin text-purple-600 mb-2" />
        <p className="text-xs text-gray-500 font-medium">Loading artist dashboard...</p>
      </div>
    );
  }

  if (!artist) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 p-6 text-center">
        <h2 className="text-xl font-bold text-slate-900 mb-2">Artist Profile Not Found</h2>
        <p className="text-xs text-gray-500 mb-4">
          Your account is not linked to an artist profile yet.
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-2 bg-purple-600 text-white px-4 py-2.5 rounded-full text-xs font-bold"
        >
          <ArrowLeft size={14} /> Back to Home
        </Link>
      </div>
    );
  }

  const currentAvatar = getArtistAvatarUrl(artist);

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
              Welcome back, {artist.first_name || "Artist"}
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 mt-1">
              Manage your portfolio, host interactive workshops, and update your artist profile.
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-3">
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
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 sm:px-12 mt-8 space-y-8">
        {/* Stats Cards Overview */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <ImageIcon size={22} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">Total Artworks</p>
              <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{artworks.length}</h3>
            </div>
          </div>

          <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Video size={22} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">Workshops Hosted</p>
              <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{workshops.length}</h3>
            </div>
          </div>

          <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <DollarSign size={22} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">Total Revenue</p>
              <h3 className="text-2xl font-bold text-slate-900 mt-0.5">
                {totalRevenue.toLocaleString("en-US", { minimumFractionDigits: 2 })} LKR
              </h3>
            </div>
          </div>

          <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock size={22} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">Pending Approvals</p>
              <h3 className="text-2xl font-bold text-slate-900 mt-0.5">{pendingCount}</h3>
            </div>
          </div>
        </div>

        {/* Tab Selection */}
        <div className="border-b border-gray-200 flex items-center gap-8 overflow-x-auto">
          <button
            type="button"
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
            type="button"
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
            type="button"
            onClick={() => setActiveTab("profile")}
            className={`pb-3 text-sm font-bold border-b-2 transition whitespace-nowrap ${
              activeTab === "profile"
                ? "border-purple-600 text-purple-600"
                : "border-transparent text-gray-400 hover:text-gray-600"
            }`}
          >
            Artist Profile
          </button>
        </div>

        {/* TAB 1: ARTWORKS GRID */}
        {activeTab === "artworks" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {artworks.length === 0 ? (
              <div className="col-span-full py-12 text-center bg-white border border-dashed border-gray-200 rounded-2xl">
                <p className="text-sm text-gray-500">No artworks uploaded yet.</p>
                <Link
                  href="/artworks/upload"
                  className="mt-3 inline-block text-xs font-bold text-purple-600 hover:underline"
                >
                  Upload Your First Artwork
                </Link>
              </div>
            ) : (
              artworks.map((art) => {
                const status = art.status || "Pending";
                const isApproved = status.toLowerCase() === "approved";
                return (
                  <div
                    key={art.art_id}
                    className="bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition group"
                  >
                    <div className="relative h-48 w-full bg-gray-100 overflow-hidden">
                      <img
                        src={art.image_path || art.image_url || FALLBACK_ART_IMAGE}
                        alt={art.title || "Artwork"}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                      <span
                        className={`absolute top-3 left-3 px-3 py-1 rounded-full text-[10px] font-bold uppercase ${
                          isApproved ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
                        }`}
                      >
                        {status}
                      </span>
                    </div>
                    <div className="p-5 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-serif font-bold text-base text-slate-900 truncate">
                          {art.title || "Untitled"}
                        </h3>
                        <span className="font-bold text-xs text-purple-600 whitespace-nowrap">
                          LKR {Number(art.price || 0).toLocaleString()}
                        </span>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-gray-50 text-xs text-gray-500">
                        <span className="flex items-center gap-1">
                          <Eye size={14} /> {art.views ?? 0} views
                        </span>
                        <div className="flex gap-2">
                          <Link
                            href={`/artworks/${art.art_id}`}
                            title="View Artwork"
                            className="p-1 hover:text-purple-600"
                          >
                            <Edit3 size={15} />
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleDeleteArtwork(art.art_id)}
                            title="Delete Artwork"
                            className="p-1 hover:text-rose-600"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 2: WORKSHOPS GRID */}
        {activeTab === "workshops" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {workshops.length === 0 ? (
              <div className="col-span-full py-12 text-center bg-white border border-dashed border-gray-200 rounded-2xl">
                <p className="text-sm text-gray-500">No workshops created yet.</p>
                <Link
                  href="/workshops/create"
                  className="mt-3 inline-block text-xs font-bold text-purple-600 hover:underline"
                >
                  Create Your First Workshop
                </Link>
              </div>
            ) : (
              workshops.map((ws) => {
                const status = ws.status || "Pending";
                const isApproved = status.toLowerCase() === "approved";
                return (
                  <div
                    key={ws.workshop_id}
                    className="bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition group"
                  >
                    <div className="relative h-48 w-full bg-gray-100 overflow-hidden">
                      <img
                        src={ws.image_url || ws.image_path || FALLBACK_WORKSHOP_IMAGE}
                        alt={ws.title || "Workshop"}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                      <span
                        className={`absolute top-3 left-3 px-3 py-1 rounded-full text-[10px] font-bold uppercase ${
                          isApproved ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
                        }`}
                      >
                        {status}
                      </span>
                    </div>
                    <div className="p-5 space-y-3">
                      <h3 className="font-serif font-bold text-base text-slate-900 truncate">
                        {ws.title || "Untitled Workshop"}
                      </h3>
                      <div className="space-y-1.5 text-xs text-gray-500">
                        <p className="flex items-center gap-2">
                          <Calendar size={14} className="text-purple-600" />
                          {ws.date || "TBA"} {ws.time ? `at ${ws.time}` : ""}
                        </p>
                        <p className="flex items-center gap-2">
                          <Users size={14} className="text-purple-600" />
                          {ws.registered_count ?? ws.participants ?? 0} Registered
                        </p>
                      </div>
                      <div className="flex items-center justify-between pt-3 border-t border-gray-100 text-xs">
                        <span className="font-bold text-purple-600">
                          LKR {Number(ws.price || 0).toLocaleString()}
                        </span>
                        <div className="flex gap-2">
                          <Link
                            href={`/workshops/${ws.workshop_id}`}
                            title="View Workshop"
                            className="p-1 hover:text-purple-600"
                          >
                            <Edit3 size={15} />
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleDeleteWorkshop(ws.workshop_id)}
                            title="Delete Workshop"
                            className="p-1 hover:text-rose-600"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 3: ARTIST PROFILE */}
        {activeTab === "profile" && (
          <div className="bg-white border border-gray-100 rounded-2xl p-6 sm:p-8 shadow-sm max-w-2xl space-y-6">
            <div className="flex items-center gap-5">
              <div className="w-20 h-20 rounded-full bg-purple-100 border-2 border-purple-500 text-purple-700 flex items-center justify-center text-xl font-bold overflow-hidden shrink-0">
                {currentAvatar ? (
                  <img
                    src={currentAvatar}
                    alt={`${artist.first_name || "Artist"} profile`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span>{artist.first_name ? artist.first_name[0].toUpperCase() : "A"}</span>
                )}
              </div>

              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {artist.first_name} {artist.last_name}
                </h2>
                <p className="text-xs text-purple-600 font-semibold">
                  {artist.category || artist.specialty || "Category not set"}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-gray-100 text-xs">
              <div className="p-4 bg-gray-50 rounded-xl space-y-1">
                <p className="text-gray-400 font-semibold flex items-center gap-1.5">
                  <UserCog size={14} /> Email Address
                </p>
                <p className="font-bold text-slate-800">{artist.email || "N/A"}</p>
              </div>

              <div className="p-4 bg-gray-50 rounded-xl space-y-1">
                <p className="text-gray-400 font-semibold">Category</p>
                <p className="font-bold text-slate-800">
                  {artist.category || artist.specialty || "N/A"}
                </p>
              </div>

              <div className="p-4 bg-gray-50 rounded-xl space-y-1 sm:col-span-2">
                <p className="text-gray-400 font-semibold">Bio</p>
                <p className="font-medium text-slate-700 whitespace-pre-line">
                  {artist.bio || "No bio added yet."}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={openEditProfile}
              className="bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold px-5 py-2.5 rounded-full transition shadow-md shadow-purple-200"
            >
              Edit Profile Info
            </button>
          </div>
        )}
      </div>

      {/* EDIT ARTIST PROFILE MODAL */}
      {isEditingProfile && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-gray-100 shadow-xl w-full max-w-lg p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">Edit Artist Profile</h3>
              <button
                type="button"
                onClick={() => setIsEditingProfile(false)}
                className="p-1.5 rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4 text-xs">
              {/* Profile Picture Upload */}
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-full bg-purple-100 border-2 border-purple-500 text-purple-700 flex items-center justify-center font-bold overflow-hidden shrink-0">
                  {avatarPreview ? (
                    <img src={avatarPreview} alt="Preview" className="w-full h-full object-cover" />
                  ) : (
                    <span>{formData.first_name ? formData.first_name[0].toUpperCase() : "A"}</span>
                  )}
                </div>

                <div className="space-y-1 flex-1">
                  <label className="block font-semibold text-gray-600">Profile Picture</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null;
                      setAvatarFile(file);
                      if (file) {
                        setAvatarPreview(URL.createObjectURL(file));
                      }
                    }}
                    className="block w-full text-xs text-gray-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-full file:border-0 file:bg-purple-50 file:text-purple-700 file:font-semibold hover:file:bg-purple-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-600 mb-1">First Name</label>
                  <input
                    type="text"
                    value={formData.first_name}
                    onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-purple-500"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-600 mb-1">Last Name</label>
                  <input
                    type="text"
                    value={formData.last_name}
                    onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gray-600 mb-1">Email Address</label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-purple-500"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-600 mb-1">Category</label>
                <select
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-white focus:outline-none focus:border-purple-500"
                >
                  <option value="">Select a category</option>
                  {ARTIST_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-gray-600 mb-1">Bio</label>
                <textarea
                  rows={3}
                  placeholder="Tell collectors about your style and journey..."
                  value={formData.bio}
                  onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="pt-2 border-t border-gray-100 space-y-3">
                <p className="font-semibold text-gray-700 flex items-center gap-1.5">
                  <Lock size={14} className="text-purple-600" /> Change Password (Optional)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-gray-600 mb-1">New Password</label>
                    <input
                      type="password"
                      placeholder="Leave blank to keep current"
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-purple-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-600 mb-1">Confirm Password</label>
                    <input
                      type="password"
                      placeholder="Re-enter new password"
                      value={formData.confirmPassword}
                      onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-purple-500"
                    />
                  </div>
                </div>
              </div>

              {profileStatus && (
                <div
                  className={`flex items-center gap-2 p-3 rounded-xl font-medium ${
                    profileStatus.type === "success"
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-red-50 text-red-600"
                  }`}
                >
                  {profileStatus.type === "success" ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                  <span>{profileStatus.text}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEditingProfile(false)}
                  className="px-4 py-2.5 rounded-full border border-gray-200 text-gray-600 font-bold hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white px-5 py-2.5 rounded-full font-bold transition"
                >
                  {savingProfile && <Loader2 size={14} className="animate-spin" />}
                  {savingProfile ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
