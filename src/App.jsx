import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./contexts/AuthContext";
import PrivateRoute from "./components/PrivateRoute";
import Navbar from "./components/Navbar";
import Login from "./pages/Login";
import Cadastro from "./pages/Cadastro";
import Dashboard from "./pages/Dashboard";
import Accounts from "./pages/Accounts";
import AccountDetails from "./pages/AccountDetails";
import Cards from "./pages/Cards";
import CardDetails from "./pages/CardDetails";
import Categories from "./pages/Categories";
import Investments from "./pages/Investments";
import InvestmentDetails from "./pages/InvestmentDetails";
import PortfolioTargets from "./pages/PortfolioTargets";
import Financings from "./pages/Financings";
import FinancingDetails from "./pages/FinancingDetails";
import AccountTransactions from "./pages/AccountTransactions";
import Transferences from "./pages/Transferences";
import FileUpload from "./pages/FileUpload";
import PastSummary from "./pages/PastSummary";
import GlobalTransactions from "./pages/GlobalTransactions";

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Navbar />
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/cadastro" element={<Cadastro />} />
          <Route
            path="/"
            element={
              <PrivateRoute>
                <Dashboard />
              </PrivateRoute>
            }
          />
          <Route
            path="/dashboard"
            element={
              <PrivateRoute>
                <Dashboard />
              </PrivateRoute>
            }
          />
          <Route
            path="/past-summary"
            element={
              <PrivateRoute>
                <PastSummary />
              </PrivateRoute>
            }
          />
          <Route
            path="/transactions"
            element={
              <PrivateRoute>
                <GlobalTransactions />
              </PrivateRoute>
            }
          />
          <Route
            path="/accounts"
            element={
              <PrivateRoute>
                <Accounts />
              </PrivateRoute>
            }
          />
          <Route
            path="/accounts/:id"
            element={
              <PrivateRoute>
                <AccountDetails />
              </PrivateRoute>
            }
          />
          <Route
            path="/accounts/:id/transactions"
            element={
              <PrivateRoute>
                <AccountTransactions />
              </PrivateRoute>
            }
          />
          <Route
            path="/cards"
            element={
              <PrivateRoute>
                <Cards />
              </PrivateRoute>
            }
          />
          <Route
            path="/cards/:id"
            element={
              <PrivateRoute>
                <CardDetails />
              </PrivateRoute>
            }
          />
          <Route
            path="/transferences"
            element={
              <PrivateRoute>
                <Transferences />
              </PrivateRoute>
            }
          />
          <Route
            path="/categories"
            element={
              <PrivateRoute>
                <Categories />
              </PrivateRoute>
            }
          />
          <Route
            path="/investments"
            element={
              <PrivateRoute>
                <Investments />
              </PrivateRoute>
            }
          />
          <Route
            path="/investments/:id"
            element={
              <PrivateRoute>
                <InvestmentDetails />
              </PrivateRoute>
            }
          />
          <Route
            path="/portfolio/targets"
            element={
              <PrivateRoute>
                <PortfolioTargets />
              </PrivateRoute>
            }
          />
          <Route
            path="/financings"
            element={
              <PrivateRoute>
                <Financings />
              </PrivateRoute>
            }
          />
          <Route
            path="/financings/:id"
            element={
              <PrivateRoute>
                <FinancingDetails />
              </PrivateRoute>
            }
          />
          <Route
            path="/upload"
            element={
              <PrivateRoute>
                <FileUpload />
              </PrivateRoute>
            }
          />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
