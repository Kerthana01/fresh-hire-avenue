import { useState, type ReactNode } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import {
  ArrowUpRight,
  Briefcase,
  FolderTree,
  LayoutDashboard,
  Mail,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Sun,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useTheme } from "@/lib/theme";

const navigation = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { to: "/admin/jobs", label: "Job Management", icon: Briefcase, exact: false },
  { to: "/admin/categories", label: "Categories", icon: FolderTree, exact: false },
  { to: "/admin/subscribers", label: "Subscribers", icon: Mail, exact: false },
] as const;

function Sidebar({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <a
        href="/"
        aria-label="Career Alerts home"
        className={`flex h-20 shrink-0 items-center border-b border-white/10 px-5 ${collapsed ? "justify-center" : ""}`}
      >
        {collapsed ? (
          <img src="/favicon.svg" alt="" width={32} height={32} />
        ) : (
          <img
            src="/brand/career-alerts-dark.png"
            alt=""
            width={720}
            height={129}
            className="h-auto w-[164px]"
          />
        )}
      </a>
      <nav aria-label="Admin navigation" className="flex-1 space-y-1 overflow-y-auto p-3">
        {!collapsed && (
          <p className="px-3 pb-3 pt-4 text-[10px] font-semibold tracking-[0.18em] text-slate-400">
            PUBLISHING WORKSPACE
          </p>
        )}
        {navigation.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            title={collapsed ? item.label : undefined}
            aria-label={item.label}
            onClick={onNavigate}
            activeOptions={{ exact: item.exact }}
            activeProps={{
              className: "bg-emerald-300/15 text-emerald-200 ring-1 ring-inset ring-emerald-200/15",
            }}
            className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-[13px] font-medium text-slate-300 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-200 ${collapsed ? "justify-center" : ""}`}
          >
            <item.icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            <span className={collapsed ? "sr-only" : ""}>{item.label}</span>
          </Link>
        ))}
      </nav>
      {!collapsed && (
        <div className="m-4 rounded-xl border border-white/10 bg-white/[0.035] p-4">
          <p className="text-xs font-medium text-emerald-200">A clearer publishing day.</p>
          <p className="mt-2 text-xs leading-5 text-slate-400">
            Manage listings, organise content and keep your readers informed.
          </p>
          <Link
            to="/admin/jobs/new"
            onClick={onNavigate}
            className="mt-3 flex items-center gap-2 text-xs font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Create a job
          </Link>
        </div>
      )}
      <div className={`border-t border-white/10 px-5 py-4 ${collapsed ? "text-center" : ""}`}>
        <a
          href="/"
          aria-label="View website"
          title={collapsed ? "View website" : undefined}
          className="inline-flex items-center gap-2 text-xs text-slate-300 hover:text-emerald-200"
        >
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          {!collapsed && "View website"}
        </a>
      </div>
    </div>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { theme, toggle } = useTheme();
  const { pathname } = useLocation();
  const section = pathname.includes("/jobs/new")
    ? "New job"
    : /^\/admin\/jobs\/[^/]+/.test(pathname)
      ? "Edit job"
      : (navigation.find((item) => item.to !== "/admin" && pathname.startsWith(item.to))?.label ??
        "Overview");
  return (
    <div
      className={`mx-auto grid max-w-[1600px] items-start gap-5 px-3 py-5 sm:px-6 lg:gap-7 lg:py-7 ${collapsed ? "lg:grid-cols-[76px_minmax(0,1fr)]" : "lg:grid-cols-[240px_minmax(0,1fr)]"}`}
    >
      <aside
        id="desktop-admin-sidebar"
        className="sticky top-28 hidden h-[calc(100dvh-8rem)] max-h-[900px] overflow-hidden rounded-2xl border border-white/10 bg-[#0b2338] shadow-sm lg:block"
      >
        <Sidebar collapsed={collapsed} />
      </aside>
      <div className="min-w-0">
        <div className="mb-6 flex min-h-12 items-center justify-between gap-3 border-b border-border pb-4">
          <div className="flex min-w-0 items-center gap-3">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="Open admin navigation"
                  className="lg:hidden"
                >
                  <Menu className="h-4 w-4" aria-hidden="true" />
                </Button>
              </SheetTrigger>
              <SheetContent
                side="left"
                className="w-[280px] border-white/10 bg-[#0b2338] p-0 text-white [&>button]:text-white"
              >
                <SheetTitle className="sr-only">Administration navigation</SheetTitle>
                <SheetDescription className="sr-only">
                  Manage jobs, categories and subscribers.
                </SheetDescription>
                <Sidebar onNavigate={() => setMobileOpen(false)} />
              </SheetContent>
            </Sheet>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={collapsed ? "Expand admin sidebar" : "Collapse admin sidebar"}
              aria-expanded={!collapsed}
              aria-controls="desktop-admin-sidebar"
              onClick={() => setCollapsed((value) => !value)}
              className="hidden lg:inline-flex"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </Button>
            <p className="truncate text-xs text-muted-foreground">
              <span className="hidden sm:inline">
                Workspace<span className="mx-2 text-border">/</span>
              </span>
              <span className="font-medium text-foreground">{section}</span>
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden rounded-full border border-primary/15 bg-secondary px-2.5 py-1 text-[10px] font-medium text-primary sm:inline">
              Administrator
            </span>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={
                theme === "dark" ? "Switch admin to light mode" : "Switch admin to dark mode"
              }
              onClick={toggle}
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
