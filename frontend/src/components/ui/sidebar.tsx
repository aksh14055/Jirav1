import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Clock, Calendar, CalendarDays, BarChart2, BookOpen, Settings, LogOut, Zap, GitPullRequest, ExternalLink, RefreshCw, ChevronRight, Users, ListTodo, FileBarChart2
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { integrationsApi, todosApi } from "@/lib/api";
import { AnimatedThemeToggle } from "./animated-theme-toggle";
import TodoPanel from "./TodoPanel";

const AnimatedMenuToggle = ({
  toggle,
  isOpen,
}: {
  toggle: () => void;
  isOpen: boolean;
}) => (
  <button
    onClick={toggle}
    aria-label="Toggle menu"
    className="focus:outline-none z-[999]"
  >
    <motion.div animate={{ y: isOpen ? 13 : 0 }} transition={{ duration: 0.3 }}>
      <motion.svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        initial="closed"
        animate={isOpen ? "open" : "closed"}
        transition={{ duration: 0.3 }}
        className="text-foreground"
      >
        <motion.path
          fill="transparent"
          strokeWidth="3"
          stroke="currentColor"
          strokeLinecap="round"
          variants={{
            closed: { d: "M 2 2.5 L 22 2.5" },
            open: { d: "M 3 16.5 L 17 2.5" },
          }}
        />
        <motion.path
          fill="transparent"
          strokeWidth="3"
          stroke="currentColor"
          strokeLinecap="round"
          variants={{
            closed: { d: "M 2 12 L 22 12", opacity: 1 },
            open: { opacity: 0 },
          }}
          transition={{ duration: 0.2 }}
        />
        <motion.path
          fill="transparent"
          strokeWidth="3"
          stroke="currentColor"
          strokeLinecap="round"
          variants={{
            closed: { d: "M 2 21.5 L 22 21.5" },
            open: { d: "M 3 2.5 L 17 16.5" },
          }}
        />
      </motion.svg>
    </motion.div>
  </button>
);

const XIcon = () => (
  <motion.svg
    width="12"
    height="12"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="3"
    className="text-muted-foreground/50"
  >
    <motion.line x1="18" y1="6" x2="6" y2="18" />
    <motion.line x1="6" y1="6" x2="18" y2="18" />
  </motion.svg>
);

const SidebarLayout = ({ children }: { children: React.ReactNode }) => {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isTodoOpen, setIsTodoOpen] = useState(false);

  const { data: jira } = useQuery({
    queryKey: ['jira-status-sidebar'],
    queryFn: () => integrationsApi.jiraStatus(),
    refetchInterval: 1000 * 60 * 5, // 5 mins
  });

  const { data: bitbucket } = useQuery({
    queryKey: ['bitbucket-status-sidebar'],
    queryFn: () => integrationsApi.bitbucketStatus(),
    refetchInterval: 1000 * 60 * 5, // 5 mins
  });

  const { data: pendingTodos = [] } = useQuery({
    queryKey: ['todos'],
    queryFn: () => todosApi.list({ status: 'pending' }),
    refetchInterval: 1000 * 60 * 5,
  });
  const pendingCount = (pendingTodos as any[]).length;

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
        delayChildren: 0.2,
      },
    },
  };

  const itemVariants = {
    hidden: { x: -20, opacity: 0 },
    visible: {
      x: 0,
      opacity: 1,
      transition: { type: "spring", damping: 20, stiffness: 100 } as any
    },
  };

  const mobileSidebarVariants = {
    hidden: { x: "-100%", opacity: 0 },
    visible: { x: 0, opacity: 1 },
  };

  const toggleSidebar = () => setIsOpen(!isOpen);

  const handleSignOut = async () => {
    await signOut();
    navigate('/auth');
  };

  const NavItem = ({ icon: Icon, label, to }: { icon: any, label: string, to: string }) => {
    const isActive = window.location.pathname === to;
    return (
      <motion.li variants={itemVariants} className="mb-1 relative px-2">
        {isActive && (
          <motion.div
            layoutId="active-nav-indicator"
            className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-6 bg-primary rounded-r-full shadow-[0_0_12px_var(--color-primary)]"
            transition={{ type: "spring", damping: 25, stiffness: 350 }}
          />
        )}
        <button
          onClick={() => {
            navigate(to);
            setIsOpen(false);
          }}
          className={`flex gap-3 font-medium text-sm items-center w-full py-2 px-3 rounded-xl transition-all duration-200 outline-none group relative ${isActive
            ? 'bg-primary/5 text-primary font-bold shadow-[0_0_20px_-10px_var(--color-primary)]'
            : 'text-muted-foreground/80 hover:bg-muted/50 hover:text-foreground'
            }`}
        >
          <Icon className={`h-4.5 w-4.5 transition-colors ${isActive ? 'text-primary' : 'group-hover:text-primary'}`} />
          {label}
        </button>
      </motion.li>
    );
  };

  const StatusItem = ({ icon: Icon, label, connected }: { icon: any, label: string, connected: boolean }) => (
    <li>
      <div className="group flex items-center justify-between p-2 rounded-xl hover:bg-muted/30 transition-all duration-200">
        <div className="flex items-center gap-2.5">
          <div className="relative">
            <Icon size={14} className={connected ? 'text-primary' : 'text-muted-foreground/40'} />
            {connected && (
              <span className="absolute -top-0.5 -right-0.5 flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-primary"></span>
              </span>
            )}
          </div>
          <span className={`text-[10px] font-bold tracking-tight ${connected ? 'text-foreground/80' : 'text-muted-foreground/40'}`}>
            {label}
          </span>
        </div>
        <div className="flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            onClick={() => navigate('/settings')}
            className={`p-1 rounded-md transition-colors ${connected ? 'text-primary hover:bg-primary/10' : 'text-muted-foreground hover:bg-muted'}`}
          >
            {connected ? <RefreshCw size={10} className="animate-spin-slow" /> : <ExternalLink size={10} />}
          </button>
        </div>
      </div>
    </li>
  );

  const DrawerItem = ({ icon: Icon, label, description, onClick, variant = 'default' }: { icon: any, label: string, description?: string, onClick: () => void, variant?: 'default' | 'destructive' }) => (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-4 p-4 rounded-2xl transition-all duration-200 group ${variant === 'destructive'
        ? 'hover:bg-destructive/10 text-muted-foreground hover:text-destructive'
        : 'hover:bg-primary/10 text-foreground'
        }`}
    >
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${variant === 'destructive' ? 'bg-destructive/10' : 'bg-primary/10 text-primary'
        }`}>
        <Icon size={18} />
      </div>
      <div className="text-left">
        <p className="font-bold text-sm leading-tight mb-0.5">{label}</p>
        {description && <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">{description}</p>}
      </div>
      <ExternalLink size={12} className="ml-auto opacity-20 group-hover:opacity-100 transition-opacity" />
    </button>
  );

  return (
    <div className="flex h-screen bg-background text-foreground selection:bg-primary/20 transition-colors duration-300">
      {/* Mobile Sidebar Overlay */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={toggleSidebar}
            className="md:hidden fixed inset-0 bg-background/80 backdrop-blur-sm z-[40]"
          />
        )}
      </AnimatePresence>

      {/* Mobile Sidebar */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial="hidden"
            animate="visible"
            exit="hidden"
            variants={mobileSidebarVariants}
            transition={{ type: "spring", damping: 25, stiffness: 200 }}
            className="md:hidden fixed inset-y-0 left-0 z-[50] w-[280px] bg-card/95 backdrop-blur-xl border-r border-border shadow-2xl"
          >
            <div className="flex flex-col h-full p-4">
              <div className="flex items-center justify-between mb-8 px-2">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary shadow-lg shadow-primary/20">
                    <Zap size={18} className="text-white" />
                  </div>
                  <span className="text-lg font-bold tracking-tighter text-foreground">TimeLog</span>
                </div>
                <AnimatedThemeToggle />
              </div>

              <nav className="flex-1 overflow-y-auto">
                <motion.ul variants={containerVariants} initial="hidden" animate="visible" className="space-y-1">
                  <NavItem icon={Clock} label="Daily Log" to="/daily" />
                  <NavItem icon={CalendarDays} label="Calendar" to="/calendar" />
                  {/* Admin-only view */}
                  {profile?.role === 'admin' && (
                    <>
                      <NavItem icon={Zap} label="Company Pulse" to="/admin" />
                      <NavItem icon={Users} label="User Directory" to="/admin-users" />
                      <NavItem icon={FileBarChart2} label="Global Reports" to="/manager-reports" />
                    </>
                  )}

                  {/* Manager-only view */}
                  {profile?.role === 'manager' && (
                    <>
                      <NavItem icon={Users} label="Team Overview" to="/admin" />
                      <NavItem icon={FileBarChart2} label="Team Reports" to="/manager-reports" />
                    </>
                  )}
                  <NavItem icon={Calendar} label="Weekly View" to="/weekly" />
                  <NavItem icon={BarChart2} label="Reports" to="/reports" />
                  <NavItem icon={BookOpen} label="Learning" to="/learning" />
                  <NavItem icon={Settings} label="Settings" to="/settings" />
                  {/* Tasks button */}
                  <motion.li variants={itemVariants} className="mb-1 relative px-2">
                    <button
                      onClick={() => { setIsTodoOpen(true); setIsOpen(false); }}
                      className="flex gap-3 font-medium text-sm items-center w-full py-2 px-3 rounded-xl transition-all duration-200 outline-none group relative text-muted-foreground/80 hover:bg-muted/50 hover:text-foreground"
                    >
                      <ListTodo className="h-4.5 w-4.5 transition-colors group-hover:text-primary" />
                      Tasks
                      {pendingCount > 0 && (
                        <span className="ml-auto text-[9px] font-black bg-primary text-white rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1">
                          {pendingCount}
                        </span>
                      )}
                    </button>
                  </motion.li>
                </motion.ul>
              </nav>

              <div className="mt-auto pt-4 border-t border-border/50">
                <button
                  onClick={() => setIsProfileOpen(true)}
                  className="w-full flex items-center justify-between p-3 rounded-2xl bg-muted/10 border border-border/40 group active:bg-muted/20 transition-all"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 bg-primary text-white rounded-xl flex items-center justify-center shrink-0 shadow-lg shadow-primary/10">
                      <span className="font-bold text-sm">{profile?.name?.[0]?.toUpperCase() || 'U'}</span>
                    </div>
                    <div className="min-w-0 text-left">
                      <p className="font-bold text-foreground truncate text-[13px] leading-none mb-1.5">{profile?.name || 'User'}</p>
                      <div className="flex items-center gap-1.5">
                        <span className="flex h-1.5 w-1.5 rounded-full bg-primary" />
                        <span className="text-[9px] font-bold text-muted-foreground/80 uppercase tracking-widest">{profile?.role || 'Employee'}</span>
                      </div>
                    </div>
                  </div>
                  <ChevronRight size={14} className="text-muted-foreground opacity-50" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Desktop Sidebar */}
      <div className="hidden md:flex flex-col fixed top-0 left-0 h-full w-64 bg-card/40 backdrop-blur-2xl border-r border-border transition-all duration-500 z-40">
        {/* Header Section */}
        <div className="p-7">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-chart-2 shadow-lg shadow-primary/20 transition-transform hover:scale-105 duration-300">
                <Zap size={18} className="text-white fill-white/10" />
              </div>
              <span className="text-lg font-bold tracking-tighter text-foreground">TimeLog</span>
            </div>
            <AnimatedThemeToggle />
          </div>
        </div>

        {/* Navigation Section */}
        <nav className="flex-1 px-4 overflow-y-auto space-y-4 py-2">
          <motion.ul
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="space-y-0.5"
          >
            <NavItem icon={Clock} label="Daily Log" to="/daily" />
            <NavItem icon={CalendarDays} label="Calendar" to="/calendar" />
            {/* Admin-only view */}
            {profile?.role === 'admin' && (
              <>
                <NavItem icon={Zap} label="Team Dashboard" to="/admin" />
                <NavItem icon={Users} label="User Directory" to="/admin-users" />
                <NavItem icon={FileBarChart2} label="Global Reports" to="/manager-reports" />
              </>
            )}

            {/* Manager-only view */}
            {profile?.role === 'manager' && (
              <>
                <NavItem icon={Users} label="Team Overview" to="/admin" />
                <NavItem icon={FileBarChart2} label="Team Reports" to="/manager-reports" />
              </>
            )}
            <NavItem icon={Calendar} label="Weekly View" to="/weekly" />
            <NavItem icon={BarChart2} label="Reports" to="/reports" />
            <NavItem icon={BookOpen} label="Learning" to="/learning" />
            <NavItem icon={Settings} label="Settings" to="/settings" />
            {/* Tasks button */}
            <motion.li variants={itemVariants} className="mb-1 relative px-2">
              <button
                onClick={() => setIsTodoOpen(true)}
                className="flex gap-3 font-medium text-sm items-center w-full py-2 px-3 rounded-xl transition-all duration-200 outline-none group relative text-muted-foreground/80 hover:bg-muted/50 hover:text-foreground"
              >
                <ListTodo className="h-4.5 w-4.5 transition-colors group-hover:text-primary" />
                Tasks
                {pendingCount > 0 && (
                  <span className="ml-auto text-[9px] font-black bg-primary text-white rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1">
                    {pendingCount}
                  </span>
                )}
              </button>
            </motion.li>
          </motion.ul>

          <div className="px-3 pt-4 border-t border-border/10">
            <p className="text-[11px] font-bold text-muted-foreground/60 uppercase tracking-[0.2em] mb-4">Connectivity</p>
            <ul className="space-y-0.5">
              <StatusItem icon={Zap} label="Jira Connection" connected={!!jira?.connected} />
              <StatusItem icon={GitPullRequest} label="Bitbucket Connection" connected={!!bitbucket?.connected} />
            </ul>
          </div>
        </nav>

        {/* Integrated Bottom Section (Trigger for Drawer) */}
        <div className="p-4 mt-auto">
          <button
            onClick={() => setIsProfileOpen(true)}
            className="w-full flex items-center justify-between bg-muted/20 p-3 rounded-2xl border border-border/40 group hover:bg-muted/40 hover:border-primary/20 transition-all duration-300"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 bg-primary text-white rounded-xl flex items-center justify-center shrink-0 shadow-lg shadow-primary/10 group-hover:scale-105 transition-transform duration-300">
                <span className="font-extrabold text-sm">{profile?.name?.[0]?.toUpperCase() || 'U'}</span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-foreground truncate text-[13px] leading-none mb-1.5">{profile?.name || 'User'}</p>
                <div className="flex items-center gap-1.5">
                  <span className="flex h-1.5 w-1.5 rounded-full bg-primary" />
                  <span className="text-[9px] font-bold text-muted-foreground/80 uppercase tracking-widest">{profile?.role || 'Employee'}</span>
                </div>
              </div>
            </div>
            <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-background/50 border border-border/40 opacity-40 group-hover:opacity-100 transition-all group-hover:bg-primary/10 group-hover:text-primary">
              <ChevronRight size={12} className="transition-transform group-hover:translate-x-0.5" />
            </div>
          </button>
        </div>
      </div>

      {/* Profile Side Drawer Overlay */}
      <AnimatePresence>
        {isProfileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsProfileOpen(false)}
            className="fixed inset-0 bg-background/80 backdrop-blur-md z-[60]"
          />
        )}
      </AnimatePresence>

      {/* Profile Side Drawer */}
      <AnimatePresence>
        {isProfileOpen && (
          <motion.div
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{ x: "-100%" }}
            transition={{ type: "spring", damping: 25, stiffness: 200 }}
            className="fixed inset-y-0 left-0 w-full max-w-sm bg-card border-r border-border shadow-3xl z-[70] p-8 flex flex-col"
          >
            <div className="flex items-center justify-between mb-12">
              <h2 className="text-2xl font-bold tracking-tighter">Your Profile</h2>
              <button
                onClick={() => setIsProfileOpen(false)}
                className="p-2 hover:bg-muted rounded-xl transition-colors"
                title="Close Drawer"
              >
                <XIcon />
              </button>
            </div>

            <div className="mb-12 flex items-center gap-6 p-6 rounded-3xl bg-primary/5 border border-primary/10">
              <div className="w-16 h-16 bg-primary text-white rounded-2xl flex items-center justify-center text-2xl font-extrabold shadow-xl shadow-primary/20">
                {profile?.name?.[0]?.toUpperCase() || 'U'}
              </div>
              <div className="min-w-0">
                <p className="text-xl font-bold text-foreground truncate mb-1">{profile?.name || 'User'}</p>
                <p className="text-xs text-muted-foreground font-medium uppercase tracking-widest">{profile?.email || 'user@example.com'}</p>
              </div>
            </div>

            <div className="space-y-4 flex-1">
              <p className="text-[10px] font-bold text-muted-foreground/30 uppercase tracking-[0.3em] mb-4 ml-2">Quick Actions</p>
              <DrawerItem
                icon={Settings}
                label="General Settings"
                description="Targets, notifications & keybinds"
                onClick={() => {
                  navigate('/settings');
                  setIsProfileOpen(false);
                }}
              />
              <DrawerItem
                icon={Zap}
                label="Integration Health"
                description="Status & Sync Management"
                onClick={() => {
                  navigate('/settings');
                  setIsProfileOpen(false);
                }}
              />
            </div>

            <div className="mt-auto pt-8 border-t border-border/50">
              <DrawerItem
                icon={LogOut}
                label="Sign Out"
                description="Securely exit your session"
                variant="destructive"
                onClick={handleSignOut}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex-1 ml-0 md:ml-64 flex flex-col min-h-screen overflow-x-hidden relative z-10">
        {/* Top bar for mobile toggle */}
        <div className="p-4 bg-card/60 border-b border-border md:hidden flex justify-between items-center backdrop-blur-2xl sticky top-0 z-[30]">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary shadow-lg shadow-primary/20">
              <Zap size={16} className="text-white fill-white/10" />
            </div>
            <span className="text-base font-bold tracking-tighter text-foreground">TimeLog</span>
          </div>
          <AnimatedMenuToggle toggle={toggleSidebar} isOpen={isOpen} />
        </div>

        <main className="flex-1 p-6 sm:p-8 lg:p-12 min-h-screen">
          <div className="mx-auto max-w-6xl">
            <AnimatePresence mode="wait">
              <motion.div
                key={window.location.pathname}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3, ease: "easeOut" }}
              >
                {children}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>

        {/* Floating Tasks FAB (visible on all pages) */}
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => setIsTodoOpen(true)}
          className="fixed bottom-6 right-6 z-[70] w-12 h-12 bg-primary text-white rounded-2xl shadow-xl shadow-primary/30 flex items-center justify-center hover:bg-primary/90 transition-colors md:hidden"
        >
          <ListTodo size={20} />
          {pendingCount > 0 && (
            <span className="absolute -top-1.5 -right-1.5 text-[9px] font-black bg-rose-500 text-white rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1">
              {pendingCount}
            </span>
          )}
        </motion.button>
      </div>

      {/* Todo Panel */}
      <TodoPanel isOpen={isTodoOpen} onClose={() => setIsTodoOpen(false)} />
    </div>
  );
};

export { SidebarLayout };
