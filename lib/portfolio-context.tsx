"use client"

import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from "react"
import {
  type ProfileData,
  type ExperienceItem,
  type TechItem,
  type SocialData,
  type ContactData,
  initialProfileData,
  initialExperienceData,
  initialTechStackData,
  initialProjectsData,
  initialSocialData,
  initialContactData
} from "@/lib/firebase"
import {
  type Certification,
  type SkillBadge,
  certifications as defaultCertifications,
  skillBadges as defaultSkillBadges
} from "@/lib/data/certifications"
import { runClientThrottledHealthCheck } from "@/lib/supabase-health"
import {
  supabase,
  loadPortfolioDataset,
  testSupabaseConnection,
  defaultHeroSettings,
  defaultAboutSettings,
  defaultEducations,
  defaultAchievements,
  defaultLanguages,
  defaultSocialLinks,
  defaultSiteSettings,
  defaultResumes,
  defaultTestimonials,
  type HeroSettings,
  type AboutSettings,
  type EducationItem,
  type AchievementItem,
  type LanguageItem,
  type SocialLinkItem,
  type ContactMessage,
  type MediaItem,
  type ResumeItem,
  type SiteSettings,
  CACHE_KEYS,
  getLocal,
  setLocal
} from "@/lib/supabase"
import { broadcastPortfolioSync, subscribeToPortfolioSync } from "@/lib/document-storage"
import type { TestimonialItem, ProjectItem } from "@/lib/portfolio-types"
import { normalizeProjectLogoUrl } from "@/lib/project-logo-utils"
import { studioAuth, getStoredSessionToken, type AdminUser } from "@/lib/studio-auth"

async function persistSupabaseWrite(query: PromiseLike<{ error: { message: string; code?: string } | null }>): Promise<void> {
  const { error } = await query;
  if (error) throw new Error(`Supabase save failed (${error.code || 'database'}): ${error.message}`);
}

export interface PortfolioContextValue {
  // Core Portfolio Entities
  profile: ProfileData
  hero: HeroSettings
  about: AboutSettings
  experiences: ExperienceItem[]
  educations: EducationItem[]
  technologies: TechItem[]
  skills: TechItem[] // alias for technologies
  projects: ProjectItem[]
  certifications: Certification[]
  skillBadges: SkillBadge[]
  achievements: AchievementItem[]
  languages: LanguageItem[]
  social: SocialData
  socialLinks: SocialLinkItem[]
  contact: ContactData
  siteSettings: SiteSettings
  settings: SiteSettings // alias for siteSettings
  resumes: ResumeItem[]
  activeResume?: ResumeItem
  testimonials: TestimonialItem[]
  messages: ContactMessage[]
  mediaItems: MediaItem[]
  loading: boolean
  supabaseStatus: 'connected' | 'cached' | 'syncing'
  supabaseDiagnostic: string | null
  isSupabaseConnected: boolean

  // Auth
  isAdminAuthenticated: boolean
  isAuthLoading: boolean
  isAuthUnavailable: boolean
  retryStudioAuth: () => Promise<void>
  adminUser: { id?: string; username: string; displayName: string; role: string } | null
  loginStudioAdmin: (username: string, password?: string, rememberMe?: boolean) => Promise<{ success: boolean; error?: string }>
  logoutStudioAdmin: () => Promise<void>
  changeAdminPassword: (newPassword: string, currentPassword?: string) => Promise<{ success: boolean; error?: string; message?: string }>
  updateAdminUsername: (newUsername: string, displayName?: string) => Promise<{ success: boolean; error?: string; message?: string }>
  logoutAllAdminSessions: () => Promise<{ success: boolean }>

  // Refresh
  refreshAll: () => Promise<void>
  syncFromSupabase: () => Promise<void>

  // Updaters & Setters
  updateProfileState: (data: Partial<ProfileData>) => Promise<void>
  updateHeroState: (data: Partial<HeroSettings>) => Promise<void>
  updateAboutState: (data: Partial<AboutSettings>) => Promise<void>
  updateSocialState: (data: Partial<SocialData>) => Promise<void>
  updateContactState: (data: Partial<ContactData>) => Promise<void>
  updateSiteSettingsState: (data: Partial<SiteSettings>) => Promise<void>
  updateSettingsState: (data: Partial<SiteSettings>) => Promise<void>

  // Raw State Dispatchers (for backward compatibility)
  setExperiencesState: React.Dispatch<React.SetStateAction<ExperienceItem[]>>
  setTechnologiesState: React.Dispatch<React.SetStateAction<TechItem[]>>
  setProjectsState: React.Dispatch<React.SetStateAction<ProjectItem[]>>
  setEducationsState: React.Dispatch<React.SetStateAction<EducationItem[]>>
  setCertificationsState: React.Dispatch<React.SetStateAction<Certification[]>>
  setSkillBadgesState: React.Dispatch<React.SetStateAction<SkillBadge[]>>
  setAchievementsState: React.Dispatch<React.SetStateAction<AchievementItem[]>>
  setLanguagesState: React.Dispatch<React.SetStateAction<LanguageItem[]>>
  setSocialLinksState: React.Dispatch<React.SetStateAction<SocialLinkItem[]>>
  setMessagesState: React.Dispatch<React.SetStateAction<ContactMessage[]>>
  setResumesState: React.Dispatch<React.SetStateAction<ResumeItem[]>>
  setTestimonialsState: React.Dispatch<React.SetStateAction<TestimonialItem[]>>
  setMediaItemsState: React.Dispatch<React.SetStateAction<MediaItem[]>>

  // Structured CRUD actions
  saveExperience: (item: ExperienceItem) => Promise<void>
  deleteExperience: (id: string) => Promise<void>
  reorderExperiences: (items: ExperienceItem[]) => Promise<void>

  saveEducation: (item: EducationItem) => Promise<void>
  deleteEducation: (id: string) => Promise<void>
  reorderEducations: (items: EducationItem[]) => Promise<void>
  reorderEducation: (items: EducationItem[]) => Promise<void>

  saveProject: (item: ProjectItem) => Promise<void>
  deleteProject: (id: string) => Promise<void>
  duplicateProject: (id: string) => Promise<void>
  reorderProjects: (items: ProjectItem[]) => Promise<void>

  saveSkill: (item: TechItem) => Promise<void>
  deleteSkill: (id: string) => Promise<void>
  reorderSkills: (items: TechItem[]) => Promise<void>
  saveTechnology: (item: TechItem) => Promise<void>
  deleteTechnology: (id: string) => Promise<void>

  saveCertification: (item: Certification) => Promise<void>
  deleteCertification: (id: string) => Promise<void>

  saveSkillBadge: (item: SkillBadge) => Promise<void>
  deleteSkillBadge: (id: string) => Promise<void>

  saveAchievement: (item: AchievementItem) => Promise<void>
  deleteAchievement: (id: string) => Promise<void>
  reorderAchievements: (items: AchievementItem[]) => Promise<void>

  saveLanguage: (item: LanguageItem) => Promise<void>
  deleteLanguage: (id: string) => Promise<void>
  reorderLanguages: (items: LanguageItem[]) => Promise<void>

  saveSocialLink: (item: SocialLinkItem) => Promise<void>
  deleteSocialLink: (id: string) => Promise<void>
  reorderSocialLinks: (items: SocialLinkItem[]) => Promise<void>

  saveResume: (item: ResumeItem) => Promise<void>
  deleteResume: (id: string) => Promise<void>
  setActiveResume: (id: string) => Promise<void>
  setActiveResumeVersion: (id: string) => Promise<void>

  saveTestimonial: (item: TestimonialItem) => Promise<void>
  deleteTestimonial: (id: string) => Promise<void>
  reorderTestimonials: (items: TestimonialItem[]) => Promise<void>

  markMessageStatus: (id: string, status: 'new' | 'read' | 'archived') => Promise<void>
  updateMessageStatus: (id: string, status: 'new' | 'read' | 'archived') => Promise<void>
  deleteMessage: (id: string) => Promise<void>

  addMediaItem: (item: MediaItem) => Promise<void>
  deleteMediaItem: (id: string) => Promise<void>
}

const PortfolioContext = createContext<PortfolioContextValue | null>(null)

export function PortfolioProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<ProfileData>(initialProfileData)
  const [hero, setHero] = useState<HeroSettings>(defaultHeroSettings)
  const [about, setAbout] = useState<AboutSettings>(defaultAboutSettings)
  const [experiences, setExperiences] = useState<ExperienceItem[]>(initialExperienceData)
  const [educations, setEducations] = useState<EducationItem[]>(defaultEducations)
  const [technologies, setTechnologies] = useState<TechItem[]>(initialTechStackData)
  const [projects, setProjects] = useState<ProjectItem[]>(initialProjectsData)
  const [certifications, setCertifications] = useState<Certification[]>(defaultCertifications)
  const [skillBadges, setSkillBadges] = useState<SkillBadge[]>(defaultSkillBadges)
  const [achievements, setAchievements] = useState<AchievementItem[]>(defaultAchievements)
  const [languages, setLanguages] = useState<LanguageItem[]>(defaultLanguages)
  const [social, setSocial] = useState<SocialData>(initialSocialData)
  const [socialLinks, setSocialLinks] = useState<SocialLinkItem[]>(defaultSocialLinks)
  const [contact, setContact] = useState<ContactData>(initialContactData)
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(defaultSiteSettings)
  const [resumes, setResumes] = useState<ResumeItem[]>(defaultResumes)
  const [testimonials, setTestimonials] = useState<TestimonialItem[]>(defaultTestimonials)
  const [messages, setMessages] = useState<ContactMessage[]>([])
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([])
  const [loading, setLoading] = useState(true)
  const [supabaseStatus, setSupabaseStatus] = useState<'connected' | 'cached' | 'syncing'>('cached')
  const [supabaseDiagnostic, setSupabaseDiagnostic] = useState<string | null>('Checking Supabase connection…')

  const refreshAll = useCallback(async () => {
    setLoading(true)
    try {
      const data = await loadPortfolioDataset()
      setProfile(data.profile)
      setHero(data.hero)
      setAbout(data.about)
      setExperiences(data.experiences)
      setEducations(data.educations)
      setTechnologies(data.skills)
      setProjects(data.projects)
      setCertifications(data.certifications)
      setSkillBadges(data.skillBadges)
      setAchievements(data.achievements)
      setLanguages(data.languages)
      setSocial(data.social)
      setSocialLinks(data.socialLinks)
      setContact(data.contact)
      setSiteSettings(data.siteSettings)
      setResumes(data.resumes)
      setTestimonials(data.testimonials || defaultTestimonials)
      setMessages(data.messages)

      // Check the actual PostgreSQL backend, not only the Storage bucket.
      // A missing Storage bucket must not incorrectly mark a healthy database as disconnected.
      try {
        const backendCheck = await testSupabaseConnection()
        setSupabaseStatus(backendCheck.connected ? 'connected' : 'cached')
        setSupabaseDiagnostic(backendCheck.connected ? null : (backendCheck.diagnostic || backendCheck.error || 'Supabase connection failed.'))
        if (!backendCheck.connected) {
          console.warn('[Portfolio Backend] Supabase database check failed:', backendCheck.diagnostic || backendCheck.error)
        }
      } catch (backendError) {
        setSupabaseStatus('cached')
        setSupabaseDiagnostic(backendError instanceof Error ? backendError.message : 'Supabase health check failed.')
        console.warn('[Portfolio Backend] Supabase health check failed:', backendError)
      }
    } catch (e: any) {
      console.debug("[Portfolio] Default dataset active:", e?.message || e)
      setSupabaseStatus('cached')
      setSupabaseDiagnostic(e?.message || 'Portfolio data loaded from local cache.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refreshAll()

    // Trigger low-frequency client throttled activity check (at most once every 24h)
    runClientThrottledHealthCheck().catch(() => {})

    // Listen for custom events or cross-tab storage changes for immediate sync
    const handleSync = () => {
      refreshAll()
    }
    window.addEventListener('portfolio_message_added', handleSync)
    window.addEventListener('storage', handleSync)

    // Listen for real-time portfolio updates (e.g. replaced resume in studio)
    const unsubscribeSync = subscribeToPortfolioSync((event) => {
      if (
        event.action === 'resume_updated' ||
        event.action === 'resume_activated' ||
        event.action === 'resume_deleted'
      ) {
        const cachedResumes = getLocal<ResumeItem[]>(CACHE_KEYS.RESUMES, defaultResumes);
        if (cachedResumes && cachedResumes.length > 0) {
          setResumes(cachedResumes);
        } else {
          refreshAll();
        }
      } else {
        refreshAll();
      }
    });

    return () => {
      window.removeEventListener('portfolio_message_added', handleSync)
      window.removeEventListener('storage', handleSync)
      unsubscribeSync()
    }
  }, [refreshAll])

  // Profile Updater
  const updateProfileState = async (data: Partial<ProfileData>) => {
    const updated = { ...profile, ...data }
    setProfile(updated)
    setLocal(CACHE_KEYS.PROFILE, updated)
    try {
      await persistSupabaseWrite(supabase.from('profiles').upsert([updated]))
    } catch (error) {
      throw error;
    }
  }

  // Hero Updater
  const updateHeroState = async (data: Partial<HeroSettings>) => {
    const updated = { ...hero, ...data }
    setHero(updated)
    setLocal(CACHE_KEYS.HERO, updated)
    try {
      await persistSupabaseWrite(supabase.from('hero_settings').upsert([updated]))
    } catch (error) {
      throw error;
    }
  }

  // About Updater
  const updateAboutState = async (data: Partial<AboutSettings>) => {
    const updated = { ...about, ...data }
    setAbout(updated)
    setLocal(CACHE_KEYS.ABOUT, updated)
    try {
      await persistSupabaseWrite(supabase.from('about_settings').upsert([updated]))
    } catch (error) {
      throw error;
    }
  }

  // Social Updater
  const updateSocialState = async (data: Partial<SocialData>) => {
    const updated = { ...social, ...data }
    setSocial(updated)
    setLocal(CACHE_KEYS.SOCIAL, updated)
  }

  // Contact Updater
  const updateContactState = async (data: Partial<ContactData>) => {
    const updated = { ...contact, ...data }
    setContact(updated)
    setLocal(CACHE_KEYS.CONTACT, updated)
    try {
      await persistSupabaseWrite(supabase.from('contact_settings').upsert([updated]))
    } catch (error) {
      throw error;
    }
  }

  // Site Settings Updater
  const updateSiteSettingsState = async (data: Partial<SiteSettings>) => {
    const updated = { ...siteSettings, ...data }
    setSiteSettings(updated)
    setLocal(CACHE_KEYS.SITE_SETTINGS, updated)
    try {
      await persistSupabaseWrite(supabase.from('site_settings').upsert([updated]))
    } catch (error) {
      throw error;
    }
  }

  // EXPERIENCE CRUD
  const saveExperience = async (item: ExperienceItem) => {
    const exists = experiences.some((e) => e.id === item.id)
    const updated = exists
      ? experiences.map((e) => (e.id === item.id ? item : e))
      : [item, ...experiences]

    await persistSupabaseWrite(supabase.from('experiences').upsert([{
      id: item.id,
      company: item.company,
      role: item.role,
      period: item.period,
      start_date: item.startDate || null,
      end_date: item.endDate || null,
      is_current: item.current ?? false,
      location: item.location || 'Remote',
      type: item.type || 'Internship',
      description: item.description || '',
      responsibilities: item.responsibilities || [],
      technologies: item.technologies || [],
      link: item.link || null,
      lor: item.lor || null,
      display_order: item.display_order ?? item.sortOrder ?? item.order ?? 0,
      is_featured: item.featured ?? true,
      is_published: true,
      updated_at: new Date().toISOString(),
    }]))

    setExperiences(updated)
    setLocal(CACHE_KEYS.EXPERIENCE, updated)
  }

  const deleteExperience = async (id: string) => {
    const updated = experiences.filter((e) => e.id !== id)
    setExperiences(updated)
    setLocal(CACHE_KEYS.EXPERIENCE, updated)
    try {
      await persistSupabaseWrite(supabase.from('experiences').delete().eq('id', id))
    } catch (error) {
      throw error;
    }
  }

  const reorderExperiences = async (items: ExperienceItem[]) => {
    const reordered = items.map((item, idx) => ({ ...item, display_order: idx }))
    setExperiences(reordered)
    setLocal(CACHE_KEYS.EXPERIENCE, reordered)
    try {
      await persistSupabaseWrite(supabase.from('experiences').upsert(reordered))
    } catch (error) {
      throw error;
    }
  }

  // EDUCATION CRUD
  const saveEducation = async (item: EducationItem) => {
    const normalizedItem: EducationItem = {
      ...item,
      degree: item.degree?.trim() || 'Degree',
      institution: item.institution?.trim() || 'Institution',
      fieldOfStudy: item.fieldOfStudy || item.degree || 'Computer Science',
      startYear: item.startYear || (item.period ? item.period.split(/[–-]/)[0]?.trim() : '2024') || '2024',
      endYear: item.endYear || (item.period ? item.period.split(/[–-]/)[1]?.trim() : '2027') || '2027',
      period: item.period || `${item.startYear || '2024'} – ${item.endYear || '2027'}`,
    }
    const exists = educations.some((e) => e.id === item.id)
    const updated = exists
      ? educations.map((e) => (e.id === item.id ? normalizedItem : e))
      : [...educations, normalizedItem]
    setEducations(updated)
    setLocal(CACHE_KEYS.EDUCATION, updated)
    try {
      await persistSupabaseWrite(supabase.from('educations').upsert([
        {
          id: normalizedItem.id,
          institution: normalizedItem.institution,
          degree: normalizedItem.degree,
          field_of_study: normalizedItem.fieldOfStudy,
          start_year: normalizedItem.startYear,
          end_year: normalizedItem.endYear,
          grade: normalizedItem.grade || '',
          description: normalizedItem.description || '',
          location: normalizedItem.location || 'Hyderabad, India',
          institution_url: normalizedItem.institutionUrl || '',
          logo_url: normalizedItem.logoUrl || '',
          display_order: normalizedItem.displayOrder ?? normalizedItem.sortOrder ?? 0,
          is_published: normalizedItem.isPublished ?? true,
          updated_at: new Date().toISOString(),
        },
      ]))
    } catch (error) {
      throw error;
    }
  }

  const deleteEducation = async (id: string) => {
    const updated = educations.filter((e) => e.id !== id)
    setEducations(updated)
    setLocal(CACHE_KEYS.EDUCATION, updated)
    try {
      await persistSupabaseWrite(supabase.from('educations').delete().eq('id', id))
    } catch (error) {
      throw error;
    }
  }

  const reorderEducations = async (items: EducationItem[]) => {
    const reordered = items.map((item, idx) => ({ ...item, displayOrder: idx }))
    setEducations(reordered)
    setLocal(CACHE_KEYS.EDUCATION, reordered)
    try {
      for (let i = 0; i < reordered.length; i++) {
        await persistSupabaseWrite(supabase.from('educations').update({ display_order: i + 1 }).eq('id', reordered[i].id))
      }
    } catch (error) {
      throw error;
    }
  }

  // PROJECT CRUD
  const saveProject = async (item: ProjectItem) => {
    const projectName = item.title?.trim() || item.name?.trim() || 'Untitled Project'
    const projectImage = item.image || item.imageUrl || item.coverImageUrl || ''
    const projectHighlights = item.whatIWorkedOn || item.keyHighlights || []
    const normalizedItem: ProjectItem = {
      ...item,
      name: projectName,
      title: projectName,
      image: projectImage,
      imageUrl: projectImage,
      logoUrl: normalizeProjectLogoUrl(item.logoUrl),
      whatIWorkedOn: projectHighlights,
      keyHighlights: projectHighlights,
      category: item.category || 'Full Stack Applications',
      status: item.status || 'Live',
      year: item.year || '2026',
    }
    const exists = projects.some((p) => p.id === item.id)
    const updated = exists
      ? projects.map((p) => (p.id === item.id ? normalizedItem : p))
      : [normalizedItem, ...projects]
    try {
      await persistSupabaseWrite(supabase.from('projects').upsert([
        {
          id: normalizedItem.id,
          number: normalizedItem.number || `0${projects.length + 1}`,
          name: normalizedItem.name,
          category: normalizedItem.category,
          tagline: normalizedItem.tagline || '',
          short_description: normalizedItem.shortDescription || normalizedItem.description || '',
          description: normalizedItem.description || normalizedItem.shortDescription || '',
          what_i_worked_on: normalizedItem.whatIWorkedOn || [],
          technologies: normalizedItem.technologies || [],
          status: normalizedItem.status || 'Live',
          live_url: normalizedItem.liveUrl || '',
          github_url: normalizedItem.githubUrl || '',
          case_study_url: normalizedItem.caseStudyUrl || '',
          year: normalizedItem.year || '2026',
          image: normalizedItem.image || '',
          logo_url: normalizedItem.logoUrl || '',
          gallery_images: normalizedItem.galleryImages || [],
          accent_color: normalizedItem.accentColor || '#2563EB',
          gradient: normalizedItem.gradient || 'from-blue-900/40 via-indigo-950/20 to-black/60',
          is_featured: normalizedItem.isFeatured ?? normalizedItem.featured ?? true,
          is_published: normalizedItem.isPublished ?? true,
          display_order: normalizedItem.display_order ?? normalizedItem.sortOrder ?? 0,
          updated_at: new Date().toISOString(),
        },
      ]))
      setProjects(updated)
      setLocal(CACHE_KEYS.PROJECTS, updated)
    } catch (error) {
      throw error;
    }
  }

  const deleteProject = async (id: string) => {
    const updated = projects.filter((p) => p.id !== id)
    setProjects(updated)
    setLocal(CACHE_KEYS.PROJECTS, updated)
    try {
      await persistSupabaseWrite(supabase.from('projects').delete().eq('id', id))
    } catch (error) {
      throw error;
    }
  }

  const duplicateProject = async (id: string) => {
    const target = projects.find((p) => p.id === id)
    if (!target) return
    const duplicated: ProjectItem = {
      ...target,
      id: `${target.id}-copy-${Date.now().toString(36)}`,
      name: `${target.name} (Copy)`,
      number: `${(projects.length + 1).toString().padStart(2, '0')}`,
    }
    await saveProject(duplicated)
  }

  const reorderProjects = async (items: ProjectItem[]) => {
    const reordered = items.map((item, idx) => ({
      ...item,
      number: (idx + 1).toString().padStart(2, '0'),
      display_order: idx + 1,
    }))
    setProjects(reordered)
    setLocal(CACHE_KEYS.PROJECTS, reordered)
    try {
      for (let i = 0; i < reordered.length; i++) {
        await persistSupabaseWrite(supabase.from('projects').update({ display_order: i + 1 }).eq('id', reordered[i].id))
      }
    } catch (error) {
      throw error;
    }
  }

  // SKILL CRUD
  const saveSkill = async (item: TechItem) => {
    const exists = technologies.some((s) => s.id === item.id)
    const updated = exists
      ? technologies.map((s) => (s.id === item.id ? item : s))
      : [...technologies, item]
    setTechnologies(updated)
    setLocal(CACHE_KEYS.SKILLS, updated)
    try {
      await persistSupabaseWrite(supabase.from('skills').upsert([item]))
    } catch (error) {
      throw error;
    }
  }

  const deleteSkill = async (id: string) => {
    const updated = technologies.filter((s) => s.id !== id)
    setTechnologies(updated)
    setLocal(CACHE_KEYS.SKILLS, updated)
    try {
      await persistSupabaseWrite(supabase.from('skills').delete().eq('id', id))
    } catch (error) {
      throw error;
    }
  }

  const reorderSkills = async (items: TechItem[]) => {
    setTechnologies(items)
    setLocal(CACHE_KEYS.SKILLS, items)
    try {
      await persistSupabaseWrite(supabase.from('skills').upsert(items))
    } catch (error) {
      throw error;
    }
  }

  // CERTIFICATION CRUD
  const saveCertification = async (item: Certification) => {
    const exists = certifications.some((c) => c.id === item.id)
    const updated = exists
      ? certifications.map((c) => (c.id === item.id ? item : c))
      : [...certifications, item]

    // Commit to the remote database first. Only update the UI/cache after Supabase confirms it.
    await persistSupabaseWrite(supabase.from('certifications').upsert([{
      id: item.id,
      title: item.title,
      badge_title: item.badgeTitle || null,
      subtitle: item.subtitle || null,
      recipient: item.recipient || null,
      certified_as: item.certifiedAs || null,
      issuer: item.issuer,
      issuer_logo: item.issuerLogo || null,
      series_id: item.seriesId || null,
      issue_date: item.issueDate || null,
      expiration_date: null,
      credential_id: item.credentialId || null,
      credential_url: item.credentialUrl || null,
      verification_url: item.verificationUrl || null,
      signatory: item.signatory || {},
      status: item.status || 'Active',
      badge_image: item.badgeImage || item.badgeUrl || null,
      is_featured: item.featured ?? true,
      is_published: true,
      description: item.description || null,
      domains: item.domains || [],
      technologies: item.technologies || [],
      exam_scope: item.examScope || [],
      display_order: item.display_order ?? item.sortOrder ?? item.order ?? 0,
    }]))
    setCertifications(updated)
    setLocal(CACHE_KEYS.CERTIFICATIONS, updated)
  }

  const deleteCertification = async (id: string) => {
    const updated = certifications.filter((c) => c.id !== id)
    await persistSupabaseWrite(supabase.from('certifications').delete().eq('id', id))
    setCertifications(updated)
    setLocal(CACHE_KEYS.CERTIFICATIONS, updated)
  }

  // SKILL BADGE CRUD
  const saveSkillBadge = async (item: SkillBadge) => {
    const exists = skillBadges.some((b) => b.id === item.id)
    const updated = exists
      ? skillBadges.map((b) => (b.id === item.id ? item : b))
      : [...skillBadges, item]
    setSkillBadges(updated)
    setLocal(CACHE_KEYS.SKILL_BADGES, updated)
    try {
      await persistSupabaseWrite(supabase.from('skill_badges').upsert([item]))
    } catch (error) {
      throw error;
    }
  }

  const deleteSkillBadge = async (id: string) => {
    const updated = skillBadges.filter((b) => b.id !== id)
    setSkillBadges(updated)
    setLocal(CACHE_KEYS.SKILL_BADGES, updated)
    try {
      await persistSupabaseWrite(supabase.from('skill_badges').delete().eq('id', id))
    } catch (error) {
      throw error;
    }
  }

  // ACHIEVEMENT CRUD
  const saveAchievement = async (item: AchievementItem) => {
    const exists = achievements.some((a) => a.id === item.id)
    const updated = exists
      ? achievements.map((a) => (a.id === item.id ? item : a))
      : [...achievements, item]
    setAchievements(updated)
    setLocal(CACHE_KEYS.ACHIEVEMENTS, updated)
    try {
      await persistSupabaseWrite(supabase.from('achievements').upsert([item]))
    } catch (error) {
      throw error;
    }
  }

  const deleteAchievement = async (id: string) => {
    const updated = achievements.filter((a) => a.id !== id)
    setAchievements(updated)
    setLocal(CACHE_KEYS.ACHIEVEMENTS, updated)
    try {
      await persistSupabaseWrite(supabase.from('achievements').delete().eq('id', id))
    } catch (error) {
      throw error;
    }
  }

  // LANGUAGE CRUD
  const saveLanguage = async (item: LanguageItem) => {
    const langName = item.name?.trim() || item.language?.trim() || 'Language'
    const normalizedItem: LanguageItem = {
      ...item,
      language: langName,
      name: langName,
      proficiency: item.proficiency || 'Professional Working',
      percentage: item.percentage ?? 100,
      display_order: item.display_order ?? item.displayOrder ?? item.sortOrder ?? languages.length + 1,
      displayOrder: item.display_order ?? item.displayOrder ?? item.sortOrder ?? languages.length + 1,
      sortOrder: item.display_order ?? item.displayOrder ?? item.sortOrder ?? languages.length + 1,
    }
    const exists = languages.some((l) => l.id === item.id)
    const updated = exists
      ? languages.map((l) => (l.id === item.id ? normalizedItem : l))
      : [...languages, normalizedItem]
    setLanguages(updated)
    setLocal(CACHE_KEYS.LANGUAGES, updated)
    try {
      await persistSupabaseWrite(supabase.from('languages').upsert([
        {
          id: normalizedItem.id,
          language: normalizedItem.language,
          proficiency: normalizedItem.proficiency,
          percentage: normalizedItem.percentage ?? 100,
          display_order: normalizedItem.display_order ?? normalizedItem.sortOrder ?? 0,
          is_enabled: normalizedItem.isEnabled ?? true,
          created_at: new Date().toISOString(),
        },
      ]))
    } catch (error) {
      throw error;
    }
  }

  const deleteLanguage = async (id: string) => {
    const updated = languages.filter((l) => l.id !== id)
    setLanguages(updated)
    setLocal(CACHE_KEYS.LANGUAGES, updated)
    try {
      await persistSupabaseWrite(supabase.from('languages').delete().eq('id', id))
    } catch (error) {
      throw error;
    }
  }

  // SOCIAL LINK CRUD
  const saveSocialLink = async (item: SocialLinkItem) => {
    const exists = socialLinks.some((s) => s.id === item.id)
    const updated = exists
      ? socialLinks.map((s) => (s.id === item.id ? item : s))
      : [...socialLinks, item]
    setSocialLinks(updated)
    setLocal(CACHE_KEYS.SOCIAL + '_links', updated)
    try {
      await persistSupabaseWrite(supabase.from('social_links').upsert([item]))
    } catch (error) {
      throw error;
    }
  }

  const deleteSocialLink = async (id: string) => {
    const updated = socialLinks.filter((s) => s.id !== id)
    setSocialLinks(updated)
    setLocal(CACHE_KEYS.SOCIAL + '_links', updated)
    try {
      await persistSupabaseWrite(supabase.from('social_links').delete().eq('id', id))
    } catch (error) {
      throw error;
    }
  }

  // RESUME CRUD
  const saveResume = async (item: ResumeItem) => {
    setResumes((prev) => {
      const exists = prev.some((r) => r.id === item.id)
      let nextList: ResumeItem[]

      if (item.isActive ?? true) {
        // When saving an active resume, deactivate all other versions atomically
        const cleanItem = { ...item, isActive: true }
        nextList = exists
          ? prev.map((r) => (r.id === item.id ? cleanItem : { ...r, isActive: false }))
          : [cleanItem, ...prev.map((r) => ({ ...r, isActive: false }))]
      } else {
        nextList = exists
          ? prev.map((r) => (r.id === item.id ? item : r))
          : [item, ...prev]
      }

      setLocal(CACHE_KEYS.RESUMES, nextList)
      return nextList
    })

    broadcastPortfolioSync('resume_updated', { resumeId: item.id })

    try {
      await persistSupabaseWrite(supabase.from('resumes').upsert([
        {
          id: item.id,
          title: item.title,
          url: item.url,
          path: item.path || item.url,
          file_size: item.fileSize || '1.2 MB',
          is_active: item.isActive ?? true,
          updated_at: new Date().toISOString(),
        }
      ]))
    } catch (error) {
      throw error;
    }
  }

  const deleteResume = async (id: string) => {
    setResumes((prev) => {
      let nextList = prev.filter((r) => r.id !== id)
      if (nextList.length === 0) {
        nextList = [...defaultResumes]
      } else if (!nextList.some((r) => r.isActive)) {
        nextList[0] = { ...nextList[0], isActive: true }
      }
      setLocal(CACHE_KEYS.RESUMES, nextList)
      return nextList
    })

    broadcastPortfolioSync('resume_deleted', { resumeId: id })

    try {
      await persistSupabaseWrite(supabase.from('resumes').delete().eq('id', id))
    } catch (error) {
      throw error;
    }
  }

  const setActiveResume = async (id: string) => {
    setResumes((prev) => {
      const nextList = prev.map((r) => ({
        ...r,
        isActive: r.id === id,
      }))
      setLocal(CACHE_KEYS.RESUMES, nextList)
      return nextList
    })

    broadcastPortfolioSync('resume_activated', { resumeId: id })

    try {
      await persistSupabaseWrite(supabase.from('resumes').update({ is_active: false }).neq('id', id))
      await persistSupabaseWrite(supabase.from('resumes').update({ is_active: true, updated_at: new Date().toISOString() }).eq('id', id))
    } catch (error) {
      throw error;
    }
  }

  // TESTIMONIALS CRUD
  const saveTestimonial = async (item: TestimonialItem) => {
    const exists = testimonials.some((t) => t.id === item.id)
    const updated = exists
      ? testimonials.map((t) => (t.id === item.id ? item : t))
      : [item, ...testimonials]
    setTestimonials(updated)
    setLocal(CACHE_KEYS.TESTIMONIALS, updated)
    try {
      await persistSupabaseWrite(supabase.from('testimonials').upsert([
        {
          id: item.id,
          name: item.name,
          role: item.role || '',
          company: item.company || '',
          testimonial: item.testimonial,
          project_url: item.projectUrl || (item as any).project_url || '',
          avatar_url: item.avatarUrl || (item as any).avatar_url || '',
          rating: item.rating ?? 5,
          display_order: item.displayOrder ?? (item as any).display_order ?? 0,
          is_published: item.isPublished ?? (item as any).is_published ?? true,
          updated_at: new Date().toISOString(),
        }
      ]))
    } catch (error) {
      throw error;
    }
  }

  const deleteTestimonial = async (id: string) => {
    const updated = testimonials.filter((t) => t.id !== id)
    setTestimonials(updated)
    setLocal(CACHE_KEYS.TESTIMONIALS, updated)
    try {
      await persistSupabaseWrite(supabase.from('testimonials').delete().eq('id', id))
    } catch (error) {
      throw error;
    }
  }

  const reorderTestimonials = async (items: TestimonialItem[]) => {
    const ordered = items.map((item, idx) => ({ ...item, displayOrder: idx }))
    setTestimonials(ordered)
    setLocal(CACHE_KEYS.TESTIMONIALS, ordered)
    try {
      for (let i = 0; i < ordered.length; i++) {
        await persistSupabaseWrite(supabase
          .from('testimonials')
          .update({ display_order: i, updated_at: new Date().toISOString() })
          .eq('id', ordered[i].id))
      }
    } catch (error) {
      throw error;
    }
  }

  // MESSAGES ACTIONS
  const markMessageStatus = async (id: string, status: 'new' | 'read' | 'archived') => {
    const updated = messages.map((m) => (m.id === id ? { ...m, status } : m))
    setMessages(updated)
    setLocal(CACHE_KEYS.MESSAGES, updated)
    try {
      await persistSupabaseWrite(supabase.from('contact_messages').update({ status }).eq('id', id))
    } catch (error) {
      throw error;
    }
  }

  const deleteMessage = async (id: string) => {
    const updated = messages.filter((m) => m.id !== id)
    setMessages(updated)
    setLocal(CACHE_KEYS.MESSAGES, updated)
    try {
      await persistSupabaseWrite(supabase.from('contact_messages').delete().eq('id', id))
    } catch (error) {
      throw error;
    }
  }

  // REORDER ACTIONS
  const reorderAchievements = async (items: AchievementItem[]) => {
    setAchievements(items)
    setLocal(CACHE_KEYS.ACHIEVEMENTS, items)
    try {
      for (let i = 0; i < items.length; i++) {
        await persistSupabaseWrite(supabase.from('achievements').update({ display_order: i + 1 }).eq('id', items[i].id))
      }
    } catch (error) {
      throw error;
    }
  }

  const reorderLanguages = async (items: LanguageItem[]) => {
    const reordered = items.map((l, idx) => ({
      ...l,
      name: l.name || l.language || '',
      language: l.language || l.name || '',
      display_order: idx + 1,
      displayOrder: idx + 1,
      sortOrder: idx + 1,
      order: idx + 1,
    }))
    setLanguages(reordered)
    setLocal(CACHE_KEYS.LANGUAGES, reordered)
    try {
      for (let i = 0; i < reordered.length; i++) {
        await persistSupabaseWrite(supabase.from('languages').update({ display_order: i + 1 }).eq('id', reordered[i].id))
      }
    } catch (error) {
      throw error;
    }
  }

  const reorderSocialLinks = async (items: SocialLinkItem[]) => {
    setSocialLinks(items)
    setLocal(CACHE_KEYS.SOCIAL + '_links', items)
    try {
      for (let i = 0; i < items.length; i++) {
        await persistSupabaseWrite(supabase.from('social_links').update({ display_order: i + 1 }).eq('id', items[i].id))
      }
    } catch (error) {
      throw error;
    }
  }

  // MEDIA ACTIONS
  const addMediaItem = async (item: MediaItem) => {
    const updated = [item, ...mediaItems]
    setMediaItems(updated)
    setLocal(CACHE_KEYS.MEDIA || 'portfolio_cache_media', updated)
    try {
      await persistSupabaseWrite(supabase.from('media').insert({
        id: item.id,
        name: item.name,
        url: item.url,
        path: item.path || item.url,
        size: item.size || 0,
        type: item.type || item.mimeType || 'application/octet-stream',
        created_at: item.createdAt || new Date().toISOString(),
      }))
    } catch (error) {
      throw error;
    }
  }

  const deleteMediaItem = async (id: string) => {
    const updated = mediaItems.filter((m) => m.id !== id)
    setMediaItems(updated)
    setLocal(CACHE_KEYS.MEDIA || 'portfolio_cache_media', updated)
    try {
      await persistSupabaseWrite(supabase.from('media').delete().eq('id', id))
    } catch (error) {
      throw error;
    }
  }

  // AUTH STATE & ACTIONS (Username + Password only, no email)
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState<boolean>(false)
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null)
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(true)

  const [isAuthUnavailable, setIsAuthUnavailable] = useState(false)
  const authRevision = useRef(0)
  const authCheckInProgress = useRef(false)

  const verifyStudioSession = useCallback(async (showLoading = false) => {
    if (authCheckInProgress.current) return
    authCheckInProgress.current = true
    const revision = authRevision.current
    if (showLoading) setIsAuthLoading(true)
    try {
      const res = await studioAuth.verifySession()
      if (revision !== authRevision.current) return
      setIsAuthUnavailable(Boolean(res.unavailable))
      if (res.unavailable) return // retain any already-verified session during a temporary outage
      setIsAdminAuthenticated(Boolean(res.valid && res.user))
      setAdminUser(res.valid && res.user ? res.user : null)
    } finally {
      authCheckInProgress.current = false
      setIsAuthLoading(false)
    }
  }, [])

  const retryStudioAuth = useCallback(() => verifyStudioSession(true), [verifyStudioSession])

  useEffect(() => {
    void verifyStudioSession(true)
    const verifyWhenActive = () => {
      if (document.visibilityState === 'visible' && getStoredSessionToken()) void verifyStudioSession()
    }
    const checkLogout = (event: StorageEvent) => {
      if (event.key === 'lokesh_studio_session_token' && !getStoredSessionToken()) {
        authRevision.current++
        setIsAdminAuthenticated(false)
        setAdminUser(null)
        setIsAuthUnavailable(false)
      }
    }
    const timer = window.setInterval(verifyWhenActive, 5 * 60 * 1000)
    window.addEventListener('focus', verifyWhenActive)
    document.addEventListener('visibilitychange', verifyWhenActive)
    window.addEventListener('storage', checkLogout)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', verifyWhenActive)
      document.removeEventListener('visibilitychange', verifyWhenActive)
      window.removeEventListener('storage', checkLogout)
    }
  }, [verifyStudioSession])

  const loginStudioAdmin = async (
    usernameOrPass: string,
    passwordInput?: string,
    rememberMe: boolean = true
  ): Promise<{ success: boolean; error?: string }> => {
    // Initial session verification and form submission have separate loading states.
    // Toggling isAuthLoading here unmounts StudioLogin and discards its error state.
    const username = passwordInput !== undefined ? usernameOrPass : 'Lokesh'
    const password = passwordInput !== undefined ? passwordInput : usernameOrPass
    authRevision.current++
    const res = await studioAuth.login(username, password, rememberMe)
    if (res.success && res.user) {
      setIsAuthUnavailable(false)
      setIsAdminAuthenticated(true)
      setAdminUser(res.user)
      return { success: true }
    }
    return { success: false, error: res.error || 'Incorrect username or password.' }
  }

  const logoutStudioAdmin = async () => {
    authRevision.current++
    setIsAuthUnavailable(false)
    setIsAdminAuthenticated(false)
    setAdminUser(null)
    await studioAuth.logout()
  }

  const changeAdminPassword = async (newPassword: string, currentPassword?: string) => {
    return await studioAuth.changePassword(newPassword, currentPassword)
  }

  const updateAdminUsername = async (newUsername: string, displayName?: string) => {
    const res = await studioAuth.updateUsername(newUsername, displayName)
    if (res.success && res.user) {
      setAdminUser(res.user)
    }
    return res
  }

  const logoutAllAdminSessions = async () => {
    authRevision.current++
    setIsAuthUnavailable(false)
    const res = await studioAuth.logoutAll()
    setIsAdminAuthenticated(false)
    setAdminUser(null)
    return res
  }

  const activeResume = resumes.find((r) => r.isActive) || resumes[0]

  return (
    <PortfolioContext.Provider
      value={{
        profile,
        hero,
        about,
        experiences,
        educations,
        technologies,
        skills: technologies,
        projects,
        certifications,
        skillBadges,
        achievements,
        languages,
        social,
        socialLinks,
        contact,
        siteSettings,
        settings: siteSettings,
        resumes,
        activeResume,
        testimonials,
        messages,
        mediaItems,
        loading,
        supabaseStatus,
        supabaseDiagnostic,
        isSupabaseConnected: supabaseStatus === 'connected',
        isAdminAuthenticated,
        isAuthLoading,
        isAuthUnavailable,
        retryStudioAuth,
        adminUser,
        loginStudioAdmin,
        logoutStudioAdmin,
        changeAdminPassword,
        updateAdminUsername,
        logoutAllAdminSessions,
        refreshAll,
        syncFromSupabase: refreshAll,
        updateProfileState,
        updateHeroState,
        updateAboutState,
        updateSocialState,
        updateContactState,
        updateSiteSettingsState,
        updateSettingsState: updateSiteSettingsState,
        setExperiencesState: setExperiences,
        setTechnologiesState: setTechnologies,
        setProjectsState: setProjects,
        setEducationsState: setEducations,
        setCertificationsState: setCertifications,
        setSkillBadgesState: setSkillBadges,
        setAchievementsState: setAchievements,
        setLanguagesState: setLanguages,
        setSocialLinksState: setSocialLinks,
        setMessagesState: setMessages,
        setResumesState: setResumes,
        setTestimonialsState: setTestimonials,
        setMediaItemsState: setMediaItems,
        saveExperience,
        deleteExperience,
        reorderExperiences,
        saveEducation,
        deleteEducation,
        reorderEducations,
        reorderEducation: reorderEducations,
        saveProject,
        deleteProject,
        duplicateProject,
        reorderProjects,
        saveSkill,
        deleteSkill,
        reorderSkills,
        saveTechnology: saveSkill,
        deleteTechnology: deleteSkill,
        saveCertification,
        deleteCertification,
        saveSkillBadge,
        deleteSkillBadge,
        saveAchievement,
        deleteAchievement,
        reorderAchievements,
        saveLanguage,
        deleteLanguage,
        reorderLanguages,
        saveSocialLink,
        deleteSocialLink,
        reorderSocialLinks,
        saveResume,
        deleteResume,
        setActiveResume,
        setActiveResumeVersion: setActiveResume,
        saveTestimonial,
        deleteTestimonial,
        reorderTestimonials,
        markMessageStatus,
        updateMessageStatus: markMessageStatus,
        deleteMessage,
        addMediaItem,
        deleteMediaItem,
      }}
    >
      {children}
    </PortfolioContext.Provider>
  )
}

export function usePortfolio(): PortfolioContextValue {
  const context = useContext(PortfolioContext)
  if (!context) {
    throw new Error('usePortfolio must be used within a PortfolioProvider')
  }
  return context
}

