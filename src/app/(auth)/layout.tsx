// "(auth)" is a route group: the parentheses keep it out of the URL (/login, not /auth/login)
// while letting login and signup share this centered layout.
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm">{children}</div>
    </main>
  );
}
