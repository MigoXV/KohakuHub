import { Link, useLocation } from "react-router-dom";
import "./TheFooter.css";

export default function TheFooter() {
  const home = useLocation().pathname === "/";
  return (
    <footer className={`paper-footer ${home ? "paper-footer-home" : ""}`}>
      <span className="paper-footer-brand">
        {home ? "© 2025 KohakuHub · AGPL-3.0" : "KohakuHub"}
      </span>
      <nav aria-label="页脚导航" className="paper-footer-links">
        <div>
          <Link className="footer-doc-link" to="/docs">
            文档
          </Link>
          <a
            className="footer-github-link"
            href="https://github.com/KohakuBlueleaf/KohakuHub"
            target="_blank"
            rel="noreferrer"
          >
            GitHub
          </a>
          <Link to="/about">关于</Link>
          <Link to="/organizations">组织目录</Link>
        </div>
        {!home && (
          <div>
            <Link to="/terms">服务条款</Link>
            <Link to="/privacy">隐私政策</Link>
          </div>
        )}
      </nav>
    </footer>
  );
}
