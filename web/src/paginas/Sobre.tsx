// O que é o PRI (memória única, Parte 3.5). Textos gerais: só a CEAR altera (área da equipe → código).
const SITE = 'https://www.saude.mg.gov.br/estudos-assistenciais-e-regionalizacao/'
const PASSOS = [
  ['Macrorregião', 'O território: um conjunto de municípios e regiões de saúde.'],
  ['Prioridade sanitária', 'O problema de saúde que a macro escolheu enfrentar.'],
  ['Diretriz e objetivos', 'O caminho escolhido e o que precisa melhorar.'],
  ['Indicadores e metas', 'Como medir a melhora e onde se quer chegar em cada ano.'],
  ['Ações e serviços', 'O que a região faz, na prática, e quem é responsável.'],
]
const DOCS = [
  ['Planos · arquivo ZIP', 'Planos Regionais Integrados por Macrorregião', 'Os planos das 16 macrorregiões.', '#0B5FA5', 'var(--azul)'],
  ['Planilha · Excel', 'Prioridades Sanitárias do PRI', 'A prioridade de cada macrorregião.', '#12A15A', 'var(--verde)'],
  ['Painel · Power BI', 'Análises Situacionais de Saúde', 'O diagnóstico de saúde de cada território.', '#E8740C', 'var(--laranja)'],
  ['Site · SES/MG', 'Estudos Assistenciais e Regionalização', 'Todos os documentos no site oficial.', '#00969A', 'var(--petroleo)'],
]
const SIGLAS = [
  ['CIB', 'Comissão Intergestores Bipartite: onde Estado e municípios pactuam decisões do SUS em Minas.'],
  ['GTM', 'Grupo de Trabalho Macrorregional do PRI.'],
  ['PDR', 'Plano Diretor de Regionalização: define as regiões de saúde do estado.'],
  ['PRI', 'Planejamento Regional Integrado.'],
  ['Quadrimestre', 'Período de quatro meses: janeiro a abril, maio a agosto ou setembro a dezembro.'],
  ['RAS', 'Redes de Atenção à Saúde: os serviços organizados para cuidar da pessoa de forma contínua.'],
  ['SUS', 'Sistema Único de Saúde.'],
  ['URS', 'Unidade Regional de Saúde da SES/MG (Superintendência ou Gerência Regional).'],
]
export default function Sobre() {
  return (
    <main className="pagina"><div className="miolo" style={{ maxWidth: 980 }}>
      <section className="secao">
        <h1 style={{ fontSize: 40, color: 'var(--azul)' }}>O que é o PRI?</h1>
        <p style={{ fontSize: 20 }}>O Planejamento Regional Integrado (PRI) busca promover a equidade entre as regiões e o planejamento ascendente do Sistema Único de Saúde (SUS), ou seja, um planejamento que parte das necessidades de cada território.</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
          <div className="bloco-escuro"><b className="num" style={{ fontSize: 46 }}>16</b><div>macrorregiões de saúde</div><small>cada uma com a sua <b>prioridade sanitária</b></small></div>
          <div className="bloco-verde"><b className="num" style={{ fontSize: 46 }}>2024–2027</b><div>período dos planos</div><small>vigência dos planos macrorregionais</small></div>
        </div>
        <p className="peq suave">Fonte: Secretaria de Estado de Saúde de Minas Gerais, página <a href={SITE} target="_blank" rel="noreferrer">Estudos Assistenciais e Regionalização</a>.</p>
      </section>
      <section className="secao">
        <span className="caixa-titulo">Como o plano está organizado</span>
        <p>Do mais geral para o mais detalhado. No fim, as ações e os serviços garantem acesso e resolubilidade pelas Redes de Atenção à Saúde (RAS).</p>
        <ol style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10, listStyle: 'none', padding: 0 }}>
          {PASSOS.map(([t, d], i) => <li key={t} className="cartao" style={{ padding: 14, borderTop: '4px solid var(--azul)' }}><span className="bola cheia" style={{ background: 'var(--azul-f)', borderColor: 'var(--azul-f)' }}>{i + 1}</span><h3 style={{ fontSize: 16, margin: '8px 0 4px' }}>{t}</h3><span className="peq suave">{d}</span></li>)}
        </ol>
      </section>
      <section className="secao">
        <span className="caixa-titulo">Documentos oficiais</span>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 12, marginTop: 12 }}>
          {DOCS.map(([tipo, t, d, cor, corTexto]) => <a key={t} href={SITE} target="_blank" rel="noreferrer" className="cartao" style={{ padding: 16, display: 'grid', gridTemplateColumns: '44px 1fr auto', gap: 12, alignItems: 'center', textDecoration: 'none', color: 'var(--tinta)' }}>
            <span style={{ width: 44, height: 44, borderRadius: 10, background: cor, color: '#fff', display: 'grid', placeItems: 'center', fontSize: 20 }}>▤</span>
            <span><span className="rotulo" style={{ color: corTexto, fontSize: 11 }}>{tipo}</span><b style={{ display: 'block' }}>{t}</b><span className="peq suave">{d}</span></span><span>↗</span></a>)}
        </div>
        <p className="peq suave">Os endereços de cada documento serão confirmados pela CEAR. Por ora, todos levam à página oficial da SES/MG.</p>
      </section>
      <section className="secao">
        <span className="caixa-titulo">Siglas e termos</span>
        <table className="tab" style={{ marginTop: 10 }}><tbody>{SIGLAS.map(([s, d]) => <tr key={s}><td style={{ width: 140 }}><b>{s}</b></td><td>{d}</td></tr>)}</tbody></table>
      </section>
      <section className="bloco-escuro">
        <h2 style={{ fontSize: 22 }}>Dúvidas sobre o PRI ou sobre o painel?</h2>
        <p>Coordenação de Estudos Assistenciais Regionalizados (CEAR) · Subsecretaria de Regionalização</p>
        <a className="btn" href="mailto:near@saude.mg.gov.br">near@saude.mg.gov.br</a>
      </section>
    </div></main>
  )
}
