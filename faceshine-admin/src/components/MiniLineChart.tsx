    import { LineChart, Line, ResponsiveContainer } from "recharts";

    export default function MiniLineChart({ data }: { data: Array<{ x: string; y: number }> }) {
    return (
        <ResponsiveContainer width="100%" height={48}>
        <LineChart data={data}>
            <Line type="monotone" dataKey="y" dot={false} strokeWidth={2} />
        </LineChart>
        </ResponsiveContainer>
    );
    }
