import { AuthForm } from "@/components/auth-form";
import { redirectIfAuthenticated } from "@/lib/auth";

const text = {
  badge: "\u7814\u7a76\u5458\u767b\u5f55",
  title: "\u8fdb\u5165 AI \u8bbf\u8c08\u9879\u76ee\u5de5\u4f5c\u53f0",
  description: "\u521b\u5efa\u8bbf\u8c08\u9879\u76ee\u3001\u914d\u7f6e\u95ee\u9898\u3001\u7ba1\u7406\u5206\u4eab\u94fe\u63a5\uff0c\u5e76\u67e5\u770b\u9879\u76ee\u5206\u6790\u7ed3\u679c\u3002",
};

export default async function LoginPage() {
  await redirectIfAuthenticated();

  return (
    <main className="auth-page">
      <section className="auth-card auth-card-wide">
        <span className="badge-chip">{text.badge}</span>
        <h1>{text.title}</h1>
        <p>{text.description}</p>
        <AuthForm mode="login" />
      </section>
    </main>
  );
}
