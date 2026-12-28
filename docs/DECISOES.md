# Registro de decisões e pendências — Painel do PRI

Atualizado em 28/12/2026.

## Decididas pela CEAR (17/12/2026)

1. **Macro Centro (3103)**: prioridade "Implantação do Saúde em Rede" na APS, com enfoque em hipertensão e diabetes (eixo renocardiovascular). Linha de cuidado no mapa: **Hipertensão e diabetes**. Corrige a memória única, que indicava Cardiovascular.
2. **Relato "foi solicitada remoção"** (31 ações): situação **Excluída a pedido da área**. Não entra no % de execução.
3. **Planilha 2026 de 14/12/2026**: versão final da apuração 2026.
4. **Hospedagem (17/12/2026)**: mantidos GitHub, Supabase e Vercel. A versão com PostgreSQL próprio ficou guardada em `alternativas/`, sem uso.

## Correções do feedback da CEAR (pedido de 28/12/2026)

Valem do ciclo 2026 em diante. Os dados de 2025 não mudam. Decisões por registro: `dados/decisoes_cear.json`.

1. **Resultado consolidado (coluna G)**: ignorado quando nenhum quadrimestre foi informado. Zero digitado continua sendo zero.
2. **Triângulo do Norte (3113)**: a situação segue o relato; o Checklist só confirma. Checklist marcado sem relato = Em apuração, com aviso.
3. **Norte (3108)**: ação sem relato e sem Checklist marcado = Não iniciada. Nas demais macros = Em apuração.
4. **Rótulos**: Executada, Em andamento, Não iniciada, Em apuração, Excluída a pedido da área. "Em andamento" só entra por registro da CEAR ou da URS.
5. **% de execução** = executadas ÷ (executadas + em andamento + não iniciadas). Substitui a regra 2 abaixo.
6. **Norte, Indicador 8, linha 86**: executada, por decisão da CEAR.
7. **Norte, Indicador 11**: "Resultado informado". **Jequitinhonha (3104), Indicador 3 e 4 ações**: Excluída a pedido da área.
8. **Tabelas auxiliares** abaixo das ações ("Tabela 2", "Tabela 3") não são importadas como ação.
9. **Avanços**: a tela abre no ciclo mais recente. A soma de todos os ciclos continua disponível no seletor.

## Regras adotadas na primeira versão (as regras do ciclo 2026 foram substituídas em 28/12/2026)

1. Situação da ação (demais macros): checklist marcado = Realizada; desmarcado com relato = Ainda não realizada; sem dado = Em apuração (ciclo aberto) ou Não apurado (ciclo fechado, fora do %).
2. % de execução = realizadas ÷ (realizadas + ainda não realizadas) × 100.
3. Unidade e polaridade inferidas do texto do indicador quando ausentes na planilha. Exibidas como "a cadastrar" quando não há base.
4. Campo vazio não vira zero. Zeros digitados na planilha foram mantidos como zero [CONFERIR].
5. Relatos com possível e-mail, telefone ou nome de pessoa ficam retidos do público até revisão da CEAR.
6. Ciclos: 2025 fechado (1º ao 3º quadrimestre); 2026 aberto (dados até o 2º quadrimestre). Comparação entre anos só por período equivalente.

## Pendentes de resposta da CEAR

1. Zeros digitados: manter como resultado zero ou tratar como não informado.
2. Unidade e polaridade inferidas: validar a lista (área Qualidade dos dados).
3. Situação de metas de redução e de metas binárias (sim/não).
4. Objetivo 2 da Triângulo do Norte: citado nos indicadores, sem descrição na planilha.
5. Indicador 8 duplicado na Vale do Aço.
6. Relatos da apuração 2025 que citam fatos de 2026.
7. Dois relatos com possível telefone.
8. URS de referência da Leste do Sul e da Sudoeste (planilha indica mais de uma; "a pactuar").
9. Brasão oficial: arquivo não localizado. Não foi substituído por imagem genérica.
10. Lista de usuários (CEAR e uma conta por URS).
11. Endereços dos documentos oficiais (resoluções e deliberações) para a página "O que é o PRI" [CONFERIR].

## Publicação da correção (28/12/2026)

- Aprovada pela CEAR em 28/12/2026. Banco corrigido (145 registros) e site publicado no mesmo dia.
- Conferência: tabelas do banco de produção iguais às do banco de teste; dados de 2025 sem alteração; 100 telas do site publicado iguais às da versão conferida.
- Cópia anterior: esquema `copia_2026_feedback` no Supabase e ramo `backup` no GitHub.
- Para desfazer: `supabase/correcao-2026-12/4_restaurar_se_necessario.sql` e publicação anterior na Vercel.
