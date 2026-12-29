import { useState } from 'react'
import { useApp, Confirmar, Modal, CampoTexto } from './util'
import { formatarMeta, formatarValor, nomeIndicador, CORES_LINHA } from '../calc'
import type { Indicador, Objetivo, Acao } from '../tipos'
import type { Tabela } from '../dados/aplicar'

// Estrutura do PRI: só a CEAR. Cada gravação pede justificativa e entra no histórico.
export default function Estrutura({ codigo }: { codigo: number }) {
  const { base, ix, repo, recarregar, avisar } = useApp()
  const [ed, setEd] = useState<null | { tipo: 'macro' | 'objetivo' | 'indicador' | 'acao'; dados: Record<string, unknown>; novo: boolean }>(null)
  const [del, setDel] = useState<null | { t: Tabela; chave: Record<string, unknown>; nome: string }>(null)
  if (!codigo) return (
    <section className="secao"><h2>Estrutura do PRI</h2><p>Escolha a macrorregião para editar prioridade, diretriz, objetivos, indicadores, metas e ações.</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{[...base.macros].sort((a, b) => a.nome.localeCompare(b.nome)).map(m => <a key={m.codigo} className="btn" href={`#/equipe/estrutura/${m.codigo}`}>{m.nome}</a>)}</div></section>
  )
  const m = ix.macro(codigo)
  const gravar = async (t: Tabela, dados: Record<string, unknown>, just: string) => {
    try { await repo.salvar(t, dados, just); await recarregar(); avisar('Alteração salva e registrada no histórico.', 'ok'); return true } catch (e) { avisar((e as Error).message, 'erro'); return false }
  }
  const proxNum = (l: { numero: number }[]) => Math.max(0, ...l.map(x => (x.numero > 900 ? 0 : x.numero))) + 1
  return (
    <>
      <section className="secao">
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <h2>Estrutura · {m.nome}</h2><span><a className="btn peq" href="#/equipe/estrutura">Trocar macro</a> <a className="btn peq" href={`#/macro/${codigo}`}>Ver no painel</a></span></div>
        <p className="peq suave">Alterações estruturais são feitas só pela CEAR. Pedidos das URS chegam por e-mail ou formulário.</p>
        <div className="antes-depois" style={{ gridTemplateColumns: '1fr' }}>
          <div><b>Linha de cuidado:</b> {m.linha_cuidado}<br /><b>Prioridade sanitária:</b> {m.prioridade_oficial}<br /><b>Diretriz:</b> {ix.diretriz(codigo)}</div></div>
        <button className="btn peq" style={{ marginTop: 8 }} onClick={() => setEd({ tipo: 'macro', novo: false, dados: { codigo, linha_cuidado: m.linha_cuidado, prioridade_oficial: m.prioridade_oficial, diretriz: ix.diretriz(codigo) } })}>✎ Editar prioridade, diretriz e linha de cuidado</button>
      </section>
      {ix.objetivos(codigo).map(o => <section key={o.id} className="secao">
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="caixa-titulo">Objetivo {o.numero}</span><span style={{ flex: 1 }}>{o.descricao || <i className="suave">sem descrição</i>}</span>
          <button className="btn peq" onClick={() => setEd({ tipo: 'objetivo', novo: false, dados: { ...o } })}>Editar</button>
          <button className="btn peq perigo" onClick={() => setDel({ t: 'objetivo', chave: { id: o.id }, nome: `Objetivo ${o.numero}` })}>Excluir</button>
        </div>
        {ix.indicadores(codigo).filter(i => i.objetivo_id === o.id).map(i => <BlocoIndicador key={i.id} ind={i} aoEditar={() => setEd({ tipo: 'indicador', novo: false, dados: { ...i } })}
          aoExcluir={() => setDel({ t: 'indicador', chave: { id: i.id }, nome: `Indicador ${i.numero}` })}
          aoAcao={(a, novo) => setEd({ tipo: 'acao', novo, dados: a })} aoExcluirAcao={a => setDel({ t: 'acao', chave: { id: a.id }, nome: `Ação "${a.descricao.slice(0, 50)}"` })} gravar={gravar} />)}
        <button className="btn peq prim" style={{ marginTop: 10 }} onClick={() => { const ni = proxNum(base.indicadores.filter(x => x.codigo_macro === codigo)); setEd({ tipo: 'indicador', novo: true, dados: { id: `${codigo}-I${ni}`, codigo_macro: codigo, objetivo_id: o.id, numero: ni, ordem: ni, nome: '', nome_curto: null, meta_texto: '', unidade: null, unidade_origem: 'cear', polaridade: null, polaridade_origem: 'cear', tipo_meta: 'valor_alvo', periodicidade: null, valor_referencia: null, valor_referencia_texto: null, ano_referencia: null, fonte: null, formula: null } }) }}>+ Adicionar indicador</button>
      </section>)}
      <button className="btn prim" onClick={() => { const n = proxNum(ix.objetivos(codigo)); setEd({ tipo: 'objetivo', novo: true, dados: { id: `${codigo}-O${n}`, codigo_macro: codigo, numero: n, descricao: '' } }) }}>+ Adicionar objetivo</button>

      {ed && <Editor ed={ed} aoFechar={() => setEd(null)} aoSalvar={async (dados, just) => {
        const t: Tabela = ed.tipo === 'macro' ? 'macrorregiao' : ed.tipo
        if (await gravar(t, dados, just)) setEd(null)
      }} />}
      {del && <Confirmar titulo={`Excluir ${del.nome}?`} perigo pedirJustificativa rotulo="Excluir" texto={<p>A exclusão fica registrada no histórico. Registros com vínculos (indicadores, ações, metas ou apurações) não podem ser excluídos: exclua ou mova os vínculos antes.</p>}
        aoFechar={() => setDel(null)} aoConfirmar={async j => { try { await repo.excluir(del.t, del.chave, j); await recarregar(); avisar('Excluído.', 'ok'); setDel(null) } catch (e) { avisar((e as Error).message, 'erro') } }} />}
    </>
  )
}

function BlocoIndicador({ ind, aoEditar, aoExcluir, aoAcao, aoExcluirAcao, gravar }: { ind: Indicador; aoEditar: () => void; aoExcluir: () => void; aoAcao: (a: Record<string, unknown>, novo: boolean) => void; aoExcluirAcao: (a: Acao) => void; gravar: (t: Tabela, d: Record<string, unknown>, j: string) => Promise<boolean> }) {
  const { ix, base, repo, recarregar, avisar } = useApp()
  const acoes = ix.acoes(ind.id)
  const [meta, setMeta] = useState<null | { ano: number; valor: string; texto: string; novo: boolean }>(null)
  const [delMeta, setDelMeta] = useState<number | null>(null)
  const metas = base.metas.filter(m => m.indicador_id === ind.id).sort((a, b) => a.ano - b.ano)
  const mover = async (a: Acao, d: -1 | 1) => {
    const i = acoes.indexOf(a), b = acoes[i + d]; if (!b) return
    await gravar('acao', { id: a.id, ordem: b.ordem }, 'Reordenação das ações'); await gravar('acao', { id: b.id, ordem: a.ordem === b.ordem ? a.ordem + d : a.ordem }, 'Reordenação das ações')
  }
  return (
    <div style={{ borderTop: '1px solid var(--linha)', marginTop: 12, paddingTop: 10 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'start', flexWrap: 'wrap' }}>
        <span className="bola">{ind.numero > 900 ? '?' : ind.numero}</span><div style={{ flex: 1 }}><b>{ind.nome}</b>{ind.nome_curto && <div className="peq suave">Nome curto: {ind.nome_curto}</div>}
          <div className="peq suave">Unidade: {ind.unidade || '—'}{ind.unidade_origem === 'inferida' ? ' (inferida)' : ''} · Polaridade: {ind.polaridade || '—'}{ind.polaridade_origem === 'inferida' ? ' (inferida)' : ''} · Periodicidade: {ind.periodicidade || '—'} · Tipo de meta: {ind.tipo_meta}</div></div>
        <button className="btn peq" onClick={aoEditar}>Editar indicador</button><button className="btn peq perigo" onClick={aoExcluir}>Excluir</button>
      </div>
      <div className="peq" style={{ margin: '6px 0 6px 34px' }}><b>Metas por ano:</b> {metas.map(m => <span key={m.ano} className="pilula" style={{ marginRight: 6 }}>{m.ano}: {formatarMeta(m, ind)} <button className="fechar" style={{ fontSize: 13 }} onClick={() => setMeta({ ano: m.ano, valor: m.valor === null ? '' : String(m.valor), texto: m.texto || '', novo: false })} title="Editar">✎</button><button className="fechar" style={{ fontSize: 13 }} onClick={() => setDelMeta(m.ano)} title="Excluir">×</button></span>)}
        <button className="btn peq" onClick={() => setMeta({ ano: Math.max(ix.anoRecente, ...metas.map(m => m.ano)) + (metas.some(m => m.ano === ix.anoRecente) ? 1 : 0), valor: '', texto: '', novo: true })}>+ Adicionar meta</button></div>
      <div style={{ marginLeft: 34 }}>
        {acoes.map((a, k) => <div key={a.id} className="peq" style={{ display: 'flex', gap: 6, alignItems: 'center', padding: '4px 0', borderTop: '1px dashed var(--linha)' }}>
          <span style={{ flex: 1 }}>{k + 1}. {a.descricao}</span>
          <button className="btn peq" disabled={!k} onClick={() => mover(a, -1)} aria-label="Subir">↑</button><button className="btn peq" disabled={k === acoes.length - 1} onClick={() => mover(a, 1)} aria-label="Descer">↓</button>
          <button className="btn peq" onClick={() => aoAcao({ ...a }, false)}>Editar</button><button className="btn peq perigo" onClick={() => aoExcluirAcao(a)}>Excluir</button></div>)}
        <button className="btn peq" style={{ marginTop: 6 }} onClick={() => aoAcao({ id: `${ind.id}-A${Date.now().toString(36)}`, indicador_id: ind.id, ordem: (acoes[acoes.length - 1]?.ordem || 0) + 1, descricao: '', responsavel: null }, true)}>+ Adicionar ação</button>
      </div>
      {meta && <Modal titulo={`Meta do indicador ${ind.numero}`} aoFechar={() => setMeta(null)} rodape={<JustificarSalvar aoSalvar={async j => {
        const v = meta.valor.trim() ? Number(meta.valor.replace(',', '.')) : null
        if (v !== null && Number.isNaN(v)) return avisar('Valor inválido.', 'erro')
        if (!base.ciclos.some(c => c.ano === meta.ano)) return avisar(`O ciclo ${meta.ano} ainda não existe. Abra-o em "Ciclos e anos".`, 'erro')
        if (await gravar('meta', { indicador_id: ind.id, ano: meta.ano, valor: v, texto: meta.texto || null }, j)) setMeta(null)
      }} />}>
        <div className="linha-form"><label className="campo"><span>Ano</span><input type="number" value={meta.ano} disabled={!meta.novo} onChange={e => setMeta({ ...meta, ano: +e.target.value })} /></label>
          <label className="campo"><span>Valor numérico</span><input value={meta.valor} onChange={e => setMeta({ ...meta, valor: e.target.value })} /><small>{ind.unidade === 'percentual' ? 'Percentual em fração: 0,9 = 90%.' : ' '}</small></label>
          <label className="campo"><span>Meta em texto (se preenchida, é a exibida)</span><input value={meta.texto} onChange={e => setMeta({ ...meta, texto: e.target.value })} placeholder="ex.: Bom" /></label></div>
      </Modal>}
      {delMeta !== null && <Confirmar titulo={`Excluir a meta de ${delMeta}?`} perigo pedirJustificativa rotulo="Excluir" texto="A meta deixa de aparecer no painel. A exclusão fica no histórico." aoFechar={() => setDelMeta(null)}
        aoConfirmar={async j => { try { await repo.excluir('meta', { indicador_id: ind.id, ano: delMeta }, j); await recarregar(); avisar('Meta excluída.', 'ok') } catch (e) { avisar((e as Error).message, 'erro') } setDelMeta(null) }} />}
    </div>
  )
}

function JustificarSalvar({ aoSalvar }: { aoSalvar: (j: string) => void }) {
  const [j, setJ] = useState('')
  return <div style={{ display: 'flex', gap: 8, width: '100%', alignItems: 'center' }}><input style={{ flex: 1, border: '1.5px solid var(--borda)', borderRadius: 8, padding: '8px 10px' }} placeholder="Justificativa (obrigatória, fica no histórico)" value={j} onChange={e => setJ(e.target.value)} /><button className="btn prim" disabled={!j.trim()} onClick={() => aoSalvar(j)}>Salvar alterações</button></div>
}

function Editor({ ed, aoFechar, aoSalvar }: { ed: { tipo: string; dados: Record<string, unknown>; novo: boolean }; aoFechar: () => void; aoSalvar: (d: Record<string, unknown>, j: string) => void }) {
  const { ix, avisar } = useApp()
  const [d, setD] = useState(ed.dados)
  const s = (k: string) => (v: unknown) => setD(x => ({ ...x, [k]: v === '' ? null : v }))
  const titulo = { macro: 'Prioridade, diretriz e linha de cuidado', objetivo: ed.novo ? 'Novo objetivo' : 'Editar objetivo', indicador: ed.novo ? 'Novo indicador' : 'Editar indicador', acao: ed.novo ? 'Nova ação' : 'Editar ação' }[ed.tipo]
  const salvar = (j: string) => {
    if (ed.tipo === 'indicador' && !String(d.nome || '').trim()) return avisar('Informe o nome do indicador.', 'erro')
    if (ed.tipo === 'acao' && !String(d.descricao || '').trim()) return avisar('Informe a descrição da ação.', 'erro')
    if (ed.tipo === 'objetivo') { const n = Number(d.numero); if (ed.novo) d.id = `${d.codigo_macro}-O${n}` }
    if (ed.tipo === 'indicador' && ed.novo) d.id = `${d.codigo_macro}-I${d.numero}`
    const dados = ed.novo ? d : Object.fromEntries(Object.entries(d).filter(([k, v]) => k === 'id' || k === 'codigo' || JSON.stringify(v) !== JSON.stringify(ed.dados[k])))
    if (Object.keys(dados).length <= 1) return aoFechar()
    aoSalvar(dados, j)
  }
  const cod = (d.codigo_macro || d.codigo) as number
  return (
    <Modal titulo={titulo} aoFechar={aoFechar} largo rodape={<JustificarSalvar aoSalvar={salvar} />}>
      {ed.tipo === 'macro' && <>
        <label className="campo"><span>Linha de cuidado</span><select value={String(d.linha_cuidado || '')} onChange={e => s('linha_cuidado')(e.target.value)}>{Object.keys(CORES_LINHA).map(l => <option key={l}>{l}</option>)}</select><small>Define a cor da macro no mapa.</small></label>
        <CampoTexto r="Prioridade sanitária (texto oficial)" v={d.prioridade_oficial} f={s('prioridade_oficial')} area />
        <CampoTexto r="Diretriz" v={d.diretriz} f={s('diretriz')} area />
      </>}
      {ed.tipo === 'objetivo' && <>
        <label className="campo"><span>Número (define a ordem)</span><input type="number" value={Number(d.numero)} disabled={!ed.novo} onChange={e => s('numero')(+e.target.value)} /><small>{!ed.novo ? 'Para renumerar, crie o objetivo com o novo número e mova os indicadores.' : ''}</small></label>
        <CampoTexto r="Descrição" v={d.descricao} f={s('descricao')} area />
      </>}
      {ed.tipo === 'indicador' && <>
        <div className="linha-form">
          <label className="campo"><span>Número</span><input type="number" value={Number(d.numero)} disabled={!ed.novo} onChange={e => s('numero')(+e.target.value)} /></label>
          <label className="campo"><span>Objetivo</span><select value={String(d.objetivo_id)} onChange={e => s('objetivo_id')(e.target.value)}>{ix.objetivos(cod).map(o => <option key={o.id} value={o.id}>Objetivo {o.numero}</option>)}</select></label>
          <label className="campo"><span>Ordem na lista</span><input type="number" value={Number(d.ordem)} onChange={e => s('ordem')(+e.target.value)} /></label>
        </div>
        <CampoTexto r="Nome do indicador" v={d.nome} f={s('nome')} area />
        <CampoTexto r="Nome curto (usado nas listas; opcional)" v={d.nome_curto} f={s('nome_curto')} />
        <CampoTexto r="Meta, na íntegra" v={d.meta_texto} f={s('meta_texto')} area />
        <div className="linha-form">
          <label className="campo"><span>Unidade de medida</span><select value={String(d.unidade || '')} onChange={e => { s('unidade')(e.target.value); s('unidade_origem')('cear') }}><option value="">a definir</option><option value="percentual">Percentual</option><option value="absoluto">Número absoluto</option><option value="taxa">Taxa</option><option value="razao">Razão</option><option value="indice">Índice</option></select></label>
          <label className="campo"><span>Polaridade</span><select value={String(d.polaridade || '')} onChange={e => { s('polaridade')(e.target.value); s('polaridade_origem')('cear') }}><option value="">a definir</option><option value="maior_melhor">Maior melhor</option><option value="menor_melhor">Menor melhor</option><option value="nao_se_aplica">Não se aplica</option></select></label>
          <label className="campo"><span>Periodicidade</span><select value={String(d.periodicidade || '')} onChange={e => s('periodicidade')(e.target.value)}><option value="">a definir</option><option value="quadrimestral">Quadrimestral</option><option value="semestral">Semestral</option><option value="anual">Anual</option></select></label>
          <label className="campo"><span>Tipo de meta</span><select value={String(d.tipo_meta)} onChange={e => s('tipo_meta')(e.target.value)}><option value="valor_alvo">Valor-alvo</option><option value="variacao_relativa">Variação relativa (ex.: reduzir 5%)</option><option value="binaria">Implantação (sim/não)</option></select></label>
        </div>
        {d.tipo_meta !== 'valor_alvo' && <label style={{ display: 'block', marginBottom: 10 }}><input type="checkbox" checked={!!d.regra_alcance_validada} onChange={e => s('regra_alcance_validada')(e.target.checked)} /> Regra de alcance validada pela CEAR (compara o resultado com a meta numérica do ano)</label>}
        <div className="linha-form">
          <CampoTexto r="Valor de referência (como na ficha)" v={d.valor_referencia_texto} f={s('valor_referencia_texto')} />
          <label className="campo"><span>Valor de referência numérico</span><input value={d.valor_referencia === null || d.valor_referencia === undefined ? '' : String(d.valor_referencia)} onChange={e => s('valor_referencia')(e.target.value.trim() ? Number(e.target.value.replace(',', '.')) : null)} /><small>Percentual em fração: 0,8 = 80%.</small></label>
          <label className="campo"><span>Ano de referência</span><input type="number" value={d.ano_referencia ? Number(d.ano_referencia) : ''} onChange={e => s('ano_referencia')(e.target.value ? +e.target.value : null)} /></label>
        </div>
        <CampoTexto r="Fonte de informação" v={d.fonte} f={s('fonte')} area />
        <CampoTexto r="Fórmula de cálculo" v={d.formula} f={s('formula')} area />
      </>}
      {ed.tipo === 'acao' && <>
        <label className="campo"><span>Indicador ao qual a ação está vinculada</span><select value={String(d.indicador_id)} onChange={e => s('indicador_id')(e.target.value)}>{ix.indicadores(Number(String(d.indicador_id).split('-')[0])).map(i => <option key={i.id} value={i.id}>Indicador {i.numero} · {nomeIndicador(i).slice(0, 80)}</option>)}</select></label>
        <CampoTexto r="Descrição da ação" v={d.descricao} f={s('descricao')} area />
        <CampoTexto r="Responsável (área ou serviço, nunca nome de pessoa)" v={d.responsavel} f={s('responsavel')} />
      </>}
    </Modal>
  )
}
export type { Objetivo }
