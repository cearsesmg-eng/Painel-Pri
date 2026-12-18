"""Gera os contornos SVG das macros e micros a partir da malha municipal (IBGE)
agrupada pela Planilha de Regionalização 2026 (cruzamento pelo Código IBGE).

Uso: python3 gerar_mapa.py <malha.geojson> <territorio.json> <saida_mapa.json>
Malha: geodata-br (tbrugz), derivada da malha municipal do IBGE, 853 municípios de MG.
"""
import sys, json, math
from shapely.geometry import shape, mapping
from shapely.ops import unary_union

malha = json.load(open(sys.argv[1]))
terr = json.load(open(sys.argv[2]))
mun = {m["codigo_ibge"]: m for m in terr["municipios"]}
geo = {}
faltam = []
for f in malha["features"]:
    cod = str(f["properties"]["id"])
    if cod not in mun:
        faltam.append(cod)
        continue
    geo[cod] = shape(f["geometry"]).buffer(0)
sem_geo = [c for c in mun if c not in geo]

LAT0 = -18.5
KX = math.cos(math.radians(LAT0))
allu = unary_union(list(geo.values()))
minx, miny, maxx, maxy = allu.bounds
W = 1000.0
S = W / ((maxx - minx) * KX)
H = (maxy - miny) * S


def proj(x, y):
    return ((x - minx) * KX * S, (maxy - y) * S)


def to_path(g, tol):
    g = g.simplify(tol, preserve_topology=True)
    polys = [g] if g.geom_type == "Polygon" else list(g.geoms)
    out = []
    for p in polys:
        if p.area * S * S < 4:
            continue
        for ring in [p.exterior] + list(p.interiors):
            pts = [proj(x, y) for x, y in ring.coords]
            out.append("M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in pts) + "Z")
    return "".join(out)


def bbox(g):
    a, b, c, d = g.bounds
    x0, y1 = proj(a, b)
    x1, y0 = proj(c, d)
    return [round(x0, 1), round(y0, 1), round(x1 - x0, 1), round(y1 - y0, 1)]


saida = {"largura": W, "altura": round(H, 1), "fonte": "Malha municipal IBGE (geodata-br) agrupada pela Planilha de Regionalização 2026",
         "contorno_mg": to_path(allu, 0.01), "macros": [], "micros": [], "sedes_urs": []}
for m in terr["macros"]:
    gs = [geo[x["codigo_ibge"]] for x in terr["municipios"] if x["codigo_macro"] == m["codigo"] and x["codigo_ibge"] in geo]
    g = unary_union(gs)
    c = g.representative_point()
    cx, cy = proj(c.x, c.y)
    saida["macros"].append({"codigo": m["codigo"], "path": to_path(g, 0.012), "rotulo": [round(cx, 1), round(cy, 1)], "bbox": bbox(g)})
for mi in terr["micros"]:
    gs = [geo[x["codigo_ibge"]] for x in terr["municipios"] if x["codigo_micro"] == mi["codigo"] and x["codigo_ibge"] in geo]
    g = unary_union(gs)
    c = g.representative_point()
    cx, cy = proj(c.x, c.y)
    saida["micros"].append({"codigo": mi["codigo"], "codigo_macro": mi["codigo_macro"], "path": to_path(g, 0.004),
                            "rotulo": [round(cx, 1), round(cy, 1)]})
# sede da URS: município com o mesmo nome da URS (cruzamento pelo código após localizar o nome)
por_nome = {}
for x in terr["municipios"]:
    por_nome.setdefault(x["nome"].lower(), x)
for u in terr["urs"]:
    x = por_nome.get(u["nome"].lower())
    if x and x["codigo_ibge"] in geo:
        c = geo[x["codigo_ibge"]].representative_point()
        cx, cy = proj(c.x, c.y)
        saida["sedes_urs"].append({"urs": u["nome"], "codigo_ibge": x["codigo_ibge"], "codigo_macro": x["codigo_macro"],
                                   "ponto": [round(cx, 1), round(cy, 1)]})
saida["avisos"] = {"municipios_sem_geometria": sem_geo, "geometrias_sem_municipio": faltam}
json.dump(saida, open(sys.argv[3], "w"), ensure_ascii=False)
print("macros", len(saida["macros"]), "micros", len(saida["micros"]), "sedes", len(saida["sedes_urs"]), "avisos", saida["avisos"], "H", H)
