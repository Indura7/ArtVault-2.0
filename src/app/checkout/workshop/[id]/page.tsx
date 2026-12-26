'use client';

import { useEffect, useState, use } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle, Loader2, AlertCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';

interface WorkshopRow {
  workshop_id: number;
  title: string;
  category?: string | null;
  image_url?: string | null;
  date?: string | null;
  time?: string | null;
  venue?: string | null;
  location?: string | null;
  seats_left?: number | null;
}

export default function WorkshopReservationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const router = useRouter();
  const resolvedParams = use(params);

  const [workshop, setWorkshop] = useState<WorkshopRow | null>(null);
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [isArtist, setIsArtist] = useState(false);
  const [enrollmentStatus, setEnrollmentStatus] = useState<
    'none' | 'Confirmed' | 'Cancelled'
  >('none');
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form state (auto-filled from customer profile)
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [requirements, setRequirements] = useState('');

  useEffect(() => {
    let active = true;

    async function loadData() {
      setIsLoading(true);
      setError(null);

      // 1. Check auth session
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        if (active) router.push('/auth/login');
        return;
      }

      // 2. Fetch workshop details
      const { data: wsData, error: wsError } = await supabase
        .from('workshop')
        .select('*')
        .eq('workshop_id', resolvedParams.id)
        .single();

      if (!active) return;

      if (wsError || !wsData) {
        setError('Workshop not found.');
        setIsLoading(false);
        return;
      }

      setWorkshop(wsData as WorkshopRow);

      // 3. Fetch customer profile to auto-fill form fields
      let { data: customer } = await supabase
        .from('customer')
        .select('customer_id, first_name, last_name, email, mobile_no')
        .eq('auth_id', user.id)
        .maybeSingle();

      if (!customer && user.email) {
        const { data: byEmail } = await supabase
          .from('customer')
          .select('customer_id, first_name, last_name, email, mobile_no')
          .eq('email', user.email)
          .limit(1);

        if (byEmail && byEmail.length > 0) {
          customer = byEmail[0];
          await supabase
            .from('customer')
            .update({ auth_id: user.id })
            .eq('customer_id', customer.customer_id);
        }
      }

      if (!active) return;

      if (!customer) {
        setIsArtist(true);
        setIsLoading(false);
        return;
      }

      setCustomerId(Number(customer.customer_id));

      const combinedName = `${customer.first_name || ''} ${
        customer.last_name || ''
      }`.trim();
      if (combinedName) setFullName(combinedName);
      if (customer.email || user.email) {
        setEmail(customer.email || user.email || '');
      }
      if (customer.mobile_no) setPhone(customer.mobile_no);

      // 4. Check existing enrollment in customer_workshop
      const { data: existingEnrollment } = await supabase
        .from('customer_workshop')
        .select('status')
        .eq('customer_id', customer.customer_id)
        .eq('workshop_id', wsData.workshop_id)
        .maybeSingle();

      if (!active) return;

      if (existingEnrollment) {
        const normalized =
          existingEnrollment.status === 'Cancelled' ? 'Cancelled' : 'Confirmed';
        setEnrollmentStatus(normalized);
      }

      setIsLoading(false);
    }

    loadData();
    return () => {
      active = false;
    };
  }, [resolvedParams.id, router]);

  const handleReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workshop || !customerId || isSubmitting) return;

    if (!fullName.trim() || !email.trim() || !phone.trim()) {
      setError('Please fill in your full name, email address, and phone number.');
      return;
    }

    if (enrollmentStatus === 'Confirmed') {
      setError('You are already registered for this workshop.');
      return;
    }

    if (workshop.seats_left != null && workshop.seats_left <= 0) {
      setError('Sorry, this workshop is currently sold out.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const payload = {
        attendee_name: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        requirements: requirements.trim() || null,
        status: 'Confirmed',
        registration_date: new Date().toISOString(),
        cancellation_reason: null,
        cancelled_at: null,
      };

      let dbError;
      if (enrollmentStatus === 'Cancelled') {
        // Re-enroll on existing composite primary key (customer_id, workshop_id)
        const { error: updateError } = await supabase
          .from('customer_workshop')
          .update(payload)
          .eq('customer_id', customerId)
          .eq('workshop_id', workshop.workshop_id);
        dbError = updateError;
      } else {
        const { error: insertError } = await supabase
          .from('customer_workshop')
          .insert({
            customer_id: customerId,
            workshop_id: workshop.workshop_id,
            ...payload,
          });
        dbError = insertError;
      }

      if (dbError) {
        if (dbError.code === '23505') {
          setEnrollmentStatus('Confirmed');
          setError('You are already registered for this workshop.');
          setIsSubmitting(false);
          return;
        }
        throw dbError;
      }

      // Send confirmation email directly to the registering customer (non-blocking)
      try {
        const workshopUrl =
          typeof window !== 'undefined'
            ? `${window.location.origin}/workshops/${workshop.workshop_id}`
            : undefined;

        await fetch('/api/email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'workshop_reservation_confirmed',
            recipientEmail: email.trim(),
            recipientName: fullName.trim(),
            itemTitle: workshop.title,
            itemLink: workshopUrl,
            imageUrl: workshop.image_url || undefined,
            workshopDate: workshop.date || undefined,
            workshopVenue: workshop.venue || workshop.location || 'ArtVault Studio',
          }),
        });
      } catch (emailErr) {
        console.warn('Reservation email could not be sent:', emailErr);
      }

      // Redirect back to the workshop detail page
      router.push(`/workshops/${workshop.workshop_id}`);
      router.refresh();
    } catch (err) {
      console.error('Error reserving workshop:', err);
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to confirm reservation. Please try again.'
      );
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-2 text-gray-500">
        <Loader2 className="w-7 h-7 animate-spin text-purple-600" />
        <p className="text-sm font-medium">Loading workshop reservation...</p>
      </div>
    );
  }

  if (!workshop) {
    return (
      <div className="max-w-xl mx-auto p-12 text-center space-y-4">
        <p className="text-red-600 font-semibold">{error || 'Workshop not found!'}</p>
        <Link
          href="/workshops"
          className="inline-flex items-center gap-2 text-sm font-bold text-purple-600 hover:underline"
        >
          <ArrowLeft size={16} /> Back to Workshops
        </Link>
      </div>
    );
  }

  const isSoldOut = workshop.seats_left != null && workshop.seats_left <= 0;

  return (
    <main className="max-w-6xl mx-auto px-4 py-10 space-y-6">
      <Link
        href={`/workshops/${workshop.workshop_id}`}
        className="inline-flex items-center gap-2 text-xs font-bold text-gray-500 hover:text-purple-600 transition"
      >
        <ArrowLeft size={15} /> Back to Workshop
      </Link>

      {isArtist ? (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-8 text-center space-y-3 max-w-xl mx-auto">
          <AlertCircle className="w-10 h-10 text-amber-600 mx-auto" />
          <h1 className="text-xl font-bold text-gray-900">
            Artists Cannot Reserve Spots
          </h1>
          <p className="text-sm text-gray-600">
            Please sign in with a customer account to enroll in workshops. You can
            still message the instructor directly from the workshop page.
          </p>
          <Link
            href={`/workshops/${workshop.workshop_id}`}
            className="inline-block mt-2 px-6 py-2.5 bg-purple-600 text-white rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-purple-700 transition"
          >
            Back to Workshop
          </Link>
        </div>
      ) : enrollmentStatus === 'Confirmed' ? (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-8 text-center space-y-3 max-w-xl mx-auto">
          <CheckCircle className="w-10 h-10 text-emerald-600 mx-auto" />
          <h1 className="text-xl font-bold text-gray-900">Already Registered</h1>
          <p className="text-sm text-gray-600">
            You already have a confirmed reservation for{' '}
            <strong>{workshop.title}</strong>. You can view or cancel it anytime
            from your Customer Dashboard.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              href={`/workshops/${workshop.workshop_id}`}
              className="px-5 py-2.5 bg-white border border-gray-300 text-gray-700 rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-gray-50 transition"
            >
              Back to Workshop
            </Link>
            <Link
              href="/customer-dashboard"
              className="px-5 py-2.5 bg-purple-600 text-white rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-purple-700 transition"
            >
              Enrolled Workshops
            </Link>
          </div>
        </div>
      ) : isSoldOut ? (
        <div className="bg-gray-50 border border-gray-200 rounded-2xl p-8 text-center space-y-3 max-w-xl mx-auto">
          <AlertCircle className="w-10 h-10 text-gray-500 mx-auto" />
          <h1 className="text-xl font-bold text-gray-900">Workshop Sold Out</h1>
          <p className="text-sm text-gray-600">
            There are no seats remaining for <strong>{workshop.title}</strong>.
          </p>
          <Link
            href={`/workshops/${workshop.workshop_id}`}
            className="inline-block mt-2 px-6 py-2.5 bg-purple-600 text-white rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-purple-700 transition"
          >
            Back to Workshop
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
          {/* Participant Form */}
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-bold">Participant Information</h1>
              <p className="text-sm text-gray-500 mt-1">
                We pre-filled your details from your profile. Update anything needed
                for certification and workshop access.
              </p>
            </div>

            {enrollmentStatus === 'Cancelled' && (
              <div className="p-3 bg-blue-50 border border-blue-200 text-blue-700 text-xs rounded-xl">
                You previously cancelled this reservation. Confirming below will
                re-enroll you in this workshop.
              </div>
            )}

            {error && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form
              id="workshop-reservation-form"
              onSubmit={handleReservation}
              className="space-y-6"
            >
              {/* Full Name & Email grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-600">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="E.g. Julian Voss"
                    className="w-full border-b border-gray-300 py-2 outline-none focus:border-purple-600 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-600">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="julian@creative.studio"
                    className="w-full border-b border-gray-300 py-2 outline-none focus:border-purple-600 text-sm"
                  />
                </div>
              </div>

              {/* Phone Number Field */}
              <div>
                <label className="block text-xs font-semibold uppercase text-gray-600">
                  Phone Number
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="E.g. +94 76 123 23 05"
                  className="w-full border-b border-gray-300 py-2 outline-none focus:border-purple-600 text-sm"
                />
              </div>

              {/* Specific Requirements */}
              <div>
                <label className="block text-xs font-semibold uppercase text-gray-600">
                  Specific Requirements or Tools (Optional)
                </label>
                <textarea
                  rows={3}
                  value={requirements}
                  onChange={(e) => setRequirements(e.target.value)}
                  placeholder="List any software experience or physical accessibility needs..."
                  className="w-full border-b border-gray-300 py-2 outline-none focus:border-purple-600 text-sm"
                />
              </div>
            </form>

            <p className="text-xs text-gray-500 flex items-center gap-1 pt-2">
              SECURE REGISTRATION PORTAL
            </p>
          </div>

          {/* Summary Card */}
          <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-4 shadow-sm h-fit">
            <img
              src={
                workshop.image_url ||
                'https://images.unsplash.com/photo-1579783902614-a3fb3927b675'
              }
              alt={workshop.title}
              className="w-full h-48 object-cover rounded-xl"
            />
            <span className="text-xs font-bold text-purple-600 uppercase tracking-wider">
              {workshop.category || 'MASTERCLASS'}
            </span>
            <h2 className="text-xl font-bold">{workshop.title}</h2>

            <div className="text-sm text-gray-600 space-y-2">
              <p className="flex items-center gap-2">
                {workshop.date
                  ? new Date(workshop.date).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })
                  : 'TBA'}
              </p>

              <p className="flex items-center gap-2">
                {workshop.time
                  ? workshop.time
                  : workshop.date && workshop.date.includes('T')
                  ? new Date(workshop.date).toLocaleTimeString('en-US', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : '10:00 AM – 4:00 PM'}
              </p>

              <p className="flex items-center gap-2">
                {workshop.venue || workshop.location || 'ArtVault Virtual Studio'}
              </p>

              {workshop.seats_left != null && (
                <p className="text-xs font-semibold text-red-600">
                  {workshop.seats_left} seat{workshop.seats_left === 1 ? '' : 's'}{' '}
                  remaining
                </p>
              )}
            </div>

            <button
              type="submit"
              form="workshop-reservation-form"
              disabled={isSubmitting}
              className="w-full bg-gradient-to-r from-blue-600 to-purple-600 hover:opacity-90 disabled:opacity-60 text-white font-bold py-3 rounded-xl transition uppercase tracking-wider text-sm shadow-md cursor-pointer flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  CONFIRMING...
                </>
              ) : (
                'CONFIRM RESERVATION'
              )}
            </button>

            <p className="text-[10px] text-gray-400 text-center">
              By confirming this reservation, you agree to our Workshop Terms of
              Service and Cancellation Policy.
            </p>
          </div>
        </div>
      )}
    </main>
  );
}
