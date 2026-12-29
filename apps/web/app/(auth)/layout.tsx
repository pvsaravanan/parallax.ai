export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <div className="custom-scrollbar fixed inset-0 overflow-y-auto bg-[#262624]">{children}</div>;
}
