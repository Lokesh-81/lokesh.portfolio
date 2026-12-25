'use client';

import React, { useState } from 'react';
import { usePortfolio } from '@/lib/portfolio-context';
import { uploadMediaToSupabase } from '@/lib/supabase';
import { StudioDropzone } from '../StudioDropzone';
import { toGoogleDriveImageUrl } from '../google-drive';
import type { MediaItem } from '@/lib/portfolio-types';
import {
  Upload,
  Image as ImageIcon,
  FileText,
  Copy,
  Check,
  Trash2,
  ExternalLink,
  Search,
  Filter,
} from 'lucide-react';

interface MediaTabProps {
  showToast: (msg: string, type?: 'success' | 'error') => void;
}

export function MediaTab({ showToast }: MediaTabProps) {
  const { mediaItems, addMediaItem, deleteMediaItem } = usePortfolio();

  const [isUploading, setIsUploading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'image' | 'document'>('all');
  const [driveUrl, setDriveUrl] = useState('');
  const [driveLinkType, setDriveLinkType] = useState<'image' | 'document'>('document');
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string } | null>(null);
  const [uploadProgress, setUploadProgress] = useState('');

  const handleFileUpload = async (files: File[]) => {
    if (!files.length) return;

    setIsUploading(true);
    let successCount = 0;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setUploadProgress(`Uploading ${i + 1} of ${files.length}: ${file.name}`);
      try {
        const res = await uploadMediaToSupabase(file, 'general');
        const mediaRecord: MediaItem = {
          id: `media-${Date.now()}-${i}`,
          name: file.name,
          url: res.url,
          path: res.path,
          size: file.size,
          mimeType: file.type,
          bucket: 'portfolio-media',
          createdAt: new Date().toISOString(),
        };
        await addMediaItem(mediaRecord);
        successCount++;
      } catch (err: any) {
        showToast(`Failed to upload ${file.name}: ${err.message}`, 'error');
      }
    }

    setIsUploading(false);
    setUploadProgress('');
    if (successCount > 0) {
      showToast(`Successfully uploaded ${successCount} file(s)!`, 'success');
    }
  };

  const handleAddDriveLink = async () => {
    const value = driveUrl.trim();
    if (!value) return;
    try {
      const parsed = new URL(value);
      if (parsed.protocol !== 'https:' || !(parsed.hostname === 'drive.google.com' || parsed.hostname.endsWith('.drive.google.com') || parsed.hostname === 'docs.google.com' || parsed.hostname.endsWith('.docs.google.com'))) {
        showToast('Paste a valid Google Drive sharing link', 'error');
        return;
      }
      const name = parsed.pathname.match(new RegExp('/d/([^/]+)'))?.[1] || parsed.searchParams.get('id') || 'Google Drive file';
      const isImage = driveLinkType === 'image';
      await addMediaItem({ id: 'drive-' + Date.now(), name, url: isImage ? toGoogleDriveImageUrl(value) : value, mimeType: isImage ? 'image/*' : 'application/octet-stream', bucket: 'google-drive', createdAt: new Date().toISOString() });
      setDriveUrl('');
      showToast('Google Drive link added to Media Library', 'success');
    } catch { showToast('Enter a valid Google Drive sharing URL', 'error'); }
  };
  const handleCopyUrl = async (url: string, id: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      showToast('Asset URL copied to clipboard!', 'success');
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      showToast('Could not copy link. Open the file and copy its address instead.', 'error');
    }
  };

  const handleDelete = (id: string, name: string) => setPendingDelete({ id, name });

  const confirmDeleteMedia = async () => {
    if (!pendingDelete) return;
    try {
      await deleteMediaItem(pendingDelete.id);
      setPendingDelete(null);
      showToast('Media library entry removed', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to remove library entry', 'error');
    }
  };

  const filteredItems = mediaItems.filter((item) => {
    const matchesType =
      filterType === 'all' ||
      (filterType === 'image' && item.mimeType?.startsWith('image/')) ||
      (filterType === 'document' && !item.mimeType?.startsWith('image/'));
    const matchesSearch =
      !searchQuery.trim() || item.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesType && matchesSearch;
  });

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="rounded-2xl border-2 border-[#29251F] bg-[#FFF9E8] p-4 text-[#29251F]">
        <h3 className="text-base font-bold">File manager · 3 simple steps</h3>
        <p className="mt-1 text-sm">1. Upload your image or document below. 2. Check the preview. 3. Use Copy link to add it to your portfolio.</p>
        <p className="mt-2 text-xs text-[#675F52]">Removing a library entry does not guarantee deletion of the underlying Supabase Storage file. Be careful with files used on live pages.</p>
      </div>
      {uploadProgress && <div role="status" aria-live="polite" className="rounded-xl border border-[#93C5FD] bg-[#EFF6FF] p-3 text-sm text-[#1D4ED8]">{uploadProgress}</div>}
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-[#1F2937] pb-5">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#E0E7FF]">Media & Asset Library</h2>
          <p className="text-xs text-[#94A3B8]">
            Upload photos, certificates, and documents. Preview them, copy a link, or remove an entry with confirmation.
          </p>
        </div>
        <div className="w-full sm:w-[min(440px,100%)] space-y-2">
          <StudioDropzone multiple accept="image/*,.pdf,.doc,.docx,.svg" title={isUploading ? 'Uploading files…' : 'Drop images or documents here'} description="Or browse files · Multiple files supported" disabled={isUploading} onFiles={handleFileUpload} />
          <div className="flex flex-col gap-2 sm:flex-row">
            <select value={driveLinkType} onChange={(event) => setDriveLinkType(event.target.value as 'image' | 'document')} aria-label="Google Drive asset type" className="rounded-xl border border-[#D8CDBB] bg-white px-3 py-2.5 text-sm text-[#29251F]">
              <option value="image">Image / thumbnail</option>
              <option value="document">Document / other file</option>
            </select>
            <input value={driveUrl} onChange={(event) => setDriveUrl(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void handleAddDriveLink(); } }} placeholder="Paste a public Google Drive link…" aria-label="Google Drive sharing URL" className="min-w-0 flex-1 rounded-xl border border-[#D8CDBB] bg-white px-3 py-2.5 text-sm text-[#29251F] placeholder:text-[#887F72] focus:border-[#9B6A83] focus:outline-none" />
            <button type="button" onClick={() => void handleAddDriveLink()} className="rounded-xl border-2 border-[#29251F] bg-[#FFE27A] px-4 py-2.5 text-sm font-bold text-[#29251F] shadow-[3px_3px_0_#29251F]">Add Drive link</button>
          </div>
          <p className="text-xs text-[#6F675C]">Choose Image for thumbnails or Document for PDFs/files. Set Drive access to “Anyone with the link” so assets load publicly.</p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1.5">
          {(['all', 'image', 'document'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFilterType(t)}
              className={`rounded-xl px-3 py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer ${
                filterType === t
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-[#111827] text-[#94A3B8] hover:bg-[#1F2937]'
              }`}
            >
              {t === 'all' ? 'All Files' : `${t}s`}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-[#64748B]">
            <Search className="h-3.5 w-3.5" />
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search media files..."
            className="w-full rounded-xl border border-[#1F2937] bg-[#0B132B] pl-9 pr-3 py-1.5 text-xs text-[#E0E7FF] placeholder-[#475569] focus:border-[#60A5FA] focus:outline-none"
          />
        </div>
      </div>

      {/* Grid of Media Assets */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {filteredItems.map((item) => {
          const isImage = item.mimeType?.startsWith('image/') || item.url.match(/\.(png|jpe?g|gif|svg|webp)$/i);

          return (
            <div
              key={item.id}
              className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-[#1F2937] bg-[#111827]/70 p-3 hover:border-[#60A5FA]/40 transition-all shadow-xs"
            >
              {/* Asset Preview */}
              <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl border border-[#1F2937] bg-[#0B132B]">
                {isImage ? (
                  <img
                    src={item.mimeType?.startsWith('image/') ? toGoogleDriveImageUrl(item.url) : item.url}
                    alt={item.name}
                    className="h-full w-full object-contain p-1"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <FileText className="h-10 w-10 text-[#60A5FA]" />
                )}
              </div>

              {/* Info */}
              <div className="mt-2.5">
                <p className="text-xs font-semibold text-[#E0E7FF] truncate" title={item.name}>
                  {item.name}
                </p>
                <div className="mt-0.5 flex items-center justify-between text-[10px] text-[#64748B]">
                  <span>{item.size ? `${(item.size / 1024).toFixed(0)} KB` : 'CDN Asset'}</span>
                  <span>{new Date(item.createdAt).toLocaleDateString()}</span>
                </div>
              </div>

              {/* Action Toolbar */}
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#1F2937]/60 pt-2">
                <button
                  type="button"
                  onClick={() => handleCopyUrl(item.url, item.id)}
                  className="inline-flex items-center gap-1 text-[11px] text-[#60A5FA] hover:underline cursor-pointer"
                  title="Copy Public CDN URL"
                >
                  {copiedId === item.id ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      <span className="text-emerald-400">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>Copy link</span>
                    </>
                  )}
                </button>

                <div className="flex items-center gap-1">
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="p-1 text-[#64748B] hover:text-[#CBD5E1]"
                    title="Preview file in new tab"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /><span className="ml-1 text-[11px] font-semibold">Preview</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id, item.name)}
                    className="p-1 text-[#64748B] hover:text-red-400 cursor-pointer"
                    title="Remove file from media library"
                    aria-label={`Remove ${item.name} from media library`}
                  >
                    <Trash2 className="h-3.5 w-3.5" /><span className="ml-1 text-[11px] font-semibold">Remove</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {pendingDelete && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPendingDelete(null); }}>
        <div role="alertdialog" aria-modal="true" aria-labelledby="media-delete-title" className="w-full max-w-md rounded-2xl border border-[#D8CDBB] bg-[#FFFDF7] p-6 text-[#29251F] shadow-2xl">
          <h3 id="media-delete-title" className="text-lg font-bold">Remove media entry?</h3>
          <p className="mt-3 text-sm">Remove <strong>{pendingDelete.name}</strong> from Studio's media library? Existing portfolio content may still link to this file.</p>
          <p className="mt-2 text-xs text-[#675F52]">This does not guarantee physical removal from cloud storage.</p>
          <div className="mt-5 flex justify-end gap-3"><button type="button" autoFocus onClick={() => setPendingDelete(null)} className="rounded-lg border border-[#78654A] px-4 py-2 text-sm">Cancel</button><button type="button" onClick={() => void confirmDeleteMedia()} className="rounded-lg bg-[#B42318] px-4 py-2 text-sm font-bold text-white">Remove entry</button></div>
        </div>
      </div>}
      {filteredItems.length === 0 && (
        <div className="rounded-2xl border border-dashed border-[#1F2937] p-10 text-center text-xs text-[#64748B]">
          <ImageIcon className="h-10 w-10 text-[#334155] mx-auto mb-2" />
          <span>No files here yet. Use the upload area above to add your first photo or document.</span>
        </div>
      )}
    </div>
  );
}

