import { Logo } from "@/components/logo";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="mb-6 flex items-center gap-2.5">
        <Logo size={36} />
        <span className="text-xl font-extrabold">Receita</span>
      </div>
      <div className="cartao w-full max-w-md p-6 sm:p-8">{children}</div>
    </div>
  );
}
