// app/admin/page.tsx
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import Link from "next/link";
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";

// ─── Types ────────────────────────────────────────────────
interface Stats { totalUsers: number; totalUploads: number; totalAnalyses: number; recentUsers: number; recentUploads: number; }
interface User { id: string; name: string; email: string; role: string; blocked: boolean; createdAt: string; _count: { uploads: number }; }
interface Upload { id: string; filename: string; url: string; size: number; mimeType: string; createdAt: string; user: { id: string; name: string; email: string }; result: { score: number; label: string; details: string } | null; }
interface GraphData { userGrowth: { date: string; count: number }[]; uploadGrowth: { date: string; count: number }[]; overallGrowth: { month: string; users: number; uploads: number }[]; scoreDistribution: { label: string; value: number; color: string }[]; }
interface Feedback { id: string; rating: number; accuracy: string; usability: string; feature: string; suggestion: string; recommend: boolean; createdAt: string; user: { id: string; name: string; email: string }; }
interface FeedbackData { feedbacks: Feedback[]; stats: { total: number; avgRating: string; recommendCount: number; recommendPercent: number }; }

type Tab = "overview" | "users" | "uploads" | "feedback";

function formatDate(d: string) { return new Date(d).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }); }
function formatBytes(b: number) { if (b < 1024) return `${b} B`; if (b < 1024*1024) return `${(b/1024).toFixed(1)} KB`; return `${(b/(1024*1024)).toFixed(1)} MB`; }

function StatCard({ label, value, sub, icon }: { label: string; value: number | string; sub?: string; icon: React.ReactNode }) {
  return (
    <div className="glass-card p-6 flex items-start gap-4">
      <div className="w-12 h-12 rounded-xl border border-fortify-accent/20 bg-fortify-accent/5 flex items-center justify-center flex-shrink-0">{icon}</div>
      <div>
        <p className="font-mono text-xs text-fortify-muted uppercase tracking-wider mb-1">{label}</p>
        <p className="font-display text-3xl font-bold text-fortify-text">{value}</p>
        {sub && <p className="font-body text-xs text-fortify-success mt-1">{sub}</p>}
      </div>
    </div>
  );
}

function CustomTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-[#0d1117] border border-[#1e3a5f] rounded-lg px-4 py-2 shadow-xl">
      <p className="font-mono text-xs text-[#00e5ff] mb-1">{label}</p>
      {payload.map((p: any) => <p key={p.name} className="font-mono text-sm font-bold" style={{ color: p.color }}>{p.name}: {p.value}</p>)}
    </div>
  );
}

function Spinner() {
  return <div className="flex items-center justify-center h-60"><div className="w-8 h-8 border-2 border-fortify-accent/30 border-t-fortify-accent rounded-full animate-spin" /></div>;
}

function ChartCard({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="glass-card p-6">
      <h3 className="font-mono text-sm text-fortify-muted uppercase tracking-wider mb-1">{title}</h3>
      <p className="font-body text-xs text-fortify-muted mb-6">{subtitle}</p>
      {children}
    </div>
  );
}

function StarDisplay({ rating }: { rating: number }) {
  return (
    <div className="flex gap-0.5">
      {[1,2,3,4,5].map((s) => <span key={s} className={s <= rating ? "text-yellow-400" : "text-fortify-border"}>★</span>)}
    </div>
  );
}
// ─── Confirm Modal ────────────────────────────────────────
function ConfirmModal({
  isOpen,
  title,
  message,
  confirmLabel,
  confirmDanger,
  onConfirm,
  onCancel,
}: {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  confirmDanger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-fortify-bg/80 backdrop-blur-sm"
        onClick={onCancel}
      />
      <div className="relative w-full max-w-md glass-card overflow-hidden">
        <div className="p-6 pb-4 border-b border-fortify-border/50">
          <div className="flex items-center gap-3">
            <div className={`w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 ${
              confirmDanger
                ? "bg-fortify-danger/15 border border-fortify-danger/30"
                : "bg-fortify-warning/15 border border-fortify-warning/30"
            }`}>
              <svg
                className={`w-5 h-5 ${confirmDanger ? "text-fortify-danger" : "text-fortify-warning"}`}
                viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
                <path d="M12 9v4M12 17h.01"/>
              </svg>
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-fortify-text">{title}</h3>
              <p className="font-mono text-xs text-fortify-muted mt-0.5">This action cannot be undone</p>
            </div>
          </div>
        </div>
        <div className="p-6">
          <p className="font-body text-sm text-fortify-text/80 leading-relaxed">{message}</p>
        </div>
        <div className="flex items-center gap-3 p-6 pt-2">
          <button
            onClick={onCancel}
            className="flex-1 btn-ghost !py-2.5 !text-sm">
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className={`flex-1 py-2.5 rounded-lg font-display font-semibold text-sm uppercase tracking-wider border transition-all duration-200 ${
              confirmDanger
                ? "bg-fortify-danger/15 border-fortify-danger/40 text-fortify-danger hover:bg-fortify-danger/25"
                : "bg-fortify-warning/15 border-fortify-warning/40 text-fortify-warning hover:bg-fortify-warning/25"
            }`}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
const axisStyle = { fill: "#6b7f99", fontSize: 11, fontFamily: "monospace" };
const gridStyle = { strokeDasharray: "3 3", stroke: "#1a2332" };

export default function AdminDashboard() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [stats, setStats] = useState<Stats | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [graphs, setGraphs] = useState<GraphData | null>(null);
  const [feedbackData, setFeedbackData] = useState<FeedbackData | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [confirmModal, setConfirmModal] = useState<{
    open: boolean;
    title: string;
    message: string;
    confirmLabel: string;
    confirmDanger: boolean;
    onConfirm: () => void;
  }>({ open: false, title: "", message: "", confirmLabel: "", confirmDanger: true, onConfirm: () => {} });

  const closeConfirm = () => setConfirmModal(p => ({ ...p, open: false }));

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
    } catch {
      toast.error("Logout failed. Please try again.");
    }
  };
  useEffect(() => { fetchStats(); fetchGraphs(); }, []);
  useEffect(() => {
    if (activeTab === "users" && users.length === 0) fetchUsers();
    if (activeTab === "uploads" && uploads.length === 0) fetchUploads();
    if (activeTab === "feedback" && !feedbackData) fetchFeedback();
  }, [activeTab]);

  async function fetchStats() { setLoading(true); try { const res = await fetch("/api/admin/stats"); if (!res.ok) throw new Error(); setStats(await res.json()); } catch { toast.error("Failed to load stats"); router.push("/login"); } finally { setLoading(false); } }
  async function fetchUsers() { setLoading(true); try { const res = await fetch("/api/admin/users"); if (!res.ok) throw new Error(); setUsers((await res.json()).users); } catch { toast.error("Failed to load users"); } finally { setLoading(false); } }
  async function fetchUploads() { setLoading(true); try { const res = await fetch("/api/admin/uploads"); if (!res.ok) throw new Error(); setUploads((await res.json()).uploads); } catch { toast.error("Failed to load uploads"); } finally { setLoading(false); } }
  async function fetchGraphs() { setLoading(true); try { const res = await fetch("/api/admin/graphs"); if (!res.ok) throw new Error(); setGraphs(await res.json()); } catch { toast.error("Failed to load graphs"); } finally { setLoading(false); } }
  async function fetchFeedback() { setLoading(true); try { const res = await fetch("/api/feedback"); if (!res.ok) throw new Error(); setFeedbackData(await res.json()); } catch { toast.error("Failed to load feedback"); } finally { setLoading(false); } }

  // ─── Delete user ──────────────────────────────────────
  async function handleDeleteUser(userId: string, name: string) {
    setConfirmModal({
      open: true,
      title: "Delete User",
      message: `Are you sure you want to permanently delete "${name}"? All their uploads and analysis data will be lost.`,
      confirmLabel: "Delete",
      confirmDanger: true,
      onConfirm: async () => {
        closeConfirm();
        try {
      const res = await fetch("/api/admin/users", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId }) });
      if (!res.ok) throw new Error();
      setUsers((p) => p.filter((u) => u.id !== userId));
      toast.success(`User "${name}" deleted`);
        } catch { toast.error("Failed to delete user"); }
      },
    });
  }

  // ─── Block / Unblock user ─────────────────────────────
  async function handleBlockUser(userId: string, name: string, currentlyBlocked: boolean) {
    const action = currentlyBlocked ? "unblock" : "block";
    setConfirmModal({
      open: true,
      title: currentlyBlocked ? "Unblock User" : "Block User",
      message: `Are you sure you want to ${action} "${name}"? ${currentlyBlocked ? "They will regain access to the platform." : "They will lose access to the platform."}`,
      confirmLabel: currentlyBlocked ? "Unblock" : "Block",
      confirmDanger: !currentlyBlocked,
      onConfirm: async () => {
        closeConfirm();
        try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, blocked: !currentlyBlocked }),
      });
      if (!res.ok) throw new Error();
      setUsers((prev) => prev.map((u) => u.id === userId ? { ...u, blocked: !currentlyBlocked } : u));
      toast.success(`User "${name}" ${action}ed successfully`);
        } catch { toast.error(`Failed to ${action} user`); }
      },
    });
  }

  async function handleDeleteUpload(uploadId: string, filename: string) {
    setConfirmModal({
      open: true,
      title: "Delete Upload",
      message: `Are you sure you want to delete "${filename}"? The image and its analysis result will be permanently removed.`,
      confirmLabel: "Delete",
      confirmDanger: true,
      onConfirm: async () => {
        closeConfirm();
        try {
      const res = await fetch("/api/admin/uploads", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ uploadId }) });
      if (!res.ok) throw new Error();
      setUploads((p) => p.filter((u) => u.id !== uploadId));
      toast.success("Upload deleted");
        } catch { toast.error("Failed to delete upload"); }
      },
    });
  }
  const filteredUsers = users.filter((u) => u.name.toLowerCase().includes(searchQuery.toLowerCase()) || u.email.toLowerCase().includes(searchQuery.toLowerCase()));
  const filteredUploads = uploads.filter((u) => u.filename.toLowerCase().includes(searchQuery.toLowerCase()) || u.user.email.toLowerCase().includes(searchQuery.toLowerCase()));
  const filteredFeedback = feedbackData?.feedbacks.filter((f) => f.user.name.toLowerCase().includes(searchQuery.toLowerCase()) || f.user.email.toLowerCase().includes(searchQuery.toLowerCase())) ?? [];

  return (
   <div className="min-h-screen relative">
      <div className="absolute inset-0 grid-bg" />

      <ConfirmModal
        isOpen={confirmModal.open}
        title={confirmModal.title}
        message={confirmModal.message}
        confirmLabel={confirmModal.confirmLabel}
        confirmDanger={confirmModal.confirmDanger}
        onConfirm={confirmModal.onConfirm}
        onCancel={closeConfirm}
      />
      <div className="absolute inset-0 bg-radial-glow" />
      <div className="relative z-10 max-w-7xl mx-auto px-4 py-8">

        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <Link href="/" className="inline-block mb-2">
              <h1 className="font-display text-2xl font-bold tracking-wider"><span className="text-fortify-text">FORTIFY</span><span className="text-gradient">AI</span></h1>
            </Link>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-fortify-accent/10 text-fortify-accent border border-fortify-accent/20">ADMIN</span>
              <h2 className="font-body text-fortify-muted text-sm">Control Panel</h2>
            </div>
          </div>
          <div className="flex items-center gap-3">
  <Link
    href="/"
    className="font-mono text-xs text-fortify-muted hover:text-fortify-accent transition-colors border border-fortify-border hover:border-fortify-accent/40 px-4 py-2 rounded-lg">
    ← Back to App
  </Link>
  <button
    onClick={handleLogout}
    className="font-mono text-xs text-fortify-danger hover:text-red-400 border border-fortify-danger/20 hover:border-red-400/40 hover:bg-fortify-danger/5 px-4 py-2 rounded-lg transition-all flex items-center gap-2">
    <svg
      className="w-3.5 h-3.5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2">
      <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/>
      <polyline points="16 17 21 12 16 7"/>
      <line x1="21" y1="12" x2="9" y2="12"/>
    </svg>
    Logout
  </button>
</div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1 mb-6 border border-fortify-border rounded-xl p-1 w-fit bg-fortify-surface/50">
         {(["overview","users","uploads","feedback"] as Tab[]).map((tab) => (
            <button key={tab} onClick={() => { setActiveTab(tab); setSearchQuery(""); }}
              className={`px-5 py-2 rounded-lg font-mono text-xs uppercase tracking-wider transition-all duration-200 ${activeTab === tab ? "bg-fortify-accent/15 text-fortify-accent border border-fortify-accent/30" : "text-fortify-muted hover:text-fortify-text"}`}>
              {tab}
              {tab === "feedback" && feedbackData && feedbackData.stats.total > 0 && (
                <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-fortify-accent/20 text-fortify-accent text-[10px]">{feedbackData.stats.total}</span>
              )}
            </button>
          ))}
        </div>

       {/* ── OVERVIEW ── */}
{activeTab === "overview" && (
  loading || !stats ? <Spinner /> : (
    <div className="space-y-6">

      {/* Stat cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard label="Total Users" value={stats.totalUsers} sub={`+${stats.recentUsers} this week`}
          icon={<svg className="w-6 h-6 text-fortify-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a4 4 0 00-4-4h-1M9 20H4v-2a4 4 0 014-4h1m4-4a4 4 0 100-8 4 4 0 000 8z" /></svg>} />
        <StatCard label="Total Uploads" value={stats.totalUploads} sub={`+${stats.recentUploads} this week`}
          icon={<svg className="w-6 h-6 text-fortify-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" /></svg>} />
        <StatCard label="Analyses Run" value={stats.totalAnalyses}
          icon={<svg className="w-6 h-6 text-fortify-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>} />
      </div>

      {/* Quick Actions — no graphs button */}
      <div className="glass-card p-6">
        <h3 className="font-mono text-sm text-fortify-muted uppercase tracking-wider mb-4">Quick Actions</h3>
        <div className="flex flex-wrap gap-3">
          {(["users","uploads","feedback"] as Tab[]).map((t) => (
            <button key={t} onClick={() => setActiveTab(t)}
              className="font-mono text-sm border border-fortify-border hover:border-fortify-accent/40 text-fortify-muted hover:text-fortify-accent px-4 py-2 rounded-lg transition-all">
              {t === "users" ? "View Users" : t === "uploads" ? "View Uploads" : "View Feedback"}
            </button>
          ))}
        </div>
      </div>

      {/* Charts — inline in overview */}
      {!graphs ? <Spinner /> : (
        <div className="space-y-6">
          <ChartCard title="Overall App Growth" subtitle="Cumulative total users and uploads since the app launched">
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={graphs.overallGrowth} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid {...gridStyle} />
                <XAxis dataKey="month" tick={axisStyle} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={axisStyle} axisLine={false} tickLine={false} />
                <Tooltip content={<CustomTooltip />} />
                <Legend formatter={(v) => <span style={{ color: "#6b7f99", fontSize: "12px", fontFamily: "monospace" }}>{v}</span>} />
                <Line type="monotone" dataKey="users" stroke="#00e5ff" strokeWidth={2.5} dot={{ fill: "#00e5ff", r: 4, strokeWidth: 0 }} name="Total Users" />
                <Line type="monotone" dataKey="uploads" stroke="#00ff88" strokeWidth={2.5} dot={{ fill: "#00ff88", r: 4, strokeWidth: 0 }} name="Total Uploads" />
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <ChartCard title="User Growth — Last 7 Days" subtitle="New users registered each day this week">
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={graphs.userGrowth} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                  <CartesianGrid {...gridStyle} />
                  <XAxis dataKey="date" tick={axisStyle} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={axisStyle} axisLine={false} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Line type="monotone" dataKey="count" stroke="#00e5ff" strokeWidth={2.5} dot={{ fill: "#00e5ff", r: 4, strokeWidth: 0 }} name="New Users" />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Upload Activity — Last 7 Days" subtitle="Images uploaded each day this week">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={graphs.uploadGrowth} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                  <CartesianGrid {...gridStyle} />
                  <XAxis dataKey="date" tick={axisStyle} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={axisStyle} axisLine={false} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="count" fill="#00e5ff" radius={[4,4,0,0]} name="Uploads" opacity={0.85} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          <ChartCard title="Analysis Score Distribution" subtitle="Breakdown of all analysis results by risk level">
            {graphs.scoreDistribution.every(d => d.value === 0) ? (
              <div className="flex items-center justify-center h-40 text-fortify-muted font-body text-sm">No analysis data yet</div>
            ) : (
              <div className="flex flex-col md:flex-row items-center gap-8">
                <ResponsiveContainer width="100%" height={260}>
                  <PieChart>
                    <Pie data={graphs.scoreDistribution} dataKey="value" nameKey="label" cx="50%" cy="50%" outerRadius={100} innerRadius={55} paddingAngle={3}>
                      {graphs.scoreDistribution.map((entry, i) => <Cell key={i} fill={entry.color} stroke="transparent" />)}
                    </Pie>
                    <Tooltip contentStyle={{ background: "#0d1117", border: "1px solid #1e3a5f", borderRadius: "8px", fontFamily: "monospace", fontSize: "12px" }} />
                    <Legend formatter={(v) => <span style={{ color: "#6b7f99", fontSize: "12px", fontFamily: "monospace" }}>{v}</span>} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="flex flex-col gap-4 min-w-[160px]">
                  {graphs.scoreDistribution.map((item) => (
                    <div key={item.label} className="flex items-center gap-3">
                      <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: item.color }} />
                      <div>
                        <p className="font-mono text-xs text-fortify-muted">{item.label}</p>
                        <p className="font-display text-xl font-bold text-fortify-text">{item.value}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </ChartCard>
        </div>
      )}

    </div>
  )
)}

        
        {/* ── USERS ── */}
        {activeTab === "users" && (
          <div className="glass-card overflow-hidden">
            <div className="p-4 border-b border-fortify-border flex items-center justify-between">
              <input type="text" placeholder="Search by name or email..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="input-field max-w-sm text-sm" />
              <div className="flex items-center gap-3 ml-4">
                <span className="font-mono text-xs text-fortify-muted">{filteredUsers.length} users</span>
                <span className="font-mono text-xs text-fortify-danger">{users.filter(u => u.blocked).length} blocked</span>
              </div>
            </div>
            {loading ? <Spinner /> : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-fortify-border">
                      {["Name","Email","Role","Uploads","Joined","Actions"].map(h => (
                        <th key={h} className="text-left font-mono text-xs text-fortify-muted uppercase tracking-wider px-4 py-3">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map((user) => (
                      <tr key={user.id} className={`border-b border-fortify-border/50 transition-colors ${user.blocked ? "bg-fortify-danger/[0.03]" : "hover:bg-fortify-accent/[0.02]"}`}>

                        {/* Name + blocked badge */}
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="font-body text-sm text-fortify-text">{user.name}</span>
                            {user.blocked && (
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-fortify-danger/10 text-fortify-danger border border-fortify-danger/20">BLOCKED</span>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3 font-mono text-xs text-fortify-muted">{user.email}</td>

                        {/* Role badge */}
                        <td className="px-4 py-3">
                          <span className={`text-xs font-mono px-2 py-0.5 rounded border ${user.role === "admin" ? "bg-fortify-accent/10 text-fortify-accent border-fortify-accent/30" : "bg-fortify-border/20 text-fortify-muted border-fortify-border/50"}`}>
                            {user.role}
                          </span>
                        </td>

                        <td className="px-4 py-3 font-mono text-sm text-fortify-muted">{user._count.uploads}</td>
                        <td className="px-4 py-3 font-mono text-xs text-fortify-muted">{formatDate(user.createdAt)}</td>

                        {/* Actions */}
                        <td className="px-4 py-3">
                          {user.role !== "admin" && (
                            <div className="flex items-center gap-2">
                              {/* Block / Unblock */}
                              <button
                                onClick={() => handleBlockUser(user.id, user.name, user.blocked)}
                                className={`text-xs font-mono px-3 py-1 rounded border transition-colors ${
                                  user.blocked
                                    ? "text-fortify-success border-fortify-success/20 hover:border-fortify-success/50 hover:bg-fortify-success/5"
                                    : "text-fortify-warning border-fortify-warning/20 hover:border-fortify-warning/50 hover:bg-fortify-warning/5"
                                }`}>
                                {user.blocked ? "✓ Unblock" : "⊘ Block"}
                              </button>
                              {/* Delete */}
                              <button
                                onClick={() => handleDeleteUser(user.id, user.name)}
                                className="text-xs font-mono text-fortify-danger hover:text-red-400 border border-fortify-danger/20 hover:border-red-400/40 hover:bg-fortify-danger/5 px-3 py-1 rounded transition-colors">
                                Delete
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                    {filteredUsers.length === 0 && (
                      <tr><td colSpan={6} className="text-center py-10 text-fortify-muted font-body text-sm">No users found</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ── UPLOADS ── */}
        {activeTab === "uploads" && (
          <div className="glass-card overflow-hidden">
            <div className="p-4 border-b border-fortify-border">
              <input type="text" placeholder="Search by filename or user email..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="input-field max-w-sm text-sm" />
            </div>
            {loading ? <Spinner /> : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead><tr className="border-b border-fortify-border">{["Filename","User","Size","Analysis","Date","Actions"].map(h => <th key={h} className="text-left font-mono text-xs text-fortify-muted uppercase tracking-wider px-4 py-3">{h}</th>)}</tr></thead>
                  <tbody>
                    {filteredUploads.map((upload) => (
                      <tr key={upload.id} className="border-b border-fortify-border/50 hover:bg-fortify-accent/[0.02] transition-colors">
                        <td className="px-4 py-3 font-mono text-xs text-fortify-text max-w-[200px] truncate">{upload.filename}</td>
                        <td className="px-4 py-3"><p className="font-body text-sm text-fortify-text">{upload.user.name}</p><p className="font-mono text-xs text-fortify-muted">{upload.user.email}</p></td>
                        <td className="px-4 py-3 font-mono text-xs text-fortify-muted">{formatBytes(upload.size)}</td>
                        <td className="px-4 py-3">{upload.result ? <span className={`text-xs font-mono px-2 py-0.5 rounded border ${upload.result.score >= 70 ? "bg-green-500/10 text-green-400 border-green-500/30" : upload.result.score >= 40 ? "bg-yellow-500/10 text-yellow-400 border-yellow-500/30" : "bg-red-500/10 text-red-400 border-red-500/30"}`}>{upload.result.label} ({upload.result.score})</span> : <span className="text-xs text-fortify-muted font-mono">—</span>}</td>
                        <td className="px-4 py-3 font-mono text-xs text-fortify-muted">{formatDate(upload.createdAt)}</td>
                        <td className="px-4 py-3 flex items-center gap-2">
                          <a href={upload.url} target="_blank" rel="noopener noreferrer" className="text-xs font-mono text-fortify-accent hover:underline">View</a>
                          <button onClick={() => handleDeleteUpload(upload.id, upload.filename)} className="text-xs font-mono text-fortify-danger hover:text-red-400 border border-fortify-danger/20 hover:border-red-400/40 px-3 py-1 rounded transition-colors">Delete</button>
                        </td>
                      </tr>
                    ))}
                    {filteredUploads.length === 0 && <tr><td colSpan={6} className="text-center py-10 text-fortify-muted font-body text-sm">No uploads found</td></tr>}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ── FEEDBACK ── */}
        {activeTab === "feedback" && (
          <div className="space-y-6">
            {loading || !feedbackData ? <Spinner /> : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <StatCard label="Total Responses" value={feedbackData.stats.total}
                    icon={<svg className="w-6 h-6 text-fortify-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>} />
                  <StatCard label="Average Rating" value={`${feedbackData.stats.avgRating} / 5`}
                    icon={<svg className="w-6 h-6 text-yellow-400" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" /></svg>} />
                  <StatCard label="Would Recommend" value={`${feedbackData.stats.recommendPercent}%`} sub={`${feedbackData.stats.recommendCount} of ${feedbackData.stats.total} users`}
                    icon={<svg className="w-6 h-6 text-fortify-success" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M14 10h4.764a2 2 0 011.789 2.894l-3.5 7A2 2 0 0115.263 21h-4.017c-.163 0-.326-.02-.485-.06L7 20m7-10V5a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.905a3.61 3.61 0 01-.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5" /></svg>} />
                </div>
                <div className="glass-card overflow-hidden">
                  <div className="p-4 border-b border-fortify-border flex items-center justify-between">
                    <input type="text" placeholder="Search by name or email..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="input-field max-w-sm text-sm" />
                    <span className="font-mono text-xs text-fortify-muted ml-4">{filteredFeedback.length} responses</span>
                  </div>
                  {filteredFeedback.length === 0 ? (
                    <div className="text-center py-16 text-fortify-muted font-body text-sm">No feedback submitted yet</div>
                  ) : (
                    <div className="divide-y divide-fortify-border/50">
                      {filteredFeedback.map((fb) => (
                        <div key={fb.id} className="p-5 hover:bg-fortify-accent/[0.02] transition-colors">
                          <div className="flex items-start justify-between mb-3">
                            <div>
                              <p className="font-body text-sm text-fortify-text font-medium">{fb.user.name}</p>
                              <p className="font-mono text-xs text-fortify-muted">{fb.user.email}</p>
                            </div>
                            <div className="text-right">
                              <StarDisplay rating={fb.rating} />
                              <p className="font-mono text-xs text-fortify-muted mt-1">{formatDate(fb.createdAt)}</p>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-2 mb-3">
                            <span className="text-xs font-mono px-2 py-1 rounded border bg-fortify-accent/5 text-fortify-accent border-fortify-accent/20">Accuracy: {fb.accuracy}</span>
                            <span className="text-xs font-mono px-2 py-1 rounded border bg-fortify-accent/5 text-fortify-accent border-fortify-accent/20">Usability: {fb.usability}</span>
                            <span className="text-xs font-mono px-2 py-1 rounded border bg-fortify-accent/5 text-fortify-accent border-fortify-accent/20">Top Feature: {fb.feature}</span>
                            <span className={`text-xs font-mono px-2 py-1 rounded border ${fb.recommend ? "bg-fortify-success/10 text-fortify-success border-fortify-success/20" : "bg-fortify-danger/10 text-fortify-danger border-fortify-danger/20"}`}>
                              {fb.recommend ? "👍 Recommends" : "👎 Doesn't recommend"}
                            </span>
                          </div>
                          <div className="rounded-lg bg-fortify-bg/50 border border-fortify-border/50 px-4 py-3">
                            <p className="font-mono text-xs text-fortify-muted uppercase tracking-wider mb-1">Suggestion</p>
                            <p className="font-body text-sm text-fortify-text">{fb.suggestion}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

      </div>
    </div>
  );
}
// bcdshibc 
//hello world