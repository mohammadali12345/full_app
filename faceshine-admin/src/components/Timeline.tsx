    type Item = { id: string; time: string; text: string; tone?: "info" | "success" | "warning" | "danger" };

    const dot = {
    info:   "bg-sky-500",
    success:"bg-emerald-500",
    warning:"bg-amber-500",
    danger: "bg-rose-500",
    } as const;

    export default function Timeline({ items }: { items: Item[] }) {
    return (
        <div className="card">
        <div className="font-medium mb-3">Timeline</div>
        <ol className="relative ml-2 border-s border-gray-200 dark:border-gray-800">
            {items.map((it) => (
            <li key={it.id} className="ms-4 pb-5 last:pb-0">
                <div className={`absolute -start-1.5 mt-1 h-3.5 w-3.5 rounded-full ${dot[it.tone ?? "info"]}`} />
                <time className="text-xs muted">{it.time}</time>
                <div className="text-sm mt-0.5">{it.text}</div>
            </li>
            ))}
        </ol>
        </div>
    );
    }
