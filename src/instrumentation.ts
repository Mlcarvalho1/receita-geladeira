export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  // Migrações antes de atender: o servidor só fica pronto com o banco atualizado.
  if (process.env.RUN_MIGRATIONS !== "false") {
    const { migrar } = await import("./server/migrar");
    await migrar();
  }

  if (process.env.RUN_SCHEDULER === "true") {
    const { iniciarAgendador } = await import("./server/agenda/iniciar");
    iniciarAgendador();
  }
}
