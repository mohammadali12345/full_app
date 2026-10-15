import AdminNavLinks from "./AdminNavLinks";

export default function Sidebar() {
  return (
    <aside className="hidden lg:flex fixed inset-y-0 left-0 z-30 w-64 bg-white border-r border-gray-200 flex-col">
      <div className="h-16 flex items-center px-6 border-b border-gray-200 shrink-0">
        <h2 className="text-lg font-semibold text-gray-900">FaceShine</h2>
      </div>
      <nav className="flex-1 px-4 py-6 space-y-1 overflow-y-auto">
        <AdminNavLinks />
      </nav>
      <div className="p-4 border-t border-gray-200 shrink-0">
        <div className="text-xs text-gray-500">v1.0 • Admin Panel</div>
      </div>
    </aside>
  );
}
