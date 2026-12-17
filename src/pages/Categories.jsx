import { useState, useEffect, useCallback } from "react";
import {
  CATEGORY_KIND_OPTIONS,
  categoryKindLabel,
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
} from "../services/categories";
import { parseApiError } from "../utils/apiErrors";
import { useApiErrorHandler } from "../hooks/useApiErrorHandler";
import { Tag, Loader2, Plus, X, Trash2 } from "lucide-react";

export default function Categories() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Estados para o formulário de criação
  const [isCreating, setIsCreating] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState({});

  // Estados para edição
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [editKind, setEditKind] = useState("");
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editFormErrors, setEditFormErrors] = useState({});

  // Estado para exclusão (carregamento por item)
  const [deletingId, setDeletingId] = useState(null);

  // Padrão do app: 422 exibe a mensagem da API e 401 encerra a sessão indo para o login.
  const handleApiError = useApiErrorHandler(setError);

  const handleFormError = useCallback(
    (err, setFieldErrors, defaultMessage) => {
      const { fieldErrors } = parseApiError(err, defaultMessage);
      if (Object.keys(fieldErrors).length > 0) {
        setFieldErrors(fieldErrors);
      }
      handleApiError(err, defaultMessage);
    },
    [handleApiError]
  );

  // No máximo uma categoria por `kind` por usuário; a API valida e responde 422 ("Tipo já está em uso").
  const isKindTaken = (kindValue, ignoreId = null) =>
    Boolean(kindValue) &&
    categories.some((category) => category.kind === kindValue && category.id !== ignoreId);

  useEffect(() => {
    async function fetchCategories() {
      try {
        setLoading(true);
        setError(null);
        const data = await getCategories();
        setCategories(data);
      } catch (err) {
        handleApiError(err, "Erro ao carregar categorias. Tente novamente mais tarde.");
        console.error(err);
      } finally {
        setLoading(false);
      }
    }

    fetchCategories();
  }, [handleApiError]);

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFormErrors({});
    setError(null);

    try {
      const newCategory = await createCategory(name, kind);
      setCategories((prev) => [newCategory, ...prev]);
      setName("");
      setKind("");
      setIsCreating(false);
    } catch (err) {
      handleFormError(err, setFormErrors, "Erro ao criar categoria. Tente novamente.");
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateCategory = async (e, categoryId) => {
    e.preventDefault();
    setEditSubmitting(true);
    setEditFormErrors({});
    setError(null);

    try {
      // PATCH envia nome e kind; `kind: ""` remove a classificação especial.
      const updatedCategory = await updateCategory(categoryId, {
        name: editName,
        kind: editKind,
      });
      setCategories((prev) =>
        prev.map((cat) => (cat.id === categoryId ? { ...cat, ...updatedCategory } : cat))
      );
      setEditingId(null);
    } catch (err) {
      handleFormError(err, setEditFormErrors, "Erro ao atualizar categoria. Tente novamente.");
      console.error(err);
    } finally {
      setEditSubmitting(false);
    }
  };

  const closeCreateForm = () => {
    setIsCreating(false);
    setName("");
    setKind("");
    setFormErrors({});
  };

  const handleDeleteCategory = async (categoryId, categoryName) => {
    const confirmed = window.confirm(`Deseja realmente excluir a categoria "${categoryName}"?`);
    if (!confirmed) return;

    setDeletingId(categoryId);
    setError(null);

    try {
      await deleteCategory(categoryId);
      setCategories((prev) => prev.filter((cat) => cat.id !== categoryId));
    } catch (err) {
      // 404 = categoria já removida ou de outro usuário: some da lista local.
      if (err?.response?.status === 404) {
        setCategories((prev) => prev.filter((cat) => cat.id !== categoryId));
      }
      handleApiError(err, "Erro ao excluir categoria. Tente novamente.");
      console.error(err);
    } finally {
      setDeletingId(null);
    }
  };

  if (loading && categories.length === 0) {
    return (
      <div className="center-container">
        <Loader2 className="animate-spin" size={48} />
        <p>Carregando categorias...</p>
      </div>
    );
  }

  return (
    <div className="page-container">
      <header className="page-header">
        <div className="header-content">
          <div>
            <h1>Minhas Categorias</h1>
            <p>Gerencie suas categorias de transações.</p>
          </div>
          <button
            className="btn-primary"
            onClick={() => (isCreating ? closeCreateForm() : setIsCreating(true))}
          >
            {isCreating ? <X size={18} /> : <Plus size={18} />}
            <span>{isCreating ? "Cancelar" : "Criar Categoria"}</span>
          </button>
        </div>
      </header>

      {error && <div className="error-message">{error}</div>}

      {isCreating && (
        <div className="create-category-card">
          <h2>Nova Categoria</h2>
          <form onSubmit={handleCreateCategory} className="create-form">
            <div className="form-group">
              <label htmlFor="name">Nome da Categoria</label>
              <input
                id="name"
                type="text"
                placeholder="Ex: Alimentação, Moradia, Lazer"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              {formErrors.name && (
                <span className="field-error">Nome {formErrors.name[0]}</span>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="kind">Classificação especial</label>
              <select
                id="kind"
                value={kind}
                onChange={(e) => setKind(e.target.value)}
              >
                {CATEGORY_KIND_OPTIONS.map((option) => {
                  const taken = isKindTaken(option.value);
                  return (
                    <option key={option.value || "none"} value={option.value} disabled={taken}>
                      {option.label}{taken ? " (já em uso)" : ""}
                    </option>
                  );
                })}
              </select>
              {formErrors.kind && (
                <span className="field-error">Tipo {formErrors.kind[0]}</span>
              )}
            </div>

            <div className="form-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={closeCreateForm}
                disabled={submitting}
              >
                Cancelar
              </button>
              <button type="submit" className="btn-primary" disabled={submitting}>
                {submitting ? <Loader2 className="animate-spin" size={18} /> : "Salvar Categoria"}
              </button>
            </div>
          </form>
        </div>
      )}

      {!loading && categories.length === 0 && !error && !isCreating && (
        <div className="empty-state">
          <Tag size={64} opacity={0.2} />
          <p>Você ainda não possui categorias cadastradas.</p>
        </div>
      )}

      <div className="categories-grid">
        {categories.map((category) => (
          <div key={category.id} className="category-item">
            {editingId === category.id ? (
              <form onSubmit={(e) => handleUpdateCategory(e, category.id)} className="edit-form">
                <h3>Editar Categoria</h3>
                <div className="form-group">
                  <label htmlFor={`edit-name-${category.id}`}>Nome da Categoria</label>
                  <input
                    id={`edit-name-${category.id}`}
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    required
                  />
                  {editFormErrors.name && (
                    <span className="field-error">Nome {editFormErrors.name[0]}</span>
                  )}
                </div>

                <div className="form-group">
                  <label htmlFor={`edit-kind-${category.id}`}>Classificação especial</label>
                  <select
                    id={`edit-kind-${category.id}`}
                    value={editKind}
                    onChange={(e) => setEditKind(e.target.value)}
                  >
                    {CATEGORY_KIND_OPTIONS.map((option) => {
                      const taken = isKindTaken(option.value, category.id);
                      return (
                        <option
                          key={option.value || "none"}
                          value={option.value}
                          disabled={taken}
                        >
                          {option.label}{taken ? " (já em uso)" : ""}
                        </option>
                      );
                    })}
                  </select>
                  {editFormErrors.kind && (
                    <span className="field-error">Tipo {editFormErrors.kind[0]}</span>
                  )}
                </div>

                <div className="form-actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setEditingId(null)}
                    disabled={editSubmitting}
                  >
                    Cancelar
                  </button>
                  <button type="submit" className="btn-primary" disabled={editSubmitting}>
                    {editSubmitting ? <Loader2 className="animate-spin" size={18} /> : "Salvar"}
                  </button>
                </div>
              </form>
            ) : (
              <div className="category-card-content">
                <div className="category-top">
                  <div className="category-info">
                    <div className="category-icon">
                      <Tag size={24} />
                    </div>
                    <div className="category-info-text">
                      <h3 className="category-name">{category.name}</h3>
                      <span
                        className={`category-type ${category.kind ? "is-special" : ""}`}
                      >
                        {categoryKindLabel(category.kind)}
                      </span>
                    </div>
                  </div>
                  <div className="category-actions">
                    <button
                      className="btn-secondary btn-edit-category"
                      onClick={() => {
                        setEditingId(category.id);
                        setEditName(category.name);
                        setEditKind(category.kind ?? "");
                        setEditFormErrors({});
                      }}
                      title="Editar Categoria"
                    >
                      Editar
                    </button>
                    <button
                      className="btn-danger btn-delete-category"
                      onClick={() => handleDeleteCategory(category.id, category.name)}
                      disabled={deletingId === category.id}
                      title="Excluir Categoria"
                    >
                      {deletingId === category.id ? (
                        <Loader2 className="animate-spin" size={16} />
                      ) : (
                        <Trash2 size={16} />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      <style>{`
        .page-container {
          max-width: 1126px;
          margin: 0 auto;
          padding: 40px 20px;
          flex-grow: 1;
        }

        .page-header {
          margin-bottom: 32px;
        }

        .header-content {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 16px;
        }

        .page-header h1 {
          margin: 0 0 8px;
        }

        .page-header p {
          color: var(--text);
          font-size: 18px;
          margin: 0;
        }

        .btn-primary {
          display: flex;
          align-items: center;
          gap: 8px;
          background-color: var(--accent);
          color: white;
          border: none;
          padding: 10px 20px;
          border-radius: 8px;
          font-size: 16px;
          font-weight: 500;
          cursor: pointer;
          transition: opacity 0.2s;
        }

        .btn-primary:hover {
          opacity: 0.9;
        }

        .btn-secondary {
          background-color: transparent;
          color: var(--text);
          border: 1px solid var(--border);
          padding: 10px 20px;
          border-radius: 8px;
          font-size: 16px;
          font-weight: 500;
          cursor: pointer;
          transition: background-color 0.2s;
        }

        .btn-secondary:hover {
          background-color: var(--social-bg);
          color: var(--text-h);
        }

        .btn-danger {
          background-color: transparent;
          color: #ff3b3b;
          border: 1px solid rgba(255, 59, 59, 0.3);
          padding: 8px;
          border-radius: 8px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: background-color 0.2s;
        }

        .btn-danger:hover {
          background-color: rgba(255, 59, 59, 0.1);
        }

        .create-category-card {
          background-color: var(--bg);
          border: 1px solid var(--accent-border);
          border-radius: 16px;
          padding: 32px;
          margin-bottom: 32px;
          box-shadow: var(--shadow);
          text-align: left;
          animation: slideDown 0.3s ease-out;
        }

        @keyframes slideDown {
          from {
            opacity: 0;
            transform: translateY(-10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .create-category-card h2 {
          margin-top: 0;
          margin-bottom: 24px;
        }

        .create-form {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .form-group {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .form-group label {
          font-size: 14px;
          font-weight: 500;
          color: var(--text-h);
        }

        .form-group input,
        .form-group select {
          padding: 12px;
          border-radius: 8px;
          border: 1px solid var(--border);
          background-color: var(--code-bg);
          color: var(--text-h);
          font-size: 16px;
          outline: none;
          transition: border-color 0.2s;
        }

        .form-group input:focus,
        .form-group select:focus {
          border-color: var(--accent);
        }

        .field-error {
          font-size: 14px;
          color: #ff3b3b;
        }

        .form-actions {
          display: flex;
          justify-content: flex-end;
          gap: 12px;
          margin-top: 8px;
        }

        .center-container {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          height: 60vh;
          gap: 16px;
          color: var(--text);
        }

        .animate-spin {
          animation: spin 1s linear infinite;
        }

        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        .error-message {
          background-color: rgba(255, 59, 59, 0.1);
          color: #ff3b3b;
          padding: 16px;
          border-radius: 8px;
          margin-bottom: 24px;
          text-align: left;
        }

        .empty-state {
          display: flex;
          flex-direction: column;
          align-items: center;
          padding: 80px 0;
          color: var(--text);
          gap: 16px;
        }

        .categories-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
          gap: 24px;
        }

        .category-item {
          background-color: var(--bg);
          border: 1px solid var(--border);
          border-radius: 16px;
          padding: 24px;
          display: flex;
          flex-direction: column;
          gap: 24px;
          min-width: 0;
          transition: transform 0.2s, box-shadow 0.2s;
          text-align: left;
        }

        .category-item:hover {
          transform: translateY(-4px);
          box-shadow: var(--shadow);
          border-color: var(--accent-border);
        }

        .category-top {
          display: flex;
          flex-wrap: wrap;
          justify-content: space-between;
          align-items: flex-start;
          gap: 12px;
        }

        .category-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-shrink: 0;
          margin-left: auto;
        }

        .btn-edit-category {
          padding: 6px 12px;
          font-size: 14px;
        }

        .btn-delete-category {
          padding: 8px;
        }

        .edit-form {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .edit-form h3 {
          margin: 0 0 4px 0;
          font-size: 18px;
          color: var(--text-h);
        }

        .category-info {
          display: flex;
          align-items: center;
          gap: 16px;
          flex: 1 1 140px;
          min-width: 0;
        }

        .category-info-text {
          flex: 1;
          min-width: 0;
        }

        .category-icon {
          width: 48px;
          height: 48px;
          border-radius: 12px;
          background-color: var(--accent-bg);
          color: var(--accent);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .category-name {
          margin: 0;
          font-size: 20px;
          color: var(--text-h);
          overflow-wrap: break-word;
          line-height: 1.2;
        }

        .category-type {
          font-size: 14px;
          color: var(--text);
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .category-type.is-special {
          display: inline-block;
          margin-top: 4px;
          padding: 2px 10px;
          border-radius: 999px;
          background-color: var(--accent-bg);
          color: var(--accent);
          font-size: 12px;
          font-weight: 600;
        }

        @media (max-width: 768px) {
          .categories-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}
