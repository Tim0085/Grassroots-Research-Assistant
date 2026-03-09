export default function InterviewTemplate({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <div className="route-stage route-stage-interview">{children}</div>;
}
