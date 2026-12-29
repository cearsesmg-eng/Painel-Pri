"""Gera a carga inicial do banco (SQL) a partir de dados/base.json.

Uso: python3 gerar_carga_sql.py <base.json> <saida.sql>
A carga é idempotente: usa "on conflict do nothing" para não sobrescrever dados existentes.
"""
import os, sys, json


def q(v):
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return repr(v)
    if isinstance(v, (dict, list)):
        return "'" + json.dumps(v, ensure_ascii=False).replace("'", "''") + "'::jsonb"
    return "'" + str(v).replace("'", "''") + "'"


def ins(out, tabela, cols, linhas, conflito="do nothing"):
    if not linhas:
        return
    out.append(f"insert into {tabela} ({', '.join(cols)}) values")
    out.append(",\n".join("(" + ", ".join(q(x) for x in l) + ")" for l in linhas))
    out.append(f"on conflict {conflito};\n")


def main():
    b = json.load(open(sys.argv[1]))
    out = ["-- Carga gerada por gerar_carga_sql.py em " + b["gerado_em"],
           "begin;", "select set_config('pri.importando', 'sim', true);",
           "select set_config('pri.justificativa', 'Carga inicial: planilhas de apuração 2025 e 2026, Regionalização 2026, Prioridades Sanitárias', true);"]
    dir_por_macro = {}
    for p in sorted(b["planos"], key=lambda x: x["ano"]):
        if p["diretriz"]:
            dir_por_macro[p["codigo_macro"]] = p["diretriz"]
    ins(out, "macrorregiao", ["codigo", "nome", "linha_cuidado", "prioridade_oficial", "diretriz", "n_municipios", "n_microrregioes", "populacao_ibge_2025"],
        [[m["codigo"], m["nome"], m["linha_cuidado"], m["prioridade_oficial"], dir_por_macro.get(m["codigo"]), m["n_municipios"], m["n_microrregioes"], m["populacao_ibge_2025"]] for m in b["macros"]])
    sedes = {}
    for m in b["municipios"]:
        if m["nome"].lower() == m["urs"].lower():
            sedes[m["urs"]] = m["codigo_ibge"]
    ins(out, "urs", ["nome", "codigo_ibge_sede"], [[u["nome"], sedes.get(u["nome"])] for u in b["urs"]], "(nome) do nothing")
    out.append("insert into urs_macro (urs_id, codigo_macro) select u.id, x.m from (values " +
               ", ".join(f"({q(u['nome'])}, {m})" for u in b["urs"] for m in u["macros"]) +
               ") x(n, m) join urs u on u.nome = x.n on conflict do nothing;\n")
    ins(out, "microrregiao", ["codigo", "nome", "codigo_macro"], [[m["codigo"], m["nome"], m["codigo_macro"]] for m in b["micros"]])
    out.append("insert into municipio (codigo_ibge, codigo_datasus, nome, populacao_ibge_2025, codigo_micro, codigo_macro, urs_id) select x.a, x.b, x.c, x.d, x.e, x.f, u.id from (values " +
               ",\n".join("(" + ", ".join(q(v) for v in [m["codigo_ibge"], m["codigo_datasus"], m["nome"], m["populacao_ibge_2025"], m["codigo_micro"], m["codigo_macro"], m["urs"]]) + ")" for m in b["municipios"]) +
               ") x(a, b, c, d, e, f, g) join urs u on u.nome = x.g on conflict do nothing;\n")
    ins(out, "ciclo", ["ano", "rotulo", "situacao", "periodos_cobertos", "dados_ate", "nota"],
        [[c["ano"], c["rotulo"], c["situacao"], "{" + ",".join(c["periodos_cobertos"]) + "}", c["dados_ate"], c["nota"]] for c in b["ciclos"]])
    for c in b["ciclos"]:
        out.append(f"update ciclo set periodos_cobertos = array[{', '.join(q(x) for x in c['periodos_cobertos'])}]::text[] where ano = {c['ano']};")
    ins(out, "plano", ["codigo_macro", "ano", "prioridade_planilha", "diretriz"], [[p["codigo_macro"], p["ano"], p["prioridade_planilha"], p["diretriz"]] for p in b["planos"]])
    ins(out, "objetivo", ["id", "codigo_macro", "numero", "ordem", "descricao"], [[o["id"], o["codigo_macro"], o["numero"], o["numero"], o["descricao"]] for o in b["objetivos"]])
    ins(out, "indicador", ["id", "codigo_macro", "objetivo_id", "numero", "ordem", "nome", "nome_curto", "meta_texto", "unidade", "unidade_origem",
                           "polaridade", "polaridade_origem", "tipo_meta", "periodicidade", "valor_referencia", "valor_referencia_texto", "fonte", "formula", "serie_externa"],
        [[i["id"], i["codigo_macro"], i["objetivo_id"], i["numero"], i["ordem"], i["nome"], i["nome_curto"], i["meta_texto"], i["unidade"], i["unidade_origem"],
          i["polaridade"], i["polaridade_origem"], i["tipo_meta"], i["periodicidade"], i["valor_referencia"], i["valor_referencia_texto"], i["fonte"], i["formula"],
          i["serie_externa"]] for i in b["indicadores"]])
    ins(out, "meta", ["indicador_id", "ano", "valor", "texto"], [[m["indicador_id"], m["ano"], m["valor"], m["texto"]] for m in b["metas"]])
    ins(out, "medicao", ["indicador_id", "ano", "periodo", "recorte", "valor", "valor_texto", "observacao", "estado"],
        [[m["indicador_id"], m["ano"], m["periodo"], m["recorte"] or "", m["valor"], m["valor_texto"], m["observacao"], m["estado"]] for m in b["medicoes"]],
        "(indicador_id, ano, periodo, recorte) do nothing")
    ins(out, "indicador_ciclo", ["indicador_id", "ano", "situacao", "nota"],
        [[x["indicador_id"], x["ano"], x["situacao"], x["nota"]] for x in b.get("indicador_ciclo", [])])
    ins(out, "acao", ["id", "indicador_id", "ordem", "descricao", "responsavel"], [[a["id"], a["indicador_id"], a["ordem"], a["descricao"], a["responsavel"]] for a in b["acoes"]])
    ins(out, "acao_ciclo", ["acao_id", "ano", "situacao", "situacao_origem", "relato", "publicar_relato", "observacao"],
        [[a["acao_id"], a["ano"], a["situacao"], a["situacao_origem"], a["relato"], a["publicar_relato"], a.get("observacao")] for a in b["acao_ciclo"]])
    pi = os.path.join(os.path.dirname(sys.argv[1]), "inconsistencias.json")
    if os.path.exists(pi):
        inc = json.load(open(pi))
        ins(out, "inconsistencia", ["ano", "codigo_macro", "aba", "celula", "tipo", "gravidade", "mensagem"],
            [[x["ano"], x["codigo_macro"], x["aba"], x["celula"], x["tipo"], x["gravidade"], x["mensagem"]] for x in inc])
    out.append("insert into painel_atualizacao(descricao) values ('Carga inicial 2025 + 2026');")
    out.append("commit;")
    open(sys.argv[2], "w").write("\n".join(out))
    print("ok", sys.argv[2])


if __name__ == "__main__":
    main()
