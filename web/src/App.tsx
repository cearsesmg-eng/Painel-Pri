import { useCallback, useEffect, useMemo, useState } from 'react'
import { AppCtx, Menu, Rodape, useRota, type Ctx } from './componentes'
import { criarRepositorio, type Repositorio } from './dados/repo'
import { Indice } from './calc'
import type { Base, Mapa } from './tipos'
import mapa from './dados/mapa.json'
import Inicio from './paginas/Inicio'
import Minas from './paginas/Minas'
import Macro from './paginas/Macro'
import Avancos from './paginas/Avancos'
import Sobre from './paginas/Sobre'
import Comparar from './paginas/Comparar'
import Relatorio from './paginas/Relatorio'
import Equipe, { Entrar } from './equipe/Equipe'

export default function App() {
  const [repo, setRepo] = useState<Repositorio | null>(null)
  const [base, setBase] = useState<Base | null>(null)
  const [erro, setErro] = useState('')
  const [, setVersao] = useState(0)
  const [toast, setToast] = useState<{ m: string; t?: string } | null>(null)
  const { partes, params } = useRota()
  useEffect(() => { criarRepositorio().then(async r => { setRepo(r); setBase(await r.carregar()) }).catch(e => setErro(String(e))) }, [])
  const recarregar = useCallback(async () => { if (repo) { setBase({ ...(await repo.carregar()) }); setVersao(v => v + 1) } }, [repo])
  const avisar = useCallback((m: string, t?: 'ok' | 'erro') => { setToast({ m, t }); setTimeout(() => setToast(null), 4500) }, [])
  const ix = useMemo(() => (base ? new Indice(base) : null), [base])
  if (erro) return <div className="aviso erro" style={{ margin: 40 }}>Não foi possível carregar o painel. {erro}</div>
  if (!repo || !base || !ix) return <div style={{ padding: 40 }}>Carregando o Painel do PRI…</div>
  const ctx: Ctx = { repo, base, ix, mapa: mapa as unknown as Mapa, usuario: repo.usuario(), recarregar, avisar }
  const [p0, p1, p2] = partes
  const cod = Number(p1)
  const macroValida = p0 === 'macro' && base.macros.some(m => m.codigo === cod)
  let pagina: JSX.Element, ativo = ''
  if (macroValida && p2 === 'relatorio') return <AppCtx.Provider value={ctx}><Relatorio codigo={cod} params={params} /></AppCtx.Provider>
  if (!p0) { pagina = <Inicio />; ativo = 'inicio' }
  else if (macroValida && p2 === 'avancos') pagina = <Avancos codigo={cod} />
  else if (macroValida) pagina = <Macro key={cod} codigo={cod} params={params} />
  else if (p0 === 'minas') pagina = <Minas />
  else if (p0 === 'comparar') pagina = <Comparar params={params} />
  else if (p0 === 'o-que-e') { pagina = <Sobre />; ativo = 'sobre' }
  else if (p0 === 'entrar') { pagina = <Entrar />; ativo = 'equipe' }
  else if (p0 === 'equipe') { pagina = <Equipe partes={partes} params={params} />; ativo = 'equipe' }
  else pagina = <main className="pagina"><div className="miolo"><h1>Página não encontrada</h1><a href="#/">Voltar ao início</a></div></main>
  return (
    <AppCtx.Provider value={ctx}>
      <Menu ativo={ativo} />
      {pagina}
      {p0 && <Rodape />}
      {toast && <div className={'toast ' + (toast.t || '')} role="status">{toast.m}</div>}
    </AppCtx.Provider>
  )
}
