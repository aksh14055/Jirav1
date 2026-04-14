import { useState } from 'react'
import { format, subDays } from 'date-fns'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { adminApi, weeksApi } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { Navigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  LineChart, Line, PieChart, Pie, Cell, Legend,
} from 'recharts'
import {
  Users, Clock, TrendingUp, BarChart2, CalendarDays, Loader2, AlertCircle,
  Award, CheckCircle, X, Send, RefreshCw, ChevronRight, FileText, AlertTriangle,
} from 'lucide-react'
import toast from 'react-hot-toast'

import { getCatColor, getCatLabel } from '../constants/categories'

const PRESET_RANGES = [
  { label: '7d',  days: 7  },
  { label: '14d', days: 14 },
  { label: '30d', days: 30 },
  { label: '90d', days: 90 },
]

type EmployeeStat = {
  id: string; name: string; email: string; jobType?: string
  totalHours: number; activeDays: number; avgHoursPerDay: number
  categoryBreakdown: Record<string, number>; dailyTarget: number
  currentWeekStatus: 'draft' | 'submitted' | 'approved' | 'revision_requested'
  currentWeekSubmissionId: string | null
  currentWeekSubmittedAt: string | null
  currentWeekHours: number
  currentWeekStart: string
}

const STATUS_CONFIG: Record<string, { label: string; badge: string; dot: string }> = {
  draft:              { label: 'Draft',           badge: 'bg-muted/60 text-muted-foreground border border-border',          dot: 'bg-muted-foreground/40' },
  submitted:          { label: 'Submitted',        badge: 'bg-amber-500/10 text-amber-600 border border-amber-400/30',       dot: 'bg-amber-400' },
  approved:           { label: 'Approved',         badge: 'bg-emerald-500/10 text-emerald-600 border border-emerald-400/30', dot: 'bg-emerald-400' },
  revision_requested: { label: 'Needs Revision',  badge: 'bg-rose-500/10 text-rose-500 border border-rose-400/30',          dot: 'bg-rose-400' },
}

export default function ManagerReports() {
  const { profile } = useAuth()
  const { theme } = useTheme()
  const qc = useQueryClient()
  const isDark = theme === 'dark'
  const [selectedDays, setSelectedDays] = useState(30)
  const [selectedEmployee, setSelectedEmployee] = useState<EmployeeStat | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [isRevisionConfirm, setIsRevisionConfirm] = useState(false)

  const today = format(new Date(), 'yyyy-MM-dd')
  const fromDate = format(subDays(new Date(), selectedDays - 1), 'yyyy-MM-dd')

  const { data, isLoading, error } = useQuery({
    queryKey: ['team-reports', fromDate, today],
    queryFn: () => adminApi.teamReports({ from: fromDate, to: today }),
    refetchInterval: 1000 * 60 * 5,
  })

  const approveMutation = useMutation({
    mutationFn: ({ weekStart, userId, action }: { weekStart: string; userId: string; action: 'approved' | 'revision_requested' }) =>
      weeksApi.approve(weekStart, userId, action),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ['team-reports'] })
      const isApprove = vars.action === 'approved'
      toast.success(isApprove ? '✅ Timesheet approved!' : '🔄 Revision requested — engineer notified.')
      setDrawerOpen(false)
    },
    onError: (e: any) => toast.error(e.response?.data?.error || 'Action failed'),
  })

  if (profile && profile.role !== 'admin' && profile.role !== 'manager') {
    return <Navigate to="/daily" replace />
  }

  const gridColor = isDark ? '#ffffff10' : '#00000008'
  const axisColor = isDark ? '#ffffff30' : '#00000030'
  const tooltipStyle = {
    backgroundColor: isDark ? '#1e1e2e' : '#fff',
    border: `1px solid ${isDark ? '#ffffff15' : '#e2e8f0'}`,
    borderRadius: '12px',
    color: isDark ? '#e2e8f0' : '#1e293b',
    fontSize: '11px',
    fontWeight: 700,
  }

  if (isLoading) return (
    <div className="flex flex-col items-center justify-center h-[80vh]">
      <Loader2 size={40} className="text-primary animate-spin mb-4" />
      <p className="text-muted-foreground font-medium">Aggregating team reports...</p>
    </div>
  )

  if (error) return (
    <div className="flex flex-col items-center justify-center h-[80vh] text-center p-6">
      <AlertCircle size={48} className="text-destructive mb-4" />
      <h3 className="text-xl font-bold mb-2">Failed to load reports</h3>
      <p className="text-muted-foreground">Check permissions and server status.</p>
    </div>
  )

  const employees: EmployeeStat[] = data?.employeeStats || []
  const weeklyTrend: { week: string; hours: number }[] = data?.weeklyTrend || []
  const teamCategories: Record<string, number> = data?.teamCategories || {}
  const totals = data?.totals || { teamHours: 0, headcount: 0, activeDays: 0 }

  const pendingCount = employees.filter(e => e.currentWeekStatus === 'submitted').length

  const employeeBarData = [...employees]
    .sort((a, b) => b.totalHours - a.totalHours)
    .map(e => ({ name: e.name.split(' ')[0], hours: e.totalHours, full: e.name }))

  const pieData = Object.entries(teamCategories).map(([cat, hours]) => ({
    name: getCatLabel(cat), value: hours, color: getCatColor(cat),
  }))

  const trendData = weeklyTrend.map(w => ({
    week: format(new Date(w.week + 'T12:00:00'), 'MMM d'),
    hours: w.hours,
  }))

  const selected = selectedEmployee
  const selectedPie = selected
    ? Object.entries(selected.categoryBreakdown).map(([cat, hours]) => ({
        name: getCatLabel(cat), value: hours, color: getCatColor(cat),
      }))
    : []

  const openDrawer = (emp: EmployeeStat) => {
    setSelectedEmployee(emp)
    setDrawerOpen(true)
    setIsRevisionConfirm(false)
  }

  return (
    <div className="fade-in max-w-[1400px] mx-auto pb-12 relative">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tighter text-foreground mb-1 flex items-center gap-3">
            <div className="p-2.5 bg-primary/10 rounded-xl">
              <BarChart2 className="text-primary" size={22} />
            </div>
            Team Overview
          </h1>
          <p className="text-sm text-muted-foreground font-medium ml-1">
            Team performance across all employees
            {pendingCount > 0 && (
              <span className="ml-2 inline-flex items-center gap-1 bg-amber-500/10 text-amber-600 border border-amber-400/30 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest">
                <span className="w-1.5 h-1.5 bg-amber-400 rounded-full animate-pulse" />
                {pendingCount} awaiting review
              </span>
            )}
          </p>
        </div>
        {/* Date range selector */}
        <div className="flex gap-2 p-1.5 bg-muted/30 rounded-2xl border border-border/40">
          {PRESET_RANGES.map(r => (
            <button
              key={r.days}
              onClick={() => setSelectedDays(r.days)}
              className={`px-4 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                selectedDays === r.days
                  ? 'bg-primary text-white shadow-lg shadow-primary/20'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {[
          { label: 'Team Hours', value: `${totals.teamHours}h`, icon: Clock, color: 'text-primary', bg: 'bg-primary/10' },
          { label: 'Headcount', value: totals.headcount, icon: Users, color: 'text-chart-2', bg: 'bg-chart-2/10' },
          { label: 'Active Days', value: totals.activeDays, icon: CalendarDays, color: 'text-amber-500', bg: 'bg-amber-500/10' },
          { label: 'Avg/Person', value: `${totals.headcount > 0 ? (totals.teamHours / totals.headcount).toFixed(1) : 0}h`, icon: Award, color: 'text-violet-400', bg: 'bg-violet-400/10' },
        ].map((kpi, i) => (
          <motion.div
            key={kpi.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.06 }}
            className="card p-5 flex flex-col gap-3"
          >
            <div className={`w-10 h-10 rounded-xl ${kpi.bg} flex items-center justify-center`}>
              <kpi.icon size={18} className={kpi.color} />
            </div>
            <div>
              <div className={`text-3xl font-black tracking-tighter ${kpi.color}`}>{kpi.value}</div>
              <div className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/40 mt-0.5">{kpi.label}</div>
            </div>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_380px] gap-6 mb-6">
        {/* Weekly Trend */}
        <div className="card p-6">
          <div className="flex items-center gap-2 mb-6">
            <TrendingUp size={16} className="text-primary" />
            <h3 className="text-sm font-black uppercase tracking-widest text-muted-foreground/60">Weekly Capacity</h3>
          </div>
          {trendData.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="week" tick={{ fill: axisColor, fontSize: 10, fontWeight: 700 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: axisColor, fontSize: 10, fontWeight: 700 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [`${v}h`, 'Team Hours']} />
                <Line type="monotone" dataKey="hours" stroke="var(--primary)" strokeWidth={2.5} dot={{ r: 4, fill: 'var(--primary)', strokeWidth: 0 }} activeDot={{ r: 6 }} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[220px] flex items-center justify-center text-muted-foreground/30 text-sm font-bold">
              No data in this range
            </div>
          )}
        </div>

        {/* Category Breakdown Pie */}
        <div className="card p-6">
          <div className="flex items-center gap-2 mb-6">
            <BarChart2 size={16} className="text-primary" />
            <h3 className="text-sm font-black uppercase tracking-widest text-muted-foreground/60">
              {selected ? `${selected.name.split(' ')[0]}'s Allocation` : 'Team Allocation'}
            </h3>
          </div>
          {(selected ? selectedPie : pieData).length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={selected ? selectedPie : pieData}
                  cx="50%" cy="50%"
                  innerRadius={55} outerRadius={90}
                  paddingAngle={3}
                  dataKey="value"
                >
                  {(selected ? selectedPie : pieData).map((entry, i) => (
                    <Cell key={i} fill={entry.color} stroke="transparent" />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [`${v}h`, '']} />
                <Legend
                  formatter={(value) => <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em' }}>{value}</span>}
                />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[220px] flex items-center justify-center text-muted-foreground/30 text-sm font-bold">No data</div>
          )}
        </div>
      </div>

      {/* Employee Bar Chart */}
      <div className="card p-6 mb-6">
        <div className="flex items-center gap-2 mb-6">
          <Users size={16} className="text-primary" />
          <h3 className="text-sm font-black uppercase tracking-widest text-muted-foreground/60">Hours by Employee</h3>
        </div>
        {employeeBarData.length > 0 ? (
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={employeeBarData} barSize={32}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis dataKey="name" tick={{ fill: axisColor, fontSize: 10, fontWeight: 700 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: axisColor, fontSize: 10, fontWeight: 700 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [`${v}h`, 'Total Hours']} labelFormatter={(l) => employeeBarData.find(e => e.name === l)?.full || l} />
              <Bar dataKey="hours" fill="var(--primary)" radius={[6, 6, 0, 0]} fillOpacity={0.85} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-[200px] flex items-center justify-center text-muted-foreground/30 text-sm font-bold">No entries in this range</div>
        )}
      </div>

      {/* Employee Detail Table */}
      <div className="card overflow-hidden">
        <div className="p-6 border-b border-border/40 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users size={16} className="text-primary" />
            <h3 className="text-sm font-black uppercase tracking-widest text-muted-foreground/60">Employee Breakdown</h3>
          </div>
          <p className="text-[10px] font-bold text-muted-foreground/40 uppercase tracking-widest">
            Click a row to review & approve
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border/30">
                {['Employee', 'Role', 'Total Hours', 'Active Days', 'Avg / Day', 'Top Category', 'This Week'].map(h => (
                  <th key={h} className="text-left px-5 py-3 text-[9px] font-black uppercase tracking-widest text-muted-foreground/40">{h}</th>
                ))}
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody>
              {employees.sort((a, b) => b.totalHours - a.totalHours).map((emp, i) => {
                const topCat = Object.entries(emp.categoryBreakdown).sort(([, a], [, b]) => b - a)[0]
                const statusConf = STATUS_CONFIG[emp.currentWeekStatus] || STATUS_CONFIG.draft
                const isReviewable = emp.currentWeekStatus === 'submitted'
                return (
                  <motion.tr
                    key={emp.id}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.04 }}
                    onClick={() => openDrawer(emp)}
                    className="border-b border-border/20 cursor-pointer transition-all duration-150 hover:bg-muted/20 group"
                  >
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className={`w-8 h-8 rounded-xl font-extrabold text-xs flex items-center justify-center text-white shrink-0 ${isReviewable ? 'bg-amber-500' : 'bg-primary/70'}`}>
                          {emp.name[0].toUpperCase()}
                        </div>
                        <div>
                          <div className="font-bold text-foreground text-xs">{emp.name}</div>
                          <div className="text-[9px] text-muted-foreground/40 font-medium">{emp.email.split('@')[0]}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      {emp.jobType ? (
                        <span className="text-[9px] px-2 py-0.5 rounded-md bg-primary/10 text-primary font-black uppercase tracking-tighter border border-primary/20">
                          {emp.jobType}
                        </span>
                      ) : (
                        <span className="text-[9px] text-muted-foreground/40 font-bold">Staff</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="font-black text-foreground">{emp.totalHours}h</span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="font-bold text-foreground/70">{emp.activeDays}d</span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={`font-black ${emp.avgHoursPerDay >= (emp.dailyTarget || 8) ? 'text-primary' : emp.avgHoursPerDay >= 6 ? 'text-amber-500' : 'text-muted-foreground/60'}`}>
                        {emp.avgHoursPerDay}h
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      {topCat ? (
                        <span className="text-[9px] px-2 py-0.5 rounded-md font-black uppercase tracking-tighter border"
                          style={{ background: `${getCatColor(topCat[0])}18`, color: getCatColor(topCat[0]), borderColor: `${getCatColor(topCat[0])}30` }}>
                          {getCatLabel(topCat[0])}
                        </span>
                      ) : '—'}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${statusConf.badge}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${statusConf.dot} ${emp.currentWeekStatus === 'submitted' ? 'animate-pulse' : ''}`} />
                        {statusConf.label}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <ChevronRight size={14} className="text-muted-foreground/30 group-hover:text-primary transition-colors" />
                    </td>
                  </motion.tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Review Drawer */}
      <AnimatePresence>
        {drawerOpen && selectedEmployee && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40"
              onClick={() => setDrawerOpen(false)}
            />
            {/* Drawer */}
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="fixed right-0 top-0 h-full w-full max-w-md bg-background border-l border-border/60 shadow-2xl z-50 flex flex-col"
            >
              {/* Drawer Header */}
              <div className="p-6 border-b border-border/40 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-extrabold text-sm">
                    {selectedEmployee.name[0].toUpperCase()}
                  </div>
                  <div>
                    <h2 className="font-extrabold text-foreground tracking-tight">{selectedEmployee.name}</h2>
                    <p className="text-[10px] text-muted-foreground/50 font-bold uppercase tracking-widest">{selectedEmployee.email}</p>
                  </div>
                </div>
                <button onClick={() => setDrawerOpen(false)} className="p-2 rounded-xl hover:bg-muted/50 text-muted-foreground hover:text-foreground transition-colors">
                  <X size={18} />
                </button>
              </div>

              {/* Drawer Body */}
              <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-6">

                {/* Current week status banner */}
                <div className={`rounded-2xl p-4 border ${
                  selectedEmployee.currentWeekStatus === 'submitted'
                    ? 'bg-amber-500/5 border-amber-400/30'
                    : selectedEmployee.currentWeekStatus === 'approved'
                    ? 'bg-emerald-500/5 border-emerald-400/30'
                    : selectedEmployee.currentWeekStatus === 'revision_requested'
                    ? 'bg-rose-500/5 border-rose-400/30'
                    : 'bg-muted/30 border-border/30'
                }`}>
                  <div className="flex items-center gap-2 mb-2">
                    {selectedEmployee.currentWeekStatus === 'submitted' && <Send size={14} className="text-amber-500" />}
                    {selectedEmployee.currentWeekStatus === 'approved' && <CheckCircle size={14} className="text-emerald-500" />}
                    {selectedEmployee.currentWeekStatus === 'revision_requested' && <RefreshCw size={14} className="text-rose-500" />}
                    {selectedEmployee.currentWeekStatus === 'draft' && <FileText size={14} className="text-muted-foreground/40" />}
                    <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60">
                      Week of {format(new Date(selectedEmployee.currentWeekStart + 'T12:00:00'), 'MMM d, yyyy')}
                    </p>
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-extrabold text-foreground tracking-tight text-lg">
                        {selectedEmployee.currentWeekHours}h logged
                      </p>
                      <p className="text-[10px] text-muted-foreground/50 font-bold mt-0.5">
                        {STATUS_CONFIG[selectedEmployee.currentWeekStatus]?.label}
                        {selectedEmployee.currentWeekSubmittedAt && ` · ${format(new Date(selectedEmployee.currentWeekSubmittedAt), 'MMM d, h:mm a')}`}
                      </p>
                    </div>
                    <span className={`text-[9px] px-3 py-1 rounded-full font-black uppercase tracking-widest border ${STATUS_CONFIG[selectedEmployee.currentWeekStatus]?.badge}`}>
                      {STATUS_CONFIG[selectedEmployee.currentWeekStatus]?.label}
                    </span>
                  </div>
                </div>

                {/* Range Stats */}
                <div>
                  <p className="text-[10px] font-black text-muted-foreground/40 uppercase tracking-widest mb-3">Performance Summary ({selectedDays}d)</p>
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { label: 'Total', value: `${selectedEmployee.totalHours}h`, color: 'text-primary' },
                      { label: 'Active', value: `${selectedEmployee.activeDays}d`, color: 'text-foreground' },
                      { label: 'Avg/Day', value: `${selectedEmployee.avgHoursPerDay}h`, color: selectedEmployee.avgHoursPerDay >= (selectedEmployee.dailyTarget || 8) ? 'text-emerald-500' : 'text-amber-500' },
                    ].map(({ label, value, color }) => (
                      <div key={label} className="card p-3 text-center">
                        <div className={`text-2xl font-black tracking-tighter ${color}`}>{value}</div>
                        <div className="text-[9px] font-black text-muted-foreground/40 uppercase tracking-widest mt-1">{label}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Category Breakdown */}
                {Object.keys(selectedEmployee.categoryBreakdown).length > 0 && (
                  <div>
                    <p className="text-[10px] font-black text-muted-foreground/40 uppercase tracking-widest mb-3">Time Allocation</p>
                    <div className="flex flex-col gap-2">
                      {Object.entries(selectedEmployee.categoryBreakdown)
                        .sort(([, a], [, b]) => b - a)
                        .map(([cat, hours]) => {
                          const total = selectedEmployee.totalHours
                          const pct = total > 0 ? Math.round((hours / total) * 100) : 0
                          const color = getCatColor(cat)
                          return (
                            <div key={cat}>
                              <div className="flex justify-between items-center mb-1">
                                <span className="text-[10px] font-bold text-muted-foreground capitalize">{getCatLabel(cat)}</span>
                                <span className="text-[10px] font-black text-foreground/80">{hours}h · {pct}%</span>
                              </div>
                              <div className="h-1.5 w-full bg-muted/40 rounded-full overflow-hidden">
                                <motion.div
                                  initial={{ width: 0 }}
                                  animate={{ width: `${pct}%` }}
                                  transition={{ delay: 0.2, duration: 0.6, ease: 'easeOut' }}
                                  className="h-full rounded-full"
                                  style={{ backgroundColor: color }}
                                />
                              </div>
                            </div>
                          )
                        })}
                    </div>
                  </div>
                )}
              </div>

              {/* Drawer Footer — Action Buttons */}
              <div className="p-6 border-t border-border/40 shrink-0">
                {selectedEmployee.currentWeekStatus === 'submitted' ? (
                  <div className="flex flex-col gap-3">
                    <p className="text-[10px] font-black text-muted-foreground/40 uppercase tracking-widest text-center mb-1">
                      Review Actions
                    </p>
                    <button
                      className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-black text-xs uppercase tracking-widest transition-all shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 disabled:opacity-60"
                      disabled={approveMutation.isPending}
                      onClick={() => approveMutation.mutate({
                        weekStart: selectedEmployee.currentWeekStart,
                        userId: selectedEmployee.id,
                        action: 'approved'
                      })}
                    >
                      {approveMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle size={14} />}
                      Approve Timesheet
                    </button>
                    
                    {!isRevisionConfirm ? (
                      <button
                        className="w-full py-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 border border-rose-400/30 font-black text-xs uppercase tracking-widest transition-all flex items-center justify-center gap-2 disabled:opacity-60"
                        disabled={approveMutation.isPending}
                        onClick={() => setIsRevisionConfirm(true)}
                      >
                        <AlertTriangle size={14} />
                        Request Revision
                      </button>
                    ) : (
                      <div className="flex flex-col gap-2 p-3 bg-rose-500/5 border border-rose-500/20 rounded-xl animate-in slide-in-from-bottom-2 duration-300">
                        <p className="text-[10px] font-black text-rose-600 uppercase tracking-widest text-center">Are you sure? Engineer will need to resubmit.</p>
                        <div className="flex gap-2">
                          <button
                            className="flex-1 py-2 rounded-lg bg-rose-500 text-white font-black text-[10px] uppercase tracking-widest"
                            onClick={() => approveMutation.mutate({
                              weekStart: selectedEmployee.currentWeekStart,
                              userId: selectedEmployee.id,
                              action: 'revision_requested'
                            })}
                          >
                            Confirm
                          </button>
                          <button
                            className="flex-1 py-2 rounded-lg bg-muted text-muted-foreground font-black text-[10px] uppercase tracking-widest"
                            onClick={() => setIsRevisionConfirm(false)}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : selectedEmployee.currentWeekStatus === 'approved' ? (
                  <div className="flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500/10 text-emerald-600 border border-emerald-400/30">
                    <CheckCircle size={16} />
                    <span className="font-black text-xs uppercase tracking-widest">Timesheet Approved</span>
                  </div>
                ) : selectedEmployee.currentWeekStatus === 'revision_requested' ? (
                  <div className="flex items-center justify-center gap-2 py-3 rounded-xl bg-amber-500/10 text-amber-600 border border-amber-400/30">
                    <RefreshCw size={16} />
                    <span className="font-black text-xs uppercase tracking-widest">Awaiting Resubmission</span>
                  </div>
                ) : (
                  <div className="flex items-center justify-center gap-2 py-3 rounded-xl bg-muted/40 text-muted-foreground/40 border border-border/30">
                    <FileText size={16} />
                    <span className="font-black text-xs uppercase tracking-widest">Timesheet Not Yet Submitted</span>
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  )
}
