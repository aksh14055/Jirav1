import { useState } from 'react'
import { format, startOfWeek } from 'date-fns'
import { useQuery } from '@tanstack/react-query'
import { reportsApi } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { BarChart2, TrendingUp, Users, Award, PieChart as PieChartIcon } from 'lucide-react'
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
} from 'recharts'

import { getCatColor, getCatLabel } from '../constants/categories'

const STATUS_COLORS: Record<string, { tc: string, bg: string }> = {
  submitted: { tc: 'text-primary', bg: 'bg-primary/10 border-primary/20' },
  approved: { tc: 'text-chart-2', bg: 'bg-chart-2/10 border-chart-2/20' },
  pending: { tc: 'text-amber-600', bg: 'bg-amber-500/10 border-amber-500/20' },
  behind: { tc: 'text-destructive', bg: 'bg-destructive/10 border-destructive/20' },
}

export default function Reports() {
  const { profile } = useAuth()
  const [tab, setTab] = useState<'individual' | 'team'>('individual')
  const today = new Date()
  const weekStart = format(startOfWeek(today, { weekStartsOn: 1 }), 'yyyy-MM-dd')
  const month = format(today, 'yyyy-MM')

  const { data: weekReport } = useQuery({
    queryKey: ['report-individual', weekStart],
    queryFn: () => reportsApi.individual(weekStart),
  })

  const { data: monthReport } = useQuery({
    queryKey: ['report-monthly', month],
    queryFn: () => reportsApi.monthly(month),
  })

  const { data: teamReport } = useQuery({
    queryKey: ['report-team', weekStart],
    queryFn: () => reportsApi.team(weekStart),
    enabled: profile?.role === 'manager',
  })

  const pieData = Object.entries(weekReport?.byCategory || {}).map(([key, val]) => ({
    name: getCatLabel(key),
    value: val as number,
    color: getCatColor(key),
  }))

  const barData = Object.entries(weekReport?.byDay || {}).map(([date, hours]) => ({
    name: format(new Date(date + 'T12:00:00'), 'EEE'),
    hours: hours as number,
    target: profile?.daily_target_hours || 8,
  }))

  const monthBarData = Object.entries(monthReport?.byWeek || {}).map(([wk, hours]) => ({
    name: `Wk ${format(new Date(wk + 'T12:00:00'), 'MMM d')}`,
    hours: hours as number,
  }))

  const gridStroke = 'var(--border)'
  const axisColor = 'var(--muted-foreground)'
  const targetBarColor = 'var(--muted)'

  return (
    <div className="fade-in max-w-[1400px] w-full mx-auto px-4 lg:px-8 pb-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tighter text-foreground mb-1">Reports</h1>
          <p className="text-sm font-medium text-muted-foreground/60 uppercase tracking-widest ml-0.5">
            Your time data for {format(today, 'MMMM yyyy')}
          </p>
        </div>
        {profile?.role === 'manager' && (
          <div className="flex p-1 bg-muted/20 backdrop-blur-md rounded-2xl border border-border/40 shadow-inner">
            {(['individual', 'team'] as const).map(t => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-6 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all duration-300 outline-none ${tab === t
                  ? 'bg-primary text-white shadow-lg shadow-primary/20'
                  : 'text-muted-foreground/40 hover:text-foreground hover:bg-card/40'
                  }`}
              >
                {t === 'individual' ? 'Personal' : 'Team Hub'}
              </button>
            ))}
          </div>
        )}
      </div>

      {tab === 'individual' && (
        <div className="flex flex-col gap-6">
          {/* Executive Summary: KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-2">
            {[
              { icon: BarChart2, label: 'Weekly Hours', value: `${weekReport?.totalHours || 0}h`, color: 'text-primary', bg: 'bg-primary/10' },
              { icon: TrendingUp, label: 'Dev Utilisation', value: `${weekReport?.devUtilisation || 0}%`, color: 'text-chart-2', bg: 'bg-chart-2/10' },
              { icon: Award, label: 'Ticket Coverage', value: `${weekReport?.jiraCoverage || 0}%`, color: 'text-amber-500', bg: 'bg-amber-500/10' },
              { icon: BarChart2, label: 'Monthly Total', value: `${monthReport?.totalHours || 0}h`, color: 'text-chart-3', bg: 'bg-chart-3/10' },
            ].map(({ icon: Icon, label, value, color, bg }) => (
              <div key={label} className="card p-5 flex flex-col justify-between group hover:shadow-lg transition-all duration-300 hover:-translate-y-1">
                <div className="flex items-center justify-between mb-4">
                  <div className={`p-2 rounded-xl ${bg} transition-transform group-hover:scale-110`}>
                    <Icon size={16} className={color} />
                  </div>
                  <div className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground/30">{label}</div>
                </div>
                <div className={`text-3xl font-black tracking-tighter ${color}`}>{value}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Primary Analysis: Hours vs Target */}
            <div className="card lg:col-span-2 p-6 flex flex-col min-h-[400px]">
              <div className="flex items-center justify-between mb-8">
                <p className="text-[10px] font-black text-muted-foreground/40 uppercase tracking-[0.2em]">Hours vs Target This Week</p>
                <div className="flex gap-4">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-primary" />
                    <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground/40">Actual</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-muted" />
                    <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground/40">Baseline</span>
                  </div>
                </div>
              </div>
              <div className="flex-1 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={barData} margin={{ left: -20, right: 10, top: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: axisColor, fontSize: 10, fontWeight: 700 }} axisLine={false} tickLine={false} dy={10} />
                    <YAxis tick={{ fill: axisColor, fontSize: 10, fontWeight: 700 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      cursor={{ fill: 'rgba(var(--primary-rgb), 0.05)' }}
                      contentStyle={{ background: 'rgba(15, 15, 15, 0.95)', border: '1px solid rgba(255, 255, 255, 0.1)', borderRadius: '12px', backdropFilter: 'blur(8px)' }}
                    />
                    <Bar dataKey="hours" fill="var(--primary)" radius={[4, 4, 0, 0]} maxBarSize={32} />
                    <Bar dataKey="target" fill={targetBarColor} radius={[4, 4, 0, 0]} maxBarSize={32} opacity={0.3} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Category Intelligence */}
            <div className="card p-6 flex flex-col">
              <p className="text-[10px] font-black text-muted-foreground/40 mb-6 uppercase tracking-[0.2em]">Time by Category</p>
              {pieData.length > 0 ? (
                <>
                  <div className="h-44 w-full mb-6">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={pieData} dataKey="value" cx="50%" cy="50%" innerRadius={45} outerRadius={70} paddingAngle={2} stroke="none">
                          {pieData.map((e, i) => <Cell key={i} fill={e.color} />)}
                        </Pie>
                        <Tooltip contentStyle={{ background: 'rgba(15, 15, 15, 0.95)', border: '1px solid rgba(255, 255, 255, 0.1)', borderRadius: '12px' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex flex-col gap-3">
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
                <div className="flex-1 flex flex-col items-center justify-center text-center text-muted-foreground/20">
                  <PieChartIcon size={32} className="opacity-20 mb-3" />
                  <p className="text-[10px] font-black uppercase tracking-widest">No data yet</p>
                </div>
              )}
            </div>
          </div>

          {/* Temporal Trend Analysis */}
          <div className="card p-6 min-h-[300px] flex flex-col">
            <div className="flex items-center justify-between mb-8">
              <p className="text-[10px] font-black text-muted-foreground/40 uppercase tracking-[0.2em]">Monthly Hours</p>
              <span className="text-[9px] font-black text-primary/40 uppercase tracking-[0.2em] bg-primary/5 px-2 py-1 rounded-full">
                30-Day View
              </span>
            </div>
            <div className="flex-1 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthBarData} margin={{ left: -20, right: 10, top: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: axisColor, fontSize: 10, fontWeight: 700 }} axisLine={false} tickLine={false} dy={10} />
                  <YAxis tick={{ fill: axisColor, fontSize: 10, fontWeight: 700 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ background: 'rgba(15, 15, 15, 0.95)', border: '1px solid rgba(255, 255, 255, 0.1)', borderRadius: '12px' }} />
                  <Bar dataKey="hours" fill="#a855f7" radius={[5, 5, 0, 0]} maxBarSize={48} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {tab === 'team' && profile?.role === 'manager' && (
        <div className="card overflow-hidden border-primary/5">
          <div className="p-6 border-b border-border/20 bg-muted/20">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-black text-muted-foreground/40 uppercase tracking-[0.2em] mb-1">Direct Reports</p>
                <h3 className="text-base font-extrabold text-foreground tracking-tight">Team Overview</h3>
              </div>
              <Users size={18} className="text-primary/40" />
            </div>
          </div>
          {!teamReport?.team?.length ? (
            <div className="text-center py-20 bg-muted/10">
              <Users size={32} className="mx-auto mb-4 opacity-10" />
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/30">No employees identified in current cycle</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-muted/30 border-b border-border/40">
                  <tr>
                    {['Employee', 'Hours logged', 'Weekly Target', 'Status'].map(h => (
                      <th key={h} className="px-6 py-4 text-[9px] font-black text-muted-foreground/40 uppercase tracking-[0.2em]">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/20 bg-transparent">
                  {teamReport.team.map((m: any) => {
                    const statusConf = STATUS_COLORS[m.status] || STATUS_COLORS.pending;
                    return (
                      <tr key={m.id} className="hover:bg-primary/[0.02] transition-colors group">
                        <td className="px-6 py-4">
                          <div className="font-black text-sm tracking-tight text-foreground transition-colors group-hover:text-primary">{m.name}</div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="font-black text-lg tracking-tighter text-foreground/80">{m.totalHours}h</div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-xs font-bold text-muted-foreground/60">{m.weeklyTarget}h Baseline</div>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`badge border text-[9px] font-black tracking-widest uppercase ${statusConf.bg} ${statusConf.tc}`}>
                            {m.status.replace('_', ' ')}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
