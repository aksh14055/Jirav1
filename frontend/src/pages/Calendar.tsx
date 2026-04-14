import { useState, useMemo } from 'react'
import { format, startOfMonth, endOfMonth, eachDayOfInterval, getDay, addMonths, subMonths, isToday, isSameMonth } from 'date-fns'
import { motion, AnimatePresence } from 'framer-motion'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { calendarApi, entriesApi, type TimeEntry } from '../lib/api'
import { ChevronLeft, ChevronRight, Plus, X, Zap, Loader2, Clock, Calendar as CalendarIcon, RefreshCw, Check } from 'lucide-react'
import toast from 'react-hot-toast'

const CATEGORIES = [
  { value: 'development', label: 'Development', color: 'bg-primary', light: 'bg-primary/10 text-primary border-primary/20' },
  { value: 'meeting', label: 'Meeting', color: 'bg-amber-500', light: 'bg-amber-500/10 text-amber-500 border-amber-500/20' },
  { value: 'code_review', label: 'Code Review', color: 'bg-emerald-500', light: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' },
  { value: 'support', label: 'Support', color: 'bg-rose-500', light: 'bg-rose-500/10 text-rose-500 border-rose-500/20' },
  { value: 'admin', label: 'Admin', color: 'bg-slate-500', light: 'bg-slate-500/10 text-slate-400 border-slate-500/20' },
  { value: 'planning', label: 'Planning', color: 'bg-violet-500', light: 'bg-violet-500/10 text-violet-400 border-violet-500/20' },
]
const HOURS_OPTIONS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8]
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

type JiraSuggestion = { key: string; summary: string; status: string; type: string; estimatedHours: number; suggestedDate: string }

export default function CalendarPage() {
  const qc = useQueryClient()
  const [currentMonth, setCurrentMonth] = useState(new Date())
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [jiraSuggestions, setJiraSuggestions] = useState<JiraSuggestion[]>([])
  const [syncingJira, setSyncingJira] = useState(false)
  const [form, setForm] = useState({
    description: '',
    category: 'development',
    hours: 1,
    start_time: '',
    jira_ref: '',
    notes: '',
  })

  const monthKey = format(currentMonth, 'yyyy-MM')

  const { data: calData, isLoading } = useQuery({
    queryKey: ['calendar', monthKey],
    queryFn: () => calendarApi.month(monthKey),
  })

  const createMutation = useMutation({
    mutationFn: entriesApi.create,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['calendar', monthKey] })
      toast.success('Entry added to calendar!')
      setForm({ description: '', category: 'development', hours: 1, start_time: '', jira_ref: '', notes: '' })
      setShowForm(false)
    },
    onError: (e: any) => toast.error(e.response?.data?.error || 'Failed to add entry'),
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.description.trim()) return toast.error('Description required')
    if (!selectedDate) return toast.error('Select a day first')
    createMutation.mutate({
      ...form,
      entry_date: selectedDate,
      source: form.jira_ref ? 'jira_suggest' : 'manual',
    })
  }

  const handleSyncJira = async () => {
    setSyncingJira(true)
    try {
      const res = await calendarApi.syncJira()
      setJiraSuggestions(res.suggestions || [])
      toast.success(`${res.suggestions?.length || 0} Jira tasks synced!`)
    } catch (e: any) {
      toast.error(e.response?.data?.error || 'Jira sync failed')
    } finally {
      setSyncingJira(false)
    }
  }

  const addFromJira = (s: JiraSuggestion) => {
    setSelectedDate(s.suggestedDate)
    setForm({ description: s.summary, category: 'development', hours: s.estimatedHours, start_time: '', jira_ref: s.key, notes: `[${s.type}] ${s.status}` })
    setShowForm(true)
  }

  // Build calendar grid
  const monthStart = startOfMonth(currentMonth)
  const monthEnd = endOfMonth(currentMonth)
  const days = eachDayOfInterval({ start: monthStart, end: monthEnd })

  // Monday-first offset (0=Mon..6=Sun)
  const startOffset = ((getDay(monthStart) + 6) % 7)
  const totalCells = Math.ceil((days.length + startOffset) / 7) * 7
  const paddedDays = useMemo(() => {
    const pre = Array(startOffset).fill(null)
    const post = Array(totalCells - days.length - startOffset).fill(null)
    return [...pre, ...days, ...post]
  }, [days, startOffset, totalCells])

  const grouped: Record<string, TimeEntry[]> = calData?.grouped || {}
  const totals: Record<string, number> = calData?.totalsByDate || {}

  const getCat = (cat: string) => CATEGORIES.find(c => c.value === cat) || CATEGORIES[0]
  const selectedEntries: TimeEntry[] = selectedDate ? (grouped[selectedDate] || []) : []
  const selectedTotal = selectedEntries.reduce((s, e) => s + Number(e.hours), 0)

  return (
    <div className="fade-in max-w-[1400px] w-full mx-auto pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tighter text-foreground mb-1">Calendar</h1>
          <p className="text-sm font-medium text-muted-foreground/60 uppercase tracking-widest">
            Task planner & time entry view
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleSyncJira}
            disabled={syncingJira}
            className="flex items-center gap-2 px-4 py-2.5 bg-primary/10 hover:bg-primary/20 border border-primary/20 text-primary text-sm font-bold rounded-xl transition-all"
          >
            {syncingJira ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            Sync Jira
          </button>
          {selectedDate && (
            <button
              onClick={() => setShowForm(true)}
              className="btn-primary flex items-center gap-2 px-4 py-2.5 text-sm"
            >
              <Plus size={16} />
              Add Entry
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-8 items-start">
        {/* Calendar Grid */}
        <div className="card p-6">
          {/* Month Nav */}
          <div className="flex items-center justify-between mb-6">
            <button
              onClick={() => setCurrentMonth(m => subMonths(m, 1))}
              className="p-2 rounded-xl hover:bg-muted/50 text-muted-foreground hover:text-foreground transition-colors"
            >
              <ChevronLeft size={18} />
            </button>
            <h2 className="text-xl font-extrabold tracking-tighter text-foreground">
              {format(currentMonth, 'MMMM yyyy')}
            </h2>
            <button
              onClick={() => setCurrentMonth(m => addMonths(m, 1))}
              className="p-2 rounded-xl hover:bg-muted/50 text-muted-foreground hover:text-foreground transition-colors"
            >
              <ChevronRight size={18} />
            </button>
          </div>

          {/* Weekday Labels */}
          <div className="grid grid-cols-7 mb-2">
            {WEEKDAYS.map(d => (
              <div key={d} className="text-center text-[10px] font-black uppercase tracking-widest text-muted-foreground/30 py-2">
                {d}
              </div>
            ))}
          </div>

          {/* Day Cells */}
          {isLoading ? (
            <div className="grid grid-cols-7 gap-1">
              {Array(35).fill(0).map((_, i) => (
                <div key={i} className="shimmer h-20 rounded-xl" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-7 gap-1">
              {paddedDays.map((day, idx) => {
                if (!day) {
                  return <div key={`pad-${idx}`} className="h-20 rounded-xl" />
                }
                const dateStr = format(day, 'yyyy-MM-dd')
                const dayEntries = grouped[dateStr] || []
                const dayTotal = totals[dateStr] || 0
                const isSelected = selectedDate === dateStr
                const today = isToday(day)
                const inMonth = isSameMonth(day, currentMonth)

                return (
                  <motion.button
                    key={dateStr}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      setSelectedDate(dateStr)
                      setShowForm(false)
                    }}
                    className={`relative h-20 sm:h-24 rounded-xl p-2 text-left transition-all duration-200 flex flex-col border ${
                      isSelected
                        ? 'bg-primary/10 border-primary/40 shadow-[0_0_20px_-8px_var(--color-primary)]'
                        : today
                        ? 'bg-primary/5 border-primary/20'
                        : 'border-border/30 hover:bg-muted/30 hover:border-border'
                    } ${!inMonth ? 'opacity-30' : ''}`}
                  >
                    {/* Day number */}
                    <span className={`text-xs font-black mb-1 ${
                      today ? 'text-primary' : isSelected ? 'text-primary' : 'text-foreground/70'
                    }`}>
                      {format(day, 'd')}
                      {today && (
                        <span className="ml-1 text-[8px] font-black bg-primary text-white rounded px-1 py-0.5">TODAY</span>
                      )}
                    </span>

                    {/* Entry dots / hours badge */}
                    {dayEntries.length > 0 && (
                      <div className="flex flex-col gap-0.5 flex-1 overflow-hidden">
                        {dayEntries.slice(0, 2).map((e) => {
                          const cat = getCat(e.category)
                          return (
                            <div
                              key={e.id}
                              className={`text-[8px] font-bold truncate px-1.5 py-0.5 rounded-md border ${cat.light}`}
                            >
                              {e.start_time ? `${e.start_time.slice(0,5)} · ` : ''}{e.description}
                            </div>
                          )
                        })}
                        {dayEntries.length > 2 && (
                          <div className="text-[8px] text-muted-foreground/50 font-bold pl-1">
                            +{dayEntries.length - 2} more
                          </div>
                        )}
                      </div>
                    )}

                    {/* Hours badge */}
                    {dayTotal > 0 && (
                      <div className={`absolute bottom-1.5 right-1.5 text-[8px] font-black px-1.5 py-0.5 rounded-md ${
                        dayTotal >= 8 ? 'bg-primary/20 text-primary' : 'bg-muted text-muted-foreground'
                      }`}>
                        {dayTotal}h
                      </div>
                    )}
                  </motion.button>
                )
              })}
            </div>
          )}

          {/* Legend */}
          <div className="flex flex-wrap gap-3 mt-6 pt-5 border-t border-border/30">
            {CATEGORIES.map(cat => (
              <div key={cat.value} className="flex items-center gap-1.5">
                <div className={`w-2 h-2 rounded-full ${cat.color}`} />
                <span className="text-[9px] font-bold text-muted-foreground/50 uppercase tracking-wider">{cat.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right Panel */}
        <div className="flex flex-col gap-5 sticky top-8">
          {/* Jira Suggestions */}
          {jiraSuggestions.length > 0 && (
            <div className="card p-5 bg-primary/[0.02] border-primary/10">
              <div className="flex items-center justify-between mb-4">
                <p className="text-[10px] font-black text-muted-foreground/40 uppercase tracking-[0.2em]">Jira Suggestions</p>
                <button onClick={() => setJiraSuggestions([])} className="text-muted-foreground hover:text-foreground">
                  <X size={12} />
                </button>
              </div>
              <div className="flex flex-col gap-2">
                {jiraSuggestions.map(s => (
                  <button
                    key={s.key}
                    onClick={() => addFromJira(s)}
                    className="flex items-center gap-3 bg-card/60 border border-primary/10 rounded-2xl p-3 text-left hover:border-primary/30 hover:bg-primary/5 transition-all group"
                  >
                    <div className="w-8 h-8 shrink-0 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                      <Zap size={12} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-bold text-foreground truncate">{s.summary}</div>
                      <div className="text-[9px] font-black uppercase text-muted-foreground/40">{s.key} · {s.estimatedHours}h · {s.status}</div>
                    </div>
                    <Plus size={12} className="text-primary opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Selected Day Panel */}
          {selectedDate ? (
            <div className="card p-5">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <p className="text-[10px] font-black text-muted-foreground/30 uppercase tracking-widest mb-1">Selected Day</p>
                  <h3 className="text-base font-extrabold text-foreground tracking-tight">
                    {format(new Date(selectedDate + 'T12:00:00'), 'EEEE, MMM d')}
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  {selectedTotal > 0 && (
                    <span className={`text-xs font-black px-2.5 py-1 rounded-lg ${selectedTotal >= 8 ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground'}`}>
                      {selectedTotal}h
                    </span>
                  )}
                  <button
                    onClick={() => { setShowForm(v => !v) }}
                    className="p-2 rounded-xl bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                  >
                    {showForm ? <X size={14} /> : <Plus size={14} />}
                  </button>
                </div>
              </div>

              {/* Add Entry Form */}
              <AnimatePresence>
                {showForm && (
                  <motion.form
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2 }}
                    onSubmit={handleSubmit}
                    className="overflow-hidden"
                  >
                    <div className="border border-border/60 rounded-2xl p-4 mb-5 bg-muted/10 flex flex-col gap-3">
                      <p className="text-[10px] font-black text-primary uppercase tracking-widest mb-1">New Entry</p>
                      <textarea
                        className="input min-h-[70px] text-sm bg-card/60"
                        placeholder="What are you working on?"
                        value={form.description}
                        onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                        autoFocus
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          className="select text-xs py-2"
                          value={form.category}
                          onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                        >
                          {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                        </select>
                        <select
                          className="select text-xs py-2"
                          value={form.hours}
                          onChange={e => setForm(f => ({ ...f, hours: parseFloat(e.target.value) }))}
                        >
                          {HOURS_OPTIONS.map(h => <option key={h} value={h}>{h}h</option>)}
                        </select>
                      </div>

                      {/* Timestamp field */}
                      <div className="flex flex-col gap-1">
                        <label className="text-[10px] font-black text-muted-foreground/50 uppercase tracking-widest flex items-center gap-1.5">
                          <Clock size={10} /> Start Time (optional)
                        </label>
                        <input
                          type="time"
                          className="input text-sm py-2"
                          value={form.start_time}
                          onChange={e => setForm(f => ({ ...f, start_time: e.target.value }))}
                        />
                      </div>

                      <input
                        className="input text-sm py-2"
                        placeholder="Jira ref (e.g. AUTH-203)"
                        value={form.jira_ref}
                        onChange={e => setForm(f => ({ ...f, jira_ref: e.target.value }))}
                      />
                      <button
                        type="submit"
                        disabled={createMutation.isPending}
                        className="btn-primary w-full py-3 text-sm mt-1"
                      >
                        {createMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                        Log Entry
                      </button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>

              {/* Entries for selected day */}
              {selectedEntries.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground/30 flex flex-col items-center gap-2">
                  <CalendarIcon size={28} className="opacity-20" />
                  <p className="text-[10px] font-bold uppercase tracking-widest">No entries for this day</p>
                  <p className="text-[10px] text-muted-foreground/20">Click + to add one</p>
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {selectedEntries.map(entry => {
                    const cat = getCat(entry.category)
                    return (
                      <div
                        key={entry.id}
                        className="flex items-start gap-3 p-3 rounded-2xl border border-border/40 bg-card/40 hover:border-border transition-colors"
                      >
                        <div className={`w-1 shrink-0 h-full min-h-[40px] rounded-full ${cat.color} mt-0.5`} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                            <span className="text-xs font-bold text-foreground truncate">{entry.description}</span>
                            {entry.jira_ref && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-primary/10 text-primary font-black">{entry.jira_ref}</span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-[9px] text-muted-foreground/50 font-bold uppercase tracking-wide">
                            {entry.start_time && (
                              <span className="flex items-center gap-0.5">
                                <Clock size={8} /> {entry.start_time.slice(0, 5)}
                              </span>
                            )}
                            <span>{cat.label}</span>
                          </div>
                        </div>
                        <span className="text-sm font-black text-foreground/70 shrink-0">{entry.hours}h</span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="card p-8 text-center flex flex-col items-center gap-3 border-dashed border-2 border-border/40 bg-muted/5">
              <CalendarIcon size={32} className="text-muted-foreground/20" />
              <p className="text-xs font-bold text-muted-foreground/30 uppercase tracking-widest">Select a day</p>
              <p className="text-[10px] text-muted-foreground/20">Click on any date to view entries and add new ones</p>
            </div>
          )}

          {/* Month Summary */}
          {calData && (
            <div className="card p-5 bg-muted/10">
              <p className="text-[10px] font-black text-muted-foreground/30 uppercase tracking-widest mb-4">Month Summary</p>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-2xl font-extrabold text-foreground tracking-tighter">
                    {(calData.entries as TimeEntry[])?.reduce((s: number, e: TimeEntry) => s + Number(e.hours), 0) || 0}
                    <span className="text-sm text-muted-foreground/40 font-bold">h</span>
                  </p>
                  <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground/40 mt-0.5">Total Hours</p>
                </div>
                <div>
                  <p className="text-2xl font-extrabold text-foreground tracking-tighter">
                    {Object.keys(grouped).length}
                    <span className="text-sm text-muted-foreground/40 font-bold"> days</span>
                  </p>
                  <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground/40 mt-0.5">Active Days</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
