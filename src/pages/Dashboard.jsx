import { useAuth } from "../contexts/AuthContext";

export default function Dashboard() {
  const { user } = useAuth();

  return (
    <div className="page-container">
      <header className="page-header">
        <h1>Dashboard</h1>
        <p>Bem-vindo de volta, <strong>{user?.email}</strong>!</p>
      </header>

      <div className="dashboard-content">
        <p>Este é o seu painel de controle financeiro. Use o menu no topo para navegar entre suas contas e outras funcionalidades.</p>
      </div>

      <style>{`
        .page-container {
          max-width: 1126px;
          margin: 0 auto;
          padding: 40px 20px;
          flex-grow: 1;
        }

        .page-header {
          margin-bottom: 40px;
          text-align: left;
        }

        .page-header h1 {
          margin: 0 0 8px;
        }

        .page-header p {
          color: var(--text);
          font-size: 18px;
        }

        .dashboard-content {
          background-color: var(--bg);
          border: 1px solid var(--border);
          border-radius: 16px;
          padding: 32px;
          text-align: left;
          color: var(--text);
          line-height: 1.6;
        }
      `}</style>
    </div>
  );
}
