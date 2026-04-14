import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { adminApi, type UserProfile } from '../lib/api'
import { getCatColorClass, getCatLabel } from '../constants/categories'
import { Users, Clock, Zap, Target, Loader2, AlertCircle, ChevronRight, Activity, Shield, UserCog, Mail, Briefcase, Search, X, Save } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { useAuth } from '../contexts/AuthContext'
import { Navigate } from 'react-router-dom'
import { useState } from 'react'
import toast from 'react-hot-toast'



function EditUserModal({ user, managers, onClose, onSave }: { user: UserProfile, managers: UserProfile[], onClose: () => void, onSave: (data: Partial<UserProfile>) => void }) {
    const [form, setForm] = useState({
        name: user.name,
        role: user.role,
        job_type: user.job_type || '',
        daily_target_hours: user.daily_target_hours,
        manager_id: user.manager_id || ''
    })

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center z-[100] p-4" onClick={onClose}>
            <motion.div 
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                className="bg-card border border-border w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden" 
                onClick={e => e.stopPropagation()}
            >
                <div className="p-8">
                    <div className="flex justify-between items-start mb-8">
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <div className="p-1.5 bg-primary/10 rounded-lg">
                                    <UserCog size={18} className="text-primary" />
                                </div>
                                <h3 className="text-xl font-black text-foreground tracking-tight">Personnel Profile</h3>
                            </div>
                            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">{user.email}</p>
                        </div>
                        <button onClick={onClose} className="p-2 hover:bg-muted rounded-xl transition-colors">
                            <X size={20} className="text-muted-foreground" />
                        </button>
                    </div>

                    <div className="space-y-6">
                        <div className="space-y-2">
                            <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60 ml-1">Full Name</label>
                            <div className="relative">
                                <input 
                                    className="input pl-10 h-12 bg-muted/30"
                                    value={form.name}
                                    onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                                />
                                <Users size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground/40" />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60 ml-1">Company Role</label>
                                <div className="relative">
                                    <select 
                                        className="select pl-10 h-12 bg-muted/30 capitalize"
                                        value={form.role}
                                        onChange={e => setForm(f => ({ ...f, role: e.target.value }))}
                                    >
                                        <option value="engineer">Engineer</option>
                                        <option value="manager">Manager</option>
                                        <option value="admin">Administrator</option>
                                    </select>
                                    <Shield size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground/40" />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60 ml-1">Job Specialisation</label>
                                <div className="relative">
                                    <input 
                                        className="input pl-10 h-12 bg-muted/30"
                                        placeholder="e.g. Frontend, QA"
                                        value={form.job_type}
                                        onChange={e => setForm(f => ({ ...f, job_type: e.target.value }))}
                                    />
                                    <Briefcase size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground/40" />
                                </div>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60 ml-1">Reporting Manager</label>
                                <select 
                                    className="select h-12 bg-muted/30"
                                    value={form.manager_id}
                                    onChange={e => setForm(f => ({ ...f, manager_id: e.target.value }))}
                                >
                                    <option value="">No Direct Manager</option>
                                    {managers.filter(m => m.id !== user.id).map(m => (
                                        <option key={m.id} value={m.id}>{m.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60 ml-1">Target Hours/Day</label>
                                <input 
                                    type="number"
                                    step="0.5"
                                    className="input h-12 bg-muted/30"
                                    value={form.daily_target_hours}
                                    onChange={e => setForm(f => ({ ...f, daily_target_hours: parseFloat(e.target.value) }))}
                                />
                            </div>
                        </div>
                    </div>

                    <div className="mt-10 flex gap-3">
                        <button 
                            className="btn-primary flex-1 h-12 text-sm font-bold shadow-lg shadow-primary/20"
                            onClick={() => onSave(form)}
                        >
                            <Save size={18} /> Update Personnel
                        </button>
                        <button 
                            className="btn-ghost px-6 text-sm font-bold"
                            onClick={onClose}
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            </motion.div>
        </div>
    )
}

export default function AdminDashboard() {
    const { profile } = useAuth()
    const qc = useQueryClient()
    const [activeTab, setActiveTab] = useState<'stats' | 'users'>('stats')
    const [editingUser, setEditingUser] = useState<UserProfile | null>(null)
    const [searchQuery, setSearchQuery] = useState('')

    const { data: stats, isLoading: statsLoading, error: statsError } = useQuery({
        queryKey: ['admin-team-stats'],
        queryFn: () => adminApi.teamStats(),
        refetchInterval: 1000 * 60 * 5, // 5 mins
        enabled: activeTab === 'stats'
    })

    const { data: users, isLoading: usersLoading, error: usersError } = useQuery({
        queryKey: ['admin-users'],
        queryFn: () => adminApi.listUsers(),
        enabled: profile?.role === 'admin'
    })

    const updateMutation = useMutation({
        mutationFn: ({ id, data }: { id: string, data: Partial<UserProfile> }) => adminApi.updateUser(id, data),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['admin-users'] })
            qc.invalidateQueries({ queryKey: ['admin-team-stats'] })
            toast.success('Personnel record updated successfully')
            setEditingUser(null)
        },
        onError: (err: any) => toast.error(err.response?.data?.error || 'Failed to update user')
    })

    // Security check (Double layered with ProtectedRoute)
    if (profile && profile.role !== 'admin' && profile.role !== 'manager') {
        return <Navigate to="/daily" replace />
    }

    const isLoading = activeTab === 'stats' ? statsLoading : usersLoading
    const error = activeTab === 'stats' ? statsError : usersError

    if (isLoading) return (
        <div className="flex flex-col items-center justify-center h-[80vh]">
            <Loader2 size={40} className="text-primary animate-spin mb-4" />
            <p className="text-muted-foreground font-medium">Aggregating team intelligence...</p>
        </div>
    )

    if (error) return (
        <div className="flex flex-col items-center justify-center h-[80vh] text-center p-6">
            <AlertCircle size={48} className="text-destructive mb-4" />
            <h3 className="text-xl font-bold mb-2">Failed to load team data</h3>
            <p className="text-muted-foreground max-w-md">Ensure you have admin permissions and the server is responsive.</p>
        </div>
    )

    const summary = stats?.summary || { totalHoursToday: 0, activeUsersCount: 0, totalUsersCount: 0, averageHoursPerUser: 0 }
    const projectEntries = Object.entries(stats?.projectAllocation || {})

    return (
        <div className="fade-in max-w-[1400px] mx-auto pb-10">
            <header className="mb-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
                <div>
                    <div className="flex items-center gap-3 mb-2">
                        <div className="p-2.5 bg-primary/10 rounded-xl">
                            {profile?.role === 'admin' ? <Zap className="text-primary" size={24} /> : <Users className="text-primary" size={24} />}
                        </div>
                        <h1 className="text-3xl font-extrabold tracking-tight text-foreground">
                            {profile?.role === 'admin' ? 'Company Intelligence' : 'Team Intelligence'}
                        </h1>
                    </div>
                    <p className="text-muted-foreground font-medium ml-1">
                        {profile?.role === 'admin' 
                            ? 'Real-time operational overview across the entire organization' 
                            : 'Real-time operational overview across your assigned team'}
                    </p>
                </div>

                {profile?.role === 'admin' && (
                    <div className="flex p-1 bg-muted/40 backdrop-blur-md border border-border/10 rounded-2xl w-fit shadow-inner">
                        <button 
                            onClick={() => setActiveTab('stats')}
                            className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-black transition-all ${activeTab === 'stats' ? 'bg-card text-foreground shadow-md' : 'text-muted-foreground hover:text-foreground'}`}
                        >
                            <Target size={14} /> METRICS
                        </button>
                        <button 
                            onClick={() => setActiveTab('users')}
                            className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-black transition-all ${activeTab === 'users' ? 'bg-card text-foreground shadow-md' : 'text-muted-foreground hover:text-foreground'}`}
                        >
                            <Users size={14} /> PERSONNEL
                        </button>
                    </div>
                )}
            </header>

            <AnimatePresence mode="wait">
                {activeTab === 'stats' ? (
                    <motion.div 
                        key="stats"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                    >

            {/* Bento Grid */}
            <div className="grid grid-cols-1 md:grid-cols-4 lg:grid-cols-6 gap-6 mb-6 auto-rows-[minmax(180px,auto)]">

                {/* KPI: Total Hours */}
                <div className="card col-span-1 md:col-span-2 p-6 flex flex-col justify-between group">
                    <div className="flex justify-between items-start mb-4">
                        <div className="p-2.5 bg-primary/10 rounded-xl group-hover:bg-primary/20 transition-colors">
                            <Clock className="text-primary" size={22} />
                        </div>
                        <span className="badge bg-primary/10 text-primary uppercase">Total Production</span>
                    </div>
                    <div>
                        <div className="text-5xl font-black text-foreground tracking-tighter mb-1 select-none">
                            {summary.totalHoursToday}<span className="text-2xl font-bold text-muted-foreground ml-1">h</span>
                        </div>
                        <p className="text-sm font-bold text-muted-foreground tracking-wide uppercase">Logged Today</p>
                    </div>
                </div>

                {/* KPI: Active Users */}
                <div className="card col-span-1 md:col-span-2 p-6 flex flex-col justify-between group">
                    <div className="flex justify-between items-start mb-4">
                        <div className="p-2.5 bg-chart-2/10 rounded-xl group-hover:bg-chart-2/20 transition-colors">
                            <Activity className="text-chart-2" size={22} />
                        </div>
                        <span className="badge bg-chart-2/10 text-chart-2 uppercase">Personnel Active</span>
                    </div>
                    <div>
                        <div className="text-5xl font-black text-foreground tracking-tighter mb-1 select-none">
                            {summary.activeUsersCount}<span className="text-2xl font-bold text-muted-foreground ml-1">/{summary.totalUsersCount}</span>
                        </div>
                        <p className="text-sm font-bold text-muted-foreground tracking-wide uppercase">Employees Online</p>
                    </div>
                </div>

                {/* KPI: Average Velocity */}
                <div className="card col-span-1 md:col-span-2 p-6 flex flex-col justify-between group">
                    <div className="flex justify-between items-start mb-4">
                        <div className="p-2.5 bg-amber-500/10 rounded-xl group-hover:bg-amber-500/20 transition-colors">
                            <Zap className="text-amber-500" size={22} />
                        </div>
                        <span className="badge bg-amber-500/10 text-amber-500 uppercase">Avg Velocity</span>
                    </div>
                    <div>
                        <div className="text-5xl font-black text-foreground tracking-tighter mb-1 select-none">
                            {summary.averageHoursPerUser}<span className="text-2xl font-bold text-muted-foreground ml-1">h</span>
                        </div>
                        <p className="text-sm font-bold text-muted-foreground tracking-wide uppercase">Per Employee</p>
                    </div>
                </div>

                {/* Project Allocation (Chart representation as pills) */}
                <div className="card col-span-1 md:col-span-3 lg:col-span-4 p-8">
                    <div className="flex items-center justify-between mb-8">
                        <h3 className="text-xl font-black tracking-tight flex items-center gap-2">
                            <Target size={20} className="text-primary" />
                            Allocation Heatmap
                        </h3>
                        <span className="text-xs font-bold text-muted-foreground tracking-widest uppercase">By Category</span>
                    </div>

                    <div className="space-y-6">
                        {projectEntries.length > 0 ? projectEntries.map(([cat, hours]) => {
                            const pct = (hours / summary.totalHoursToday) * 100
                            return (
                                <div key={cat} className="space-y-2">
                                    <div className="flex justify-between text-sm font-bold">
                                        <span className="capitalize text-foreground/80">{getCatLabel(cat)}</span>
                                        <span className="text-foreground">{hours}h ({Math.round(pct)}%)</span>
                                    </div>
                                    <div className="h-3 w-full bg-muted/40 rounded-full overflow-hidden border border-border/10">
                                        <motion.div
                                            initial={{ width: 0 }}
                                            animate={{ width: `${pct}%` }}
                                            className={`h-full ${getCatColorClass(cat)} shadow-sm`}
                                        />
                                    </div>
                                </div>
                            )
                        }) : (
                            <div className="text-center py-10 text-muted-foreground font-medium italics">
                                No data logged today yet.
                            </div>
                        )}
                    </div>
                </div>

                {/* Recent Activity / Active Users List */}
                <div className="card col-span-1 md:col-span-3 lg:col-span-2 p-8">
                    <h3 className="text-xl font-black mb-6 tracking-tight">Staff Roster</h3>
                    <div className="space-y-4">
                        {stats?.activeUsers.map(u => (
                            <div key={u.id} className="flex items-center justify-between p-3.5 hover:bg-white/5 rounded-xl transition-colors border border-transparent hover:border-border/50 group">
                                <div className="flex items-center gap-3">
                                    <div className={`w-2.5 h-2.5 rounded-full ${u.status === 'active' ? 'bg-primary glow-primary' : 'bg-muted-foreground/30'}`} title={u.status} />
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <p className="text-sm font-bold text-foreground line-clamp-1">{u.name}</p>
                                            {(u as any).jobType ? (
                                                <span className={`text-[8px] px-1.5 py-0.5 rounded font-black uppercase tracking-tighter ${(u as any).jobType.toLowerCase().includes('engineer')
                                                    ? 'bg-primary/20 text-primary'
                                                    : 'bg-indigo-500/20 text-indigo-400'
                                                    }`}>
                                                    {(u as any).jobType}
                                                </span>
                                            ) : (
                                                <span className="text-[8px] px-1.5 py-0.5 rounded font-black uppercase tracking-tighter bg-muted/20 text-muted-foreground/60">
                                                    Staff
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">{u.email.split('@')[0]}</p>
                                    </div>
                                </div>
                                <div className="text-right flex items-center gap-3">
                                    <div className="hidden sm:block">
                                        <p className="text-sm font-black text-foreground">{u.hoursToday}h</p>
                                        <p className="text-[8px] font-black text-muted-foreground/40 uppercase tracking-widest">Today</p>
                                    </div>
                                    {profile?.role === 'admin' ? (
                                        <button 
                                            onClick={() => setEditingUser(users?.find(usr => usr.id === u.id) || null)}
                                            className="p-2.5 bg-primary/10 text-primary rounded-xl hover:bg-primary hover:text-white transition-all shadow-lg shadow-primary/5 group/edit"
                                        >
                                            <UserCog size={16} />
                                        </button>
                                    ) : (
                                        <ChevronRight size={14} className="text-muted-foreground/50 group-hover:text-primary transition-colors inline-block" />
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

            </div>
                    </motion.div>
                ) : (
                    <motion.div 
                        key="users"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="space-y-6"
                    >
                        <div className="card p-8">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
                                <div>
                                    <h2 className="text-2xl font-black tracking-tight text-foreground">Personnel Directory</h2>
                                    <p className="text-muted-foreground text-sm font-medium">Manage organization structure and user credentials</p>
                                </div>
                                <div className="relative w-full md:w-80">
                                    <input 
                                        className="input pl-10 h-11 bg-muted/40"
                                        placeholder="Search by name or email..."
                                        value={searchQuery}
                                        onChange={e => setSearchQuery(e.target.value)}
                                    />
                                    <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground/40" />
                                </div>
                            </div>

                            <div className="overflow-x-auto -mx-8">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-border/50">
                                            <th className="px-8 pb-4 text-[10px] font-black text-muted-foreground uppercase tracking-[0.2em]">Member</th>
                                            <th className="px-6 pb-4 text-[10px] font-black text-muted-foreground uppercase tracking-[0.2em]">Role & Specialisation</th>
                                            <th className="px-6 pb-4 text-[10px] font-black text-muted-foreground uppercase tracking-[0.2em]">Reporting to</th>
                                            <th className="px-6 pb-4 text-[10px] font-black text-muted-foreground uppercase tracking-[0.2em]">Target</th>
                                            <th className="px-8 pb-4 text-right text-[10px] font-black text-muted-foreground uppercase tracking-[0.2em]">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border/20">
                                        {(users || [])
                                            .filter(u => u.name.toLowerCase().includes(searchQuery.toLowerCase()) || u.email.toLowerCase().includes(searchQuery.toLowerCase()))
                                            .map(u => {
                                                const manager = (users || []).find(m => m.id === u.manager_id)
                                                return (
                                                    <tr key={u.id} className="group hover:bg-muted/30 transition-colors">
                                                        <td className="px-8 py-5">
                                                            <div className="flex items-center gap-3">
                                                                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center text-primary font-black text-base shadow-inner border border-primary/10 group-hover:scale-105 transition-transform">
                                                                    {u.name[0]}
                                                                </div>
                                                                <div>
                                                                    <div className="text-sm font-black text-foreground">{u.name}</div>
                                                                    <div className="text-[10px] font-bold text-muted-foreground tracking-tighter uppercase opacity-60 flex items-center gap-1.5">
                                                                       <Mail size={10} /> {u.email}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </td>
                                                        <td className="px-6 py-5">
                                                            <div className="flex flex-col gap-1.5">
                                                                <span className={`w-fit text-[9px] px-2 py-0.5 rounded-full font-black uppercase tracking-wider border ${
                                                                    u.role === 'admin' ? 'bg-primary/10 text-primary border-primary/20 shadow-[0_0_10px_rgba(var(--color-primary),0.1)]' :
                                                                    u.role === 'manager' ? 'bg-indigo-500/10 text-indigo-500 border-indigo-500/20' :
                                                                    'bg-muted text-muted-foreground border-border/50'
                                                                }`}>
                                                                    {u.role}
                                                                </span>
                                                                <div className="flex items-center gap-1 text-[10px] font-bold text-muted-foreground/80">
                                                                    <Briefcase size={10} /> {u.job_type || 'Unspecified'}
                                                                </div>
                                                            </div>
                                                        </td>
                                                        <td className="px-6 py-5">
                                                            {manager ? (
                                                                <div className="flex items-center gap-2">
                                                                    <div className="w-6 h-6 rounded-lg bg-muted flex items-center justify-center text-[10px] font-black text-muted-foreground">
                                                                        {manager.name[0]}
                                                                    </div>
                                                                    <span className="text-[11px] font-black text-foreground/80">{manager.name}</span>
                                                                </div>
                                                            ) : (
                                                                <span className="text-[10px] font-bold text-muted-foreground/30 italic">Direct Report to Board</span>
                                                            )}
                                                        </td>
                                                        <td className="px-6 py-5">
                                                            <div className="flex items-center gap-1.5">
                                                                <span className="text-sm font-black text-foreground/90">{u.daily_target_hours}</span>
                                                                <span className="text-[9px] font-black text-muted-foreground/40 uppercase tracking-widest mt-0.5">HRS/DAY</span>
                                                            </div>
                                                        </td>
                                                        <td className="px-8 py-5 text-right">
                                                            <button 
                                                                onClick={() => setEditingUser(u)}
                                                                className="p-2.5 bg-muted/60 text-muted-foreground rounded-xl hover:bg-primary/10 hover:text-primary transition-all group/action"
                                                            >
                                                                <UserCog size={18} className="transition-transform group-hover/action:scale-110" />
                                                            </button>
                                                        </td>
                                                    </tr>
                                                )
                                            })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Modals */}
            <AnimatePresence>
                {editingUser && (
                    <EditUserModal 
                        user={editingUser}
                        managers={users?.filter(u => u.role === 'manager' || u.role === 'admin') || []}
                        onClose={() => setEditingUser(null)}
                        onSave={(data) => updateMutation.mutate({ id: editingUser.id, data })}
                    />
                )}
            </AnimatePresence>
        </div>
    )
}
