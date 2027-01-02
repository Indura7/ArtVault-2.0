'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'next/navigation';

export default function CreateWorkshopPage() {
  const router = useRouter();

  // Form State
  const [selectedArtist, setSelectedArtist] = useState<string | number>('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [seatsLeft, setSeatsLeft] = useState('20');
  const [venue, setVenue] = useState('');
  const [difficulty, setDifficulty] = useState('BEGINNER');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState('');
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('12:00');

  // Image Upload State
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Fetch current logged-in artist's ID
  useEffect(() => {
    const fetchCurrentUser = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data: artistRecord } = await supabase
          .from('artist')
          .select('artist_id')
          .eq('auth_id', user.id)
          .maybeSingle();

        if (artistRecord) {
          setSelectedArtist(artistRecord.artist_id);
        }
      }
    };
    fetchCurrentUser();
  }, []);

  // File Selection Handler
  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  // Combine date + startTime into ISO/timestamp string for `workshop.date`
  const buildWorkshopTimestamp = (dateStr: string, startStr: string) => {
    if (!dateStr) return null;
    if (!startStr) return `${dateStr}T10:00:00`;
    const normalizedTime = startStr.length === 5 ? `${startStr}:00` : startStr;
    return `${dateStr}T${normalizedTime}`;
  };

  // Format "HH:MM" -> "10:00 AM"
  const formatTime12h = (timeStr: string) => {
    if (!timeStr) return '';
    const [h, m] = timeStr.split(':').map(Number);
    if (Number.isNaN(h) || Number.isNaN(m)) return timeStr;
    const period = h >= 12 ? 'PM' : 'AM';
    const hour12 = h % 12 === 0 ? 12 : h % 12;
    return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
  };

  // Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArtist) {
      return alert('Please make sure you are logged in as an artist!');
    }

    const parsedSeats = parseInt(seatsLeft, 10);
    if (Number.isNaN(parsedSeats) || parsedSeats < 1) {
      return alert('Please enter a valid number of seats (at least 1).');
    }

    if (startTime && endTime && endTime <= startTime) {
      return alert('End time must be later than start time.');
    }

    setIsSubmitting(true);

    try {
      let imageUrl =
        'https://vknetjgebapvlncovblp.supabase.co/storage/v1/object/public/workshops/digital%20scripting.jpg';

      // 1. Upload Cover Image to Supabase Storage (If selected)
      if (imageFile) {
        if (imageFile.size > 5 * 1024 * 1024) {
          setIsSubmitting(false);
          return alert('Image size must be 5MB or less.');
        }
        const fileExt = imageFile.name.split('.').pop() || 'jpg';
        const fileName = `${Date.now()}.${fileExt}`;
        const filePath = fileName;

        const { error: uploadError } = await supabase.storage
          .from('workshops')
          .upload(filePath, imageFile);

        if (uploadError) throw uploadError;

        const { data } = supabase.storage
          .from('workshops')
          .getPublicUrl(filePath);
        imageUrl = data.publicUrl;
      }

      const timestampValue = buildWorkshopTimestamp(date, startTime);
      const timeRangeLabel = `${formatTime12h(startTime)} - ${formatTime12h(endTime)}`;

      // 2. Insert Record into Supabase `workshop` Table
      const payload: Record<string, any> = {
        title: title.trim(),
        category,
        seats_left: parsedSeats,
        description: description.trim(),
        date: timestampValue,
        image_url: imageUrl,
        status: 'Pending',
        artist_id: selectedArtist,
        difficulty,
        featured_details: timeRangeLabel,
      };

      if (venue.trim()) payload.venue = venue.trim();

      const { error } = await supabase.from('workshop').insert([payload]);

      if (error) throw error;

      alert('Workshop submitted for approval successfully!');
      router.push('/workshops');
    } catch (err: any) {
      console.error('Error creating workshop:', err?.message || err);
      alert(err?.message || 'Failed to submit workshop. Please check inputs and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#FBFBFC] text-gray-800 font-sans">
      <main className="flex-1 max-w-4xl w-full mx-auto my-10 px-4">
        <div className="bg-white rounded-2xl p-8 md:p-12 border border-gray-100 shadow-sm">
          <h1 className="text-3xl font-bold text-gray-900">Create Workshop</h1>
          <p className="text-sm text-gray-500 mt-1 mb-8">
            Provide all foundational and scheduling information for your workshop.
          </p>

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Workshop Title */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-2">
                WORKSHOP TITLE
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Digital Sculpting Masterclass"
                className="w-full border-b border-gray-300 pb-2 text-sm outline-none focus:border-purple-600 transition bg-transparent"
              />
            </div>

            {/* Category & Seats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-2">
                  CATEGORY
                </label>
                <select
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full border-b border-gray-300 pb-2 text-sm outline-none focus:border-purple-600 transition bg-transparent text-gray-600"
                >
                  <option value="" disabled>
                    Select a category
                  </option>
                  <option value="Acrylic">Acrylic</option>
                  <option value="Digital Art">Digital Art</option>
                  <option value="Oil Painting">Oil Painting</option>
                  <option value="Pastel">Pastel</option>
                  <option value="Pencil Sketch">Pencil Sketch</option>
                  <option value="Watercolor">Watercolor</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-2">
                  AVAILABLE SEATS
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={seatsLeft}
                  onChange={(e) => setSeatsLeft(e.target.value)}
                  placeholder="e.g. 20"
                  className="w-full border border-gray-200 rounded-lg p-3 text-sm outline-none focus:border-purple-600 transition bg-white"
                />
              </div>
            </div>

            {/* Venue & Difficulty Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-2">
                  VENUE / PLATFORM
                </label>
                <input
                  type="text"
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  placeholder="e.g., Colombo Hall / Online"
                  className="w-full border-b border-gray-300 pb-2 text-sm outline-none focus:border-purple-600 transition bg-transparent"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-2">
                  DIFFICULTY LEVEL
                </label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className="w-full border-b border-gray-300 pb-2 text-sm outline-none focus:border-purple-600 transition bg-transparent text-gray-600"
                >
                  <option value="BEGINNER">BEGINNER</option>
                  <option value="INTERMEDIATE">INTERMEDIATE</option>
                  <option value="ADVANCED">ADVANCED</option>
                </select>
              </div>
            </div>

            {/* Drag and Drop Cover Image Upload */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-2">
                DRAG AND DROP
              </label>
              <div className="relative border-2 border-dashed border-gray-200 rounded-xl p-8 text-center bg-gray-50/50 hover:bg-gray-50 transition cursor-pointer flex flex-col items-center justify-center min-h-[160px]">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                  className="absolute inset-0 opacity-0 cursor-pointer"
                />

                {imagePreview ? (
                  <img
                    src={imagePreview}
                    alt="Preview"
                    className="h-32 object-cover rounded-lg"
                  />
                ) : (
                  <>
                    <div className="w-12 h-12 bg-blue-50 text-blue-500 rounded-lg flex items-center justify-center mb-3">
                      🖼️
                    </div>
                    <p className="text-xs text-gray-600">
                      Drag &amp; drop workshop cover image or{' '}
                      <span className="text-blue-600 font-medium">browse files</span>
                    </p>
                    <span className="text-[10px] text-gray-400 mt-1">(Max 5MB)</span>
                  </>
                )}
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-2">
                DESCRIPTION
              </label>
              <textarea
                rows={2}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the inspiration, techniques, and narrative behind this piece..."
                className="w-full border-b border-gray-300 pb-2 text-sm outline-none focus:border-purple-600 transition bg-transparent resize-none"
              />
            </div>

            {/* Date, Start Time & End Time Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-2">
                  DATE
                </label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full border-b border-gray-300 pb-2 text-sm outline-none focus:border-purple-600 transition bg-transparent text-gray-600"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-2">
                  START TIME
                </label>
                <input
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full border-b border-gray-300 pb-2 text-sm outline-none focus:border-purple-600 transition bg-transparent text-gray-600"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-2">
                  END TIME
                </label>
                <input
                  type="time"
                  required
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full border-b border-gray-300 pb-2 text-sm outline-none focus:border-purple-600 transition bg-transparent text-gray-600"
                />
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-between pt-8">
              <button
                type="button"
                onClick={() => router.back()}
                className="border border-purple-600 text-purple-600 hover:bg-purple-50 px-6 py-2.5 rounded-lg text-xs font-semibold tracking-wider uppercase transition cursor-pointer"
              >
                CANCEL
              </button>

              <button
                type="submit"
                disabled={isSubmitting}
                className="bg-gradient-to-r from-blue-600 to-purple-600 hover:opacity-90 text-white px-8 py-3 rounded-xl text-xs font-bold tracking-wider uppercase transition flex items-center gap-2 shadow-md cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? 'SUBMITTING...' : 'SUBMIT FOR APPROVAL'}
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
