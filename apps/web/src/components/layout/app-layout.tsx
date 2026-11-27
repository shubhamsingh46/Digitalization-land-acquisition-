import { Activity, Bell, Layers3, LockKeyhole, LogOut, Menu, Moon, Settings2, Sun, X } from "lucide-react";
import { useEffect, useState } from "react";
import { io } from "socket.io-client";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { toast, Toaster } from "sonner";
import { useTheme } from "@/components/use-theme";
import { Button } from "@/components/ui/button";
import { ROLE_LABELS } from "@/features/auth/auth.types";
import { useAuth } from "@/features/auth/use-auth";
import { navigationItemsForRole } from "./navigation";

const routeLabels: Record<string, string> = {
  projects: "Acquisition projects",
  parcels: "Land parcels",
  map: "GIS land map",
  landowners: "Landowners",
  "workflow/pending": "Pending approvals",
  notifications: "Notifications",
  compensation: "Compensation",
  resettlement: "Rehabilitation & R&R",
  documents: "Documents",
  analytics: "Analytics & reports",
  settings: "My profile",
  "account/password": "Password & security",
  "admin/users": "User access",
  "admin/roles": "Roles & permissions",
  "admin/audit": "Workflow audit",
  "admin/settings": "System settings",
  "my-land": "My land",
};

function SideNavigation({ onNavigate }: { onNavigate: () => void }) {
  const { state, logout } = useAuth();
  const navigate = useNavigate();
  const user = state.status === "authenticated" ? state.user : null;
  const visibleNavGroups = user ? navigationItemsForRole(user.role) : [];

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
    onNavigate();
  }

  return (
    <>
      <NavLink to="/" className="brand" onClick={onNavigate}>
        <span className="brand-mark">
          <Layers3 size={19} strokeWidth={2.1} />
        </span>
        <span className="brand-copy">
          <strong>
            LAND<span>OS</span>
          </strong>
          <small>ACQUISITION PLATFORM</small>
        </span>
      </NavLink>

      <div className="workspace-switcher">
        <div className="workspace-monogram">OD</div>
        <div className="workspace-copy">
          <span>Odisha Prototype</span>
          <small>DEMO environment</small>
        </div>
      </div>

      <nav className="side-nav" aria-label="Main navigation">
        {visibleNavGroups.map((group) => (
          <div className="nav-group" key={group.label}>
            <p className="nav-label">{group.label}</p>
            {group.items.map(({ label, to, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/"}
                onClick={onNavigate}
                className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
              >
                <Icon size={17} strokeWidth={1.8} />
                <span>{label}</span>
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <div className="sidebar-status">
          <strong>DEMONSTRATION ENVIRONMENT</strong>
        </div>
        <NavLink
          to="/settings"
          onClick={onNavigate}
          className={({ isActive }) => `nav-link nav-utility${isActive ? " active" : ""}`}
        >
          <Settings2 size={17} />
          <span>My profile</span>
        </NavLink>
        <NavLink
          to="/account/password"
          onClick={onNavigate}
          className={({ isActive }) => `nav-link nav-utility${isActive ? " active" : ""}`}
        >
          <LockKeyhole size={17} />
          <span>Password &amp; security</span>
        </NavLink>
        <div className="profile-card">
          <div className="avatar avatar-initials">{user?.displayName.slice(0, 2).toUpperCase() ?? "U"}</div>
          <div className="profile-copy">
            <strong>{user?.displayName ?? "Account"}</strong>
            <span>{user ? ROLE_LABELS[user.role] : "Signed in"}</span>
          </div>
          <button
            className="logout-control"
            type="button"
            onClick={() => void handleLogout()}
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </>
  );
}

export function AppLayout() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { state } = useAuth();
  const currentUser = state.status === "authenticated" ? state.user : null;
  const { theme, toggleTheme } = useTheme();
  const pathKey = pathname.replace(/^\//, "");
  const currentSection = routeLabels[pathKey] ?? routeLabels[pathKey.split("/")[0] ?? ""] ?? "Overview";

  useEffect(() => {
    if (!currentUser) return;
    const socket = io({ withCredentials: true, transports: ["websocket", "polling"] });
    socket.on("notification:new", (notification: { title?: string; message?: string }) => {
      toast.info(notification.title ?? "New notification", { description: notification.message });
      window.dispatchEvent(new Event("notifications:new"));
    });
    return () => {
      socket.disconnect();
    };
  }, [currentUser]);

  return (
    <div className="app-frame">
      <aside className="sidebar">
        <SideNavigation onNavigate={() => setMobileNavOpen(false)} />
      </aside>
      {mobileNavOpen && (
        <button
          className="mobile-backdrop"
          aria-label="Close navigation"
          onClick={() => setMobileNavOpen(false)}
        />
      )}
      <aside className={`mobile-sidebar${mobileNavOpen ? " open" : ""}`} aria-label="Mobile navigation">
        <Button
          className="mobile-close"
          variant="ghost"
          size="icon"
          aria-label="Close navigation"
          onClick={() => setMobileNavOpen(false)}
        >
          <X size={19} />
        </Button>
        <SideNavigation onNavigate={() => setMobileNavOpen(false)} />
      </aside>

      <div className="main-column">
        <header className="topbar">
          <div className="topbar-left">
            <Button
              className="mobile-menu"
              variant="ghost"
              size="icon"
              aria-label="Open navigation"
              onClick={() => setMobileNavOpen(true)}
            >
              <Menu size={20} />
            </Button>
            <div className="breadcrumbs">
              <span>Workspace</span>
              <span className="crumb-separator">/</span>
              <strong>{currentSection}</strong>
            </div>
          </div>
          <div className="topbar-actions">
            <div className="topbar-divider" />
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
              onClick={toggleTheme}
            >
              {theme === "light" ? <Moon size={18} /> : <Sun size={18} />}
            </Button>
            {currentUser && (
              <Button
                className="notification-button"
                variant="ghost"
                size="icon"
                aria-label="Notifications"
                onClick={() => navigate("/notifications")}
              >
                <Bell size={18} />
              </Button>
            )}
            <div className="topbar-date">
              <Activity size={15} />
              <span>DEMO workspace</span>
            </div>
          </div>
        </header>
        <main className="page-content">
          <Outlet />
        </main>
        <footer className="app-footer">
          <span>LANDOS · DEMONSTRATION ENVIRONMENT</span>
          <span>
            Odisha prototype <span className="footer-separator">•</span> v0.1
          </span>
        </footer>
      </div>
      <Toaster position="top-right" richColors closeButton />
    </div>
  );
}
