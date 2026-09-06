import { Navigate } from "react-router-dom";
import { getPreferredLang } from "../context/LanguageContext";

export default function LangRedirect() {
  return <Navigate to={`/${getPreferredLang()}`} replace />;
}
