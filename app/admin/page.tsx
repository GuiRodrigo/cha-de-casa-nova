import { redirect } from "next/navigation";
import { AdminLoginForm } from "@/components/admin/admin-login-form";
import { isAdminSessionValid } from "@/lib/admin-session";

export default async function AdminLoginPage() {
  if (await isAdminSessionValid()) redirect("/admin/resumo");
  return (
    <main className="flex flex-1 flex-col justify-center bg-softbg px-6">
      <div className="shell">
        <div className="rounded-app border border-line bg-white p-6">
          <div className="label-upper">Chá de casa nova</div>
          <h1 className="mt-1 font-display text-2xl font-semibold text-ink">Administração</h1>
          <div className="mt-6">
            <AdminLoginForm />
          </div>
        </div>
      </div>
    </main>
  );
}
