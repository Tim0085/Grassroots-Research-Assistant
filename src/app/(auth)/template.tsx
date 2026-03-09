export default function AuthTemplate({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <div className="route-stage route-stage-auth">{children}</div>;
}
