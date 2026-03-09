export default function DashboardTemplate({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <div className="route-stage route-stage-dashboard">{children}</div>;
}
