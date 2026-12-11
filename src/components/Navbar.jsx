import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Menu, X, LogOut, Home, Landmark, CreditCard, Tag, TrendingUp, ArrowLeftRight, HandCoins, Target, FileUp, BarChart3, Receipt } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import "./Navbar.css";

export default function Navbar() {
  const { isAuthenticated, signOut } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const navigate = useNavigate();
  const menuRef = useRef(null);

  const toggleMenu = () => setIsOpen(!isOpen);

  const handleLogout = async () => {
    await signOut();
    setIsOpen(false);
    navigate("/login");
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  if (!isAuthenticated) return null;

  return (
    <nav className="navbar">
      <div className="navbar-container">
        <div className="navbar-brand">
          <Link to="/" onClick={() => setIsOpen(false)}>Zukunft</Link>
        </div>
        
        <div className="navbar-menu-container" ref={menuRef}>
          <button className="navbar-toggle" onClick={toggleMenu} aria-label="Toggle menu">
            {isOpen ? <X size={24} /> : <Menu size={24} />}
          </button>

          {isOpen && (
            <div className="navbar-dropdown">
              <Link to="/" className="dropdown-item" onClick={() => setIsOpen(false)}>
                <Home size={18} />
                <span>Página Inicial</span>
              </Link>
              <Link to="/past-summary" className="dropdown-item" onClick={() => setIsOpen(false)}>
                <BarChart3 size={18} />
                <span>Resumo Mensal</span>
              </Link>
              <Link to="/transactions" className="dropdown-item" onClick={() => setIsOpen(false)}>
                <Receipt size={18} />
                <span>Transações</span>
              </Link>
              <Link to="/accounts" className="dropdown-item" onClick={() => setIsOpen(false)}>
                <Landmark size={18} />
                <span>Contas</span>
              </Link>
              <Link to="/cards" className="dropdown-item" onClick={() => setIsOpen(false)}>
                <CreditCard size={18} />
                <span>Cartões</span>
              </Link>
              <Link to="/transferences" className="dropdown-item" onClick={() => setIsOpen(false)}>
                <ArrowLeftRight size={18} />
                <span>Transferências</span>
              </Link>
              <Link to="/categories" className="dropdown-item" onClick={() => setIsOpen(false)}>
                <Tag size={18} />
                <span>Categorias</span>
              </Link>
              <Link to="/investments" className="dropdown-item" onClick={() => setIsOpen(false)}>
                <TrendingUp size={18} />
                <span>Investimentos</span>
              </Link>
              <Link to="/portfolio/targets" className="dropdown-item" onClick={() => setIsOpen(false)}>
                <Target size={18} />
                <span>Metas de Portfólio</span>
              </Link>
              <Link to="/financings" className="dropdown-item" onClick={() => setIsOpen(false)}>
                <HandCoins size={18} />
                <span>Financiamentos</span>
              </Link>
              <Link to="/upload" className="dropdown-item" onClick={() => setIsOpen(false)}>
                <FileUp size={18} />
                <span>Importar Arquivo</span>
              </Link>
              <button className="dropdown-item logout" onClick={handleLogout}>
                <LogOut size={18} />
                <span>Log out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </nav>
  );
}
