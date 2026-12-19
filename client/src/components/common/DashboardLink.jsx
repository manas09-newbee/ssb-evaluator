import { Link } from "react-router-dom";

/**
 * Shared navigation link that takes candidates directly to the authenticated
 * dashboard route ("/") without relying on browser history.
 */
function DashboardLink({ className = "", onClick }) {
  return (
    <Link
      to="/"
      className={`olq-dashboard-link${className ? ` ${className}` : ""}`}
      onClick={onClick}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M3 10.5 12 3l9 7.5" />
        <path d="M5 9.5V20a1 1 0 0 0 1 1h4.5v-6h3v6H18a1 1 0 0 0 1-1V9.5" />
      </svg>
      <span>Dashboard</span>
    </Link>
  );
}

export default DashboardLink;
