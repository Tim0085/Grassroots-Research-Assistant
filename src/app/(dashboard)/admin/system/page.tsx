import fs from "node:fs";
import { requireAdmin } from "@/lib/auth";
import { getStoragePaths } from "@/lib/utils";

const text = {
  dbTitle: "SQLite \u6570\u636e\u5e93",
  dbDetail: "\u6ce8\u518c\u8d26\u53f7\u3001\u8349\u7a3f\u3001\u9879\u76ee\u3001\u5206\u4eab\u94fe\u63a5\u3001\u8bbf\u8c08\u8bb0\u5f55\u3001\u5206\u6790\u5feb\u7167\u548c\u7ba1\u7406\u5458 API \u914d\u7f6e\u90fd\u4fdd\u5b58\u5728\u8fd9\u91cc\u3002",
  audioTitle: "\u5f55\u97f3\u76ee\u5f55",
  audioDetail: "\u53d7\u8bbf\u8005\u4e0a\u4f20\u7684\u5f55\u97f3\u6587\u4ef6\u4f1a\u4fdd\u5b58\u5728\u8fd9\u91cc\uff1b\u9996\u6b21\u4e0a\u4f20\u65f6\u4f1a\u81ea\u52a8\u521b\u5efa\u76ee\u5f55\u3002",
  questionTitle: "\u95ee\u9898\u56fe\u7247\u76ee\u5f55",
  questionDetail: "\u9879\u76ee\u7f16\u8f91\u65f6\u4e0a\u4f20\u7684\u95ee\u9898\u914d\u56fe\u4f1a\u4fdd\u5b58\u5728\u8fd9\u91cc\u3002",
  envTitle: "\u73af\u5883\u53d8\u91cf\u6587\u4ef6",
  envDetail: "\u5f53\u6570\u636e\u5e93\u4e2d\u6ca1\u6709\u542f\u7528\u53ef\u89c6\u5316\u914d\u7f6e\u65f6\uff0c\u7cfb\u7edf\u4f1a\u56de\u9000\u8bfb\u53d6\u8fd9\u91cc\u7684 `.env`\u3002",
  systemBadge: "\u7cfb\u7edf\u4fe1\u606f",
  systemTitle: "\u7cfb\u7edf\u4fe1\u606f\u4e0e\u672c\u5730\u6570\u636e\u4f4d\u7f6e",
  systemDesc: "\u8fd9\u91cc\u96c6\u4e2d\u8bf4\u660e\u672c\u5730\u6570\u636e\u5e93\u3001\u97f3\u9891\u6587\u4ef6\u3001\u6d4f\u89c8\u5668\u5b58\u50a8\u548c\u73af\u5883\u53d8\u91cf\u7684\u771f\u5b9e\u843d\u70b9\u3002",
  exists: "\u5df2\u5b58\u5728",
  missing: "\u5c1a\u672a\u521b\u5efa",
  relative: "\u76f8\u5bf9\u8def\u5f84",
  absolute: "\u7edd\u5bf9\u8def\u5f84",
  browserBadge: "\u6d4f\u89c8\u5668\u5b58\u50a8",
  browserTitle: "\u6d4f\u89c8\u5668\u7aef\u5b58\u50a8\u8bf4\u660e",
  respondentState: "\u53d7\u8bbf\u8005\u7eed\u7b54\u72b6\u6001",
  loginState: "\u7814\u7a76\u5458\u767b\u5f55\u6001",
};

export default async function AdminSystemPage() {
  await requireAdmin();
  const paths = getStoragePaths();

  const sections = [
    { title: text.dbTitle, relative: paths.databaseRelative, absolute: paths.databaseAbsolute, detail: text.dbDetail, exists: fs.existsSync(paths.databaseAbsolute) },
    { title: text.audioTitle, relative: paths.audioUploadsRelative, absolute: paths.audioUploadsAbsolute, detail: text.audioDetail, exists: fs.existsSync(paths.audioUploadsAbsolute) },
    { title: text.questionTitle, relative: paths.questionUploadsRelative, absolute: paths.questionUploadsAbsolute, detail: text.questionDetail, exists: fs.existsSync(paths.questionUploadsAbsolute) },
    { title: text.envTitle, relative: paths.envFileRelative, absolute: paths.envFileAbsolute, detail: text.envDetail, exists: fs.existsSync(paths.envFileAbsolute) },
  ];

  return (
    <div className="page-section stack-gap apple-page-flow">
      <section className="hero-panel hero-left apple-page-hero">
        <div className="apple-page-hero-copy">
          <span className="badge-chip">{text.systemBadge}</span>
          <h1>{text.systemTitle}</h1>
          <p>{text.systemDesc}</p>
        </div>
      </section>

      <section className="section-card stack-gap apple-page-section">
        {sections.map((section) => (
          <article className="mini-card apple-page-subcard" key={section.title}>
            <div className="row-between wrap-row">
              <div>
                <strong>{section.title}</strong>
                <p className="helper-text">{section.detail}</p>
              </div>
              <span className={`status-pill ${section.exists ? "success" : "warning"}`}>{section.exists ? text.exists : text.missing}</span>
            </div>
            <div className="meta-list compact-meta">
              <div className="meta-row"><span>{text.relative}</span><strong>{section.relative}</strong></div>
              <div className="meta-row"><span>{text.absolute}</span><strong>{section.absolute}</strong></div>
            </div>
          </article>
        ))}
      </section>

      <section className="section-card stack-gap apple-page-section">
        <div className="section-heading compact-heading">
          <div>
            <span className="badge-chip">{text.browserBadge}</span>
            <h2>{text.browserTitle}</h2>
          </div>
        </div>

        <article className="mini-card apple-page-subcard">
          <strong>{text.respondentState}</strong>
          <p className="helper-text">{paths.browserLocalStorage}</p>
        </article>

        <article className="mini-card apple-page-subcard">
          <strong>{text.loginState}</strong>
          <p className="helper-text">{paths.browserCookie}</p>
        </article>
      </section>
    </div>
  );
}
