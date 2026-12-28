# Painel do PRI — SES/MG

Sistema de monitoramento do Planejamento Regional Integrado (PRI) de Minas Gerais.
SES/MG · SUBR · CEAR. Contato: near@saude.mg.gov.br.

## Pastas

| Pasta | Conteúdo |
|---|---|
| `importador/` | Leitura das planilhas de apuração e da Planilha de Regionalização 2026 (Python). |
| `dados/` | Base normalizada (`base.json`), mapa (`mapa.json`), inconsistências (`inconsistencias.csv`). |
| `supabase/` | Migrações do banco (estrutura, segurança RLS, fluxo de aprovação, funções da CEAR) e carga inicial. |
| `alternativas/` | Versão com PostgreSQL próprio, não adotada (guardada para uso futuro). |
| `web/` | Site (Vite + React + TypeScript). Painel público e área da equipe. |
| `docs/` | Guia de implantação, registro de decisões e relatórios PDF gerados. |

## Atualizar a base a partir das planilhas

```
cd importador
python3 -I pri_importador.py territorio "<Regionalização 2026.xlsx>" "<Prioridades.xlsx>" ../dados/territorio.json
python3 -I pri_importador.py apuracao "<Planos de Ação 2025.xlsx>" 2025 ../dados/bruto_2025.json
python3 -I pri_importador.py apuracao "<Planos de Ação 2026.xlsx>" 2026 ../dados/bruto_2026.json
python3 normalizar.py ../dados/territorio.json ../dados/ciclos.json ../dados/base.json ../dados/inconsistencias.csv ../dados/bruto_2025.json ../dados/bruto_2026.json
python3 gerar_mapa.py malha_mg_municipios.geojson ../dados/territorio.json ../dados/mapa.json
python3 gerar_carga_sql.py ../dados/base.json ../supabase/carga_inicial.sql
cp ../dados/base.json ../dados/mapa.json ../dados/inconsistencias.json ../web/src/dados/
```

`dados/decisoes_cear.json` guarda decisões da CEAR por registro. Prevalece sobre a leitura da planilha.

Corrigir um ciclo já carregado: `python3 gerar_correcao_sql.py <base_antes.json> <base_depois.json> <ano> <pasta>`. Ver `supabase/correcao-2026-12/`.
Testes: `python3 -m unittest test_correcoes` em `importador/` e `npm test` em `web/`.

`normalizar.py`, `gerar_mapa.py` e `gerar_carga_sql.py` rodam sem `-I`, pois importam módulos da própria pasta.
Dependências: `openpyxl`, `shapely`.

## Site

```
cd web
npm install
npm run dev          # desenvolvimento
npm run build        # site para a Vercel (pasta dist/)
npm run build:demo   # demonstração em arquivo único, sem banco (pasta dist-demo/)
```

Implantação: ver `docs/IMPLANTACAO.md`.
