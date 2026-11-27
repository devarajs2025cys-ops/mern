import { useState } from 'react';
import {
  BadgeCheck,
  Bookmark,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Send,
} from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Instagram-style post component with React useState Like / Unlike toggling.
 */
export default function InstagramPost({
  username,
  location,
  profileImage,
  postImage,
  caption,
  initialLikes = 128,
  timestamp = '2 HOURS AGO',
}) {
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(initialLikes);
  const [saved, setSaved] = useState(false);

  const handleToggleLike = () => {
    setLiked((prevLiked) => {
      const nextLiked = !prevLiked;
      setLikeCount((prevCount) => (nextLiked ? prevCount + 1 : prevCount - 1));
      return nextLiked;
    });
  };

  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md">
      {/* Post Header */}
      <header className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="rounded-full bg-gradient-to-tr from-amber-400 via-rose-500 to-indigo-600 p-0.5">
            <img
              src={profileImage}
              alt={`${username} profile`}
              className="size-9 rounded-full border-2 border-white object-cover"
            />
          </div>
          <div>
            <div className="flex items-center gap-1">
              <span className="text-sm font-semibold text-slate-900">{username}</span>
              <BadgeCheck className="size-4 text-indigo-600" aria-label="Verified" />
            </div>
            {location && (
              <p className="text-[11px] font-medium text-slate-500">{location}</p>
            )}
          </div>
        </div>

        <button
          type="button"
          aria-label="Post options"
          className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <MoreHorizontal className="size-5" />
        </button>
      </header>

      {/* Post Image */}
      <div
        className="relative aspect-[4/3] w-full cursor-pointer overflow-hidden bg-slate-100"
        onDoubleClick={() => {
          if (!liked) handleToggleLike();
        }}
      >
        <img
          src={postImage}
          alt={caption}
          className="h-full w-full object-cover select-none"
        />
      </div>

      {/* Action Bar */}
      <div className="px-4 pt-3 pb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleToggleLike}
              aria-pressed={liked}
              aria-label={liked ? 'Unlike post' : 'Like post'}
              className="group inline-flex items-center gap-1.5 rounded-full py-1 pr-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-indigo-600"
            >
              <Heart
                className={cn(
                  'size-6 transition-transform duration-150 group-active:scale-90',
                  liked
                    ? 'scale-110 fill-rose-500 text-rose-500'
                    : 'text-slate-700 hover:text-slate-950'
                )}
              />
              <span
                className={cn(
                  'text-xs font-semibold',
                  liked ? 'text-rose-600' : 'text-slate-600'
                )}
              >
                {liked ? 'Liked' : 'Like'}
              </span>
            </button>

            <button
              type="button"
              aria-label="Comment on post"
              className="rounded-full p-1 text-slate-700 transition hover:text-slate-950"
            >
              <MessageCircle className="size-6" />
            </button>

            <button
              type="button"
              aria-label="Share post"
              className="rounded-full p-1 text-slate-700 transition hover:text-slate-950"
            >
              <Send className="size-6" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSaved((prev) => !prev)}
            aria-label={saved ? 'Remove bookmark' : 'Bookmark post'}
            className="rounded-full p-1 text-slate-700 transition hover:text-slate-950"
          >
            <Bookmark
              className={cn('size-6', saved && 'fill-slate-900 text-slate-900')}
            />
          </button>
        </div>

        {/* Dynamic Like Count */}
        <p className="mt-2 text-sm font-semibold text-slate-900" data-testid="like-count">
          {likeCount.toLocaleString()} {likeCount === 1 ? 'like' : 'likes'}
        </p>

        {/* Caption */}
        <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
          <span className="mr-1.5 font-semibold text-slate-900">{username}</span>
          {caption}
        </p>

        <p className="mt-2 text-[10px] font-medium tracking-wider text-slate-400 uppercase">
          {timestamp}
        </p>
      </div>
    </article>
  );
}
