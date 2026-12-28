import { useEffect, useMemo, useState } from 'react'
import { useApp, Confirmar, Modal, SitAcao, ir } from '../componentes'
import { formatarDataHora, formatarValor, NOME_PERIODO, nomeIndicador, ROTULO_ACAO } from '../calc'
import type { Inconsistencia } from '../dados/repo'
import type { Alteracao, Indicador, RegistroHistorico, SituacaoAcao, Usuario } from '../tipos'
import Estrutura from './Estrutura'

// ------------------------------------------------------------ entrar
export function Entrar() {
  const { repo, recarregar, usuario } = useApp()
  const [email, setEmail] = useState(''); const [msg, setMsg] = useState('')
  const [filtro, setFiltro] = useState('')
  if (usuario) { ir('/equipe'); return null }
  return (
    <main className="pagina"><div className="miolo" style={{ maxWidth: 620 }}>
      <section className="secao">
        <h1 style={{ fontSize: 32 }}>Entrar na área da equipe</h1>
        <p>Acesso exclusivo da CEAR e das Unidades Regionais de Saúde cadastradas. Não há cadastro aberto: para pedir acesso, escreva para <a href="mailto:near@saude.mg.gov.br">near@saude.mg.gov.br</a>.</p>
        {repo.modo === 'supabase' ? <>
          <label className="campo"><span>E-mail institucional</span><input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="nome@saude.mg.gov.br" /></label>
          <button className="btn prim" disabled={!email.includes('@')} onClick={async () => setMsg(await repo.entrar(email))}>Enviar link de acesso</button>
          {msg && <p className="aviso info" style={{ marginTop: 12 }}>{msg}</p>}
        </> : <>
          <div className="aviso" style={{ marginBottom: 12 }}>Modo de demonstração: escolha um usuário de teste. No sistema publicado, a pessoa digita o e-mail e recebe um link de acesso.</div>
          <label className="campo"><span>Procurar URS</span><input value={filtro} onChange={e => setFiltro(e.target.value)} placeholder="Ex.: Varginha" /></label>
          <div style={{ display: 'grid', gap: 6, maxHeight: 420, overflow: 'auto' }}>
            {repo.usuariosDemo!().filter(u => u.nome.toLowerCase().includes(filtro.toLowerCase())).map(u =>
              <button key={u.id} className="btn" style={{ justifyContent: 'space-between' }} onClick={async () => { await repo.entrarDemo!(u.id); await recarregar(); ir('/equipe') }}>
                <span>{u.nome}</span><span className="pilula">{u.perfil === 'cear' ? 'Administrador CEAR' : 'URS'}</span></button>)}
          </div>
        </>}
      </section>
    </div></main>
  )
}

// ------------------------------------------------------------ casca da área da equipe
export default function Equipe({ partes, params }: { partes: string[]; params: URLSearchParams }) {
  const { usuario, repo, recarregar } = useApp()
  const [alts, setAlts] = useState<Alteracao[]>([])
  const [restaurar, setRestaurar] = useState(false)
  const atualizar = async () => { if (!repo.usuario()) return; try { setAlts(await repo.alteracoes()) } catch { setAlts([]) } }
  useEffect(() => { atualizar() }, [usuario, partes.join('/')])
  if (!usuario) { ir('/entrar'); return null }
  const cear = usuario.perfil === 'cear'
  const tela = partes[1] || 'inicio'
  const pend = alts.filter(a => a.status === 'enviada').length
  const itens: [string, string, boolean, number?][] = [
    ['inicio', cear ? 'Visão da equipe' : 'Minhas macros', true],
    ['editar', 'Editar apuração', true],
    ['alteracoes', cear ? 'Alterações para aprovar' : 'Minhas alterações', true, cear ? pend : alts.filter(a => a.status === 'devolvida').length],
    ['estrutura', 'Estrutura do PRI', cear],
    ['ciclos', 'Ciclos e anos', cear],
    ['usuarios', 'Usuários', cear],
    ['inconsistencias', 'Qualidade dos dados', cear],
    ['importacao', 'Importação de dados', cear],
    ['historico', 'Histórico', true],
  ]
  return (
    <main className="pagina"><div className="miolo">
      <div className="trilha"><span><a href="#/">Início</a> › Área da equipe</span>
        <span>Você entrou como <b>{usuario.nome}</b> ({cear ? 'Administrador CEAR' : 'URS ' + usuario.urs}) · <button className="btn peq" onClick={async () => { await repo.sair(); await recarregar(); ir('/') }}>Sair</button></span></div>
      <div className="equipe-grade">
        <nav className="equipe-menu" aria-label="Menu da equipe">
          {itens.filter(i => i[2]).map(([k, t, , n]) => <a key={k} href={`#/equipe/${k}`} className={tela === k ? 'ativo' : ''}>{t}{n ? <span className="pilula ambar">{n}</span> : null}</a>)}
          {repo.modo === 'demo' && <button className="btn peq" style={{ marginTop: 10 }} onClick={() => setRestaurar(true)}>Restaurar dados originais</button>}
          {restaurar && <Confirmar titulo="Restaurar dados originais" texto="Apagar todas as edições de demonstração feitas neste navegador?" rotulo="Restaurar" perigo aoFechar={() => setRestaurar(false)} aoConfirmar={() => { setRestaurar(false); repo.restaurarDemo!() }} />}
        </nav>
        <div>
          {tela === 'inicio' && <InicioEquipe alts={alts} />}
          {tela === 'editar' && <EditarApuracao codigo={Number(partes[2]) || 0} params={params} aoMudar={atualizar} alts={alts} />}
          {tela === 'alteracoes' && <Alteracoes alts={alts} aoMudar={atualizar} />}
          {tela === 'estrutura' && cear && <Estrutura codigo={Number(partes[2]) || 0} />}
          {tela === 'ciclos' && cear && <Ciclos />}
          {tela === 'usuarios' && cear && <Usuarios />}
          {tela === 'inconsistencias' && cear && <Inconsistencias />}
          {tela === 'importacao' && cear && <Importacao />}
          {tela === 'historico' && <Historico />}
        </div>
      </div>
    </div></main>
  )
}

export function macrosDoUsuario(u: Usuario, base: ReturnType<typeof useApp>['base']) {
  return u.perfil === 'cear' ? base.macros.map(m => m.codigo) : base.urs.find(x => x.nome === u.urs)?.macros || []
}

function InicioEquipe({ alts }: { alts: Alteracao[] }) {
  const { usuario, base, ix } = useApp()
  const cods = macrosDoUsuario(usuario!, base)
  const cont = (c: number, s: string) => alts.filter(a => a.codigo_macro === c && a.status === s).length
  return (
    <section className="secao">
      <h2>{usuario!.perfil === 'cear' ? 'Acompanhamento das macrorregiões' : 'Macrorregiões da sua abrangência'}</h2>
      <p className="suave peq">{usuario!.perfil === 'cear' ? 'Situação das alterações por macro. Ordem alfabética, sem ranking.' : 'Conforme a Planilha de Regionalização Versão 2026. Tudo o que você altera fica em rascunho até a CEAR aprovar.'}</p>
      <div className="rolar-x"><table className="tab"><thead><tr><th>Macrorregião</th><th className="n">Rascunhos</th><th className="n">Enviadas</th><th className="n">Devolvidas</th><th className="n">Aprovadas</th><th>Última alteração</th><th /></tr></thead>
        <tbody>{cods.map(c => ix.macro(c)).sort((a, b) => a.nome.localeCompare(b.nome)).map(m => {
          const ult = alts.filter(a => a.codigo_macro === m.codigo).sort((a, b) => b.criada_em.localeCompare(a.criada_em))[0]
          return <tr key={m.codigo}><td><b>{m.nome}</b></td><td className="n">{cont(m.codigo, 'rascunho')}</td><td className="n">{cont(m.codigo, 'enviada')}</td><td className="n">{cont(m.codigo, 'devolvida')}</td><td className="n">{cont(m.codigo, 'aprovada')}</td><td className="peq">{ult ? formatarDataHora(ult.criada_em) : '—'}</td>
            <td><a className="btn peq" href={`#/equipe/editar/${m.codigo}`}>Editar apuração</a></td></tr>
        })}</tbody></table></div>
    </section>
  )
}

// ------------------------------------------------------------ edição da apuração (URS e CEAR)
const RE_PESSOAL = [/[\w.+-]+@[\w-]+\.[\w.]+/, /(\(?\d{2}\)?\s?)?9?\d{4}[-\s]\d{4}/]
const paraTela = (v: number | null, i: Indicador) => (v === null ? '' : i.unidade === 'percentual' && Math.abs(v) <= 1.5 ? String(+(v * 100).toFixed(4)).replace('.', ',') : String(v).replace('.', ','))
function daTela(s: string, i: Indicador): number | null | 'erro' {
  const t = s.trim().replace('%', '').replace(/\./g, '').replace(',', '.')
  if (!t) return null
  const n = Number(t); if (Number.isNaN(n)) return 'erro'
  return i.unidade === 'percentual' ? n / 100 : n
}

function EditarApuracao({ codigo, params, aoMudar, alts }: { codigo: number; params: URLSearchParams; aoMudar: () => Promise<void>; alts: Alteracao[] }) {
  const { usuario, base, ix, repo, avisar, recarregar } = useApp()
  const cods = macrosDoUsuario(usuario!, base)
  const cod = cods.includes(codigo) ? codigo : 0
  const [ano, setAno] = useState(Number(params.get('ciclo')) || ix.anoRecente)
  const [pedido, setPedido] = useState<null | ((j: string | null) => void)>(null)
  if (!cod) return (
    <section className="secao"><h2>Editar apuração</h2><p>Escolha a macrorregião:</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{cods.map(c => ix.macro(c)).sort((a, b) => a.nome.localeCompare(b.nome)).map(m => <a key={m.codigo} className="btn" href={`#/equipe/editar/${m.codigo}`}>{m.nome}</a>)}</div></section>
  )
  const m = ix.macro(cod)
  const cear = usuario!.perfil === 'cear'
  const meus = alts.filter(a => a.codigo_macro === cod && a.autor === usuario!.id && a.status === 'rascunho')
  const enviarTodos = async () => { for (const a of meus) await repo.enviar(a.id); await aoMudar(); avisar(`${meus.length} alteração(ões) enviada(s) para aprovação da CEAR.`, 'ok') }
  const registrar = async (a: Parameters<typeof repo.salvarRascunho>[0], dadosDiretos: Record<string, unknown>, tabela: 'medicao' | 'acao_ciclo') => {
    if (cear) {
      const just = await new Promise<string | null>(res => setPedido(() => res))
      if (just === null) return
      await repo.salvar(tabela, dadosDiretos, just); await recarregar(); avisar('Alteração gravada e publicada no painel.', 'ok')
    } else { await repo.salvarRascunho(a); await aoMudar(); avisar('Salvo como rascunho. Envie para aprovação quando terminar.', 'ok') }
  }
  return (
    <>
      <section className="secao">
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <h2>Editar apuração · {m.nome}</h2>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>Ciclo <select value={ano} onChange={e => setAno(+e.target.value)} style={{ border: '1.5px solid #c9d2db', borderRadius: 8, padding: '6px 10px' }}>{ix.anos.map(a => <option key={a}>{a}</option>)}</select></label>
        </div>
        {cear ? <p className="aviso info">Como administrador CEAR, suas alterações são gravadas diretamente, com justificativa e registro no histórico.</p>
          : <p className="aviso info">Suas alterações ficam em <b>rascunho</b>. Quando terminar, clique em <b>Enviar para aprovação</b>. Nada aparece no painel público antes da aprovação da CEAR.</p>}
        {pedido && <Confirmar titulo="Justificativa da alteração" texto="A alteração será gravada e publicada no painel. A justificativa fica no histórico." rotulo="Gravar e publicar" pedirJustificativa aoFechar={() => { pedido(null); setPedido(null) }} aoConfirmar={j => { pedido(j); setPedido(null) }} />}
        {!cear && <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><button className="btn prim" disabled={!meus.length} onClick={enviarTodos}>Enviar para aprovação ({meus.length})</button><span className="peq suave">{meus.length ? `${meus.length} rascunho(s) desta macro` : 'Nenhum rascunho pendente'}</span></div>}
      </section>
      {ix.objetivos(cod).map(o => <section key={o.id} className="secao">
        <span className="caixa-titulo">Objetivo {o.numero}</span> <span className="peq">{o.descricao}</span>
        {ix.indicadores(cod).filter(i => i.objetivo_id === o.id).map(i => <EditarIndicador key={i.id + ano} ind={i} ano={ano} alts={alts} registrar={registrar} />)}
      </section>)}
    </>
  )
}

type Registrar = (a: Parameters<ReturnType<typeof useApp>['repo']['salvarRascunho']>[0], direto: Record<string, unknown>, t: 'medicao' | 'acao_ciclo') => Promise<void>

function EditarIndicador({ ind, ano, alts, registrar }: { ind: Indicador; ano: number; alts: Alteracao[]; registrar: Registrar }) {
  const { ix, avisar } = useApp()
  const periodos = ind.periodicidade === 'semestral' ? ['S1', 'S2'] : ['Q1', 'Q2', 'Q3']
  const ms = ix.medicoes(ind.id, ano)
  const pend = (chave: Record<string, unknown>, campo: string) => alts.find(a => ['rascunho', 'enviada', 'devolvida'].includes(a.status) && a.campo === campo && JSON.stringify(a.chave) === JSON.stringify(chave))
  const meta = ix.meta(ind.id, ano)
  return (
    <div style={{ borderTop: '1px solid var(--linha)', marginTop: 14, paddingTop: 12 }}>
      <b>Indicador {ind.numero}.</b> {ind.nome}
      <div className="peq suave">Meta {ano}: {meta ? formatarValor(meta.valor, ind, meta.texto) : '—'} · Unidade: {ind.unidade || 'a definir'}{ind.unidade === 'percentual' ? ' (digite o número em %, ex.: 94,8)' : ''} · Periodicidade: {ind.periodicidade || 'a definir'}</div>
      <div className="linha-form" style={{ marginTop: 8 }}>{periodos.map(p => {
        const m = ms.find(x => x.periodo === p)
        const chave = { indicador_id: ind.id, ano, periodo: p, recorte: '' }
        return <CampoPeriodo key={p} rotulo={`${NOME_PERIODO[p]} ${ano}`} ind={ind} valor={m?.valor ?? null} obs={m?.observacao ?? ''} texto={m?.valor_texto ?? null}
          pendente={pend(chave, 'valor')} aoSalvar={async (v, obs) => {
            const desc = `${ix.macro(ind.codigo_macro).nome} · Indicador ${ind.numero} · ${NOME_PERIODO[p]} ${ano}`
            if (v !== (m?.valor ?? null)) await registrar({ codigo_macro: ind.codigo_macro, tabela: 'medicao', chave, campo: 'valor', valor_atual: m?.valor ?? null, valor_proposto: v, justificativa: null, descricao: desc + ' · valor' }, { ...chave, valor: v, estado: 'informado' }, 'medicao')
            if (obs !== (m?.observacao ?? '')) await registrar({ codigo_macro: ind.codigo_macro, tabela: 'medicao', chave, campo: 'observacao', valor_atual: m?.observacao ?? null, valor_proposto: obs || null, justificativa: null, descricao: desc + ' · observação' }, { ...chave, observacao: obs || null }, 'medicao')
            if (v === (m?.valor ?? null) && obs === (m?.observacao ?? '')) avisar('Nada mudou.')
          }} />
      })}</div>
      <details style={{ marginTop: 8 }}><summary className="peq" style={{ cursor: 'pointer', color: 'var(--azul)', fontWeight: 700 }}>Ações deste indicador ({ix.acoes(ind.id).length})</summary>
        {ix.acoes(ind.id).map(a => <EditarAcao key={a.id} acaoId={a.id} descricao={a.descricao} ano={ano} codigo={ind.codigo_macro} pend={pend} registrar={registrar} />)}
      </details>
    </div>
  )
}

function CampoPeriodo({ rotulo, ind, valor, obs, texto, pendente, aoSalvar }: { rotulo: string; ind: Indicador; valor: number | null; obs: string; texto: string | null; pendente?: Alteracao; aoSalvar: (v: number | null, obs: string) => Promise<void> }) {
  const [v, setV] = useState(paraTela(valor, ind)); const [o, setO] = useState(obs); const [erro, setErro] = useState('')
  return (
    <div className="cartao" style={{ padding: 10 }}>
      <div className="rotulo">{rotulo}</div>
      <label className="campo" style={{ margin: '4px 0' }}><span className="peq">Valor{ind.unidade === 'percentual' ? ' (%)' : ''}</span><input inputMode="decimal" value={v} onChange={e => { setV(e.target.value); setErro('') }} placeholder={texto || 'sem valor'} /></label>
      <label className="campo" style={{ margin: '4px 0' }}><span className="peq">Observação</span><input value={o} onChange={e => setO(e.target.value)} placeholder="ex.: parcial" /></label>
      {erro && <div className="peq" style={{ color: '#9b3b2e' }}>{erro}</div>}
      {pendente && <div className="peq"><span className="pilula ambar">{pendente.status === 'enviada' ? 'aguardando CEAR' : pendente.status}</span> proposto: {formatarValor(pendente.valor_proposto as number, ind)}</div>}
      <button className="btn peq" style={{ marginTop: 6 }} onClick={async () => { const n = daTela(v, ind); if (n === 'erro') return setErro('Digite só números (ex.: 94,8). Deixe vazio se não houver valor.'); await aoSalvar(n, o) }}>Salvar</button>
      <div className="peq suave" style={{ marginTop: 4 }}>Campo vazio = sem valor (não é zero).</div>
    </div>
  )
}

function EditarAcao({ acaoId, descricao, ano, codigo, pend, registrar }: { acaoId: string; descricao: string; ano: number; codigo: number; pend: (c: Record<string, unknown>, campo: string) => Alteracao | undefined; registrar: Registrar }) {
  const { ix } = useApp()
  const ac = ix.acaoCiclo(acaoId, ano)
  const [s, setS] = useState<SituacaoAcao>(ac?.situacao || 'em_apuracao'); const [r, setR] = useState(ac?.relato || '')
  const [alerta, setAlerta] = useState(false)
  const chave = { acao_id: acaoId, ano }
  const salvar = async () => {
    const desc = `${ix.macro(codigo).nome} · Ação "${descricao.slice(0, 60)}" · ${ano}`
    if (s !== (ac?.situacao || 'em_apuracao')) await registrar({ codigo_macro: codigo, tabela: 'acao_ciclo', chave, campo: 'situacao', valor_atual: ac?.situacao ?? null, valor_proposto: s, justificativa: null, descricao: desc + ' · situação' }, { ...chave, situacao: s, situacao_origem: 'cear' }, 'acao_ciclo')
    if (r !== (ac?.relato || '')) await registrar({ codigo_macro: codigo, tabela: 'acao_ciclo', chave, campo: 'relato', valor_atual: ac?.relato ?? null, valor_proposto: r || null, justificativa: null, descricao: desc + ' · relato' }, { ...chave, relato: r || null, situacao: s }, 'acao_ciclo')
  }
  const p1 = pend(chave, 'situacao'), p2 = pend(chave, 'relato')
  return (
    <div style={{ background: 'var(--nevoa2)', borderRadius: 8, padding: 10, margin: '8px 0' }}>
      <b className="peq">{descricao}</b>
      <div className="linha-form" style={{ gridTemplateColumns: '220px 1fr', marginTop: 6 }}>
        <label className="campo"><span className="peq">Situação</span><select value={s} onChange={e => setS(e.target.value as SituacaoAcao)}>{(['realizada', 'em_andamento', 'nao_realizada', 'em_apuracao', 'excluida'] as SituacaoAcao[]).map(x => <option key={x} value={x}>{ROTULO_ACAO[x]}</option>)}</select></label>
        <label className="campo"><span className="peq">Relato da macrorregião</span><textarea value={r} onChange={e => setR(e.target.value)} style={{ minHeight: 60 }} /><small>Não escreva nomes, e-mails ou telefones de pessoas: o relato é público.</small></label>
      </div>
      {(p1 || p2) && <div className="peq"><span className="pilula ambar">alteração pendente</span></div>}
      <button className="btn peq" onClick={() => (RE_PESSOAL.some(x => x.test(r)) ? setAlerta(true) : salvar())}>Salvar</button>
      {alerta && <Confirmar titulo="Possível dado pessoal no relato" texto="O relato parece conter e-mail ou telefone. Relatos são públicos. Revise o texto antes de salvar." rotulo="Salvar mesmo assim" aoFechar={() => setAlerta(false)} aoConfirmar={async () => { setAlerta(false); await salvar() }} />}
    </div>
  )
}

// ------------------------------------------------------------ alterações e aprovação
const ROT_STATUS: Record<string, [string, string]> = { rascunho: ['Rascunho', ''], enviada: ['Aguardando CEAR', 'ambar'], aprovada: ['Aprovada', 'verde'], devolvida: ['Devolvida', 'verm'], cancelada: ['Cancelada', ''] }
function mostrar(v: unknown, a: Alteracao, ix: ReturnType<typeof useApp>['ix']) {
  if (v === null || v === undefined || v === '') return '(vazio)'
  if (a.tabela === 'medicao' && a.campo === 'valor') { const i = ix.b.indicadores.find(x => x.id === a.chave.indicador_id); return i ? formatarValor(v as number, i) : String(v) }
  if (a.campo === 'situacao') return ROTULO_ACAO[v as SituacaoAcao] || String(v)
  return String(v)
}
function Alteracoes({ alts, aoMudar }: { alts: Alteracao[]; aoMudar: () => Promise<void> }) {
  const { usuario, repo, ix, avisar, recarregar } = useApp()
  const cear = usuario!.perfil === 'cear'
  const [filtro, setFiltro] = useState(cear ? 'enviada' : '')
  const [devolver, setDevolver] = useState<Alteracao | null>(null); const [motivo, setMotivo] = useState('')
  const lista = alts.filter(a => !filtro || a.status === filtro)
  const acao = async (f: () => Promise<void>, msg: string) => { try { await f(); await aoMudar(); await recarregar(); avisar(msg, 'ok') } catch (e) { avisar((e as Error).message, 'erro') } }
  return (
    <section className="secao">
      <h2>{cear ? 'Alterações para aprovar' : 'Minhas alterações'}</h2>
      <div className="filtros" style={{ marginTop: 10 }}>{['', 'rascunho', 'enviada', 'devolvida', 'aprovada'].map(s => <button key={s} className={'tag' + (filtro === s ? ' ativo' : '')} onClick={() => setFiltro(s)}>{s ? ROT_STATUS[s][0] : 'Todas'} ({alts.filter(a => !s || a.status === s).length})</button>)}</div>
      {!lista.length && <p className="aviso info">Nenhuma alteração aqui.</p>}
      {lista.map(a => <div key={a.id} style={{ borderTop: '1px solid var(--linha)', padding: '12px 0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <b>{a.descricao}</b><span className={'pilula ' + ROT_STATUS[a.status][1]}>{ROT_STATUS[a.status][0]}</span></div>
        <div className="peq suave">Por {a.autor_nome}{a.urs ? ` (URS ${a.urs})` : ''} · {formatarDataHora(a.criada_em)}{a.enviada_em ? ` · enviada ${formatarDataHora(a.enviada_em)}` : ''}{a.decidida_em ? ` · decidida por ${a.decidida_por} em ${formatarDataHora(a.decidida_em)}` : ''}</div>
        <div className="antes-depois" style={{ marginTop: 6 }}><div><span className="rotulo">Antes</span><br />{mostrar(a.valor_atual, a, ix)}</div><div className="novo"><span className="rotulo">Depois</span><br />{mostrar(a.valor_proposto, a, ix)}</div></div>
        {a.motivo_devolucao && <p className="aviso erro peq" style={{ margin: '6px 0' }}>Motivo da devolução: {a.motivo_devolucao}</p>}
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          {cear && a.status === 'enviada' && <><button className="btn verde peq" onClick={() => acao(() => repo.aprovar(a.id), 'Alteração aprovada e publicada no painel.')}>✓ Aprovar</button><button className="btn perigo peq" onClick={() => { setDevolver(a); setMotivo('') }}>Devolver</button></>}
          {a.autor === usuario!.id && ['rascunho', 'devolvida'].includes(a.status) && <><button className="btn prim peq" onClick={() => acao(() => repo.enviar(a.id), 'Enviada para aprovação da CEAR.')}>Enviar para aprovação</button><button className="btn peq" onClick={() => acao(() => repo.cancelar(a.id), 'Rascunho cancelado.')}>Cancelar rascunho</button></>}
        </div>
      </div>)}
      {devolver && <Modal titulo="Devolver alteração" aoFechar={() => setDevolver(null)} rodape={<><button className="btn" onClick={() => setDevolver(null)}>Cancelar</button><button className="btn prim perigo" disabled={!motivo.trim()} onClick={() => { const d = devolver; setDevolver(null); acao(() => repo.devolver(d.id, motivo), 'Alteração devolvida à URS.') }}>Devolver</button></>}>
        <p>{devolver.descricao}</p><label className="campo"><span>Motivo (a URS verá este texto)</span><textarea value={motivo} onChange={e => setMotivo(e.target.value)} /></label></Modal>}
    </section>
  )
}

// ------------------------------------------------------------ ciclos
function Ciclos() {
  const { base, repo, recarregar, avisar } = useApp()
  const [novo, setNovo] = useState(Math.max(...base.ciclos.map(c => c.ano)) + 1)
  const [conf, setConf] = useState(false)
  const salvar = async (ano: number, dados: Record<string, unknown>) => { try { await repo.salvar('ciclo', { ano, ...dados }, 'Ajuste do ciclo'); await recarregar(); avisar('Ciclo atualizado.', 'ok') } catch (e) { avisar((e as Error).message, 'erro') } }
  return (
    <section className="secao">
      <h2>Ciclos de monitoramento</h2>
      <p className="peq suave">Ciclo aberto: indicadores sem valor aparecem "Em apuração". Ciclo encerrado: aparecem "Não apurado". O período mais recente define o "dados até" do painel.</p>
      <table className="tab"><thead><tr><th>Ano</th><th>Situação</th><th>Períodos com dados</th><th>Dados até</th></tr></thead>
        <tbody>{[...base.ciclos].sort((a, b) => b.ano - a.ano).map(c => <tr key={c.ano}><td><b>{c.ano}</b></td>
          <td><select value={c.situacao} onChange={e => salvar(c.ano, { situacao: e.target.value })}><option value="aberto">Aberto (em coleta)</option><option value="fechado">Encerrado</option></select></td>
          <td>{['Q1', 'Q2', 'Q3'].map(p => <label key={p} style={{ marginRight: 10 }}><input type="checkbox" checked={c.periodos_cobertos.includes(p)} onChange={e => salvar(c.ano, { periodos_cobertos: e.target.checked ? [...c.periodos_cobertos, p].sort() : c.periodos_cobertos.filter(x => x !== p) })} /> {NOME_PERIODO[p]}</label>)}</td>
          <td><select value={c.dados_ate || ''} onChange={e => salvar(c.ano, { dados_ate: e.target.value || null })}><option value="">—</option>{['Q1', 'Q2', 'Q3'].map(p => <option key={p} value={p}>{NOME_PERIODO[p]}</option>)}</select></td></tr>)}</tbody></table>
      <h3 style={{ marginTop: 20 }}>Abrir novo ciclo</h3>
      <p className="peq">Cria o ano com a estrutura atual (objetivos, indicadores e ações). Metas e resultados começam vazios; as ações começam "Em apuração". Os ciclos anteriores continuam visíveis.</p>
      <div style={{ display: 'flex', gap: 10, alignItems: 'end' }}><label className="campo" style={{ margin: 0 }}><span>Ano</span><input type="number" value={novo} onChange={e => setNovo(+e.target.value)} style={{ width: 120 }} /></label><button className="btn prim" onClick={() => setConf(true)}>Abrir ciclo {novo}</button></div>
      {conf && <Confirmar titulo={`Abrir o ciclo ${novo}?`} texto={`O painel passará a mostrar ${novo} como período mais recente.`} rotulo="Abrir ciclo" aoFechar={() => setConf(false)}
        aoConfirmar={async () => { try { await repo.novoCiclo(novo, `Ciclo ${novo}`); await recarregar(); avisar(`Ciclo ${novo} aberto.`, 'ok') } catch (e) { avisar((e as Error).message, 'erro') } setConf(false) }} />}
    </section>
  )
}

// ------------------------------------------------------------ usuários
function Usuarios() {
  const { repo, base, avisar } = useApp()
  const [lista, setLista] = useState<Usuario[]>([]); const [ed, setEd] = useState<Usuario | null>(null)
  const carregar = async () => setLista(await repo.usuarios())
  useEffect(() => { carregar() }, [])
  return (
    <section className="secao">
      <div style={{ display: 'flex', justifyContent: 'space-between' }}><h2>Usuários</h2>
        <button className="btn prim" onClick={() => setEd({ id: repo.modo === 'demo' ? 'u' + Date.now() : '', nome: '', email: '', perfil: 'urs', urs: base.urs[0].nome, ativo: true })}>+ Adicionar usuário</button></div>
      <p className="peq suave">Uma conta por URS e as contas da CEAR. {repo.modo === 'supabase' ? 'Para criar o login, convide o e-mail no Supabase (Authentication → Users → Invite user) e depois cadastre o perfil aqui.' : 'Na demonstração há uma conta de teste por URS.'} Dados pessoais: nunca aparecem no painel público.</p>
      <div className="rolar-x"><table className="tab"><thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>URS</th><th>Macros que edita</th><th>Situação</th><th /></tr></thead>
        <tbody>{lista.map(u => <tr key={u.id}><td>{u.nome}</td><td className="peq">{u.email}</td><td>{u.perfil === 'cear' ? 'Administrador CEAR' : 'URS'}</td><td>{u.urs || '—'}</td>
          <td className="peq">{u.perfil === 'cear' ? 'Todas' : (base.urs.find(x => x.nome === u.urs)?.macros || []).map(c => base.macros.find(m => m.codigo === c)?.nome).join(', ')}</td>
          <td>{u.ativo ? <span className="pilula verde">Ativo</span> : <span className="pilula">Desativado</span>}</td><td><button className="btn peq" onClick={() => setEd(u)}>Editar</button></td></tr>)}</tbody></table></div>
      {ed && <Modal titulo="Usuário" aoFechar={() => setEd(null)} rodape={<><button className="btn" onClick={() => setEd(null)}>Cancelar</button><button className="btn prim" disabled={!ed.nome || !ed.email.includes('@')} onClick={async () => { try { await repo.salvarUsuario(ed); setEd(null); await carregar(); avisar('Usuário salvo.', 'ok') } catch (e) { avisar((e as Error).message, 'erro') } }}>Salvar</button></>}>
        <label className="campo"><span>Nome</span><input value={ed.nome} onChange={e => setEd({ ...ed, nome: e.target.value })} /></label>
        <label className="campo"><span>E-mail institucional</span><input value={ed.email} disabled={repo.modo === 'supabase' && !!ed.id} onChange={e => setEd({ ...ed, email: e.target.value })} /></label>
        <label className="campo"><span>Perfil</span><select value={ed.perfil} onChange={e => setEd({ ...ed, perfil: e.target.value as Usuario['perfil'] })}><option value="cear">Administrador CEAR</option><option value="urs">URS</option></select></label>
        {ed.perfil === 'urs' && <label className="campo"><span>URS</span><select value={ed.urs || ''} onChange={e => setEd({ ...ed, urs: e.target.value })}>{base.urs.map(u => <option key={u.nome}>{u.nome}</option>)}</select><small>A abrangência segue a Planilha de Regionalização Versão 2026.</small></label>}
        <label><input type="checkbox" checked={ed.ativo} onChange={e => setEd({ ...ed, ativo: e.target.checked })} /> Ativo (desmarque para bloquear o acesso)</label>
      </Modal>}
    </section>
  )
}

// ------------------------------------------------------------ histórico
function Historico() {
  const { repo } = useApp()
  const [h, setH] = useState<RegistroHistorico[]>([]); const [f, setF] = useState('')
  useEffect(() => { repo.historico().then(setH) }, [])
  const lista = h.filter(x => !f || JSON.stringify(x).toLowerCase().includes(f.toLowerCase())).slice(0, 300)
  const v = (x: unknown) => (x === null || x === undefined ? '—' : typeof x === 'object' ? JSON.stringify(x).slice(0, 200) : String(x).slice(0, 200))
  return (
    <section className="secao">
      <h2>Histórico de alterações</h2>
      <p className="peq suave">Registro automático de quem alterou, quando, o valor anterior e o novo, a justificativa e quem aprovou. O histórico não pode ser apagado pelo site.</p>
      <label className="campo"><span>Procurar</span><input value={f} onChange={e => setF(e.target.value)} placeholder="Ex.: 3101-I1, relato, Varginha" /></label>
      {!lista.length ? <p className="aviso info">Nenhum registro{repo.modo === 'demo' ? ' nesta demonstração ainda' : ''}.</p> :
        <div className="rolar-x"><table className="tab"><thead><tr><th>Quando</th><th>Quem</th><th>Registro</th><th>Campo</th><th>Antes</th><th>Depois</th><th>Justificativa</th><th>Aprovação</th></tr></thead>
          <tbody>{lista.map(x => <tr key={x.id} className="peq"><td>{formatarDataHora(x.quando)}</td><td>{x.autor}</td><td>{x.tabela} · {x.chave}</td><td>{x.campo || x.operacao}</td><td>{v(x.valor_antigo)}</td><td>{v(x.valor_novo)}</td><td>{x.justificativa || '—'}</td><td>{x.aprovado_por ? `${x.aprovado_por} (alteração nº ${x.alteracao_id})` : '—'}</td></tr>)}</tbody></table></div>}
    </section>
  )
}

// ------------------------------------------------------------ qualidade dos dados
type Inc = Inconsistencia
function Inconsistencias() {
  const { repo } = useApp()
  const [lista, setLista] = useState<Inc[]>([])
  useEffect(() => { repo.inconsistencias().then(setLista).catch(() => setLista([])) }, [])
  const [g, setG] = useState('corrigir'); const [macro, setMacro] = useState(''); const [tipo, setTipo] = useState('')
  const tipos = useMemo(() => [...new Set(lista.map(x => x.tipo))].sort(), [lista])
  const f = lista.filter(x => (!g || x.gravidade === g) && (!macro || x.macro === macro) && (!tipo || x.tipo === tipo))
  return (
    <section className="secao">
      <h2>Qualidade dos dados</h2>
      <p className="peq suave">Relatório gerado pelo importador nas planilhas de apuração 2025 e 2026 ({lista.length} apontamentos). "Corrigir": erro na planilha. "Validar": regra aplicada que a CEAR deve confirmar. A correção é feita na tela "Estrutura do PRI" ou "Editar apuração".</p>
      <div className="filtros">
        {['corrigir', 'validar', 'informativo', ''].map(x => <button key={x} className={'tag' + (g === x ? ' ativo' : '')} onClick={() => setG(x)}>{x || 'todos'} ({lista.filter(y => !x || y.gravidade === x).length})</button>)}
        <select value={macro} onChange={e => setMacro(e.target.value)}><option value="">Todas as macros</option>{[...new Set(lista.map(x => x.macro).filter(Boolean))].sort().map(m => <option key={m}>{m}</option>)}</select>
        <select value={tipo} onChange={e => setTipo(e.target.value)}><option value="">Todos os tipos</option>{tipos.map(t => <option key={t}>{t}</option>)}</select>
      </div>
      <div className="rolar-x"><table className="tab"><thead><tr><th>Ano</th><th>Macro</th><th>Aba · célula</th><th>Tipo</th><th>Mensagem</th></tr></thead>
        <tbody>{f.slice(0, 400).map((x, i) => <tr key={i} className="peq"><td>{x.ano || '—'}</td><td>{x.macro || '—'}</td><td>{x.aba} {x.celula}</td><td>{x.tipo}</td><td>{x.mensagem}</td></tr>)}</tbody></table></div>
      {f.length > 400 && <p className="peq suave">Mostrando 400 de {f.length}. Use os filtros.</p>}
    </section>
  )
}

function Importacao() {
  return (
    <section className="secao">
      <h2>Importação de dados</h2>
      <div className="aviso">A importação de planilhas pela tela entra na Entrega 4. Até lá, a carga é feita pelo importador da CEAR (pasta <code>importador/</code>), que gera a prévia e o relatório de qualidade.</div>
      <ol>
        <li>Selecionar o ano da apuração e enviar o arquivo Excel.</li>
        <li>O sistema identifica as abas "PA-", reconhece as macros pelo código e ignora abas BI, auxiliares vazias e duplicadas.</li>
        <li>Prévia: registros novos, atualizados, ignorados, inconsistências e possíveis duplicidades.</li>
        <li>A CEAR confirma. Nada é substituído sem confirmação; campos vazios não viram zero; relatos não são descartados.</li>
      </ol>
      <p className="peq suave">Ciclos já importados: 2025 (Planos de Ação - PRI apuração 2025.xlsx) e 2026 (Planos de Ação - PRI apuração 2026.xlsx, versão de 14/12/2026).</p>
    </section>
  )
}
export { nomeIndicador, SitAcao }
