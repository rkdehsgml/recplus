/**
 * [관리자 영역 공통 보안 레이아웃 (`/admin/*`)]
 * - 서버에서 관리자 권한(`hasServerAdminAccess`)을 먼저 확인해 비인가 접근을 홈으로 차단합니다.
 */
import { redirect } from "next/navigation";
import { hasServerAdminAccess } from "@/lib/admin/admin-access-server";
import AdminNav from "./admin-nav";
import AdminSessionGuard from "./admin-session-guard";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  if (!await hasServerAdminAccess()) redirect("/");

  return <AdminSessionGuard><AdminNav />{children}</AdminSessionGuard>;
}
