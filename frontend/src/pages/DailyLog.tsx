import { useState } from 'react'
import { format, addDays } from 'date-fns'
import { motion } from 'framer-motion'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { entriesApi, integrationsApi, weeksApi, type TimeEntry } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { CATEGORIES, getCatColorClass, getCatLabel } from '../constants/categories'
import { Plus, Zap, GitPullRequest, Loader2, Trash2, Edit2, Check, X, Clock, RefreshCw, Lock, Mail, Users } from 'lucide-react'
import toast from 'react-hot-toast'

const HOURS_OPTIONS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8]

const QUICK_LOG_ITEMS = [
  { label: 'Deep Work', description: 'Deep Work / Development', category: 'development', hours: 2, icon: Zap },
  { label: 'Meeting', description: 'Team Sync / Meeting', category: 'meeting', hours: 1, icon: Users },
  { label: 'Internal Admin', description: 'Emails & Slack / Admin', category: 'internal_admin', hours: 0.5, icon: Mail },
  { label: 'Code Review', description: 'Peer Code Review', category: 'engineering', hours: 1, icon: GitPullRequest },
]

function QuickActionsBar({ onAction, disabled }: { onAction: (item: typeof QUICK_LOG_ITEMS[0]) => void, disabled: boolean }) {
  return (
    <div className="flex flex-wrap gap-2.5">
      {QUICK_LOG_ITEMS.map((item, idx) => {
        const Icon = item.icon
        return (
          <motion.button
            key={item.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.05 }}
            onClick={() => onAction(item)}
            disabled={disabled}
            className="group flex items-center gap-2.5 px-4 py-2.5 bg-card border border-border/40 rounded-2xl hover:border-primary/30 hover:bg-primary/[0.02] hover:-translate-y-0.5 transition-all shadow-sm disabled:opacity-50 disabled:pointer-events-none"
          >
            <div className={`p-1.5 rounded-lg ${
              item.category === 'development' ? 'bg-primary/10 text-primary' :
              item.category === 'meeting' ? 'bg-indigo-500/10 text-indigo-500' :
              item.category === 'engineering' ? 'bg-amber-500/10 text-amber-500' :
              'bg-muted text-muted-foreground'
            }`}>
              <Icon size={14} />
            </div>
            <div className="text-left">
              <p className="text-[10px] font-black text-foreground/80 tracking-tight leading-none mb-0.5">{item.label}</p>
              <p className="text-[8px] font-bold text-muted-foreground/40 uppercase tracking-widest">{item.hours}h</p>
            </div>
          </motion.button>
        )
      })}
    </div>
  )
}

function EditEntryForm({ entry, totalHours, onSave, onCancel, saving }: { entry: TimeEntry; totalHours: number; onSave: (d: any) => void; onCancel: () => void; saving: boolean }) {
  const [form, setForm] = useState({ description: entry.description, category: entry.category, hours: entry.hours, jira_ref: entry.jira_ref || '', notes: entry.notes || '' })

  const handleSave = () => {
    if (!form.description.trim()) return toast.error('Description required')
    if (form.hours <= 0 || form.hours > 24) return toast.error('Hours must be between 0 and 24')

    // Check limit excluding current entry's original hours
    const otherHours = totalHours - Number(entry.hours)
    if (otherHours + form.hours > 24) {
      return toast.error(`Daily limit exceeded. Other entries sum to ${otherHours}h.`)
    }
    onSave(form)
  }

  return (
    <div className="grid gap-4">
      <input className="input" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
      <div className="grid grid-cols-2 gap-4">
        <select className="select" value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}>
          {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <select className="select" value={form.hours} onChange={e => setForm(f => ({ ...f, hours: parseFloat(e.target.value) }))}>
          {HOURS_OPTIONS.map(h => <option key={h} value={h}>{h}h</option>)}
        </select>
      </div>
      <input className="input" placeholder="JIRA ref" value={form.jira_ref} onChange={e => setForm(f => ({ ...f, jira_ref: e.target.value }))} />
      <input className="input" placeholder="Notes" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
      <div className="flex gap-3 pt-2">
        <button className="btn-primary" onClick={handleSave} disabled={saving}>
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Save Changes
        </button>
        <button className="btn-ghost" onClick={onCancel}><X size={16} /> Cancel</button>
      </div>
    </div>
  )
}

export default function DailyLog() {
  const { profile } = useAuth()
  const qc = useQueryClient()
  const today = new Date()
  const [selectedDate, setSelectedDate] = useState(format(today, 'yyyy-MM-dd'))
  const [showForm, setShowForm] = useState(false)
  const [editingEntry, setEditingEntry] = useState<TimeEntry | null>(null)
  const [form, setForm] = useState({ description: '', category: 'development', hours: 1, jira_ref: '', notes: '' })
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  // Derive the Monday-based week start for the selected date
  const selectedWeekStart = (() => {
    const d = new Date(selectedDate + 'T12:00:00Z')
    const day = d.getUTCDay()
    const diff = day === 0 ? -6 : 1 - day
    d.setUTCDate(d.getUTCDate() + diff)
    return d.toISOString().split('T')[0]
  })()

  const dailyTarget = profile?.daily_target_hours || 8

  const { data: entries = [], isLoading } = useQuery({
    queryKey: ['entries', selectedDate],
    queryFn: () => entriesApi.list(selectedDate),
  })

  // Check if the selected week is locked (submitted or approved)
  const { data: weekData } = useQuery({
    queryKey: ['week', selectedWeekStart],
    queryFn: () => weeksApi.get(selectedWeekStart),
    staleTime: 1000 * 60 * 2,
  })
  const weekStatus = weekData?.submission?.status
  const isWeekLocked = weekStatus === 'submitted' || weekStatus === 'approved'

  const { data: jiraData, refetch: refetchJira, isFetching: isFetchingJira } = useQuery({
    queryKey: ['jira-suggestions'],
    queryFn: () => integrationsApi.jiraSuggestions(),
    staleTime: 1000 * 60 * 30,
  })

  const { data: bitbucketData, refetch: refetchBitbucket, isFetching: isFetchingBitbucket } = useQuery({
    queryKey: ['bitbucket-suggestions'],
    queryFn: () => integrationsApi.bitbucketSuggestions(),
    staleTime: 1000 * 60 * 30,
  })

  const { data: recentHistory = [] } = useQuery({
    queryKey: ['recent-entries'],
    queryFn: entriesApi.recent,
    staleTime: 1000 * 60 * 5,
  })

  const createMutation = useMutation({
    mutationFn: entriesApi.create,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['entries', selectedDate] })
      toast.success('Entry added!')
      setForm(f => ({ ...f, description: '', hours: 1, jira_ref: '', notes: '' })) // keep category
      setShowForm(false)
    },
    onError: (e: any) => toast.error(e.response?.data?.error || 'Failed to add entry'),
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => entriesApi.update(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['entries', selectedDate] })
      toast.success('Entry updated!')
      setEditingEntry(null)
    },
    onError: (e: any) => toast.error(e.response?.data?.error || 'Failed to update'),
  })

  const deleteMutation = useMutation({
    mutationFn: entriesApi.delete,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['entries', selectedDate] })
      setConfirmDeleteId(null)
      toast.success('Entry deleted')
    },
    onError: (e: any) => toast.error(e.response?.data?.error || 'Failed to delete'),
  })

  const totalHours = entries.reduce((s: number, e: TimeEntry) => s + Number(e.hours), 0)
  const progressPct = Math.min((totalHours / dailyTarget) * 100, 100)

  const cloneMutation = useMutation({
    mutationFn: () => {
      const prevDate = format(addDays(new Date(selectedDate + 'T12:00:00'), -1), 'yyyy-MM-dd')
      return entriesApi.clone(prevDate, selectedDate)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['entries', selectedDate] })
      toast.success('Cloned successfully!')
    },
    onError: (e: any) => toast.error(e.response?.data?.error || 'Clone failed'),
  })

  const textColorClass = totalHours >= dailyTarget ? 'text-primary' : totalHours >= dailyTarget * 0.75 ? 'text-amber-500' : 'text-destructive'
  const fillGradientClass = totalHours >= dailyTarget ? 'from-primary/80 to-primary shadow-[0_0_15px_rgba(34,197,94,0.3)]' : totalHours >= dailyTarget * 0.75 ? 'from-amber-400 to-amber-500' : 'from-destructive/80 to-destructive'

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.description.trim()) return toast.error('Description required')
    if (form.hours <= 0 || form.hours > 24) return toast.error('Hours must be between 0 and 24')
    if (totalHours + form.hours > 24) return toast.error(`Daily limit exceeded. You already have ${totalHours}h logged.`)
    createMutation.mutate({ ...form, entry_date: selectedDate, source: 'manual' })
  }

  const addFromSuggestion = (s: any) => {
    setForm({
      description: s.summary || s.title,
      category: s.source === 'bitbucket' ? 'code_review' : 'development',
      hours: s.estimatedHours,
      jira_ref: s.key || '',
      notes: '',
    })
    setShowForm(true)
  }

  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(selectedWeekStart + 'T12:00:00Z')
    d.setUTCDate(d.getUTCDate() + i)
    return { date: format(d, 'yyyy-MM-dd'), label: format(d, 'EEE'), day: format(d, 'd') }
  })

  return (
    <div className="fade-in max-w-[1400px] w-full mx-auto px-4 lg:px-8 pb-10">
      {/* Top Header & Quick Stats Row */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-6 mb-8 items-end">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tighter text-foreground mb-1">Daily Log</h1>
          <p className="text-sm font-medium text-muted-foreground/60 uppercase tracking-widest ml-0.5">
            {format(new Date(selectedDate + 'T12:00:00'), 'eeee, MMMM do')}
          </p>
        </div>

        {/* Compact Day Strip */}
        <div className="bg-card/40 backdrop-blur-md border border-border/40 rounded-3xl p-2 flex gap-1.5 shadow-sm">
          {weekDays.map(({ date, label, day }) => {
            const isSelected = date === selectedDate
            const isToday = date === format(today, 'yyyy-MM-dd')
            return (
              <button
                key={date}
                onClick={() => setSelectedDate(date)}
                className={`flex-1 py-2 px-1 rounded-[1.25rem] transition-all duration-300 text-center flex flex-col items-center justify-center outline-none group relative overflow-hidden ${isSelected
                  ? 'bg-primary/10 text-primary border border-primary/30 shadow-[0_0_20px_-10px_var(--color-primary)] font-bold'
                  : isToday
                    ? 'bg-accent/40 text-primary hover:bg-accent/60'
                    : 'text-muted-foreground/40 hover:bg-muted/50 hover:text-foreground'
                  }`}
              >
                <div className={`text-[8px] uppercase tracking-[0.2em] font-black mb-0.5 ${isSelected ? 'text-primary' : 'text-muted-foreground/30'}`}>
                  {label}
                </div>
                <div className="text-sm font-black tracking-tight">{day}</div>
                {isSelected && (
                  <motion.div
                    layoutId="active-day-dot"
                    className="absolute bottom-1 w-1 h-1 bg-primary rounded-full shadow-[0_0_8px_var(--color-primary)]"
                  />
                )}
              </button>
            )
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_350px] gap-8 items-start">
        {/* Main Column: Progress and Activity */}
        <div className="flex flex-col gap-8">
          {/* Progress Card (Large) */}
          <div className="card p-5 relative overflow-hidden group shadow-lg border-primary/5">
            {isWeekLocked && (
              <div className="flex items-center gap-2 mb-4 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-400/30">
                <Lock size={12} className="text-amber-500 shrink-0" />
                <p className="text-[10px] font-black text-amber-600 uppercase tracking-widest">
                  Week {weekStatus === 'approved' ? 'Approved' : 'Submitted'} — Read Only
                </p>
              </div>
            )}
            <div className="flex justify-between items-end mb-4">
              <div>
                <p className="text-[10px] font-black text-muted-foreground/30 uppercase tracking-[0.2em] mb-1.5">Daily Progress</p>
                <h3 className="text-base font-extrabold text-foreground tracking-tight">Today's Hours</h3>
              </div>
              <div className={`flex items-center gap-2.5 font-black ${textColorClass} text-2xl tracking-tighter`}>
                {totalHours}<span className="text-xs font-bold text-muted-foreground/30 uppercase tracking-widest mt-1.5">/ {dailyTarget}h</span>
              </div>
            </div>
            <div className="h-4 bg-muted/30 border border-border/5 rounded-full overflow-hidden relative shadow-inner">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${progressPct}%` }}
                className={`absolute top-0 left-0 h-full rounded-full bg-gradient-to-r ${fillGradientClass} transition-all duration-1000 ease-out glow-primary`}
              />
            </div>

            <div className="flex gap-6 mt-6 pt-5 border-t border-border/40">
              <div className="flex flex-col gap-0.5">
                <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground/40">Remaining</span>
                <span className="text-sm font-bold text-foreground/80">{Math.max(0, dailyTarget - totalHours)}h to target</span>
              </div>
              <div className="flex flex-col gap-0.5 ml-auto text-right">
                <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground/40">Status</span>
                <span className={`text-sm font-black uppercase tracking-tighter ${textColorClass}`}>
                  {totalHours >= dailyTarget ? 'On Target' : totalHours >= dailyTarget * 0.75 ? 'Almost There' : 'In Progress'}
                </span>
              </div>
            </div>
          </div>

          {/* Quick Actions Bar */}
          {!isWeekLocked && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground/30 ml-1">Quick Log</h2>
                <div className="text-[9px] font-bold text-muted-foreground/40 italic">Log common tasks with one tap</div>
              </div>
              <QuickActionsBar 
                onAction={(item) => createMutation.mutate({ 
                  description: item.description, 
                  category: item.category, 
                  hours: item.hours, 
                  entry_date: selectedDate 
                })} 
                disabled={createMutation.isPending} 
              />
            </div>
          )}

          {/* Today's Entries */}
          <div className="flex flex-col gap-6">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black uppercase tracking-[0.2em] text-muted-foreground/30 ml-1">Today's Entries</h2>
              <div className="text-[10px] font-bold text-muted-foreground/40 bg-muted/30 px-2 py-0.5 rounded-full">{entries.length} entries logged</div>
            </div>

            {isLoading ? (
              <div className="flex flex-col gap-3">
                {[1, 2, 3].map(i => <div key={i} className="shimmer h-20 rounded-2xl" />)}
              </div>
            ) : entries.length === 0 ? (
              <div className="card p-10 text-center flex flex-col items-center justify-center text-muted-foreground border-dashed border-2 border-border bg-muted/20">
                <div className="h-12 w-12 bg-card rounded-full flex items-center justify-center mb-4 shadow-inner border border-border/50">
                  {isWeekLocked ? <Lock size={20} className="text-muted-foreground/60" /> : <Clock size={20} className="text-muted-foreground/60" opacity={0.8} />}
                </div>
                <p className="text-xs font-bold uppercase tracking-wider opacity-60 mb-4">
                  {isWeekLocked ? 'Week is locked — no entries can be added' : 'No entries for this day'}
                </p>
                {!isWeekLocked && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => cloneMutation.mutate()}
                      disabled={cloneMutation.isPending}
                      className="btn-ghost text-[10px] py-2 px-4 rounded-xl border border-border/50 hover:border-primary/30"
                    >
                      {cloneMutation.isPending ? <Loader2 size={12} className="animate-spin" /> : <Clock size={12} />}
                      Clone Yesterday
                    </button>
                    <button
                      onClick={() => setShowForm(true)}
                      className="btn-primary text-[10px] py-2 px-4 rounded-xl"
                    >
                      <Plus size={12} /> Add Entry
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {entries.map((entry: TimeEntry) => (
                  <div key={entry.id} className="card fade-in p-4 lg:px-5 flex items-center justify-between gap-4 group hover:border-primary/30 transition-all duration-300 hover:shadow-lg hover:shadow-primary/5">
                    <div className="flex items-center gap-4 min-w-0">
                      <div className={`w-1 shrink-0 h-10 rounded-full ${getCatColorClass(entry.category)} shadow-sm`} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-0.5">
                          <span className="font-bold text-foreground text-sm tracking-tight">{entry.description}</span>
                          {entry.jira_ref && (
                            <span className="text-[9px] px-2 py-0.5 rounded-md bg-primary/10 text-primary border border-primary/20 font-black uppercase tracking-tighter">
                              {entry.jira_ref}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-muted-foreground font-black uppercase tracking-widest opacity-50">
                          {getCatLabel(entry.category)}{entry.notes ? ` · ${entry.notes}` : ''}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <div className="font-black text-xl tracking-tighter text-foreground/80 min-w-10 text-right">{entry.hours}h</div>
                      {!isWeekLocked && (
                        confirmDeleteId === entry.id ? (
                          <div className="flex gap-1 items-center">
                            <span className="text-[9px] font-black text-destructive uppercase tracking-wider">Delete?</span>
                            <button onClick={() => deleteMutation.mutate(entry.id)} className="p-1.5 text-destructive hover:bg-destructive/10 rounded-lg transition-colors">
                              <Check size={12} />
                            </button>
                            <button onClick={() => setConfirmDeleteId(null)} className="p-1.5 text-muted-foreground hover:bg-muted rounded-lg transition-colors">
                              <X size={12} />
                            </button>
                          </div>
                        ) : (
                          <div className="flex gap-1 md:opacity-0 md:group-hover:opacity-100 transition-all">
                            <button onClick={() => setEditingEntry(entry)} className="p-2 text-muted-foreground hover:text-primary hover:bg-accent rounded-xl transition-colors">
                              <Edit2 size={14} />
                            </button>
                            <button onClick={() => setConfirmDeleteId(entry.id)} className="p-2 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-xl transition-colors">
                              <Trash2 size={14} />
                            </button>
                          </div>
                        )
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: AI Context & Form */}
        <div className="flex flex-col gap-6 sticky top-8">
          <div className="card p-5 bg-primary/[0.02] border-primary/10">
            <div className="flex items-center justify-between mb-5">
              <div className="flex flex-col">
                <p className="text-[10px] font-black text-muted-foreground/30 uppercase tracking-[0.2em] mb-1">Context assistant</p>
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-bold text-foreground">Smart Suggestions</h3>
                  {(isFetchingJira || isFetchingBitbucket) && <Loader2 size={10} className="animate-spin text-primary" />}
                </div>
              </div>
              <button 
                onClick={() => { refetchJira(); refetchBitbucket(); }}
                className="p-1.5 hover:bg-primary/10 rounded-lg text-muted-foreground hover:text-primary transition-colors"
                title="Refresh context"
              >
                <RefreshCw size={14} className={isFetchingJira || isFetchingBitbucket ? 'animate-spin' : ''} />
              </button>
            </div>

            <div className="flex flex-col gap-3">
              {/* Connection Prompts */}
              {!jiraData?.connected && (
                <button 
                  onClick={() => integrationsApi.jiraConnect()}
                  className="w-full flex items-center justify-between p-3 rounded-2xl bg-card border border-dashed border-border hover:border-primary/40 hover:bg-primary/[0.02] transition-all group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center">
                      <Zap size={14} />
                    </div>
                    <div className="text-left">
                      <p className="text-[10px] font-bold text-foreground line-clamp-1">Connect JIRA</p>
                      <p className="text-[9px] text-muted-foreground uppercase font-black tracking-tighter opacity-50">Fetch your active tickets</p>
                    </div>
                  </div>
                  <Plus size={14} className="text-muted-foreground group-hover:text-primary" />
                </button>
              )}

              {!bitbucketData?.connected && (
                <button 
                  onClick={() => integrationsApi.bitbucketConnect()}
                  className="w-full flex items-center justify-between p-3 rounded-2xl bg-card border border-dashed border-border hover:border-chart-2/40 hover:bg-chart-2/[0.02] transition-all group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-xl bg-chart-2/10 text-chart-2 flex items-center justify-center">
                      <GitPullRequest size={14} />
                    </div>
                    <div className="text-left">
                      <p className="text-[10px] font-bold text-foreground line-clamp-1">Connect Bitbucket</p>
                      <p className="text-[9px] text-muted-foreground uppercase font-black tracking-tighter opacity-50">Link pull requests</p>
                    </div>
                  </div>
                  <Plus size={14} className="text-muted-foreground group-hover:text-chart-2" />
                </button>
              )}

              {/* Individual Suggestion Items */}
              {[...(jiraData?.suggestions || []), ...(bitbucketData?.suggestions || [])].map((s: any) => (
                <button
                  key={`${s.source}-${s.id}`}
                  onClick={() => addFromSuggestion(s)}
                  className="flex flex-col gap-2 bg-card border border-border/40 rounded-2xl p-3 cursor-pointer transition-all duration-300 hover:bg-primary/[0.04] hover:border-primary/30 hover:-translate-y-0.5 group shadow-sm text-left relative overflow-hidden"
                >
                  <div className="flex items-center justify-between mb-1">
                    <div className={`text-[8px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded-md ${s.source === 'jira' ? 'bg-blue-500/10 text-blue-500' : 'bg-chart-2/10 text-chart-2'}`}>
                      {s.source}
                    </div>
                    <span className="text-[8px] font-black uppercase tracking-tighter text-muted-foreground/40">{s.key || s.prNumber}</span>
                  </div>
                  
                  <div className="text-[11px] font-bold text-foreground leading-tight line-clamp-2 group-hover:text-primary transition-colors">
                    {s.summary || s.title}
                  </div>

                  <div className="flex items-center justify-between mt-1 pt-2 border-t border-border/20">
                    <div className="flex items-center gap-1.5">
                      <div className={`w-1.5 h-1.5 rounded-full ${s.status === 'In Progress' || s.state === 'OPEN' ? 'bg-amber-500 animate-pulse' : 'bg-primary'}`} />
                      <span className="text-[9px] font-black uppercase text-muted-foreground/60">{s.status || s.state}</span>
                    </div>
                    <span className="text-[9px] font-black text-muted-foreground/40">{s.estimatedHours}h</span>
                  </div>
                </button>
              ))}

              {/* Empty State */}
              {jiraData?.connected && bitbucketData?.connected && [...(jiraData?.suggestions || []), ...(bitbucketData?.suggestions || [])].length === 0 && (
                <div className="text-center py-6 text-muted-foreground/30 flex flex-col items-center gap-2">
                  <div className="w-10 h-10 rounded-full bg-muted/20 flex items-center justify-center">
                    <Check size={18} />
                  </div>
                  <p className="text-[10px] font-bold uppercase tracking-wider">Queue Cleared</p>
                </div>
              )}
            </div>
          </div>

          {/* Add Entry Form */}
          <div className="card p-5 border-dashed border-border/60 bg-muted/10">
            {isWeekLocked ? (
              <div className="flex items-center justify-center gap-2 py-4 text-muted-foreground/40">
                <Lock size={16} />
                <span className="text-xs font-black uppercase tracking-widest">Week locked — go to Weekly View to resubmit</span>
              </div>
            ) : !showForm ? (
              <button
                className="w-full btn-primary py-4 rounded-2xl shadow-primary/10 tracking-tight"
                onClick={() => setShowForm(true)}
              >
                <Plus size={18} /> Add Entry
              </button>
            ) : (
              <form onSubmit={handleSubmit} className="slide-up">
                <div className="flex items-center justify-between mb-4">
                  <p className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">New Entry</p>
                  <button type="button" onClick={() => setShowForm(false)} className="text-muted-foreground hover:text-foreground">
                    <X size={14} />
                  </button>
                </div>
                
                {/* Templates & Recent */}
                <div className="flex flex-wrap gap-1.5 mb-4">
                  {[
                    { label: 'Standup', icon: '🎤', desc: 'Daily Standup', cat: 'meeting', h: 0.5 },
                    { label: 'Deep Work', icon: '💻', desc: 'Feature Implementation', cat: 'development', h: 4 },
                    { label: 'Code Review', icon: '🔍', desc: 'Pull Request Reviews', cat: 'code_review', h: 1 },
                  ].map(t => (
                    <button
                      key={t.label}
                      type="button"
                      onClick={() => setForm({ ...form, description: t.desc, category: t.cat, hours: t.h })}
                      className="text-[9px] font-black uppercase tracking-widest px-2 py-1 rounded-lg bg-card border border-border/40 hover:border-primary/40 hover:bg-primary/5 transition-all"
                    >
                      {t.icon} {t.label}
                    </button>
                  ))}
                </div>

                {/* Recent Items */}
                {recentHistory.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-2 overflow-x-auto no-scrollbar pb-1">
                    {recentHistory.map((h: any, i: number) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setForm({ ...form, description: h.description, category: h.category })}
                        className="whitespace-nowrap text-[8px] font-bold text-muted-foreground/60 px-2 py-0.5 rounded-full bg-muted/30 border border-border/20 hover:border-primary/20 hover:text-primary transition-all"
                      >
                        {h.description}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex flex-col gap-3">
                  <textarea
                    className="input min-h-[80px] bg-card/60"
                    placeholder="What did you achieve?"
                    value={form.description}
                    onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                    autoFocus
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <select className="select py-2 text-xs" value={form.category}
                      onChange={e => setForm(f => ({ ...f, category: e.target.value }))}>
                      {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                    </select>
                    <select className="select py-2 text-xs" value={form.hours}
                      onChange={e => setForm(f => ({ ...f, hours: parseFloat(e.target.value) }))}>
                      {HOURS_OPTIONS.map(h => <option key={h} value={h}>{h}h</option>)}
                    </select>
                  </div>
                  <button type="submit" className="btn-primary w-full py-3 mt-1" disabled={createMutation.isPending}>
                    {createMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
                    Log Effort
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Edit Modal */}
      {editingEntry && (
        <div className="fixed inset-0 bg-black/40 dark:bg-black/80 backdrop-blur-sm flex items-center justify-center z-[100] px-4" onClick={() => setEditingEntry(null)}>
          <div className="card slide-up p-6 w-full max-w-lg shadow-2xl border-border bg-card" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-foreground mb-5">Edit Record</h3>
            <EditEntryForm entry={editingEntry} totalHours={totalHours} onSave={(data) => updateMutation.mutate({ id: editingEntry.id, data })} onCancel={() => setEditingEntry(null)} saving={updateMutation.isPending} />
          </div>
        </div>
      )}
    </div>
  )
}



