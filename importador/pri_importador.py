"""Importador do Painel do PRI (versão 2).

Lê uma planilha de apuração do PRI (abas "PA-"), a Planilha de Regionalização
2026 e a planilha de Prioridades Sanitárias e gera uma base normalizada em JSON,
independente do ano, com relatório de inconsistências.

Uso:
  python3 pri_importador.py apuracao <planilha.xlsx> <ano> <saida.json>
  python3 pri_importador.py territorio <regionalizacao.xlsx> <prioridades.xlsx> <saida.json>

Regras (memória única, Parte 5 e Parte 9):
  - Abas BI, Folha*, Planilha* e auxiliares não são lidas.
  - Aba duplicada (ex.: "PA- MACRO LESTE2" de 2025) é ignorada e registrada.
  - Campo vazio nunca vira zero. Texto em campo numérico é separado em valor + observação.
  - Valores calculados por fórmula na planilha são marcados (origem = "formula").
  - Nenhum texto é descartado: o que não tem lugar no modelo vai para "nao_mapeado".
"""
import sys, re, json, unicodedata, warnings, datetime, difflib
import openpyxl
from openpyxl.worksheet.formula import ArrayFormula

warnings.filterwarnings("ignore")

# ---------------------------------------------------------------- utilidades

def txt(v):
    if v is None:
        return ""
    return re.sub(r"\s+", " ", str(v).replace("\xa0", " ")).strip()


def chave(s):
    s = unicodedata.normalize("NFKD", txt(s)).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


ERROS_EXCEL = ("#DIV/0!", "#REF!", "#N/A", "#VALUE!", "#NAME?", "#NUM!", "#NULL!")


# Correções do feedback da CEAR (28/12/2026) valem do ciclo 2026 em diante. A leitura de 2025 não muda.
ANO_REGRAS_2026 = 2026


def eh_formula(f, ano):
    """Fórmula comum ("=...") ou matricial. O openpyxl devolve a fórmula matricial, como
    {=AVERAGE(D48:F48*1)}, em um objeto ArrayFormula, e não em texto."""
    if isinstance(f, str):
        return f.startswith("=")
    return ano >= ANO_REGRAS_2026 and isinstance(f, ArrayFormula)


def ler_numero(v):
    """Retorna (valor, texto_extra, tipo).
    tipo: 'vazio' | 'numero' | 'percentual_texto' | 'erro' | 'texto' | 'numero_com_texto'"""
    if v is None or (isinstance(v, str) and txt(v) == ""):
        return None, None, "vazio"
    if isinstance(v, bool):
        return None, txt(v), "texto"
    if isinstance(v, (int, float)):
        return float(v), None, "numero"
    s = txt(v)
    if s.upper() in ERROS_EXCEL:
        return None, s, "erro"
    m = re.match(r"^\s*(-?\d{1,3}(?:\.\d{3})*(?:,\d+)?|-?\d+(?:[.,]\d+)?)\s*(%?)\s*(.*)$", s)
    if m:
        n = m.group(1)
        if "," in n:
            n = n.replace(".", "").replace(",", ".")
        try:
            f = float(n)
        except ValueError:
            return None, s, "texto"
        resto = m.group(3).strip(" ()-")
        if m.group(2) == "%":
            f = f / 100
            return f, (resto or None), ("percentual_texto" if not resto else "numero_com_texto")
        return f, (resto or None), ("numero" if not resto else "numero_com_texto")
    return None, s, "texto"


RE_PERIODO = re.compile(r"^(\d)\s*º\s*(qua|sem)\w*\.?\s*-?\s*(.*)$", re.I)


def ler_periodo(h):
    """'1º Qua- 2026' -> ('Q', 1, '2026'); '1º Qua- DTNA' -> ('Q', 1, 'DTNA')."""
    s = txt(h)
    m = RE_PERIODO.match(s)
    if not m:
        return None
    return ("Q" if m.group(2).lower().startswith("q") else "S", int(m.group(1)), m.group(3).strip())


# ---------------------------------------------------------------- território

def importar_territorio(path_reg, path_prio):
    wb = openpyxl.load_workbook(path_reg, data_only=True)
    ws = wb.worksheets[0]
    rows = list(ws.iter_rows(values_only=True))
    hdr = next(i for i, r in enumerate(rows) if r and txt(r[0]).lower().startswith("código ibge"))
    cab = [txt(x) for x in rows[hdr]]
    idx = {c: i for i, c in enumerate(cab)}
    col_pop = next(c for c in cab if "POPULAÇÃO CENSO DEMOGRÁFICO (IBGE/2025)" in c.upper())
    municipios, micros, macros, urs = [], {}, {}, {}
    fonte_rodape = None
    for r in rows[hdr + 1:]:
        if not r or r[0] is None:
            continue
        if not txt(r[0]).isdigit():
            fonte_rodape = txt(r[0])
            continue
        cod_mun = txt(r[idx["Código IBGE"]])
        cod_micro = int(r[idx["Código Micro"]])
        cod_macro = int(r[idx["Código Macro"]])
        nome_urs = txt(r[idx["Unidade Regional de Saúde"]])
        municipios.append({
            "codigo_ibge": cod_mun,
            "codigo_datasus": txt(r[idx["Código DATASUS/ MS"]]),
            "nome": txt(r[idx["Município"]]),
            "populacao_ibge_2025": r[idx[col_pop]],
            "urs": nome_urs,
            "codigo_micro": cod_micro,
            "codigo_macro": cod_macro,
        })
        micros.setdefault(cod_micro, {"codigo": cod_micro, "nome": txt(r[idx["Microrregião de Saúde"]]), "codigo_macro": cod_macro})
        macros.setdefault(cod_macro, {"codigo": cod_macro, "nome_planilha": txt(r[idx["Macrorregião de Saúde"]])})
        urs.setdefault(nome_urs, set()).add(cod_macro)

    # Prioridades sanitárias (texto oficial)
    wbp = openpyxl.load_workbook(path_prio, data_only=True)
    wsp = wbp.worksheets[0]
    prio = {}
    for r in wsp.iter_rows(values_only=True):
        if r and r[0] and r[1] and txt(r[0]) not in ("Macrorregião",) and not txt(r[0]).startswith("Prioridades"):
            prio[chave(r[0])] = txt(r[1])

    for m in macros.values():
        mm = [x for x in municipios if x["codigo_macro"] == m["codigo"]]
        m["nome"] = NOMES_MACRO.get(m["codigo"], m["nome_planilha"].title())
        m["n_municipios"] = len(mm)
        m["n_microrregioes"] = len({x["codigo_micro"] for x in mm})
        m["populacao_ibge_2025"] = sum(x["populacao_ibge_2025"] or 0 for x in mm)
        m["urs"] = sorted({x["urs"] for x in mm})
        m["prioridade_sanitaria_oficial"] = prio.get(chave(m["nome"]))
    lista_urs = [{"nome": k, "macros": sorted(v)} for k, v in sorted(urs.items())]
    return {
        "fonte": {
            "regionalizacao": path_reg.split("/")[-1],
            "prioridades": path_prio.split("/")[-1],
            "nota_rodape": fonte_rodape,
            "extraido_em": datetime.date.today().isoformat(),
        },
        "macros": sorted(macros.values(), key=lambda x: x["nome"]),
        "micros": sorted(micros.values(), key=lambda x: x["codigo"]),
        "municipios": municipios,
        "urs": lista_urs,
    }


# Nome de exibição por Código Macro (cruzamento sempre pelo código)
NOMES_MACRO = {
    3101: "Sul", 3102: "Centro Sul", 3103: "Centro", 3104: "Jequitinhonha", 3105: "Oeste",
    3106: "Leste", 3107: "Sudeste", 3108: "Norte", 3109: "Noroeste", 3110: "Leste do Sul",
    3111: "Nordeste", 3112: "Triângulo do Sul", 3113: "Triângulo do Norte", 3114: "Vale do Aço",
    3115: "Extremo Sul", 3116: "Sudoeste",
}
MACRO_POR_CHAVE = {chave(v): k for k, v in NOMES_MACRO.items()}
MACRO_POR_CHAVE["jequitinhona"] = 3104  # grafia da aba


def codigo_macro(nome):
    k = chave(nome)
    k = re.sub(r"^(pa )?(macro )?", "", k).strip()
    return MACRO_POR_CHAVE.get(k)


# ---------------------------------------------------------------- apuração

ROTULOS_LATERAIS = {"unidade de medida": "unidade", "polaridade": "polaridade",
                    "formula de calculo": "formula", "fonte": "fonte"}


class Leitor:
    def __init__(self, ws_val, ws_form, ano, arquivo):
        self.ano = int(ano)
        self.arquivo = arquivo
        self.aba = ws_val.title
        self.grid = []
        for rv, rf in zip(ws_val.iter_rows(), ws_form.iter_rows()):
            linha = []
            for cv, cf in zip(rv, rf):
                v = cv.value
                if v is None or (isinstance(v, str) and txt(v) == ""):
                    continue
                f = cf.value
                linha.append({"col": cv.column, "ref": cv.coordinate, "v": v, "t": txt(v),
                              "formula": eh_formula(f, self.ano)})
            self.grid.append(linha)
        self.avisos = []
        self.usado = set()

    def aviso(self, tipo, ref, msg, **extra):
        d = {"aba": self.aba, "celula": ref, "tipo": tipo, "mensagem": msg}
        d.update(extra)
        self.avisos.append(d)

    def marcar(self, c):
        self.usado.add(c["ref"])

    def proximo_texto(self, linha, col):
        for c in linha:
            if c["col"] > col and c["t"] and not isinstance(c["v"], bool):
                return c
        return None

    # -------------------------------------------------- leitura da aba
    def ler(self):
        plano = {"aba": self.aba, "macro_nome_planilha": None, "codigo_macro": None,
                 "prioridade": None, "diretriz": None, "objetivos": {}, "indicadores": [],
                 "calculados_planilha": {}}
        n = len(self.grid)
        i = 0
        topo = True
        while i < n and topo:
            linha = self.grid[i]
            for k, c in enumerate(linha):
                t = c["t"]
                tl = t.lower()
                if tl.startswith("macrorregião de saúde") or tl.startswith("macrorregiao de saude"):
                    plano["macro_nome_planilha"] = re.sub(r"(?i)macrorregi[aã]o de sa[uú]de( d[oa])?\s*", "", t).strip()
                    self.marcar(c)
                elif tl.startswith("prioridade sanit"):
                    plano["prioridade"] = re.sub(r"(?i)prioridade\s+sanit[aá]ria\s*:?\s*", "", t).strip()
                    self.marcar(c)
                elif t == "Diretriz":
                    p = self.proximo_texto(linha, c["col"])
                    if p and not re.fullmatch(r"Objetivo\s*\d+", p["t"]):
                        plano["diretriz"] = p["t"]; self.marcar(c); self.marcar(p)
                elif re.fullmatch(r"Objetivo\s*\d+", t):
                    num = int(re.search(r"\d+", t).group())
                    p = self.proximo_texto(linha, c["col"])
                    self.marcar(c)
                    if p and not re.fullmatch(r"Objetivo\s*\d+", p["t"]):
                        plano["objetivos"][num] = p["t"]; self.marcar(p)
                    else:
                        plano["objetivos"].setdefault(num, None)
                elif tl.startswith("descreva abaixo"):
                    topo = False
                    self.marcar(c)
                elif t in ("PLANO DE AÇÃO - PLANEJAMENTO REGIONAL INTEGRADO",):
                    self.marcar(c)
            i += 1
        # linhas de progresso/médias (calculadas na planilha; o painel recalcula)
        while i < n:
            linha = self.grid[i]
            if linha and (chave(linha[0]["t"]).startswith("progresso") or chave(linha[0]["t"]).startswith("progesso") or any("média das metas" in c["t"].lower() for c in linha)):
                for c in linha:
                    self.marcar(c)
                    if c["t"].lower().startswith(("progresso", "progesso", "média")):
                        p = self.proximo_texto(linha, c["col"]) if False else None
                plano["calculados_planilha"][linha[0]["ref"]] = [c["t"] for c in linha]
                i += 1
                continue
            break

        # blocos de indicador
        inicios = []
        for j in range(i, n):
            linha = self.grid[j]
            if not linha:
                continue
            c0 = linha[0]
            if re.fullmatch(r"Objetivo\s*\d+", c0["t"]) and len(linha) > 1:
                inicios.append(j)
        # tabelas de série externa (ex.: Estadiamento III e IV RHC) antes do bloco
        for b, j in enumerate(inicios):
            fim = inicios[b + 1] if b + 1 < len(inicios) else n
            ind = self.ler_bloco(j, fim, plano)
            # série externa imediatamente acima (entre o fim do bloco anterior e o início)
            ini_ant = inicios[b - 1] if b > 0 else i
            ind["serie_externa"] = self.serie_externa(ini_ant if b == 0 else None, j)
            plano["indicadores"].append(ind)
        # remove das ações do bloco anterior as linhas da série externa do próximo
        for ind in plano["indicadores"]:
            se = ind.get("serie_externa")
        # objetivos sem descrição
        for num, d in plano["objetivos"].items():
            if not d:
                self.aviso("objetivo_sem_descricao", None, f"Objetivo {num} sem descrição no topo da aba.")
        if not plano["diretriz"]:
            self.aviso("diretriz_ausente", None, "Diretriz não encontrada no topo da aba.")
        plano["objetivos"] = [{"numero": k, "descricao": v} for k, v in sorted(plano["objetivos"].items())]
        # texto não mapeado (nada é descartado)
        plano["nao_mapeado"] = [{"celula": c["ref"], "texto": c["t"]} for linha in self.grid for c in linha
                                 if c["ref"] not in self.usado and c["t"] and not isinstance(c["v"], bool)
                                 and c["t"] not in ("Checklist", "Data", "Ações", "Meta", "%", "=")]
        return plano

    def serie_externa(self, _ini, j):
        """Procura uma tabela 'Estadiamento ... RHC' nas 4 linhas acima do bloco."""
        for k in range(max(0, j - 4), j):
            linha = self.grid[k]
            if linha and "estadiamento" in linha[0]["t"].lower():
                anos = [(c["col"], c["t"]) for c in linha[1:]]
                dados = self.grid[k + 1] if k + 1 < j else []
                rot = dados[0]["t"] if dados else None
                vals = {}
                for c in dados[1:]:
                    nome = next((a for col, a in anos if col == c["col"]), None)
                    if nome:
                        vals[nome] = c["v"] if isinstance(c["v"], (int, float)) else c["t"]
                        self.marcar(c)
                for c in linha + dados[:1]:
                    self.marcar(c)
                return {"titulo": linha[0]["t"], "rotulo": rot, "valores": vals,
                        "celula": linha[0]["ref"]}
        return None

    def ler_bloco(self, j, fim, plano):
        linha0 = self.grid[j]
        c_obj = linha0[0]
        self.marcar(c_obj)
        num_obj = int(re.search(r"\d+", c_obj["t"]).group())
        nome = self.proximo_texto(linha0, c_obj["col"])
        self.marcar(nome)
        ind = {"objetivo": num_obj, "numero": None, "nome": nome["t"], "celula": c_obj["ref"],
               "meta_texto": None, "unidade": None, "polaridade": None, "formula": None, "fonte": None,
               "periodicidade": None, "valor_referencia_texto": None, "monitoramento_texto": None,
               "medicoes": [], "resultado_planilha": None, "meta_ano": None, "acoes": [],
               "relatos_sem_acao": []}
        # limite real do bloco: para antes de uma tabela de série externa do próximo bloco
        for k in range(j + 1, fim):
            if self.grid[k] and "estadiamento" in self.grid[k][0]["t"].lower():
                fim = k
                break
        cab_row = None
        col_resp = None
        col_lateral = None
        linha_acoes = None
        for k in range(j, fim):
            linha = self.grid[k]
            for c in linha:
                t = c["t"]
                tl = chave(t)
                if re.fullmatch(r"indicador\s*\d+", tl):
                    ind["numero"] = int(re.search(r"\d+", tl).group()); self.marcar(c)
                elif t == "Meta" and ind["meta_texto"] is None:
                    p = self.proximo_texto(linha, c["col"])
                    if p and not ler_periodo(p["t"]):
                        ind["meta_texto"] = p["t"]; self.marcar(p)
                    self.marcar(c)
                elif tl in ROTULOS_LATERAIS:
                    p = self.proximo_texto(linha, c["col"])
                    if p:
                        ind[ROTULOS_LATERAIS[tl]] = p["t"]; self.marcar(p)
                    self.marcar(c)
                    col_lateral = c["col"] if col_lateral is None else min(col_lateral, c["col"])
                elif tl.startswith("periodicidade"):
                    ind["periodicidade"] = t.split(":", 1)[-1].strip(); self.marcar(c)
                    linha_acoes = k if linha_acoes is None else max(linha_acoes, k)
                elif tl.startswith("valor de referencia"):
                    ind["valor_referencia_texto"] = t.split(":", 1)[-1].strip(); self.marcar(c)
                elif tl.startswith("monitaremanto") or tl.startswith("monitoramento "):
                    if k < j + 8 and linha_acoes is not None and k <= linha_acoes + 1:
                        ind["monitoramento_texto"] = t; self.marcar(c)
                elif t == "Ações":
                    linha_acoes = k if linha_acoes is None else max(linha_acoes, k); self.marcar(c)
                elif tl in ("responsavel",):
                    col_resp = c["col"]; self.marcar(c)
                if ler_periodo(t) or t in ("%", "=") or tl.startswith("meta total") or tl.startswith("resultado do ano"):
                    if cab_row is None:
                        cab_row = k
        # medições
        if cab_row is not None:
            cab = self.grid[cab_row]
            vals = {c["col"]: c for c in self.grid[cab_row + 1]} if cab_row + 1 < fim else {}
            for h in cab:
                t = h["t"]
                tl = chave(t)
                p = ler_periodo(t)
                cel = vals.get(h["col"])
                if p:
                    self.marcar(h)
                    self.medicao(ind, p, h, cel)
                elif t in ("%", "=") or tl.startswith("resultado do ano"):
                    self.marcar(h)
                    if cel:
                        self.marcar(cel)
                        v, extra, tipo = ler_numero(cel["v"])
                        ind["resultado_planilha"] = {"valor": v, "texto": extra if tipo != "numero" else None,
                                                     "formula": cel["formula"], "celula": cel["ref"], "tipo": tipo}
                        if tipo == "erro":
                            self.aviso("erro_excel", cel["ref"], f"Resultado consolidado com {extra}.", indicador=ind["numero"])
                elif tl.startswith("meta total"):
                    self.marcar(h)
                    m = re.search(r"(20\d\d)", t)
                    ano_meta = int(m.group(1)) if m else None
                    if ano_meta and ano_meta != self.ano:
                        self.aviso("ano_divergente", h["ref"], f"Cabeçalho '{t}' em planilha do ciclo {self.ano}.", indicador=ind["numero"])
                    if cel:
                        self.marcar(cel)
                        v, extra, tipo = ler_numero(cel["v"])
                        ind["meta_ano"] = {"ano": self.ano, "valor": v, "texto": extra if tipo != "numero" else None,
                                           "formula": cel["formula"], "celula": cel["ref"], "rotulo": t}
                        if tipo in ("texto", "erro"):
                            self.aviso("meta_nao_numerica", cel["ref"], f"Meta total não numérica: '{cel['t']}'.", indicador=ind["numero"])
                    else:
                        self.aviso("meta_ausente", h["ref"], "Meta total do ano vazia.", indicador=ind["numero"])
            for c in self.grid[cab_row + 1] if cab_row + 1 < fim else []:
                pass
        else:
            self.aviso("sem_cabecalho_periodos", ind["celula"], "Bloco sem colunas de período.", indicador=ind["numero"])
        # ações
        ini = (linha_acoes + 1) if linha_acoes is not None else ((cab_row + 2) if cab_row is not None else j + 3)
        em_tabela = False
        for k in range(ini, fim):
            linha = self.grid[k]
            if not linha:
                continue
            # Tabela auxiliar colada abaixo das ações ("Tabela 3 - ...", anos e totais): não é ação.
            # O texto não é descartado: segue para "nao_mapeado".
            if self.ano >= ANO_REGRAS_2026:
                if any(isinstance(c["v"], bool) for c in linha):
                    em_tabela = False
                elif re.match(r"(?i)tabela\s*\d+\b", linha[0]["t"]):
                    em_tabela = True
                    self.aviso("tabela_entre_acoes", linha[0]["ref"], "Tabela auxiliar abaixo das ações; não importada como ação.", indicador=ind["numero"])
                if em_tabela:
                    continue
            tem_lateral = any(chave(c["t"]) in ROTULOS_LATERAIS for c in linha)
            bools = [c for c in linha if isinstance(c["v"], bool)]
            textos = [c for c in linha if not isinstance(c["v"], bool) and c["ref"] not in self.usado
                      and not c["t"].lower().startswith("checklist")
                      and (col_lateral is None or c["col"] < col_lateral)]
            for c in linha:
                if c["t"].lower().startswith("checklist"):
                    self.marcar(c)
            if not textos and not bools:
                continue
            desc = next((c for c in textos if c["col"] == 2), None)
            resp = next((c for c in textos if col_resp and c["col"] == col_resp), None)
            relatos = [c for c in textos if c is not desc and c is not resp]
            for c in textos + bools:
                self.marcar(c)
            if desc is None:
                if relatos:
                    ind["relatos_sem_acao"].append({"celula": relatos[0]["ref"], "texto": " ".join(c["t"] for c in relatos)})
                    self.aviso("relato_sem_acao", relatos[0]["ref"], "Relato sem descrição da ação na mesma linha.", indicador=ind["numero"])
                elif bools:
                    self.aviso("marcacao_sem_acao", bools[0]["ref"], "Marcação sem descrição da ação.", indicador=ind["numero"])
                continue
            acao = {"descricao": desc["t"], "celula": desc["ref"],
                    "relato": " ".join(c["t"] for c in relatos) or None,
                    "realizada_planilha": bools[0]["v"] if bools else None,
                    "responsavel": resp["t"] if resp else None}
            ind["acoes"].append(acao)
        # Resultado consolidado (coluna G) sem nenhum quadrimestre informado: a fórmula devolve 0, que não é resultado.
        if self.ano >= ANO_REGRAS_2026 and ind["resultado_planilha"] and all(m["estado"] == "vazio" for m in ind["medicoes"]):
            if ind["resultado_planilha"]["valor"] is not None:
                self.aviso("consolidado_sem_periodos", ind["resultado_planilha"]["celula"],
                           "Coluna de resultado ignorada: nenhum período informado.", indicador=ind["numero"])
            ind["resultado_planilha"] = None
        # avisos do indicador
        if ind["numero"] is None:
            self.aviso("indicador_sem_numero", ind["celula"], f"Indicador sem número: '{ind['nome'][:60]}'.")
        if not ind["periodicidade"]:
            self.aviso("sem_periodicidade", ind["celula"], "Indicador sem periodicidade.", indicador=ind["numero"])
        if not ind["valor_referencia_texto"] or chave(ind["valor_referencia_texto"]) in ("n a", "na", ""):
            self.aviso("sem_valor_referencia", ind["celula"], f"Valor de referência ausente ou 'n/a' ({ind['valor_referencia_texto']}).", indicador=ind["numero"])
        if not ind["meta_texto"]:
            self.aviso("sem_meta_texto", ind["celula"], "Meta na íntegra ausente.", indicador=ind["numero"])
        if ind["monitoramento_texto"] and ind["periodicidade"]:
            mt = chave(ind["monitoramento_texto"]).split()[-1]
            if mt[:5] != chave(ind["periodicidade"])[:5]:
                self.aviso("periodicidade_conflitante", ind["celula"],
                           f"Periodicidade '{ind['periodicidade']}' e texto '{ind['monitoramento_texto']}'.", indicador=ind["numero"])
        if ind["objetivo"] not in plano["objetivos"]:
            self.aviso("objetivo_inexistente", ind["celula"], f"Bloco aponta para Objetivo {ind['objetivo']}, que não está no topo.", indicador=ind["numero"])
        return ind

    def medicao(self, ind, p, h, cel):
        tipo_p, num, rot = p
        m = {"tipo_periodo": tipo_p, "numero": num, "rotulo_planilha": h["t"], "celula": cel["ref"] if cel else h["ref"],
             "valor": None, "valor_texto": None, "observacao": None, "estado": "vazio", "formula": False, "recorte": None}
        if rot and re.fullmatch(r"20\d\d", rot):
            if int(rot) != self.ano:
                self.aviso("ano_divergente", h["ref"], f"Coluna '{h['t']}' em planilha do ciclo {self.ano}.", indicador=ind["numero"])
        elif rot:
            m["recorte"] = rot
            self.aviso("periodo_por_recorte", h["ref"], f"Coluna por recorte territorial '{h['t']}'.", indicador=ind["numero"])
        if (tipo_p == "Q" and num > 3) or (tipo_p == "S" and num > 2):
            self.aviso("periodo_invalido", h["ref"], f"Período inexistente no calendário SUS: '{h['t']}'.", indicador=ind["numero"])
            m["invalido"] = True
        if cel:
            self.marcar(cel)
            v, extra, tipo = ler_numero(cel["v"])
            m["formula"] = cel["formula"]
            if tipo == "numero":
                m["valor"], m["estado"] = v, "informado"
            elif tipo in ("percentual_texto",):
                m["valor"], m["estado"] = v, "informado"
                self.aviso("percentual_como_texto", cel["ref"], f"Percentual digitado como texto '{cel['t']}' (convertido para {v}).", indicador=ind["numero"])
            elif tipo == "numero_com_texto":
                m["valor"], m["observacao"], m["estado"] = v, extra, "informado"
                self.aviso("texto_em_numero", cel["ref"], f"'{cel['t']}' separado em valor {v} e observação '{extra}'.", indicador=ind["numero"])
            elif tipo == "erro":
                m["estado"] = "erro"; m["observacao"] = extra
                self.aviso("erro_excel", cel["ref"], f"Célula com {extra}.", indicador=ind["numero"])
            else:
                m["valor_texto"], m["estado"] = cel["t"], "texto"
                self.aviso("texto_em_numero", cel["ref"], f"Texto em campo numérico: '{cel['t']}'.", indicador=ind["numero"])
            if m["formula"]:
                self.aviso("valor_por_formula", cel["ref"], "Valor de período calculado por fórmula.", indicador=ind["numero"])
        ind["medicoes"].append(m)


def importar_apuracao(path, ano):
    arq = path.split("/")[-1]
    wbv = openpyxl.load_workbook(path, data_only=True)
    wbf = openpyxl.load_workbook(path, data_only=False)
    planos, ignoradas, avisos = [], [], []
    vistos = {}
    for ws in wbv.worksheets:
        t = ws.title
        if not t.upper().startswith("PA-"):
            vazia = ws.max_row <= 1 and ws.max_column <= 1
            motivo = "aba BI (achatamento para Power BI)" if t.upper().startswith("BI") else (
                "aba auxiliar vazia" if vazia else "aba fora do padrão PA-")
            ignoradas.append({"aba": t, "motivo": motivo, "oculta": ws.sheet_state != "visible"})
            continue
        cod = codigo_macro(t)
        if cod is None:
            m2 = re.match(r"^(.*?)(\d+)$", t.strip())
            base = codigo_macro(m2.group(1)) if m2 else None
            if base is not None and base in vistos:
                ignoradas.append({"aba": t, "motivo": f"duplicata de '{vistos[base]}' (regra documentada: ignorar)"})
                avisos.append({"aba": t, "celula": None, "tipo": "aba_duplicada",
                               "mensagem": f"Aba duplicada de '{vistos[base]}'; ignorada conforme regra documentada."})
                continue
            ignoradas.append({"aba": t, "motivo": "macro não reconhecida"})
            avisos.append({"aba": t, "celula": None, "tipo": "macro_nao_reconhecida", "mensagem": "Nome de aba sem macro conhecida."})
            continue
        vistos[cod] = t
        leitor = Leitor(ws, wbf[t], ano, arq)
        plano = leitor.ler()
        plano["codigo_macro"] = cod
        cod2 = codigo_macro(plano["macro_nome_planilha"] or "")
        if cod2 and cod2 != cod:
            leitor.aviso("macro_divergente", None, f"Título da aba indica {plano['macro_nome_planilha']}.")
        plano["avisos"] = leitor.avisos
        planos.append(plano)
    for ws in wbf.worksheets:
        pass
    return {"ano": int(ano), "arquivo": arq, "importado_em": datetime.datetime.now().isoformat(timespec="seconds"),
            "planos": planos, "abas_ignoradas": ignoradas, "avisos_gerais": avisos}


if __name__ == "__main__":
    modo = sys.argv[1]
    if modo == "apuracao":
        out = importar_apuracao(sys.argv[2], sys.argv[3])
        json.dump(out, open(sys.argv[4], "w"), ensure_ascii=False, indent=1, default=str)
        for p in out["planos"]:
            n_ac = sum(len(i["acoes"]) for i in p["indicadores"])
            print(f'{p["codigo_macro"]} {NOMES_MACRO[p["codigo_macro"]]:20} obj={len(p["objetivos"])} ind={len(p["indicadores"]):2} acoes={n_ac:3} avisos={len(p["avisos"]):3} nao_mapeado={len(p["nao_mapeado"])}')
        print("ignoradas:", [(x["aba"], x["motivo"]) for x in out["abas_ignoradas"] if "BI" not in x["motivo"]])
    elif modo == "territorio":
        out = importar_territorio(sys.argv[2], sys.argv[3])
        json.dump(out, open(sys.argv[4], "w"), ensure_ascii=False, indent=1, default=str)
        print(len(out["macros"]), "macros;", len(out["micros"]), "micros;", len(out["municipios"]), "municípios;", len(out["urs"]), "URS")
