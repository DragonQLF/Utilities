"use client";
import React, { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSidebar } from "../context/SidebarContext";
import SidebarWidget from "./SidebarWidget";
import SettingsModal from "../components/SettingsModal";
import { motion, PanInfo } from "framer-motion";
import {
  GridIcon,
  CopyIcon,
  VideoIcon,
  DownloadIcon,
  PlugInIcon,
  ChevronDownIcon,
  HorizontaLDots,
  PhoneIcon,
} from "../icons/index";

const SparklesIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
  </svg>
);

type NavItem = {
  name: string;
  icon: React.ReactNode;
  path?: string;
  subItems?: { name: string; path: string; pro?: boolean; new?: boolean }[];
};

const navItems: NavItem[] = [
  {
    icon: <GridIcon />,
    name: "Dashboard",
    path: "/",
  },
  {
    icon: <CopyIcon />,
    name: "Clipboard",
    path: "/clipboard",
  },
  {
    icon: <GridIcon />,
    name: "Files",
    path: "/files",
  },
  {
    icon: <VideoIcon />,
    name: "Media",
    subItems: [
      { name: "Image Converter", path: "/media/image", pro: false },
      { name: "Video Converter", path: "/media/video", pro: false },
      { name: "Document Converter", path: "/media/document", pro: false, new: true },
    ],
  },
  {
    icon: <DownloadIcon />,
    name: "Downloader",
    subItems: [
      { name: "YouTube", path: "/downloader/youtube", pro: false },
      { name: "TikTok", path: "/downloader/tiktok", pro: false },
      { name: "Instagram", path: "/downloader/instagram", pro: false },
    ],
  },
  ];

const othersItems: NavItem[] = [];

const AppSidebar: React.FC = () => {
  const { isExpanded, isMobileOpen, isHovered, setIsHovered } = useSidebar();
  const pathname = usePathname();

  const renderMenuItems = (
    navItems: NavItem[],
    menuType: "main" | "others"
  ) => (
    <ul className="flex flex-col gap-4">
      {navItems.map((nav, index) => (
        <li key={nav.name}>
          {nav.subItems ? (
            <button
              onClick={() => handleSubmenuToggle(index, menuType)}
              className={`menu-item group  ${
                openSubmenu?.type === menuType && openSubmenu?.index === index
                  ? "menu-item-active"
                  : "menu-item-inactive"
              } cursor-pointer ${
                !isExpanded
                  ? "lg:justify-center"
                  : "lg:justify-start"
              }`}
            >
              <span
                className={` ${
                  openSubmenu?.type === menuType && openSubmenu?.index === index
                    ? "menu-item-icon-active"
                    : "menu-item-icon-inactive"
                }`}
              >
                {nav.icon}
              </span>
              {(isExpanded || isMobileOpen) && (
                <span className={`menu-item-text`}>{nav.name}</span>
              )}
              {(isExpanded || isMobileOpen) && (
                <ChevronDownIcon
                  className={`ml-auto w-5 h-5 transition-transform duration-200  ${
                    openSubmenu?.type === menuType &&
                    openSubmenu?.index === index
                      ? "rotate-180 text-brand-500"
                      : ""
                  }`}
                />
              )}
            </button>
          ) : (
            nav.path && (
              <Link
                href={nav.path}
                className={`menu-item group ${
                  isActive(nav.path) ? "menu-item-active" : "menu-item-inactive"
                }`}
              >
                <span
                  className={`${
                    isActive(nav.path)
                      ? "menu-item-icon-active"
                      : "menu-item-icon-inactive"
                  }`}
                >
                  {nav.icon}
                </span>
                {(isExpanded || isMobileOpen) && (
                  <span className={`menu-item-text`}>{nav.name}</span>
                )}
              </Link>
            )
          )}
          {nav.subItems && (isExpanded || isMobileOpen) && (
            <div
              ref={(el) => {
                subMenuRefs.current[`${menuType}-${index}`] = el;
              }}
              className="overflow-hidden transition-all duration-300"
              style={{
                height:
                  openSubmenu?.type === menuType && openSubmenu?.index === index
                    ? `${subMenuHeight[`${menuType}-${index}`]}px`
                    : "0px",
              }}
            >
              <ul className="mt-2 space-y-1 ml-9">
                {nav.subItems.map((subItem) => (
                  <li key={subItem.name}>
                    <Link
                      href={subItem.path}
                      className={`menu-dropdown-item ${
                        isActive(subItem.path)
                          ? "menu-dropdown-item-active"
                          : "menu-dropdown-item-inactive"
                      }`}
                    >
                      {subItem.name}
                      <span className="flex items-center gap-1 ml-auto">
                        {subItem.new && (
                          <span
                            className={`ml-auto ${
                              isActive(subItem.path)
                                ? "menu-dropdown-badge-active"
                                : "menu-dropdown-badge-inactive"
                            } menu-dropdown-badge `}
                          >
                            new
                          </span>
                        )}
                        {subItem.pro && (
                          <span
                            className={`ml-auto ${
                              isActive(subItem.path)
                                ? "menu-dropdown-badge-active"
                                : "menu-dropdown-badge-inactive"
                            } menu-dropdown-badge `}
                          >
                            pro
                          </span>
                        )}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </li>
      ))}
    </ul>
  );

  const [openSubmenu, setOpenSubmenu] = useState<{
    type: "main" | "others";
    index: number;
  } | null>(null);
  const [subMenuHeight, setSubMenuHeight] = useState<Record<string, number>>(
    {}
  );
  const subMenuRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isArrowRotated, setIsArrowRotated] = useState(false);

  // const isActive = (path: string) => path === pathname;
   const isActive = useCallback((path: string) => path === pathname, [pathname]);

  useEffect(() => {
    // Check if the current path matches any submenu item
    let submenuMatched = false;
    ["main", "others"].forEach((menuType) => {
      const items = menuType === "main" ? navItems : othersItems;
      items.forEach((nav, index) => {
        if (nav.subItems) {
          nav.subItems.forEach((subItem) => {
            if (isActive(subItem.path)) {
              setOpenSubmenu({
                type: menuType as "main" | "others",
                index,
              });
              submenuMatched = true;
            }
          });
        }
      });
    });

    // If no submenu item matches, close the open submenu
    if (!submenuMatched) {
      setOpenSubmenu(null);
    }
  }, [pathname,isActive]);

  useEffect(() => {
    // Set the height of the submenu items when the submenu is opened
    if (openSubmenu !== null) {
      const key = `${openSubmenu.type}-${openSubmenu.index}`;
      if (subMenuRefs.current[key]) {
        setSubMenuHeight((prevHeights) => ({
          ...prevHeights,
          [key]: subMenuRefs.current[key]?.scrollHeight || 0,
        }));
      }
    }
  }, [openSubmenu]);

  const handleSubmenuToggle = (index: number, menuType: "main" | "others") => {
    setOpenSubmenu((prevOpenSubmenu) => {
      if (
        prevOpenSubmenu &&
        prevOpenSubmenu.type === menuType &&
        prevOpenSubmenu.index === index
      ) {
        return null;
      }
      return { type: menuType, index };
    });
  };

  const { toggleMobileSidebar } = useSidebar();

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    // If dragged left more than 100px, close the sidebar
    if (info.offset.x < -100 && isMobileOpen) {
      toggleMobileSidebar();
    }
  };

  return (
    <motion.aside
      drag={isMobileOpen ? "x" : false}
      dragConstraints={{ left: -240, right: 0 }}
      dragElastic={0.2}
      onDragEnd={handleDragEnd}
      className={`fixed mt-16 flex flex-col lg:mt-0 top-0 px-5 left-0 bg-white dark:bg-gray-900 dark:border-gray-800 text-gray-900 h-screen transition-all duration-300 ease-in-out z-50 border-r border-gray-200 overflow-y-auto overscroll-contain touch-pan-y
        ${
          isExpanded || isMobileOpen
            ? "w-[240px]"
            : "w-[80px]"
        }
        ${isMobileOpen ? "translate-x-0" : "-translate-x-full"}
        lg:translate-x-0`}
          >
      <div
        className={`py-8 flex  ${
          !isExpanded ? "lg:justify-center" : "justify-start"
        }`}
      >
        <Link href="/" className="px-4">
          {isExpanded || isMobileOpen ? (
            <h1 className="text-xl font-bold text-gray-900 dark:text-white">
              Utilities
            </h1>
          ) : (
            <span className="text-xl font-bold text-gray-900 dark:text-white">
              U
            </span>
          )}
        </Link>
      </div>
      <div className="flex flex-col h-full overflow-y-auto duration-300 ease-linear no-scrollbar">
        <nav className="mb-6">
          <div className="flex flex-col gap-4">
            <div>
              <h2
                className={`mb-4 text-xs uppercase flex leading-[20px] text-gray-400 ${
                  !isExpanded
                    ? "lg:justify-center"
                    : "justify-start"
                }`}
              >
                {isExpanded || isMobileOpen ? (
                  "Menu"
                ) : (
                  <HorizontaLDots />
                )}
              </h2>
              {renderMenuItems(navItems, "main")}
            </div>
          </div>
        </nav>
        {isExpanded || isMobileOpen ? <SidebarWidget /> : null}
        
        {/* Settings Section at Absolute Bottom */}
        <div className="mt-auto mb-4">
          <div className="flex flex-col gap-2">
            {/* Phone Settings */}
            <Link
              href="/settings/phone"
              className={`menu-item group ${
                isActive("/settings/phone") ? "menu-item-active" : "menu-item-inactive"
              }`}
            >
              <span
                className={`${
                  isActive("/settings/phone")
                    ? "menu-item-icon-active"
                    : "menu-item-icon-inactive"
                }`}
              >
                <PhoneIcon />
              </span>
              {(isExpanded || isMobileOpen) && (
                <span className={`menu-item-text`}>Phone</span>
              )}
            </Link>
            
            {/* Divider */}
            <div className="border-t border-gray-200 dark:border-gray-700 my-2"></div>
            
            {/* Settings Toggle */}
            <button
              onClick={() => {
                setIsSettingsModalOpen(true);
                setIsArrowRotated(true);
              }}
              className="menu-item group menu-item-inactive cursor-pointer"
            >
              <span className="menu-item-icon-inactive">
                <PlugInIcon />
              </span>
              {(isExpanded || isMobileOpen) && (
                <span className={`menu-item-text`}>Settings</span>
              )}
              {(isExpanded || isMobileOpen) && (
                <svg 
                  className={`h-3 w-3 text-gray-400 transition-transform duration-200 ml-auto ${
                    isArrowRotated ? 'rotate-180' : ''
                  }`} 
                  fill="none" 
                  stroke="currentColor" 
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </div>
      
      {/* Settings Modal */}
      <SettingsModal 
        isOpen={isSettingsModalOpen} 
        onClose={() => {
          setIsSettingsModalOpen(false);
          setIsArrowRotated(false);
        }} 
        onArrowReset={() => setIsArrowRotated(false)}
      />
    </motion.aside>
  );
};

export default AppSidebar;
