import { useMemo, useRef, useState } from 'react'
import { useApp, MapaMinas, ir, ChipLinha } from '../componentes'
import { CORES_LINHA, contar, corLinha, formatarData, formatarNumero, formatarPct, resumoContagem, rotuloDadosAte, situacoesMacro } from '../calc'

export default function Inicio() {
  const { base, ix } = useApp()
  const [destaque, setDestaque] = useState<string | null>(null)
  const [hover, setHover] = useState<{ c: number; x: number; y: number } | null>(null)
  const [fixo, setFixo] = useState<number | null>(null)
  const area = useRef<HTMLDivElement>(null)
  const ano = ix.anoRecente
  const ciclo = ix.ciclo.get(ano)
  // Número de Minas: soma de todas as ações das macros (não média), no período mais recente.
  const minas = useMemo(() => contar(base.macros.flatMap(m => situacoesMacro(ix, m.codigo, ano))), [base, ix, ano])
  const linhas = Object.keys(CORES_LINHA).filter(l => base.macros.some(m => m.linha_cuidado === l))
  const atual = fixo ?? hover?.c ?? null
  const passar = (c: number | null, e?: React.MouseEvent) => {
    if (fixo) return
    if (c === null) return setHover(null)
    const r = area.current!.getBoundingClientRect()
    setHover({ c, x: e ? e.clientX - r.left : r.width / 2, y: e ? e.clientY - r.top : r.height / 2 })
  }
  const pos = hover && area.current ? { left: Math.min(hover.x + 18, area.current.clientWidth - 316), top: Math.max(10, Math.min(hover.y - 40, area.current.clientHeight - 330)) } : { left: 20, top: 60 }

  return (
    <main className="inicio">
      <section className="coluna" aria-label="Apresentação">
        <div><div className="painel-do">Painel do</div><div className="pri">PRI</div></div>
        <div className="cartao-pri"><b>Planejamento Regional Integrado</b><span>Minas Gerais · 2024–2027</span></div>
        <div className="execucao">
          <div className="rotulo" style={{ color: '#8FD3F4' }}>Execução das ações em Minas</div>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', margin: '8px 0 12px' }}>
            <span className="pct">{formatarPct(minas.pct)}</span><span>de execução das ações do PRI</span>
          </div>
          <div className="barra"><i style={{ width: (minas.pct || 0) + '%' }} /></div>
          <div className="trio">
            <div><small>Executadas</small><b>{formatarNumero(minas.realizada)}</b></div>
            <div><small>Em andamento</small><b>{formatarNumero(minas.em_andamento)}</b></div>
            <div><small>Não iniciadas</small><b>{formatarNumero(minas.nao_realizada)}</b></div>
            {minas.em_apuracao > 0 && <div><small>Em apuração</small><b>{formatarNumero(minas.em_apuracao)}</b></div>}
            {minas.excluida > 0 && <div><small>Excluídas a pedido da área</small><b>{formatarNumero(minas.excluida)}</b></div>}
            <div><small>Total de ações</small><b>{formatarNumero(minas.total)}</b></div>
          </div>
          <a className="btn" style={{ marginTop: 14, background: 'transparent', color: '#fff', borderColor: 'rgba(255,255,255,.6)' }} href="#/minas">Ver os números de Minas</a>
        </div>
      </section>

      <section className="area-mapa" ref={area} onMouseLeave={() => passar(null)}>
        <div className="topo-mapa">
          <h2>Clique na sua macrorregião no mapa</h2>
          <span className="selo-atualizado">↻ Painel atualizado em <b>{formatarData(base.atualizado_em)}</b> · dados até o {rotuloDadosAte(ciclo)}</span>
        </div>
        <div style={{ flex: 1, display: 'grid', placeItems: 'center', padding: '6px 0' }}>
          <div style={{ width: '100%', maxWidth: 820 }}>
            <MapaMinas destaque={destaque} selecionada={atual} aoPassar={passar} aoClicar={c => setFixo(f => (f === c ? null : c))} />
          </div>
        </div>
        {atual && <CartaoMacro codigo={atual} pos={fixo ? { left: 20, top: 60 } : pos} aoFechar={() => { setFixo(null); setHover(null) }} />}
        <div className="rotulo" style={{ textAlign: 'center', color: 'var(--noite)', margin: '4px 0 8px' }}>Prioridade sanitária · clique para destacar</div>
        <div className="filtros-linha">
          <button className={!destaque ? 'ativo' : ''} onClick={() => setDestaque(null)}>Todas</button>
          {linhas.map(l => <button key={l} className={destaque === l ? 'ativo' : ''} onClick={() => setDestaque(d => (d === l ? null : l))}><i className="cor-linha" style={{ background: corLinha(l)[0] }} />{l}</button>)}
        </div>
        <nav className="lista-macros-cel" aria-label="Lista de macrorregiões">
          {[...base.macros].sort((a, b) => a.nome.localeCompare(b.nome)).filter(m => !destaque || m.linha_cuidado === destaque).map(m =>
            <a key={m.codigo} href={`#/macro/${m.codigo}`}><i className="cor-linha" style={{ background: corLinha(m.linha_cuidado)[0] }} />{m.nome}<span className="suave peq" style={{ marginLeft: 'auto' }}>{m.linha_cuidado}</span></a>)}
        </nav>
      </section>
    </main>
  )
}

function CartaoMacro({ codigo, pos, aoFechar }: { codigo: number; pos: { left: number; top: number }; aoFechar: () => void }) {
  const { ix } = useApp()
  const m = ix.macro(codigo)
  const ano = ix.anoRecente
  const c = contar(situacoesMacro(ix, codigo, ano))
  const inds = ix.indicadores(codigo, ano)
  return (
    <div className="cartao-macro" style={pos} role="dialog" aria-label={`Macrorregião ${m.nome}`}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}><ChipLinha linha={m.linha_cuidado} /><button className="fechar" onClick={aoFechar} aria-label="Fechar">×</button></div>
      <h3>{m.nome}</h3>
      <p className="peq" style={{ margin: 0, display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{m.prioridade_oficial}</p>
      <div className="mini">
        <div><b>{ix.objetivos(codigo).length}</b><small>objetivos</small></div>
        <div><b>{inds.length}</b><small>indicadores</small></div>
        <div><b>{c.total}</b><small>ações</small></div>
        <div><b>{formatarPct(c.pct)}</b><small>execução {ano}</small></div>
      </div>
      <p className="peq suave" style={{ margin: '0 0 10px' }}>{resumoContagem(c)}</p>
      <button className="btn prim" style={{ width: '100%', justifyContent: 'center' }} onClick={() => ir(`/macro/${codigo}`)}>Abrir a macro →</button>
    </div>
  )
}
