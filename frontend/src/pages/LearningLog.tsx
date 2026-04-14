import { useState } from 'react'
import { format } from 'date-fns'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { learningApi } from '../lib/api'
import { Plus, BookOpen, Tag, Search, Trash2, Loader2, Check, X } from 'lucide-react'
import toast from 'react-hot-toast'

const PRESET_TAGS = [
  'JWT', 'Postgres', 'Architecture', 'Performance', 'React', 'TypeScript',
  'Security', 'Testing', 'Docker', 'AWS', 'API Design', 'Debugging', 'Git'
]

export default function LearningLog() {
  const qc = useQueryClient()
  const today = format(new Date(), 'yyyy-MM-dd')
  const [search, setSearch] = useState('')
  const [filterTag, setFilterTag] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ content: '', entry_date: today, tags: [] as string[] })
  const [customTag, setCustomTag] = useState('')

  const { data: entries = [], isLoading } = useQuery({
    queryKey: ['learning', filterTag],
    queryFn: () => learningApi.list({ tag: filterTag || undefined, limit: 50 }),
  })

  const createMutation = useMutation({
    mutationFn: learningApi.create,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['learning'] })
      toast.success('Learning saved!')
      setForm({ content: '', entry_date: today, tags: [] })
      setShowForm(false)
    },
    onError: (e: any) => toast.error(e.response?.data?.error || 'Failed to save'),
  })

  const deleteMutation = useMutation({
    mutationFn: learningApi.delete,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['learning'] })
      toast.success('Entry deleted')
    },
  })

  const toggleTag = (tag: string) => {
    setForm(f => ({
      ...f,
      tags: f.tags.includes(tag) ? f.tags.filter(t => t !== tag) : [...f.tags, tag]
    }))
  }

  const addCustomTag = () => {
    if (!customTag.trim()) return
    const newTags = customTag.split(',').map(t => t.trim()).filter(t => t)
    setForm(f => {
      const finalTags = new Set(f.tags)
      newTags.forEach(t => finalTags.add(t))
      return { ...f, tags: Array.from(finalTags) }
    })
    setCustomTag('')
  }

  const uniqueCustomTags = Array.from(new Set(entries.flatMap((e: any) => e.tags || []))).filter(t => !PRESET_TAGS.includes(t as string)) as string[];
  const allFilterTags = [...PRESET_TAGS, ...uniqueCustomTags.sort()]

  const filtered = entries.filter((e: any) =>
    search ? e.content.toLowerCase().includes(search.toLowerCase()) : true
  )

  return (
    <div className="fade-in max-w-5xl w-full mx-auto">
      <div className="flex items-center justify-between mb-10">
        <h1 className="text-3xl font-extrabold tracking-tighter text-foreground">Learning Log</h1>
        <button
          className="btn-primary shadow-primary/20 hover:scale-[1.02] active:scale-95 transition-all"
          onClick={() => setShowForm(true)}
        >
          <Plus size={18} /> Add Entry
        </button>
      </div>

      {/* Add form */}
      {showForm && (
        <div className="card slide-up p-6 mb-8 border border-primary/20 shadow-lg shadow-primary/5">
          <h3 className="text-lg font-bold text-foreground mb-5">What did you learn today?</h3>
          <div className="flex flex-col gap-5">
            <textarea
              className="input resize-y min-h-[100px] leading-relaxed"
              rows={4}
              placeholder="Describe what you learned, discovered, or implemented..."
              value={form.content}
              onChange={e => setForm(f => ({ ...f, content: e.target.value }))}
            />

            <div className="w-full md:w-56">
              <input
                type="date"
                className="input"
                value={form.entry_date}
                onChange={e => setForm(f => ({ ...f, entry_date: e.target.value }))}
              />
            </div>

            <div>
              <p className="text-sm font-semibold text-muted-foreground mb-3">Tags & Topics</p>

              <div className="flex flex-wrap gap-2 mb-4">
                {PRESET_TAGS.map(tag => {
                  const isActive = form.tags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-primary ${isActive ? 'bg-primary/10 text-primary border border-primary/30' : 'bg-muted text-muted-foreground border border-transparent hover:bg-muted/80 hover:text-foreground'}`}
                    >
                      {tag}
                    </button>
                  )
                })}
              </div>

              <div className="flex gap-3 mb-4">
                <input
                  className="input max-w-[200px] text-sm py-2"
                  placeholder="Custom tag..."
                  value={customTag}
                  onChange={e => setCustomTag(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addCustomTag())}
                />
                <button type="button" className="btn-ghost py-2 text-sm" onClick={addCustomTag}>Add</button>
              </div>

              {form.tags.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-border">
                  {form.tags.map(t => (
                    <span key={t} className="inline-flex items-center gap-1.5 bg-primary/10 text-primary border border-primary/20 px-2.5 py-1 rounded-md text-xs font-semibold">
                      {t}
                      <X size={12} className="cursor-pointer hover:text-primary transition-colors" onClick={() => toggleTag(t)} />
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex gap-3 pt-2">
              <button
                className="btn-primary"
                onClick={() => createMutation.mutate(form)}
                disabled={createMutation.isPending || !form.content.trim()}
              >
                {createMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                Save Entry
              </button>
              <button className="btn-ghost" onClick={() => setShowForm(false)}>
                <X size={16} /> Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap gap-4 mb-8 bg-muted/30 p-3 rounded-2xl border border-border">
        <div className="relative flex-1 min-w-[240px]">
          <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground/50" />
          <input
            className="input w-full !pl-11 bg-card border-none focus-visible:ring-1 focus-visible:ring-primary/30"
            placeholder="Search your knowledge base..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <select
          className="select bg-card border-none min-w-[160px] focus-visible:ring-1 focus-visible:ring-primary/30"
          value={filterTag}
          onChange={e => setFilterTag(e.target.value)}
        >
          <option value="">All Topics</option>
          {allFilterTags.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>

      {/* Entry list */}
      <div className="flex flex-col gap-4">
        {isLoading ? (
          <>
            {[1, 2, 3].map(i => <div key={i} className="shimmer h-32 rounded-2xl" />)}
          </>
        ) : filtered.length === 0 ? (
          <div className="card p-12 text-center text-muted-foreground flex flex-col items-center justify-center">
            <BookOpen size={48} className="opacity-20 mb-4" />
            <p className="font-bold text-lg text-foreground mb-1">No learning entries found</p>
            <p className="text-sm">Start capturing your insights to build your knowledge base!</p>
          </div>
        ) : (
          filtered.map((entry: any) => (
            <div key={entry.id} className="card fade-in p-5 lg:p-6 hover:border-primary/30 transition-colors group">
              <div className="flex justify-between items-start mb-4">
                <div className="flex items-center gap-3 bg-muted/40 px-3 py-1.5 rounded-2xl border border-border/10">
                  <div className="p-1 bg-primary/10 rounded-lg text-primary">
                    <BookOpen size={14} />
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60">
                    {format(new Date(entry.entry_date + 'T12:00:00'), 'EEEE, MMM d, yyyy')}
                  </span>
                </div>
                <button
                  onClick={() => deleteMutation.mutate(entry.id)}
                  className="opacity-0 group-hover:opacity-100 p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:text-slate-500 dark:hover:text-rose-400 dark:hover:bg-rose-500/10 rounded-lg transition-all"
                  title="Delete entry"
                >
                  <Trash2 size={16} />
                </button>
              </div>

              <p className="text-foreground text-base leading-relaxed mb-5 whitespace-pre-wrap">
                {entry.content}
              </p>

              {entry.tags?.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {entry.tags.map((tag: string) => (
                    <button
                      key={tag}
                      onClick={() => {
                        setFilterTag(tag);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="inline-flex items-center gap-1.5 focus:outline-none focus:ring-2 focus:ring-primary bg-muted text-muted-foreground hover:bg-primary/10 hover:text-primary hover:border-primary/20 border border-transparent px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-all"
                    >
                      <Tag size={10} className="text-muted-foreground/50" />
                      {tag}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  )
}
