import type { FormState } from '@/server/auth/actions';

/** Error (rojo) o aviso de que salió bien, debajo de un formulario de cuenta. */
export function FormMessage({ state }: { state: FormState }) {
  if (state.error) return <p className="err" role="alert">{state.error}</p>;
  if (state.ok) return <p className="okMsg" role="status">{state.ok}</p>;
  return null;
}
