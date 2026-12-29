import React, { useSyncExternalStore } from "react";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { watchSession } from "../services/session";

function session() {
  const token = localStorage.getItem("token");
  return token?.split(".").length === 3 ? token : null;
}

export function useMember() {
  const token = useSyncExternalStore(watchSession, session);
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  const state = { returnTo: pathname + search + hash };
  function requireLogin(event) {
    if (session()) return true;
    event?.preventDefault();
    event?.stopPropagation();
    navigate("/login", { state });
    return false;
  }
  return { token, state, requireLogin };
}

export default function Member() {
  const { token, state } = useMember();
  return token ? <Outlet key={token} /> : <Navigate to="/login" replace state={state} />;
}
