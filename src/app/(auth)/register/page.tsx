import { AuthForm } from "@/components/auth-form";
import { redirectIfAuthenticated } from "@/lib/auth";

const text = {
  badge: "\u521b\u5efa\u7814\u7a76\u5458\u8d26\u53f7",
  title: "\u5f00\u59cb\u642d\u5efa\u4f60\u7684 AI \u8bbf\u8c08\u9879\u76ee",
  description: "\u9996\u4e2a\u6ce8\u518c\u8d26\u53f7\u4f1a\u81ea\u52a8\u6210\u4e3a\u7ba1\u7406\u5458\uff0c\u53ef\u914d\u7f6e API\u3001\u7ba1\u7406\u7528\u6237\u548c\u67e5\u770b\u7cfb\u7edf\u4fe1\u606f\u3002",
};

export default async function RegisterPage() {
  await redirectIfAuthenticated();

  return (
    <main className="auth-page">
      <section className="auth-card auth-card-wide">
        <span className="badge-chip">{text.badge}</span>
        <h1>{text.title}</h1>
        <p>{text.description}</p>
        <AuthForm mode="register" />
      </section>
    </main>
  );
}
