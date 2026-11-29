export default function StatsCard({ title, value, subtitle }) {
  return (
    <section className="admin-stat">
      <h2>{title}</h2>
      <strong>{value}</strong>
      {subtitle && <p>{subtitle}</p>}
    </section>
  );
}
