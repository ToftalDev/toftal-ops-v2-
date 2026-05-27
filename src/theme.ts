// Toftal OPS / Master OPS — Design Tokens
// Source: Document UX/UI v1.1 (Mai 2026) — section 1. Design System
// Règle fondamentale : la couleur encode du sens, pas de la décoration.
// #E8195A est l'accent strict — actions primaires et états critiques uniquement.

export const colors = {
  // Couleur primaire — accent
  accent: '#E8195A',

  // Fond et surface
  bg: '#F7F8FA',
  surface: '#FFFFFF',
  surface2: '#F0F0F5',
  border: '#E4E6ED',

  // Texte
  text: '#0D0F1A',
  textSecondary: '#6B7080',
  textMuted: '#A8ADBF',

  // Sémantiques
  success: '#16A34A',
  warning: '#D97706',
  info: '#2563EB',
  danger: '#DC2626',

  // Phases barre — Diagnostic · Paramétrage · Formation · Recette · Go-live
  phaseCompleted: '#3A3A3A',
  phaseActive: '#E8195A',
  phasePending: '#E4E6ED',

  // Couleurs projets (référence fictive — à personnaliser par projet réel)
  projectPink: '#E8195A',
  projectBlue: '#2563EB',
  projectGreen: '#16A34A',
} as const

// Badges / Pills — fond + texte
// #E8195A s'applique au TEXTE du badge — fond toujours en teinte soft
export const badges = {
  todo: { bg: '#F0F0F5', text: '#6B7080' },
  inProgress: { bg: '#EAF0FB', text: '#2563EB' },
  blocked: { bg: '#FBEAF0', text: '#E8195A' },
  done: { bg: '#EAF3DE', text: '#16A34A' },
  pendingValidation: { bg: '#FAEEDA', text: '#D97706' },
  ahead: { bg: '#EAF3DE', text: '#16A34A' },
  onTrack: { bg: '#FAEEDA', text: '#D97706' },
  late: { bg: '#FBEAF0', text: '#E8195A' },
} as const

export const typography = {
  fontFamily: "'Inter', system-ui, sans-serif",
  h1: { size: '28px', weight: 800 }, // Greeting, titre de page (une seule occurrence)
  h2: { size: '15px', weight: 600 }, // Titres cards, sections, colonnes
  body: { size: '13px', weight: 400 }, // Labels, contenu
  kpi: { size: '32px', weight: 800 }, // KPIs, pourcentages — toujours #0D0F1A sauf En retard
  micro: { size: '11px', weight: 600 }, // Labels uppercase, badges, dates
  microLetterSpacing: '0.07em',
} as const

export const spacing = {
  pagePaddingX: '40px',
  pagePaddingTop: '36px',
  sectionGap: '24px',
  cardPadding: '24px',
  cardPaddingCompact: '18px',
  columnGap: '20px',
  kpiGap: '12px',
} as const

export const radius = {
  card: '14px',
  badge: '20px', // pill
  input: '10px',
  button: '10px',
} as const

export const shadow = {
  card: '0 1px 3px rgba(0,0,0,0.06)',
  buttonPrimary: '0 4px 14px rgba(232,25,90,0.3)',
} as const

export const sidebar = {
  width: '220px',
  background: colors.surface,
  borderRight: `1px solid ${colors.border}`,
  navIdleColor: colors.textSecondary,
  navActiveColor: colors.accent,
  navActiveBg: 'rgba(232,25,90,0.07)',
} as const

export const topbar = {
  height: '56px',
  background: colors.surface,
  borderBottom: `1px solid ${colors.border}`,
} as const

export const bottomNav = {
  height: '56px',
  safeArea: '26px',
} as const

export const transitions = {
  cardHover: '150ms',
} as const

export const phaseBar = {
  segments: ['Diagnostic', 'Paramétrage', 'Formation', 'Recette', 'Go-live'] as const,
  heightDesktop: '4px',
  heightMobile: '3px',
  radius: '2px',
  labelSize: '9px',
} as const

export const breakpoints = {
  mobile: '390px', // iPhone 14 reference
  desktop: '1440px',
} as const

export type BadgeKey = keyof typeof badges
export type PhaseName = (typeof phaseBar.segments)[number]
