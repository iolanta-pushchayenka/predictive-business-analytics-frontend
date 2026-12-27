import { useEffect, useRef, useState } from "react";
import { Outlet, useLocation, useMatch } from "react-router-dom";
import Sidebar from "./Sidebar";
import Header from "./Header";
import "../../css/Layout.css";
import { useCsvUpload } from "../../hooks/useCsvUpload";
import { UploadContext } from "../../context/UploadContext";

const pageTitles = {
    "/": "Dashboard",
    "/upload": "Upload data",
    "/analysis": "Analysis",
    "/history": "History",
    "/settings": "Settings"
};

// Render the shared layout for authenticated workspace pages.
export default function AppLayout() {
    const upload = useCsvUpload();
    return (
        <Workspace upload={upload}>
            <Outlet />
        </Workspace>
    );
}

export function Workspace({ upload, children, title }) {
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const menuButton = useRef(null);
    const closeButton = useRef(null);
    const location = useLocation();

    const savedAnalysis = useMatch("/history/:analysisId");
    const pageTitle = savedAnalysis
        ? "Saved analysis"
        : pageTitles[location.pathname] || "Workspace";

    function closeSidebar() {
        setIsSidebarOpen(false);
        menuButton.current?.focus();
    }

    useEffect(() => {
        if (!isSidebarOpen) return;

        closeButton.current?.focus();
        const handleKeyDown = (event) => {
            if (event.key === "Escape") {
                closeSidebar();
            }
        };

        window.addEventListener("keydown", handleKeyDown);

        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isSidebarOpen]);

    return (
        <div className="app-layout">
            <Sidebar isOpen={isSidebarOpen} onClose={closeSidebar} closeButton={closeButton} />

            <div className="app-main">
                <Header
                    menuButton={menuButton}
                    pageTitle={title ?? pageTitle}
                    isMenuOpen={isSidebarOpen}
                    onMenuClick={() => setIsSidebarOpen((open) => !open)}
                />

                <main className="app-content" id="main-content">
                    <UploadContext.Provider value={upload}>{children}</UploadContext.Provider>
                </main>
            </div>
        </div>
    );
}
