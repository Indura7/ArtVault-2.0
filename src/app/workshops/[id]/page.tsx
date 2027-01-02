'use client';

import { useEffect, useState, use } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import {
  Calendar,
  Clock,
  User,
  Video,
  Award,
  CheckCircle,
  MessageSquare,
  Send,
  CornerDownRight,
} from 'lucide-react';
import MessageArtistButton from '@/components/modules/chat/message-artist-button';

interface ArtistInfo {
  artist_id?: number;
  auth_id?: string;
  first_name?: string;
  last_name?: string;
  bio?: string;
  profile_image?: string;
  avatar_url?: string;
  image_path?: string;
}

interface WorkshopReply {
  id: string;
  author_name: string;
  author_role: string;
  text: string;
  created_at: string;
}

interface WorkshopQuestion {
  id: string;
  workshop_id: number;
  author_name: string;
  author_role: string;
  question: string;
  created_at: string;
  replies: WorkshopReply[];
}

interface WorkshopDetail {
  workshop_id: number;
  artist_id?: number;
  title: string;
  description?: string;
  location?: string;
  image_url?: string;
  category?: string;
  seats_left?: number;
  difficulty?: string;
  featured_details?: string;
  date?: string;
  time?: string;
  venue?: string;
  artist?: ArtistInfo | ArtistInfo[] | null;
}

function getArtistObject(artistField: WorkshopDetail['artist']): ArtistInfo | null {
  if (!artistField) return null;
  if (Array.isArray(artistField)) return artistField[0] || null;
  return artistField;
}

function getArtistAvatar(artist: ArtistInfo | null): string {
  if (!artist) return '';
  return (artist.avatar_url || artist.profile_image || artist.image_path || '').trim();
}

function formatDifficultyLevel(difficulty?: string): string {
  if (!difficulty) return 'Basic Knowledge';
  const normalized = difficulty.trim().toLowerCase();
  if (normalized === 'beginner') return 'Beginner Level';
  if (normalized === 'intermediate') return 'Intermediate Level';
  if (normalized === 'advanced') return 'Advanced Level';
  return `${normalized.charAt(0).toUpperCase()}${normalized.slice(1)} Level`;
}

function formatTimeAgo(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Just now';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function WorkshopDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const [workshop, setWorkshop] = useState<WorkshopDetail | null>(null);
  const [instructor, setInstructor] = useState<ArtistInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [isArtistAccount, setIsArtistAccount] = useState(false);
  const [canReplyToQuestions, setCanReplyToQuestions] = useState(false);
  const [isAlreadyRegistered, setIsAlreadyRegistered] = useState(false);
  const [checkingEnrollment, setCheckingEnrollment] = useState(true);

  const [currentUserName, setCurrentUserName] = useState<string>('Guest User');
  const [currentUserRole, setCurrentUserRole] = useState<string>('Visitor');

  const [questions, setQuestions] = useState<WorkshopQuestion[]>([]);
  const [questionText, setQuestionText] = useState('');
  const [postingQuestion, setPostingQuestion] = useState(false);
  const [dialogueError, setDialogueError] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [openReplyId, setOpenReplyId] = useState<string | null>(null);

  const storageKey = `artvault_workshop_questions_${resolvedParams.id}`;

  const saveQuestionsLocally = (items: WorkshopQuestion[]) => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  };

  useEffect(() => {
    let active = true;

    async function fetchWorkshopDetail() {
      const { data, error } = await supabase
        .from('workshop')
        .select('*, artist(*)')
        .eq('workshop_id', resolvedParams.id)
        .single();

      if (!error && data && active) {
        setWorkshop(data);

        let artistObj = getArtistObject(data.artist);

        if (!artistObj && data.artist_id) {
          const { data: artistRow } = await supabase
            .from('artist')
            .select('artist_id, auth_id, first_name, last_name, bio, profile_image, avatar_url, image_path')
            .eq('artist_id', data.artist_id)
            .maybeSingle();

          if (artistRow) {
            artistObj = artistRow;
          }
        }

        if (active) setInstructor(artistObj);

        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (user && active) {
          const metaName =
            user.user_metadata?.full_name ||
            user.user_metadata?.name ||
            user.email?.split('@')[0] ||
            'Member';
          setCurrentUserName(metaName);

          const { data: artistAccount } = await supabase
            .from('artist')
            .select('artist_id, auth_id, first_name, last_name')
            .eq('auth_id', user.id)
            .maybeSingle();

          const workshopArtistId = artistObj?.artist_id ?? data.artist_id;
          const isWorkshopOwner =
            Boolean(artistAccount) &&
            ((workshopArtistId != null && Number(artistAccount?.artist_id) === Number(workshopArtistId)) ||
              (artistObj?.auth_id && artistObj.auth_id === user.id));

          if (artistAccount) {
            setIsArtistAccount(true);
            setCanReplyToQuestions(Boolean(isWorkshopOwner));
            setCurrentUserRole(isWorkshopOwner ? 'Instructor' : 'Artist');
            const artistFullName = `${artistAccount.first_name || ''} ${artistAccount.last_name || ''}`.trim();
            if (artistFullName) setCurrentUserName(artistFullName);
          } else {
            setIsArtistAccount(false);
            setCanReplyToQuestions(false);
            setCurrentUserRole('Customer');

            let { data: customer } = await supabase
              .from('customer')
              .select('customer_id, first_name, last_name')
              .eq('auth_id', user.id)
              .maybeSingle();

            if (!customer && user.email) {
              const { data: byEmail } = await supabase
                .from('customer')
                .select('customer_id, first_name, last_name')
                .eq('email', user.email)
                .limit(1);
              if (byEmail && byEmail.length > 0) customer = byEmail[0];
            }

            if (customer) {
              const fullCustomerName = `${customer.first_name || ''} ${customer.last_name || ''}`.trim();
              if (fullCustomerName) setCurrentUserName(fullCustomerName);

              const { data: enrollment } = await supabase
                .from('customer_workshop')
                .select('status')
                .eq('customer_id', customer.customer_id)
                .eq('workshop_id', data.workshop_id)
                .maybeSingle();

              if (enrollment && enrollment.status !== 'Cancelled') {
                setIsAlreadyRegistered(true);
              }
            }
          }
        } else if (active) {
          setIsArtistAccount(false);
          setCanReplyToQuestions(false);
          setCurrentUserRole('Visitor');
        }

        let loadedQuestions: WorkshopQuestion[] = [];
        const { data: dbQuestions, error: qError } = await supabase
          .from('workshop_questions')
          .select('*')
          .eq('workshop_id', data.workshop_id)
          .order('created_at', { ascending: false });

        if (!qError && Array.isArray(dbQuestions) && dbQuestions.length > 0) {
          loadedQuestions = dbQuestions.map((row: any) => ({
            id: String(row.id),
            workshop_id: Number(row.workshop_id),
            author_name: row.author_name || 'Member',
            author_role: row.author_role || 'Member',
            question: row.question || '',
            created_at: row.created_at || new Date().toISOString(),
            replies: Array.isArray(row.replies) ? row.replies : [],
          }));
        } else {
          try {
            const saved = localStorage.getItem(storageKey);
            if (saved) {
              const parsed = JSON.parse(saved);
              if (Array.isArray(parsed)) loadedQuestions = parsed;
            }
          } catch {
            // Ignore parse errors
          }
        }

        if (active) setQuestions(loadedQuestions);
      }

      if (active) {
        setCheckingEnrollment(false);
        setLoading(false);
      }
    }

    fetchWorkshopDetail();

    const channel = supabase
      .channel(`workshop-seats-${resolvedParams.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'workshop',
          filter: `workshop_id=eq.${resolvedParams.id}`,
        },
        (payload) => {
          const updated = payload.new as Partial<WorkshopDetail>;
          setWorkshop((prev) => (prev ? { ...prev, ...updated } : prev));
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [resolvedParams.id, storageKey]);

  const handlePostQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setDialogueError(null);

    const trimmed = questionText.trim();
    if (!trimmed) {
      setDialogueError('Please write a question before posting.');
      return;
    }
    if (!workshop) return;

    setPostingQuestion(true);

    const newQuestion: WorkshopQuestion = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      workshop_id: Number(workshop.workshop_id),
      author_name: currentUserName,
      author_role: currentUserRole,
      question: trimmed,
      created_at: new Date().toISOString(),
      replies: [],
    };

    try {
      const { data: inserted, error } = await supabase
        .from('workshop_questions')
        .insert({
          workshop_id: Number(workshop.workshop_id),
          author_name: currentUserName,
          author_role: currentUserRole,
          question: trimmed,
          replies: [],
        })
        .select('*')
        .single();

      const finalQuestion: WorkshopQuestion =
        !error && inserted
          ? {
              id: String(inserted.id),
              workshop_id: Number(inserted.workshop_id),
              author_name: inserted.author_name || currentUserName,
              author_role: inserted.author_role || currentUserRole,
              question: inserted.question || trimmed,
              created_at: inserted.created_at || newQuestion.created_at,
              replies: Array.isArray(inserted.replies) ? inserted.replies : [],
            }
          : newQuestion;

      const updated = [finalQuestion, ...questions];
      setQuestions(updated);
      saveQuestionsLocally(updated);
      setQuestionText('');
    } finally {
      setPostingQuestion(false);
    }
  };

  const handleAddReply = async (questionId: string) => {
    if (!canReplyToQuestions) {
      setDialogueError('Only the instructor for this workshop can reply to questions.');
      return;
    }

    const draft = (replyDrafts[questionId] || '').trim();
    if (!draft) return;

    const newReply: WorkshopReply = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      author_name: currentUserName,
      author_role: 'Instructor',
      text: draft,
      created_at: new Date().toISOString(),
    };

    const target = questions.find((q) => q.id === questionId);
    const updatedReplies = [...(target?.replies || []), newReply];

    const updatedQuestions = questions.map((q) =>
      q.id === questionId ? { ...q, replies: updatedReplies } : q
    );

    setQuestions(updatedQuestions);
    saveQuestionsLocally(updatedQuestions);
    setReplyDrafts((prev) => ({ ...prev, [questionId]: '' }));
    setOpenReplyId(null);

    await supabase
      .from('workshop_questions')
      .update({ replies: updatedReplies })
      .eq('id', questionId);
  };

  if (loading) return <div className="p-20 text-center text-gray-500">Loading details... ⏳</div>;
  if (!workshop) return <div className="p-20 text-center text-red-500">Workshop not found!</div>;

  const instructorAvatar = getArtistAvatar(instructor);
  const instructorName = instructor?.first_name
    ? `${instructor.first_name} ${instructor.last_name || ''}`.trim()
    : 'Featured Instructor';
  const instructorInitial = instructor?.first_name
    ? instructor.first_name[0].toUpperCase()
    : 'A';
  const instructorId = instructor?.artist_id ?? workshop.artist_id;

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Hero Banner */}
      <div className="relative w-full h-80 sm:h-96 rounded-2xl overflow-hidden shadow-lg">
        <img
          src={
            workshop.image_url ||
            'https://vknetjgebapvlncovblp.supabase.co/storage/v1/object/public/artworks/digital%20scripting.jpg'
          }
          alt={workshop.title}
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
        <div className="absolute bottom-6 left-6 right-6 text-white space-y-2">
          <span className="bg-purple-600 text-xs font-semibold px-3 py-1 rounded-full uppercase tracking-wider">
            {workshop.category || 'WORKSHOP DETAIL'}
          </span>
          <h1 className="text-3xl sm:text-4xl font-extrabold">{workshop.title}</h1>
        </div>
      </div>

      {/* Main Content Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column */}
        <div className="lg:col-span-2 space-y-8">
          {/* Metadata Badges */}
          <div className="flex flex-wrap items-center justify-between gap-4 p-4 bg-gray-50 rounded-xl border border-gray-100">
            <div className="flex items-center gap-2 text-sm">
              <Calendar className="w-5 h-5 text-purple-600" />
              <div>
                <p className="text-xs text-gray-400 font-medium uppercase">DATE</p>
                <p className="font-semibold text-gray-800">
                  {workshop.date
                    ? new Date(workshop.date).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })
                    : 'TBA'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-sm">
              <Clock className="w-5 h-5 text-purple-600" />
              <div>
                <p className="text-xs text-gray-400 font-medium uppercase">TIME</p>
                <p className="font-semibold text-gray-800">
                  {workshop.featured_details ||
                    workshop.time ||
                    (workshop.date && workshop.date.includes('T')
                      ? `${new Date(workshop.date).toLocaleTimeString('en-US', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })} - 12:00 PM`
                      : '10:00 AM - 12:00 PM')}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-sm text-red-600 font-semibold">
              <User className="w-5 h-5" />
              <div>
                <p className="text-xs text-gray-400 font-medium uppercase">AVAILABILITY</p>
                <p>{workshop.seats_left ? `Only ${workshop.seats_left} seats left!` : 'Sold Out'}</p>
              </div>
            </div>
          </div>

          {/* About Section */}
          <section className="space-y-3">
            <h2 className="text-xl font-bold text-gray-900">ABOUT THIS WORKSHOP</h2>
            <p className="text-gray-600 leading-relaxed text-sm">
              {workshop.description ||
                'Join us for an interactive session designed to enhance your creative skills with hands-on techniques.'}
            </p>
          </section>

          {/* Instructor Card */}
          <section className="p-6 bg-gray-50 rounded-2xl border border-gray-100 flex gap-5 items-start">
            <div className="w-16 h-16 rounded-full overflow-hidden shrink-0 border-2 border-purple-500 bg-purple-100 text-purple-700 flex items-center justify-center font-bold text-lg">
              {instructorAvatar ? (
                <img
                  src={instructorAvatar}
                  alt={instructorName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>{instructorInitial}</span>
              )}
            </div>
            <div className="space-y-1">
              <span className="text-xs font-bold text-purple-600 uppercase">INSTRUCTOR</span>
              <h3 className="text-lg font-bold text-gray-900">{instructorName}</h3>
              <p className="text-xs text-gray-500 leading-relaxed">
                {instructor?.bio ||
                  'Professional artist with extensive experience in leading workshops and creative sessions.'}
              </p>
            </div>
          </section>

          {/* Community Dialogue */}
          <section className="space-y-5 pt-4 border-t border-gray-200">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-purple-600" />
                Community Dialogue
              </h2>
              <span className="text-xs font-semibold text-gray-500 bg-gray-100 px-3 py-1 rounded-full">
                {questions.length} {questions.length === 1 ? 'Question' : 'Questions'}
              </span>
            </div>

            <form
              onSubmit={handlePostQuestion}
              className="p-4 bg-white border border-gray-200 rounded-xl space-y-3 shadow-2xs"
            >
              <div className="flex items-center justify-between text-xs text-gray-500">
                <span>
                  Posting as <strong className="text-gray-800">{currentUserName}</strong>
                </span>
                <span className="px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 font-medium">
                  {currentUserRole}
                </span>
              </div>

              <textarea
                rows={3}
                value={questionText}
                onChange={(e) => {
                  setQuestionText(e.target.value);
                  if (dialogueError) setDialogueError(null);
                }}
                placeholder="Ask a question about this workshop..."
                className="w-full text-sm p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none"
              />

              {dialogueError && <p className="text-xs text-red-600 font-medium">{dialogueError}</p>}

              <div className="flex items-center justify-end">
                <button
                  type="submit"
                  disabled={postingQuestion}
                  className="bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white font-semibold text-xs px-5 py-2.5 rounded-lg transition inline-flex items-center gap-2 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  {postingQuestion ? 'POSTING...' : 'POST QUESTION'}
                </button>
              </div>
            </form>

            {questions.length === 0 ? (
              <div className="p-6 bg-gray-50 border border-dashed border-gray-200 rounded-xl text-center text-sm text-gray-500">
                No questions yet. Be the first to ask something about this workshop!
              </div>
            ) : (
              <div className="space-y-4">
                {questions.map((item) => {
                  const isReplying = openReplyId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="p-5 bg-white border border-gray-200 rounded-xl space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-purple-100 text-purple-700 font-bold text-xs flex items-center justify-center">
                            {(item.author_name || 'U')[0].toUpperCase()}
                          </div>
                          <div>
                            <p className="text-sm font-bold text-gray-900">{item.author_name}</p>
                            <p className="text-[11px] text-gray-400">
                              {item.author_role} • {formatTimeAgo(item.created_at)}
                            </p>
                          </div>
                        </div>
                        {canReplyToQuestions ? (
                          <button
                            type="button"
                            onClick={() => setOpenReplyId(isReplying ? null : item.id)}
                            className="text-xs font-semibold text-purple-600 hover:underline cursor-pointer"
                          >
                            {isReplying ? 'Cancel' : 'Reply'}
                          </button>
                        ) : (
                          <span className="text-[11px] font-medium text-gray-400">
                            Instructor replies only
                          </span>
                        )}
                      </div>

                      <p className="text-sm text-gray-700 leading-relaxed">{item.question}</p>

                      {item.replies.length > 0 && (
                        <div className="pl-4 border-l-2 border-purple-200 space-y-2.5 pt-1">
                          {item.replies.map((reply) => (
                            <div key={reply.id} className="bg-gray-50 rounded-lg p-3 space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold text-gray-800 flex items-center gap-1">
                                  <CornerDownRight className="w-3.5 h-3.5 text-purple-600" />
                                  {reply.author_name}
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-100 text-purple-700">
                                    {reply.author_role}
                                  </span>
                                </span>
                                <span className="text-[11px] text-gray-400">
                                  {formatTimeAgo(reply.created_at)}
                                </span>
                              </div>
                              <p className="text-xs text-gray-600">{reply.text}</p>
                            </div>
                          ))}
                        </div>
                      )}

                      {canReplyToQuestions && isReplying && (
                        <div className="flex gap-2 pt-2">
                          <input
                            type="text"
                            value={replyDrafts[item.id] || ''}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                            }
                            placeholder="Write a reply as instructor..."
                            className="flex-1 text-xs px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddReply(item.id)}
                            className="bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold px-4 py-2 rounded-lg cursor-pointer"
                          >
                            Reply
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Sidebar */}
        <div className="space-y-6">
          <div className="p-6 bg-white rounded-2xl border border-gray-200 shadow-sm space-y-6">
            <div className="space-y-3">
              {checkingEnrollment ? (
                <button
                  disabled
                  className="w-full bg-gray-200 text-gray-400 font-bold py-3 rounded-xl text-center block animate-pulse"
                >
                  Checking...
                </button>
              ) : isArtistAccount ? (
                <button
                  disabled
                  className="w-full bg-gray-300 text-gray-500 font-bold py-3 rounded-xl cursor-not-allowed uppercase text-center block"
                >
                  Artists Cannot Reserve
                </button>
              ) : isAlreadyRegistered ? (
                <div className="space-y-2">
                  <button
                    disabled
                    className="w-full bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold py-3 rounded-xl cursor-not-allowed uppercase text-center flex items-center justify-center gap-2"
                  >
                    <CheckCircle className="w-4 h-4" />
                    Already Registered
                  </button>
                  <Link
                    href="/customer-dashboard"
                    className="block text-center text-xs font-semibold text-purple-600 hover:underline"
                  >
                    Manage in Enrolled Workshops
                  </Link>
                </div>
              ) : (workshop.seats_left ?? 0) <= 0 ? (
                <button
                  disabled
                  className="w-full bg-gray-300 text-gray-500 font-bold py-3 rounded-xl cursor-not-allowed uppercase text-center block"
                >
                  Sold Out
                </button>
              ) : (
                <Link href={`/checkout/workshop/${workshop.workshop_id}`} className="block">
                  <button className="w-full bg-purple-600 hover:bg-purple-700 text-white font-bold py-3 rounded-xl shadow-md transition cursor-pointer uppercase">
                    RESERVE YOUR SPOT
                  </button>
                </Link>
              )}

              {instructorId && (
                <MessageArtistButton
                  artistId={Number(instructorId)}
                  artistName={instructorName}
                  artistAvatarUrl={instructorAvatar || null}
                  workshop={{
                    workshop_id: Number(workshop.workshop_id),
                    title: workshop.title,
                    date: workshop.date || null,
                    image_url: workshop.image_url || null,
                  }}
                  label="Message Instructor"
                  variant="outline"
                  className="w-full"
                />
              )}
            </div>

            <ul className="space-y-3 text-xs text-gray-600 border-b pb-6">
              <li className="flex items-center gap-2">
                <Video className="w-4 h-4 text-purple-600" /> Live HD Session + Recordings
              </li>
              <li className="flex items-center gap-2">
                <Award className="w-4 h-4 text-purple-600" /> Digital Certificate of Mastery
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-purple-600" /> Exclusive Artist Community Access
              </li>
            </ul>

            <div className="space-y-3 text-xs">
              <h4 className="font-bold text-gray-800 uppercase">Platform & Access</h4>
              <div className="flex justify-between py-1 border-b border-gray-100">
                <span className="text-gray-400">Platform</span>
                <span className="font-medium text-gray-800">{workshop.venue || 'Visual Arts Studio'}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-100">
                <span className="text-gray-400">Pre-requisites</span>
                <span className="font-medium text-gray-800">
                  {formatDifficultyLevel(workshop.difficulty)}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-gray-400">Language</span>
                <span className="font-medium text-gray-800">English (US)</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
