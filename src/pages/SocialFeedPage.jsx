import InstagramPost from '@/components/InstagramPost';
import { Badge } from '@/components/ui/badge';

const POSTS = [
  {
    id: 'post-1',
    username: 'pulseworks.ai',
    location: 'San Francisco Engineering Hub',
    profileImage: '/images/avatar-pulse.svg',
    postImage: '/images/post-workspace.svg',
    caption:
      'Shipped our v2.4 telemetry pipeline and dynamic System Banner across every workspace node. Zero-downtime rollout complete!',
    initialLikes: 142,
    timestamp: '2 HOURS AGO',
  },
  {
    id: 'post-2',
    username: 'maya.design',
    location: 'PulseWorks Product Studio',
    profileImage: '/images/avatar-maya.svg',
    postImage: '/images/post-launch.svg',
    caption:
      'Clean typography, accessible shadcn/ui cards, and instant Zod form validation now live in the Create Task studio.',
    initialLikes: 89,
    timestamp: '5 HOURS AGO',
  },
];

export default function SocialFeedPage() {
  return (
    <main className="min-h-[calc(100svh-140px)] bg-slate-50 px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-xl">
        <div className="mb-8 text-center">
          <Badge variant="indigo">Task 3 • Team Social Pulse</Badge>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
            PulseWorks-AI Community Feed
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Click the heart icon (or double-tap an image) to toggle Like and watch the count
            update dynamically.
          </p>
        </div>

        <div className="space-y-8">
          {POSTS.map((post) => (
            <InstagramPost
              key={post.id}
              username={post.username}
              location={post.location}
              profileImage={post.profileImage}
              postImage={post.postImage}
              caption={post.caption}
              initialLikes={post.initialLikes}
              timestamp={post.timestamp}
            />
          ))}
        </div>
      </div>
    </main>
  );
}
