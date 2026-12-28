"""Testes das regras de 2026. Uso: python3 -m unittest test_correcoes (dentro de importador/)."""
import json, os, unittest
import openpyxl
from openpyxl.worksheet.formula import ArrayFormula
import normalizar
from pri_importador import Leitor

ABERTO = {"ano": 2026, "situacao": "aberto"}


def ler(aba="PA- MACRO NORTE", quadr=(None, None, None), acoes=(), ano=2026, consolidado=0):
    """Monta uma aba mínima. Fórmulas não têm valor em cache no openpyxl: o valor lido vem de uma segunda cópia."""
    def montar(formula):
        ws = openpyxl.Workbook().active
        ws.title = aba
        ws["B1"], ws["C1"] = "Diretriz", "Diretriz de teste"
        ws["B2"], ws["C2"] = "Objetivo 1", "Objetivo de teste"
        ws["B3"] = "Descreva abaixo"
        ws["B5"], ws["C5"] = "Objetivo 1", "Número de óbitos"
        ws["B6"] = "Indicador 1"
        ws["B7"], ws["C7"] = "Meta", "Diminuir o número de óbitos"
        for col, t in zip("DEFGH", (f"1º Qua- {ano}", f"2º Qua- {ano}", f"3º Qua- {ano}", "%", f"Meta total para {ano}.")):
            ws[f"{col}7"] = t
        for col, v in zip("DEF", quadr):
            ws[f"{col}8"] = v
        ws["G8"] = ArrayFormula("G8", "=AVERAGE(D8:F8*1)") if formula else consolidado
        ws["H8"] = 0.02
        ws["B9"], ws["C9"] = "Ações", "Periodicidade: Anual"
        for i, linha in enumerate(acoes):
            for col, v in linha.items():
                ws[f"{col}{10 + i}"] = v
        return ws
    return Leitor(montar(False), montar(True), ano, "teste.xlsx").ler()["indicadores"][0]


class Resultado(unittest.TestCase):
    def test_quadrimestres_vazios(self):
        self.assertIsNone(ler()["resultado_planilha"])

    def test_zero_digitado(self):
        i = ler(quadr=(0, None, None))
        self.assertEqual([(m["valor"], m["estado"]) for m in i["medicoes"]], [(0.0, "informado"), (None, "vazio"), (None, "vazio")])
        self.assertTrue(i["resultado_planilha"]["formula"])

    def test_2025_nao_muda(self):
        self.assertEqual(ler(ano=2025)["resultado_planilha"]["valor"], 0.0)


class Tabela(unittest.TestCase):
    def test_linha_de_tabela_nao_e_acao(self):
        i = ler(acoes=[{"B": "Capacitar equipes", "I": False}, {},
                       {"B": "Tabela 3 - Distribuição percentual"}, {"B": "% >60 dias", "C": 2020, "D": 2021}, {"B": "Total Geral", "C": 0.5, "D": 0.6}])
        self.assertEqual([a["descricao"] for a in i["acoes"]], ["Capacitar equipes"])


class Situacao(unittest.TestCase):
    def sit(self, macro, checklist, relato, ciclo=ABERTO):
        return normalizar.situacao_acao({"realizada_planilha": checklist, "relato": relato}, ciclo, macro)

    def test_checklist_sem_relato(self):
        self.assertEqual(self.sit(3113, True, None), ("em_apuracao", "checklist_sem_relato"))
        self.assertEqual(self.sit(3107, True, None)[0], "realizada")   # demais macros: pendente de decisão da CEAR

    def test_relato_antes_do_checklist(self):
        self.assertEqual(self.sit(3113, True, "Ainda não realizado.")[0], "nao_realizada")
        self.assertEqual(self.sit(3113, True, "Capacitação realizada em maio.")[0], "realizada")
        self.assertEqual(self.sit(3113, False, "Capacitação realizada em maio."), ("em_apuracao", "relato_a_conferir"))

    def test_acao_em_branco(self):
        for vazio in (False, None):
            self.assertEqual(self.sit(3108, vazio, None)[0], "nao_realizada")
            for macro in (3101, 3104, 3112, 3113, 3116):
                self.assertEqual(self.sit(macro, vazio, None)[0], "em_apuracao")

    def test_2025_nao_muda(self):
        fechado = {"ano": 2025, "situacao": "fechado"}
        self.assertEqual(self.sit(3108, False, None, fechado)[0], "nao_apurado")
        self.assertEqual(self.sit(3113, True, None, fechado)[0], "realizada")

    def test_excluir_indicador(self):
        self.assertEqual(self.sit(3104, False, "EXCLUIR INDICADOR: não há política estadual.")[0], "excluida")
        self.assertEqual(self.sit(3105, False, "JUSTIFICATIVA PARA ALTERAR A META (OU EXCLUIR INDICADOR): prazo")[0], "nao_realizada")


class DecisaoCear(unittest.TestCase):
    def test_linha_86_da_norte(self):
        base = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "dados", "base.json")))
        a = next(x for x in base["acao_ciclo"] if x["ano"] == 2026 and x["celula"] == "B86" and x["acao_id"].startswith("3108-"))
        self.assertTrue(a["relato"].startswith("Ainda não realizado"))
        self.assertEqual((a["situacao"], a["situacao_origem"]), ("realizada", "decisao_cear"))


if __name__ == "__main__":
    unittest.main()
