"""Gera o SQL de correção de um ciclo a partir de duas versões de base.json (antes e depois).

Uso: python3 gerar_correcao_sql.py <base_antes.json> <base_depois.json> <ano> <pasta_saida>

Cada alteração confere o valor atual do banco. Se algum registro tiver sido editado depois da carga, ou se as
contagens finais não forem as da base nova, a transação inteira é desfeita e a diferença é informada.
"""
import collections, json, os, sys
from gerar_carga_sql import q

CHAVES = {"acao_ciclo": ("acao_id", "ano"), "medicao": ("indicador_id", "ano", "periodo", "recorte"), "indicador": ("id",)}
CAMPOS = {"acao_ciclo": ("situacao", "situacao_origem", "relato", "publicar_relato"), "medicao": ("valor", "valor_texto", "observacao", "estado"),
          "indicador": ("unidade", "unidade_origem")}
LISTA = {"acao_ciclo": "acao_ciclo", "medicao": "medicoes", "indicador": "indicadores"}
TIPO = {"situacao": "::text"}


def linhas(base, tabela, ano):
    out = {}
    for r in base[LISTA[tabela]]:
        if tabela != "indicador" and r["ano"] != ano:
            continue
        r = {**r, "recorte": r.get("recorte") or ""}
        out[tuple(r[k] for k in CHAVES[tabela])] = r
    return out


def cond(tabela, r, campos):
    c = [f"{k} = {q(r[k])}" for k in CHAVES[tabela]]
    return " and ".join(c + [f"{k}{TIPO.get(k, '')} is not distinct from {q(r[k])}" for k in campos])


def main(p_antes, p_depois, ano, pasta):
    a, d = json.load(open(p_antes)), json.load(open(p_depois))
    ano = int(ano)
    cmds = []
    for t in ("indicador", "medicao", "acao_ciclo"):
        A, D = linhas(a, t, ano), linhas(d, t, ano)
        if D.keys() - A.keys():
            raise SystemExit(f"{t}: registros novos não previstos: {sorted(D.keys() - A.keys())}")
        for k, r in A.items():
            if k not in D:
                cmds.append((t, k, f"delete from {t} where {cond(t, r, CAMPOS[t])}"))
                continue
            mud = [c for c in CAMPOS[t] if r[c] != D[k][c]]
            if mud:
                sets = ", ".join(f"{c} = {q(D[k][c])}" for c in mud)
                cmds.append((t, k, f"update {t} set {sets} where {cond(t, r, mud)}"))
    novas = {x["id"] for x in d["acoes"]}
    for x in a["acoes"]:
        if x["id"] not in novas:
            cmds.append(("acao", (x["id"],), f"delete from acao where id = {q(x['id'])} and descricao = {q(x['descricao'])}"))
    for x in d["indicador_ciclo"]:
        cmds.append(("indicador_ciclo", (x["indicador_id"], x["ano"]),
                     f"insert into indicador_ciclo(indicador_id, ano, situacao, nota) values ({q(x['indicador_id'])}, {x['ano']}, {q(x['situacao'])}, {q(x['nota'])})"))

    ind = {i["id"]: i["codigo_macro"] for i in d["indicadores"]}
    ac = {x["id"]: ind[x["indicador_id"]] for x in d["acoes"]}
    cont = collections.Counter((ac[x["acao_id"]], x["situacao"]) for x in d["acao_ciclo"] if x["ano"] == ano)

    copia = f"copia_{ano}_feedback"
    # todas as tabelas do painel, na ordem de 0001_estrutura.sql
    tabelas = ["macrorregiao", "urs", "urs_macro", "microrregiao", "municipio", "ciclo", "plano", "objetivo", "indicador", "meta", "medicao",
               "acao", "acao_ciclo", "perfil_usuario", "alteracao", "historico", "painel_atualizacao", "importacao", "inconsistencia"]
    sql1 = [f"-- 1. Cópia de segurança. Fica no próprio banco, no esquema {copia}, sem acesso pelo site.",
            "-- Se o esquema já existir, o comando falha e a cópia anterior é preservada.",
            "begin;", f"create schema {copia};", f"revoke all on schema {copia} from public;"]
    sql1 += [f"create table {copia}.{t} as table public.{t};" for t in tabelas]
    sql1 += ["commit;", " union all ".join(f"select '{t}' as tabela, (select count(*) from public.{t}) as original, (select count(*) from {copia}.{t}) as copia" for t in tabelas) + ";"]

    s = [f"-- 3. Correção dos dados do ciclo {ano}. Gerado por importador/gerar_correcao_sql.py. {len(cmds)} registros.",
         "-- Tudo ou nada: qualquer diferença desfaz a transação e informa o registro.",
         "begin;", "select set_config('pri.importando', 'sim', true);",
         f"select set_config('pri.justificativa', 'Correção do ciclo {ano} conforme feedback da CEAR (28/12/2026)', true);",
         "do $correcao$", "declare n int; v_dif text;", "begin",
         f"  if to_regclass('{copia}.acao_ciclo') is null then raise exception 'Faça a cópia de segurança antes (arquivo 1).'; end if;",
         "  if to_regclass('public.indicador_ciclo') is null then raise exception 'Execute a estrutura antes (arquivo 2).'; end if;",
         "  create temp table antes_outros on commit drop as select md5(coalesce(string_agg(x::text, '|' order by x::text), '')) h from ("
         f"select to_jsonb(m) x from medicao m where ano <> {ano} union all select to_jsonb(c) from acao_ciclo c where ano <> {ano} union all select to_jsonb(t) from meta t) s;"]
    for t, k, c in cmds:
        s += [f"  {c};", "  get diagnostics n = row_count;",
              f"  if n <> 1 then raise exception 'Registro diferente do esperado, nada foi gravado: % %', {q(t)}, {q(' · '.join(map(str, k)))}; end if;"]
    vals = ", ".join(f"({m}, {q(st)}, {n})" for (m, st), n in sorted(cont.items()))
    s += ["  -- conferência das contagens por macrorregião",
          "  select string_agg(format('macro %s, %s: esperado %s, obtido %s', coalesce(e.m, o.m), coalesce(e.s, o.s), coalesce(e.n, 0), coalesce(o.n, 0)), '; ') into v_dif",
          f"    from (values {vals}) e(m, s, n)",
          "    full join (select i.codigo_macro m, c.situacao::text s, count(*)::int n from acao_ciclo c join acao a on a.id = c.acao_id join indicador i on i.id = a.indicador_id",
          f"               where c.ano = {ano} group by 1, 2) o on o.m = e.m and o.s = e.s",
          "   where e.n is distinct from o.n;",
          "  if v_dif is not null then raise exception 'Contagem não fecha, nada foi gravado: %', v_dif; end if;",
          "  if (select h from antes_outros) <> (select md5(coalesce(string_agg(x::text, '|' order by x::text), '')) from ("
          f"select to_jsonb(m) x from medicao m where ano <> {ano} union all select to_jsonb(c) from acao_ciclo c where ano <> {ano} union all select to_jsonb(t) from meta t) s) then",
          "    raise exception 'Dados de outro ciclo foram alterados, nada foi gravado.'; end if;",
          "end $correcao$;",
          f"insert into painel_atualizacao(descricao) values ('Correção do ciclo {ano} conforme feedback da CEAR');", "commit;",
          f"select * from vw_execucao_macro where ano = {ano} order by codigo_macro;"]
    # lista de inconsistências da área da equipe: sai o que deixou de valer (se não resolvido) e entra o que é novo
    cols = ("ano", "codigo_macro", "aba", "celula", "tipo", "gravidade", "mensagem")
    ler = lambda p: {tuple(x[c] for c in cols) for x in json.load(open(os.path.join(os.path.dirname(os.path.abspath(p)), "inconsistencias.json")))}
    ia, idp = ler(p_antes), ler(p_depois)
    chave = lambda l: tuple(str(x) for x in l)
    extra = [f"delete from inconsistencia where not resolvida and " + " and ".join(f"{c} is not distinct from {q(v)}" for c, v in zip(cols, l)) + ";" for l in sorted(ia - idp, key=chave)]
    extra += [f"insert into inconsistencia({', '.join(cols)}) values ({', '.join(q(v) for v in l)});" for l in sorted(idp - ia, key=chave)]
    pos = s.index("commit;")
    s[pos:pos] = extra
    # restauração: devolve os dados do plano ao estado da cópia, mexendo só no que estiver diferente
    # a coluna observacao foi criada depois da cópia (0006) e fica fora da comparação
    jx = lambda t: "to_jsonb(x)" + (" - 'observacao'" if t == "acao_ciclo" else "")
    igual = lambda t: f"not exists (select 1 from {copia}.{t} c where to_jsonb(c) = {jx(t)})"
    r = ["-- 4. Restauração. Usar SOMENTE para desfazer a correção.",
         f"-- Devolve indicadores, metas, resultados, ações e situações ao estado da cópia ({copia}).",
         "-- Atenção: edições feitas pela equipe nessas tabelas depois da cópia também são desfeitas.",
         "begin;", "select set_config('pri.importando', 'sim', true);", "select set_config('pri.justificativa', 'Restauração da cópia de segurança', true);",
         "delete from indicador_ciclo;"]
    r += [f"delete from {t} x where {igual(t)};" for t in ("acao_ciclo", "medicao", "meta")]
    for t in ("indicador", "acao"):
        cols = ["codigo_macro", "objetivo_id", "numero", "ordem", "nome", "nome_curto", "meta_texto", "unidade", "unidade_origem", "polaridade", "polaridade_origem",
                "tipo_meta", "regra_alcance_validada", "periodicidade", "valor_referencia", "valor_referencia_texto", "ano_referencia", "fonte", "formula", "serie_externa", "ativo"] \
            if t == "indicador" else ["indicador_id", "ordem", "descricao", "responsavel", "ativo"]
        r += [f"update {t} x set {', '.join(f'{c} = c.{c}' for c in cols)} from {copia}.{t} c where c.id = x.id and to_jsonb(c) <> to_jsonb(x);",
              f"insert into {t} select * from {copia}.{t} on conflict do nothing;"]
    r += [f"insert into {t} select * from {copia}.{t} on conflict do nothing;" for t in ("meta", "medicao", "acao_ciclo")]
    r += [f"delete from acao x where not exists (select 1 from {copia}.acao c where c.id = x.id);",
          "do $conf$ begin"]
    r += [f"  if exists (select {jx(t)} from {t} x except select to_jsonb(c) from {copia}.{t} c) or exists (select to_jsonb(c) from {copia}.{t} c except select {jx(t)} from {t} x) then raise exception 'Restauração incompleta em {t}, nada foi gravado.'; end if;"
          for t in ("indicador", "meta", "medicao", "acao", "acao_ciclo")]
    r += ["end $conf$;", "insert into painel_atualizacao(descricao) values ('Restauração da cópia de segurança');", "commit;"]
    os.makedirs(pasta, exist_ok=True)
    open(os.path.join(pasta, "1_copia_de_seguranca.sql"), "w").write("\n".join(sql1) + "\n")
    open(os.path.join(pasta, "4_restaurar_se_necessario.sql"), "w").write("\n".join(r) + "\n")
    open(os.path.join(pasta, "3_dados.sql"), "w").write("\n".join(s) + "\n")
    print(len(cmds), "registros", collections.Counter((t, c.split()[0]) for t, _, c in cmds))


if __name__ == "__main__":
    main(*sys.argv[1:])
