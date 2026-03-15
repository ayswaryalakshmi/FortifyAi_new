// app/(auth)/layout.tsx
// Auth pages layout — no extra chrome, just children

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
