import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createServerSupabase, createServiceSupabase } from "@/lib/supabase-server";
import OrgSidebar from "@/components/OrgSidebar";
import OrgMobileNav from "@/components/OrgMobileNav";

export default async function OrgLayout({ children }: { children: React.ReactNode }) {
  // Allow /org/apply without auth guard (users apply before they have org role)
  const headersList = await headers();
  const pathname = headersList.get("x-pathname") ?? headersList.get("next-url") ?? "";
  if (pathname.startsWith("/org/apply")) {
    return <>{children}</>;
  }

  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) redirect("/login");

  const db = createServiceSupabase();
  const { data: profile } = await db.from("profiles").select("role").eq("id", user.id).single();
  if (!profile || !["org", "admin"].includes(profile.role)) redirect("/dex");

  return (
    <>
      {/* Mobile top nav (< 768px) */}
      <style>{`
        @media (max-width: 767px) {
          .org-sidebar { display: none !important; }
          .org-mobile-nav { display: flex !important; }
          .org-main { padding-bottom: 48px !important; padding-top: 0 !important; }
        }
        @media (min-width: 768px) {
          .org-mobile-nav { display: none !important; }
        }
      `}</style>

      <div
        style={{
          display: "flex",
          minHeight: "100dvh",
          backgroundColor: "var(--paper)",
          maxWidth: 1200,
          margin: "0 auto",
          width: "100%",
        }}
      >
        {/* Sidebar — desktop */}
        <div className="org-sidebar">
          <OrgSidebar />
        </div>

        {/* Mobile top nav */}
        <OrgMobileNav />

        {/* Main content */}
        <main
          className="org-main"
          style={{
            flex: 1,
            minWidth: 0,
            overflowY: "auto",
          }}
        >
          {children}
        </main>
      </div>
    </>
  );
}
