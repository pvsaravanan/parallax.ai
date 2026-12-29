import Link from "next/link";

export default function ResetPasswordPage() {
  return (
    <main className="flex min-h-full items-center justify-center bg-[#262624] px-6">
      <div className="max-w-[380px] text-center">
        <h1 className="text-[22px] font-medium text-[#f0f0f5]">Reset your password</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-[#a1a19d]">
          Password reset by email isn&apos;t set up on this deployment yet. Ask an administrator to reset your account, or create a new one.
        </p>
        <Link href="/login" className="mt-5 inline-block text-[14px] text-accent hover:underline">Back to sign in</Link>
      </div>
    </main>
  );
}
