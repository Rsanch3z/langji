import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";

// 公開路徑：不需登入即可存取
const PUBLIC_PATHS = [
  "/login",
  "/about",
  "/privacy",
  "/terms",
  "/org/apply",
  "/auth",
  "/api/auth",
  "/design",
];

// 除公開路徑外，已登入但未同意條款者也可存取的額外路徑
const TERMS_EXEMPT_EXTRA = ["/api/me/accept-terms"];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 靜態資源直接放行
  if (
    pathname.startsWith("/_next/") ||
    /\.(svg|png|jpg|jpeg|gif|webp|ico)$/.test(pathname)
  ) {
    return NextResponse.next({ request: { headers: request.headers } });
  }

  const response = NextResponse.next({ request: { headers: request.headers } });
  response.headers.set("x-pathname", pathname);

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll(); },
        setAll(toSet) {
          toSet.forEach(({ name, value, options }) => {
            request.cookies.set(name, value);
            response.cookies.set({ name, value, ...options });
          });
        },
      },
    }
  );

  // getUser 向 Auth 伺服器驗證 JWT，確保 token 未被撤銷
  const { data: { user } } = await supabase.auth.getUser();
  const isPublic = PUBLIC_PATHS.some(p => pathname.startsWith(p));

  // 未登入且非公開路徑 → 導向登入頁
  if (!user && !isPublic) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // 已登入在 /login → 導向主頁
  if (user && pathname === "/login") {
    return NextResponse.redirect(new URL("/dex", request.url));
  }

  // 已登入但未同意條款（無 terms_v1 cookie）→ 導向同意頁
  const isTermsExempt = isPublic || TERMS_EXEMPT_EXTRA.some(p => pathname.startsWith(p));
  if (user && !request.cookies.has("terms_v1") && !isTermsExempt) {
    const url = request.nextUrl.clone();
    url.pathname = "/terms/accept";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
