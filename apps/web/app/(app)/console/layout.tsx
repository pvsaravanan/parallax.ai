import { ConsoleShell } from "@/components/console";

export const metadata = { title: "Developer console · parallax.ai" };

export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  return <ConsoleShell>{children}</ConsoleShell>;
}
