"use client";

import { useState, useTransition } from "react";
import { apagarModelo } from "@/app/app/actions";

export function ApagarModelo({ id }: { id: string }) {
  const [confirmar, setConfirmar] = useState(false);
  const [pend, start] = useTransition();
  if (!confirmar) return <button type="button" className="btn-secundario" onClick={() => setConfirmar(true)}>Apagar</button>;
  return (
    <button type="button" className="btn-perigo" disabled={pend} onClick={() => start(() => apagarModelo(id))}>
      Confirmar
    </button>
  );
}
