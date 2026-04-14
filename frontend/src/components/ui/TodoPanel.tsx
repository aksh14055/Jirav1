import { useState, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { todosApi, entriesApi, type Todo } from '../../lib/api'
import {
  X, Plus, Check, Trash2, Clock, Loader2, ChevronDown, ChevronRight,
  ArrowRight, CalendarDays, ListTodo,
} from 'lucide-react'
import { format, isToday, isPast, isTomorrow } from 'date-fns'
import toast from 'react-hot-toast'

const PRIORITY_CONFIG = {
  high:   { label: 'High',   dot: 'bg-rose-500',   text: 'text-rose-500',   ring: 'ring-rose-500/20'   },
  medium: { label: 'Medium', dot: 'bg-amber-400',  text: 'text-amber-400', ring: 'ring-amber-400/20' },
  low:    { label: 'Low',    dot: 'bg-emerald-500', text: 'text-emerald-500', ring: 'ring-emerald-500/20' },
}

const CATEGORIES = [
  { value: 'development', label: 'Dev' },
  { value: 'meeting',     label: 'Meeting' },
  { value: 'code_review', label: 'Review' },
  { value: 'support',     label: 'Support' },
  { value: 'admin',       label: 'Admin' },
  { value: 'planning',    label: 'Planning' },
]

const HOURS_OPTIONS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8]

function dueDateLabel(dateStr: string): string {
  const d = new Date(dateStr + 'T12:00:00')
  if (isToday(d))    return 'Today'
  if (isTomorrow(d)) return 'Tomorrow'
  return format(d, 'MMM d')
}

type LogState = { hours: number; loading: boolean }

interface TodoPanelProps {
  isOpen: boolean
  onClose: () => void
}

export default function TodoPanel({ isOpen, onClose }: TodoPanelProps) {
  const qc = useQueryClient()
  const today = format(new Date(), 'yyyy-MM-dd')

  const [addForm, setAddForm] = useState({ title: '', priority: 'medium' as Todo['priority'], due_date: '', category: 'development', jira_ref: '', tagInput: '' })
  const [showAdd, setShowAdd] = useState(false)
  const [showDone, setShowDone] = useState(false)
  const [loggingId, setLoggingId] = useState<string | null>(null)
  const [logState, setLogState] = useState<LogState>({ hours: 1, loading: false })

  const { data: todos = [], isLoading } = useQuery<Todo[]>({
    queryKey: ['todos'],
    queryFn: () => todosApi.list(),
    enabled: isOpen,
    refetchInterval: isOpen ? 30000 : false,
  })

  const createMutation = useMutation({
    mutationFn: todosApi.create,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['todos'] })
      toast.success('Task added!')
      setAddForm({ title: '', priority: 'medium', due_date: '', category: 'development', jira_ref: '', tagInput: '' })
      setShowAdd(false)
    },
    onError: (e: any) => toast.error(e.response?.data?.error || 'Failed to add task'),
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Todo> }) => todosApi.update(id, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['todos'] }),
    onError: (e: any) => toast.error(e.response?.data?.error || 'Update failed'),
  })

  const deleteMutation = useMutation({
    mutationFn: todosApi.delete,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['todos'] })
      toast.success('Task removed')
    },
  })

  const pending = todos.filter(t => t.status === 'pending')
  const done    = todos.filter(t => t.status === 'done')

  const { todayTodos, upcoming, someday } = useMemo(() => {
    const todayTodos = pending.filter(t => t.due_date === today || (t.due_date && isPast(new Date(t.due_date + 'T12:00:00')) && t.due_date !== today))
    const upcoming   = pending.filter(t => t.due_date && t.due_date > today)
    const someday    = pending.filter(t => !t.due_date)
    return { todayTodos, upcoming, someday }
  }, [pending, today])

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!addForm.title.trim()) return toast.error('Title required')
    const tags = addForm.tagInput.split(',').map(t => t.trim().toLowerCase()).filter(Boolean)
    createMutation.mutate({ ...addForm, tags })
  }

  const toggleDone = (todo: Todo) => {
    updateMutation.mutate({ id: todo.id, data: { status: todo.status === 'done' ? 'pending' : 'done' } })
  }

  const handleLogIt = async (todo: Todo) => {
    setLogState({ hours: 1, loading: true })
    try {
      await entriesApi.create({
        description: todo.title,
        category:    todo.category,
        hours:       logState.hours,
        entry_date:  today,
        jira_ref:    todo.jira_ref || undefined,
        notes:       `Logged from Todo`,
        source:      todo.jira_ref ? 'jira_suggest' : 'manual',
      })
      await todosApi.update(todo.id, { status: 'done' })
      qc.invalidateQueries({ queryKey: ['todos'] })
      qc.invalidateQueries({ queryKey: ['entries', today] })
      qc.invalidateQueries({ queryKey: ['calendar'] })
      toast.success(`"${todo.title}" logged!`)
      setLoggingId(null)
    } catch (e: any) {
      toast.error(e.response?.data?.error || 'Log failed')
    } finally {
      setLogState(s => ({ ...s, loading: false }))
    }
  }

  const pendingCount = pending.length

  return (
    <>
      {/* Overlay */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-background/60 backdrop-blur-sm z-[80]"
          />
        )}
      </AnimatePresence>

      {/* Panel */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ x: '100%', opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: '100%', opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 220 }}
            className="fixed top-0 right-0 h-full w-full max-w-[400px] bg-card border-l border-border shadow-3xl z-[90] flex flex-col"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-border/50 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
                  <ListTodo size={18} className="text-primary" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold tracking-tighter text-foreground">Tasks</h2>
                  <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground/40">
                    {pendingCount} pending
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowAdd(v => !v)}
                  className="p-2 rounded-xl bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                >
                  {showAdd ? <X size={16} /> : <Plus size={16} />}
                </button>
                <button
                  onClick={onClose}
                  className="p-2 rounded-xl text-muted-foreground hover:bg-muted/50 hover:text-foreground transition-colors"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Add Form */}
            <AnimatePresence>
              {showAdd && (
                <motion.form
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  onSubmit={handleAddSubmit}
                  className="overflow-hidden shrink-0 border-b border-border/50"
                >
                  <div className="px-5 py-4 flex flex-col gap-3">
                    <input
                      className="input text-sm"
                      placeholder="What needs to be done?"
                      value={addForm.title}
                      onChange={e => setAddForm(f => ({ ...f, title: e.target.value }))}
                      autoFocus
                    />
                    <div className="grid grid-cols-2 gap-2">
                      {/* Priority */}
                      <div className="flex gap-1.5">
                        {(['low', 'medium', 'high'] as Todo['priority'][]).map(p => {
                          const cfg = PRIORITY_CONFIG[p]
                          return (
                            <button
                              key={p}
                              type="button"
                              onClick={() => setAddForm(f => ({ ...f, priority: p }))}
                              className={`flex-1 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-wider border transition-all ${
                                addForm.priority === p
                                  ? `${cfg.text} bg-current/10 border-current/30 ring-1 ring-current/20`
                                  : 'text-muted-foreground/40 border-border/40 hover:border-border'
                              }`}
                            >
                              {cfg.label}
                            </button>
                          )
                        })}
                      </div>
                      {/* Category */}
                      <select
                        className="select text-xs py-1.5"
                        value={addForm.category}
                        onChange={e => setAddForm(f => ({ ...f, category: e.target.value }))}
                      >
                        {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                      </select>
                    </div>
                    <input
                      className="input text-xs py-1.5"
                      placeholder="Tags: urgent, blocked (comma-separated)"
                      value={addForm.tagInput}
                      onChange={e => setAddForm(f => ({ ...f, tagInput: e.target.value }))}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="date"
                        className="input text-xs py-1.5"
                        value={addForm.due_date}
                        onChange={e => setAddForm(f => ({ ...f, due_date: e.target.value }))}
                      />
                      <input
                        className="input text-xs py-1.5"
                        placeholder="Jira ref (optional)"
                        value={addForm.jira_ref}
                        onChange={e => setAddForm(f => ({ ...f, jira_ref: e.target.value }))}
                      />
                    </div>
                    <button type="submit" disabled={createMutation.isPending} className="btn-primary text-sm py-2.5">
                      {createMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                      Add Task
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-6">
              {isLoading ? (
                <div className="flex flex-col gap-2.5 pt-2">
                  {[1, 2, 3].map(i => <div key={i} className="shimmer h-14 rounded-xl" />)}
                </div>
              ) : (
                <>
                  {/* Today / Overdue */}
                  {todayTodos.length > 0 && (
                    <Section label="Today" count={todayTodos.length} accent>
                      {todayTodos.map(t => (
                        <TodoItem
                          key={t.id}
                          todo={t}
                          loggingId={loggingId}
                          logState={logState}
                          onToggle={toggleDone}
                          onDelete={id => deleteMutation.mutate(id)}
                          onStartLog={id => { setLoggingId(id); setLogState({ hours: 1, loading: false }) }}
                          onCancelLog={() => setLoggingId(null)}
                          onLog={handleLogIt}
                          onLogHoursChange={h => setLogState(s => ({ ...s, hours: h }))}
                        />
                      ))}
                    </Section>
                  )}

                  {/* Upcoming */}
                  {upcoming.length > 0 && (
                    <Section label="Upcoming" count={upcoming.length}>
                      {upcoming.map(t => (
                        <TodoItem
                          key={t.id}
                          todo={t}
                          loggingId={loggingId}
                          logState={logState}
                          onToggle={toggleDone}
                          onDelete={id => deleteMutation.mutate(id)}
                          onStartLog={id => { setLoggingId(id); setLogState({ hours: 1, loading: false }) }}
                          onCancelLog={() => setLoggingId(null)}
                          onLog={handleLogIt}
                          onLogHoursChange={h => setLogState(s => ({ ...s, hours: h }))}
                        />
                      ))}
                    </Section>
                  )}

                  {/* Someday */}
                  {someday.length > 0 && (
                    <Section label="Someday" count={someday.length} muted>
                      {someday.map(t => (
                        <TodoItem
                          key={t.id}
                          todo={t}
                          loggingId={loggingId}
                          logState={logState}
                          onToggle={toggleDone}
                          onDelete={id => deleteMutation.mutate(id)}
                          onStartLog={id => { setLoggingId(id); setLogState({ hours: 1, loading: false }) }}
                          onCancelLog={() => setLoggingId(null)}
                          onLog={handleLogIt}
                          onLogHoursChange={h => setLogState(s => ({ ...s, hours: h }))}
                        />
                      ))}
                    </Section>
                  )}

                  {/* Empty state */}
                  {pending.length === 0 && (
                    <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
                      <div className="w-14 h-14 rounded-2xl bg-primary/5 flex items-center justify-center">
                        <Check size={24} className="text-primary/40" />
                      </div>
                      <p className="text-sm font-bold text-muted-foreground/40">All clear!</p>
                      <p className="text-[10px] text-muted-foreground/25 uppercase tracking-wider">No pending tasks</p>
                    </div>
                  )}

                  {/* Done section */}
                  {done.length > 0 && (
                    <div>
                      <button
                        onClick={() => setShowDone(v => !v)}
                        className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground/30 hover:text-muted-foreground/60 transition-colors mb-3"
                      >
                        {showDone ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                        Done ({done.length})
                      </button>
                      <AnimatePresence>
                        {showDone && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="overflow-hidden flex flex-col gap-2"
                          >
                            {done.slice(0, 10).map(t => (
                              <div
                                key={t.id}
                                className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-border/20 opacity-40"
                              >
                                <button
                                  onClick={() => toggleDone(t)}
                                  className="w-4 h-4 rounded-full border-2 border-emerald-500 bg-emerald-500/20 flex items-center justify-center shrink-0"
                                >
                                  <Check size={8} className="text-emerald-500" />
                                </button>
                                <span className="text-xs font-medium text-foreground/60 line-through truncate flex-1">{t.title}</span>
                                <button onClick={() => deleteMutation.mutate(t.id)} className="text-muted-foreground/30 hover:text-destructive/70 transition-colors">
                                  <Trash2 size={10} />
                                </button>
                              </div>
                            ))}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

// ─── Section wrapper ───────────────────────────────────────────────────────────
function Section({ label, count, children, accent, muted }: {
  label: string; count: number; children: React.ReactNode; accent?: boolean; muted?: boolean
}) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-3">
        <p className={`text-[10px] font-black uppercase tracking-widest ${accent ? 'text-primary' : muted ? 'text-muted-foreground/30' : 'text-muted-foreground/50'}`}>
          {label}
        </p>
        <span className={`text-[9px] font-black px-1.5 py-0.5 rounded-full ${accent ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground/40'}`}>
          {count}
        </span>
      </div>
      <div className="flex flex-col gap-2">
        {children}
      </div>
    </div>
  )
}

// ─── Individual Todo Item ──────────────────────────────────────────────────────
function TodoItem({ todo, loggingId, logState, onToggle, onDelete, onStartLog, onCancelLog, onLog, onLogHoursChange }: {
  todo: Todo
  loggingId: string | null
  logState: LogState
  onToggle: (t: Todo) => void
  onDelete: (id: string) => void
  onStartLog: (id: string) => void
  onCancelLog: () => void
  onLog: (t: Todo) => void
  onLogHoursChange: (h: number) => void
}) {
  const cfg = PRIORITY_CONFIG[todo.priority]
  const isLogging = loggingId === todo.id

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={`rounded-2xl border transition-all duration-200 group overflow-hidden ${isLogging ? 'border-primary/30 bg-primary/[0.03]' : 'border-border/40 hover:border-border'}`}
    >
      {/* Main row */}
      <div className="flex items-start gap-3 px-3 py-3">
        {/* Checkbox */}
        <button
          onClick={() => onToggle(todo)}
          className={`w-4.5 h-4.5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 transition-all ${cfg.dot} border-current/30 hover:border-current/70`}
        >
          <div className={`w-1.5 h-1.5 rounded-full ${cfg.dot} opacity-0 group-hover:opacity-50`} />
        </button>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start gap-2 flex-wrap">
            <span className="text-sm font-semibold text-foreground leading-snug">{todo.title}</span>
            {todo.jira_ref && (
              <span className="text-[9px] px-1.5 py-0.5 rounded bg-primary/10 text-primary font-black shrink-0">
                {todo.jira_ref}
              </span>
            )}
          </div>
          {todo.tags && todo.tags.length > 0 && (
            <div className="flex items-center gap-1 mt-1.5 flex-wrap">
              {todo.tags.map(tag => (
                <span key={tag} className="text-[8px] font-black uppercase tracking-tighter px-1.5 py-0.5 rounded-md bg-muted text-muted-foreground/60 border border-border/50">
                  {tag}
                </span>
              ))}
            </div>
          )}
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            <span className={`text-[9px] font-black uppercase tracking-wider ${cfg.text}`}>{cfg.label}</span>
            {todo.due_date && (
              <span className="flex items-center gap-0.5 text-[9px] font-bold text-muted-foreground/50">
                <CalendarDays size={8} />
                {dueDateLabel(todo.due_date)}
              </span>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            onClick={() => isLogging ? onCancelLog() : onStartLog(todo.id)}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider transition-all ${
              isLogging
                ? 'bg-muted text-muted-foreground'
                : 'bg-primary/10 text-primary hover:bg-primary/20'
            }`}
          >
            {isLogging ? <X size={9} /> : <ArrowRight size={9} />}
            {isLogging ? 'Cancel' : 'Log It'}
          </button>
          <button
            onClick={() => onDelete(todo.id)}
            className="p-1.5 rounded-lg text-muted-foreground/30 hover:text-destructive/70 hover:bg-destructive/10 transition-colors"
          >
            <Trash2 size={11} />
          </button>
        </div>
      </div>

      {/* Log It mini-form */}
      <AnimatePresence>
        {isLogging && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden px-3 pb-3"
          >
            <div className="flex items-center gap-2 pt-2 border-t border-border/30">
              <Clock size={12} className="text-muted-foreground/40 shrink-0" />
              <span className="text-[10px] font-bold text-muted-foreground/50 shrink-0">Hours today:</span>
              <select
                className="select text-xs py-1 flex-1"
                value={logState.hours}
                onChange={e => onLogHoursChange(parseFloat(e.target.value))}
              >
                {HOURS_OPTIONS.map(h => <option key={h} value={h}>{h}h</option>)}
              </select>
              <button
                disabled={logState.loading}
                onClick={() => onLog(todo)}
                className="flex items-center gap-1 px-3 py-1.5 bg-primary text-white rounded-lg text-[10px] font-black uppercase tracking-wider hover:bg-primary/80 transition-colors shrink-0"
              >
                {logState.loading ? <Loader2 size={10} className="animate-spin" /> : <Check size={10} />}
                Log
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
