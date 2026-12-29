"""Gera a base normalizada do Painel do PRI a partir das saídas do importador.

Decisões da CEAR por registro: decisoes_cear.json, na pasta de saída (dados/). Prevalecem sobre a leitura da planilha.

Uso: python3 normalizar.py <territorio.json> <ciclos.json> <saida_base.json> <saida_inconsistencias.csv> bruto_2025.json bruto_2026.json [...]

- ciclos.json: [{"ano": 2025, "situacao": "fechado", "periodos_cobertos": ["Q3"]}, ...]
- A estrutura (objetivo, indicador, ação) é única entre os anos; cada ano traz metas,
  medições e a situação de cada ação naquele ciclo (acao_ciclo).
- Identidade: macro (Código Macro) + nº do objetivo + nº do indicador; ação pelo texto
  normalizado dentro do indicador (semelhança >= 0,90).
"""
import os, sys, json, csv, re, difflib, unicodedata
from pri_importador import ANO_REGRAS_2026, NOMES_MACRO, chave

LINHAS = {
    3101: "Hipertensão e diabetes", 3102: "Oncologia", 3103: None, 3104: "Cardiovascular",
    3105: "Materno-infantil", 3106: "Materno-infantil", 3107: "Cardiovascular", 3108: "Cardiovascular",
    3109: "Traumato-ortopedia", 3110: "Materno-infantil", 3111: "Neurologia (AVE)", 3112: "Oncologia",
    3113: "Oncologia", 3114: "Saúde mental (RAPS)", 3115: "Hipertensão e diabetes", 3116: "Hipertensão e diabetes",
}
# Centro: Juliana, 17/12/2026 — prioridade com enfoque em hipertensão e diabetes (eixo renocardiovascular);
# coincide com o mapa aprovado do PDF.
LINHAS[3103] = "Hipertensão e diabetes"

RE_EXCLUSAO = re.compile(r"(remo[cç][aã]o|exclus[aã]o|retirad[ao]|exclu[ií]d[ao])", re.I)
RE_FUTURO = re.compile(r"(ser[aã]o inserid|ser[aã]o apurad|ocasi[aã]o da avalia|ainda n[aã]o (foi|houve) apura)", re.I)
RE_PESSOAL = [
    ("email", re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")),
    ("telefone", re.compile(r"(\(?\d{2}\)?\s?)?9?\d{4}[-\s]\d{4}")),
    ("nome_pessoa", re.compile(r"\b(Sr\.?|Sra\.?|Dr\.?|Dra\.?|enfermeir[oa]|referência técnica)\s+[A-ZÁÉÍÓÚÂÊÔÃÕ][a-záéíóúâêôãõç]+(\s+[A-ZÁÉÍÓÚÂÊÔÃÕ][a-záéíóúâêôãõç]+)+")),
]

UNIDADES = {"percentual": "percentual", "numero absoluto": "absoluto", "número absoluto": "absoluto",
            "taxa": "taxa", "razao": "razao", "razão": "razao", "indice": "indice"}


def norm_texto(s):
    return chave(s)


def similar(a, b):
    return difflib.SequenceMatcher(None, norm_texto(a), norm_texto(b)).ratio()


def inferir_unidade(ind):
    u = ind.get("unidade")
    if u:
        k = chave(u)
        for nome, cod in UNIDADES.items():
            if chave(nome) == k:
                return cod, "planilha"
        return None, "planilha_nao_reconhecida"
    vr = (ind.get("valor_referencia_texto") or "") + " " + (ind.get("nome") or "")
    if "%" in vr or re.search(r"(?i)\b(percentual|propor[cç][aã]o|porcentagem)\b", vr):
        return "percentual", "inferida"
    if re.search(r"(?i)\bn[uú]mero\b", ind.get("nome") or ""):
        return "absoluto", "inferida"
    if re.search(r"(?i)\btaxa\b|incid[eê]ncia", ind.get("nome") or ""):
        return "taxa", "inferida"
    return None, "ausente"


def inferir_polaridade(ind):
    p = chave(ind.get("polaridade") or "")
    if p.startswith("maior"):
        return "maior_melhor", "planilha"
    if p.startswith("menor"):
        return "menor_melhor", "planilha"
    if p.startswith("nao se aplica"):
        return "nao_se_aplica", "planilha"
    meta = chave(ind.get("meta_texto") or "")
    if re.match(r"(reduzir|diminuir|redu[cç]ao)", meta) or " reduzir " in f" {meta} " or " diminuir " in f" {meta} ":
        return "menor_melhor", "inferida"
    if re.match(r"(aumentar|ampliar|alcan[cç]ar|\d)", meta) or "aumento" in meta:
        return "maior_melhor", "inferida"
    return None, "ausente"


def tipo_meta(ind):
    meta = (ind.get("meta_texto") or "").lower()
    if re.search(r"(implantar|implementar|elaborar|instituir|criar)\b", meta) and not re.search(r"\d", meta):
        return "binaria"
    if re.search(r"(diminuir|reduzir|aumento|aumentar)\s+(em\s+)?\d+\s*%|\d+\s*%\s+de\s+(aumento|redu)", meta):
        return "variacao_relativa"
    return "valor_alvo"


def periodicidade(txt):
    k = chave(txt or "")
    if k.startswith("quadri"):
        return "quadrimestral"
    if k.startswith("semes"):
        return "semestral"
    if k.startswith("anual"):
        return "anual"
    return None


def main(p_terr, p_ciclos, p_out, p_csv, brutos, decisoes=None):
    if decisoes is None:
        p_dec = os.path.join(os.path.dirname(p_out), "decisoes_cear.json")
        decisoes = json.load(open(p_dec)) if os.path.exists(p_dec) else {}
    dec_acao = {(d["codigo_macro"], d["ano"], d["celula"]): d for d in decisoes.get("acoes", [])}
    obs_acao = {(d["codigo_macro"], d["ano"], d["celula"]): d["observacao"] for d in decisoes.get("observacoes", [])}
    terr = json.load(open(p_terr))
    ciclos = {c["ano"]: c for c in json.load(open(p_ciclos))}
    incons = []

    def inc(ano, macro, tipo, ref, msg, gravidade="validar", aba=None):
        incons.append({"ano": ano, "codigo_macro": macro, "macro": NOMES_MACRO.get(macro, ""), "aba": aba or "",
                       "celula": ref or "", "tipo": tipo, "gravidade": gravidade, "mensagem": msg})

    macros = []
    for m in terr["macros"]:
        macros.append({"codigo": m["codigo"], "nome": m["nome"], "linha_cuidado": LINHAS[m["codigo"]],
                       "n_municipios": m["n_municipios"], "n_microrregioes": m["n_microrregioes"],
                       "populacao_ibge_2025": m["populacao_ibge_2025"], "urs": m["urs"],
                       "prioridade_oficial": m["prioridade_sanitaria_oficial"]})
    planos, objetivos, indicadores, metas, medicoes, acoes, acao_ciclo, relatos_orfaos, series_ext = [], [], [], [], [], [], [], [], []
    obj_idx, ind_idx, acao_idx = {}, {}, {}
    nao_mapeado = []
    importacoes = []

    for path in brutos:
        b = json.load(open(path))
        ano = b["ano"]
        cic = ciclos[ano]
        importacoes.append({"ano": ano, "arquivo": b["arquivo"], "importado_em": b["importado_em"],
                            "abas_lidas": [p["aba"] for p in b["planos"]], "abas_ignoradas": b["abas_ignoradas"]})
        for a in b["avisos_gerais"]:
            inc(ano, None, a["tipo"], a["celula"], a["mensagem"], "informativo", a["aba"])
        for p in b["planos"]:
            mc = p["codigo_macro"]
            for a in p["avisos"]:
                g = "corrigir" if a["tipo"] in ("erro_excel", "periodo_invalido", "objetivo_sem_descricao", "objetivo_inexistente", "indicador_sem_numero", "relato_sem_acao", "meta_nao_numerica") else "validar"
                if a["tipo"] in ("sem_periodicidade", "sem_valor_referencia") and ano == 2025:
                    g = "informativo"
                ind_s = f" (indicador {a['indicador']})" if a.get("indicador") else ""
                inc(ano, mc, a["tipo"], a["celula"], a["mensagem"] + ind_s, g, a["aba"])
            for x in p["nao_mapeado"]:
                nao_mapeado.append({"ano": ano, "codigo_macro": mc, "aba": p["aba"], **x})
            # plano (prioridade e diretriz por ciclo; a oficial vem da planilha de prioridades)
            planos.append({"codigo_macro": mc, "ano": ano, "prioridade_planilha": p["prioridade"], "diretriz": p["diretriz"],
                           "aba": p["aba"]})
            macro = next(x for x in macros if x["codigo"] == mc)
            of = macro["prioridade_oficial"] or ""
            if p["prioridade"] and similar(of, p["prioridade"]) < 0.9:
                inc(ano, mc, "prioridade_divergente", "B6", "Prioridade da aba difere do texto oficial (Prioridades Sanitárias 01/02/2024).", "validar", p["aba"])
            for o in p["objetivos"]:
                k = (mc, o["numero"])
                if k not in obj_idx:
                    obj_idx[k] = {"id": f"{mc}-O{o['numero']}", "codigo_macro": mc, "numero": o["numero"],
                                  "descricao": o["descricao"], "descricoes_por_ano": {}}
                    objetivos.append(obj_idx[k])
                obj_idx[k]["descricoes_por_ano"][ano] = o["descricao"]
                if o["descricao"] and not obj_idx[k]["descricao"]:
                    obj_idx[k]["descricao"] = o["descricao"]
                elif o["descricao"] and similar(obj_idx[k]["descricao"], o["descricao"]) < 0.9:
                    inc(ano, mc, "objetivo_divergente_entre_anos", None, f"Objetivo {o['numero']}: descrição difere entre ciclos.", "validar", p["aba"])
                    obj_idx[k]["descricao"] = o["descricao"]  # vale a mais recente
            vistos_num = {}
            for ordem, i in enumerate(p["indicadores"], 1):
                num = i["numero"]
                if num is None:
                    num = 900 + ordem
                if num in vistos_num:
                    inc(ano, mc, "indicador_duplicado", i["celula"], f"Número de indicador repetido ({num}).", "corrigir", p["aba"])
                    num = 900 + ordem
                vistos_num[num] = True
                # objetivo do indicador: o bloco às vezes aponta para o objetivo errado.
                k = (mc, num)
                if k not in ind_idx:
                    un, un_or = inferir_unidade(i)
                    po, po_or = inferir_polaridade(i)
                    ind_idx[k] = {"id": f"{mc}-I{num}", "codigo_macro": mc, "objetivo_id": f"{mc}-O{i['objetivo']}",
                                  "numero": num, "ordem": ordem, "nome": i["nome"], "nome_curto": None,
                                  "meta_texto": i["meta_texto"], "unidade": un, "unidade_origem": un_or,
                                  "unidade_planilha": i.get("unidade"),
                                  "polaridade": po, "polaridade_origem": po_or, "tipo_meta": tipo_meta(i),
                                  "periodicidade": periodicidade(i["periodicidade"]), "periodicidade_texto": i["periodicidade"],
                                  "valor_referencia_texto": i["valor_referencia_texto"], "valor_referencia": None,
                                  "ano_referencia": None, "fonte": i["fonte"], "formula": i["formula"],
                                  "anos": [], "serie_externa": i.get("serie_externa")}
                    indicadores.append(ind_idx[k])
                I = ind_idx[k]
                I["anos"].append(ano)
                # ano mais recente prevalece na estrutura; diferenças vão ao relatório
                for campo, novo in (("nome", i["nome"]), ("meta_texto", i["meta_texto"])):
                    if novo and I[campo] and similar(I[campo], novo) < 0.9:
                        inc(ano, mc, f"{campo}_divergente_entre_anos", i["celula"], f"Indicador {num}: {campo.replace('_', ' ')} difere entre ciclos.", "validar", p["aba"])
                    if novo:
                        I[campo] = novo
                for campo in ("fonte", "formula", "periodicidade_texto", "valor_referencia_texto"):
                    if i.get(campo if campo != "periodicidade_texto" else "periodicidade"):
                        I[campo] = i.get(campo if campo != "periodicidade_texto" else "periodicidade")
                I["periodicidade"] = periodicidade(I["periodicidade_texto"])
                if i.get("unidade"):
                    I["unidade"], I["unidade_origem"] = inferir_unidade(i)
                    I["unidade_planilha"] = i["unidade"]
                if i.get("polaridade"):
                    I["polaridade"], I["polaridade_origem"] = inferir_polaridade(i)
                if i.get("serie_externa"):
                    I["serie_externa"] = i["serie_externa"]
                if f"{mc}-O{i['objetivo']}" != I["objetivo_id"]:
                    inc(ano, mc, "objetivo_do_indicador_divergente", i["celula"], f"Indicador {num} ligado ao Objetivo {i['objetivo']} neste ciclo.", "validar", p["aba"])
                # valor de referência numérico (quando inequívoco)
                vr = I["valor_referencia_texto"]
                if vr:
                    mvr = re.fullmatch(r"\s*(-?\d+(?:[.,]\d+)?)\s*(%?)\s*", vr)
                    if mvr:
                        v = float(mvr.group(1).replace(",", "."))
                        I["valor_referencia"] = v / 100 if mvr.group(2) else v
                # meta do ano
                if i["meta_ano"]:
                    ma = i["meta_ano"]
                    metas.append({"indicador_id": I["id"], "ano": ano, "valor": ma["valor"], "texto": ma["texto"],
                                  "origem": "planilha", "celula": ma["celula"], "aba": p["aba"]})
                # medições
                for m in i["medicoes"]:
                    if m.get("invalido"):
                        if m["estado"] != "vazio":
                            nao_mapeado.append({"ano": ano, "codigo_macro": mc, "aba": p["aba"], "celula": m["celula"],
                                                "texto": f"{m['rotulo_planilha']}: {m['valor'] if m['valor'] is not None else m['valor_texto']}"})
                        continue
                    if m["estado"] == "vazio":
                        continue
                    per = f"{m['tipo_periodo']}{m['numero']}"
                    medicoes.append({"indicador_id": I["id"], "ano": ano, "periodo": per, "recorte": m["recorte"],
                                     "valor": m["valor"], "valor_texto": m["valor_texto"], "observacao": m["observacao"],
                                     "estado": m["estado"], "formula_planilha": m["formula"], "celula": m["celula"], "aba": p["aba"]})
                    if m["valor"] == 0 and not m["formula"]:
                        inc(ano, mc, "zero_informado", m["celula"], f"Indicador {num}: valor 0 digitado em {per}. Confirmar se é resultado zero ou campo não preenchido.", "validar", p["aba"])
                if i["resultado_planilha"] and i["resultado_planilha"]["valor"] is not None:
                    medicoes.append({"indicador_id": I["id"], "ano": ano, "periodo": "ANO", "recorte": None,
                                     "valor": i["resultado_planilha"]["valor"], "valor_texto": i["resultado_planilha"]["texto"],
                                     "observacao": "consolidado da planilha (coluna %/=)" + (" calculado por fórmula" if i["resultado_planilha"]["formula"] else ""),
                                     "estado": "calculado_planilha" if i["resultado_planilha"]["formula"] else "informado",
                                     "formula_planilha": i["resultado_planilha"]["formula"], "celula": i["resultado_planilha"]["celula"], "aba": p["aba"]})
                elif i["resultado_planilha"] and i["resultado_planilha"]["texto"] and i["resultado_planilha"]["tipo"] == "texto":
                    medicoes.append({"indicador_id": I["id"], "ano": ano, "periodo": "ANO", "recorte": None, "valor": None,
                                     "valor_texto": i["resultado_planilha"]["texto"], "observacao": "consolidado da planilha",
                                     "estado": "texto", "formula_planilha": i["resultado_planilha"]["formula"],
                                     "celula": i["resultado_planilha"]["celula"], "aba": p["aba"]})
                for r in i["relatos_sem_acao"]:
                    relatos_orfaos.append({"indicador_id": I["id"], "ano": ano, **r})
                # ações
                for ordem_a, a in enumerate(i["acoes"], 1):
                    cand = [x for x in acoes if x["indicador_id"] == I["id"]]
                    best, sc = None, 0
                    for x in cand:
                        s = similar(x["descricao"], a["descricao"])
                        if s > sc:
                            best, sc = x, s
                    if best and sc >= 0.9 and not any(ac["acao_id"] == best["id"] and ac["ano"] == ano for ac in acao_ciclo):
                        A = best
                        if sc < 1:
                            A["descricao"] = a["descricao"]
                    else:
                        A = {"id": f"{I['id']}-A{len(cand) + 1}", "indicador_id": I["id"], "ordem": ordem_a,
                             "descricao": a["descricao"], "responsavel": a["responsavel"]}
                        acoes.append(A)
                    sit, origem = situacao_acao(a, cic, mc)
                    dec = dec_acao.pop((mc, ano, a["celula"]), None)
                    if dec:
                        sit, origem = dec["situacao"], "decisao_cear"
                    if origem == "relato_a_conferir":
                        inc(ano, mc, "relato_a_conferir", a["celula"], f"Indicador {num}: há relato e o Checklist está desmarcado; situação a definir pela CEAR.", "validar", p["aba"])
                    if origem == "inferida_relato_exclusao":
                        inc(ano, mc, "exclusao_inferida", a["celula"], f"Indicador {num}: relato indica remoção a pedido da área; classificada como Excluída a pedido da área (decisão de 17/12/2026).", "informativo", p["aba"])
                    if origem == "relato_indica_apuracao_futura":
                        inc(ano, mc, "relato_apuracao_futura", a["celula"], f"Indicador {num}: checklist desmarcado e relato indica apuração futura; situação proposta 'Em apuração'.", "validar", p["aba"])
                    if a["realizada_planilha"] is None:
                        inc(ano, mc, "acao_sem_marcacao", a["celula"], f"Indicador {num}: ação sem checklist.", "validar", p["aba"])
                    if a["realizada_planilha"] is True and not a["relato"]:
                        inc(ano, mc, "realizada_sem_relato", a["celula"], f"Indicador {num}: ação marcada como realizada sem relato.", "validar", p["aba"])
                    pessoal = False
                    if a["relato"]:
                        for tipo, rx in RE_PESSOAL:
                            if rx.search(a["relato"]):
                                pessoal = True
                                inc(ano, mc, f"relato_possivel_{tipo}", a["celula"], f"Indicador {num}: relato pode conter {tipo.replace('_', ' ')}. Revisar antes de publicar.", "corrigir", p["aba"])
                        if ano == 2025 and re.search(r"\b2026\b", a["relato"]):
                            inc(ano, mc, "relato_cita_ano_seguinte", a["celula"], f"Indicador {num}: relato do ciclo 2025 cita 2026.", "validar", p["aba"])
                    acao_ciclo.append({"acao_id": A["id"], "ano": ano, "situacao": sit, "situacao_origem": origem,
                                       "realizada_planilha": a["realizada_planilha"], "relato": a["relato"],
                                       "celula": a["celula"], "aba": p["aba"], "publicar_relato": not pessoal,
                                       "observacao": obs_acao.pop((mc, ano, a["celula"]), None)})
    # objetivos citados pelos indicadores e ausentes no topo da aba (sem descrição: não inventar)
    for I in indicadores:
        if not any(o["id"] == I["objetivo_id"] for o in objetivos):
            mc, num = I["codigo_macro"], int(I["objetivo_id"].split("-O")[1])
            objetivos.append({"id": I["objetivo_id"], "codigo_macro": mc, "numero": num, "descricao": None, "descricoes_por_ano": {}})
    objetivos.sort(key=lambda o: (o["codigo_macro"], o["numero"]))
    # ações que existem num ciclo e somem no seguinte
    anos = sorted(ciclos)
    for A in acoes:
        tem = {ac["ano"] for ac in acao_ciclo if ac["acao_id"] == A["id"]}
        I = next(x for x in indicadores if x["id"] == A["indicador_id"])
        for a0, a1 in zip(anos, anos[1:]):
            if a0 in tem and a1 not in tem and a1 in I["anos"]:
                inc(a1, A["indicador_id"] and I["codigo_macro"], "acao_ausente_no_ciclo", None,
                    f"Ação '{A['descricao'][:70]}' (indicador {I['numero']}) existe em {a0} e não aparece em {a1}. Regra: 'Excluída a pedido da área' — confirmar.", "validar")
    # decisões da CEAR sobre indicadores
    if dec_acao or obs_acao:
        raise SystemExit(f"Decisão da CEAR sem ação correspondente na planilha: {sorted([*dec_acao, *obs_acao])}")
    por_id = {I["id"]: I for I in indicadores}
    for d in decisoes.get("unidades", []):
        por_id[d["indicador_id"]].update(unidade=d["unidade"], unidade_origem="cear")
    # meta exibida como na planilha: o valor numérico continua igual e segue valendo para a comparação
    por_meta = {(m["indicador_id"], m["ano"]): m for m in metas}
    for d in decisoes.get("metas", []):
        por_meta[(d["indicador_id"], d["ano"])]["texto"] = d["exibicao"]
    indicador_ciclo = [{k: d[k] for k in ("indicador_id", "ano", "situacao", "nota")} for d in decisoes.get("indicadores", []) if por_id[d["indicador_id"]]]
    # indicadores sem fonte/fórmula/unidade
    for I in indicadores:
        if I["unidade_origem"] in ("ausente", "inferida"):
            inc(None, I["codigo_macro"], "unidade_" + I["unidade_origem"], None, f"Indicador {I['numero']}: unidade {('inferida como ' + str(I['unidade'])) if I['unidade'] else 'não definida'}.", "validar")
        if I["polaridade_origem"] in ("ausente", "inferida"):
            inc(None, I["codigo_macro"], "polaridade_" + I["polaridade_origem"], None, f"Indicador {I['numero']}: polaridade {('inferida como ' + str(I['polaridade'])) if I['polaridade'] else 'não definida'} a partir do texto da meta.", "validar")
        if I["tipo_meta"] in ("binaria", "variacao_relativa"):
            inc(None, I["codigo_macro"], "meta_" + I["tipo_meta"], None, f"Indicador {I['numero']}: meta do tipo {I['tipo_meta'].replace('_', ' ')}; alcance não calculado até regra validada.", "validar")
        if not I["fonte"] or not I["formula"]:
            inc(None, I["codigo_macro"], "sem_fonte_formula", None, f"Indicador {I['numero']}: fonte e/ou fórmula a cadastrar.", "informativo")
        if I["polaridade"] == "maior_melhor" and re.search(r"(?i)\b[oó]bitos?\b|mortalidade|incid[eê]ncia", I["nome"]) and I["polaridade_origem"] == "planilha":
            inc(None, I["codigo_macro"], "polaridade_suspeita", None, f"Indicador {I['numero']}: polaridade 'maior/melhor' em indicador de óbitos/incidência. Conferir.", "validar")
    for m in macros:
        n_ind = len([i for i in indicadores if i["codigo_macro"] == m["codigo"]])
        if n_ind == 0:
            inc(None, m["codigo"], "macro_sem_plano", None, "Macro sem aba PA- em nenhum ciclo.", "corrigir")
    base = {
        "versao_base": 1,
        "gerado_em": __import__("datetime").datetime.now().isoformat(timespec="seconds"),
        "fontes": {"territorio": terr["fonte"], "importacoes": importacoes},
        "ciclos": [ciclos[a] for a in anos],
        "macros": macros, "micros": terr["micros"], "municipios": terr["municipios"], "urs": terr["urs"],
        "planos": planos, "objetivos": objetivos, "indicadores": indicadores, "metas": metas,
        "medicoes": medicoes, "indicador_ciclo": indicador_ciclo, "acoes": acoes, "acao_ciclo": acao_ciclo, "relatos_sem_acao": relatos_orfaos,
        "nao_mapeado": nao_mapeado,
    }
    json.dump(base, open(p_out, "w"), ensure_ascii=False, indent=0, default=str)
    json.dump(incons, open(p_out.replace("base.json", "inconsistencias.json"), "w"), ensure_ascii=False)
    with open(p_csv, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=list(incons[0].keys()), delimiter=";")
        w.writeheader()
        w.writerows(incons)
    return base, incons


# Regras por macrorregião (Código Macro), do ciclo 2026 em diante. Feedback da CEAR, 28/12/2026.
RELATO_ANTES_DO_CHECKLIST = {3113}      # Triângulo do Norte
EM_BRANCO_NAO_INICIADA = {3108}         # Norte
RE_NEGATIVO = re.compile(r"^\W*(ainda n[aã]o|n[aã]o)\b", re.I)


def situacao_acao(a, cic, macro=None):
    """Situação da ação no ciclo e a origem da classificação."""
    r = a["realizada_planilha"]
    rel = a["relato"] or ""
    novas = cic["ano"] >= ANO_REGRAS_2026
    relato_primeiro = novas and macro in RELATO_ANTES_DO_CHECKLIST
    if r is True and not relato_primeiro:
        return "realizada", "checklist"
    if r is True and not rel:
        return "em_apuracao", "checklist_sem_relato"
    if rel and RE_EXCLUSAO.search(rel) and re.search(r"(?i)(solicit|pedid|a pedido)", rel):
        return "excluida", "inferida_relato_exclusao"
    if novas and re.match(r"(?i)\s*excluir indicador\b", rel):
        return "excluida", "inferida_relato_exclusao"
    if rel and RE_FUTURO.search(rel):
        return "em_apuracao", "relato_indica_apuracao_futura"
    if rel and relato_primeiro:
        if RE_NEGATIVO.search(rel):
            return "nao_realizada", "relato"
        return ("realizada", "relato_e_checklist") if r is True else ("em_apuracao", "relato_a_conferir")
    if r is False and rel:
        return "nao_realizada", "checklist_e_relato"
    if novas and macro in EM_BRANCO_NAO_INICIADA and not rel:
        return "nao_realizada", "em_branco_nao_iniciada"
    # sem resposta: ciclo aberto -> em apuração; fechado -> não apurado (fora do %)
    if cic["situacao"] == "aberto":
        return "em_apuracao", "sem_resposta"
    return "nao_apurado", "sem_resposta"


if __name__ == "__main__":
    base, inc = main(sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5:])
    import collections
    print("objetivos", len(base["objetivos"]), "indicadores", len(base["indicadores"]), "metas", len(base["metas"]),
          "medicoes", len(base["medicoes"]), "acoes", len(base["acoes"]), "acao_ciclo", len(base["acao_ciclo"]))
    print("inconsistências:", len(inc), collections.Counter(x["gravidade"] for x in inc))
    print(collections.Counter(x["tipo"] for x in inc).most_common())
    print(collections.Counter((x["ano"], x["situacao"]) for x in base["acao_ciclo"]))
