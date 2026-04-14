import { motion } from 'framer-motion'
import { format, startOfWeek, addDays } from 'date-fns'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { weeksApi } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { CheckCircle, Clock, Send, Lock, Loader2, PieChart as PieChartIcon, AlertCircle, RefreshCw } from 'lucide-react'
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts'
import toast from 'react-hot-toast'

import { getCatColor, getCatLabel } from '../constants/categories'

const STATUS_CONFIG: Record<string, { label: string; badge: string }> = {
  draft:              { label: 'Draft',          badge: 'bg-muted text-muted-foreground border border-border' },
  submitted:          { label: 'Submitted',       badge: 'bg-amber-500/10 text-amber-600 border border-amber-400/30' },
  approved:           { label: 'Approved',        badge: 'bg-emerald-500/10 text-emerald-600 border border-emerald-400/30' },
  revision_requested: { label: 'Needs Revision',  badge: 'bg-rose-500/10 text-rose-500 border border-rose-400/30' },
}

export default function WeeklyView() {
  const { profile } = useAuth()
  const qc = useQueryClient()
  const today = new Date()
  const weekStart = format(startOfWeek(today, { weekStartsOn: 1 }), 'yyyy-MM-dd')

  const { data: weekData, isLoading } = useQuery({
    queryKey: ['week', weekStart],
    queryFn: () => weeksApi.get(weekStart),
  })

  const submitMutation = useMutation({
    mutationFn: () => weeksApi.submit(weekStart),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['week', weekStart] })
      toast.success('Week submitted! Your manager has been notified.')
    },
    onError: (e: any) => toast.error(e.response?.data?.error || 'Failed to submit'),
  })

  const dailyTarget = profile?.daily_target_hours || 8
  const weeklyTarget = dailyTarget * 5
  const totalHours = weekData?.totalHours || 0
  // Locked for editing ONLY if submitted or approved — revision_requested allows re-editing
  const isSubmitted = ['submitted', 'approved'].includes(weekData?.submission?.status)
  const isRevisionRequested = weekData?.submission?.status === 'revision_requested'
  const status = weekData?.submission?.status || 'draft'
  const statusConf = STATUS_CONFIG[status] || STATUS_CONFIG.draft

  const pieData = Object.entries(weekData?.byCategory || {}).map(([key, val]) => ({
    name: getCatLabel(key),
    value: val as number,
    color: getCatColor(key),
  }))

  const weekDays = Array.from({ length: 5 }, (_, i) => {
    const d = addDays(startOfWeek(today, { weekStartsOn: 1 }), i)
    const dateStr = format(d, 'yyyy-MM-dd')
    const dayEntries: any[] = weekData?.days?.[dateStr] || []
    const dayHours = dayEntries.reduce((s: number, e: any) => s + Number(e.hours), 0)
    return { date: dateStr, label: format(d, 'EEE d'), entries: dayEntries, hours: dayHours }
  })

  if (isLoading) return (
    <div className="flex flex-col gap-4 max-w-4xl w-full">
      {[1, 2, 3].map(i => <div key={i} className="shimmer h-28 rounded-2xl" />)}
    </div>
  )

  return (
    <div className="fade-in max-w-[1400px] w-full mx-auto px-4 lg:px-8 pb-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tighter text-foreground mb-1">Weekly Forecast</h1>
          <p className="text-sm font-medium text-muted-foreground/60 uppercase tracking-widest ml-0.5">
            {format(startOfWeek(today, { weekStartsOn: 1 }), 'MMM d')} – {format(addDays(startOfWeek(today, { weekStartsOn: 1 }), 4), 'MMM d, yyyy')}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className={`badge px-4 py-1.5 text-[10px] font-black tracking-[0.2em] uppercase transition-all shadow-sm ${statusConf.badge}`}>
            {statusConf.label}
          </span>
          {(!isSubmitted || isRevisionRequested) && (
            <button
              className={`py-2.5 px-6 text-xs shadow-lg flex items-center gap-2 rounded-xl font-bold transition-all ${
                isRevisionRequested
                  ? 'bg-amber-500 hover:bg-amber-600 text-white shadow-amber-500/20'
                  : 'btn-primary shadow-primary/10'
              }`}
              onClick={() => submitMutation.mutate()}
              disabled={submitMutation.isPending || totalHours === 0}
            >
              {submitMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              {isRevisionRequested ? 'Resubmit for Review' : 'Submit Week'}
            </button>
          )}
        </div>
      </div>

      {/* High-Density KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {[
          { label: 'Total Volume', value: `${totalHours}h`, sub: `${weeklyTarget}h Goal`, color: totalHours >= weeklyTarget ? 'text-primary' : 'text-amber-500' },
          { label: 'Daily Average', value: `${(totalHours / 5).toFixed(1)}h`, sub: `${dailyTarget}h/day Req`, color: 'text-foreground' },
          { label: 'Logged Days', value: `${weekDays.filter(d => d.hours > 0).length}/5`, sub: 'Active cycle', color: 'text-chart-3' },
          { label: 'Completion', value: `${Math.min(100, Math.round((totalHours / weeklyTarget) * 100))}%`, sub: 'Progress to goal', color: 'text-primary' },
        ].map(({ label, value, sub, color }) => (
          <div key={label} className="card p-5 relative overflow-hidden group hover:shadow-lg transition-all duration-500 hover:-translate-y-1 border-primary/5">
            <div className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground/30 mb-2.5">{label}</div>
            <div className={`text-3xl font-black tracking-tighter ${color}`}>{value}</div>
            <div className="text-[10px] font-bold text-muted-foreground/40 mt-3 flex items-center gap-1.5">
              <div className="w-1 h-1 rounded-full bg-border" /> {sub}
            </div>
            {label === 'Completion' && (
              <div className="absolute bottom-0 left-0 w-full h-0.5 bg-muted/20">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min(100, (totalHours / weeklyTarget) * 100)}%` }}
                  className="h-full bg-primary glow-primary"
                />
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-8 items-start">
        {/* Main Content Area: Day Activity Grid */}
        <div className="flex flex-col gap-6">

          {/* Revision Requested Banner */}
          {isRevisionRequested && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-start gap-4 p-5 rounded-2xl bg-rose-500/5 border border-rose-400/30"
            >
              <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center shrink-0 mt-0.5">
                <RefreshCw size={18} />
              </div>
              <div className="flex-1">
                <h3 className="font-black text-rose-500 tracking-tight mb-1">Revision Requested by Manager</h3>
                <p className="text-sm text-muted-foreground/70 leading-relaxed">
                  Your manager has reviewed your timesheet and requested changes. Please update your entries and resubmit when ready.
                </p>
              </div>
            </motion.div>
          )}

          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-black uppercase tracking-[0.2em] text-muted-foreground/30 ml-1">Daily Breakdown</h2>
            <div className="text-[10px] font-bold text-muted-foreground/40 bg-muted/30 px-2 py-0.5 rounded-full">Mon - Fri Cycle</div>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {weekDays.map(({ date, label, entries, hours }) => (
              <div key={date} className="card p-4 lg:px-5 group hover:bg-card/60 transition-all duration-300 flex flex-col md:flex-row md:items-center gap-4">
                <div className="flex items-center gap-4 min-w-[140px]">
                  <div className={`flex items-center justify-center w-9 h-9 rounded-2xl transition-all ${hours >= dailyTarget ? 'bg-primary/10 text-primary' : hours > 0 ? 'bg-amber-500/10 text-amber-500' : 'bg-muted/30 text-muted-foreground/20'}`}>
                    {hours >= dailyTarget ? <CheckCircle size={18} /> : <Clock size={18} />}
                  </div>
                  <div>
                    <div className="font-black text-sm tracking-tight text-foreground/90">{label}</div>
                    <div className="text-[9px] font-black text-muted-foreground/30 uppercase tracking-widest">{hours > 0 ? 'Logged' : 'Pending'}</div>
                  </div>
                </div>

                <div className="flex-1 flex gap-2 flex-wrap min-w-0">
                  {hours > 0 ? (
                    entries.slice(0, 3).map((e: any) => (
                      <span key={e.id} className="text-[10px] px-3 py-1.5 rounded-xl font-black uppercase tracking-tighter bg-card border border-border/40 text-foreground group-hover:border-primary/20 transition-colors truncate max-w-[180px]">
                        {e.description}
                      </span>
                    ))
                  ) : (
                    <div className="text-[10px] font-bold text-muted-foreground/20 uppercase tracking-widest py-1.5">No cycles recorded for this window</div>
                  )}
                  {entries.length > 3 && (
                    <span className="text-[9px] font-black text-primary/40 bg-primary/5 px-2 py-1.5 rounded-xl uppercase tracking-tighter self-center">
                      +{entries.length - 3} more
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3 ml-auto shrink-0 pl-4 border-l border-border/40">
                  <span className={`font-black text-2xl tracking-tighter ${hours >= dailyTarget ? 'text-primary' : hours > 0 ? 'text-foreground/80' : 'text-muted-foreground/10'}`}>
                    {hours}
                  </span>
                  <span className="text-[10px] font-black text-muted-foreground/20 uppercase tracking-[0.2em] mt-1.5">Hrs</span>
                </div>
              </div>
            ))}
          </div>

          {isSubmitted && (
            <div className="card p-6 flex flex-col md:flex-row items-center gap-6 border-l-4 border-l-primary bg-primary/[0.02]">
              <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0 shadow-sm">
                {status === 'approved' ? <CheckCircle size={24} /> : <Lock size={24} />}
              </div>
              <div className="flex-1">
                <h3 className="font-black text-lg tracking-tight text-foreground uppercase">
                  {status === 'approved' ? 'Performance Approved' : 'Forecast Submitted'}
                </h3>
                <p className="text-sm font-medium text-muted-foreground/60 mt-1">
                  {weekData?.submission?.submitted_at ? `Verified on ${format(new Date(weekData.submission.submitted_at), 'MMMM do, p')}` : 'Timesheet is locked and awaiting verification.'}
                </p>
              </div>
              {status === 'approved' && <div className="text-xs font-black text-primary uppercase tracking-[0.2em] py-1 px-3 bg-primary/10 rounded-full">Validated</div>}
            </div>
          )}
        </div>

        {/* Sidebar: Analytics */}
        <div className="flex flex-col gap-6 sticky top-8">
          <div className="card p-5 border-primary/10 bg-primary/[0.01]">
            <div className="flex items-center justify-between mb-6">
              <p className="text-[10px] font-black text-muted-foreground/40 uppercase tracking-[0.2em]">Contextual Analysis</p>
              <PieChartIcon size={14} className="text-primary/30" />
            </div>

            {pieData.length > 0 ? (
              <>
                <div className="h-44 w-full -mt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={pieData} dataKey="value" cx="50%" cy="50%" innerRadius={50} outerRadius={75} paddingAngle={2} stroke="none">
                        {pieData.map((entry, i) => <Cell key={i} fill={entry.color} className="outline-none" />)}
                      </Pie>
                      <Tooltip
                        formatter={(v: any) => `${v}h`}
                        contentStyle={{
                          background: 'rgba(15, 15, 15, 0.95)',
                          border: '1px solid rgba(255, 255, 255, 0.1)',
                          borderRadius: '12px',
                          backdropFilter: 'blur(8px)',
                          padding: '8px 12px'
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex flex-col gap-2 mt-4">
                  {pieData.map(({ name, value, color }) => (
                    <div key={name} className="flex justify-between items-center group">
                      <div className="flex items-center gap-3">
                        <div className="w-1.5 h-1.5 rounded-full" style={{ background: color }} />
                        <span className="text-[11px] font-bold text-muted-foreground group-hover:text-foreground transition-colors">{name}</span>
                      </div>
                      <span className="text-xs font-black tracking-tighter text-foreground/80">{value}h</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="text-center py-10 text-muted-foreground/20 flex flex-col items-center gap-2">
                <PieChartIcon size={32} opacity={0.3} />
                <p className="text-[10px] font-black uppercase tracking-widest">No data mapped</p>
              </div>
            )}
          </div>

          {/* Workflow Notifications */}
          {status === 'revision_requested' && (
            <div className="card p-5 border-amber-500/20 bg-amber-500/[0.02] relative overflow-hidden">
              <div className="absolute top-0 right-0 p-2 opacity-10">
                <AlertCircle size={40} />
              </div>
              <p className="text-[9px] font-black text-amber-600 uppercase tracking-[0.2em] mb-2.5">Attention Required</p>
              <div className="text-xs font-bold text-amber-800/80 dark:text-amber-400 mb-3 leading-relaxed">
                Request for changes detected in current forecast.
              </div>
              <button className="w-full py-2 bg-amber-500 text-white font-black text-[10px] uppercase tracking-widest rounded-xl hover:bg-amber-600 transition-colors shadow-lg shadow-amber-500/20">
                Review Feedback
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
