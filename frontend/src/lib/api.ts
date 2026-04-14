import axios from 'axios'
import { supabase } from './supabase'

const api = axios.create({ baseURL: '/api' })

// Attach Supabase JWT to every request
api.interceptors.request.use(async (config) => {
  const { data: { session } } = await supabase.auth.getSession()
  if (session?.access_token) {
    config.headers.Authorization = `Bearer ${session.access_token}`
  }
  return config
})

export default api

// ─── Time Entries ────────────────────────────────────────────────────────────
export const entriesApi = {
  list: (date: string) => api.get('/entries', { params: { date } }).then(r => r.data),
  create: (data: EntryPayload) => api.post('/entries', data).then(r => r.data),
  update: (id: string, data: Partial<EntryPayload>) => api.patch(`/entries/${id}`, data).then(r => r.data),
  delete: (id: string) => api.delete(`/entries/${id}`),
  clone: (from_date: string, to_date: string) => api.post('/entries/clone', { from_date, to_date }),
  recent: () => api.get('/entries/recent').then(r => r.data),
}

// ─── Weekly Submissions ───────────────────────────────────────────────────────
export const weeksApi = {
  get: (weekStart: string) => api.get(`/weeks/${weekStart}`).then(r => r.data),
  submit: (weekStart: string) => api.post(`/weeks/${weekStart}/submit`).then(r => r.data),
  approve: (weekStart: string, userId: string, action: 'approved' | 'revision_requested') =>
    api.patch(`/weeks/${weekStart}/approve`, { userId, action }).then(r => r.data),
}

// ─── Learning ─────────────────────────────────────────────────────────────────
export const learningApi = {
  list: (params?: { date?: string; tag?: string; limit?: number; offset?: number }) =>
    api.get('/learning', { params }).then(r => r.data),
  create: (data: LearningPayload) => api.post('/learning', data).then(r => r.data),
  update: (id: string, data: Partial<LearningPayload>) => api.patch(`/learning/${id}`, data).then(r => r.data),
  delete: (id: string) => api.delete(`/learning/${id}`),
}

// ─── Reports ──────────────────────────────────────────────────────────────────
export const reportsApi = {
  individual: (weekStart: string) => api.get('/reports/individual', { params: { weekStart } }).then(r => r.data),
  monthly: (month: string, userId?: string) =>
    api.get('/reports/monthly', { params: { month, userId } }).then(r => r.data),
  team: (weekStart: string) => api.get('/reports/team', { params: { weekStart } }).then(r => r.data),
}

// ─── Integrations ─────────────────────────────────────────────────────────────
export const integrationsApi = {
  jiraStatus: () => api.get('/integrations/jira/status').then(r => r.data),
  jiraConnect: () => { window.location.href = `${import.meta.env.VITE_API_URL}/api/integrations/jira/auth` },
  jiraDisconnect: () => api.delete('/integrations/jira/disconnect'),
  jiraSuggestions: () => api.get('/integrations/jira/suggestions').then(r => r.data),
  bitbucketStatus: () => api.get('/integrations/bitbucket/status').then(r => r.data),
  bitbucketConnect: () => { window.location.href = `${import.meta.env.VITE_API_URL}/api/integrations/bitbucket/auth` },
  bitbucketDisconnect: () => api.delete('/integrations/bitbucket/disconnect'),
  bitbucketSuggestions: () => api.get('/integrations/bitbucket/suggestions').then(r => r.data),
}

// ─── Calendar ─────────────────────────────────────────────────────────────────
export const calendarApi = {
  month: (month: string) => api.get('/calendar', { params: { month } }).then(r => r.data),
  syncJira: () => api.post('/calendar/sync-jira').then(r => r.data),
}

// ─── Todos ──────────────────────────────────────────────────────────────────
export const todosApi = {
  list: (params?: { status?: string; date?: string }) =>
    api.get('/todos', { params }).then(r => r.data),
  create: (data: Partial<Todo>) => api.post('/todos', data).then(r => r.data),
  update: (id: string, data: Partial<Todo>) => api.patch(`/todos/${id}`, data).then(r => r.data),
  delete: (id: string) => api.delete(`/todos/${id}`),
}

// ─── Users ────────────────────────────────────────────────────────────────────
export const usersApi = {
  me: () => api.get('/users/me').then(r => r.data),
  update: (data: Partial<UserProfile>) => api.patch('/users/me', data).then(r => r.data),
  onboard: async (role?: string, jobType?: string) => {
    const { data } = await api.post('/users/onboard', { role, jobType })
    return data
  },
}

export const adminApi = {
  teamStats: (): Promise<TeamStats> => api.get('/admin/team-stats').then(r => r.data),
  listUsers: (): Promise<UserProfile[]> => api.get('/admin/users').then(r => r.data),
  teamReports: (params?: { from?: string; to?: string }): Promise<any> => // type defined later in Reports.tsx but here we can genericise
    api.get('/admin/team-reports', { params }).then(r => r.data),
  updateUser: (id: string, data: Partial<UserProfile>): Promise<UserProfile> => 
    api.patch(`/admin/users/${id}`, data).then(r => r.data),
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TeamStats {
  summary: {
    totalHoursToday: number
    activeUsersCount: number
    totalUsersCount: number
    averageHoursPerUser: number
  }
  projectAllocation: Record<string, number>
  activeUsers: {
    id: string
    name: string
    email: string
    hoursToday: number
    status: 'active' | 'inactive'
  }[]
}
export type EntryPayload = {
  description: string
  category: string
  hours: number
  entry_date: string
  jira_ref?: string
  bitbucket_ref?: string
  source?: string
  notes?: string
}

export type LearningPayload = {
  content: string
  entry_date: string
  tags: string[]
}

export type UserProfile = {
  id: string
  name: string
  email: string
  role: string
  daily_target_hours: number
  jira_worklog_enabled: boolean
  job_type?: string
  manager_id?: string
}

export type TimeEntry = {
  id: string
  user_id: string
  entry_date: string
  description: string
  category: string
  hours: number
  jira_ref?: string
  bitbucket_ref?: string
  source: string
  notes?: string
  start_time?: string | null
  created_at: string
}

export type WeeklySubmission = {
  id: string
  user_id: string
  week_start_date: string
  status: 'draft' | 'submitted' | 'approved' | 'revision_requested'
  submitted_at?: string
  total_hours: number
}

export type Todo = {
  id: string
  user_id: string
  title: string
  notes?: string | null
  due_date?: string | null
  priority: 'low' | 'medium' | 'high'
  category: string
  jira_ref?: string | null
  tags?: string[]
  status: 'pending' | 'done'
  created_at: string
  updated_at: string
}
