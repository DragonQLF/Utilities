"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DesktopOnly } from "@/components/DesktopOnly";
import { safeTauriInvoke } from "@/lib/cross-platform";

interface MenuItem {
  id: string;
  label: string;
  icon: string;
  path?: string;
  submenu?: MenuItem[];
}

const menuItems: MenuItem[] = [
  { id: "dashboard", label: "Dashboard", icon: "🏠", path: "/" },
  { id: "clipboard", label: "Clipboard Manager", icon: "📋", path: "/clipboard" },
  {
    id: "media",
    label: "Media Tools",
    icon: "🎨",
    submenu: [
      { id: "media-all", label: "All Media Formats", icon: "🎬", path: "/media" },
      { id: "media-image", label: "Image Converter", icon: "🖼️", path: "/media/image" },
      { id: "media-video", label: "Video Converter", icon: "🎥", path: "/media/video" },
    ],
  },
  {
    id: "downloader",
    label: "Downloaders",
    icon: "⬇️",
    submenu: [
      { id: "dl-all", label: "All Platforms", icon: "📦", path: "/downloader" },
      { id: "dl-youtube", label: "YouTube", icon: "▶️", path: "/downloader/youtube" },
      { id: "dl-instagram", label: "Instagram", icon: "📷", path: "/downloader/instagram" },
      { id: "dl-tiktok", label: "TikTok", icon: "🎵", path: "/downloader/tiktok" },
    ],
  },
  {
    id: "settings",
    label: "Settings",
    icon: "⚙️",
    submenu: [
      { id: "set-general", label: "General", icon: "⚙️", path: "/settings/general" },
      { id: "set-phone", label: "Phone Sync", icon: "📱", path: "/settings/phone" },
      { id: "set-advanced", label: "Advanced", icon: "🔧", path: "/settings/advanced" },
    ],
  },
];

export default function TrayMenuPage() {
  return (
    <DesktopOnly showMessage={false}>
      <TrayMenuContent />
    </DesktopOnly>
  );
}

function TrayMenuContent() {
  const router = useRouter();
  const [expandedMenu, setExpandedMenu] = useState<string | null>(null);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    async function setupTrayWindow() {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      
      // Listen for blur event
      const trayWindow = getCurrentWindow();
      const unlisten = await trayWindow.onFocusChanged(async ({ payload: focused }) => {
        if (!focused && !isHovered) {
          setTimeout(async () => {
            await trayWindow.hide();
          }, 200);
        }
      });

      return unlisten;
    }

    let cleanup: (() => void) | undefined;
    setupTrayWindow().then(unlisten => {
      cleanup = unlisten;
    });

    return () => {
      if (cleanup) cleanup();
    };
  }, [isHovered]);

  const handleNavigate = async (path: string) => {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      
      await invoke("navigate_main_window", { path });
      const trayWindow = getCurrentWindow();
      await trayWindow.hide();
    } catch (error) {
      console.error("Navigation error:", error);
    }
  };

  const handleShowWindow = async () => {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      
      await invoke("show_main_window");
      const trayWindow = getCurrentWindow();
      await trayWindow.hide();
    } catch (error) {
      console.error("Show window error:", error);
    }
  };

  const handleHideWindow = async () => {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      
      await invoke("hide_main_window");
      const trayWindow = getCurrentWindow();
      await trayWindow.hide();
    } catch (error) {
      console.error("Hide window error:", error);
    }
  };

  const handleQuit = async () => {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("quit_app");
    } catch (error) {
      console.error("Quit error:", error);
    }
  };

  const toggleSubmenu = (menuId: string) => {
    setExpandedMenu(expandedMenu === menuId ? null : menuId);
  };

  return (
    <div
      className="w-full h-full bg-white dark:bg-gray-900 rounded-xl shadow-2xl overflow-hidden"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-3">
        <h2 className="text-white font-semibold text-sm">Windows Utility Dashboard</h2>
      </div>

      {/* Window Controls */}
      <div className="border-b border-gray-200 dark:border-gray-700">
        <button
          onClick={handleShowWindow}
          className="w-full px-4 py-2.5 text-left hover:bg-gray-100 dark:hover:bg-gray-800 flex items-center gap-3 transition-colors"
        >
          <span className="text-lg">📂</span>
          <span className="text-sm text-gray-700 dark:text-gray-300">Show Window</span>
        </button>
        <button
          onClick={handleHideWindow}
          className="w-full px-4 py-2.5 text-left hover:bg-gray-100 dark:hover:bg-gray-800 flex items-center gap-3 transition-colors border-t border-gray-100 dark:border-gray-800"
        >
          <span className="text-lg">📁</span>
          <span className="text-sm text-gray-700 dark:text-gray-300">Hide Window</span>
        </button>
      </div>

      {/* Quick Navigation Header */}
      <div className="px-4 py-2 bg-gray-50 dark:bg-gray-800/50">
        <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
          Quick Navigation
        </p>
      </div>

      {/* Menu Items */}
      <div className="max-h-[350px] overflow-y-auto scrollbar-thin scrollbar-thumb-gray-300 dark:scrollbar-thumb-gray-600">
        {menuItems.map((item) => (
          <div key={item.id}>
            {item.submenu ? (
              <>
                <button
                  onClick={() => toggleSubmenu(item.id)}
                  className="w-full px-4 py-2.5 text-left hover:bg-gray-100 dark:hover:bg-gray-800 flex items-center justify-between transition-colors border-t border-gray-100 dark:border-gray-800"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-lg">{item.icon}</span>
                    <span className="text-sm text-gray-700 dark:text-gray-300">{item.label}</span>
                  </div>
                  <span className={`text-gray-400 transition-transform ${expandedMenu === item.id ? "rotate-90" : ""}`}>
                    ▶
                  </span>
                </button>
                {expandedMenu === item.id && (
                  <div className="bg-gray-50 dark:bg-gray-800/50">
                    {item.submenu.map((subItem) => (
                      <button
                        key={subItem.id}
                        onClick={() => subItem.path && handleNavigate(subItem.path)}
                        className="w-full px-4 py-2 pl-12 text-left hover:bg-gray-200 dark:hover:bg-gray-700 flex items-center gap-3 transition-colors"
                      >
                        <span className="text-base">{subItem.icon}</span>
                        <span className="text-sm text-gray-600 dark:text-gray-400">{subItem.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <button
                onClick={() => item.path && handleNavigate(item.path)}
                className="w-full px-4 py-2.5 text-left hover:bg-gray-100 dark:hover:bg-gray-800 flex items-center gap-3 transition-colors border-t border-gray-100 dark:border-gray-800"
              >
                <span className="text-lg">{item.icon}</span>
                <span className="text-sm text-gray-700 dark:text-gray-300">{item.label}</span>
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Footer - Quit */}
      <div className="border-t border-gray-200 dark:border-gray-700">
        <button
          onClick={handleQuit}
          className="w-full px-4 py-2.5 text-left hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center gap-3 transition-colors text-red-600 dark:text-red-400"
        >
          <span className="text-lg">❌</span>
          <span className="text-sm font-medium">Quit Application</span>
        </button>
      </div>

          </div>
  );
}
