export interface Category {
  value: string
  label: string
  colorClass: string
  color: string
  badgeClass: string
}

export const CATEGORIES: Category[] = [
  { value: 'development', label: 'Development', colorClass: 'bg-primary', color: 'var(--primary)', badgeClass: 'bg-primary/10 text-primary border border-primary/20' },
  { value: 'meeting', label: 'Meeting', colorClass: 'bg-amber-500', color: '#f59e0b', badgeClass: 'bg-amber-500/10 text-amber-600 border border-amber-500/20' },
  { value: 'code_review', label: 'Code Review', colorClass: 'bg-chart-2', color: 'var(--chart-2)', badgeClass: 'bg-chart-2/10 text-chart-2 border border-chart-2/20' },
  { value: 'support', label: 'Support', colorClass: 'bg-destructive', color: 'var(--destructive)', badgeClass: 'bg-destructive/10 text-destructive border border-destructive/20' },
  { value: 'admin', label: 'Admin', colorClass: 'bg-muted-foreground', color: '#64748b', badgeClass: 'bg-muted text-muted-foreground border border-border' },
  { value: 'planning', label: 'Planning', colorClass: 'bg-chart-3', color: 'var(--chart-3)', badgeClass: 'bg-chart-3/10 text-chart-3 border border-chart-3/20' },
]

export const getCatColorClass = (catValue: string) => 
  CATEGORIES.find(c => c.value === catValue)?.colorClass || 'bg-muted-foreground'

export const getCatLabel = (catValue: string) => 
  CATEGORIES.find(c => c.value === catValue)?.label || catValue

export const getCatColor = (catValue: string) => 
  CATEGORIES.find(c => c.value === catValue)?.color || '#64748b'

export const getCatBadgeClass = (catValue: string) => 
  CATEGORIES.find(c => c.value === catValue)?.badgeClass || 'bg-muted text-muted-foreground border border-border'
