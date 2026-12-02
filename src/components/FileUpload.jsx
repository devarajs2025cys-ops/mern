import { useState } from 'react';
import { AlertCircle, CheckCircle2, FileUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { extractApiError, uploadFile } from '@/lib/api';

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'application/pdf']);
const ACCEPTED_EXTENSIONS = /\.(jpe?g|png|pdf)$/i;

export default function FileUpload() {
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadedFile, setUploadedFile] = useState(null);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);

  const handleFileChange = (event) => {
    const file = event.target.files?.[0] || null;
    setSelectedFile(file);
    setUploadedFile(null);
    setError('');

    if (file && (!ACCEPTED_TYPES.has(file.type) || !ACCEPTED_EXTENSIONS.test(file.name))) {
      setSelectedFile(null);
      setError('Choose a JPG, JPEG, PNG, or PDF file.');
    } else if (file && file.size > MAX_FILE_SIZE) {
      setSelectedFile(null);
      setError('File size must not exceed 10 MB.');
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!selectedFile || uploading) return;

    setError('');
    setUploading(true);
    try {
      setUploadedFile(await uploadFile(selectedFile));
      setSelectedFile(null);
      event.currentTarget.reset();
    } catch (uploadError) {
      setError(extractApiError(uploadError, 'Could not upload the selected file.'));
    } finally {
      setUploading(false);
    }
  };

  return (
    <Card className="border-zinc-200 bg-white shadow-sm">
      <CardHeader className="border-b border-zinc-100 pb-4">
        <CardTitle className="flex items-center gap-2 text-lg font-semibold text-zinc-900">
          <FileUp className="size-5" aria-hidden="true" />
          Upload a File
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="file-upload" className="text-zinc-700">
              Choose a file
            </Label>
            <input
              id="file-upload"
              type="file"
              accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
              onChange={handleFileChange}
              className="mt-1.5 block w-full cursor-pointer rounded-lg border border-zinc-300 bg-white text-sm text-zinc-700 file:mr-3 file:border-0 file:bg-zinc-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-zinc-800 hover:file:bg-zinc-200"
            />
            <p className="mt-1.5 text-xs text-zinc-500">
              JPG, JPEG, PNG, or PDF. Maximum size: 10 MB.
            </p>
            {selectedFile && (
              <p className="mt-2 truncate text-xs text-zinc-600">
                Selected: {selectedFile.name}
              </p>
            )}
          </div>
          <Button
            type="submit"
            disabled={!selectedFile || uploading}
            className="h-10 w-full bg-zinc-900 text-sm font-semibold text-white hover:bg-zinc-800"
          >
            {uploading ? 'Uploading...' : 'Upload File'}
          </Button>
        </form>

        {error && (
          <p
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
          >
            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
            {error}
          </p>
        )}

        {uploadedFile && (
          <p
            role="status"
            className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800"
          >
            <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
            <a
              href={uploadedFile.url}
              target="_blank"
              rel="noreferrer"
              className="truncate underline underline-offset-2"
            >
              {uploadedFile.originalName} uploaded — open file
            </a>
          </p>
        )}
      </CardContent>
    </Card>
  );
}
