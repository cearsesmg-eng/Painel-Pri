export { useApp, Confirmar, Modal } from '../componentes'
export function CampoTexto({ r, v, f, area }: { r: string; v: unknown; f: (v: string) => void; area?: boolean }) {
  return <label className="campo"><span>{r}</span>{area ? <textarea value={v == null ? '' : String(v)} onChange={e => f(e.target.value)} /> : <input value={v == null ? '' : String(v)} onChange={e => f(e.target.value)} />}</label>
}
