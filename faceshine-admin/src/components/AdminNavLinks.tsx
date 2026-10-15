import { NavLink } from "react-router-dom";
import { ADMIN_NAV, getNavIcon } from "../config/adminNav";

type AdminNavLinksProps = {
  onNavigate?: () => void;
  linkClassName?: string;
};

export default function AdminNavLinks({ onNavigate, linkClassName }: AdminNavLinksProps) {
  return (
    <>
      {ADMIN_NAV.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          className={({ isActive }) =>
            [
              "flex items-center gap-3 px-3 py-2.5 min-h-[44px] text-sm font-medium rounded-lg transition-colors",
              isActive
                ? "bg-gray-100 text-gray-900"
                : "text-gray-600 hover:text-gray-900 hover:bg-gray-50",
              linkClassName ?? "",
            ].join(" ")
          }
        >
          {getNavIcon(item.label)}
          <span className="truncate">{item.label}</span>
        </NavLink>
      ))}
    </>
  );
}
