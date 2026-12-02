import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { AlertCircle, Camera, CheckCircle2, LogOut, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/useAuth';
import { extractApiError } from '@/lib/api';

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const ALLOWED_AVATAR_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_AVATAR_EXTS = /\.(jpe?g|png|webp)$/i;

export default function ProfilePage() {
  const {
    user,
    isAuthenticated,
    updateProfile,
    uploadAvatar,
    removeAvatar,
    logout,
  } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedMessage, setSavedMessage] = useState('');
  const [error, setError] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSavedMessage('');
    setError('');
    try {
      await updateProfile({
        fullName,
        ...(password ? { password } : {}),
      });
      setPassword('');
      setSavedMessage('Profile updated in MongoDB.');
    } catch (err) {
      setError(extractApiError(err, 'Unable to update profile.'));
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError('');
    setSavedMessage('');

    if (!ALLOWED_AVATAR_TYPES.has(file.type) || !ALLOWED_AVATAR_EXTS.test(file.name)) {
      setError('Only JPG, JPEG, PNG, and WEBP images are allowed.');
      return;
    }

    if (file.size > MAX_AVATAR_BYTES) {
      setError('Profile image must not exceed 2 MB.');
      return;
    }

    setUploadingAvatar(true);
    try {
      await uploadAvatar(file);
      setSavedMessage('Profile photo uploaded to Cloudinary.');
    } catch (err) {
      setError(extractApiError(err, 'Could not upload profile photo.'));
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setError('');
    setSavedMessage('');
    setUploadingAvatar(true);
    try {
      await removeAvatar();
      setSavedMessage('Profile photo removed.');
    } catch (err) {
      setError(extractApiError(err, 'Could not remove profile photo.'));
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const initial = user?.fullName?.[0]?.toUpperCase() || 'U';
  const avatarUrl = user?.profileImage?.secure_url;

  return (
    <main className="min-h-[calc(100svh-140px)] bg-zinc-50 px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-lg space-y-6">
        <Card className="border-zinc-200 bg-white shadow-sm">
          <CardHeader className="border-b border-zinc-100 pb-5">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={user.fullName}
                    className="size-12 rounded-full border border-zinc-200 object-cover"
                  />
                ) : (
                  <span className="flex size-12 items-center justify-center rounded-full bg-zinc-900 text-base font-bold text-white">
                    {initial}
                  </span>
                )}
                <div>
                  <CardTitle className="text-xl font-bold text-zinc-900">
                    {user.fullName}
                  </CardTitle>
                  <CardDescription className="text-sm text-zinc-500">
                    {user.email}
                  </CardDescription>
                </div>
              </div>
              <Badge variant="neutral" className="capitalize">
                {user.role || 'member'}
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50 p-3">
              <div>
                <p className="text-xs font-medium text-zinc-900">Profile Photo</p>
                <p className="text-[11px] text-zinc-500">
                  JPG, JPEG, PNG, or WEBP up to 2 MB
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100">
                  <Camera className="size-3.5" aria-hidden="true" />
                  {uploadingAvatar ? 'Uploading...' : avatarUrl ? 'Change' : 'Upload'}
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                    disabled={uploadingAvatar}
                    onChange={handleAvatarChange}
                    className="sr-only"
                  />
                </label>
                {avatarUrl && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={uploadingAvatar}
                    onClick={handleRemoveAvatar}
                    className="h-7 gap-1 border-zinc-300 text-xs text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="size-3" aria-hidden="true" />
                    Remove
                  </Button>
                )}
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="profile-name" className="text-zinc-700">
                  Full Name
                </Label>
                <Input
                  id="profile-name"
                  type="text"
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="h-10 border-zinc-300 focus-visible:border-zinc-900 focus-visible:ring-zinc-900/15"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="profile-password" className="text-zinc-700">
                  New Password (optional)
                </Label>
                <Input
                  id="profile-password"
                  type="password"
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Leave blank to keep current password"
                  className="h-10 border-zinc-300 focus-visible:border-zinc-900 focus-visible:ring-zinc-900/15"
                />
              </div>

              <Button
                type="submit"
                disabled={saving}
                className="h-10 w-full bg-zinc-900 text-sm font-semibold text-white hover:bg-zinc-800"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </Button>
            </form>

            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
              >
                <AlertCircle className="size-4 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            {savedMessage && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800"
              >
                <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
                <span>{savedMessage}</span>
              </div>
            )}
          </CardContent>

          <CardFooter className="justify-between border-t border-zinc-100 pt-4">
            <span className="text-xs text-zinc-500">
              {user.createdAt
                ? `Joined ${new Date(user.createdAt).toLocaleDateString()}`
                : 'Active session'}
            </span>
            <Button
              type="button"
              variant="outline"
              onClick={handleLogout}
              className="gap-1.5 border-zinc-300 text-zinc-700 hover:bg-zinc-100"
            >
              <LogOut className="size-3.5" aria-hidden="true" />
              Logout
            </Button>
          </CardFooter>
        </Card>
      </div>
    </main>
  );
}
