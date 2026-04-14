import { useState, useEffect } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { usersApi, integrationsApi } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { useSearchParams } from 'react-router-dom'
import { User, Link2, Unlink, Loader2, Check, AlertCircle, Clock, Zap, GitBranch } from 'lucide-react'
import toast from 'react-hot-toast'

export default function Settings() {
  const { profile, refreshProfile } = useAuth()
  const [searchParams] = useSearchParams()
  const [nameForm, setNameForm] = useState(profile?.name || '')
  const [targetHours, setTargetHours] = useState(profile?.daily_target_hours || 8)
  const [jiraWorklog, setJiraWorklog] = useState(profile?.jira_worklog_enabled || false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (profile) {
      setNameForm(profile.name)
      setTargetHours(profile.daily_target_hours)
      setJiraWorklog(profile.jira_worklog_enabled)
    }
  }, [profile])

  // Show toast on OAuth redirect
  useEffect(() => {
    if (searchParams.get('jira') === 'connected') toast.success('JIRA connected successfully!')
    if (searchParams.get('jira') === 'error') toast.error('JIRA connection failed. Check your OAuth credentials.')
    if (searchParams.get('jira') === 'missing_config') toast.error('JIRA OAuth config missing in backend .env.')

    if (searchParams.get('bitbucket') === 'connected') toast.success('Bitbucket connected successfully!')
    if (searchParams.get('bitbucket') === 'error') toast.error('Bitbucket connection failed.')
    if (searchParams.get('bitbucket') === 'missing_config') toast.error('Bitbucket OAuth config missing in backend .env.')
  }, [searchParams])

  const { data: jiraStatus, refetch: refetchJira } = useQuery({
    queryKey: ['jira-status'],
    queryFn: () => integrationsApi.jiraStatus(),
  })

  const { data: bbStatus, refetch: refetchBb } = useQuery({
    queryKey: ['bitbucket-status'],
    queryFn: () => integrationsApi.bitbucketStatus(),
  })

  const disconnectJiraMutation = useMutation({
    mutationFn: () => integrationsApi.jiraDisconnect(),
    onSuccess: () => { toast.success('JIRA disconnected'); refetchJira() },
  })

  const disconnectBbMutation = useMutation({
    mutationFn: () => integrationsApi.bitbucketDisconnect(),
    onSuccess: () => { toast.success('Bitbucket disconnected'); refetchBb() },
  })

  const handleSaveProfile = async () => {
    setSaving(true)
    try {
      await usersApi.update({ name: nameForm, daily_target_hours: targetHours, jira_worklog_enabled: jiraWorklog })
      await refreshProfile()
      toast.success('Profile saved!')
    } catch { toast.error('Failed to save profile') }
    finally { setSaving(false) }
  }

  const Section = ({ title, icon: Icon, children }: { title: string; icon?: React.ElementType; children: React.ReactNode }) => (
    <div className="card p-6 mb-6">
      <h3 className="flex items-center gap-3 font-bold text-foreground mb-8 pb-5 border-b border-border/40">
        <div className="p-2 bg-primary/10 rounded-xl">
          {Icon && <Icon size={18} className="text-primary" />}
        </div>
        <span className="tracking-tight">{title}</span>
      </h3>
      {children}
    </div>
  )

  return (
    <div className="fade-in max-w-4xl w-full mx-auto pb-10">
      <h1 className="text-3xl font-extrabold tracking-tighter text-foreground mb-10">Account Settings</h1>

      {/* Profile */}
      <Section title="Profile Preferences" icon={User}>
        <div className="flex flex-col gap-6 max-w-xl">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-semibold text-muted-foreground">Display Name</label>
            <input className="input w-full" value={nameForm} onChange={e => setNameForm(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-semibold text-muted-foreground">Email Address</label>
            <input className="input w-full bg-muted/50 text-muted-foreground/50 border-dashed cursor-not-allowed" value={profile?.email || ''} disabled />
          </div>
          <div className="flex gap-6">
            <div className="flex flex-col gap-1.5 flex-1">
              <label className="text-sm font-semibold text-muted-foreground">Account Role</label>
              <input className="input w-full bg-muted/50 text-muted-foreground/50 border-dashed cursor-not-allowed uppercase text-xs tracking-wider" value={profile?.role || ''} disabled />
            </div>
            <div className="flex flex-col gap-1.5 flex-1">
              <label className="text-sm font-semibold text-muted-foreground">Daily Target Hours</label>
              <select className="select w-full" value={targetHours} onChange={e => setTargetHours(parseFloat(e.target.value))}>
                {[4, 5, 6, 7, 8].map(h => <option key={h} value={h}>{h} hours / day</option>)}
              </select>
            </div>
          </div>

          <div className="flex items-start gap-3 p-4 bg-muted/30 rounded-xl border border-border mt-2">
            <div className="flex items-center h-6">
              <input
                type="checkbox"
                id="jiraWorklog"
                checked={jiraWorklog}
                onChange={e => setJiraWorklog(e.target.checked)}
                className="w-4 h-4 rounded border-border bg-card text-primary focus:ring-primary focus:ring-offset-background"
              />
            </div>
            <div className="flex flex-col">
              <label htmlFor="jiraWorklog" className="text-sm font-semibold text-foreground/80 cursor-pointer">
                Auto-sync JIRA Worklogs
              </label>
              <p className="text-xs text-muted-foreground mt-0.5">
                Automatically write approved timesheets back to JIRA issues as worklog entries.
              </p>
            </div>
          </div>

          <div className="pt-2">
            <button className="btn-primary w-full sm:w-auto px-8" onClick={handleSaveProfile} disabled={saving}>
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
              Save Changes
            </button>
          </div>
        </div>
      </Section>

      {/* JIRA Integration */}
      <Section title="JIRA Workspace Integration" icon={Zap}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-8 p-4 bg-primary/[0.03] rounded-2xl border border-primary/5">
          <div className="flex items-center gap-5">
            <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-inner border border-primary/20">
              <Zap size={28} />
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2.5">
                <h4 className="font-black text-foreground tracking-tight">Atlassian JIRA</h4>
                <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded-md border ${jiraStatus?.connected ? 'bg-primary/10 text-primary border-primary/20' : 'bg-muted text-muted-foreground border-border/50'}`}>
                  <div className={`w-1 h-1 rounded-full ${jiraStatus?.connected ? 'bg-primary animate-pulse' : 'bg-muted-foreground/40'}`} />
                  <span className="text-[8px] font-black uppercase tracking-widest">{jiraStatus?.connected ? 'Active' : 'Offline'}</span>
                </div>
              </div>
              <p className="text-xs font-medium text-muted-foreground max-w-xs leading-relaxed">
                Connect your JIRA workspace to enable ticket suggestions and automated worklog sync.
              </p>
              {jiraStatus?.lastSync && (
                <div className="text-[9px] font-bold text-muted-foreground/40 flex items-center gap-1.5 uppercase tracking-tighter">
                  <Clock size={10} /> Sync'd {new Date(jiraStatus.lastSync).toLocaleTimeString()}
                </div>
              )}
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            {jiraStatus?.connected ? (
              <button
                className="btn-ghost text-rose-500 hover:bg-rose-500/10 border-rose-500/20 px-5 text-xs font-black uppercase tracking-widest"
                onClick={() => disconnectJiraMutation.mutate()}
                disabled={disconnectJiraMutation.isPending}
              >
                <Unlink size={14} /> Disconnect
              </button>
            ) : (
              <button className="btn-primary px-6 text-xs font-black uppercase tracking-widest shadow-lg shadow-primary/20" onClick={() => integrationsApi.jiraConnect()}>
                <Link2 size={16} /> Link Workspace
              </button>
            )}
          </div>
        </div>
      </Section>

      {/* Bitbucket Integration */}
      <Section title="Bitbucket Repository Integration" icon={GitBranch}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-8 p-4 bg-chart-2/[0.03] rounded-2xl border border-chart-2/5">
          <div className="flex items-center gap-5">
            <div className="w-14 h-14 rounded-2xl bg-chart-2/10 flex items-center justify-center text-chart-2 shadow-inner border border-chart-2/20">
              <GitBranch size={28} />
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2.5">
                <h4 className="font-black text-foreground tracking-tight">Bitbucket Cloud</h4>
                <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded-md border ${bbStatus?.connected ? 'bg-chart-2/10 text-chart-2 border-chart-2/20' : 'bg-muted text-muted-foreground border-border/50'}`}>
                  <div className={`w-1 h-1 rounded-full ${bbStatus?.connected ? 'bg-chart-2 animate-pulse' : 'bg-muted-foreground/40'}`} />
                  <span className="text-[8px] font-black uppercase tracking-widest">{bbStatus?.connected ? 'Active' : 'Offline'}</span>
                </div>
              </div>
              <p className="text-xs font-medium text-muted-foreground max-w-xs leading-relaxed">
                Connect Bitbucket to link Pull Requests and Commits directly to your daily logs.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {bbStatus?.connected ? (
              <button
                className="btn-ghost text-rose-500 hover:bg-rose-500/10 border-rose-500/20 px-5 text-xs font-black uppercase tracking-widest"
                onClick={() => disconnectBbMutation.mutate()}
                disabled={disconnectBbMutation.isPending}
              >
                <Unlink size={14} /> Disconnect
              </button>
            ) : (
              <button className="btn-primary bg-chart-2 hover:bg-chart-2/90 border-chart-2/20 px-6 text-xs font-black uppercase tracking-widest shadow-lg shadow-chart-2/20" onClick={() => integrationsApi.bitbucketConnect()}>
                <Link2 size={16} /> Link Account
              </button>
            )}
          </div>
        </div>
      </Section>

      {/* Info */}
      <div className="flex items-start gap-4 p-5 rounded-2xl bg-primary/5 border border-primary/20">
        <AlertCircle size={20} className="text-primary flex-shrink-0 mt-0.5" />
        <p className="text-sm font-medium text-foreground/80 leading-relaxed">
          Weekly reminder emails are sent automatically on Friday at 4:00 PM local time if your timesheet has not yet been submitted.
          To enable notifications, ensure <code className="px-1.5 py-0.5 bg-card ring-1 ring-border rounded font-mono text-xs text-primary">GMAIL_USER</code> and <code className="px-1.5 py-0.5 bg-card ring-1 ring-border rounded font-mono text-xs text-primary">GMAIL_APP_PASSWORD</code> are configured in your deployment environment.
        </p>
      </div>
    </div>
  )
}
