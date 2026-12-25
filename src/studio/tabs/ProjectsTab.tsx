'use client';

import React, { useState } from 'react';
import { usePortfolio } from '@/lib/portfolio-context';
import { uploadMediaToSupabase } from '@/lib/supabase';
import { toGoogleDriveImageUrl } from '../google-drive';
import { StudioDropzone } from '../StudioDropzone';
import type { ProjectItem } from '@/lib/portfolio-types';
import { normalizeProjectLogoUrl, validateProjectLogo } from '@/lib/project-logo-utils';
import { ProjectLogo } from '@/components/portfolio/project-logo';
import {
  Plus,
  Edit2,
  Trash2,
  ChevronUp,
  ChevronDown,
  ExternalLink,
  Github,
  Upload,
  CheckCircle2,
  X,
  Save,
  RefreshCw,
  FolderGit2,
  Star,
} from 'lucide-react';

interface ProjectsTabProps {
  showToast: (msg: string, type?: 'success' | 'error') => void;
}

export function ProjectsTab({ showToast }: ProjectsTabProps) {
  const { projects, saveProject, deleteProject, reorderProjects } = usePortfolio();

  const [editingProject, setEditingProject] = useState<Partial<ProjectItem> | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [techInput, setTechInput] = useState('');
  const [highlightInput, setHighlightInput] = useState('');
  const [pendingDelete, setPendingDelete] = useState<{ id: string; title: string } | null>(null);

  const handleOpenNew = () => {
    setEditingProject({
      id: `project-${Date.now()}`,
      title: '',
      description: '',
      role: 'Full Stack Architect & Lead Developer',
      category: 'Full Stack Applications',
      status: 'Live',
      liveUrl: '',
      githubUrl: '',
      technologies: [],
      keyHighlights: [],
      featured: false,
      sortOrder: projects.length + 1,
    });
    setTechInput('');
    setHighlightInput('');
  };

  const handleOpenLOK = () => {
    setEditingProject({
      id: 'lok-password-manager',
      name: 'L.O.K — Lock. Organize. Keep.',
      title: 'L.O.K — Lock. Organize. Keep.',
      tagline: 'A simple password manager for organizing digital credentials.',
      description: 'L.O.K is a password manager designed to store, organize, and manage digital credentials. It features client-side encryption, multi-factor authentication, secure account recovery, and session management, wrapped in a minimalist, cinematic interface that prioritizes privacy and user experience.',
      category: 'Full Stack Applications',
      role: 'Full-Stack Developer',
      status: 'Live',
      liveUrl: 'https://lok-snowy.vercel.app/',
      technologies: ['React', 'TypeScript', 'Supabase', 'Vercel'],
      keyHighlights: ['Client-side encryption', 'Multi-factor authentication', 'Secure account recovery', 'Session management'],
      featured: false,
      sortOrder: projects.length + 1,
    });
    setTechInput('');
    setHighlightInput('');
  };

  const handleEdit = (p: ProjectItem) => {
    setEditingProject({
      ...p,
      title: p.title || p.name || '',
      name: p.name || p.title || '',
      imageUrl: p.imageUrl || p.image || p.coverImageUrl || '',
      logoUrl: p.logoUrl || '',
      keyHighlights: p.keyHighlights || p.whatIWorkedOn || [],
    });
    setTechInput('');
    setHighlightInput('');
  };

  const handleDelete = (id: string, title: string) => {
    setPendingDelete({ id, title });
  };

  const confirmDeleteProject = async () => {
    if (!pendingDelete) return;
    const { id } = pendingDelete;
    try {
      await deleteProject(id);
      showToast('Project removed from your portfolio', 'success');
      if (editingProject?.id === id) setEditingProject(null);
      setPendingDelete(null);
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete project', 'error');
    }
  };

  const handleMove = async (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= projects.length) return;

    const newProjects = [...projects];
    const [moved] = newProjects.splice(index, 1);
    newProjects.splice(targetIndex, 0, moved);

    try {
      await reorderProjects(newProjects);
      showToast('Project order updated', 'success');
    } catch (err: any) {
      showToast('Failed to update project order', 'error');
    }
  };

  const handleImageUpload = async (file: File | undefined) => {
    if (!file || !editingProject) return;

    setIsUploading(true);
    try {
      const res = await uploadMediaToSupabase(file, 'projects');
      setEditingProject((prev) => prev ? ({ ...prev, imageUrl: res.url, image: res.url, coverImageUrl: res.url }) : prev);
      showToast('Project preview image uploaded!', 'success');
    } catch (err: any) {
      showToast(err.message || 'Image upload failed', 'error');
    } finally {
      setIsUploading(false);
    }
  };

  const handleLogoUpload = async (file: File | undefined) => {
    if (!file || !editingProject || isUploadingLogo) return;
    const projectId = editingProject.id;
    setIsUploadingLogo(true);
    try {
      await validateProjectLogo(file);
      const res = await uploadMediaToSupabase(file, 'project-logos');
      setEditingProject(prev => prev && prev.id === projectId ? { ...prev, logoUrl: res.url } : prev);
      showToast('Logo uploaded. Save Project to publish it.', 'success');
    } catch (err: any) {
      showToast(err.message || 'Logo upload failed', 'error');
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const handleAddTech = () => {
    if (!techInput.trim() || !editingProject) return;
    const current = editingProject.technologies || [];
    if (!current.includes(techInput.trim())) {
      setEditingProject({ ...editingProject, technologies: [...current, techInput.trim()] });
    }
    setTechInput('');
  };

  const handleRemoveTech = (tech: string) => {
    if (!editingProject) return;
    setEditingProject({
      ...editingProject,
      technologies: (editingProject.technologies || []).filter((t) => t !== tech),
    });
  };

  const handleAddHighlight = () => {
    if (!highlightInput.trim() || !editingProject) return;
    const current = editingProject.keyHighlights || [];
    setEditingProject({ ...editingProject, keyHighlights: [...current, highlightInput.trim()] });
    setHighlightInput('');
  };

  const handleRemoveHighlight = (idx: number) => {
    if (!editingProject) return;
    setEditingProject({
      ...editingProject,
      keyHighlights: (editingProject.keyHighlights || []).filter((_, i) => i !== idx),
    });
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = editingProject?.title?.trim() || editingProject?.name?.trim();
    if (!editingProject || !title) {
      showToast('Please provide a project title', 'error');
      return;
    }

    if (isUploading || isUploadingLogo) {
      showToast('Wait for the image upload to finish.', 'error');
      return;
    }
    const logoUrl = normalizeProjectLogoUrl(toGoogleDriveImageUrl(editingProject.logoUrl || ''));
    if (editingProject.logoUrl?.trim() && !logoUrl) {
      showToast('Enter a valid HTTPS image URL for the logo.', 'error');
      return;
    }
    setIsSaving(true);
    try {
      await saveProject({
        ...editingProject,
        title,
        name: title,
        logoUrl,
        image: editingProject.imageUrl || '',
        coverImageUrl: editingProject.imageUrl || '',
        whatIWorkedOn: editingProject.keyHighlights || [],
        isFeatured: editingProject.featured ?? editingProject.isFeatured,
      } as ProjectItem);
      showToast(`Project "${title}" saved!`, 'success');
      setEditingProject(null);
    } catch (err: any) {
      showToast(err?.message || 'Failed to save project', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="studio-project-editor">
      {/* Header */}
      <div className="studio-editor-heading">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#E0E7FF]">Portfolio Projects</h2>
          <p className="text-xs text-[#94A3B8]">
            Add, update, reorder or remove projects. Every edit has a clear Save button.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!projects.some((project) => project.id === 'lok-password-manager' || /^L\.O\.K/i.test(project.name || project.title || '')) && <button type="button" onClick={handleOpenLOK} className="inline-flex items-center gap-2 rounded-xl border-2 border-[#29251F] bg-[#FFE27A] px-4 py-2.5 text-xs font-bold text-[#29251F] shadow-[3px_3px_0_#29251F]"><Plus className="h-4 w-4"/>Add L.O.K project</button>}
        <button
          onClick={handleOpenNew}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white shadow-md hover:bg-[#1D4ED8] transition-all cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>+ New project</span>
        </button>
        </div>
      </div>
      <p className="mb-4 rounded-xl border border-[#D8CDBB] bg-[#FFF9E8] px-4 py-3 text-sm text-[#514B43]">To edit a project, choose <strong>Edit</strong>. To change the order, use the up/down arrows. <strong>Delete</strong> asks for confirmation before removing anything.</p>

      {/* Projects List */}
      <div className="studio-project-list">
        {projects.map((project, idx) => (
          <div
            key={project.id}
            className="studio-project-row"
          >
            <div className="flex items-start sm:items-center gap-3">
              {/* Reorder Buttons */}
              <div className="flex flex-col gap-1 text-[#64748B]">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => handleMove(idx, 'up')}
                  className="hover:text-[#60A5FA] disabled:opacity-20 cursor-pointer"
                >
                  <ChevronUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={idx === projects.length - 1}
                  onClick={() => handleMove(idx, 'down')}
                  className="hover:text-[#60A5FA] disabled:opacity-20 cursor-pointer"
                >
                  <ChevronDown className="h-4 w-4" />
                </button>
              </div>

              {/* Thumbnail */}
              <div className="flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#1F2937] bg-[#0B132B]">
                {project.imageUrl ? (
                  <img
                    src={toGoogleDriveImageUrl(project.imageUrl)}
                    alt={project.title}
                    className="h-full w-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <FolderGit2 className="h-5 w-5 text-[#60A5FA]" />
                )}
              </div>

              <ProjectLogo name={project.title || project.name} url={project.logoUrl} className="!h-10 !w-10 !rounded-lg !p-1.5" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-[#E0E7FF]">{project.title || project.name || 'Untitled Project'}</h3>
                  {project.featured && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 text-amber-400 px-2 py-0.5 text-[10px] font-medium">
                      <Star className="h-3 w-3 fill-amber-400" /> Featured
                    </span>
                  )}
                  <span className="rounded-full bg-[#2563EB]/20 text-[#60A5FA] px-2 py-0.5 text-[10px] font-medium">
                    {project.status || 'Live'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#94A3B8] line-clamp-1">{project.description}</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {project.technologies?.slice(0, 4).map((tech, tIdx) => (
                    <span key={tIdx} className="text-[10px] text-[#A5B4FC]/70 font-mono">
                      #{tech}
                    </span>
                  ))}
                  {(project.technologies?.length || 0) > 4 && (
                    <span className="text-[10px] text-[#64748B]">
                      +{(project.technologies?.length || 0) - 4} more
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2 self-end sm:self-center">
              {project.liveUrl && (
                <a
                  href={project.liveUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2 text-[#64748B] hover:text-[#60A5FA] transition-colors"
                  title="Visit Live Site"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              )}
              {project.githubUrl && (
                <a
                  href={project.githubUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2 text-[#64748B] hover:text-[#E0E7FF] transition-colors"
                  title="View Repository"
                >
                  <Github className="h-4 w-4" />
                </a>
              )}
              <button
                type="button"
                onClick={() => handleEdit(project)}
                className="p-2 text-[#64748B] hover:text-[#60A5FA] transition-colors cursor-pointer"
                title="Edit project details"
                aria-label={`Edit ${project.title || project.name}`}
              >
                <Edit2 className="h-4 w-4" /><span className="ml-1 text-xs font-semibold">Edit</span>
              </button>
              <button
                type="button"
                onClick={() => handleDelete(project.id, project.title || project.name || 'Project')}
                className="p-2 text-[#64748B] hover:text-red-400 transition-colors cursor-pointer"
                title="Remove this project"
                aria-label={`Delete ${project.title || project.name}`}
              >
                <Trash2 className="h-4 w-4" /><span className="ml-1 text-xs font-semibold">Delete</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {pendingDelete && (
        <div className="studio-project-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPendingDelete(null); }}>
          <div className="studio-project-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-project-title" aria-describedby="delete-project-description">
            <h3 id="delete-project-title" className="text-lg font-bold text-[#E0E7FF]">Remove this project?</h3>
            <p id="delete-project-description" className="mt-3 text-sm leading-relaxed text-[#CBD5E1]">You are about to remove <strong>{pendingDelete.title}</strong> from your portfolio. This won't delete the external website or GitHub repository.</p>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" autoFocus onClick={() => setPendingDelete(null)} className="rounded-lg border border-[#64748B] px-4 py-2 text-sm text-[#E0E7FF]">Cancel</button>
              <button type="button" onClick={() => void confirmDeleteProject()} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white">Yes, remove project</button>
            </div>
          </div>
        </div>
      )}

      {/* Edit / New Modal */}
      {editingProject && (
        <div className="studio-project-modal-backdrop">
          <div className="studio-project-modal">
            <div className="flex items-center justify-between border-b border-[#1F2937] pb-4 mb-5">
              <h3 className="text-base font-bold text-[#E0E7FF]">
                {editingProject.id?.startsWith('project-') ? 'Create New Project' : 'Edit Project'}
              </h3>
              <button
                onClick={() => setEditingProject(null)}
                className="p-1.5 text-[#64748B] hover:text-[#CBD5E1] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#CBD5E1] mb-1">Title *</label>
                  <input
                    type="text"
                    required
                    value={editingProject.title || ''}
                    onChange={(e) => setEditingProject({ ...editingProject, title: e.target.value })}
                    className="w-full rounded-xl border border-[#1F2937] bg-[#0B132B] px-3.5 py-2 text-xs text-[#E0E7FF] focus:border-[#60A5FA] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#CBD5E1] mb-1">Category</label>
                  <select
                    value={editingProject.category || 'Full Stack Applications'}
                    onChange={(e) => setEditingProject({ ...editingProject, category: e.target.value })}
                    className="w-full rounded-xl border border-[#1F2937] bg-[#0B132B] px-3.5 py-2 text-xs text-[#E0E7FF] focus:border-[#60A5FA] focus:outline-none"
                  >
                    <option value="Creative Platform & Correspondence">Creative Platform & Correspondence</option>
                    <option value="Full Stack Applications">Full Stack Applications</option>
                    <option value="Enterprise Web Platforms">Enterprise Web Platforms</option>
                    <option value="Cloud Infrastructure & AI Tools">Cloud Infrastructure & AI Tools</option>
                    <option value="AI & FinTech Platform">AI & FinTech Platform</option>
                    <option value="Business & Startup Platform">Business & Startup Platform</option>
                    <option value="Healthcare & Technology">Healthcare & Technology</option>
                    <option value="Education & EdTech Portal">Education & EdTech Portal</option>
                    <option value="Photography & Creative Showcase">Photography & Creative Showcase</option>
                    <option value="Corporate & Global Commerce">Corporate & Global Commerce</option>
                    {editingProject.category && ![
                      'Creative Platform & Correspondence',
                      'Full Stack Applications',
                      'Enterprise Web Platforms',
                      'Cloud Infrastructure & AI Tools',
                      'AI & FinTech Platform',
                      'Business & Startup Platform',
                      'Healthcare & Technology',
                      'Education & EdTech Portal',
                      'Photography & Creative Showcase',
                      'Corporate & Global Commerce'
                    ].includes(editingProject.category) && (
                      <option value={editingProject.category}>{editingProject.category}</option>
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#CBD5E1] mb-1">Status</label>
                  <select
                    value={editingProject.status || 'Live'}
                    onChange={(e) => setEditingProject({ ...editingProject, status: e.target.value })}
                    className="w-full rounded-xl border border-[#1F2937] bg-[#0B132B] px-3.5 py-2 text-xs text-[#E0E7FF] focus:border-[#60A5FA] focus:outline-none"
                  >
                    <option value="Live">Live</option>
                    <option value="Completed">Completed</option>
                    <option value="In Development">In Development</option>
                    <option value="Archived">Archived</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#CBD5E1] mb-1">Role Title</label>
                  <input
                    type="text"
                    value={editingProject.role || ''}
                    onChange={(e) => setEditingProject({ ...editingProject, role: e.target.value })}
                    placeholder="Full Stack Architect"
                    className="w-full rounded-xl border border-[#1F2937] bg-[#0B132B] px-3.5 py-2 text-xs text-[#E0E7FF] focus:border-[#60A5FA] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#CBD5E1] mb-1">Live URL</label>
                  <input
                    type="text"
                    value={editingProject.liveUrl || ''}
                    onChange={(e) => setEditingProject({ ...editingProject, liveUrl: e.target.value })}
                    placeholder="https://..."
                    className="w-full rounded-xl border border-[#1F2937] bg-[#0B132B] px-3.5 py-2 text-xs text-[#E0E7FF] focus:border-[#60A5FA] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#CBD5E1] mb-1">GitHub Repo URL</label>
                  <input
                    type="text"
                    value={editingProject.githubUrl || ''}
                    onChange={(e) => setEditingProject({ ...editingProject, githubUrl: e.target.value })}
                    placeholder="https://github.com/..."
                    className="w-full rounded-xl border border-[#1F2937] bg-[#0B132B] px-3.5 py-2 text-xs text-[#E0E7FF] focus:border-[#60A5FA] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#CBD5E1] mb-1">Project description</label>
                <p className="mb-2 text-xs text-[#94A3B8]">Describe what the project does and why it matters to visitors.</p>
                <textarea
                  rows={3}
                  value={editingProject.description || ''}
                  onChange={(e) => setEditingProject({ ...editingProject, description: e.target.value })}
                  className="w-full rounded-xl border border-[#1F2937] bg-[#0B132B] p-3 text-xs text-[#E0E7FF] focus:border-[#60A5FA] focus:outline-none"
                />
              </div>

              {/* Logo is independent from the optional project cover screenshot. */}
              <div className="rounded-xl border border-[#64748B]/40 p-3">
                <label htmlFor="project-logo-url" className="block text-sm font-semibold text-[#CBD5E1] mb-1">Project logo (optional)</label>
                <p className="mb-3 text-xs text-[#94A3B8]">This appears beside the project title, without cropping. PNG, JPEG or WebP, up to 5 MB. Transparent PNG works well.</p>
                <div className="flex items-center gap-3 mb-3">
                  <ProjectLogo name={editingProject.title || editingProject.name || 'Project'} url={editingProject.logoUrl} className="!h-20 !w-20" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#CBD5E1]">{editingProject.logoUrl ? 'Logo preview' : 'No logo selected — initials shown'}</p>
                    {editingProject.logoUrl && <button type="button" onClick={() => setEditingProject(prev => prev ? { ...prev, logoUrl: '' } : prev)} disabled={isUploadingLogo} className="mt-2 rounded-lg border border-red-400 px-3 py-1.5 text-xs font-semibold text-red-300">Remove logo</button>}
                  </div>
                </div>
                <StudioDropzone accept="image/png,image/jpeg,image/webp" title={isUploadingLogo ? 'Uploading logo…' : 'Drop a project logo here'} description="Drag & drop or browse files" disabled={isUploadingLogo} compact onFiles={files => void handleLogoUpload(files[0])} />
                <input id="project-logo-url" type="url" value={editingProject.logoUrl || ''} onChange={e => setEditingProject(prev => prev ? { ...prev, logoUrl: e.target.value } : prev)} onBlur={e => setEditingProject(prev => prev ? { ...prev, logoUrl: toGoogleDriveImageUrl(e.target.value) } : prev)} disabled={isUploadingLogo} placeholder="Or paste a public HTTPS image URL" className="mt-2 w-full rounded-xl border border-[#1F2937] bg-[#0B132B] px-3 py-2 text-xs text-[#E0E7FF] focus:border-[#60A5FA] focus:outline-none" />
              </div>

              {/* Image Upload */}
              <div>
                <label className="block text-xs font-medium text-[#CBD5E1] mb-1">Project thumbnail (optional)</label>
                <p className="mb-2 text-xs text-[#94A3B8]">Upload an image or paste its URL. Click Save Project afterward to attach it.</p>
                {editingProject.imageUrl && <div className="mb-3 flex items-center gap-3"><img src={toGoogleDriveImageUrl(editingProject.imageUrl)} alt="Project thumbnail preview" className="h-20 w-32 rounded-lg border border-[#64748B] object-cover"/><button type="button" onClick={() => setEditingProject({ ...editingProject, imageUrl: '', image: '', coverImageUrl: '' })} className="rounded-lg border border-red-400 px-3 py-2 text-xs font-semibold text-red-300">Remove thumbnail</button></div>}
                <div className="flex items-center gap-3">
                  <StudioDropzone
                    accept="image/*"
                    title={isUploading ? 'Uploading thumbnail…' : 'Drop project thumbnail here'}
                    description="Drag & drop an image, or browse files"
                    disabled={isUploading}
                    compact
                    onFiles={(files) => void handleImageUpload(files[0])}
                    className="flex-1"
                  />
                  <input
                    type="text"
                    value={editingProject.imageUrl || ''}
                    onChange={(e) => setEditingProject({ ...editingProject, imageUrl: toGoogleDriveImageUrl(e.target.value) })}
                    placeholder="Paste image URL or Google Drive sharing link"
                    className="flex-1 rounded-xl border border-[#1F2937] bg-[#0B132B] px-3 py-2 text-xs text-[#E0E7FF] focus:border-[#60A5FA] focus:outline-none"
                  />
                </div>
              </div>

              {/* Technologies Tagging */}
              <div>
                <label className="block text-xs font-medium text-[#CBD5E1] mb-1">Tech Stack Badges</label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {(editingProject.technologies || []).map((tech) => (
                    <span
                      key={tech}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB]/20 text-[#60A5FA] px-2 py-1 text-xs"
                    >
                      <span>{tech}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveTech(tech)}
                        className="hover:text-red-400 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={techInput}
                    onChange={(e) => setTechInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddTech())}
                    placeholder="e.g. Next.js, Supabase, Tailwind CSS"
                    className="flex-1 rounded-xl border border-[#1F2937] bg-[#0B132B] px-3 py-1.5 text-xs text-[#E0E7FF] focus:border-[#60A5FA] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddTech}
                    className="rounded-xl border border-[#1F2937] bg-[#0B132B] px-3 py-1.5 text-xs text-[#60A5FA] hover:bg-[#1F2937] cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              </div>

              {/* Highlights */}
              <div>
                <label className="block text-xs font-medium text-[#CBD5E1] mb-1">Key Feature Highlights</label>
                <div className="space-y-1.5 mb-2">
                  {(editingProject.keyHighlights || []).map((h, i) => (
                    <div key={i} className="flex items-center justify-between rounded-lg bg-[#0B132B] px-3 py-1.5 text-xs text-[#CBD5E1]">
                      <span className="truncate">{h}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveHighlight(i)}
                        className="text-[#64748B] hover:text-red-400 cursor-pointer ml-2"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={highlightInput}
                    onChange={(e) => setHighlightInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddHighlight())}
                    placeholder="e.g. Built automated OTP verification system..."
                    className="flex-1 rounded-xl border border-[#1F2937] bg-[#0B132B] px-3 py-1.5 text-xs text-[#E0E7FF] focus:border-[#60A5FA] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddHighlight}
                    className="rounded-xl border border-[#1F2937] bg-[#0B132B] px-3 py-1.5 text-xs text-[#60A5FA] hover:bg-[#1F2937] cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              </div>

              {/* Featured toggle */}
              <div className="pt-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs text-[#CBD5E1]">
                  <input
                    type="checkbox"
                    checked={editingProject.featured || false}
                    onChange={(e) => setEditingProject({ ...editingProject, featured: e.target.checked })}
                    className="rounded border-[#1F2937] bg-[#0B132B] text-[#2563EB] focus:ring-[#2563EB]"
                  />
                  <span>Feature on Hero / Highlights</span>
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-[#1F2937]">
                <button
                  type="button"
                  onClick={() => setEditingProject(null)}
                  className="rounded-xl border border-[#1F2937] bg-[#0B132B] px-4 py-2.5 text-xs font-medium text-[#CBD5E1] hover:bg-[#1F2937] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving || isUploading || isUploadingLogo}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-xs font-semibold text-white shadow-md hover:bg-[#1D4ED8] transition-all disabled:opacity-50 cursor-pointer"
                >
                  {isSaving ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  <span>Save Project</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

