import { redirect } from "next/navigation";

// /trap/register → redirect to safety guide
export default function TrapRegisterPage() {
  redirect("/trap/learn");
}
